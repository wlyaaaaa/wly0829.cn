# 手册 /guides/

查台式机、笔记本的快捷键和其他操作手册。内容格式、配套原文和构建见[手册内容与交付](../../../docs/guides.md)，新建手册和扩展布局见[手册设计总纲](../../../docs/design/guides-blueprint.md)。

## 已定

- 2026-12-23，HB1223LAYOUT=A。共用页眉左栏末尾「项目」后加「手册」，默认打开「台式机与笔记本快捷键」。根首页原画、按钮均保持原样。
- 沿用规则页的暖白纸底、动效和三栏。标题居中，左边是随阅读标记的编号目录，中间是细线分行的单列清单，右边显示可见范围、核对日期、适用设备和全部可见手册。快捷键整组做一枚浅色键帽，右侧标设备。
- 快捷键标题下只有「全部」「台式机」「笔记本」三枚胶囊，默认全部。选一台时保留双机快捷键，隐藏空章节和对应目录，保留原编号。普通文章不放设备筛选。
- 2026-12-23，HB1223VIS=A。D 全公开不挂签。C 公开改写，标「公开版」「部分内容已对外改写」和「已改写」，本人版注明改写处。B 只公开用途，目录标「正文隐藏」，中栏用无正文的模糊底纹与紫签说明。A 只在本人目录出现，标「仅本人」。版本按钮、配对和访客弹窗沿用规则页，断连或切到公开版立即退回公开稿，原来读 A 时回到默认手册。
- 定稿图目录为 `E:\Cache\Antigravity\Temp\e4113b38\design-mockups\`。版式见 `mockup-plan-a-v1.png`，受限样式见 `mockup-visibility-bc-v2.png`，规则页参照见 `ref-rules-owner.png`。快捷键条目以已核对的 [JSON](content/shortcuts.json) 为准。
- 2026-12-23，G1=A。三栏是默认的 `layout: "standard"`。宽画布配左轻目录用 `wide`，无侧栏居中宽卡用 `canvas`。后两种的「全部手册 ▾」固定在标题下细眉最左边，后接档位、临时签、核对日期和设备。对应定稿图为 `E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-wide-v1.png`、`E:\Cache\Antigravity\Temp\a6cede66\design-mockups\mockup-after-temp-bios-v1.png`，下拉位置以补充定案为准。
- 每册在 `content/<slug>/guide.json` 独立登记，兼容原单文件。可配 `body.html` 或 `body_file`、局部 `style_file`、`assets/`，也可用分节的 `markdown`、`shortcuts`、`html`。章节用固定 `id`，A 链接保留 `#guide=<slug>&part=<id>`。带标题的节和 `[data-copy-section]` 自动挂「复制给 AI」，附手册名、适用范围、日期和节名，图解提供 `copy_text` 或 `data-copy-text`。
- 临时手册 `temporary` 置顶，柔和琥珀签专用。写清完成判据 `done_when`，可给提示 `temporary_note`。核实后原任务写 `retired`，目录和本人包撤下，原公开地址留归档卡 30 天。
- `requires_privacy_unlock` 在 A、B、C 默认开启，D 默认关闭，非隐私设备册可明确关闭。电脑服务报 `privacy_locked` 时收起受锁的原稿，提示解锁，B、C 仍有原公开稿。仅本人可见用紫色。本人资源和正文一起隔离。
- `maintenance`（`frozen` 冻住 / `on_change` 默认改源头才更）与 `watch_sources` 仅存于清单供 AI 和 `docs/update.md` 识别，不显示在页面上，也不写入公开正文；满 30 天的 `retired` 归档清单由「更新网页」顺手清理。

## 不许做

不加搜索框，不另做手机布局，不关闭动效。A 的标识、标题和正文不得进公开仓库或成品，公开页面不留入口、占位或提示。B、C 的本人原文也不随站发布。

## 还没定

暂无。
