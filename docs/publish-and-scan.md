# 构建、扫描与发布操作

按需更新从 [网站怎么更新](update.md) 的批次入口走，发布同一批次的选页。以下是组装、扫描、回收及独立发布整份成品时使用的共用工具。QA 和按需更新各用自己的源码、成品和回执；家里 QA 站另有安排，按需发布只切公网。

## 工作副本、依赖与构建

在本轮工作副本从仓库根运行 `npm run build`。`scripts/build-site.py` 组装 `site-v2/` 网页源和 `site-v2/live/` 的实况前端，生成完整 `dist/`，最后离线改写 OSS 资源地址。旧 `/cockpit/` 四个地址由同一构建生成跳转，保留查询参数和 hash。

旧项目、技能和规则页的跳转由构建读取 `config/legacy-page-routes.json` 的地址和别名，以及 `site-astro/sources/frozen-site/manifest.json` 的旧路由清单。

按 [README](../README.md) 配齐本机输入。正式构建从包含本轮提交的干净工作副本开始。预览只读已有 `dist/`，结束后关闭本任务起的预览进程。

```powershell
npm run build
python -B -X utf8 site-v2/site-assembly/组装.py --只检查 --output dist
npm run preview -- --host 127.0.0.1 --port 5194
```

`dist/.build-receipt.json` 记录真实源码身份、输入指纹、文件清单、构建时间与各步骤耗时，`release-manifest.json` 与 `release-identity.json` 由现有准备库封口。冻结输入时，主副机登记取连接电脑页使用的固定接法，网站项目名册取允许预览的仓库和隐藏的项目、技能。项目预览取实际采用的图片地址、成品文件名、图片内容摘要和 Typora 的编辑器链接。源码、规则和公开词表仍按整份记录。发布前核对本次回执所冻结的输入，规则的公开边界按下文核对。没有成功封口就不进入正式发布。源码未提交时记 `Unknown`，不冒充提交版本。可复现的发布清单不写每次变化的构建时钟，实际时间只在构建回执里。

`site-v2/first-layer/rules-page/demo/` 的 `index.html` 和 `topic-*.html` 由本轮冻结的规则生成，作为本地构建产物忽略。模板、样式和脚本仍在仓库。正式更新时把确应上线的规则首页和变化专题列进选页；构建回执的 `source_commit` 应与本轮源码提交一致。

普通组装和规则日更在确定版号时，从规则仓对应发布目录复制 `release.json`、约法和专题到 `E:/Cache/wly-site-build/rules-snapshot-*/<版号>/`。默认选活动版；指定旧版时只需在复制那一刻还能读取，已签规则页沿用签稿。每轮最多留一份临时副本，进程退出时自己删；意外中断的残留由现有网站缓存清理按一天未使用回收。规则文件不进 Git、`dist` 或 OSS。

实况项目详情的「界面」卡由组装从登记的原图生成多档 WebP 缩略图。浏览器按卡片实际显示尺寸和屏幕像素密度选档，目标是宽高都达到屏幕实际占用像素的两倍，上限为源图取景的尺寸。点开时读取压过的全尺寸图片。界面图源和登记写法见 [实况项目界面图](../site-v2/site-assembly/AGENTS.md#实况项目界面图)。

组装整站时 `压图.py` 先清理未引用的素材，再对保留的 PNG 和静态无损 WebP 尝试压小。已有损 WebP、JPEG 和矢量图沿用已有编码，首页已定稿的透明标题层保留原字节。OSS 改写和发布后旧对象回收沿用下文入口。

压图仍是组装的固定步骤。原图内容和编码器没变就复用结果；没能压小的只留一条空记录。缓存放在当前工作副本的 `.cache/site-assembly/compressed/`，每次压图完成就清掉不再使用的条目。空间随在用图片大小变化，不按更新轮次或年份累积；清空缓存只会让下次重新压图。

讲解页和原理页验慢网：首屏图出齐后先取下方第一张正文图，停在首屏时不继续取其他正文图；往下翻继续提前取一张，已取好的图仍按原样播放入场动效。

内容缓存放在忽略的 `.cache/site-assembly/`，删除后自动重建；规则页缓存按本轮规则版号、快照内容和模板内容取用。`python -B -X utf8 scripts/build-site.py --full --cache-dir .cache/cold-build` 用一个新的空缓存目录验证全冷构建。`python -B -X utf8 tests/test_incremental_build.py` 会实际改一页、对比增量与空缓存构建的完整文件名和 SHA-256（构建回执含时钟与耗时，单独排除），最后还原源文件。

## 扫描与公开词检查

`<dist>` 是仓库根 `npm run build` 生成的完整成品目录。构建已调用 `finalize-dist`；扫描和发布直接使用它。

```powershell
python -B -X utf8 site-astro/tools/scan_glance.py --dist <dist>
# 检查全站或指定路由；--out 指定本次扫描目录。
python -B -X utf8 site-astro/tools/scan_glance.py --dist <dist> --pages all --out <扫描目录>
python -B -X utf8 site-astro/tools/scan_glance.py --dist <dist> --pages /projects/daily-preferences/,/projects/password-center/
python -B -X utf8 site-astro/tools/publish_site.py --word-check-only <dist>
```

扫描默认 `published-diff`，按 Git 共享目录 `wly-oss/published.json` 比较上次成功发布与当前 HTML；外壳、排版引擎或共享脚本变化时用 `--pages all`。缺少成功记录时工具提示回退 `changed`，此时核实真实前版和累计范围。默认结果在 dist 同级 `scan-glance`，查看 `scan-result.json` 的逐页结果、截图、计时和 `dist_files_sha256`；`live_unavailable` 单列为实时接口不可用。扫描提示在线上现版同样出现、这一版又没碰到那一处的，拿同一批页面在线上现版和这一版各扫一次比对，再写 `scan-review.json`：`scan_sha256` 填这份 `scan-result.json` 的 SHA-256，`findings` 逐条写 `index`（`failures` 里的序号，从 1 起）和比对后的理由；正式发布加 `--scan-review <文件>`，没写理由的条目照旧拦。按需更新批次用 `tools/update.py --batch <批次> publish --scan-review <文件>` 原样转给发布器。

扫描等页眉回顶过渡和讲解图对焦播完再取样，不把图牌正常接替备用字、备用字牌显示时暂未出现的数字、快讯横向滚动和卡图的装饰光晕当成遮挡或溢出。控件中心实际命中自己或子元素时，不因外层禁止指针事件报遮挡。自动任务的上次结果在收起且有可见可用的展开按钮时，不把预览下方的正文当作纵向裁字。卡内纵向列表能滚到看全的文字不报裁字，滚到底仍读不全、被内层或外框裁掉的照查。规则正文里借历史出处碰巧命中的日期、智能体页正常的「截至」读数也不算陈旧，来源滞后和技能汇总仍提示核对。

比对后放行只说明本版有没有新增问题，线上已有的问题仍留在原账。验收时由 AI 看实际受影响的地方，判断初开、只读到一部分和重读时能不能看清。

扫描依赖 Playwright、Pillow 和 urllib3。电脑用 1536×860 的桌面上下文，手机用 390×844 的移动设备上下文（支持触摸、识别页面视口）；本站 `width=1440` 的页面在手机上按整页等比缩小，不按 390 宽重新排版。复用同一扫描输出目录可复用其中的 `oss-cache`；`proxy_stats`、`proxy_requests` 和 `attempts` 保存传输、缓存与重试证据。仅扫描静态稳定画面，不录屏。

扫描实况页、旧 `/cockpit/` 跳转页、根首页、授权与状态、连接电脑时，一次只开一页的一个视口。不同入口也可能跳到同一页。各场独立取数，页内仍按原样并发请求，静态页照常并行。检查实时接口失败时，看各场的 `live_unavailable`。代理返回错误时，`observed_at_beijing` 是浏览器收到响应的北京时间，`proxy_seconds` 包含代理排队和重试时间。`EmptyPoolError` 表示本机代理没等到可用连接，不能把这笔 502 算成源站返回的错误。按网址汇总的 `proxy_requests` 只保留最后一次结果。

用 `python -B -X utf8 scripts/check-visible-text.py <预览地址> --details` 扫两版的可见文字。输出按页面和版本列出 `issues`；其中“拼行残留列表符”标出疑似在句末拼入的列表符及附近原文。

普通公开词检查读取 `E:\PCConfig\registries\site_public_words.json`。成品和跟踪源码的词表命中只提示；精确例外只放过指定文件、原文范围内的指定词，`public_judgments.same` 只减少普通提示。现役规则页的公开改写由规则页生成器读取 `site-v2/配置/规则公开改写.json`。密码、密钥、令牌、验证码、手机号、通过校验的证件号和银行卡号及结构化住址仍由公开底线拦截。拦截报告只给文件、类别和行列；`word-check.json` 将提示和 `blocking_hits` 分列，命中拦截的文件不附带词表原句。成品根目录的 `.build-receipt.json`、`release-manifest.json`、`release-identity.json` 属于非展示构建记录。[公开内容规则](design/panel-content-contract.md#public-content-gate)

`npm run verify:public` 单独扫描成品和仓库中的密钥类内容。组装和发布使用 `scripts/repair-release-navigation.py` 换算页面地址。导航脚本用 `scripts/rule_original_contract.py` 识别规则原文链接，其中 `config/assembled-rules-pin.json` 供旧规则工作台的索引识别使用。

构建、组装检查和发布另用仓库里的 [法律相关词单](../config/legal-review-words.txt)，只查成品里的项目与技能讲解页（含内容脚本）、规则页和原理页。构建日志和发布报告的 `legal_review` 给出页面及命中的整句。负责发版或更新网页的 AI 按公开边界读整句判断；确认可以原样保留的公开句子，逐句原样记入 [已判清单](../config/legal-reviewed-sentences.txt)，每行一句，同一句下次不再提示。这份检查只提示，不拦截或自动改字；实况不读这两份表。

## 发布前浏览器检查

发布前用浏览器核直达路由、自定义 404、键盘导航、电脑和手机无横向溢出、控制台无错。驾驶舱等分本人版和公开版的页面，用本人默认 Chrome 的新标签页核本人版，检查首屏、下一屏和实时数据，用完关闭本任务标签页；无头浏览器只检查公开版。授权与状态页同时核与驾驶舱的联动，不代本人提交授权、解锁或锁屏。本人只用截图报界面毛病时，修的人看原图，先从前端查；本人点明是数据问题，沿该读数查接口和来源。试「等你的事」的按钮用隔离登记，正式登记只写真事。预看页面用 PCConfig 的合成预览（怎么起见 PCConfig `tools/remote-computer-mcp/README.md`「实况合成事实开发实例」，只有读口），本仓库 `tools/preview_site.py --upstream-port <它打印的端口>` 接上后，实况页从这个本机测试实例读数；验写回只能在 PCConfig 后台测试的隔离实例里验（`tools/remote-computer-mcp/test_public_access_http.py`），写回怎么走见 PCConfig `docs/runtime/dashboard-api-contract.md`「事项办理 /computer-access/api/cockpit/actions」。
构建会打印站内页面死链的出处文件和原链接，并把清单写到本地 `.build-receipt.json` 的 `page_link_warnings`。实况脚本里拼接或比对项目记录读口的片段、屏幕恢复读口的默认参数和正则末尾引出的代码不算页面链接，同名的实际链接照查。发现退役或改址遗留的链接时，按[撤页或改址](update.md#加页改名撤页或改址)处理。页面死链仅提示，资源、按钮和公开底线按原检查处理。选页预演会识别目标实况页自己的页面脚本生成的固定区块锚点。
目录路由的 canonical、Open Graph 和 sitemap 地址核对为实际返回 200 的尾斜杠网址。
新版普通公开页由组装器写入 canonical 和 Open Graph 正式地址（目录页保留尾斜杠、内容页保留 `.html`）；404 保持 noindex 且不加 canonical，站点所有权验证文件照常发布但不进 sitemap。
`npm run test:built` 对已有 `dist/` 跑现役成品检查。授权页按当轮真实接口和发布范围核对。

## 发布做什么

发布器跳过 `live/_fixtures/` 下全部开发示意数据：不上传到 OSS 或 GitHub，也不纳入发布的公开文字检查。它们仍保留在本机 dist，供带 `?fixture` 的本机预览使用；构建与预览不受影响。

规则页的公开稿和本人正文按同一个活动规则版本生成。`npm run build` 默认把本人正文写到当前工作副本的 `.publish/private/owner-rule-pages/<版号>.json`，可用 `WLY_OWNER_RULES_OUT` 改去处。`dist` 只含公开稿和供本机核对的构建回执，回执随成品保留在本机。正式发布通过公网回读后，发布器核对本轮规则页与本人正文的 SHA-256，把匹配的本人正文装到电脑服务供家网本人读口和配对设备读取。没有电脑服务运行目录、规则页沿用旧版或正文核对失败时，发布回执会写明原因。在规则日更和发布预演时，本人正文也先写在本轮私有目录。

活动规则换版不等网站，网站也按组装冻结的规则版本发布，规则页在下次组装时跟上。成品保留规则文件和「对外公开的边界」一节的 SHA-256，发布时用现行边界对比冻结摘要。若边界有变化，先按新边界重新组装；发布不需要旧规则目录或临时副本。

发布用的 `<dist>` 必须带实况随站备用文件 `live/_fallback.json`。实况刚换版、有已知异常或上次报 `visitor_snapshot_publication_unavailable` 时，先看后台对最新正式落盘的完整访客包的核对结果。对上序号、通过公开许可且符合现行规则，就用下面的命令严格导出。未通过时先做不依赖实况的工作，等下一份合格，不反复试导或沿用旧许可。

将 `$env:WLY_LIVE_PCCONFIG_ROOT` 设为这次发布对应的 PCConfig 工作树，`$env:WLY_LIVE_FALLBACK_CMD` 指向同一工作树的导出器，然后 `npm run build`。下例用 `E:\PCConfig`：

```powershell
$env:WLY_LIVE_PCCONFIG_ROOT = 'E:\PCConfig'
$env:WLY_LIVE_FALLBACK_CMD = 'python -B -X utf8 E:\PCConfig\tools\remote-computer-mcp\export_public_fallback.py --strict --with-content --page-packs --out "{out}"'
npm run build
```

构建会合回导出的分包，沿用原有的正文处理和访客规则核对，再用同批导出器把通过核对的正文写成分包。发布检查（含预演）再次按索引合回实际成品并复核；缺包、索引与正文或 OSS 清单不符、访客正文未通过检查都会拦住发布。旧版单文件仍用原命令（省去 `--page-packs`），走同一套正文检查。涉及后端契约换版时，先用发布对应的后端生成边缘接口使用的探测元数据和随站备用包，再更新边缘接口及网站。普通本地构建可以省略备用包变量。

随站备用既可是一份正文，也可以是 `layout: page-packs` 的 `live/_fallback.json` 索引及 `live/_fallback/*.json` 正文。本机预览或未接入上海的读口达到随站备用条件后，网页先读索引，再按 `routes` 只取本页用到的分包。家网预览沿本地相对路径读取；公网从 `release-identity.json` 的 `live_fallback.packs` 取每一包的 `origin` 和实际对象 `key`。索引和各包均列入发布清单，各用自己的对象键。分包须与索引的版本、时刻及公开规则吻合；显示各条原读数的时刻。未存下的读口照旧按缺数据显示。

两条线实际发布时共用正式入口和发布锁。另一线先发就以最新正式成功成品为旧版重跑受影响页。

发布锁是 `wly0829-publication` 短锁，发完就放，占着会挡住别的线装服务和发版：
- 发布器自己拿到的锁，写完发布回执、回收跑完就自己放。
- 发版线在发布器之外先拿了锁（比如把封存、复扫也圈进锁里），再用同一个持有人名调发布器时，发布器拿到的是“续上”，不算它拿的，结束时不放。发布器一退出，发版线马上自己放（`E:\.agents\tools\Invoke-ShortLock.ps1 -Mode Release -Name wly0829-publication -Holder <持有人>`），再 `-Mode Inspect` 回读确认已空。
- 发后善后（手动删旧对象、补回读、补登记）不拿这把锁；非拿锁不可的步骤（比如下面的 `oss-retention.py retire`）现拿现放。

发版后推 main 的那一线，推完顺手把本机主仓检出快进到 `origin/main`：工作区干净、没有超前才快进，有改动或超前就不动，告诉主持。本机巡检用的是主检出里的工具（比如每小时那次来访巡检跑主检出的 `tools/query-site-visitors.py`），主检出落后，推上 main 的工具改动就用不上。更新网页开工时也先快进主检出，见[更新网页](update.md)开头“先同步入口”。

### 上公网前逐页比对

每版先做完本节再正式发布。旧版取最近一次正式成功的完整本地成品，新版取本次实际要发的本地成品。选页发布按最终要上线的合成结果比。根据发布范围列出所有受影响的路由，包括新增、撤掉的页和用到本次改动的共用样式、脚本、组件或资源的页面。路由可直接用逗号传入，也可放到一行一路径的 UTF-8 文件，用 `--pages '@路径文件'` 指定。详情页可写带参数的样例地址。改动覆盖全站时用 `--pages all`。

- **旧版。** 运行 `git rev-parse --path-format=absolute --git-common-dir`，读返回目录下的 `wly-oss/published.json`。`dist_root` 是当时的完整构建目录，`site_dist.root` 是已发到 Pages 的本地成品目录。先核 `dist_root/release-identity.json` 的 `release_id` 与回执的 `manifest.release_id`。同版可用完整构建。选页发布后两者可能不同，这时在本轮旧版目录用 `site_dist.root` 的正式文件覆盖构建副本，包括 `release-manifest.json` 和 `release-identity.json`，只按正式清单取页面和资源。
  本地文件缺失时，按成功回执的 `site_dist.commit`（即 `commit`）从本机成品仓或远端 `site-dist` 分支历史取回该次提交的 Pages 文件。源码仓未必有这个提交，不能用 `main`、分支最新版本或不同版的完整构建替代。按正式清单从 OSS 补齐缺少的资源，核对版号、路径和 SHA-256。仍缺的记清版本、路径和缺什么，保留原证据，只暂停受影响的比对和发布。
- **待发版。** [批次预演](update.md#十三本轮清单怎么跑)在本轮 `publish-NN/publish-receipt.json` 的 `site_dist.root` 给出待发的 Pages 文件。完整构建和预演的 `publication_release_id` 一致时直接用 `dist`。选页合成时把 `dist` 复制一份，用预演的 Pages 文件及其清单和身份文件覆盖，用这份合成目录对照。按清单核实际待发的页面。保留原 `dist` 给批次发布器。
- **回放资源。** `shift_compare.py` 从两版成品取清单里的 OSS 资源。保留页还引用了两版清单常规资源之外的旧版文件时，按浏览器实际请求的完整对象键查发布登记，先找本地副本，缺了才从本站公开 OSS 补取。补找的文件只用 SHA-256 与登记相符的版本，同名也不能混用。来源或缺失原因记在本次证据目录的 `assets.json`。
- **固定回包。** 长期放在私有配套的 `files/.publish/private/qa-fixture/`（主检出的 `.publish/private/qa-fixture/` 链到这里；别的工作副本按 [更新网页第十五节「私有输入」](update.md#十五东西在哪现有工具) 那段算出 `$companionProject`，再拼这个相对路径），`--fixture` 传这个目录，试跑传本轮的副本。里面的 `public.json` 按请求网址保存访客回包，`clock.json` 固定回放的时间。两版拍完第一轮后，工具对缺的实况读口按网址各取一次，只接受公网访客接口正常返回的访客数据，不带本人版配对。补进 `public.json` 后，两版用同一份回包只重拍补到了数据的页面和宽高；回执分别记补取时间和仍缺的网址。补取晚于原回包，`clock.json` 保持原样。累计缺 20 个网址时建议发版人整份重拍，由发版人更新时钟。发版人将补齐或重拍的版本与更新后的清单哈希一起提交到私有配套。加 `--no-fill` 纯离线回放，实况回包和 OSS 资源都不联网补取。

```powershell
python -B -X utf8 tools/shift_compare.py --old <前版成品> --new <本次成品> --fixture <固定回包目录> --pages '@受影响页面.txt' --out <本次新证据目录>
```

无头 Chrome（无窗口浏览器）用本地成品、相同回包和时间拍两版访客画面，宽高依次为 1920×1080（100%）、2560×1440（150%）、1440×2560（150%）、1440×1000（100%）、900×1200（100%）。拍静态图时取稳定帧，另采实际动画运动。两份 `capture.json` 记录版本、落点和缺失的资源、回包，`compare.md` 按页、宽高和区块列出变化及并排小图，左旧右新。实况页在同一张 900 宽稳定画面取布局时也检查裁字，场景表列出待核数量，具体文字和位置见 `capture.json` 的 `clipped`。这项提示不代替初开和重读时的检查。退出码 0 表示已采齐，差异交复核人逐行判断。同版重复拍出现差异时返回 1，未拍全返回 2。缺数据或资源时补齐后用同一份输入重跑。静态图固定首页的三个镜头，暂时遮住首页叠加的云雾、花瓣等动效层和各页的动态光斑。像素比对容许相邻一像素的字边渲染抖动，页眉缩放带来的细小字边差按元素的位置、尺寸和文字核。入场效果、动态画布的画面和交互继续按原浏览器验收观察。

拍图默认不等空档，CPU 满载也照拍，不硬等 CPU 不满。几样重活错开跑，是为了更快做完，不是为了少占：整机已经满载、几件一起跑也不会更早做完、只会互相拖慢时，整站组装（含静态备份导出）、成批浏览器测速和截图、PCConfig 旧全套测试同一时间只跑一件，先跑等着要结果的那件；电脑有空余、一起跑能更早做完的，照常并行。同一版、同一身份已经有的图和计时表直接用，不重拍、不重量。（本人 2026-12-05 09:42：「施工少占CPU的根本目的是提速」）`capture.json` 逐场景记录拍前、拍后的整机 CPU；任一读数达到 90% 或拍摄时正在组装整站的场景标 `busy`。旧命令里的 `--busy-ok` 照常可用，和默认拍法相同。照仓库 AGENTS.md 的“满载时测的数看情况算”，新旧两版对出差别的场景换个时候重拍一次再判，不硬等 CPU 不满。指定 `--pause-file <标记文件>` 后，创建该文件会等当前场景拍完再暂停，删除文件继续；暂停时每分钟查一次。

分本人版、访客版的受影响页面，还要在本人默认 Chrome 的任务后台标签里对照。旧版用已配对的公网本人版，先从公网 `/release-identity.json` 对上旧版 `release_id`。候选在本轮工作副本后台运行 `python -B -X utf8 tools/preview_site.py --host 127.0.0.1 --port 5194 --owner-lan`，用它打印的地址打开 `/__view/owner?back=/live/`。预览程序固定读工作副本的 `dist/`。需要预览选页合成版时，在独立预览工作副本把合成版放在 `dist/` 再启动。

本人 Chrome 已在登记的物理家网 QA 地址配对时，可沿用该身份。用原预览器在登记的以太网地址临时提供待验成品，启动参数为 `--host <bind_host> --port 8829 --owner-lan --lan-live-port <port>`，`bind_host` 和 `port` 取 PCConfig 的 `home_lan_live` 登记。需要对照开场时，在同一地址依次提供已核过身份的正式旧版和候选，两版用同一视口和相近的本人数据，从导航开始分别记开场画面、首次读数和四格最新读数到齐的时刻。

对照候选预演的 `publication_release_id` 和预览 `/release-identity.json`，并从两边实况请求确认为 `viewer.kind = owner`，再按相同宽高和相近数据状态看首屏、下一屏、受影响处及实际动效。公网配对属于公网地址。本机预览若仍只读到访客数据，按原有本人设备配对流程处理这个预览地址。本人版回包、截图与复核清单只留本机，验完关掉本任务的标签和预览进程。

由未参与本次修改的人逐处判断「说好要改的」「顺带修好的」「无关紧要的」「改坏了的」。顺带修好的记进毛病账。改坏的先修或撤回致坏改动，对受影响页重跑比对后再发。保留对应正式前版、待发成品的身份、比对清单和判定。

下列直跑发布器的命令适用于已授权的独立整份成品发布，按需更新从 [批次入口](update.md#十三本轮清单怎么跑) 调用该工具。

```powershell
# 纯本地预演计划，使用已核对的上一版清单和本地成品。
python -B -X utf8 site-astro/tools/publish_site.py --dist <dist> --scan-result <扫描结果绝对路径> --previous-manifest <前版清单> --previous-site-dist <前版本地成品> --dry-run
# 不指定前版时，预演会读取远端发布基线。
python -B -X utf8 site-astro/tools/publish_site.py --dist <dist> --scan-result <扫描结果绝对路径> --dry-run
# 只上传并回读资源；此时公网网页尚未切换。
python -B -X utf8 site-astro/tools/publish_site.py --dist <dist> --scan-result <扫描结果绝对路径> --upload-only
# 正式发布。
python -B -X utf8 site-astro/tools/publish_site.py --dist <dist> --scan-result <扫描结果绝对路径>
```

正式发布（含按需更新批次）和只上传在拿到发布锁后、上传前检查 Git 共享目录 `wly-oss/published.json`：要发的源码必须包含公网现役版的源码提交，同一提交也可以。预演同样检查。不包含就先把现役版合进来再组装；要发的提交未知、现役记录或提交读不到、本地缺其中任一提交，也会拒发。

可选参数：`--output <新目录>` 指定输出，默认在 `E:\Cache\wly-site-build\publish-runs` 的唯一目录；`--previous-manifest <文件>` 指定已核实成功前版，不传时自动发现；`--pages-timeout <秒>` 调整触发及等待 Pages 的期限，默认 1200 秒；`--source-commit <40位源码SHA>` 仅在构建来源缺失且已核真实作者输入时提供来源，否则优先使用构建回执，缺失记 Unknown。

确需回退，或换机后确需在现役记录缺失时发布，在原命令上加 `--allow-rollback "具体理由"`。它只放行上面的源码检查；`publish-receipt.json` 和正式尝试的 `wly-oss/last-attempt.json` 都记有意回退、理由及两边的提交。预演只写本次输出的回执。

从输出目录的 `publish-receipt.json` 读取上传计划、实际文件与字节、HEAD/GET 结果、源码与成品身份、Pages 运行网址、部署标识及每步耗时。`uploaded_only` 是只上传，`published` 是部署和公网回读通过；成功基线在 Git 共享目录 `wly-oss/published.json`。已部署但最终回读失败时，沿相同入口续发同版；恢复证明由发布器核验。

按需更新的正式尝试失败后，回执能确认未开始上传、上传文件数为零且没有成品提交或部署时，同一批次可以封存新成品；已经传过文件、部署过或无法确认的，继续使用原成品。

新版于 2026-11-22 完成从升级页的首发切换。旧站清单仅留作首发历史，日常使用最近的正式成功基线。

新包重新采用已退役的旧对象键时，发布器重新 HEAD 核验，缺失或不符就从本次成品补传，再次核验。重新采用的资源需要在本次成品有原字节。

### 本机发布副本

正式发布成功或单独补回收成功后，发布工具清理 `publish-runs` 下一层的旧目录，自取的目录名也算。保留线上版的组装目录和发布目录、钉住的批次，再按创建时间保留最近三份完整副本。空架、零散回执等保留两天，名字含 `runtime`、`mirror` 的目录和链接不动。每次清理把这层的 `keep-until.json` 续一年，避免系统的通用清理删掉现役清单。回执的 `local_runs` 记本机清理结果。预演和只上传不清。

## 发布后在公网看页面

发布器回读通过后，由没参与这次修改的人用无头浏览器在公网打开这次改到的页和本人最常看的几页，本人版、访客版都看（本人版用发版用的临时配对设备）。先等页面真加载完再判：图都出来、实况读数带这一轮的时刻、动效播完；没加载完就接着等或重开再看。

等也有上限，满载时一样算（见仓库 AGENTS.md“满载时测的数看情况算”）。目标是每页 10 秒内全部出齐、大部分更快：

- 公网上一张卡打开 10 秒还没出这一轮的读数，只有等数的样子（细条、“正在读”“N 秒后再读”这类），这张卡算没过。回读报告单列一张表：页面、卡标题、本人版还是访客版、宽度、打开后第 10 秒的样子、最后等了多久出数（等满 60 秒仍没出也照写）、当时整机 CPU、这张卡的读口和 HTTP 状态或原因（拿不到就写拿不到）。表里每条记进毛病账，交后台查读口为什么慢。
- 一整页 30 秒还没彻底加载完是严重毛病，排在最先修。从打开算到最后一块出齐；分批加载的页从上往下慢慢翻到底（每次约 500px、停 400ms），等每一块都出齐。
- 出数、出齐、加载完都按这一轮的完整读数算；访客版的“这一轮”指最新一份访客成品（见下文“EdgeOne live 函数单独发布”），本人版照旧是这一轮实时读数：只出了第一批、只给部分读数（比如写“N 次以上”这类读不全的数）、先摆着标旧的旧数、骨架或等数的样子、网页等不到写“读不到”，都不算在时限内加载完，照没过记，交后台查为什么读不全。本人定了点开才取的明细不算进整页，标题上的件数照算。（本人 2026-12-05 06:1x：「多说一句，加载不全缩进30S属于偷换概念」）
- 出数以后，内容、排版、功能照常判。

### 第一次打开偶尔白等约 20 秒（已知问题）

- **看到什么：** 第一次打开网站，大约 14 次里有 1 次，请求发出去约 20 秒没有回音，连接被断开；浏览器重试，约 1 秒就打开了。
- **前提：** 网页 HTML 放在 GitHub Pages。同一个网络里两台电脑同时各试了 192 次，两台都碰到：是到 GitHub 的那段网络把连接掐断，跟电脑忙不忙、本站的程序都没有关系。本人 2026-12-08 定不修（M1935）。
- **碰到怎么办：** 刷新一次。发版回读、量打开速度时碰到，重开再判，不记毛病、不再查、不再修；网页 HTML 搬离了 GitHub Pages，或者换了网络还这样，才重新查。

## 正式发布后回收 OSS 旧对象

部署、公网回读和成功基线登记都通过后，发布器在同一把发布锁里回收旧对象。预演、仅上传以及发布失败时跳过回收。回收保护当前版和紧邻上一成功版完整发布清单中的对象及其引用，也保护仍在途的发布占用。上一版沿用本次发布已冻结并核过的清单。超出保留范围的对象按核对过大小、ETag 和版本的精确对象名回收；已结案的中断上传按 [OSS 资源契约](oss-publication.md#当前传送与回读)核对。各类内容的清理归属见 [OSS 自动清理](oss-publication.md#oss-自动清理)。

选页发版保留未改页所需的旧资源，从保留的旧 HTML 及经核验的资源字节追到间接依赖。`publish-receipt.json` 的 `retained_reference_gaps` 如有条目，查看记录的页面或对象及原因。缺证据的上一版对象暂时保留，在本轮记录里记下这部分待查内容。

每次回收在本次发布输出目录写 `oss-retention-plan.json` 和 `oss-retention.json`。前者列计划删除的精确对象和字节数，后者列实删对象、字节数、残留或错误，以及删除前后的 GetBucketStat 对象数、容量和统计时间。桶统计可能延迟，实删以逐对象回读为准。`publish-receipt.json` 的 `oss_retention` 给出状态和回执路径，回收出错时已发布结果仍显示 `published`。

发布成功和旧版清理分别记结果。用上版清单和本轮退役、改址记录核普通旧网址，确认 404/410 或实际到达新版目标。普通访问仍出旧字节时，在对应缓存来源处理后再读一次。OSS 回收补跑只覆盖对象清理，旧网址和缓存回查见 [收尾步骤](update.md#第-7-步-发布告诉本人收尾)。

日常回收随发布自动执行。修复回收故障后需要验证时，从 `publish-receipt.json` 的 `oss_retention.command` 取命令，用当前成功发布的输出目录：

```powershell
python -B -X utf8 site-astro/tools/publish_site.py --retention-only <正式发布输出目录> --dry-run
python -B -X utf8 site-astro/tools/publish_site.py --retention-only <正式发布输出目录>
# 需要时限制补跑核对的候选数。
python -B -X utf8 site-astro/tools/publish_site.py --retention-only <正式发布输出目录> --retention-max-keys <数量>
```

补跑结果为 `retention_complete`、`retention_incomplete` 或 `retention_dry_run`。补跑和回收预演各写新的子目录，终端输出 `receipt` 指向本次回执。常规 QA 发布沿用上面的正式命令，上一版由回收器保留。显式传 `--skip-retention` 会跳过整次回收并记为 `skipped_by_request`。

施工清单在 Git 共享目录 `wly-oss/pins/<pin-id>.json`，通过 `plan_snapshot`、`plan_sha256` 和回执 `oss_retention_pin` 定位。旧施工清单留在 `pending_pins` 时，先核发布已结案或明确放弃，再由发版线持同一把发布锁，调用 `scripts/oss-retention.py retire --lock-holder <持有人> --pin-id <完整登记编号> --plan-sha256 <原计划SHA256>` 结案。缺证据的继续保留。已核回收的精确对象，在历史回滚记录的 `retired_objects` 留原大小及内容指纹，原清单及其哈希照旧。

沿用本机现有 `aliyun ossutil` 的 `website-images` 配置、OSS profile 和 `wly0829-publication` 短锁，不另建凭据。

## EdgeOne live 函数单独发布

访客日常浏览优先从 OSS 的 `live/v1/visitor-content/index.json` 取当前代的对应正文，最多留上一代供翻页。到达边缘的[根首页副屏](#访客直读)请求、带设备头的请求、实况授权和活状态、办事以及未列入目录的读口按原路读电脑。一代自上次核准并上传目录的 `published_at` 起满 15 分钟（老目录用 `at`）、找不到正文或出现 Windows 正常关机凭据时沿原路。正文没变时续发目录，保留同一代；开始读取时发现续页带的是已撤代号，回 409，网页去掉代号把同一页原样再读一次（边缘改用最新一代或问电脑），已显示的内容不清。

实况首页和页头在返回正文或条件 304 前，还按这一路的对话读数判龄。依次采用正文中 `data.chats` 下的 `root_counts.at`、`board.as_of`、旧格式的 `source_at` 或 `at`。目录重发不延长原读数的期限。满 15 分钟或无法确认读数时刻就沿原路问电脑；首页启动包的两路中有一路达到这个条件，网页就用各自的原读口。

正文和目录不缓存。送出前按首次读取的 ETag 条件请求同一个目录。收到同 ETag 的 304 时直接确认，目录变化时用这一笔返回的新目录核对。规则、选中的代号和准备时刻、该读口的正文文件都仍相同，且续发时刻有效，才返回已经读好的正文。不带代号的请求仍须选中首代，带代号的续页可从仍在目录内的上一代读取。撤回、无法确认或选中的正文变化时沿原路读电脑。这道确认也适用于 HEAD 和 304。除下面的曲线接口外，访客接受 gzip 时，压缩已解开的正文，已压缩的直接送出；本地压缩失败则用可读的原文。

电脑卡顿和图表（`computer/smooth`、`computer/charts`，含七天和分段）取到成功正文时直接转发数据流，避开[边缘函数整包读取的 1 MB 限制](https://edgeone.ai/document/52691)。浏览器接受 gzip 时沿用仍然压缩的正文，已解开的原样送出。访客成品仍在送出前核准目录，`live_body_headers` 只算到收到正文响应头。流开始送出后若中途断开，由网页按原办法重读。

正常正文的 `X-Live-Source` 是 `visitor-content`；`X-Live-Visitor-Content-At` 保留目录准备时刻 `at`，供页面判断读数是否旧；`X-Live-Visitor-Content-Generation` 供同代翻页，原读数时刻照常展示。排查慢请求时，从回包的 Server-Timing 看目录、关机元数据、正文和最后目录确认分别花多久；`live_confirm` 包含需要时的目录重读，`live_edge` 是云端成品这段在边缘用的总时长。目录和关机元数据并行；目录确定对象后可趁元数据未回先取正文。送出前仍先核元数据、再确认目录。计时有重叠的步骤不能相加。

回电脑时看同一份原始 `Server-Timing` 响应头，单位都是毫秒。`live_upstream` 从边缘发出请求算到正文读完或读取失败，没有正文时算到收到响应头。旧入口 `/computer-access/state` 和上述曲线成功正文流式转发，`live_upstream_headers` 只算到收到响应头或请求失败。电脑给出的独立数字计时项 `pcconfig_origin` 是其中处理这笔请求的时间。只有收到这个计时项才显示，两者不能相加，差值也不能直接当作纯网络耗时。没有回包时无法靠响应头定位。

未指定成品代号时，即时硬件、电脑使用时间、近 5 分钟电脑响应、屏幕恢复经过、恢复包核验和单个项目的成品列表直接读电脑，省去普通目录查询。带 `project` 筛选的请求也直接读电脑，只有 `projects/changes` 的 `phone-collector` 和 `personal-finance` 两项仍查目录。调整 PCConfig 的 `live_visitor_content.py` 供数范围时，同步核对边缘函数的 `visitorRoute`。指定代号的续页仍查原目录，回电脑失败仍查关机依据。

项目已发布的普通分段按 `section` 取同代首批。首页 AI 留言随「等你的事」读取，点「全文」读该事项的说明正文，确认「我知道了」后按同一条事项同步撤下。

访客的电脑、手机分组历史曲线只在近 24 小时或近 7 天、按 240、480、960、1920、2560 点取整段、且当前目录确有这一路时用成品。需要裁点的正文保留原来的采样点和统计，浏览器按实际图宽重画；任意点数、增量、即时读数或未备好的分组沿原路读电脑。

新读口回电脑最多等 22 秒，流式转发算到收到响应头，其余算到正文读完（EdgeOne 回源 fetch 的读超时 `eo.timeoutSetting.readTimeout` 一并设为 22000 毫秒，平台默认 15 秒），旧入口 `/computer-access/state` 等 6 秒。回源失败后，EdgeOne 并行查两份关机依据。OSS 的 `policy-11` 元数据包提供采样时刻和 Windows 正常关机凭据。Google Apps Script 的公开只读口通常每 10 分钟更新，查实况源站和 Tailscale 外网入口。两路持续 20 分钟都连不通，边缘用探测记录的失联起点标记关机。超过 30 分钟的外部探测记录不参与判断。两份依据都未能确认时，继续显示正在重连。根首页副屏的边缘失败回包只带状态和时刻，浏览器另按[副屏说明](../site-v2/home-build/site/AGENTS.md)显示当天读数。`/computer-access/state` 回源失败时返回 504。

尝试读成品时发生异常，回电脑的响应带 `X-Live-Edge-Error`，给出步骤、错误类型和可公开的消息，不包含正文、目录地址或请求凭据。没有这一路、已经过期等正常回源情况不报执行异常。

实况按[实况已定状态](../site-v2/live/AGENTS.md#已定照做不再问本人)展示。云端确认 Windows 正常关机或外部两路连续 20 分钟都不通时，页顶显示关机和离线起点。其余断连时写正在重连。已接入上海的公网实况页，首开真失败后有许可就先看[最后一份公开数据](#访客直读)，已有正文按原三次失败判断。横幅标出公开备用和正文的原采样时刻。本机预览和未接入上海的页面在确认关机时立即、普通断连满 20 分钟后读同一版 `release-identity.json` 指向的随站 `live/_fallback.json`。首页沿用原有两栏和顺序，有正文的卡展示正文和采样时刻，还在等读数时只显示加载细条。确认随站没有正文的卡保留标题，下面写“这块没存下来，连上后补上。”计划任务卡的采样时刻与页顶横幅相同则只在横幅写，卡内统计各自的时刻照常显示。公网读同版 OSS 对象，家网预览读本地路径。随站使用访客正文，首页卡片和电脑页筛查说明按页面版本选称呼。上面的构建命令带 `--with-content`，导出的随站包带正文（`metadata_only: false`），验收时确认成品内待核栏目确有可显示的正文。只有时刻的条目不能作为已显示随站数据的证据。收紧公开以后这份不跟着变，见[公开内容关](design/panel-content-contract.md#收紧公开以后断线备用数据还是收紧前的已知问题)。

`live.wly0829.cn` 的实时状态转发由腾讯云 EdgeOne Pages（现称 Makers）项目承载。以后把 `edge/edgeone/edge-functions/[[path]].js` 的改动推送到 main，GitHub 工作流会更新函数专用部署分支，EdgeOne 自动发布；需要重发同一版时，也可以用下面的一条命令完成，无需再登录腾讯云。普通请求是“把最新 main 的 live 转发函数上线”，完成后应从公网主入口读到实际的新行为。前面的 `publish_site.py` 只更新 OSS 与 GitHub Pages，不会更新 EdgeOne 函数。

工作流使用 GitHub 自带的仓库写入权限，通过 Git API 将当前 main 的 `edge/edgeone` 文件树直接复用为同仓库 `edgeone-live` 分支的根文件树；不 checkout 全仓库，不需要腾讯云令牌。首个提交没有父提交，后续提交只接续该部署分支自身历史，普通快进更新，不把 main 的全站历史带入部署分支。main 始终是函数源码的编辑入口，`edgeone-live` 是工作流生成的部署结果，不在上面手工维护另一份源码。

每次 main 推送都会运行该工作流，但函数文件树相同时不生成新提交，也不触发部署分支更新；这项过滤在 GitHub 工作流中完成，不是 EdgeOne 路径过滤。日常部署只需把函数改动推送到 main；需要强制重部署时执行：

```powershell
gh workflow run edgeone-live.yml --repo wlyaaaaa/wly0829.cn --ref main -f redeploy=true
```

`redeploy=true` 即使函数文件树不变，也会创建新的部署提交，触发 EdgeOne 自动发布。工作流每次读取当前 main，排队的旧事件不会把部署分支退回旧源码。上述命令沿用已配置的 GitHub CLI 身份，不调用浏览器登录。

每次发布保留 main 源码提交、函数文件树 SHA、部署分支提交、工作流结果与 EdgeOne 部署 ID；平台显示成功后，再对 `https://live.wly0829.cn/computer-access/state?view=cockpit` 执行现行 live 验收。匿名请求只返回 `notifier` 下的 `last_checked_at`、`failing_since` 和 `waiting`；在已配对设备上核对 `pcconfig.cockpit-view.v1` 精简视图。另用本次改动的实际读口确认新版转发行为。响应大小随当前数据变化，不用固定字节数判定成功。工作流成功只说明部署分支已更新，不能代替 EdgeOne 成功记录及公网回读；失败也不能用旧成功部署的响应冒充本次发布通过。

暂停自动入口使用 GitHub 工作流的[停用命令](https://cli.github.com/manual/gh_workflow_disable)，恢复使用[启用命令](https://cli.github.com/manual/gh_workflow_enable)：

```powershell
# 暂停：停止 main 推送后生成新的 EdgeOne 部署提交。
gh workflow disable edgeone-live.yml --repo wlyaaaaa/wly0829.cn
# 恢复：启用后，执行上面的 redeploy 命令发布当前 main。
gh workflow enable edgeone-live.yml --repo wlyaaaaa/wly0829.cn
```

停用工作流不会撤回线上部署或关闭 live 服务，期间 main 的函数改动不会自动上线；恢复后显式重部署当前 main，避免遗漏停用期间的改动。EdgeOne 的生产自动部署复选框由平台默认开启且不可操作，因此停止入口在 GitHub 工作流一侧。

本机的规则页自动任务使用 `tools/update-rules-daily.py` 检查版本，由 PCConfig 登记和开启发布。启用发布或预演时，日更先冻结规则。版本变了就用最近成功发布的源码组装、扫描和预演，只换规则页及其资源和发布所需的站点控制文件。断线备用索引和正文分包从公网现役发布清单取得并核对指纹，保留原字节和 OSS 地址，不重新导出。预演和正式发布都核对增、改、删；备用包或其他非规则资源有变动就记失败，停止发布。日更跳过旧对象回收。

正式发布子进程自己获取、续期和释放发布锁，拿锁后再核公网基线。计划任务到时限终止日更父进程时，已启动的发布器仍持锁完成或报错，退出时释放。先上线支持这套范围检查的网站发布器，再用 PCConfig 的 `Register-WebsiteRulesDailyTask.ps1 -WebsiteScript <已提交脚本>` 更新任务副本；加 `-Publish` 才开启自动发版。

## 访客直读

公网实况页两版断连时，在原站域名匿名读上海末稿。主目录 `index.json` 的 `offline_generation` 必须等于 `generations[0].id`，只取该代列出的本路，取前取后都核规则、受众、代号和文件。分组只看自己 `.state.json` 的 `ready` 或已核准正常关机的 `host_off`，前后核准同组、同规则、`offline_generation` 与 `generation` 相同，整组展示。不用 `shared`、上一代或随站旧稿补缺。在线直读开关 `direct_read` 仍只管在线，超过 15 分钟的稿仅在当次核准后作公开备用，不能认作在线、确认身份、接着翻页或办理。停公开、撤回和主读恢复优先于在途备用。根首页副屏仍只看当天。

正式站未配对访客打开实况页，已有独立上海分组的读口仍按下文走各自分组。其他默认读口先查上海 OSS 无缓存目录 `live/v1/visitor-content/index.json`，只认当次 `generations[0].routes` 所列的完整查询。配对设备、手点刷新、单件详情、续页和办事仍走原路。开关是目录顶层布尔值 `direct_read`，没有明确开启就沿原路，每次开页只多读一次目录。首次打开也不抢先发边缘请求。开着时不等首页合包；开始后 1.25 秒未确认就并发走原路，先有可用结果的先用。目录、正文缺失或核对失败立刻回原路。

同一页同批请求共用开头的目录。目录发布已满 15 分钟就直接回原路，省去一次在线状态请求。其余列出的读口共用首次在线状态，正文取到后再查在线状态和目录，只共用在各自正文到达之后才发出的核对。前后都要开着、在线、符合公开规则且受众、代号、文件和原时刻一致，同代同文件可续发。首页的对话读数已满 15 分钟也回原路。卡上仍显示原采样时刻。启停由后台改 `live_upload_oss.visitor_direct_read`，通过原有 `control <配置> refresh-direct` 写回并复核同一目录，不重发网页。

「等你的事」与「AI 对话」的未配对访客打开时先读各自的 `groups/v1/items.state.json`、`groups/v1/chats.state.json`。状态给出仍获准的代号、到期时刻、页眉和对话页首页读数的旧成品地址。每 10 秒只查小状态。不变时保留原采样和准备时刻，仅续状态。取新正文前后核对状态，确认仍指同代、同规则的正文才交给页面。两页的默认读口在这条路上不读取整份访客目录或关机元数据。状态缺失、过期或被撤下时沿原路。状态明确报 Windows 正常关机时，网页立即走原关机显示与离线备份。翻页、项目筛选、详情和操作继续走原路。第一读没有可用的小状态时先沿原读口。一分钟后随页面原有刷新再查小状态，已读到过组状态的页面按原节奏重新检查，状态恢复后同一标签页接着直读。组开关独立于 `direct_read`。后台改 `live_upload_oss.visitor_direct_groups` 后用 `control <配置> refresh-direct` 接续原开关流程。

根首页副屏用独立的 `screen` 组。未配对访客先读上海 `groups/v1/screen.state.json`，核对同代 `screen-<generation>.json` 的 `routes.screen`，先显示带各格原时刻的读数，再换成最新值。组未就绪或在线状态过期时走原读口，配对设备直接走实时读口。连不上或关机时，前三格取北京时间当天较新的读数，比较本页已读到的值和 `last_today` 指向的仍获准正文，副屏不用随站备用包。验首屏时查小状态、同代正文和页面各格的时刻，再看实时读数。后台维护见 [PCConfig 实况接口说明](E:/PCConfig/docs/runtime/dashboard-api-contract.md)「等你的事、AI 对话和访客副屏各自直读」。

安全页用同一套分组读取 `security`，电脑大本营、电脑心电图项目页及后者的七天明细读 `blackbox`。这两组也只在未配对访客身份下使用，沿用前后两次状态确认。安全组只取 `computer/security` 和随正文交齐的公开审计明细 `data.audit_pages`，继续展开不另取其他批次。黑匣子组只含 `projects/pcconfig`、`projects/timeaudit` 和 `projects/timeaudit/records?section=days`。七天摘要与明细回普通目录时，以项目回包的目录代号取明细，代号失效就把两份一起重取一次。组代号不能拿来指定普通目录。安全及黑匣子组状态消失时清掉原组正文，再按原口回包区分暂停公开、撤回和仍可读取。本人版和其他读口照旧。

智能体主页面上线前先开通 `agents` 组，核实首读、换批、过期和撤回。上线后，正式站未配对访客只从该组读取无参数的 `agents` 正文。读取新正文前后各核对一次批次和公开规则，每 10 秒查一次小状态，批次没变就保留原数和原时刻。组关闭或状态被撤下就清掉正文。断线或状态过期时，已有的数标明原时刻，按原节奏重读，不再向家里请求这份正文。配对设备、开场页、项目和技能明细照旧。

「卡顿和游戏帧率」页上线前先核实 `smooth` 和 `smooth7d` 两组分别可发布、撤回和恢复。正式站未配对访客默认从 `smooth` 取无参数的 `computer/smooth`，在「整台电脑」点「近 7 天」或切版时恢复该选项，才从 `smooth7d` 取唯一的 `computer/smooth?range=7d`。切版恢复七天时，先请求日档，紧接着订阅七天。即使七天先到，也要等本版日档到齐才显示七天图。两组各用自己的批次和时效。每 5 分钟按原读口的 `refresh_seconds` 核对小状态，同批次只续状态，新正文前后都核对批次和公开规则。整笔仍共用 28 秒。首次读取或手点刷新时，收到 200 后连续 5 秒没有新内容，可在原请求中止后从同一地址重读一次。等响应头时不提前中止。状态被撤下或组关闭时只清掉对应组的正文。过期、断线时保留原读数时刻并重连，不转回电脑取该正文。切回近 24 小时停读七天，七天读取失败或晚到不改变日档、游戏筛选和选中场次。配对设备、其他读口沿用原路，`computer/hardware` 仍每 5 秒独立读取。

自动任务的类别页、怎么干页也按智能体页的办法启用、换批和撤回。这两页只从 `automation` 组取无参数 `automation` 整表。类别页认出这一类就按普通目录开关取最近几轮，等轮次时先显示整表已有的内容。轮次提示暂停公开后，从该读口确认恢复，再取整表。工作页的默认读口按普通目录开关取，单件和翻页照旧。

未配对访客看自动任务总览，摘要、进行中和近 72 小时已结束共用一份 `automation` 组正文。`routes.automation` 仍是整表，另从 `board` 取 `automation?view=summary` 和两份 `automation/runs?scope=board&status=running|finished`。三份须与整表同序号、同采时，列表必须已收齐所有页。取新正文前后核对组状态、代号、规则和有效期。自动刷新每 10 秒查状态，同代保留原数，手点新发的重读会再取正文。组关闭、撤回或换规则先清掉不再获准的组数据。没有附上整批或核对失败时，三路都沿原入口读，各看各的采时，不能当作同批。普通目录的续页只用该目录的代号。已核准的新数不被迟到的旧答复盖掉，收紧公开和换身份时仍按新权限处理。按日、账本、摘一句和断连时的公开备用仍用各自原入口。

项目单页 /live/project/?id=… 的未配对访客从 projects 组同批取 projects/<id> 和 projects?state=active。两份读数保留各自的采样时刻。电脑大本营和电脑心电图仍优先用黑匣子组。两次状态确认通过、完整活跃名册和本批正文都未列出该项目时，清下先前的分组数据，交原入口判断。未取得有效清单时继续重连，旧书签打开冻结项目也可能要等。项目总页的未配对访客也从该组读完整的在用名册 `projects?state=active`，按原采样时刻显示。页眉、冻结名册和另取的默认读数按普通目录开关取，翻页和配对设备沿用原路。

发前量数用独立的匿名无头 Chrome。在导航前用 Playwright 注入 `context.add_init_script("window.__visitorDirectQA = { enabled: true, trace: [] };")` 强制打开实况各页普通目录的 `direct_read`，`enabled: false` 强制只走原路；测试正常开关时省略 `enabled`，只留 `trace: []`。用本机候选静态文件回应正式站来源的请求，实况读口仍访问公网，避免本机预览来源看不到 OSS 响应的 `Date`。`trace` 记录普通目录候选读口实际选的路、代号和回包时刻。这个入口只供浏览器测试，普通访问没有开关；强制开不用于测撤回。

## 成品恢复

发布回执保留源码 SHA、成品 SHA 和实际部署 ID，用于定位同一版。发现问题时先在源码修复，重新组装并发布，回读公网成品和涉及的页面。如确需恢复，紧邻上一版的对象由回收保留，可用该版已核的成品恢复。更早的版本可从可用源码重建，确认成品含所需资源后走同一发布入口。
