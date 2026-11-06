---
{
 "title": "怎么协作",
 "kind": "how",
 "url": "/how/",
 "tagline": "我、Claude、GPT 和各个项目怎么配合，传的是什么。",
 "toc": [
  {
   "id": "top",
   "label": "开头"
  },
  {
   "id": "handoff",
   "label": "哪些事 AI 自己办，什么时候轮到我"
  },
  {
   "id": "map",
   "label": "全景图"
  },
  {
   "id": "ai-roles",
   "label": "派谁"
  },
  {
   "id": "case-trip",
   "label": "例一"
  },
  {
   "id": "case-restore",
   "label": "例二"
  },
  {
   "id": "case-away",
   "label": "例三"
  },
  {
   "id": "bases",
   "label": "两个底座怎么配合"
  },
  {
   "id": "projects",
   "label": "每个项目从谁拿、给谁（一）"
  },
  {
   "id": "practice",
   "label": "我的 AI 实践"
  }
 ],
 "page": {
  "schema": "site-b2.page.v1",
  "page": "how",
  "kind": "how",
  "title": "怎么协作",
  "url": "/how/",
  "tagline": "我、Claude、GPT 和各个项目怎么配合，传的是什么。",
  "status": "",
  "public": true,
  "repo_url": null,
  "capability": "",
  "based_on": {
   "facts": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pipe\\p2\\facts-how.md",
   "rules_release": "E204（55598a0d57dcdaff27ec683d64c9cdb32a03d6b1）",
   "model_roster": "config/model-roster.json",
   "b1_pages": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\*\\page.json（10 月 1 日读取）",
   "pcconfig_commit": "91b73e4ba6fc3a7f195611eaed75e67b8a06fe9c 2026-10-01",
   "model_roster_source": "E:\\.agents\\config\\model-roster.json",
   "model_roster_generated_beijing_date": "2026-11-05"
  },
  "video_prompt": "6 秒，16:9，只取第 1 屏右边那幅水彩地图插画当第一帧，镜头和构图完全不动。只让插画里的东西轻轻动：湖面泛起细小的波纹、反光慢慢移动；岛与岛之间的小路和木桥上，几颗淡绿色小光点沿着路一颗接一颗缓缓流过去，到了另一座岛就轻轻亮一下再暗下去；岛上小房子的窗口依次亮起柔和的浅绿光再暗回去；右上角伸进画面的那枝绿叶随微风轻摇，一片小叶子飘落到湖面，漾开一圈涟漪；压在左下角的毛笔保持不动。画面里不出现任何文字，不添加新东西，四周白色纸面保持干净。首尾衔接成无缝循环，水彩画风不变，没有声音。",
  "video_prompt_en": "6 seconds, 16:9. Use only the watercolor map illustration on the right side of screen 1 as the first frame. Keep the camera and composition completely still. Gently animate only what is in the picture: tiny ripples spread across the lake and the reflections drift slowly; along the little paths and wooden bridges between the islands, a few pale green dots of light flow slowly one after another, glowing softly when they reach the next island and then fading; the windows of the small houses on the islands light up with a soft pale green glow one by one and dim again; the green sprig reaching in from the upper right sways in a light breeze, and one small leaf drifts down onto the lake, sending out a single ring of ripples; the brush lying at the lower left stays still. No text anywhere, add nothing new, keep the white paper around the edges clean. The last frame matches the first for a seamless loop, same watercolor style, no audio.",
  "registry": {
   "nodes": [
    {
     "id": "agents",
     "name": "AI 规则与技能基座",
     "region": "bases",
     "href": "/projects/agents/",
     "anchor": "/how/#agents"
    },
    {
     "id": "pcconfig",
     "name": "电脑配置与恢复",
     "region": "bases",
     "href": "/projects/pcconfig/",
     "anchor": "/how/#pcconfig"
    },
    {
     "id": "github-local-index",
     "name": "GitHub 项目总索引",
     "region": "bases",
     "href": "/projects/github-local-index/",
     "anchor": "/how/#github-local-index"
    },
    {
     "id": "password-center",
     "name": "密码中心",
     "region": "safety",
     "href": "/projects/password-center/",
     "anchor": "/how/#password-center"
    },
    {
     "id": "vault-tool",
     "name": "本地加密库",
     "region": "safety",
     "href": "/projects/vault-tool/",
     "anchor": "/how/#vault-tool"
    },
    {
     "id": "daily-preferences",
     "name": "个人理解库",
     "region": "know-me",
     "href": "/projects/daily-preferences/",
     "anchor": "/how/#daily-preferences"
    },
    {
     "id": "personal-expression",
     "name": "个人表达",
     "region": "know-me",
     "href": "/projects/personal-expression/",
     "anchor": "/how/#personal-expression"
    },
    {
     "id": "personal-health",
     "name": "个人健康",
     "region": "know-me",
     "href": "/projects/personal-health/",
     "anchor": "/how/#personal-health"
    },
    {
     "id": "learning",
     "name": "学习方法",
     "region": "know-me",
     "href": "/projects/learning/",
     "anchor": "/how/#learning"
    },
    {
     "id": "personal-media",
     "name": "照片视频录音管理",
     "region": "my-data",
     "href": "/projects/personal-media/",
     "anchor": "/how/#personal-media"
    },
    {
     "id": "personal-materials",
     "name": "个人材料查找",
     "region": "my-data",
     "href": "/projects/personal-materials/",
     "anchor": "/how/#personal-materials"
    },
    {
     "id": "wechatdirect",
     "name": "微信聊天读取",
     "region": "my-data",
     "href": "/projects/wechatdirect/",
     "anchor": "/how/#wechatdirect"
    },
    {
     "id": "chinese-asr",
     "name": "中文语音转写",
     "region": "see-hear",
     "href": "/projects/chinese-asr/",
     "anchor": "/how/#chinese-asr"
    },
    {
     "id": "localocr",
     "name": "本地文字识别",
     "region": "see-hear",
     "href": "/projects/localocr/",
     "anchor": "/how/#localocr"
    },
    {
     "id": "video-scaffold",
     "name": "本地视频制作",
     "region": "make",
     "href": "/projects/video-scaffold/",
     "anchor": "/how/#video-scaffold"
    },
    {
     "id": "personal-formal-documents",
     "name": "文书和材料制作",
     "region": "make",
     "href": "/projects/personal-formal-documents/",
     "anchor": "/how/#personal-formal-documents"
    },
    {
     "id": "work-delivery-copilot",
     "name": "工作支持与交付",
     "region": "make",
     "href": "/projects/work-delivery-copilot/",
     "anchor": "/how/#work-delivery-copilot"
    },
    {
     "id": "typora-theme-pack",
     "name": "Typora 薄荷主题",
     "region": "make",
     "href": "/projects/typora-theme-pack/",
     "anchor": "/how/#typora-theme-pack"
    },
    {
     "id": "codex-memory",
     "name": "AI 备份",
     "region": "backup",
     "href": "/projects/codex-memory/",
     "anchor": "/how/#codex-memory"
    },
    {
     "id": "devconfig-backup",
     "name": "开发配置备份",
     "region": "backup",
     "href": "/projects/devconfig-backup/",
     "anchor": "/how/#devconfig-backup"
    },
    {
     "id": "steam-millennium-config-backup",
     "name": "Steam 外观备份",
     "region": "backup",
     "href": "/projects/steam-millennium-config-backup/",
     "anchor": "/how/#steam-millennium-config-backup"
    },
    {
     "id": "remote-control",
     "name": "电脑远程控制",
     "region": "remote",
     "href": "/projects/remote-control/",
     "anchor": "/how/#remote-control"
    },
    {
     "id": "sunshine-remote-streaming",
     "name": "远程电脑串流",
     "region": "remote",
     "href": "/projects/sunshine-remote-streaming/",
     "anchor": "/how/#sunshine-remote-streaming"
    },
    {
     "id": "proxyclean",
     "name": "代理上网修复",
     "region": "remote",
     "href": "/projects/proxyclean/",
     "anchor": "/how/#proxyclean"
    },
    {
     "id": "pc-panel-hub",
     "name": "双屏信息中心",
     "region": "pc-daily",
     "href": "/projects/pc-panel-hub/",
     "anchor": "/how/#pc-panel-hub"
    },
    {
     "id": "timeaudit",
     "name": "电脑使用与性能记录",
     "region": "pc-daily",
     "href": "/projects/timeaudit/",
     "anchor": "/how/#timeaudit"
    },
    {
     "id": "ramdisk-guardian",
     "name": "内存盘守护",
     "region": "pc-daily",
     "href": "/projects/ramdisk-guardian/",
     "anchor": "/how/#ramdisk-guardian"
    },
    {
     "id": "emerald-veil",
     "name": "屏保与壁纸",
     "region": "pc-daily",
     "href": "/projects/emerald-veil/",
     "anchor": "/how/#emerald-veil"
    },
    {
     "id": "ai-cli-profile-manager",
     "name": "AI 工具配置管理",
     "region": "pc-daily",
     "href": "/projects/ai-cli-profile-manager/",
     "anchor": "/how/#ai-cli-profile-manager"
    },
    {
     "id": "me",
     "name": "我",
     "region": "hub",
     "href": null,
     "anchor": null
    },
    {
     "id": "phone",
     "name": "手机",
     "region": "hub",
     "href": null,
     "anchor": null
    },
    {
     "id": "claude",
     "name": "Claude",
     "region": "hub",
     "href": null,
     "anchor": null
    },
    {
     "id": "gpt",
     "name": "GPT（在 Codex 里）",
     "region": "hub",
     "href": null,
     "anchor": null
    },
    {
     "id": "laptop",
     "name": "副机（第二台笔记本）",
     "region": "outside",
     "href": null,
     "anchor": null
    },
    {
     "id": "google",
     "name": "Google 云端",
     "region": "outside",
     "href": null,
     "anchor": null
    },
    {
     "id": "github",
     "name": "GitHub",
     "region": "outside",
     "href": null,
     "anchor": null
    },
    {
     "id": "site",
     "name": "网站：驾驶舱、授权与状态",
     "region": "outside",
     "href": null,
     "anchor": null
    },
    {
     "id": "personal-finance",
     "name": "个人财务",
     "region": "know-me",
     "href": "/projects/personal-finance/",
     "anchor": "/how/#personal-finance"
    },
    {
     "id": "phone-collector",
     "name": "手机采集",
     "region": "my-data",
     "href": "/projects/phone-collector/",
     "anchor": "/how/#phone-collector"
    }
   ],
   "groups": [
    {
     "id": "g-bases",
     "name": "两个底座"
    },
    {
     "id": "g-safety",
     "name": "安全"
    },
    {
     "id": "g-know-me",
     "name": "了解我"
    },
    {
     "id": "g-my-data",
     "name": "我的资料"
    },
    {
     "id": "g-see-hear",
     "name": "看和听"
    },
    {
     "id": "g-make",
     "name": "做成品"
    },
    {
     "id": "g-backup",
     "name": "备份"
    },
    {
     "id": "g-remote",
     "name": "远程"
    },
    {
     "id": "g-pc-daily",
     "name": "电脑日常"
    }
   ],
   "relations": [
    {
     "from": "me",
     "to": "claude",
     "kind": "文字",
     "what": "要求和决定",
     "on_map": true,
     "source": "AGENTS.md 约法；agents/page.json agents-02",
     "id": "r-01-me-claude"
    },
    {
     "from": "me",
     "to": "gpt",
     "kind": "文字",
     "what": "要求和决定（在 Codex 里直接交代）",
     "on_map": true,
     "source": "agents/page.json agents-02",
     "id": "r-02-me-gpt"
    },
    {
     "from": "me",
     "to": "phone",
     "kind": "文字",
     "what": "在手机 ChatGPT 里说要做的事",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json remote-control-02",
     "id": "r-03-me-phone"
    },
    {
     "from": "claude",
     "to": "gpt",
     "kind": "文件",
     "what": "任务文件（经包装脚本派出）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1149；model-roster.json hosts.claude",
     "id": "r-04-claude-gpt"
    },
    {
     "from": "gpt",
     "to": "claude",
     "kind": "文件",
     "what": "报告和最后一条消息",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1149",
     "id": "r-05-gpt-claude"
    },
    {
     "from": "agents",
     "to": "claude",
     "kind": "文件",
     "what": "当前生效的规则、技能目录、钩子",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1135,1142",
     "id": "r-06-agents-claude"
    },
    {
     "from": "agents",
     "to": "gpt",
     "kind": "文件",
     "what": "当前生效的规则、技能目录、钩子",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1135,1142",
     "id": "r-07-agents-gpt"
    },
    {
     "from": "password-center",
     "to": "agents",
     "kind": "状态",
     "what": "个人资料锁没锁、无限制授权开没开",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1170",
     "id": "r-08-password-center-agents"
    },
    {
     "from": "github-local-index",
     "to": "agents",
     "kind": "状态",
     "what": "（冻结前）仓库准入事实",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\page.json:1177",
     "id": "r-09-github-local-index-agents"
    },
    {
     "from": "agents",
     "to": "github-local-index",
     "kind": "文件",
     "what": "（冻结前）当前生效的规则",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\github-local-index\\page.json:951",
     "id": "r-10-agents-github-local-index"
    },
    {
     "from": "github",
     "to": "github-local-index",
     "kind": "状态",
     "what": "（冻结前）仓库身份、公开还是私有、默认分支",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\github-local-index\\page.json:944",
     "id": "r-11-github-github-local-index"
    },
    {
     "from": "github-local-index",
     "to": "claude",
     "kind": "状态",
     "what": "（冻结前）项目准入、同步情况、私有配套文档在哪",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\github-local-index\\page.json:986",
     "id": "r-12-github-local-index-claude"
    },
    {
     "from": "github-local-index",
     "to": "site",
     "kind": "状态",
     "what": "（冻结前）网站上公开的项目名单、提交和同步状态",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\github-local-index\\page.json:993,1000",
     "id": "r-13-github-local-index-site"
    },
    {
     "from": "pcconfig",
     "to": "site",
     "kind": "状态",
     "what": "驾驶舱的只读数据",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pcconfig\\page.json:2153",
     "id": "r-14-pcconfig-site"
    },
    {
     "from": "me",
     "to": "password-center",
     "kind": "状态",
     "what": "本人验证结果",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\password-center\\page.json:1467",
     "id": "r-15-me-password-center"
    },
    {
     "from": "timeaudit",
     "to": "password-center",
     "kind": "文字",
     "what": "剪贴板历史（只读）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\password-center\\page.json:1495",
     "id": "r-16-timeaudit-password-center"
    },
    {
     "from": "password-center",
     "to": "remote-control",
     "kind": "状态",
     "what": "登录核对、资料锁和授权状态",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1179",
     "id": "r-17-password-center-remote-control"
    },
    {
     "from": "password-center",
     "to": "ai-cli-profile-manager",
     "kind": "文件",
     "what": "登记过的运行凭据",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ai-cli-profile-manager\\page.json:1181",
     "id": "r-18-password-center-ai-cli-profile-manager"
    },
    {
     "from": "password-center",
     "to": "pcconfig",
     "kind": "文件",
     "what": "加密恢复集，复制到 G、H 盘",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\password-center\\page.json:1509",
     "id": "r-19-password-center-pcconfig"
    },
    {
     "from": "me",
     "to": "vault-tool",
     "kind": "文件",
     "what": "我选中的文件",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\vault-tool\\page.json:758",
     "id": "r-20-me-vault-tool"
    },
    {
     "from": "vault-tool",
     "to": "google",
     "kind": "文件",
     "what": "回读核对过的加密包（私人云端）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\vault-tool\\page.json:772",
     "id": "r-21-vault-tool-google"
    },
    {
     "from": "personal-media",
     "to": "daily-preferences",
     "kind": "文字",
     "what": "能反复用的事实",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\daily-preferences\\page.json:1135",
     "id": "r-22-personal-media-daily-preferences"
    },
    {
     "from": "chinese-asr",
     "to": "daily-preferences",
     "kind": "文字",
     "what": "已有的转写、待复核的候选",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\daily-preferences\\page.json:1177",
     "id": "r-23-chinese-asr-daily-preferences"
    },
    {
     "from": "localocr",
     "to": "daily-preferences",
     "kind": "文字",
     "what": "选中图片里的字",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\daily-preferences\\page.json:1184",
     "id": "r-24-localocr-daily-preferences"
    },
    {
     "from": "daily-preferences",
     "to": "learning",
     "kind": "文字",
     "what": "相关的背景和偏好",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\daily-preferences\\page.json:1128",
     "id": "r-25-daily-preferences-learning"
    },
    {
     "from": "daily-preferences",
     "to": "work-delivery-copilot",
     "kind": "文字",
     "what": "必要的语境",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\work-delivery-copilot\\page.json:478",
     "id": "r-26-daily-preferences-work-delivery-copilot"
    },
    {
     "from": "daily-preferences",
     "to": "personal-expression",
     "kind": "文字",
     "what": "（冻结前）已有的意思和语境",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-expression\\page.json:747",
     "id": "r-27-daily-preferences-personal-expression"
    },
    {
     "from": "daily-preferences",
     "to": "personal-formal-documents",
     "kind": "文字",
     "what": "必要的基本情况",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-formal-documents\\page.json:527",
     "id": "r-28-daily-preferences-personal-formal-documents"
    },
    {
     "from": "daily-preferences",
     "to": "personal-health",
     "kind": "文字",
     "what": "相关背景",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-health\\page.json:698",
     "id": "r-29-daily-preferences-personal-health"
    },
    {
     "from": "personal-health",
     "to": "daily-preferences",
     "kind": "文字",
     "what": "作息和有依据的新认识",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-health\\page.json:663",
     "id": "r-30-personal-health-daily-preferences"
    },
    {
     "from": "wechatdirect",
     "to": "personal-expression",
     "kind": "文字",
     "what": "（冻结前）挑出的表达样本",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-expression\\page.json:740",
     "id": "r-31-wechatdirect-personal-expression"
    },
    {
     "from": "me",
     "to": "learning",
     "kind": "文字",
     "what": "学习要求",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\learning\\page.json:640",
     "id": "r-32-me-learning"
    },
    {
     "from": "pcconfig",
     "to": "learning",
     "kind": "状态",
     "what": "本地模型排队",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\learning\\page.json:675",
     "id": "r-33-pcconfig-learning"
    },
    {
     "from": "daily-preferences",
     "to": "pcconfig",
     "kind": "文件",
     "what": "资料副本，进每天的备份",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\daily-preferences\\page.json:1205",
     "id": "r-34-daily-preferences-pcconfig"
    },
    {
     "from": "phone",
     "to": "personal-media",
     "kind": "文件",
     "what": "照片、视频、录音和共享文件（插线导入）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-media\\page.json:1193；facts-how U03",
     "id": "r-35-phone-personal-media"
    },
    {
     "from": "personal-media",
     "to": "chinese-asr",
     "kind": "文件",
     "what": "选中的录音",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\chinese-asr\\page.json:1017",
     "id": "r-36-personal-media-chinese-asr"
    },
    {
     "from": "chinese-asr",
     "to": "personal-media",
     "kind": "文字",
     "what": "正文、疑点、逐句时间",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\chinese-asr\\page.json:1010",
     "id": "r-37-chinese-asr-personal-media"
    },
    {
     "from": "personal-media",
     "to": "localocr",
     "kind": "文件",
     "what": "选中的图片",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\localocr\\page.json:836",
     "id": "r-38-personal-media-localocr"
    },
    {
     "from": "localocr",
     "to": "personal-media",
     "kind": "文字",
     "what": "认出的字，写进搜索记录",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\localocr\\page.json:864",
     "id": "r-39-localocr-personal-media"
    },
    {
     "from": "personal-media",
     "to": "personal-materials",
     "kind": "文件",
     "what": "留下的文档登记、手机文档指纹",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-materials\\page.json:611",
     "id": "r-40-personal-media-personal-materials"
    },
    {
     "from": "personal-media",
     "to": "google",
     "kind": "文件",
     "what": "照片视频进 Google 相册，录音进云端硬盘",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-media\\page.json:1214,1221",
     "id": "r-41-personal-media-google"
    },
    {
     "from": "personal-media",
     "to": "pcconfig",
     "kind": "文件",
     "what": "原件在 E 盘，每天进 G、H 盘",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-media\\page.json:1207",
     "id": "r-42-personal-media-pcconfig"
    },
    {
     "from": "pcconfig",
     "to": "personal-media",
     "kind": "状态",
     "what": "同步和上云的触发",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-media\\page.json:1186",
     "id": "r-43-pcconfig-personal-media"
    },
    {
     "from": "personal-materials",
     "to": "localocr",
     "kind": "文件",
     "what": "没有文字层的 PDF",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-materials\\page.json:625",
     "id": "r-44-personal-materials-localocr"
    },
    {
     "from": "localocr",
     "to": "personal-materials",
     "kind": "文字",
     "what": "对得回页码的字",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-materials\\page.json:639",
     "id": "r-45-localocr-personal-materials"
    },
    {
     "from": "personal-materials",
     "to": "personal-formal-documents",
     "kind": "文字",
     "what": "原件在哪、第几页",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-formal-documents\\page.json:534",
     "id": "r-46-personal-materials-personal-formal-documents"
    },
    {
     "from": "wechatdirect",
     "to": "chinese-asr",
     "kind": "文件",
     "what": "语音转成的 WAV",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\wechatdirect\\page.json:816",
     "id": "r-47-wechatdirect-chinese-asr"
    },
    {
     "from": "wechatdirect",
     "to": "daily-preferences",
     "kind": "文字",
     "what": "点名那一段的消息",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\wechatdirect\\page.json:823",
     "id": "r-48-wechatdirect-daily-preferences"
    },
    {
     "from": "chinese-asr",
     "to": "video-scaffold",
     "kind": "文字",
     "what": "已知文案每个字的起止时间",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\chinese-asr\\page.json:1038",
     "id": "r-49-chinese-asr-video-scaffold"
    },
    {
     "from": "video-scaffold",
     "to": "chinese-asr",
     "kind": "文件",
     "what": "缺时间戳的配音和文案",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\video-scaffold\\page.json:778",
     "id": "r-50-video-scaffold-chinese-asr"
    },
    {
     "from": "video-scaffold",
     "to": "me",
     "kind": "文件",
     "what": "成片、封面、章节、字幕、交付清单",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\video-scaffold\\page.json:799",
     "id": "r-51-video-scaffold-me"
    },
    {
     "from": "personal-formal-documents",
     "to": "me",
     "kind": "文件",
     "what": "能核对、能签的 Word 和 PDF",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\personal-formal-documents\\page.json:562",
     "id": "r-52-personal-formal-documents-me"
    },
    {
     "from": "work-delivery-copilot",
     "to": "me",
     "kind": "文件",
     "what": "前后一致的交付文件",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\work-delivery-copilot\\page.json:513",
     "id": "r-53-work-delivery-copilot-me"
    },
    {
     "from": "typora-theme-pack",
     "to": "devconfig-backup",
     "kind": "文件",
     "what": "Typora 的设置",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\typora-theme-pack\\page.json:626",
     "id": "r-54-typora-theme-pack-devconfig-backup"
    },
    {
     "from": "pcconfig",
     "to": "chinese-asr",
     "kind": "状态",
     "what": "显卡排队",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\chinese-asr\\page.json:1052",
     "id": "r-55-pcconfig-chinese-asr"
    },
    {
     "from": "pcconfig",
     "to": "localocr",
     "kind": "状态",
     "what": "显卡排队",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\localocr\\page.json:850",
     "id": "r-56-pcconfig-localocr"
    },
    {
     "from": "pcconfig",
     "to": "video-scaffold",
     "kind": "状态",
     "what": "运行环境和显卡排队",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\video-scaffold\\page.json:771",
     "id": "r-57-pcconfig-video-scaffold"
    },
    {
     "from": "codex-memory",
     "to": "pcconfig",
     "kind": "文件",
     "what": "G 盘上核对过的恢复点，再复制到 H",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\codex-memory\\page.json:912,919",
     "id": "r-58-codex-memory-pcconfig"
    },
    {
     "from": "devconfig-backup",
     "to": "google",
     "kind": "文件",
     "what": "配置包和核对过的微信副本（私人云端硬盘）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\devconfig-backup\\page.json:740",
     "id": "r-59-devconfig-backup-google"
    },
    {
     "from": "devconfig-backup",
     "to": "pcconfig",
     "kind": "文件",
     "what": "G 盘上的配置包和微信热备，再复制到 H",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\devconfig-backup\\page.json:747",
     "id": "r-60-devconfig-backup-pcconfig"
    },
    {
     "from": "steam-millennium-config-backup",
     "to": "pcconfig",
     "kind": "文件",
     "what": "G 盘快照，再复制到 H",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\steam-millennium-config-backup\\page.json:765,772",
     "id": "r-61-steam-millennium-config-backup-pcconfig"
    },
    {
     "from": "steam-millennium-config-backup",
     "to": "github",
     "kind": "文件",
     "what": "不含运行记录的配置",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\steam-millennium-config-backup\\page.json:793",
     "id": "r-62-steam-millennium-config-backup-github"
    },
    {
     "from": "timeaudit",
     "to": "pcconfig",
     "kind": "文件",
     "what": "数据库备份进 G，再复制到 H",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\timeaudit\\page.json:999",
     "id": "r-63-timeaudit-pcconfig"
    },
    {
     "from": "phone",
     "to": "remote-control",
     "kind": "文字",
     "what": "ChatGPT 的工具请求",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1165",
     "id": "r-64-phone-remote-control"
    },
    {
     "from": "claude",
     "to": "remote-control",
     "kind": "文字",
     "what": "Claude、Codex 的工具请求（连副机）",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1165",
     "id": "r-65-claude-remote-control"
    },
    {
     "from": "remote-control",
     "to": "phone",
     "kind": "文字",
     "what": "执行结果回到发起的 AI",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1186",
     "id": "r-66-remote-control-phone"
    },
    {
     "from": "agents",
     "to": "remote-control",
     "kind": "文件",
     "what": "当前生效的规则，连上时附给对方",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1179",
     "id": "r-67-agents-remote-control"
    },
    {
     "from": "remote-control",
     "to": "laptop",
     "kind": "文字",
     "what": "在副机上跑命令、读写文件、操作桌面",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1235",
     "id": "r-68-remote-control-laptop"
    },
    {
     "from": "remote-control",
     "to": "site",
     "kind": "状态",
     "what": "授权与状态页和驾驶舱的状态",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\remote-control\\page.json:1193",
     "id": "r-69-remote-control-site"
    },
    {
     "from": "pcconfig",
     "to": "remote-control",
     "kind": "文件",
     "what": "程序、服务和恢复登记（住在这里）",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pcconfig\\page.json:2160",
     "id": "r-70-pcconfig-remote-control"
    },
    {
     "from": "sunshine-remote-streaming",
     "to": "phone",
     "kind": "画面",
     "what": "主机桌面画面，送到 Moonlight",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\sunshine-remote-streaming\\page.json:759",
     "id": "r-71-sunshine-remote-streaming-phone"
    },
    {
     "from": "sunshine-remote-streaming",
     "to": "laptop",
     "kind": "画面",
     "what": "主机桌面画面，送到 Moonlight",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\sunshine-remote-streaming\\page.json:759",
     "id": "r-72-sunshine-remote-streaming-laptop"
    },
    {
     "from": "laptop",
     "to": "sunshine-remote-streaming",
     "kind": "画面",
     "what": "鼠标键盘操作传回主机",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\sunshine-remote-streaming\\page.json:745",
     "id": "r-73-laptop-sunshine-remote-streaming"
    },
    {
     "from": "pcconfig",
     "to": "proxyclean",
     "kind": "状态",
     "what": "现在用的代理软件登记",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\proxyclean\\page.json:589",
     "id": "r-75-pcconfig-proxyclean"
    },
    {
     "from": "proxyclean",
     "to": "claude",
     "kind": "状态",
     "what": "检查和修复结果",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\proxyclean\\page.json:617",
     "id": "r-76-proxyclean-claude"
    },
    {
     "from": "timeaudit",
     "to": "pc-panel-hub",
     "kind": "状态",
     "what": "游戏帧数据",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pc-panel-hub\\page.json:1059",
     "id": "r-77-timeaudit-pc-panel-hub"
    },
    {
     "from": "pc-panel-hub",
     "to": "site",
     "kind": "状态",
     "what": "网络延迟、抖动、丢包（不含程序名和地址）",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pc-panel-hub\\page.json:1129",
     "id": "r-78-pc-panel-hub-site"
    },
    {
     "from": "timeaudit",
     "to": "claude",
     "kind": "文字",
     "what": "卡顿时的性能历史摘要",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\timeaudit\\page.json:978",
     "id": "r-79-timeaudit-claude"
    },
    {
     "from": "pcconfig",
     "to": "ramdisk-guardian",
     "kind": "状态",
     "what": "（冻结前）Z 盘的用途和容量登记",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ramdisk-guardian\\page.json:669",
     "id": "r-80-pcconfig-ramdisk-guardian"
    },
    {
     "from": "ramdisk-guardian",
     "to": "site",
     "kind": "状态",
     "what": "（冻结前）计划任务运行状态",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ramdisk-guardian\\page.json:676",
     "id": "r-81-ramdisk-guardian-site"
    },
    {
     "from": "pcconfig",
     "to": "emerald-veil",
     "kind": "状态",
     "what": "主屏黑幕期间的暂停标记",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\emerald-veil\\page.json:795",
     "id": "r-82-pcconfig-emerald-veil"
    },
    {
     "from": "ai-cli-profile-manager",
     "to": "gpt",
     "kind": "文件",
     "what": "选好的模型路线和启动配置",
     "on_map": true,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ai-cli-profile-manager\\page.json:1160",
     "id": "r-83-ai-cli-profile-manager-gpt"
    },
    {
     "from": "ai-cli-profile-manager",
     "to": "pcconfig",
     "kind": "状态",
     "what": "桌面桥文件指纹和待验收状态",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ai-cli-profile-manager\\page.json:1167",
     "id": "r-84-ai-cli-profile-manager-pcconfig"
    },
    {
     "from": "pcconfig",
     "to": "ai-cli-profile-manager",
     "kind": "状态",
     "what": "显卡排队服务和运行配置",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\ai-cli-profile-manager\\page.json:1174",
     "id": "r-85-pcconfig-ai-cli-profile-manager"
    },
    {
     "from": "codex-memory",
     "to": "site",
     "kind": "状态",
     "what": "备份回执",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\codex-memory\\page.json:905",
     "id": "r-86-codex-memory-site"
    },
    {
     "from": "devconfig-backup",
     "to": "site",
     "kind": "状态",
     "what": "备份回执",
     "on_map": false,
     "source": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\devconfig-backup\\page.json:712",
     "id": "r-87-devconfig-backup-site"
    },
    {
     "id": "r-phone-phone-collector",
     "from": "phone",
     "to": "phone-collector",
     "kind": "状态",
     "what": "应用使用、装机清单、定位",
     "on_map": true,
     "source": "_构图同步-base.md"
    },
    {
     "id": "r-phone-collector-daily-preferences",
     "from": "phone-collector",
     "to": "daily-preferences",
     "kind": "文件",
     "what": "AI 刷新手机来源时导入",
     "on_map": true,
     "source": "_构图同步-base.md"
    },
    {
     "id": "r-me-personal-finance",
     "from": "me",
     "to": "personal-finance",
     "kind": "文字",
     "what": "几项算不出来的数",
     "on_map": true,
     "source": "_构图同步-base.md"
    },
    {
     "id": "r-personal-finance-claude",
     "from": "personal-finance",
     "to": "claude",
     "kind": "文字",
     "what": "财务现状",
     "on_map": true,
     "source": "_构图同步-base.md"
    },
    {
     "id": "r-personal-finance-gpt",
     "from": "personal-finance",
     "to": "gpt",
     "kind": "文字",
     "what": "财务现状",
     "on_map": true,
     "source": "_构图同步-base.md"
    }
   ],
   "relations_spec": {
    "who_draws": "全景图（how-02）和三个例子左边的小地图，图里都不画连线；连线、光点和点亮全部由网页程序按本表画在图上面。项目关系变了只改本表，不重画图。",
    "fields": "from、to：节点 id（见 nodes）；kind：文件、文字、状态、画面四种之一；what：线上传的是什么，鼠标停在线上时用小字提示；on_map：true 的在全景图上画线，false 的是和三个底座的通用关系（规则、路径和显卡排队、G 到 H 的复制、仓库准入），全景图上不画线，由底边“三个底座给所有项目的”一行代表，点亮时只把对应的底座牌子一起亮起；source：出处。",
    "line_style": "实线＝文件，虚线＝文字，点线＝状态，双线＝画面；颜色都用全站的绿，线宽约 2px，水彩感的轻微抖动；终点一个小箭头指向拿东西的一方；同一对节点两个方向都有关系时画成并排的两条。",
    "dots": "每条线上一两颗淡绿小光点，从 from 流向 to，约 3 秒走完一趟；系统设了“减少动态”的访客不放光点。",
    "hover": "电脑上鼠标移到一块牌子上：它和所有以它为 from 或 to 的关系、对面的牌子保持原色，线加粗、光点加快；其余牌子和线盖一层约 70% 不透明的白，变淡。手机上点一下牌子先点亮，再点一下进项目页。",
    "hash": "从项目页带 #<slug> 进来时，滚到全景图，自动点亮这个项目约 6 秒（同 hover），然后恢复。",
    "node_boxes": "牌子在图上的位置：拼页时按牌子上的字在生成图里找出外框，写回 map_layout 的 measured 字段，线从外框边缘连出。"
   },
   "map_layout": {
    "unit": "牌子中心在画面里的位置，横、竖都按画面宽、高的百分比；这是给生图的目标位置，生成后以实测外框为准",
    "landscape": {
     "hub": {
      "center": [
       50,
       42
      ],
      "rows": [
       [
        "me",
        "phone"
       ],
       [
        "claude",
        "gpt"
       ]
      ]
     },
     "regions": {
      "know-me": {
       "center": [
        13,
        20
       ],
       "order": [
        "daily-preferences",
        "personal-expression",
        "personal-health",
        "learning",
        "personal-finance"
       ]
      },
      "my-data": {
       "center": [
        37,
        20
       ],
       "order": [
        "personal-media",
        "personal-materials",
        "wechatdirect",
        "phone-collector"
       ]
      },
      "see-hear": {
       "center": [
        63,
        20
       ],
       "order": [
        "chinese-asr",
        "localocr"
       ]
      },
      "make": {
       "center": [
        87,
        20
       ],
       "order": [
        "video-scaffold",
        "personal-formal-documents",
        "work-delivery-copilot",
        "typora-theme-pack"
       ]
      },
      "safety": {
       "center": [
        15,
        44
       ],
       "order": [
        "password-center",
        "vault-tool"
       ]
      },
      "remote": {
       "center": [
        85,
        44
       ],
       "order": [
        "remote-control",
        "sunshine-remote-streaming",
        "proxyclean"
       ]
      },
      "backup": {
       "center": [
        27,
        66
       ],
       "order": [
        "codex-memory",
        "devconfig-backup",
        "steam-millennium-config-backup"
       ]
      },
      "pc-daily": {
       "center": [
        73,
        66
       ],
       "order": [
        "pc-panel-hub",
        "timeaudit",
        "ramdisk-guardian",
        "emerald-veil",
        "ai-cli-profile-manager"
       ]
      },
      "bases": {
       "center": [
        50,
        86
       ],
       "order": [
        "agents",
        "pcconfig",
        "github-local-index"
       ],
       "x": [
        22,
        50,
        78
       ]
      }
     },
     "outside": {
      "site": [
       50,
       9
      ],
      "google": [
       4,
       66
      ],
      "github": [
       50,
       68
      ],
      "laptop": [
       96,
       66
      ]
     },
     "per_island": "岛上的牌子按 order 一行两块，从左到右、从上到下"
    },
    "portrait": {
     "order_top_to_bottom": [
      "标题和说明",
      "site",
      "hub",
      [
       "know-me",
       "my-data"
      ],
      [
       "see-hear",
       "make"
      ],
      [
       "safety",
       "remote"
      ],
      [
       "backup",
       "github",
       "pc-daily"
      ],
      "bases",
      "页脚小字"
     ],
     "outside": {
      "google": "备份那座岛左侧岸边",
      "laptop": "远程那座岛右侧岸边"
     },
     "per_island": "同横版，一行两块"
    },
    "measured": {}
   },
   "case_steps": [
    {
     "case": "case-trip",
     "step": 1,
     "screen": "how-09",
     "nodes": [
      "phone",
      "remote-control"
     ]
    },
    {
     "case": "case-trip",
     "step": 2,
     "screen": "how-09",
     "nodes": [
      "claude",
      "gpt"
     ]
    },
    {
     "case": "case-trip",
     "step": 3,
     "screen": "how-09",
     "nodes": [
      "phone",
      "personal-media",
      "claude"
     ]
    },
    {
     "case": "case-trip",
     "step": 4,
     "screen": "how-10",
     "nodes": [
      "personal-media",
      "chinese-asr",
      "localocr",
      "claude"
     ]
    },
    {
     "case": "case-trip",
     "step": 5,
     "screen": "how-10",
     "nodes": [
      "daily-preferences",
      "claude",
      "video-scaffold",
      "gpt"
     ]
    },
    {
     "case": "case-trip",
     "step": 6,
     "screen": "how-10",
     "nodes": [
      "video-scaffold",
      "remote-control",
      "phone",
      "pcconfig",
      "personal-media",
      "google"
     ]
    },
    {
     "case": "case-restore",
     "step": 1,
     "screen": "how-11",
     "nodes": [
      "me",
      "pcconfig"
     ]
    },
    {
     "case": "case-restore",
     "step": 2,
     "screen": "how-11",
     "nodes": [
      "me",
      "password-center"
     ]
    },
    {
     "case": "case-restore",
     "step": 3,
     "screen": "how-11",
     "nodes": [
      "pcconfig"
     ]
    },
    {
     "case": "case-restore",
     "step": 4,
     "screen": "how-11",
     "nodes": [
      "github-local-index",
      "pcconfig",
      "agents"
     ]
    },
    {
     "case": "case-restore",
     "step": 5,
     "screen": "how-12",
     "nodes": [
      "devconfig-backup",
      "google"
     ]
    },
    {
     "case": "case-restore",
     "step": 6,
     "screen": "how-12",
     "nodes": [
      "codex-memory"
     ]
    },
    {
     "case": "case-restore",
     "step": 7,
     "screen": "how-12",
     "nodes": [
      "me",
      "site"
     ]
    },
    {
     "case": "case-away",
     "step": 1,
     "screen": "how-13",
     "nodes": [
      "phone",
      "laptop",
      "sunshine-remote-streaming"
     ]
    },
    {
     "case": "case-away",
     "step": 2,
     "screen": "how-13",
     "nodes": [
      "phone",
      "laptop"
     ]
    },
    {
     "case": "case-away",
     "step": 3,
     "screen": "how-13",
     "nodes": [
      "remote-control",
      "claude",
      "gpt",
      "laptop"
     ]
    },
    {
     "case": "case-away",
     "step": 4,
     "screen": "how-13",
     "nodes": [
      "phone",
      "remote-control"
     ]
    },
    {
     "case": "case-away",
     "step": 5,
     "screen": "how-14",
     "nodes": [
      "laptop",
      "phone",
      "proxyclean"
     ]
    },
    {
     "case": "case-away",
     "step": 6,
     "screen": "how-14",
     "nodes": [
      "laptop",
      "remote-control"
     ]
    },
    {
     "case": "case-away",
     "step": 8,
     "screen": "how-14",
     "nodes": [
      "laptop",
      "phone"
     ]
    },
    {
     "case": "case-away",
     "step": 9,
     "screen": "how-14",
     "nodes": [
      "laptop",
      "gpt"
     ]
    },
    {
     "case": "case-away",
     "step": 10,
     "screen": "how-15",
     "nodes": [
      "site",
      "phone"
     ]
    },
    {
     "case": "case-away",
     "step": 11,
     "screen": "how-15",
     "nodes": [
      "site",
      "password-center"
     ]
    },
    {
     "case": "case-away",
     "step": 12,
     "screen": "how-15",
     "nodes": [
      "phone"
     ]
    },
    {
     "case": "case-away",
     "step": 13,
     "screen": "how-15",
     "nodes": [
      "pcconfig",
      "site"
     ]
    },
    {
     "case": "case-away",
     "step": 14,
     "screen": "how-15",
     "nodes": [
      "gpt"
     ]
    },
    {
     "case": "case-away",
     "step": 15,
     "screen": "how-15",
     "nodes": [
      "phone",
      "gpt",
      "claude"
     ]
    }
   ],
   "numbers": [
    {
     "id": "n-projects",
     "text": "29 个在用的项目",
     "meaning": "37个已登记项目里，在用29个，冻结8个",
     "as_of": "2026-11-04",
     "source": "config/panel-projects.json；_新增数字-base.md",
     "screens": [
      "how-01"
     ]
    },
    {
     "id": "n-frozen",
     "text": "冻结的 8 个项目",
     "meaning": "冻结静态项目页",
     "as_of": "2026-11-04",
     "source": "config/panel-projects.json；_新增数字-base.md",
     "screens": [
      "how-02"
     ]
    },
    {
     "id": "n-media",
     "text": "4,656 件",
     "meaning": "媒体库 SQLite media 表条目数，不是全部电脑文件",
     "as_of": "2026-10-31",
     "source": "scripts/how-demo-data.json；how-09演示数据为10月31日快照，base组没有重新取数",
     "screens": [
      "how-09"
     ]
    },
    {
     "id": "n-sheet",
     "text": "25 格的缩略总览图",
     "meaning": "每张缩略总览的格数",
     "as_of": "2026-09-28",
     "source": "personal-media/facts.md:52",
     "screens": [
      "how-09"
     ]
    },
    {
     "id": "n-canvas",
     "text": "3840×2160、每秒 60 帧",
     "meaning": "本地视频制作默认画布和帧率",
     "as_of": "2026-10-01",
     "source": "E:\\Projects\\Archives\\video-scaffold\\config.py:34-36",
     "screens": [
      "how-10"
     ]
    },
    {
     "id": "n-settle",
     "text": "满 30 天",
     "meaning": "照片视频进库满 30 天才有上传 Google 相册的资格（CLOUD_UPLOAD_SETTLE_DAYS=30），不是到点即传",
     "as_of": "2026-10-01",
     "source": "C:\\ExampleWorkspace\\Projects\\personal-media\\personal_media.py:5970",
     "screens": [
      "how-10"
     ]
    },
    {
     "id": "n-0922-files",
     "text": "1,509 个文件",
     "meaning": "9 月 22 日独立包全部回读一致的文件数",
     "as_of": "2026-09-22",
     "source": "E:\\PCConfig\\docs\\recovery\\副驾驶笔记本账本.md:36",
     "screens": [
      "how-11"
     ]
    },
    {
     "id": "n-0922-bytes",
     "text": "两个技术文件（852,191 字节）",
     "meaning": "9 月 22 日从 H 镜像链提出的两个文件合计",
     "as_of": "2026-09-22",
     "source": "E:\\PCConfig\\docs\\recovery\\副驾驶笔记本账本.md:36",
     "screens": [
      "how-11"
     ]
    },
    {
     "id": "n-0920",
     "text": "8,381 个文件、约 23.7 GB",
     "meaning": "9 月 20 日从 H 提出三个底座和关联工作副本，23,678,786,347 字节（十进制 GB）",
     "as_of": "2026-09-20",
     "source": "E:\\PCConfig\\docs\\recovery\\three_base_local_unique.md:19-21",
     "screens": [
      "how-11"
     ]
    },
    {
     "id": "n-devconfig",
     "text": "8,470 个文件、约 1.0 GB",
     "meaning": "开发配置备份包，1,000,007,148 字节，文件时间北京 10 月 1 日 04:18",
     "as_of": "2026-10-01",
     "source": "facts-how.md:149 命令证据 R2",
     "screens": [
      "how-12"
     ]
    },
    {
     "id": "n-0830",
     "text": "4,441 个文件、66.3 GB，逐个核对一致",
     "meaning": "8 月 30 日 Codex 对话隔离试还原（文件级，readback_verified=true）；原“2 分 18 秒”在原始回执里没有耗时字段，暂去掉；Codex 读回任务列表、接着聊未实测",
     "as_of": "2026-08-30",
     "source": "E:\\Data\\AppData\\CodexConversationRestoreTest-20260830T0121Z.restore-receipt.json:2–11；factcheck2.md 第 9 节",
     "screens": [
      "how-12"
     ]
    },
    {
     "id": "n-roster",
     "text": "截至 9 月 30 日",
     "meaning": "模型清单 updated_beijing_date",
     "as_of": "2026-11-05",
     "source": "config/model-roster.json",
     "screens": [
      "how-05"
     ]
    }
   ],
   "mentions": [
    {
     "target": "/rules/charter/#L30",
     "screen": "how-03",
     "text": "一样东西只存一处……（〔约法 L30〕）"
    },
    {
     "target": "/rules/execution-coordination/",
     "screen": "how-05",
     "text": "〔分工规则原文〕"
    },
    {
     "target": "/how-this-site/",
     "screen": "how-05",
     "text": "〔这个网页是怎么做的〕"
    },
    {
     "target": "/cockpit/#backups",
     "screen": "how-12",
     "text": "〔去驾驶舱看备份〕"
    },
    {
     "target": "/cockpit/",
     "screen": "how-15",
     "text": "〔驾驶舱〕"
    },
    {
     "target": "/computer-access/",
     "screen": "how-15",
     "text": "〔授权与状态〕"
    },
    {
     "target": "/cockpit/",
     "screen": "how-18",
     "text": "〔驾驶舱〕"
    },
    {
     "target": "/skills/phone-direct/",
     "screen": "how-18",
     "text": "〔手机直取〕"
    },
    {
     "target": "/projects/wechatdirect/",
     "screen": "how-18",
     "text": "〔微信聊天读取〕"
    },
    {
     "target": "/projects/pcconfig/#pcconfig-10",
     "screen": "how-14",
     "text": "〔手机桥〕"
    },
    {
     "target": "/rules/execution-coordination/#p-limits",
     "screen": "how-05",
     "text": "限制：比得过才重看"
    }
   ],
   "incoming_links": {
    "/how/": "projects-home-01〔它们怎么配合 → 怎么协作〕落到页首",
    "/how/#ai-roles": "rule-claude-adapter-01、rule-codex-adapter-01、rule-execution-coordination-01〔在整套系统里的分工 → 怎么协作〕",
    "/how/#bases": "rule-context-sources-01〔三个基座怎么配合 → 怎么协作〕",
    "/how/#<slug>": "30 个在用项目页开头一屏〔在整套系统里的位置 → 怎么协作〕，落到全景图上那块牌子",
    "/how/#case-trip": "首页连环画〔看完整过程〕（第 2 批首页）"
   },
   "slug_check": {
    "from_b1_links": [
     "agents",
     "ai-cli-profile-manager",
     "chinese-asr",
     "codex-memory",
     "daily-preferences",
     "devconfig-backup",
     "emerald-veil",
     "github-local-index",
     "learning",
     "localocr",
     "password-center",
     "pc-panel-hub",
     "pcconfig",
     "personal-expression",
     "personal-formal-documents",
     "personal-health",
     "personal-materials",
     "personal-media",
     "proxyclean",
     "ramdisk-guardian",
     "remote-control",
     "steam-millennium-config-backup",
     "sunshine-remote-streaming",
     "timeaudit",
     "typora-theme-pack",
     "vault-tool",
     "video-scaffold",
     "wechatdirect",
     "work-delivery-copilot"
    ],
    "count": 30,
    "extra_section_anchors": [
     "ai-roles",
     "bases"
    ],
    "note": "b1 页面 links 里 /how/ 共用到 30 个项目锚点 + ai-roles + bases + 不带锚点的 /how/，全部在本页"
   }
  },
  "notes": {
   "merged": [
    "第 1 批各项目 registry.relations（家在本页）按 facts-how.md 第一节核对后并进 registry.relations：一条关系一项，写清从谁、给谁、传的是文件、文字、状态还是画面；和底座的通用关系（规则、路径和显卡排队、G 到 H 的复制、仓库准入）标 drawn=false，全景图上由底边“三个底座给所有项目的”一行代表，免得线缠成一团。",
    "首页连环画六格的完整版并进例一（case-trip）；首页只讲故事，这里讲每一步谁做、传什么、注意什么。",
    "本人 10 月 1 日要求的 Moonlight、电脑 MCP、手机 AI、副机共享端口和数据、驾驶舱分别是第 ①、③、④、⑤⑥、⑩ 项；事实单第四节第 2 小节的其余办法（UU、ToDesk、远程桌面、备用入口、钉钉、授权与状态页、一次性任务监测、计划任务、救急页、短信验证码、远程派普通项目工作）都排进 ②④⑧⑪–⑮，远程派普通项目工作并进第 ④ 项的“能做”。"
   ],
   "dropped": [
    "学习方法 → 驾驶舱（课程完成、学习次数）这条关系没上：本人 10 月 1 日说“学习也不一定每天学吧”，驾驶舱定稿已不放学习一块。",
    "设计稿首页案例里的“三百多件、十几段录音、几十件精选”“第二天早上 7 点手机收到成片”“驾驶舱亮起进行中”：都没有真数或真实通道（事实单 U02、U09，驾驶舱 AI 运行计数现在读不到），不写。",
    "例二不写今天的备份结果（今天镜像 complete、外接盘冷备 incomplete 两项 warning）：这是实时状态，家在驾驶舱；页上只放〔去驾驶舱看备份〕。",
    "例三不写主机代理和数据库的端口号（事实单里有）：对读者没用，写“两个代理”“一个只读的测试口”就够。",
    "冻结的四个项目不画进全景图，只在全景图最下一行点名：它们的页面没有链到本页的锚点（事实单第一节冻结表），也不能画成还在用的上下游。"
   ],
   "unsure": [
    "【已定】例一交接：照本页写法；Claude 已把首页第 1、2 格改成“把这句话写成家里电脑上的一份任务说明”“到家后，家里电脑上的 Claude Opus 5.5 接手这份任务说明”，本页第②步用同一说法。第①步写任务说明是用电脑 MCP 的写文件工具，能力在，没有这样用过的记录，属于故事编排。",
    "【已定】三个案例照内容分屏：例一 2 屏、例二 2 屏、例三 3 屏。",
    "【已定】全景图和小地图的连线由网页程序画：图里只画水彩地图底、区域岛、节点牌子（图标加名字），不画线；关系数据在 registry.relations（逐条 from、to、kind、what、on_map），画法、光点、点亮规则在 registry.relations_spec，节点目标位置在 registry.map_layout，生成后实测外框写回 measured。",
    "【“不占 Codex 的额度”】本人 9 月 29 日原话“ChatGPT Chat 不消耗额度”，第 1 批规则基座页“我的 AI 实践”已写“走的是 ChatGPT 聊天本身，不占 Codex 的额度”，我照这句写（第 4、13 屏）。没有另外的计量证据。",
    "【已定】《救急先看》网址 /rescue/，第 15 屏第 ⑫ 项已加〔救急先看〕链接。",
    "【分工两屏和规则页有一点重】“分工与并行施工”规则页开头已有一张型号表（第 1 批）。按全站“一件事只在一处讲透”，AI 分工的家在本页，所以本页第 5 屏写全（含 Claude Fable 5.1 不派、Sonnet 只在 GPT 用不了时派），规则页那张是规则摘要，两边说法一致。若嫌重复，可以把规则页那张表换成一句话指过来，但那是第 1 批的文件，我没动。",
    "【第 5 屏“这个网站就是这样分的”】依据：writer-brief“网站内容由 Claude 写；GPT 只收集事实、出图、审图”，owner-choices 9 月 30 日“实施、审图、生产跟进交 GPT-6.1 Sol，生图执行沿用 Luna 调内置 imagegen”。拼图和最终把关（GPT-6 Astra、Claude）没写进这一句，详情在“这个网页是怎么做的”。",
    "【本人过目】第 15 屏第 ⑮ 项“等验证码”：查了事实，两种都有。短信：PCConfig docs/runtime/sms-code.md，一次性入口经无线 ADB 手机桥读取手机短信通知，默认等 30 秒、最多 120 秒，读到的码只交回原登录流程，不留记录；同网站并发、旧短信转发可能混淆。邮件：google-workspace-direct 技能“验证码”一节，读 Gmail 最近 10 分钟的验证码邮件，要个人资料在解锁期。按 Claude 决定保留在页上，本人主张不要太保守；请本人过目这一段的说法。",
    "【例二标题】派活说明是“电脑坏了，换一台一句话恢复”。实测只做过前半段，整机还原没做过，我把标题写成“一句话开始恢复”，开头第一句讲清要我在场的三件事，每一步贴“真做过（日期）／还没做过”。首页或别处若引用这一例，用同一个说法。",
    "【例一第⑥步“想马上看，用 Moonlight 串流打开”】串流能看桌面上播放的片子，这是用法推断，没有专门测过在串流里看成片的画质。",
    "【10 月 1 日内容主次改稿，北京时间 10-02 00:29】屏顺序按 GPT 复核 B01 调整：全景图后先“派谁”（how-05）、再“怎么分工”（how-04），接三个例子，三个底座（how-03）和三屏逐项目拿给（how-06—08）挪到最后供查询。屏 id 和 section 名不变（外站链接 /how/#how-xx、#bases 照旧有效）；本注释里的“第 N 屏”仍指 id 编号，不是显示位置。注意：b2 旧检查脚本 check_page_b2.py 要求 id 按位置编号、how 节顺序固定，会对此报错，交主对话定是否改检查脚本。",
    "【10 月 1 日内容主次改稿，北京时间 10-02 00:29】how-01 按钮加〔派谁：每个型号干什么〕（/how/#ai-roles，现在落到 how-05）、〔每个项目从谁拿、给谁〕（/how/#projects）；〔我、Claude 和 GPT 怎么分工〕改落 /how/#how-04。",
    "【10 月 1 日内容主次改稿，北京时间 10-02 00:29】事实改句照 factcheck2.md：第 4 节（ASR/OCR 可同时跑，补排队与让开）、第 5 节（how-09 标明设想）、第 9 节（Codex 对话备份只测过文件还原，how-12 去掉 2 分 18 秒）、第 11 节（云端复核说法，how-10）。how-12“能恢复的”里“Codex 对话”改成“Codex 对话的文件”，免得和同屏“还没实测”矛盾。"
   ],
   "owner_review": [
    "第 15 屏第 ⑮ 项“等验证码”（短信和 Gmail 两种）在公开页上这样写行不行。",
    "第 11 屏例二标题“电脑坏了，换一台，一句话开始恢复”和每步“真做过／还没做过”的标法。",
    "第 4、13 屏“走的是 ChatGPT 聊天本身，不占 Codex 的额度”“不占 Codex 的额度”（据本人 9 月 29 日原话）。"
   ]
  },
  "search_aliases": [
   "手机和电脑",
   "通知",
   "什么情况发邮件"
  ]
 },
 "source": {
  "page": "sources/pages/how/page.json",
  "sha256": "65064859e1c2d6bd1172b052c00d059003475d26a753bd6791b1c41abbe3d7bd",
  "converted_at_beijing": "2026-11-06T14:28:57+08:00"
 }
}
---

::screen{#how-01 section="top"}

```typeset
{
 "screen": {
  "id": "how-01",
  "section": "top",
  "title": "开头",
  "scene": "横版：左边约 55% 宽是字：毛笔艺术字大标题“怎么协作”，下面两行介绍；介绍下面是一张图例小卡（白底细绿边圆角），四行，每行左边画一小段这种线的样子：实线、虚线、点线、双线，线上各有一颗淡绿小光点，右边是这一行的字；图例下面三排白底细绿边圆角按钮，三排各 3 个，等宽对齐，按 text 里的顺序排。右边约 45% 宽是一幅水彩插画（开头短视频从这里取景，插画里不画任何字）：一张摊开的水彩地图，中间一片浅蓝绿的湖，湖里有几座小岛，岛上是小小的房子、书架、机箱和手机的简笔造型，岛和岛之间有细细的木桥和小路，路上几颗淡绿小光点；地图左下角压着一支毛笔，右上角一枝绿叶伸进画面。整屏白底，四周不留大块空白。",
  "portrait": "竖版：大标题；两行介绍；插画缩到屏宽、放在介绍下面；图例小卡满宽，四行上下排；九个按钮，第一个独占一行，其余八个两列四行，等宽对齐，按 text 里的顺序排。",
  "links": [
   {
    "text": "哪些事 AI 自己办，什么时候轮到我",
    "href": "/how/#handoff"
   },
   {
    "text": "全景图",
    "href": "/how/#map"
   },
   {
    "text": "派谁：每个型号干什么",
    "href": "/how/#ai-roles"
   },
   {
    "text": "我、Claude 和 GPT 怎么分工",
    "href": "/how/#how-04"
   },
   {
    "text": "例一：一次旅行变成一部片子",
    "href": "/how/#case-trip"
   },
   {
    "text": "例二：电脑坏了换一台",
    "href": "/how/#case-restore"
   },
   {
    "text": "例三：人不在电脑前",
    "href": "/how/#case-away"
   },
   {
    "text": "两个底座",
    "href": "/how/#bases"
   },
   {
    "text": "每个项目从谁拿、给谁",
    "href": "/how/#projects"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "怎么协作",
     "align": "left",
     "size": "medium",
     "row": "top",
     "width": "40%",
     "row_fit_illustration": true
    },
    {
     "type": "prose",
     "text_ref": "想看一件事怎么办成",
     "row": "top"
    },
    {
     "type": "bullet_list",
     "text_ref": "现行派法：",
     "row": "top"
    },
    {
     "type": "line_legend",
     "text_ref": "线上传的东西分四种",
     "layout": "rows",
     "columns": 1,
     "row": "top"
    },
    {
     "type": "illustration",
     "row": "top",
     "width": "60%",
     "illustration": "outside",
     "asset": "how/how-01-hero-v1.png"
    },
    {
     "type": "action_button",
     "text_ref": "哪些事 AI 自己办，什么时候轮到我",
     "columns": 3,
     "row_counts": [
      3,
      3,
      3
     ],
     "align": "left",
     "entry_arrow_refs": [
      "例二：电脑坏了换一台"
     ]
    }
   ],
   "notes": "10 月 11 日本人选第一屏 B（重画协作场景）：左栏标题、介绍、状态行（一行，带圆点，不要“现在”小标题）、四种线型图例（单列四行），右栏新插画 how-01-hero-v1（row_fit_illustration，图按原比例、高度按文字栏定）；9 个入口 3×3 排在这一行下面。状态行日期取 page.json based_on.model_roster_generated_beijing_date。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "怎么协作",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "想看一件事怎么办成"
    },
    {
     "type": "bullet_list",
     "text_ref": "现行派法："
    },
    {
     "type": "illustration",
     "illustration": "outside",
     "asset": "how/how-01-hero-v1.png",
     "target_height": "590px"
    },
    {
     "type": "line_legend",
     "text_ref": "线上传的东西分四种",
     "layout": "rows",
     "columns": 1
    },
    {
     "type": "link_grid",
     "text_ref": "哪些事 AI 自己办，什么时候轮到我",
     "columns": 2,
     "portrait_columns": 2,
     "illustration": "none",
     "icons": "none",
     "rows": [
      1,
      2,
      2,
      2,
      2
     ],
     "variant": "entry_cards"
    }
   ],
   "notes": "竖版顺序：标题、介绍、状态行、新插画、四行图例、首个入口独占一行、其余入口两列四行（入口无图标，保留原链接全名）。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "v"
   ],
   "asset": "_library/hires-icons-r2/icon-clean-efc86be6e153919921f8.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "地图定位",
   "source_phrase": "全景图",
   "sha256": "d5f6c48bfe0e0fd7dc64c01839a98a5065656cccc64f8b997bfeab91cff020a8",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-7a6ac71307734801d4b7.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "双机器人",
   "source_phrase": "派谁：每个型号干什么",
   "sha256": "24ebab9dc3aba20253c9649452a6cad0693cdbd2bfd29e69f06e07dd2f5dde30",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "v"
   ],
   "asset": "_library/icons/共享节点.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "共享节点",
   "source_phrase": "我、Claude 和 GPT 怎么分工",
   "sha256": "2775e570150c9e576ad746098f9ad04499074a0b2baa88fffdfe6514b189dbdc",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "v"
   ],
   "asset": "_library/hires-icons-r2/icon-clean-efc86be6e153919921f8.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "地图定位",
   "source_phrase": "例一：一次旅行变成一部片子",
   "sha256": "d5f6c48bfe0e0fd7dc64c01839a98a5065656cccc64f8b997bfeab91cff020a8",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 5,
   "orientations": [
    "v"
   ],
   "asset": "_library/icons/笔记本电脑.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "笔记本电脑",
   "source_phrase": "例二：电脑坏了换一台",
   "sha256": "ed5b8e2befc42e2596eefd6abfbc175ad0f28cded8b74294024e493cc0623430",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 6,
   "orientations": [
    "v"
   ],
   "asset": "_library/icons/笔记本电脑.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "笔记本电脑",
   "source_phrase": "例三：人不在电脑前",
   "sha256": "ed5b8e2befc42e2596eefd6abfbc175ad0f28cded8b74294024e493cc0623430",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 7,
   "orientations": [
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/05-灯泡-clean.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "灯泡",
   "source_phrase": "三个底座",
   "sha256": "1b747452a1b8f0ee4b37b0f84b8c0108ef6554cd2fee1c989cb72e0409cc2165",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 8,
   "orientations": [
    "v"
   ],
   "asset": "_library/icons/共享节点.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "共享节点",
   "source_phrase": "每个项目从谁拿、给谁",
   "sha256": "2775e570150c9e576ad746098f9ad04499074a0b2baa88fffdfe6514b189dbdc",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "系统群岛",
   "source_phrase": "右边约 45% 宽是一幅水彩插画（开头短视频从这里取景，插画里不画任何字）：一张摊开的水彩地图，中间一片浅蓝绿的湖，湖里有几座小岛，岛上是小小的房子、书架、机箱和手机的简笔造型，岛和岛之间有细细的木桥和小路，路上几颗淡绿小光点；地图左下角压着一支毛笔，右上角一枝绿叶伸进画面。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "开头短视频从这里取景，插画里不画任何字）：一张摊开的水彩地图，中间一片浅蓝绿的湖，湖里有几座小岛，岛上是小小的房子、书架、机箱和手机的简笔造型，岛和岛之间有细细的木桥和小路，路上几颗淡绿小光点；地图左下角压着一支毛笔，右上角一枝绿叶伸进画面"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-01-title-01.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b2\\how\\img\\how-01-h.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-f8d7d5c654a48f01f102",
   "title_text": "怎么协作",
   "sha256": "332174cc91d04e67ac7436ec35d8b2d25240aa08aa021265b7957f72c423bd23",
   "status": "ready",
   "source_box": [
    19,
    0,
    670,
    220
   ],
   "g4_target_reference_available": true
  }
 ]
}
```

# 怎么协作

想看一件事怎么办成，点一句话；想查一个项目从谁拿、给谁，看全景图。这里也能查现行派法和两个底座怎样配合。

- 现行派法：模型清单更新于 2026-11-05（北京时间）

**线上传的东西分四种**
- **实线 · 文件**　照片、录音、备份包、任务文件、成片
- **虚线 · 文字**　要求、转写、旁白、报告
- **点线 · 状态**　锁没锁、任务跑没跑、同步到哪了
- **双线 · 画面**　串流的桌面画面和传回去的鼠标键盘

〔哪些事 AI 自己办，什么时候轮到我〕　〔全景图〕　〔派谁：每个型号干什么〕
〔我、Claude 和 GPT 怎么分工〕　〔例一：一次旅行变成一部片子〕　〔例二：电脑坏了换一台〕
〔例三：人不在电脑前〕　〔两个底座〕　〔每个项目从谁拿、给谁〕

::screen{#how-17 section="handoff"}

```typeset
{
 "screen": {
  "id": "how-17",
  "section": "handoff",
  "title": "哪些事 AI 自己办，什么时候轮到我",
  "scene": "横版：绿色毛笔大标题“哪些事 AI 自己办，什么时候轮到我”居中，下面一段总述。再往下三节，每节一个毛笔小标题（我开口才开始、我不开口也会办、轮到我的时候），小标题下一行是这一节的流程句（带箭头的一句话），再下面三张等宽的白底细绿边圆角卡片并排；卡片标题绿色加粗，每张卡三行，每行开头是小标签（第一节：AI 接着做、什么时候找我、最后；第二节：什么时候、做到哪、去哪看；第三节：怎么告诉我、在哪看到、我做完）。第一节卡片下面一条灰底说明条“容易以为是自动的”；第三节卡片下面一条灰底说明条“驾驶舱不派活”，最后一行小字写核对日期。不配插画，卡片里不放图标，不加新配色。",
  "portrait": "竖版：标题；总述；三节依次排，每节小标题、流程句，卡片一行一张、满宽，上下排；说明条跟在所属一节后面；最后一行小字。字完全一样。",
  "links": [
   {
    "text": "驾驶舱",
    "href": "/cockpit/"
   },
   {
    "text": "约法 L27",
    "href": "/rules/capabilities-runtime/#p-site"
   },
   {
    "text": "约法 L18",
    "href": "/rules/charter/#L18"
   },
   {
    "text": "驾驶舱的备份",
    "href": "/cockpit/#backups"
   },
   {
    "text": "AI 的账本",
    "href": "/cockpit/ai/"
   },
   {
    "text": "钩子：对话的每个时刻，自动发生什么",
    "href": "/projects/agents/#agents-07"
   },
   {
    "text": "约法 L15",
    "href": "/rules/charter/#L15"
   },
   {
    "text": "约法 L17",
    "href": "/rules/charter/#L17"
   }
  ],
  "anchors": [
   {
    "id": "g-asked",
    "text": "我开口才开始"
   },
   {
    "id": "g-auto",
    "text": "我不开口也会办"
   },
   {
    "id": "g-your-turn",
    "text": "轮到我的时候"
   }
  ],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "哪些事 AI 自己办，什么时候轮到我",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "大多数事我不用管"
    },
    {
     "type": "section_heading",
     "text_ref": "我开口才开始",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "我开口 → AI 做到底"
    },
    {
     "type": "content_card",
     "text_ref": "“更新网站”",
     "columns": 3,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "容易以为是自动的",
     "tone": "gray"
    },
    {
     "type": "section_heading",
     "text_ref": "我不开口也会办",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "到点了 → AI 做到能做的最后一步"
    },
    {
     "type": "content_card",
     "text_ref": "每天的备份",
     "columns": 3,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "section_heading",
     "text_ref": "轮到我的时候",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "AI 做到一半 → 告诉我为什么"
    },
    {
     "type": "content_card",
     "text_ref": "AI 在等我回话",
     "columns": 3,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "驾驶舱不派活",
     "tone": "gray"
    },
    {
     "type": "prose",
     "text_ref": "做法和钟点按 2026 年 11 月 4 日核对"
    }
   ],
   "notes": "本人选 A：开场简介正下方、全景图之前。标题图未登记时用既有字体兜底。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "哪些事 AI 自己办，什么时候轮到我",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "大多数事我不用管"
    },
    {
     "type": "section_heading",
     "text_ref": "我开口才开始",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "我开口 → AI 做到底"
    },
    {
     "type": "content_card",
     "text_ref": "“更新网站”",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "容易以为是自动的",
     "tone": "gray"
    },
    {
     "type": "section_heading",
     "text_ref": "我不开口也会办",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "到点了 → AI 做到能做的最后一步"
    },
    {
     "type": "content_card",
     "text_ref": "每天的备份",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "section_heading",
     "text_ref": "轮到我的时候",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "prose",
     "text_ref": "AI 做到一半 → 告诉我为什么"
    },
    {
     "type": "content_card",
     "text_ref": "AI 在等我回话",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "驾驶舱不派活",
     "tone": "gray"
    },
    {
     "type": "prose",
     "text_ref": "做法和钟点按 2026 年 11 月 4 日核对"
    }
   ],
   "notes": "本人选 A：开场简介正下方、全景图之前。标题图未登记时用既有字体兜底。"
  }
 },
 "images": [
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-17-title-01.png",
   "source_image": "E:\\Cache\\wly-site-build\\refresh-runs\\unattended-20261104\\title-images\\final\\how-17-title-01.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-247dd4d094cfb15fd49b",
   "title_text": "哪些事 AI 自己办，什么时候轮到我",
   "sha256": "b9ad553b1a1c7c58fcb334b7569c752ec24d041c7e6df719938f198fca94fb98",
   "status": "ready",
   "source_box": [
    0,
    0,
    1536,
    250
   ],
   "g4_target_reference_available": false
  }
 ]
}
```

# 哪些事 AI 自己办，什么时候轮到我

大多数事我不用管。和我有关的只有三种：我开口叫它做；到点了它自己做；它做到一半，真要我拍板或动手。我在对话里，它当面说；我不在，才放进〔驾驶舱〕等我。

## 我开口才开始

我开口 → AI 做到底 → 告诉我结果。不开口，这些事不会自己动。

**“更新网站”**
**AI 接着做**：查这段时间哪里变了、核事实、改稿、发布，再从公网读回来核对（〔约法 L27〕）。
**什么时候找我**：页面要换成我没见过的样子，先给我看一眼；别的能自己定就不问。
**最后**：告诉我发布了什么、读回来对不对。

**“我最近睡得怎么样”**
**AI 接着做**：资料开着，就查我的资料回答。
**什么时候找我**：资料锁着，先请我验证一次，一次开一段我定的时长（〔约法 L18〕）。
**最后**：我取消就到此为止，它不换个地方绕过去，也不拿半截答案糊弄我。

**“做个新东西”“以后都这样”**
**AI 接着做**：先用一两句话或一张图告诉我：我会看到什么、按了会怎样。
**什么时候找我**：我提修改，它改好再给我看一遍；没有要改的了才开工，开工后不再报。修报错、后台代码这些我看不到的活，它自己定。
**最后**：做完、验过、提交并同步到 GitHub，告诉我交了什么。

容易以为是自动的：AI 工具升级观察、重要邮件提醒、每周重点简报、每周精选文章。驾驶舱上它们都标着“按需”，我不启动就不跑。

## 我不开口也会办

到点了 → AI 做到能做的最后一步 → 结果放在驾驶舱。我想看才看。

**每天的备份**
**什么时候**：每天到点就跑，比如 13:30 系统恢复备份、14:30 第二备份盘同步、17:10 照片视频资料备份，错过了都会补。
**做到哪**：写进备份盘，留下完成记录才算做完。硬盘没接上不算我删了，备份里的东西不跟着删。
**去哪看**：〔驾驶舱的备份〕。

**每晚自检，出错自己修**
**什么时候**：每天 03:00 只读跑一遍日用项目自己的自检；每十分钟看一次有没有新故障；每周一 13:00 再把两个底座体检一遍。
**做到哪**：查到根因、改好、验证过才算修好，重跑变绿不算。明确要我操作的才转给我。
**去哪看**：〔AI 的账本〕。

**对话里的钩子**
**什么时候**：Claude 和 Codex 在对话的固定时刻自动跑：我发消息时、AI 动手前、AI 要问我时、这一轮结束时。
**做到哪**：我的每条原话自动存档；AI 要问我之前先拦它一次，能自己办的就别问；我没开口就查额度，直接拦下。
**去哪看**：两边每个时刻做什么，见〔钩子：对话的每个时刻，自动发生什么〕。

## 轮到我的时候

AI 做到一半 → 告诉我为什么、要做几步 → 我做完 → AI 接着做完。别的活不停，只停这一件。

**AI 在等我回话**
**怎么告诉我**：它在对话结束时问一句，带上它的建议。我没回，就算我没看见：驾驶舱会多一张卡；提醒条件一满足就排队，人在电脑前先等 10 分钟，离开就放行，急事立刻发。发的是一封 QQ 邮件，手机连着时再补一条通知。
**在哪看到**：驾驶舱的“AI 在等你回话”，点通知直接跳到这一张。
**我做完**：回原来的对话说一句，AI 接着干，这张卡自动关。

**要我亲手办：换账号、连手机、登录**
**怎么告诉我**：我在对话里就当面说；不在就进驾驶舱，新卡同样发邮件。卡上写清为什么找我、一到三步、不做会怎样。
**在哪看到**：驾驶舱的“要你动手”。
**我做完**：不用汇报。AI 自己查真的好了才关卡；换了账号，它按原来的型号、档位和任务重派。

**要我点头：发消息、发布、花钱、删唯一的数据、撤不回的迁移**
**怎么告诉我**：AI 停在这一步，讲清现在什么情况、每种做法的后果和它的建议，给两三个确定的选项（〔约法 L15〕）；删库、批量导出私人资料这类重大的事，还可能要我验证一次本人（〔约法 L17〕）。
**在哪看到**：对话里；我不在就进驾驶舱的“要你确认”“要你拍板”。
**我做完**：我点头，它做完再告诉我结果；我不点头，它不做。

驾驶舱不派活，也不收答复：处理事情的按钮只有“复制给 AI”“知道了”“晚点提醒”，此外只能打开对话或看汇报。要 AI 办，就复制到对话里。

做法和钟点按 2026 年 11 月 4 日核对；每天真实跑没跑，看〔驾驶舱〕。

::screen{#how-02 section="map"}

```typeset
{
 "screen": {
  "id": "how-02",
  "section": "map",
  "title": "全景图",
  "scene": "横版：一整张水彩地图铺满全屏，图里不画任何连线（连线、光点和点亮由网页程序按 registry.relations 画在图上面，所以岛和牌子之间要留出走线的湖面，牌子之间至少隔一块牌子的高度）。标题“全景图”和第一行说明压在左上角白纸边上（约占左上 30% 宽、10% 高）。地图是一片浅蓝绿的湖，湖上 8 座水彩小岛是 8 个区域，加中央一座大岛和底边一条陆地；每座岛左上角用毛笔小字写区域名，岛上每个项目是一块白底细绿边的小圆角牌子（同样大小、同样字号），牌子左边一个小水彩图标（密码中心一把锁、本地加密库一只上锁的小箱子、个人理解库一本翻开的笔记本、个人表达一个对话气泡、个人健康一颗绿心、学习方法一顶学士帽、照片视频录音管理一叠照片、个人材料查找一个文件夹、微信聊天读取微信标志、中文语音转写一只麦克风、本地文字识别一个放大镜、本地视频制作一卷胶片、文书和材料制作一支钢笔、工作支持与交付一个公文包、Typora 薄荷主题一片薄荷叶、AI 备份一个带对话气泡的小硬盘、开发配置备份一把扳手和小硬盘、Steam 外观备份 Steam 标志、电脑远程控制一只伸向电脑的机械手、远程电脑串流一块小屏幕、代理上网修复一个地球加小扳手、双屏信息中心两块竖着的小屏、电脑使用与性能记录一个小折线图、内存盘守护一根内存条、屏保与壁纸几个泡泡、AI 工具配置管理一个齿轮）。节点位置（牌子中心，按画面宽、高的百分比）：中央大岛在（50%，42%），四块略大的牌子两行两列：我、手机 / Claude（Claude Opus 5.5）、GPT（在 Codex 里：GPT-6.1 Sol、GPT-6 Luna、GPT-6 Astra），可画 Claude 和 ChatGPT 标志。上排四座岛（y≈20%）：了解我（x≈13%）、我的资料（x≈37%）、看和听（x≈63%）、做成品（x≈87%）。中排两座（y≈44%）：安全（x≈15%）、远程（x≈85%）。下排两座（y≈66%）：备份（x≈27%）、电脑日常（x≈73%）。岛上的牌子按 registry.map_layout 里的顺序，一行两块排。外面四块牌子在岸边：网站：驾驶舱、授权与状态（50%，9%，画一个小网页框）、Google 云端（4%，66%，画 Google 相册和云端硬盘标志）、GitHub（50%，68%，画 GitHub 标志）、副机（第二台笔记本）（96%，66%，画一台笔记本）。底边陆地（y≈86%）写“两个底座”，三块大牌子并排在 x≈22%、50%、78%：AI 规则与技能基座、电脑配置与恢复；陆地下沿写那一行“两个底座给所有项目的”。右下角白纸边上一行小字“不在图上的……”和〔项目首页〕。不留大块空湖面，但牌子之间留走线的空。",
  "portrait": "竖版：同一张地图改成竖长，图里同样不画连线。从上到下：标题和说明；网站牌子；中央大岛（四块牌子两行两列）；8 座区域岛分四排、每排两座：了解我、我的资料 / 看和听、做成品 / 安全、远程 / 备份、电脑日常；Google 云端在备份左侧岸边、副机在远程右侧岸边、GitHub 在最后一排两岛之间；最底下“两个底座”陆地，三块牌子一行三块；最下面一行小字。各节点在竖版里的位置写在 registry.map_layout.portrait。",
  "links": [
   {
    "text": "AI 规则与技能基座",
    "href": "/projects/agents/"
   },
   {
    "text": "电脑配置与恢复",
    "href": "/projects/pcconfig/"
   },
   {
    "text": "密码中心",
    "href": "/projects/password-center/"
   },
   {
    "text": "本地加密库",
    "href": "/projects/vault-tool/"
   },
   {
    "text": "个人理解库",
    "href": "/projects/daily-preferences/"
   },
   {
    "text": "个人健康",
    "href": "/projects/personal-health/"
   },
   {
    "text": "学习方法",
    "href": "/projects/learning/"
   },
   {
    "text": "照片视频录音管理",
    "href": "/projects/personal-media/"
   },
   {
    "text": "个人材料查找",
    "href": "/projects/personal-materials/"
   },
   {
    "text": "微信聊天读取",
    "href": "/projects/wechatdirect/"
   },
   {
    "text": "中文语音转写",
    "href": "/projects/chinese-asr/"
   },
   {
    "text": "本地文字识别",
    "href": "/projects/localocr/"
   },
   {
    "text": "本地视频制作",
    "href": "/projects/video-scaffold/"
   },
   {
    "text": "文书和材料制作",
    "href": "/projects/personal-formal-documents/"
   },
   {
    "text": "工作支持与交付",
    "href": "/projects/work-delivery-copilot/"
   },
   {
    "text": "Typora 薄荷主题",
    "href": "/projects/typora-theme-pack/"
   },
   {
    "text": "AI 备份",
    "href": "/projects/codex-memory/"
   },
   {
    "text": "开发配置备份",
    "href": "/projects/devconfig-backup/"
   },
   {
    "text": "Steam 外观备份",
    "href": "/projects/steam-millennium-config-backup/"
   },
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   },
   {
    "text": "远程电脑串流",
    "href": "/projects/sunshine-remote-streaming/"
   },
   {
    "text": "代理上网修复",
    "href": "/projects/proxyclean/"
   },
   {
    "text": "双屏信息中心",
    "href": "/projects/pc-panel-hub/"
   },
   {
    "text": "电脑使用与性能记录",
    "href": "/projects/timeaudit/"
   },
   {
    "text": "屏保与壁纸",
    "href": "/projects/emerald-veil/"
   },
   {
    "text": "AI 工具配置管理",
    "href": "/projects/ai-cli-profile-manager/"
   },
   {
    "text": "项目首页",
    "href": "/projects/"
   },
   {
    "text": "个人财务",
    "href": "/projects/personal-finance/"
   },
   {
    "text": "手机采集",
    "href": "/projects/phone-collector/"
   }
  ],
  "anchors": [
   {
    "id": "agents",
    "text": "AI 规则与技能基座"
   },
   {
    "id": "pcconfig",
    "text": "电脑配置与恢复"
   },
   {
    "id": "github-local-index",
    "text": "GitHub 项目总索引"
   },
   {
    "id": "password-center",
    "text": "密码中心"
   },
   {
    "id": "vault-tool",
    "text": "本地加密库"
   },
   {
    "id": "daily-preferences",
    "text": "个人理解库"
   },
   {
    "id": "personal-expression",
    "text": "个人表达"
   },
   {
    "id": "personal-health",
    "text": "个人健康"
   },
   {
    "id": "learning",
    "text": "学习方法"
   },
   {
    "id": "personal-media",
    "text": "照片视频录音管理"
   },
   {
    "id": "personal-materials",
    "text": "个人材料查找"
   },
   {
    "id": "wechatdirect",
    "text": "微信聊天读取"
   },
   {
    "id": "chinese-asr",
    "text": "中文语音转写"
   },
   {
    "id": "localocr",
    "text": "本地文字识别"
   },
   {
    "id": "video-scaffold",
    "text": "本地视频制作"
   },
   {
    "id": "personal-formal-documents",
    "text": "文书和材料制作"
   },
   {
    "id": "work-delivery-copilot",
    "text": "工作支持与交付"
   },
   {
    "id": "typora-theme-pack",
    "text": "Typora 薄荷主题"
   },
   {
    "id": "codex-memory",
    "text": "AI 备份"
   },
   {
    "id": "devconfig-backup",
    "text": "开发配置备份"
   },
   {
    "id": "steam-millennium-config-backup",
    "text": "Steam 外观备份"
   },
   {
    "id": "remote-control",
    "text": "电脑远程控制"
   },
   {
    "id": "sunshine-remote-streaming",
    "text": "远程电脑串流"
   },
   {
    "id": "proxyclean",
    "text": "代理上网修复"
   },
   {
    "id": "pc-panel-hub",
    "text": "双屏信息中心"
   },
   {
    "id": "timeaudit",
    "text": "电脑使用与性能记录"
   },
   {
    "id": "ramdisk-guardian",
    "text": "内存盘守护"
   },
   {
    "id": "emerald-veil",
    "text": "屏保与壁纸"
   },
   {
    "id": "ai-cli-profile-manager",
    "text": "AI 工具配置管理"
   },
   {
    "id": "personal-finance",
    "text": "个人财务"
   },
   {
    "id": "phone-collector",
    "text": "手机采集"
   }
  ],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "全景图",
     "align": "left",
     "size": "medium"
    },
    {
     "type": "prose",
     "text_ref": "这台电脑上的现役项目分工干活",
     "row": "lone-ill-2",
     "width": "60%",
     "row_fit_illustration": true
    },
    {
     "type": "illustration",
     "asset": "_library/illustrations/系统群岛.png",
     "row": "lone-ill-2",
     "width": "40%"
    },
    {
     "type": "directory_tile",
     "text_ref": "中间 · 我、手机和两家 AI",
     "variant": "grouped_list",
     "columns": 3,
     "portrait_columns": 1
    },
    {
     "type": "directory_tile",
     "text_ref": "电脑日常 · 让这台电脑顺手",
     "variant": "grouped_list",
     "columns": 2,
     "portrait_columns": 1
    },
    {
     "type": "notice",
     "text_ref": "两个底座给所有项目的",
     "align": "center"
    },
    {
     "type": "notice",
     "text_ref": "没列在这里的",
     "align": "left"
    }
   ],
   "notes": "Claude 本轮裁定：how02 改为现有无字群岛插画加程序分组清单，不再要求49个地图净面或逐牌几何。11个原区名作标题、40条作清单项，原字及定稿顺序保留。横版图上、三列分组清单下；竖版图上、单列分组清单下。复用how01/05现有ready《系统群岛》，不改素材就绪状态。AI技术补充：沿用旧data-map-region/sign编号身份，运行时改读清单实测框，详情见requests/main/main-closer5-how02-grouped-runtime.md。\n2026-10-04 空白专查追加：已登记spec-locks；仅用现役字段重排本屏，定稿原字和原图不改。\n2026-10-11 Opus 重做：组名带一句说明，导语改成讲清这一屏是什么、点一下会出什么；点选后的关系卡由 how-map.js 画。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "全景图",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "这台电脑上的现役项目分工干活"
    },
    {
     "type": "illustration",
     "asset": "_library/illustrations/系统群岛.png",
     "size": "large",
     "align": "center",
     "target_width": 885
    },
    {
     "type": "directory_tile",
     "text_ref": "中间 · 我、手机和两家 AI",
     "variant": "grouped_list",
     "columns": 1,
     "portrait_columns": 1
    },
    {
     "type": "notice",
     "text_ref": "两个底座给所有项目的",
     "align": "center"
    },
    {
     "type": "notice",
     "text_ref": "没列在这里的",
     "align": "left"
    }
   ],
   "notes": "Claude 本轮裁定：how02 改为现有无字群岛插画加程序分组清单，不再要求49个地图净面或逐牌几何。11个原区名作标题、40条作清单项，原字及定稿顺序保留。横版图上、三列分组清单下；竖版图上、单列分组清单下。复用how01/05现有ready《系统群岛》，不改素材就绪状态。AI技术补充：沿用旧data-map-region/sign编号身份，运行时改读清单实测框，详情见requests/main/main-closer5-how02-grouped-runtime.md。\n2026-10-11 Opus 重做：组名带一句说明，导语改成讲清这一屏是什么、点一下会出什么；点选后的关系卡由 how-map.js 画。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/04-锁-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "锁",
   "source_phrase": "密码中心一把锁",
   "sha256": "e9be58c66ad552ea1aa18cf5f0796168edeb3bb0813b4e6b66a7ce6b1e6ca808",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/04-锁-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "锁",
   "source_phrase": "本地加密库一只上锁的小箱子",
   "sha256": "e9be58c66ad552ea1aa18cf5f0796168edeb3bb0813b4e6b66a7ce6b1e6ca808",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-c3db329fc87c047f9a97.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "翻开册子",
   "source_phrase": "个人理解库一本翻开的笔记本",
   "sha256": "443a1e26f04d1a582103f4475c613c05b9c1f1c9e854081d0d14073fc8e51894",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/双气泡.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "双气泡",
   "source_phrase": "个人表达一个对话气泡",
   "sha256": "5f731d436981307abb0cf9d0e4327d2902a8f816dce649fa2f079ca9107b7433",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 5,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/心形.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "心形",
   "source_phrase": "个人健康一颗绿心",
   "sha256": "db3d0fe685ec9faa104fd819f19c021113f854175bb9db72c1d232ab24af8904",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 6,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-38a3e62e6a9c7275cc49.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "学习书笔",
   "source_phrase": "学习方法一顶学士帽",
   "sha256": "ed8e762f9bcc6fd578a8f0ce9e8c5f65c8b59c9bf8551e33dfb34daebb770ff1",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 7,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/波形照片.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "波形照片",
   "source_phrase": "照片视频录音管理一叠照片",
   "sha256": "0be5de041a835e7d7b125f5edf51ffd4fb98807c67f7ba7b495f1bd757cecce9",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 8,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-42402ae3529ca5be6e19.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "文件夹放大镜",
   "source_phrase": "个人材料查找一个文件夹",
   "sha256": "fb456a1e4d36c484db35e98e2658cdd3995122696d9857e338f9e40f4c5691cc",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 9,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/微信标志.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "微信标志",
   "source_phrase": "微信聊天读取微信标志",
   "sha256": "fa9ca45e53800105388a3bcbd68b78fc3f7c835737907cbc037d32337e8166b3",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 10,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/麦克风.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "麦克风",
   "source_phrase": "中文语音转写一只麦克风",
   "sha256": "cea9f4749442b691ce487ee15121c3b015313056f57ade43ae892e4046e0043e",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 11,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/03-放大镜-clean.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "放大镜",
   "source_phrase": "本地文字识别一个放大镜",
   "sha256": "84904c9325e20f1cc5a64be3b7621158834c1e37275ad7b03a515f4bd515ab4a",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 12,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "本地视频制作一卷胶片",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 13,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/06-绿封面册-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "绿封面册",
   "source_phrase": "个人正式文书一支钢笔",
   "sha256": "8e233e6fb5a4417bc0c8a7ae48b29de9b2cb1b793e3767a7c195b834e9e632f2",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 14,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/13-公文包清单-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "公文包清单",
   "source_phrase": "工作支持与交付一个公文包",
   "sha256": "6c838cf1f00338d2d467304875ffcc24263ed89010212c4d382029d3e92434fa",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 15,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "绿叶装饰",
   "source_phrase": "Typora 薄荷主题一片薄荷叶",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 16,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/16-纸箱对勾-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "纸箱对勾",
   "source_phrase": "AI 备份一个带对话气泡的小硬盘",
   "sha256": "fe49f8097865f43368bd63749719f34865ace303c8e15ce1807066c9f9a8c9f5",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 17,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文件齿轮.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "文件齿轮",
   "source_phrase": "开发配置备份一把扳手和小硬盘",
   "sha256": "59705876c0c4dd805e6f4b02660eedad339740924895bba94a1681ce822f725f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 18,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/16-纸箱对勾-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "纸箱对勾",
   "source_phrase": "Steam 外观备份 Steam 标志",
   "sha256": "fe49f8097865f43368bd63749719f34865ace303c8e15ce1807066c9f9a8c9f5",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 19,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons-r2/icon-clean-52188346609616ef9b0b.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "双屏同步",
   "source_phrase": "电脑远程控制一只伸向电脑的机械手",
   "sha256": "c37acf19a83b48fe035ee2e9131af25e6a15b1e09897ebc7d9fc57fbfd01fe5f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 20,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons-r2/icon-clean-52188346609616ef9b0b.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "双屏同步",
   "source_phrase": "远程电脑串流一块小屏幕",
   "sha256": "c37acf19a83b48fe035ee2e9131af25e6a15b1e09897ebc7d9fc57fbfd01fe5f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 22,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons-r2/扳手.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "扳手",
   "source_phrase": "代理上网修复一个地球加小扳手",
   "sha256": "c7bce5595c6ff1262404f84f83793a1e1cda2660078c4ef0eacf676774f9aa28",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 23,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "双屏信息中心两块竖着的小屏",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 24,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/秒表.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "秒表",
   "source_phrase": "电脑使用与性能记录一个小折线图",
   "sha256": "f121f21414f8af87c5b41de891573f1730a4ade5ab2db1f743ea7e85f5f25b29",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 25,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "内存盘守护一根内存条",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 26,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文稿堆.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "文稿堆",
   "source_phrase": "屏保与壁纸几个泡泡",
   "sha256": "5808bd7916a1bd66cbb7f3409c6d74d59c6e88c005601e5db73ac8fd6215322a",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 27,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文件齿轮.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "文件齿轮",
   "source_phrase": "AI 工具配置管理一个齿轮",
   "sha256": "59705876c0c4dd805e6f4b02660eedad339740924895bba94a1681ce822f725f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 28,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 29,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 30,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 31,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 32,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 33,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 34,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-02-title-01.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b2\\how\\img\\how-02-h.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-a10bdbb66360b2552318",
   "title_text": "全景图",
   "sha256": "74cc6261bb4f8d54a19afa84e70ece8759c9e18679c9e14f7417af0f54fa703d",
   "status": "ready",
   "source_box": [
    18,
    0,
    270,
    120
   ],
   "g4_target_reference_available": true
  }
 ]
}
```

# 全景图

这台电脑上的现役项目分工干活，加上我、手机、两家 AI 和几样外面的服务，按用途分成下面 11 组。它们会互相递东西：比如手机里的照片和录音导进「照片视频录音管理」，它把选中的录音交给「中文语音转写」，转好的文字再送回来。**点任意一项**，屏幕下方会出来一张卡，写明它从谁那里拿什么、交给谁什么；清单里和它有往来的项目标上“给它”或“它给”，其余变淡。卡上能进它自己的页面。

**中间 · 我、手机和两家 AI**　我　手机　Claude（Claude Opus 5.5）　GPT（在 Codex 里：GPT-6.1 Sol、GPT-6 Luna、GPT-6 Astra）

**两个底座 · 所有项目都靠它们**　〔AI 规则与技能基座〕　〔电脑配置与恢复〕
**安全 · 密码和加密文件**　〔密码中心〕　〔本地加密库〕
**了解我 · 让 AI 知道我是谁、要什么**　〔个人理解库〕　〔个人健康〕　〔学习方法〕　〔个人财务〕
**我的资料 · 照片、文件、微信和手机记录**　〔照片视频录音管理〕　〔个人材料查找〕　〔微信聊天读取〕　〔手机采集〕
**看和听 · 把录音和图片变成文字**　〔中文语音转写〕　〔本地文字识别〕
**做成品 · 视频、文书和工作材料**　〔本地视频制作〕　〔文书和材料制作〕　〔工作支持与交付〕　〔Typora 薄荷主题〕
**备份 · AI 记录、开发和游戏配置**　〔AI 备份〕　〔开发配置备份〕　〔Steam 外观备份〕
**远程 · 人不在电脑前也能用**　〔电脑远程控制〕　〔远程电脑串流〕　〔代理上网修复〕
**电脑日常 · 让这台电脑顺手**　〔双屏信息中心〕　〔电脑使用与性能记录〕　〔屏保与壁纸〕　〔AI 工具配置管理〕

**外面 · 云端、网站和第二台电脑**　Google 云端　GitHub　网站：驾驶舱、授权与状态　副机（第二台笔记本）

**两个底座给所有项目的**：规则和技能 · 路径、端口、自动任务和显卡排队 · 备份同步到外接 H 盘 · 仓库在哪

没列在这里的：已经冻结的 8 个项目（OpenClaw 网关、Codex 远程、AI 模型评测、微信记录交给 AI、内存盘守护、双机剪贴板、个人表达、GitHub 项目总索引），见〔项目首页〕。

::screen{#how-05 section="ai-roles"}

```typeset
{
 "screen": {
  "id": "how-05",
  "section": "ai-roles",
  "title": "派谁：每个型号干什么",
  "scene": "横版：绿色毛笔标题和说明在上，保留右侧原水彩插画；正文按六类场景排成两列卡片：写代码、调研、文字与方案、看图与浏览器、独立复核、生图。每类完整文字由当前型号清单生成，不写旧型号名牌或重复派法。下面保留清单更新原则，末尾两个入口是〔看协作过程 ↓〕与〔这个网页是怎么做的〕。",
  "portrait": "竖版：同一标题、生成日期、介绍和水彩插画；六类场景一列排列，完整保留型号与档位、限制和选择理由；更新原则和两个入口在后，按完整卡片自然分页，不缩字。",
  "links": [
   {
    "text": "看协作过程 ↓",
    "href": "/how/#how-04"
   },
   {
    "text": "这个网页是怎么做的",
    "href": "/how-this-site/"
   },
   {
    "text": "限制：比得过才重看",
    "href": "/rules/execution-coordination/#p-limits"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "派谁：每个型号干什么",
     "align": "left",
     "size": "large",
     "row": "intro",
     "width": "58%",
     "row_fit_illustration": true
    },
    {
     "type": "prose",
     "text_ref": "能用就行的，交能胜任里最划算的",
     "row": "intro"
    },
    {
     "type": "illustration",
     "row": "intro",
     "width": "42%",
     "illustration": "outside"
    },
    {
     "type": "content_card",
     "text_ref": "听懂需求、取舍、对我说话",
     "columns": 2,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "调不动时不降型号和档位",
     "tone": "gray"
    },
    {
     "type": "action_button",
     "text_ref": "看协作过程",
     "columns": 2,
     "align": "center"
    }
   ],
   "notes": "横版标题与原则在左、路牌和电脑大插画在卡外右，六张角色卡两排三列，每卡插画在左；下面依次整宽灰说明条、网站分工卡、两个按钮。竖版标题原则下整宽卡外路牌插画，六卡单列左图右文，再说明条、网站分工卡和单列按钮；原竖版分张中大块空白无需照抄。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "派谁：每个型号干什么",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "能用就行的，交能胜任里最划算的"
    },
    {
     "type": "illustration",
     "illustration": "outside"
    },
    {
     "type": "content_card",
     "text_ref": "听懂需求、取舍、对我说话",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "notice",
     "text_ref": "调不动时不降型号和档位",
     "tone": "gray"
    },
    {
     "type": "action_button",
     "text_ref": "看协作过程",
     "columns": 1,
     "align": "center"
    }
   ],
   "notes": "横版标题与原则在左、路牌和电脑大插画在卡外右，六张角色卡两排三列，每卡插画在左；下面依次整宽灰说明条、网站分工卡、两个按钮。竖版标题原则下整宽卡外路牌插画，六卡单列左图右文，再说明条、网站分工卡和单列按钮；原竖版分张中大块空白无需照抄。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/月亮.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "月亮",
   "source_phrase": "一弯浅绿月牙挂着一只小齿轮",
   "sha256": "3090c7fea0ea7b70f7c3bdb84f9b8371e7bf6d5cb3f3cfcf3bfc383c51a98c86",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/太阳工具.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "太阳工具",
   "source_phrase": "一轮绿色小太阳，前面一把小扳手和一只放大镜",
   "sha256": "bbdfe8fe41505397c63194c6f9cfabc10d17a761fae560518d6a66d1f3549adb",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/Claude标志.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "Claude标志",
   "source_phrase": "Claude 的橙色星芒标志，旁边一支笔压着一张纸",
   "sha256": "1ce8251fc7f1c135f39a832485a5a310cd19efbcee4363ecf3b88e28763ef482",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/Claude标志.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "Claude标志",
   "source_phrase": "Claude 橙色星芒标志和 ChatGPT 标志并排、中间一架小木天平",
   "sha256": "1ce8251fc7f1c135f39a832485a5a310cd19efbcee4363ecf3b88e28763ef482",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 5,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/Claude标志.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "Claude标志",
   "source_phrase": "一个小一号、颜色偏灰的 Claude 星芒标志",
   "sha256": "1ce8251fc7f1c135f39a832485a5a310cd19efbcee4363ecf3b88e28763ef482",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 6,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/画笔调色板.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "画笔调色板",
   "source_phrase": "一支画笔和一块调色板，旁边一个小 ChatGPT 标志",
   "sha256": "e753d6f0c05218dbfce4f65f119025ccc453dd77a5da6fb2551f53410cfd3cce",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 7,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文稿堆.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "文稿堆",
   "source_phrase": "这个网站就是这样分的 文字由 Claude 写；GPT 收集事实、出图、审图：GPT-6 Luna 调生图工具出图，GPT-6.1 Sol 审图、跟进生产。",
   "sha256": "5808bd7916a1bd66cbb7f3409c6d74d59c6e88c005601e5db73ac8fd6215322a",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "round2_same_project_main_reuse",
   "key": "系统群岛",
   "source_phrase": "横版 16:9。风格照第 1 批规则页和本页其他屏（白底、纯绿主色 #16a34a、深绿毛笔标题、深蓝灰正文、水彩插画、细浅绿描边圆角卡）。左上毛笔艺术字标题“派谁”，后面跟粗体深绿“每个型号干什么”和灰绿色小字“（截至 10 月 1 日）”，下面一道绿色笔刷线。笔刷线下一行字：“先能胜任，再快，再省额度。”粗体深绿，后面“小事主对话自己做，别的按下面派。”深蓝灰常规字。下面六张等宽等高的卡片排成两行、每行三张：第一行 GPT-6 Luna、GPT-6.1 Sol、Claude Opus 5.5；第二行 最难、最要紧的、Claude Sonnet 5.5、生图。每张卡白底、细浅绿描边、大圆角，卡左上一个水彩小图标：Luna 卡画一弯浅绿月牙挂着一只小齿轮；Sol 卡画一轮绿色小太阳，前面一把小扳手和一只放大镜；Opus 卡画 Claude 的橙色星芒标志，旁边一支笔压着一张纸；“最难、最要紧的”卡画 Claude 橙色星芒标志和 ChatGPT 标志并排、中间一架小木天平；Sonnet 卡画一个小一号、颜色偏灰的 Claude 星芒标志；生图卡画一支画笔和一块调色板，旁边一个小 ChatGPT 标志。Luna、Sol 两张卡右上角各画一个很小的 ChatGPT 标志。图标右边是卡名，粗体深绿；卡名下面是这一条的说明，深蓝灰常规字，卡片里不加别的字。六张卡下面一条贯通全宽的浅灰绿细长横条，写 Fable 那一句，字是灰色。再下面一张满宽的浅绿底圆角卡，写“这个网站就是这样分的”那一段，“这个网站就是这样分的”粗体深绿。最下面一行两个白底细绿描边的圆角按钮〔每类活用哪一档 → 型号与派法〕〔这个网页是怎么做的〕，按钮末尾小 ↗。插画里不出现任何别的字。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/rules-e216/how-05-title-e216.png",
   "title_exact_match": true,
   "text_verified": true,
   "key": "rules-e216-how-05-title",
   "title_text": "派谁：每个型号干什么（现行分工）",
   "sha256": "80a0c0498a9592b6f1d5c76d79d6d7e4230d4ee94bf7ef8fb2050c0fc2eb55f2",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/rules-e216/how-05-title-e216.png",
   "title_exact_match": true,
   "text_verified": true,
   "key": "rules-e216-how-05-title",
   "title_text": "派谁：每个型号干什么（现行分工）",
   "sha256": "80a0c0498a9592b6f1d5c76d79d6d7e4230d4ee94bf7ef8fb2050c0fc2eb55f2",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 派谁：每个型号干什么（现行分工）

**能用就行的，交能胜任里最划算的；要惊艳的，样板和关键部分交做得最好的。** 额度多少不参与判断；一两步就完的小事，主持顺手做。下面是 Claude 主持时每类活的默认，拿不准就用默认，比预计难就当场换，项目另有分工的按项目。Codex 单独和我聊时不走这张表：它自己想、自己做，只有并行、量大或要全新上下文才开子代理；定大方案 Sol 交 Astra，Astra 自己定；判断型复核 Sol 交 Astra，Astra 另开全新的 Astra；浏览器经包装器派 Sol，生图主对话直接做。本页生成于北京时间 2026-11-05；清单更新于 2026-11-05。

- **听懂需求、取舍、对我说话**　主持自己来，不派。
- **想设计、定方案**　主持先想；量大或要第二个脑子，请全新上下文的 Opus high；困难设计和关键取舍 Opus xhigh。不交 Sol。
- **读懂人的话**　主持自己读；放不下才让 Sol 先筛原文（按关键词 medium，按意思 ultra），要第二意见找 Opus high。
- **写给我看的汇报和方案、规则原文**　主持写；材料多 Opus medium 出初稿，完整分析 Opus high，主持定稿。
- **写代码、改脚本、修 bug、排障**　Sol ultra，没有“关键代码”例外。被纠正一次先接着改；还错，主持先核对修的是不是同一件事，是才换 Astra high（有授权）或 Opus high；两家都没解决才最后一次 max。
- **要先定方案的代码和规则改动**　主持读现场定方案，Sol ultra 施工，规则原文主持写；读不完才请 Opus，有授权可换 Astra，一件活选一家。
- **并发、一致性、安全这类难路径**　Astra ultra（要授权）；没授权提醒我一次，交全新的 Opus xhigh。
- **查资料、取原文、批量核对**　Sol ultra；摘录和只读小单 Sol medium；要紧决定 Astra ultra（有授权）或 Opus xhigh。
- **操作电脑和浏览器、截图**　Sol（读一页 medium，其余 ultra），Claude 不碰浏览器。
- **照清单核对、成批审图**　Sol ultra；要紧图 Astra high（有授权）或 Opus medium，主持抽查。
- **独立复核**　先按风险定深浅：不另派、聚焦、完整。完整复核 GPT 写的交 Opus xhigh，Claude 写的交 Astra ultra（长期许可）；照清单 Sol ultra；照我的原话 Sol 只查字面，意思主持看。
- **看得见的：网页、PPT、视频样子、配图**　先生图定样子：Claude 写提示，GPT-6 Luna low 原样转交。不够好换提示重出，不改用代码画；代码只画动效、会变的内容、数据图表、证据的摆放和打码、字为主的流程框和对照图。证据类永不生图。抠图和局部替换也走生图；不动样子的小改、纯表格表单一两句说清样子就行。
- **要惊艳的**　只算我说要惊艳的，或对外给别人看的：主持或 Opus xhigh 亲手做样板和关键部分，铺开交 Sol。
- **正式文书**　正文 Claude 写（主持或 Opus high，重大争点 xhigh）；摘录索引 Sol medium，时间线和归类 Sol ultra；事实核对有授权 Astra ultra，没有提醒一次用 Opus high。

调不动时不降型号和档位，也不把 GPT 的活转给 Claude：短时限流、满载和服务器临时出错自动重试；额度用完或账号用不了才提醒我换账号，换好后按原型号、原档位重派。GPT-6 Astra 最贵，Claude 要我对这个对话或项目点头才派，长期许可只有这几类：完整复核 Claude 写的东西、每月的月度信和汇报复核、新 Astra 换代时读一遍写给它的限制。Sonnet 只跑 Claude 装没装好的验收清单，Terra 现在没有默认场景，Fable 暂不派。新型号每次都重看派谁；写给某个型号的限制另有一道门：〔限制：比得过才重看〕。

〔看协作过程 ↓〕　〔这个网页是怎么做的〕

::screen{#how-04 section="ai-roles"}

```typeset
{
 "screen": {
  "id": "how-04",
  "section": "ai-roles",
  "title": "我、Claude 和 GPT 怎么分工",
  "scene": "横版：标题下面是分工图。上面一行三张插画大卡片：“我”“主对话”（插画里两台笔记本屏幕上叠 Claude、OpenAI 两个正确徽标）“子代理”，从左到右用粗绿实心箭头连起来；卡片 3 底部到卡片 1 底部连一条粗绿圆角回线，线中间一枚胶囊标签“报告和成品交回来”。下面一行两张较宽的卡片“盯进度、收结果”“手机上”，各带一幅小插画。卡片标题在插画上方，说明在插画下方；插画里不放字。分工图下面保留五段原文细节卡。",
  "portrait": "竖版：标题；三张大卡竖排，箭头向下，末尾一枚“报告和成品交回来 → 回到我”的胶囊；两张下卡竖排；下面五段原文细节卡上下排。",
  "links": [
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "我、Claude 和 GPT 怎么分工",
     "align": "center",
     "size": "large"
    },
    {
     "type": "how_flow_cards",
     "text_ref": "我：提要求、拍板",
     "arts": [
      "how/how-04-card-me-v1.png",
      "how/how-04-card-main-v1.png",
      "how/how-04-card-sub-v1.png",
      "how/how-04-card-progress-v2.png",
      "how/how-04-card-phone-v1.png"
     ],
     "badges": [
      {
       "card": 1,
       "asset": "_library/icons/Claude标志.png",
       "alt": "Claude",
       "x": 0.341,
       "y": 0.47,
       "size": 0.12
      },
      {
       "card": 1,
       "asset": "_library/icons/OpenAI标志.png",
       "alt": "OpenAI",
       "x": 0.68,
       "y": 0.47,
       "size": 0.12
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "我　提要求、拍板",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none"
    }
   ],
   "notes": "10 月 11 日本人定分工图照 D1 版式、并入 D2 四条说明：三张插画大卡用粗绿实心箭头连起，子代理底边粗绿圆角回线回到“我”、中间胶囊“报告和成品交回来”；下面两张宽卡各带小插画。竖版卡片竖排、箭头向下，回线改成末尾胶囊。原五段长文细节卡保留在图下，文字不改。 细节卡去掉旧小图标（与新水彩插画画风不一致），文字不改；横版改单列，免得两列卡按内容居中造成顶边不齐（引擎 .grid.sides 居中对齐，规格改不了）。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "我、Claude 和 GPT 怎么分工",
     "align": "center",
     "size": "large"
    },
    {
     "type": "how_flow_cards",
     "text_ref": "我：提要求、拍板",
     "arts": [
      "how/how-04-card-me-v1.png",
      "how/how-04-card-main-v1.png",
      "how/how-04-card-sub-v1.png",
      "how/how-04-card-progress-v2.png",
      "how/how-04-card-phone-v1.png"
     ],
     "badges": [
      {
       "card": 1,
       "asset": "_library/icons/Claude标志.png",
       "alt": "Claude",
       "x": 0.341,
       "y": 0.47,
       "size": 0.12
      },
      {
       "card": 1,
       "asset": "_library/icons/OpenAI标志.png",
       "alt": "OpenAI",
       "x": 0.68,
       "y": 0.47,
       "size": 0.12
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "我　提要求、拍板",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none"
    }
   ],
   "notes": "10 月 11 日本人定分工图照 D1 版式、并入 D2 四条说明：三张插画大卡用粗绿实心箭头连起，子代理底边粗绿圆角回线回到“我”、中间胶囊“报告和成品交回来”；下面两张宽卡各带小插画。竖版卡片竖排、箭头向下，回线改成末尾胶囊。原五段长文细节卡保留在图下，文字不改。 细节卡去掉旧小图标（与新水彩插画画风不一致），文字不改；横版同排等高、顶边对齐。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "人像",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons-r2/icon-clean-64b110e28ee97a9a2746.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "显示器",
   "source_phrase": "两台显示器",
   "sha256": "55d32f5accb3b0f3b0581ada87254e747e7beb55266ea7bf9a9d9e4ff5c886ff",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-6eb649eb04de5b696e76.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "绿色箭头",
   "source_phrase": "分叉的箭头",
   "sha256": "017a3e9b325d6fbe67b330c9f3e1a0df2fb40ea3315c9820879a309d577c1b07",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-0d5aefedb5c28b43ed21.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "手机",
   "source_phrase": "手机",
   "sha256": "f53fa849b6a80f1f9a9c8a27907b1062764e6be8c17026920823a01a548850d6",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round2/title-colors/color-title-5e3e1f08e2fbcb4837bb-f6ce5c3d9054.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-5e3e1f08e2fbcb4837bb",
   "title_text": "我、Claude 和 GPT 怎么分工",
   "sha256": "ddcd9862edca2d83a4092be03699eecfc5545e224704e44def29a75e73049f31",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 我、Claude 和 GPT 怎么分工

**我：提要求、拍板**　要紧的事做本人验证；我的原话由程序自动存档，以后还会用到的要求记到做那件事时读得到的地方，所有 AI 都读同一版规则。

**主对话：想清楚、派活、验收**　Claude 桌面版和 Codex 桌面版读同一版规则、用同一套技能；谁接到活，谁就是主对话。Claude 主持时想和判断自己来、代码交 GPT；Codex 单独和我聊时自己想、自己做。

**子代理：动手干活**　Claude 派 Claude Opus 子代理，也经包装脚本派 GPT（Sol、Luna、Astra）；子代理的权限只能比派它的窄。

报告和成品交回来

**盯进度、收结果**　一单一行，按时限和风险看进度摘要；没有实物结果不写“已完成”。

**手机上**　手机上的 ChatGPT 经电脑远程控制连回家里的电脑干活，不占 Codex 的额度。

**我**　提要求、拍板，要紧的事做本人验证。我的每条原话由两个桌面 AI 的钩子程序自动原样存进 AI 规则与技能基座的原话存档，AI 不手抄；平时不把它塞进对话，要核对我当时怎么说的，再按那条消息的编号去查。我说的话要不要记，AI 收尾时再想，大部分不用记：只管这一次的不写；以后还会用到、现有做法又没覆盖的（禁令、长期授权、长期要求），记到做那件事时读得到的地方。接着干活时，AI 先接上这件事的任务状态：我要的成品、最近的更正、已定的事实和授权。我在一个对话里说的话被转到另一个对话时，会自动附上出处：哪个对话、哪条消息、什么时间、前面问的是什么，再加原句；缺了就标“转述”。新开的对话里原生转话还没实测过。

**两个桌面 AI**　Claude 桌面版和 Codex 桌面版（里面跑 GPT）。两边读同一版规则、用同一套技能。谁接到活，谁就是主对话：管战略、头脑风暴、抽查、QA（质量检查），最后以人的角度看成品。Claude 主持时，判断、定方案和写给我看的字自己来，写代码、查资料、操作浏览器和截图派出去。Codex 单独和我聊时不走这套：它自己想、自己做，只有并行、量大或要全新上下文才开子代理；要定大方案 Sol 交 Astra，Astra 自己定；判断型复核 Sol 交 Astra，Astra 另开全新的 Astra。

**派子代理**　Claude 主持时把活拆开派出去。Claude 派自己的 Claude Opus 5.5 子代理，按思考深浅分 low、medium、high、xhigh、max 五档，默认在桌面版里派；我在这个对话说“派API”，接下来 3 个才走每月的 API 额度，第 4 个起回到桌面，余额没了也转回桌面；也经一个包装脚本派 GPT：交过去一份任务文件，收回报告和最后一条消息。派之前先想清楚要多少才够：能直接答的不查，能查资料的不实测，要实测就先写清它会改变哪个决定、要花多少流量和时间。派单写清目标、范围、授权、测试上限、时限和怎么验收；出处、方案和花费估算可写可不写，脚本不因缺这些栏拒派；也能设预算，到了自动停（默认关）。规则由主对话核验好，派单里给出版本和要读的专题，子代理不再自己核验。我的原话出处也由主对话负责：派单里分清哪句是我说的、哪句是 AI 补充的，不再附上原话清单和相关决定，子代理照单干活，不另查出处。GPT-6.1 Sol 随时可派，读取、施工和机械活都交它；GPT-6 Luna 现在只用来照提示生图；GPT-6 Astra 最贵，要我对这个对话或项目点头才派（长期许可只有这几类：完整复核 Claude 写的东西、每月的月度信和汇报复核、新 Astra 换代时读一遍写给它的限制）。派出的型号调不动时，不降型号和档位，也不把 GPT 的活转给 Claude：短时限流、满载和服务器临时出错由脚本自动重试；额度真用完或账号用不了，才提醒我换账号，我不在就进驾驶舱，换好后按原型号、原档位重派。子代理的权限只能比派它的窄。

**盯进度、收结果**　查进度时一单一行，最后一行是预计全部完成时间；每单记下用了多少 token、多少磁盘和多长时间。延长期限时会自动通知子任务；要它接着做，补一句话就能续上。Claude 派出 GPT 后不干等，去做不冲突的事：按时限和风险，或在它报风险、卡住、需要纠偏时，看它几分钟一两句的中文进度摘要，不再固定开工 10 分钟、每小时去看（10 月 7 日晚第一次看摘要，就在验收前提前发现了两处要补的事）；到时限它把已有产出和剩余工作报给主对话，接着做，主对话觉得不对再纠偏或喊停；叫醒了一直没回应，到 3 倍才停。Claude 结束回复时如果后台还有任务没跑完，系统会在它空闲约 55 分钟后把它叫醒，免得没人收尾。收结果时，执行者交核对材料，Claude 抽查和验收；没有实物结果不准写“已完成”，说完成之前先列出还缺什么。

**手机上**　手机上的 ChatGPT 经〔电脑远程控制〕连回家里的电脑干活，走的是 ChatGPT 聊天本身，不占 Codex 的额度。

::screen{#how-09 section="case-trip"}

```typeset
{
 "screen": {
  "id": "how-09",
  "section": "case-trip",
  "title": "例一：一次旅行变成一部片子（一）",
  "scene": "横版：左边约 32% 宽是一张缩小的全景图（只画这一例用到的牌子，名字就是“这一例用到”那一行；其余区域只留淡淡的岛形，不写字）。右边是标题、开头一段和三张步骤卡（开头第一句“这是一个设想，还没从头到尾实际跑过。”粗体深绿、单独一行，紧挨标题，一眼看得到），步骤卡从上到下排，每张左边一个大号绿色序号圆圈①②③，卡里三行：谁做、传什么、注意（“注意”一行用浅灰小字）。开头一段旁边一幅小水彩：高铁车窗外远处是黄山的山影，一只手拿着手机。往下滚时，网页把正在读的那张步骤卡描一圈绿边，左边小地图里这一步用到的牌子亮起，网页程序在它们之间画线、走光点，其余变淡（用到哪些写在 registry.case_steps）；小地图里同样不画连线。",
  "portrait": "竖版：标题；开头一段和小水彩；小地图缩到屏宽、放在步骤卡上面并在滚动时一直贴在屏顶；三张步骤卡上下排、满宽。",
  "links": [
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   },
   {
    "text": "照片视频录音管理",
    "href": "/projects/personal-media/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-trip",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "例一：一句话",
     "align": "center",
     "size": "large"
    },
    {
     "type": "notice",
     "text_ref": "示例：下面六步"
    },
    {
     "type": "prose",
     "text_ref": "假设从黄山"
    },
    {
     "type": "content_card",
     "text_ref": "① 路上",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-0d5aefedb5c28b43ed21.png"
     ],
     "motion_text": [
      {
       "kind": "number",
       "text": "①"
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "② 到家",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-7a6ac71307734801d4b7.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "③ 收素材",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-587ab2de075ca5525b26.png"
     ],
     "motion_icon_arrow": true
    },
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 4,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    }
   ],
   "notes": "横版左 30% 为这一例用到项目的小地图，右 70% 标题、设想提示与介绍、三张编号卡；卡内插画在左，说明在右，顶右另有高铁握手机卡外场景插画。竖版现有 v/v2 仅显示标题介绍、第①和第②卡，两卡标题后为整宽卡内插画，再谁做/传什么/注意；第③卡和项目名单未有对应源分张，沿同屏卡样补齐，待样张。编号已在 group 原文中，不再增加编号。 qa04 修正：正文、步骤卡改全宽，清单移到底部4列紧凑牌。第二屏清单也是定稿原文，仍完整保留；不按删重建议删字。 qa04 修正：③收素材明确照片堆图标，避免auto重复手机。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "例一：一句话",
     "align": "center",
     "size": "large"
    },
    {
     "type": "notice",
     "text_ref": "示例：下面六步"
    },
    {
     "type": "prose",
     "text_ref": "假设从黄山"
    },
    {
     "type": "content_card",
     "text_ref": "① 路上",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-0d5aefedb5c28b43ed21.png"
     ],
     "motion_text": [
      {
       "kind": "number",
       "text": "①"
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "② 到家",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-7a6ac71307734801d4b7.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "③ 收素材",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-587ab2de075ca5525b26.png"
     ],
     "motion_icon_arrow": true
    },
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 2,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    }
   ],
   "notes": "横版左 30% 为这一例用到项目的小地图，右 70% 标题、设想提示与介绍、三张编号卡；卡内插画在左，说明在右，顶右另有高铁握手机卡外场景插画。竖版现有 v/v2 仅显示标题介绍、第①和第②卡，两卡标题后为整宽卡内插画，再谁做/传什么/注意；第③卡和项目名单未有对应源分张，沿同屏卡样补齐，待样张。编号已在 group 原文中，不再增加编号。 qa04 修正：手机清单明确2列，原句中点保留在牌内末尾，不生成独立圆点格。 qa04 修正：③收素材明确照片堆图标，避免auto重复手机。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-0d5aefedb5c28b43ed21.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "手机",
   "source_phrase": "① 路上：手机连回家 \n谁做：手机上的ChatGPT，经电脑远程控制连到家里的主机。\n传什么：我→ChatGPT，一句话（文字）；ChatGPT→主机，把这句话写成家里电脑上的一份任务说明（文件）。\n注意：手机连上的是电脑，不是电脑上开着的Claude对话；这三天拍的东西还在手机里，远程连接不会把手机原件搬回家。",
   "sha256": "f53fa849b6a80f1f9a9c8a27907b1062764e6be8c17026920823a01a548850d6",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/icon-clean-7a6ac71307734801d4b7.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "双机器人",
   "source_phrase": "② 到家：Claude 接手拆活 \n谁做：到家后，家里电脑上的ClaudeOpus5.5接手这份任务说明，当主对话。\n传什么：我→Claude，“照那份任务说明做”（文字）；Claude→子代理，一份份任务文件；子代理→Claude，报告和产物放在哪（文件）。\n怎么分：机械的调用交GPT-6Luna，核字幕交GPT-6.1Sol，旁白由Claude自己写，每份结果Claude都核一遍。",
   "sha256": "24ebab9dc3aba20253c9649452a6cad0693cdbd2bfd29e69f06e07dd2f5dde30",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "final_gap_dedicated_map_reuse",
   "key": "系统群岛",
   "source_phrase": "横版：左边约 32% 宽是一张缩小的全景图（只画这一例用到的牌子，名字就是“这一例用到”那一行；其余区域只留淡淡的岛形，不写字）。右边是标题、开头一段和三张步骤卡（开头第一句“这是一个设想，还没从头到尾实际跑过。”粗体深绿、单独一行，紧挨标题，一眼看得到），步骤卡从上到下排，每张左边一个大号绿色序号圆圈①②③，卡里三行：谁做、传什么、注意（“注意”一行用浅灰小字）。开头一段旁边一幅小水彩：高铁车窗外远处是黄山的山影，一只手拿着手机。往下滚时，网页把正在读的那张步骤卡描一圈绿边，左边小地图里这一步用到的牌子亮起，网页程序在它们之间画线、走光点，其余变淡（用到哪些写在 registry.case_steps）；小地图里同样不画连线。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "按本屏这一例用到的项目选择同全景图的岛形和小物件；未点名项目只留淡岛形，不画连线或文字"
   ],
   "hidden": false
  },
  {
   "role": "illustration",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/手机远程.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "手机远程",
   "source_phrase": "开头一段旁边一幅小水彩：高铁车窗外远处是黄山的山影，一只手拿着手机。",
   "sha256": "3317f722ba53b862b350f39fe53147912db4d115fd2e82e9f181c1023b9d7054",
   "status": "ready",
   "original_elements": [
    "高铁车窗外远处黄山山影，一只手拿手机"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-09-title-01.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b2\\how\\img\\how-09-h.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-3ec6c76a0ca937191ad8",
   "title_text": "例一：一句话，把一次旅行变成一部片子",
   "sha256": "2255caef292c842c37cf27e236600855005d07b5fe9d8b0529390903f9788106",
   "status": "ready",
   "source_box": [
    536,
    18,
    1332,
    135
   ],
   "g4_target_reference_available": true
  }
 ]
}
```

# 例一：一句话，把一次旅行变成一部片子

**示例：下面六步是设想出来的例子，还没从头到尾实际跑过。**
假设从黄山玩了三天，周日晚上坐高铁回杭州。我对手机说一句：“把这三天的照片、视频、录音整理好，剪一部三分钟的片子，明早给我。”这句话之后，每一步谁做、从谁传给谁、传的是什么：

**① 路上：手机连回家**
谁做：手机上的 ChatGPT，经〔电脑远程控制〕连到家里的主机。
传什么：我 → ChatGPT，一句话（文字）；ChatGPT → 主机，把这句话写成家里电脑上的一份任务说明（文件）。
注意：手机连上的是电脑，不是电脑上开着的 Claude 对话；这三天拍的东西还在手机里，远程连接不会把手机原件搬回家。

**② 到家：Claude 接手拆活**
谁做：到家后，家里电脑上的 Claude Opus 5.5 接手这份任务说明，当主对话。
传什么：我 → Claude，“照那份任务说明做”（文字）；Claude → 子代理，一份份任务文件；子代理 → Claude，报告和产物放在哪（文件）。
怎么分：机械的调用交 GPT-6.1 Sol（medium 档），核字幕也交 Sol（ultra 档），旁白由 Claude 自己写，每份结果 Claude 都核一遍。

**③ 收素材、挑镜头**
谁做：我把手机插上电脑，〔照片视频录音管理〕收进媒体库；Claude 挑。
传什么：手机 → 媒体库，三天的照片、视频、录音（文件）；Claude → 媒体库，日期和地点（文字）；媒体库 → Claude，一张张 25 格的缩略总览图（文件）。Claude 看总览，去掉重复、拍糊的、误拍的。
注意：媒体库现有 4,677 件（照片 3,745、视频 124、音频 808，截至 11 月 6 日 14:25）；找得到靠已有的日期和地点；缩略总览会发给云端的模型看。

这一例用到：手机 · 电脑远程控制 · Claude · GPT · 照片视频录音管理 · 中文语音转写 · 本地文字识别 · 个人理解库 · 本地视频制作 · 电脑配置与恢复 · Google 云端

::screen{#how-10 section="case-trip"}

```typeset
{
 "screen": {
  "id": "how-10",
  "section": "case-trip",
  "title": "例一：一次旅行变成一部片子（二）",
  "scene": "横版：和上一屏同一版式接着画：左边同一张缩小的全景图，右边接着三张步骤卡④⑤⑥；第⑥张卡旁边一幅小水彩：清晨的书桌，显示器上是一部片子的第一帧（黄山云海），旁边一只手机。最下面一行“这一例用到”。滚动时的点亮同上一屏。",
  "portrait": "竖版：同上一屏：小地图贴顶，步骤卡上下排、满宽，小水彩放第⑥张卡下面。",
  "links": [
   {
    "text": "中文语音转写",
    "href": "/projects/chinese-asr/"
   },
   {
    "text": "本地文字识别",
    "href": "/projects/localocr/"
   },
   {
    "text": "本地视频制作",
    "href": "/projects/video-scaffold/"
   },
   {
    "text": "个人理解库",
    "href": "/projects/daily-preferences/"
   },
   {
    "text": "电脑配置与恢复",
    "href": "/projects/pcconfig/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-trip",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "prose",
     "text_ref": "接着上面的设想"
    },
    {
     "type": "content_card",
     "text_ref": "④ 听录音",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/icons/麦克风.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑤ 写旁白",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/icons/云图片.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑥ 交片",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-6f03b8cd4ae25eb62ff9.png"
     ]
    },
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 4,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-09。续接例一，不添加定稿没有的章节标题；④⑤⑥各独立卡，插画横版在左、竖版在标题下卡内顶部；保持谁做/传什么/注意层次和全部文字。 qa04 修正：正文、步骤卡改全宽，清单移到底部4列紧凑牌。第二屏清单也是定稿原文，仍完整保留；不按删重建议删字。 qa04 修正：⑥交片存好明确外接硬盘图标，避免重复麦克风。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。",
   "reference_screen": "how-09"
  },
  "v": {
   "blocks": [
    {
     "type": "prose",
     "text_ref": "接着上面的设想"
    },
    {
     "type": "content_card",
     "text_ref": "④ 听录音",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/icons/麦克风.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑤ 写旁白",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/icons/云图片.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑥ 交片",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-6f03b8cd4ae25eb62ff9.png"
     ]
    },
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 2,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-09。续接例一，不添加定稿没有的章节标题；④⑤⑥各独立卡，插画横版在左、竖版在标题下卡内顶部；保持谁做/传什么/注意层次和全部文字。 qa04 修正：手机清单明确2列，原句中点保留在牌内末尾，不生成独立圆点格。 qa04 修正：⑥交片存好明确外接硬盘图标，避免重复麦克风。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。",
   "reference_screen": "how-09"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/麦克风.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "麦克风",
   "source_phrase": "④ 听录音、认字 \n谁做：中文语音转写本地文字识别，都在本机显卡上跑，可以同时跑；同类任务排队，本地大模型要用时，这两家先让开。\n传什么：媒体库→中文语音转写，选中的录音（文件）→逐句文字和时间，分出几个不同的声音（文字）；媒体库→本地文字识别，门票、菜单、路牌的照片（文件）→字和位置（文字）。Claude拿这些字补地点和说明。\n注意：分出声音不等于认出是谁；照片里读到地名，不证明照片就拍在那儿。本地标出疑点的普通录音或重要录音，免费期内会自动加跑云端复核，我可以暂停；桌面听写不上云。",
   "sha256": "cea9f4749442b691ce487ee15121c3b015313056f57ade43ae892e4046e0043e",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/云图片.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "云图片",
   "source_phrase": "⑤ 写旁白、剪片、核字幕 \n谁做：Claude写旁白、排镜头；本地视频制作剪片；GPT-6.1Sol核字幕。\n传什么：个人理解库→Claude，我喜欢的说法和节奏（文字）；Claude→本地视频制作，旁白、镜头顺序和素材（文字、文件）；旁白→FishAudio云端配音→声音和时间戳（文件）；本地视频制作在3840×2160、每秒60帧的画布上合成，字幕单独出一份SRT文件；成片和字幕→Sol，逐句对一遍→报告给Claude（文字）。\n注意：4K是输出的画布，原素材不是4K不会变清楚；对齐时间只管字幕什么时候出现，字对不对要再核。",
   "sha256": "57a4f020cb6007e67f4e17abbdd16d6585d8f2182143db3e6268739016385514",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "final_gap_dedicated_map_reuse",
   "key": "系统群岛",
   "source_phrase": "横版：和上一屏同一版式接着画：左边同一张缩小的全景图，右边接着三张步骤卡④⑤⑥；第⑥张卡旁边一幅小水彩：清晨的书桌，显示器上是一部片子的第一帧（黄山云海），旁边一只手机。最下面一行“这一例用到”。滚动时的点亮同上一屏。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "与上一屏同一张小全景图，岛形和项目物件按原文上一屏限定，不画连线或文字"
   ],
   "hidden": false
  },
  {
   "role": "illustration",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/手机远程.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "手机远程",
   "source_phrase": "横版：和上一屏同一版式接着画：左边同一张缩小的全景图，右边接着三张步骤卡④⑤⑥；第⑥张卡旁边一幅小水彩：清晨的书桌，显示器上是一部片子的第一帧（黄山云海），旁边一只手机。",
   "sha256": "3317f722ba53b862b350f39fe53147912db4d115fd2e82e9f181c1023b9d7054",
   "status": "ready",
   "original_elements": [
    "清晨书桌，显示器里黄山云海影像，旁边手机"
   ],
   "hidden": false
  }
 ]
}
```

接着上面的设想。

**④ 听录音、认字**
谁做：〔中文语音转写〕〔本地文字识别〕，都在本机显卡上跑，可以同时跑；同类任务排队，本地大模型要用时，这两家先让开。
传什么：媒体库 → 中文语音转写，选中的录音（文件）→ 逐句文字和时间，分出几个不同的声音（文字）；媒体库 → 本地文字识别，门票、菜单、路牌的照片（文件）→ 字和位置（文字）。Claude 拿这些字补地点和说明。
注意：分出声音不等于认出是谁；照片里读到地名，不证明照片就拍在那儿。本地标出疑点的普通录音或重要录音，免费期内会自动加跑云端复核，我可以暂停；桌面听写不上云。

**⑤ 写旁白、剪片、核字幕**
谁做：Claude 写旁白、排镜头；〔本地视频制作〕剪片；GPT-6.1 Sol 核字幕。
传什么：〔个人理解库〕→ Claude，我喜欢的说法和节奏（文字）；Claude → 本地视频制作，旁白、镜头顺序和素材（文字、文件）；旁白 → Fish Audio 云端配音 → 声音和时间戳（文件）；本地视频制作在 3840×2160、每秒 60 帧的画布上合成，字幕单独出一份 SRT 文件；成片和字幕 → Sol，逐句对一遍 → 报告给 Claude（文字）。
注意：4K 是输出的画布，原素材不是 4K 不会变清楚；对齐时间只管字幕什么时候出现，字对不对要再核。

**⑥ 交片、存好**
谁做：本地视频制作交片；〔电脑配置与恢复〕备份；照片视频录音管理上云。
传什么：本地视频制作 → 我，成片、封面、章节、字幕和一份交付清单（每个文件的指纹和来源）。第二天早上我在手机上问一句，ChatGPT 经电脑远程控制读这份清单，告诉我做好了没、放在哪；想马上看，用 Moonlight 串流打开。原件在 E 盘，每天备份进 G 盘和外接 H 盘；照片视频进库满 30 天才排进 Google 相册，录音进 Google 云端硬盘。
注意：成片留在电脑上，不会自己发到手机；手机里的原件，要在 E、G 两块盘上逐件核对后才清。

这一例用到：手机 · 电脑远程控制 · Claude · GPT · 照片视频录音管理 · 中文语音转写 · 本地文字识别 · 个人理解库 · 本地视频制作 · 电脑配置与恢复 · Google 云端

::screen{#how-11 section="case-restore"}

```typeset
{
 "screen": {
  "id": "how-11",
  "section": "case-restore",
  "title": "例二：电脑坏了，换一台（一）",
  "scene": "横版：左边约 32% 宽是缩小的全景图（只画这一例用到的牌子，其余淡化），图下一幅小水彩：一块外接固态插在一台笔记本上。右边：标题、开头一段、一条小横幅（两个圆角小标签：“真做过”绿色实心、“还没做过”灰色空心，作图例），然后四张步骤卡①②③④，每张卡右上角贴一个小标签：①②③贴“真做过 9 月 22 日”，④贴“真做过 9 月 20 日”。滚动时点亮规则同例一。",
  "portrait": "竖版：标题；开头一段；图例横幅；小地图贴顶；四张步骤卡上下排、满宽；小水彩放在最后。",
  "links": [
   {
    "text": "密码中心",
    "href": "/projects/password-center/"
   },
   {
    "text": "电脑配置与恢复",
    "href": "/projects/pcconfig/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-restore",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 4,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    },
    {
     "type": "chapter_title",
     "text_ref": "例二：电脑坏了",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "要我在场"
    },
    {
     "type": "status_legend",
     "text_ref": "真做过",
     "legend_items": [
      {
       "kind": "done",
       "text_ref": "真做过"
      },
      {
       "kind": "unverified",
       "text_ref": "还没做过"
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "① 接上",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none",
     "row": "example-steps-0",
     "width": "50%"
    },
    {
     "type": "content_card",
     "text_ref": "② 取回",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none",
     "row": "example-steps-0",
     "width": "50%"
    },
    {
     "type": "content_card",
     "text_ref": "③ 解开",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none",
     "row": "example-steps-1",
     "width": "50%"
    },
    {
     "type": "content_card",
     "text_ref": "④ 两个",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none",
     "row": "example-steps-1",
     "width": "50%"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-09。竖版全宽居中毛笔标题和介绍后，绿实心/灰空心真做过图例；恢复①②③为整宽文字卡，仅卡角叶子，无主体插画。现有两分张缺④和项目名单，按已有单列文字卡补齐，待样张；不得把真做过/还没做过换成新增文字。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。\n2026-10-04 空白专查追加：已登记spec-locks；仅用现役字段重排本屏，定稿原字和原图不改。",
   "reference_screen": "how-09"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "例二：电脑坏了",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "要我在场"
    },
    {
     "type": "status_legend",
     "text_ref": "真做过",
     "legend_items": [
      {
       "kind": "done",
       "text_ref": "真做过"
      },
      {
       "kind": "unverified",
       "text_ref": "还没做过"
      }
     ]
    },
    {
     "type": "content_card",
     "text_ref": "① 接上",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "② 取回",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "③ 解开",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "④ 两个",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "text_ref": "这一例用到",
     "type": "tag",
     "separator": "·",
     "separator_layout": "attached_next",
     "columns": 2,
     "columns_v": 2,
     "size": "small",
     "align": "left"
    }
   ],
   "notes": "竖版全宽居中毛笔标题和介绍后，绿实心/灰空心真做过图例；恢复①②③为整宽文字卡，仅卡角叶子，无主体插画。现有两分张缺④和项目名单，按已有单列文字卡补齐，待样张；不得把真做过/还没做过换成新增文字。 qa04 修正：手机清单明确2列，原句中点保留在牌内末尾，不生成独立圆点格。\nmain-closer 2026-10-03T20:29:23+08:00：按审页第3/4条明确允许的紧凑标签改用现有tag；所有项目、原中点和重复名单完整保留，原中点附下一标签，不再索要不属于标签清单的岛屿锚点。此为现有组件等效排版，列new-looks。"
  }
 },
 "images": [
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "final_gap_dedicated_map_reuse",
   "key": "系统群岛",
   "source_phrase": "横版：左边约 32% 宽是缩小的全景图（只画这一例用到的牌子，其余淡化），图下一幅小水彩：一块外接固态插在一台笔记本上。右边：标题、开头一段、一条小横幅（两个圆角小标签：“真做过”绿色实心、“还没做过”灰色空心，作图例），然后四张步骤卡①②③④，每张卡右上角贴一个小标签：①②③贴“真做过 9 月 22 日”，④贴“真做过 9 月 20 日”。滚动时点亮规则同例一。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "按本屏这一例用到的项目选择全景图的岛形和物件；其余岛形淡化，名字和连线由网页程序放"
   ],
   "hidden": false
  },
  {
   "role": "illustration",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/main-pcconfig.png",
   "fallback": false,
   "semantic_status": "common_subject_reused_per_b2bc0efe",
   "key": "外接恢复现图小槽4比3",
   "source_phrase": "横版：左边约 32% 宽是缩小的全景图（只画这一例用到的牌子，其余淡化），图下一幅小水彩：一块外接固态插在一台笔记本上。",
   "sha256": "7f09f5188f01ade5bb16abf7509273982bf9be4037aa03f676f981ce804d4164",
   "status": "ready",
   "original_elements": [
    "外接固态插在笔记本上"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/fix-round-2/how-11-brush-v2.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pipe\\shortjob\\v2\\state\\b2-surgery\\b2-how-11-v.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-9ab02032ceb0c8cebcbc",
   "title_text": "例二：电脑坏了，换一台，一句话开始恢复",
   "sha256": "1832ec121d4a2fb3537ba9ee94e441461884046af314236a369795386c418db6",
   "status": "ready",
   "source_box": [
    23,
    79,
    929,
    346
   ],
   "g4_target_reference_available": false
  }
 ]
}
```

# 例二：电脑坏了，换一台，一句话开始恢复

要我在场的只有三件事：接上备份盘、做本人验证、重新登录账号。其余由 AI 照盘里的恢复指南一步步做。前半段 9 月 22 日在副机（第二台笔记本）上真做过；一台新电脑从零整机还原，还没完整做过。

真做过　还没做过

**① 接上备份盘**
谁做：我。
传什么：外接 H 盘 → 一台能用的准备电脑，加密的系统镜像、恢复材料，和盘根目录里一份独立的〔密码中心〕（文件）。
真做过 9 月 22 日：接到笔记本上，盘符变成了 D，照样能用。

**② 取回镜像密码**
谁做：我做本人验证，盘里的密码中心开库。
传什么：我 → 密码中心，验证结果（状态）；密码中心 → Veeam 的输入框，镜像密码，只在本机用，不显示给 AI。
真做过 9 月 22 日：不用先登记这台电脑，也不用先拉 GitHub；用手机验证器的动态码打开，之后通行密钥、Google 账号、微软账号也都打开过；恢复码没测。

**③ 解开镜像、提出文件**
谁做：Veeam（备份软件），AI 核对结果。
传什么：加密镜像 → 新电脑，系统盘和两个底座的文件（文件）。
真做过 9 月 22 日：独立包 1,509 个文件全部回读一致；提出两个技术文件（852,191 字节），指纹和原件一致。

**④ 两个底座先回来**
谁做：AI；〔电脑配置与恢复〕登记本机有哪些仓库、给出恢复顺序。
传什么：镜像和 GitHub → 新电脑，规则基座、电脑配置与恢复两个仓库（文件）。
真做过 9 月 20 日（当时还有第三个底座 GitHub 项目总索引，10 月 31 日已冻结）：从 H 盘提出 8,381 个文件、约 23.7 GB，逐个指纹一致，四个 Git 库检查通过；连没推送的提交、没提交的改动也在。

这一例用到：外接 H 盘 · 密码中心 · 电脑配置与恢复 · AI 规则与技能基座 · 开发配置备份 · AI 备份 · 我

::screen{#how-12 section="case-restore"}

```typeset
{
 "screen": {
  "id": "how-12",
  "section": "case-restore",
  "title": "例二：电脑坏了，换一台（二）",
  "scene": "横版：和上一屏同一版式：左边同一张小地图；右边接着三张步骤卡⑤⑥（⑤贴“还没做过”灰色空心标签，⑥贴“真做过 8 月 30 日”绿色实心标签，⑦贴“还没做过”灰色空心标签）；下面左右两张等宽卡：“能恢复的”（绿色小勾）和“不保证的”（灰色小叉），每张里是一串短条目；最下面一行链接。",
  "portrait": "竖版：小地图贴顶；三张步骤卡上下排；两张清单卡上下排、满宽；链接一行。",
  "links": [
   {
    "text": "开发配置备份",
    "href": "/projects/devconfig-backup/"
   },
   {
    "text": "AI 备份",
    "href": "/projects/codex-memory/"
   },
   {
    "text": "去驾驶舱看备份",
    "href": "/cockpit/#backups"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-restore",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "content_card",
     "text_ref": "⑤ 开发工具",
     "columns": 3,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/icons/文件齿轮.png",
      "_library/icons/双气泡.png",
      "_library/hires-icons/打勾清单.png"
     ]
    },
    {
     "type": "comparison",
     "text_ref": "能恢复的",
     "columns": 2,
     "columns_v": 1,
     "illustration": "none",
     "connector": "none"
    },
    {
     "type": "prose",
     "text_ref": "每天的镜像"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-09。现有竖图只有⑤：标题居中、下面谁做/传什么/最新包/还没做过四张整宽卡，左文右插画，插画在卡内右侧；不缩字。⑥⑦与能恢复/不保证、末尾驾驶舱链接缺原图，沿同页恢复卡补齐，待样张。right_inside 是构图事实，若 core 不支持须请求组件扩展。",
   "reference_screen": "how-09"
  },
  "v": {
   "blocks": [
    {
     "type": "content_card",
     "text_ref": "⑤ 开发工具",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/icons/文件齿轮.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑥ AI 的对话",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/icons/双气泡.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑦ 重新登录",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "left_inside",
     "icons": [
      "_library/hires-icons/打勾清单.png"
     ]
    },
    {
     "type": "comparison",
     "text_ref": "能恢复的",
     "columns": 2,
     "columns_v": 1,
     "illustration": "none",
     "connector": "none"
    },
    {
     "type": "prose",
     "text_ref": "每天的镜像"
    }
   ],
   "notes": "现有竖图只有⑤：标题居中、下面谁做/传什么/最新包/还没做过四张整宽卡，左文右插画，插画在卡内右侧；不缩字。⑥⑦与能恢复/不保证、末尾驾驶舱链接缺原图，沿同页恢复卡补齐，待样张。right_inside 是构图事实，若 core 不支持须请求组件扩展。 qa04 修正：⑤标题、谁做/传什么/最新包/未实测四段合为一张完整卡，左侧一个文件齿轮；⑥明确双气泡。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文件齿轮.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "文件齿轮",
   "source_phrase": "⑤ 开发工具的设置 \n谁做：开发配置备份提供配置包，AI按工具一个个放回。\n传什么：G盘、H盘或私人Google云端硬盘上的配置包→新电脑（文件）。\n10月1日04:18最新一包：8,470个文件、约1.0GB，含Codex、Claude、OpenCode、Antigravity的设置；不含Codex的对话本身和账号凭据，凭据走密码中心。\n还没做过：在一台新电脑上把这一包全部放回去、逐个工具验过。",
   "sha256": "59705876c0c4dd805e6f4b02660eedad339740924895bba94a1681ce822f725f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h"
   ],
   "asset": "_library/icons/双气泡.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "双气泡",
   "source_phrase": "⑥ AI 的对话 \n谁做：AI备份提供Codex的恢复点，AI还原到一个空的隔离目录，再逐个核对。\n传什么：恢复点→隔离目录，逐个核对文件；Codex能否读回任务列表、接着聊，还没实测。\n真做过8月30日：隔离还原4,441个文件、66.3GB，逐个核对一致。Claude等工具放在C盘的数据，靠系统镜像兜底。",
   "sha256": "5f731d436981307abb0cf9d0e4327d2902a8f816dce649fa2f079ca9107b7433",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h"
   ],
   "asset": "_library/hires-icons/打勾清单.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "打勾清单",
   "source_phrase": "⑦ 重新登录、逐项验收 \n谁做：我扫码登录各个账号；AI装软件、恢复任务，逐个回读验收。\n传什么：验证结果、安装状态、功能回执→恢复记录和驾驶舱（状态）。\n还没做过：一台全新电脑从零走完这七步。",
   "sha256": "d8caa3a377838d7bb36bf12ab3d81365013fb4d3908627fe49c96e40b92a27b7",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "v"
   ],
   "asset": "_library/icons/笔记本电脑.png",
   "fallback": false,
   "key": "笔记本电脑",
   "source_phrase": "还没做过：在一台新电脑上把这一包全部放回去、逐个工具验过。",
   "sha256": "ed5b8e2befc42e2596eefd6abfbc175ad0f28cded8b74294024e493cc0623430",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 5,
   "orientations": [
    "v"
   ],
   "asset": "_library/hires-icons/打勾清单.png",
   "fallback": false,
   "key": "打勾清单",
   "source_phrase": "⑦重新登录、逐项验收\n谁做：我扫码登录各个账号；AI装软件、恢复任务，逐个回读验收。\n传什么：验证结果、安装状态、功能回执→恢复记录和驾驶舱（状态）。\n还没做过：一台全新电脑从零走完这七步。",
   "sha256": "d8caa3a377838d7bb36bf12ab3d81365013fb4d3908627fe49c96e40b92a27b7",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "系统群岛",
   "source_phrase": "横版：和上一屏同一版式：左边同一张小地图；右边接着三张步骤卡⑤⑥⑦（⑤贴“还没做过”灰色空心标签，⑥贴“真做过 8 月 30 日”绿色实心标签，⑦贴“还没做过”灰色空心标签）；下面左右两张等宽卡：“能恢复的”（绿色小勾）和“不保证的”（灰色小叉），每张里是一串短条目；最下面一行链接。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "与上一屏同一张小地图，沿用该例项目物件和岛形；名字和连线由网页程序另放"
   ],
   "hidden": false
  }
 ]
}
```

**⑤ 开发工具的设置**
谁做：〔开发配置备份〕提供配置包，AI 按工具一个个放回。
传什么：G 盘、H 盘或私人 Google 云端硬盘上的配置包 → 新电脑（文件）。
10 月 1 日 04:18 的配置包：8,470 个文件、约 1.0 GB，含 Codex、Claude、OpenCode、Antigravity 的设置；不含 Codex 的对话本身和账号凭据，凭据走密码中心。
还没做过：在一台新电脑上把这一包全部放回去、逐个工具验过。

**⑥ AI 的对话**
谁做：〔AI 备份〕提供 Codex 的恢复点，AI 还原到一个空的隔离目录，再逐个核对。
传什么：恢复点 → 隔离目录，逐个核对文件；Codex 能否读回任务列表、接着聊，还没实测。
真做过 8 月 30 日：隔离还原 4,441 个文件、66.3 GB，逐个核对一致。Claude 等工具放在 C 盘的数据，靠系统镜像兜底。

**⑦ 重新登录、逐项验收**
谁做：我扫码登录各个账号；AI 装软件、恢复任务，逐个回读验收。
传什么：验证结果、安装状态、功能回执 → 恢复记录和驾驶舱（状态）。
还没做过：一台全新电脑从零走完这七步。

**能恢复的**　系统盘和必需分区 · 两个底座（连没推送的改动）· 各项目源码 · 开发工具设置 · Codex 对话的文件 · 本地模型和运行环境按来源重下

**不保证的**　最后一次备份之后的改动 · 没登记的东西 · 浏览器的登录状态和 Cookie · 旧电脑上的授权（要重新验证）· 冻结的项目不重建

每天的镜像和外接盘同步成功没有：〔去驾驶舱看备份〕

::screen{#how-13 section="case-away"}

```typeset
{
 "screen": {
  "id": "how-13",
  "section": "case-away",
  "title": "例三：人不在电脑前（一）",
  "scene": "横版：标题和开头一段在上面；下面四张等宽卡片排成两行两列，每张卡左上角一个情境小水彩（①一只手拿手机，屏幕上是电脑桌面；②一台笔记本和一个“备用”小标签；③一只机械手从云里伸进一台机箱；④一只手机，旁边一列火车），卡片标题是“想……”那句话，下面三行：能做什么、前提、限制（“限制”一行用浅灰小字）。左边贴一条竖的缩小全景图，只画这一屏用到的牌子：手机、远程电脑串流、电脑远程控制、副机（第二台笔记本）、Claude、GPT；滚动到哪张卡，对应牌子亮起。",
  "portrait": "竖版：标题；开头一段；四张卡一行一张、满宽；小地图贴顶。",
  "links": [
   {
    "text": "远程电脑串流",
    "href": "/projects/sunshine-remote-streaming/"
   },
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-away",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "例三：人不在电脑前",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "两种用法要分清"
    },
    {
     "type": "content_card",
     "text_ref": "① 想看",
     "columns": 2,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-05。竖版①②③④均为整宽淡绿长文字卡、上下角叶子，主体插画不放卡内；①③的链接副标题紧接原卡题；④标题在卡外、正文为一张卡。 横版为新构图：按同页 how-05 卡片组两列自适应，上下顺序按定稿。 qa04 清理：原能做/前提/限制文字全部由正文输出；移除core未消费的copy_labels，不删原字、不改变当前可见结构。",
   "reference_screen": "how-05"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "例三：人不在电脑前",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "两种用法要分清"
    },
    {
     "type": "content_card",
     "text_ref": "① 想看",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "② Moonlight",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "③ 想让",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "④ 人在外面",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    }
   ],
   "notes": "竖版①②③④均为整宽淡绿长文字卡、上下角叶子，主体插画不放卡内；①③的链接副标题紧接原卡题；④标题在卡外、正文为一张卡。 qa04 清理：原能做/前提/限制文字全部由正文输出；移除core未消费的copy_labels，不删原字、不改变当前可见结构。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "系统群岛",
   "source_phrase": "左边贴一条竖的缩小全景图，只画这一屏用到的牌子：手机、远程电脑串流、电脑远程控制、副机（第二台笔记本）、Claude、GPT；滚动到哪张卡，对应牌子亮起。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "竖向小地图只放手机、远程串流小屏幕、伸向电脑的机械手、第二台笔记本、Claude与GPT的场景小物件；源文明确Claude和GPT但是否在本图画品牌标志待页面核对；不画名字或连线"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-46f4330cc20a172c2193.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-46f4330cc20a172c2193",
   "title_text": "例三：人不在电脑前，也能办事",
   "sha256": "9871a24f815d17b8c1206f30f235a2f381205645afd6006ce7df222ff9353d21",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 例三：人不在电脑前，也能办事

两种用法要分清：一种是我自己远远看着桌面、亲手操作；另一种是让 AI 替我用电脑，我只在对话里交代。下面按“我想……”一样样列，每样写清能做什么、要什么前提、做不到什么。

**① 想看一眼桌面、自己动手**　〔远程电脑串流〕
能做：手机或副机上的 Moonlight 看主机整个桌面，鼠标键盘操作传回去；主机用 Sunshine 送画面。同一个网时优先走局域网，外出才走 Tailscale 私网。
前提：主机开着，Sunshine 在线，两端配过对；外出时两端的 Tailscale 也要在线。
限制：网络差时会卡，外出连不上直连会绕中转；服务正常不等于这一刻画面一定连得上。

**② Moonlight 连不上**　备用远控
能做：网易 UU 远程、ToDesk 看桌面；Windows 远程桌面现在只放行副机，没有手机。
前提：各自装好、登录过。
限制：要我手动换，不会自动切；电脑还没登录时 ToDesk 能不能连，还在待验收。

**③ 想让 AI 替我在电脑上干活**　〔电脑远程控制〕（电脑 MCP）
能做：ChatGPT、Codex、Claude 在主机或副机上读写文件、跑命令、读文档片段、截图点鼠标，结果回到对话里。怎么想由发起的 AI 决定，电脑只照做。
前提：服务在线、客户端登录过；要用我的私人资料时，资料得在解锁期。
限制：电脑开着但没登录时，只能跑维护命令，截图点鼠标要等我登录；重启后还没登录的情况，还没实测。

**④ 人在外面，用手机交代**　手机 ChatGPT 的“我的电脑”项目
能做：在手机上说要做的事，经主机的公网入口（Cloudflare 免费隧道）连回家：找文件、转写、认字、做视频的某一步都行；不占 Codex 的额度。
前提：家里电脑开机联网；要用的素材已经在电脑上。
限制：连上的是电脑，不是电脑上开着的 Claude 或 Codex 对话；做好的东西留在电脑上，不会自己发到手机。主入口断了，改走经副机转过去的备用入口，两台都要开着，第一次要单独登录。

::screen{#how-14 section="case-away"}

```typeset
{
 "screen": {
  "id": "how-14",
  "section": "case-away",
  "title": "例三：人不在电脑前（二）",
  "scene": "横版：标题下面一幅横向小水彩：左边一台台式机、右边一台笔记本，中间一张淡绿色的网把两台和上方一只手机连在一起（代表 Tailscale 私网），网上几颗光点来回流动；图里不写字。下面五张卡片：⑤⑥⑦满宽，⑧⑨一行两张，格式同上一屏（标题、能做、前提、限制）。左边竖条小地图只画：副机（第二台笔记本）、电脑远程控制、代理上网修复、手机。",
  "portrait": "竖版：标题；小水彩缩到屏宽；五张卡一行一张、满宽。",
  "links": [
   {
    "text": "代理上网修复",
    "href": "/projects/proxyclean/"
   },
   {
    "text": "手机桥",
    "href": "/projects/pcconfig/#pcconfig-10"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-away",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "副机和主机",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "副机就是"
    },
    {
     "type": "content_card",
     "text_ref": "⑤ 共享端口",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "⑧ 临时接力",
     "columns": 2,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-05。参照 how-13 单列场景卡，四项各独立卡，不增全景图。 横版为新构图：按同页 how-05 卡片组两列自适应，上下顺序按定稿。 qa04 清理：原能做/前提/限制文字全部由正文输出；移除core未消费的copy_labels，不删原字、不改变当前可见结构。",
   "reference_screen": "how-05"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "副机和主机",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "副机就是"
    },
    {
     "type": "content_card",
     "text_ref": "⑤ 共享端口",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "⑥ 两台互相修",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "⑦ 通知和文字互通",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "⑧ 临时接力",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    },
    {
     "type": "content_card",
     "text_ref": "⑨ 主机坏了",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "none",
     "icons": "none"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-13。参照 how-13 单列场景卡，四项各独立卡，不增全景图。 qa04 清理：原能做/前提/限制文字全部由正文输出；移除core未消费的copy_labels，不删原字、不改变当前可见结构。",
   "reference_screen": "how-13"
  }
 },
 "images": [
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/手机远程.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "手机远程",
   "source_phrase": "横版：标题下面一幅横向小水彩：左边一台台式机、右边一台笔记本，中间一张淡绿色的网把两台和上方一只手机连在一起（代表 Tailscale 私网），网上几颗光点来回流动；图里不写字。",
   "sha256": "3317f722ba53b862b350f39fe53147912db4d115fd2e82e9f181c1023b9d7054",
   "status": "ready",
   "original_elements": [
    "左台式机、右笔记本电脑，上方手机，中间淡绿网相连，网上来回光点"
   ],
   "hidden": false
  },
  {
   "role": "illustration",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "系统群岛",
   "source_phrase": "左边竖条小地图只画：副机（第二台笔记本）、电脑远程控制、代理上网修复、手机。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "竖条小地图只放第二台笔记本、两张叠着的便签、伸向电脑的机械手、地球加小扳手、手机；不画文字或连线"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-f7877f60b5f2d90829e1.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-f7877f60b5f2d90829e1",
   "title_text": "副机和主机：共享端口和数据",
   "sha256": "452880ff4b8475d43262576bb782ba2ed6a54abc33c38cb41c9db09657908e03",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 副机和主机：共享端口和数据

副机就是我的第二台笔记本。主机、副机和手机都在我自己的 Tailscale 私网里，下面共享的端口只在这张私网里开放，不对公网开放；手机 ChatGPT 走的公网入口是另一条路，见④。

**⑤ 共享端口**
能做：主机的两个代理只在私网里给手机和副机用；主机数据库开了一个只读的测试口给副机；副机的 SSH 和远程桌面只让主机进。
限制：共享的是这几个端口，不是整块硬盘，数据库也不能随便写；主机的代理一停，借它上网的手机和副机也跟着断，主机这边代理退出后的残留设置由〔代理上网修复〕查、只修失效的。

**⑥ 两台互相修**
能做：副机上的 Codex 连主机，主机上的 Codex、Claude 连副机；一台的服务停了，从另一台用管理员或 SYSTEM（Windows 最高的系统身份）把它拉起来。9 月 11 日故意停掉主机的隧道，从副机绕进去修好了。
限制：两台都要开着、联网，还要有一条进得去目标机的维护通道；整机卡死、维护也进不去时，软件救不了。

**⑦ 通知和文字互通**　〔手机桥〕
能做：手机通知和来电在电脑上看；手机和两台电脑之间复制的文字互通。
前提：手机这头要主机的手机桥连着；手机不在家时，两台电脑之间仍互通。
限制：只传 100KB 以内的文字，图片和文件不走这条；来电能在电脑上看和点接听、拒接，不等于能在电脑上通话。

**⑧ 临时接力**　钉钉
能做：手机和两台电脑之间临时传文字、链接和文件。
前提：我扫码登录，两台手动打开。
限制：不当长期备份；两台同时登录互通，还没单独验收。

**⑨ 主机坏了时**
能做：副机有自己的网络，能让 Codex 接着干活。
限制：它不是主机的完整副本，主机上的资料和算力替不了。

::screen{#how-15 section="case-away"}

```typeset
{
 "screen": {
  "id": "how-15",
  "section": "case-away",
  "title": "例三：人不在电脑前（三）",
  "scene": "横版：标题下面六张等宽卡片排成两行三列（格式同前两屏）；最下面一条浅灰底的满宽横条放“什么时候都办不了”那一段，左边画一个拔掉的电源插头小水彩。左边竖条小地图只画：网站：驾驶舱、授权与状态、手机、密码中心、电脑配置与恢复、GPT。",
  "portrait": "竖版：标题；六张卡一行一张、满宽；横条满宽放最后。",
  "links": [
   {
    "text": "驾驶舱",
    "href": "/cockpit/"
   },
   {
    "text": "授权与状态",
    "href": "/computer-access/"
   },
   {
    "text": "救急先看",
    "href": "/rescue/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-away",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "看进度、让电脑自己盯着",
     "align": "center",
     "size": "large"
    },
    {
     "type": "content_card",
     "text_ref": "⑩ 看进度",
     "columns": 2,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/hires-icons-r2/icon-clean-64b110e28ee97a9a2746.png",
      "_library/fix-round-2/icon-clean-2a8efcedc56db75fbba3.png",
      "_library/hires-icons/icon-clean-0432a3e02a060c22b01c.png",
      "_library/icons/日历时钟.png",
      "_library/hires-icons/打勾清单.png",
      "_library/icons/沙漏.png"
     ]
    },
    {
     "type": "notice",
     "text_ref": "什么时候都办不了",
     "align": "left"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-05。现有原图只有 v2 的⑬⑭，两张整宽卡左文右插画、标题在卡顶；其余⑩⑪⑫⑮及末尾说明缺原图，沿这两张卡构图补齐，待样张。 横版为新构图：按同页 how-05 卡片组两列自适应，上下顺序按定稿。 qa04 修正：横竖⑩至⑮均使用显式同序图标；⑩以显示器替代灰底装饰叶；⑬日历时钟、⑮沙漏。原能做/前提/限制文字本就由正文输出，移除core不消费的copy_labels字段，不删字。",
   "reference_screen": "how-05"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "看进度、让电脑自己盯着",
     "align": "center",
     "size": "large"
    },
    {
     "type": "content_card",
     "text_ref": "⑩ 看进度",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/hires-icons-r2/icon-clean-64b110e28ee97a9a2746.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑪ 开锁",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-2a8efcedc56db75fbba3.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑫ 出事先看",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/hires-icons/icon-clean-0432a3e02a060c22b01c.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑬ 按点自动跑",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/日历时钟.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑭ 盯一件事",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/hires-icons/打勾清单.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑮ 等验证码",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/沙漏.png"
     ]
    },
    {
     "type": "notice",
     "text_ref": "什么时候都办不了",
     "align": "left"
    }
   ],
   "notes": "现有原图只有 v2 的⑬⑭，两张整宽卡左文右插画、标题在卡顶；其余⑩⑪⑫⑮及末尾说明缺原图，沿这两张卡构图补齐，待样张。 qa04 修正：横竖⑩至⑮均使用显式同序图标；⑩以显示器替代灰底装饰叶；⑬日历时钟、⑮沙漏。原能做/前提/限制文字本就由正文输出，移除core不消费的copy_labels字段，不删字。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/04-锁-clean.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "锁",
   "source_phrase": "⑪ 开锁、上锁 〔授权与状态〕\n能做：手机上输验证器的6位动态码，打开个人资料或无限制授权；也能一键锁资料、锁Windows。\n限制：锁Windows不影响授权计时；它不能替我开机或重启。",
   "sha256": "e9be58c66ad552ea1aa18cf5f0796168edeb3bb0813b4e6b66a7ce6b1e6ca808",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h"
   ],
   "asset": "_library/hires-icons/icon-clean-0432a3e02a060c22b01c.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "工具箱",
   "source_phrase": "⑫ 出事先看 〔救急先看〕\n能做：电脑出事、接口都打不开时，手机照样能读最短的急救步骤。\n限制：它告诉人怎么做，不会替人修。",
   "sha256": "6a04a76ba647760bd360d417fa53d0df61ccbb296b9d1cfc947d54ee5a080b57",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h"
   ],
   "asset": "_library/icons/日历时钟.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "日历时钟",
   "source_phrase": "⑬ 按点自动跑 计划任务\n能做：备份、照片视频上云、串流体检这些按时间自己跑，不用我盯着。\n限制：做没做完以回执为准，在驾驶舱看。",
   "sha256": "a604980c998270412615e6b84661adaba773022a7ae8167c4bb69153981a259e",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 5,
   "orientations": [
    "h"
   ],
   "asset": "_library/hires-icons/打勾清单.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "打勾清单",
   "source_phrase": "⑭ 盯一件事 Codex 一次性任务监测\n能做：让电脑盯一个条件（比如云端视频处理完），到了就给原来那个任务排一条提醒，让AI接着收尾。\n限制：原任务要开着、AI停下等着；关了应用不保证叫得醒。",
   "sha256": "d8caa3a377838d7bb36bf12ab3d81365013fb4d3908627fe49c96e40b92a27b7",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 6,
   "orientations": [
    "h"
   ],
   "asset": "_library/icons/沙漏.png",
   "fallback": false,
   "semantic_status": "AI补充：复用同类主体，不承诺源句全部组合/动作细节一致",
   "key": "沙漏",
   "source_phrase": "⑮ 等验证码\n能做：AI 替我登录网站时，不用我守着手机报验证码。短信验证码：AI 点完“发送验证码”，经无线 ADB 手机桥读取手机短信通知，默认等 30 秒、最多 2 分钟，读出的码只交回原来的登录流程。邮箱验证码：经我的 Google 连接读 Gmail 最近 10 分钟的验证码邮件。\n前提：短信要手机桥已连接现用手机；邮件要个人资料在解锁期。\n限制：只在用时跑一会儿，不常驻、不留记录；同一网站同时发了好几次码可能取错，AI 要对着这次的页面核。",
   "sha256": "832f14c995b046898ae2ca304e804dc44efa3a83e3a7d8c056bc73a910ad0678",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 7,
   "orientations": [
    "v"
   ],
   "asset": "_library/hires-icons/打勾清单.png",
   "fallback": false,
   "key": "打勾清单",
   "source_phrase": "⑭盯一件事Codex一次性任务监测\n能做：让电脑盯一个条件（比如云端视频处理完），到了就给原来那个任务排一条提醒，让AI接着收尾。\n限制：原任务要开着、AI停下等着；关了应用不保证叫得醒。",
   "sha256": "d8caa3a377838d7bb36bf12ab3d81365013fb4d3908627fe49c96e40b92a27b7",
   "status": "ready"
  },
  {
   "role": "illustration",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/illustrations/系统群岛.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "系统群岛",
   "source_phrase": "左边竖条小地图只画：网站：驾驶舱、授权与状态、手机、密码中心、电脑配置与恢复、GPT。",
   "sha256": "59b0cc1de1d9fc0845a241678ec529fd86b092e4372a1f8b7c482b9204b2f61b",
   "status": "ready",
   "original_elements": [
    "竖条小地图只放网页框、手机、保险柜、电脑配置恢复相关物件和GPT场景物件；名字和关系线由网页程序另放"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-7fb7f26c7d199236a14e.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-7fb7f26c7d199236a14e",
   "title_text": "看进度、让电脑自己盯着",
   "sha256": "66ef61031ad0322bf85e1a6a7f10bfa1cb9b2cec6473fb06df842579c04aa326",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 看进度、让电脑自己盯着

**⑩ 看进度**　〔驾驶舱〕
能做：手机打开网页，先看要我做的事，再看 AI 正在干的活和我得知道的事，下面是电脑、自动任务、备份这些状态，每块写着几点读的。配对过的设备上，卡片能点“复制给 AI”“知道了”“晚点提醒”。
限制：驾驶舱不派活，也不收答复，要 AI 办就复制到对话里；别人打开只看到公开版。

**⑪ 开锁、上锁**　〔授权与状态〕
能做：手机上输验证器的 6 位动态码，打开个人资料或无限制授权；也能一键锁资料、锁 Windows。
限制：锁 Windows 不影响授权计时；它不能替我开机或重启。

**⑫ 出事先看**　〔救急先看〕
能做：电脑出事、接口都打不开时，手机照样能读最短的急救步骤。
限制：它告诉人怎么做，不会替人修。

**⑬ 按点自动跑**　计划任务
能做：备份、照片视频上云、串流体检这些按时间自己跑，不用我盯着。
限制：做没做完以回执为准，在驾驶舱看。

**⑭ 盯一件事**　Codex 一次性任务监测
能做：让电脑盯一个条件（比如云端视频处理完），到了就给原来那个任务排一条提醒，让 AI 接着收尾。
限制：原任务要开着、AI 停下等着；关了应用不保证叫得醒。

**⑮ 等验证码**
能做：不用我守着手机报验证码。我跟 AI 要码时，同时等手机短信（回看 5 分钟）和 Gmail（最近 10 分钟），哪个先到用哪个；AI 替我走网站登录时只取短信码（默认回看 60 秒、等 30 秒）。读出的码只交回原来的流程。
前提：短信要手机桥已连接现用手机，合并取码时手机没连就只查邮箱；邮件要个人资料在解锁期。
限制：只在用时跑一会儿，不常驻、不留记录；同一网站同时发了好几次码可能取错，AI 要对着这次的页面核。

**什么时候都办不了**：主机关机、睡着或断网时，靠它的这些都停了。先用 ToDesk、网易 UU 或小米智能插座把电脑开起来、连上网，再回来做。

::screen{#how-18 section="case-away"}

```typeset
{
 "screen": {
  "id": "how-18",
  "section": "case-away",
  "title": "例三：人不在电脑前（四）",
  "scene": "横版：标题；第一张满宽卡片放⑯，右边一个铃铛小图标；下面两张等宽卡片放⑰和⑱，各带一个小图标；最下面一条浅灰底的满宽横条放“这屏的依据”。卡片每行开头是小标签（能做、前提、会找我、不会找我、不叫我、限制），格式同前几屏。",
  "portrait": "竖版：标题；三张卡一行一张、满宽；横条满宽放最后。",
  "links": [
   {
    "text": "驾驶舱",
    "href": "/cockpit/"
   },
   {
    "text": "手机直取",
    "href": "/skills/phone-direct/"
   },
   {
    "text": "微信聊天读取",
    "href": "/projects/wechatdirect/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "how-case-away",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "手机和电脑怎么联动",
     "align": "center",
     "size": "large"
    },
    {
     "type": "content_card",
     "text_ref": "⑯ 电脑和 AI 来找我",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/铃铛.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑰ AI 从手机拿东西",
     "columns": 2,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/手机电脑连接.png",
      "_library/icons/微信标志.png"
     ]
    },
    {
     "type": "notice",
     "text_ref": "这屏的依据",
     "align": "left"
    }
   ],
   "notes": "新构图，待样张；图标来自现有图库，和 how-15 同一种卡内小图标。",
   "reference_screen": "how-15"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "手机和电脑怎么联动",
     "align": "center",
     "size": "large"
    },
    {
     "type": "content_card",
     "text_ref": "⑯ 电脑和 AI 来找我",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/铃铛.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑰ AI 从手机拿东西",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/手机电脑连接.png"
     ]
    },
    {
     "type": "content_card",
     "text_ref": "⑱ 微信谁发",
     "columns": 1,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "right_inside",
     "icons": [
      "_library/icons/微信标志.png"
     ]
    },
    {
     "type": "notice",
     "text_ref": "这屏的依据",
     "align": "left"
    }
   ],
   "notes": "新构图，待样张；竖版一张卡一行。",
   "reference_screen": "how-15"
  }
 },
 "images": [
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-18-title-01.png",
   "source_image": "E:\\Cache\\wly-site-build\\refresh-runs\\update-20261106\\round2-prep\\how-18-title-v1.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-15f554ec7609e77526e5",
   "title_text": "手机和电脑怎么联动",
   "sha256": "c75f0eca20807d86081e98e6ba01263d37c751fb83f85f88c8e69d39545e4ee1",
   "status": "ready",
   "source_box": [
    0,
    354,
    1536,
    671
   ],
   "g4_target_reference_available": false
  }
 ]
}
```

# 手机和电脑怎么联动

**⑯ 电脑和 AI 来找我**　〔驾驶舱〕
能做：每次发一封 QQ 邮件，以邮件为准；手机连着时再补一条通知。人在电脑前先等 10 分钟，离开就放行，急事立刻发；每天最多 60 次，急事不占。手机快没电只在电脑弹窗和水冷屏上提醒，不走邮件。
会找我：新出现要我做或选的事；AI 等我回话；AI 判断我该知道的；AI 对话停了；自动任务到点没开工或一直没结论；线上驾驶舱打不开；有人认真看了网站；我说过“做完叫我”的。几分钟内要我动手的（扫码、手机确认、解锁）和很大的问题算急事。
不会找我：普通 AI 长活做完默认不响；已看、已交给 AI、推迟还没到的不发；同一件事 24 小时内不重发。
前提：通知程序开着；资料锁着时邮件排队，解锁后补发。电脑断电断网时，Google 云端每 10 分钟查一次，失联 20 分钟往 QQ 邮箱发一封，恢复再一封；通知程序停跑、信发不出时也由它报一声，不带事项内容。
限制：记录里的“已发”不等于我看到了，也说明不了手机弹没弹。

**⑰ AI 从手机拿东西**　〔手机直取〕
能做：要用时 AI 直接取手机上的文件、短信、当前通知、截图；我开口也能把电脑文件放到手机下载目录。要验证码见⑮。
前提：手机配过对。在电脑旁走局域网或蓝牙；人在外面走 Tailscale，用手机流量。取私人内容要资料在解锁期。
限制：这和每半小时收一次手机文件是两件事：定时收取只走局域网或 USB，人在外面时文件先留在手机上，回家再收。连不上工具先自己重连，还不行才按实际原因找我；手机重启后要先回家连上 Wi-Fi。

**⑱ 微信谁发**　〔微信聊天读取〕
能做：AI 在我授权的范围内替我发给别人，分条发，发完接着等回复；也能盯指定的聊天，有回复就叫醒 AI 出稿，稿子写在对话里。
前提：说清用哪个号、发给谁，动作和内容都有我的授权；有新消息不等于同意发。
不叫我：盯聊天、出稿只叫醒 AI，不叫我；程序不会用微信给我发通知。只有微信掉线要我重新登录时才叫我一次，走⑯那条路。
限制：分条发和等回复是 11 月 5–6 日新加的，只记过一次发给文件传输助手的实测；在真实联系人上的效果还没核实。

**这屏的依据**：做法按 2026 年 11 月 6 日的说明和现成记录核对；这一天没有发信、操作手机或微信做实测。

::screen{#how-03 section="bases"}

```typeset
{
 "screen": {
  "id": "how-03",
  "section": "bases",
  "title": "两个底座怎么配合",
  "scene": "横版：标题和一行说明在上面；中间三张等宽的大卡片并排（每张左上一个水彩图标：规则基座一本绿皮书、电脑配置与恢复一台机箱带一块外接固态、GitHub 项目总索引一个带 GitHub 标志的卡片盒），卡片之间画三条细线箭头表示它们互相给的东西（规则基座 → 总索引：实线“当前生效的规则”；总索引 → 规则基座：点线“仓库准入事实”；电脑配置与恢复 → 外接 H 盘的小图标：实线），线上一颗淡绿光点；卡片下面一条横向的浅绿底说明条放“不算底座的”那一句，最下面一行放〔约法 L30〕那一句。",
  "portrait": "竖版：标题；说明；三张卡片上下排、满宽，卡片之间的箭头改成竖着连；说明条；最后一行。",
  "links": [
   {
    "text": "AI 规则与技能基座",
    "href": "/projects/agents/"
   },
   {
    "text": "电脑配置与恢复",
    "href": "/projects/pcconfig/"
   },
   {
    "text": "GitHub 项目总索引",
    "href": "/projects/github-local-index/"
   },
   {
    "text": "密码中心",
    "href": "/projects/password-center/"
   },
   {
    "text": "约法 L30",
    "href": "/rules/charter/#L30"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "两个底座怎么配合",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "整套系统最底下"
    },
    {
     "type": "content_card",
     "text_ref": "AI 规则与技能基座",
     "columns": 3,
     "columns_v": 1,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": "auto"
    },
    {
     "type": "notice",
     "text_ref": "不算底座的"
    },
    {
     "type": "prose",
     "text_ref": "一样东西只存一处"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-05。竖版现有图在标题介绍后两列高卡：卡名和路径、卡内大插画、管/给/拿正文。只见前两个底座，第三个及末尾提示缺分张，按同样卡样补齐，待样张；第三卡在下一排靠左，文字和路径不缩。",
   "reference_screen": "how-05"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "两个底座怎么配合",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "整套系统最底下"
    },
    {
     "type": "content_card",
     "text_ref": "AI 规则与技能基座",
     "columns": 2,
     "columns_v": 2,
     "align": "left",
     "connector": "none",
     "illustration": "top_inside",
     "icons": "auto",
     "last_full_width": true
    },
    {
     "type": "notice",
     "text_ref": "不算底座的"
    },
    {
     "type": "prose",
     "text_ref": "一样东西只存一处"
    }
   ],
   "notes": "竖版现有图在标题介绍后两列高卡：卡名和路径、卡内大插画、管/给/拿正文。只见前两个底座，第三个及末尾提示缺分张，按同样卡样补齐，待样张；第三卡在下一排靠左，文字和路径不缩。\n2026-10-04 空白专查追加：已登记spec-locks；仅用现役字段重排本屏，定稿原字和原图不改。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/round3/clean-assets/png/06-绿封面册-clean.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "绿封面册",
   "source_phrase": "规则基座一本绿皮书",
   "sha256": "8e233e6fb5a4417bc0c8a7ae48b29de9b2cb1b793e3767a7c195b834e9e632f2",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/文件齿轮.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "文件齿轮",
   "source_phrase": "电脑配置与恢复一台机箱带一块外接固态",
   "sha256": "59705876c0c4dd805e6f4b02660eedad339740924895bba94a1681ce822f725f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/icons/GitHub标志.png",
   "fallback": false,
   "semantic_status": "scene_explicit_primary_object",
   "key": "GitHub标志",
   "source_phrase": "GitHub 项目总索引一个带 GitHub 标志的卡片盒",
   "sha256": "d2e4c70ecb430e719cbb90667b9cc0920c668ab503ec15b96d2e4be0acc9154f",
   "status": "ready"
  },
  {
   "role": "icon",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "实线",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "how/how-03-title-02.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pipe\\shortjob\\v2\\state\\b2-surgery\\b2-how-03-v.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-14c7b174c35b0c108acf",
   "title_text": "两个底座怎么配合",
   "sha256": "fb77e7b6a5372642fc8cb05f85a0579547e09950d660ed2c906906da30d50818",
   "status": "ready",
   "source_box": [
    7,
    83,
    939,
    299
   ],
   "g4_target_reference_available": true
  }
 ]
}
```

# 两个底座怎么配合

整套系统最底下是两个仓库，各管一类只存一份的事实；每个项目自己的业务，归项目自己管。

**〔AI 规则与技能基座〕**　E:\.agents
管 AI 怎么做事：规则、授权、技能、我的决定原话。进项目前核对仓库、删库和改公开前的把关，也在它的技能里。
给：每个 AI 开对话就带上的那一版约法和导航、按需读的专题、技能目录（文件）。
拿：密码中心的资料锁和授权状态（状态）；本机仓库在哪，读电脑配置与恢复的登记（状态）。

**〔电脑配置与恢复〕**　E:\PCConfig
管这台电脑：路径、端口、自动任务、备份和恢复；本机每个仓库在哪、哪些项目上网站、公开仓库配哪个私人配套库，也登记在这里。
给：各项目的路径、任务登记和显卡排队（状态）；把各项目写进 G 盘的备份同步到外接 H 盘（文件）；驾驶舱的数据和网站项目名单（状态）。电脑远程控制也住在这里。

仓库公开还是私有、有哪些分支、同步没有，AI 动手时在仓库里当场查，不另存一份。原来的第三个底座〔GitHub 项目总索引〕10 月 31 日冻结，有用的部分已并进上面两处。

**不算底座的**：〔密码中心〕管账号密码和本人验证，两个底座都用它，但它是一个项目，不是第三个底座。

一样东西只存一处，别处要用就去原处读，不抄副本（〔约法 L30〕）。

::screen{#how-06 section="projects"}

```typeset
{
 "screen": {
  "id": "how-06",
  "section": "projects",
  "title": "每个项目从谁拿、给谁（一）",
  "scene": "横版：标题下面按区域分块，每块一个毛笔小标题（区域名，旁边一小枝水彩叶子），下面是这块的项目卡片：白底细绿边圆角卡，左上角一个和全景图同款的小水彩图标，卡片标题是项目名（绿色、可点），下面是“拿：…… 给：……”两段，“拿”“给”两个字加粗；“拿”前画一个指向卡片的小箭头，“给”前画一个指出卡片的小箭头。同一块的卡片等宽等高、每行三张；一行不满三张时居中排。卡片之间不留大块空白。",
  "portrait": "竖版：标题；区域小标题；卡片一行一张、满宽，上下排。",
  "links": [
   {
    "text": "密码中心",
    "href": "/projects/password-center/"
   },
   {
    "text": "本地加密库",
    "href": "/projects/vault-tool/"
   },
   {
    "text": "个人理解库",
    "href": "/projects/daily-preferences/"
   },
   {
    "text": "个人表达",
    "href": "/projects/personal-expression/"
   },
   {
    "text": "个人健康",
    "href": "/projects/personal-health/"
   },
   {
    "text": "学习方法",
    "href": "/projects/learning/"
   },
   {
    "text": "照片视频录音管理",
    "href": "/projects/personal-media/"
   },
   {
    "text": "个人材料查找",
    "href": "/projects/personal-materials/"
   },
   {
    "text": "微信聊天读取",
    "href": "/projects/wechatdirect/"
   },
   {
    "text": "约法",
    "href": "/rules/charter/"
   },
   {
    "text": "个人财务",
    "href": "/projects/personal-finance/"
   },
   {
    "text": "手机采集",
    "href": "/projects/phone-collector/"
   }
  ],
  "anchors": [
   {
    "id": "g-safety",
    "text": "安全"
   },
   {
    "id": "g-know-me",
    "text": "了解我"
   },
   {
    "id": "g-my-data",
    "text": "我的资料"
   }
  ],
  "live": [],
  "screenshots": [],
  "chain": "how-projects",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（一）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "括号里是传的东西"
    },
    {
     "type": "section_heading",
     "text_ref": "安全",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "密码中心",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/保险箱.png",
      "_library/hires-icons/icon-clean-ea93827b93a1f34e4c58.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "了解我",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "个人理解库",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/人物.png",
      "_library/fix-round-2/icon-clean-ee27e64c97037ad87bcf.png",
      "_library/fix-round-2/icon-clean-abb681c78df7ffa17f9a.png",
      "_library/fix-round-2/icon-clean-38a3e62e6a9c7275cc49.png",
      "_library/icons/信封硬币箱.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "我的资料",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "照片视频录音管理",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-587ab2de075ca5525b26.png",
      "_library/fix-round-2/icon-clean-42402ae3529ca5be6e19.png",
      "_library/icons/微信标志.png",
      "_library/icons/手机.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-07。目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 本方向为参照同页目录卡的新构图。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。\n2026-10-04 空白专查追加：已登记spec-locks；仅用现役字段重排本屏，定稿原字和原图不改。",
   "reference_screen": "how-07"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（一）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "prose",
     "text_ref": "括号里是传的东西"
    },
    {
     "type": "section_heading",
     "text_ref": "安全",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "密码中心",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/保险箱.png",
      "_library/hires-icons/icon-clean-ea93827b93a1f34e4c58.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "了解我",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "个人理解库",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/人物.png",
      "_library/fix-round-2/icon-clean-ee27e64c97037ad87bcf.png",
      "_library/fix-round-2/icon-clean-abb681c78df7ffa17f9a.png",
      "_library/fix-round-2/icon-clean-38a3e62e6a9c7275cc49.png",
      "_library/icons/信封硬币箱.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "我的资料",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "照片视频录音管理",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/fix-round-2/icon-clean-587ab2de075ca5525b26.png",
      "_library/fix-round-2/icon-clean-42402ae3529ca5be6e19.png",
      "_library/icons/微信标志.png",
      "_library/icons/手机.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-07。目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 本方向为参照同页目录卡的新构图。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。",
   "reference_screen": "how-07"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-dfb92a2f678c6afee07f.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-dfb92a2f678c6afee07f",
   "title_text": "每个项目从谁拿、给谁（一）",
   "sha256": "f3fe80098e939895d5adf9a0b204438977e3b0df834dda85c7c1ce958eae8dc2",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-afb63a620bdcff15d8cd.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-afb63a620bdcff15d8cd",
   "title_text": "安全",
   "sha256": "132d5a3e147d329d242aebbf0ac7736f67ad2e1369e8ac8f72ec18e68bf8cfd8",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-db51d7e018da7f7580f1.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-db51d7e018da7f7580f1",
   "title_text": "了解我",
   "sha256": "add163cc4478ba0b4d8665f4c6b980319bcfcaa4441746b8186691e922ce1e10",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-c3f46556ef6b7d3b6d5a.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-c3f46556ef6b7d3b6d5a",
   "title_text": "我的资料",
   "sha256": "a3e74173285f98555707d296a4e57eba58c3796907156fdf4076df084301b711",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 每个项目从谁拿、给谁（一）

括号里是传的东西是哪一种。点项目名进它的页面。

## 安全

**〔密码中心〕**　拿：我的本人验证结果（状态）；电脑使用与性能记录的剪贴板历史，只读（文字）。给：所有 AI 和电脑远程控制，资料锁没锁、无限制授权开没开（状态）；登记过的 AI 工具的运行凭据（文件）；加密恢复集，由电脑配置与恢复复制到 G、H 盘（文件）。

**〔本地加密库〕**　拿：我选中的文件。给：私人云端一个回读核对过的加密包（文件）；AI 只拿到状态、数量和指纹（状态）。和密码中心不互通。

## 了解我

**〔个人理解库〕**　拿：照片视频录音管理整理出的事实、中文语音转写的转写、本地文字识别读出的字、个人健康的新认识（文字）。给：学习方法、工作支持与交付、文书和材料制作、个人健康，和眼前问题有关的背景和偏好（文字）。

**〔个人表达〕**（10 月 31 日已存档）　原来从微信聊天读取拿表达样本、从个人理解库拿意思和语境，交给正在干活的 AI。现在 AI 跟我说话的规矩写在〔约法〕里，我的说话习惯记在〔个人理解库〕里；“替我拟消息”照常在用。

**〔个人健康〕**　拿：穿戴设备经手机、Google Health 的数据，用时才读（状态）；个人理解库的背景（文字）。给：AI，结合我情况的回答和数据有多新（文字）；个人理解库，作息和有依据的新认识（文字）。

**〔学习方法〕**　拿：我的学习要求、个人理解库的背景（文字）；本地模型排队（状态）。给：讲义、练习和学到哪了（文件）。

**〔个人财务〕**　拿：支付宝、微信支付、银行账单和电商、外卖、出行记录（文件）；AI 算不出来时问我的几项数（文字）。给：AI，一份带日期和出处的财务现状（文字）。我开口才更新；网页只讲做法。

## 我的资料

**〔照片视频录音管理〕**　拿：手机和电脑上的照片、视频、录音（文件）；转写和认出的字（文字）。给：中文语音转写选中的录音、本地文字识别选中的图（文件）；个人材料查找留下的文档登记（文件）；个人理解库可复用的事实（文字）；G、H 盘和 Google 核对过的副本（文件）。

**〔个人材料查找〕**　拿：照片视频录音管理交来的文档登记（文件）。给：AI 和文书和材料制作，原件在哪、第几页（文字）；本地文字识别没有文字层的 PDF（文件），读回的字对回页码。只登记位置，不复制原件。

**〔微信聊天读取〕**　拿：电脑上主号、副号的微信数据库，只读。给：中文语音转写，语音转成的 WAV（文件）；个人理解库，点名那一段的消息和按会话更新时读的新消息（文字）。“替我拟消息”现在是单独的技能，参考的口吻取自个人理解库整理好的那份。

**〔手机采集〕**　拿：手机系统记下的应用使用、装机清单和定位（状态）。给：电脑在家时每半小时经无线调试收走的文件（文件）；AI 刷新手机来源时，个人理解库再导入（文件）。采集本身不往外网传，定时收取只走局域网或 USB；电脑连手机时另有短时的蓝牙调试转发。网页只讲做法。

::screen{#how-07 section="projects"}

```typeset
{
 "screen": {
  "id": "how-07",
  "section": "projects",
  "title": "每个项目从谁拿、给谁（二）",
  "scene": "横版：标题下面按区域分块，每块一个毛笔小标题（区域名，旁边一小枝水彩叶子），下面是这块的项目卡片：白底细绿边圆角卡，左上角一个和全景图同款的小水彩图标，卡片标题是项目名（绿色、可点），下面是“拿：…… 给：……”两段，“拿”“给”两个字加粗；“拿”前画一个指向卡片的小箭头，“给”前画一个指出卡片的小箭头。同一块的卡片等宽等高、每行三张；一行不满三张时居中排。卡片之间不留大块空白。",
  "portrait": "竖版：标题；区域小标题；卡片一行一张、满宽，上下排。",
  "links": [
   {
    "text": "中文语音转写",
    "href": "/projects/chinese-asr/"
   },
   {
    "text": "本地文字识别",
    "href": "/projects/localocr/"
   },
   {
    "text": "本地视频制作",
    "href": "/projects/video-scaffold/"
   },
   {
    "text": "文书和材料制作",
    "href": "/projects/personal-formal-documents/"
   },
   {
    "text": "工作支持与交付",
    "href": "/projects/work-delivery-copilot/"
   },
   {
    "text": "Typora 薄荷主题",
    "href": "/projects/typora-theme-pack/"
   },
   {
    "text": "AI 备份",
    "href": "/projects/codex-memory/"
   },
   {
    "text": "开发配置备份",
    "href": "/projects/devconfig-backup/"
   },
   {
    "text": "Steam 外观备份",
    "href": "/projects/steam-millennium-config-backup/"
   }
  ],
  "anchors": [
   {
    "id": "g-see-hear",
    "text": "看和听"
   },
   {
    "id": "g-make",
    "text": "做成品"
   },
   {
    "id": "g-backup",
    "text": "备份"
   }
  ],
  "live": [],
  "screenshots": [],
  "chain": "how-projects",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（二）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "section_heading",
     "text_ref": "看和听",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "中文语音转写",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/麦克风.png",
      "_library/icons/放大镜.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "做成品",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "本地视频制作",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/剪刀.png",
      "_library/hires-icons-r2/icon-clean-d62f5aaf71fae96c015f.png",
      "_library/icons/公文包清单.png",
      "_library/fix-round-2/icon-clean-73f4eb97ce030aeedfb6.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "备份",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "AI 备份",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/数据库循环.png",
      "_library/icons/文件齿轮.png",
      "_library/icons/齿轮.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-07。目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 本方向为参照同页目录卡的新构图。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。\n2026-10-04 空白专查追加：已登记spec-locks；仅用现役字段重排本屏，定稿原字和原图不改。",
   "reference_screen": "how-07"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（二）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "section_heading",
     "text_ref": "看和听",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "中文语音转写",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/麦克风.png",
      "_library/icons/放大镜.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "做成品",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "本地视频制作",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/剪刀.png",
      "_library/hires-icons-r2/icon-clean-d62f5aaf71fae96c015f.png",
      "_library/icons/公文包清单.png",
      "_library/fix-round-2/icon-clean-73f4eb97ce030aeedfb6.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "备份",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "AI 备份",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/数据库循环.png",
      "_library/icons/文件齿轮.png",
      "_library/icons/齿轮.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    }
   ],
   "notes": "目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-60062d6b8d061c7ce2be.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-60062d6b8d061c7ce2be",
   "title_text": "每个项目从谁拿、给谁（二）",
   "sha256": "c93f14029799e9f92344ad5eac86567ffd71f76b3546bdd69d1c1773d41c55c2",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-cde16273e61cf5631eb4.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-cde16273e61cf5631eb4",
   "title_text": "看和听",
   "sha256": "98c147763abd0714f0172c51e4e99361eecf395621a73930e10f6c80258f7d6f",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-fbd8c3a22d9e0f71ed4a.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-fbd8c3a22d9e0f71ed4a",
   "title_text": "做成品",
   "sha256": "241634c7833f42b8a2d1b49dc00c2c60d371fd0daf6cf0b2e2840c1efde2c4b7",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 4,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-70e372abbae5f619b7e4.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-70e372abbae5f619b7e4",
   "title_text": "备份",
   "sha256": "111ef0de1af959568b49e14876c64621e275ef649c40effcadead0faf7619359",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 每个项目从谁拿、给谁（二）

## 看和听

**〔中文语音转写〕**　拿：微信语音、选中的录音、视频的配音（文件）；显卡排队（状态）。给：照片视频录音管理、个人理解库，正文、疑点和逐句时间（文字）；本地视频制作，每个字的起止时间（文字）。

**〔本地文字识别〕**　拿：照片视频录音管理、个人材料查找选中的图片和扫描件（文件）；显卡排队（状态）。给：调用的一方，字、位置、每页结果和质量（文字）。

## 做成品

**〔本地视频制作〕**　拿：定好的旁白、素材和画面（文字、文件）；Fish Audio 的配音和时间戳（文件）；显卡排队（状态）。给：我，4K 成片、封面、章节、字幕和交付清单（文件）；缺时间戳时把配音交中文语音转写对齐（文件）。不自动上传。

**〔文书和材料制作〕**　拿：个人材料查找给的原件位置、个人理解库的基本情况（文字）。给：我，能核对、能签的 Word 和 PDF，每页转成图核过（文件）。

**〔工作支持与交付〕**　拿：我的工作请求、个人理解库的语境、Office 文档里的字（文字）。给：我，演示、表格、Word 等交付文件，前后事实一致（文件）。

**〔Typora 薄荷主题〕**　拿：Markdown 文稿。给：Typora 两个主题和三种 PDF 样式（文件）；Typora 的设置交开发配置备份（文件）。

## 备份

**〔AI 备份〕**　拿：Codex 的对话、附件和状态库（文件）。给：G 盘核对过的恢复点；电脑配置与恢复复制到 H 后，它再核一遍才算数（文件）；驾驶舱回执（状态）。

**〔开发配置备份〕**　拿：各开发工具的设置、微信原始文件（文件）。给：G 盘和私人 Google 云端硬盘，配置包和微信热备；电脑配置与恢复再复制到 H（文件）；驾驶舱回执（状态）。

**〔Steam 外观备份〕**　拿：Steam 的皮肤、设置和插件主题清单（文件）。给：G 盘快照，再复制到 H（文件）；GitHub 不含运行记录的配置（文件）；驾驶舱状态。

::screen{#how-08 section="projects"}

```typeset
{
 "screen": {
  "id": "how-08",
  "section": "projects",
  "title": "每个项目从谁拿、给谁（三）",
  "scene": "横版：标题下面按区域分块，每块一个毛笔小标题（区域名，旁边一小枝水彩叶子），下面是这块的项目卡片：白底细绿边圆角卡，左上角一个和全景图同款的小水彩图标，卡片标题是项目名（绿色、可点），下面是“拿：…… 给：……”两段，“拿”“给”两个字加粗；“拿”前画一个指向卡片的小箭头，“给”前画一个指出卡片的小箭头。同一块的卡片等宽等高、每行三张；一行不满三张时居中排。卡片之间不留大块空白。",
  "portrait": "竖版：标题；区域小标题；卡片一行一张、满宽，上下排。",
  "links": [
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   },
   {
    "text": "远程电脑串流",
    "href": "/projects/sunshine-remote-streaming/"
   },
   {
    "text": "代理上网修复",
    "href": "/projects/proxyclean/"
   },
   {
    "text": "双屏信息中心",
    "href": "/projects/pc-panel-hub/"
   },
   {
    "text": "电脑使用与性能记录",
    "href": "/projects/timeaudit/"
   },
   {
    "text": "内存盘守护",
    "href": "/projects/ramdisk-guardian/"
   },
   {
    "text": "屏保与壁纸",
    "href": "/projects/emerald-veil/"
   },
   {
    "text": "AI 工具配置管理",
    "href": "/projects/ai-cli-profile-manager/"
   },
   {
    "text": "两个底座",
    "href": "/how/#bases"
   }
  ],
  "anchors": [
   {
    "id": "g-remote",
    "text": "远程"
   },
   {
    "id": "g-pc-daily",
    "text": "电脑日常"
   }
  ],
  "live": [],
  "screenshots": [],
  "chain": "how-projects",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（三）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "section_heading",
     "text_ref": "远程",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "电脑远程控制",
     "columns": 2,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/手机电脑连接.png",
      "_library/hires-icons-r2/icon-clean-64b110e28ee97a9a2746.png",
      "_library/hires-icons-r2/icon-clean-52188346609616ef9b0b.png",
      "_library/illustrations/main-proxyclean.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "电脑日常",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "双屏信息中心",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/双模型窗口.png",
      "_library/icons/趋势图.png",
      "_library/hires-icons/数据库.png",
      "_library/icons/月亮.png",
      "_library/hires-icons/代码窗口.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "prose",
     "text_ref": "两个底座见上面"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-07。目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 本方向为参照同页目录卡的新构图。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。",
   "reference_screen": "how-07"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "每个项目从谁拿、给谁（三）",
     "align": "center",
     "size": "large"
    },
    {
     "type": "section_heading",
     "text_ref": "远程",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "电脑远程控制",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/手机电脑连接.png",
      "_library/hires-icons-r2/icon-clean-64b110e28ee97a9a2746.png",
      "_library/hires-icons-r2/icon-clean-52188346609616ef9b0b.png",
      "_library/illustrations/main-proxyclean.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "section_heading",
     "text_ref": "电脑日常",
     "size": "medium",
     "align": "left"
    },
    {
     "type": "directory_tile",
     "text_ref": "双屏信息中心",
     "columns": 3,
     "portrait_columns": 1,
     "illustration": "top_inside",
     "icons": [
      "_library/icons/双模型窗口.png",
      "_library/icons/趋势图.png",
      "_library/hires-icons/数据库.png",
      "_library/icons/月亮.png",
      "_library/hires-icons/代码窗口.png"
     ],
     "connector": "none",
     "copy_labels": [
      "拿",
      "给"
     ]
    },
    {
     "type": "prose",
     "text_ref": "两个底座见上面"
    }
   ],
   "notes": "新构图，待样张；本方向没有原图，参照 how-07。目录按组标题再项目卡的顺序。how-07 原竖版看和听两卡单列为文字卡带角叶、不放大插画；做成品/备份项目卡为卡名、卡内大插画、拿/给正文。现有 how-07 缺个人正式文书/工作支持/Typora/AI备份对应分张，按可见相邻卡补齐，待样张。 本方向为参照同页目录卡的新构图。 qa04 修正：真实card目录路由已恢复；按原项目顺序逐项显式绑定现有库图标，避免本屏只有1个旧槽造成其余空图。AI补充的绑定只取名称对应通用物件；竖版看和听原构图明确无图的组仍保留无图。",
   "reference_screen": "how-07"
  }
 },
 "images": [
  {
   "role": "icon",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/hires-icons/01-绿叶装饰-clean.png",
   "fallback": true,
   "semantic_status": "unresolved_semantics_fallback",
   "key": "绿叶装饰",
   "source_phrase": "",
   "sha256": "ef6f9637d6fc3120502f2c2f3245d50bfb7ad3fda54db56afbca5c4d24d30322",
   "status": "ready"
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-a78d867cc0f93579f392.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-a78d867cc0f93579f392",
   "title_text": "每个项目从谁拿、给谁（三）",
   "sha256": "0c85407b1cd2e6770367a06db25cb1ce9088cd67022defdf31d8c82c910504d6",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 2,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-7ba00927dde9122f9686.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-7ba00927dde9122f9686",
   "title_text": "远程",
   "sha256": "e97758359fe387aef71ac398e9010846b97932a96664fd32b520f237def38474",
   "status": "ready",
   "g4_target_reference_available": false
  },
  {
   "role": "title",
   "slot_ordinal": 3,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-b907be5d419dd5ed6cbe.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-b907be5d419dd5ed6cbe",
   "title_text": "电脑日常",
   "sha256": "1b2439f8c5682eec28499fe6b896b11ecdf6c004f5f3b559b7c250b73d602559",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

# 每个项目从谁拿、给谁（三）

## 远程

**〔电脑远程控制〕**　拿：ChatGPT、Codex、Claude 的工具请求（文字）；当前生效的规则（文件）；资料锁和授权状态（状态）。给：主机或副机上的命令、文件和桌面操作；结果回到发起的 AI（文字）；授权与状态页和驾驶舱（状态）。

**〔远程电脑串流〕**　拿：主机的桌面画面；Tailscale 的连接路径（状态）。给：手机、副机上的 Moonlight，桌面画面；收回鼠标键盘操作（画面）。

**〔代理上网修复〕**　拿：登记的代理软件、代理进程和端口的实际状态（状态）。给：本机，只修失效的残留设置；Claude、Codex，检查结果（状态）。

## 电脑日常

**〔双屏信息中心〕**　拿：游戏帧数据、硬件温度功耗、手机提醒（状态）。给：机箱上两块小屏的仪表和提醒；网站和电脑远程控制，网络延迟、抖动、丢包（状态）。

**〔电脑使用与性能记录〕**　拿：本机采集的性能和系统事件。给：AI，卡顿时的性能历史（文字）；密码中心，只读的剪贴板历史（文字）；双屏信息中心，帧数据（状态）；G、H 盘，数据库备份（文件）。

**〔内存盘守护〕**（已冻结）　原来照看内存盘、把任务状态交给驾驶舱。现在内存盘已经撤掉，缓存和临时文件照常放在电脑的 E 盘上。

**〔屏保与壁纸〕**　拿：Wallpaper Engine 选好的壁纸（文件）；主屏黑幕时的暂停标记（状态）。给：Windows 自带的泡泡屏保，启动和参数。

**〔AI 工具配置管理〕**　拿：显卡排队和运行配置（状态）；密码中心交的运行凭据（文件）。给：Codex 和原版 AI 命令行工具，选好的模型路线和启动配置（文件）；桌面桥指纹和待验收状态（状态）。

两个底座见上面〔两个底座〕。

::screen{#how-16 section="practice"}

```typeset
{
 "screen": {
  "id": "how-16",
  "section": "practice",
  "title": "我的 AI 实践",
  "scene": "横版画面：保留“我的AI实践”标题。上方分两栏，左栏约42%宽放醒目的大数字“3,118.5 亿 Token”（粗体绿色、全屏最大字号），下面说明截止日期与累计显示值依据，列出Codex、Claude分项；右栏约58%宽保留三条工具、国产模型与手机长活的说明、原图标和链接，以及统计范围短注。下方整宽放六个带细浅绿边框的真实截图位，排成3列×2行，同排按各原图比例等高，完整缩放，不裁切、不拉伸；六图下面写截图说明。",
  "portrait": "竖版：标题在上，大数字、截止日期、累计显示值依据和Codex、Claude分项紧跟着，保留三条使用说明、图标、原链接及统计范围短注；六个真实截图位放在下面，排成2列×3行，同排按各原图比例等高，完整缩放，不裁切、不拉伸；截图说明在最下面。",
  "links": [
   {
    "text": "电脑远程控制",
    "href": "/projects/remote-control/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [
   {
    "file": "sources/assets/_references/50192eda1d1dc273fc1993aaef6639a8a7042cf886e83f8523fdbb2cfcbc106d.png",
    "where": "第1个截图位（原图比例1007:1489，完整缩放）",
    "caption": "Codex 614.2亿累计用量记录"
   },
   {
    "file": "sources/assets/_references/98bdf4875b2158711c94e8cb1bf44bd239f8cbc513a761fb697ad485f7dfcdee.jpg",
    "where": "第2个截图位（原图比例1440:878，完整缩放）",
    "caption": "Codex 405.5亿累计用量记录"
   },
   {
    "file": "sources/assets/_references/f3a938c987a565ad553b91c9371c031e2844ad934960f80e7b5600976bb4b8b9.jpg",
    "where": "第3个截图位（原图比例1440:881，完整缩放）",
    "caption": "Codex 520.1亿累计用量记录"
   },
   {
    "file": "sources/assets/_references/4b707df22230fef81ef0a45267e99404b16ddf89e46e3be3895b662427e1ce59.jpg",
    "where": "第4个截图位（原图比例1440:806，完整缩放）",
    "caption": "Codex 408亿累计用量记录"
   },
   {
    "file": "sources/assets/_references/037d3a3b9ab57f8e7aad0ccc3405f3dedf7e91cb3fc3aea1dc0f097df7e9bfc3.jpg",
    "where": "第5个截图位（原图比例1440:896，完整缩放）",
    "caption": "Codex 324.7亿累计用量记录"
   },
   {
    "file": "sources/assets/_references/7caa4ae5a00558aa825416a7fdd8fcfb2f8b6673587484a9799f012dd13f775e.png",
    "where": "第6个截图位（原图比例1445:1060，完整缩放）",
    "caption": "Claude 84.6B累计用量记录"
   }
  ],
  "chain": "",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "我的AI实践",
     "align": "center",
     "size": "large",
     "width": "100%",
     "row": "practice-0"
    },
    {
     "type": "stat_card",
     "text_ref": "3,118.5 亿 Token",
     "columns": 1,
     "columns_v": 1,
     "variant": "lead_value",
     "icons": "none",
     "width": "42%",
     "row": "practice-summary"
    },
    {
     "type": "bullet_list",
     "text_ref": "用过的工具",
     "illustration": "left_inside",
     "icons": "auto",
     "item_images": [
      "_library/fix-round-2/icon-clean-0432a3e02a060c22b01c.png",
      "_library/fix-round-2/icon-clean-484477a360da2bd4680d.png",
      "_library/icons/手机电脑连接.png"
     ],
     "width": "58%",
     "row": "practice-summary"
    },
    {
     "type": "screenshot",
     "text_ref": "截图：",
     "columns": 3,
     "columns_v": 2,
     "caption": "after",
     "width": "100%",
     "row": "practice-shots",
     "row_items": [
      3,
      3
     ],
     "ratios": [
      "1007:1489",
      "1440:878",
      "1440:881",
      "1440:806",
      "1440:896",
      "1445:1060"
     ],
     "equal_row_height": true
    }
   ],
   "aspect": "16:9",
   "notes": "依据清单 source_layout 与定稿 scene/portrait 文字补齐，未查看图片；沿原横竖构图，不加定稿外字。列优先/状态仅圆点/lead_value 数字/截图列数若组件未消费，列为未完成并提请求。agents-08 保留原文箭头链，通过 topology.split_arrows 分段；五站节点图形仍待构图验收。；page-fixer-02 按本轮审页意见调整，文字顺序保留定稿。"
  },
  "v": {
   "blocks": [
    {
     "type": "chapter_title",
     "text_ref": "我的AI实践",
     "align": "center",
     "size": "large"
    },
    {
     "type": "stat_card",
     "text_ref": "3,118.5 亿 Token",
     "columns": 1,
     "columns_v": 1,
     "variant": "lead_value",
     "icons": "none"
    },
    {
     "type": "bullet_list",
     "text_ref": "用过的工具",
     "illustration": "left_inside",
     "icons": "auto",
     "item_images": [
      "_library/fix-round-2/icon-clean-0432a3e02a060c22b01c.png",
      "_library/fix-round-2/icon-clean-484477a360da2bd4680d.png",
      "_library/icons/手机电脑连接.png"
     ]
    },
    {
     "type": "screenshot",
     "text_ref": "截图：",
     "columns": 3,
     "columns_v": 2,
     "caption": "after",
     "ratios": [
      "1007:1489",
      "1440:878",
      "1440:881",
      "1440:806",
      "1440:896",
      "1445:1060"
     ],
     "equal_row_height": true
    }
   ],
   "aspect": "9:16",
   "notes": "依据清单 source_layout 与定稿 scene/portrait 文字补齐，未查看图片；沿原横竖构图，不加定稿外字。列优先/状态仅圆点/lead_value 数字/截图列数若组件未消费，列为未完成并提请求。agents-08 保留原文箭头链，通过 topology.split_arrows 分段；五站节点图形仍待构图验收。"
  }
 },
 "images": [
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h",
    "v"
   ],
   "asset": "_library/titles/title-01d8e64301ad85e00ed4.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\agents\\img\\agents-16-h.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-01d8e64301ad85e00ed4",
   "title_text": "我的 AI 实践",
   "sha256": "2ed9e3a1493e5cf1ec0c711b0db09d5555fdf60492580e933f05cac3281a1aa0",
   "status": "ready",
   "source_box": [
    49,
    91,
    588,
    217
   ],
   "g4_target_reference_available": false
  }
 ]
}
```

# 我的 AI 实践

**3,118.5 亿 Token**　截至2026年10月7日，按Codex与Claude用量页的累计显示值汇总。

Codex：2,272.5亿（5个账号）

Claude：846亿（84.6B）

- **用过的工具**　Codex、Claude Code、Grok Build、Google Antigravity、OpenCode、Cline、Qoder；OpenClaw 刚火的时候就试过。
- **接进来的模型**　Codex 里接了 GLM、DeepSeek、Qwen，让国产模型也做实际的 Agent 任务。
- **手机上也能干长活**　手机上的 ChatGPT 经〔电脑远程控制〕连回家里的电脑，开几个对话一直操作电脑；走的是 ChatGPT 聊天本身，不占 Codex 的额度。

统计范围为Codex与Claude用量页，未另加其他工具或模型的估算。

截图：5份Codex记录与1份Claude记录，按页面显示精度相加。
