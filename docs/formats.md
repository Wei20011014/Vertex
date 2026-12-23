# Local file previews · 本地文件预览

[User guide · 使用指南](guide.md) · [Home · 项目首页](../README.md)

Import a folder or ZIP together with its attachments. For example, if `notes/model.md` contains `![Spring](../figures/spring.png)`, include `figures/spring.png` in the same folder tree. Use the complete filename, including its extension. An embedded web address does not trigger a download.

将正文与附件一起放入文件夹或 ZIP 再导入。例如，`notes/model.md` 中的 `![Spring](../figures/spring.png)` 需要同一目录树下的 `figures/spring.png`。引用时请写出包含扩展名的完整文件名。文档中的网络地址不会触发下载。

## What you can read · 可阅读的内容

| Files · 文件 | Preview | 预览方式 |
| --- | --- | --- |
| PDF | Original pages in the PDF reader. Text search needs a text layer. | PDF 阅读器显示原始页面。文字搜索需要文本层。 |
| Markdown, TeX | Headings, paragraphs, code blocks, basic Markdown tables and local images. KaTeX renders supported formulas. Custom packages and macros may require the original PDF. | 显示标题、段落、代码块、简单的 Markdown 表格与本地图片。用 KaTeX 渲染支持的公式。含自定义宏包或命令时建议同时导入编译好的 PDF。 |
| Word `.docx` | Main text, simple tables, embedded raster images and common equations such as fractions and powers. Complex page layout and some equations can lose structure. | 显示正文、简单表格、内嵌位图以及分式、乘方等常见公式。复杂版式和部分公式可能丢失结构。 |
| Excel `.xlsx` | Visible worksheets, row numbers and column letters. Cells show raw cached values or formula text. Dates can appear as numbers. No recalculation or macros. | 显示可见工作表、行号和列标。单元格显示原始缓存值或公式文本，日期可能以数字呈现。不会重算或运行宏。 |
| CSV, TSV | Quoted fields can contain line breaks and separators. A chart appears when the first two columns have text headings and at least three complete numeric pairs with increasing first values and a varying second column. | 加引号的字段支持换行与分隔符。前两列有文字表头和至少三组完整数值，且第一列递增、第二列有变化时显示曲线。 |
| Code, `.ipynb` | Read source lines and notebook cells. Includes Python, JavaScript, TypeScript, C/C++, Java, Go, Rust, R, Julia and SQL. Notebook outputs and metadata stay out of the preview. No code runs. | 按源代码行或笔记本单元阅读。支持 Python、JavaScript、TypeScript、C/C++、Java、Go、Rust、R、Julia 和 SQL 等。预览不显示笔记本输出和元数据，不执行代码。 |
| TXT, JSON, JSONL, LOG, RST, BIB | Read as text. Small JSON files are indented when this preserves the original values and key order. | 按文本阅读。若能保留原始值和键的顺序，小型 JSON 文件会自动缩进。 |
| PNG, JPEG, WebP, GIF | Standalone images and images embedded in supported documents. | 可单独查看，也可作为支持的文档中的插图。 |

## Limits and sharing · 限制与分享

Text and code files can be up to 12 MiB each. Use UTF-8 or UTF-16 with a byte-order mark. Source previews accept up to 35,000 lines and 1,000 notebook cells. Images and Office files can be up to 32 MiB each. Use unencrypted Office Open XML files. Convert older `.doc` or `.xls` files before importing.

每份文本或代码文件上限为 12 MiB，支持 UTF-8 或带字节顺序标记的 UTF-16。代码预览最多支持 35,000 行和 1,000 个笔记本单元。图片和 Office 文件每份上限为 32 MiB。请使用未加密的 Office Open XML 文件，旧版 `.doc` 或 `.xls` 需先转换。

Long text previews show up to 1.2 million characters. Table previews show up to 32 worksheets, 3,000 rows per table, 100 columns and 60,000 cells in total per file. Check the original file for exact values, omitted content and formatting.

长文本预览最多显示 120 万个字符。每份文件的表格预览最多显示 32 个工作表、每表 3,000 行和 100 列，总计不超过 60,000 个单元格。精确数值、未显示的内容和版式请核对原文件。

**Check the original before sharing.** Exported originals can still contain hidden cells, document properties, notebook outputs and material beyond the preview. Remove private content from the source first.

**分享前请检查原件。** 导出的原文件仍可能包含隐藏单元格、文档属性、笔记本输出及超出预览范围的内容。请先从源文件中移除隐私信息。
