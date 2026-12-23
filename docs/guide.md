# Using Vertex · Vertex 使用指南

[Download · 下载](https://github.com/Wei20011014/Vertex/releases/latest/download/Vertex.zip) · [Home · 项目首页](../README.md)

## Your first workspace · 第一个资料库

1. Open **Vertex.html**. Drag in the supplied **Oscillator.vertex**, or open **Files → Import** and select documents, a folder or a ZIP. A workspace can hold 300 files totaling up to 200 MiB. Keep relative paths intact for local illustrations. See [formats and limits](formats.md).<br>
   打开 **Vertex.html** 并拖入随附的 **Oscillator.vertex**，或从**资料库 → 导入**选择多个文件、文件夹或 ZIP。每个资料库最多 300 个文件，总计不超过 200 MiB。请保留插图相对路径。详见[格式与限制](formats.md)。
2. Click a formula, select a PDF region, click a code line number or click a table row. Choose **Link**, open the second file, select the destination and choose **Link here**. Both ends appear under **Links** and on the workspace page. Local file references appear separately. Use the bookmark to save a note.<br>
   点击公式、框选 PDF、点击代码行号或表格行，点**关联**。打开另一份资料，选好目标后点**关联到这里**。从**关联**或资料库首页可返回任一端。原文中的文件引用单独列出。点击书签可保存笔记。
3. Choose **Files → Share package**. Check the original files, resolve any missing references, then opt in to individual notes. Only links with both ends selected travel with the package. Credentials in recognized files are blocked on a best-effort basis. Review originals, hidden data and notes yourself. Vertex does not include app settings or chat history. Saved answers in selected notes are included.<br>
   选择**资料库 → 导出分享包**。核对原件并补齐缺失附件，按需勾选笔记。仅两端都已选中的关联会打包。程序会拦截部分疑似凭据，仍请自行检查原件、隐藏内容与笔记。软件设置和聊天记录不随包导出。已存进所选笔记的回答会一起导出。
4. Send the **.vertex** file to someone with Vertex 1.1. They can drag it into their window offline. It opens a separate workspace after validation. The package is a ZIP with a versioned manifest and SHA-256 integrity checks. It is not encrypted. Use **Workspaces** to switch back.<br>
   将 **.vertex** 文件分享给安装或解压了 Vertex 1.1 的人。对方可以离线拖入打开，校验通过后会新建独立资料库。分享包采用带版本清单与 SHA-256 完整性校验的 ZIP 格式，文件没有加密。点击**切换资料库**可回到之前的项目。

The **sun or moon** switches between light and dark. The first launch follows the system theme. **中文 / EN** changes the interface language. These choices stay in the local browser.<br>
点击**太阳或月亮**切换深浅色，首次打开跟随系统主题。**中文 / EN** 切换界面语言。偏好保存在本机浏览器。

## 1. Explore the example · 探索内置示例

Choose **Study → Position** and drag the time slider. The point on the graph, displacement and velocity update together. The example uses a one-metre amplitude, an angular frequency of two radians per second and zero initial phase.

在**研究 → 位移**中拖动时间滑块，曲线上的位置、位移和速度会同步变化。本例的振幅是 1 米，角频率是每秒 2 弧度，初相位是 0。

Under **Velocity**, switch the method and step size. The dashed curve shows an estimate. Choose a formula label for the implementing lines, or select **Open full cell** to read the entire source. Under **Error**, the chart shows the signed error at the selected time. The reported RMSE covers all 60 timestamps.

在**速度**页切换方法和步长，虚线表示估计值。点击公式标签定位对应代码，点**打开完整单元**查看源码。在**误差**页，图中显示选中时刻的有符号误差，均方根误差则覆盖全部 60 个时刻。

**Map** shows how exact and estimated velocities lead to the error. **Runs** sorts the eight calculations by column. These links belong to the supplied example. Opening a new file does not create a new set of measured results or infer a mathematical mapping automatically.

**画布**展示如何从真实速度和估计速度计算误差。**实验库**可按列排序八组结果。这些关联来自内置示例。打开自己的文件时，软件不会自动生成实测结果或推断数学映射。

## 2. Compare code · 对比代码

Open a UTF-8 Python script or notebook with **Open code**. Select a line number to quote it, or select text for the quick toolbar. **Compare revision** accepts another notebook or a Python file. A notebook compares source lines, ignoring outputs, metadata and cell boundaries. A Python file compares against one Python cell. You can change that cell inside the comparison.

用**打开代码**读取 UTF-8 的脚本或笔记本。点击行号可引用整行，选中文字会出现快捷工具条。**对比版本**接受另一份笔记本或 Python 文件。笔记本按源码行比较，忽略输出、元数据与单元边界。Python 文件按单个代码单元比较，可以在对比窗口切换基准单元。

Files are limited to 12 MB and 35,000 source lines. The base notebook can have up to 1,000 cells. Large diffs may need to be split by cell. The local workspace keeps original files when browser storage is available. If a link is missing, reopen its workspace or import the same file. The content hash still matches if you simply rename it.

单个代码文件上限为 12 MB 和 35,000 行，基准笔记本最多 1,000 个单元。大范围改动可能需要拆成单元对比。浏览器存储可用时，资料库在本机保存原件。若链接失效，请切换回对应资料库或重新导入相同文件。只改文件名不影响内容哈希匹配。

## 3. Read and annotate · 阅读与批注

Drag a PDF into Vertex or enter a public HTTPS link to the PDF itself. A link contacts its host. Some hosts restrict direct access. Try a local copy if a link fails. PDFs are limited to 120 MB. Selectable text is needed for search and text-based questions. Scanned pages do not receive OCR.

拖入 PDF，或输入公开的 HTTPS 文件直链。读取链接会访问对应站点。部分站点限制直读，失败时可以导入本地副本。PDF 上限为 120 MB。检索与文本问答依赖文字层，扫描页不提供 OCR。

Select text or draw a rectangle to ask about a passage. Drag the popup by its header. Use the bookmark to save an excerpt and the most recent answer. Choose **Link** to connect a region to a file in the same workspace.

选中文字或框选段落后提问。拖动标题栏可移动浮窗。点击书签保存摘录和最近一次回答。选择**关联**，可将选区连接到同一资料库的其他文件。

For documents up to 24 pages, the reader indexes all pages. For longer works it indexes up to ten pages around the chosen page. An optional Codex summary uses up to 24,500 characters, prioritizing the current page. Equations and columns can lose structure in extracted text. Check the original page.

24 页以内的文献会建立全文索引，长文索引选中页附近最多 10 页。可选择让 Codex 预读最多 24,500 个字符，优先使用当前页。提取文本时可能丢失公式或分栏结构，请对照原版核实。

## 4. Local storage and Codex · 本地存储与 Codex

Notes and PDF storage belong to the current browser and launch location. Before clearing browser data or switching between offline and local service modes, use **Notes → Backup**. JSON imports merge with existing notes. Markdown is for reading. A backup can contain personal excerpts and answers. It excludes the original file contents.

笔记和 PDF 存储在当前浏览器及对应的打开位置。清除浏览器数据，或在离线版与本机服务之间切换前，请使用**笔记 → 备份**。JSON 导入时会合并笔记，Markdown 用于阅读。备份可能包含私人摘录与回答，不包含完整原始文件。

The launcher listens on `127.0.0.1`, normally on port `48624`. It checks the CLI login. Opening an ordinary local file does not send its contents to Codex. The online **Explain via Codex** button sends the selected passage immediately. A question may include the current excerpt, nearby code or PDF text, numerical context and up to six recent messages. The bridge starts a temporary read-only CLI session for each request. It forwards verified model preferences from [Codex settings](codex.md) and ignores other user configuration during execution. Service access, quotas and model availability depend on your account.

启动器只监听本机 `127.0.0.1`，默认端口为 `48624`，并检查 CLI 登录状态。普通打开本机文件时不会向 Codex 发送正文。联网状态下，点击 **Codex 解释**会立即发送选区。问题可以携带摘录、附近代码或 PDF 文字、计算上下文和最近六条消息。每次请求使用一次临时只读 CLI 会话，只传递从 [Codex 设置](codex.md)核验过的模型偏好，执行时忽略其他用户配置。服务权限、额度及可用模型取决于你的账号。

## 5. Shortcuts · 快捷键

| Keys · 按键 | English | 中文 |
| --- | --- | --- |
| Ctrl / Cmd + K | Search files, topics, code, runs and notes | 搜索资料、主题、代码、实验和笔记 |
| Alt + ← | Return to the previous view | 返回上一处 |
| Esc | Close a popup or panel | 关闭浮窗或侧栏 |
| ← / → | Turn PDF pages when the reader has focus | 在阅读器中翻页 |
| Enter / Shift + Enter | Submit a popup question / add a line | 浮窗发送问题 / 换行 |
| Ctrl / Cmd + Enter | Save a note or send a sidebar question | 保存笔记或发送侧栏问题 |
| Drag / double-click the divider | Resize / reset sidebar width | 拖动调整侧栏宽度 / 双击恢复 |
