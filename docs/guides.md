# 手册内容与交付

共用页眉的「手册」默认打开[《如何和我的 AI 协作》](../site-v2/first-layer/guides-page/content/command-my-ai/guide.json)（`/guides/`，`/guides/command-my-ai/` 跳回首页）；[《台式机与笔记本快捷键》](../site-v2/first-layer/guides-page/content/shortcuts.json)位于 `/guides/shortcuts/`，旧首页 `#part-01`–`#part-06` 自动跳转至快捷键对应章节。内容和外观按[手册设计总纲](design/guides-blueprint.md)及[页内说明](../site-v2/first-layer/guides-page/AGENTS.md)。公开部分放在 `site-v2/first-layer/guides-page/content/`，本人稿及其图片放在本机私有目录，用环境变量 `WLY_PRIVATE_GUIDES_DIR` 指向它。

协作册按常规分工生成，`content/command-my-ai/sync_from_roster.py` 编排行列、档位和接手条件，`evidence.py` 保存每行的来源、日期、档位、分数和适用范围。组合档、间接对照和未测档分开写。按[页内说明](../site-v2/first-layer/guides-page/AGENTS.md)更新后，构建将本册公开的逐节复制稿和行内依据放在同目录的 `readings.js`，在 `guides.js` 启动前随正文载入。无脚本仍可阅读总表、五节正文、场景和后台明细。其余册与设备版沿用原来的正文交付方式。

| 档位 | 公开目录 | 本人稿目录 |
| --- | --- | --- |
| D | 完整稿 | 不需要另一份 |
| C | 可公开的改写稿 | 同 `slug`、同档位的原文，写明改写处 |
| B | 标题、用途 `summary` 等公开信息，不放正文、样式或资源 | 同 `slug`、同档位的完整正文 |
| A | 不放任何记录 | 整篇放在这里 |

长期手册按清单里的正整数 `order`（访客视角价值）排序，省略时以默认册开头、其余按 `slug` 排；临时手册排在长期手册之后，归档手册排在目录最底端，各自用细分隔线区隔。入口始终是 `/guides/`，其余公开篇目各有 `/guides/<slug>/`。配对设备才从本人目录读到 A，地址为 `/guides/#guide=<slug>`。B、C 的本人稿可沿用公开元信息，须另给正文。

构建优先读 `WLY_PRIVATE_GUIDES_DIR` 指定的目录，路径无效或缺稿即报错。未指定时自动读登记的私有配套库；从该库的 `origin/main` 临时补齐缺册，不改工作区。除公开目录登记的 B、C 档外，配套库或现用本人包登记的 A 档也必须齐全（明确退役除外）；缺稿就停止构建。只需公开稿时，不设原稿目录并设 `WLY_ALLOW_PUBLIC_ONLY_GUIDES=1`；构建记录的 `owner_guides.missing_restricted` 只列公开目录可见的缺稿。纯公开包始终标记 `installable: false`，即使这份清单为空，也不替换本地或电脑服务的 `current.json`。

## 一册一个目录

公开稿和本人稿都支持 `<slug>/guide.json`，也可沿用 `<slug>.json`。同一侧不能重复登记。正文由 `layout` 选宽度。

| 值 | 打开后 |
| --- | --- |
| `standard`（未填时） | 左目录、中正文、右侧元信息与手册列表 |
| `wide` | 左侧轻目录与右侧宽卡；默认协作手册与快捷键册用这一种，快捷键页在标题细眉下保留「全部 / 台式机 / 笔记本」筛选 |
| `canvas` | 居中宽卡，最宽 1200 像素，无侧栏 |

现有 8 册用后两种布局。「全部手册 ▾」在标题下细眉最左侧，右边依次是档位、可选「临时」或「已归档」签、核对日期和适用设备。两版都由 `guides.css` 统一章节标题、浅灰编号、常显的「复制给 AI」胶囊和子卡片边框、圆角与阴影。局部样式只安排图文和控件位置。手册白卡用不透明 `#fffefb`；与原理、规则共用的柔光在页面底层，只从留白处透出。

独立目录可放 `body.html`，或用 `body_file` 指定本册内的其他正文文件，读入 `body_html`。可只放这段自由正文，也可在后面接 `sections`。图解、SVG、表格和文章可以混用。用 `style_file` 指向例如 `body.css`，组装会将样式限制在 `.guide-body[data-slug="<slug>"]` 内。只接入审过的可信内容，别把外部输入直接拼进 HTML。

本册图片放在 `assets/`，正文和样式里按 `assets/parts.svg` 这样的相对路径引用，文件名中的空格写成 `%20`。D 和 C 公开稿的资源组装到 `/guides/<slug>/assets/`，随全站改写为 OSS 地址。A、B、C 本人稿里的本地图片直接编入本人包，用 `src`、`srcset`、`href`、`poster` 或 CSS 的 `url()` 引用，不在公开目录里放私有资源、图内文字、文件名或替代说明。

## 交互图解

第 3–8 册各自从 [interactions](../site-v2/first-layer/guides-page/interactions/) 取同册名的 `.js` 和 `.css`，组装成该册独用的两个资源。脚本是函数体，`body` 指向当前正文，`api.owner` 表示正在显示本人稿，`api.onCleanup` 登记重绘前要撤下的监听。换版后重读正文节点。两版中不同的细节从当前稿取，公开资源只写公开内容。脚本未加载时仍可直接读原文。

目录与外部链接继续用原章节 ID。标有 `data-demo` 的示意控件不随正文复制，有 `data-copy-text` 的章节用专门的文字稿。快捷键的 `guide-filter` 事件让键盘、清单和复制内容跟随同一设备。夜之城按所选路线加载一张图，剧透折叠时不复制其内容。BIOS 勾选只留在当前页面，不代表电脑已经改好。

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
- `maintenance` 与 `watch_sources` 只给 AI 和[网站更新](update.md)看，不渲染进网页，也不进公开正文：`maintenance` 取 `"frozen"`（软冻结：不主动翻修，但每轮「更新网页」必顺手一眼过，显错直修、过时或需拍板提醒本人，不跳过）或 `"on_change"`（省略默认）；`on_change` 手册用 `watch_sources` 字符串数组列出主要关联的仓库、模块或规则名作为快速索引（公开清单里只写可公开的名称，涉及私有源头的留在本人稿 `guide.json`）。每轮「更新网页」必核全部非 `frozen` 且未归档册（`tools/update.py ranges` 自动输出「手册核对清单」并默认跳过 `archived` 册，`renames` 扫非 `frozen` 且未归档册；`frozen` 软冻结册按上述口径每轮顺手一眼过，不跳过），不因变更未写进 `watch_sources` 就漏核；B/C/A 册事实变动时同步更新公开稿与本人稿（`WLY_PRIVATE_GUIDES_DIR`）。册内如有同步脚本（`sync_*.py`，支持 `--check`），组装与构建会只读检查过期并输出「手册同步提示」与回执 `guide_sync_notes`，不直接改原件。
- 节内可另给 `html`、`copy_text`。自由正文用带标题的 `<section>` 或 `<div data-copy-section="检查结果">`，纯图或 SVG 把文字底稿放进 `data-copy-text`。点标题右侧「复制给 AI」会先写手册名、适用设备或版本、核对日期和节标题，再空一行写文字底稿，未给底稿则取该节可读文字。

平时在当前任务范围、原公开边界和已有授权内，AI 发现已有手册缺实用步骤、做法失效或遇到新坑，可直接完善相应小节，同步相关文字底稿、B/C/A 双稿和核对日期。`frozen` 软冻结册不主动翻修，但每轮「更新网页」仍顺手一眼过（显错直修、过时或需拍板提醒本人，不跳过）；已归档（`archived`）册通常不再维护（仅本人点名或确有必要时再动）。`watch_sources` 只作关联源头索引，不限制平时顺手完善，也不作为「更新网页」跳过核对的门槛。

## 临时手册、归档手册和资料锁

临时册写 `"temporary": true` 和完成判据 `done_when`。有 `temporary_note` 时在正文下显示这句提示，否则显示完成判据。

**默认归档为「归档手册」（不删步骤）：** 不论是临时手册办妥核实，还是任意手册因流程换代、停用、封盘等不再活跃，默认都不删除原步骤，而是在该册 `guide.json` 写入 `"archived"` 对象（同时保留 `"temporary": true` 时以 `"archived"` 为准，页面自动收起「临时」签与临时提示）：

```json
"archived": {
  "at": "2026-12-31",
  "reason": "由当时的 AI 按实情写一句归档理由（不写死「已完成」）",
  "archive_ref": "可选，例如 E:\\PCConfig\\docs\\recovery\\bios-settings.md"
}
```

- 三个子字段均可选，同时兼容旧字段名 `done_at`（回退 `at`）与 `summary`（回退 `reason`）；归档理由由当时的 AI 按真实情况自行撰写（办妥、停用、换代、封盘均可），模板不写死「已完成」，省略 `reason` 时退回中性提示「已归档，通常不再维护。」；
- 归档时 AI 可顺带把最终结果、实测变化或收尾说明更新进这本手册正文与 `updated_at`；
- 归档手册保留完整网址 `/guides/<slug>/`、目录入口（排在目录最底端，与长期和临时手册分隔并挂暖灰「已归档」签）、正文、图解、交互与资源，并在正文上方显示 `.archived-note` 横幅；本人包（`guides/catalog`、`guides/item/<slug>`）同样保留；
- 归档后默认**通常不再维护**（每轮「更新网页」`tools/update.py ranges` 与 `renames` 默认跳过，仅本人点名或确有必要时再动；区别于 `frozen` 软冻结册的每轮顺手一眼过）。

**彻底撤下（旧版 `retired`，仅明确要求移除正文时使用）：** 若本人取消不再做或明确要求撤除旧步骤，才撤下本人稿并在原公开清单写 `"retired": {"done_at":"2026-12-23","summary":"已完成设置","archive_ref":"设备说明第三节"}`。重建后目录和本人包移除这本，旧网址只显示归档短卡，不带旧步骤和资源；短卡保留 30 天后移除清单并随站更新，A 档不建公开短卡。

本人包的目录和正文都带布尔值 `requires_privacy_unlock`。A、B、C 默认需要资料解锁，D 默认不需要。纯设备册可显式写 `false`，配对仍须有效。本人稿有明确值时以本人稿为准。电脑服务在目录项给 `privacy_locked: true` 或单篇返回 403 且 `error` 为 `privacy_locked` 时，隐藏受锁的 A，B 回到遮罩，C 回到公开改写稿，提示解锁后查看。下次读到解锁状态再取原文。

## 组装与安装

按[构建说明](publish-and-scan.md)运行 `npm run build`。本人包单独写入 `.publish/private/owner-guide-pages/`（可用 `WLY_OWNER_GUIDES_OUT` 指定），同内容写到 `G-<12 位内容摘要>.json` 和 `current.json`。构建回执的 `owner_guides` 记录版号、文件路径和 SHA-256。公开成品命中缓存时，仍从本轮配套输入组装本人包。包内 `catalog` 是目录，`pages` 用 `slug` 索引正文，格式为 `wly.owner-guides.v1`。

正式发布采用本轮整套手册并完成公网回读后，发布器校验本人包并原子替换电脑服务的版本文件，最后原子替换 `current.json`。预演及规则日更不装手册。配对设备读 `guides/catalog` 后按返回的版号读 `guides/item/<slug>?version=<version>`。只在当前页面使用本人正文，不把它写进浏览器缓存或静态站。

运行 `python -B -X utf8 site-v2/first-layer/guides-page/test_guides.py` 可在临时目录验证四档和安装，不改电脑服务。
