# 手册内容与交付

共用页眉的「手册」打开 [快捷键](../site-v2/first-layer/guides-page/content/shortcuts.json)。内容和外观按[手册设计总纲](design/guides-blueprint.md)及[页内说明](../site-v2/first-layer/guides-page/AGENTS.md)。公开部分放在 `site-v2/first-layer/guides-page/content/`，本人稿及其图片放在本机私有目录，用环境变量 `WLY_PRIVATE_GUIDES_DIR` 指向它。

| 档位 | 公开目录 | 本人稿目录 |
| --- | --- | --- |
| D | 完整稿 | 不需要另一份 |
| C | 可公开的改写稿 | 同 `slug`、同档位的原文，写明改写处 |
| B | 标题、用途 `summary` 等公开信息，不放正文、样式或资源 | 同 `slug`、同档位的完整正文 |
| A | 不放任何记录 | 整篇放在这里 |

临时手册排前面，常规手册以 `shortcuts` 开头，其余按 `slug` 排。入口始终是 `/guides/`，其余公开篇目各有 `/guides/<slug>/`。配对设备才从本人目录读到 A，地址为 `/guides/#guide=<slug>`。B、C 的本人稿可沿用公开元信息，须另给正文。没有私有输入时仍可组装公开稿。

## 一册一个目录

公开稿和本人稿都支持 `<slug>/guide.json`，也可沿用 `<slug>.json`。同一侧不能重复登记。正文由 `layout` 选宽度。

| 值 | 打开后 |
| --- | --- |
| `standard`（默认） | 左目录、中正文、右侧元信息与手册列表，快捷键页保持原样 |
| `wide` | 左侧轻目录与右侧宽画布 |
| `canvas` | 居中宽卡，最宽 1200 像素，无侧栏 |

后两种把「全部手册 ▾」放在标题下单行细眉的最左侧，右边依次是档位、可选临时签、核对日期和适用设备。2026-12-23 的 G1 定稿图分别为 `E:\Cache\Antigravity\Temp\e4113b38\design-mockups\mockup-plan-a-v1.png`、`E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-wide-v1.png` 和 `E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-temp-bios-v1.png`。细眉以左侧切换的补充定案为准。

独立目录可放 `body.html`，或用 `body_file` 指定本册内的其他正文文件，读入 `body_html`。可只放这段自由正文，也可在后面接 `sections`。图解、SVG、表格和文章可以混用。用 `style_file` 指向例如 `body.css`，组装会将样式限制在 `.guide-body[data-slug="<slug>"]` 内。只接入审过的可信内容，别把外部输入直接拼进 HTML。

本册图片放在 `assets/`，正文和样式里按 `assets/parts.svg` 这样的相对路径引用，文件名中的空格写成 `%20`。D 和 C 公开稿的资源组装到 `/guides/<slug>/assets/`，随全站改写为 OSS 地址。A、B、C 本人稿里的本地图片直接编入本人包，用 `src`、`srcset`、`href`、`poster` 或 CSS 的 `url()` 引用，不在公开目录里放私有资源、图内文字、文件名或替代说明。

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
    {"id": "before", "title": "开始前", "markdown": "先确认要整理的文件夹。"},
    {"title": "按日期命名", "markdown": "1. 保留原文件扩展名。\n2. 在名称前加上日期。"}
  ]
}
```

- `slug` 用小写英文字母、数字和中间的连字符。核对日期按北京时间写。无设备限制可不填 `devices`。快捷键分节用 `shortcuts` 数组，每条含 `keys`、`text` 和 `device`，一组同时按的键用一个数组，有多种按法就放多个数组。设备取 `desktop`、`laptop` 或 `both`。
- B 可在公开稿给 `item_count` 和 `subject`，说明隐藏的条数和主题。不填条数时只说明是什么正文。C 在有改写的段落所属节标 `"rewritten": true`，两版各标对应处。也可用本人稿的 `public_diff_note` 点出改写位置。
- 章节 `id` 符合 `^[a-z0-9][a-z0-9-]{0,63}$`，同册不重复。省略时按次序生成 `part-01` 等，需长期直达的节写固定值。普通链接如 `/guides/example-notes/#before`，A 档用 `/guides/#guide=<slug>&part=before`。
- `maintenance` 与 `watch_sources` 只给 AI 和[网站更新](update.md)看，不渲染进网页，也不进公开正文：`maintenance` 取 `"frozen"`（冻住，每周更新网页彻底跳过，仅本人点名才动）或 `"on_change"`（省略默认，仅关联源头实质变动时顺手核对受影响节）；`on_change` 手册用 `watch_sources` 字符串数组列出关联的仓库、模块或规则名（公开清单里只写可公开的名称，涉及私有源头的留在本人稿 `guide.json`）。
- 节内可另给 `html`、`copy_text`。自由正文用带标题的 `<section>` 或 `<div data-copy-section="检查结果">`，纯图或 SVG 把文字底稿放进 `data-copy-text`。点标题右侧「复制给 AI」会先写手册名、适用设备或版本、核对日期和节标题，再空一行写文字底稿，未给底稿则取该节可读文字。快捷键页悬停在节内或键盘聚焦时显示按钮。

## 临时手册和资料锁

临时册写 `"temporary": true` 和完成判据 `done_when`。有 `temporary_note` 时在正文下显示这句提示，否则显示完成判据。原任务核实办妥后归档结果，撤下本人稿，在原公开清单写 `"retired": {"done_at":"2026-12-23","summary":"已完成设置","archive_ref":"设备说明第三节"}`。重建后目录和本人包移除这本，旧网址只显示归档短卡，不带旧步骤和资源。原任务保留短卡 30 天后移除清单并随站更新。A 档不建公开短卡。

本人包的目录和正文都带布尔值 `requires_privacy_unlock`。A、B、C 默认需要资料解锁，D 默认不需要。纯设备册可显式写 `false`，配对仍须有效。本人稿有明确值时以本人稿为准。电脑服务在目录项给 `privacy_locked: true` 或单篇返回 403 且 `error` 为 `privacy_locked` 时，隐藏受锁的 A，B 回到遮罩，C 回到公开改写稿，提示解锁后查看。下次读到解锁状态再取原文。

## 组装与安装

按[构建说明](publish-and-scan.md)运行 `npm run build`。本人包单独写入 `.publish/private/owner-guide-pages/`（可用 `WLY_OWNER_GUIDES_OUT` 指定），同内容写到 `G-<12 位内容摘要>.json` 和 `current.json`。构建回执的 `owner_guides` 记录版号、文件路径和 SHA-256。公开成品命中缓存时，仍从本轮配套输入组装本人包。包内 `catalog` 是目录，`pages` 用 `slug` 索引正文，格式为 `wly.owner-guides.v1`。

正式发布采用本轮整套手册并完成公网回读后，发布器校验本人包并原子替换电脑服务的版本文件，最后原子替换 `current.json`。预演及规则日更不装手册。配对设备读 `guides/catalog` 后按返回的版号读 `guides/item/<slug>?version=<version>`。只在当前页面使用本人正文，不把它写进浏览器缓存或静态站。

运行 `python -B -X utf8 site-v2/first-layer/guides-page/test_guides.py` 可在临时目录验证四档和安装，不改电脑服务。
