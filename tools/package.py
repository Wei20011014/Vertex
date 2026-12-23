"""Build the offline HTML and the portable ZIP. / 构建离线网页与跨平台压缩包。"""

from __future__ import annotations

import argparse
import base64
import hashlib
from pathlib import Path
import re
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
TOOLS = ROOT / "tools"
DIST = ROOT / "dist"


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def asset(name: str) -> Path:
    path = (APP / name).resolve()
    if not path.is_relative_to(APP.resolve()):
        raise ValueError(f"Outside app/ / 路径超出 app/ 范围: {name}")
    return path


def source(name: str) -> str:
    return asset(name).read_text(encoding="utf-8-sig")


def stylesheet(match: re.Match) -> str:
    css = source(match[1])
    if match[1] == "assets/katex.min.css":
        # Include only WOFF2. Modern browsers need no fallback font files.
        def font(m: re.Match) -> str:
            data = asset("assets/fonts/" + m[1]).read_bytes()
            return f'url(data:font/woff2;base64,{b64(data)}) format("woff2")'

        css = re.sub(
            r'url\(fonts/([A-Za-z0-9._-]+\.woff2)\) format\("woff2"\)'
            r'(?:,\s*url\([^)]+\) format\("[^"]+"\))*',
            font, css,
        )
        if "url(fonts/" in css:
            raise ValueError("Unbundled math fonts / 数学字体未完整打包")
    return f"<style>{css}</style>"


def build_html() -> bytes:
    html = source("Vertex.html")
    icon = "data:image/svg+xml;base64," + b64(asset("assets/vertex.svg").read_bytes())
    html = html.replace("assets/vertex.svg", icon)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', stylesheet, html)

    # The source reader loads these lazily. The offline copy must work from file://.
    reader = '<script src="paper.js"></script>'
    if reader not in html:
        raise ValueError("Missing reader entry / 缺少阅读器入口")
    required = ("assets/report.js", "assets/pdf-pack.js")
    extra = "".join(f'<script src="{name}"></script>' for name in required
                    if f'src="{name}"' not in html)
    html = html.replace(reader, extra + reader)
    hashes = []

    def script(match: re.Match) -> str:
        name = match[1]
        js = source(name)
        if name == "paper.js":
            js = re.sub(r"""await\s+readScript\(['"]assets/pdf-pack\.js['"]\);""", "", js)
            js = re.sub(
                r"""await\s+\(briefLoading\s*\|\|=\s*readScript\(['"]assets/report\.js['"]\)\);""",
                "", js,
            )
            if re.search(r"""readScript\(['"]assets/""", js):
                raise ValueError("Unbundled reader script / 有阅读器脚本未打包")
        if name == "main.js":
            js = js.replace("assets/NOTICE.txt", "runtime/NOTICE.txt")
        js = js.replace("assets/vertex.svg", icon)
        js = re.sub(r"</script", lambda m: "<\\/" + m[0][2:], js, flags=re.IGNORECASE)
        hashes.append("'sha256-" + b64(hashlib.sha256(js.encode()).digest()) + "'")
        return f"<script>{js}</script>"

    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    policy = "script-src 'self' blob:;"
    if not hashes or policy not in html or '<script src="' in html:
        raise ValueError("Check script tags and CSP / 请检查脚本标签和内容安全策略")
    html = html.replace(policy, "script-src blob: " + " ".join(hashes) + ";", 1)
    return html.encode("utf-8")


def package() -> Path:
    # Explicit file allowlist. Never include a user's workspace or old dist/ files.
    files = {
        "Vertex.html": build_html(),
        "Start Vertex.cmd": (TOOLS / "start.cmd").read_text("ascii").replace("\n", "\r\n").encode("ascii"),
        "Start Vertex.sh": (TOOLS / "start.sh").read_text("utf-8").encode("utf-8"),
        "runtime/bridge.py": (TOOLS / "bridge.py").read_text("utf-8").encode("utf-8"),
        "runtime/NOTICE.txt": source("assets/NOTICE.txt").encode("utf-8"),
    }
    for name in ("README.md", "docs/guide.md", "docs/vertex-en.png", "docs/vertex-zh.png"):
        files[name] = (ROOT / name).read_bytes()
    for name in ("LICENSE", "LICENSE.md"):
        if (ROOT / name).is_file():
            files[name] = (ROOT / name).read_text("utf-8").encode("utf-8")

    DIST.mkdir(exist_ok=True)
    target = DIST / "Vertex.zip"
    with zipfile.ZipFile(target, "w") as archive:
        for name, data in files.items():
            dest = DIST / "Vertex" / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            mode = 0o755 if name.endswith(".sh") else 0o644
            if mode == 0o755 and sys.platform != "win32":
                dest.chmod(mode)
            info = zipfile.ZipInfo("Vertex/" + name, date_time=(2024, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (0o100000 | mode) << 16
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise ValueError("ZIP verification failed / 压缩包校验失败")
    return target


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build Vertex from app/ into dist/ / 从 app/ 构建 Vertex，输出到 dist/"
    )
    parser.parse_args()
    try:
        target = package()
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Build failed / 构建失败: {exc}\n")
    print("Offline HTML / 离线网页: dist/Vertex/Vertex.html")
    print("Download package / 下载包: dist/Vertex.zip")
    print("SHA-256:", hashlib.sha256(target.read_bytes()).hexdigest())


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if stream is not None:
            stream.reconfigure(errors="replace")
    main()
