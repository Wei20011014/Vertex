# Vertex

**Read the equation, the Python behind it, and the original paper together.**<br>
**把公式、对应的 Python 代码和文献原文放在一起读。**

[Download Vertex.zip · 下载软件](https://github.com/Wei20011014/Vertex/releases/latest/download/Vertex.zip) · [Releases · 历史版本](https://github.com/Wei20011014/Vertex/releases) · [User guide · 使用指南](docs/guide.md) · [Build & test · 构建与测试](https://github.com/Wei20011014/Vertex/blob/main/docs/development.md)

Vertex runs locally in a browser. The example links a moving graph to a Python notebook, eight experiments, and a three-page PDF. Import a folder of papers, equations, notebooks and data. Link individual passages and share the workspace as one offline `.vertex` file.

Vertex 在本机浏览器中运行。内置示例把交互曲线、Python 笔记本、八组实验和三页 PDF 关联起来。导入含有文献、公式、笔记本和数据的文件夹，关联具体的段落、代码行和表格行，导出一个可离线打开的 `.vertex` 分享包。

![Vertex showing a position curve and the corresponding Python lines / 位移曲线和对应的 Python 代码](docs/vertex-en.png)

<details>
<summary>中文界面预览 · Chinese interface</summary>

![中文界面的公式与代码对照 / Equation and source in Chinese](docs/vertex-zh.png)

</details>

## Quick start · 快速开始

1. Download **Vertex.zip** from [Releases](https://github.com/Wei20011014/Vertex/releases/latest) and extract it. Open **Vertex.html** in a recent Edge or Chrome. No install or account is required for offline reading.<br>
   在[发行页](https://github.com/Wei20011014/Vertex/releases/latest)下载 **Vertex.zip**，解压后用新版 Edge 或 Chrome 打开 **Vertex.html**。离线阅读无需安装或登录。
2. Choose **Velocity** and select **Central difference** below the formula. The sidebar highlights the two Python lines. Switch from **Code** to **Guide** to see how the two sample times are chosen.<br>
   选择**速度**，点击公式下方的**中心差分**，右侧会高亮对应的两行 Python。将侧栏从**代码**切换到**讲义**，查看两个采样时刻是怎样选取的。
3. Open **Runs** and compare the methods at **h = 0.1 s**. The central difference has an RMSE of about **0.009605 m/s** compared with **0.138136 m/s** for the forward difference in this example.<br>
   打开**实验库**，比较步长 **h = 0.1 秒** 时的两种算法。在这个例子里，中心差分的均方根误差约为 **0.009605 米/秒**，前向差分约为 **0.138136 米/秒**。

**Try the new workspace.** Drag **Oscillator.vertex** from the extracted folder into Vertex. In **Files**, follow the links from the formula to cell 4, line 8, then to the matching result. The sun or moon switches themes. **中文 / EN** changes the language.<br>
**体验新版资料库。** 将解压目录中的 **Oscillator.vertex** 拖入 Vertex。在**资料库**中，从公式跳到第 4 个代码单元第 8 行，再查看对应的实验结果。点击太阳或月亮图标切换深浅色，点击 **中文 / EN** 切换语言。

## Work with your files · 使用自己的资料

| Task · 任务 | How · 操作 |
| --- | --- |
| Import · 导入 | Drag in files, a folder or a ZIP. See [supported formats](docs/formats.md). <br>拖入一批文件、文件夹或 ZIP，查看[支持的格式](docs/formats.md)。 |
| Link · 关联 | Select a passage and choose **Link**. Open the destination and choose **Link here**. <br>选中一处内容，点**关联**。打开并选中目标，再点**关联到这里**。 |
| Share · 分享 | **Files → Share package** includes checked originals and their links. Notes are opt-in. Check hidden data before sharing. <br>在**资料库 → 导出分享包**中核对原件和关联，按需勾选笔记。分享前请检查文件中的隐藏数据。 |
| Review code · 代码审阅 | **Open code** accepts UTF-8 `.py` and `.ipynb` files. **Compare revision** shows changed lines. Vertex never executes the imported code. <br>**打开代码**支持 UTF-8 的 `.py` 和 `.ipynb` 文件。点**对比版本**查看改动行。Vertex 不执行导入的代码。 |
| Read PDFs · 阅读文献 | Choose **Open PDF** or drag in a file. Select text or draw a box, then ask a question. Follow-ups stay in the same popup. <br>点击**打开 PDF** 或拖入文件。选中文字或框选一块区域后提问，回答和追问保留在同一个浮窗。 |
| Revisit a source · 返回出处 | Save the selection to **Notes**. Export a JSON backup before changing browsers or launch modes. Keep the original documents separately. <br>将选区保存到**笔记**。切换浏览器或启动方式前请导出 JSON 备份，原始资料需另行保留。 |

## Optional Codex connection · 可选的 Codex 连接

For live answers, install Python 3.10+ and sign in to a compatible Codex CLI on your PATH. From the extracted release, use **Start Vertex.cmd** on Windows or run `sh "Start Vertex.sh"` on macOS or Linux. Keep the terminal open while using the local service. Offline explanations use the built-in glossary and excerpts.

需要实时回答时，请安装 Python 3.10 或更高版本，将兼容的 Codex CLI 加入 PATH 并登录。解压发行包后，在 Windows 上双击 **Start Vertex.cmd**，在 macOS 或 Linux 上运行 `sh "Start Vertex.sh"`。使用本机服务期间保留终端窗口。离线解释来自内置术语表和资料摘录。

Open [Codex settings](docs/codex.md) to choose a model, reasoning effort, service tier, web search, source context and history. The sidebar, selection popup and summaries share the same model preferences.<br>
在 [Codex 设置](docs/codex.md)中选择模型、推理强度、服务档位、联网搜索、来源上下文和历史消息。侧栏、选区浮窗和预读摘要共用模型设置。

**Privacy · 隐私** — Asking Codex, requesting a Codex explanation or opting into a summary sends the relevant text and context to Codex through your own account. Review sensitive material before sending. The bridge requests read-only analysis and does not apply patches.<br>
使用 Codex 提问、点选 Codex 解释或主动开启预读时，相关文本及上下文会通过你的账号发送给 Codex。请先检查是否含有敏感内容。本机服务请求只读分析，不会自动应用补丁。

[User guide · 使用指南](docs/guide.md) · [Third-party notices · 第三方许可](https://github.com/Wei20011014/Vertex/blob/main/app/assets/NOTICE.txt) · [Report an issue · 反馈问题](https://github.com/Wei20011014/Vertex/issues)
