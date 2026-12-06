# wly0829.cn project rules

This repository is public. Every tracked file must be suitable for an unknown
visitor to read, clone and quote. The website itself is primarily the owner's
personal AI collaboration workspace; public presentation is secondary.

- **是什么：** 本人的个人网站 wly0829.cn。讲解页、首页和实况前端的现役源码在 `site-v2/`，实况入口是 `/live/`。
- **入口：** [README](README.md) 说明如何配齐本机输入并用 `npm run build` 组装 `dist/`。[发布与扫描](docs/publish-and-scan.md) 说明如何用同一成品预览、验收和发布。本人说“更新网站”或“更新网页”（同义）才跑 [按需更新](docs/update.md)，每次盘点全站、按变化选页；项目完善与修毛病、发 QA 版各按自己的任务推进。
- **不做什么、归谁：** 驾驶舱数据归 PCConfig 状态服务；全局规则归 `.agents`。按需更新时发现别的项目的问题，照[顺带看到的事](docs/update.md#十顺带看到的事)办理。

## 做什么之前先读哪份

| 做什么 | 先读哪份 |
| --- | --- |
| 配齐本机输入、从工作副本组装 | `README.md` |
| 本人说“更新网页”或“更新网站”（盘点全站、按变化选页，不是改某一页） | `docs/update.md` |
| 预览、验收、发版或回读 | `docs/publish-and-scan.md` |
| 改产品、文案、公开内容或项目范围 | `docs/design/panel-content-contract.md` |
| 改布局、按钮、导航或实况交互 | 先读 `docs/design/panel-content-contract.md`，再读 `docs/design/layout-and-interaction.md` |
| 查实况来源、刷新或构建与发布回执的登记 | `docs/live.md` |
| 核对实况里保留的手写说明 | `docs/live-handwritten.md` |
| 查来访、专用链接、搜索词或收录 | `docs/visitor-logs.md` |
| 改 OSS 资源上传、引用或保留 | `docs/oss-publication.md` |
| 改某个页面或它使用的共用部件 | `AGENTS.md#每页的页内说明` |

## 项目规则

- **没有手机版：** 不为手机另做一套版式；电脑验收先看 1920×1080、浏览器缩放 100%。再看 4K 横竖屏（3840×2160、2160×3840，Windows 缩放 150%，对应页面宽 2560 和 1440），以及页面宽 1440、900。电脑窄屏按常见竖屏适配，浏览器单独放大到 125% 或 150% 时排版不乱。手机宽度等特别窄的情况不另排版式或加断点。手机打开就是电脑版，整页按电脑的样子等比缩小到屏幕宽度，不出现横着滚，双指放大不禁用（现在的做法是每页视口那一行写 `width=1440`）。
- **动效一直开着：** 每页动效对所有人照常播放。不做“减少动态”适配，系统开了减少动态也不减；不设计任何关掉动效的情况，开关、网址参数、连不上时停动效都不做，状态用颜色和文字表示。禁令（本人 2026-11-20，源 b020ac8d-b5f5-4ea9-8996-4f944d9d7d55），要改先问本人。
- **用词照大部分人的说法：** 英文还是中文，照中国大部分人平常的叫法：大家平常就说英文的照写英文（token、AI），不硬翻成中文（不写“词元”“人工智能”）；大家平常说中文的写中文（美国，不写 USA）。括号写中文意思，只给有 2000 词汇量、有基本常识的人也看不懂的英文，在一页里第一次出现时写，也可以在句子里用人话讲清；token、AI 这类看得懂的不加。大部分人管 token 就叫 token，硬翻成中文反而怪（本人 2026-11-28）。
- **访客流量：** 新做或改版的页面（含讲解页和实况）按以下要求处理，旧页不因此迁移。网页 HTML 放 GitHub Pages，每页只留几十 KB。图片、字体、脚本、样式走阿里云 OSS，站点控制文件按 [OSS 资源契约](docs/oss-publication.md) 保留。加载要求如下：访客先下第一屏看得见的东西；讲解页和原理页首屏图出齐后，低优先级先取视口下方第一张正文图，往下翻时照做，其余图滑到附近再下；中文字体按全站用到的字裁成子集、文件名带内容指纹；HTML 里不内嵌大段图片或字体数据；图加载慢就一直等、真失败才重取。
- **图像任务流量：** GPT 看图、出图的省流模式、分单和估算见规则仓 [本机图像任务的省流量入口](E:/.agents/docs/claude-gpt-child-traffic.md)。改讲解页时先定文字再出图。大批重出前先估流量并报本人，已授权范围内报完继续，涉及未定取舍或新增花费时按原规则等本人决定。
- **满载时测的数看情况算：** 全站实测（截图验收、发前新旧逐页比、发后回读、打开速度、性能快照）这样判。满载时测出“对”的算数：内容、排版、功能、数据对得上就算过，前提是页面确认加载完（图都出来、实况数据带这一轮的时刻、动效播完），证据里记下测之前、测之后的 CPU。满载时测出“不对”的先当嫌疑：慢、超时、失败、读数旧、闪、卡、新旧两版对出差异，都换个时候重测一次再判，不硬等 CPU 不满，因为满载只会让东西看起来更差，不会假装变好。但接口卡住、卡片长时间读不到，不因为满载就放过，本人版、访客版都算毛病，查原因，能修就修。目标是每页 10 秒内全部出齐、大部分更快：公网上一张卡打开 10 秒还没出这一轮的读数，验收就算没过；一整页 30 秒还没彻底加载完是严重毛病，排最先修（像 2026-12-04 21:07 公网访客版“等你的事”页几张卡约两分钟一直“加载中”“正在重试”）。出数、出齐、加载完都按这一轮的完整读数算；访客版的“这一轮”指最新一份访客成品（电脑每 5 分钟交一份，见[发布与扫描](docs/publish-and-scan.md#edgeone-live-函数单独发布)），本人版照旧是这一轮实时读数：只出了第一批、只给部分读数、先摆着标旧的旧数、骨架或等数的样子、网页等不到写“读不到”，都不算在时限内加载完；分批加载的页从上往下慢慢翻到底，最后一块出齐才算整页加载完；本人定了点开才取的（如 AI 对话页近 30 天的名单）不算进整页，标题上的件数照算。怎么看、怎么记见[发布与扫描](docs/publish-and-scan.md#发布后在公网看页面)。量快慢、量占用的数（打开速度、接口等多久、帧率、CPU 和内存占用、刷新延迟）照电脑实际在用的样子测，不等 CPU 空。每次记下当时的 CPU，同一项测几次，看典型值。平常忙的时候也一直慢，才算真慢；只在满载那一下慢、换个时候再测不慢的，不算。拿历史记录算的，不再剔满载时段。拿不准算哪类，测的人自己判断、写一句理由。（本人 2026-12-03 03:25：「满载时测的数据不算 不是死命令，你看情况，觉得能不能算；（综合考虑我不懂」，放宽了 2026-12-01 00:53 定的满载一律不算。本人 2026-12-04 06:47：「CPU不可能一直不满，也不可能电脑CPU100%就不算数了，以后我也会工作，你定最优解吧」；21:09：「接口卡本来就是问题，不管是公开还是私人，即使是满载，能解决就解决一下吧」；21:34：「很多页面加载中的时间都很久，并不是所谓的10S以内，可能和CPU满载有关系；但是不能这样」。2026-12-05 04:29：「一个页面30秒都不能彻底加载完成就是严重缺陷！」；04:57：「争取是全部10S以内，大部分能更快」；06:1x：「多说一句，加载不全缩进30S属于偷换概念」）
- **改了留一句：** 提交影响本人或网站访客实际使用时，说明里单独一行以“变化：”开头，写对受影响的人变了什么（例：“变化：备份页不再手写上次运行时间”）；没影响写“变化：无”。公开实况取这行作为变化说明，替换和显示处理见 PCConfig 的[实况项目合同](E:/PCConfig/docs/runtime/live-project-contract.md)。提交时就按[公开内容规则](docs/design/panel-content-contract.md#public-content-gate)写成能公开的说法，英文提交说明里的这一行也用中文。本机装了提交关卡，漏写会被当场拦下。

本人说“完善网站”或“完善驾驶舱”，指让他用起来更好：一眼看懂现在的情况，要他做或选的事不漏，写的是人话、不让人猜，能直接在上面操作；不是重构代码、加没人要的功能，或修不影响使用的毛病。

本人问谁访问了网站、访问人数、月度热门、可能的来源、停留和打开速度、完整日志、专用链接有没有人点开，或问搜索词、点击、展示、排名、收录，照[本人问起来访时](docs/visitor-logs.md#本人问起来访时)和[搜索词、点击和收录](docs/visitor-logs.md#搜索词点击和收录)两节查和答。实况巡检走 `tools/query-site-visitors.py` 的来源巡检分支，程序在该分支额外输出浏览器来访、阿里云实时记录、小时归档和覆盖缺口的汇总，供网站实况使用。回答本人时按上面两节，问完整日志时照常说明实际来源和缺口。

Before changing the website's product, page copy, styling, interactions,
navigation, project selection, content generation or public publication, or tools
or documents that can affect them, read the
[complete panel content contract](docs/design/panel-content-contract.md) in full.
Its mandatory rules include the [Product boundary](docs/design/panel-content-contract.md#product-boundary),
[Public-content gate](docs/design/panel-content-contract.md#public-content-gate) and
[Project expansion gate](docs/design/panel-content-contract.md#project-expansion-gate).
For layout, navigation, and cockpit interactions, read
[Layout and interaction](docs/design/layout-and-interaction.md).

## Project-local evidence

- Design briefs and current content principles are tracked in Git.
  Reproducible comparison screenshots stay in the ignored `docs/design/qa/` directory.

## 每页的页内说明

`site-v2/` 下每个页面文件夹有一份 `AGENTS.md`（同目录的 `CLAUDE.md` 只有一行 `@AGENTS.md`），写这页已定的、不许做的和还没定的。

- 改页面前，从要改的文件所在目录往上找，读完最近的那份。
- 改共用代码（组装脚本、共用样式、动效、几页共用的部件）前，先找出会受影响的页面，读那几页的说明。
- 已定的照做，不再问本人；还没定的才问。
- 本人对哪页说了新决定，同一轮改那页说明里对应的那一行。
- 公开措辞另照本机的 `docs/design/private-content-rules.md`（存在时）。
- 从仓库根开局的工具不会自动读子目录里的说明，要照上面自己去找。

## 更新网站

收到“更新网页”，先读[网站怎么更新](docs/update.md)，从第 1 步找本轮工作副本和上次正式成功版本。每轮盘点全站后选讲解页，另过[实况八项](docs/update.md#九实况每次过的-8-条)，用上次正式成功版的规则页对照当前活动规则的专题名单和适用范围。共用构建和验收工具见[发布与扫描](docs/publish-and-scan.md)。
新增、改名或撤掉实况页或模块时，同轮更新[源头与网页对照](docs/update.md#源头与网页对照)里的来源、页面和区块关系。单个项目、技能或任务能从该节指明的来源登记自动带到页面时，改对应登记即可，对照表只留来源和页面的对应关系。
按需更新和 QA 各用自己的工作副本、批次及回执。只在正式发布时共用入口和发布锁。如果另一线已发布成功，后发的一线先重读那个最新成功版，并据此复核这轮的成品差异。按需更新和 QA 都发公网。家里局域网的 QA 预览站默认关闭，需要在家里先给本人看时临时启动，看完就停。
