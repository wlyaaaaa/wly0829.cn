# 手册内容与交付

共用页眉的「手册」打开 [快捷键](../site-v2/first-layer/guides-page/content/shortcuts.json)，样式和交互按[页内说明](../site-v2/first-layer/guides-page/AGENTS.md)。第一版每篇一个 JSON 文件，后续扩展见[手册设计总纲](design/guides-blueprint.md)。公开部分放在 `site-v2/first-layer/guides-page/content/`，本人稿放在本机私有目录，用环境变量 `WLY_PRIVATE_GUIDES_DIR` 指向它。

| 档位 | 公开目录 | 本人稿目录 |
| --- | --- | --- |
| D | 完整稿 | 不需要另一份 |
| C | 可公开的改写稿 | 同 `slug`、同档位的原文，写明改写处 |
| B | 标题、用途 `summary` 等公开信息，不放 `sections` | 同 `slug`、同档位的完整正文 |
| A | 不放任何记录 | 整篇放在这里 |

公开稿按文件名排序，`shortcuts` 固定排第一，网址为 `/guides/`。其余公开篇目有独立的 `/guides/<slug>/`。本人设备核对成功后才从目录读到 A，地址为 `/guides/#guide=<slug>`。B、C 的本人稿可沿用公开元信息，必须另给正文。没有私有输入时仍可组装公开稿，该篇不会把公开内容当作本人原文。

## 添一篇普通手册

下面是一份分节示例。每节的 `markdown` 支持段落、有序步骤、无序清单和表格，原始 HTML 按文字处理。章节标题会自动进入左栏。

```json
{
  "slug": "example-notes",
  "title": "整理文件",
  "visibility": "D",
  "summary": "给文件统一命名，方便以后查找。",
  "updated_at": "2026-12-23",
  "devices": ["desktop", "laptop"],
  "sections": [
    {"title": "开始前", "markdown": "先确认要整理的文件夹。"},
    {"title": "按日期命名", "markdown": "1. 保留原文件扩展名。\n2. 在名称前加上日期。"}
  ]
}
```

- `slug` 用小写英文字母、数字和中间的连字符。核对日期按北京时间写。无设备限制可不填 `devices`。快捷键分节用 `shortcuts` 数组，每条含 `keys`、`text` 和 `device`，一组同时按的键用一个数组，有多种按法就放多个数组。设备取 `desktop`、`laptop` 或 `both`。
- B 可在公开稿给 `item_count` 和 `subject`，说明隐藏的条数和主题。不填条数时只说明是什么正文。C 在有改写的段落所属节标 `"rewritten": true`，两版各标对应处。也可用本人稿的 `public_diff_note` 点出改写位置。

## 组装与安装

按[构建说明](publish-and-scan.md)运行 `npm run build`。本人包单独写入 `.publish/private/owner-guide-pages/`（可用 `WLY_OWNER_GUIDES_OUT` 指定），同内容写到 `G-<12 位内容摘要>.json` 和 `current.json`。构建回执的 `owner_guides` 记录版号、文件路径和 SHA-256。公开成品命中缓存时，仍从本轮配套输入组装本人包。包内 `catalog` 是目录，`pages` 用 `slug` 索引正文，格式为 `wly.owner-guides.v1`。

正式发布采用本轮整套手册并完成公网回读后，发布器校验本人包并原子替换电脑服务的版本文件，最后原子替换 `current.json`。预演及规则日更不装手册。配对设备读 `guides/catalog` 后按返回的版号读 `guides/item/<slug>?version=<version>`。只在当前页面使用本人正文，不把它写进浏览器缓存或静态站。

运行 `python -B -X utf8 site-v2/first-layer/guides-page/test_guides.py` 可在临时目录验证四档和安装，不改电脑服务。
