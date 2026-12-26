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
# 短键只在编排稿内使用。列顺序与家族分组一致。数字只绑定当次实测的完整型号。
FAMILIES = {
    'OPUS_56': 'opus_56', 'OPUS_55': 'opus', 'SONNET': 'sonnet', 'FABLE': 'fable',
    'ASTRA': 'astra', 'SOL': 'sol', 'LUNA': 'luna',
    'GEMINI_NEON': 'gemini_neon', 'GEMINI_HELIUM': 'gemini_hydrogen',
}
KEYS = dict(zip('WOSFARLNH', FAMILIES))
CATEGORIES = ('全部', '写作与策划', '代码与前端', '读料与排障', '审校与后台')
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
    'excerpt': ('短摘要', '把程序记录压成一句话'),
}

# 清单中的场景有长段内部操作说明，以题名匹配公开摘要，不按数组下标取。
# 每条保留主选、切换和后备。@ 表示按该家族读取的当代型号。
SCENES = {
    '听懂需求': ('根主持把关', '短答直接给结论。长稿可派起草，根主持定稿，不换主持。'),
    '想设计': ('同题同材料，@O*、@A*、@N*、@H xhigh 各自提一案。', '重大方向 @N、@A 升 xhigh。重大技术题无重做风险时 @A 可用 high。分歧尖锐或明显互补才挑两路互看一次。缺一路其余照做。'),
    '读懂人的话': ('根主持直接读。大工程另有 AI 从对话中整理需求', '材料过长才派 @H* 圈原文，字面摘录 medium。不可用改 @W*。'),
    '规则和约法': ('根主持定稿。材料多由 @W* 起稿', '完整分析交 @O*。不可用选 @N* 或 xhigh，再选 @A*。'),
    '写给本人': ('日常 @W*，高价值分析 @O*，齐料对比初稿 @H xhigh', '短稿主持直写。指定 Gemini 润色交 @H*，确因额度被拒可转 @O medium。Claude 缺席用 @A*，图表影音交 @N*。'),
    '正式': ('高风险正式书面材料由 Claude 根主持或 @O* 主笔', '错过法定期限无法补救，动笔前由根主持派 @A max 做一次核心构思。正文后备 @N xhigh 或 high。本人最终确认前由 @A* 独立核对原件、事实与条文。'),
    '凡是看得见': ('{{IMAGE_PRIMARY}} 由 Codex 直出或 @L* 转交。{{IMAGE_FALLBACK}} 由 Antigravity 直出或 @N* 转交。', '重要正式成品和本人明说要惊艳的设计，同一构思默认两家各出一张。自动接替另见第 04 节。动态数据和精密排版可用代码。'),
    '抠图': ('优先保留原图时首选 {{IMAGE_FALLBACK}}，明确能改和要保留的区域。', '局部返修只改错处。对外证据用原件。系列图沿用定稿风格。'),
    '表情包': ('@L* 转 {{IMAGE_PRIMARY}} 出 6 格图，@A medium 拼装。', '多帧沿用首图作参照。拼装后备 @R medium。原生动图由 @A* 操作 ChatGPT 网页。'),
    '声音生成': ('Codex 直调 {{SOUND_PRIMARY}}，其他入口派 @A* 生成、初听与精修。', '复杂音效或对时要求高时分轨混音。生成服务不可用时先问备用账号，再找本地素材，缺口标出时间段。'),
    '听音查错': ('关键成品、视频粗剪与疑难原音复听交未参与的 @N*（先盲听报秒再对稿）', '初筛可用 @H* 或生成当下由 @A* 拦硬伤。不可用换 @H* 或全新 @A*，均缺则停终签。'),
    '要惊艳': ('开放视觉由 @A xhigh、@O*、@H xhigh 各提一个构思。明说要惊艳才加 @N xhigh，@A 升 max。', '先核文字去重，再各出代表图。两家并出时每家一张。惊艳构思至少三路才免问。选图后 @A xhigh 做样板，后备 @O*。纯文案只交 @O* 一人主笔。'),
    '写代码': ('@A* 常规与终端，xhigh 新前端。独立非前端改仓与复杂实现 @W*', '常规后备 @R*，深层排障与 3D 换 @R max。纯技术换手 @W high、最后一试 max。按图修旧页 @O*。跨系统查因与独立读库交 @N* / xhigh。'),
    '要先定方案': ('本人定方向，@A* 设计架构。独立构思按头脑风暴场景', '疑难设计 @A xhigh。单型号不可用回 @R max，GPT 不可用纯技术选 @W high。'),
    '有失败条件': ('@A* 先查，疑难方案可直接 xhigh', '排除环境等干扰后按实测升级。深层排障后备 @R max，纯技术排障可用 @W high。'),
    '查资料': ('日常综合和专业医疗与保健资料解读 @W*，齐料对比 @H xhigh，采集查证 @A*，机械摘录 medium。', '上网补搜 @H*。图表影音 @N*，金融研究、税务核对和独立读大库 @N xhigh。@A 不可用回 @R 对应档。'),
    '操作电脑': ('@A* 走指定设备与本人 Chrome。免登录公开页和本地预览，Antigravity 可用内置浏览器自查。', '后备 @R medium 读单页、xhigh 多步。无可换账号且能重做，Chrome 可走命令行后备。'),
    '照清单': ('程序先量，再交 @A medium 或 @N*', '互为后备。争议处 @A* 复看，审美单交 @O medium。'),
    '内容已定': ('@H xhigh 出分页、图表、常规对比初稿', '笔记本优先，允许时台式机同档接。仍不可用由原负责人完成。'),
    '文档、图文': ('@A medium 核清单、high 深查。@O medium 试读', '密集图表与音视频 @N*。读者后备 @N* 再 @A*，常规纯文字对照后备 @W*。'),
    '复核': ('对不对交 @A*（清单 medium），高危完整复核根派 @A max。非 Claude 方案纯技术交 @W high，产品体验交 @O*', 'Claude 方案交 @A*（重大 xhigh），第三家 @N*。GPT 不可用或本人明确排除 @A，且改动可回退时，完整复核才可交 @W max。'),
    '笔记本和台式机': ('笔记本实操验收优先 @H*，台式机也可用。只核路径或版本可用 medium。', '在要求的电脑和应用上实操。远程操作指定电脑可以，只读材料筛选不能代验。专属入口按各自分工。'),
    '复杂自动化': ('跨应用多步流程首选 @N xhigh。需本人 Chrome、桌面或重代码终端交 @A*', '原负责人继续。跨应用后备 @W high，再回 @A*，专属入口照原场景。'),
    '批量标准化': ('固定步骤交 @S*，程序能一次完成则直接执行', '后备 @A medium，需读写代码升 high。指定入口验收例外。'),
    'Claude 装': ('@S* 对照安装清单', '限定 Claude 原入口与同型号同档，缺失等恢复。'),
    'Antigravity 内': ('@H* 筛多份材料，字面摘录 medium', '保留原位置与上下文。不可用改 @W* 或 @A medium，需判断用 @A*。'),
    'Antigravity 装': ('原生子代理 @H*', '只核路径、版本 medium。等指定入口恢复，不跨端代验。'),
}

# (类别，任务，切换条件，后备，交付标准，单元格)。+ 默认、~ 协同/后备、! 禁区。
# * 取家族或角色默认档，check 取清单复核档。U 为本人动作，省略即 AI 自理。
ROWS = [
    (1, '日常起稿与资料分析', '短答由根主持直写。齐料常规对比初稿可用 @H xhigh。高价值分析改 @O*。', '@A*。密集图表用 @N*。',
     '给出结论、原文位置和未查实处，根主持定稿。', {
         'W': ('+*', '日常稿、规则初稿、综合资料分析和专业医疗与保健资料解读交 @W*。重要判断另派。'),
         'A': ('~*', '主笔缺席时接手日常写作与分析，逐项对照原材料。'),
         'H': ('~xhigh', '材料已齐的常规对比分析可先由笔记本起初稿，原负责人核数字定稿。')}),
    (4, '读者试读与看图审美', '另开未参与的对话。两版换序再看，不透露作者。', '试读先 @N* 再 @A*。审美只转 @N*，仍缺先验可量项，观感等复看。',
     '标出读不懂的位置或画面差异。根主持筛出需要本人取舍的地方。', {
         'U': ('选风格', 'AI 先校对，再隐藏作者、调换顺序。本人看两版差异，选读感和外观。'),
         'O': ('+medium', '只评读感和美感。英语脚本写作只给试读作旁证，审美没有同题分。', 'reader'),
         'N': ('~*', '试读或审美缺人时接手。平时只按要求查可核实的错。')}),
    (2, '非前端改仓与跨应用自动化', '现有仓库独立非前端改码与复杂实现交 @W*。工具齐全且不依赖本人 Chrome、桌面操作和重代码终端时，跨应用流程首选 @N xhigh。其余交 @A*。', '独立改码后备 @A*。跨应用流程后备 @W high 再回 @A*。GPT 不可用时技术最后一试交 @W max。',
     '交付可运行改动和实际结果，原执行者负责修正。', {
         'U': ('定范围', '本人划定改动范围。AI 拆步骤、调工具，交实际运行结果。'),
         'W': ('+* ~high/max', 'medium 主接现有仓库独立非前端改码、修 bug 与复杂实现。high 作纯技术与跨应用流程后备。GPT 整体缺席时，max 可作技术末选。', 'auto'),
         'A': ('+*', '主接需本人 Chrome、桌面或重代码终端的多步流程，并在 Claude 不可用时接手独立非前端改码。'),
         'N': ('+xhigh', '首选承担工具齐全、不依赖本人 Chrome、桌面操作和重代码终端的跨应用多步流程。')}),
    (1, '高价值分析、正文与重大方案', '有真取舍时四路独立构思。重大方向升档，分歧尖锐或明显互补才挑两路互看一次。方案与成品最后一试升 @O max。', '分析用 @A*。正式正文优先 @N xhigh 或 high。多路构思缺额少该路照跑。',
     '每路各提一个首选方案，写清理由、容易忽略的地方和代价。正式正文由一人贯通。', {
         'U': ('定方向', '本人比较各个方案会怎样影响结果和用法，选定方向。主笔负责统稿。'),
         'W': ('~high', '独立跨家评审非 Claude 写的纯技术架构与实现方案。产品、体验与文案方案仍交 @O*。'),
         'O': ('+* ~max', '高价值分析、产品／体验／文案方案评审、头脑风暴一路与高风险正式书面材料用 xhigh。成品与方案最后一试用 max。', 'report'),
         'F': ('~*/max', '本人点名或说「Claude 额度多」时按场景放行，默认 high。指定 max、题目极难或 high 答错才升 max。', 'hard'),
         'A': ('~*/xhigh', '常规四路构思与一般方案复核用 high。重大四路构思与复核 Claude 重大方案升 xhigh。'),
         'L': ('!', '不作推理、规划或润色。仅按写好提示出图和生成短摘要。'),
         'N': ('~*/xhigh', '常规四路构思用 high，重大四路构思升 xhigh，独立押最看好一条，不读主持预案。'),
         'H': ('~xhigh', '四路头脑风暴默认一路（笔记本先跑）。不替根主持取舍。')}),
    (2, '日常后端开发与常规排障', '跨系统或一次未根治先交 @N 只读查因。Claude 主持不代做日常后端。', '@R 常规开发和排障 xhigh，深层排障 max。纯技术后备转 @W high，技术最后一试 @W max。',
     '记录真实入口、修前症状和修后读数，确认原故障消失。', {
         'U': ('看修后结果', 'AI 查日志，按原来的操作复测。本人看同一处修前、修后的差异。'),
         'W': ('~high', '纯技术后备（成片实现、排障和查根因）用 high。独立非前端改仓见专门行。'),
         'O': ('!', 'Claude 主持定方向、看成品，不代做日常后端施工。'),
         'A': ('+*', '日常后端统筹、改脚本、架构设计、终端运维部署与常规排障默认 high。', 'code'),
         'R': ('~*/max', '单型号不可用时接替：常规开发和排障用 xhigh，深层排障用 max。', 'sol')}),
    (2, '操作电脑与登录态 Chrome', '本人 Chrome 另开后台标签，用完按页号关闭。免登录公开页与本地预览可由 Antigravity 内置浏览器直开。', '单页只读 @R medium，多步 @R*。无号且可重做走命令行后备。',
     '交回真实操作结果与页面截图，标明设备与页面。', {
         'U': ('仅接末步', '本人只在确须亲手操作时扫码或确认。其余登录、取件和收尾交给 AI。'),
         'W': ('!', '不操作登录态 Chrome，也不替代桌面浏览器专职执行。'),
         'O': ('!', 'Claude 主持默认不开内置浏览器、不直接操作网页或截图。'),
         'A': ('+*', '电脑、本人 Chrome 和截图用 high。Antigravity 自查免登录公开页与本地预览可直接用内置浏览器。'),
         'R': ('~medium/*', '只读一页可用 medium，多步操作与验证回 xhigh。')}),
    (2, '从零做新页、整页重做与 3D', '平常视觉三路构思，惊艳四路。先核文字再画，双路生图时每个构思两家各出一张。本人选图后再铺开，样式微调留 @A*。', '普通前端转 @O*（纯前端施工与 3D 后备可按需选 @W high，惊艳样板暂留 @O*）。3D 和重交互先转 @R max。',
     '按选定图交可用整页，电脑、手机宽度均实拍自查。', {
         'U': ('选图验页', '本人对照实拍选定改后图，再用预览页试按钮、看效果。'),
         'W': ('~high', '纯前端施工与 3D 技术后备可按需用 high。视觉构思与惊艳样板的后备仍留 @O*。', 'new'),
         'O': ('~*', '平常三路与惊艳四路视觉构思一路。普通前端施工的第一后备。'),
         'A': ('+xhigh', '新页、整页重做和 3D 从样板到施工。惊艳四路构思的特殊档位见第 04 节。', 'new'),
         'R': ('~max', '仅在 3D 和重交互优先接替，用 max 从样板到施工由同一方完成。'),
         'N': ('~*/xhigh', '平常三路 Opus 不可用时用 high 补位。本人明说要惊艳时用 xhigh 独立提出一路样式。'),
         'H': ('~xhigh', '平常三路与惊艳四路视觉构思默认一路（笔记本先跑），只交构思与提示。')}),
    (2, '按截图修现有页面毛病', '只修错位、挤字、裁切等可见故障。3D 和重交互另走新页施工分工。', 'Claude 不可用时按任务选 @N* / xhigh 或 @A xhigh。',
     '同一区域交修前、修后截图和复测值，另派找错。', {
         'U': ('指出偏差', '本人说出哪里看着不对即可。AI 定位原因，交同一区域的修前、修后图。'),
         'O': ('+*', '按图定位并修改旧页。比较榜为 max，未提供 xhigh 同题成绩。', 'fix'),
         'A': ('~xhigh', '正常分工不派按图修旧页。仅 Claude 不可用时可按任务与 @N 择一接替，3D 和重交互另走新页分工。', 'fix'),
         'N': ('~*/xhigh', '仅在 Claude 不可用时接替按图修旧页。')}),
    (3, '跨系统查因与代码精简', '跨服务根因不明、性能瓶颈或 @A 一次未根治，@N* 先只读查因，超大库升 xhigh。测试能跑且 Git 可退才精简。', '只读诊断可转 @A* 或 @W high。',
     '诊断交故障路径与证据。清理另交代码差异和测试结果。', {
         'U': ('定改动范围', '本人只拍板改变结构或用法的大改。查根因、复测和可回退的小修由 AI 负责。'),
         'N': ('+*/xhigh', 'high 分析跨系统根因，xhigh 独立重读大库、查超大库根因或做可回退的瘦身。', 'read'),
         'A': ('~*', '按只读诊断改码并验证。瘦身后独立复核、跑测试。')}),
    (4, '查错核对（规格 / 看图 / 盲听）', '先量溢出、裁切和缺图。看图争议交 @A*。音频先遮脚本盲听报秒，再对稿。', '看图 @A medium 与 @N* 互补。盲听换 @H* 或全新 @A*，两者均缺只停听审签收。',
     '写出错处、预期与实际值，听审保留首听秒点。审美另判。', {
         'W': ('!', '不接看图找错与盲听。图中文字定位误报多，常规文字对照可接。'),
         'O': ('!', '不接看图找错与盲听。试读、审美另走专门一行。'),
         'A': ('+check ~high', '逐项核对规格。读懂代码或复看争议用 high。盲听后备须另开未参与制作的对话。'),
         'N': ('+*', '负责看图查错、关键成品与粗剪盲听。本人明说 Gemini 额度多时优先看图。'),
         'H': ('~*', '先听单轨拦硬伤，也能独立盲听接替终审。')}),
    (3, '补搜、初读与版式初稿', '台式机派 @H 只读任务先用笔记本。字面摘录 medium。材料已齐的对比稿、PPT 和 PDF 版式升 xhigh。', '回执允许时，台式机用同型号同档接。仍不可用时初稿由原负责人完成。',
     '保留链接、页码、时间点、单位。重要数字回原文终核。', {
         'H': ('+* ~medium/xhigh', 'high 补搜与初读圈页码，字面摘录 medium，版式和常规对比初稿 xhigh。', 'draft')}),
    (3, '图表、长文档与音视频取证', '单窗超过 512K 时先分段、转写或抽帧，再核关键位置。税务核算研究与独立重读大库升 @N xhigh。', '按材料选 @A* 或 @O*。Excel 建模交 @A*。',
     '每条结论附页码或时间戳，保留图表单位与原文。', {
         'O': ('~*', '按材料接手精读。原始影音先转写或抽帧。'),
         'A': ('~*', '接手需判断的材料与 Excel 建模。核事实、单位和计算输入须回原件，闭卷成绩只作旁证。', 'fact'),
         'N': ('+*/xhigh', 'high 处理密集图表、长文档与影音证据并抽查原件。xhigh 承担税务核算研究与独立重读大库证据单。'),
         'H': ('!', '不做密集图表或重要数字终核。初稿数字须回原文复核。')}),
    (4, '批处理与双机实操验收', '程序一次能做完就直接执行。只查路径或版本可用 medium。', '批处理可转 @A medium，读写代码用 high。指定入口等恢复。',
     '标明实操端、实际型号和逐项结果，不能用另一台代验。', {
         'S': ('+*', '照固定步骤批处理，并在 Claude 原入口核验安装。', 'batch'),
         'H': ('+* ~medium', '笔记本实操验收优先，台式机也可用。只核路径或版本可用 medium。远程操作指定电脑可以，只读快筛不能代验。')}),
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


def substitutions(roster):
    routing = roster['routing']
    families = routing['model_families']
    models = {key: families[name]['current_model'] for key, name in FAMILIES.items()}
    names = {key: display(model) for key, model in models.items()}
    names['GEMINI_HELIUM'] = re.sub('hydrogen', 'Helium', names['GEMINI_HELIUM'], flags=re.I)
    image = roster['image_generation']
    sound = re.sub(r'\s*\(([^()]*)\)', r'（\1）', roster['sound_generation']['preferred_model_label']).strip()
    jobs = routing['automation_roles']
    backups = sum(bool(role.get('fallback')) for role in jobs.values())
    total = len(ROWS) + 1  # 含按清单汇总的后台任务行
    actions = sum(bool(cells.get('U', ('',))[0]) for *_, cells in ROWS)
    names.update(IMAGE_PRIMARY=image['preferred_model_label'].strip(), IMAGE_FALLBACK=image['fallback_model_label'].strip(),
                 SOUND_PRIMARY=sound, SOUND_SHORT=sound.partition('（')[0].strip(), ROSTER_DATE=roster['updated_beijing_date'],
                 JOB_COUNT=str(len(jobs)), JOBS_WITH_BACKUP=str(backups), JOBS_NO_BACKUP=str(len(jobs) - backups),
                 TASK_COUNT=str(total), ACTIONS=str(actions), DIRECT=str(total - actions))
    if not all(names.values()):
        raise ValueError('清单缺少型号或通道名称')
    return models, names


def table(kind, headings, rows):
    header = ''.join(f'<th scope="col">{name}</th>' for name in headings)
    body = []
    for name, *fields in rows:
        cells = ''.join(f'<td>{escape(field)}</td>' for field in fields)
        body.append(f'<tr><th scope="row">{escape(name)}</th>{cells}</tr>')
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
        title = {'正式': '高风险正式书面材料', '凡是看得见': '生成或编辑静态画面'}.get(key, title)
        rows.append((title, *SCENES[key]))
    if seen != SCENES.keys():
        raise ValueError('场景数量有变，需核对公开摘要')
    return table('scenarios', ('场景', '主接与档位', '切换与后备'), rows)


def automation(routing, names):
    aliases = {FAMILIES[k]: a for a, k in KEYS.items()}
    primary, backup, rows = {}, {}, []

    def describe(job, role, group):
        alias = aliases[role['model_family']]
        level = role['effort']
        group.setdefault(alias, {}).setdefault(level, []).append(job)
        return names[KEYS[alias]] + ' ' + level

    for code, role in routing['automation_roles'].items():
        label, purpose = JOBS[code]
        main = describe(label, role, primary)
        other = describe(label, role['fallback'], backup) if role.get('fallback') else '未设 · 等恢复'
        rows.append((label, purpose, main, other))
    cells = {}
    for alias in primary.keys() | backup.keys():
        pills, notes = [], []
        for group, mark, kind in [(primary, '+', '主接'), (backup, '~', '后备')]:
            levels = group.get(alias, {})
            if levels:
                pills.append(mark + '/'.join(levels))
                notes.extend(f'{level} {kind}：{"、".join(jobs)}。' for level, jobs in levels.items())
        cells[alias] = (' '.join(pills), ''.join(notes))
    row = (4, f'无人值守后台（{len(rows)} 项）', '按第 04 节逐项分派，不套用对话换号流程。',
           '只走各项列明的固定后备。没有则暂挂等恢复。', '登记运行结果、卡点与恢复情况。', cells)
    return table('automation', ('自动任务角色', '负责工作', '主选型号与档位', '不可用固定后备'), rows), row


KINDS = {'+': ('main', '主接'), '~': ('alt', '协同或后备'), '!': ('ban', '禁区')}


COLUMNS = {
    'W': ('auto', '不操作登录态 Chrome 与桌面浏览器。不接看图找错。高价值分析、产品文案评审与按图修旧页仍留 @O。'),
    'O': ('report', 'Claude 主持不亲做后端或操作浏览器。审美与看图找错分开。'),
    'S': ('batch', '不派分析和代码施工，不能代验其他宿主。'),
    'F': ('hard', '本人点名或说「Claude 额度多」时按场景放行，默认 high。指定 max、极难题或 high 答错才升档。点名只管当次。'),
    'A': ('new', '正常分工不接普通旧页按图修错。max 只有根主持能按指定依据派发。'),
    'R': ('sol', '常规开发、多步操作用 xhigh，写清改法的小单用 medium。复杂设计、深层排障、架构评审、深度复核与 3D 用 max。指定型号或 @A max 不能自动替代。'),
    'L': ('image', '不做推理、规划或润色，不改生图提示。'),
    'N': ('read', '常规分工不做最终审美判断。只读诊断单不改文件。'),
    'H': ('draft', '不写代码、不做最终决策，不独立终核数字和专业 PDF。'),
}


def efforts(routing):
    """有结构化默认档的直接取清单。专项分档按场景设置，并对照宿主可用档。"""
    families = routing['model_families']
    defaults = routing['current_generation_defaults']
    levels = {a: families[FAMILIES[key]]['default_effort'] for a, key in KEYS.items()}
    levels['A'] = defaults['gpt_build']['effort']
    levels['M'] = defaults['review_checklist']['effort']
    return levels


def matrix(job_row, names, routing, levels):
    headers = []
    for alias, key in KEYS.items():
        name = escape(names[key])
        fact, limit = COLUMNS[alias]
        note = '<small class="relay-label">转图 / 短摘要</small>' if alias == 'L' else ''
        headers.append(f'<th scope="col"><button type="button" data-column="{alias}" '
                       f'data-fact="ev-{fact}" data-limit="{escape(limit)}" data-level="{levels[alias]}" aria-pressed="false">{name}</button>{note}</th>')
    html = ['<tr>' + ''.join(headers) + '</tr></thead><tbody>\n']
    for row in (*ROWS, job_row):
        category, title, change, fallback, result, cells = row
        html.append(f'<tr data-category="{category}" data-change="{escape(change)}" '
                    f'data-fallback="{escape(fallback)}" data-result="{escape(result)}">')
        html.append(f'<th scope="row"><button type="button" data-row aria-pressed="false">{title}</button></th>')
        action, reason = cells.get('U', ('', ''))
        badge = f'<span class="owner">{escape(action)}</span>' if action else ''
        label = escape(f'{title} · 本人 · {action or "通常由 AI 自理"}')
        hint = '' if action else ' title="通常由 AI 自理，点此查看交付与例外"'
        html.append(f'<td><button type="button" data-reason="{escape(reason)}" aria-label="{label}"{hint} '
                    f'aria-pressed="false">{badge}</button></td>')
        for alias, key in KEYS.items():
            if alias not in cells:
                html.append('<td></td>')
                continue
            # 只有同题依据才挂在格子上。型号列的综合说明另由 COLUMNS 提供。
            specs, reason, *proof = cells[alias]
            extra = f' data-fact="ev-{proof[0]}"' if proof else ''
            labels, badges = [], []
            parts = specs.split()
            if '!' in parts and len(parts) > 1:
                raise ValueError(f'{title}：{names[key]} 不得在同一格混放档位胶囊与禁区 ✕')
            for item in parts:
                kind, label = KINDS[item[0]]
                level = item[1:].replace('*', levels[alias]).replace('check', levels['M'])
                allowed = routing['model_families'][FAMILIES[key]]['wrapper']['allowed_efforts']
                if level and not set(level.split('/')).issubset(allowed):
                    raise ValueError(f'{title}：{names[key]} 不支持 {level}')
                labels.append((label + ' ' + level).strip())
                if row is job_row and kind == 'alt' and badges:
                    extra += f' data-backup="{escape(level)}"'
                    continue
                badge = level or '✕'
                if '/' in level:
                    badge = '<i class="separator">/</i>'.join(f'<em>{x}</em>' for x in level.split('/'))
                badges.append(f'<span class="{kind}">{badge}</span>')
            label = escape(f'{title} · {names[key]} · {"、".join(labels)}')
            html.append(f'<td><button type="button"{extra} data-reason="{escape(reason)}" aria-label="{label}" '
                        f'aria-pressed="false">{"".join(badges)}</button></td>')
        html.append('</tr>\n')
    return ''.join(html) + '</tbody>'


def copy_matrix(grid):
    columns = [b.get_text() for b in grid.select('[data-column]')]
    lines = ['任务｜' + '｜'.join(columns), '本人留白通常由 AI 自理，型号留白表示平时不派。']
    for b in grid.select('[data-column]'):
        level = ' · 默认 ' + b['data-level'] if b.has_attr('data-level') else ''
        lines.append(b.get_text() + level + '｜' + b['data-limit'])
    for row in grid.select('tbody tr'):
        title = row.th.get_text()
        lines.append(title)
        for name, cell in zip(columns, row.find_all('td')):
            if cell.button:
                reason = cell.button['data-reason']
                lines.append(name + '｜' + cell.button['aria-label'].split(' · ')[-1] + ('：' + reason if reason else ''))
        lines.append('切换：' + row['data-change'] + ' 后备：' + row['data-fallback'] + ' 交付：' + row['data-result'])
    return '\n'.join(lines)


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
                 r'[A-Z]:[\\/]', body, re.I) or any(w in body for w in review_words('guide')):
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
    if '我' in str(doc):
        raise ValueError('口令之外的正文须用第三人称')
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

    template = re.sub(r'<details id="evidence-details".*?</details>', bind, template, flags=re.S)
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
                  FILTERS=filters, COPY_TEXT='{{COPY_TEXT}}')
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
    guide['updated_at'] = values['ROSTER_DATE']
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
