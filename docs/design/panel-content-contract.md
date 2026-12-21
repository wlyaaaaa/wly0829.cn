# Panel product and content contract

These sections remain project rules; when to read them in full is set in the
repository `AGENTS.md`. Code paths are interpreted from the repository root.

## Product boundary

- This is a personal project, rules, capabilities and collaboration workspace.
  It includes reading and discovery, AI continuation instructions and computer
  connection entrypoints. Describe the actions each existing entry can actually
  enable; do not label the whole website or system read-only. A dated project
  snapshot remains distinct from an operation and its verified result. It is not
  a resume, marketing landing page, activity feed or repository browser.
- The owner's explicit 2026-09-24 request adds a bounded personal AI experience
  highlight to System and `.agents`: dated usage screenshots, independent Codex
  totals and first-person tool experience. Keep it distinct from system/project
  results, preserve the working entrypoints and complete technical content, and
  do not expand this exception into a site-wide marketing redesign.
- The owner is the primary reader. Do not optimize information density, wording
  or project selection for recruiters, salary negotiation or external
  persuasion. A public visitor may read the same material, but the panel must
  first let the owner recover the complete operating picture.
- The current project explanation list follows `项目先后` in
  `site-v2/site-assembly/站点设置.json`. New projects go at the end.
  The site build reads `config/legacy-page-routes.json` to preserve links to
  older project, skill and rule addresses.
  Project cards show consecutive numbers from 1 through the displayed project
  count, as the owner corrected on 2026-09-08. Retired internal slots never leave
  a gap in those visible numbers or create placeholder cards, routes or copy.
  Each project owns its real module count and module
  boundaries; visual symmetry is never a reason to force every project into
  the same number of modules.
- A registry entry defaults to `real_dashboard`: publish dense, current facts,
  architecture, failures and evidence. Only a project explicitly designated by
  the owner as `curated_packaging` may use packaging copy or exclusions.
- The owner selected the website itself as “个人网站（总看板）” on 2026-10-07.
  It owns the single personal dashboard and appears as a normal project card.
- The site's overall identity stays platform-neutral: no one assistant product,
  runtime wrapper or compatibility layer defines the whole panel. This is not
  permission to euphemize a selected project's real identity. Name the actual
  product, platform and public repository when they make the project clearer;
  `Codex Remote`, 微信 and `WeChatDirect` may therefore be stated directly.
  Accuracy remains the primary product requirement. Product names, platform
  labels and otherwise public-safe paths or identifiers are not sensitive
  merely because of their wording and must not be replaced by euphemisms. Only
  actual values with positive L3+ evidence enter the global
  personal-data review; reusable credential values remain forbidden. When one
  exact value is withheld, retain the component's public-safe identity, state,
  role, drive/location class, selected configuration, migration relation,
  evidence and decision impact.
- Accuracy and owner usefulness outrank persuasion. Do not hide current rules,
  generations, limitations, evidence gaps or implementation state merely to
  make the site look cleaner or stronger.
- Live sizes, file sizes, traffic and byte-based speeds use 1024-based units
  everywhere (1 KB = 1024 B, 1 GB = 1024 MB) and are written B, KB, MB, GB, TB,
  with `/s` for speeds; the live pages never show a 1000-based variant.
  Frontend pages format raw bytes through `LiveUI.trafficBytes`.
- `professional_detailed_plain_language` means professional depth and plain
  language must exist together; it never means removing technical detail or
  replacing it with a short marketing summary. Every project, module, rule and
  Skill page must begin with a reader layer that a person unfamiliar with the
  system can understand before the technical reference layer starts.
- The reader layer must make these things easy to understand: what this thing
  actually does for the owner; what concrete problem or accident it prevents;
  one realistic ordinary request; what the owner receives; and what happens
  when the work succeeds, finds a problem or cannot run. This is a content
  quality floor, not a shared card layout, field order or three-label template;
  each System section, project, Rule and Skill keeps the structure that best
  explains its subject. System stays medium-density while owning detail pages
  go deeper. Only after the reader can form a real working picture should the
  page lead with architecture, commands, schemas, hashes and implementation
  evidence; adding more words never substitutes for removing mystery copy.
- When a project reads, collects or accepts information, its reader layer must
  name the actual devices, services, applications or files and explain the
  concrete data categories it uses, what happens to them and what the owner
  receives. A collector, probe, provider or evidence pipeline is not an adequate
  substitute for the real source and observations. Distinguish implemented
  collection, configured access, current records, quality checks and analysis;
  an endpoint count, field count, connection test or technical glossary cannot
  stand in for that explanation. For a method without automatic collection,
  state what the person supplies and what AI produces instead of inventing a
  collector. Readers must not need the owner's private memory to understand it.
- Every project Overview, project module and Skill detail is one column of
  panels: each panel is a generated picture that carries the explanation,
  a `细节` overlay with the exact facts behind it, and the buttons drawn in
  the picture (see [Layout and interaction](layout-and-interaction.md#项目和技能讲解页画里的按钮)). The
  panels, their `细节` text and buttons live in that project's `content.js`;
  the initial HTML carries the page frame and title, and the panels are
  rendered from `content.js`. How to write the panels is the standard the
  owner approved on 2026-12-01 (EXPLAINSTD1201), recorded in
  [docs/update.md section 6](../update.md#六讲解页的写法标准). Ordinary
  navigation to another module starts at its first panel, never at the
  previous page's scroll height.
  The panels own the product essence, why it matters, actual starting point,
  necessary inputs, natural requests, complete user steps, results,
  success/problem/unavailable behavior, principles and useful visual results.
  An example and result alone do not explain how to use a product. A feature
  that is only designed or not installed must say what can actually be done
  now; do not invent a usable interface or turn maintenance evidence into use.
  `细节` owns exact models and versions, architecture, commands, failures,
  recovery and the `出处` line for every number and name in the picture;
  performance figures are dated snapshots overlaid by code, so a new number
  does not need a new picture. Product evolution belongs to the panels: explain the
  original need, the new capability and the practical consequence at each
  meaningful stage. Each module owns the complete use and technical explanation
  of that function; Overview keeps an overall journey and linked capability
  index, without repeating that index or its examples in another chapter.
- Every project must state its own product principles and design highlights in
  direct language: what it optimizes for, which common default it rejects, who
  decides, what trade-off is deliberate and when it refuses to guess. These
  judgments are part of the product, not optional marketing copy. Their count
  follows the real project; do not force symmetry or pad a quota.
- The reader must be able to move from an ordinary need to an implemented
  capability, its actual input, a usable result and the important choice or
  limit. A module name, translated acronym, checklist or test result does not
  establish that connection. Where choosing a model or tool changes use, show
  its actual public-safe name and role in the reader layer after the purpose;
  keep complete IDs, parameters, versions and evidence in the technical layer.
  "Do not lead with a stack" is not permission to hide the available choices.
- Reader boundaries are short, project-authored statements of the most important
  decision-changing gap. The complete dated snapshot remains in the reference
  layer; never delete useful evidence merely to shorten the opening. Optional
  operating choices belong to their project, not a renderer-owned second story.
- The product layers must not open with a release id, commit, test count,
  schema, process name, port, model stack or internal component. Those facts
  remain complete in `技术`; they are evidence for the product, not the
  product's identity. A first-time reader must understand the value and use
  without reading the reference layer.

- Rules follow the same reader/technical split as projects. On the charter page,
  open Common Situations in the sidebar to scan titles and conclusions. Open
  an individual situation to read its trigger, system behavior, owner action,
  example and link to the original rule. The explanation still distinguishes
  what happens from what does not happen.
  A second expandable reader layer preserves the important conditions,
  exceptions, failure handling and recovery from the active source topic.
  Logical ids, release metadata, hashes, canonical paths, full structured
  rule summaries and validation matrices belong to a separate technical
  evidence layer. Rule technical evidence is expanded by default; a Skill
  page's `细节` overlays carry its full reference without another closed box,
  and System composition is normal visible content, not a collapsed appendix.
  A short slogan is not a substitute for a 10k–20k source
  contract.
- Skill details lead with when to use the capability, where to start, what to
  provide, an ordinary request, the actual process, result and recovery.
  Dependencies and technical identity stay complete in the `细节` overlays.
  System leads with “what I want to do
  today”; dependency maps, project atlases, validation layers and system
  internals remain available but must not dominate the default reading path.
- Public pages never expose internal presentation or maintenance labels such
  as `curated_packaging`, `manual_owner_only`, “包装内容”, “手动维护” or task
  handoff bookkeeping. These may remain in Registry and tests as implementation
  facts, but the visible product is described by its real usable form.
  This excludes this website run's internal scheduling and presentation state,
  not a represented product's public-safe API fields or failure-state names in
  its technical reference. A product's actual manual maintenance feature is
  also distinct from the website's internal manual-refresh designation.
- For every selected project, the public panel is technically complete by
  default. Except for reviewed L3+ values that the active global classification
  actually requires withholding and reusable secrets, retain the details
  needed to reconstruct the current product: exact models,
  providers, profiles, versions, modes, paths, ports, components, data flow,
  commits, hashes, candidates, installed/runtime state, failures, tests, E2E
  evidence and named gaps. “Public”, “too technical”, “too much text” and
  recruiter readability are not valid reasons to remove these facts.
- Public visibility is never a reason to suppress a non-secret fact that would
  change the owner's understanding of the current project.
- If a reviewed L3+ value must be withheld, or a reusable secret is present,
  omit only that payload/value while keeping the public-safe identity, state,
  boundary and effect on current decisions. Unknown stays explicit Unknown.
  Never replace exact facts with a vague “configured / available / verified”
  label.
- Sensitivity is decided from the actual value, not the field name. Process
  names, executable paths, command lines, window titles, timestamps, usage
  durations, telemetry, network metrics, hardware identifiers and screenshots
  are not blanket-sensitive and may be public when useful. Only actual values
  with positive L3+ evidence enter review; redact a value only when that review
  requires it, and never publish reusable credentials. Bulk raw data may be
  omitted for boundedness, noise or product value, but never mislabeled as
  forbidden merely because of its schema.
- Device brands and models, software identities, measurement names and data
  categories are product facts, not the person's raw records or measured
  values. Do not hide them behind generic labels or forbid them as keywords.
  Retain the exact private payload boundary without erasing what the product
  actually collects, processes or delivers.
- PUBLIC personal-data decisions follow the active global authorization
  contract's single classification table and the owner's exact project-specific
  instructions. This project neither copies, redefines nor independently
  tightens that table; a project-authored restriction cannot create its own
  publication authority.
- A page is still a riddle when a first-time reader can only tell that it is
  “related to Git / AI / files” but cannot explain what useful task it performs.
  Field completeness, a glossary, translated labels, tests and correct terms do
  not make that page understandable by themselves.
- Personal-materials and personal-media canonical roots are trusted owner
  surfaces. When the owner deletes an exact original in the file manager and
  that locator no longer exists under an available registered root, the product
  meaning is authoritative retirement without a second AI notification or
  recovery prompt. Read and search entries remain read-only; the existing daily
  backup task maintains the current catalog, seed, bound relations/text,
  G mirrors, phone-package and cloud-candidate derivatives. No separate
  deletion/protection/recovery framework is required. A whole source root
  being unavailable is still only unavailable.
- Choose between English and Chinese, and decide which English term gets a
  parenthetical Chinese meaning, by “用词照大部分人的说法” in
  [AGENTS.md](../../AGENTS.md). When an uncommon term's meaning is needed to
  understand the action or result, prefer explaining it in the sentence itself.
  Do not repeatedly annotate a term throughout a page. A glossary remains
  available for precise reference, but
  cannot replace an intelligible product explanation.
- Automatic term annotation is a single-pass, longest-phrase safety net. It
  must never rewrite text that it already inserted or nest translations inside
  one another. Context-dependent words such as token, source, candidate,
  projection, limit, profile, Owner, Provider, Authority and root must be
  disambiguated in the owning content instead of receiving one global
  translation that changes their meaning.
- Preserve the professional reference content after the reader layer. Do not
  delete boundaries, failure behavior, implementation detail or verification
  evidence merely to make the opening easier to read.
- Add a module when the source proves an independent long-lived capability
  with its own users/devices, lifecycle or recovery boundary; otherwise repair
  the owning module in place. Module count remains project-specific.
- Do not impose word targets or maximum lengths on reference pages. Content is
  complete only when the owner can reconstruct the subject without another
  conversation or private memory.
- Project index pages start with real content. Do not repeat the active top
  navigation as a large page title and explanatory paragraph.
- The project summary area opens that project's Overview module. The same card
  directly exposes Overview and every project-owned module as visible links;
  do not hide a small module list in a dropdown or add a redundant “enter
  project” button. Module lists belong to each project, so future projects do
  not inherit `.agents` modules. Use a single row while entries fit at readable
  widths; when a future project has more modules, wrap the visible links into
  additional rows with the same separators and active state. Never shrink text
  below readability merely to force one row.
- The project index follows the same desktop layout on every device as defined
  in [AGENTS.md](../../AGENTS.md). The `width=1440` viewport scales the whole
  page to the phone display and keeps pinch-to-zoom enabled.
- Project navigation must not introduce click-time lazy loading or a visible
  loading pause. The current panel generates complete route-specific HTML at
  build time, uses native directory-document navigation, keeps one small shared
  enhancement script, and prefetches likely next routes before interaction.
  Direct routes must expose complete content before enhancement; clicks must
  not show a spinner, skeleton or blank state. Likely transitions must issue
  non-blocking prefetch hints before interaction, but native navigation never
  waits for a hint to finish. Never meet a size budget by deleting
  required professional content or moving narratives back into shared JS.
- Use official brand marks from a maintained icon library for external social
  links. Do not approximate brand logos with generic UI icons.
- Each PUBLIC project uses the same cover art and illustrated “看源码” button
  on the project wall and the first page of its guide. The button opens the
  registered GitHub repository. Keep the card link to the guide separate.
  Skills and PRIVATE projects have no such button. Never guess a repository
  address or link to an inaccessible repository.
- ChineseASR is a real dashboard entry, not a model showcase. Keep source,
  unit-test, dependency, runtime-smoke, benchmark and human-review evidence
  separate. Never publish private recordings, transcripts, voice vectors,
  model weights, cloud requests or secret values, and never present anonymous
  speaker clustering or a local `person:self` clue as identity proof.
- Do not add a decorative footer that only repeats the owner's name or domain.
- The white background may use a fixed canvas of slowly moving parallel
  hairlines. Motion must be visible within a short observation while remaining
  readable. Curves stay smooth; no particles, radial bursts, pointer dents,
  sharp peaks, glows or decorative technology wallpaper.
- No reduced-motion adaptation; motion is always on (see AGENTS.md). Keep page
  content independently scrollable above the background.

### 日常维护取舍

不因省费用把日常维护转交本人。新增付费仍须在已有授权范围内。

### 退役内容的去处

已经做好、上过网站的项目、功能和技能，退役时最多转为冻结，不从网站上消失：
- 项目列表末尾的「已存档（AI 不再维护）」按[站点设置](../../site-v2/site-assembly/站点设置.json)的「已存档」归组。本人定为冻结时加入项目卡片 ID，重新启用时移出。段内顺序按「项目先后」。在项目页写明为什么停下、现在由谁承担；
- 停下原因要回答“为什么不值得再单独维护”，写实打实的原因：被什么替代了、依赖没了、AI 现查就能做到、单独维护反而添乱、实际没人用等。“已存档”“内容已归位”“不再维护”只说了结果，不算理由；查不到真实原因就问本人，不编。理由写给网页访客看，要让不懂技术的人读懂：不写“基座”“上下文”“git 现查”、技能名、仓库代号这类内部词和本机路径，提到别的项目用网站上的显示名并加链接；
- 停用的功能留在项目页里，标明已停用；
- 删掉的技能，技能页改成一句去向说明，指向现在承担它的规则或项目。

《救急先看》页（`/rescue/`）不属于上面几类，本人 2026-11-13 定不要了：下次更新网站时下线、不重做，也不在别处另做急救页。急救步骤的来源留在 PCConfig，给 AI 读。

### 页面首屏／看板式次序

实况页（`/live/` 下各页）首屏先放当前状态，再展开说明；首屏采用看板式的信息次序。根首页和讲解页以展示为先，不照这一条：讲解页首屏是封面图和一句介绍，写法见上文讲解页那段。

### 实况页上的标识

- **读数和状态：** 全站不拿「没读到」「读不到」「没读全」「状态不明」「暂缺」「查不到」这类笼统提示当结果一直挂着。该取的数据要修到真能读到，修好前原位保留已知的缺口，不用改字盖过去，也不把这块删掉、藏掉、留空或收起。一时慢了照常给上次的数，标明是几点的数据，安静重读；等数据、再读时照全站加载样子的共用做法，写什么、长什么样是审美，按好看定（本人 2026-12-05 01:17：「嗯，怎么好看没有禁令」）。状态按事实显示，做完的认成做完。本来不取、本轮还没轮到取、历史上当时没采的都可以不显示。真读不了或代价太高，写清原因和代价请本人定；停读或去掉功能须本人批准。本人 2026-11-28 13:59：「不读就不读，什么叫没读到，措辞禁止搞得好像有bug」。14:11：「你不能为了不写没读到搞莫名其妙的操作，你必须正确理解什么是好用，而不是不写没读到=删，删需要我批准（比如说不好做）而不是改个前端」。14:14：「还是那句话，删东西需要我批准」。

- **不显示没人维护的标识：** 实况页禁止显示没人维护、没人更新的标识（手写的时间、状态、条数、说明脚注这类）：要么不显示，要么找人或者程序更新。禁令（本人 2026-11-27，源 2912d4cf-7dd7-4ed5-bd22-59f3b0b299d8），要改先问本人。哪些改成程序生成、哪些留在按需更新清单上、哪些撤掉，见 [按需更新](../update.md) 第九节。没用的标识直接撤，事后说一句撤了什么（本人 2026-11-27 22:20 改定“直接撤，事后说一句”：“没有用撤掉不需要问我”；同日 15:13 原定撤之前一句话请他拍板，源 8938152b-c8f7-40d2-926a-0eb605434f9b）；本人建的功能、页面、开关要撤照旧先问；改成程序生成不算撤。

## Public-content gate

讲钩子时，从基座 `docs/operations/context-hooks.md` 核两边的实现；已实现、已启用、确有触发记录分开讲，相同的讲一次，不同的点名。

### 访客那边少了什么，两版都说出来（整项不列的除外）

按同一项的同一处判断，先看访客实际能读到什么。原样显示或只把「你」改称「本人」，不挂签。同一产品的开发仓和发行仓各有自己的记录和统计，分别对照，不能凭两仓内容或数字不同就判为改写或隐藏。全站用 `site-v2/live/_lib/live-ui.js` 的共用部件（本人 2026-12-05 07:13、07:21，M1790）。

- **换了说法。** 访客仍能读到同一件事的对外说法，哪怕只换了一个词，两版都在改写处标明。只改了标题或说明，就写清改的是哪一处。
- **看不到具体内容。** 只给占位、条数或「不予展示」说明，仍算看不到正文。本人版只在受限处说清访客看不到什么，只藏标题或链接就只标标题或链接。访客版零散受限处原位挂「××仅本人可见」紫色签（本人 2026-12-05 08:53，M1796）。项目详情页的 •••• 照旧（见 `site-v2/live/project/AGENTS.md`）。说明书主页里，后台给该类的 `details_hidden` 为 `true` 时，在类名旁挂紫色「明细仅本人可见」，表示点进明细是一整块不予展示。（本人 2026-12-05 07:13 选 M1790READ1205 B，08:53 追问左卡，M1796）
- **访客版，一大块**（整份列表、整段正文、一大组记录）：走 `visitorBlock`，样子照本人 2026-11-24 选的说明书明细页拼布被面：后面一张糊开的列表，中间一张卡写「这里是 N 条关于××的……」和「本人版能看到全部，所以不予展示」；后台给了条数就写数，没给不写。每页可以在自己的 CSS 给 `.live-veil[data-veil="…"]` 配一张合这页画风的底图，没配图的照卡片本来的样子。
- **整项不列。** 已定整项不公开的，本人版只在该项最外层标明受限范围。开发项目已配对公开发行项目时，写「访客只能看成品版」，不当成同一件事改了说法。访客版不留这项的入口、占位或提示。
- 后台标为只给本人的字段由共用部件自动挂签，`visitor_labels` 指定的位置用 `visitorLabel`。应当说明受限内容却只返回空白的，由后台补占位或条数，前端不猜。

### 收紧公开以后，断线备用数据还是收紧前的（已知问题）

- **看到什么：** 停公开（PCConfig `public_access.remote_visitor_paused`）或把某项改成不公开以后，电脑开着时访客马上看不到。本机预览和未接入上海的页面仍按原条件用随站备用数据。已接入上海的公网实况页按[访客直读](../publish-and-scan.md#访客直读)核准末份公开数据，未获准时不回落到随站稿。公网 `/release-identity.json` 的 `live_fallback` 指向 OSS 上的 `live/_fallback.json`。旧版单文件里就是正文，`layout: page-packs` 时它是索引，网页按 `routes` 找到本页用的包，从 `live_fallback.packs` 取各包的 `origin` 和实际对象键 `key`。正文反映导出时的公开范围，不会随收紧自动改变。旧对象在回收前仍能按原地址读取，缓存最长一年。另行发布的访客成品（`live/v1/visitor-content/`）收紧时先撤，不在此列，见[发布与扫描](../publish-and-scan.md#edgeone-live-函数单独发布)。
- **前提：** 本人 2026-12-05 20:37 定不改（M1809，汇报页 OFFLINEPKG1205），原话：「不改，如果这个公开问题很大应该是收紧公开的那一刻AI问我要不要更新阿里云」。
- **碰到怎么办：** 收紧公开时，做这件事的 AI 当场判断原内容继续露出影响大不大。大就当场问本人要不要更新阿里云那份，不大就等下次正常更新网页。本人同意更新时，发版线按[发布与扫描](../publish-and-scan.md)把 `WLY_LIVE_PCCONFIG_ROOT` 设为现役 `E:\PCConfig`，`WLY_LIVE_FALLBACK_CMD` 用它的 `export_public_fallback.py --strict --with-content --page-packs`，核过当前公开范围，重新组装并正式发布。重发原成品或发布失败都不会换掉旧内容。规则日更沿用原索引和各包，也跳过回收。
- **发后确认：** 从公网 `/release-identity.json` 核对新 `release_id` 和 `live_fallback.key`，再读受影响的实际正文。单文件直接读，分包按索引逐包核对对象键、导出时刻 `at` 和内容，确认在收紧后导出且收回的内容确已去掉。导出器可能沿用仍符合当前公开范围的旧读数，各条采样时刻可早于导出时刻。
- **另撤旧版：** 上一成功版的对象仍保留。要连旧版也撤，问本人选再发一版让回收处理，还是单独撤下相关旧对象。按[回收规则](../oss-publication.md)分别核对旧索引和正文的实际对象键、仍在引用它们的清单和在途发布，再看回收回执里实际删了哪些。

### 个人财务页的内容与更新边界

个人财务页只讲账单收取、对账、消费与还款的区分、月度报数这些做法；金额、余额、商家和账单一律不公开。

### 手机采集App页的公开内容

手机采集 App 页只讲收什么、怎样交电脑、怎样保活以及出错怎样处理；不发布定位点、使用记录或装机清单内容。

命中后，由当时做这件事的 AI 看这句话自己判断留、改还是删；通常要改，换个说法把功能和事实讲清楚；删只用在这句话本来就不该公开或对读者没用时，不能一有问题就删，也不为了避开某个词把功能从页面上删掉。普通公开词确属误伤时，才以 `file`、`word`、`text`（原句）和 `reason` 登记精确单句例外，不放宽整个词，每处判断列进本轮报告。讲解页、规则页和原理页另有法律相关词提示，已判句子按[发布检查说明](../publish-and-scan.md#扫描与公开词检查)单独登记。

Protected-action judgment qualifications remain governed separately by the
active protection contract; ordinary website editing does not acquire them.

- Never track credential values: passwords, private keys, access tokens,
  recovery secrets, authentication codes or equivalent reusable secret
  material.
- Do not remove technical paths, identifiers, hashes, generation facts,
  implementation details, failure evidence or operating limitations merely
  because the repository is public. This panel is allowed to be technically
  complete. Unregistered personal domains are outside the current MVP because
  they have not been selected as projects; their product or domain names are
  not sensitive by themselves.
- Do not expose project-retirement bookkeeping. A selected older project may
  describe its enduring product idea and what was actually built, without
  publishing internal lifecycle labels or implying untrue current operation.
- If a learning product is ever selected, describe only its learning method,
  product design and implementation. Do not expose individual outcomes or private planning.
- A private personal domain is not automatically excluded from future project
  selection. When the owner selects one, a `curated_packaging` +
  `manual_owner_only` page may publish its reusable product thinking, evidence
  method, correction flow, human decision boundary and design ideas while
  omitting only reviewed L3+ values that must stay private, reusable credentials
  and individual outcomes outside the selected public product. A health
  project may therefore explain evidence routing, uncertainty and safety
  boundaries, but must not publish the owner's health records, diagnoses, test
  results, medication list or individualized advice.
- The public `document-materials` capability is presented as “文书和材料制作”.
  Explain how contracts, formal statements, applications, event materials and
  submission packs move from originals and current material state into
  editable files, PDF or reviewed bundles; keep generated material, user
  action, platform receipt and recipient processing separate. Do not expose a
  narrower private-domain identity, internal source route or personal result.
  Public copy presents the usable product directly and never exposes
  "packaging" as a maintenance label.
- The selected `work-delivery` project is presented as “工作支持与交付”,
  following its current source product name. It supports ordinary work matters,
  communication, decisions and reviews directly; a persistent delivery package
  is used only when selected changing sources and consistent outputs need it.
  Explain package entry and explicitly selected sources, evidence and typed
  facts, append-only reviews and the canonical quality gate, the exact six
  current deliverables, precise source rebound/stale behavior, and the
  separate status/time-value/recovery evidence. The Skill remains discovery
  and routing only. Current formal outputs are exactly `PRD.md`,
  `manifest.json`, `traceability.csv`, `产品需求文档.docx`, `项目评审.pptx`
  and `执行跟踪表.xlsx`; never claim a current project-plan, weekly-report or
  reporting output. Keep actor absence, fact/whole-build impact granularity,
  narrow inputs, external AI analysis, `baseline_required`, no real work or
  real source-change acceptance, and no export/backup/restore visible.
- The selected personal-health project is a curated, manual-only explanation of
  its evidence product: processed-current routing, protected foreground refresh,
  raw preservation and exact resume, deterministic offline verification,
  decision-ready/inventory-only evidence states, Health Owner review, red flags
  and low-attention governance. Never read or publish `CURRENT.md`, `SOURCES.md`,
  reports, raw responses, manifests/briefs, personal values, diagnoses,
  medications, individualized advice, OAuth payloads or credentials for this
  page. Source code, tests, schema names, PRIVATE repository identity and
  ordinary technical facts remain public-safe.
- Detail pages are durable reference documents, not one-line marketing cards.
  They should explain product intent, real scenarios, information flow,
  architecture, important decisions, boundaries, failure handling and
  verification in professional plain language.
- Projects with real visual output may expose one reusable gallery:
  lazy-loaded previews open the complete image on one click and provide close,
  previous and next controls. Reuse the same component for later visual
  projects; do not add a gallery dependency, duplicate thumbnail files, infer
  missing labels, or alter the meaning of the supplied evidence image.
- A reasonable design that has not been implemented may be documented as a
  design, but must not be presented as a verified production result. Never
  package an unfinished fact as completed.
- There is no standalone Ideas directory in the current information
  architecture. Project-specific judgments live with the project/module that
  gives them context.
- `/rules` is one rules workbench. It shows the verified current E release,
  current/previous pointer, PRIVATE main commit and complete verified release
  inventory. Its in-page selector follows the same release catalog's primary
  topics; compatibility aliases and entry templates remain in the integrity
  closure but never become duplicate reading topics. Do not create rule detail
  routes. Historical C material may appear only as recovery-only history.

## Project expansion gate

- The owner accepted the four-project public MVP on 2026-08-30 and later
  completed twenty-two project pages in a historical construction sequence.
  The current project list uses the site settings described under
  [Product boundary](#product-boundary). Project-card numbers remain
  consecutive. Projects sit alongside the one-page Rules workbench and
  current public-safe Skills catalog.
- The intended end state includes essentially every real project that can be
  presented within its actual public-content boundary. Exclude only an exact
  project identity or payload that the owner or an applicable higher rule
  actually excludes; a private source, technical depth, long page or the need
  to omit one L3+ value never excludes the remaining project. Apply the
  [eligibility and card placement rules](../update.md#八新项目新技能) for new projects.
  Historical Gemini/Astra construction assignments do
  not constrain current work. Choose authors, implementation and independent
  review through active economy routing and actual ownership; an authorized
  whole-site repair may cover its affected projects together. Do not create
  placeholder cards or re-vote the backlog after each delivery.
- vault-tool is the existing local file-encryption and recovery product. Explain
  selected files and directories, archive creation versus merge, local viewing
  and extraction, password/keyfile and format choices, maintenance and recovery,
  dual-password containers, image carriers, AI metadata and local UI boundaries,
  and private ciphertext publication. Keep ordinary scenarios and actual
  outcomes ahead of algorithms. Preserve the split between the panels and
  their `细节` overlays and the actual source module boundaries; do not create a web encryption service, another
  password manager or a new vault format. Verify with isolated fictional files,
  never the owner's real vault, password, keyfile or private plaintext. Tests,
  metadata inspection, actual cryptographic round trips, GUI interaction and
  remote recovery are separate evidence layers. No placeholder card or advance
  route is allowed for a later item.
- video-scaffold is the existing staged local video-production scaffold. Explain a
  clean project bootstrap, Fish Audio narration and its external text boundary,
  Fish-native word timing or ChineseASR alignment of confirmed text, reviewed
  SVG fragments and real asset URIs,
  build/lint/preview before expensive rendering, deterministic `seekTime(t)`
  frames, AV1 NVENC chunks, input-safe resume, narration/BGM merge, cover,
  chapters, final verification, cleanup and human viewing. Preserve environment,
  test, preview, render, delivery and publication as separate evidence layers.
  Do not invent a topic, script, storyboard, demo video, upload service,
  browser editor, cloud renderer, daemon, database or a new video format merely
  to build the page. Placeholder art and old bespoke examples never prove a
  current finished video.
- AI CLI Profile Manager is the existing Windows 11 PowerShell
  product for launching and operating native Codex CLI, Claude Code, Qwen Code,
  OpenCode and the current Rust Open Interpreter through explicit Profiles. Explain Profile creation and
  selection, `start` / `native` / `eject`, exact Provider and no-fallback
  identities, DPAPI and target-process-only secret injection, Doctor versus
  text/tool/Agent Live evidence, recoverable Codex machine runs, permission and
  model read-back, managed public search, local-model and optional proxy
  boundaries, CurrentUser install, upgrade, uninstall, retirement recovery,
  Chinese manuals and the current compatibility matrix. Source, static,
  installed, runtime and Live evidence remain separate; old or differently
  fingerprinted receipts never become current merely because the page exists.
  Do not add a GUI, TUI, PTY or chat shell, a new Provider or model Profile,
  paid Live calls, a second run ledger, a daemon, database, dynamic website
  runtime or unrelated planned-project placeholder routes merely to build the page.
- OpenClawGateway is the existing public-safe Windows operations layer for an
  OpenClaw message gateway. Explain Telegram and Feishu ingress separately
  from real message E2E; official Gateway lifecycle, loopback health, heartbeat
  and Windows task history; catalog-backed local versus remote model and cost
  posture; manual controlled updates across stable, extended-stable, beta and
  dev; official verified backup, fresh staging restore and separate offline
  activation; the four distinct current Codex/Gemini/Claude/OpenClaw private
  backup consumers with their local/G/private-Git outputs and different
  failure semantics; the exact three-task/four-consumer schedule, including
  shared Claude-then-OpenClaw execution and first-nonzero result propagation;
  PUBLIC repository auto-archive; public bootstrap and
  private runtime settings; and the managed
  CodeG/Cline MCP bridge. Keep configured, running, connected, loaded, route,
  auth, tests, actual model output and final reply as separate evidence. Do not
  expose account ids, tokens, private hostnames, private repository locations,
  message bodies or raw logs. Do not send a message, make a paid model call,
  update/restart the runtime, activate a restore, create another gateway,
  install a plugin or prebuild another planned project merely for the page.
- sunshine-remote-streaming is the existing PRIVATE Windows operations layer
  for Sunshine and Moonlight remote streaming. Explain physical-primary capture with a
  uniquely verified MTT1337 VDD fallback; window-placement recovery; independent
  VDD resolution, refresh, scaling and HDR controls; disabled automatic display
  topology changes; GPU-instability fail-closed behavior; transport-layer
  diagnosis and repair; documented bitrate and codec guidance; remote-power
  design choices; and the daily lightweight verification task. Keep source,
  isolated tests, installed configuration, service/task state, peer-route proof,
  phone interaction, physical display failover and cold-power acceptance as
  separate evidence. A local IPv6 endpoint, codec mask, running service or
  recommendation never proves a direct phone route, stream quality, no loss,
  display failover or remote cold start. Do not expose real IP addresses,
  Tailnet names, device names, endpoints or credentials. Do not run `-Apply`,
  change MTT VDD or physical-display state, alter host HDR/resolution/refresh/
  topology or Sunshine configuration, restart services, disturb ToDesk, or
  prebuild another planned project merely for the page.
- The selected personal-media project has a non-optional content floor:
  automatic increments, classification, cloud and
  phone recovery bundles, dual preservation/read-back, and fail-closed controls
  against unattended loss. It also explains that the media library owns fast
  retrieval and image understanding while LocalOCR contributes bounded exact
  text evidence to the same catalog rather than a second index. Explain the
  single folder for featured photos (no quota) and E/G read-back. Leave
  current counts to the live dashboard. A canonical original deleted by the owner in the
  trusted file manager is authoritative retirement, not an accidental-loss or
  restore request. Its Overview also contains 10–20 owner-authorized,
  aesthetically selected real photos with lightweight thumbnails and clearly
  sharper, size-optimized display images loaded only when selected. The owner
  requested this web delivery on 2026-09-08; preserve framing, orientation and
  color, keep source originals in the media library, and distinguish compressed
  display files from source originals. Ordinary personal photos are not excluded merely because
  their source is private. The completed document-materials project directly
  explains entry bypass, current matter and original inputs, same-source
  DOCX/PDF, page/color/grayscale verification, signature and ready versioning,
  reality-state separation, sign-back and copy-and-verify recovery.
- “Skills” means the owner's personal usable capability catalog, not a catalog
  owned by one assistant product. It may include both personally maintained
  Skills and high-value externally supplied Skills that are genuinely available
  to the owner.
- Inclusion never implies authorship. Use public-safe provenance such as
  “personally maintained” or “integrated capability” when provenance matters,
  while keeping product-facing names and explanations vendor-neutral.
- Display an integrated Skill only when it is currently usable, materially
  valuable, sufficiently understood, non-duplicative and safe to publish.
- Finish content before breadth. `.agents` Overview and all seven project modules, all
  current primary rule topics, and every displayed Skill must let the owner reconstruct
  the subject, its current state, technical design, operating flow, boundaries,
  failures and verification without another conversation.
- Every enabled Registry project may enter routes and navigation only within
  its own content, evidence and public-safety boundary.
- Before changing public project selection or copy, read
  `docs/design/private-content-rules.md` when that local-only file exists. It
  may add stricter exclusions and must never be staged.
- `docs/design/private-content-rules.md` is the only project document that stays
  outside Git. Product specifications, content principles, maintenance policy,
  and the project registry are maintained in Git.

