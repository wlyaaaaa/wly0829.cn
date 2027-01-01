# 实况页面代码里只能手写的字

本人 2026-11-27 15:13：“能从源头取的改成程序自动更新；只能手写的，每次更新网站时核一遍；不在核对清单上的撤掉。”这一页就是那份核对清单：只列页面代码里写死、说了事实、以后可能变旧的字。按钮字、卡名、样式这类没有事实的不列。哪一行改成了从接口取，就从这里删掉。

**谁维护：** 往实况页代码里写这类字的线，当轮在这里加一行。每次更新网站按[实况清单的手填项](update.md#九实况每次过的-8-条)逐行对“对照哪里”：变了就改页面代码，页面上已经没有的那行删掉。行号对不上就按“页面上写的”搜。标“推断”的位置在第一次核实后去掉标记。

## 说明书、账房（`site-v2/live/project/`）

每轮按本轮工作副本里的说明书、账房页面源码和下表所列的后台来源核对。

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| manual.js:11 | 本人版这五类类名旁挂“访客看不到”（代码常量 HIDDEN = group-0,1,2,3,5） | 这五类访客看不到认识原文；资料速查（group-4）访客只看每条的公开改写（12-24 核时是三条），原始数值和单位只有本人版有 | PCConfig 访客投影里各组明细给访客什么：`tools/remote-computer-mcp/cockpit_projects.py` 说明书那段（12-24 在 402、412、439–460、483–506 行） |
| manual.js:12、14、139–142、204 | 最近改过的主题卡，本人最多 7 张、访客最多 5 张。核心画像和资料速查公开标题（TITLED） | 两版条数和标题范围 | 核对两版 `manual.recent.items` 及 `cockpit_projects.py`。访客逐张按回包的 `title` 显示，没给标题就挂签 |
| manual.js:16 | “看通用规则 ›”落到 `/rules/`；“消费记录在账房先生 ›”落到账房页 | 两个链接的落点 | 站内规则页地址、账房页 id 没变 |
| manual.js:17–18 | “只算现在在用的认识，退役的旧认识不算”“按库里现在留着的记录算” | 后台口径代号的白话 | `cognitions`、`updated7` 仍送“现行主题卡”，`providers` 仍送“现有记录”，两个翻译都保留；`records` 已直接给白话。核 `manual` 各项的 `scope` 和 page.js:190 |
| manual.js:65 | “一张主题卡是 AI 对本人某一方面的整理……整理时用到的原始资料和本人原话另算，见‘材料和依据’。” | 主题卡是什么 | 说明书项目 docs/live.md:11、13，核主题卡与原话材料分开计数 |
| manual.js:67 | “资料速查明细会显示已记录的数值和单位。”（本人版）；“资料速查明细显示每条的对外说法，已记录的数值和单位不对外显示。”（访客版） | 资料速查明细页显示什么 | 明细页 group-4 实际显示：本人版是记录的原始数值和单位，访客版是每条的公开改写正文（12-24 核访客详情 3 条，各有标题和公开正文）。核时两版分别和明细页对照 |
| manual.js:110 | 访客版约定三条挂“对外换了说法”，点开写“这几条是根据原约定整理的对外说法，两版显示相同。” | 两版看到的三条约定是同一份对外说法 | 后台 `manual.conventions` 两版是不是还是同一份对外说法 |
| manual.js:113–114、139–142 | 本人看到的签说明访客看不到认识原文，部分组看得到标题 | 明细按公开组判断，不按张数推断 | 核 PCConfig 各组访客明细。原文受限的组里，仅 group-0 有正数时说可见每条标题；缺数不承诺。group-4 给公开改写。访客整组隐藏和单张标题签分别按 `details_hidden` 和实际标题判断 |
| manual.js:116 | “看通用规则 ›”只挂在“AI 协作与数据约定” | 协作约定的出处是通用规则 | 规则页仍是出处 |
| manual.js:129–131 | “月度总更新 · 上次 … · 下次约 …” | 每月一次总更新（下次按每月 11 日推） | PCConfig `docs/runtime/monthly-personal-update-runbook.md` 的月度节奏；日期本身来自后台 `manual.recent.monthly`。过了 11 日还没做本月的，后台就显示下个月，不等于本月已做完 |
| manual.js:167 | “消费记录在账房先生 ›” | 消费只在账房先生页 | 消费没搬回说明书 |
| manual.js:195 | 本人版“点‘明细’看这一类每张的认识和依据”；访客版“点‘明细’看这一类有几张、哪天整理” | 两版明细页各给什么 | 分组核两版的日期、标题、正文和依据；不把资料速查能读到公开正文推到其他组 |
| finance.js:107–120 | “近 13 个月 N 笔消费，其中 100 元以上 N 笔”“有记录以来 N 笔……（YYYY年M月起）” | 窗口 13 个月、门槛 100 元、最近一笔的日期 | 账房后台 `purchase_counts` 的窗口、`count_at_least_100` 门槛和 `recent_13_months.through` |

说明书三条约定的原文放在 daily-preferences `docs/live.contract.json` 的 `manual.conventions`，月度更新时就地核。

## 备份和取用（`site-v2/live/project/`）

| 文件 | 页面上写的 | 对照哪里 |
|---|---|---|
| backup-and-launcher.js:191、231–247 | AI 存档室目前备未归档和近 30 天归档的主对话。找回区单列，转入找回区不再算进主数。 | codex-memory 的 `docs/live.contract.json` 和 `tools/Update-LiveSnapshot.ps1`。每份实际范围按该份 `conversations.scope`，不往旧备份套新口径。 |
| precise-projects.js:126–134 | 密码中心只统计账本记录的成功取用，天数含本人复制，累计和柱图只算交给程序的。 | 密码中心 `tools/password_center_live.py` 的 `successful30`、`days30`、`delivery_series`。 |
| precise-projects.js:101–110、176 | 密码中心“电脑上这几步有多快”一次性快照耗时与标注日期（2026年12月1日估算、12月4日与12月8日实测）。 | 密码中心对应场景重测或换口令时更新快照数与标注日期，不随日常刷新改日期。 |

## 项目列表

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| _lib/live-project-viz.js:31（projects/page.js 一并调用） | 跟项目详情里的“影响改动”不是一种算法，两个数别拿来比。 | 项目列表和详情里的两个读数口径 | 名册按项目计数，见 PCConfig `tools/remote-computer-mcp/cockpit_projects.py` 的 `roster_statistics`（12-24 在 1232、2488 行）；详情的“影响改动”按仓库计，见 `public_dashboard_changes.py` 的 `project_change_counts`（12-24 在 354 行） |

## AI 发射台（`site-v2/live/project/`）

| 文件 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| interface-data.json:39（AI 发射台条目） | 启动菜单及图注 | 图里的六条来自现在的菜单 | AI 发射台菜单图跟现役菜单对得上，菜单改了重画 |

## 备份

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| backups/page.js:529、536 | G、H 两盘的份数算的范围不一样：G 盘是热镜像，中转区（_staging）里还没归档的文件也一起数；H 盘冷备照规则不收中转区，另外还数了手机恢复包、留存包这些 G 盘这一格没算进来的文件。所以两边份数不一样，不等于 H 盘少备了；H 盘备没备全，看它那一格的状态。微信保留上次完整副本时单独说明两盘文件数来自不同批次，不触发前面的通用说明。 | 两盘计数口径、核对状态和微信保留旧副本的回执 | PCConfig `tools/Invoke-CoreRecoveryMaintenance.ps1` 的 `Get-ColdExcludedDirectoryNames` 和 `tools/PersonalReplica.Cold.ps1` 的 `Invoke-PersonalReplicaColdSet`（含 H 冷备排除与微信保留上次完整副本规则）。两盘份数看 `tools/remote-computer-mcp/public_dashboard_storage.py`，G 盘核 `personal_hot_receipt` 的 `post_destination_files`，H 盘核 `collect_storage` 里的 `verified_root_count`、`auxiliary` 和微信保留旧套时的 `retained_wechat_manifest` |
| backups/page.js:664 | “云盘剩余”里夸克标“主盘”，Google 标“云盘、邮件和相册共用” | 夸克的用途、Google 账号共用容量的范围 | 对照个人云盘技能 `personal-cloud/SKILL.md` 和 PCConfig `docs/runtime/dashboard-api-contract.md` 的 `/backups`、`/computer/storage` 共用配额说明，核 `quark` 和 `google_drive` 各自的读数 |

## 自动任务（`site-v2/live/automation/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| work.js:314 | 主动改进（已撤）“怎么干”卡：“以前做的是接 AI 和程序递来、别的类都不管的毛病和可改进处，由 AI 核实后一件件跟进。” | 这一类撤掉以前管什么 | PCConfig `tools/remote-computer-mcp/automation/how_to_copy.py` 主动改进那几句；这一类已撤、原句不再变，只有它恢复或改了范围才跟着改。别的已撤类的这张卡直接取回包 `how_to.description`，只有主动改进这一句是写死的（后台那几句还是现在时，直接取会读成仍在接活） |
| work.js:235 | 传到云端的关机依据不带实况读数，外部定期检查两个入口 | 区分电脑失联和单个入口故障 | 对照[回源说明](publish-and-scan.md#cloudflare-live-函数单独发布)和 PCConfig `docs/runtime/dashboard-api-contract.md`。Windows 正常关机凭据和 Cloudflare 双入口探测分开核。后者每分钟一次，10 分钟是记录最长有效期。 |

## 通知发送回执（`site-v2/live/notifications/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| index.html:11 | 大问题、急事、待办和有题等答的汇报优先发手机与飞书自建应用，两边都未确认满 2 分钟才补发备用邮件 | 手机重试、飞书补发、备用邮件和指定渠道 | PCConfig `registries/cockpit_notify.json`、`tools/remote-computer-mcp/cockpit_notify.py` 和 `docs/runtime/cockpit-notify.md`。核飞书首轮补送条件、急件 8 秒、普通件 30 秒、指定渠道和 mail_fallback_only。无声提醒也从首次尝试起等满 120 秒再判断是否补邮件。 |

## 电脑（`site-v2/live/computer/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:1979 | 主机 MCP 下“实况服务”一组：“实况服务自检（每 10 秒）”“本机取数程序（登录后才跑）” | 实况服务多久自检一次、取数程序什么时候起 | PCConfig `registries/remote_computer_mcp.json` 的 `boot_service.check_interval_seconds`（12-12 是 10）；回包给出这个数时改成直接取，不再手填 |
| draw10.js:144–155，账号卡 | AI 用账号搜索，按需补搜用百度网页、Gemini。常用搜索站查出登录过期先列入「要你知道」、平时不后台自动重登，下次搜索用到该站时由当次 AI 登录恢复或本人顺手登录后自动撤下；GitHub 客户端失效另行提醒。余额不足时提醒充值，恢复后自动撤下。 | 定期核验与按需补搜的范围、恢复方式和提醒去处 | 对照搜索技能的“登录到期与平台改版提醒”和“Gemini 补搜”、PCConfig 站点登录（`SITEAUTH0102 = A`）及余额提醒。各站、各服务间隔、陈旧门槛和提醒线照电脑页回包。 |

## 存储（`site-v2/live/storage/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| cleanup.js:588–600、index.html:61 | 待删区通常留 30 天，每盘上限取 150 GB 和总容量的 20% 中较小者。超限或空闲低于警戒线时，先清该盘最老批次。G、H 盘备份后悔期目录不计入。回收站每小时检查，可重建缓存即清，非缓存及残缺异常项留满 30 天且空间紧不提前，G、H 留满 30 天，覆盖含 D 盘在内的全盘回收站（排除盘按回包动态展示）。 | 分盘上限、保留期、提前清理条件和覆盖盘范围 | PCConfig `docs/runtime/automatic-cleanup.md:48`、`docs/runtime/recycle-bin-cleanup.md:7、11` 和 registries/automatic_cleanup.json。排程与排除盘按回包 |
| draw10.js:46、77 | 夸克网盘“主盘”“待删仍占用空间”，Google“应急和中转”“云盘、邮件和相册共用” | 两家云盘的分工、待删文件和共享容量怎么算 | 个人云盘技能 `personal-cloud/SKILL.md` 的“先认用途”和 PCConfig `docs/runtime/dashboard-api-contract.md` 的 `quark`、`google_drive` 配额说明。与备份页一起核 |

## 项目详情的说明和图注（`site-v2/live/project/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| agents.js:176–178、interface-data.json:47–53 | AI 百工谱两家 token 小计、累计下限、最晚截图日期和图注 | 截图能证实的用量，含缓存 | 按换图时采用的原图核各项，分家相加，合计取整亿下限；整理日与每张图的统计日、截图日分开核。现有 7 图，页面标注「各图统计日期见图注，最晚一张于 12 月 21 日截图」，不把整理日当所有图的统计截止日。见 `decided/agents.md` |
| site-readings.js:234 | 个人网站详情外部巡检一行：“每 10 分钟从外面查一次；电脑连不上、通知程序停了或通知发不出去时才发邮件” | Google 独立巡检的节奏和发邮件条件 | 核 PCConfig `docs/runtime/cockpit-monitor.md` 与 `tools/apps-script/computer-watch.gs`，和自动任务页 work.js 的双入口探测分开。 |
| equipment.js:359 | 最近一次监测成功 | 监测时刻与实际换屏分开 | PCConfig `project_supplements.py` 的 `worker_health.last_successful_cycle_at`，实际事件核随身桌面的 `failover_events` 和 `switches7`。 |
| backup-and-launcher.js:158 | 本轮采集跳过，按回执列沿用旧版和未收录 | 跳过总数及同包分项 | 配置搬家箱 `Live.Project.ps1` 的 `sources.value.explanation_text` 和 PCConfig `project_first_half.py` 的 `capture_boundary.skipped_file_count`。不按总数反推分项。 |
| media.js:98 | 一段录音里至少有一句能定位到秒，就算一段；同一段录音只算一次，只有分块时间或未经审稿的不算。 | 合格录音的计数范围 | 影音档案馆 `media_live_asr.py` 的 `has_sentence` 和 `count_recordings`。核已审稿、句级时间和去重条件。 |
| media.js:141 | “传到夸克网盘的照片、视频和音乐”或“传到 Google 相册的照片和视频” | 当前备份目标决定统计的媒体种类，录音不计入 | 核影音档案馆 `docs/live.contract.json`、PCConfig `registries/core_recovery.json` 及 `docs/runtime/dashboard-api-contract.md` 的媒体云端目标。按项目页 `media.quark` 或 `media.google_photos` 核对，切换后不沿用旧目标的数 |
| pcconfig.js:173 | 这里分列手机和邮件，飞书到通知回执里看 | 总接线和回执页各给哪些渠道 | 核 `notices` 的手机和邮件计数、通知回执页 `channel=feishu` 的明细。 |
| equipment.js:244、287 | 代理清道夫“现在谁在管上网”卡副标题“后台取数时核验”与更多数据卡“规模有变化才更新时间” | 接管状态与仓库规模何时核验更新 | PCConfig `registries/dashboard_sources.json` 里 `proxyclean.live` 那一项的节奏和 `docs/runtime/live-project-refresh.md` |
| equipment.js:406 | 代理清道夫界面图注：“三张图右下原有的‘维护工具’入口 11月27日已撤下，图上已去掉。” | 已撤的入口 | 页内定稿 `decided/proxyclean.md`（三张界面图去掉已撤的“维护工具”按钮、图下注明）；入口恢复或换图时才改 |
| pc-panel-hub.js:62、66 | 机箱两块屏的照片下“12月1日 05:36 实拍”“12月1日 02:33 实拍” | 照片是哪天拍的 | 只在换照片时按新照片的拍摄时间改（`decided/pc-panel-hub.md`）；这是拍摄时间，不是读数时间，不跟着更新网站改成当天 |
| personal-projects.js:166、239–241 | GitHub 个人主页的贡献小蛇预览“11 月 29 日预览”（图的替代文字“截图截至 11 月 29 日”）；泡泡屏保雨林图标为“旧场景示例”，旁边写“11-28 04:54” | 静态图是哪天截的、哪天做的 | 只在换图时按新图的截图或制图时间改（泡泡屏保按 `interfaces/emerald-veil/bubbles.webp` 对照翠幕屏保 `docs/product-design.md` 的现行场景）；同上，不当成读数日期改成当天 |

## 游戏帧率与能效（`site-v2/live/smooth/`、`site-v2/live/power/`）

| 文件及位置 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| smooth/page.js:94、616–624、1144–1156 | 帧率怎么量、多久更新 | 最近约一秒的实际交帧，含已送出插帧。帧率与分段和整场平均分列，前台或帧数据满 15 秒撤下当前数。整机图按回包间隔取末次、平均和最低 1%，日图每分钟一格，七天图按本次回包的 bucket_seconds 标实际间隔 | TimeAudit 的 `game_live_reader.py`、`smooth_history_reader.py` 和帧率分钟统计，PCConfig 的 `live_realtime.py`、`computer_semantics.py` 与硬件、卡顿数据的实际刷新周期 |
| power/page.js:242、428 | 每千焦帧数及缺算原因 | 用同段游戏帧数和 CPU、显卡的用电量配对。日均只按有读数的天算 | TimeAudit 的 `smooth_history_reader.py`，PCConfig 的 `computer_semantics.py` 中 `project_efficiency` 和 `day_coverage` |

## 使用时间（`site-v2/live/usage/`）

每轮按本轮工作副本里的使用时间页面源码和 TimeAudit 仓库（`E:/Projects/Tools/TimeAudit`）现役采集脚本核对。门槛时长从回包 `computer/usage` 的 `idle_threshold_seconds` 取（后台读 `TimeAudit.ahk` 的 `maxIdleTime`），不在这张表里。

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| usage/page.js:212、smooth/page.js 的 `methodChapter` | 使用时间的关机图例和卡顿页的“什么时候不记” | 关机到开机算关机，睡眠到唤醒算睡眠。蓝屏要有同一次故障和重启的证据，只有重启时刻仍算缺记录 | 两页一起核 TimeAudit `live_usage.py` 的 `read_power`、`apply_power`，再核 PCConfig `tools/remote-computer-mcp/computer_semantics.py` 的 `usage` 和 `semantic`。卡顿页分读 `confirmed_off_spans` 和 `sleep_spans`。两版曲线已有缺段落在 `pre_login_spans` 时写“还没登录”，不覆盖实测、关机或睡眠。卡顿页整机图的其余空段按本档 `jitter.idle_spans` 和 `jitter.unmeasured_spans` 分别说明没检测到出画面、设备在采集但未测到帧率，只有确证的分钟才写 |
| page.js:214 | 「键鼠静止」图例“键鼠和手柄都停满 2 分钟，电脑也没在放声音才算”（时长随回包变，“手柄”“放声音”是手写） | 手柄有操作、电脑在放声音时，键鼠停再久也不算键鼠静止 | `TimeAudit.ahk` 的 `CaptureActiveWindowCore`：键鼠（`A_TimeIdlePhysical`）和 XInput 手柄（`SampleGamepadInput` 记的 `lastGamepadInput`）都满 `maxIdleTime` 才判暂离，`IsSystemAudioPlaying()`（默认输出设备有声音）为真时不判；TimeAudit `PERSONAL_ACTIVITY_READER.md` 同写 |
| page.js:464 | “哪个程序在前台最久”旁“只算在用的时候，键鼠静止不算” | 前台程序排行不含键鼠静止的时段 | PCConfig `tools/remote-computer-mcp/computer_semantics.py` 的 `usage()` 排行和回包 `computer/usage` 的 `apps` 块：只加 TimeAudit 的前台使用记录，键鼠静止、别的系统状态和缺测时段不计入（顶层 `note` 有时是空的，别拿它核） |

## AI 对话（`site-v2/live/chats/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:32 | “没有归档入口、状态不明的 Claude 侧边对话，放满 12 小时没动静才算做完，不算真归档” | 已回复的侧边对话直接算做完。12 小时只用于状态不明的 Claude 侧边对话，从最后一次活动算，排除帮手 | PCConfig `tools/remote-computer-mcp/live_chat_board.py` 的 `SIDE_CHAT_ARCHIVE_IDLE`、`status_fields` 里 `side_done` 的条件和计时起点 |

## 智能体（`site-v2/live/agents/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:489–492 | 钩子表“推手机”三格写“出错停下就推手机”，灰字显示各家验证状态 | 主对话出错后仍未恢复才提醒，手机收到过只证明送达，不代表已读或已经续跑 | 对照 PCConfig 的 cockpit_notify.py 与 docs/runtime/cockpit-notify.md。确认出错满 2 分钟仍未恢复才发，超过 20 分钟不补这条。缺停下时刻的旧快照满 10 分钟兜底，Antigravity 明确是本人叫停时即时提醒。已归档或已有新进展的不发。正在看同一对话只影响普通“已回复”。三家的来源对照规则仓 config/hook-catalog.json 的 grid_notes.push。灰字读 config/agent-hook-coverage.json 的 error_stop.status。核本机通知账中该宿主“AI 停了”对应手机渠道成功回执后更新 checked_on。12 月 29 日三家均核到。 |
| page.js:71–77、502–503 | Antigravity 显示压缩前估算用量的中位数 | 取可读的最近至多 14 次，含提前压缩。每次取压缩前最后一次普通模型调用，计入缓存。这个数不代表固定触发线 | PCConfig 的 agent_hook_status.py 中 _antigravity_compaction（2171–2209）、read_summary（2448、2543–2544）。样本数和中位数读 compact_sample_count、compact_median_tokens，不把当晚数值写死。 |
