# 卡顿和游戏帧率 `/live/smooth/`

平时看电脑什么时候卡、哪个程序没响应；玩游戏时看帧率和稳不稳。

共用要求见[仓库规则](../../../AGENTS.md)、[产品与内容合同](../../../docs/design/panel-content-contract.md#public-content-gate)、[布局与交互](../../../docs/design/layout-and-interaction.md#实况入口和本人操作)和[本机私有内容规则](../../../docs/design/private-content-rules.md#网站项目私有内容规则)（存在时）。

## 按需分册路由（改哪块先读哪份）

| 要改或核对什么 | 先读哪份 |
| --- | --- |
| 整台电脑 24 小时／近 7 天曲线与空段原因、访客独立组与回源、顶栏时刻、卡顿分类与程序无响应、帧率采集口径、Grafana 入口、从电脑页／项目页跳入 | [整台电脑、帧源与卡顿分类细则](machine-and-stutter.md) |
| 帧率区三块顺序与 60 分钟场次合并、近 30 天游戏与选场列表、单场逐秒联动图与切出虚线、部分实测与最低 1% 起算日、「以前玩过的游戏」筛选与归档状态 | [游戏场次、单场逐秒图与筛选细则](game-sessions-and-charts.md) |

## 关键文件与测试入口

- **页面源码：** `index.html`、`page.js`、`detail.js`
- **共用依赖：** `../_lib/live-chart.js`、`../_lib/live-client.js`、`../_lib/live-wait.js`
- **关键测试（`tests/`）：** `live-smooth-session.test.mjs`、`live-display.test.mjs`、`live-w25-f4-pages.test.mjs`、`live-chart-scrubbing.test.mjs`

## 已定（照做，不再问本人）

### 核心读口路由与新旧合并

- 正式站未配对访客按[访客直读](../../../docs/publish-and-scan.md#访客直读)从 `smooth` 组读无参数 `computer/smooth`，选择或切版恢复七天才从 `smooth7d` 组读 `computer/smooth?range=7d`；两组各自查新、撤回互不清，七天不替换日档场次与筛选。回电脑读时：日档原读口、七天 `range=7d&view=machine`、单场 `session=<session_id>`。
- 日档和七天各自整份核对采时更新，有采时倒退则保留原整份、不跨批拼接；手点重读按本次在线答复换；撤回或换受众清空旧内容。本页 `computer/hardware` 仍每 5 秒独立读取（30 秒查目录仅用于首页和电脑页）。`game_status` 按 `foreground.at` 与 `frame.at` 较晚源时刻选整份（`at` 不是采样时刻）。
- 顶栏「读到」、重连和自动更新比较主时刻统一取 `stutters.classified_window.to`；分类更新失败写上次统计时刻且手动重读算该块未读到。不在页顶提示 CPU 功耗缺测条数。详见[整台电脑、帧源与卡顿分类细则](machine-and-stutter.md)。

### 整台电脑与卡顿／帧率硬边界

- 保留单独一页「卡顿和游戏帧率」（风格同电脑页，电脑页留入口；Grafana 停用时页头在「电脑」旁留浅灰「Grafana（平时停用）↗」，GRAFANALINK25 A）；从电脑页或项目页「卡顿明细」跳入须落到对应时刻并保留真实证据（COMPUTERSMOOTH1211、M273、M1272）。
- 「整台电脑」默认近 24 小时，仅点「近 7 天」或切版恢复七天才订阅七天（WEEKVIEW1213 A）；`frametime` 滤除动态壁纸假尖峰、待机/仅壁纸留白不补零不跨缺口连线（SMOOTH_FT24 A）；近 24h 与近 7d 缺段不补数（SMOOTHLOOK30 A）：短缺段在底轴画细灰底轨、较长缺段画极淡灰块，正常无画面空闲段（`idle_spans`）留白，右侧迷你小图不画通顶灰条，孤立点缩细；多线同指同一空段时头部说明只显示一次，横轴悬停药丸不透明并隐藏重叠刻度；顶轨静态标签仅显示游戏与真实前景程序（不浮空标动态壁纸）；前台时间带对照 `usage` 将键鼠静止/睡眠/息屏/锁屏画为干净中性空轨，仅真未采缺段画细斜纹；空段悬停与读数仍按 `data.jitter.idle_spans`（「没检测到程序在出画面」）、`data.jitter.unmeasured_spans`（「设备在采集，未测到帧率」）、`confirmed_off_spans`/`sleep_spans` 及[共用曲线说明](../AGENTS.md)的「还没登录」逐分钟区分，实测优先。
- 游戏画面卡与程序无响应分开核对；仅两路均确认完整且无缺段才在页顶写总次数，否则分列实测并标「已记录」（M1833、M2069）。页顶与游戏图「帧率」取同一游戏进程最近约 1 秒送出帧数÷实测秒数（含插帧），来源优先 RTSS、其次 PresentMon，来源不明不固定除以二，满 15 秒撤下当前值（FRAMEFINAL1127）。详见[整台电脑、帧源与卡顿分类细则](machine-and-stutter.md)。

### 游戏场次、单场图与筛选硬边界

- 帧率区顺序：整台电脑 → 近 30 天游戏或选中单场 → 以前玩过的游戏（PLAYHISTORY1213 A）。同一款游戏离开前台 60 分钟内返回滚动合为一场（本人 12-14 02:23）；「近 30 天的游戏」按窗口内去重前台时长从最长一款打开，30 天实测平均只算实测帧数÷总秒数、跨边界只算 `frame_count_30d`/`covered_seconds_30d`、不把多场最低 1% 分位数平均（SMOOTH30D24 A）。
- 单场按需取 `computer/smooth?session=<session_id>`，换批核对 `frame_evidence`，曲线铺满单场时间轴不拼场；上下图联动指读（FPSLOOK19 B、GAMEHEAD1214 图 2、GAMEPEAK1214 图 1、GAMEREAL1214 A），仅压缩 `active_spans` 间切出：≤120 秒只断线、>120 秒用 1px 淡灰虚线标「切出 X分」（SMOOTHGAP25 A）；单帧耗时非最慢帧，卡顿组阴影按 `game_event_spans` 标注。
- 最低 1% 和卡顿未记全看 `*_measured`/`*_covered_seconds`，零帧不当零次卡顿（GAMEPART1213 A）；整段最低 1% 起算日读 `low_fps_since`（P1LOW1128）；「以前玩过的游戏」筛选不换选中时段，切版只传选项标记并按新名单找回（GAMEFIND1213 A）。全部细节见[游戏场次、单场逐秒图与筛选细则](game-sessions-and-charts.md)。

## 不许做

暂无。

## 还没定（要问本人）

暂无。

改这页前先读完本说明，改完照它逐条对一遍页面。本人对这页说了新的，同一轮改对应那一行。
