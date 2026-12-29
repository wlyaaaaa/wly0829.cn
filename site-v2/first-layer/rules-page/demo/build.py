"""Generate local rule previews. Styling lives in template.html, rules.css, rules.js."""
import argparse
from datetime import datetime, timedelta, timezone
from difflib import get_close_matches, unified_diff
from hashlib import sha256
from html import escape, unescape
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from string import Template
from urllib.parse import unquote

from bs4 import BeautifulSoup, NavigableString, Tag
from markdown_it import MarkdownIt
import mistune

HERE = Path(__file__).resolve().parent
RELEASES = Path("E:/.agents/releases")
REWRITE_RESULTS = []
TOPICS = [
    ("authorization", ("用户授权",)), ("protected-actions", ("重大动作与", "本人验证")),
    ("privacy-data", ("个人资料与", "数据处理")), ("context-sources", ("事实来源与", "任务上下文")),
    ("execution-coordination", ("分工与", "并行施工")), ("engineering-delivery", ("工程与交付",)),
    ("capabilities-runtime", ("能力与", "运行方式")), ("rule-release", ("规则发布与", "恢复")),
    ("claude-adapter", ("Claude 适配",)), ("codex-adapter", ("Codex 适配",)),
    ("antigravity-adapter", ("Antigravity 适配",)),
]
MD = MarkdownIt("commonmark", {"html": True}).enable("table")
AST = mistune.create_markdown(renderer="ast", plugins=["table"])
BLOCKS = set("p div h1 h2 h3 h4 h5 h6 li ul ol pre blockquote table thead tbody tr th td hr".split())
LIST_LABEL = re.compile(r"^\*\*([㐀-鿿]+：)\*\*(?=[㐀-鿿])")
HAN_STRONG = re.compile(r"\*\*([^*\n]+[，。！？；：、）”’》」』…])\*\*(?=[㐀-鿿])")
COMMON_CASES = HERE.parent / "常见情形.json"
COMMON_LABELS = (("触发", "什么时候触发"), ("系统怎么做", "系统怎么做"), ("要本人做什么", "要我做什么"), ("例子", "例子"))


def resolve_topics(release, catalog_path=Path("E:/.agents/config/control-plane-contract-catalog.json")):
    """版本目录决定收录范围，显示表只负责顺序和断行。旧快照不借用今天的目录。"""
    frozen = release / "rules-catalog.json"
    has_catalog = frozen.is_file()
    if has_catalog:
        rows = json.loads(frozen.read_text("utf-8-sig"))["documents"]
    elif release.resolve().parent == RELEASES.resolve() and catalog_path.is_file():
        rows = json.loads(catalog_path.read_text("utf-8-sig"))["contracts"]
    else:
        return TOPICS
    selected = {}
    for row in rows:
        path = row.get("relative_path") or row.get("e_rule_release_path") or row.get("e_rule_relative_path", "")
        match = re.fullmatch(r"docs/contracts/agents\.([\w.-]+)\.md", path)
        if match and (has_catalog or (release / path).is_file()):
            selected[match[1]] = (row.get("title") or match[1],)
    known = dict(TOPICS)
    return ([(key, label) for key, label in TOPICS if key in selected]
            + [(key, label) for key, label in selected.items() if key not in known])


def rule_sources(release, topics):
    return {"index.html": release / "AGENTS.md",
            **{f"topic-{key}.html": release / f"docs/contracts/agents.{key}.md" for key, _ in topics}}


def normalized(text):
    return re.sub(r"\s+", " ", text).strip()


def count_words(text):
    """汉字逐字计数，连续英文字母和数字计一字；标点、空白不计。"""
    return len(re.findall(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U0002fa1f\U00030000-\U000323af]|[A-Za-z0-9]+", text))


def dom_text(node):
    if not isinstance(node, Tag):
        return str(node)
    text = "".join(dom_text(child) for child in node.children)
    return "\n" + text + "\n" if node.name in BLOCKS else text


def source_text(node, list_item=False):
    """Independent Markdown AST, without markup or link destinations."""
    kind = node["type"]
    if kind in {"softbreak", "linebreak"}:
        return "\n"
    if kind in {"inline_html", "block_html"}:  # 原文里的 HTML 标签是标记，只算其中的字
        return dom_text(BeautifulSoup(node["raw"], "html.parser"))
    if "raw" in node:
        if kind == "text":
            return HAN_STRONG.sub(r"\1", unescape(node["raw"]))
        return node["raw"] if kind in {"codespan", "block_code"} else unescape(node["raw"])
    inline = {"paragraph", "heading", "block_text", "emphasis", "strong", "link", "table_cell"}
    children = node.get("children", [])
    text = ("" if kind in inline else "\n").join(source_text(c, kind == "list_item") for c in children)
    return LIST_LABEL.sub(r"\1", text) if list_item and kind in {"paragraph", "block_text"} and children and children[0]["type"] == "text" else text


def slug(text):
    return re.sub(r"\s", "-", re.sub(r"[^\w\-\s]", "", text.lower()))


# 常见情形（M1686）：规则页手写的一份，访客和本人看同一版，数据在 ../常见情形.json；
# 收在右栏“钩子”下面一行，点开才看（本人 12-07 02:51，M1881）。
# 程序只做机器说得准的两件事：核每条的依据句还在不在本版约法里；按依据句现找“看原文 →”落在哪一段。
# 依据句找不到时只在构建提示里列出（附本版最像的一句），不挡组装，页上也不标；还对不对由更新网页那轮的 AI 判。
def plain(text):
    return normalized(text).replace("**", "")


def charter_paragraphs(doc):
    """约法每段（p，和不含 p 的 li）的跳转名：段尾有条号的叫 rule-L条号，没有的取开头 16 个字，同名加序号。只算不改页面。"""
    rows, used = [], set(doc["ids"])
    for tag in doc["soup"].find_all(["p", "li"]):
        if tag.name == "li" and tag.find("p", recursive=False):
            continue
        text = normalized(tag.get_text())
        if not text:
            continue
        refs = re.search(r"（(L\d+)(?:、L\d+)*）$", text)
        base = "rule-" + slug(text[:16])
        name = tag.get("id") or ("rule-" + refs[1] if refs else base)
        if not tag.has_attr("id"):
            if name in used:
                name = base
            stem, serial = name, 1
            while name in used:
                serial += 1
                name = f"{stem}-{serial}"
            used.add(name)
        rows.append((name, tag, plain(text)))
    return rows


def locate(rows, keys, stored):
    """先按依据句找所在那段，找不到退回存的跳转名；返回 (跳转名, 段落, 是不是按依据句找到的)。"""
    for key in keys:
        for name, tag, text in rows:
            if key in text:
                return name, tag, True
    return next(((name, tag, False) for name, tag, _ in rows if name == stored), (None, None, False))


def anchor_at(doc, tag, name):
    """在段首放一个空的 span 当跳转点：字和排版都不变（段落本身带 id 会被当成小组名排）。"""
    if tag.get("id") == name or tag.find("span", id=name, recursive=False):
        return
    tag.insert(0, doc["soup"].new_tag("span", id=name))
    doc["ids"].add(name)


def common_cases(public, owner, release):
    """返回常见情形那一块的 HTML 和构建提示。public、owner 是约法的公开稿和本人原文（本人原文就是活动版约法）。"""
    data = json.loads(COMMON_CASES.read_text(encoding="utf-8-sig"))
    public_rows, owner_rows = charter_paragraphs(public), charter_paragraphs(owner)
    owner_sentences = [s for _, _, text in owner_rows for s in re.split(r"(?<=[。！？；：])", text) if s.strip()]
    notes, cards, checked = [], [], {}
    for number, row in enumerate(data["情形"], 1):
        label = f"常见情形第 {number} 条「{row['标题']}」"
        keys = [plain(BeautifulSoup(MD.renderInline(s), "html.parser").get_text()) for s in row["依据句"]]
        for sentence, key in zip(row["依据句"], keys):
            if not any(key in text for _, _, text in owner_rows):
                near = get_close_matches(key, owner_sentences, n=1, cutoff=0.5)
                notes.append(f"{label}依据句在本版约法里找不到：「{sentence}」；"
                             + (f"本版最像的一句：「{near[0]}」" if near else "本版没有相近的句子"))
        name, owner_tag, by_sentence = locate(owner_rows, keys, row.get("锚点"))
        public_tag = None
        if name:
            # 两版用同一个跳转名：本人设备换成原文后，同一个链接照样落到同一段
            public_tag = locate(public_rows, keys, name)[1]
            if public_tag is None:
                public_tag = locate(public_rows, [], row.get("锚点"))[1]
        if name and public_tag is not None:
            if not by_sentence:
                notes.append(f"{label}依据句都找不到，“看原文 →”退回存的锚点 #{name}")
            anchor_at(owner, owner_tag, name)
            anchor_at(public, public_tag, name)
            target = name
        else:
            notes.append(f"{label}“看原文 →”找不到对应段落（{'公开版里没有这段' if name else '存的锚点也没了'}），改指约法开头")
            target = "rules-body"
        checked[row.get("核过的版号", "")] = checked.get(row.get("核过的版号", ""), 0) + 1
        details = "".join(f'<p><strong>{shown}：</strong>{escape(row[key])}</p>' for key, shown in COMMON_LABELS)
        cards.append(f'<li class="rules-common__case"><details><summary><h3>{escape(row["标题"])}'
                     f'<span class="rules-common__lead">{escape(row["结论"])}</span></h3></summary>{details}'
                     f'<a class="rules-common__source" href="#{escape(target, quote=True)}">看原文 <span aria-hidden="true">→</span></a></details></li>')
    stale = {version: count for version, count in checked.items() if version != release}
    if stale:
        notes.append("常见情形核过的版号：" + "、".join(f"{v or '没写'}（{c} 条）" for v, c in stale.items())
                     + f"，本版 {release}：对照约法从那一版到本版的改动，看情形还对不对、有没有要加的")
    # 右栏最后一行（组装时“钩子”加在上面那组的末尾，所以这行落在“钩子”下面），点了在右栏里往下展开（rules.js）
    html = ('      <dl class="rules-common">\n        <div><dt>常见情形</dt><dd>'
            '<button class="rules-common__toggle" type="button" aria-expanded="false" aria-controls="rules-common-list"'
            f' data-common-toggle>{len(cards)} 条<span class="rules-common__arrow" aria-hidden="true"></span></button></dd></div>\n'
            '      </dl>\n      <ol class="rules-common__list" id="rules-common-list" aria-label="常见情形" hidden>\n        '
            + "\n        ".join(cards) + '\n      </ol>\n')
    return html, notes


# 公开稿（本人 11-24 定稿）：访客版按全局《个人资料与数据处理》的两层边界，从本人稿自动生成，每个新规则版本照样能出。
# 改写表是本机私有输入（site-v2/配置/规则公开改写.json，不进公开仓库）：
#   {"替换": [{"old": 原词组, "new": 公开说法, "file": 可选，只改这一页}], "收起的词": [不对外点名的词]}
#   旧格式（只有一个列表、每行带 file）照旧可用。
# 1. 讲怎么保护私事的第一层边界段落，公开稿只留开头的加粗小标题和全局通用句，不逐词改写；
# 2. 其余段落按“替换”换掉确定的词组（每一处都换），能只改一处的只改那一处；
# 3. 换完仍带“收起的词”的句子（以。！？；为界，加粗、行内代码、链接不拆开）从公开稿拿掉，整段空了就整段拿掉。
# 本人稿不经过这里，原样给配对设备。
GENERIC = "公开版按实际情况说明事项的进展和结果。部分个人细节只在本人版显示。"
SENTENCE_END = re.compile(r"[。！？；](?:[」”’）)]*)")
ATOMIC = re.compile(r"\*\*.+?\*\*|`[^`\n]+`|\[[^\]\n]*\]\([^)\n]*\)")


POLICY_KEYS = {"说明", "替换", "收起的词"}


class RuleCheckError(ValueError):
    """只含可公开的位置和序号，供只读自检直接报告。"""


def kind_of(value):
    return {dict: "对象", list: "列表", str: "文字", int: "数字", float: "数字", bool: "真假值", type(None): "null"}.get(type(value), type(value).__name__)


def load_policy(raw, source="规则公开改写.json"):
    """认两种结构：新格式对象 {"说明", "替换", "收起的词"}，旧格式（只有一个替换列表）。认不出的直接报错停下，不悄悄跳过。"""
    def bad(where, want, value):
        raise RuleCheckError(f"{source}：{where}应是{want}，实际是{kind_of(value)}")

    def rows(value, where):
        if not isinstance(value, list):
            bad(where, "列表", value)
        for i, row in enumerate(value, 1):
            here = f"{where}第 {i} 项"
            if not isinstance(row, dict):
                bad(here, '对象 {"old", "new", "file"（可选）}', row)
            extra = set(row) - {"old", "new", "file"}
            if extra:
                bad(here, '只带 "old"、"new"、"file"（可选）的对象', row)
            for key in ("old", "new"):
                if not isinstance(row.get(key), str) or (key == "old" and not row[key]):
                    bad(f"{here}的“{key}”", "非空文字" if key == "old" else "文字", row.get(key))
            if "file" in row and not (isinstance(row["file"], str) and row["file"]):
                bad(f"{here}的“file”", "页面文件名（文字）", row["file"])
        return value

    if isinstance(raw, list):
        return dict(replace=rows(raw, "旧格式列表"), hide=[])
    if not isinstance(raw, dict):
        bad("整个文件", '对象 {"替换", "收起的词"} 或旧格式列表', raw)
    unknown = set(raw) - POLICY_KEYS
    if unknown:
        bad("顶层字段", "“说明”“替换”“收起的词”之一", raw)
    hide = raw.get("收起的词", [])
    if not isinstance(hide, list):
        bad("“收起的词”", "列表", hide)
    for i, word in enumerate(hide, 1):
        if not (isinstance(word, str) and word):
            bad(f"“收起的词”第 {i} 项", "非空文字", word)
    return dict(replace=rows(raw.get("替换", []), "“替换”"), hide=hide)


def sentences(text):
    """按句号、问号、分号切句；加粗、行内代码和链接里面不切，切点落在里面就挪到它后面。"""
    spans = [m.span() for m in ATOMIC.finditer(text)]
    cuts, start = [], 0
    for match in SENTENCE_END.finditer(text):
        end = match.end()
        inside = next((b for a, b in spans if a < end < b), None)
        end = inside if inside is not None else end
        if end > start:
            cuts.append(text[start:end])
            start = end
    if start < len(text):
        cuts.append(text[start:])
    return cuts


def public_line(line, pattern):
    """拿掉一行里带收起词的句子；返回新行和有没有改。整行只剩列表记号、引用记号或加粗小标题时返回空。"""
    if not pattern.search(line):
        return line, False
    if line.lstrip().startswith("|"):
        cells = line.split("|")
        return "|".join((public_line(cell, pattern)[0] or " ") if pattern.search(cell) else cell for cell in cells), True
    # 列表符后必须有空白，不能拿走段首 **加粗** 的第一颗星。
    lead = re.match(r"^(\s*(?:(?:[-*+]|\d+[.)])(?=\s)|>|#{1,6})?\s*)", line).group(1)
    kept = []
    for part in sentences(line[len(lead):]):
        if pattern.search(part):
            if kept and part.rstrip().endswith(("。", "！", "？")) and kept[-1].rstrip().endswith("；"):
                kept[-1] = kept[-1].rstrip()[:-1] + "。"
            continue
        kept.append(part)
    body = "".join(kept).strip()
    if not body or re.fullmatch(r"\*\*[^*]+\*\*", body):
        return "", True
    return lead + body, True


def public_source(source, output, policy):
    if output == "topic-privacy-data.html":
        def summarize(match):
            new = match[1] + " " + GENERIC
            REWRITE_RESULTS.append(dict(file=output, old=match[0], new=new, occurrences=1, kind="收起句子"))
            return new

        source, n = re.subn(r"^(\*\*[^*\n]+\*\*).*" + re.escape(GENERIC) + r".*$", summarize, source, flags=re.M)
        if not n:
            raise RuleCheckError("topic-privacy-data.html：公开版首段未匹配")
    for rule_index, row in enumerate(policy["replace"], 1):
        if row.get("file") not in (None, output):
            continue
        count = source.count(row["old"])
        REWRITE_RESULTS.append(dict(file=output, rule_index=rule_index, old=row["old"], new=row["new"], occurrences=count))
        if row.get("file") and count > 1:
            raise RuleCheckError(f"替换表第 {rule_index} 项在指定页匹配多次")
        source = source.replace(row["old"], row["new"])
    # 网站仓库用仓库名定位，保留仓内相对路径；本人原文不经此处。
    source = re.sub(r"(?i)[a-z]:[\\/](?:[\w. -]+[\\/])+(?=wly0829\.cn\b)", "", source)
    if not policy["hide"]:
        return source
    pattern = re.compile("|".join(map(re.escape, policy["hide"])))
    lines, fenced, result = source.split("\n"), False, []
    for line in lines:
        fence = line.lstrip().startswith(("```", "~~~"))
        if fence:
            fenced = not fenced
        if fenced or fence:
            changed = bool(pattern.search(line))
            new = "" if changed else line
        else:
            new, changed = public_line(line, pattern)
        if changed:
            REWRITE_RESULTS.append(dict(file=output, old=line, new=new, occurrences=1, kind="收起句子"))
        if changed and not new.strip() and not (fenced or fence):
            continue  # 整行拿掉，不留空行，免得把一张列表断成两张
        result.append(new)
    return "\n".join(result)


def validate_replace_coverage(policy, results, outputs):
    counts = [0] * (len(policy["replace"]) + 1)
    for row in results:
        if "rule_index" in row:
            counts[row["rule_index"]] += row["occurrences"]
    unknown = [i for i, row in enumerate(policy["replace"], 1) if "file" in row and row["file"] not in outputs]
    if unknown:
        raise RuleCheckError(f"替换表第 {unknown} 项指向未知页面")
    missing = [i for i in range(1, len(counts)) if not counts[i]]
    if missing:
        raise RuleCheckError(f"规则公开改写未覆盖，请核对替换表第 {missing} 项")


def check_hidden(text, output, policy):
    for i, word in enumerate(policy["hide"], 1):
        if (at := text.find(word)) >= 0:
            raise RuleCheckError(f"{output} 第 {text.count(chr(10), 0, at) + 1} 行命中收起词第 {i} 项")


def check_common_cases(path, policy):
    if policy["hide"]:
        text = path.read_text("utf-8-sig")
        check_hidden(re.sub(r"\\u([\da-fA-F]{4})", lambda m: chr(int(m[1], 16)), text), path.name, policy)


def load_document(path, output, policy=None):
    source = path.read_text(encoding="utf-8-sig")
    original = source
    if policy:
        source = public_source(source, output, policy)
    soup = BeautifulSoup(MD.render(source), "html.parser")
    # Repair only literal text left by CommonMark; do not reinterpret code or markup.
    for text in soup.find_all(string=HAN_STRONG):
        if type(text) is not NavigableString or text.find_parent(["code", "pre", "style", "script"]):
            continue
        pieces = []
        for i, part in enumerate(HAN_STRONG.split(text)):
            if i % 2:
                strong = soup.new_tag("strong")
                strong.string = part
                pieces.append(strong)
            elif part:
                pieces.append(part)
        text.replace_with(*pieces)
    # CommonMark treats a full-width colon followed immediately by Han text
    # as literal markers. Repair only labels in ordinary list text, not code.
    for item in soup.find_all("li"):
        for block in item.find_all("p", recursive=False) or [item]:
            first = next(iter(block.children), None)
            if type(first) is NavigableString and (match := LIST_LABEL.match(first)):
                label = soup.new_tag("strong")
                label.string = match[1]
                first.replace_with(label, first[match.end():])
    headings = soup.find_all(re.compile(r"^h[1-6]$"))
    title = soup.find("h1")
    if title is None:
        raise ValueError(f"{path.name}: 缺少一级标题")
    groups = [p for p in soup.find_all("p") if p.find("strong", recursive=False)
              and p.get_text().strip() == p.find("strong", recursive=False).get_text().strip()]
    used = set()
    for tag in [*headings, *groups]:
        base = slug(tag.get_text())
        anchor, number = base, 0
        while anchor in used:
            number += 1
            anchor = f"{base}-{number}"
        tag["id"] = anchor
        used.add(anchor)
    return dict(path=path, output=output, source=source, soup=soup, title=title,
                targets=[*headings, *groups], ids=used, trimmed=source != original)


def rewrite_links(documents, release):
    known = {}
    for doc in documents:
        known[str(doc["path"].resolve()).lower()] = doc
        relative = doc["path"].relative_to(release)
        for origin in (Path("E:/.agents"), Path("E:/.agents/releases") / release.name):
            known[str((origin / relative).resolve()).lower()] = doc
    for doc in documents:
        for link in list(doc["soup"].find_all("a", href=True)):
            href = link["href"]
            if re.match(r"https?://", href, re.I):
                continue
            file, mark, fragment = href.partition("#")
            if not file:
                target = doc
            else:
                local = Path(unquote(file).replace("\\", "/"))
                target = known.get(str((doc["path"].parent / local).resolve()).lower())
            if target is None:
                link.unwrap()
                continue
            if fragment and unquote(fragment) not in target["ids"]:
                raise ValueError(f'{doc["path"].name}: 链接锚点不存在：{href}')
            link["href"] = ("" if not file else target["output"]) + (mark + fragment)


def toc_entries(doc, items):
    if items is None:
        return [(h, h.get_text(), 1) for h in doc["soup"].find_all("h2")]
    entries, stale = [], []
    for item in items:
        heading = item["heading"]
        matches = [tag for tag in doc["targets"] if tag.get_text().strip() == heading]
        if len(matches) != 1:
            stale.append(heading)
        else:
            entries.append((matches[0], item["label"], int(item.get("level", 1))))
    if not stale:
        return entries
    print(f'{doc["path"].name}: 目录标题未唯一匹配（{"、".join(stale)}），改用本版正文生成目录', file=sys.stderr)
    targets = doc["soup"].select("h2[id], h3[id], h4[id], h5[id], h6[id], p[id]")
    return [(tag, tag.get_text().strip(), 1 if tag.name == "h2" else 2) for tag in targets]


def make_toc(doc, config):
    items = config.get(doc["path"].name, {}).get("toc")
    result, major = [], 0
    for tag, label, level in toc_entries(doc, items):
        major += level == 1  # 只给大项编号，小项缩进、不编号
        mark = f'<span class="toc-number">{major:02}</span>' if level == 1 else ''
        label_html = escape(label).replace("要什么", '<span class="toc-phrase">要什么</span>')
        result.append(f'<li class="toc-level-{level}"><a href="#{escape(tag["id"], quote=True)}">'
                      f'{mark}<span class="toc-label">{label_html}</span></a></li>')
    return "\n".join(result)


RULE_REF = re.compile(r"（L\d+(?:、L\d+)*）")


def mark_up(soup):
    """只加样式用的标记，字一个不变：条号包一层，专题开头的 owner 行加个类。"""
    for text in list(soup.find_all(string=RULE_REF)):
        if text.find_parent(["code", "pre"]):
            continue
        value, nodes, start = str(text), [], 0
        for match in RULE_REF.finditer(value):
            if match.start() > start:
                nodes.append(NavigableString(value[start:match.start()]))
            ref = soup.new_tag("span", attrs={"class": "rule-ref"})
            ref.string = match.group()
            nodes.append(ref)
            start = match.end()
        if start < len(value):
            nodes.append(NavigableString(value[start:]))
        text.replace_with(*nodes)
    first = soup.find(True)
    if first is not None and first.name == "p" and first.get_text().startswith("owner:"):
        first["class"] = "doc-owner"


def header_html():
    source = (HERE.parent.parent / "list-pages/demo/index.html").read_text(encoding="utf-8-sig")
    header = re.search(r'<header\b.*?</header>', source, re.S).group()
    header = header.replace('<a class="pill" href="#">规则</a>', '<a class="pill" href="index.html" aria-current="page">规则</a>')
    header = header.replace('href="skills.html"', 'href="../../list-pages/demo/skills.html"')
    return header.replace('href="index.html" aria-current="page">项目', 'href="../../list-pages/demo/index.html">项目')


def page_text(doc, page):
    tree = AST(doc["source"])
    expected = normalized("\n".join(source_text(n) for n in tree))
    actual = normalized(dom_text(page.select_one("[data-source-title]")) + dom_text(page.select_one("#rules-body")))
    code_equal = [n["raw"] for n in tree if n["type"] == "block_code"] == [n.get_text() for n in page.select("#rules-body pre code")]
    return expected, actual, code_equal


def check_pages(documents):
    checks, failed = [], []
    for doc in documents:
        page = BeautifulSoup((HERE / doc["output"]).read_text(encoding="utf-8"), "html.parser")
        expected, actual, code_equal = page_text(doc, page)
        passed = actual == expected and code_equal
        checks.append(dict(source=doc["path"].name, page=doc["output"], passed=passed,
                           source_characters=len(expected), page_characters=len(actual), literal_code_preserved=code_equal))
        if not passed:
            failed.append(doc["path"].name)
            diff = "\n".join(unified_diff([expected], [actual], fromfile="source", tofile="page"))
            (HERE / (doc["output"] + ".diff.txt")).write_text(diff, encoding="utf-8")
        print(f'{"PASS" if passed else "FAIL"} {doc["path"].name}: {len(expected)} / {len(actual)}')
    report = dict(passed=not failed, pages=checks, failed=failed,
                  comparison="Independent Mistune source AST vs rendered DOM; whitespace runs normalized only")
    (HERE / "self-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    if failed:
        raise ValueError("正文逐字自检失败：" + "、".join(failed))


def documents_for(release, topics, policy):
    docs = [load_document(path, output, policy) for output, path in rule_sources(release, topics).items()]
    for doc in docs:
        doc["word_count"] = sum(not c.isspace() for c in doc["path"].read_text(encoding="utf-8-sig"))
    return docs


def document_parts(doc, documents, config):
    toc = make_toc(doc, config)
    title = doc["title"].extract()
    title["data-source-title"] = ""
    mark_up(doc["soup"])
    topic_words = (f'专题共 {sum(row["word_count"] for row in documents[1:]):,}' if doc["output"] == "index.html"
                   else f'{escape(title.get_text())} {doc["word_count"]:,}')
    return dict(source_title=str(title), toc=toc, body=str(doc["soup"]),
                charter_words=f'{documents[0]["word_count"]:,}', topic_words=topic_words)


def write_owner_pages(release, docs, config, metadata_raw, destination):
    hashes = {row["relative_path"]: row["sha256"]
              for row in json.loads(metadata_raw.decode("utf-8-sig"))["files"]}
    for doc in docs:
        path = doc["path"]
        if sha256(path.read_bytes()).hexdigest() != hashes.get(path.relative_to(release).as_posix()):
            raise ValueError(f'本人版正文不在本次规则发布中：{doc["output"]}')
    rewrite_links(docs, release)
    pages = {}
    for doc in docs:
        parts = document_parts(doc, docs, config)
        fragment = parts["source_title"] + '<article id="rules-body">' + parts["body"] + '</article>'
        expected, actual, code_equal = page_text(doc, BeautifulSoup(fragment, "html.parser"))
        if not code_equal or expected != actual:
            raise ValueError(f'本人版正文逐字自检失败：{doc["output"]}')
        pages[Path(doc["output"]).stem] = parts
    version = release.name
    destination.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=destination, mode="w", encoding="utf-8", delete=False) as stream:
        pending = Path(stream.name)
        json.dump(dict(release=version, proof=sha256(metadata_raw).hexdigest(), pages=pages),
                  stream, ensure_ascii=False)
    try:
        pending.replace(destination / f"{version}.json")
    finally:
        pending.unlink(missing_ok=True)


def read_inputs(release):
    if release is None:
        pointer = json.loads((RELEASES / "current-rules.json").read_text("utf-8-sig"))
        release = RELEASES / pointer["current"]["release_id"]
    policy_path = HERE.parents[2] / "配置/规则公开改写.json"
    policy = load_policy(json.loads(policy_path.read_text("utf-8-sig")))
    if not (policy["replace"] or policy["hide"]):
        raise RuleCheckError("规则公开改写表为空")
    return release.resolve(), policy


def preview_sources(pages, policy):
    REWRITE_RESULTS.clear()
    pairs = {}
    for output, path in pages.items():
        source = path.read_text("utf-8-sig")
        public = public_source(source, output, policy)
        check_hidden(public, output, policy)
        pairs[output] = source, public
    return pairs


def rewrite_fingerprints(pairs):
    # 只比较本人稿与公开稿有差异的行，跳过行号和两版同步改动的上下文。
    result = {}
    for output, (source, public) in pairs.items():
        if source != public:
            delta = unified_diff(source.splitlines(), public.splitlines(), n=0)
            lines = [line for line in delta if line.startswith(("+", "-"))]
            result[output] = sha256(json.dumps(lines, ensure_ascii=False).encode()).digest()
    return result


def audit(release, base_release):
    report = dict(status="pass", issues=[], public_diff_changed=False, public_diff_changed_files=[],
                  new_topics_not_in_display_table=[])
    try:
        release, policy = read_inputs(release)
        topics = resolve_topics(release)
        report["new_topics_not_in_display_table"] = [key for key, _ in topics if key not in dict(TOPICS)]
        pages = rule_sources(release, topics)
        pairs = preview_sources(pages, policy)
        validate_replace_coverage(policy, REWRITE_RESULTS, pages)
        check_common_cases(COMMON_CASES, policy)
        if base_release:
            current = rewrite_fingerprints(pairs)
            base_pages = rule_sources(base_release, resolve_topics(base_release))
            base = rewrite_fingerprints(preview_sources(base_pages, policy))
            changed = sorted(k for k in current.keys() | base.keys() if current.get(k) != base.get(k))
            report.update(public_diff_changed=bool(changed), public_diff_changed_files=changed)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        report["status"] = "block"
        report["issues"].append(str(exc) if isinstance(exc, RuleCheckError) else f"自检输入异常（{type(exc).__name__}）")
    print(json.dumps(report, ensure_ascii=False))
    return int(bool(report["issues"]))


def main():
    REWRITE_RESULTS.clear()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release", type=Path, default=None,
                        help="规则版本目录；不填就读 E:/.agents/releases/current-rules.json 里当前活动版本")
    parser.add_argument("--toc", type=Path, default=HERE.parent / "目录.json")
    parser.add_argument("--owner-out", type=Path, help="本人正文写入独立的本机运行目录")
    parser.add_argument("--check-only", action="store_true", help="核对已有网页，不重新生成")
    parser.add_argument("--audit-json", action="store_true", help="只读检查公开改写，输出脱敏 JSON")
    parser.add_argument("--base-release", type=Path, help="只读对比指定版本的公开改写差异")
    args = parser.parse_args()
    if args.audit_json or args.base_release:
        return audit(args.release, args.base_release)
    release, policy = read_inputs(args.release)
    topics_in_release = resolve_topics(release)
    check_common_cases(COMMON_CASES, policy)
    documents = documents_for(release, topics_in_release, policy)
    validate_replace_coverage(policy, REWRITE_RESULTS, {doc["output"] for doc in documents})
    records = HERE.parents[3] / ".publish/site-v2-rules"
    records.mkdir(parents=True, exist_ok=True)
    (records / "流水线-规则改写结果.json").write_text(json.dumps(REWRITE_RESULTS, ensure_ascii=False, indent=2), encoding="utf-8")
    trimmed = sum(row.get("kind") == "收起句子" for row in REWRITE_RESULTS)
    if trimmed:
        print(f"规则公开稿：{trimmed} 处句子只给本人稿（详见 .publish/site-v2-rules/流水线-规则改写结果.json）")
    if not args.check_only:
        config = json.loads(args.toc.read_text(encoding="utf-8-sig")) if args.toc.exists() else {}
        metadata_raw = (release / "release.json").read_bytes()
        metadata = json.loads(metadata_raw.decode("utf-8-sig"))
        version = metadata["release_id"]
        if version != release.name:
            raise ValueError("规则发布文件与目录版号不一致")
        date = datetime.fromisoformat(metadata["created_at_utc"]).astimezone(timezone(timedelta(hours=8)))
        template = Template((HERE / "template.html").read_text(encoding="utf-8"))
        # 本人原文先读进来：常见情形按它核依据句，两版约法在同一段放同一个跳转点
        owner_documents = (documents_for(release, topics_in_release, None) if args.owner_out
                           else [load_document(release / "AGENTS.md", "index.html")])
        common, notes = common_cases(documents[0], owner_documents[0], version)
        for note in notes:
            print(note, file=sys.stderr)
        print(f"常见情形：{common.count('rules-common__case')} 条，"
              + (f"{len(notes)} 处要核（见上）" if notes else f"依据句都在 {version} 约法里"))
        rewrite_links(documents, release)
        charter_title = escape(documents[0]["title"].get_text())
        header = header_html()
        # 访客读到的都是公开版：每页醒目标出“公开版”。“个别内容仅本人可见”只写在约法那页（本人 11-25），
        # 整套里有句子只给本人稿时才写；专题页只标“公开版”。
        owner_only = any(doc["trimmed"] for doc in documents)
        for doc in documents:
            title = escape(doc["title"].get_text())
            parts = document_parts(doc, documents, config)
            topics = "\n".join(f'<li><a href="topic-{key}.html"' +
                               (' aria-current="page"' if doc["output"] == f"topic-{key}.html" else '') +
                               f'>{"<wbr>".join(map(escape, name_parts))}</a></li>' for key, name_parts in topics_in_release)
            charter = ('<a href="index.html"' + (' aria-current="page"' if doc["output"] == "index.html" else '') +
                       f'>{charter_title}</a>')
            kicker = ('' if doc["output"] == "index.html" else
                      f'<p class="rules-kicker"><a href="index.html">{charter_title}</a>'
                      '<span class="rules-kicker-sep"> · </span>专题</p>')
            note = owner_only and doc["output"] == "index.html"
            public_mark = ('<p class="rules-public-mark" data-rule-public-mark><span class="rules-public-mark__tag">公开版</span>'
                           + ('<span class="rules-public-mark__note">个别内容仅本人可见</span>' if note else '') + '</p>')
            scope = {"topic-codex-adapter.html": "仅 Codex",
                     "topic-claude-adapter.html": "仅 Claude 桌面版",
                     "topic-antigravity-adapter.html": "仅 Antigravity 桌面版"}.get(doc["output"], "所有 AI 主持")
            page = template.substitute(title=title, scope=scope, kicker=kicker, header=header, charter=charter, public_mark=public_mark,
                                       common=common if doc["output"] == "index.html" else "",
                                       common_motion='<link rel="stylesheet" href="/live/_lib/live-motion.css">' if doc["output"] == "index.html" else "",
                                       version=escape(version), date=date.strftime("%Y-%m-%d %H:%M"),
                                       page_key=Path(doc["output"]).stem, topics=topics, **parts)
            check_hidden(page, doc["output"], policy)
            (HERE / doc["output"]).write_text(page, encoding="utf-8")
    check_pages(documents)
    if args.owner_out and not args.check_only:
        destination = args.owner_out.resolve()
        if destination.is_relative_to(HERE.parents[3]):
            raise ValueError("本人正文必须放在网站工作树外")
        write_owner_pages(release, owner_documents, config, metadata_raw, destination)


if __name__ == "__main__":
    sys.exit(main())
