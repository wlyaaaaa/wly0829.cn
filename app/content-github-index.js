import { createProjectSnapshot } from "./project-snapshot.js";

const githubIndexSnapshot = createProjectSnapshot({
  observedAt: "2026-09-22T06:58:03.6296072Z",
  label: "45个仓库：24个公开、21个私有；45个均有本地副本，身份基线无当前差异",
  boundary: "9月22日零写入回读：45个基线与45个实际仓库、差异0、问题0；完整分页确认45个仓库均有本地副本，没有仅远端项。身份与副本存在不代替分支同步、部署或业务运行。",
  metrics: [
    { label: "仓库总账", value: "45" },
    { label: "公开 / 私有", value: "24 / 21" },
    { label: "本地 / 仅远端", value: "45 / 0" },
    { label: "当前差异", value: "0 差异 · 0 问题" }
  ],
  facts: [
    { label: "仓库闭合口径", value: "2026-09-22T06:53:44.552015Z的Get-GitOwnerStatus零写入返回completed/current：baseline=45、observed=45、delta_count=0、issue_count=0。attention_count=1与当前问题数分开，不误报为一项故障。仓库总数不等于网页项目数。" },
    { label: "本地副本语义", value: "2026-09-22T06:58:03.6296072Z的Get-ProjectCognitionSource为complete，pagination_closed=true；45个仓库身份中24个PUBLIC、21个PRIVATE，45次本地副本登记按repository_node_id去重仍为45个仓库，remote_only=0、gaps=[]。身份、可见性和本地存在已闭合，不证明所有分支同步或业务可运行。" },
    { label: "已发布来源", value: "本轮已发布来源为PUBLIC仓库wlyaaaaa/github-local-index，main与远端默认分支均为2172dce41075c63be70cb2394d4cd61a5ae0b76a，来源工作树干净且对应施工范围已释放。本轮采用该发布身份与有界零写回执，不重新运行全索引测试。" },
    { label: "9月8日公开投影", value: "2026-09-08T08:11:28Z当时current为284f02f94edf4c5584c4f51f680d4f7a，8份文档、25235字节及兼容投影已验真；这是历史代际。9月16日指针观察已以前述代为previous，具体指纹另列，不能把任一旧投影当作今天的实时状态。" },
    { label: "历史过渡记录", value: "旧记录曾写基线50、history=continuous及1次已接受新增过渡，但该条没有独立观察时间，不用于判断当前数量。9月22日以45/45、delta=0、issue=0为准；历史关注提醒不等于当前故障，网页本轮没有推进Owner基线。" },
    { label: "公开表达边界", value: "普通仓库名、路径、提交和失败事实可按价值展示；PRIVATE 不生成猜测链接，可复用秘密不得公开；L3+ 只进入实际损害与授权审查，按结论处理具体值，L3 不等于自动阻断" },
    { label: "源仓库同步", value: "2026-09-09当时来源de1aa3f827809ddf8795eac7e73921d67e3bf1d6，main与origin/main相同、工作区干净。机制未变，本轮未重复重大动作全链；页面纠正L3+一律删除的旧表述，按活动分级让L3进入精确审查，保留可复用秘密禁令。", hero: false },
    { label: "公开投影闭包", value: "上次核对的公开投影代际为69ce8379e02a4cc68f8f6017430ed293，观察于2026-09-16T18:54:09Z，前一代284f02f94edf4c5584c4f51f680d4f7a。current指针列出8份文档及各自bytes/SHA-256，manifest摘要F4C83DE6C8271B54A23AA2A21A92AB4EED0F095CCE9D762C622F5677F67CAE4A。这是9月16日保留的指针观察；9月22日身份与副本查询不替代公开投影全闭包重验。", hero: false },
    { label: "仓库与本地副本", value: "2026-09-09T04:00:07Z有界source（来源）返回48个仓库身份：25 PUBLIC、23 PRIVATE；分页闭合，44个已验证本地副本、4个仅远端。identity coverage（身份覆盖）与clone coverage（本地副本覆盖）均complete（完整）。", hero: false },
    { label: "现场读取方式", value: "2026-09-09T04:10:36.6382468Z 的Get-GitOwnerStatus零写入、no fetch（不抓取远端引用）返回completed/current、baseline=48、observed=48、delta=0、issue=0。它只核对身份、可见性和默认分支事实，不证明所有仓库已同步、部署或运行正常。", hero: false },
    { label: "过渡历史", value: "2026-09-14回读的历史仍连续，current_observed_at=2026-09-13T23:06:47Z，previous_observed_at=2026-09-12T04:29:49Z；一次已接受新增过渡与当前delta=0分别表达。", hero: false },
  ],
  gaps: [
    "Owner history 只保留窗口内记录，milestone coverage 仍为 partial，并明确 bootstrap_gap 与 retained_window_only；不能据此声称拥有更早的完整里程碑历史。",
    "重大动作分层取证：2026-09-01已有PRIVATE daily-preferences创建及回读记录；2026-09-02只读GitHub元数据再次确认同一仓库为PRIVATE、默认分支main，创建时间为2026-09-01T01:33:17Z。这不等于重跑授权/执行链，也不能外推其余八种动作或四类真人因子E2E；缺少本轮全链证据不等于已确认整条链不可用。"
  ]
});

export const githubIndexProject = {
  usageEntry: "在已接入 GitHub 总索引的 AI 项目对话中点名仓库和希望确认或交付的 Git 结果；只读查看可直接要求“先检查仓库状态”。",
  usageInputs: ["仓库名称或本地项目", "目标分支和公开/私有要求", "是只检查、创建、同步还是发布"],
  order: 5,
  slug: "github-index",
  title: "GitHub 总索引",
  route: "/projects/github-index",
  visibility: "私有仓库",
  repositoryNote: "源仓库 wlyaaaaa/github-local-index 是私有仓库。仓库身份、公开性、远端和 clone（本地副本）路径按实际值判断：能改变当前决定且不含 L3+ 私人正文或可复用凭据时，PUBLIC（公开）与 PRIVATE（私有）项目的普通技术事实都可以直接说明；本机 ignored（不纳入版本控制）登记区继续保存完整动态导航。",
  status: "现役；45个仓库，24 PUBLIC/21 PRIVATE，45个均有本地副本、0个仅远端；身份基线无当前差异，私有配套说明可按登记发现",
  statusTone: "mixed",
  cardStatus: "45个仓库均有本地副本；身份基线已对齐，私有配套说明可按登记发现",
  cardStatusTone: "pass",
  ...githubIndexSnapshot,
  summary: "进入一个仓库前，查清这个目录是谁、会推到哪里、默认分支和其他工作树是什么状态，还能按登记找到不在公开Git里的配套说明。它把网络读取失败、真正身份冲突、别人正在施工和普通未提交修改分开，避免因为一条命令失败就判错仓库，或漏掉私有规则后直接发布。公开内容、传输可用和本人授权始终是三件事。",
  why: "仓库一多，同名目录、旧路径、临时工作树和多个远端很容易串台。只看当前文件夹干不干净，或听一句“已经推了”，可能漏掉把私密材料送进公开仓库、覆盖别人未提交的修改、分支落后、提交根本没进远端默认分支，以及另一个工作树仍握着唯一内容等真实事故。总索引把这些容易混淆的事实拆开核对。",
  plainExample: "“这份代码是不是已经发布了？别只看当前目录，确认一下主分支和其他工作树。”它会告诉我提交在哪、是否进入真实远端默认分支、还有谁的未完成修改；网络读不到就保留未知，不把它说成仓库身份冲突。",
  result: "最后拿到的不是一张好看的项目列表，而是一份能直接行动的证据：正确仓库与远端、当前可见性、默认分支、全部工作树和分支状态、继续/警告/阻断原因、公开发布还缺什么，以及出错后该从哪里补证或恢复。新仓库还会列出落盘位置、创建回读、登记结果与首次默认分支收敛；真正发布后仍要从远端默认分支再次回读才算交付。",
  readerStates: {
    pass: "仓库身份、可见性、远端、默认分支、相关工作树和发布候选都已现场核对时，表示没有 Git 入场阻断；是否提交、推送或发布仍由当前任务授权和候选内容审查决定。",
    problem: "发现未提交修改、分支落后或分叉、工作树独有内容、索引漂移或公开风险时，给出警告或阻断及具体处理项，不覆盖并发施工。",
    unavailable: "GitHub、远端引用或本地仓库证据不可取得时，可以继续不依赖远端的安全只读或本地工作，但身份、同步和发布结论保持 Unknown（证据不足）。"
  },
  productPrinciples: [
    {
      "title": "先核实真实仓库身份",
      "detail": "目录名、标题和旧缓存都不能证明远端是谁；动手前先对上远端、默认分支与 Git 共享目录。"
    },
    {
      "title": "看全工作树和分支，别只盯当前窗口",
      "detail": "未提交修改、独有提交和仍被别的任务使用的工作树都要保留，不能拿当前目录干净替它们作证。"
    },
    {
      "title": "网络传输、公开内容与授权三层分开",
      "detail": "网络能推不等于内容适合公开，内容适合公开也不等于当前任务已经拿到授权。"
    },
    {
      "title": "远端默认分支回读才算真正交付",
      "detail": "功能分支对自己的上游显示为零远远不够；目标提交必须能从远端真实默认分支到达，并再次回读。"
    },
    {
      "title": "是否公开要看具体内容",
      "detail": "仓库名、路径、版本和故障说明不因看着“私有”就自动消失；真正的个人敏感值逐项判断，可复用的密码和令牌始终不能公开。"
    },
    {
      "title": "证据不全时只拦高影响动作",
      "detail": "仓库身份、可见性或远端不清时停止发布、删除和迁移，但安全的本地工作与只读诊断仍可继续。"
    },
    {
      "title": "仓库真变了才更新总账",
      "detail": "仓库身份、公开性或长期保留关系变化时，先生成并核对一整份新索引再采用；只查状态不会顺手改登记，也没有后台自动删仓库。"
    },
    {
      "title": "清理前先证明没有唯一内容",
      "detail": "分支或工作树只有在内容已整合并证明确实冗余，或已有明确保留用途和退出条件时，才进入退役。"
    }
  ],
  responsibilities: [
    "确认每个项目实际对应哪个本地代码目录、哪个远端仓库、公开还是私有以及默认分支。",
    "按需要检查一个仓库的所有工作目录、未提交修改和本地与远端差异。",
    "把“网络能推送”“这些内容适合公开”“本次已获准发布”分开判断。",
    "维护可公开的仓库索引和本机私有导航，更新失败时保留上一份完整版本。",
    "说明专门分支、历史材料和仍有任务使用的工作目录为什么要留、何时可退出。",
    "删分支或清理工作目录前找出只存于那里的内容，不让唯一修改消失。",
    "新个人仓库放个人项目目录，工作项目放工作目录；不同用途有固定本地位置，不把唯一副本放临时盘。",
    "新个人仓库先建立本地首个提交，只创建空的私有远端，再正常推送并从远端默认分支确认结果。"
  ],
  exclusions: [
    "具体项目自己决定功能、测试和怎样部署。",
    "检查结果显示“可以继续”，仍不等于获得修改、推送或公开授权。",
    "电脑计划任务、端口和备份恢复由 PCConfig 核对。",
    "真正可复用的秘密不能发到公开仓库；其他路径、名称与技术事实按具体内容判断，不按文件类型整类遮掉。",
    "普通提交和推送不要求每次重建完整索引。",
    "它不会在后台自行监视、刷新、提交、推送或删除工作目录。"
  ],
  glossary: [
    { term: "Repository（仓库）", meaning: "一组 Git 历史、分支和工作文件；本地目录名不能单独证明它对应哪个远端仓库。" },
    { term: "Remote（远端）", meaning: "本地仓库配置的网络目标；总索引会把 remote.origin.url 规范化后与预期 GitHub 身份比较。" },
    { term: "Visibility（可见性）", meaning: "GitHub 仓库的 PUBLIC（公开）、PRIVATE（私有）或 INTERNAL（组织内部）状态；不在闭集内就失败关闭。" },
    { term: "Default branch（默认分支）", meaning: "GitHub 认定的主要整合分支，通常是 main；完成证据必须回到真实远端默认分支。" },
    { term: "Worktree（工作树）", meaning: "同一 Git common directory（共享仓库元数据）连接的一个可编辑目录；一个仓库可以同时有多个工作树。" },
    { term: "Upstream（上游跟踪分支）", meaning: "当前本地分支用来计算领先和落后的远端分支。没有 upstream 时不能直接判断可推送。" },
    { term: "Ahead / Behind（领先 / 落后）", meaning: "本地 HEAD 相对 upstream 独有和缺少的提交数；0/0 不包含未提交文件。" },
    { term: "Dirty worktree（脏工作树）", meaning: "存在 staged（已暂存）、unstaged（未暂存）、untracked（未跟踪）或 conflicted（冲突）文件的工作树。" },
    { term: "Admission（入场检查）", meaning: "在仓库身份、可见性、工作树或同步事实会改变决定时，按需取得结构化证据；不是每次 Git 操作的审批仪式。" },
    { term: "Provider（结构化事实提供器）", meaning: "按固定 schema（字段合同）读取现场 Owner 事实的入口；输出证据，不自动产生授权。" },
    { term: "Transport（Git 传输）", meaning: "fetch、push 等在本地与远端引用之间传输 Git 对象或引用的动作。" },
    { term: "Publication（内容发布）", meaning: "让候选内容进入公开或目标仓库的现实结果；它需要当前可见性、候选内容审查和授权。" },
    { term: "Read-back（回读）", meaning: "动作完成后从真实远端默认分支再次读取提交或内容，防止把本地成功、临时分支或工作树当成交付。" },
    { term: "Registry（登记表）", meaning: "记录仓库身份、精确治理例外或必要保留条件的结构化清单；命中必须按 repo、ref、path、HEAD 等精确条件判断。" },
    { term: "Generation（索引代际）", meaning: "一次完整、不可变的公开索引文档集合；写完并回读后才切换 current 指针。" },
    { term: "Projection（兼容投影）", meaning: "从当前 generation 复制到顶层供人阅读的 Markdown；它可检查 stale（过期），但不是动态决策权威。" },
    { term: "Freshness（新鲜度）", meaning: "证据是 live（现场）、mixed（部分现场）还是 cached（缓存）；字段明确返回，不靠调用者猜。" },
    { term: "Fail closed（失败关闭）", meaning: "身份、可见性、目标或证据不可靠时，只阻断依赖这些事实的写入和传输，同时允许继续只读诊断。" },
    { term: "Retention（必要保留）", meaning: "带 Owner、用途和退出条件的精确工作树保留项；路径或 HEAD 不再匹配时不能继续借它压掉警告。" },
    { term: "Retirement candidate（可退役候选）", meaning: "内容已进入默认分支且没有已知保护的分支或工作树；仍需确认没有活动依赖后才能删除。" },
    { term: "Commit-pinned snapshot（固定提交快照）", meaning: "干净、受限且固定在已知提交的审计工作树；它不同于普通无 upstream 或含独有工作的临时工作树。" }
  ],
  operatingFlow: [
    {
      "title": "核对本地与远端是否是同一仓库",
      "detail": "系统检查实际项目目录、远端仓库和默认分支；同名目录或旧索引不能单独确定目标。"
    },
    {
      "title": "检查全部相关状态",
      "detail": "AI 读取项目规则、本地修改、所有工作树、分支和必要时的远端事实。"
    },
    {
      "title": "处理精确内容",
      "detail": "只改和暂存本次文件；现有新个人仓库流程只创建空的 PRIVATE 远端，重大动作另核真实目标与所需保护。"
    },
    {
      "title": "从目标回读",
      "detail": "分别说明本地提交、正常推送、默认分支可达和实际发布状态；哪层缺证据就留下哪层未知。"
    }
  ],
  technicalOperatingFlow: [
    { title: "从普通请求确定真实目标", detail: "先回答这是现有仓库还是新仓库、个人项目还是工作项目、期望的远端可见性和默认分支；目录名字相似时不靠猜。" },
    { title: "先建立正确的本地起点", detail: "新个人仓库放 C:\\ExampleWorkspace\\Projects\\<name>，新工作仓库放 V:\\Work\\<name>；在真实目录建好预期 main 与首个提交，保持规范工作树干净，不为空目录预登记，也不把仓库或唯一副本放进 Z 盘。" },
    { title: "只创建精确的空 PRIVATE 远端", detail: "先确认本人账号下同名仓库确实不存在，再把精确本地分支和提交绑定到受保护创建动作；它只创建 private=true、auto_init=false 的空远端，不顺手带模板或任意参数。" },
    { title: "完成第一次默认分支收敛", detail: "创建回读成功后才配置 origin 并正常推送本地 main；随后现场确认仓库、可见性、真实默认分支、上游关系与目标提交可达性。默认分支不同就明确处理，不能靠猜。" },
    { title: "仓库真实存在后才进总账", detail: "远端与本地身份、首次默认分支收敛都确认后，正常完整刷新才发布公开代际、更新本机导航并推进已有有效基线。最终现场和基线应无差异；只有首次建账或基线损坏才走显式恢复，不重复迁移。" },
    { title: "现有项目先读规则和 Git 状态", detail: "先取得项目自己的业务语义与测试方式，再查看当前状态、远端和分支，保护已有未提交修改，不把别人的施工混进候选。" },
    { title: "有不确定性才做 Admission（入场检查）", detail: "只查 GitHub 可见性时，LiveMetadata 会联网读取现场元数据，但不会执行 git fetch；需要真实领先/落后才用 RefreshRefs 刷新远端引用，发布前再用 ForPublication。普通明确小改不机械打卡。" },
    { title: "检查全部工作树和分支", detail: "比较未提交修改、上游、领先/落后、默认分支可达性、独有提交、专门责任源和必要保留，不只看当前窗口。" },
    { title: "把传输、内容与授权分开", detail: "先判断网络与 Git 目标能否传输，再看候选内容是否适合当前可见性，最后确认本轮授权；三者不能互相推出。" },
    { title: "精确执行，再从远端回读", detail: "只修改和暂存点名文件；本地测试、提交、推送、默认分支可达、部署与用户结果分别验证。临时分支、本地 main 或一条命令成功都不能冒充远端交付。" }
  ],
  components: [
    { name: "索引与同步看板", responsibility: "让人快速看到仓库身份、聚合计数和值得复核的同步问题。", implementation: "由 Git/GitHub 事实生成 Markdown；PUBLIC/PRIVATE 名称与路径只有在能改变判断且实际值可公开时才展开，其他内容保留聚合。" },
    { name: "本机导航登记 v2", responsibility: "把仓库身份定位到已确认的本机 clone，同时保留路径变化和恢复线索。", implementation: "保存于 ignored 的 99_private；读取后仍必须回读目标 .git origin，cache 缺失、过期或冲突时显式失败。公开与否按具体值和当前用途判断。" },
    { name: "Owner 基线存储 v3", responsibility: "比较完整仓库身份集合与当前 GitHub 现场，发现并收敛新增、删除、可见性或默认分支漂移。", implementation: "identity与可空local root分存，原子保存current/previous、hash与回读。普通status零写；正常full refresh在公开generation和导航更新后自动推进已有有效基线，并保留非阻断过渡历史。" },
    { name: "Get-GitOwnerStatus", responsibility: "给跨 Owner 消费者一个紧凑、零写的 current/review_needed/blocked/unknown 结论。", implementation: "先核验总索引自身 .git identity；通过前不读 baseline、registry、GitHub 或任何本地 root。" },
    { name: "Get-ProjectCognitionSource", responsibility: "分页闭合地提供 GitHub Owner 仓库来源和有界远端提交比较。", implementation: "固定 v1 schema、repository node id、分页上限、clone origin 回读和最多 64 个比较文件；缺口显式返回。" },
    { name: "Get-ProjectAdmission", responsibility: "对一个精确仓库给出身份、visibility、worktree、branch、同步和 transport 证据。", implementation: "v1 schema 区分 metadata 与 refs 新鲜度；可用 TargetWorktree/TargetRef 限定顶层决定，同时保留全部 inventory。" },
    { name: "GitHubIndex.Core", responsibility: "统一 remote 规范化、NUL status 解析、dirty 汇总、ahead/behind、默认分支整合和 push guidance。", implementation: "默认分支完成证据只读取 refs/remotes/origin/<default>，不退回同名本地 branch。" },
    { name: "Git artifact governance registry", responsibility: "声明专门 Owner ref、冻结历史和精确必要保留工作树。", implementation: "schema 固定并在模块加载阶段失败关闭；普通未来 feature branch 不会因名称相似被隐藏。" },
    { name: "公开暴露策略与 Hook", responsibility: "拦住高置信敏感路径或新加入的凭据形态。", implementation: "PublicExposurePolicy.psd1 是路径用例单一来源；Hook 只用于总索引 bootstrap/repair，是 defense in depth（纵深防护）而非安全证明。" },
    { name: "原子 refresh 与 generation", responsibility: "把一次完整快照写成可校验代际，并在中断后保住上一个有效版本。", implementation: "先写同卷 .incoming、验证闭合集与 hash、发布兼容投影、回读，再切 current；只留 current+previous。" },
    { name: "一致性检查器", responsibility: "零业务写入地比较当前 generation、兼容投影和重新生成结果。", implementation: "临时输出进入系统 temp；隐藏入口只写 ignored 私有 receipt，不 stage、commit、push 或授权发布。" },
    { name: "Owner-local 合同与回归测试", responsibility: "固定 admission、worktree、publication、refresh、里程碑和重大动作的边界。", implementation: "合同只写稳定机制，动态路径和计数现场读取；测试覆盖 schema、失败关闭、原子切换和隐私边界。" }
  ],
  usageExamples: [
    {
      "moduleSlug": "protected-major-actions",
      "ask": "为这个新个人项目建一个只有我能看的代码仓库。",
      "effect": "先在正确的本地项目目录留下首个提交，再创建空的私人远端并正常推送；最后核对仓库仍是私有、主分支确实收到，失败时从真实停点继续。"
    },
    {
      "moduleSlug": "protected-major-actions",
      "ask": "把这个仓库改名，其他设置都别动。",
      "effect": "冻结当前仓库 ID、旧名称、可见性、默认分支和新名称；只执行改名这一项，完成后从新名称回读同一仓库 ID，并确认可见性和默认分支都没变。"
    },
    {
      "moduleSlug": "protected-major-actions",
      "ask": "删除这个仓库。",
      "effect": "先确认到底删哪一个、是否会失去唯一资料和这次是否获准；需要本人确认时先完成。结果不明先查实际仓库，不重复发可能已完成的删除。"
    },
    {
      "moduleSlug": "project-admission",
      "ask": "这个目录最后会推到哪里？",
      "effect": "对照这个目录真正连接的远端仓库和当前分支；名字相似但地址不一致时先停在定位，不往猜出来的地方写。"
    },
    {
      "moduleSlug": "worktree-sync",
      "ask": "这个分支已经推了，算完成吗？",
      "effect": "除了看它和自己上游是否同步，还检查目标提交能否从远端真实默认分支到达；没进入默认分支就仍是未完成行动项。"
    },
    {
      "moduleSlug": "worktree-sync",
      "ask": "这个仓库的另一个工作目录还要留吗？",
      "effect": "先看里面有没有未保存修改、只存在那里的提交或正在使用的任务；任何一项不清楚都保留，不直接删除。"
    },
    {
      "moduleSlug": "publication-gate",
      "ask": "公开仓库里什么能发？",
      "effect": "逐项看这次准备发布的内容；普通路径和技术事实按实际用途保留，可复用密码必须拦住。目标能连接也不等于内容适合公开或本轮获准推送。"
    },
    {
      "moduleSlug": "snapshot-recovery",
      "ask": "索引刷新中断了怎么恢复？",
      "effect": "先看当前是否仍是一份完整旧索引；新文件必须全部生成并核对后才采用，半成品绝不和旧版拼在一起。"
    },
    {
      "moduleSlug": "repository-ledger",
      "ask": "总索引现在还是最新的吗？有变化就正常完整刷新。",
      "effect": "先只查仓库登记和真实身份是否有差异；确有完整变化才生成整份新索引并回读，来源不完整时只报告缺口。"
    },
    {
      "moduleSlug": "repository-ledger",
      "ask": "这次发布是真正里程碑，给总账留一条记录。",
      "effect": "先确认远端确实收到目标提交且内容适合公开，再记录这一件真实交付；普通推送不自动变成里程碑。"
    },
    {
      "moduleSlug": "project-admission",
      "ask": "这个公开项目有没有另存的私人说明？先找到适用的规则，别扫我的其他资料。",
      "effect": "只按当前仓库登记查配套文件和链接，告诉我已映射、未登记、缺少映射或确有冲突；找到路径不等于已读正文，更不授权把私人配套文件提交到公开仓库。"
    }
  ],
  evidenceLayers: [
    { layer: "Local identity（本地身份）", proves: "当前目录的 origin、Git common directory、HEAD、branch 和 worktree inventory。", doesNotProve: "GitHub 端当前 visibility、默认分支或远端引用。" },
    { layer: "GitHub metadata（GitHub 元数据）", proves: "现场 repo identity、PUBLIC/PRIVATE/INTERNAL、默认分支和 URL。", doesNotProve: "本地 refs 已刷新、工作区干净或内容安全。" },
    { layer: "Remote refs（远端引用）", proves: "fetch 后 origin/* 与远端引用一致，可计算 ahead/behind 和默认分支可达。", doesNotProve: "未提交文件已进入 Git，或候选适合公开。" },
    { layer: "Candidate review（候选审查）", proves: "实际 commits、paths 和新增内容符合当前项目与公开边界。", doesNotProve: "用户已授权外部写入，或 push 已成功。" },
    { layer: "Transport receipt（传输回执）", proves: "Git push/fetch 命令对明确远端执行成功。", doesNotProve: "远端默认分支已经包含目标 commit，网页或部署已经更新。" },
    { layer: "Remote default read-back（远端默认分支回读）", proves: "目标 commit 已从实际 GitHub 默认分支可达。", doesNotProve: "项目构建、Pages 部署或用户可见结果已经验收。" },
    { layer: "Generation integrity（代际完整性）", proves: "manifest、文档闭集、hash、bytes、projection 和 current pointer 属于同一快照。", doesNotProve: "快照仍是当前动态事实，或它拥有 decision authority。" },
    { layer: "Owner baseline comparison（Owner 基线比较）", proves: "完整身份集合相对 current/previous 基线是否稳定、待复核或无效。", doesNotProve: "每个仓库的 worktree、dirty、branch 或发布状态。" }
  ],
  evolution: [
    {
      "date": "2026-07",
      "title": "从凭目录名认仓库，变成查真实身份",
      "commit": "",
      "result": "把仓库、远端、公开性和本地位置对应起来；同名目录、多个分支和工作树不再靠记忆判断。",
      "evidence": [
        {
          "date": "2026-07-04",
          "note": "首次形成公开索引与可重建刷新入口。",
          "commit": "4dadd6e / e8fba18"
        },
        {
          "date": "2026-07-05",
          "note": "零写一致性检查区分生成结果和已发布状态。",
          "commit": "242b06e / e2843d9"
        }
      ]
    },
    {
      "date": "2026-07–08",
      "title": "发布是否完成，要看目标而不是一句提示",
      "commit": "",
      "result": "分开网络传输、公开内容与本次授权，核对所有相关工作树和默认分支；索引生成失败保留上一份完整结果。",
      "evidence": [
        {
          "date": "2026-07-09",
          "note": "入场检查开始覆盖相关工作树。",
          "commit": "08c49ea / 5fa3171 / c7f44ee"
        },
        {
          "date": "2026-07-10",
          "note": "入场、同步、发布和里程碑的责任收敛。",
          "commit": "3e26f26 / 6008fc1"
        },
        {
          "date": "2026-07-25–2026-07-26",
          "note": "公开候选检查与有界远端读取，不把瞬时失败猜成身份冲突。",
          "commit": "a80d483 / d63b772 / 842b564"
        },
        {
          "date": "2026-08-01",
          "note": "零写状态与仓库身份判断独立。",
          "commit": "ef88f77 / 0fe5595"
        },
        {
          "date": "2026-08-16",
          "note": "不可变代际和当前/上一版指针使半成品不会替换完整索引。",
          "commit": "b076b52"
        }
      ]
    },
    {
      "date": "2026-08–09",
      "title": "范围缩到这次真正要操作的对象",
      "commit": "",
      "result": "支持准确工作树与分支检查，保留未同步提交和恢复依据；无关状态变化不会制造整仓重复工作。",
      "evidence": [
        {
          "date": "2026-08-21–2026-08-22",
          "note": "支持精确目标工作树和分支。",
          "commit": "4283c05 / d00220d / b9a8cd6"
        },
        {
          "date": "2026-08-23",
          "note": "完整责任源基线与私有本地位置分开。",
          "commit": "6bfa180"
        },
        {
          "date": "2026-08-25–2026-08-28",
          "note": "陈旧导航不替代真实Git身份。",
          "commit": "8749025 / b454cd9"
        },
        {
          "date": "2026-08-29—08-30",
          "note": "公开内容判断消费活动全局分级，不按路径或文件类型自行升级。",
          "commit": "6afc858–84eeaca"
        },
        {
          "date": "2026-08-30—08-31",
          "note": "当时的仓库覆盖快照，只作历史证据，不代表今天的仓库数量。",
          "commit": "e01433e–806b668"
        },
        {
          "date": "2026-09-01",
          "note": "另一份有日期的基线增量；今天的数量由当前来源回读决定。",
          "commit": "281344b"
        }
      ]
    },
    {
      "date": "2026-09-16–09-19",
      "title": "公开仓库旁的私有说明也能找到",
      "commit": "cfb0a64",
      "result": "项目入场按登记找到私有配套，不把链接背后的修改漏在收尾之外；读取失败与确实读到错误身份分开，恢复备份分支也不冒充功能分支交付。"
    }
  ],
  operationalEntrypoints: [
    { name: "单仓库现场元数据", command: "E:\\GitHub总索引\\tools\\Get-ProjectAdmission.ps1 -Repo <owner/name> -LiveMetadata -Json", purpose: "联网读取 GitHub visibility 与默认分支，但不执行 git fetch，也不刷新远端跟踪引用。" },
    { name: "发布前双现场证据", command: "E:\\GitHub总索引\\tools\\Get-ProjectAdmission.ps1 -Repo <owner/name> -ForPublication -Json", purpose: "同时要求 GitHub metadata 与 remote refs 新鲜；仍不授予发布权限。" },
    { name: "精确工作树判断", command: "E:\\GitHub总索引\\tools\\Get-ProjectAdmission.ps1 -Repo <owner/name> -TargetWorktree <path> -TargetRef <ref> -Json", purpose: "只让目标工作树参与 transport 结论，同时保留全部 evidence。" },
    { name: "Git Owner 紧凑状态", command: "E:\\GitHub总索引\\tools\\Get-GitOwnerStatus.ps1 -Json", purpose: "零写比较完整身份基线、现场 GitHub 和治理 registry。" },
    { name: "分页仓库来源", command: "E:\\GitHub总索引\\tools\\Get-ProjectCognitionSource.ps1 -Json", purpose: "返回闭合分页、稳定 node id、clone 关联和可选有界远端比较。" },
    { name: "刷新预览", command: "E:\\GitHub总索引\\tools\\Update-GitHubIndex.ps1 -SkipFetch -NoWrite", purpose: "重建候选文档到临时位置，不改 tracked 投影。" },
    { name: "正常完整刷新", command: "E:\\GitHub总索引\\tools\\Refresh-GitHubLocalIndex.ps1 -Json", purpose: "先原子发布公开generation并更新导航，再自动推进已有有效v3基线和回读；不commit/push，缺失基线须显式bootstrap。" },
    { name: "一致性诊断", command: "E:\\GitHub总索引\\tools\\Test-GitHubLocalIndexConsistency.ps1 -SkipFetch", purpose: "比较 current generation、兼容投影与现场重建结果。" },
    { name: "Admission 回归", command: "E:\\GitHub总索引\\tests\\Test-ProjectAdmission.ps1", purpose: "验证 schema、worktree、sync、visibility、target、retention 和公开路径语义。" },
    { name: "Owner Provider 回归", command: "E:\\GitHub总索引\\tests\\Test-GitOwnerStatus.ps1", purpose: "验证 identity gate、零写、完整基线、registry、history 和稳定失败代码。" },
    { name: "公开发布唯一矩阵", command: "E:\\GitHub总索引\\05_规则与模板\\推送放行与否决规则.md", purpose: "唯一维护 transport、publication 与 authorization 的放行/阻断关系。" }
  ],
  "kicker": "查清仓库与发布状态，避免改错地方",
  "readerBoundary": "索引和入场检查提供事实，不代替发布授权。普通未提交修改不等于有人正在施工，当前分支推送成功也不等于默认分支已交付。",
};

export const githubIndexModules = [
  {
    slug: "repository-ledger",
    usageEntry: "在已接入 GitHub 总索引的 AI 对话中说出项目名，要求确认“这是哪个仓库、谁负责”。",
    usageInputs: ["项目名或本地路径", "预期的远端和可见性"],
    productFlow: [
      { title: "定位唯一仓库", detail: "AI 从总账找到本地路径、远端身份和默认分支，不靠相似目录名猜。" },
      { title: "核对责任和现场", detail: "比较登记与真实 Git/GitHub 状态，并分清项目业务负责人。" },
      { title: "交回导航结论", detail: "给出可继续使用的仓库身份；不一致或远端不可见时标出具体冲突，不把旧索引说成实时事实。" },
    ],
    shortTitle: "仓库总账",
    title: "仓库身份总账与 Owner（责任源）状态",
    searchAliases: ["总索引现在还是最新的吗", "我到底有多少个GitHub仓库", "新增仓库为什么还是0 delta", "哪些仓库只有远端没有本地副本", "仓库改名后怎样进入总账", "记录一次发布里程碑", "为什么普通push不写里程碑", "里程碑只保留50条"],
    searchProjection: {
      intents: ["核对完整仓库总数和公开私有分布", "判断新增改名删除是否已经进入 Owner 基线", "区分已验证本地副本与 remote-only", "理解已接受过渡为何仍保留历史提醒", "为真实发布里程碑写一条公开安全记录", "读取有界里程碑窗口"],
      entities: ["45个仓库", "24 PUBLIC / 21 PRIVATE", "45个本地副本", "0 个 remote-only", "Owner baseline v3", "delta / issue", "milestone_records", "Add-PushRecord changed", "50 条上限"],
      relations: ["GitHub 全量 inventory 与 current baseline 比较", "本地路径只有 origin 回读匹配才成为 clone occurrence", "previous→current 变化进入 history 后不再算当前 delta", "公开 generation 与 live Owner 状态分层", "外层 closeout 决定是否构成里程碑", "pure-file helper 稳定键去重", "Owner Provider 只读返回当前保留窗口"],
      failureRecovery: ["GitHub 身份源不可用时保持 Unknown", "baseline 与现场不同先进入 review_needed", "导航 cache 冲突时回读目标 .git 而不猜", "不安全理由或文件锁失败保持里程碑文件不变", "历史窗口不完整时只报告 bootstrap gap 和 retained_window_only"]
    },
    teaser: "把仓库身份、公开属性和本地副本放进同一张账；当前45个，零写查询只报告变化，完整刷新才推进基线。",
    status: "9月22日身份与基线均45；24公开/21私有，45本地/0仅远端；delta=0、issue=0，关注记录与当前问题分开",
    statusTone: "mixed",
    value: "把散落在不同磁盘、公开与私有仓库中的身份事实收成一个可审计总账；公开页面按事实是否有用和实际值风险决定展示明细或聚合，不因 PRIVATE 标签整类隐藏。",
    why: "公开索引只展示适合公开的仓库信息，也可能落后于真实远端。完整登记和当前仓库状态分开查，才能知道这次到底对齐了多少、哪些只是旧提示。",
    example: "我问：“现在项目仓库都对上了吗？先检查，别重复刷新。”系统比较当前登记、本地副本与远端；若一致就只说一致，发现真实变化才提刷新。",
    result: "得到仓库总数、本地和远端分别有多少、哪些仍需复查；这一轮登记核对一致，也不等于每个项目本身都能运行。",
    readerStates: {
      "pass": "仓库身份、本地副本和登记一致时，只说总账当前对齐。",
      "problem": "发现差异时指出具体仓库和需要复查的内容，不顺手改登记。",
      "unavailable": "本地或 GitHub 暂时不可读时说明缺哪处，不从目录名或旧网页猜现状。"
    },
    decisionImpact: [
      "identity baseline 与现场一致且无 issue 时，仓库总账可视为 current。",
      "普通零写status发现新增、删除、visibility或默认分支差异时返回review_needed，不自行改基线；正常完整refresh会在同一命令内自动推进已有有效v3基线并回读。",
      "-MigrateBaseline只保留显式首次bootstrap/repair用途；有效基线的普通增量不再要求额外迁移。缺失previous的历史不能被伪造补齐。",
      "总索引自身 origin identity 不符时先 blocked，且不读取 baseline、registry、GitHub 或本地 root。",
      "GitHub CLI 或远端元数据执行失败属于 execution error，不伪造 domain conclusion（领域结论）。",
      "普通 commit/push 不写里程碑；只有真实、已确认且有公开安全理由的发布节点才显式记录。helper 返回 changed 只表示记录文件变化，不代表 Git commit/push 已完成。",
      "PUBLIC 页面按决策价值选择仓库明细或聚合计数；PUBLIC/PRIVATE 都按具体值判断，只省略经实际审查需要保留的 L3+ 具体值、可复用凭据和不影响判断的噪声。"
    ],
    problem: "人类需要可读总账，机器需要结构化完整身份，而页面不应为了完整性把所有动态路径和低价值明细全部铺开。若把公开 Markdown 当完整权威，新仓库会被漏掉；若把本机目录当仓库身份，旧 clone、重命名和 origin 错配会制造假事实。",
    implementation: [
      "GitHub 全量 inventory 由现场 API 分页闭合；每项保留稳定 node id、visibility、默认分支 OID 和公开安全元数据。",
      "ignored 私有导航 v2 保存 repo 到本机 clone 的定位，但只有 `.git` origin 回读一致才建立 clone occurrence。",
      "owner-baseline-store.v3 把完整 identity snapshot 与 nullable local-root snapshot 分开；current、previous、hash 和 receipt 原子读写。",
      "Refresh-GitHubLocalIndex.ps1先验证既有v3基线是否为missing或current；invalid在公开generation发布前拒绝。正常full refresh原子发布generation并更新private clone navigation后，调用Invoke-RefreshGitOwnerBaselineAdvance，使用同一份fresh owner inventory做前后比较。",
      "零delta返回owner_baseline.status=current；完整有效的真实delta触发原子advance，必须execution_status=completed、domain_status=current、history_gap=false，再回读delta=0、issue=0才返回advanced。基线missing只返回skipped/owner_baseline_missing_requires_explicit_bootstrap，不静默建立首次历史。",
      "Get-GitOwnerStatus.ps1 只比较稳定 Owner 事实，排除工作树 dirty、ahead/behind、观察时间、索引 HEAD 和任务状态等高频噪声。",
      "governance registry 只输出规范化有效性和 fingerprint，不把内部条目内容放进 compact status。",
      "Add-PushRecord.ps1 是 pure-file（纯文件）且幂等的窄 helper：用稳定键去重、拒绝 secret-shaped reason，只更新目标记录并返回 changed，不 stage、commit、pull、rebase 或 push。",
      "Get-GitOwnerStatus 的 milestone_records 只读输出最多 50 条现存公开安全记录；空表是合法 current，bootstrap_gap 与 retained_window_only 永久保留。"
    ],
    flow: [
      "核验 GitHub 总索引仓库自身 origin 与预期 identity",
      "读取并验证 current/previous Owner baseline 和治理 registry",
      "分页读取 GitHub 全量 identity，必要时关联 origin 已验证的 clone",
      "规范化并比较 baseline 与 observed fact set",
      "返回 domain_status、delta/issue 计数、history 和 fingerprint",
      "若请求正常完整刷新且已有有效v3基线，先发布公开generation和导航，再自动advance/read-back；只有缺失或修复才显式使用-MigrateBaseline",
      "若外层 closeout 确认本次是真实里程碑，显式传入 repo/branch/commit/reason 调用 Add-PushRecord；读取结果时只消费 Owner Provider 的有界 milestone_records"
    ],
    concepts: [
      { term: "Owner baseline（责任源基线）", explanation: "完整仓库 identity 的受管 current/previous 快照；不是 PUBLIC 子集，也不是一次 live 自比。" },
      { term: "domain_status（领域状态）", explanation: "事实是 current、review_needed、blocked 还是 unknown；与 Provider 是否成功执行分开。" },
      { term: "history_gap（历史缺口）", explanation: "第一次迁移没有可信 previous 全量基线；即使 current 内容有效，也不能伪装成连续历史。" },
      { term: "clone occurrence（clone 出现记录）", explanation: "私有导航给出候选路径后，实际 `.git` origin 与 repo identity 一致的本机副本关联。" },
      { term: "semantic fingerprint（语义指纹）", explanation: "对稳定事实规范化后计算的 SHA-256；字段顺序、观察时间和工作树噪声不会改变它。" },
      { term: "Milestone record（里程碑记录）", explanation: "外层已确认的少量公开安全 Git 事实节点；稳定键重复不追加，最多读取当前50条，不等于完整 Git 历史。" }
    ],
    boundaries: [
      "compact Owner status 不返回私有 local root、branch、worktree、dirty 或 task 状态",
      "不扫描未声明的磁盘根；新 root 由显式 refresh 发现",
      "公开 Markdown 是导航和投影，不是完整 owner baseline",
      "普通status保持zero_write=true、fetch_performed=false；full refresh是独立写操作，会自动收敛已有有效基线，-MigrateBaseline仅为显式bootstrap/repair兼容入口",
      "里程碑记录是有界补充来源，不是完整 Git 历史或每次 push 的事件流"
    ],
    failures: [
      { condition: "总索引自身 origin 缺失或不匹配", response: "返回 completed/blocked 与有界 issue，阻止所有不可信下游读取。" },
      { condition: "v3 baseline 缺失、无效或第一次 history gap", response: "返回 unknown；不回退到 PUBLIC Markdown 或伪造 previous。" },
      { condition: "现场身份集合与基线不同", response: "零写status返回review_needed和delta；用户发起正常完整刷新时，事实完整且已有有效基线就自动推进并回读，不再要求另跑迁移。" },
      { condition: "完整刷新时基线缺失、无效或推进回读失败", response: "缺失时baseline推进标skipped并要求显式bootstrap；无效时在公开发布前停止。若公开generation已成功而随后基线推进失败，分别保留实际状态、报告未收口阶段，不谎称两层整体回滚。" },
      { condition: "registry schema、重复 ref 或 retention 条目无效", response: "Owner current 失败关闭，只公开稳定问题代码。" },
      { condition: "GitHub CLI 不可用、非零退出或 JSON 无效", response: "返回 execution_status=error、domain_status=unknown，供调用者决定重试。" },
      { condition: "里程碑 reason 像秘密、稳定键重复、文件锁或写入失败", response: "不安全或失败时保持文件不变；重复项返回 changed=false。Git stage/commit/push 仍由外层处理。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\tools\\Get-GitOwnerStatus.ps1", role: "零写 compact Owner Provider" },
      { path: "E:\\GitHub总索引\\tools\\Refresh-GitHubLocalIndex.ps1", role: "正常完整刷新中的有效基线自动advance与前后回读；仅缺失/修复走显式迁移" },
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.refresh-consistency.md", role: "status零写、full refresh自动基线收敛与bootstrap/repair边界" },
      { path: "E:\\GitHub总索引\\tools\\Get-ProjectCognitionSource.ps1", role: "分页闭合的 GitHub 仓库来源与有界 compare" },
      { path: "E:\\GitHub总索引\\tools\\GitHubIndex.PrivateNavigation.psm1", role: "私有导航 v2 与 Owner baseline store v3" },
      { path: "E:\\GitHub总索引\\config\\git-artifact-governance.json", role: "专门 Owner、冻结历史和必要保留的 schema 来源；页面不展开条目" },
      { path: "E:\\GitHub总索引\\00_总览\\current-generation.json", role: "当前公开 generation 的兼容指针" },
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.milestone-record.md", role: "真实里程碑触发、pure-file写入、50条Provider输出与历史缺口合同" },
      { path: "E:\\GitHub总索引\\tools\\Add-PushRecord.ps1", role: "稳定键幂等、拒绝秘密形理由且不执行Git事务的记录helper" }
    ],
    verification: [
      "2026-08-29 的 Test-GitOwnerStatus.ps1 历史回归通过：identity gate、zero write、全量 PUBLIC/PRIVATE 基线、history、registry、远端失败和无路径泄露。",
      "2026-08-29 的 Test-ProjectCognitionSource.ps1 历史回归通过：分页闭合、稳定 node id、origin 验证 clone、compare 上限、partial gaps 和无凭据输出。",
      "2026-09-08T08:08:28.3009473Z 直接运行 Get-GitOwnerStatus：completed/current、zero_write=true、fetch_performed=false、baseline=48、observed=48、delta=0、issue=0；历史保留一次已接受过渡提醒。",
      "2026-09-08T08:08:24Z 的 ProjectCognitionSource 为 complete，分页闭合：48个仓库，25 PUBLIC/23 PRIVATE、44个本地副本、4个仅远端；两种覆盖均完整。归档仍是仓库身份，不能因其退出网站展示就从GitHub实际总数中删除。",
      "当前公开 pointer 明确声明 authoritative=false 与 decision_authority=false，避免投影冒充动态事实。",
      "2026-09-02只读核对当前源码：正常完整刷新按generation/navigation→Invoke-RefreshGitOwnerBaselineAdvance排序；Run-UnitTests.ps1已有自动推进、无效基线前置拒绝和调用顺序断言。本次未执行有写入的完整refresh，也未把源码检查冒充新的基线推进回执。",
      "Test-PushRecord.ps1 验证 pure-file、幂等、并发去重、不安全理由拒绝和 no Git transaction；Test-GitOwnerStatus.ps1 验证空表、稳定摘要、50条上界与公开安全失败关闭。"
    ],
    relation: "它回答整个仓库集合是否可信和是否需要复核；单仓库 Admission 再回答某个精确目录、工作树和分支现在能否安全继续。",
    readerStatus: "9月22日核对了45个仓库，全部有本地副本，身份登记没有差异；这不证明每个分支已同步或每个项目能运行。"
  },
  {
    slug: "project-admission",
    usageEntry: "在 AI 项目对话中点名一个仓库，要求“先检查能否在这里改或发布”；需要最新远端引用时再明确提出。",
    usageInputs: ["目标仓库或工作树", "要改动或发布的分支", "是否需要刷新远端引用"],
    productFlow: [
      {
        "title": "核对正在使用的工作目录",
        "detail": "AI 检查指定仓库这份目录的修改、关联分支和目标远端，避免把其他目录的状态混进来。"
      },
      {
        "title": "做入场检查",
        "detail": "读取未提交改动、上游和已知远端；只有需要真实领先落后时才刷新引用。"
      },
      {
        "title": "说明可做范围",
        "detail": "交回当前阻碍和下一步；只是只读元数据的结果不能证明远端已经同步。"
      }
    ],
    shortTitle: "项目入场",
    title: "开工前认清项目和最终同步目标",
    searchAliases: ["这个目录推到哪里", "这个目录会推到哪里", "这个项目是公开还是私有", "当前默认分支是什么", "只检查这个工作树", "新仓库远端还不存在怎么检查"],
    searchProjection: {
      intents: ["确认一个目录对应哪个 GitHub 仓库", "读取当前可见性与真实默认分支", "判断精确 worktree/ref 是否适合继续", "区分缓存现场元数据和现场远端引用"],
      entities: ["remote.origin.url", "Git common directory", "PUBLIC / PRIVATE / INTERNAL", "default branch", "TargetWorktree", "ForPublication"],
      relations: ["目录经 .git origin 回读绑定 repo identity", "LiveMetadata 联网读取 GitHub 可见性但不执行 git fetch", "RefreshRefs 更新 origin refs", "ForPublication 同时要求 metadata 与 refs 现场"],
      failureRecovery: ["identity 多义时只读定位并 block", "live metadata 失败时不拿缓存发布", "target 不存在时不退回任意 worktree", "远端尚不存在的新仓库转入受保护 create-repository 路径"]
    },
    teaser: "当路径、远端、公开属性或同步状态会改变做法时，先给这个项目做一次精确现场体检。",
    status: "项目入场事实入口可用；实时元数据、远端引用和精确目标已有回归",
    statusTone: "pass",
    value: "改文件或推送之前，先确认手上这个目录就是要改的那个项目、最后会同步到 GitHub 上的哪个仓库、现在能不能安全开始；能继续、要留意还是必须停，都说清原因。",
    why: "目录名、旧文档和缓存路径都可能过期；多工作树仓库里，另一个临时目录的未提交修改或无上游状态，也可能被误算到当前目标。这个入口既核实真实仓库身份，也能只判断点名的工作树，同时把其他工作树作为证据保留下来。",
    example: "比如我问：“GitHub 总索引这个项目，最后会同步到 GitHub 上的哪个仓库？”系统会当场对照这个目录在本机 Git 里登记的远端和 GitHub 上的真实仓库，告诉我它是不是公开的 wlyaaaaa/github-local-index、默认分支是不是 main，以及本地和 GitHub 上的内容是否一致。目录名字对得上、远端却对不上时，它只帮我查清是哪一个，不会接着往里写。",
    result: "得到这次要改的真实仓库和远端、正在使用的目录是否有别人修改、分支是否落后，以及能否安全开始。它只帮我认准目标，不自动给出提交或发布许可。",
    readerStates: {
      "pass": "项目目录和远端身份都确认后，说明这次没有仓库层阻碍；实际修改仍按本轮授权。",
      "problem": "有并发修改、分支落后或目标不对时指出应先处理的文件与分支。",
      "unavailable": "远端暂时读不到时可继续安全的本地工作，推送和发布结论须等真实远端证据。"
    },
    decisionImpact: [
      "普通已知仓库的可逆小改可只用 git status；Admission 不是固定打卡。",
      "准备创建但远端还不存在时，不拿要求远端已存在的普通 Admission 伪造 identity；先走受保护的空 PRIVATE 创建，再回来做 live Admission。",
      "只需要 GitHub 可见性时用 LiveMetadata：它会联网读取 GitHub 现场元数据，但不会执行 git fetch，也不会刷新远端跟踪引用。",
      "需要真实 ahead/behind 时用 RefreshRefs；准备发布判断时用 ForPublication 同时要求两类 live 证据。",
      "TargetWorktree/TargetRef 只改变顶层 transport 判断，其他工作树仍保留在 evidence 中。",
      "decision=block 关闭依赖不足证据的写入和直接 transport，但不关闭只读诊断。",
      "Git命令失败、超时或无法完整读回时是证据未知，不是自动证明remote或身份冲突。普通dirty只说明未提交内容，不能代替Execution Owner的活动施工登记。",
    ],
    problem: "单仓库判断同时依赖本地 `.git`、GitHub metadata 和 remote-tracking refs。把它们混成一个 `fetch=true` 黑盒会让调用者不知道什么是现场、什么是缓存；只聚合所有工作树又会让无关临时目录阻断精确目标。",
    implementation: [
      "入口先规范化 owner/name；显式 RepoPath 或 TargetWorktree 可作为定位提示，但最终必须回读 remote.origin.url 与 git-common-dir。",
      "无显式路径时可读取 ignored 私有导航 cache；cache 候选 identity 不符时丢弃，并返回 remote_mismatch 或 bootstrap_required。",
      "visibility 只接受 PUBLIC、PRIVATE、INTERNAL；非法值或 unknown 都进入 blocking reasons。",
      "LiveMetadata 调用 GitHub metadata 且 never fetch；RefreshRefs 才执行 `git fetch --prune origin`；ForPublication 同时要求两者成功。",
      "顶层 evidence_source、freshness 与 live_checked 明示 local_git、github_metadata、remote_refs 的来源，异常记录只保留类别和 exit code。",
      "New-ProjectAdmissionRecord 让正常和异常路径保持同一 schema，不因 internal_error 丢字段。",
      "Get-ProjectPrivateCompanion.ps1按已确认repo与RepoPath读取现有私有配套登记，区分mapped、unregistered、registered_unmapped和conflict；只返回匹配路径/链接/恢复关系元数据，不扫描其他项目、不读正文、不创建文件或网络请求。进入项目或公开前按需读取已找到的最近规则，私有配套仍由原Owner管理。",
    ],
    flow: [
      "规范化预期 repo identity 和可选 target",
      "解析候选路径并回读 `.git` origin/common-dir",
      "枚举全部 worktree 并读取 branch、HEAD、upstream、dirty 和 sync",
      "按调用模式读取 live GitHub metadata 和/或刷新 refs",
      "计算默认分支整合、branch inventory 与治理 registry 命中",
      "限定 decision worktree，生成 reasons、decision 和 push guidance",
      "调用者结合项目规则、候选内容和授权决定下一步"
    ],
    concepts: [
      { term: "evidence_source（证据来源）", explanation: "分别标出 local Git、GitHub metadata 和 remote refs 是 live、cached 还是 unavailable。" },
      { term: "freshness（综合新鲜度）", explanation: "三类来源全 live 才是 live；只现场读取一部分为 mixed；都未刷新为 cached。" },
      { term: "decision（入场结论）", explanation: "proceed、warn 或 block，描述事实充分程度和本地风险，不等于授权。" },
      { term: "push_decision（传输建议）", explanation: "根据 dirty、behind、diverged、upstream 和 remote mode 给出 transport readiness。" },
      { term: "target scope（目标范围）", explanation: "精确到一个 worktree、branch ref 或 40 位 commit；目标冲突或多义时失败关闭。" }
    ],
    boundaries: [
      "V1 不输出 publication_decision，也不扫描实际候选内容",
      "push_decision=proceed 不授予 edit、commit、push 或公开发布权限",
      "不靠项目名称硬编码治理例外；只读精确 artifact/retention registry",
      "无 target 时保留全 worktree 聚合兼容语义",
      "异常输出不回显外部命令 stderr 或秘密值，只保留稳定错误类别"
    ],
    failures: [
      { condition: "repo、路径或 origin identity 无法唯一确定", response: "decision=block；读取 `.git`、remote 和 Owner 证据继续定位。" },
      { condition: "LiveMetadata 或 RefreshRefs 失败", response: "加入 live_evidence_unavailable，ForPublication 保持 block，不把缓存冒充现场。" },
      { condition: "target worktree/ref 不存在、冲突或不可用", response: "返回精确 target reason，不退回任意工作树。" },
      { condition: "PUBLIC 工作树命中敏感路径", response: "block 并给出 resolve_public_exposure；pure delete 和安全 rename 按实际目标判断。" },
      { condition: "任一可达 worktree 检查失败", response: "worktree_inspection_error 失败关闭；其他只读诊断仍可继续。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\tools\\Get-ProjectAdmission.ps1", role: "CLI、模式参数、私有导航与稳定异常输出" },
      { path: "E:\\GitHub总索引\\tools\\GitHubIndex.Core.psm1", role: "Admission record、worktree、branch、target 与 push guidance 核心" },
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.project-admission.md", role: "v1 schema、新鲜度、target 与失败语义" },
      { path: "E:\\GitHub总索引\\tests\\Test-ProjectAdmission.ps1", role: "真实 Git fixture 和失败关闭回归" },
      {
        "path": "E:\\GitHub总索引\\docs\\private-companion-discovery.md",
        "role": "精确配套发现、读失败与实际身份冲突分层；Get-ProjectPrivateCompanion.ps1为现行入口"
      },
    ],
    verification: [
      "2026-08-29 完整运行 Test-ProjectAdmission.ps1，exit 0，并以 `All project admission tests passed.` 收口；这是历史源码回归，不冒充本次现场。",
      "2026-08-31 对 github-local-index 直接运行 ForPublication：schema v1、freshness=live、live_checked=true、PUBLIC/main、HEAD=origin/main=806b668…、clean、0/0、decision=proceed。",
      "测试覆盖正常/异常记录同 shape、visibility 闭集、LiveMetadata never fetch、RefreshRefs、ForPublication 和兼容 Fetch。",
      "真实 fixture 覆盖 primary、linked、detached、prunable、no-upstream、ahead、behind、diverged 和 inspection failure。",
      "target fixture 验证无关工作树不会污染顶层判断，但仍完整出现在 worktrees evidence。"
    ],
    relation: "它是总账落到单个项目的现场入口；Worktree Sync 解释它怎样判断分支完成，Publication Gate 再解释为什么 transport 仍不等于公开。",
    readerStatus: "已有核对仓库、目录、远端与分支的检查入口；实时信息读取失败会保留未知，检查通过本身不授予发布权限。"
  },
  {
    slug: "worktree-sync",
    usageEntry: "在 AI 项目对话中说明哪个分支或工作树想收口，要求检查默认分支是否真正收到修改。",
    usageInputs: ["仓库和目标提交或分支", "保留中的其他工作树"],
    productFlow: [
      {
        "title": "找全同仓库的工作目录",
        "detail": "AI 查看每份工作目录的未保存修改、关联远端分支和只存在本地的提交。"
      },
      {
        "title": "比较默认分支",
        "detail": "判断目标提交是否进入真实远端默认分支，识别仍需整合或有唯一内容的分支。"
      },
      {
        "title": "决定后续动作",
        "detail": "给出可保留、待整合或待复查项；删除候选仍需确认没有活动使用，不因当前目录干净就清理其他工作树。"
      }
    ],
    shortTitle: "工作树同步",
    title: "Worktree（工作树）、分支同步与默认分支收敛",
    searchAliases: ["分支推了算完成吗", "工作树能删吗", "feature分支0/0为什么还没完成", "另一个工作树有修改怎么办", "提交有没有进入远端main"],
    searchProjection: {
      intents: ["判断已推送分支是否真正交付", "确认一个 worktree 能否安全删除", "找出未提交或独有内容", "检查目标提交是否进入远端默认分支"],
      entities: ["worktree", "upstream", "ahead / behind", "origin/default", "integration_state", "retirement candidate"],
      relations: ["每个 worktree 分别读取 dirty 与 HEAD", "分支 0/0 只证明自身 upstream 同步", "远端默认分支可达才证明 Git 交付", "已整合且无保护只成为退役候选"],
      failureRecovery: ["远端默认 ref 不可读时保持 Unknown", "dirty 或独有提交时保留 worktree", "diverged 时 reconcile 后重查", "删除前无法证明无活动依赖就 BLOCK"]
    },
    teaser: "提交真正进入远端默认分支才叫交付；没查清是否有独有内容，就绝不删工作树。",
    status: "工作树与远端默认分支收敛检查可用",
    statusTone: "pass",
    value: "防止“当前分支已 push（推送）”掩盖另一个工作树的未提交修改、独有提交或没有进入 main（默认主分支）的 feature（功能分支）历史。",
    why: "同一仓库可能在多个文件夹里同时有人工作；只看眼前文件夹干净，会漏掉其他目录没保存的修改和只存在那里的提交。",
    example: "比如我问“这个功能分支已经推了，算完成吗？”它即使和自己的远端分支完全同步，目标提交也可能还没进入 origin/main。系统会直说“默认分支还缺这些提交”，而不会因为功能分支自己推成功了就冒充交付完成。",
    result: "得到每个工作目录仍有什么未提交修改、哪些分支已进入远端主分支、哪些目录有唯一内容要保留。清理只是候选，系统不会自动删。",
    readerStates: {
      "pass": "所有相关目录和远端主分支都查清时，说明哪些工作已合并、哪些仍在使用。",
      "problem": "某处还有未保存修改、独有提交或未进入主分支时保留它，不宣布整仓已交付。",
      "unavailable": "目录或远端暂时读不到时不猜同步状态，更不删除可能是唯一副本的文件。"
    },
    decisionImpact: [
      "behind 或 diverged 时先 update/reconcile 并复查，不能直接 push。",
      "detached HEAD（游离提交）没有一个可以设置 upstream（上游）的当前分支；此时明确返回 choose_branch_or_refspec，先选择分支或显式 refspec（推送目标映射），不误导用户设置不存在的上游。",
      "dirty 时只允许显式限定候选，不能 `git add .` 吞入其他任务。",
      "分支对自身 upstream 同步但缺于远端默认分支时，仍需 integrate default branch。",
      "已被默认分支吸收且无保护的 clean 残留只成为 retirement candidate，不自动删除。",
      "unknown 只作删除前瞬时保护；无法查清 owner、独有内容和依赖时 closeout 必须 BLOCK。",
      "已登记的副机安全备份分支与制品按其恢复用途核对，不强迫当普通feature并回main；身份、分支用途和实际恢复完整性各自有来源。",
    ],
    problem: "Git 的“同步”至少包含工作文件、当前 upstream 和默认分支整合三层。任何一层被省略，都会把未提交、只推到 feature、patch-equivalent 或残留 worktree 混成一个模糊的“已同步”。",
    implementation: [
      "`git worktree list --porcelain` 枚举全部工作树；每个存在路径单独回读 HEAD、branch、upstream、ahead/behind 和 NUL-delimited status。",
      "dirty summary 分开计 staged、unstaged、untracked 和 conflicted，文件名含中文、空格或换行也不误解析。",
      "local_root 优先取 git rev-parse --show-toplevel 的真实根目录，精确 TargetWorktree 保持调用目标；从子目录进入不会把子目录误登记为根。失败 errors 保留 category/exit_code，并可附最多3行、512字符的诊断；含疑似凭据或控制字符的正文省略，但不吞掉原错误和阻断。",
      "fetch_attempts 明示0/1/2次；LiveMetadata（只读远端元数据）保持0次。只对已观察到的退出128与 TLS EOF 做一次同参数重试，不重试 push，不改代理、TLS、认证或凭据配置。",
      "默认分支完成证据只接受 `refs/remotes/origin/<default>`；远端 ref 缺失就 unknown，不回退同名本地 branch。",
      "branch inventory 枚举无 worktree 的本地 refs 和 remote-tracking refs；用 ancestry 与 `git cherry` 区分 unmerged、merged_ancestry 和 patch_equivalent。",
      "artifact governance 只对 exact repo/ref 生效；必要 retention 必须同时匹配 repo、绝对 path 与 HEAD，并带 Owner、用途、exit condition。",
      "frozen_history 保留冻结仓库的非默认 refs 与独有提交，不回灌默认分支，也不把它们当普通清理候选。"
    ],
    flow: [
      "枚举 common-dir 下全部 worktree 与 refs",
      "逐工作树读取文件状态、upstream 和 ahead/behind",
      "刷新后读取远端默认分支 HEAD",
      "比较每个 HEAD 与默认分支的 ancestry、距离和 patch equivalence",
      "附加 exact governance、historical retention 与 necessary retention",
      "生成整合、复查、保留或可退役结论",
      "删除前由任务 Owner 再确认没有活动依赖或唯一内容"
    ],
    concepts: [
      { term: "sync_state（同步状态）", explanation: "in_sync、ahead、behind、diverged、no_upstream 或 unknown，只描述 HEAD 与 upstream。" },
      { term: "integration_state（整合状态）", explanation: "default、merged_ancestry、patch_equivalent、unmerged 或 unknown，描述 HEAD 相对远端默认分支。" },
      { term: "patch equivalent（补丁等价）", explanation: "提交哈希不同，但同一补丁已经以另一提交进入默认分支。" },
      { term: "prunable（可修剪记录）", explanation: "Git 记录了一个已不存在或失效的 worktree；它仍是异常证据，不自动视为 clean。" },
      { term: "necessary retention（必要保留）", explanation: "当前确有消费者的固定工作树例外；条件漂移后立即失效。" }
    ],
    boundaries: [
      "retirement candidate 不等于删除授权，也不证明没有运行中消费者",
      "locked、prunable、dirty、ahead、普通 no-upstream 或证据矛盾不能被 snapshot 规则压掉",
      "普通未来 branch 不因名称模式自动成为专门 Owner 或历史保留",
      "未证明前不得 gc、prune 或删除内部 checkpoint refs（检查点引用）与 unreachable objects（不可达对象）",
      "项目业务决定 merge、rebase、PR 或 release 方式；总索引只提供 Git 事实"
    ],
    failures: [
      { condition: "任一可达 worktree status 或 refs 检查失败", response: "该状态为 unknown，并阻止依赖它的收敛/删除结论。" },
      { condition: "远端默认分支 ref 不存在", response: "不退回本地 main；标记 default_branch_integration_unknown 并刷新/补证。" },
      { condition: "branch ahead+behind", response: "push_decision=block、strategy=reconcile_then_recheck。" },
      { condition: "已整合残留仍有 lock、dirty 或必要 retention", response: "保持 evidence 和警告，不列为自动清理。" },
      { condition: "retention path 或 HEAD 改变", response: "exact match 失效，恢复普通 dirty/sync/retirement 判断。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.worktree-sync.md", role: "全部 worktree、默认分支完成与必要保留合同" },
      { path: "E:\\GitHub总索引\\tools\\GitHubIndex.Core.psm1", role: "worktree/status/branch/default integration 实现" },
      { path: "E:\\GitHub总索引\\config\\git-artifact-governance.json", role: "exact governance、frozen history 与 retention schema" },
      { path: "E:\\GitHub总索引\\tests\\Test-ProjectAdmission.ps1", role: "多 worktree、branch inventory 与 retention fixture" }
    ],
    verification: [
      "2026-08-29 完整 Admission 回归 exit 0，覆盖本模块的 worktree、branch、default-ref、target 和 retention 路径。",
      "测试 fixture 真实创建 primary、linked、detached、prunable、ahead 与 no-upstream 工作树。",
      "回归覆盖 remote-only branch、已推送但未进默认分支、merged ancestry、patch equivalence 和 retirement candidate。",
      "registry 测试验证 missing/wrong schema、重复 ref、未知 override 和不完整 retention 全部失败关闭。",
      "2026-08-29 两个 PUBLIC 仓库现场均确认 main/default integration=default、0/0，但 dirty 仍单独保留为 warning；这是历史现场。",
      "2026-08-31 github-local-index 的 live Admission 回读唯一 main worktree 为 clean、0/0、integration_state=default、missing_default_commits=0；本次未重跑多 worktree fixture。"
    ],
    relation: "它把 Admission 的 worktrees/branches 证据解释为真实收敛状态；Publication Gate 在此基础上继续审查候选内容和授权。",
    readerStatus: "已有查清各份工作副本、分支和默认主线差异的功能；发现独有修改时保留它，不自动删除或宣布已经交付。"
  },
  {
    slug: "publication-gate",
    usageEntry: "在 AI 项目对话中给出要发布的仓库、文件和目标分支，请它核对公开内容并完成已授权的正常推送。",
    usageInputs: ["精确候选文件或提交", "目标仓库可见性", "本轮发布目标与授权"],
    productFlow: [
      {
        "title": "固定这批候选",
        "detail": "AI 核对远端身份、可见性、要推出的内容及用户授权。"
      },
      {
        "title": "分别检查三件事",
        "detail": "先看传输目标是否正确，再看这些内容适不适合目标可见范围，最后核对本轮是否获准推出。"
      },
      {
        "title": "回读远端结果",
        "detail": "正常推送后从远端默认分支核对提交；网站或应用可用性还需目标项目另验，任何一门不清楚都不宣称发布完成。"
      }
    ],
    shortTitle: "公开发布",
    title: "Transport（Git 传输）、公开内容与授权三重门",
    searchAliases: ["公开仓库里什么能发", "PRIVATE仓库名字能不能公开", "路径和提交哈希是不是敏感", "push能成功就能公开吗", "公开页面能不能链接私有仓库"],
    searchProjection: {
      intents: ["判断一批候选内容能否进入公开仓库", "区分普通技术事实与可复用秘密", "确认 PRIVATE identity 是否能按实际值说明", "核对 transport 内容安全和授权三层"],
      entities: ["candidate commits", "paths / content", "PUBLIC / PRIVATE", "L3+", "reusable secret", "publication authorization"],
      relations: ["transport proceed 不推出 publication safe", "仓库名路径提交和失败按实际值判断", "PRIVATE 技术事实可说明但不生成猜测链接", "可复用秘密阻断公开，L3+ 按实际审查结论处理"],
      failureRecovery: ["候选范围不清时只暂存精确文件", "visibility 不新鲜时停止发布", "命中秘密时移除或改成安全摘要", "授权未覆盖时保留本地结果"]
    },
    teaser: "网络能推、内容适合当前公开面、本轮已经获授权，是三道彼此独立的门，缺一不可。",
    status: "发布三重门已落地；传输、内容与授权分开判断",
    statusTone: "pass",
    value: "既防止把私钥、令牌或私人正文错推到公开仓库，也避免因为目标是 PRIVATE（私有）就胡乱改写恢复所需的精确内容。判断始终落在这次真实候选上，不拿“仓库是公开/私有”一个标签替代内容检查。",
    why: "代码能推上去，不代表里面的资料适合公开，更不代表这次推送得到本人许可。这里分别看目标是否正确、实际内容能否公开和本轮是否获准。",
    example: "我说：“检查这批文件能否发到公开仓库。”系统逐文件判断真实内容；普通仓库名、路径和版本不会仅因看起来私有就全遮掉，能重复使用的密码则必须拦住。最后还要核对这一次的发布授权。",
    result: "得到三个独立答案：Git 目标与分支能否传输、实际候选是否适合当前公开面、这一次操作是否已经获授权。三道门都成立才会推送并从远端回读；任何一道不成立，只阻断对应步骤并说明缺口。",
    readerStates: {
      "pass": "远端正确、实际内容适合目标可见范围且本轮已获准时才推送，并从远端回看。",
      "problem": "候选文件含秘密、范围不清或目标仓库不对时停下对应步骤。",
      "unavailable": "公开性或远端主分支暂时读不到时不发布，不拿简单扫描或旧记录代替判断。"
    },
    decisionImpact: [
      "用户未授权外部写入时，只做本地实现和只读诊断。",
      "PUBLIC 目标必须使用当前 visibility，并审查实际 commits、paths 和 content。",
      "PRIVATE 备份/恢复目标可按范围 preserve exact content，但不能把内容复制到公开索引或聊天。",
      "PUBLIC 页面可以说明有用且已核对的 PRIVATE 仓库名、普通路径和状态，但不给 PRIVATE 项目制造猜测 GitHub 链接，也不展开其秘密或私人正文。",
      "dirty 或混合工作区必须显式候选文件；不使用 `git add .`。",
      "Hook/scan 零命中只是一层防护，不能替代人工/模型对候选语义的复审。"
    ],
    problem: "如果把 admission 的 proceed 当成 publication 批准，公开仓库可能接收秘密或私人正文；如果把“出现敏感信息”机械等同于“必须脱敏”，又会破坏已确认 PRIVATE 恢复目标的可恢复性。",
    implementation: [
      "唯一矩阵按用户授权、repo identity、sync、dirty、visibility、candidate exposure 和目标类别逐层判断。",
      "PUBLIC 路径分类由 PublicExposurePolicy.psd1 统一给 admission、Hook 与 `.gitignore` 使用，避免三套规则漂移。",
      "真实 `.env` 家族中的可用秘密、私钥、令牌、恢复材料和可直接滥用载荷失败关闭；日志、数据库、原始目录或普通个人数据只是内容审查候选，不因路径形态自动升级。",
      "pure delete、删除 secret-shaped 行和从敏感路径 rename 到安全目标属于修复；rename 进入敏感目标继续阻断。",
      "Git Hook 通过 NUL-delimited staged paths 与新增 diff 内容拦截高置信模式，只安装在总索引自身 bootstrap/repair。",
      "项目规则与 candidate diff 决定业务是否适合公开；总索引不生成 V1 publication_decision。"
    ],
    flow: [
      "确认当前用户请求是否允许外部 effect",
      "取得新鲜 repo identity、visibility、目标 branch 与 refs",
      "限定本次 candidate commits、paths 和 staged/unstaged 内容",
      "按 canonical path policy 和语义边界复审公开暴露面",
      "运行项目测试和必要的 defense-in-depth scan",
      "normal push 明确目标后，从远端默认分支回读 commit",
      "部署或网页结果由目标项目另行验证，不由 Git receipt 冒充"
    ],
    concepts: [
      { term: "transport ready（传输就绪）", explanation: "身份、分支、upstream 和同步状态支持已授权的 Git 传输。" },
      { term: "publication safe（发布安全）", explanation: "实际候选在当前 visibility、项目规则和内容边界下可以进入目标。" },
      { term: "authorization present（已有授权）", explanation: "当前请求明确允许对应外部副作用；工具输出不能生成这份授权。" },
      { term: "canonical matrix（唯一规范矩阵）", explanation: "完整 PUBLIC/PRIVATE 放行和否决条件只维护一份，其他文档只链接。" },
      { term: "defense in depth（纵深防护）", explanation: "Hook、ignore 与 scanner 提供多层拦截，但任何一层都不是绝对安全证明。" }
    ],
    boundaries: [
      "Get-ProjectAdmission V1 不输出 publication_decision",
      "Install-GitHook.ps1 -Inspect 只比较预期与现役 pre-commit 的哈希并返回 current/missing/drift（当前一致/缺失/漂移）；检查不创建目录、不写 Hook，不把每次准入变成重装。",
      "PUBLIC 历史 visibility 不可代替本次现场 visibility",
      "模板后缀不豁免 secret content",
      "PRIVATE 不等于可以向公开页面、日志或聊天泄露内容",
      "PRIVATE 也不等于普通仓库名、公开安全路径或 Git 技术事实必须整类消失；只按实际值与当前用途判断",
      "本模块不替目标项目决定 deploy、Pages 或用户验收"
    ],
    failures: [
      { condition: "identity、visibility、target 或 candidate 不明确", response: "停止写入/发布，补最能降低不确定性的证据。" },
      { condition: "PUBLIC candidate 命中秘密或私人原始材料", response: "只提交移除、安全重构或公开安全摘要后的候选。" },
      { condition: "transport behind/diverged/conflicted/detached", response: "按项目语义 update/reconcile 后重新取证。" },
      { condition: "Hook 通过但语义仍可能泄露", response: "继续人工/模型候选复审；不得以零命中放行。" },
      { condition: "PRIVATE 恢复目标可见性可能变化", response: "重新读取 live visibility；未确认前不继续敏感 push。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\05_规则与模板\\推送放行与否决规则.md", role: "唯一 transport/publication/authorization 矩阵" },
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.push-publication.md", role: "publication 分离和 V1 边界" },
      { path: "E:\\GitHub总索引\\tools\\PublicExposurePolicy.psd1", role: "敏感路径 canonical cases" },
      { path: "E:\\GitHub总索引\\tools\\Install-GitHook.ps1", role: "总索引自身 Hook bootstrap/repair" },
      { path: "E:\\GitHub总索引\\tests\\Run-UnitTests.ps1", role: "Hook、ignore、rename/delete 与内容扫描回归" }
    ],
    verification: [
      "2026-08-29 完整 Admission 回归 exit 0，包含 PUBLIC exposure、pure delete、rename 和目标工作树 gate。",
      "Test-ProjectAdmission.ps1 对中央 policy 的真实 `.env`、模板、私钥、凭据配置、数据库与普通安全路径逐案验证。",
      "Run-UnitTests.ps1 覆盖中文/空格路径、NUL delimiter、模板秘密内容、type change、pure delete 和双向 rename。",
      "合同测试要求完整矩阵只有一个副本，旧脱敏文档只保留 redirect role。",
      "2026-08-29 live admission 证明 PUBLIC/main/0-0 仍因 dirty 返回 warn，现实示例符合三层分离。"
    ],
    relation: "它消费 Admission 与 Worktree Sync 的 Git 证据，但额外要求候选内容和用户授权；Snapshot 模块只负责记录事实，不会替它批准发布。",
    readerStatus: "已实现分别核对传输目标、公开内容和授权的发布检查；只有本次三项都成立，才继续推送并核对远端。"
  },
  {
    slug: "protected-major-actions",
    usageEntry: "在已接入总索引的 AI 对话中明确提出仓库改名、公开性或历史等重大 Git/GitHub 变更，并写清唯一目标。",
    usageInputs: ["当前仓库和预期新状态", "哪些设置必须保持", "可用的恢复或确认方式"],
    productFlow: [
      { title: "固定具体变化", detail: "AI 记录旧仓库身份、目标值和不允许改变的设置，先查现场是否吻合。" },
      { title: "按条件取得确认", detail: "由合格判断与现有本人验证入口决定是否能执行；普通提交和推送不因同属 Git 就附加这套步骤。" },
      { title: "只执行并核对一次", detail: "回读同一仓库、目标状态和未改变项；结果丢失时先查现场，不重复发起可能已完成的动作。" },
    ],
    shortTitle: "重大变更保护",
    title: "重大 Git/GitHub 变更保护与人类确认边界",
    searchAliases: ["新建一个 PRIVATE 仓库", "新建一个私有仓库", "新建私有仓库", "新建PRIVATE仓库完整流程", "创建私有仓库后怎样第一次推main", "改仓库可见性要不要确认", "仓库创建成功但push失败怎么办", "删除改名转移仓库怎样保护", "强制改本地ref", "替换remote URL", "修改默认分支", "仓库转移后怎样回读"],
    searchProjection: {
      intents: ["从本地项目创建并收敛一个 PRIVATE 仓库", "删除或强制更新本地 ref", "替换一个精确 remote URL", "改变仓库可见性、名称或默认分支", "删除或转移 GitHub 仓库", "判断一次重大动作是否需要人类因子", "在动作结果不确定时恢复而不重复执行"],
      entities: ["git-local / github-api", "delete-local-ref / force-update-local-ref / replace-remote-url", "create-repository / set-visibility / rename-repository / set-default-branch / delete-repository / transfer-repository", "Prepare / Execute", "execution_mode", "semantic decision", "single-use capability", "formal read-back"],
      relations: ["最高权限语义判断决定 runtime_allowed 或 human_required", "Prepare 冻结 typed parameters、preimage 和 executor hashes", "Execute 再取证、Authorize、single-use Consume 后才执行", "git-local 只走固定 Git argv", "github-api 只走固定 REST endpoint/method", "每个动作回读精确 identity 与目标字段"],
      failureRecovery: ["同名远端已存在或账号不符时不创建", "远端已创建但 push 失败时从现有 PRIVATE 身份继续而不重建", "rename 目标已存在或 identity 改变时停止", "默认分支与预期不同就显式处理并重查", "delete/transfer/force-update 响应不确定时先读现场而不重放", "任一 target/executor/preimage/epoch 漂移使旧能力失效"]
    },
    teaser: "创建空 PRIVATE 仓库、删库、转移、改名、改可见性、换默认分支或远端，都必须绑住精确目标并事后回读；普通 Git 不因此层层弹确认。",
    status: "9月9日 E126 保护合同的回读保留为历史；当前保护语义按 verified current E release 读取。来源bfc9f3f的九种类型化动作保留独立SecretBroker路由与具体失败原因，PRIVATE创建只保留既有验收记录，不外推其他动作和因子E2E",
    statusTone: "mixed",
    value: "仓库改名、改公开范围或删除等重大变化先锁定唯一目标、恢复办法和授权，再只执行这一项并回读；普通提交与正常推送不因此自动要求同样的人类验证。",
    why: "仓库改名、改变公开范围或删历史会影响别人看到什么、还能找回什么；目标错一个字就可能改错仓库。系统只对这一项真实变化做判断，不把每次普通提交都叫来本人验证。",
    example: "比如我说“把仓库改名，但公开性和默认分支都别动”。系统先固定旧名称、仓库唯一 ID、可见性、默认分支，并确认新名称没有冲突；随后只执行改名。做完立即从新名称回读同一仓库 ID，并确认可见性和默认分支原样不动。任何目标漂移都会停下，而不是顺手改 owner 或其他设置。",
    result: "拿到明确的变更目标、执行前后状态以及是否还需本人验证；执行后从仓库现场核对。结果暂时不明时先查仓库，不重复发起可能已经发生的重大动作。",
    readerStates: {
      "pass": "目标仓库、旧状态、授权与必要确认都吻合后，只执行点名的这一项，并回读真实仓库。",
      "problem": "目标变化、安装版本不符或远端部分完成时保留已发生结果，只补真正没完成的步骤。",
      "unavailable": "当前规则、仓库现场或本人验证入口不可用时停重大动作；普通只读与安全本地工作仍可继续。"
    },
    decisionImpact: [
      "普通本地读取、可逆编辑、定向提交和已授权正常推送不自动升级为重大动作。",
      "git-local 固定只允许 delete-local-ref、force-update-local-ref、replace-remote-url；github-api 固定只允许 create-repository、set-visibility、rename-repository、set-default-branch、delete-repository、transfer-repository。",
      "create-repository 只负责创建空 PRIVATE 远端；配置 origin、首次 normal push、live Admission、Owner 登记和 default-branch convergence 必须随后分别完成。",
      "每种动作使用自己的精确参数、preimage 和 read-back；改名不能顺带改 owner/visibility/default branch，替换 remote URL 不能变成任意 Git 命令。",
      "是否需要人类因子由最高权限智能体结合真实目标和风险判断，不由适配器按动作名称机械决定。",
      "Passkey（通行密钥）、TOTP（动态验证码）、Recovery（恢复码）、Account（账号验证）是四类因子；Google 和 Microsoft 只是 Account 类别的不同 Provider（提供方）。",
      "已证层分别是当前源码、既有回归、2026-09-01的精确PRIVATE创建记录，以及2026-09-02的仓库元数据回读；没有本轮完整broker/人类因子E2E，不代表整条链已被判不可用，也不能外推其余动作通过。",
      "C 盘第 79 代已退役；current E release 是当前保护合同。历史 6afc858 只证明当时修正的四类因子和 step_up 语义，不自动证明当前 consumer。"
    ],
    problem: "重大动作要区分源码支持、某次真实动作完成和当前执行路线可用。当前活动保护规则保留精确目标、最高权限判断与因子边界；独立SecretBroker返回的具体原因不能被通用错误或旧C目录名掩盖。既有PRIVATE创建保留为历史结果，其他动作未重验就明确未重验。",
    implementation: [
      "Adapter schema 只有两个 effect family：git-local 的 3 个操作和 github-api 的 6 个操作；不接受 shell string、任意 executable、别名、重定向或任意 REST endpoint。",
      "Prepare 读取 live Admission 与 GitHub metadata，冻结 repo database/node ID、worktree/common-dir、visibility/default branch、typed parameters、完整 argv、execution_mode、语义判断、preconditions 与 adapter/native executor hashes，能力 TTL 为 30 秒。",
      "最高权限智能体的 allow 冻结为 runtime_allowed，step_up 冻结为 human_required；deny、needs_evidence、suspected_tamper 在读取 broker 或执行 effect 前失败关闭。适配器不能按动作名自行要求或取消人类因子。",
      "Execute 依次重新取得现场事实、调用 AuthorityHost AuthorizeMajorAction、再取证并 single-use Consume，非 dry-run 只在 consume 成功后最终取证并执行固定 argv；任何 target、参数、preimage、assessment、executor 或 epoch 漂移都使旧能力失效。",
      "git-local 只使用固定 Git for Windows 与 ArgumentList，清除 Git/SSH/askpass/config 环境覆盖并禁用 hooks/credential helper；github-api 只调用固定 gh api endpoint 与 method。",
      "类型化 create-repository 只接受 expected_absent=true、visibility=PRIVATE、expected_local_branch 和 expected_head_oid；它要求 canonical worktree clean，并固定调用本人账号的空仓库创建接口。",
      "rename-repository 冻结旧/新 slug、同一 database/node ID、visibility 和 default branch；新 slug 必须 absent，回读必须确认 identity 与除名称外的字段不变。其他 set/delete/transfer/ref/remote 操作也按各自 schema 精确绑定目标字段。",
      "Current E release 把人类因子固定为 Passkey、TOTP、Recovery、Account 四类；Google/Microsoft 归入 Account provider。Git Owner 历史 6afc858 源码使用同一语义。",
      "最高权限智能体拥有 allow（允许）、step up（补充人类验证）、deny（拒绝）和 needs evidence（先补证据）的语义判断。",
      "机械适配器只能验证登记、签名、nonce（一次性随机凭据）、目标、事实、完整性、执行器和动作边界，不能按 effect 名称推导 human_required。",
      "highest_authority_verification_required 只说明本次身份或因子尚未通过，不代表用户没授权，也不代表 SecretBroker 已退役。适配器透传合格的 reason_code（具体机器原因），让人分清因子不足、运行时身份与 provider 故障；未知原因保持未知，不让用户重复已有授权。",
      "Owner 仓库已经原位升级合同与适配器：非执行判断 deny（拒绝）、needs_evidence（先补证据）、suspected_tamper（疑似完整性异常）在 proposal（动作提案）前失败关闭，allow（允许继续）可走 runtime_allowed（运行时允许），step_up（补充人类验证）才产生 human_required（需要人类验证）。",
      "9月7日旧fetch文档修复2bad541已正常发布回读；bfc9f3f仍是当前重大动作与诊断机制来源。2026-09-01 PRIVATE daily-preferences创建与9月2日元数据回读只保留为历史结果；本轮没有重跑Authorize/Consume、其他八种动作或四类因子，独立provider安装与动作成功仍分层。",
      "网页只展示公开安全的动作类别、规则差异和证据层，不公开因子秘密、账号身份、内部请求材料或可重放参数。"
    ],
    flow: [
      "先从九个固定操作中选择一个；把其精确仓库/ref/remote、旧值、目标值、恢复条件和 execution_mode 写进 typed JSON，不接受自由命令",
      "最高权限智能体按真实目的、范围、可恢复性和异常证据给 allow、step_up、deny、needs_evidence 或 suspected_tamper；只有前两者继续",
      "Prepare 取得 live Admission/provider facts，冻结 identity、preimage、argv、参数、执行器 hashes 和 30 秒 TTL；dry_run 与 execute 不能互相升级",
      "需要本人验证时，日常只核对所选登记方式和必要状态，并复用仍有效的验收证据；未指定时可选健康方式，指定路径故障不静默替换。只有实现、安装或接口变化时，才按实际影响做生产等价回归。验证后再次核对提案，单次Consume成功才执行该精确动作",
      "执行前最后核对同一 target、参数、preimage、assessment、executor 与 AuthorityHost epoch；任一漂移就让旧能力失效",
      "固定 Git argv 或固定 GitHub REST endpoint 只执行一次；native 返回非零或响应丢失仍先从本地/GitHub 现场回读",
      "read-back 比较操作自己的目标字段：ref OID、remote URL、repo identity/visibility/name/default branch/existence/owner；不以命令成功替代现实状态",
      "create 之后另做 origin、normal push、default-branch convergence 与 Owner 登记；其他动作成功后也只报告精确字段变化，项目发布/恢复继续由对应 Owner 完成"
    ],
    concepts: [
      { term: "Major action（重大动作）", explanation: "会删除、转移、公开、重命名或改变仓库关键身份和恢复路径的 GitHub 现实操作。" },
      { term: "Typed effect（类型化动作）", explanation: "九个固定操作之一，使用封闭字段、argv、endpoint 与回读合同；不是通用 shell 或 GitHub API 通道。" },
      { term: "Proposal（动作提案）", explanation: "Prepare 冻结的短时不可变候选，包含身份、preimage、参数、执行模式、语义判断和执行器指纹。" },
      { term: "Single-use capability（单次执行能力）", explanation: "Authorize/Consume 后只能对同一提案消费一次；漂移或重放都会失败。" },
      { term: "Execution mode（执行模式）", explanation: "dry_run 只验证能力且不得执行；execute 才允许在全部门成立后执行，二者不能互相升级。" },
      { term: "Human factor（人类因子）", explanation: "Passkey、TOTP、Recovery、Account 四类已登记证明中的任一类；是否需要由最高权限智能体判断。" },
      { term: "Semantic decision（语义判断）", explanation: "结合用户真实目标、范围、影响和可恢复性决定允许、补验证、拒绝或先补证据。" },
      { term: "Mechanical adapter（机械适配器）", explanation: "只核对签名、一次性凭据、目标、事实、执行器和边界并执行；不能自行扩大授权或决定人类下限。" },
      { term: "Preimage（变更前状态）", explanation: "动作前真实仓库身份、可见性、默认分支或远端配置，用于判断漂移和恢复。" },
      { term: "Read-back（正式回读）", explanation: "动作之后从 GitHub Owner 现场重新读取最终状态；命令返回成功不能替代它。" }
    ],
    boundaries: [
      "管理员权限、插件、账号登录或适配器存在都不产生用户授权",
      "普通提交和正常推送不会仅因使用 GitHub 就自动要求人类因子",
      "九个 typed effect 是闭集；不开放任意 shell、任意 Git argv、任意 gh alias/extension、任意 endpoint 或任意 payload",
      "Dry-run 仍验证授权与 capability，但 execute_allowed=false、capability_consumed=false，不调用 effect executor",
      "人类因子值、恢复秘密、账号身份和一次性执行材料不进入公开网页",
      "源码、安装态或正式 E 盘保护规则不一致时不静默选择其中一份，也不把源码修复或旧第 79 代快照写成生产 E2E 已通过",
      "公开页面只报告会改变用户判断的状态、缺口和完成证据"
    ],
    failures: [
      { condition: "本页没有本轮某项生产E2E，或真实调用发现入口/身份/能力失效", response: "前者只标未重验，不单凭网页旧快照拒绝已授权动作；执行时现场核对精确目标并以真实adapter的allow/deny/step_up/unavailable及回读为准。实际失败只停受影响动作，保留既有创建结果，普通工作继续。" },
      { condition: "删除/强更 ref 或替换 remote URL 的旧值/OID 不再匹配", response: "能力失效，保留当前 ref/remote 并重新取证；不把目标漂移当作允许覆盖。" },
      { condition: "改名目标已存在，或改名后 database/node ID、visibility、default branch 变化", response: "停止并报告 identity/read-back mismatch；不把另一仓库或顺带字段变更写成成功。" },
      { condition: "set-visibility、set-default-branch、delete 或 transfer 后回读不一致", response: "保留 state_unknown，先从 GitHub 现场确认最终 visibility/branch/existence/owner；禁止盲目重放。" },
      { condition: "创建前同名远端已存在、登录 owner 不符或本地 branch/HEAD/clean 漂移", response: "create-repository 失败关闭；保留本地仓库，先确认是接入已有远端、改名还是修复本地 preimage。" },
      { condition: "空 PRIVATE 远端已创建，但配置 origin 或首次 push 失败", response: "不再调用 create；从已回读的同一 PRIVATE identity 继续普通 Git 收敛，保留本地首个提交并在完成默认分支回读后再登记。" },
      { condition: "首次 push 成功但默认分支或 Owner 登记未闭合", response: "把远端提交保留为已完成事实；显式修正/确认 default branch，再刷新 baseline/generation，不删除或重建仓库。" },
      { condition: "仓库身份、可见性或目标动作漂移", response: "使本次能力失效，重新取得现场事实；不能拿旧仓库名或旧可见性继续。" },
      { condition: "人类验证取消、超时或 Provider 不可用", response: "只暂停未形成的重大动作，不自动换另一因子，也不改变设备信任。" },
      { condition: "动作响应丢失或结果不确定", response: "保留同一尝试并先从 GitHub 现场回读；禁止直接重放删除、转移、改名或公开操作。" },
      { condition: "正式回读与预期不一致", response: "标记现实状态未收敛并进入恢复或人工协调；不以本地日志冒充完成。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.protected-major-actions.md", role: "Git/GitHub 重大动作 Owner 合同；历史提交 6afc858 曾对齐四类因子与最高权限语义判断" },
      { path: "E:\\GitHub总索引\\tools\\Invoke-ProtectedGitHubMajorAction.ps1", role: "重大动作适配器；human_required（需要人类验证）只消费 step_up（补充人类验证），不再按动作类型机械派生" },
      { path: "E:\\.agents\\releases\\current-rules.json", role: "解析 current E 保护合同路径的当前指针；正文路径由 Inspect 返回" },
      { path: "E:\\GitHub总索引\\AGENTS.md", role: "GitHub 总索引的项目重大动作边界和公开安全规则" }
    ],
    verification: [
      "2026-08-29 历史提交 6afc858 修复五因子与机械 human_required（需要人类验证）旧语义，并 normal push（正常推送）到当时的公开 main。",
      "2026-08-31 Test-ProtectedGitHubMajorAction.ps1 重新通过：类型化 create 的 absent/PRIVATE/local branch/HEAD 绑定、固定 POST、dry run、竞争目标、失败响应与 read-back mismatch 均有回归；这是源码测试，不是现实仓库创建 E2E。",
      "合同与源码当前声明 3 个 git-local + 6 个 github-api 操作；回归覆盖 typed schema、多余字段/shell 拒绝、Prepare/DryRun/Execute、drift、single-use consume 与 read-back，且不对真实仓库执行破坏动作。",
      "历史 Test-ControlPlaneContracts.ps1、git diff --check 和 staged public-content hook 通过；本次未把这些历史层升级为当前执行证据。",
      "2026-08-29 当时的 GitHub API 与 ls-remote 对 refs/heads/main 回读均精确等于 6afc858d418714664a757a4950f65de8a9d3578d；它只是一条历史验收。",
      "2026-09-01 直接回读源 main/origin=281344b…与 current create-repository 合同：只允许本人账号、空 PRIVATE、expected absent、本地 branch/HEAD/clean preimage，创建后的 origin/push 明确留给普通 Git 收敛。",
      "2026-09-09 E126历史保护合同SHA-256=c40181f4d95fbda801058565747aa86ffdacc31265c540ddc128fdffa1087943。2026-09-09 当时 Inspect 返回活动 E131 及保护合同 SHA-256=c73283eabc9ece26f1fda913f1f2c9c7790a58baf68e4b9f047e20383dc2ad39；规则身份不证明九类受保护动作或四类因子的端到端验收，本轮未重跑。网站普通Git发布另行验证。",
    ],
    relation: "它在 Publication Gate 已证明目标、内容和授权之后，单独处理少数高影响 GitHub 动作；Admission 提供现场身份，Snapshot 只记录索引代际，二者都不能替代最高权限语义判断和正式回读。",
    readerStatus: "建仓库、改名、删除等重要变更已有专用入口；只保留过往建私有仓库的实际证据，其他动作本轮未逐项执行。"
  },
  {
    slug: "snapshot-recovery",
    usageEntry: "在已接入 GitHub 总索引的 AI 对话中说“新增仓库后刷新索引”或要求检查现有索引是否完整。",
    usageInputs: ["已确认的仓库及远端身份", "希望刷新或恢复的索引范围"],
    productFlow: [
      { title: "先核对现有版本", detail: "AI 读取当前完整索引，确认是否只需查差异。" },
      { title: "生成并验新版本", detail: "确有变化时从已确认仓库清单生成全套文档，核对全部文件后才切换当前指针。" },
      { title: "报告分层结果", detail: "交回新索引和私有基线的各自状态；中断前未切换则继续使用旧完整版本，切换后基线失败也分别说明。" },
    ],
    shortTitle: "快照与恢复",
    title: "Refresh（刷新）、原子 Generation（索引代际）与中断恢复",
    searchAliases: ["索引中断怎么恢复", "刷新到一半能不能继续", "current generation是什么", "为什么保留previous generation", "投影和pointer不一致怎么办"],
    searchProjection: {
      intents: ["从一次中断的索引刷新恢复", "验证 current generation 是否完整", "区分投影过期与 Owner 事实漂移", "在切 pointer 前核对全部文档"],
      entities: ["a1b2023e generation", "manifest", "current pointer", "previous generation", ".incoming", "8 documents / 20888 bytes"],
      relations: ["新文档先写 incoming generation", "manifest 绑定固定文档闭包与 hashes", "全部 projection 回读后才切 current", "previous 保留最后一个完整恢复点"],
      failureRecovery: ["中途失败继续使用旧 current", "残留 incoming 先做路径与 reparse 检查", "projection stale 时重写整组而不局部拼接", "pointer/manifest 无效时停止发布并恢复闭合代际"]
    },
    teaser: "总账有实质变化时先生成一整套新快照；中途失败就让 current（当前指针）继续指向旧完整代际，绝不拼出半新半旧的页面。",
    status: "公开投影完整性保留9月8日历史验收；9月22日当前身份与基线45/45、差异0、问题0，不把本次身份查询当成公开投影全闭包重验",
    statusTone: "pass",
    value: "完整更新公开仓库索引，出错时继续使用上一份完整版本；新版本只有所有文件核对齐了才成为当前索引。",
    why: "如果更新索引时逐个覆盖文件，中断后可能一半是今天、一半是昨天。先备好并核对完整新版本，全部齐了才切换；失败继续用上次完整版本。",
    example: "我说：“新增仓库后完整更新索引。”系统先生成一整份新索引；生成中途失败，当前仍是旧完整版本。新索引已发布但后续私有登记没跟上时，分别告诉我公开索引和私有登记各到哪一步。",
    result: "成功时得到完整的新公开索引和更新后的本机导航；失败时知道旧版是否仍在用、哪一步尚未完成。不把一次中断说成“自动回滚成功”，也不把部分新文件拼进旧版。",
    readerStates: {
      "pass": "整份新索引生成并核对完才采用，后续私有登记另行确认。",
      "problem": "切换前失败就继续用旧完整版本；切换后登记失败则分别报告两层结果。",
      "unavailable": "旧索引或恢复来源都读不到时先恢复一份完整版本，不拼接不明文件。"
    },
    decisionImpact: [
      "只有仓库 identity、visibility、remote、clone、默认分支或长期治理等 Owner 事实变化才重建。",
      "普通业务 commit、格式、时间戳或没有改变用户判断的 drift 不触发连锁 refresh。",
      "generation integrity 通过只证明这一代内部一致，不证明动态事实仍最新。",
      "正常full refresh自动推进已有有效v3基线；零写status、Fast和CheckOnly都不因此变成基线写入口，首次bootstrap/repair仍须显式处理。",
      "partial projection failure 不切 current；旧 generation 继续有效但 projection 标记 stale。",
      "stale `.incoming` 只在名称、路径和 reparse-point（重解析点）检查通过后回收。"
    ],
    problem: "公开看板既要易读，又不能把 generated Markdown 升级成动态权威。一次 refresh 还会读 GitHub、扫描已声明 clone、生成多文档和更新私有导航，必须在中断、网络失败和并发运行时保持一致。",
    implementation: [
      "完整刷新先检查Owner基线：invalid在公开generation写入前拒绝；missing允许生成公开快照，但后续baseline阶段只返回skipped/owner_baseline_missing_requires_explicit_bootstrap，不伪造首次历史。",
      "完整 refresh 在全局 mutex（互斥锁）下运行，generation 写入同卷 `<id>.incoming`，先校验路径闭合、文件 hash、bytes 和 provenance。",
      "兼容 projection 只能映射到固定八份公开文档；manifest 或 pointer 有未知字段、大小写变体、额外文件或越界路径就失败关闭。",
      "全部投影写入并回读后，current-generation.json 才原子切换；pointer 保存 manifest hash、previous id 和 current+previous retention policy。",
      "Invoke-AtomicGitHubLocalIndexRefresh成功、导航已更新后，同一full refresh调用Invoke-RefreshGitOwnerBaselineAdvance：fresh全量事实完整且无issue才自动advance，回读domain=current、delta=0、issue=0，保留previous→current非阻断历史。公开generation与私有baseline各自原子，并不是一次跨两层事务。",
      "consistency checker 在 system temp 重建候选并区分 stable drift 与 volatile drift；默认不 stage、commit 或 push。",
      "hidden CheckOnly 入口只原子写 ignored 私有 consistency receipt，供机器 Owner 读取 outcome、drift files 和错误代码。",
      "full refresh（完整刷新）复用共享 Admission 的 fetch：仅退出128且命中 SSL_read/TLS connect 的 unexpected eof 时以同一参数重试一次，最多两次；其他失败不自动重试，失败保留 fetch_failed。固定提交快照只刷新 metadata（元数据），不声称普通工作树已同步。",
    ],
    flow: [
      "读取现有 current pointer 并验证旧 generation",
      "获取 GitHub inventory、私有导航和已声明 clone 的现场事实",
      "生成八份公开安全文档到临时 staging",
      "写入新的 `.incoming` generation 和闭合 manifest",
      "回读 hash、bytes、schema、路径、reparse 与文档 provenance",
      "发布并回读全部兼容 projections",
      "原子切 current pointer，验证 current/previous 后再清理更旧 generation",
      "使用更新后的导航与同一fresh owner inventory，自动推进已有有效v3基线，再回读current、delta=0、issue=0；无变化返回current，有变化返回advanced，缺失返回skipped",
      "一致性检查发现 drift 时只报告；是否 refresh 由 Owner 事实变化决定"
    ],
    concepts: [
      { term: "immutable generation（不可变代际）", explanation: "发布后内容集合与 manifest 固定；下一次变化创建新 id，不原地补丁。" },
      { term: "current pointer（当前指针）", explanation: "唯一指向现行 generation 的小 JSON；只有完整回读后才切换。" },
      { term: "closed document set（闭合文档集）", explanation: "manifest 只能包含固定预期文档，不能夹带未登记文件或越界 projection。" },
      { term: "stable / volatile drift（稳定 / 易变漂移）", explanation: "身份、visibility 等稳定事实影响一致性；dirty、ahead/behind 等易变状态可报告但不默认否决。" },
      { term: "recovery material（恢复材料）", explanation: "previous generation、`.incoming`、checkpoint refs 和 unreachable objects 等可能保存中断前唯一内容，未证明前不清理。" }
    ],
    boundaries: [
      "public projection 标注 authoritative=false、decision_authority=false",
      "Fast compatibility mode 和 hidden receipt 会写 ignored 私有状态，不等于 zero-write Owner status",
      "refresh、Hook、current generation 或 consistency PASS 都不证明 publication 完成",
      "不引入数据库；未来 cache 必须可删除、可重建且不能替代 Git/GitHub/registry",
      "不创建 watcher、后台自动 refresh、自动 commit 或自动 push"
    ],
    failures: [
      { condition: "生成文档、manifest 或 projection 回读失败", response: "不切 current；保留旧 generation，并让 consistency 报告 precise stale reason。" },
      { condition: "残留 `.incoming` 名称、路径或 reparse 检查异常", response: "拒绝清理，避免递归删除越出 generations root。" },
      { condition: "fetch 在适用的一次重试后仍失败，或错误不适合重试", response: "保留 fetch_failed、实际次数与有界诊断；不把旧 refs 冒充 live，不自动 push。" },
      { condition: "pointer/manifest 多字段、大小写漂移或 document closure 破坏", response: "generation valid=false，停止基于它的 current 判断。" },
      { condition: "Owner baseline与live inventory不同但projection hash一致", response: "保持generation integrity，同时让零写status报告review_needed；正常完整refresh会自动收敛有效基线。若基线阶段失败，保留真实已发布generation与实际基线，明确未收口层，不假称整体回滚或成功。" }
    ],
    sources: [
      { path: "E:\\GitHub总索引\\tools\\Refresh-GitHubLocalIndex.ps1", role: "mutex、incoming recovery、generation publish、pointer switch 和 retention" },
      { path: "E:\\GitHub总索引\\tools\\Update-GitHubIndex.ps1", role: "Git/GitHub 事实到公开安全文档的生成器" },
      { path: "E:\\GitHub总索引\\tools\\Test-GitHubLocalIndexConsistency.ps1", role: "current generation 与重建结果的只读比较" },
      { path: "E:\\GitHub总索引\\docs\\contracts\\git.refresh-consistency.md", role: "owner status、refresh、consistency 与恢复边界" },
      { path: "E:\\GitHub总索引\\tests\\Run-UnitTests.ps1", role: "原子失败注入、路径闭合、reparse 和 receipt 回归" }
    ],
    verification: [
      "current-generation.json 声明 schema v1、generation root、manifest SHA-256、八份 documents、current+previous 和 pointer-after-readback。",
      "单元测试注入 projection 中途失败，验证旧 pointer 保持有效；下一次完整 publish 修复 mixed projections 后才切换。",
      "当前源码与git.refresh-consistency合同一致：正常full refresh先generation/navigation后自动baseline advance；已有断言验证此顺序与invalid基线前置拒绝。本次只读核对，没有再次执行刷新或迁移。",
      "测试拒绝越界 projection、额外文件、unknown/case-variant schema 字段和 reparse-point 父目录。",
      "2026-09-08T08:11:28Z 直接回读 generation 284f02f94edf4c5584c4f51f680d4f7a：manifest hash、8份文档和兼容投影 SHA-256/bytes 全部一致，总计25235字节；previous=9c04651b9fac4c069ce3e746aea5c928。",
      "generation integrity（投影完整性）证明9月8日03:15 UTC的不可变投影闭合；08:08 UTC 的 live Owner status（现场身份状态）证明48/48、delta0、issue0。两层观察时间不同，均不替代单仓库同步和发布。",
      "本次没有通过 refresh 故障注入重新制造一次中断；恢复行为仍由既有源码回归证明，当前现场验证只覆盖已发布闭包的 read-back（回读）。"
    ],
    relation: "它把总账和诊断保存成可重建快照，但不替 Admission 判断单仓库现场，也不替 Publication Gate 批准外部发布。",
    readerStatus: "索引发布与失败保留旧版已有实现及历史验收；本轮重新核对的是仓库集合，没有重验整份公开索引的全部文件。"
  }
];

export const project = githubIndexProject;
export const modules = githubIndexModules;
