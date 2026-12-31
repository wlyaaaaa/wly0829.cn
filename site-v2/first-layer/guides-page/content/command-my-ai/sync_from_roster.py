"""同步本册。--check 只读。正常分工改变后，复核正文再用 --accept-routing 确认。"""
import argparse
from hashlib import sha256
from html import escape
import json
import os
import sys
from pathlib import Path
import re

from bs4 import BeautifulSoup

HERE = Path(__file__).resolve().parent
if len(HERE.parents) > 4:
    sys.path.insert(0, str(HERE.parents[4] / 'scripts'))
from site_public_words import review_words

sys.path.insert(0, str(HERE))
from evidence import DECISIONS, EVIDENCE
# 短键只在编排稿内使用。列顺序与家族分组一致。数字只绑定当次实测的完整型号。
FAMILIES = {
    'OPUS_56': 'opus_56', 'OPUS_55': 'opus', 'SONNET': 'sonnet', 'FABLE': 'fable',
    'ASTRA': 'astra', 'SOL': 'sol', 'LUNA': 'luna',
    'GEMINI_NEON': 'gemini_neon', 'GEMINI_HELIUM': 'gemini_hydrogen',
}
KEYS = dict(zip('WOSFARLNH', FAMILIES))
CATEGORIES = ('全部任务', '写作与策划', '代码与前端', '读料与排障', '审校与后台')
JOBS = {
    'auto-repair': ('自动修理', '按故障记录修复，交回改动和结果'),
    'auto-repair-verify': ('修后核验', '复查原故障与修复结果'),
    'message-review': ('消息分拣', '从新消息中筛出需要处理的事项'),
    'translator': ('需求提炼', '整理本人原话，写出工程需求'),
    'weekly-rules': ('规则周检', '核对规则与实际执行，查生图、生音版本变化。更换主选或后备前提醒本人决定'),
    'weekly-cross': ('交叉周检', '跨项目核对共用约定和衔接'),
    'weekly-laptop': ('笔记本周检', '在笔记本核对运行情况'),
    'weekly-mcp': ('电脑接口周检', '巡检 AI 调用电脑的工具与连接'),
    'ai-commitments': ('约定跟进', '跟进 AI 约定的后续工作'),
    'ai-commitments-analysis': ('预约分析', '读报告、论文、评测或复核建议，到点对照交回结论'),
    'ai-commitments-command': ('约定指令', '处理对约定事项的操作指令'),
    'owner-condition-review': ('条件复核', '核对待办的触发条件是否满足'),
    'excerpt': ('短摘要', '把回复和程序记录写成简洁有力的摘要'),
    'cleanup-judgment': ('清理判断', '判断台式机自动清理和无主未提交改动该不该清，按清单与底线交回处理结果'),
}

# 清单中的场景有长段内部操作说明，以题名匹配公开摘要，不按数组下标取。
# 每条保留主选、切换和后备。@ 表示按该家族读取的当代型号。
SCENES = {
    '听懂需求': ('根主持把关', '短答直接给结论。长稿可派起草，根主持定稿，不换主持。', '明确需求和最终取舍要结合整段对话，交给掌握原意的主持。'),
    '想设计': ('同题同材料，@O*、@A*、@N*、@H xhigh 各自提一案。', '重大方向、全局规则、此前被本人否决或选错要推倒重来时，@N、@A 升 xhigh。重大技术题无重做风险时 @A 可用 high。分歧尖锐或明显互补才挑两路互看一次。缺一路其余照做。', '各路先独立选一案，避免互相暗示。四路属于常规安排，组合优劣缺直接比较。'),
    '读懂人的话': ('主持读原文、定意思。工程另有 AI 整理需求。材料太长时，长文先交 @H* 圈段落，字面摘录用 medium。', '其他材料按词筛用 @A medium，按意思筛用 @A*。@H 缺席或不能漏时用 @W* 筛原文。要第二意见，交 @O* 看原材料，后备 @N high/xhigh，再 @A*。', '原文提供上下文。按意思筛选还要判断前后补充和否定关系。'),
    '规则和约法': ('根主持定稿。材料多由 @W* 起稿', '完整分析交 @O*。不可用选 @N* 或 xhigh，再选 @A*。', '初稿先求写全，涉及多条约定时再核对例外和冲突。办公分析分只作参考。'),
    '写给本人': ('日常 @W*，高价值分析 @O*，齐料对比初稿 @H xhigh', '短稿主持直写。指定 Gemini 润色交 @H*，确因额度被拒可转 @O medium。Claude 缺席用 @A*，图表影音交 @N*。', '按材料是否齐全、是否需要重要判断来选。短答交接一趟反而更慢。'),
    '正式': ('高风险正式书面材料由 Claude 根主持或 @O* 主笔', '错过法定期限无法补救，动笔前由根主持派 @A max 做一次核心构思。正文后备 @N xhigh 或 high。本人最终确认前由 @A* 独立核对原件、事实与条文。', '重点是说法一致、事实可追溯。主笔与原件核对分开，各自查漏。'),
    '凡是看得见': ('{{IMAGE_PRIMARY}} 由 Codex 直出或 @L* 转交。{{IMAGE_FALLBACK}} 由 Antigravity 直出或 @N* 转交。', '重要正式成品和本人明说要惊艳的设计，默认两家同时各画一张。比选方向时，去重后每个构思也优先两家并画、看图择优。自动接替另见第 04 节。动态数据和精密排版可用代码。', '转交提示和生成图片是两件事。转交者的能力分不能评价图像质量。'),
    '抠图': ('优先保留原图时首选 {{IMAGE_FALLBACK}}，明确能改和要保留的区域。', '局部返修只改错处。给别人的证据只用原件，不生图。只给本人看的原件和证据可以另画示意图。系列图沿用定稿风格。', '以保留原图为先，核对边缘、字形和指定区域，其他地方尽量不变。'),
    '表情包': ('@L* 转 {{IMAGE_PRIMARY}} 出 6 格图，@A medium 拼装。', '多帧沿用首图作参照。拼装后备 @R medium。GPT 不可用且无号可换时用 @W*。原生动图由 @A* 操作 ChatGPT 网页。', '先保证各帧画面一致，再按固定位置与时长拼装。'),
    '声音生成': ('Codex 直调 {{SOUND_PRIMARY}}，其他入口派 @A* 生成、初听与精修。', '复杂音效或对时要求高时分轨混音。生成服务不可用时先问备用账号，再找本地素材，缺口标出时间段。', '生成、调时间和独立复听分别看结果。干轨便于单独修改某个声响。'),
    '听音查错': ('关键成品、视频粗剪与疑难原音复听交未参与的 @N*（先盲听报秒再对稿）', '初筛可用 @H* 或生成当下由 @A* 拦硬伤。不可用换 @H* 或全新 @A*，均缺则停终签。', '先听原音再看脚本，减少照着文字猜声音。语音识别成绩只支持部分判断。'),
    '要惊艳': ('开放视觉由 @A xhigh、@O*、@H xhigh 各提一个构思。明说要惊艳才加 @N xhigh，@A 升 max。', '先核文字去重，再各出代表图。两家并出时每家一张。惊艳构思至少三路可直接派，少于三路又没获准用 max 才先问。选图后 @A xhigh 做样板。惊艳样板后备 @O*，按定稿做新页先备 @W high。纯文案只交 @O* 一人主笔。', '构思需要风格有差别，落地需要前后一致。因此先分开想，定样后集中做。'),
    '写代码': ('@A* 常规与终端，xhigh 新前端。独立非前端改仓与复杂实现 @W*', '普通开发后备 @R*，深层排障与 3D 换 @R max。按定稿做新页先备 @W high，再 @O*。按图修旧页 @O*。跨系统查因 @N*，超大项目排障、独立读大库与有测试保障的代码精简用 xhigh。', '独立改仓、终端排障和修截图故障对应不同评测，不能按一个总分排。'),
    '要先定方案': ('本人定方向，@A* 设计架构。独立构思按头脑风暴场景', '疑难设计 @A xhigh。单型号不可用回 @R max，GPT 不可用纯技术选 @W high。', '先确定取舍和改动范围，避免跨模块施工时各自理解不同。'),
    '有失败条件': ('@A* 先查，疑难方案可直接 xhigh', '排除环境等干扰后按实测升级。深层排障后备 @R max，纯技术排障可用 @W high。', '先排除环境、材料和工具问题，升档才可能解决余下的技术难点。'),
    'Fable 主持': ('@W high 闭卷作答', '只在要求不联网、凭记忆答题，且本人未另指定、项目没有专门分工时转交。调不动时按故障接替表处理。', '闭卷测试答错要扣分，这里选净分更高的型号。需要核实出处时另按查资料分工。'),
    '查资料': ('日常综合和专业医疗与保健资料解读 @W*，齐料对比 @H xhigh，采集查证 @A*，机械摘录 medium。', '上网补搜 @H*。图表影音 @N*，金融研究、税务核对和独立读大库 @N xhigh。@A 不可用回 @R 对应档。', '圈到页码只解决定位。影响结论的原句、单位和计算输入要回原件复查。'),
    '操作电脑': ('@A* 走指定设备与本人 Chrome。Antigravity 可用内置浏览器自查免登录公开页和普通本地预览，汇报页除外。', '后备 @R medium 读单页、xhigh 多步。GPT 不可用、无号可换且确认能安全重做时，网页先用台式机 OpenCLI，接不住再由 @N* 连 Chrome。桌面等恢复。', '接得上指定设备和当前窗口，才能确认操作真正生效。'),
    '照清单': ('程序先量，再交 @A medium 或 @N*', '两家互备。只缺 @A 可用 @R medium。争议处 @A* 复看，审美单交 @O medium。', '可测的尺寸先量。识字、判断美感和发现整页错位是三种不同任务。'),
    '内容已定': ('@H xhigh 出分页、图表、常规对比初稿', '笔记本优先，允许时台式机同档接。仍不可用由原负责人完成。', '文字与数字齐全时侧重图表和分页，原负责人保留核数与定稿责任。'),
    '文档、图文': ('@A medium 核清单、high 深查。密集图表与音视频交 @N*。对外成品的独立读懂检验、非技术长方案和重要汇报页的最简版对比，分别交全新对话的 @O medium。',
               'Claude 不可用，试读和非技术对比先交 @N*，再交 @A*。常规纯文字对照后备 @W*。汇报页里写的是技术方案，按「复核」一行选人。',
               '试读只给成品，看读者会怎样理解。对比先按必办清单列最简结构，再读原稿找冗余和歧义。两项各做一轮，事实另对原件。'),
    '复核': ('查代码、技术方案和架构对不对交 @A*，按清单核对用 medium。看取舍好不好，非 Claude 写的纯技术方案交 @W high，产品体验交 @O*。Claude 写的方案交 @A*（重大 xhigh），第三家 @N*。高危完整复核根派 @A max。代码、脚本、工具、技术长方案与规则重构的最简版对比交全新对话的 @A* 或 @N high/xhigh。',
           '仅缺 @A 时一般复核 @R*，深查 @R max。确认 GPT 整家不可用时，技术与规则的最简版对比交 @N high/xhigh，普通代码查错先 @W high 再 @O*。其他一般正确性复核用 @O*。完整复核仅 GPT 不可用或本人明确排除 @A，且可回退时，用 @W max。',
           '按错误类型和后果选择独立检查者。最简版对比只查满足需求必须保留什么。混合交付按主要内容和风险对比一次，照常核事实、查风险、试读对外成品，发布规则前另查冲突。'),
    '笔记本和台式机': ('笔记本实操验收优先 @H*，台式机也可用。只核路径或版本可用 medium。', '在要求的电脑和应用上实操。远程操作指定电脑可以，只读材料筛选不能代验。专属入口按各自分工。', '调用记录只能证明发过指令，指定设备上的实际结果才能说明能用。'),
    '复杂自动化': ('跨应用多步流程首选 @N xhigh。需本人 Chrome、桌面或重代码终端交 @A*', '原负责人继续。跨应用后备 @W high，再回 @A*，专属入口照原场景。', '看整条流程多次都完成的比例。能否使用指定应用，优先于模拟成绩。'),
    '批量标准化': ('固定步骤交 @S*，程序能一次完成则直接执行', '后备 @A medium，需读写代码升 high。指定入口验收例外。', '步骤固定后，重复判断的收益小。遇到新分支就按实际任务分派。'),
    'Claude 装': ('@S* 对照安装清单', '限定 Claude 原入口与同型号同档，缺失等恢复。', '其他入口运行正常，不能证明这个应用已装好并能使用。'),
    'Antigravity 内': ('@H* 筛多份材料，字面摘录 medium', '保留原位置与上下文。不可用改 @W* 或 @A medium，需判断用 @A*。', '摘录保留位置和上下文即可。需要归类或核实就换查证任务。'),
    'Antigravity 装': ('原生子代理 @H*', '只核路径、版本 medium。等指定入口恢复，不跨端代验。', '原生入口实际启动、返回型号和操作结果，才说明安装可用。'),
}

# (分组、依据、任务、分法、切换、后备、交付、可复制的口令、单元格)。档位 * 跟随家族或角色默认。
# + 同行同时派，~ 按需参与，数字为同一路上的顺位，? 任选，- 按条件接手，! 仅限确有约束的格子。
ROWS = [
    (1, 'draft', '日常起稿与资料分析', '日常稿重在从原材料提炼结论，短答由当前主持直接写。',
     '已有文字和数字、只需排版时用 @H xhigh。要做重大取舍时换 @O*。',
     '@W 不可用时，普通稿交 @A*，图表和影音占主导的资料先交 @N*。',
     '先给结论，再附原文位置和仍待核实的地方。', '把这些材料整理成一页，先写结论，再列出处和没把握的地方。', {
         'W': ('+*', '日常整理用 medium 就能兼顾分析和速度。规则初稿、专业医疗资料解读也用这一档，关键事实另核。'),
         'A': ('-*', '主笔不可用时用 high 接手综合分析，把判断逐条核回原材料。'),
         'N': ('-*', '主选缺席，资料以图表、录音或视频为主时直接由它接手。平常也可核原件。'),
         'H': ('~high', '只需要顺句或非正式摘要时可帮忙。材料齐全的比较初稿另用 xhigh。')}),
    (4, 'reader', '试读与文稿精简', '对外成品只给没参与写作的读者看原稿，检验能否独立读懂。非微小产出在交付前另开新对话，按必办清单做一轮最简版对比。',
     '本行顺序适用于对外成品试读、非技术长方案和重要汇报页的最简版对比。代码、脚本、工具、技术长方案和规则重构另选 @A* 或 @N high/xhigh，GPT 不可用时交 @N high/xhigh。普通修错、小改和十分钟内自做的小脚本免对比。',
     '试读和非技术对比由 @O medium 主接，Claude 不可用时先 @N* 再 @A*。事实和风险仍单独核对。',
     '试读指出可能误解的原句。对比说明保住全部要求后还可以省掉什么。', '只看成稿复述主张，标出读不懂或有两种理解的句子。', {
         'O': ('+medium', '试读只看成稿，复述主张。另做非技术对比时，先列最简结构，再读原稿找多余和难懂的地方。'),
         'N': ('1*', 'Claude 不可用时，另开对话接手试读或非技术对比。技术与规则对比可直接选它。'),
         'A': ('2*', '前两家都不能接才用它试读或做非技术对比。技术与规则对比可直接选它，按必办清单和必须保留的接口、规则列出最小设计。')}),
    (4, 'beauty', '看图挑风格', '隐藏作者、交换顺序再看两版，尽量减少先入为主。最终风格由本人选。',
     '要查错字、挤字和缺图时，改看「照清单看图找错」。',
     '@O 缺席由 @N* 接。两者均不可用时，先量尺寸和裁切，审美意见等能看图的人补。',
     '把两版放在一起，说明偏好和最影响观感的一处。', '把两版并排给出，先隐藏作者，交换顺序再看一遍，说明哪版更舒服。', {
         'U': ('选风格', '比较两版的重点、留白和读感，挑更想继续用的那版。'),
         'O': ('+medium', '保留换代前的审美分工。未见 medium 比新版更接近本人偏好的同题盲评，升档收益也未知。'),
         'N': ('1*', '主选缺席时补独立观感。会生成好看的图，不能直接推断它更会替本人选图。')}),
    (1, 'report', '重要分析与报告', '分析报告要解释取舍和后果，优先看分析分项，再看整篇呈现。',
     '有实际取舍先看「多路构思方案」。@F 只在本人点名或明确放宽用量时按场景考虑。',
     '@A* 可接重要分析。正式书面材料有单独的主笔和核对要求，见完整场景表。',
     '写清首选、主要依据、代价和改变建议的条件。', '给出最推荐的一条路，写清依据、代价和什么情况会改主意。', {
         'U': ('定方向', '比较结果和代价，确定目标和能接受的代价。资料核实与整篇写作交给 AI。'),
         'O': ('+*', '同为 xhigh，这款在办公分析上仍领先新版。由同一位主笔把论据、反例和结论写完整。'),
         'A': ('1*', '缺主笔时用 high 接重要分析，逐条核实材料，主持负责最终取舍。'),
         'F': ('~*', '只在本人点名或明确放宽 Claude 用量时按场景启用。通常 high，明确指定、极难题或 high 答错才升 max。'),
         'L': ('!', '只转交画面和做短摘要后备，不能用一句摘要替代推理、取舍或正文。')}),
    (1, 'ideas', '多路构思方案', '确有取舍才同时征集四份独立方案。各自先选一条最值得做的路，避免互相照抄。',
     '重大方向、全局规则、此前被本人否决或选错须重做时，@A 和 @N 升 xhigh。无须重做的重大技术题，@A 可用 high。',
     '缺一路，其他路继续。明显互补或分歧很大时，选最关键的两路互看一次。',
     '主持比较各路理由，呈现少数能实际选的方案和代价。', '让几路分别想方案，先别互看，再挑最值得选的两三种，讲清结果会差在哪。', {
         'U': ('选方案', '只在有实际差别的成品方案之间选，主持说明收益和代价。'),
         'O': ('+*', '采用 @O xhigh 看重分析和权衡。与同档 @W 相比，分析占优、呈现落后，点子新意未直接比较。'),
         'A': ('+*', '另给一份能落地的方案。普通取舍 high，重大方向升 xhigh。无须重做的重大技术题可保留 high。'),
         'N': ('+*', '同题独立思考，减少沿用前一路假设的机会。重大方向用 xhigh。'),
         'H': ('+xhigh', '固定保留一路完整提案。先在笔记本上做，不参与最终拍板。')}),
    (2, 'edit', '独立修改非前端代码', '目标和边界已清楚，重点是把现有项目改对，交给同一人改完并验证。',
     '若需要频繁操作终端、边查原因边修，直接按日常后端与排障分工。',
     '主选不可用就交 @A*，在办的工作由原负责人完成。',
     '交付可运行的改动，并在原来的用法上验证。', '只改指定功能，保留现有行为，按平时的用法跑一次，告诉改了什么。', {
         'U': ('定范围', '说明要改变什么、哪些行为必须保留。实现细节和测试由 AI 完成。'),
         'W': ('+*', '现有项目改码的成绩较好。升到 high 的改码收益很小，medium 更适合日常独立交付。'),
         'A': ('1*', '可独立接手改码和验证。若工作重在操作终端，直接由它主接。')}),
    (2, 'backend', '日常后端与排障', '故障原因尚不清楚，要在同一个现场看日志、改代码并重现原问题。',
     '跨多个系统、性能瓶颈或一次没修好时，先请 @N* 独立查因。疑难技术方案可用 @A xhigh。',
     '只缺 @A 时用 @R*，深层排障用 @R max。GPT 整家不可用且无备用账号时换 @W high，按写清的改法做小单用 @W medium，技术末选才用 @W max。',
     '给出原因、修复动作和同一故障修前修后的结果。', '按刚才的操作复现一次，查清为什么出错，修完再走同一遍。', {
         'U': ('看结果', '看原来卡住的那一步能否走通。若要改变原用法，由本人决定。'),
         'A': ('+*', 'high 能在终端里连着查、改、验。单看改代码的成绩，会漏掉排障中最费时间的现场操作。'),
         'R': ('-xhigh/max', '日常排障接回 xhigh。深层故障才升 max，读的文件多本身不足以升档。'),
         'W': ('-high/medium', 'GPT 整家用不了时接成片实现与排障。只需按明确改法做小改时用 medium。'),
     }),
    (2, 'browser', '操作电脑与本人 Chrome', '在指定电脑和登录状态里操作，先看谁能接入本人正在用的窗口和工具。',
     '只读一页或多步操作的后备档位不同。允许的宿主可用内置浏览器自查免登录公开页和普通本地预览。汇报页连自查也不用内置浏览器。',
     '仅 @A 不可用，@R 单页照做用 medium，多步判断用 xhigh。GPT 无号可换时，确认前一位已停、核过网站记录且能安全重做，网页先交台式机 OpenCLI，接不住再用 Antigravity。新任务先试 GPT，桌面操作等恢复。',
     '核实所在设备、操作结果和页面回执。', '在本人正在用的 Chrome 里办，核实最后的页面回执，遇到要本人确认的动作先停。', {
         'U': ('必要时确认', '需本人授权或亲手验证时接手。OpenCLI 不必逐次确认，Antigravity 每次新连 Chrome 要点允许。'),
         'A': ('+*', 'high 可在指定电脑上操作，遇到页面变化能判断下一步并核实回执。'),
         'R': ('1medium/xhigh', '单页只读、照写清的步骤操作用 medium。要判断下一步或连续操作时用 xhigh。'),
         'N': ('-*', '只接浏览器。GPT 不可用且没有备用账号时，先看台式机 OpenCLI 能否接手。它接不住或需要开发者工具排查，才经 Antigravity 用 high 连接，须本人允许。'),
         'W': ('!', '常规操作要用本人浏览器或桌面通道。Claude 不直接接管这些窗口。'),
         'O': ('!', '看截图可以评审外观，实际点击和读取本人登录状态要走指定操作通道。')}),
    (2, 'visual', '视觉构思与选样', '风格还没定，先让三家独立想样子。构思去重后，每种都优先让两家同时各画一张，从中挑出代表图。',
     '本人明说要惊艳时加 @N xhigh，@A 改用 max。选好图后，做样板与施工回到 @A xhigh。',
     '普通构思少一路，其余继续。@O 不可用时可补 @N*。惊艳构思不足三路时，已有这次派 @A max 的授权就直接派，否则先问本人。',
     '并排展示候选图，说明每版风格差异。', '每种方向挑出一张代表图并排给我看，等我选好再做。', {
         'U': ('挑样图', '选出要保留的风格和细节。画面确定后按同一版施工。'),
         'A': ('+xhigh', '平常以 xhigh 提一个独立构思。惊艳任务才在许可范围内用 max 构思。'),
         'O': ('+*', '以 xhigh 独立出一版风格想法。换为按定稿施工时，后备顺序另算。'),
         'H': ('+xhigh', 'xhigh 负责第三个独立构思。先收各自的想法，再按不同构思出图。'),
         'N': ('~high/xhigh', '明说要惊艳时用 xhigh 加入第四路。普通视觉构思缺 @O 时，可用 high 补位。')}),
    (2, 'front', '按定稿做新页', '效果图已经选好，重点是把版式、按钮和流程做得能用。新建和整页重做都走这一行。',
     '还在定风格或做惊艳样板时，后备改为 @O*。仅微调正常页面的样式，原施工者 @A* 继续。',
     '已定样的普通页面先换 @W high，再换 @O*。3D 和重交互优先 @R max。若 Claude 无法接前端，可用 @N xhigh。',
     '给出电脑与手机预览，实测按钮和关键流程。', '按选定的图做新页，做好给我看电脑和手机预览，关键按钮都试一遍。', {
         'U': ('选图验页', '选定效果图，完成后看预览、试按钮。'),
         'A': ('+xhigh', '从零搭应用时，xhigh 的功能通过率高于 high。按样子做完还要把按钮和流程跑通。'),
         'W': ('1high', '样子已定时先由它接手。它的应用功能通过率接近主选，前端偏好分也高于 @O max。'),
         'N': ('-xhigh', 'Claude 接不了前端时才考虑。整页实现和交互用 xhigh，需实测功能和版式。'),
         'O': ('2*', '按图施工排第二后备。要定风格、做惊艳样板或照截图修旧页时，它的优先级更高。')}),
    (2, 'three', '3D 与重交互', '从样板到修改只交一家，减少中途换人重做场景、动画和交互的成本。',
     '构思可以多路，施工只留一路。@R 也用不了时，仍要定样交 @O*，纯施工按后备顺序走。',
     '先 @R max。再缺人且样子已定，才依次用 @W high、@O*。',
     '在实际页面检查操作、视角、动作与使用结果。', '把这份样子做成能操作的 3D 页面，做完实际试一遍拖动、缩放和重置。', {
         'U': ('选图验页', '先选样板，看实做时能不能按预想操作。'),
         'A': ('+xhigh', '让同一人从样板做到交互和修改。xhigh 是实际施工档，偏好榜的 max 只能作旁证。'),
         'R': ('1max', '它能整段接手互动场景。运行效果和静态构图的排名不同，互动实测的差距也有不确定性。'),
         'W': ('2high', '前两位都不可用、且样子已定时，用 high 接技术实现。真人偏好分不能单独决定交互表现。'),
         'O': ('3*', '纯施工排在新版后面。若前两位不可用而样子还没定，先选它继续做视觉样板。')}),
    (2, 'fix', '按截图修现有页面', '布局已经定了，目标是对照截图修复可见故障，保留其余外观和操作。',
     '页面没有坏、只想微调样式时留给 @A*。整页重做、3D 和重交互另走专门一行。',
     'Claude 不可用时，按现场需要从 @N high 或 xhigh 与 @A xhigh 中选一位，没有固定先后。',
     '用同一视口对照修前与修后，检查相邻文字和操作。', '按截图修掉挤字和裁切，其他地方保持原样，给我看同一位置的前后对比。', {
         'U': ('指出偏差', '给一张截图或指出哪里不对。AI 负责复现、修复和对照。'),
         'O': ('+*', '带截图的旧项目修复题最接近这里的工作。max 同档成绩占优，日常沿用 xhigh，缺 xhigh 的直接比较。'),
         'A': ('-xhigh', '主选缺席且要在同一现场改代码、跑页面时可接。做新页的高分不能直接说明更会修旧页。'),
         'N': ('-high/xhigh', '主选缺席时，可按页面和工具条件接手。清单保留 high 与 xhigh 两档，缺同题修错对照。')}),
    (3, 'trace', '跨系统查因与大库分析', '问题跨好几个服务时，先独立还原调用路径，找到证据再改代码。',
     '常规查因用 high，超大项目或专门重读跨模块影响时用 xhigh。查和改必须共用现场时不拆单。',
     '@N 不可用，只读诊断可选 @A* 或 @W high。代码精简须有测试、可回退，@N xhigh 清理后由 @A* 复核和跑测试。',
     '列出触发条件、涉及的文件与路径，实改后复验。', '先只读查清跨系统的原因，把证据、受影响范围和最小改法列出来。', {
         'U': ('定范围', '只在改动会改变用法或整体结构时定范围，查原因和复测由 AI 负责。'),
         'N': ('+high/xhigh', '普通跨系统查因用 high。超大项目排障、独立读库和有测试及回退保障的代码精简用 xhigh。'),
         'A': ('~*', '需要修复时按定位结果改码、复验。也可代做诊断，精简后须由它独立复核。'),
         'W': ('-high', '首选不可用时可按工具条件接手技术诊断。独立改代码是另一项任务。')}),
    (4, 'review', '普通代码独立查错', '代码已经写完，另开对话核实缺陷，既看漏报也看误报。',
     '只缺 @A 时一般查错用 @R*，深查和架构评审用 @R max。完整复核另算。',
     'GPT 全部不可用且确认无账号可换，首备 @W high，再备 @O*。这个顺序只管一般代码查错。',
     '每一处给出文件位置、触发方式和实际影响。', '请独立检查这次代码改动，只报能说明触发条件和影响的问题。', {
         'A': ('+*', '要读懂项目并确认问题能否触发，选 high。只核非代码清单才用 medium。'),
         'R': ('-*', '只缺主选时用 xhigh 做一般复核，复杂架构或深度复核回到 max。'),
         'W': ('1high', 'GPT 整家不能用时优先选它。与旧款 xhigh 相比，报出的缺陷更可靠，检出率接近，耗时也更短。'),
         'O': ('2*', '新版 high 也不能接时才接普通查错。旧款 xhigh 仍擅长发现问题，但在同组测试中误报更多。')}),
    (4, 'check', '照清单看图找错', '二选一就够。尺寸、溢出、裁切先让程序量，再用眼睛找漏字、错位和缺图。',
     '有争议的局部交 @A high 复看。看起来美不美另请 @O medium，不和查错混在一起。',
     '两家互为后备。只缺 @A 可用 @R medium，GPT 整家不可用且无号可换由 @N* 接。明确说 Gemini 额度多时优先 @N*。',
     '每项标明图中位置、要求和实际差异。', '按清单逐项看图，标出错字、挤字、缺图的位置，先不评价风格。', {
         'A': ('?check', '标准写得清楚，用 medium 逐一核对。只把争议位置交 high 重看。'),
         'R': ('-medium', '先选了 @A 又只缺这一款时，沿用清单核对的 medium。通常从两位主选中挑一位就够了。'),
         'N': ('?*', '看图查错可直接选 high。和另一家任选一位就能开工，无须重复看两遍。'),
         'W': ('!', '新一代识字定位有进步，但认得字和能否少报错是两件事。常规分工仍不让 Claude 承担整页找错。'),
         'O': ('!', '看图评审美和检查文字位置分开。过去对正常页有误报，这里不派它逐项找错。'),
         'S': ('!', 'Claude 不接整页看图找错。按固定步骤跑批量操作是另一种工作。'),
         'F': ('!', '推理强不能代替整页找错的实测。看图核对按 Claude 的限制执行。')}),
    (4, 'listen', '盲听与复听', '让没参与制作的人先听原音、报秒数，再给脚本，避免听着文字猜声音。',
     '单轨初筛可请 @H*。制作时 @A* 能先淘汰废轨，成片另找一位独立听。',
     '主选缺席时按任务选 @H* 或新对话的 @A*。两者都缺，只暂停需要听审的确认。',
     '给出原音中问题的秒数、听到的内容与对稿差异。', '先别看脚本，听一遍原音，报出有疑问的秒数，再对着脚本复听。', {
         'N': ('+*', '关键成品、粗剪和难辨原音都用 high 独立复听。先听后对稿，避免把波形正常当成听感正常。'),
         'H': ('-*', '可先筛单轨，也能在主选不可用时独立听成片。要保留原音和首次听到的秒点。'),
         'A': ('-*', '换全新对话才能独立复听。制作时自己的回听只用于筛废轨。')}),
    (3, 'search', '补搜与材料初读', '先把出处找齐、圈到原文，再让负责判断的人核实。只要摘原句时不必升档。',
     '纯字面摘录可用 medium。涉及多来源判断换 @A*，要求找全、核重要图表或音视频直接用 @N*。',
     '优先笔记本，允许时转台式机同档。适用入口都不能用，筛选与摘录可交 @W* 或 @A medium。',
     '保留链接、页码或时间点，并带必要的上下文。', '先补搜缺的来源，把相关原句、页码或时间点列出来，分开写清还缺什么。', {
         'H': ('+*', 'high 能快速圈出相关段落、页码和时间点。照字面摘录用 medium，关键事实另核。'),
         'W': ('-*', '快筛入口用不了时，可用 medium 从现有材料筛出原句和出处。'),
         'A': ('-medium', '只做摘录可按 medium 接手。需要把多份来源放在一起判断时由 high 负责。'),
         'N': ('~*', '遇到密集图表或影响结论的原音、视频，直接核原件与位置。')}),
    (3, 'layout', '齐料比较与版式初稿', '资料和数字都齐了，先把比较、分页和图表安排清楚，原负责人再核数字并定稿。',
     '需要新的创意方向、重要决策分析或终核事实时，换对应任务。不要用呈现分代替分析分。',
     '笔记本先做，允许时转台式机同型号同档。仍不可用，由原负责人按原分工完成。',
     '交付一版分页、图表和比较结构清楚的初稿。', '材料和数字都在这里，先排一版，保留每个数字的出处，重点放在比较和分页上。', {
         'H': ('+xhigh', '办公呈现项从 high 到 xhigh 有提升，适合材料齐全的比较稿、幻灯片和 PDF 的第一版。')}),
    (3, 'media', '图表、长文档与音视频取证', '重要结论要能回到原件中的那一页、那一格或那一秒。遗漏代价大时直接精读。',
     '多来源查证交 @A*。单件超出 512K 时先分段、转写或抽帧。金融研究、税务核算核对用 @N xhigh，Excel 建模用 @A*。',
     '主选缺席时按材料任选 @A* 或 @O*。无法直接读原音视频时先做转写或抽帧。',
     '逐条给出页码、单位、原句或时间点，并标出证据缺口。', '逐页核这份材料，关键数字标页码和单位，录音或视频标秒数，没法确定的单列。', {
         'N': ('+*', 'high 负责密集图表、需找全的长文档和重要影音证据。能直接读多种原件，比单一 PDF 分数更切题。'),
         'A': ('-*', '可接需要判断的材料，回原件复算数据、核对单位。做表格模型时由它主接。'),
         'O': ('-*', '缺主选时可接手有文字依据的分析，影音先整理出转写或关键帧。'),
         'H': ('!', '可做第一遍定位，但不独立终核关键数字和密集图表，不能把圈到页码当成已经查实。')}),
    (2, 'flow', '跨应用多步操作', '多个应用都能接入，且不用操作本人浏览器、桌面或大量终端命令时，优先看整条流程能否反复做完。',
     '必须用本人 Chrome、桌面或大量终端命令，直接选 @A*。已有执行人时保持同一现场。',
     '工具齐全才可接手，先 @W high，再 @A*。指定入口的验收不能跨入口替代。',
     '核实每个应用的结果和最后回执，指出没做完的步骤。', '把这几个应用间的步骤连起来做，最后逐项核回执，做不成的标明停在哪一步。', {
         'N': ('+xhigh', '多应用实测就在考连续操作。这里看同一任务五次都做成的比例，工具可用是前提。'),
         'W': ('1high', '主选不能接时，具备同样工具的 high 可以把整个流程接下来，减少逐步转手。'),
         'A': ('2*', '普通跨应用任务排第二后备。必须操作本人桌面、浏览器或重度使用终端时直接主接。')}),
    (4, 'batch', '标准化批处理', '流程和验收条件已经定好，优先让现成程序一次完成。需要 AI 重复执行时才按本行派。',
     '需要判断下一步或开发新代码时，改按多步操作或代码分工。Claude 安装验收仍等原入口。',
     '普通机械步骤可交 @A medium，需要读写代码时用 @A*。',
     '按相同标准执行，列清完成项和失败项。', '照这套固定步骤逐项处理，先用现成程序，最后列完成项和失败项。', {
         'S': ('+*', 'low 适合步骤明确的重复执行。只跑约定步骤和核结果，遇到新判断就换分工。'),
         'A': ('-medium/high', '无须读写代码的机械工作可用 medium 接，涉及代码再用 high。')}),
    (4, 'device', '双机实操验收', '要确认哪台电脑能用，就在那一台上操作。只读另一台传来的记录不能代验。',
     '只查路径或版本可用 medium。Claude 安装由 @S* 在原入口验，Antigravity 安装由原生 @H* 验。',
     '必须在指定电脑、应用和入口实操。专用入口连不上就等恢复，不能拿另一端的结果代替。',
     '注明执行设备、入口、实际型号和逐项结果。', '在指定的电脑上实际走一遍，写清在哪台机器、哪个应用验过，哪些还没验。', {
         'H': ('+high/medium', '笔记本实操优先选 high，台式机也可用。只核路径或版本用 medium。'),
         'S': ('~*', '仅负责 Claude 自身的安装验收，需留在原入口逐项实测。')}),
]


def routing_sha(roster):
    routing = roster["routing"]
    normal = {key: routing.get(key) for key in (
        'model_families', 'automation_roles', 'scenarios', 'profiles', 'basis', 'evals', 'current_generation_defaults',
        'effort_rule', 'astra_dispatch', 'owner_wording', 'quota_fallbacks', 'quota_refusals', 'model_unavailable',
    )}
    normal.update({key: roster[key] for key in ('image_generation', 'sound_generation')})
    hosts = roster.get('hosts', {})
    normal['hosts'] = {host: {key: hosts.get(host, {}).get(key) for key in keys} for host, keys in {
        'claude': ('owner_named', 'dispatchable', 'inherits_root'),
        'codex': ('root_openai',),
        'antigravity': ('root_gemini', 'browser', 'image_generation', 'sound_generation'),
    }.items()}
    data = json.dumps(normal, sort_keys=True, ensure_ascii=False, separators=(',', ':'))
    return sha256(data.encode('utf-8')).hexdigest()[:12]


def display(model):
    if model == 'gpt-6-luna':
        return 'Luna'
    if match := re.fullmatch(r'claude-([a-z]+)-(\d+(?:-\d+)*)', model):
        return match[1].title() + ' ' + match[2].replace('-', '.')
    if match := re.fullmatch(r'(?:gpt|gemini)-(?:(\d+(?:\.\d+)*)-)?([a-z]+)', model):
        return (match[2].title() + ' ' + (match[1] or '')).strip()
    return model


def fallbacks(role):
    if 'fallbacks' in role:
        return role['fallbacks']
    return [role['fallback']] if role.get('fallback') else []


def substitutions(roster):
    routing = roster['routing']
    families = routing['model_families']
    models = {key: families[name]['current_model'] for key, name in FAMILIES.items()}
    names = {key: display(model) for key, model in models.items()}
    names['GEMINI_HELIUM'] = re.sub('hydrogen', 'Helium', names['GEMINI_HELIUM'], flags=re.I)
    image = roster['image_generation']
    sound = re.sub(r'\s*\(([^()]*)\)', r'（\1）', roster['sound_generation']['preferred_model_label']).strip()
    jobs = routing['automation_roles']
    backups = sum(bool(fallbacks(role)) for role in jobs.values())
    total = len(ROWS) + 1  # 含按清单汇总的后台任务行
    actions = sum(bool(cells.get('U', ('',))[0]) for *_, cells in ROWS)
    names.update(IMAGE_PRIMARY=image['preferred_model_label'].strip(), IMAGE_FALLBACK=image['fallback_model_label'].strip(),
                 SOUND_PRIMARY=sound, SOUND_SHORT=sound.partition('（')[0].strip(), ROSTER_DATE=roster['updated_beijing_date'],
                 SCENE_COUNT=str(len(routing['scenarios'])),
                 JOB_COUNT=str(len(jobs)), JOBS_WITH_BACKUP=str(backups), JOBS_NO_BACKUP=str(len(jobs) - backups),
                 TASK_COUNT=str(total), ACTIONS=str(actions), DIRECT=str(total - actions))
    if not all(names.values()):
        raise ValueError('清单缺少型号或通道名称')
    return models, names


def table(kind, headings, rows):
    header = ''.join(f'<th scope="col">{name}</th>' for name in headings)
    body = []
    for i, (name, *fields) in enumerate(rows, 1):
        cells = ''.join(f'<td>{escape(field)}</td>' for field in fields)
        ident = f' id="scene-{i}"' if kind == 'scenarios' else ''
        body.append(f'<tr{ident}><th scope="row">{escape(name)}</th>{cells}</tr>')
    return (f'<table class="sheet {kind}"><thead><tr>{header}</tr></thead>\n<tbody>\n'
            + '\n'.join(body) + '\n</tbody></table>')


def scenes(routing):
    rows = []
    seen = set()
    for entry in routing['scenarios']:
        title = entry['scenario']
        key = next((key for key in SCENES if title.startswith(key)), None)
        if not key or key in seen:
            raise ValueError(f'场景新增、改名或重复，需核对第 {len(rows) + 1} 条')
        seen.add(key)
        title = {'正式': '高风险正式书面材料', '凡是看得见': '生成或编辑静态画面',
                 'Fable 主持': '@F 主持时的闭卷知识题'}.get(key, title)
        rows.append((title, *SCENES[key]))
    if seen != SCENES.keys():
        raise ValueError('场景数量有变，需核对公开摘要')
    return table('scenarios', ('场景', '主接与档位', '切换与后备', '为什么这样分'), rows)


# 后台任务按清单逐项取主选与有序后备。交互区复用「全部依据」的表，不把不同任务画成同时派发。
JOB_WHY = {
    'auto-repair': '要在实际环境修复和复测，不能只读日志。',
    'auto-repair-verify': '另开对话独立确认原故障消失，避免照抄修复者的判断。',
    'message-review': '主选接不了就按顺序找后备，跳过暂停或确认不可用的厂商，只接着办剩下的消息。',
    'translator': '合并长对话里的补充和纠正，保留原话供核对。',
    'weekly-rules': '跨多份约定检查矛盾，不能只看最后一处修改。',
    'weekly-cross': '查同一改动在不同项目中有没有漏接。',
    'weekly-laptop': '需在笔记本现场检查，另一台电脑的结果不能代替。',
    'weekly-mcp': '程序先找变化，再由能实际调用电脑工具的人判断。',
    'ai-commitments': '到点还要动手执行，最后核对回执。',
    'ai-commitments-analysis': '要综合多个来源，回到材料核对结论。',
    'ai-commitments-command': '命令由程序执行，这里只读回执。',
    'owner-condition-review': '@A 读回执、改提醒用 medium，亲自做网站多步恢复才用 high。登录每轮只试首个可用者，已有执行人不重复派。',
    'excerpt': '首句自带对象与结论兼作横幅，主选单次报错、超时或不可用时热切后备，全链不可用或超时才交原文。',
    'cleanup-judgment': '先对照路径、底线和项目依赖判能不能清，拿不准的留待人工或移待删区。',
}


def automation(routing, names):
    aliases = {FAMILIES[k]: a for a, k in KEYS.items()}
    primary, backup, rows = {}, {}, []

    def describe(job, role, group, rank=0):
        alias = aliases[role['model_family']]
        level = role['effort']
        group.setdefault(alias, {}).setdefault(level, {}).setdefault(rank, []).append(job)
        return names[KEYS[alias]] + ' ' + level

    for code, role in routing['automation_roles'].items():
        label, purpose = JOBS[code]
        main = describe(label, role, primary)
        other = ' → '.join(describe(label, choice, backup, rank)
                           for rank, choice in enumerate(fallbacks(role), 1))
        if not other:
            other = '未设 · 超时交原文' if code == 'excerpt' else '未设 · 等恢复'
        rows.append((label, purpose + '。' + JOB_WHY[code], main, other))
    cells = {}
    for alias in primary.keys() | backup.keys():
        notes = []
        for group in (primary, backup):
            for level, ranks in group.get(alias, {}).items():
                for rank, jobs in ranks.items():
                    kind = f'第 {rank} 顺位后备' if rank else '主选'
                    notes.append(f'用 {level} 档担任{"、".join(jobs)}的{kind}。')
        levels = '/'.join(primary.get(alias, {}))
        other = '/'.join(backup.get(alias, {}))
        cells[alias] = (('=' + levels if levels else '-' + other), ''.join(notes), other if levels else '')
    row = (4, 'jobs', f'无人值守后台（{len(rows)} 项）', '各项独立到点运行。每一项只找自己的主选，下表列出每项的安排。',
           '条件复核由 @A 读回执用 medium，亲自操作网站完成多步恢复才升 high。已有执行人就不另派。',
           '主选不可用就按表从左到右找后备，跳过暂停或确认不可用的厂商。未设后备或全都不可用才提醒并暂挂。谁先恢复谁接续，主选恢复后自动切回，已办的不重做。不随对话换号。短摘要主选单次出错、格式不对或超时会热切后备，全链不可用或超时才交原文。',
           '逐项记录实际执行、卡点和恢复结果。', '列出这项后台任务由谁接、何时换人，再给最近一次实际运行的结果。', cells)
    return table('automation', ('自动任务', '负责什么，为什么这样派', '主选型号与档位', '有序后备（从左到右）'), rows), row


KINDS = {
    '+': ('main', '主接', ''), '~': ('assist', '按需协同', ''),
    '1': ('alt', '第一后备', '备1 '), '2': ('alt', '第二后备', '备2 '), '3': ('alt', '第三后备', '备3 '),
    '-': ('alt', '按条件接手', '备 '), '?': ('branch', '任选其一', '任选 '),
    '=': ('branch', '按任务分派', '分项 '), '!': ('ban', '禁区', ''),
}


COLUMNS = {
    'W': ('auto', '不操作登录态 Chrome 与桌面浏览器。不接看图找错。高价值分析、产品文案评审与按图修旧页仍留 @O。'),
    'O': ('report', 'Claude 主持不亲做后端或操作浏览器。审美与看图找错分开。'),
    'S': ('batch', '不派分析和代码施工，不能代验其他宿主。'),
    'F': ('hard', '本人点名或说「Claude 额度多」时按场景放行，默认 high。指定 max、极难题或 high 答错才升档。点名只管当次。'),
    'A': ('new', '正常分工不接普通旧页按图修错。max 只有根主持能按指定依据派发。'),
    'R': ('sol', '常规开发、多步操作用 xhigh，写清改法的小单用 medium。复杂设计、深层排障、架构评审、深度复核与 3D 用 max。指定型号或 @A max 不能自动替代。'),
    'L': ('image', '不做推理、规划或润色，不改生图提示。'),
    'N': ('read', '常规分工不做最终审美判断。只读诊断单不改文件。'),
    'H': ('draft', '不写代码、不做重系统维护或跨机运维主导与最终决策，不独立终核数字和专业 PDF。'),
}


def efforts(routing):
    """有结构化默认档的直接取清单。专项分档按场景设置，并对照宿主可用档。"""
    families = routing['model_families']
    defaults = routing['current_generation_defaults']
    levels = {a: families[FAMILIES[key]]['default_effort'] for a, key in KEYS.items()}
    levels['A'] = defaults['gpt_build']['effort']
    levels['M'] = defaults['review_checklist']['effort']
    return levels


# 留白表示该行未指定。只说明选人依据与该列平时的任务，不把未测的能力写成短板。
USUAL = {
    'W': '它常接日常稿、独立改码和纯技术实现。',
    'O': '它常接重要分析、视觉构思与按截图修旧页。',
    'S': '它主要照固定步骤批量执行，另验收 Claude 安装。',
    'F': '它要本人点名或明确放宽 Claude 用量才按场景考虑。',
    'A': '它常接终端操作、代码实施和事实核验。',
    'R': '它通常接替缺席的 GPT 主选，按原任务选档。',
    'L': '它只转交画面和做短摘要后备，不做复杂判断。',
    'N': '它常接多媒体核对、跨系统查因与多应用操作。',
    'H': '它常做初读、初稿、短摘要和指定设备的实操验收。',
}
# 需要补充条件的路线用文字交代，其他顺序一律从同一组徽标生成。
PLANS = {
    'jobs': ('按项分派', '每项只派一位主选，逐项看下表。'),
    'draft': ('主笔缺席时', '【@W*】 → 普通稿【@A*】 / 密集图表和影音【@N*】'),
    'search': ('初读接手', '【@H*】 → 摘录可选【@W*】或【@A medium】'),
    'trace': ('分情况选档', '【@N high】查因 / 【@N xhigh】超大项目或独立读库 → 【@A*】修复复验'),
    'review': ('按缺席范围', '【@A*】 → 仅缺此款【@R*】 / GPT 无号可换【@W high】 → 【@O*】'),
    'backend': ('按缺席范围', '【@A*】 → 仅缺此款【@R*】 / GPT 无号可换【@W high】'),
    'batch': ('机械 / 代码', '【@S*】 → 【@A medium】机械 / 【@A high】读写代码'),
    'browser': ('按缺席范围', '【@A*】 → 仅缺此款【@R medium】单页 / 【@R xhigh】多步。GPT 无号可换仅网页可选【@N*】'),
    'layout': ('先后顺序', '【@H xhigh】出初稿 → 原负责人核对定稿'),
    'device': ('实操优先', '笔记本优先【@H*】，仅核路径或版本【@H medium】。专用入口另验'),
}
# 保留第 04 节旧入口。这里只关联同题的实测，主选依据和完整比较从 EVIDENCE 生成。
METRICS = {('front', 'W'): 'new', ('front', 'A'): 'new', ('reader', 'O'): 'reader',
           ('fix', 'O'): 'fix', ('media', 'A'): 'fact', ('review', 'A'): 'code',
           ('report', 'O'): 'report', ('trace', 'N'): 'read', ('batch', 'S'): 'batch',
           ('layout', 'H'): 'draft', ('backend', 'R'): 'sol', ('edit', 'W'): 'auto'}


def plan(topic, badges):
    if topic in PLANS:
        return PLANS[topic]
    leads = badges.get('+', [])
    if len(leads) > 1:
        return '同时派出', ' ＋ '.join(leads)
    if '?' in badges:
        return '二选一', ' 或 '.join(badges['?'])
    if '-' in badges and '1' not in badges:
        return '按条件接手', leads[0] + ' → ' + ' 或 '.join(badges['-'])
    return '接手顺序', ' → '.join((f'备 {key} ' if key != '+' else '') + label for key in '+123' for label in badges.get(key, []))


def matrix(job_row, names, routing, levels):
    headers = []
    for alias, key in KEYS.items():
        name = escape(names[key])
        fact, limit = COLUMNS[alias]
        headers.append(f'<th scope="col"><button type="button" data-column="{alias}" '
                       f'data-fact="ev-{fact}" data-limit="{escape(limit)}" data-level="{levels[alias]}" aria-pressed="false">{name}</button></th>')
    html = ['<tr>' + ''.join(headers) + '</tr></thead><tbody>\n']
    for category, topic, title, why, change, fallback, result, say, cells in (*ROWS, job_row):
        content, badges = [], {}
        action, reason = cells.get('U', ('', '这一步由 AI 自理，通常不用本人操作。'))
        owner = f'<span class="owner">{escape(action)}</span>' if action else ''
        label = escape(f'{title} · 本人 · {action or "通常由 AI 自理"}')
        content.append(f'<td><button type="button" data-reason="{escape(reason)}" data-role="{action or "AI 自理"}" '
                       f'aria-label="{label}" aria-pressed="false">{owner}</button></td>')
        for alias, key in KEYS.items():
            extra = level = badge = ''
            role = '通常不派'
            reason = '常规清单未指定它接这一项。' + USUAL[alias] + '留白不表示能力较差或禁止使用。'
            if alias == 'W' and topic in ('reader', 'ideas', 'report', 'beauty'):
                reason = {
                    'reader': '没有两代 Opus 在同一批中文稿上的试读对照，暂时沿用原主选。',
                    'ideas': '新版 xhigh 的办公呈现分较高，旧款同档分析分较高。构思重视取舍，沿用旧款。点子新意未分胜负。',
                    'report': '新版 xhigh 在办公呈现上更强，分析分落后同档旧款。重要报告先看论据和分析。',
                    'beauty': '新版没有预测本人审美偏好的同档对照，暂未替换原来的独立评图人。',
                }[topic]
            if alias in cells:
                spec, reason, *backup = cells[alias]
                mark = spec[0]
                kind, role, prefix = KINDS[mark]
                level = spec[1:].replace('*', levels[alias]).replace('check', levels['M'])
                allowed = routing['model_families'][FAMILIES[key]]['wrapper']['allowed_efforts']
                if level and not set(level.split('/')).issubset(allowed):
                    raise ValueError(f'{title}：{names[key]} 不支持 {level}')
                if mark == '+' and sum(s[0].startswith('+') for a, s in cells.items() if a != 'U') > 1:
                    role = '同时派出'
                badges.setdefault(mark, []).append(f'【@{alias} {level}】')
                badge_text = (level or "✕").replace("/", "/<wbr>")
                badge = f'<span class="{kind}">{prefix}{badge_text}</span>'
                if backup and backup[0]:
                    extra += f' data-backup="{escape(backup[0])}"'
                if fact := METRICS.get((topic, alias)):
                    extra += f' data-fact="ev-{fact}"'
            label = escape(f'{title} · {names[key]} · {role} {level}'.strip())
            content.append(f'<td><button type="button"{extra} data-role="{role}" data-effort="{level}" '
                           f'data-reason="{escape(reason)}" aria-label="{label}" aria-pressed="false">{badge}</button></td>')
        mode, route = plan(topic, badges)
        html.append(f'<tr data-category="{category}" data-proof="{topic}" data-plan="{mode}" data-route="{escape(route)}" '
                    f'data-say="{escape(say)}" data-change="{escape(change)}" data-fallback="{escape(fallback)}" data-result="{escape(result)}">')
        html.append(f'<th scope="row"><button type="button" data-row data-reason="{escape(why)}" aria-pressed="false">{title}</button></th>')
        html.extend(content)
        html.append('</tr>\n')
    return ''.join(html) + '</tbody>'


def copy_matrix(grid):
    columns = [b.get_text() for b in grid.select('[data-column]')]
    lines = ['任务｜' + '｜'.join(columns), '本人留白通常由 AI 自理，型号留白表示平时不派。多枚实心一起派，任选只派一家。编号只在符合接手条件时适用，GPT 整家不可用先确认没有备用账号。']
    for b in grid.select('[data-column]'):
        level = ' · 默认 ' + b['data-level'] if b.has_attr('data-level') else ''
        lines.append(b.get_text() + level + '｜' + b['data-limit'])
    for row in grid.select('tbody tr'):
        lines.append(row.th.get_text() + '｜' + row.th.button['data-reason'])
        lines.append(row['data-plan'] + '｜' + row['data-route'])
        for name, cell in zip(columns, row.find_all('td')):
            if cell.button['data-role'] != '通常不派':
                lines.append(name + '｜' + cell.button['aria-label'].split(' · ')[-1] + '｜' + cell.button['data-reason'])
        lines.append('切换｜' + row['data-change'] + ' 后备｜' + row['data-fallback'] + ' 交付｜' + row['data-result'])
    return '\n'.join(lines)


# 评测只适用于记录里的型号。任一参评者换代时，撤下这一组的比较、图条和引申结论。
TESTED = dict(W='claude-opus-5-6', O='claude-opus-5-5', S='claude-sonnet-5-6', F='claude-fable-5-2',
              A='gpt-6.3-astra', R='gpt-6.2-sol', L='gpt-6-luna', N='gemini-4-neon', H='gemini-helium')


def evidence_cards(models, routing):
    # 来源指向表内原场景，清单换序时随新的顺序定位。
    scenes = {prefix: f'scene-{i}' for i, record in enumerate(routing['scenarios'], 1)
              for prefix in SCENES if record['scenario'].startswith(prefix)}
    cards = []
    for key, ev in EVIDENCE.items():
        rows = ev['rows']
        rule, reason, limit = DECISIONS[key]
        if key == 'jobs':
            anchor = 'job-list'
        elif key == 'device':
            anchor = scenes['笔记本和台式机']
        else:
            anchor = next(ref for prefix, ref in scenes.items() if rule.startswith(prefix))
        tested = {row[0] for row in rows} | set(re.findall(r'@([WOSFARLNH])', str((ev, reason, limit))))
        if any(TESTED[a] != models[KEYS[a]] for a in tested):
            cards.append(f'<div data-proof-id="{key}" data-source="型号已变更">'
                         '<div class="proof-brief"><h5>待补同题对照</h5><p>型号已换代，旧分数不套用到新型号。</p></div>'
                         '<div class="proof-full"><p>分工按当前清单，实测待更新。</p></div></div>')
            continue
        lines = []
        for alias, level, *values in rows:
            attrs = f'data-model="{alias}" data-effort="{level}"'
            name = f'@{alias} {level}'
            # 百分比直接在数值格内标出比例，同一份数据用于单项和通读。
            values_html = ''
            for value in values:
                bar = f' class="rate" style="--rate:{value}"' if re.fullmatch(r'\d+(?:\.\d+)?%', value) else ''
                values_html += f'<td{bar}>{escape(value)}</td>'
            lines.append(f'<tr {attrs}><th scope="row">{name}</th>{values_html}</tr>')
        brief = [f'<p>{escape(ev["brief"])}</p>']
        full = []
        if lines:
            heads = ''.join(f'<th scope="col">{escape(x)}</th>' for x in ('型号与档位', *ev['head'], '怎么用'))
            full.append(f'<table class="proof-table"><thead><tr>{heads}</tr></thead><tbody>{"".join(lines)}</tbody></table>')
        missing = '「—」表示该档缺可比数据。' if '—' in str(rows) else ''
        full.append(f'<p>{missing}{escape(ev["detail"])}</p>')
        if ev['links']:
            urls = ''.join(f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">{escape(title)}</a>'
                           for title, url in ev['links'])
            full.append(f'<div class="proof-links">{urls}</div>')
        cards.append(f'<div data-proof-id="{key}" data-source="{escape(ev["source"])}" '
                     f'data-scene="{anchor}" data-rule="{escape(rule)}" data-why="{escape(reason)}" data-limit="{escape(limit)}" '
                     f'data-kind="{escape(ev["kind"])}">'
                     f'<div class="proof-brief">{"".join(brief)}</div><div class="proof-full">{"".join(full)}</div></div>')
    return '\n'.join(cards)


NOTICE = '以下为口令示例，仅供参考，不代表已下达或授权。'


def copy_section(match):
    soup = BeautifulSoup(match[1], 'html.parser')
    soup.h2.decompose()
    for button in soup.select('.relay button[data-demo]'):
        scene = soup.select_one('.dual-scene.' + button['data-demo'])
        scene.insert(0, '【' + button.get_text(strip=True) + '】\n')
    for node in soup.select('[data-no-copy]'):
        node.decompose()
    if soup.select_one('.commands, .slash, .relay'):
        soup.insert(0, NOTICE + '\n')
    for grid in soup.select('.matrix'):
        grid.replace_with(copy_matrix(grid))
    for svg in soup.select('svg'):
        if not svg.desc:
            raise ValueError('图解缺少文字说明')
        svg.replace_with(svg.desc.get_text(strip=True) + '\n')
    for link in soup.select('a[href]'):
        link.append('（' + link['href'] + '）')
    for note in soup.select('h3 small, h4 small'):
        note.insert_before(' · ')
    for cell in soup.select('td, th, time, dt, .thresholds b, .alerts code, .overview b, .surfaces b, .rights h4 span, .clock-bars > *, .links a, .quick-links a'):
        cell.insert_after('｜')
    for block in soup.select('h3, h4, p, li, summary, tr, caption, dd, div, figcaption, figure, br, .metric, .overview a, .surfaces span'):
        block.insert_after('\n')
    lines = (line.strip().rstrip('｜') for line in soup.get_text().splitlines())
    text = '\n'.join(filter(None, lines))
    return match[0].replace('{{COPY_TEXT}}', escape(text).replace('\n', '&#10;'), 1)


def validate_template(template):
    # 时间尺写秒数，型号、插件及版本只认清单。只检查图中文字与属性，不把坐标当作型号。
    diagrams = BeautifulSoup(template, 'html.parser').select('svg')
    if len(diagrams) != 4:
        raise ValueError('需要四幅图解')
    for svg in diagrams:
        labels = [svg.get_text(), *(str(v) for tag in (svg, *svg.find_all()) for v in tag.attrs.values())]
        for label in labels:
            text = re.sub(r'{{\w+}}|@[WOSFARLNH]\*?', '', label)
            if re.search(r'Opus|Sonnet|Fable|Astra|(?<![a-z])Sol(?![a-z])|Luna|Neon|Helium|Hydrogen|'
                         r'GPT[- ]|Gemini\s*\d|Claude[- ]\d|Nano\s*Banana|OpenAI Sound|audiogen|Lyria', text, re.I):
                raise ValueError('SVG 型号须用清单占位符')
        words = ' '.join([svg.get('aria-label', ''), *svg.stripped_strings])
        if re.search(r'\d+\.\d+(?![\d]| *(?:s\b|秒))', words):
            raise ValueError('SVG 禁止写死型号版本')


def validate(body):
    doc = BeautifulSoup(body, 'html.parser')
    sections = doc.select('section')
    if len(sections) != 5 or len(doc.select('svg')) != 4:
        raise ValueError('需要五节、四幅图解')
    for diagram in doc.select('svg'):
        if not diagram.get('aria-label', '').strip() or not diagram.desc or not diagram.desc.get_text(strip=True):
            raise ValueError('图解缺少名称或文字说明')
    if re.search(r'{{|}}|@[A-Z]|hydrogen|temporary|暂停外派|临时分工|免费调研|免费深研|Lyria|video-scaffold|'
                 r'chinese-asr|法院|机关|data-compare-switcher|不再|我可能这样说|我会看到|留神：|真实脾气|'
                 r'抓偷懒|晚点提(?!醒)|同一颗按钮|这就是为什么不只用一家模型|四扇门|'
                 r'(?<![a-z])[A-Z]:[\\/]', body, re.I) or any(w in body for w in review_words('guide')):
        raise ValueError('正文仍含未替换字段、非公开用语或禁用措辞')
    quotes = {'我知道了', '这场只给我看', '改成我一步步给方向', '我问的是…… / 不是……'}
    for section in sections:
        copied = section.get('data-copy-text', '')
        if not copied.strip() or (section['id'] in ('async-console', 'changelog-appendix') and not copied.startswith(NOTICE)):
            raise ValueError('逐节复制稿或口令示例声明缺失')
        del section['data-copy-text']
        for code in section.select('.gates code, .commands code, .strip code'):
            if code.get_text() in quotes:
                copied = copied.replace(code.get_text(), '', 1)
                code.decompose()
        if '我' in copied:
            raise ValueError('口令之外的复制稿须用第三人称')
    # 每行的示例口令供本人单独复制，不属于第三人称的正文与逐节复制稿。
    for row in doc.select('.matrix tr[data-say]'):
        del row['data-say']
    if '我' in str(doc):
        raise ValueError('口令之外的正文须用第三人称')
    available = {p['data-proof-id'] for p in doc.select('[data-proof-id]')}
    if any(row['data-proof'] not in available for row in doc.select('.matrix tr[data-proof]')):
        raise ValueError('任务缺少对应依据')
    evidence = doc.select('#evidence-details .metric[id^="ev-"]')
    ids = {item['id'] for item in evidence}
    linked = {b['data-fact'] for b in doc.select('.matrix [data-fact]')}
    if len(ids) != 13 or len(doc.select('[id^="ev-"]')) != len(ids) or linked != ids:
        raise ValueError('矩阵与实测依据须逐项对应')


def bind_evidence(template, models):
    # 仅解析实测区，不重新序列化整页，以保留 SVG 的 viewBox 等大小写。
    bound, stale = set(), set()

    def bind(match):
        block = BeautifulSoup(match[0], 'html.parser')
        for tag in block.select('.metric'):
            pair = [(tag['data-model'], tag['data-evidence-for'])]
            if tag.has_attr('data-compare') or tag.has_attr('data-compare-for'):
                pair.extend(zip(tag['data-compare'].split(','), tag['data-compare-for'].split(','), strict=True))
            bound.update(key.strip() for key, _ in pair)
            if any(models[key.strip()] != snapshot.strip() for key, snapshot in pair):
                stale.add(tag['id'])
                tag.string = '型号已换代，待补新一代实测'
        return str(block)

    template = re.sub(r'<div class="basis-section" id="evidence-details".*?<!-- end evidence-details -->', bind, template, flags=re.S)
    if bound != FAMILIES.keys():
        raise ValueError('实测依据缺少型号绑定')

    def summary(match):
        return '同题比较待更新。' if stale.intersection(match[1].split()) else match[2]

    return re.sub(r'<span data-requires="([^"]+)">(.*?)</span>', summary, template, flags=re.S)


def render(template, roster):
    validate_template(template)
    routing = roster['routing']
    models, values = substitutions(roster)
    jobs, last = automation(routing, values)
    levels = efforts(routing)
    filters = ''.join(f'<button type="button" data-group="{i}" aria-pressed="{str(not i).lower()}">{title}</button>'
                      for i, title in enumerate(CATEGORIES))
    body = bind_evidence(template, models)
    blocks = dict(MATRIX=matrix(last, values, routing, levels), AUTOMATION=jobs, SCENARIOS=scenes(routing),
                  FILTERS=filters, PROOFS=evidence_cards(models, routing), COPY_TEXT='{{COPY_TEXT}}')
    body = re.sub(r'{{(\w+)}}', lambda m: blocks.get(m[1], m[0]), body)
    body = re.sub(r'{{(\w+)}}', lambda m: escape(values[m[1]]) if m[1] != 'COPY_TEXT' else m[0], body)

    def model(match):
        alias, level = match.groups()
        return escape(values[KEYS[alias]] + (' ' + levels[alias] if level else ''))

    body = re.sub(r'@([WOSFARLNH])(\*)?(?![a-zA-Z])', model, body)
    body = re.sub(r'<section\b[^>]*>(.*?)</section>', copy_section, body, flags=re.S)
    validate(body)
    return body


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--roster', type=Path, default=os.environ.get('WLY_MODEL_ROSTER')
                     or r'E:\.agents\config\model-roster.json')
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--accept-routing', action='store_true')
    args = cli.parse_args()
    roster = json.loads(args.roster.read_text('utf-8-sig'))
    _, values = substitutions(roster)
    body = render((HERE / 'template.html').read_text('utf-8'), roster)
    guide = json.loads((HERE / 'guide.json').read_text('utf-8-sig'))
    # 手册的其他章节可能比清单晚核对，保留较新的日期。
    guide['updated_at'] = max(guide['updated_at'], values['ROSTER_DATE'])
    current = routing_sha(roster)
    previous = guide.get('roster_routing_sha', '未登记')
    if args.accept_routing:
        guide['roster_routing_sha'] = current
    stale = []
    for name, content in [('body.html', body), ('guide.json', json.dumps(guide, ensure_ascii=False, indent=2) + '\n')]:
        path = HERE / name
        if path.exists() and path.read_text('utf-8') == content:
            continue
        if args.check:
            stale.append(name)
        else:
            path.write_text(content, encoding='utf-8', newline='\n')
    message = '需同步 ' + ', '.join(stale) + '\n' if stale else ''
    if previous != current and not args.accept_routing:
        message += f'本机清单正常分工已变动（{previous} → {current}），请复核正文后再运行 --accept-routing 刷新指纹\n'
    if message:
        cli.exit(1, message)
    print(f"{values['ROSTER_DATE']} · {values['OPUS_56']} / {values['OPUS_55']} · body.html 和 guide.json 与清单一致")


if __name__ == '__main__':
    main()
