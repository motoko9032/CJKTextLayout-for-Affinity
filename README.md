# CJKTextLayout-for-Affinity

Affinity 桌面版 CJK 排版脚本库，帮助处理中日韩文字与西文、数字、标点之间的字距、标点宽度和字体分配。

- 目标平台：Affinity by Canva 桌面版，Scripting API 3.3.x
- 支持系统：macOS、Windows
- 许可：MIT

## 项目结构

```text
.
├── Affinity_CJK_Typography_Toolkit.js  # CJK/西文边界与相邻标点 Tracking
├── PunctuationStyles.js                # 全角式、开明式、半角式标点宽度
├── CompositeFont.js                    # 按段落样式分配字符集字体
├── LICENSE
├── README.md                           # 中文入口
└── docs/
    ├── SCRIPT_LIBRARY.md               # 脚本库总览、版本和行为说明
    ├── README.en.md                    # English documentation
    └── README.ja.md                    # 日本語ドキュメント
```

脚本作为独立入口保留在仓库根目录，便于直接从 Affinity 脚本浏览器运行；每个脚本均可单独下载，不需要构建或安装依赖。`docs/SCRIPT_LIBRARY.md` 是脚本清单和行为说明的集中入口。

## 脚本库

| 脚本 | 当前版本 | 用途 |
| --- | ---: | --- |
| [`Affinity_CJK_Typography_Toolkit.js`](Affinity_CJK_Typography_Toolkit.js) | 0.8.5 | 调整 CJK/ASCII 字母数字交界的 Tracking，并压缩相邻中日韩标点。 |
| [`PunctuationStyles.js`](PunctuationStyles.js) | 0.1.1 | 将中文标点设为全角式、开明式或半角式。 |
| [`CompositeFont.js`](CompositeFont.js) | 0.1.0 | 按段落样式，为 CJK 文字、西文数字和中日韩标点分别指定字体。 |

- [脚本库总览与功能说明](docs/SCRIPT_LIBRARY.md)
- [English documentation](docs/README.en.md)
- [日本語ドキュメント](docs/README.ja.md)

## 安装与运行

1. 下载需要的 `.js` 文件，放到 Affinity 可访问的位置。
2. 在 Affinity 桌面版中打开目标文档，再通过脚本浏览器运行脚本。
3. 按脚本对话框选择处理范围、排版方式或字体，然后检查结果。

这些脚本不是 Node.js 命令行程序，不需要 `npm install` 或打包步骤；请在 Affinity 的脚本环境中运行。Composite Font 使用的字体必须已安装在系统中。格式修改可通过 Affinity 的撤销命令恢复。

## 当前脚本行为

- **CJK Regex Tracking 0.8.5**：有实际文字选区时只处理选中字符；否则扫描页面和 SDK 可访问的母版页。写入前会显示预扫描结果并要求确认。
- **CJK Punctuation Width 0.1.1**：处理实际文字选区或整份文档；提供全角式、开明式、半角式，以及左配对标点和相邻句末点号选项。
- **Composite Font 0.1.0**：可按段落样式或全部段落样式处理；未选择字体的字符集保持不变，并可选择尽量保留现有字重/斜体。

脚本行为、匹配范围、限制和诊断说明见[脚本库文档](docs/SCRIPT_LIBRARY.md)。Affinity SDK 的母版页可访问性、节点编辑状态及文档结构可能影响个别对象的处理结果；运行后请检查控制台诊断和版面。

## 许可证

MIT License，详见 [`LICENSE`](LICENSE)。
