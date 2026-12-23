# Codex settings / Codex 设置

## English

Start Vertex with the launcher and sign in to your local Codex CLI. Open **Codex settings** from the top bar, the Codex sidebar, or an active question popup. Changing settings keeps the current draft and popup open. Changes apply to the next request. **Reset** restores the initial choices, including web search off.

- **Model and reasoning effort** appear beside the sidebar input. **Follow Codex** uses the verified local preference when available, otherwise the model catalog default. Choosing a different model leaves model-specific defaults to that model. **Model default** clears an inherited override. Vertex retains explicit choices when models change. If a choice becomes unavailable, select a compatible value or reset.
- **Service tier, answer detail, reasoning summary and web search** depend on the installed CLI and model. A faster tier may affect usage. The summary option configures the CLI. Vertex displays the final answer only. Search starts off even if your CLI normally uses it. Enabling search may send queries to external services.
- **Source context** controls whether to add nearby text, code or PDF excerpts. Every question includes its source label and selected material. Code reviews include the diff. **Conversation** adds zero, two or six recent messages, capped at 4,000 characters. These are separate settings. Choose _Selection only_ and _No history_ to minimize additional context. PDF summaries use their own document excerpts and the same model settings.
- **Last completed request** shows the flags Vertex requested and the fields reported in the CLI banner. Fields absent from the banner remain unverified. Use **Refresh** after changing your login or local CLI configuration. Vertex caches the catalog for up to three minutes.

Settings are stored in this browser under the current Vertex address. Shared projects do not include them. Opening settings checks local metadata without starting a model turn. Questions and PDF summaries send the included material to Codex when you request them. For confidential material, review what you select before sending. Copying a prompt works offline.

The bridge uses an isolated temporary directory and ephemeral read-only sessions. It ignores user configuration during execution and forwards only validated preferences. It disables shell tools, apps, plugins, memory reads and subagents. Approval escalation and file editing are unavailable. If the CLI cannot verify the options or rejects a combination, Vertex shows an error and does not retry with different settings.

Inspect your installed version with `codex exec --help`. Run the offline tests from the repository root with `python tools/test_codex.py`.

## 简体中文

通过启动器打开 Vertex，在本机登录 Codex CLI。可从顶栏、Codex 侧栏或提问浮窗打开 **Codex 设置**。修改选项会保留草稿和原浮窗，从下一次请求起生效。**恢复默认** 会清除自定义选项并关闭联网搜索。

- **模型和推理强度** 位于侧栏输入框旁。**跟随 Codex** 优先采用可核验的本机偏好，未指定时采用模型目录中的默认值。切换模型后，与原模型关联的默认设置按新模型决定。**模型默认** 可取消继承的覆盖值。手动指定的选项会保留，若新模型不支持，请重新选择或恢复默认。
- **速度与服务档位、回答详略、推理摘要和联网搜索** 依赖本机 CLI 版本和模型支持。快速档位可能影响用量。推理摘要控制 CLI 请求参数，Vertex 仅显示最终回答。即使本机 CLI 通常会联网搜索，Vertex 初始仍会关闭该选项。开启后，搜索词可能发送给外部服务。
- **资料范围** 控制是否补充选区附近的文字、代码或 PDF 摘录。每次提问都会附上来源名称和所选材料，代码审阅还会附上差异。**对话历史** 可选不附带、最近两条或最近六条消息，最多 4,000 字符。若要减少额外上下文，请同时选择“仅选中内容”和“不附带历史”。PDF 摘要单独选取文档摘录，沿用相同的模型设置。
- **上次已完成的请求** 分别列出 Vertex 请求的参数和 CLI 启动信息实际报告的字段。其余字段无法核验。切换账号或调整本机 CLI 配置后可点 **刷新**。模型目录最多缓存三分钟。

设置保存在当前浏览器的 Vertex 地址下，分享项目时不会打包这些设置。打开设置只检查元数据，不会向模型提问。主动发起提问或生成 PDF 摘要时，相关内容会发送给 Codex。涉及保密资料时，请先确认选取范围。离线时仍可复制提问。

本机服务在独立临时目录使用不保留会话的只读模式。执行时忽略用户配置文件，只传入核验过的偏好。命令工具、应用、插件、记忆读取与子代理均已禁用，不能申请提权或修改文件。若无法核验参数或 CLI 拒绝所选组合，Vertex 会显示错误，不会换用其他设置重试。

运行 `codex exec --help` 可查看当前版本支持的选项。在仓库根目录运行 `python tools/test_codex.py` 可执行离线测试。
