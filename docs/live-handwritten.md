# 实况页面代码里只能手写的字

本人 2026-11-27 15:13：“能从源头取的改成程序自动更新；只能手写的，每次更新网站时核一遍；不在核对清单上的撤掉。”这一页就是那份核对清单：只列页面代码里写死、说了事实、以后可能变旧的字。按钮字、卡名、样式这类没有事实的不列。哪一行改成了从接口取，就从这里删掉。

**谁维护：** 往实况页代码里写这类字的线，当轮在这里加一行。每次更新网站按[实况清单的手填项](update.md#九实况每次过的-8-条)逐行对“对照哪里”：变了就改页面代码，页面上已经没有的那行删掉。行号对不上就按“页面上写的”搜。标“推断”的位置在第一次核实后去掉标记。

## 说明书、账房（`site-v2/live/project/`）

每轮按本轮工作副本里的说明书、账房页面源码和下表所列的后台来源核对。

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| manual.js:11 | 本人版这五类类名旁挂“访客看不到”（代码常量 HIDDEN = group-0,1,2,3,5） | 这五类访客看不到认识原文；资料速查（group-4）访客能看 | PCConfig 访客投影里各组明细给访客什么 |
| manual.js:12 | 最近 5 张里，核心画像和资料速查两类访客也看得到标题（常量 TITLED） | 访客能看哪几类的标题 | 后台 `manual.recent.items` 访客版哪些类 `title` 不为空。后台公开标题的口径是 group-0（核心画像）和 group-4（资料速查），跟前端 `TITLED` 一致；12-02 核真回包，最近 5 张里只有核心画像带标题，是因为这 5 张里没有资料速查，不是资料速查不给标题 |
| manual.js:16 | “看通用规则 ›”落到 `/rules/`；“消费记录在账房先生 ›”落到账房页 | 两个链接的落点 | 站内规则页地址、账房页 id 没变 |
| manual.js:18 | “只算现在在用的认识，退役的旧认识不算”“按库里现在留着的记录算” | 后台两个口径代号的白话 | 后台口径代号还是这两个（推断） |
| manual.js:64 | “一张主题卡是 AI 对本人某一方面的整理……整理时用到的原始资料和本人原话另算，见‘材料和依据’。” | 主题卡是什么 | 说明书项目对主题卡的定义（推断） |
| manual.js:65 | “资料速查明细会显示已记录的数值和单位。”（换掉后台说明里的旧句，两版共用） | 资料速查明细页显示什么 | 明细页 group-4 实际显示：本人版是记录的原始数值和单位，访客版是每条的公开改写正文（12-02 核访客详情 3 条，各有标题和公开正文）。这句两版共用，对访客说宽了：访客那边没有原始数值和单位，核时两版分开对 |
| manual.js:107 | 访客版约定三条挂“对外换了说法”，点开写“这几条是根据原约定整理的对外说法，两版显示相同。” | 两版看到的三条约定是同一份对外说法 | 后台 `manual.conventions` 两版是不是还是同一份对外说法 |
| manual.js:110、139 | 本人版的签：“访客版看不到这一类的认识原文，只看到一句说明”（两张以内写“只看到每条的标题”）；“访客版看不到这张主题卡的标题和内容。” | 访客明细页给什么 | PCConfig 访客投影 group 那段。“两张以内”是按张数推的，核时看访客回包里这一类每条有没有标题；访客版的“明细仅本人可见”“标题仅本人可见”由回包字段（`details_hidden`、标题为空）决定，不用核 |
| manual.js:113 | “看通用规则 ›”只挂在“AI 协作与数据约定” | 协作约定的出处是通用规则 | 规则页仍是出处 |
| manual.js:126 起 | “月度总更新 · 上次 … · 下次约 …” | 每月一次总更新（下次按每月 7 日推） | PCConfig `docs/runtime/monthly-personal-update-runbook.md` 的月度节奏；日期本身来自后台 `manual.recent.monthly`。过了 7 日还没做本月的，后台就显示下个月，不等于本月已做完 |
| manual.js:164 | “消费记录在账房先生 ›” | 消费只在账房先生页 | 消费没搬回说明书 |
| manual.js:192 | 本人版“点‘明细’看这一类每张的认识和依据”；访客版“点‘明细’看这一类有几张、哪天整理” | 两版明细页各给什么 | 明细页实际显示 |
| finance.js:104–105 | “近 13 个月 N 笔消费，其中 100 元以上 N 笔”“有记录以来 N 笔……（YYYY年M月起）” | 窗口 13 个月、门槛 100 元 | 账房后台 `purchase_counts` 的窗口和 `count_at_least_100` 门槛 |

说明书三条约定的原文放在 daily-preferences `docs/live.contract.json` 的 `manual.conventions`，月度更新时就地核。

## 项目列表

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| _lib/live-project-viz.js:31（projects/page.js 一并调用） | 跟项目详情里的“影响改动”不是一种算法，两个数别拿来比。 | 项目列表和详情里的两个读数口径 | 名册按项目计数，见 PCConfig `tools/remote-computer-mcp/cockpit_projects.py:751–777、830–842` 和 `public_dashboard_changes.py:121–130`；再对照项目详情的“影响改动”定义 |

## AI 发射台（`site-v2/live/project/`）

| 文件 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| interface-data.json（AI 发射台条目） | 启动菜单及图注 | 图里的六条来自现在的菜单 | AI 发射台菜单图跟现役菜单对得上，菜单改了重画 |

## 备份

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| backups/page.js:344 | G、H 两盘的份数算的范围不一样：G 盘是热镜像，中转区（_staging）里还没归档的文件也一起数；H 盘冷备照规则不收中转区，另外还数了手机恢复包、留存包这些 G 盘这一格没算进来的文件。所以两边份数不一样，不等于 H 盘少备了；H 盘备没备全，看它那一格的状态。 | 两盘计数口径和核对状态 | PCConfig `tools/Invoke-CoreRecoveryMaintenance.ps1:1296–1311`、`tools/PersonalReplica.Cold.ps1:206–213、246–252` 的 H 冷备排除规则，`tools/remote-computer-mcp/public_dashboard_storage.py:303–318、1287–1307` 的两盘份数汇总 |

## 自动任务（`site-v2/live/automation/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| work.js:249 | 主动改进（已撤）“怎么干”卡：“以前做的是接 AI 和程序递来、别的类都不管的毛病和可改进处，由 AI 核实后一件件跟进。” | 这一类撤掉以前管什么 | PCConfig `tools/remote-computer-mcp/automation/how_to_copy.py` 主动改进那几句；这一类已撤、原句不再变，只有它恢复或改了范围才跟着改 |

## 安全（`site-v2/live/security/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:432 | 页顶程序身份筛查灰字里“多是开发工具、游戏、网盘这类” | 没签名或路径不常见的程序大多是哪几类（数从回包 `security_screening.programs` 取，类别是手写的） | 安全页「程序身份筛查」卡里实际列出的程序；后台 PCConfig 程序身份筛查的结果（`/computer/security` 的 `audits.impersonation` 明细）。12-08 核：后台只按签名、路径、父程序这些判据筛，没有按用途分的类，“多是”这三类没有来源能证明，样本里这三类有、别的类也不少；这半句该改成只说按什么筛、筛出几个 |

## 使用时间（`site-v2/live/usage/`）

每轮按本轮工作副本里的使用时间页面源码和 TimeAudit 仓库（`E:/Projects/Tools/TimeAudit`）现役采集脚本核对。门槛时长从回包 `computer/usage` 的 `idle_threshold_seconds` 取（后台读 `TimeAudit.ahk` 的 `maxIdleTime`），不在这张表里。

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:230 | 「键鼠静止」图例“键鼠和手柄都停满 2 分钟，电脑也没在放声音才算”（时长随回包变，“手柄”“放声音”是手写） | 手柄有操作、电脑在放声音时，键鼠停再久也不算键鼠静止 | `TimeAudit.ahk` 的 `CaptureActiveWindowCore`：键鼠（`A_TimeIdlePhysical`）和 XInput 手柄（`SampleGamepadInput` 记的 `lastGamepadInput`）都满 `maxIdleTime` 才判暂离，`IsSystemAudioPlaying()`（默认输出设备有声音）为真时不判；TimeAudit `PERSONAL_ACTIVITY_READER.md` 同写 |
| page.js:404 | “哪个程序在前台最久”旁“只算在用的时候，键鼠静止不算” | 前台程序排行不含键鼠静止的时段 | PCConfig `tools/remote-computer-mcp/computer_semantics.py` 的 `usage()` 排行和回包 `computer/usage` 的 `apps` 块：只加 TimeAudit 的前台使用记录，键鼠静止、别的系统状态和缺测时段不计入（顶层 `note` 有时是空的，别拿它核） |

## 智能体（`site-v2/live/agents/`）

| 文件:行 | 页面上写的 | 说的事 | 对照哪里 |
|---|---|---|---|
| page.js:428 | 钩子表「推手机」一行三格都写“出错停下就推手机”，后面接一段验证状态 | 三家都是一轮出错停下以后推到手机；验证状态说这件事验到哪一步 | 短句对 PCConfig `tools/remote-computer-mcp/cockpit_notify.py` 的发送条件和 `docs/runtime/cockpit-notify.md`（确认停下约 2 分钟没恢复才发，旧记录没有停下时刻的满 10 分钟发，有新进展、已归档的不发），三家各自怎么把停下交给实况看规则仓 `config/hook-catalog.json` 的 `grid_notes.push` 三条（页内说明定了这一行只写短句加状态，这三条不上页，只拿来对照）。验证状态也是人写的，在规则仓 `config/agent-hook-coverage.json` 各家 `error_stop.status`：核本机通知送达记录里各家“AI 停了”有没有真送到手机，送到了就改成“手机上收到过”并改 `checked_on`（12-08 Claude、Codex 已收到过，Antigravity 还没有） |
