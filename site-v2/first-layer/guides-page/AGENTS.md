# 手册 /guides/

查 AI 协作、双机快捷键和其他操作手册。内容格式、配套原文和构建见[手册内容与交付](../../../docs/guides.md)，新建手册和扩展布局见[手册设计总纲](../../../docs/design/guides-blueprint.md)。

## 已定

- 共用页眉左栏末尾「项目」后是「手册」，默认打开《如何和我的 AI 协作》（`command-my-ai`，D，`/guides/`）。原册名地址保留章节跳回首页。快捷键在 `/guides/shortcuts/`，旧首页的 `#part-01` 到 `#part-06` 仍跳到对应节。根首页原画、按钮均保持原样。
- 2026-12-24，V1、S1、S2、S3 均选 A。协作册用统一外壳，三幅代码图不写型号与实时数字，按钮四问默认第二句。九个型号分三行排，换代先撤下对应旧实测。改 `content/command-my-ai/template.html` 后运行同目录 `sync_from_roster.py` 生成正文和复制稿，`--check` 只读。清单常规分工变化时，对照型号、后台任务、场景、能力说明复核正文，再用 `--accept-routing` 更新 `guide.json` 的 `roster_routing_sha`；不把它显示在网页上。
- 2026-12-23，U1=A。8 册共用宽卡和标题下细眉。快捷键用 `wide`，左边是随阅读标记的编号目录，右侧宽卡里清单用细线分行，整组按键做一枚浅色键帽，右侧标设备。切换手册用细眉下拉，不再另列右栏。两版统一用 `guides.css` 的章节标题、浅灰编号、常显「复制给 AI」胶囊和子卡圆角、边框、阴影，各册保留专用图解、表格和手机竖图。
- U2=A。手册、规则、原理及项目和技能列表共用底层大柔光，留白处能看清颜色缓慢流动；规则与原理页无正文白卡，整层自然放淡以兼顾平滑过渡与长文易读。手册卡片是完全不透明的暖白 `#fffefb`。不在字或卡片上叠彩色光斑。
- 快捷键标题下只有「全部」「台式机」「笔记本」三枚胶囊，默认全部。选一台时保留双机快捷键，隐藏空章节和对应目录，保留原编号。普通文章不放设备筛选。
- 2026-12-23，HB1223VIS=A。D 全公开不挂签。C 公开改写，标「公开版」「部分内容已对外改写」和「已改写」，本人版注明改写处。B 只公开用途，目录标「正文隐藏」，中栏用无正文的模糊底纹与紫签说明。A 只在本人目录出现，标「仅本人」。版本按钮、配对和访客弹窗沿用规则页，断连或切到公开版立即退回公开稿，原来读 A 时回到默认手册。
- 快捷键版式和章节样式参照 `after-shortcuts-unified-v1.png`、`after-unified-inner-clean-v1.png`，受限样式见 `mockup-visibility-bc-v2.png`。快捷键条目以已核对的 [JSON](content/shortcuts.json) 为准。
- 2026-12-23，G1=A。三栏是默认的 `layout: "standard"`。宽画布配左轻目录用 `wide`，无侧栏居中宽卡用 `canvas`。后两种的「全部手册 ▾」固定在标题下细眉最左边，后接档位、临时签、核对日期和设备。对应定稿图为 `E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-wide-v1.png`、`E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-temp-bios-v1.png`，下拉位置以补充定案为准。
- 每册在 `content/<slug>/guide.json` 独立登记，兼容原单文件。可配 `body.html` 或 `body_file`、局部 `style_file`、`assets/`，也可用分节的 `markdown`、`shortcuts`、`html`。章节用固定 `id`，A 链接保留 `#guide=<slug>&part=<id>`。带标题的节和 `[data-copy-section]` 自动挂「复制给 AI」，附手册名、适用范围、日期和节名，图解提供 `copy_text` 或 `data-copy-text`。
- 长期手册按清单显式正整数 `order`（访客视角价值）排序，不按文件名乱排；临时手册 `temporary` 排在目录最底端并用细分隔线与长期手册区隔，柔和琥珀签专用。写清完成判据 `done_when`，可给提示 `temporary_note`。核实后原任务写 `retired`，目录和本人包撤下，原公开地址留归档卡 30 天。
- `requires_privacy_unlock` 在 A、B、C 默认开启，D 默认关闭，非隐私设备册可明确关闭。电脑服务报 `privacy_locked` 时收起受锁的原稿，提示解锁，B、C 仍有原公开稿。仅本人可见用紫色。本人资源和正文一起隔离。
- U3=A。平时在当前任务范围、原公开边界和已有授权内，AI 发现已有手册漏掉实用步骤、做法失效或遇到新坑，可直接顺手完善（B/C/A 双稿同更），`frozen` 册除外。`maintenance` 与 `watch_sources` 只供 AI 和「更新网页」盘点用，不在页面显示。每轮「更新网页」必核全部非 `frozen` 册（`tools/update.py ranges` 输出清单并核册内同步脚本，`renames` 一并扫非 `frozen` 册），顺手核临时册完成判据并清理满 30 天的 `retired` 归档清单。组装与构建只读检查 `sync_*.py --check` 并输出提示，不改原件。

## 不许做

不加搜索框，不另做手机布局，不关闭动效。A 的标识、标题和正文不得进公开仓库或成品，公开页面不留入口、占位或提示。B、C 的本人原文也不随站发布。

## 还没定

暂无。
