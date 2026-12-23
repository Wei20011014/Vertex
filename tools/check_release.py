"""Verify the ZIP and loopback server without Codex. / 校验发行包与本机服务，无需 Codex。"""

import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile


ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "dist" / "Vertex"


def check(ok, message):
    if not ok:
        raise SystemExit(message)


def verify_zip():
    expected = {"Vertex.html", "Start Vertex.cmd", "Start Vertex.sh",
                "runtime/bridge.py", "runtime/NOTICE.txt"}
    expected.update(("README.md", "docs/guide.md", "docs/formats.md", "docs/codex.md", "Oscillator.vertex", "docs/vertex-en.png", "docs/vertex-zh.png"))
    expected.update(p for p in ("LICENSE", "LICENSE.md") if (ROOT / p).is_file())
    with zipfile.ZipFile(APP.with_suffix(".zip")) as archive:
        check(sorted(archive.namelist()) == sorted("Vertex/" + f for f in expected),
              "Unexpected archive entries / 压缩包文件清单不符")
        for name in expected:
            check(archive.read("Vertex/" + name) == (APP / name).read_bytes(),
                  f"File mismatch / 文件不一致: {name}")
    check((APP / "runtime/bridge.py").read_text("utf-8") == (ROOT / "tools/bridge.py").read_text("utf-8"),
          "Rebuild the bridge / 请重新构建本机服务")
    html = (APP / "Vertex.html").read_text("utf-8")
    scripts = re.findall(r"<script>(.*?)</script>", html, re.S)
    check(scripts and not any(tag in html for tag in
                              ('<script src="', '<link rel="stylesheet"', "url(fonts/",
                               "readScript('assets/pdf-pack.js')", "readScript('assets/report.js')")),
          "Unbundled reader assets / 阅读器资源未完整打包")
    for js in scripts:
        digest = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
        check(f"'sha256-{digest}'" in html.partition("</head>")[0],
              "Missing script digest / 脚本校验值缺失")


def verify_server():
    # An empty PATH keeps the status probe independent of any installed CLI.
    process = subprocess.Popen(
        [sys.executable, "-I", str(APP / "runtime/bridge.py"), "--serve", "--port", "0"],
        stdout=subprocess.PIPE, env={**os.environ, "PATH": ""},
    )
    try:
        url = process.stdout.readline().decode("ascii").strip()
        match = re.fullmatch(r"http://127\.0\.0\.1:(\d+)/", url)
        check(match, "Could not start Vertex / 无法启动 Vertex")
        connection = http.client.HTTPConnection("127.0.0.1", int(match[1]), timeout=5)
        connection.request("GET", "/")
        check(connection.getresponse().read() == (APP / "Vertex.html").read_bytes(),
              "Served HTML differs / 服务返回的网页内容不一致")
        connection.request("GET", "/api/status", headers={"X-Vertex": "client"})
        status = json.loads(connection.getresponse().read())
        check(status.get("ready") is False and status.get("token"),
              "Offline check failed / 离线状态检查失败")
        connection.request("POST", "/api/ask", body=b"{}")
        check(connection.getresponse().status == 403,
              "Expected an access denial / 本机访问限制检查失败")
        connection.close()
    finally:
        process.terminate()
        process.wait(timeout=5)


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if stream is not None:
            stream.reconfigure(errors="replace")
    check(APP.with_suffix(".zip").is_file(), "Run tools/package.py first / 请先运行 tools/package.py")
    verify_zip()
    verify_server()
    print("Release checks passed / 发行包检查通过")
