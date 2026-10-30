---
{
 "title": "GitHub 个人主页",
 "kind": "github-profile",
 "url": "/github-profile/",
 "tagline": "兴趣为主：我在折腾、也在用的开源小项目。",
 "toc": [
  {
   "id": "banner",
   "label": "横幅"
  },
  {
   "id": "projects",
   "label": "我在折腾的"
  }
 ],
 "page": {
  "schema": "site-b2.page.v1",
  "page": "github-profile",
  "kind": "github-profile",
  "title": "GitHub 个人主页",
  "url": "/github-profile/",
  "tagline": "兴趣为主：我在折腾、也在用的开源小项目。",
  "status": "",
  "public": true,
  "repo_url": "https://github.com/wlyaaaaa/wlyaaaaa",
  "based_on": {
   "facts": [
    "E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pipe\\p2\\facts-home.md 第 3 节",
    "C:\\ExampleWorkspace\\Projects\\wlyaaaaa\\README.md（blob a75e3caf，与远端一致）"
   ],
   "observed_at": "2026-10-01"
  },
  "video_prompt": "",
  "registry": {
   "numbers": [
    {
     "id": "n-asr-recordings",
     "text": "435+ 段",
     "meaning": "8 月 18 日起转成文字的不同录音（至少）；10 月 11 日只读聚合 449 个 objective 文件、按 SHA 去重得 435 段",
     "as_of": "2026-10-11T15:55:09+08:00",
     "source": "ChineseASR objective 输出的 SHA 聚合；chinese-asr 页当前只读计数",
     "screens": [
      "github-profile-03"
     ]
    },
    {
     "id": "n-ocr-runs",
     "text": "现存 11,491 次 · 10,991 份材料",
     "meaning": "现存、已完成且所需输出齐全的识别记录下限；涉及材料按原件source_sha256去重。缺输出的旧记录会退役，因此不是全历史累计，材料数不是页数。",
     "as_of": "2026-10-30T11:07:28+08:00",
     "source": "同轮collect localocr-n-jobs-0/1；2026-10-30T11:07:28+08:00现存完成任务只读聚合，entry=localocr-jobs-summary，pointer=jobs/materials；未运行OCR。",
     "screens": [
      "github-profile-04"
     ]
    },
    {
     "id": "n-timeaudit-seconds",
     "text": "649 万秒",
     "meaning": "每秒一条的硬件记录，6 月 16 日起；只读精确 COUNT 6,494,020 条（10 月 11 日 16:12）",
     "as_of": "2026-10-11T16:12:19+08:00",
     "source": "TimeAudit 本机库 public.fact_system_hardware 只读事务下 SELECT COUNT(*)（db_config.local_dsn）",
     "screens": [
      "github-profile-05"
     ]
    },
    {
     "id": "n-routes",
     "text": "21 条",
     "meaning": "5 种原版工具配云端和本机模型，其中 2 条这台电脑眼下用不上",
     "as_of": "2026-10-11T15:55:09+08:00",
     "source": "ai-cli-profile-manager 当前菜单/路线只读聚合：21 条路线；10 月 11 日 15:55",
     "screens": [
      "github-profile-06"
     ]
    },
    {
     "id": "n-panel-frames",
     "text": "85,063 帧",
     "meaning": "9 月 27 日 21:27–28 日 21:22 连续发给机箱屏，0 次失败；只代表这一段",
     "as_of": "2026-09-28",
     "source": "pc-panel-hub 页第 1 屏；E:\\Cache\\Claude\\Temp\\4bd59299\\b1\\pipe\\p2\\facts-home.md 1.3 第 5 条",
     "screens": [
      "github-profile-07"
     ]
    },
    {
     "id": "n-animations",
     "text": "39 种",
     "meaning": "video-scaffold 的场景动画种类",
     "as_of": "2026-10-11",
     "source": "video-scaffold 页登记 n-animations（10 月 11 日：templates/scene_base.html 动画 case 去重，已推送主线 c4eec88 为 39 种）",
     "screens": [
      "github-profile-08"
     ]
    }
   ]
  },
  "notes": {
   "merged": [
    "置顶六个和 README 精选卡是两层内容，现在恰好一致（facts-home 3.2）；这稿只管 README 里的图和字，置顶列表不用改。"
   ],
   "dropped": [
    "贪吃蛇不生图：照旧由仓库里的 scripts/generate_snake.py 每天北京时间 08:20 从贡献日历生成浅色、深色两张 SVG，放在精选卡片下面，README 那段不动。",
    "开头短视频：GitHub 主页不要视频（派活说明）。"
   ],
   "unsure": [
    "“已删的模型任务工具”已经换过了：它是 llm-backend-toolkit，本人 9 月 27 日 ZS32 定“彻底删掉，从置顶换下来，换哪个 Claude 判断”；同日 20:39–20:42 已把 TimeAudit 加进置顶第 3 位并读回核对（gpt-children\\20260927-203820-github-pins-2\\round-01\\report.md），今天 llm-backend-toolkit 的仓库接口返回 404，确实删了。所以这稿第 3 张卡是 TimeAudit，不再按事实单的候选另换。理由：它是公开仓库（10 月 1 日还在更新），数字最硬（6 月 16 日起每秒一条、540 万秒），补的是“记下电脑每一秒、事后查卡顿”，和另外五个都不重。事实单的候选 devconfig-backup、meshclip-kit、RamdiskGuardian 都公开，但要放进来就得再拿掉一个现有置顶，本人没说过要换别的；若 Claude 想把 devconfig-backup 加进来，最先考虑替下 video-scaffold（偶尔用、只发过 1 期视频），这要本人点头。",
    "GitHub README 里一张图只能有一个链接，做不了网站那种图上多处热点；所以横幅整张去网站、每张卡整张去仓库、最后一条去网站项目页。卡片拆成六张单独的图就是为了能各自点进仓库。",
    "GitHub 有深色模式：现在的 README 每张图都有浅色、深色两版（picture 标签），新图也照这样各画一张，否则深色模式下白底图很刺眼。",
    "横幅那行“在杭州”是 AI 加的；“Java 出身，现在的乐趣是……”是已公开的 GitHub 简介原句。第 2 屏“都是我自己在用的”是替本人口吻（video-scaffold 是偶尔用，仍算在用）。",
    "卡片的数字取自各项目页第 1 屏，日期都写在卡上；以后项目页数字更新，卡片要一起改（registry.numbers 记了哪张卡）。"
   ]
  }
 },
 "source": {
  "page": "sources/pages/github-profile/page.json",
  "sha256": "ff261035de29e24403e34694b5d807067c593314ac6ebb1bb834af56c360df7a",
  "converted_at_beijing": "2026-10-30T15:45:21+08:00"
 }
}
---

::screen{#github-profile-01 section="banner"}

```typeset
{
 "screen": {
  "id": "github-profile-01",
  "section": "banner",
  "title": "横幅",
  "scene": "横幅 3:1（例如 2400×800），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色，水彩照样）。和网站首页首屏是同一幅全景书桌，只是裁成横幅：右边约 55% 是水彩全景（书桌靠窗，桌上显示器、侧透机箱、手机、一盆绿植；窗外远山湖面；窗台上一只小绿鸟），左边约 45% 白底（深色版深底）上写字：毛笔艺术字“吴乐阳”、一道绿色笔刷线、下面一句、再下面一行小字。插画里不画字。整张横幅在 README 里是一个链接，点哪里都去网站。GitHub 手机上横幅只有约 390 宽，最小一行字不小于横幅高度的 6%。",
  "portrait": "不另画竖版：GitHub 手机端按宽度缩小同一张横幅。",
  "links": [
   {
    "text": "wly0829.cn",
    "href": "https://wly0829.cn/"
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
     "text_ref": "吴乐阳",
     "align": "left",
     "size": "large",
     "row": "banner",
     "width": "45%",
     "row_fit_illustration": true
    },
    {
     "type": "prose",
     "text_ref": "Java出身",
     "size": "large",
     "row": "banner"
    },
    {
     "type": "prose",
     "text_ref": "在杭州",
     "row": "banner"
    },
    {
     "type": "illustration",
     "index": 0,
     "row": "banner",
     "width": "55%"
    }
   ],
   "portrait_required": false,
   "source_layout": "横幅 3:1（例如 2400×800），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色，水彩照样）。和网站首页首屏是同一幅全景书桌，只是裁成横幅：右边约 55% 是水彩全景（书桌靠窗，桌上显示器、侧透机箱、手机、一盆绿植；窗外远山湖面；窗台上一只小绿鸟），左边约 45% 白底（深色版深底）上写字：毛笔艺术字“吴乐阳”、一道绿色笔刷线、下面一句、再下面一行小字。插画里不画字。整张横幅在 README 里是一个链接，点哪里都去网站。GitHub 手机上横幅只有约 390 宽，最小一行字不小于横幅高度的 6%。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。",
   "aspect": "3:1",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/桌面设备.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "桌面设备",
   "source_phrase": "和网站首页首屏是同一幅全景书桌，只是裁成横幅：右边约 55% 是水彩全景（书桌靠窗，桌上显示器、侧透机箱、手机、一盆绿植；窗外远山湖面；窗台上一只小绿鸟），左边约 45% 白底（深色版深底）上写字：毛笔艺术字“吴乐阳”、一道绿色笔刷线、下面一句、再下面一行小字。",
   "sha256": "c3692d722e9e153a291563e37fa145fd627aa167c6c69814da7411b53a0fb9ff",
   "status": "ready",
   "original_elements": [
    "靠窗书桌，桌上显示器、侧透机箱、手机、一盆绿植，窗外远山湖面，窗台小绿鸟"
   ],
   "hidden": false
  },
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h"
   ],
   "asset": "github-profile/github-profile-01-title-01.png",
   "source_image": "E:\\Cache\\Claude\\Temp\\4bd59299\\b2\\github-profile\\img\\github-profile-01-h.png",
   "fallback": false,
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-02055d16b9bdaad7868d",
   "title_text": "吴乐阳",
   "sha256": "a7bbba36a22b14ec98c9aea6eb739b86a1e2f558093e031795e286b5683cc5b8",
   "status": "ready",
   "source_box": [
    31,
    33,
    822,
    382
   ],
   "g4_target_reference_available": true
  }
 ]
}
```

# 吴乐阳

Java 出身，现在的乐趣是让 AI 替我把电脑和日常打理好。

在杭州 · 〔wly0829.cn〕

::screen{#github-profile-02 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-02",
  "section": "projects",
  "title": "我在折腾的",
  "scene": "一条窄横条 5:1（例如 2400×480），浅色、深色各一张：左边一小枝水彩叶子，右边毛笔艺术字小标题，下面一行深蓝灰正文（一行写完，字高不低于横条高度的 12%）。不放链接，不留大块空白。",
  "portrait": "不另画竖版：手机上按宽度缩小；正文字不小于横条高度的 12%。",
  "links": [],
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
     "text_ref": "我在折腾的",
     "align": "left",
     "size": "small"
    },
    {
     "type": "prose",
     "text_ref": "下面六个项目",
     "size": "large"
    }
   ],
   "portrait_required": false,
   "source_layout": "一条窄横条 5:1（例如 2400×480），浅色、深色各一张：左边一小枝水彩叶子，右边毛笔艺术字小标题，下面一行深蓝灰正文（一行写完，字高不低于横条高度的 12%）。不放链接，不留大块空白。",
   "asset_requirements": {
    "illustrations": 0,
    "icons": 0
   },
   "pending_requirements": [
    "左侧水彩叶枝、标题与正文窄条比例和正文≥横条高度12%尚待专用组件。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。",
   "aspect": "5:1",
   "themes_required": [
    "light",
    "dark"
   ]
  }
 },
 "images": [
  {
   "role": "title",
   "slot_ordinal": 1,
   "orientations": [
    "h"
   ],
   "asset": "_library/titles/title-7219833775feb24b35f3.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "title_exact_match": true,
   "text_verified": true,
   "key": "title-7219833775feb24b35f3",
   "title_text": "我在折腾的",
   "sha256": "3ea44933c7a528444c1985a71566f92850195e99ef60a140d4228f28d5f5afd3",
   "status": "ready",
   "g4_target_reference_available": false
  }
 ]
}
```

## 我在折腾的

下面六个项目都开源，都是我自己每天在用的。

::screen{#github-profile-03 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-03",
  "section": "projects",
  "title": "ChineseASR 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（衬衫领口一只小夹麦，旁边一串灰色声波，变成笔记本上几行字（字画成细线）），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "ChineseASR",
    "href": "https://github.com/wlyaaaaa/ChineseASR"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "40%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "ChineseASR",
     "row": "project",
     "width": "60%"
    },
    {
     "type": "prose",
     "text_ref": "中文语音转写",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "435+段",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（衬衫领口一只小夹麦，旁边一串灰色声波，变成笔记本上几行字（字画成细线）），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/语音转写通用构图.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "语音转写通用构图",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（衬衫领口一只小夹麦，旁边一串灰色声波，变成笔记本上几行字（字画成细线）），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "698e8d2a11e3a8ad886ab409d9243c3178a821a78e0f72e19a82c0c6f799d83e",
   "status": "ready",
   "original_elements": [
    "衬衫领口一只小夹麦，旁边一串灰色声波，变成笔记本上只画抽象短线；正文由排版程序另放"
   ],
   "hidden": false
  }
 ]
}
```

**〔ChineseASR〕**
中文语音转写

在本机把录音转成逐句可核对的文字；按 Win+H 说话直接打字。

**435+ 段**　录音已转写（截至 10 月 11 日）

::screen{#github-profile-04 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-04",
  "section": "projects",
  "title": "LocalOCR 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一页扫描件上几个绿色识别框，旁边一只放大镜和一块亮着绿灯的显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "LocalOCR",
    "href": "https://github.com/wlyaaaaa/LocalOCR"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "40%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "LocalOCR",
     "row": "project",
     "width": "60%"
    },
    {
     "type": "prose",
     "text_ref": "本地文字识别",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "现存 11,491 次",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一页扫描件上几个绿色识别框，旁边一只放大镜和一块亮着绿灯的显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/识别纸张通用构图.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "识别纸张通用构图",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（一页扫描件上几个绿色识别框，旁边一只放大镜和一块亮着绿灯的显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "f9df63d5f9169507df5d49cc657a281a8cf6f4a6c22bd301d70545b1e78f3991",
   "status": "ready",
   "original_elements": [
    "一页扫描件上几个绿色识别框，旁边一只放大镜和一块亮着绿灯的显卡"
   ],
   "hidden": false
  }
 ]
}
```

**〔LocalOCR〕**
本地文字识别

在本机显卡上把图片、扫描件里的字读准，没把握的地方标出来。

**现存 11,491 次**　识别记录，涉及 10,991 份材料（截至 10 月 30 日 11:07，只读清点；输出已不存在的旧记录会被清掉，因此只是现存有效记录的下限，不是全部历史累计；材料数按原件指纹去重，不是页数）

::screen{#github-profile-05 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-05",
  "section": "projects",
  "title": "TimeAudit 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一块屏幕上几条起伏的绿色折线，旁边一只小怀表），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "TimeAudit",
    "href": "https://github.com/wlyaaaaa/TimeAudit"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "40%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "TimeAudit",
     "row": "project",
     "width": "60%"
    },
    {
     "type": "prose",
     "text_ref": "电脑使用与性能记录",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "749.0万秒",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一块屏幕上几条起伏的绿色折线，旁边一只小怀表），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/表盘计时通用构图.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "表盘计时通用构图",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（一块屏幕上几条起伏的绿色折线，旁边一只小怀表），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "560ec1011656c9435b0906f757faefb69165651f9d11b46e90169c162f930d07",
   "status": "ready",
   "original_elements": [
    "一块屏幕上几条起伏的绿色折线，旁边一只小怀表"
   ],
   "hidden": false
  }
 ]
}
```

**〔TimeAudit〕**
电脑使用与性能记录

每秒记下硬件、程序和窗口，事后查为什么卡、时间花在哪。

**749.0 万秒**　硬件记录（截至 10 月 23 日）

::screen{#github-profile-06 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-06",
  "section": "projects",
  "title": "ai-cli-profile-manager 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一个终端窗口（只画绿色光标和几条细线），旁边几枚小圆片分别画云和一块显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "ai-cli-profile-manager",
    "href": "https://github.com/wlyaaaaa/ai-cli-profile-manager"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "40%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "ai-cli-profile-manager",
     "row": "project",
     "width": "60%"
    },
    {
     "type": "prose",
     "text_ref": "AI工具配置管理",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "21条",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一个终端窗口（只画绿色光标和几条细线），旁边几枚小圆片分别画云和一块显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/ill-d9c0e84ab6929a.png",
   "fallback": false,
   "semantic_status": "matched_existing_objects",
   "key": "ill-d9c0e84ab6929a",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（一个终端窗口（只画绿色光标和几条细线），旁边几枚小圆片分别画云和一块显卡），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "3878c53488627bf03ba69d44a9101fa92cf281721a460dce2ff09a86e4cee5cf",
   "status": "ready",
   "original_elements": [
    "一个终端窗口（只画绿色光标和几条细线），旁边几枚小圆片分别画云和一块显卡"
   ],
   "hidden": false
  }
 ]
}
```

**〔ai-cli-profile-manager〕**
AI 工具配置管理

选好模型，打开原版 Codex、Claude Code；请求发到哪家，启动前写清。

**21 条**　模型路线（截至 10 月 30 日）

::screen{#github-profile-07 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-07",
  "section": "projects",
  "title": "PC-Panel-Hub 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（侧透机箱里一条竖着的长条小屏和水冷头上一块圆角曲面屏，屏上只画色块和小图标），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "PC-Panel-Hub",
    "href": "https://github.com/wlyaaaaa/PC-Panel-Hub"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "32%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "PC-Panel-Hub",
     "row": "project",
     "width": "68%"
    },
    {
     "type": "prose",
     "text_ref": "双屏信息中心",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "85,063帧",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（侧透机箱里一条竖着的长条小屏和水冷头上一块圆角曲面屏，屏上只画色块和小图标），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/机箱小屏.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "机箱小屏",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（侧透机箱里一条竖着的长条小屏和水冷头上一块圆角曲面屏，屏上只画色块和小图标），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "c0c554b5039e4b92959cd1ba274b6319ecc0b7e1868636508e953e1cbbdadbbc",
   "status": "ready",
   "original_elements": [
    "侧透机箱里一条竖着的长条小屏和水冷头上一块圆角曲面屏，屏上只画色块和小图标"
   ],
   "hidden": false
  }
 ]
}
```

**〔PC-Panel-Hub〕**
双屏信息中心

机箱里两块小屏：一块每秒刷新电脑状态，一块显示时钟和手机提醒。

**85,063 帧**　0 次失败（9 月 27–28 日）

::screen{#github-profile-08 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-08",
  "section": "projects",
  "title": "video-scaffold 卡片",
  "scene": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一条胶片和一条剪辑时间线，时间线上一个绿色播放键），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
  "portrait": "不另画竖版：GitHub 手机端每张卡一行一张、按宽度缩小同一张图。",
  "links": [
   {
    "text": "video-scaffold",
    "href": "/projects/video-scaffold/"
   }
  ],
  "anchors": [],
  "live": [],
  "screenshots": [],
  "chain": "cards",
  "reuse": ""
 },
 "layout": {
  "h": {
   "blocks": [
    {
     "type": "illustration",
     "index": 0,
     "row": "project",
     "width": "40%",
     "row_equal_height": true,
     "row_fit_illustration": true
    },
    {
     "type": "section_heading",
     "text_ref": "video-scaffold",
     "row": "project",
     "width": "60%"
    },
    {
     "type": "prose",
     "text_ref": "本地视频制作",
     "row": "project"
    },
    {
     "type": "feature_card",
     "text_ref": "39种",
     "columns": 1,
     "icons": "none",
     "illustration": "none",
     "numeric_emphasis": true,
     "row": "project"
    }
   ],
   "portrait_required": false,
   "source_layout": "单独一张卡片图，横 3:2（例如 1560×1040），浅色、深色各画一张，字完全一样（深色那张：深灰绿底、字改浅色、水彩照样）。六张卡同一个版式、同样大小，README 里两张一行、每张显示约 390 宽，所以字要大：最小的字不小于卡片高度的 5.5%。版式：左边约 40% 宽一幅小水彩插画（一条胶片和一条剪辑时间线，时间线上一个绿色播放键），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。圆角细浅绿边，和网站卡片一个画风。整张卡在 README 里是一个链接，去 GitHub 仓库。",
   "asset_requirements": {
    "illustrations": 1,
    "icons": 0
   },
   "pending_requirements": [
    "整卡边框、数字大号与说明同大、按README显示宽390字高≥卡高5.5%、整图点击热区目前缺专用项目卡；numeric_emphasis 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。；page-fixer-03响应接入：采用main14:44新行级等高与竖向居中字段，保3:2与40/60原列宽；卡高专用字比例仍需真实验证。；行级字段只放illustration块：避免comp-text prose误把父行字段当本族未支持；同一行仍由main统一消费。",
   "aspect": "3:2",
   "themes_required": [
    "light",
    "dark"
   ]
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
   "asset": "_library/illustrations/胶片媒体通用构图.png",
   "fallback": false,
   "semantic_status": "automatically_accepted_per_b2bc0efe",
   "key": "胶片媒体通用构图",
   "source_phrase": "版式：左边约 40% 宽一幅小水彩插画（一条胶片和一条剪辑时间线，时间线上一个绿色播放键），插画里不画字；右边上面英文仓库名（粗体绿）占一行，下一行中文名（深蓝灰），两行之间不画间隔号；再下面两行说明，每行约 15 个字；最下面一个大号粗体深绿数字，跟一行灰绿小字，这行小字和说明一样大，不缩小。",
   "sha256": "8d7cbe2c4cce0a8c656b216b94bc9724421c3c25ff76b14cd0a1320067f16306",
   "status": "ready",
   "original_elements": [
    "一条胶片和一条剪辑时间线，时间线上一个绿色播放键"
   ],
   "hidden": false
  }
 ]
}
```

**〔video-scaffold〕**
本地视频制作

把文案和素材做成 4K 视频，动画踩着旁白出现，配好封面和字幕。

**39 种**　动画，成片 3840×2160、60 帧

**私有**

::screen{#github-profile-09 section="projects"}

```typeset
{
 "screen": {
  "id": "github-profile-09",
  "section": "projects",
  "title": "去网站看完整介绍",
  "scene": "一条窄横条 6:1（例如 2400×400），浅色、深色各一张：浅绿底圆角横条，左边一行深蓝灰字，右边一个实心绿底白字的圆角按钮，末尾小箭头。整条是一个链接。",
  "portrait": "不另画竖版：手机上按宽度缩小；字不小于横条高度的 14%。",
  "links": [
   {
    "text": "看全部项目 →",
    "href": "https://wly0829.cn/projects/"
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
     "type": "notice",
     "text_ref": "没开源的项目",
     "inline_button": "看全部项目 →",
     "primary": true
    }
   ],
   "portrait_required": false,
   "source_layout": "一条窄横条 6:1（例如 2400×400），浅色、深色各一张：浅绿底圆角横条，左边一行深蓝灰字，右边一个实心绿底白字的圆角按钮，末尾小箭头。整条是一个链接。",
   "asset_requirements": {
    "illustrations": 0,
    "icons": 0
   },
   "pending_requirements": [
    "右实心绿底白字主按钮与整条点击热区，notice inline_button 仅链接按钮外观、primary 未消费。",
    "定稿每屏必须浅色/深色两张且颜色分别切换；当前 render_page 仅按 h/v，没有主题导出接口，深色版本未完成。"
   ],
   "notes": "构图依据 typeset-inventory 本屏记录及 source_path 定稿的 scene/portrait；定稿原字不改。整屏章节标题按 STANDARDS 追加要求居中，分栏内标题保持定稿位置。未支持字段只保存要求，不宣称渲染已完成。",
   "aspect": "6:1",
   "themes_required": [
    "light",
    "dark"
   ]
  }
 },
 "images": []
}
```

没开源的项目和每个项目的来龙去脉，网站上讲得更全　〔看全部项目 →〕
