# FrostCity · 让 AI 当市长

介绍在《冰汽时代 2》中用本机 AI 新开城市、接手续玩、推算物资和对照存档的方法。程序和文稿来自 [FrostCity](https://github.com/wlyaaaaa/FrostCity-AI) 的公开版本。

共用要求见[仓库规则](../../../../../AGENTS.md)、[产品与内容合同](../../../../../docs/design/panel-content-contract.md)、[画里的按钮](../../../../../docs/design/layout-and-interaction.md)和[讲解页共用说明](../公用/AGENTS.md)。

## 已定

- 项目墙用横幅，封面用雪地里回望能源塔的背影。沿用本人选定的《冰汽时代 2》画风和原创画面。四幅图依次是封面、议事厅、工地和档案交接。
- 讲解页两侧用本项目独立的雪城背景。左侧留缆车和钢架，右侧留屋顶灯火和高架桥，沿用原有的背景漂移。
- 项目卡和讲解首图用同一幅雪城宽图。向下滑能读到议事厅，右栏“细节”给出能复制给 AI 的说法和来源。两处的“看源码”用同一张覆霜铁牌，直达公开仓库。首图的实况牌指向该公开项目。
- 住房和诊所的算例使用 `planner/example.json` 的虚构数字。更新时要同时核对两种预制件净增量和第 35 周的住房缺口。
- 只写实际验证到的游戏版本、能做的事和限制。开源包的实测范围、原局用过的专门工具、源码包和接力存档包分开讲。第一张图的右栏源码链接打开 [v0.3.0 的项目说明](https://github.com/wlyaaaaa/FrostCity-AI/tree/v0.3.0)，第四张图的右栏源码链接直达 [v0.3.0 源码包](https://github.com/wlyaaaaa/FrostCity-AI/releases/download/v0.3.0/FrostCity-AI-v0.3.0.zip)。见[发布页](https://github.com/wlyaaaaa/FrostCity-AI/releases/tag/v0.3.0)，四份原局存档仍取 [v0.1.0 的接力包](https://github.com/wlyaaaaa/FrostCity-AI/releases/download/v0.1.0/FrostCity-Relay-v0.1.0.zip)。[表决复盘](https://github.com/wlyaaaaa/FrostCity-AI/blob/v0.3.0/lab/relay-review.md)来自另一次接力。
- 接手前后的同步设置由玩家按[安装指南](https://github.com/wlyaaaaa/FrostCity-AI/blob/v0.3.0/pilot/SETUP.zh-CN.md)暂停和恢复。[从自己的游戏建库](https://github.com/wlyaaaaa/FrostCity-AI/blob/v0.3.0/catalog/README.zh-CN.md)用于查规则，开局无需预建数据库。独立执政默认从本局材料开始，攻略和往届记录留到赛后。第二张图的[本局核算](https://github.com/wlyaaaaa/FrostCity-AI/blob/v0.3.0/catalog/RUNTIME.zh-CN.md)和[八成人手开应急班次](https://github.com/wlyaaaaa/FrostCity-AI/blob/v0.3.0/docs/mechanics/field-checks.md)讲的是接力城同一暂停时刻的读数。

## 不许做

- 不用游戏原图，不展示原局成绩。

## 还没定

暂无。
