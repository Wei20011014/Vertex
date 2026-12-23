# Build and test · 构建与测试

## Package · 构建发行包

Use Python 3.10+ from the repository root. Packaging and release checks use the standard library. The repository includes the example and browser libraries. If your interpreter is `python3` or `py -3`, substitute it for `python` below.

在仓库根目录使用 Python 3.10 或更高版本。构建与发行检查只需要标准库。仓库已包含示例和浏览器依赖。如果本机命令是 `python3` 或 `py -3`，请替换下方的 `python`。

```sh
git clone https://github.com/Wei20011014/Vertex.git
cd Vertex
python tools/package.py
python tools/check_release.py
python tools/test_codex.py
```

Open `dist/Vertex/Vertex.html` to test offline mode. To exercise the local service without launching a browser, run the following command and open the printed URL. Stop it with Ctrl+C.

打开 `dist/Vertex/Vertex.html` 检查离线模式。要单独测试本机服务，运行下方命令，手动打开输出的网址。按 Ctrl+C 停止服务。

```sh
python -I dist/Vertex/runtime/bridge.py --serve --port 0
```

The package builder writes `dist/Vertex.zip` and prints its SHA-256. The release checker verifies the file list, embedded scripts, content security policy hashes and local server boundaries. It does not need a Codex account.

构建脚本输出 `dist/Vertex.zip` 和 SHA-256 校验值。发行检查覆盖文件清单、内嵌脚本、内容安全策略中的哈希值及本机服务访问限制，无需 Codex 账号。

## Optional browser tests · 可选浏览器测试

With Node.js, npm and a Chromium-compatible browser, install Playwright locally. Set `VERTEX_BROWSER` to the browser executable or install the matching Chromium build. Rebuild the package after source changes.

使用 Node.js、npm 和兼容 Chromium 的浏览器，在本地安装 Playwright。可将 `VERTEX_BROWSER` 设为浏览器可执行文件路径，也可以安装对应版本的 Chromium。修改源码后应先重新构建。

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node checks/browser.cjs
node checks/theme.cjs
node checks/formats.cjs
node checks/share.cjs
```

The tests run in English and Simplified Chinese. They block external HTTP requests, check the eight numerical results and cover formula links, PDF navigation, notes, diffs, search and small-screen layouts.

测试会分别使用英文和简体中文，阻止外部 HTTP 请求，复核八组数值结果，并检查公式联动、PDF 导航、笔记、版本对比、搜索和小屏布局。

The sharing check opens a package in a fresh browser context, follows the links back to a PDF region, notebook line and table row, and checks for excluded notes, missing attachments and damaged packages.

分享测试在独立的浏览器环境中打开分享包，定位 PDF 选区、笔记本代码行和数据表行，并检查私密笔记、缺失附件及损坏的分享包。

## Regenerate the example · 重新生成示例

The bundled files are ready to use. Only the optional demo generator requires ReportLab. Run it in an isolated Python environment.

内置资料可以直接使用。只有重新生成示例时才需要 ReportLab，建议在独立的 Python 环境中运行。

```sh
python -m pip install reportlab==4.4.9
python tools/demo.py
python tools/package.py
python tools/check_release.py
```

The generator writes `examples/Oscillator.ipynb`, `app/assets/study.js` and `app/assets/report.js`. The example notebook itself needs only Python's standard library. When changing a cell, check the one-based cell and line references in `app/research.js`. Keep private datasets, API credentials, PDFs, personal notes and generated releases out of Git.

示例脚本生成 `examples/Oscillator.ipynb`、`app/assets/study.js` 和 `app/assets/report.js`。示例笔记本本身只用 Python 标准库。修改单元格后，请检查 `app/research.js` 中从 1 开始的单元号和行号。不要将私人数据、API 凭据、个人 PDF、笔记及构建产物提交到 Git。

## Source map · 源码导航

| File · 文件 | English | 中文 |
| --- | --- | --- |
| `app/lib.js`, `app/main.js`, `app/events.js` | State, navigation and interactions | 状态、导航与交互 |
| `app/research.js`, `app/archive.js` | Equations, graphs, experiments and code | 公式、图表、实验与代码 |
| `app/revision.js` | Source comparison | 源码对比 |
| `app/paper.js`, `app/annotate.js`, `app/notes.js` | Document reader, contextual questions and notes | 文献阅读、上下文问答与笔记 |
| `app/projects.js`, `app/library.js`, `app/bundle.js` | Local storage, links and portable workspaces | 本机存储、关联与分享包 |
| `app/formats.js`, `app/theme.js` | File previews, language and appearance | 文件预览、语言与外观 |
| `app/codex-settings.js` | Model catalog and request preferences | 模型目录和请求设置 |
| `tools/bridge.py` | Optional loopback service and Codex CLI | 可选的本机服务与 Codex CLI 接口 |
| `app/assets/NOTICE.txt` | Third-party licenses for KaTeX, Lucide, PDF.js, fflate and fonts | KaTeX、Lucide、PDF.js、fflate 及字体的第三方许可 |
