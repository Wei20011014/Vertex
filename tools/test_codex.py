"""Offline bridge tests. No Codex turns or private data. / 离线测试，不调用模型或读取个人资料。"""

import http.client
import io
import json
from pathlib import Path
import subprocess
import sys
import threading
import unittest
from unittest.mock import patch, Mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bridge


def example_catalog():
    return {
        "models": [
            {"id": "test-a", "default": True, "efforts": ["low", "high"], "tiers": ["fast"]},
            {"id": "test-b", "default": False, "efforts": ["medium"], "tiers": []},
        ],
        "user": {"model": "test-a", "effort": "high", "tier": "priority", "verbosity": "low"},
        "known": True,
        "flags": list(bridge.FLAGS),
        "choices": bridge.CHOICES,
    }


class CodexOptions(unittest.TestCase):
    def setUp(self):
        self.meta = example_catalog()

    def test_follow_and_override(self):
        flags, effective = bridge.request_flags(None, self.meta)
        self.assertEqual(effective, {
            "model": "test-a", "effort": "high", "tier": "fast",
            "verbosity": "low", "search": "disabled",
        })
        self.assertEqual(dict(zip(flags[::2], flags[1::2])), {
            "--model": "test-a", "--effort": "high", "--service-tier": "fast",
            "--verbosity": "low", "--web-search": "disabled",
        })
        _, overridden = bridge.request_flags({
            "model": "test-b", "verbosity": "high", "effort": "medium", "summary": "auto",
            "search": "cached",
        }, self.meta)
        self.assertEqual(overridden, {
            "model": "test-b", "effort": "medium", "verbosity": "high", "summary": "auto",
            "search": "cached",
        })
        _, defaults = bridge.request_flags({"effort": "@default", "tier": "@default"}, self.meta)
        self.assertNotIn("effort", defaults)
        self.assertNotIn("tier", defaults)

    def test_reject_incompatible_or_unsafe_values(self):
        for options in (
            {"model": "test-b", "tier": "fast"}, {"model": "test-b", "effort": "high"},
            {"model": "missing"}, {"model": "test-a --trust"}, {"search": "live&app"},
            {"summary": "verbose"}, {"sandbox": "workspace-write"}, {"model": ["test-a"]},
            {"search": "@default"}, {"effort": "x"*500}, [], "bad",
        ):
            with self.subTest(options=options), self.assertRaises(bridge.UserError):
                bridge.request_flags(options, self.meta)
        self.meta["flags"].remove("search")
        with self.assertRaises(bridge.UserError):
            bridge.request_flags({}, self.meta)

    def test_unverified_defaults_require_explicit_model(self):
        self.meta.update(known=False, user={})
        with self.assertRaises(bridge.UserError):
            bridge.request_flags({}, self.meta)
        self.assertEqual(bridge.request_flags({"model":"test-b"}, self.meta)[1],
                         {"model":"test-b", "search":"disabled"})

    def test_metadata_is_scoped(self):
        proc = Mock()
        calls = []

        def capture(line):
            calls.append(json.loads(line))
        proc.stdin.write.side_effect = capture
        proc.stdout = io.StringIO("\n".join(
            json.dumps({"id": key, "result": result}) for key, result in (
                (1, {"ok": True}),
                (2, {"data": [
                    {"model": "test-a", "isDefault": True,
                     "supportedReasoningEfforts": [{"reasoningEffort": "low"}],
                     "additionalSpeedTiers": ["fast"], "serviceTiers": [{"id": "priority"}]},
                    {"model": "secret", "hidden": True}, {"model": "unsafe;exec"},
                ]}),
                (8, {"config": {"model": "test-a", "model_reasoning_effort": "low",
                                "sandbox_mode": "workspace-write", "path": "private"}})
            )
        ) + "\n")
        with patch.object(bridge.subprocess, "Popen", return_value=proc):
            models, user, known = bridge.read_metadata(Path("mock"))
        self.assertEqual([r["method"] for r in calls],
                         ["initialize", "initialized", "model/list", "config/read"])
        self.assertTrue(known)
        self.assertEqual([m["id"] for m in models], ["test-a"])
        self.assertEqual(models[0]["tiers"], ["fast"])
        self.assertEqual(models[0]["efforts"], ["low"])
        self.assertEqual(user["model"], "test-a")
        self.assertEqual(user["effort"], "low")
        self.assertNotIn("path", user)
        self.assertNotIn("sandbox_mode", user)

    def test_catalog_route_requires_own_origin_and_token(self):
        with bridge.Server(0, "test") as service, \
             patch.object(bridge, "status", return_value=(Path("mock"), "ok")), \
             patch.object(bridge, "catalog", return_value=self.meta) as catalog:
            worker = threading.Thread(target=service.serve_forever, args=(.05,), daemon=True)
            worker.start()
            origin = "http://" + service.local_host
            try:
                for source, token, expected in (
                    (origin, "wrong", 403),
                    ("http://other.invalid", bridge.TOKEN, 403),
                    (origin, bridge.TOKEN, 200),
                ):
                    conn = http.client.HTTPConnection(service.local_host, timeout=3)
                    try:
                        conn.request("POST", "/api/options", '{"refresh":true}', {
                            "Content-Type": "application/json", "Origin": source, "X-Vertex": token,
                        })
                        with conn.getresponse() as reply:
                            self.assertEqual(reply.status, expected)
                            result = json.loads(reply.read())
                            if expected == 200:
                                self.assertEqual(result["models"], self.meta["models"])
                            else:
                                self.assertNotIn("models", result)
                    finally:
                        conn.close()
                catalog.assert_called_once_with(Path("mock"), True)
            finally:
                service.shutdown()
                worker.join(timeout=2)

    def test_isolated_ask(self):
        prompt = "quoted text --trust & write private"
        def fake_exec(command, **kw):
            self.assertNotIn(prompt, " ".join(command))
            self.assertIn(prompt.encode(), kw["input"])
            self.assertEqual(command[command.index("--sandbox")+1], "read-only")
            self.assertEqual(command[command.index("--web-search")+1], "disabled")
            self.assertIn("--no-subagents", command)
            self.assertIn("--ignore-user-config", command)
            self.assertIn("--ephemeral", command)
            self.assertIn("--no-read-memories", command)
            self.assertNotIn("--trust", command)
            self.assertFalse(kw.get("shell"))
            for key in ("shell_tool", "unified_exec", "apps", "plugins"):
                self.assertEqual(command[command.index(key)-1], "--disable")
            (Path(kw["cwd"])/"reply.md").write_text("answer", encoding="utf-8")
            return subprocess.CompletedProcess(command, 0, stderr=(
                b"model: test-a\nreasoning effort: high\nuser\nmodel: malicious\nverbosity: low\n"))
        with patch.object(bridge, "status", return_value=(Path("mock"), "ok")), \
             patch.object(bridge, "catalog", return_value=self.meta), \
             patch.object(bridge.subprocess, "run", side_effect=fake_exec):
            response = bridge.ask(prompt)
        self.assertEqual(response["text"], "answer")
        self.assertEqual(response["reported"], {"model": "test-a", "effort": "high"})
        self.assertEqual(response["requested"]["model"], "test-a")


if __name__ == "__main__":
    unittest.main()
