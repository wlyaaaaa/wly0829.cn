"""在站点组装前运行本文件，同步本册。加 --check 只报告过期的文件。"""
import argparse
from html import escape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent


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
    names = {key: display(families[key]['current_model']) for key in (
        'opus', 'sonnet', 'fable', 'astra', 'sol', 'luna', 'gemini_neon', 'gemini_hydrogen')}
    host = names['opus']
    work = display(families['opus_56']['current_model']) if 'opus_56' in families else host
    badge = host
    roles = f'日常文稿、复杂代码与自动化、主持、高价值分析、审美和截图修错都用 {host}。'
    if work != host:
        badge = work + ' / ' + (host.removeprefix('Opus ') if work.startswith('Opus ') else host)
        roles = f'日常文稿、复杂代码与自动化用 {work}。主持默认、高价值分析、审美与截图修错暂留 {host}。'

    status = '当前为三家常规分工'
    if routing.get('temporary_claude_wrapper'):
        route = routing['temporary_b']['antigravity_opus']
        channel = f"{display(route['model'])} {route['effort']}"
        status = ('当前临时分工：本机跨家派单工具暂停外派 Claude 订阅，要走完整 Claude 常规分工请直接开 Claude 桌面。'
                  f'从别家点名 Opus 默认走 Antigravity 订阅（{channel}）')
    return {**{k.upper(): v for k, v in names.items()},
            'CLAUDE_BADGE': badge, 'OPUS_ROLES': roles, 'STATUS': status,
            'ROSTER_DATE': roster['updated_beijing_date']}


class CopyText(HTMLParser):
    """从同一节正文提取纯文本，包含未展开的内容，保留表格分栏。"""
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0
        self.after = None

    def handle_data(self, data):
        if self.skip:
            return
        if not data.strip() and self.after in ('kbd', 'code'):
            return
        if data.strip():
            if self.after in ('b', 'strong'):
                data = '：' + data.lstrip()
            self.after = None
        self.parts.append(data)

    def handle_endtag(self, tag):
        if self.skip:
            self.skip -= 1
            return
        self.after = tag
        if tag in ('th', 'td'):
            self.parts.append('｜')
        elif tag in ('h3', 'p', 'li', 'summary', 'tr', 'div', 'caption'):
            self.parts.append('\n')

    def handle_starttag(self, tag, attrs):
        if self.skip or 'data-no-copy' in dict(attrs):
            if tag not in ('br', 'img', 'hr'):
                self.skip += 1
            return
        if tag in ('kbd', 'code') and self.after in ('kbd', 'code'):
            self.parts.append(' / ')
        elif tag == 'br':
            self.parts.append('\n')
        self.after = None


def copy_section(match):
    parser = CopyText()
    parser.feed(match[1].split('</h2>', 1)[1])
    parser.close()
    lines = (line.strip().rstrip('｜') for line in ''.join(parser.parts).splitlines())
    text = '\n'.join(filter(None, lines))
    return match[0].replace('{{COPY_TEXT}}', escape(text).replace('\n', '&#10;'), 1)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--roster', type=Path, default=os.environ.get('WLY_MODEL_ROSTER')
                     or r'E:\.agents\config\model-roster.json')
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    values = substitutions(json.loads(args.roster.read_text('utf-8-sig')))
    template = (HERE / 'template.html').read_text('utf-8')
    body = re.sub(r'{{(?!COPY_TEXT}})(\w+)}}', lambda m: escape(values[m[1]]), template)
    body = re.sub(r'<section\b[^>]*>(.*?)</section>', copy_section, body, flags=re.S)
    guide = {
        'slug': 'command-my-ai',
        'title': '指挥我的 AI：找哪家、口令与开关',
        'visibility': 'D',
        'layout': 'wide',
        'summary': '电脑三家桌面版与手机入口怎么选、直接喊就生效的口令与开关、三家常用斜杠命令，以及汇报页和实况联动闭环。',
        'updated_at': values['ROSTER_DATE'],
        'devices': ['desktop', 'laptop', '手机'],
        'body_file': 'body.html',
        'style_file': 'body.css',
    }
    stale = []
    for name, content in [('body.html', body), ('guide.json', json.dumps(guide, ensure_ascii=False, indent=2) + '\n')]:
        path = HERE / name
        if path.exists() and path.read_text('utf-8') == content:
            continue
        if args.check:
            stale.append(name)
        else:
            path.write_text(content, encoding='utf-8', newline='\n')
    if stale:
        cli.exit(1, '需同步 ' + ', '.join(stale) + '\n')
    print(f"{values['ROSTER_DATE']} · {values['CLAUDE_BADGE']} · body.html 和 guide.json 与清单一致")


if __name__ == '__main__':
    main()
