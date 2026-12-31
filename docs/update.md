# 网站怎么更新（v2 长期规矩）

改这份说明时，在原处改成现状，不往后追加；经过留在 Git 提交说明里。

接到“更新网页”或“更新网站”的对话独立主持本轮，从[第 1 步](#第-1-步-盘点这次要动什么实体级脏清单废除逐提交建表与审中审)盘点到发布、回读和收尾。执行、选型、派活、生图路由与复核分工一律以现行全局规则、技能和全局模型清单（`E:/.agents/config/model-roster.json`）为唯一权威，本手册不写死任何具体模型版本号。

## 一、已定的事和边界

- **启动与双轨：** “更新网页”和“更新网站”是同一句，只在本人开口时跑，通常每周一轮，实况不催本人发起更新。分**常规更新**（按脏实体增量推进）与**深度大修**（全站质量排查、跨板块集中翻修或大工程分批上线）双轨，两条轨共用同一份单一资产台账 `config/asset-audit-ledger.json`、同一套 5 条视觉契约硬门禁与同一把发布短锁（`published.json` + `.update.lock`）。常规更新比对过了直接发公网，发完按[第十二节](#十二发完给本人什么与恢复)告知。（2026-11-19、11-23～24、12-30）
- **全站 7 大更新板块（每轮一项不漏）：**
  1. **现役项目讲解页：** 实体级表里双查（对照关联仓库源码、`E:/PCConfig/docs/governance/scheduled_task_purpose_catalog.md`、换机恢复文档与跨仓串联机制，不抄单份接口契约）。
  2. **8 个冻结代码仓项目的公网展示页（三维度签收制）：** 代码仓彻底冻结仅指本机工程源码不再改；`cacb`、`codex-remote`、`github-index`、`meshclip-kit`、`openclaw-gateway`、`personal-expression`、`ramdisk-guardian`、`wechat-history-ai-bridge` 这 8 个公网展示页须先完成三维度全量验净（上次更新后源头终态理解 + 全部图片 0 P0 + 全部右栏细节与退役去向）并由主持签收写入 `config/asset-audit-ledger.json`（`showcaseSignoff`），之后日常更新静默免扫代码；遇公共样式升级、改名/去向变化或顺手见错仍联动修。
  3. **全部技能讲解页与技能墙：** 按 `E:/.agents/skills` 在供目录（直接下级含 `SKILL.md` 的目录，不含插件技能）与 `E:/.agents/config/personal-skill-supply.json` 同步在供数、增删改名、去向页与双向互跳；新技能插进现有顺序，不洗牌。
  4. **全部连接器：** 8 张 16:9 入口卡 + 独立讲解页，按实际接入服务与设备自动同步（新增自动补齐，转后备保留并改用途说明）；坚持「器物载体＋工艺字」画字一体，禁止网页普通黑体字叠字与发白渐变遮罩。
  5. **实况页（完整保留 8 项核对）：** 按[第九节](#九实况每次过的-8-条)全过 8 项 + 标识核对 + 变动/异常页整页核与没变共用页甲/乙轮换核，不缩减实况覆盖面。
  6. **规则页（`/rules/`）：** 随活动规则重生成（核本人版与访客版专题名单、适用范围与用途）+ `site-v2/first-layer/rules-page/常见情形.json` 逐条核对版号。
  7. **全量手册（`/guides/`，无彻底冻结）：** 全部未冻结且未归档的册结合 `tools/update.py ranges`「手册核对清单」、构建 `guide_sync_notes`、`watch_sources`、全站变动与当前实物/原图/程序画面核对，先跑过期同步脚本，有实质变动才改受影响小节与 `updated_at` 并同步公私双稿；**软冻结手册**（如 `cyberpunk-2077-guide`，`maintenance: "frozen"`）不主动翻修，但每轮必顺手一眼过，显错直修、过时或需拍板提醒本人；**已归档手册**（`archived: true`）默认跳过常规核对与改名扫描，临时册达完成判据转归档手册。平时在任务范围内顺手修手册仍照常直接办并同步双稿。
- **全站唯一硬冻结边界（禁令）：** 仅 `/principles/` 原理页禁进按需更新、补查或抽查。（2026-11-16、11-23、12-30）
- **设计基准：** 首页、全站动效、实况框架和已有页面的版式、画风照旧，另有明确要求才改；所有讲解页永久禁用 `buttonsBelow: true`（见[画里的按钮](design/layout-and-interaction.md#项目和技能讲解页画里的按钮)）；讲解页不放真截图，想放由本人另提改版式；实况与页面内的品牌/软件标志优先采用官方无框透明底原标，不手画粗糙 SVG。（2026-11-19、12-30、12-31）
- **图片质量标准（2026-12-30 正式废除 2026-11 旧错字容忍门槛）：** 废除「前 3 屏 2 字 / 其余 4 字起修、旧错不管、最多 4 轮带错上线」，统一改为 **P0 / P1 分级 + 智能生图路由**：
  - **P0（0 容忍，不论新旧 1 字必清，新图或改图必须 0 P0 才准入库）：** 错别字、鬼画符、漏字/多字致错义、错数/错符号、文字截断、画面穿帮、临时施工态词。
  - **P1（轻微标点/毛边且不影响阅读理解）：** 记入 `config/asset-audit-ledger.json` 备忘，随该图下次再改时顺清。
  - **修法路由（具体通道与型号一律按 `E:/.agents/config/model-roster.json` 与 `image-generation` 技能选）：**
    - **1–3 处局部错：** 带原图走全局模型清单指定的**保真局改通道**；同图 2 轮仍不净则换等价措辞或缩字重画；若保真局改通道撞配额，不阻塞已验净批次先上线，记账待下窗口续清。
    - **≥4 处或小字密集：** 先按[第六节](#六讲解页的写法标准)缩字减密（每块牌子缩成一两句独立大字，细节下沉右栏或拆两图），再走全局模型清单指定的**主力生图通道**整图重画。
    - **硬边界：** 改已有图带原图，改图提示由没写过稿的人写（改后不好看换没看过的人重写，只动一两行可不换人）；多构思比选、定方向候选图与重要正式成品按全局模型清单与生图技能双路并出、分开落盘、看图择优；禁止贴回原图或逐像素程序兜底。
- **陈旧底线与随源增删改：** 上一轮办完的按需更新就该补的内容，本轮不能还旧（源头无新数据、低频固定项与硬冻结的原理页除外）。电脑上增删改同轮改源头登记，确认已删除的撤对应展示项，不留“找不到”占位；暂时读不到的按[原读数规则](design/panel-content-contract.md#实况页上的标识)处理。（2026-11-28～12-03）
- **机制说明与预览清理：** 机制说明只在所管程序旁写一份，网页直接读，改程序同提交改说明；只能手写的进[手写字清单](live-handwritten.md)。家里 QA 站仅在须先给本人预看时临时开，新版公网回读成功后按[第 7 步](#第-7-步-发布公网回读清理与收尾)清旧址、旧 OSS 对象和退役图。（2026-11-22、11-28）
- **质量优先：** 6 小时是常规一轮的目标，质量优先，不能为赶时间漏做或带 P0 上线；不开“满 3 小时就不再开新页”的硬线。（2026-11-19、12-03、12-30）

## 二、技术账本与持续机制

- **单一资产验收台账（`config/asset-audit-ledger.json`）：** 由 `tools/asset_audit_ledger.py` 维护，按在用 WebP 的内容 SHA-256 记录验净状态（`clean_p0_zero` / `pending` / P1 备忘）、8 个冻结代码仓展示页的三维度签收（`showcaseSignoff`）和软冻结手册巡看记录（`soft_frozen_guides`）。**SHA-256 未变且已验净（`clean_p0_zero`）的图片日常更新免重复审图**；只要新增、替换或内容字节变化即自动标为 `pending`，必须 0 P0 验收通过后才重新记为 `clean_p0_zero`。
- **单页稿与编辑账：** 单页稿是文字原处（先改稿、按差异写改图提示、照稿核图再定稿）。编辑账记各实体上次核对的源头提交；只有正式发布并逐页回读成功后才推进到盘点时的提交，后进提交留下一轮。
- **私有更新记录：** 私有配套 `files/docs/按需更新记录.md` 开头留“下次先做”，下方每轮一段，只留最近 4 轮；编辑账、改名表和跨轮进度留在私有配套本项目区域，本轮临时目录只留本轮批次、副本与过程材料。同一处卡两次就改提醒或程序。
- **单轮串行与配额续清：** 同时只跑一轮，再次收到口令续原轮。生图通道临时受限时，先交付已验净（0 P0）页面与纯右栏更新，缺图或待局改项记账留待下窗口续清。

## 三、授权范围与不动什么

这次授权：盘点、改页、按[第八节](#八新项目新技能和新连接器)做合资格的新页、构建、向既有公开仓库 `main` 提交及正常推送、上传 OSS、部署 Pages、回读和发手机通知。

新公开去处、花钱、暴露密钥、强推和本人叫停的事项不在授权内。不因更新网页重跑整个项目或新增守护进程、定时任务、轮询服务；设计与原理页边界见第一节。

## 四、谁做

照全局规则与 `E:/.agents/config/model-roster.json` 分工。**本人定（2026-12-02）：** 写页线同时最多 3 条，写稿与审稿分离；写稿人只收该页事实、出处和第六节标准，写法反例与验收提醒单给审稿人。

## 五、七步执行流程

### 第 1 步 盘点这次要动什么（实体级脏清单，废除逐提交建表与审中审）

**先同步入口。** 在主仓 `git fetch origin`；`main` 干净且只落后时 `git merge --ff-only origin/main`。保留并行改动，不能快进就用 `git show origin/main:docs/update.md` 读最新流程。（本人定开工先同步，2026-12-03）

**有未结束的轮次就接手。** 查 `E:/Cache/wly-site-build/refresh-runs/update-*/update-batch.json`；`finished_at` 为空的进入原工作副本，跑 `python -B -X utf8 tools/update.py --batch <原批次> status` 按[接续](#十三本轮清单与工具命令)续跑。还在盘点没建批的，从 `git worktree list` 找本轮 `wt` 续办。

**没有未结束的轮次就开独立工作副本。** 以 Git 共享目录 `wly-oss/published.json` 的 `source_commit` 起分支（公网成品认 `commit` 与 `manifest.release_id`；带入更新工具变更用 `git log --oneline HEAD..origin/main -- tools/update.py tools/update_source_diffs.py tools/asset_audit_ledger.py docs/update.md` 核验后拣入，不改变网页比较基线）：

```powershell
$shared = git rev-parse --path-format=absolute --git-common-dir
$published = Get-Content -Raw -Encoding UTF8 (Join-Path $shared 'wly-oss/published.json') | ConvertFrom-Json
git log --first-parent --oneline "$($published.source_commit)..origin/main"
git diff --stat $published.source_commit origin/main
$stamp = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(8)).ToString('yyyyMMdd-HHmmss')
$run = "E:/Cache/wly-site-build/refresh-runs/update-$stamp"
git worktree add -b "update/$stamp" "$run/wt" $published.source_commit
Set-Location -LiteralPath "$run/wt"
```

按[第十四节](#十四东西在哪现有工具)备齐私有共用表输入后，执行实体级盘点（**不再建逐提交 `逐条表.json`、不再做主持抽 5 页、10% 复判（审中审）和无差别 3 项目机械轮换**）：

1. **程序输出脏实体清单与资产同步：**
   - 运行 `python -B -X utf8 tools/update.py --batch $batch ranges` 从 `published.json` 及上次核对基线输出各项目、技能、手册的脏实体与提交计数，以及 `源头与网页差项.json`。
   - 运行 `python -B -X utf8 tools/asset_audit_ledger.py sync` 同步在用 WebP 指纹，标出所有新增、改图或仍为 `pending` 的图片，以及 8 个冻结代码仓展示页的 `showcaseSignoff` 状态。
   - 先读私有配套 `按需更新记录.md` 的“下次先做”与上轮未结差项，优先补齐上轮就该补的项。
2. **现役项目与技能（板块 ①、③）：** 对脏清单中有源码/规则/文档变动的现役项目与技能做**实体级表里终态核对**——直接以现行代码、活动规则、`E:/PCConfig/docs/governance/scheduled_task_purpose_catalog.md`、换机恢复文档与实际运行状态为准，对照现有讲解页整页图与右栏判断“已对／改右栏／局改图／重画／新页／退役去向”。
   - 影响读者理解或用法的变化，用旧说法/关键叫法全站搜 `site-v2`（排除 `/principles/`）同步清理同类过时表述。
   - 对照 `E:/.agents/skills` 在供目录核对技能总数（见[源头与网页对照](#源头与网页对照)命令）、新装/退役/改名技能与双向互跳。
   - AI 百工谱（`/agents/`）、电脑大本营（`/pcconfig/`）、个人网站（`/wly0829-cn/`，含实况值守）在有上游规则/配置/网站变动时优先做整页终态核对。
3. **8 个冻结代码仓展示页（板块 ②）：** 查 `config/asset-audit-ledger.json` 的 `showcaseSignoff`：
   - 已签收（`showcase_certified: true`）且图片均 `clean_p0_zero` 的，日常更新静默免扫其代码仓；仅在全站公共样式/交互升级、跨页改名/去向变化或顺手发现明显错误时联动修。
   - 尚未签收的，先补齐三维度全量验净（源头终态理解 + 全部图片 0 P0 + 全部右栏细节与退役去向），通过后跑 `asset_audit_ledger.py certify-frozen` 落账签收。
4. **连接器（板块 ④）：** 对照各端实际接入服务与设备核对 8 张 16:9 入口卡与独立讲解页，新增自动补齐、转后备保留并改用途说明，严守「器物载体＋工艺字」无白雾叠字。
5. **实况、规则页、全量手册（板块 ⑤、⑥、⑦）：**
   - **实况（⑤）：** 结合 `源头与网页差项.json` 完整列齐[第九节](#九实况每次过的-8-条) 8 项与当轮甲/乙轮换核计划。
   - **规则页（⑥）：** 对照活动规则专题名单、两版适用范围与各专题用途；核构建提示/回执 `owner_rules.common_case_notes`，逐条对 `site-v2/first-layer/rules-page/常见情形.json`：只改措辞换依据句并记新版本，意思变了改该条，新增重要常态先看能否并入已有条再决定是否单列，依据已撤则删；一两句当轮改，新加或重写派人写并独立核事实，改完记当前版号并在收尾告知本人加删改了哪几条。
   - **全量手册（⑦）：** 逐本过一遍全部未冻结且未归档的册——先跑过期册内同步脚本（如 `command-my-ai/sync_from_roster.py`），结合 `ranges`「手册核对清单」、`watch_sources`、全站变动与当前实物/原图/程序画面核对图示、交互与「复制给 AI」底稿；事实真变才改受影响小节与 `updated_at`（B/C/A 公私双稿同更），临时册核完成判据与转归档手册，已归档册（`archived: true`）默认跳过常规核对与改名扫描。**软冻结手册（如 `cyberpunk-2077-guide`）每轮必顺手一眼过**：显错直修、发现过时或需拍板提醒本人。
6. **搜改名与定选页：** 确有改名时填 `盘点.json` 的 `renames` 并跑 `tools/update.py renames`（再 `rg -n -F --glob '!**/principles-page/**' -- '<原称呼>' site-v2` 补搜网页源）。逐页把改动归并到 `plan.json`，标清选页理由、读者应看到的结果和去向；没有要发的页时，完成全站盘点、实况 8 项、软冻结手册一眼过与未结差项复核后直接汇报即可，无需建空批次。

### 第 2 步 改已有的页

改稿、换图前用 `tools/update.py --batch $batch before` 留原图。按今天读者该看到什么改整页：**已有讲解页的图片不锁定张数，按现行事实自由增、删、改图**——旧话能原处更新或挤掉不重要旧内容的直接改图；长出独立新机制或单图字太密、超约三百字时直接页内加图或一拆二（沿用本页画风，仍不擅自给已上站项目另开新子页）；对应功能已砍掉、已并入别处或只剩废话的直接整张删图（同步清理失效锚点按钮与退役源图），不为凑屏数硬留。写到按钮或结果去向，定稿前先在现有页实点到能回答读者问题的那一项（含展开项），核对对象与时刻。

| 变动情形 | 做法 |
|---|---|
| 只动右栏的字 | 改稿不出图；清单只登记本页和定稿，转页后核该图节及同项目其他页原字 |
| 图上 1–3 处局部错或改一两行 | 改稿并带原图，按全局模型清单走**保真局改通道**；遇「原样未改」不盲目原样连撞（先排查字形过近，可用局部底色仅抹掉输入参考图上的错字单字、不削邻字重送 1 轮，抹底图只作生图输入绝不事后代码贴回）；单图 2 轮仍不净立即止损，改用**等价简短易写措辞（须同步改 `content.js` 的 `imageText` 保图文一字不差）或局部拓宽牌面 + 主力生图通道（GPT）带全页定稿重画**（重画后若仅余 1–2 个孤立单字再交局改收尾）；大批量修图（≥10 张）用不互卡并发出图＋后台异步独立验收（一并核宽高比与参考图一致防画幅漂移），优先跑首轮通过率高的常规待修图，撞配额时把在途已出图全部验收收齐后记账下窗口续清，不挡已验净页上线 |
| 图上 ≥4 处错、小字密集或改大块 | 先按[第六节](#六讲解页的写法标准)缩字减密、改全页稿，由独立写提示者按全局模型清单走**主力生图通道**带原图整图重画 |
| 页内新增或一拆二加图 | 沿用本页画风、材质与按钮形制生成新图节并补齐右栏与出处，按 0 P0 验收后并入本页（不另开新子页） |
| 删掉过时/已砍/废话图 | 从本页直接移除该图节，全站核查并改指或撤除指向该图锚点的按钮，发版收尾按零引用清理退役源图 |
| 改出来不好看 | 对照原图、新图和稿重写提示（动超过一两行换没看过的人）；禁止贴回原图或逐像素程序兜底 |
| 整页结构大改 | 用流水线重新生成整页 |

图与按钮照[画里的按钮](design/layout-and-interaction.md#项目和技能讲解页画里的按钮)执行（永久禁 `buttonsBelow: true`，按钮全部落画内既有材质）；逐字验收确保 **0 P0** 后用 `convert` 转页，并在最终验收后同步更新 `config/asset-audit-ledger.json`。

### 第 3 步 做新页

按[第八节](#八新项目新技能和新连接器)做新项目、新技能和新连接器讲解页；已上站项目增普通子页仅在本人另提时做。封面要接实况时，把同画风的实况按钮和其他按钮一起设计在画内。

#### 上站新项目的实况页

确定上站的新项目或需重排的旧项目，设计未定时先按实况第 7 条核通用模板，专门设计按五步办：
1. **读现状：** 查每个数的来源、维护方、刷新档和截至，原 App 已能看什么、网站补什么，有无和实况别页重复。
2. **出样子：** 没看过旧稿的人先生图（本人版两种不同排法 + 推荐版的访客版）；写清每个数落点、维护流程、更新时段与失败显示，尽量接已有任务与读口；重复项留一处另留跳转，会越积越多的固定大小加分页/入口；没人维护的数不显示，已有读数不擅撤；访客边界守[第七节](#七公开词三选一)、[内容契约](design/panel-content-contract.md#public-content-gate)与 `E:/PCConfig/docs/runtime/live-design/已定-逐块.md`。
3. **等本人定：** 主持核数齐不齐，把排法、访客范围、维护方式、一两年后的样子和工期做成题另办，本轮独立部分继续。
4. **施工与验收：** 照批准图改本页，后台补数由维护方接原出口；待发两版对批准图、发后两版回读。

### 第 4 步 实况过清单

与改页并行，逐项完成[第九节](#九实况每次过的-8-条) 8 项核对、标识核对与当轮甲/乙轮换核。

### 第 5 步 拼成预览站与 5 条硬门禁自检

- 插列表卡、所属项目跳转和“看实况”入口（确认实况确有内容再登记同款牌）；规则页随活动规则生成，原理页不动。跨多小时或过夜批次发版前，先核对 `origin/main` 并行新提交、最新活动规则版号（含 `常见情形.json`）与手册同步脚本，确保不拿滞后基线覆盖他线改动或带旧规则上线。
- 提交本轮源码后跑 `npm run build` 与 `scan`（详见[第十三节](#十三本轮清单与工具命令)），**必须 0 阻断通过以下 5 条确定性视觉契约硬门禁**（外加原有断链、公开底线词与规则预检）：
  1. **门禁 1（`组装.py` 静态源）：** 拦截任何已启用项目 `content.js` 中的 `buttonsBelow: true`。
  2. **门禁 2（`组装.py` + `scan_glance_dom.js`）：** 拦截连接器入口卡与封面把网页普通黑体字（`.piece__caption`）或发白渐变遮罩叠在插画上的旧回退写法。
  3. **门禁 3（`组装.py` 静态源）：** 对讲解页与连接器入口源文案（排除 `/principles/`、`/rules/`、`/live/`、`/guides/`）扫描短期施工态禁词，命中即阻断。
  4. **门禁 4（`scan_glance_dom.js` 渲染 DOM）：** 对讲解页实查相邻 `.picture` 白带间隔 > `8px` 或带 `.buttons-below`（`seam_gap`）、同排 `.pill` 异常高度差（`button_height_mismatch`）、以及「细节」按钮与同屏/邻屏按钮或相邻「细节」碰撞（`detail_collision`）。
  5. **门禁 5（`scan_glance.py` 缝隙实拍）：** 扫描讲解页（>=2 屏）自动从全页截图裁剪相邻屏交界上下各 `140px` 竖向拼成 `scan/seams/<stem>--seams.jpg`（写入 `row["seam_strip"]`），零额外截图开销，供发前一眼看穿所有屏间衔接。

### 第 6 步 新旧两版对着看

- 按[上公网前逐页比对](publish-and-scan.md#上公网前逐页比对)取同版旧成品与实际待发版，改过的页全看（含核对门禁 5 导出的 `seams/*.jpg` 连屏缝隙图），程序确认未改页一字未变；联动列表页抽看两三张，主持抽看改过的图。
- 对照第 1 步选页理由在实际待发版逐页看图、右栏和可点去向；图和右栏讲同一事时，少写条件会让人照图做错的图上也必须讲对。兼看内容有没有废话、亮点够不够干货、画面和按钮落点协调度、以及**所有新/改图确为 0 P0**。
- 变差或仍有 P0 的退回重修；已验净且别处没变差即可放行，通过后用 `asset_audit_ledger.py mark-clean`（及冻结展示页的 `certify-frozen`）更新台账。

### 第 7 步 发布、公网回读、清理与收尾

1. **实发与回读：** 通过验收的原批次、原成品按[第十三节](#十三本轮清单与工具命令)实发并逐页公网回读；核 `publish-receipt.json` 的发布状态与 `oss_retention`，按[公网检查](publish-and-scan.md#发布后在公网看页面)看实际页面。选定页全数回读成功后，批次自动推进编辑账并写入 PCConfig 本人更新回执（QA、规则日更与预演不推进）。
2. **旧址复查：** 从前版清单和本轮退役/改址记录取不带版本参数的正常旧址逐个实查：应退返回 404/410，该跳实点到新版目标；仍见旧内容就排查浏览器或边缘缓存（绕缓存回读不代替此步）。
3. **OSS 与源图清理：** 按 [OSS 回收回执](publish-and-scan.md#正式发布后回收-oss-旧对象)核删除和残留，必要时补跑；对照 `release-manifest.json`、现用页与脚本引用，清理无引用的旧 `-vN` 退役源图、本轮未采用过程图和用完的临时 PNG，再跑一次 `asset_audit_ledger.py sync` 确认台账无孤儿项。
4. **发后差项复比：** 首次完成选页回读后，程序自动跑 `ranges --recheck` 写入本轮 `源头与网页差项.json` 的 `recheck`（补跑前确认原批 `finished_at`、`public_readback` 与现役 `published.json` 一致）。主持逐项收口为已跟上／本来没旧／待本人定或不上站／来源读不到／仍需修；仍需修的查根因并补修回读，未结项续记“下次先做”。
5. **收尾抽查：** 全站抽 2～3 处有内容且上轮未抽的地方端到端对实际机制（至少 1 处实况从原设置/回执经读口追到本人版与访客版实际页面）；发现漏改修根因并扫全站同类。
6. **记账、合主线与告知：**
   - 在私有配套 `files/docs/按需更新记录.md` 记本轮目录、`run_id`、`source_commit`、成品 `commit`、`publication_release_id`、`publish-receipt.json`、改页与新页、资产台账核净与 P1 备忘、冻结展示页签收/软冻结手册巡看、实况 8 项与轮换组、旧址/OSS 回收、差项复比、收尾抽查、未结项与“下次先做”。
   - 拉取主线，将正式发布源码提交（含已更新的 `config/asset-audit-ledger.json`）合入最新 `origin/main`（保留并行改动）、推送、回读 `main` 并同步本机主仓；按[第十四节](#十四东西在哪现有工具)执行共用表收尾，提交并推送私有配套库。
   - 按[第十二节](#十二发完给本人什么与恢复)发手机通知并在对话简洁汇报。

## 六、讲解页的写法标准

**本人定（2026-12-01，EXPLAINSTD1201；2026-12-29 补强 4 条硬规矩）。** 总纲是私有配套 `site-v2/内容方针.md`，参考图和说明在 `files/site-v2/讲解页样例/`。

1. **写给谁：** 有常识的陌生人看得懂它做什么、怎么用、厉害在哪；删掉读者也没少知道任何具体信息的解释就删。
2. **讲亮点：** 先说对人有什么用，再说怎么做到；技术名后接人话，顶级 AI 一句话就能做到的不当亮点写。
3. **讲用法：** 顺着真实过程讲，有成品就画出来；项目封面在“它是什么”后写何时找 AI、怎么说。
4. **交代底子：** 写有帮助且不常变的模型、算法、依赖或刻意不用的做法。
5. **核出处：** 图上每个数和名字在该页出处单留一行，交图前独立核，每轮按出处复核；讲本事的文字照内容方针第 10 条不逐句追出处。（2026-12-03）
6. **性能快照：** 图写日期、样本和算法，出处单记程序和跑法；每轮及换模型/流程/电脑时按同算法重算，变动数用代码叠图；快慢与占用按电脑实际在用样子测，保留满载时段（见[仓库规则](../AGENTS.md)）。
7. **不写（硬禁令）：** 流水账、实况日常波动、难维护且未获准的内容；**禁止写施工中的短期临时状态**（尤其是几小时或几天内完工的「正在分批迁入中」「切换前主维护」「尚未切换」「施工中」等），讲解页图面与入口卡一律按既定完工终态写，当下施工进度只归实况。（本人 2026-12-29 定，构建门禁 3 硬拦）
8. **分工：** 实况取常变读数与当前状态（含换代会变的型号、档位）；讲解页讲相对稳定的原理、亮点、用法、限制和能拿到的结果。不影响理解和使用的内部轮班、检查频率等图与右栏都省掉；实况已有对应记录直接指过去。（2026-12-13）
9. **互相跳：** 按钮写清点开看什么；实况难懂的数旁放入口接到讲解页对应图；改到哪页才给哪页补。
10. **维护与强制表里双查（硬规矩）：** 技能看规则仓技能目录，项目看项目仓，连接器看服务/设备接入配置和实际可用范围。**写稿与核对必须同时核清「表」（对外用法、权限与边界）与「里」（幕后串联、跨仓/云端/脚本机制、防错兜底与多端协同）**——至少交叉对照 PCConfig 计划与外部任务目录（`E:/PCConfig/docs/governance/scheduled_task_purpose_catalog.md`）、换机恢复文档与关联仓库源码，不得只抄单份接口契约交差。（本人 2026-12-29 定）
11. **旧稿写得弱：** 本轮发现不合前 3 条的当轮改好；改完也不会更好懂或更显亮点的记理由跳过。（2026-12-02）
12. **图、右栏与器物工艺字（硬规矩）：** 图讲亮点和实用巧思，右栏放图外步骤、条件、数字、零碎功能和出处；亮点写成小字才放得下或超过约三百字时分两图，小字密图先把牌子缩成一两句独立大字再重画。**所有新出或重画的封面与入口卡不得把普通平板粗黑体直接悬空糊在插画或白雾上**，须为文字配齐贴合当页世界观的物理载体（信笺、铭牌、印签、匾额、纸带等）与对应工艺美术字。（2026-11-24、12-03；2026-12-29 补强，构建门禁 2 硬拦）

## 七、公开词（三选一）

全站统一用[公开内容关](design/panel-content-contract.md#public-content-gate)和本机 `docs/design/private-content-rules.md`（存在时）。出图前扫稿、构建时扫全站，见[扫描与公开词检查](publish-and-scan.md#扫描与公开词检查)。**本人定（2026-11-19）：** 命中由 AI 读整句，换说法／原样留／不上；普通词确属误伤才按 `file/word/text/reason` 记单句例外，不放宽整词；密钥、密码、手机号、证件号等公开底线不设例外。私有词单提示（`site_review_words.json`，含 `legal` 与 `guide`）单独核，确认可原样保留的句子记入[已判清单](../config/legal-reviewed-sentences.txt)。

## 八、新项目、新技能和新连接器

- **上站资格（2026-11-15～26）：** 以 `E:/PCConfig/registries/website-projects.json` 的 `website.visibility` 和本机归属表为准。三套停用旧备份照 AI 存档室总览留说明不另开页；新登记默认 `hidden`，由本轮 AI 初审，合公开边界的取可读名并改为 `public` 再做页，拿不准登记实况等本人定；公司项目只给本人看。
- **新连接器（2026-12-29）：** 每轮对照各端实际接入的服务与设备，按独立接入对象自动补进[技能页顶部](../site-v2/first-layer/list-pages/demo/AGENTS.md)（台式机与笔记本各列一张；首批八张两排各四张；转作后备继续保留并更新用途说明）。每张 16:9 入口卡与其独立讲解页同步上线，逐张核对去处；连接器讲接了什么、怎么接、能读写什么与限制，技能讲具体做事步骤与结果，两边互链不重复。
- **定画风（2026-12-11、12-29）：** 新项目、新技能和新连接器逐页提供多套画风方案，每套同时展示入口卡、点开后的讲解页全貌、背景与按钮感（正文可真实或模拟，重点看风格），本人选定后再正式制作。新技能可采用与所属项目不同的画风；每个连接器卡面、正文、背景、细节牌与按钮协调成套。
- **新项目与新技能流水线：**
  - 新项目：归属表“项目表”登记状态“要做”并查叫法表，在 `site-v2/建站流水线/` 跑 `python -X utf8 -I 工具/next_step.py --建卡 <项目ID>`，调研后按全局模型清单开放构思出多套画风方案供本人选。
  - 新技能：归属表登记所属项目与“要做”，用[准备命令](#十四东西在哪现有工具)加 `--project <项目ID>` 取父卡与稿件，在流水线目录跑 `python -X utf8 -I 工具/next_step.py <项目输出目录>` 创建补页卡。
- **卡片排序：** 新项目不填 `site-v2/site-assembly/站点设置.json`「项目先后」则排最后（小卡成单数照常发）。新技能插进「技能先后」同类附近、不与同项目卡上下左右相邻，其余技能卡不洗牌；新卡入口按第 5 步接齐。

## 九、实况每次过的 8 条

第 3～7 项在公网正式实况以本人身份看；核接口走页面同一 `/computer-access/live/v1/`，沿原配对和可见边界。

1. **随更新网页核的数和手写字。** 直接读 `E:/PCConfig/registries/live_refresh_policy.json` 的 `fields` 里 `on_demand`、`manual_fields`、`backup_top_table.on_demand`，对原来源核数和时间、改原登记或回执；备份大小取测量时间，副本内容日、确认日分开。台式机用 `E:/PCConfig/registries/machine.json` 的 `hardware.configuration`、型号和 `hardware.observed_at`，副机用 `E:/PCConfig/registries/remote_computer_mcp.secondary_laptop.json` 的 `hardware` 及 `hardware.observed_at`，手机型号回退用 `E:/PCConfig/docs/recovery/android-phone-switch.md` 和原核实记录。按[手写字清单](live-handwritten.md)和 `site-v2` 里的“按需更新快核”注释核现行来源；新手写项进清单，机制数字并在源码旁写“核法”。发后回读数及来源时刻，缺证据、回读还旧的记本轮。
   - **另核日用软件与备份分组：** 「软件与环境」上方版本表对 `projects/pcconfig/records?section=software`；日用块读 `section=software_versions` 逐项核厂商同产品同渠道最新版（驱动对机型），能比的写回结论与核对日，比不了的旁注原因；结果未接进日用块读口按差项交来源方。备份类别增删改名由后端 `data.groups` 定义分组与次序，旧回包按 `site-v2/live/backups/page.js` 回落。
2. **百工谱本周新会。** 按 `projects/agents/weekly-new` 的 `on_demand` 更新 `site-v2/live/project/weekly-new.json` 与真实周区间；`change` 每条一句一行、1440 宽 20 汉字以内，随构建带入。预览里逐条点开本期链接，确认落在讲这件事的图上并核「细节」（不光看技能名）。
3. **项目页的卡。** 从实况在用名册（含无讲解页的）按本轮变化、异常、未结项挑 0～2 个会改变本人判断的项目，再随机抽 1 个近期没看的；以本人会问的事读页面：常问有持续来源却答不出的建议加，口径误导或入口错的建议改，一次性/重复/归别页的建议撤并，已有字段断读或不合定稿直接恢复。加改撤请本人看现状局部截图与改后生图（撤项带相邻卡）；新卡从 `projects/<ID>` 现有字段取、不前端写死，等本人定不挡独立工作。
4. **手机和电脑的“其他”。** 看「手机 → 应用」「电脑 → 使用时间」，对 `phone/apps`、`computer/usage`；真能分的交来源登记，其余留“其他”。
5. **打开记录。** 按本轮页面打开名单核本人一周打开数和每日缺项（覆盖满 7 天才可报“一周没打开”，新页从实际接入时算），结论只留本轮。在网站源码根目录跑只读命令：

   ```powershell
   $catalog = (Resolve-Path -LiteralPath 'site-v2/live/_lib/live-opened-catalog.json').Path
   & 'E:/Data/RemoteComputerMCP/.venv/Scripts/python.exe' -B -X utf8 'E:/PCConfig/tools/remote-computer-mcp/owner_views.py' --runtime-root 'E:/Data/RemoteComputerMCP' --weeks 1 --catalog $catalog
   ```

6. **技能与实况互通。** 新技能从预览点到具体项目和段落；技能增删改时按两版范围核技能榜中文名和所属项目接入单的 `skills`；发后从项目卡点「名下技能」核对交集一致（无交集时不跳技能墙）。以 `computer`、`projects/agents`、`tasks?scope=automation` 对设备、型号、自动任务，核后台已供但页面未展示的字段。
7. **新项目进实况。** 从列表进详情，核 `projects?state=active`、`projects/<ID>` 登记 ID 一致，通用模板显示正确项目名、说明和已采字段；需专门设计按[上站新项目的实况页](#上站新项目的实况页)另办。
8. **访客范围。** 抽 3 处可能影响公开边界的内容，对现行公开规则和词表，真有变化按[第七节](#七公开词三选一)办。

**标识核对（2026-11-26～27）：** 实况与规则页标识照[内容契约](design/panel-content-contract.md#实况页上的标识)——能从源头取的改程序生成，确需手写的进清单按第 1 项核；其余清单外手写标识直接撤掉并发后告知本人。本人建的页面、功能、开关需本人定。

**变动/异常整页核与甲乙轮换核：** 从上次办完的按需更新算，代码、登记、来源或说明变了的实况页当轮整页看，查到错误、过时、误导或难懂处当轮改；自动提示异常和未结差项每轮都核。没变的共用页每轮轮换甲/乙一组，两组都过首页；每页从实际来源对一处关键值或明确增删，核本人版与访客版的单位、时间窗、空值与真零、入口和公开范围：

- **甲组：** 实况首页；电脑、笔记本、存储、卡顿和游戏帧率、功耗、谁在占、使用时间、安全；授权与状态、连接；计划任务和任务详情；备份总览与一个适用的集合详情。
- **乙组：** 实况首页；手机和应用、海外流量、软件与环境、自启动、通知；智能体和开场、AI 对话和对话详情；自动任务和类别、怎么干、单件、单轮；等你的事和事项详情、AI 账本和单件；项目列表、详情和记录模板，以及网站来访。

新页本轮整页看并归一组；项目详情和记录模板轮换抽一个现役项目（可用第 3 项）。不开另一次每周检查或常驻任务。

### 源头与网页对照

盘点和收尾复核从此找来源及对应页块（刷新档看 `E:/PCConfig/registries/live_refresh_policy.json`，生产者看 `E:/PCConfig/registries/dashboard_sources.json` 和项目接入单；正常自动供给的块不手动刷新）：

- **项目：** `E:/PCConfig/registries/website-projects.json`、项目 `docs/live.contract.json` 或私有接入单 → 实况「项目」列表/详情、讲解页项目列表。核已定上站却缺实况详情、接入单或已批栏目指标的；差项提示缺讲解页时漏带即恢复，新合资格按第 3 步做。
- **技能：** 规则仓 `E:/.agents/config/personal-skill-supply.json` 与 `E:/.agents/skills/` → 实况「智能体」技能榜、项目页技能、技能讲解页。核新装、退役（按[退役内容的去处](design/panel-content-contract.md#退役内容的去处)留去向）、改名；百工谱总览第 2 张图在供数取自 `E:/.agents/skills/` 直接下级有 `SKILL.md` 的目录（不含插件技能），变动则生图改数并同步稿：

  ```powershell
  @(Get-ChildItem -LiteralPath 'E:/.agents/skills' -Directory |
      Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'SKILL.md') -PathType Leaf }).Count
  ```

- **自动任务**（AI 约好的事、翻译官、自动修理）：`E:/PCConfig/registries/dashboard_sources.json` 与 `E:/PCConfig/tools/remote-computer-mcp/automation/` → 实况「自动任务」类别卡/详情、实况值守讲解；登记缺字段交维护方回源补。
- **计划任务：** Windows 任务计划程序现场、`E:/PCConfig/docs/governance/scheduled_task_purpose_catalog.md` 与漂移检查回执 → `/live/tasks/`、`/live/task/`；核“没写用途”数与新增停改任务，抽中详情对原业务回执（不拿调度退出码充业务结果）。
- **随身桌面：** Sunshine 串流/换屏记录及每日 `SunshineRemote-VerifyPath-Daily` 回执 → 实况「随身桌面」与电脑页 Moonlight 行；手机实连单独确认。
- **智能体与压缩线：** 规则仓 `E:/.agents/config/model-roster.json`、三家已装设置与适配覆盖 → 实况「智能体」卡、百工谱选型页。压缩线从 `E:/PCConfig/registries/dashboard_sources.json` 的 `agent_hooks` 查 Claude `settings.json`（`compactMetadata.preTokens`）、Codex `config.toml`（`sessions` `compacted` 前 `token_count.info.last_token_usage.total_tokens`）与 Antigravity `~/.gemini/antigravity/conversations/`，核自动压缩中位。
- **钩子与开场：** 规则仓 `E:/.agents/config/hook-catalog.json`、`E:/.agents/config/agent-hook-coverage.json`、受管钩子已装运行包注释/执行常量、花费面板插件与 `E:/.agents/docs/operations/context-hooks.md` → 实况「智能体」钩子表、`/live/agents/opening/`、百工谱 `agents/content.js` 讲钩子段（总览 `project-03`/`09`、规矩落地 `02`/`05` 图文及 `06`/`07`/`09` 图文与 `03`/`04`/`08`/`10`/`11` 右栏）。核无独立字段的手写设定数，改随包说明须重装包再回读。
- **等你的事、AI 对话、AI 账本：** 各自登记与采集接口 → 实况首页、`/live/items/`、`/live/chats/`、`/live/ledger/`；仅机制变化时核写死说法与实况值守讲解。
- **电脑、笔记本、软件/运行环境/自启动：** `E:/PCConfig/registries/machine.json`、`E:/PCConfig/registries/remote_computer_mcp.secondary_laptop.json`、`projects/pcconfig/records?section=software|software_versions|runtimes|startup_*`（含 `automatic_results['30'|'39'|'40']`） → `/live/computer/`、`/live/laptop/`、`/live/environment/`、`/live/startup/`、电脑大本营。
- **手机与备份：** 手机桥 `E:/PCConfig/docs/runtime/phone-direct.md`、phone-collector 仓 `config/phone-app-categories.json` → `/live/phone/` 及应用子页、设备卡；`E:/PCConfig/registries/core_recovery.json` 的 `backup_sets` 及原回执 → `/live/backups/`、`/live/backup/`、电脑大本营备份页（分开核副本内容日与核对成功日）。
- **规则页与手册 `/guides/`：** 活动规则版本 + `常见情形.json` → `/rules/`；`site-v2/first-layer/guides-page/content/` 与本机本人稿 `WLY_PRIVATE_GUIDES_DIR`（配套库 `files/.publish/private/guides/`） → `/guides/`（全部非 `frozen` 册核实同步双稿，软冻结册如 `cyberpunk-2077-guide` 每轮顺手一眼过，保留[统一宽卡、标题细眉和底层柔光](design/guides-blueprint.md)）。

| 页面族 | 原来源 → 对应页块 | 主要更新方式 | 谁维护 | 更新网页时要看什么 |
| --- | --- | --- | --- | --- |
| 页面读数时刻和离线显示 | PCConfig `home`、`home?view=header`、`screen`、各子卡读口与[阿里云最新公开数据](publish-and-scan.md#访客直读) → 实况首页/子卡、顶栏和副屏 | 在线快发和后台完成包按各块档位 | PCConfig 实况后台、网站前端 | 分清访问时钟、应答外层、正文和实际成功读数；断连核准许展示的正文与采样时刻。 |
| 存储、清理 | TimeAudit；PCConfig `computer/storage`、`folders-dashboard.json`、`folder-liveness.json`、`volume-history.json`、清理/数据库/云配额/OSS 回执 → `/live/storage/`、电脑盘读数、备份容量 | 容量实时；目录盘点分批；历史、云与清理按各自回执 | PCConfig 存储/清理/云端、TimeAudit | 核磁盘、类别及工具增删改；区分容量采样、目录水位与清理成功，跳过或失败不当释放量为零。 |
| 账号登录和余额 | PCConfig `computer` 的 `site_logins`、本人版 `balances` → `/live/computer/#grp-accounts` | 登录定期核验；余额和开销按各自周期 | 搜索、云服务、PCConfig 实况后台 | 对照固定名单、最近确认与当前核验时刻，访客只显登录。 |
| 海外流量 | PCConfig `record_mihomo_traffic.py` 的 `MihomoTraffic/latest.json`、小时记录、进程归因与固定出口回执 → `computer/traffic`、`/live/traffic/` | 计划任务小时汇总，页面读实际覆盖 | PCConfig 流量和代理计量 | 核周期、单位、线路与覆盖范围；只读到部分就是下限，不拿某路成功补齐他路。 |
| 卡顿帧率、功耗、谁在占、使用时间 | TimeAudit `ARCHITECTURE.md`；PCConfig `computer/smooth|power|apps|usage`、手机 `phone/charts?group=usage` → 电脑及同名实况页、手机联显 | 当前采样实时，曲线与历史按原统计周期 | TimeAudit、PCConfig、手机采集 | 核采集/字段变动、覆盖窗、单位、无样本与真零；帧率与卡顿、日电量与功耗曲线、当日争抢与七日范围、前台已记与已入库分别核。 |
| 安全 | Windows Defender、防火墙、系统更新、Windows 事件与 TimeAudit 进程生命周期 → `computer/security`、`/live/security/` | 防护异步、更新按周期、审计用原事件时刻 | PCConfig 安全、TimeAudit | 核分类增删及访客范围，每块按自己成功读口。 |
| 授权与状态、连接 | PasswordCenter、锁屏与主副机状态；PCConfig `access`、`temporary`、`connect`、`external_health.py` → `/computer-access/`、实况共用栏、电脑及笔记本页 | 授权与锁屏实时，连接异步，外站探测按原档 | PasswordCenter、PCConfig 授权与连接 | 分别核主机、副机、连接正文与实际探测时间，站点到期看业务期限。 |
| 通知 | PCConfig 发送/重试/补邮回执与 `cockpit_notify.json` → `notifications/deliveries|statistics`、实况通知页 | 列表异步、统计小时汇总 | 通知与自动任务维护方 | 核渠道、分段、统计范围和两版允许正文。 |
| 来访、组装和发布 | [网站实况来源](live.md)、`live.contract.json`、`query-site-visitors.py --monitor-sources`、组装与发布回执 → 个人网站实况卡与来访明细 | 来访小时巡检，组装发布完成写入 | 网站、PCConfig 巡检、构建发布 | 核来源、窗口、覆盖和渠道；未读到不当零，各用各自时刻。 |
| 项目业务细项 | 原项目 `docs/live.contract.json` / 私有接入单与成功回执 → `/live/project/`、`/live/records/`、项目成品 | 原业务采集/任务供数，PCConfig 投影 | 原项目、PCConfig、网站 | 核栏目指标增删改，抽一项回溯真源；冻结代码仓项目照签收边界。 |
| AI 用到时顺手补 | 中文速记员 `file_job.py`、规则仓 `Test-PersonalSkillSupply.ps1`、识字放大镜留存盘点、固定盘目录盘点、双代理核验、恢复工具包完整核验、来访查询和登录核验 | 原操作完成时沿原出口供数 | 原命令所在项目或技能维护方 | 核接入与完整范围，局部查询/缓存命中/失败不当完整盘点或新成功。 |

## 十、顺带看到的事与故障交接

- **本人定（2026-12-02）：** 现行 README、AGENTS.md、docs 与实际不符的在原项目当轮对齐，来不及的记“下次先做”；项目故障能一两步修完的当场修，其余按 `E:/PCConfig/docs/runtime/new-failure-handoff.md` 的“故障收件箱”交实况自动修理（同一件最多两轮）。冻结代码仓不动源码，他人有未提交改动的只登记，本轮独立部分继续。
- 网站更新交出的故障带 `source=website-update` 与原 `issue_key`；验收确认受影响版本均已恢复后，用同一来源与键补交 `kind=recovered`（附核实时间与证据）并回读实况「自动任务」确认已收起（自动修理暂停时照常交回执）。第 1 步核上轮未结时同步对账，漏报补回，未恢复续记“下次先做”。

## 十一、估时、止损与并发发布锁

选页后估一次现实用时和 AI 工时（分家族记，按实际选页与最近可比轮次估，不为报价停下）；能并行就并行，质量优先，超时在收尾说明原因。遇以下情况暂停受影响部分、在对话说明并发手机通知：
1. 连续新出/改图出现系统性退化（如先改的 5 张图改提示后仍有 ≥2 张不如旧版或连卡同一处 P0）。
2. 盘点核对发现批量系统性误判（如上游接口或登记结构突变）。
3. 合版与另一线改同一处，先对清各自要发布的字节再继续。

常规更新、深度大修与 QA 各用独立工作副本、批次和回执，正式发布共用[原入口和短锁](publish-and-scan.md#发布做什么)。另一线先发时重读 `published.json`，保留本轮原盘点与前版证据，合入先发源码、重组、按新基线复扫预演并重比受影响页。

## 十二、发完给本人什么与恢复

**本人定（2026-11-23～24）：** 发一条手机通知说更新好了、改了几页；在对话用两三句说改了几页、新开几页（新技能附名称和归属）、新/改图 0 P0 验收与待下窗口局改项（如有）、冻结展示页签收与软冻结手册巡看结论、规则页常见情形增删改及撤掉的无用标识；超时加一句原因。确实无页要发则在对话汇报盘点结论。

`pwsh -NoProfile -File E:/PCConfig/tools/Send-OwnerNotice.ps1 -Text "一句话"`

需本人拍板的登记实况；必须看图对比的按 report-page 挂题页（大工程一律挂原汇报页），只放待定题。需要[恢复成品](publish-and-scan.md#成品恢复)时，紧邻上一成功版用已核成品，更早版从源码重组并走现役发布回读。

## 十三、本轮清单与工具命令

用第 1 步的 `$run` 或原批次目录。改名写 `盘点.json` 的 `renames`（`old/new/kind`，确有改名把私有配套 `files/site-v2/trial/first-projects` 填入 `drafts_dir` 搜现存稿库，本轮已改稿用 `rename_inputs` 附查），选页写 `plan.json`。

**接续原则：** 在原工作副本指回原 `update-batch.json`，实发中断先跑 `result` 核 `publish-NN/publish-receipt.json`。已正式交付并回读的只补收尾不重发；仅预演或证实未上传、上传为零、无成品提交部署的才可在原批重组；已上传/已部署或不明的保留原成品续发（若另一版已上线则报冲突并暂停，不改回执、不回退公网）。

```powershell
# 第 1 步：脏实体范围、源头差项与单一资产台账同步
$batch = '<本轮目录>/update-batch.json'
python -B -X utf8 tools/update.py --batch $batch ranges
python -B -X utf8 tools/asset_audit_ledger.py sync
# 确有改名时
python -B -X utf8 tools/update.py renames --plan '<本轮目录>/盘点.json'
# 选页建批并留原图
python -B -X utf8 tools/update.py --batch $batch init --plan '<本轮目录>/plan.json'
python -B -X utf8 tools/update.py --batch $batch before
# 改稿、生图/局改并完成 0 P0 核图后转页（局部重转加 --pages 编号或地址）
python -B -X utf8 tools/update.py --batch $batch convert
# 提交本轮网页源、采用图与随站数据，然后完整构建（自动跑规则预检与门禁 1/2/3）
npm run build
# 渲染扫描（自动跑门禁 2/4 与门禁 5 导 seams/<stem>--seams.jpg；偶发超时加 --retry-failed 或 --merge-from）
python -B -X utf8 tools/update.py --batch $batch scan --dist dist
# 改动外壳、排版引擎或共享脚本时，中途扫受影响页与代表页，里程碑/收工前全站扫：
# python -B -X utf8 site-astro/tools/scan_glance.py --dist dist --pages all --out '<本轮目录>/scan'
# 预演、人工比对（含核 seams/*.jpg 与 0 P0）通过后标记台账并正式发布
python -B -X utf8 tools/update.py --batch $batch publish --dist dist --dry-run
python -B -X utf8 tools/asset_audit_ledger.py mark-clean --paths <本轮验净图路径...> --date <YYYY-MM-DD> --note "<简注>"
# 8 个冻结代码仓展示页三维度验净签收时：
# python -B -X utf8 tools/asset_audit_ledger.py certify-frozen --date <YYYY-MM-DD>
python -B -X utf8 tools/update.py --batch $batch publish --dist dist
python -B -X utf8 tools/update.py --batch $batch result
```

- **选页与记账要点：** `pages` 每页写稳定英文编号、`route`、`title`、`reason`；转定稿填 `project/draft_page/draft_dir`，只改右栏 `details_only:true`，换图填 `images`，新页 `new:true`，暂缓写 `deferred`；联动页写 `references`。顶层 `book_reviews` 按 `project-<ID>` / `skill-<ID>` / `website` 记本轮核到的源头提交与时间（发布回读成功才落账）。旧页地址映射见 `config/legacy-page-routes.json`。
- **转页安全护栏：** `convert` 只转选中稿与图；网页已有而稿里没有的整块会报错停下（留则补进稿，删先问本人）；“看实况”牌匾保留原位；按钮字在按钮图表找不到时先配图登记或核字。转页后又改稿图，发布前先隔离候选核一字不差再重 `convert` 与重建。
- **发布回执补记：** 历史成功批次缺本人更新回执可用 `python -B -X utf8 tools/update.py --batch '<原批次>' record-owner-update` 补交。
- **出图入口：** 私有流水线用 `check_draft.py <项目输出目录> --页 <页名>` 核稿；生图路由严格按 `E:/.agents/config/model-roster.json` 与 `image-generation` 技能执行。修字每轮用独立输出目录并传当前最优参考图绝对路径，提示写“第 N 处：<该写成的整句>”，不拆偏旁，注明其余画面与字不动、用规范简体字；同图保真局改 2 轮不净即换措辞或缩字重画。

### 加页、改名、撤页或改址

实况页新增或改址时，同步核 `site-v2/live/_lib/live-client.js` 与 `live-opened-catalog.json`。

- **已有项目加普通子页：** 本人另提时走流水线写稿、检查、出图、转页并同批登记。
- **技能讲解改名：** 同步归属表、项目卡、单页稿、外层、页标题与写旧名的封面，选中原页与技能墙并回读两处。
- **撤页或改址：** 已上站冻结项目入存档段，停用功能标停用，技能原址留去向；改址保留旧书签跳转，全站搜旧地址与原显示名（跳过原理页）更新上级列表与跨页推荐并核站点地图。本人明确彻底下线的走整份成品发布入口并复查 404/410。

## 十四、东西在哪、现有工具

公开仓放组装源码、视觉契约门禁、单一资产台账和在用素材；私有配套放编辑底稿、画风、提示和记录。

| 位置 | 放什么 |
|---|---|
| `site-v2/site-assembly/` | `组装.py`（含门禁 1/2/3）、`压图.py`、`站点设置.json` |
| `site-astro/tools/` | `scan_glance.py`（含门禁 5 缝隙图）、`scan_glance_dom.js`（含门禁 2/4）、`scan_glance.json`、`link_check.py` |
| `tools/` | `update.py`、`update_source_diffs.py`、`asset_audit_ledger.py`（单一资产台账 CLI）、`preview_site.py` |
| `config/` | `asset-audit-ledger.json`（在用 WebP SHA-256 验净与冻结展示页签收台账）、`legacy-page-routes.json`、`legal-reviewed-sentences.txt` |
| `site-v2/trial/first-projects/` | 项目外层索引、`网站示意/` 网页源与在用素材 |
| `site-v2/first-layer/` | 页眉、列表页、原理、规则、手册、连接电脑、授权与信任弹窗源码 |
| `site-v2/home-build/`、`site-v2/live/` | 首页与现行实况前端、打开记录名单、随站静态数据 |
| 私有配套 `site-v2/建站流水线/`、`内容方针.md` | 新项目/补技能页流程、单子、程序与内容总纲 |

- **构建、预览与压图：** `npm run build` 生成 `dist/`（可先 `python -B -X utf8 scripts/build-site.py --preflight` 跑 1 秒规则预检）；单页源码预览用 `python -X utf8 -I site-v2/建站流水线/工具/preview.py`（前提：先运行本节下方 `共用表.py prepare --worktree`，该脚本由私有配套准备命令落入工作副本）；预压 WebP 用 `python -B -X utf8 site-v2/site-assembly/压图.py '@图清单.txt'`（定稿规定首页 `images/screen1-textlayer-v2.webp` 保留原字节），只留现用 WebP、用完删临时 PNG。
- **资源与发布：** HTML 在 Pages、图片字体脚本样式在 OSS，见[资源契约](oss-publication.md)与[发布与扫描](publish-and-scan.md)。
- **私有输入准备与收尾：** 从本轮工作副本根准备共用表、规则公开改写和流水线工具（按项目取稿可重复加 `--project <项目ID>`）；正式发布并逐页回读成功后运行 `finish` 存回改过的共用表并同步私有配套库：

```powershell
$worktree = (Get-Location).Path
$companion = & 'E:/.agents/skills/project-entry-gate/scripts/Get-ProjectPrivateCompanion.ps1' -Repo 'wlyaaaaa/wly0829.cn' -RepoPath $worktree -Json | ConvertFrom-Json
$companionProject = Join-Path $companion.registered_target.path $companion.prefix
$inputs = Join-Path $companionProject 'files/site-v2/建站流水线/工具/共用表.py'
python -B -X utf8 $inputs prepare --worktree $worktree
# 发布回读成功后收尾：
# python -B -X utf8 $inputs finish --worktree $worktree --batch $batch
```
