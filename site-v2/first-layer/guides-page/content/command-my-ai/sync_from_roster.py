"""同步本册。--check 只读；正常分工改变后，复核正文再用 --accept-routing 确认。"""
import argparse
from hashlib import sha256
from html import escape
import json
import os
from pathlib import Path
import re

from bs4 import BeautifulSoup

HERE = Path(__file__).resolve().parent
FAMILIES = {
    'OPUS_55': 'opus', 'OPUS_56': 'opus_56', 'SONNET': 'sonnet', 'FABLE': 'fable',
    'ASTRA': 'astra', 'SOL': 'sol', 'LUNA': 'luna',
    'GEMINI_NEON': 'gemini_neon', 'GEMINI_HELIUM': 'gemini_hydrogen',
}


def routing_sha(routing):
    # 只看这四段，临时通道、日期和清单排版都不作为分工变化。
    normal = {key: routing[key] for key in ('model_families', 'automation_roles', 'scenarios', 'profiles')}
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
    families = roster['routing']['model_families']
    models = {key: families[name]['current_model'] for key, name in FAMILIES.items()}
    names = {key: display(model) for key, model in models.items()}
    names['GEMINI_HELIUM'] = re.sub('hydrogen', 'Helium', names['GEMINI_HELIUM'], flags=re.I)
    host, work = names['OPUS_55'], names['OPUS_56']
    badge = host
    roles = f'日常文稿、复杂代码与自动化、主持、高价值分析、审美和截图修错都用 {host}。'
    if work != host:
        badge = work + ' / ' + (host.removeprefix('Opus ') if work.startswith('Opus ') else host)
        roles = f'日常文稿、复杂代码与自动化用 {work}。主持默认、高价值分析、审美与截图修错由 {host} 接手。'
    return models, dict(names, CLAUDE_BADGE=badge, OPUS_ROLES=roles, ROSTER_DATE=roster['updated_beijing_date'])


def demo(soup):
    """问法、原地切换的答案和复制底稿共用同一份对照。"""
    labels, answers = [], []
    for i, pair in enumerate(soup.select('.comparison'), 1):
        checked = ' checked' if i == 2 else ''
        labels.append(f'<label><input type="radio" name="question" value="{i}"{checked}>'
                      f'{pair.h4.strong}</label>')
        answers.append(f'<div class="answer"><h4>{pair.h4.small.get_text()}</h4>'
                       + ''.join(map(str, pair.find_all('p'))) + '</div>')
    if len(labels) != 4:
        raise ValueError('按钮示例需要四句完整对照')
    return ('<div class="asks" role="radiogroup" aria-label="换一句话试试">\n'
            + '\n'.join(labels) + '\n</div>\n<div class="answers" aria-live="polite">\n'
            + '\n'.join(answers) + '\n</div>')


def copy_section(match):
    soup = BeautifulSoup(match[1], 'html.parser')
    soup.h2.decompose()
    for node in soup.select('[data-no-copy]'):
        node.decompose()
    for svg in soup.select('svg'):
        svg.replace_with(svg.desc.get_text())
    for link in soup.select('a[href]'):
        link.append('（' + link['href'] + '）')
    for cell in soup.select('td, th, .phone b, .relay span, .comparison strong'):
        cell.insert_after('｜')
    for block in soup.select('h3, h4, h5, p, li, summary, tr, div, figcaption, figure, br'):
        block.insert_after('\n')
    lines = (line.strip().rstrip('｜') for line in soup.get_text().splitlines())
    text = '\n'.join(filter(None, lines))
    return match[0].replace('{{COPY_TEXT}}', escape(text).replace('\n', '&#10;'), 1)


def render(template, models, values):
    bound = set()

    def evidence(match):
        key, expected = match[1], match[2]
        bound.add(key)
        if models[key] == expected:
            return match[0]
        return match[0].replace(match[3], '型号已换代，待补新一代实测')

    # 一张卡可能还引用了另一型号的对照分数。
    body = re.sub(r'<span data-compare-for="([^"]+)">(.*?)</span>',
                  lambda m: m[2] if m[1] in models.values() else '', template)
    body = re.sub(r'<details data-model="(\w+)" data-evidence-for="([^"]+)">\s*'
                  r'<summary>看实测依据</summary>\s*<p>(.*?)</p></details>', evidence, body, flags=re.S)
    if bound != FAMILIES.keys():
        raise ValueError('实测依据缺少型号绑定')
    body = re.sub(r'{{(?!COPY_TEXT}}|DEMO}})(\w+)}}', lambda m: escape(values[m[1]]), body)
    body = body.replace('{{DEMO}}', demo(BeautifulSoup(body, 'html.parser')))
    body = re.sub(r'<section\b[^>]*>(.*?)</section>', copy_section, body, flags=re.S)
    if re.search(r'{{|}}|hydrogen|temporary|暂停外派|临时分工', body, re.I):
        raise ValueError('正文残留占位符、内部代号或不应展示的分工说明')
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
    models, values = substitutions(roster)
    body = render((HERE / 'template.html').read_text('utf-8'), models, values)
    guide = json.loads((HERE / 'guide.json').read_text('utf-8-sig'))
    guide['updated_at'] = values['ROSTER_DATE']
    current = routing_sha(roster['routing'])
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
    print(f"{values['ROSTER_DATE']} · {values['CLAUDE_BADGE']} · body.html 和 guide.json 与清单一致")


if __name__ == '__main__':
    main()
