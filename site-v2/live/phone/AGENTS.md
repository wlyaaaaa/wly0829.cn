# 手机 `/live/phone/`

看手机还连着没有、什么时候怎么用、上网走哪路、装了什么，以及电池和空间。

共用要求见[仓库规则](../../../AGENTS.md)、[产品与内容合同](../../../docs/design/panel-content-contract.md#public-content-gate)、[布局与交互](../../../docs/design/layout-and-interaction.md#实况入口和本人操作)和[本机私有内容规则](../../../docs/design/private-content-rules.md#网站项目私有内容规则)（存在时）。

## 按需分册路由（改哪块先读哪份）

| 要改或核对什么 | 先读哪份 |
| --- | --- |
| 页头大字/插画标签/设备小标签琥珀灯、手机离线与电脑断线云端备用、采集周期/诊断/「最近的空档」、上网与流量四项/SIM1 青色/VPN/近 30 天明细、用法时间带与关机睡眠图例、「装了什么」三栏布局、电量和温度/低电量提醒/圆环 | [离线备用、采集诊断、流量用法与应用电量细则](sections-and-offline.md) |
| 全部手机应用子页 | [手机应用说明](apps/AGENTS.md) |

## 关键文件与测试入口

- **页面源码：** `index.html`、`page.js`、`draw10.js`
- **共用依赖：** `../_lib/live-client.js`、`../_lib/live-wait.js`、`../_lib/live-chart.js`、`../_lib/live-viz.js`
- **关键测试（`tests/`）：** `live-task-phone-period.test.mjs`、`live-reading-states.test.mjs`、`live-private-placeholders.test.mjs`、`live-compat.test.mjs`、`live-runtime-regression.test.mjs`、`live-w25-f4-pages.test.mjs`

## 已定（照做，不再问本人）

### 核心读口路由与按需加载

- 手机首卡和首屏里的图先读，带分组链接打开时一起读指定组并在上方图表读入后对齐位置（自己滚动、点按或按键后停止自动跳转），其他图滑近才读；近 7 天点档位再取；「看近 30 天逐日明细」点开才取，已有流量摘要时不等项目页（F24）。
- 手机主回包缺当前状态或读数随主读口提示，独立曲线或列表各随自己的读口；部分观察时段按 `lower_bound` 写「至少」并从 `note` 取范围说明（M1473）。在线却缺该有的采集算故障、修来源；离线先存手机联网补传（M923、M1198）。

### 页面核心边界

- **常驻展开与页头：** 本页各组一直展开、无收起按钮；「今天怎么用的」四格展开时照常显示（M1328、M1913）。页头列远程保活、采集明细列采集保活和短信备份收件（AUTOVIS1129）；个人采集/MacroDroid/TailSocks 后台为 `offline` 或 `frozen` 时名前点琥珀小灯（断线看备用不点，M1635）；手机真离线时页头只写离线起点与最后连上时刻，不逐组报缺（M1841）。
- **上网与流量：** 固定四项 Wi-Fi、SIM1、SIM2、手机没记录到，SIM1 统一用青色（橙留给毛病，NETLEGEND1128、M1268）；卡头末尾接「· VPN 开着」或「· VPN 没开」（断连或旧数标「最后记录」不说「现在走」，M1494、M1817）；一律写“Wi-Fi”。
- **采集、用时、应用与电温：** 采集和迟到阈值照 `collect.schedule`（`period_seconds`/`late_after_seconds`/`export_period_seconds`）不写“约”（M1132、M1536）；关机/灭屏/断网/无前台（「没有前台窗口」）/缺记录分开，24h 与 7d 关机睡眠按各自日志覆盖写图例（M2026）；「装了什么」近 7 天更新按去重应用数卡头、按次列明细，1920/2560 三栏、1440 两栏、900 一栏（M1913）；电量/温度/存储/内存各取真实读数首屏不重复抄，「低电量提醒」取 `data.battery.alert_policy`（M1070）。全部逐块细则见[离线备用、采集诊断、流量用法与应用电量细则](sections-and-offline.md)。

## 不许做

暂无。

## 还没定（要问本人）

暂无。

改这页前先读完本说明，改完照它逐条对一遍页面。本人对这页说了新的，同一轮改对应那一行。
