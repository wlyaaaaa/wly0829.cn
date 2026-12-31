window.PROJECT_CONFIG = {
  "title": "识字放大镜",
  "theme": {
    "p": "#2C3E5C",
    "soft": "#E6E4DE",
    "accent": "#A4332A"
  },
  "background": "assets/background.jpg",
  "projectNav": "project",
  "skillNav": "skill",
  "repository": "wlyaaaaa/LocalOCR",
  "buttonArt": {
    "看源码": ["cover-source-v1.webp", "14rem"],
    "看本项目实况": ["cover-live-v1.webp", "14rem"],
    "去〔看图识字〕技能页": [
      "go-skill-v1.compressed.webp",
      "16rem"
    ],
    "看实况": [
      "button-live-v2.compressed.webp",
      "12rem"
    ],
    "去〔电脑大本营〕项目页": [
      "go-computer-v1.compressed.webp",
      "16rem"
    ],
    "回〔识字放大镜〕项目页": [
      "return-project-v1.compressed.webp",
      "16rem"
    ],
    "去实况看：最近一次模型自检": ["go-models-live-v1.webp", "26rem"]
  },
  "overlays": {
    "project-14": {"data": "sources/pages/localocr/performance-snapshot.json", "items": [{"text": "{tiers.gpu_fast.median_seconds|seconds}", "x": 23.2, "y": 46.7, "size": 4.4, "color": "#B82613", "weight": 700}, {"text": "{tiers.cpu.median_seconds|seconds}", "x": 46.0, "y": 46.7, "size": 4.4, "color": "#B82613", "weight": 700}, {"text": "{tiers.strong.median_seconds|seconds}", "x": 68.7, "y": 46.7, "size": 4.4, "color": "#B82613", "weight": 700}, {"text": "{tiers.gpu_fast.median_seconds|seconds}", "x": 67.6, "y": 77.4, "size": 2.4, "color": "#1D1813", "weight": 700}, {"text": "{snapshot_date|month}", "x": 78.9, "y": 18.4, "size": 1.75, "color": "#1D1813", "weight": 700, "rotate": -6.5}, {"text": "{snapshot_date|day}", "x": 83.8, "y": 17.3, "size": 1.75, "color": "#1D1813", "weight": 700, "rotate": -6.5}, {"text": "{total_count|thousands}", "x": 91.0, "y": 21.8, "size": 1.55, "color": "#1D1813", "weight": 700, "rotate": -6.5}], "values": {"snapshot_date": "2026-12-28", "snapshot_date_label": "12 月 28 日快照", "total_count": 5516, "tiers": {"gpu_fast": {"count": 4576, "median_seconds": 1.04}, "cpu": {"count": 434, "median_seconds": 4.3}, "strong": {"count": 506, "median_seconds": 47.34}}, "cpu_full_included_count": 88, "cpu_uncovered_count": 368, "unusable_timing_count": 423, "unreadable_manifest_count": 0, "method": "取本机留存的单页已完成识字任务，按实际运行档位统计开始至结束的记录时间差中位数。结束时间记到秒的任务，核对 CPU 时覆盖到该秒末。按 TimeAudit 每秒左右的整机 CPU 采样，整机 CPU 跑满的时段照样计入，只剔除采样无法覆盖全程的任务；相邻读数间隔超过 2 秒视为缺测。"}}
  },
  "detailArt": [
    "detail-v1.compressed.webp",
    "4rem"
  ],
  "pages": {
    "project": {
      "title": "识字放大镜",
      "meta": "识字放大镜 · 总览",
      "nav": "项目",
      "href": "project.html"
    },
    "skill": {
      "title": "看图识字",
      "meta": "技能 · 看图识字",
      "nav": "技能",
      "href": "localocr.html"
    }
  },
  "references": {
    "/cockpit/": "",
    "/cockpit/ai/": "",
    "/cockpit/storage/": "",
    "/cockpit/stutter/": "",
    "/rules/": "/rules/",
    "AI 传令站": "/openclaw-gateway/project.html",
    "AI 发射台": "/ai-cli-profile-manager/project.html",
    "AI 存档室": "/codex-memory/project.html",
    "AI 百工谱": "/agents/project.html",
    "AI 私塾": "/learning/project.html",
    "AI 考场": "/cacb/project.html",
    "AI 远程操作": "/pcconfig/remote.html",
    "GitHub 花名册": "/github-index/project.html",
    "Steam 衣橱": "/steam-millennium-config-backup/project.html",
    "一人制片厂": "/video-scaffold/project.html",
    "一本规矩": "/agents/一本规矩.html",
    "一页说清": "/agents/report-page.html",
    "中文速记员": "/chinese-asr/project.html",
    "云端中转": "/agents/cloud-asset-channel.html",
    "云端存底": "/personal-media/云端存底.html",
    "代理清道夫": "/proxyclean/project.html",
    "代笔": "/personal-expression/代笔.html",
    "代管微信": "/wechat-direct/wechat-direct.html",
    "保险箱存取": "/vault-tool/vault-workflow.html",
    "健康参谋": "/personal-health/project.html",
    "健康答疑": "/personal-health/personal-health.html",
    "先问再做": "/agents/design-with-owner.html",
    "内存盘守夜人": "/ramdisk-guardian/project.html",
    "出片质检": "/video-scaffold/出片质检.html",
    "加密保险箱": "/vault-tool/project.html",
    "动手实验课": "/learning/动手实验课.html",
    "升级不翻车": "/openclaw-gateway/升级不翻车.html",
    "卡顿问诊": "/pcconfig/timeaudit-diagnostics.html",
    "原件书架": "/personal-materials/project.html",
    "原话存档": "/agents/原话存档.html",
    "双层密码": "/vault-tool/双层密码.html",
    "只让自己连": "/sunshine-remote-streaming/tailscale-safe-exposure.html",
    "四处打听": "/agents/news-quickcheck.html",
    "四把钥匙": "/password-center/四把钥匙.html",
    "回听核对": "/chinese-asr/回听核对.html",
    "图文动画": "/video-scaffold/图文动画.html",
    "备份与恢复": "/pcconfig/backup.html",
    "实时接话": "/wechat-direct/实时接话.html",
    "密码中心": "/password-center/project.html",
    "密码取用": "/password-center/local-secret-broker.html",
    "密码存根": "/password-center/密码存根.html",
    "对话存得牢": "/codex-memory/对话存得牢.html",
    "对账报数": "/personal-finance/personal-finance.html",
    "小屏自愈": "/pc-panel-hub/小屏自愈.html",
    "工作出稿": "/work-delivery/work-delivery.html",
    "工作副驾": "/work-delivery/project.html",
    "工期账本": "/agents/工期账本.html",
    "开口输入": "/chinese-asr/开口输入.html",
    "录音转文字": "/chinese-asr/chinese-asr.html",
    "影音档案馆": "/personal-media/project.html",
    "微信收发室": "/wechat-direct/project.html",
    "微信记录桥": "/wechat-history-ai-bridge/project.html",
    "我的说明书": "/daily-preferences/project.html",
    "手机互通": "/pcconfig/phone-link.html",
    "手机密码库": "/password-center/手机密码库.html",
    "手机日记本": "/phone-collector/project.html",
    "手机电脑记录": "/daily-preferences/手机电脑记录.html",
    "手机瘦身": "/personal-media/手机瘦身.html",
    "手机直取": "/pcconfig/phone-direct.html",
    "找原件翻到页": "/personal-materials/personal-materials.html",
    "找照片找录音": "/personal-media/personal-media.html",
    "换机不丢对话": "/codex-memory/换机不丢对话.html",
    "掌上 Codex": "/codex-remote/project.html",
    "排成 PDF": "/agents/md-to-pdf.html",
    "收信取码": "/pcconfig/google-workspace-direct.html",
    "故障值班": "/pcconfig/incidents.html",
    "文书工坊": "/document-materials/project.html",
    "文件上锁": "/password-center/authorization-file-broker.html",
    "新材料入库": "/daily-preferences/新材料入库.html",
    "新模型摸底": "/agents/model-research.html",
    "曲面屏": "/pc-panel-hub/曲面屏.html",
    "替我回话": "/agents/reply-as-me.html",
    "有据可查": "/daily-preferences/有据可查.html",
    "机箱小屏": "/pc-panel-hub/project.html",
    "桌面换模型": "/ai-cli-profile-manager/桌面换模型.html",
    "每秒体征": "/timeaudit/每秒体征.html",
    "派出去的活": "/agents/派出去的活.html",
    "派活验收": "/agents/dispatch-work.html",
    "照片去留": "/personal-media/照片去留.html",
    "电脑大本营": "/pcconfig/project.html",
    "电脑心电图": "/timeaudit/project.html",
    "电脑户口本": "/pcconfig/inventory.html",
    "画图改图": "/agents/image-generation.html",
    "看图识字": "/localocr/localocr.html",
    "程序底细": "/timeaudit/程序底细.html",
    "窗口归位": "/sunshine-remote-streaming/窗口归位.html",
    "竖屏仪表盘": "/pc-panel-hub/竖屏仪表盘.html",
    "纪实镜头": "/video-scaffold/纪实镜头.html",
    "组队干活": "/ai-cli-profile-manager/组队干活.html",
    "网络看护": "/proxyclean/proxy-network.html",
    "网页拍成片": "/video-scaffold/网页拍成片.html",
    "网页跑腿": "/agents/browser-control-continuity.html",
    "翠幕屏保": "/emerald-veil/project.html",
    "翻聊天记录": "/wechat-direct/翻聊天记录.html",
    "花销对账": "/daily-preferences/花销对账.html",
    "薄荷稿纸": "/typora-theme-pack/project.html",
    "规则": "/rules/",
    "规则页": "/rules/",
    "规矩落地": "/agents/规矩落地.html",
    "认得出我": "/personal-media/media-person-self.html",
    "记录不断线": "/timeaudit/记录不断线.html",
    "记得我是谁": "/daily-preferences/daily-preferences.html",
    "识字放大镜": "/localocr/project.html",
    "说话手册": "/personal-expression/project.html",
    "说错就改": "/daily-preferences/说错就改.html",
    "账房先生": "/personal-finance/project.html",
    "起草文书": "/document-materials/personal-formal-documents.html",
    "软件保养": "/pcconfig/software.html",
    "逐页过目": "/agents/pdf-render-safe.html",
    "配置搬家箱": "/devconfig-backup/project.html",
    "长任务托管": "/ai-cli-profile-manager/长任务托管.html",
    "长录音接力": "/chinese-asr/长录音接力.html",
    "阅卷监考": "/cacb/阅卷监考.html",
    "限时通行证": "/password-center/限时通行证.html",
    "随身桌面": "/sunshine-remote-streaming/project.html",
    "隔空剪贴板": "/meshclip-kit/project.html",
    "项目把门": "/agents/project-entry-gate.html",
    "实况入口": ""
  }
};
window.PAGE_DATA = {
  "project": [
    {
      "id": "project-01",
      "title": "封面",
      "image": "assets/总览-01-v2.webp",
      "width": 1983,
      "height": 793,
      "detail": [
        "是什么：装在用户自己电脑上的识字程序，图片、截图、扫描的 PDF 都能读，读的时候文件不传到网上。",
        "跑在哪：识字程序跑在 Linux 子系统（在 Windows 里跑的 Linux）里，用电脑自己的显卡；Windows 这边有现成的入口去叫它。",
        "怎么用：把文件拖到启动图标上松手；或者在命令行里交；AI 也能直接叫它读，怎么叫写在技能〔看图识字〕里。",
        "交回什么：每次交回三份文件：纯文字、带排版的文字、程序能直接读的那一份，最后这份里记着每页是谁读的；模型给了的话，还有每段字的位置和可信分数，没给就空着。",
        "实况上看到的：项目实况的预览只放最近 20 份识字记录，明细取近 30 天、最多 500 份；近 7 天、近 30 天和全部的几个数，来自同一次完整清点。",
        "代码仓库：公开放在 GitHub 上，下面一行点开就能看、能下载。",
        "源码：`wlyaaaaa/LocalOCR`",
        "出处：`README.md`、`AGENTS.md`"
      ],
      "buttons": [
        {
          "label": "去〔看图识字〕技能页",
          "href": "/localocr/localocr.html"
        }
      ],
      "imageText": "识字放大镜\n在自己电脑上把图片和扫描件里的字读出来，难读的页自动换更细的模型重读，没把握的地方老实标出来。\n怎么用 → 把图片、扫描件拖到它的图标上松手，或者跟 AI 说一声读哪份；交回文字，没把握的地方另外标出。"
    },
    {
      "id": "project-02",
      "title": "它管哪些事",
      "image": "assets/总览-02-v5.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "**三种读法用的模型**",
        "普通识字：开源识字工具 PaddleOCR 里的 PP-OCRv6 中档模型，先找出字在哪、再认字，会把转了方向的页和字行摆正。",
        "整页模型：PaddleOCR-VL-1.6。",
        "表格版面：PP-StructureV3，这一套带着 14 个小模型（找版面、找表格格子、认公式、找印章……）；当前这版只接受 PP-OCRv3 到 v5 的识字模型，所以这条路选的是 PP-OCRv5。",
        "表格交回两样：网页表格写法的整张表，和每个格子的位置；公式交回模型认出的式子内容和它的位置；印章交回章上的字和章的位置。",
        "**交进来的东西**",
        "认得的格式：PNG、JPG、JPEG、BMP、WEBP、TIF、TIFF 图片和 PDF；文件夹默认只看这一层，要求时连子文件夹一起找。",
        "页数从文件本身数：PDF 数页，TIFF 数帧，不看模型交回了几页。",
        "PDF 怎么读：一页一页画成图再读，每页最多画成 2400 万个点（大约一张 6000×4000 的照片），读完这一页就删掉这张临时图。",
        "**离线和自检**",
        "断网能用：模型下载到本机以后，启动时看到本地已有模型就不再联网；第一次怎么准备，见第 6 张的右栏。",
        "每晚自检：每天凌晨 3 点，网站上另一个项目〔电脑大本营〕（管这台电脑的设置和后台程序）自动跑一遍这里不用模型的那套测试，最多 600 秒，只读不改；变红就登记到实况页。认字准不准靠第 6 张的考试。",
        "**换着读**",
        "点名就照办：可以自己点名走普通识字、整页模型、表格版面哪条路，或者直接点某一个模型；点了名，“自动”那套就不改它。",
        "显卡被占时拿到什么：只有处理器能用时，“自动”先交普通识字的结果，并写明这次没法换到整页模型；读多栏、公式的，看这一句就知道这次有没有换到强模型。",
        "出处：`README.md`、`localocr/model_profiles.json`、`docs/MODELS.md`、`localocr/engines/structure.py`、`localocr/router.py`、`localocr/pdf_utils.py`、`scripts/download_models.py`"
      ],
      "buttons": [
        {
          "label": "看实况",
          "href": "/live/project/?id=localocr"
        }
      ],
      "imageText": "它管哪些事\n拖一份扫描件进来，拿回三份：纯文字、带排版的文字、程序能直接读的那份；每页是谁读的都记着，模型给了的话，还带每段字的位置和可信分数。\n交得进来：一张图、一份 PDF、一整个文件夹都行，多页的逐页读；不认得的格式、找不到的文件单独列出来。入口有三个：拖到启动图标上、在命令行里交，或者让它在本机常驻，AI 随叫随用。\n平时选“自动”就行：先用普通识字一行行快读；多栏、公式这类难页，再换能看懂整页版面的整页模型。要把表格读成带行列的表，点名走表格版面，公式、印章单独读出来。只有处理器能用时，“自动”先交普通识字的结果，写明这次换不了整页模型。\n交过的能查进度、能叫停；同一份文件、同样的读法、模型和输出，原来的结果还完整，才直接拿来用；换了模型或读法就重新读。\n整套在本机跑：模型第一次要联网下载到这台电脑，下齐以后断网也能读；用自己电脑的显卡，显卡被占着时普通识字也能用处理器读。\n每天凌晨自动跑一遍不用模型的自检，坏了会登记到实况。"
    },
    {
      "id": "project-03",
      "title": "没读出字，不等于图上没字",
      "image": "assets/总览-03-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "像素检查怎么算：把图转成灰度，看明暗差得有多开（标准差不超过 1.5），再找笔画边缘（边缘点不超过全部像素的万分之五）；两样都在线内，才算“几乎是一个颜色”。",
        "只给单页图用：PDF、多页的图、打不开的图、复杂的图都不出这份证据，宁可留在“还说不准”。",
        "证据里写了什么：原件的校验码和大小、哪个模型、哪套设置、哪次请求、读了哪几页、每页有几段字、用的哪种检查、量出来的数。",
        "四本账各有几种：有没有字分“有字、确实没字、还说不准”；执行分“完成、失败、格式不支持、文件坏了”；读没读全分“全了、部分、不知道”；质量分“够了、低分、不知道”。",
        "低分怎么算：哪一段字的可信分数低于 0.5，就标“低分”；有字却没给分数，标“分数缺失”。",
        "> 交回的“成功”只说明这次请求跑完了，不说明每页都读了；读没读全、读得准不准，看那两本账。",
        "出处：`localocr/objective_result.py`、`localocr/outputs.py`、`AGENTS.md`、`docs/ARCHITECTURE.md`"
      ],
      "buttons": [],
      "imageText": "没读出字，不等于图上没字\n识字模型交回一片空白，可能是图上真没字，也可能是字太淡、太小没认出来，或者只读了一部分。所以这种情况只记成“还说不准”。\n要说“这页确实没字”，得先读全、读好，再过一道和识字模型无关的像素检查：整张图几乎是一个颜色、几乎找不到笔画的边缘。都过了，才把这份检查封成一份证据；下次再拿这个结论出来用，先把证据重核一遍。\n一份结果分四本账记：有没有字、跑没跑完、读没读全、读得准不准，谁也不替谁说话。\n交回的文件里还有一段人话小结：读到几段字、读全没有、质量怎样、有没有换模型重读。小结只照着四本账说，不自己下结论。"
    },
    {
      "id": "project-04",
      "title": "先快读一遍，只把难读的那几页重读",
      "image": "assets/总览-04-v3.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "文件名不算数：文件叫“表格”“公式”也不会因此直接换模型，换不换只看这一页真读出来的样子。",
        "点了名就不动：用户点名要普通识字或某个模型时，分数再低也不自动换，照用户说的读。",
        "最多两遍：普通识字一遍，整页模型最多再一遍，不再找第三个模型接力。",
        "找表格线用小样：只为判断另画一张小样，长边最多 1600 像素（本来就小的图不缩），真正识字的那张图分辨率不变。",
        "判断出错也不丢：找表格线这一步自己出了错，就当没找到，已经读出的字照样交回。",
        "每页的来龙去脉：结果里写明这页为什么重读、命中了哪几条、两遍各是哪个模型；“自动”挑的路不附一个假的把握度。",
        "> 结果最上面写着“整页模型”，不代表每页都重读过；看每一页自己写的是谁读的。",
        "出处：`localocr/difficulty.py`、`localocr/smart_router.py`、`localocr/service.py`、`docs/QUICKSTART_FOR_AI.md`"
      ],
      "buttons": [],
      "imageText": "先快读一遍，只把难读的那几页重读\n每份文件先用普通识字从头读一遍。读完不是整份打一个平均分，而是一页一页看，好读的页不会把一张难读的页“平均”掉。\n一页碰上下面任何一种，就单独交给整页模型重读：\n一个字也没读出来；\n读出了字，却说不出读得准不准；\n分数偏低，整页或者不少字句读得没把握；\n读出了公式符号，比如求和号、积分号、分数的写法；\n页上画着细线表格。\n后两种分数可能很高，可普通识字只会把它们读成一串散字，所以也要重读。找表格线时，先在一张只用来判断的小样上把字幕条、标题栏、照片暗角这类整块深色抹掉，再找横竖细线（真正识字用的还是原图，那些地方的字照样读）。\n几乎是一个颜色的页，就不为它白跑一趟整页模型。\n重读只读挑出来的那几页，读回来再合成一份：每页写明是谁读的，被换掉的那页，第一遍读到的字和位置原样留在旁边。"
    },
    {
      "id": "project-05",
      "title": "显卡被占着，也照样往下读",
      "image": "assets/总览-05-v3.webp",
      "width": 1408,
      "height": 704,
      "detail": [
        "只有普通识字能退：处理器上只有普通识字有一套专门的设置（同时开 10 路一起算），整页模型和表格版面那两条路没有，只能用显卡。",
        "为什么没领到：结果里写明是显卡正被谁占着、等排队超时了，还是连不上管排队的程序。",
        "两边的结果分开认：处理器读的和显卡读的算两份不同的结果，下次复用时不混用。",
        "出处：`localocr/service.py`、`localocr/gpu_broker.py`、`docs/ARCHITECTURE.md`、`docs/QUICKSTART_FOR_AI.md`"
      ],
      "buttons": [
        {
          "label": "去〔电脑大本营〕项目页",
          "href": "/pcconfig/project.html"
        }
      ],
      "imageText": "显卡被占着，也照样往下读\n这台电脑上还有别的本地 AI（装在电脑上、在本机算的 AI 程序，和 Claude、Codex 这种在网上算的不是一回事）要用显卡。几个本地 AI 轮流用同一块显卡，它每读一个文件领一次、读完就交回，中间让别人用一用；排队的规矩在〔电脑大本营〕里讲。\n轮到别人用、它领不到显卡时，要么干等、要么报错，一批文件都会卡住。它换一条路：只要用户选的是“自动”，这一批剩下的文件马上改用电脑的处理器接着读。\n退一步也不瞒着：处理器跑不动整页模型，碰到本该重读的难页，它照样交回第一遍读出的字，同时在结果里点出页码：这几页本该交给整页模型，这次因为显卡不在没做。哪几页只读了第一遍，结果里一眼看得到。\n用户点名要用显卡的，就不悄悄换成处理器，用不上就照实报错。"
    },
    {
      "id": "project-06",
      "title": "换识字模型之前，先装在旁边考一场",
      "image": "assets/总览-06-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "考三关：先查装的软件包互相合不合得上，再跑一遍不用模型的小测试，最后才是这场真模型的考试；哪一关没过就停在那，不往下考。",
        "每关的时间上限：查软件包 60 秒，小测试 300 秒，真模型考试 1800 秒。",
        "软件包锁死版本：新版本照一张写死了 127 个软件包版本号的清单安装。",
        "考卷不用私人材料：考试用的图全由程序当场画；另有 5 张固定样图（聊天截图、扫描件、表格、公式、一张测试字图），前 4 张由项目里的小程序画出来。",
        "第一次准备模型：在旁边装好的那套里跑一次下载入口，按普通识字、整页模型、表格版面的顺序各读一张样图，把模型下到本机，一次只装一套，不会三套一齐占着内存；下齐以后识字不再联网。下载成功只说明模型能用，不说明读得准。",
        "> 这场考试只证明这几道题答对了，不代表现实里什么文件都读得准，也不是和别家模型的排名。",
        "出处：`docs/UPGRADING.md`、`scripts/install_wsl.sh`、`scripts/manage_runtime.py`、`tests/run_tests.py`、`tests/quality_metrics.py`、`tests/make_samples.py`"
      ],
      "buttons": [],
      "imageText": "换识字模型之前，先装在旁边考一场\n新版本连同它要靠的软件，整套装进一个新文件夹，正在用的那套一点不动；装好了也不会自己换上。\n代码按一张清单抄一份、逐个核对后冻结起来。之后开发中的代码再怎么改，都进不了正在用的版本；要换，就再装一套、再考一次。\n考卷由程序当场自己画，标准答案它自己知道：普通字、转了方向的字、小字、多页的图和 PDF、空白图、表格。\n每道题都有及格线：认错的字要很少，空白图一个字都不能读出来，表格要一格不差。\n考前考后各量一遍，考的这一套中途一点没变，这张成绩单才作数。"
    },
    {
      "id": "project-07",
      "title": "第一次装，和把手里这版换掉",
      "image": "assets/总览-07-v3.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "先在旁边装好候选版，让它试读样例。每个没通过检查的项目都单独写明原因。全部通过才有资格启用，这时电脑仍在用原来的版本。切换前还得查清排队中或正在取消的任务。",
        "第一次启用：全新电脑要确认从未启用过识字服务，`current` 和 `previous` 这两个版本入口连失效的链接都没有，也没有遗留服务。Windows 和它的 Linux 子系统两边的 18665 端口都得空着。旧电脑只因入口损坏，不能按首装处理。",
        "换掉已有版本：已有正式版时，先从健康检查接口（`/health`）核对正在应答的服务身份。等 `active_jobs`（在办任务）明确列为空，再用停机脚本（`stop_server.ps1`）停机。状态缺项先排查。哪怕服务看似已经关了，也要用这份脚本核实，出错就暂停切换。",
        "换完要回读：重新启动后，用一份不涉及私人内容的样例从头读一遍，看读出的结果、旧结果复用、交还显卡都正常。",
        "只留两代：“正在用”和“上一版”各一套，更早的才清理。",
        "删之前查谁在用：电脑上正在运行的程序里，有哪个还在用这个文件夹就不删；还有没跑完的识别任务，也不删。",
        "> 删掉旧版本能腾出多少地方不打包票：几个版本共用同一份模型文件时，删掉旧版本只是它不再占着那份文件，文件本身还留给别的版本用，所以腾出的地方可能比文件夹看上去小。",
        "出处：`scripts/manage_runtime.py`、`docs/UPGRADING.md`"
      ],
      "buttons": [],
      "imageText": "第一次装，和把手里这版换掉\n先把新版放在旁边，用同一批样例看它读得怎么样。到了真要启用的时候，得分两种情况。新电脑从来没有用过这套识字程序，确认没有旧版本、没有遗留的服务，约定的通信入口也空着，就可以启用通过检查的那一版。第一次安装不用为了走一遍停机步骤，特地先把服务开起来。如果电脑上已有正式版，先认清正在应答的程序，等手里的文件都读完，再让原来的服务停下来。哪怕看起来已经关了，也要核实它真的停了。换好之后，重新读一份样例，看看结果能不能取回、显卡能不能交还。需要退回时，旧版也得先核过才用。"
    },
    {
      "id": "project-08",
      "title": "一批文件读到中途，先把读好的交回来",
      "image": "assets/总览-08-v3.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "整批进度分四栏。哪些文件已经有结果，程序在哪一份停下，哪些还没轮到，哪些因为文件缺失或格式不支持一开始就跳过，各列一栏。",
        "第一栏只表示有结果可查，没通过质量检查的项目会单独写明原因。卡住的那份，能取回几页就交几页。碰到难读的页面，先快速识别，再仔细重读。如果重读失败，先前读出的字只算部分结果。",
        "中文路径：在 Windows 上读带中文的路径时，核对程序先取文件字节，再解码成灰度图，避免识字前就因文件名读错图。",
        "截止时间：一次请求默认 300 秒，最长可以给到 7200 秒（两小时）。",
        "叫停不会自动重来：叫停的结果标明“不要自动重试”，以后用户另交一次才算新的。",
        "一页只认一页：每读一页必须正好得到一页结果，多了少了都当出错，不把读了一页当成读完整份。",
        "存的页只管这一次：读完一页存下的那份，只用来救回这次的结果，不拿来下次接着读；这次请求结束，就跟着临时文件一起删掉。",
        "原件变了也不救：保存部分结果之前，同样要原件的校验码没变。",
        "出处：`localocr/service.py`、`localocr/checkpoints.py`、`localocr/runtime.py`、`docs/ARCHITECTURE.md`、`localocr/cli.py`、`localocr/objective_result.py`"
      ],
      "buttons": [],
      "imageText": "一批文件读到中途，先把读好的交回来\n我交进去一个文件夹，读到中间有一份打不开。只回一句“这批失败”，我还得从头数一遍。现在先列已经完成的文件和各自的结果，再指出卡在哪一份，后面哪些还没轮到，哪些一开始就不在可读范围内。卡住的那一份也要分开看，已经读出的几页能救回来就标清页码，剩下的不能冒充读完。哪些字还需要回到原图上看，也会和所在页一起指出来。每份文件开读前先核副本，读完再对原件，中途换过内容就不能把旧字安在新文件上。这样下次接着办，我能先用已核好的结果，缺的部分也知道该从哪个文件、哪一页接着查。"
    },
    {
      "id": "project-09",
      "title": "给 AI 用的入口，不会把 AI 卡住",
      "image": "assets/总览-09-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "默认时间：干活 300 秒、AI 这头 330 秒、传回结果 3600 秒、启动 600 秒。后两样比 330 秒长，是留给直接调用、或者把时间调长时用的；平时 330 秒一到，AI 就先回来。任务长的话，干活和 AI 这头一起加。",
        "启动失败不干等：600 秒是等服务答应的上限。要是负责常驻的 Linux 子系统在服务答应之前就先退出，说明这次拉起已经失败，不再等满 600 秒；隔 5 秒、10 秒再拉，最多三次，还不行就把每次的报错一起交回来。",
        "> 330 秒管的是等这一次调用；交之前看一眼服务忙不忙、超时后回头问一下，这两步另算，各有几秒的上限。",
        "先看路再交：可以只看这次会先走哪条路、服务现在忙不忙，不真的交任务。",
        "出错也说清：失败时交回原因代码、具体说明和任务在哪；程序结束时还交回一个数字，不同的数字分别表示正忙、超时、输入有问题、显卡排队出问题，AI 一看就知道下一步该做什么。",
        "默认只交小结：给 AI 的只有每个文件的结论和结果放在哪，逐页全文和位置留在结果文件里，要了才给，免得一大本书一下子塞满 AI 的对话。",
        "放在哪都能交：文件不用先挪进识字程序的文件夹，从用户当前所在的文件夹往下指也行；文件名里有中文、空格、引号，都按原样当成文件名传过去，不会被当成命令执行。",
        "AI 怎么用这些：写在技能〔看图识字〕里。",
        "出处：`ocr_smart.ps1`、`ocr_once.ps1`、`start_server.ps1`、`scripts/wrapper_summary.ps1`、`docs/QUICKSTART_FOR_AI.md`"
      ],
      "buttons": [
        {
          "label": "去〔看图识字〕技能页",
          "href": "/localocr/localocr.html"
        }
      ],
      "imageText": "给 AI 用的入口，不会把 AI 卡住\nAI 叫一个程序干活，最怕自己卡在那里一直等，整轮对话都动不了。给 AI 用的那个入口，每一段等待都有上限，AI 这头等多久也封了顶：时间一到，不管里面走到哪一步，AI 都先回来。\n回来时它先问一下服务：那件任务还在不在跑、跑到哪了，连同已经看到的输出一起交给 AI，并写明“先查这件任务，别急着再交一份”。AI 不等了，识字可能还在后台读，交回的是去哪找它。\n服务正在忙，就交回正在跑的那件任务在哪，不重复再交一份。\n识字服务在后台开着，但不占着发起它的那条命令：那条命令能按时结束，AI 不会被一个还开着的后台服务拖住。"
    },
    {
      "id": "project-10",
      "title": "平的截图不拉平，位置不说假话",
      "image": "assets/总览-10-v3.webp",
      "width": 1408,
      "height": 704,
      "detail": [
        "位置有两种写法：一种是四个角的点，一种是框住它的长方形，两样都留着。",
        "对不齐就报错：一行字、它的分数、它的位置，条数对不上就直接报错，不把第 5 行的分数配给第 6 行。",
        "缺了就空着：模型没给分数、没给位置，就空着，不补满分，也不按字数估一个位置。",
        "阅读顺序：普通识字按认出来的先后排；整页模型和表格版面按模型给的版面顺序排。",
        "原始逐行文字另存：表格版面那条路，按版面整理出的块之外，原始的一行行文字另存一份，两边都能查。",
        "出处：`localocr/engines/common.py`、`localocr/engines/ppocrv6.py`、`localocr/engines/vl.py`、`localocr/engines/structure.py`、`docs/MODELS.md`"
      ],
      "buttons": [],
      "imageText": "平的截图不“拉平”，位置不说假话\n拍书时纸页是弯的，识字前可以先把它“拉平”。可截图、网页图本来就是平的，硬去拉平反而会把字拉歪，还会让清清楚楚的页分数变低、被误判成难页送去重读。所以普通识字把拉平关掉，只留着转方向、摆正字行。\n每段字的位置（模型给了的话）都写清是量在哪张图上：原图、转正以后的图，还是拉平以后的图。拿着位置能回原图找到那段字、圈出来核对，位置一错就会圈错地方。对不回原图的，就明说，不硬给一个看着像原图的位置。\n图里的人像、照片、插图，只记“这里有一块”和它的位置；模型对它的描述不混进正文，也不去认那是谁。"
    },
    {
      "id": "project-11",
      "title": "旧结果重核过才复用，外面的网页使唤不动它",
      "image": "assets/总览-11-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "同一请求直接复用：先核对原件、模型和请求设置，确认是同一件活。新式回执还要逐份重核输出文件的大小和校验码，全部对得上才复用。",
        "查历史最近的完整稿：每份原件找最近一次留全的稿。纯文字、排版稿、结构化记录和核对结果四份文件都在，就算齐备。后来的失败或缺件不会盖掉这份稿。这里只查文件在不在，不代表刚刚又核了一遍文件内容。",
        "能查能叫停：每件任务有一个编号，能查它走到哪一步、读了几页；点名这个编号就能叫停这一件，不会叫停别的。",
        "两种交法：交文件所在的位置，或者直接把文件传过去；位置只接带盘名的完整写法，或 Linux 子系统里的完整写法，不接别的电脑共享过来的文件夹。",
        "结果不会被两边改乱：同一件任务只由一个程序领着做。领它的那个退出了，别的才能接着处理；只要原来那个还活着，任务再老也不会被抢走；被接手以后，旧的那个也写不进结果。",
        "完成怎么算：结果都存好、占的显卡交回以后才记“完成”；连“这次失败了”都记不下来时，它就停下不再接新活，等重启。",
        "清理旧记录很小心：结果文件确定没了，才删掉那条完成记录；如果无法确定结果文件存在哪，或文件暂时打不开，就保留记录。",
        "同名文件不串：两个文件夹里各有一张 1.png，各自的结果分开存；另有一份按原名起的副本方便找，复用只认分开存的那份。",
        "出处：`localocr/job_registry.py`、`localocr/server.py`、`localocr/service.py`、`AGENTS.md`、`README.md`、`localocr/retained_results.py`"
      ],
      "buttons": [],
      "imageText": "旧结果重核过才复用，外面的网页使唤不动它\n同一份文件再交一次，可以直接拿上次的结果，省下重读的时间。可旧结果最容易出两种岔子：上次交出的结果文件后来被改过；或者模型名字没变，里面的文件却换了。所以拿之前先重核。\n怎么算“同一份”：文件本身、放在哪、用什么模型怎么读，全对上才算；差一样，就当新的一份重读。\n再核结果：上次交出的每个结果文件都重新核一遍，哪个被改过就重读；读它的模型也照真实文件再认一遍，名字没变、里面换了，也认得出来。\n同一件任务还在跑，再交一次就交回那件任务在哪，不重复跑一份。\n浏览器里打开的网页，也能向这台电脑上开着的程序发请求。所以它只接本机程序直接发来的请求；从浏览器里别的网站发来的，想让它识别、上传文件或取消任务，一律拒绝。"
    },
    {
      "id": "project-12",
      "title": "关服务只关自己，硬关了也不留孤儿",
      "image": "assets/总览-12-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "不信旧记录：上次留下的程序编号文件只用来收尾，不拿来认人。",
        "启动也防重：几个调用同时发现服务没开时，只有一个去启动，其余等它开好就用。",
        "读完自动关：交的时候可以先说好“这次读完就关”，读完不论成败都去关服务、交还显卡；关失败了，读出的结果照样交回，并写明显卡没交回成。平时也可以随时叫它关。",
        "子程序坏了就重开：子程序崩了或答非所问，就把这一组关掉，下一件任务重新开一组，不带着坏掉的状态接着用。",
        "> 小看守是在 Linux 子系统那一侧做的；Windows 这边靠按编号把整组程序一起结束。",
        "出处：`stop_server.ps1`、`start_server.ps1`、`release_resources.ps1`、`localocr/runtime.py`、`docs/ARCHITECTURE.md`"
      ],
      "buttons": [],
      "imageText": "关服务只关自己，硬关了也不留“孤儿”\n要关识字服务时，不按程序名字一把全关，先认准是它自己那一个才动手。先请它自己退，等一会儿还在，才连它带它的子程序一起结束。关完还要确认真关掉了，才说“关好了”。\n真正干活、装着识字模型的，是服务下面的子程序。万一服务本身被强行关掉，这个子程序没人管，会一直在后台占着显卡和内存。所以每个子程序旁边都配一个小看守，每 0.2 秒看一眼主程序还在不在，不在了就把这一组程序整组收掉。\n看守认得准自己那个主程序：后来的程序就算用上同一个编号，也骗不过它。"
    },
    {
      "id": "project-13",
      "title": "只管住自己吃多少，显卡真能算才算能用",
      "image": "assets/总览-13-v2.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "两个常驻的干活程序：普通识字和表格版面合用一个，整页模型单独一个；用到时才开，开了就留着，模型、设置、设备都没变时直接接着用，不用重新装模型；普通识字和表格版面互相换着用、或者模型文件一变，就关掉旧的重新装。",
        "整页模型更省内存：显卡上要用的程序模块，用到哪块才装哪块，还换了一种更省内存的计算写法；这些只改怎么跑，不改模型本身。",
        "问 Windows 的小助手：在 Windows 那边开一个常驻的小程序专门答“还剩多少内存”，运行时至少隔 3 秒问一次；它答错或超时，这一次就停下报错，下次再问时重开一个。小程序刚拉起时多等它一会儿（最多一分钟），已经在跑时每次只等几秒，免得把“还没起来”错报成拿不到内存数。",
        "显卡要求：默认要求 Blackwell 这一代的显卡（显卡的代数编号 12.0 以上），达不到就报错。",
        "进度看得见：随时能看到在领显卡、装模型、读第几页，还是在交结果；没有新进度时，每 5 秒报一声“还在”。",
        "出处：`localocr/runtime.py`、`localocr/memory_budget.py`、`localocr/gpu_probe.py`、`localocr/service.py`、`docs/ARCHITECTURE.md`、`docs/MODELS.md`"
      ],
      "buttons": [],
      "imageText": "只管住自己吃多少，显卡真能算才算能用\n内存有两条线。一条管自己：识字服务连同下面所有子程序，加起来吃得太多就停。一条看全局：整台电脑剩的内存不多了，也停。难在识字跑在 Linux 子系统里，那里看到的只是子系统分到的内存，那边看着还宽裕，整台电脑可能已经快满了；所以它隔一会儿就去问 Windows 真正还剩多少。超了只停自己这一组，不去动用户别的程序。\n“显卡能用”也要真算一次才算。服务开起来、认得出显卡，不等于显卡真能算：代数够不够、真算会不会出错，只有算一次才知道。所以每个干活的子程序第一次用显卡前，先在上面真做一道 AI 模型最常做的计算题，过了才开始识字。"
    },
    {
      "id": "project-14",
      "detail": [
        "这张回答什么：交给它一张图，大概要等多久。数是从这台电脑真实跑过的识字任务里算出来的，不是拿样例跑分。",
        "三档各是什么：快模型就是普通识字用的 PP-OCRv6 中档，平时跑在显卡上；CPU 那档是同一类普通识字放到处理器上跑，显卡正被别的本地 AI 占着、管显卡排队的程序连不上，或者用户点名要用 CPU 时，走这条；强模型就是第 2 张说的整页模型 PaddleOCR-VL，读多栏、公式这类难页。",
        "怎么算：只取一页的、跑完了的任务，按实际跑在哪一档分开，每档取从开始到结束用时的中位数（一半任务比它快、一半比它慢）；印章上的张数是三档加起来。",
        "满载时段也算：电脑平时也会忙，CPU 跑满时读的图照样算进来，这样才是平时真要等的时间。〔电脑心电图〕差不多每秒记一次整台电脑的 CPU 占用，只剔掉那段时间 CPU 读数断了两秒以上、对不全的任务，和起止时间记坏了的任务；每次各剔了多少、其中几张碰到过满载，统计程序都写在它的结果里。样本总数会随留存任务变化，不能把前后两版快照的总张数直接相减当成这段时间新识别的图片数。",
        "12-28 快照核对：2026 年 12 月 28 日重算共 5,516 张单页任务（含满载 88 张），普通显卡 4,576 张中位 1.04 秒、处理器 434 张中位 4.3 秒、强模型 506 张中位 47.34 秒；另有 368 条 CPU 采样覆盖不足、423 条计时无效、0 条读不出。",
        "为什么只把难页交给强模型：强模型慢得多，所以“自动”先用快模型读一遍，只把难读的页交给它（见第 4 张）；多数图因此停在最快那一档。",
        "数会跟着换：图上的秒数、张数和日期是网页叠上去的，每次更新网站重跑一遍统计程序就换，不用重画图。",
        "出处：网站仓库 `tools/snapshot-localocr-performance.py`（统计程序）和它写出的 `sources/pages/localocr/performance-snapshot.json`；识字服务的任务记录 `_server/jobs`；`localocr/model_profiles.json`"
      ],
      "title": "实测：一张图，多快读完",
      "imageText": "实测：一张图，多快读完\n普通的图　约 N 秒　显卡上的快模型\n显卡被占　约 N 秒　改用 CPU 接着读\n难读的图　约 N 秒　换更细的强模型重读\nN 月 N 日快照　本机单页任务 N 张　含满载时段，分档取中位数\n难读的才换强模型，所以多数图只花 N 秒。",
      "image": "assets/总览-14-v2.webp",
      "width": 1774,
      "height": 887,
      "buttons": [
        {
          "label": "去实况看：最近一次模型自检",
          "href": "/live/project/?id=localocr#models"
        }
      ],
      "buttonArea": [
        2.5,
        3.2,
        40
      ]
    }
  ],
  "skill": [
    {
      "id": "skill-01",
      "title": "封面",
      "image": "assets/看图识字-01-v3.webp",
      "width": 2172,
      "height": 724,
      "detail": [
        "是什么：一份技能，教 AI 接到看图请求时怎么读、读完怎么交代。",
        "真正认字的程序：〔识字放大镜〕，装在用户自己电脑上的识字程序，难读的页会自动换整页模型（一种能看懂整页版面的 AI 模型，比普通识字读得细、也慢一些）重读；这份说明教 AI 什么时候叫它、怎么读懂它交回的结果。",
        "技能 ID：localocr（跟 AI 点名时用得上）",
        "出处：技能说明 `SKILL.md`"
      ],
      "buttons": [
        {
          "label": "回〔识字放大镜〕项目页",
          "href": "/localocr/project.html"
        },
        {
          "label": "看本项目实况",
          "href": "/live/project/?id=localocr"
        }
      ],
      "buttonArea": [
        2.5,
        2.2,
        42
      ],
      "imageText": "看图识字\n跟 AI 说一句读这张图，它按用户要的结果挑读法，把读到的字和拿不准的地方一起交代清楚。"
    },
    {
      "id": "skill-02",
      "title": "按用户要的结果挑读法",
      "image": "assets/看图识字-02-v1.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "识字程序自己会挑：交过去默认先快读一遍，难读的页自动换整页模型重读，用户不用操心选哪个。AI 已经知道是多栏、公式很多的文档，或者用户要的就是表格行列、印章和位置，才直接替用户点对应的读法，省掉绕的那一轮。这几种读法各怎么读，见〔识字放大镜〕。",
        "不按文件名猜：文件名里有“表格”“论文”，也不因此换读法。",
        "先看路再交：可以先只看这次会怎么读、识字程序忙不忙，不真的交任务。",
        "出处：`SKILL.md` 的 Route by requested outcome 一节、`docs/QUICKSTART_FOR_AI.md`"
      ],
      "buttons": [
        {
          "label": "回〔识字放大镜〕项目页",
          "href": "/localocr/project.html"
        }
      ],
      "imageText": "按用户要的结果挑读法\n同样是“看这张图”，要的东西不一样，读法就不一样。\n一两张普通图片，只问大概、问画面里在发生什么：AI 自己看，不去开识字程序。\n要逐字抄下来、要知道字在图上哪里、小字浅字、表格公式印章、一大批文件：交给〔识字放大镜〕，以它读出的原文、位置，和它给每段字打的可信分数（分数越低，越可能认错）为准。\n既要看懂画面、又要准确的字：同一张原图，AI 自己看一遍，〔识字放大镜〕再独立读一遍；AI 看到的、程序读到的、两边对不上的地方，分三处摆出来，不挑一个当答案。\n用户要求只在本机处理：只用〔识字放大镜〕，原图一个像素都不交给网上的 AI 看，也不让识字程序反过来去连网上的 AI。\n电子版的 PDF、Word 这类本来就带着文字的文件，先直接读里面的文字，不当成图片去认。"
    },
    {
      "id": "skill-03",
      "title": "读完交代清楚，拿不准的不替用户拍板",
      "image": "assets/看图识字-03-v8.webp",
      "width": 1774,
      "height": 887,
      "detail": [
        "批量回执：整批交回时，先报“已完成／停在哪份／未开始／跳过”，给出各自的文件和跳过原因。停在半途的那份，另列能取回的页码、还缺的页和需要核对的字所在的位置。",
        "改字和叫停：人工改过的字另记，原识别结果留着，方便对回原图。用户叫停后不自动重交。",
        "位置按文字块标：结果文件按识别出的文字块给位置框，并写明坐标量在哪张图上（原图、转正后的图还是拉平后的图），不是给每一个字画框；模型没返回位置框就留空不硬估，详见〔识字放大镜〕。",
        "出错怎么读：照错误代码分清是输入有问题、正忙、显卡排队出问题，还是超时，不笼统说一句“失败了”；正忙就去查正在跑的那件任务，报出它的任务编号和看进度的地方，不另交一份。",
        "用完交还显卡：显卡是电脑里专门做大量计算的那块部件，识字模型靠它算得快，电脑上别的本地 AI（装在电脑上、在本机算的 AI 程序）也要排队用它。马上要跑别的重活时，读完可以顺手关掉识字程序、把显卡让出来；平时不关，下次读得快。",
        "换模型不碰手上这套：识字模型要升级时，AI 照〔识字放大镜〕的换版本流程，先把新版装在旁边、考过了再换上，换坏了能退回去；用户正在用的那套不被直接改动。",
        "这些结论怎么来的：“确实没字”要拿什么证据、“读全了”怎么对账，见〔识字放大镜〕。",
        "出处：`SKILL.md` 的第 34 行及 Runtime and result contract、Empty-result semantics、Model replacement 几节；`localocr/engines/common.py`（第 55—68 行）、`localocr/cli.py`、`localocr/service.py`"
      ],
      "buttons": [
        {
          "label": "回〔识字放大镜〕项目页",
          "href": "/localocr/project.html"
        }
      ],
      "imageText": "读完交代清楚，拿不准的不替用户拍板\n先交一张短回执，一眼看清这次读得怎样。比如：“扫描件 12 页，读全了；第 3 页右下印章旁那行小字把握低，是‘叁万’还是‘叁千’，请看原图确认；结果在‘合同扫描-识字结果’文件夹里。”要逐字原文和各文字块的位置及对应图，再去翻结果文件。\n关键的小字、浅字，回到原图上那一块再核。AI 自己看出的修正单独标明，记清是哪个文件的哪一块；识字程序原来读出的字、还说不准的地方都原样留着，不被改写。\n交代结论照识字程序的账说：没读出字不说“没有字”，读了一部分不说“读完了”，只快读过一遍的页也会点出来。\n用户叫停，这件事就到此为止，AI 不会自己再跑一遍；以后用户再说一次，才算新的一件。\n识字程序正忙，就告诉用户正在跑的那件任务在哪，不硬挤进去再交一份。"
    }
  ]
};
document.head.append(Object.assign(document.createElement('style'), { textContent: `
  #skill-01 .picture-actions > a[href="/localocr/project.html"] { width: 12.5rem; }
  #skill-01 .picture-actions > a[href="/live/project/?id=localocr"] { width: 12.28rem; }
` }));
