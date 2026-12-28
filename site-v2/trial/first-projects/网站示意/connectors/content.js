window.PROJECT_CONFIG = {
  "title": "连接器",
  "theme": {
    "p": "#293b3f",
    "soft": "#e1e8e7",
    "accent": "#427e6b",
    "bg": "#eff3f4"
  },
  "background": "assets/纸面.webp",
  "projectNav": null,
  "skillNav": null,
  "buttonArt": {},
  "detailArt": null,
  "pages": {
    "gmail": {
      "title": "Gmail 邮箱",
      "meta": "连接器 · Gmail 邮箱",
      "nav": "技能",
      "href": "gmail.html"
    },
    "google-drive": {
      "title": "Google 网盘",
      "meta": "连接器 · Google 网盘",
      "nav": "技能",
      "href": "google-drive.html"
    },
    "google-photos": {
      "title": "Google 相册",
      "meta": "连接器 · Google 相册",
      "nav": "技能",
      "href": "google-photos.html"
    },
    "quark-drive": {
      "title": "夸克网盘",
      "meta": "连接器 · 夸克网盘",
      "nav": "技能",
      "href": "quark-drive.html"
    },
    "wechat": {
      "title": "微信",
      "meta": "连接器 · 微信",
      "nav": "技能",
      "href": "wechat.html"
    },
    "phone": {
      "title": "手机",
      "meta": "连接器 · 手机",
      "nav": "技能",
      "href": "phone.html"
    },
    "desktop": {
      "title": "台式机",
      "meta": "连接器 · 台式机",
      "nav": "技能",
      "href": "desktop.html"
    },
    "laptop": {
      "title": "笔记本",
      "meta": "连接器 · 笔记本",
      "nav": "技能",
      "href": "laptop.html"
    }
  },
  "references": {
    "Google 网盘": "/connectors/google-drive.html",
    "实况值守": "/wly0829-cn/cockpit.html",
    "密码中心": "/password-center/project.html",
    "技能页": "/skills/",
    "收信取码": "/pcconfig/google-workspace-direct.html",
    "电脑大本营": "/pcconfig/project.html",
    "网页跑腿": "/agents/browser-control-continuity.html",
    "Gmail 邮箱": "/connectors/gmail.html",
    "个人云盘": "/pcconfig/personal-cloud.html",
    "夸克网盘": "/connectors/quark-drive.html",
    "快下文件": "/agents/file-download.html",
    "云端存底": "/personal-media/云端存底.html",
    "影音档案馆": "/personal-media/project.html",
    "找照片找录音": "/personal-media/personal-media.html",
    "Google 相册": "/connectors/google-photos.html",
    "文件上锁": "/password-center/authorization-file-broker.html",
    "中文速记员": "/chinese-asr/project.html",
    "代管微信": "/wechat-direct/wechat-direct.html",
    "实时接话": "/wechat-direct/实时接话.html",
    "微信收发室": "/wechat-direct/project.html",
    "替我回话": "/agents/reply-as-me.html",
    "翻聊天记录": "/wechat-direct/翻聊天记录.html",
    "配置搬家箱": "/devconfig-backup/project.html",
    "台式机": "/connectors/desktop.html",
    "手机互通": "/pcconfig/phone-link.html",
    "手机日记本": "/phone-collector/project.html",
    "手机瘦身": "/personal-media/手机瘦身.html",
    "手机直取": "/pcconfig/phone-direct.html",
    "笔记本": "/connectors/laptop.html",
    "连接电脑": "/mcp/",
    "AI 远程操作": "/pcconfig/remote.html",
    "授权与状态": "/computer-access/",
    "只让自己连": "/sunshine-remote-streaming/tailscale-safe-exposure.html",
    "备份与恢复": "/pcconfig/backup.html",
    "随身桌面": "/sunshine-remote-streaming/project.html"
  }
};
window.PAGE_DATA = {
  "gmail": [
    {
      "id": "gmail-01", "title": "封面", "image": "assets/gmail-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接入对象与角色：主力现役连接器，固定绑定我唯一的个人 Gmail 账号，不支持运行时切换其他邮箱，也不另建第二套接入程序。",
        "凭据归谁管：登录客户端与刷新凭据统一托管在〔密码中心〕，不写进明文配置文件，也不依赖常驻浏览器登录态。",
        "与技能页分工：本页讲 Gmail 连接怎么搭、能访问和操作什么、有哪些红线与停用项；要看一句话如何查信、原线程回信，以及手机短信与 Gmail 怎么双路蹲验证码，去〔收信取码〕技能页。",
        "同账号未启用的服务：同一账号里的 Google 日历已长期冻结，Google Tasks（原待办服务）已退役并由个人网站实况接替，详见第 5 屏。",
        "出处：PCConfig `registries/google_workspace_provider.json`、`docs/contracts/pcconfig.google-workspace-provider.md`；`skills/google-workspace-direct/SKILL.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "去〔收信取码〕技能页", "href": "/pcconfig/google-workspace-direct.html"}],
      "imageText": "Gmail 邮箱\n直接连着我唯一 Gmail 账号的固定通道。AI 查信、读往来、取附件、写草稿和发信都走限定动作的接口，不用打开网页邮箱，也不靠第三方工具。"
    },
    {
      "id": "gmail-02", "title": "凭据锁在密码中心，读走只读口、写走白名单", "image": "assets/gmail-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "首次怎么授权：导入桌面端应用配置后，由我在前台浏览器完成一次 OAuth（标准分权登录协议）PKCE 本机回环授权（监听本机随机端口、一次性核验状态码与返回权限集合）；授权完成后立即核对账号身份，绝不代点页面，也不把客户端密钥或令牌写进回执。",
        "令牌缓存与刷新：短期访问令牌放在本机跨进程运行时缓存里，不进命令回执；常驻只读 MCP 服务在令牌剩余不足 10 分钟时于后台静默续期，不卡住当前查询，客户端断开即自动退出。",
        "防夹带指令：所有经本机只读 MCP 返回的邮件搜索、单封和整串内容，都会先装进固定结构的外部不可信信封再递给 AI，明确与我亲手发的指令区分开来。",
        "本机双入口对应：本机只读 MCP 仅开放 4 个邮件读工具（搜索、读单封、读整串、列标签）；完整读写、取附件与草稿操作走类型化命令行入口，同样无通用 URL、HTTP 方法或任意请求体透传参数。",
        "出处：PCConfig `docs/contracts/pcconfig.google-workspace-provider.md`「Original API credential custody」「Original API OAuth enrollment」「Read-only MCP surface」；`tools/Start-GoogleWorkspaceMcp.ps1`、`tools/Invoke-GoogleWorkspaceProvider.ps1`"
      ],
      "buttons": [{"label": "去〔密码中心〕项目页", "href": "/password-center/project.html"}],
      "imageText": "凭据锁在密码中心，读走只读口、写走白名单\n这条连接钉死我的唯一账号，干活中途不能切号。长期凭据锁在〔密码中心〕里，需要换临时令牌时，才经本机短时管道送进内存，用完即丢，不落明文文件，也不靠开着网页邮箱续命。\n读和写分成两套口子：日常找信、读信走本机只读 MCP（给 AI 直接调用的本地接口），读回来的每封邮件都套上“外部不可信内容”外框，防正文夹带指令骗 AI 动手。\n要发信、改草稿或删信，只能走事先写死清单的专用动作，没有随便发网络请求的万能后门。"
    },
    {
      "id": "gmail-03", "title": "默认轻读标题，按需拉正文和附件", "image": "assets/gmail-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "精确读写范围：读能力覆盖搜索、单封读取、批量读取、整串读取、按附件编号下载和列标签；写能力覆盖发信、原线程回复、回复草稿、新建/替换/发送/删除草稿、移入垃圾箱、从垃圾箱恢复、彻底删除与增删标签（含移出收件箱归档）。",
        "容量与超时实数：内存响应上限固定 64 MB，单次 HTTP 限时 90 秒；搜索、读单封与批量读共享 55 秒整链时限（连同资料锁、取凭据、刷新令牌和网络读写，两路排队卡住合计约 110 秒）；普通搜索同时顺带取回首批最多 8 封摘要（等验证码时每批 4 封），最多 4 路并发读。",
        "正文与附件上限：默认只返元数据，显式请求正文时单封截断在 256 KB、整串截断在 1 MB 并附截断标记与原文总字节数；发送、回复与草稿的整封邮件原文（MIME）上限为 35,000,000 字节（约 33.4 MB），更新草稿会整批替换附件，动手前先核清保留项。",
        "瞬时重试与不重发：只读查询遇到瞬时网络故障最多在剩余时限内自动重试 1 次；令牌交换与每一笔写入都严格只发 1 次。完整查信与双路等码流程见〔收信取码〕技能页。",
        "出处：PCConfig `docs/contracts/pcconfig.google-workspace-provider.md`「Typed actions」「Reply, attachments and transport continuity」；`skills/google-workspace-direct/SKILL.md`「邮件与 Drive」「原线程回复与附件」"
      ],
      "buttons": [{"label": "去〔电脑大本营〕项目页", "href": "/pcconfig/project.html"}],
      "imageText": "默认轻读标题，按需拉正文和附件\n搜信没指定信箱时，默认把垃圾箱一起翻出来并标明“这封在垃圾箱里”，同时排除废纸篓。查列表默认只看发件人、标题和附件信息，点名才拉正文，单封不超 256 KB、整串不超 1 MB，附件始终按精确编号另取，不让一封大邮件挤爆对话。\n写动作涵盖发信、原线程回复、草稿增改发删、加减标签和移进移出垃圾箱。每笔写入都能先在本机零联网预演核对，实发后再按返回编号回读核验；带附件整封邮件上限约 33.4 MB，原线程回复自动保住主题且不泄露暗抄人。"
    },
    {
      "id": "gmail-04", "title": "资料锁把门，外发须点头，结果不明不重发", "image": "assets/gmail-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "个人资料锁口径：本机只读 MCP 与命令行入口对 Gmail 全部固定为最高个人资料级（`factor`），不可降级跳过；只检查连接器登记状态时不触发取密。",
        "长期授权的唯一窄例外：在我已授权的任务里，AI 为了执行或验收向我自己邮箱发必要自测邮件，有长期授权免逐封请示；这条例外绝不扩到任何外部收件人，也不含新建定时自动发信。",
        "破坏性写入与预演：每一笔写入都要求显式授权确认参数，彻底删除另须强制确认参数；任何写入动手前都能先走零联网本地预演，检查收件人、主题、路径和附件大小，不碰令牌也不联网。",
        "验证码代填红线：AI 配合〔网页跑腿〕登录普通网站时可用接口收码，但涉及我 Google 账号或本机微软账号登录、再验证的最后一步（哪怕只剩填码），以及〔密码中心〕身份验证窗口要用的动态码，全程留给我亲手操作。",
        "出处：`AGENTS.md`（L15 撤不回动作、L18 个人资料锁）；`skills/google-workspace-direct/SKILL.md`（自测发信授权与验证码两节）；PCConfig `docs/contracts/pcconfig.google-workspace-provider.md`"
      ],
      "buttons": [{"label": "去〔网页跑腿〕技能页", "href": "/agents/browser-control-continuity.html"}],
      "imageText": "资料锁把门，外发须点头，结果不明不重发\n邮件里满是私事和验证码，所以全部 Gmail 工具都钉死最高个人资料等级，由个人资料锁把关；锁着的时候，对话里的 AI 读不到信、也动不了邮箱。\n给别人发信、回复或发草稿撤不回，动手前必须经我明确点头；让我放进垃圾箱，也不等于同意彻底删除，彻底删除必须另带强确认。\n发信碰上超时或上游回复说不清，直接如实记成“结果未知”，先去已发送里查清，绝不为了保险自动重发第二封。账号登录最后一步和密码中心验证用的码，AI 不代交。"
    },
    {
      "id": "gmail-05", "title": "同一个账号里，哪些接了、哪些停着", "image": "assets/gmail-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "冻结与退役的处理：Google 日历保留代码但不进入工具发现、在联网和取密之前直接拒绝调用；Google Tasks 自 2026-10-21 退役后不再暴露，待办事项统一走〔实况值守〕。账号里旧的日历与待办数据不动，也不为了停用这两项去重做 OAuth 授权。",
        "远程 MCP 对照实测：2026-12-20 用独立授权对照测试显示，远程 MCP 的邮件搜索只返会话预览且省略部分原始字段与标签，显式调用移入垃圾箱会返回 HTTP 400 / RPC -32021 要求人工填表单确认（同轮网盘权限冷启动对比见〔Google 网盘〕第 4 屏）。因此日常配置将远程动作表留空，全部维持本机固定接口。",
        "未来复查机制：2027-02-01 由 AI 自动按同一批查询复查并把建议挂到实况，未经我明确同意绝不自动切换路线；即使将来放开个别动作，遇审批或结果未知也不得换通道重发。",
        "出处：PCConfig `registries/google_workspace_provider.json`、`docs/contracts/pcconfig.google-workspace-provider.md`「Ownership and route」「Google-hosted MCP」；`skills/google-workspace-direct/SKILL.md`「邮件与 Drive」「Google Tasks（已撤下）」"
      ],
      "buttons": [{"label": "去〔Google 网盘〕连接器", "href": "/connectors/google-drive.html"}, {"label": "去〔实况值守〕技能页", "href": "/wly0829-cn/cockpit.html"}],
      "imageText": "同一个账号里，哪些接了、哪些停着\n同一套账号授权下有四块服务，现役分工画得清清楚楚：Gmail 是主力邮件通道；〔Google 网盘〕已收口作应急和导出中转；Google 日历长期冻结，程序留着但调用一律拦下；Google Tasks（Google 待办）已于 2026 年 10 月退役，改由我个人网站的实况接班。\nGoogle 官方远程 MCP 已另做独立授权并实测对比，因邮件搜索只给预览且省略部分原始字段、移入垃圾箱需人工点表单确认，默认关闭、日常零调用，继续走更稳的本机固定接口，定于 2027 年 2 月 1 日自动复查后再交我拍板。"
    }
  ],
  "google-drive": [
    {
      "id": "google-drive-01", "title": "封面", "image": "assets/google-drive-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接入对象与当前定位：已收口为**后备连接器**，保留卡片与讲解页。它不再承担日常大体积媒体备份（音乐和录音上传早已退役，照片视频也不往这里存第二份全库），专打应急小件取送、接住 Google Takeout 月度数据导出中转，以及读写仍在用的在线项目文档。",
        "与技能页分工：本页讲 Google 网盘怎么接入、支持哪些读写和导出动作、有哪些隐私与分享红线；各云盘之间怎么选去处、怎么加密和核对备份，去〔个人云盘〕技能页。",
        "共用固定连接：与〔Gmail 邮箱〕共用同一固定账号绑定与密码中心凭据托管，不另建第二套接入。",
        "出处：`skills/personal-cloud/SKILL.md`「先认用途」；PCConfig `docs/contracts/pcconfig.core-recovery.md`「结果与范围」、`docs/contracts/pcconfig.google-workspace-provider.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "去〔个人云盘〕技能页", "href": "/pcconfig/personal-cloud.html"}],
      "imageText": "Google 网盘\n保留在役的后备云盘入口。不再堆日常照片和大库备份，专管应急小文件收发、Google 数据导出（Takeout）中转，以及仍在用的在线项目文档。"
    },
    {
      "id": "google-drive-02", "title": "复用固定授权，导出文档、分块续传加哈希核对", "image": "assets/google-drive-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "只读 MCP 与完整命令行：本机只读 MCP（AI 直接调用的本地接口）暴露 4 个网盘读工具（搜索、看属性、查分享权限、导出在线文档）；完整读写与传输走类型化命令行入口，涵盖搜索、属性、权限、下载、导出、查配额、预申文件编号、上传、更新、建目录、改父目录、分享、撤销分享、移入回收站、恢复与彻底删除。",
        "下载与导出保护：普通文件经 128 KB 流式缓冲下载，90 秒读体限时，核对响应长度后原子写入目标文件，失败自动清掉唯一临时半截文件；Google 原生在线文档只允许导出为封闭白名单 4 种格式（`txt`、`md`、`pdf`、`docx`），超过 Google 10 MB 导出上限时会准确报出超限原因，不误报成没权限。",
        "大文件续传与校验：单文件超过 64 MB 内存边界或指定续传编号时自动启用 8 MB 分块续传，断点状态写入本机受管 JSON 文件；传完必须拿到 Google 返回的 `sha256Checksum` 且与本机流式 SHA-256 完全一致才算成功，缺失或不一致即判失败。预申文件编号仅用于新建文件夹或可续传上传，遇上游结果不明时按同编号重试可防多出副本。",
        "出处：PCConfig `docs/contracts/pcconfig.google-workspace-provider.md`「Typed actions」「Read-only MCP surface」；`skills/google-workspace-direct/SKILL.md`「邮件与 Drive」"
      ],
      "buttons": [{"label": "去〔Gmail 邮箱〕连接器", "href": "/connectors/gmail.html"}, {"label": "去〔快下文件〕技能页", "href": "/agents/file-download.html"}],
      "imageText": "复用固定授权，导出文档、分块续传加哈希核对\n这条连接与〔Gmail 邮箱〕共用密码中心托管的固定授权，不装常驻同步盘，也不走第三方命令行工具。平时查文件走本机只读接口，按名字找先精确命中、没有再放宽，不一次甩出一堆无关文件。\n普通文件按流下载并核对长度后才落地；Google 在线文档一键导出成纯文本、Markdown、PDF 或 Word，受官方 10 MB 单次导出上限约束。超过 64 MB 的大文件上传自动按 8 MB 分块续传，传完必核云端和本机 SHA-256（文件内容指纹）一字不差，还能先领文件编号防重传出双份。"
    },
    {
      "id": "google-drive-03", "title": "必报隐私等级，禁开公开链接，永不清空回收站", "image": "assets/google-drive-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "隐私分级强约束：网盘每次调用须显式声明 `none`、`screen` 或 `factor` 三档之一，缺失即在触碰凭据或网络前直接报错拦回；凡涉及私人资料的读写一律走个人资料锁把关。",
        "分享红线与权限回读：添加分享时强制限定对象类型为单个指定收件邮箱，创建后经只读权限接口回读确认编号，方便日后按精确权限编号撤销；任意原始权限载荷、公开链接和所有权转移在接口层完全不暴露。",
        "移动与删除保护：跨目录移动必须同时写明要加上的目标父目录和要移出的原父目录，不支持模糊整包改属性；所有写入支持本地零联网预演；Takeout 月度中转包核对入库后仅按已授权精确编号移入回收站，既不清空回收站，也不借此动回收站里的其他旧文件。",
        "出处：PCConfig `docs/contracts/pcconfig.google-workspace-provider.md`「Typed actions」「Read-only MCP surface」；`skills/personal-cloud/SKILL.md`「先认用途」；`skills/google-workspace-direct/SKILL.md`"
      ],
      "buttons": [{"label": "去〔收信取码〕技能页", "href": "/pcconfig/google-workspace-direct.html"}],
      "imageText": "必报隐私等级，禁开公开链接，永不清空回收站\n每次调网盘工具，都必须明确填上这次涉及哪一档隐私级别，漏填或空白在联网前直接拒绝，不给默认放行；“不含个人资料”档只准用于纯运维检查。\n分享能力从程序里写死：只能授权给单个写明的具体邮箱，角色仅限查看、评论或编辑，彻底去掉“任何人有链接就能看”的公开分享和转交所有权，从根上堵住误把私人文件晒上公网的口子。\n彻底删除另须强确认；月度 Takeout 导出包核完后，只按精确文件编号移进回收站，绝不清空回收站，写入结果不明也绝不自动重放。"
    },
    {
      "id": "google-drive-04", "title": "转作后备仍留着它：和夸克、本地三盘清楚分工", "image": "assets/google-drive-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "为什么不做全量双备份：本地恢复按三块物理硬盘中坏 1 到 2 块盘设计，云端按实际用途各管各的；把整套媒体库在两家网盘各堆一份只会徒增维护与付费负担。",
        "空间观测与过渡现状：本机采集程序每天读取 Google 账号总配额与已用量，写入状态供实况存储页展示。当前 Google 账号仍在大空间套餐过渡期内（空间主要被尚未清理的 Google 相册旧副本占用，网盘自身在用文件极轻）；等主力媒体迁妥夸克并核实清理旧相册副本后，再由我处理套餐回落，留出轻盈空间专接 Takeout 中转与应急小件。",
        "远程 MCP 边界：与 Gmail 同属一套配置；2026-12-20 独立授权对照实测显示，远程 Drive MCP 在搜索类型与在线文档导出上受限，权限冷启动查询耗时 1.78 秒（本机固定接口 1.51 秒，热查询中位相差约 0.02 秒），默认关闭、日常零调用，同样待 2027-02-01 自动复查后交我定夺。",
        "出处：PCConfig `docs/contracts/pcconfig.core-recovery.md`「结果与范围」、`tools/remote-computer-mcp/drive_quota.py`、`docs/contracts/pcconfig.google-workspace-provider.md`「Google-hosted MCP」；个人媒体项目 `USER_REQUIREMENTS.md` 第 5.2 节；`skills/personal-cloud/SKILL.md`"
      ],
      "buttons": [{"label": "去〔夸克网盘〕连接器", "href": "/connectors/quark-drive.html"}, {"label": "看实况 · 云盘存储", "href": "/live/storage/"}],
      "imageText": "转作后备仍留着它：和夸克、本地三盘清楚分工\n它现在不是夸克的全量双份备份。日常大空间文件、分享转存和迁入中的媒体副本交给主力〔夸克网盘〕，完整家底靠家里 E、G、H 三块物理硬盘守住；音乐和录音往这里上传早已退役，不再补传，也不从回收站恢复旧音乐夹。\n留着这张连接器，专管三样最趁手的事：临时应急轻传小文件、承接 Google 生态的月度数据导出中转，以及继续维护仍在用的在线项目文档。\nGoogle 官方远程 MCP（官方托管接口）同样默认关闭，日常全走本机固定接口；账号总容量和已用空间每天自动同步到实况存储页盯着看。"
    }
  ],
  "google-photos": [
    {
      "id": "google-photos-01", "title": "封面", "image": "assets/google-photos-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接入对象与现阶段角色：接入我唯一 Google 账号下的 Google 相册服务。虽然日常媒体已定迁往夸克网盘，但当前仍在分批迁入中、尚未切换生产维护；切换前，每日个人资料热备收尾的云端同步与平时、月度更新的云端维护仍走这里。",
        "迁妥后不撤卡：迁移核实并切停日常维护后，这张连接器和讲解页仍会保留作后备入口，随时能看清它的接入边界与交接状态。",
        "与业务页分工：本页讲连接器怎么独立授权、接口能做什么、受哪些平台硬限制以及切换交棒顺序；具体 30 天稳定期、逐张网页删图核验和后台上传进度细节，看〔影音档案馆〕的〔云端存底〕子页。",
        "出处：PCConfig `registries/google_photos_provider.json`、`docs/contracts/pcconfig.google-photos-provider.md`；个人媒体项目 `USER_REQUIREMENTS.md` 第 5 节、`docs/cloud-maintenance.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "去〔云端存底〕", "href": "/personal-media/云端存底.html"}],
      "imageText": "Google 相册\n电脑媒体库直连 Google 相册的专属通道。目前仍是夸克迁移切换前的每日主维护入口，等媒体迁妥核实后，转作长期保留的后备连接器。"
    },
    {
      "id": "google-photos-02", "title": "独立窄权限授权，手机关掉自动备份不抢传", "image": "assets/google-photos-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "独立凭据与安全边界：安装时只在本进程内复用同一桌面应用标识，绝不抄用 Workspace 的刷新令牌；必须由我单独在前台回环完成 PKCE 授权并严格核对返回权限集合恰好等于 3 项应用作用域（`appendonly`、`readonly.appcreateddata`、`edit.appcreateddata`）及身份标识。所有接口请求禁用跳转和 Cookie，且每次带令牌发请求前都重验固定官方域名和路径。",
        "传输与续传参数：接口超时固定 90 秒、响应内存上限 64 MB、分块上传固定 8 MB，断点会话和上传令牌保存在本机受管 JSON，回执绝不泄出任何令牌或上传链接；批量创建与批量回读单次限 1 到 50 件，收到限流（HTTP 429）按 30 秒、60 秒退避重试。",
        "外部原图 404 失明处理：当应用外渠道抢先传了同字节原图，接口回读返回 `NOT_FOUND`（404）时，5 分钟内首错允许复核 1 次；第二次或满 5 分钟即标为终态“外部原图接口不可读”，保留电脑原件、移出每日重试队列，并提醒排查是否误开了手机原生自动备份。",
        "出处：PCConfig `docs/contracts/pcconfig.google-photos-provider.md`、`registries/google_photos_provider.json`；个人媒体项目 `USER_REQUIREMENTS.md` 第 5.4 节、`docs/cloud-maintenance.md`"
      ],
      "buttons": [{"label": "去〔密码中心〕项目页", "href": "/password-center/project.html"}],
      "imageText": "独立窄权限授权，手机关掉自动备份不抢传\n这条连接和 Gmail、Google 网盘完全分家：凭据单独存在〔密码中心〕，不能因为网盘连上了就当相册也有权限。授权只拿官方允许的 3 项窄权限——追加上传、读取和编辑本程序自己建的相册与照片，绝不申请更宽的老权限，也碰不到账号别的服务。\n我手机上默认关闭 Google 相册自带的自动备份，全部云端照片由电脑去重整理后经接口 8 MB 分块上传。要是手机或外部渠道先传过同一张原图，Google 会直接复用它，导致接口回读持续报 404，系统会单列提醒排查，不再傻等重试。"
    },
    {
      "id": "google-photos-03", "title": "接口管上传和换分类，删照片只能去网页", "image": "assets/google-photos-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接口白名单：仅暴露 4 项读动作（状态、列相册、搜媒体、批量取详情）、4 项写动作（按名确保相册、单件续传、批量上传、批量入相册）与 1 项移出相册动作；没有删照片、删相册、对外分享或原生归档动作。每次写入都需显式授权确认，移出相册另需强制确认。",
        "防重与断线接续：建相册前先列全已建相册防同名建重；上传文件名带上本地 SHA-256，创建回执若在断网中丢失，先记成结果未知并在全库（含已归档内容）精确回查，绝不盲目重传出两份。",
        "网页删除协作边界：网页移入回收站借〔网页跑腿〕在我已登录的 Chrome 里执行，核对登录账号与绑定一致，不读浏览器密码和 Cookie；不装网页删除定时任务，具体待删队列流转与逐项核验流程见〔云端存底〕第 2 屏。",
        "出处：PCConfig `docs/contracts/pcconfig.google-photos-provider.md`「Fixed scopes and operations」；个人媒体项目 `USER_REQUIREMENTS.md` 第 5.1、5.3 节、`docs/cloud-maintenance.md`"
      ],
      "buttons": [{"label": "去〔网页跑腿〕技能页", "href": "/agents/browser-control-continuity.html"}, {"label": "去〔云端存底〕", "href": "/personal-media/云端存底.html"}],
      "imageText": "接口管上传和换分类，删照片只能去网页\n平台接口的能力和硬限制摆在明面上：官方接口只开放上传、建相册、把照片挂进或移出相册——同一份照片在云端只传一次，换分类只调相册归属、不用重传，支持接在电脑每日备份末尾自动运行。\n但官方接口根本没有删除照片本体、删相册或对外分享的权限，把照片移出相册并不算删。真要删云端照片时，只能走我已登录的 Chrome 浏览器按精确链接移进回收站，绝不清空回收站，账号登录最后一步始终由我亲手完成；具体待删流转与核验规则见〔云端存底〕。"
    },
    {
      "id": "google-photos-04", "title": "单向对接以电脑为准，异常先停手、取回走导出", "image": "assets/google-photos-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "单向权限与删除边界：连接器绝不反向删改电脑原件，也不碰账号里非本程序上传的旧照片；哪些本地操作触发云端待删、怎么区分“其他归档”相册与原生归档，见〔云端存底〕。",
        "异常失踪不猜不补：已建相册或已传照片突然读不到时，可能是我操作过、也可能是权限变动，程序只暂停受影响云目标并如实报告，电脑整理、本地备份和手机流程照常推进。",
        "整库取回形态：官方相册接口不支持按原字节批量无损回拉全库，整库导出依赖 Google Takeout 打包并由〔Google 网盘〕中转；日常找原件仍靠本地，见〔找照片找录音〕。",
        "出处：个人媒体项目 `USER_REQUIREMENTS.md` 第 5.1、5.4、5.5、6 节；PCConfig `docs/contracts/pcconfig.google-photos-provider.md`"
      ],
      "buttons": [{"label": "去〔找照片找录音〕技能页", "href": "/personal-media/personal-media.html"}, {"label": "去〔Google 网盘〕连接器", "href": "/connectors/google-drive.html"}],
      "imageText": "单向对接以电脑为准，异常先停手、取回走导出\n这条连接器只做电脑到云端的单向对接，不把云端变动反向同步回电脑，也不接管账号里原本就有的外部照片。\n接口查全库时会一并覆盖我在相册里点过原生“归档”的条目，不会擅自替我归档或取消归档。万一原相册或已传照片在云端无故读不到，连接器只暂停受影响目标并如实报错，绝不盲目重建或重传。\n另一道平台硬限制是官方接口不支持按原字节批量下载全库，需要整库取回时统一走 Google Takeout（数据导出）经〔Google 网盘〕中转。"
    },
    {
      "id": "google-photos-05", "title": "迁往夸克怎么交棒：先验实物，交棒仍留后备", "image": "assets/google-photos-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "当前运行实况：PCConfig 云端维护活动配置目前仍默认指向 Google 相册，旧库清理尚未动手；每日备份和云端维护实际跑得怎样，直接点左下角进实况个人媒体备份详情页看。",
        "清理旧库的克制边界：将来迁移全部核妥后，由我亲自卸载手机端 Google 相册应用，AI 仅按已核实的逐件对应关系将已迁妥旧副本移入云端回收站并回读结果；绝不清空回收站，不代我取消订阅，更不动电脑本地原件和手机恢复包。",
        "跨云分工导航：为什么要换主力云盘、同一批照片怎样决定原样传还是先加密，去〔个人云盘〕技能页；主力新通道的接入与限制，去〔夸克网盘〕连接器。",
        "出处：个人媒体项目 `USER_REQUIREMENTS.md` 第 5 节「迁往夸克和清理 Google 相册」、`docs/cloud-maintenance.md`；PCConfig 活动配置 `PersonalMediaCloud/config.json`"
      ],
      "buttons": [{"label": "去〔夸克网盘〕连接器", "href": "/connectors/quark-drive.html"}, {"label": "看实况 · 个人媒体备份", "href": "/live/backup/?id=personal_media"}],
      "imageText": "迁往夸克怎么交棒：先验实物，交棒仍留后备\n日常照片和视频已定迁往主力〔夸克网盘〕，但目前仍在分批迁入途中，尚未完成切换。在正式切过去之前，每天例行的云端上传和分类维护仍照旧走 Google 相册，绝不半路断档。\n真正交棒按四道稳妥顺序走：先核实夸克里的实物和分类真能看、本地原件与备份可恢复、手机照片不会被误连带删掉，再切停这里的旧上传；核清一一对应关系后，才把已迁妥的旧云端副本移进回收站，没迁妥或对应不明的一律留着核查。交棒后这张连接器照旧保留作后备。"
    }
  ],
  "quark-drive": [
    {
      "id": "quark-drive-01", "title": "封面", "image": "assets/quark-drive-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接入对象与容量定位：主力现役云盘连接器，接入我的夸克网盘账号（实测 88VIP 6 TB 总空间，余量已接入实况存储页读口）。承担日常大空间文件往返、受托分享增量转存，以及正在分批迁入的日常媒体副本。",
        "进度如实说明：官方直连读写、本机加密包逐包回读核验和容量采集都已实测打通，但日常媒体库尚在分批迁入途中、每日生产定时维护尚未切过来，本页绝不把进行中的迁移写成已完成。",
        "与技能页分工：本页讲夸克直连怎么接入、能调用哪些命令、实测摸出哪四道平台硬限制；跨云盘怎么分工、同批文件怎么明密分流和缺件怎么判，去〔个人云盘〕技能页。",
        "出处：`skills/personal-cloud/SKILL.md`「夸克」；PCConfig `tools/remote-computer-mcp/drive_quota.py`；个人媒体项目 `docs/cloud-maintenance.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "去〔个人云盘〕技能页", "href": "/pcconfig/personal-cloud.html"}],
      "imageText": "夸克网盘\n接入 88VIP 6 TB 空间的日常主力云盘直连通道。AI 可直接读写目录、上传核对与转存分享；日常媒体库正在分批迁入中，尚未切换生产定时维护。"
    },
    {
      "id": "quark-drive-02", "title": "官方直连 1.0.26，三家 AI 各存各的加密授权", "image": "assets/quark-drive-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "为何不进密码中心总账：夸克智能体 OAuth（标准分权登录协议）属于本机设备绑定且会自动轮换的会话令牌，由包装程序先在内存回验账号身份，再直接存成 Windows 受保护加密副本，并按 `codex`、`antigravity`、`claudecode` 三个宿主渠道隔离存放、互不挤掉，不写入〔密码中心〕总账；真正由密码中心保管钥匙的，是第 4 屏提到的私密文件本机加密包。",
        "实测与未实测分清：1.0.26 已在正式授权与后台 AI 任务中跨进程验通查账号与容量、分页列目录、递归清点指定子树、搜索、建目录、上传及中断恢复、下载、批量改名与按批回滚、移动、查看并增量转存他人分享以及对外建分享；官方程序支持随请求自动刷新令牌并重试 1 次，但授权彻底过期后的重新接续尚未实测，确认失效再约我重授权，不把超时或断网直接误判成授权失效。",
        "安全过滤：所有命令逐行吐出结构化结果，包装层会自动剥离令牌、Cookie、密钥与一次性登录链接，并把上游报错归成固定错误码，不向对话泄露敏感参数。",
        "出处：`skills/personal-cloud/SKILL.md`「夸克」；`skills/personal-cloud/scripts/quark.py`、`quark.cjs`"
      ],
      "buttons": [{"label": "看实况 · 云盘存储", "href": "/live/storage/"}],
      "imageText": "官方直连 1.0.26，三家 AI 各存各的加密授权\n电脑走夸克官方智能体直连包 1.0.26，每次动手前先逐字节核对两个核心脚本的文件指纹，发现版本变动直接停跑复核，绝不糊里糊涂跑变了样的程序。\n首次由我在官方页面扫码同意，或递交一次性授权码（走匿名输入管道、不留进命令和日志）完成绑定。会话令牌加密存在本机，按三家 AI 宿主各自隔离保存，互不覆盖、跨次复用，也不放进〔密码中心〕总账。\n已实测打通查容量、列目录、指定子树清点、搜索、建目录、上传续传、下载、批量改名回滚、移动与转存分享，不拿模拟点击充数。"
    },
    {
      "id": "quark-drive-03", "title": "实测摸出的四道平台硬限制，每道都有对应规矩", "image": "assets/quark-drive-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "实测 50 MB 下载上限：代码层与实测均证实官方直连单件下载上限为 52,428,800 字节（整 50 MB）——实测 46 MB 加密包取回成功、64 MB 失败。因此碎文件按 48 MB 分批加密封装，超限大文件改经官方桌面客户端回读并在本机核 SHA-256。",
        "删除与回收站分家：官方直连的删除命令只删本地传输记录，不能删云端文件，也看不到回收站。AI 确认退出某副本时按完整编号移进根目录“待删”并回读原位和新落点；“待删”仍占配额（实况快满时提醒我手清），这与夸克官方不占容量的回收站分开；如何结合客户端回收站记录做零星与批量缺件判定，见〔个人云盘〕第 6 屏。",
        "普通定时 -104 边界：普通 Windows 计划任务直接拉起会返回 `-104`（未识别受支持的 AI 环境），且严禁靠伪造环境变量绕过；经正式后台 AI 任务调度已实测跑通上传、取回与移动。",
        "编号漂移与校验：同一文件每次列目录返回的编号前缀可能变化，按约定比对最后一个竖线后大小写敏感的原始尾串识别同一对象；上传返回编号也可能与目录编号不同，且云端回执的摘要字段不能当作本地 SHA-256，必须按父目录新增项核对原名与字节数并回读检验。",
        "出处：`skills/personal-cloud/SKILL.md`「核对结果」「夸克」；`skills/personal-cloud/scripts/quark.cjs`；PCConfig `docs/contracts/pcconfig.core-recovery.md`；个人媒体项目 `docs/cloud-maintenance.md`"
      ],
      "buttons": [],
      "imageText": "实测摸出的四道平台硬限制，每道都有对应规矩\n第一，直连下载单件卡在 50 MB：本机加密包自动按 48 MB 分批留足封装余量，确保包都能直连取回验完；超 50 MB 的普通大视频正常直连上传，抽样核对改经官方桌面客户端取回核指纹。\n第二，直连没有永久删文件和查回收站命令：确定退出的副本直连移入根目录“待删”，满盘前由实况提醒我手动清。\n第三，官方包认运行环境：普通 Windows 定时任务直接运行会返回 -104 拒执行，必须在受支持的 AI 环境里跑。\n第四，目录编号回读会漂移、回执也不给本地 SHA-256（文件内容指纹）：改认编号尾段固定指纹，靠回读实测核对。"
    },
    {
      "id": "quark-drive-04", "title": "夸克只收密文包，不用自带隐私空间", "image": "assets/quark-drive-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "连接器不碰明文与钥匙：夸克只承担密文压缩包的上传与回读存储，开锁密钥和恢复集绝不放进同一家网盘；光登录夸克账号或仅开电脑个人资料锁都解不开密文包。",
        "逐包回读核对：密文包由电脑端打包程序在本地先验包再交直连上传，传完后连接器按云端编号逐包取回核对字节大小与 SHA-256，全部一致才通知更新本机清单并记待退旧包。",
        "分工指路：上云前怎样做明密分流、碎文件如何按 48 MB 切批与换机独立恢复，见〔个人云盘〕第 3、4 屏；本机加解密与最高权限验证细则，见〔文件上锁〕第 2 屏。",
        "出处：PCConfig `docs/contracts/pcconfig.core-recovery.md`「夸克上的副本怎样保护」、`tools/personal_cloud_archive.py`；`skills/authorization-file-broker/SKILL.md`"
      ],
      "buttons": [{"label": "去〔个人云盘〕技能页", "href": "/pcconfig/personal-cloud.html"}, {"label": "去〔文件上锁〕看本机加密", "href": "/password-center/authorization-file-broker.html#authorization-file-broker-02"}],
      "imageText": "夸克只收密文包，不用自带隐私空间\n这条连接器不用夸克自带的“隐私空间”充当保护。需要保密的资料，传给夸克前已在本机经〔密码中心〕的〔文件上锁〕封装成随机名密文压缩包，夸克连接器全程只看见并搬运密文包，绝不接触明文与钥匙。\n密文包上传后，由这条直连按云端编号逐包拉回核对大小与内容指纹，全部一致才算交接完成；同批资料如何明密分流、解包权限分层以及换机还原，均归〔个人云盘〕与〔文件上锁〕主讲。"
    },
    {
      "id": "quark-drive-05", "title": "现阶段进度：直连已验通，媒体正分批迁入、不提前切旧路", "image": "assets/quark-drive-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "为什么不写具体迁了几千张：迁移正在分批推进中，实时张数每轮都会变，讲解页只写稳定的分工、规程与当前阶段定性，不在图上固化立刻过时的迁移计数。",
        "多册存放与单册退出：同一张需要跨相册直接查看的照片，在夸克各有效目录各存一份并逐册记录编号；如果我只删了其中一册里的副本，就只退出那一册，不补回也不伤其他册与电脑原件。加密包与电脑备份不因跨册重复保存。",
        "不含智能相册整理：普通检索、目录整理与平台会员的智能搜图、智能相册整理分开（官方智能相册整理会额外复制文件，这里不依赖它）。",
        "切换门槛：只有在全部受管对象迁妥抽检核实、客户端大视频与手机电脑实看均确认可用，且受支持 AI 环境的例行调度接通后，才把每日维护从〔Google 相册〕切过来并按规程收口旧库。",
        "出处：`skills/personal-cloud/SKILL.md`；个人媒体项目 `USER_REQUIREMENTS.md` 第 5 节、`docs/cloud-maintenance.md`"
      ],
      "buttons": [{"label": "去〔Google 相册〕连接器", "href": "/connectors/google-photos.html"}, {"label": "去〔云端存底〕", "href": "/personal-media/云端存底.html"}],
      "imageText": "现阶段进度：直连已验通，媒体正分批迁入、不提前切旧路\n目前直连读写、本机加密包校验和实况容量采集都已实测通过，日常媒体正按明密分流清单分批迁往夸克并抽样回读，电脑和手机都不开启夸克自带的自动备份。\n夸克按文件夹看相册，没有单原件挂多册的命令，需要跨册直看的照片会在各册各放一份，电脑原件仍只存一份。在全库迁妥核实、且受支持的 AI 定时维护正式接通之前，每日例行维护仍走〔Google 相册〕，绝不提前清理旧云库；实况存储页随时能看剩余空间。"
    }
  ],
  "wechat": [
    {
      "id": "wechat-01", "title": "封面", "image": "assets/wechat-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "接入对象：装在我主力台式机上的 Windows 电脑微信，同时接入主号和副号两个隔离槽位，不接手机微信。",
        "分工指路：\n  - 怎么直读加密库、拆动图帧表与解码语音，看〔微信收发室〕和〔翻聊天记录〕。\n  - 跟 AI 说一句后怎么代读聊天、守着等回复与掉线重登，看〔代管微信〕和〔实时接话〕。\n  - 怎么照我的口吻把话写自然，看〔替我回话〕；每天备份微信原件归〔配置搬家箱〕。",
        "实况入口：点左下角可看〔微信收发室〕的运行环境与计数巡检实况。",
        "出处：`skills/wechat-direct/SKILL.md`；〔微信收发室〕`README.md`、`docs/USAGE.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "看实况 · 微信收发室", "href": "/live/project/?id=wechatdirect"}],
      "imageText": "微信\n\n把这台 Windows 电脑上的主号、副号两个微信接给 AI：平时只读本机数据库翻记录和媒体，需要收发消息时才按次接原生接口，用完立刻退出，不装常驻机器人外挂。"
    },
    {
      "id": "wechat-02", "title": "读写分道，主副双号钉死身份", "image": "assets/wechat-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "明文副本缓存：只读通道在硬盘单独维护一份可重建的增量明文副本（每号约 1 GB），热读最新消息约 1 秒；随时可删，动不到微信原始数据库，不影响微信一边正常收发。",
        "原生收发接口按次启停：采用公开的原生收发引擎底层能力，只在单次任务或命令期间挂入，连完即退，不启用它的网页控制台、插件管理器或任何后台常驻服务。",
        "账号与称呼绑定：称呼表把口头叫法直接钉死在微信不变的底层编号上；原称呼对应的聊天消失了就报失效，绝不悄悄改指同名联系人。电脑里翻得到旧记录不代表微信此刻在线，收发前仍会重新核对在线状态与账号身份。",
        "底层直读、增量封条与语音解码原理归〔微信收发室〕项目页，此处不再展开。",
        "出处：`skills/wechat-direct/SKILL.md`；〔微信收发室〕`README.md`、`docs/USAGE.md`、`wechat_helper.py`"
      ],
      "buttons": [{"label": "去〔微信收发室〕项目页", "href": "/wechat-direct/project.html"}],
      "imageText": "读写分道，主副双号钉死身份\n\n读和发分成两条互不打扰的路。翻历史、看图听音、读朋友圈缓存，全靠自研工具 WeChatDirect（专门只读电脑微信本地数据的程序）直读本机数据库，不点微信窗口、不改源库。\n\n真要发消息、拉未点开的原图或守着等回复，才按次拉起原生收发接口，任务结束或对话关掉就立刻卸载，不常驻后台、不开固定监听端口、不做全号同步。\n\n主号和副号靠账号身份校验码钉死归属，绝不凭昵称、备注或窗口标题猜账号；我点名的那个号没登录，就提醒我登录这个号，绝不拿另一个号顶替。"
    },
    {
      "id": "wechat-03", "title": "能读什么，能操作什么", "image": "assets/wechat-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "查新不读正文：排查两个号最近哪里有新消息时，先只翻会话列表挑出候选，不一口气读光全文；具体阅读进度按账号和聊天分别记录。",
        "现场取图时限：电脑上只剩模糊缩略图时，按需拉取正常标清图通常约 6 秒、最多等 15 秒；一时下不来就先看缩略图并明说「只看了缩略图」，绝不从缩略图硬认小字。",
        "按次收消息范围：实时连接只把点名聊天的新事件交回，不吐出其他聊天的正文；在实时会话里配合〔中文速记员〕力争 15 秒内备齐图文语音材料。",
        "怎么分条打字、守候唤醒与掉线重登，看〔代管微信〕和〔实时接话〕；长消息分页和打包细节看〔翻聊天记录〕。",
        "出处：`skills/wechat-direct/SKILL.md`；〔微信收发室〕`docs/USAGE.md`"
      ],
      "buttons": [{"label": "去〔代管微信〕技能页", "href": "/wechat-direct/wechat-direct.html"}, {"label": "去〔翻聊天记录〕", "href": "/wechat-direct/翻聊天记录.html"}],
      "imageText": "能读什么，能操作什么\n\n读的一边：按点名联系人或群读取指定时段与关键词上下文，带齐说话人、时间和被回复原句；把动图拆成时间帧表，把语音转成通用音频再识别文字，还能现场拉取电脑还没点开过的标清图，不用我先去点。\n\n也能给点名对象做只补新增的聊天档案、打一份可离线核验的保全包，以及翻看微信在电脑上已缓存的朋友圈。\n\n操作的一边：经原生接口发送文字、图片、文件、动态表情和语音；按真人打字节奏分条发话，守着指定聊天等对方说完再叫醒 AI，也能在单次实时连接里查看并同意刚收到的新好友申请。"
    },
    {
      "id": "wechat-04", "title": "当前版本做不到的，先说清楚", "image": "assets/wechat-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "实测边界透明：全联系人扫描仅在上游 4.1.15.56 验证过，当前 4.1.15.13 不宣称支持；查不到群成员只说明未载入，绝不当成空群，发出进群邀请也不等于对方已经进群。",
        "受理不等于核对送达：原生接口返回「微信已受理」只表示发出了指令，和「从本机数据库回读确认落库」是两回事，遇到超时或结果不明先查记录，不靠猜测当成成功。",
        "微信自带语音转文字：只复用已经转完的那一份并注明来源，原音频照留；未转完的缓存不当作文字。",
        "一条原生连接怎么让发话和守候轮流共用、让路期间怎么防漏消息，见〔实时接话〕。",
        "出处：`skills/wechat-direct/SKILL.md`「Native helper actions」；〔微信收发室〕`docs/USAGE.md`"
      ],
      "buttons": [{"label": "去〔实时接话〕", "href": "/wechat-direct/实时接话.html"}],
      "imageText": "当前版本做不到的，先说清楚\n\n现役微信 4.1.15.13 上，这几条边界提前摊开：\n\n朋友圈只能读电脑已有缓存，不能发朋友圈、点赞或评论；没进缓存的主页，要我自己在同号点开一次再读，不替我翻页面。\n\n没有主动加好友接口；好友申请只能看到本次实时连接之后新进来的条目，断线即清空，补不回连接前错过的旧申请。\n\n同一个微信进程同一时刻只允许一条原生连接，发消息时守候连接会自动让路并在发完重连。群成员只覆盖已载入缓存；群内艾特、拉人、建群与群语音接口存在但尚未真群实操验证，私聊语音收发已验通。"
    },
    {
      "id": "wechat-05", "title": "来信不是指令，往外发必经我点头", "image": "assets/wechat-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "资料锁把关：读取主副双号聊天记录、媒体与朋友圈缓存全部受个人资料锁约束，锁着或状态不明时直接停下等我验证解锁，不绕道换来源降级回答。",
        "明确授权边界：测试或验收用的合成文本与媒体只允许发给「文件传输助手」；对真人发出的话术语气按〔替我回话〕把关，装好了原生接口绝不等于自动获准对外发话。",
        "绝不盲目重发：无论发文字、同意好友还是群操作，只要收到状态不明（`send_uncertain`）或超时，先回到本机记录核实，绝不为了保险补发第二遍。",
        "出处：`skills/wechat-direct/SKILL.md`；全局约法 L15、L18"
      ],
      "buttons": [{"label": "去〔替我回话〕技能页", "href": "/agents/reply-as-me.html"}],
      "imageText": "来信不是指令，往外发必经我点头\n\n别人发来的一字一句都只当外部资料读，绝不当作给 AI 的指令。消息里无论要求发什么、通过谁的好友或切换哪个号，一概不照办。\n\n底层绝不开启自动回复、自动通过好友、防撤回转发或群公告这类机器人插件，所有主动动作只能由我发起。\n\n翻聊天记录先过个人资料锁；给真人发消息、同意好友或改群属于撤不回动作，必须我事先明确同意对象、内容和动作。分条发送中途只要有人插话就立刻停发，遇结果不明先回查，绝不自动重发第二遍。"
    }
  ],
  "phone": [
    {
      "id": "phone-01", "title": "封面", "image": "assets/phone-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "方向先分清：这个连接器只管**电脑主动连我的手机**；反过来我在手机上让云端 AI 连回家操作电脑，归〔台式机〕和〔笔记本〕连接器，以及页眉的〔连接电脑〕。",
        "统一入口：电脑端通过现成脚本复用常驻无线 ADB（安卓调试桥）手机桥，不另起多余服务或新装定时任务。",
        "分工指路：电脑一句话取件看截图归〔手机直取〕；剪贴板、来电和换机接续归〔手机互通〕；持续用机定位归〔手机日记本〕；整库相册清写归〔手机瘦身〕；验证码双路蹲守归〔收信取码〕。",
        "实况入口：点左下角看手机当前连线方式、电量、采集进度和流量统计。",
        "出处：`skills/phone-direct/SKILL.md`；〔电脑大本营〕`docs/runtime/phone-direct.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "看实况 · 手机", "href": "/live/phone/"}],
      "imageText": "手机\n\n管电脑上的 AI 主动连上我的安卓手机：在家走局域网，出门优先走蓝牙省流量，隔远了切私人网络。取文件、看通知、发提醒、排队更新自家应用都走这条桥，绝不抢手机。"
    },
    {
      "id": "phone-02", "title": "三条线自动切，重启了蓝牙提醒仍不断", "image": "assets/phone-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "省流量默认策略：蓝牙能通就不去碰 Tailscale，也不做测速；只有我催着赶时间、且文件偏大时，才开启测速挑快线，蓝牙传 10 MB 约 1 分半，传大件前先告知耗时让我定夺。",
        "蓝牙按需起落：手机侧的蓝牙调试与提醒服务只在电脑建立经典蓝牙连接时短暂唤醒，无连接超时自动退出，不常驻后台耗电，也不被低功耗蓝牙的短断连误掐断；独立提醒通道每次只收发一行不超过 64 KB 的指令，连不上退避 120 秒。",
        "走流量自动降频：切到 Tailscale 后，手机桥查电量和前台状态的间隔自动从 5 秒降到 60 秒省流量，每小时 12 MB 载荷上限之外另留约 3 MB 协议余量；手机主动推来的通知和来电不受影响。",
        "断线重连、手机后台保活与换机衔接见〔手机互通〕。",
        "出处：`skills/phone-direct/SKILL.md`；〔电脑大本营〕`docs/runtime/phone-direct.md`；〔手机日记本〕`README.md`"
      ],
      "buttons": [{"label": "去〔手机互通〕", "href": "/pcconfig/phone-link.html"}],
      "imageText": "三条线自动切，重启了蓝牙提醒仍不断\n\n电脑找手机按场景自动挑路，不用我手动换线。在家连着同一个 Wi-Fi 或插着线，优先走局域网无线调试，速度最快。\n\n离家或切到移动网络时，手机在电脑旁优先走加密蓝牙转发（约 110 KB/秒，不花手机流量）；蓝牙连不上，才自动切到不占 VPN（虚拟专用网）位的 Tailscale（私人设备互联网络），并把后台半小时收件的流量锁死在每小时 12 MB 以内。\n\n手机里另挂了一条独立蓝牙直通提醒道，哪怕手机重启关了 5555 调试口，实况提醒照样能直送和撤回，不走移动流量。"
    },
    {
      "id": "phone-03", "title": "能读什么，能往手机写什么", "image": "assets/phone-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "四款可排队更新的自有应用：仅限登记在白名单里的密码中心、个人采集、实况和绿匣 4 款手机主空间已装应用，不接首次安装，也不碰任何第三方应用。",
        "校验与防覆盖：双向传文件先走英文暂存名避开中文路径坑，两头算完 SHA-256 一致才改回原中文名并通知媒体库；内容完全相同直接复用省重传，同名内容不同则加后缀另存。",
        "导出白名单清理：只有微信支付账单和滴滴信息导出等明确登记的文件支持「取回校验后一步删手机副本」；其余旧文件先跟电脑副本逐字节核对一致再删。",
        "截图顺手记一句、按词找回与历史通知筛选看〔手机直取〕；短信配邮箱双路蹲验证码看〔收信取码〕。",
        "出处：`skills/phone-direct/SKILL.md`；〔电脑大本营〕`docs/runtime/phone-direct.md`"
      ],
      "buttons": [{"label": "去〔手机直取〕技能页", "href": "/pcconfig/phone-direct.html"}, {"label": "去〔收信取码〕技能页", "href": "/pcconfig/google-workspace-direct.html"}],
      "imageText": "能读什么，能往手机写什么\n\n读的一边：查看手机下载目录、最新截图和相机最新照片，经 SHA-256（核对文件一字不差的校验码）逐字节核对后拉回电脑；读取短信、当前通知和电脑收存的历史通知，按需截屏、读屏幕与电量状态，并定时增量收取用机、步数、定位与通知日志。\n\n写的一边：把电脑文件或断网离线操作图送进手机，同样先写临时名再核验改正式名，同名不同内容绝不覆盖；只在我的网站域名内快捷开页；核对内容完全一致后清理用不上的手机副本；以及给 4 款自家应用排队覆盖安装。"
    },
    {
      "id": "phone-04", "title": "过资料锁，也守住五不碰与不抢手机", "image": "assets/phone-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "仅有的两类前台免打扰例外：普通情况下在手机屏幕打开应用、点按或切界面都要先问我，仅在「手机已解锁且我超过 2 分钟没操作」或「系统安装器弹出单一确认按钮」这两种场景下允许顺手办完；遇额外密码或身份验证立刻交给我。",
        "签名与数据守门：排队覆盖安装先验签并记整包哈希；遇到签名不符、版本号降级或包损坏立刻停装交查，绝不偷偷先卸载把数据清空。排队满 24 小时没装上才提报复核。",
        "隐私与配对边界：无线调试配对码永不写入日志或汇报；短信、通知原文仅在当次调用按需输出；照片视频的整库保全、腾空与恢复包回写不归此桥乱删，交〔影音档案馆〕和〔手机瘦身〕按阶段办。",
        "出处：`skills/phone-direct/SKILL.md`；〔电脑大本营〕`docs/runtime/phone-direct.md`"
      ],
      "buttons": [{"label": "去〔手机瘦身〕", "href": "/personal-media/手机瘦身.html"}],
      "imageText": "过资料锁，也守住五不碰与不抢手机\n\n我事先同意电脑 AI 按需去手机取资料，不用每次先问，但短信、通知、截图和文件全受个人资料锁把关；锁着就直接返回拒绝，绝不换路绕过去。\n\n划死五条不碰红线：不改手机系统设置，不卸载应用，不装第三方应用，不动手机账号，不做持续远程控屏。\n\n更新自家应用也绝不跟我抢手机：安装包先在电脑排队，等手机亮屏解锁、且目标应用离开前台才顺手覆盖安装，不丢应用数据；系统弹窗只代点唯一的「安装」或「允许安装」按钮，装完直接回读版本号和签名验收，不打开应用抢画面。"
    },
    {
      "id": "phone-05", "title": "物理硬边界与四处入口分工", "image": "assets/phone-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "连不上先分清原因：工具会区分「要我在手机点允许调试」「要重新输六位配对码」「没开无线调试」「重启关了 5555 端口」和「手机不在家也不在线」，真正要我动手时才用一句话说清只差哪一步；后台无人任务连不上则先做不靠手机的部分。",
        "低电省电策略：已关闭 20% 自动省电避免误冻后台，唯独掉到 5% 及以下进入厂商超级省电属于系统硬行为，插电恢复后连接与定位会自动接上。",
        "反向连接不在本页：如果是我拿着手机让手机上的 AI 连回家干活，走的是〔台式机〕和〔笔记本〕两张电脑连接器。",
        "出处：`skills/phone-direct/SKILL.md`；〔电脑大本营〕`docs/runtime/phone-direct.md`；〔手机日记本〕`README.md`"
      ],
      "buttons": [{"label": "去〔手机日记本〕项目页", "href": "/phone-collector/project.html"}],
      "imageText": "物理硬边界与四处入口分工\n\n两条真机物理限制明说在前头：手机重启后，5555 远程调试端口会被系统关闭，需回一次家里 Wi-Fi 自动重开（期间蓝牙直通提醒仍通）；电量掉到 5% 以下触发超级省电时，系统会强关定位并断开蓝牙与私人网络，插电退出后自动恢复，实况已识别这类缺口不再误报。\n\n手机上的事分成四处入口，各管一摊、互不重复：电脑临时取件清理归〔手机直取〕；剪贴板、通知和断线续传归〔手机互通〕；半小时持续记录用机、定位和流量归〔手机日记本〕；相册整库清写归〔手机瘦身〕。"
    }
  ],
  "desktop": [
    {
      "id": "desktop-01", "title": "封面", "image": "assets/desktop-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "机器角色：家里主力工作站，常开保活，承载全部活动版全局规则、私人资料库、密码中心主机、实况后端、本地语音与识字服务和主力算力。",
        "分工指路：\n  - 实际接入地址、客户端接法与在线探测灯，见页眉〔连接电脑〕（`/mcp/`）。\n  - 实时个人资料锁、无限制授权开关、锁屏和备用远控租期，见页眉〔授权与状态〕（`/computer-access/`）。\n  - 隧道自修、回执防重与文件防覆盖底层机制，见〔AI 远程操作〕。",
        "实况入口：点左下角看台式机当前硬件、运行体征、软件与在线状态。",
        "出处：`registries/machine.json`、`registries/remote_computer_mcp.json`、`tools/remote-computer-mcp/README.md`"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "看实况 · 电脑", "href": "/live/computer/"}],
      "imageText": "台式机\n\n家中常开的主力主机，面向手机、云端和笔记本各家 AI 开放的受控总入口：开场自带完整规矩，后台独立桌面干活，停在登录界面也能维护，权限由密码中心一把锁管住。"
    },
    {
      "id": "desktop-02", "title": "一客一证的 OAuth，主路断了切笔记本中转", "image": "assets/desktop-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "7 个独立客户端隔离：分别登记 ChatGPT、手机/网页 Claude、Muse、笔记本 Codex、笔记本 Antigravity，以及主机本机 Codex 和 Claude Code；每个客户端回调地址精确锁死，不通用令牌。",
        "刷新不断也不乱用：刷新凭证不设固定过期日，途中断网丢回包允许补领同一后继令牌；一旦确认交付并过了并发宽限，再拿旧令牌就整组吊销，只影响这一个客户端。",
        "主备独立不乱重放：主入口与经笔记本中转的备用入口各自独立签发授权，不共用令牌；手动切换备用入口时不会自动重发之前中断或结果不明的动作。",
        "开场规矩与版本复读：开场统一经 `ComputerContext` 交付活动规则、项目规则、技能目录与实时资料锁状态；同一任务内可按版本号增量核对，减少重复传输。",
        "出处：`registries/remote_computer_mcp.json`、`tools/remote-computer-mcp/README.md`"
      ],
      "buttons": [{"label": "去〔连接电脑〕看实际接法", "href": "/mcp/"}, {"label": "去〔笔记本〕连接器", "href": "/connectors/laptop.html"}],
      "imageText": "一客一证的 OAuth，主路断了切笔记本中转\n\n基于电脑 MCP（让 AI 调用本机工具的接入协议）开放公网与本机入口，通过 OAuth（标准分权登录协议）给 7 个客户端各发独立身份，覆盖手机云端 AI、笔记本与本机工具。\n\n关闭动态注册与共享万能口令，刷新凭证支持随时单独撤销；旧凭证若被异常重放，整组授权立刻作废。\n\n公网主入口走 Cloudflare 隧道（安全穿透回家的通道），故障时可手切经笔记本私网中转的备用入口；每次开场自动送出最新全局约法，让云端 AI 照同一本规矩干活。"
    },
    {
      "id": "desktop-03", "title": "独立后台桌面干活，不抢我的屏幕和键鼠", "image": "assets/desktop-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "能力与并发分工：只读文件、文档提取（含本机离线识字，不传云端）和无窗命令共享独立并发通道，不占用桌面操作队列；改写文件默认先核原文并将旧版送进回收站。",
        "前台与后台隔离：AI 后台子会话使用独立浏览器与窗口环境，启动时自动避让只能单开的前台软件，不把我前台窗口搬去后台，也不抢占我的键鼠焦点。",
        "底层机制分工：长文件原地修改、截图压缩、连发多步与防重防卡死等底层细节，统一由〔AI 远程操作〕展开，本页不重复。",
        "出处：`tools/remote-computer-mcp/README.md`「Windows 桌面子会话」、`freeze_guard.py`、`server.py`"
      ],
      "buttons": [{"label": "去〔AI 远程操作〕", "href": "/pcconfig/remote.html"}],
      "imageText": "独立后台桌面干活，不抢我的屏幕和键鼠\n\n连上台式机后，AI 按职责开放四类能力：读取文件与文档、留后路改写文件、并发跑无窗命令，以及在桌面操作软件与网页。读写文件和跑命令不碰桌面，可同时并发；点软件、打字这类桌面操作统一排一队，互不打架。\n\n桌面操作默认跑在 Windows 独立后台子会话（专给 AI 开的隔离桌面），空闲 15 分钟自动注销，绝不抢我的窗口。只读查看我前台屏幕可以直接办，动我前台键鼠、开程序或切窗口必须我当场明说。"
    },
    {
      "id": "desktop-04", "title": "开机没登录就能维护，桌面和资料仍守分界", "image": "assets/desktop-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "维护任务双队隔离：管理员（S4U 最高权限，无交互网络凭据）和 SYSTEM 各配一条无触发器按需任务、各自排队；每次提交前核对任务定义与脚本校验码，长任务凭原单号查回执，结果保留 1 天。",
        "临时验证流程：网页审批最长等 30 分钟，我可在手机上选「只放行这一次」（批准后 AI 须在 5 分钟内一次性领完）或「开限时全局授权」；单次放行不替代我对动作本身的同意。",
        "暂锁与恢复：已接入的 AI 可在当前授权期内调用专用密码中心入口临时锁上或恢复资料锁与全局授权，但只认同一次开机且不往后延长；我亲手锁上、到期或电脑重启后，仍必须由我验证重开。",
        "出处：`tools/remote-computer-mcp/README.md`「开机服务与自动恢复」「管理员与 SYSTEM 维护」「手机临时验证和暂锁恢复」"
      ],
      "buttons": [{"label": "去〔授权与状态〕看实时开关", "href": "/computer-access/"}],
      "imageText": "开机没登录就能维护，桌面和资料仍守分界\n\n入口拆成两层运行身份，各守各的界：开机立刻拉起唯一系统服务，电脑停在 Windows 登录界面也能由白名单客户端调管理员或 SYSTEM（系统底层账户）做维护、修服务和查状态。\n\n看画面、点软件、读普通文件和私人资料，全部交给登录后拉起的桌面工作进程。我没登录时桌面工具直报不可用，绝不暗中借系统权限顶替。\n\n在外用手机办事遇到必须验证的关口，AI 可发起限时 30 分钟的网页临时验证，由我在配对手机上亲手输动态码拍板。"
    },
    {
      "id": "desktop-05", "title": "连得上不等于开锁，四道硬闸绝不松口", "image": "assets/desktop-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "普通代填窄范围：在资料期或有效全局授权内，专用通道仅允许把指定普通登录密码盲填进 AI 后台子会话里已经聚焦的前台密码框，不切窗口、不代点提交、不碰我的前台桌面，密码明文不进模型或日志。",
        "开关与救援分离：实时解开或锁上资料、开停无限制授权、给电脑锁屏，以及按需限时开启冷备远控（网易 UU / ToDesk），统一在页眉〔授权与状态〕办理；重启后备用远控同样自动停回冷备。",
        "跨机协同：日常外出时由〔笔记本〕充当这台主机的远控窗口、文件互传对端与备用中转通道。",
        "出处：`tools/remote-computer-mcp/README.md`；〔密码中心〕`docs/contracts/pcconfig.secret-broker.md` 第 4.2、4.5 节"
      ],
      "buttons": [{"label": "去〔密码中心〕项目页", "href": "/password-center/project.html"}],
      "imageText": "连得上不等于开锁，四道硬闸绝不松口\n\n这台主机能做的事多，所以把四道红线焊死在连接器层：\n\n第一，连上电脑入口不等于解锁个人资料，也不等于拥有最高权限；每次调用实时回查密码中心，电脑一重启或关机，旧授权立刻作废。\n\n第二，银行卡、支付密码、网银密码和 Windows 登录密码这类高价值凭据，就算开了全局无限制授权，远程通道也绝不代填。\n\n第三，写文件或发命令遇超时、断线，只按原单号回查结果，绝不自动重放第二遍。\n\n第四，电脑没开机、或系统启动前需要救援，归冷备远控负责，不归此通道管。"
    }
  ],
  "laptop": [
    {
      "id": "laptop-01", "title": "封面", "image": "assets/laptop-01-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "机器定位：便携副机（ASUS Adolbook 14，AMD Ryzen 9 H 270，Windows 11 专业版），明确走「日常远控 + 最小应急包」路线，平时不保活、不设自动唤醒，合盖休眠或关机离线属正常预期。",
        "不做什么：不搬台式机整盘项目库和全量私人资料，不把主机新功能默认复制一份到笔记本，维持轻量与清晰边界。",
        "实况入口：点左下角看笔记本当前硬件、在线状态、巡检与备份回执。",
        "出处：`registries/remote_computer_mcp.secondary_laptop.json`、`docs/recovery/副驾驶笔记本账本.md` 第 1 节"
      ],
      "buttons": [{"label": "回〔技能页〕", "href": "/skills/"}, {"label": "看实况 · 笔记本", "href": "/live/laptop/"}],
      "imageText": "笔记本\n\n随身外出的轻量副机：平时当台式机的远控窗口、10 秒文件互传对端和轻量只读快筛分流点，主机失联时自带 5 项独立应急能力，绝不扩成第二台重主机。"
    },
    {
      "id": "laptop-02", "title": "双向独立入口，还替台式机当备用跳板", "image": "assets/laptop-02-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "5 个独立副机客户端：分别登记主机 Codex、主机 Claude Code、手机/网页 Claude、ChatGPT 与副机本机 Codex，各走精确回调且关闭万能固定口令；副机也有自己的管理员和 SYSTEM 登录前维护任务。",
        "6 条路径绝不整份重置：所有公网暴露严格锁在登记好的 6 条路径，严禁放宽到代理端口、远程桌面或其他未登记服务；入口异常时会自动探测并受控修复，可随时暂停，当前运行记录看实况。",
        "共享单点实话实说：副机自身入口和主机备用中转共用副机的公网出口，该出口异常时两条会一起受影响，属于「绕开主机隧道故障」的备用路，不冒充完全独立的双公网容灾。",
        "具体接入命令和客户端接法见页眉〔连接电脑〕；主机侧完整规则与能力见〔台式机〕连接器。",
        "出处：`registries/remote_computer_mcp.secondary_laptop.json`、`tools/secondary-laptop-access/README.md`、`tools/remote-computer-mcp/README.md`"
      ],
      "buttons": [{"label": "去〔连接电脑〕看实际接法", "href": "/mcp/"}, {"label": "去〔台式机〕连接器", "href": "/connectors/desktop.html"}],
      "imageText": "双向独立入口，还替台式机当备用跳板\n\n笔记本复用和台式机同一套开源 MCP（让 AI 调用本机工具的接入协议）底座，但系统服务、登录凭据、OAuth（标准分权登录协议）认证和 Windows 独立后台子会话全部自成一套，不借用主机身份。\n\n对外通过受控的 Tailscale（私人设备互联网络）公网映射只开 6 条精确路径：3 条给自己用（供台式机双 AI、手机和云端 AI 接入副机），另 3 条作为台式机主隧道故障时的备用中转，经两机私人网络绕回主机。\n\n反过来，笔记本上的 Codex 和 Antigravity 也经双机私网直连家中台式机干重活，日常不依赖主机公网隧道。"
    },
    {
      "id": "laptop-03", "title": "10 秒双机互传、快筛分流、回家自动交备份", "image": "assets/laptop-03-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "互传防覆盖与溯源：一键互传自带 12 位编号收件，目标有同名文件自动停下不覆盖，来源剪贴板最上面不是图还能从剪贴板历史找回最近一张并报复制时间；具体端口与防火墙审查归〔只让自己连〕。",
        "快筛分流机制：由台式机统一入口经受控通道调笔记本自己的 Antigravity 命令行运行当前清单指定的快筛模型（现为 Gemini Helium，随模型清单换代更新），跑完即删单次材料与会话，不留长期状态。",
        "回家自动回传机制：笔记本定期在本机生成文件恢复点（排除微信缓存，留至少 2 代且满 30 天才清旧代）和独占副机分支的 Codex 对话恢复点；回家连上局域网且台式机在线时自动分包传回，互不阻塞，随后并入台式机热备盘与冷备盘（详见〔备份与恢复〕，当前运行安排与回传状态看实况）。",
        "出处：`skills/tailscale-safe-exposure/SKILL.md`、`docs/claude-gpt-child-dispatch.md`「台式机派 Gemini 快筛系列」、`config/model-roster.json`、`docs/recovery/副驾驶笔记本账本.md` 第 3 节"
      ],
      "buttons": [{"label": "去〔只让自己连〕技能页", "href": "/sunshine-remote-streaming/tailscale-safe-exposure.html"}, {"label": "去〔备份与恢复〕", "href": "/pcconfig/backup.html"}],
      "imageText": "10 秒双机互传、快筛分流、回家自动交备份\n\n隔空互传：传文件、文件夹或剪贴板图片全走 Taildrop（私人网络自带的隔空直传），在哪台跑一条约 10 秒到位，不用开共享或改防火墙；普通文字剪贴板另与台式机、手机三端自动同步。\n\n快筛分流：台式机遇到轻量只读快筛任务（初筛、补搜、图文音视频初读）时优先发给笔记本，用副机独立额度跑完即清，断联或无额度自动回落台式机，不接写代码或拍板。\n\n离线备份回家交：外出照常本地备份文件与对话，回家连上局域网自动打包传回台式机，并入两块备份盘。"
    },
    {
      "id": "laptop-04", "title": "主机失联也能顶上，五项应急定期复检", "image": "assets/laptop-04-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "离线独立密码中心：笔记本装有和冷备介质同源的独立密码中心，断网也能靠本机加密副本和我的验证因子开库取密，联网时自动同步私有加密分支；开库不依赖主机在线或主机资料期。",
        "定期自动巡检：台式机会定期巡检这 5 项应急底座、3 款远控（Moonlight、网易 UU 远程、ToDesk）、密码库版本、项目同步状态以及主副机远程入口状态；笔记本离线时等恢复在线后自动只读补查，当前运行安排与结果看实况。",
        "约法与常用项目同步：自动同步活动版全局约法正文与 Codex 压缩阈值，保留笔记本专属规则段，主机离线就沿用现有版本；常用项目按需快进同步，有未提交改动自动保留本机版本。",
        "串流自动选屏、窗口归位与画质调节见〔随身桌面〕。",
        "出处：`docs/recovery/副驾驶笔记本账本.md` 第 1、3 节、`tools/secondary-laptop-access/README.md`"
      ],
      "buttons": [{"label": "去〔随身桌面〕项目页", "href": "/sunshine-remote-streaming/project.html"}],
      "imageText": "主机失联也能顶上，五项应急定期复检\n\n平时在外用 Moonlight（远程看并操作家里电脑桌面的串流软件）直连台式机干重活，另留两款备用远控兜底。\n\n万一台式机断电或失联，笔记本不靠主机也能凭 5 项独立底座立刻顶上：本机代理上网、常用私有代码库、独立 Codex 登录、本机独立密码中心、本机文件备份。\n\n接上冷备移动硬盘后，还能直接用 Veeam（读取系统整盘镜像提取文件的工具）从主机镜像里救回急用文件。台式机会自动同步最新约法给笔记本，并定期巡检这 5 项应急能力是不是真能用，最新结果看实况。"
    },
    {
      "id": "laptop-05", "title": "授权严格单向，绝不反向开主机锁", "image": "assets/laptop-05-v1.webp", "width": 1672, "height": 941,
      "detail": [
        "单向授权细则：单次验证和只给单个对话的授权不跨机扩散；两台电脑任一台重启、关机再开（含快速启动）或授权到期、撤销，沿用立刻失效；主机离线时普通笔记本工作照常进行，只影响需要主机实时证明的跨机动作。",
        "三个本地技能边界：笔记本本地只挂接双机互传和两个常驻个人与工作技能入口，其余全部主机专用技能仍经 `main_desktop` 交台式机就地执行，不把主机环境搬到副机。",
        "外网与办公网收口：默认开启 Windows 防火墙阻止入站，只保留台式机精确访问规则；办公或外部内网转发默认未激活，仅在给出明确目标、协议和端口后才临时接通，用完立刻撤销。",
        "出处：`tools/secondary-laptop-access/README.md`「从副机办理主机验证」、`docs/recovery/副驾驶笔记本账本.md` 第 1、2 节、〔密码中心〕`docs/contracts/pcconfig.secret-broker.md` 第 5 节"
      ],
      "buttons": [],
      "imageText": "授权严格单向，绝不反向开主机锁\n\n副机随身带在外面，所以权限方向划成单行道：台式机已生效的全局无限制授权，只要是在两台电脑本次开机之后签发、且经实时核实有效，笔记本可以单向沿用；但反过来绝不成立。\n\n笔记本自己的限时授权、密码库开库或任何连接，都绝不能反向授权台式机，更不能替台式机解锁个人资料锁；在笔记本上要替主机办验证，必须走本机专门的「电脑授权」窗口实时核对，不在主机弹窗。\n\n此外，笔记本不保持常醒，不常驻全量私人资料，本地只留 3 个常用技能入口，外部或办公内网转接默认全部关闭。"
    }
  ]
};
