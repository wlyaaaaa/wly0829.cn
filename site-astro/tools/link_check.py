"""全站站内链接检查（离线，读构建目录 dist）：每页的 <a href>、data-href 里的站内地址，目标页或文件要在 dist 里，
带 #锚点的要在目标页里找得到这个 id。站外地址（http、mailto 等）不查。
用法：python tools/link_check.py <输出 json> [--dist dist] [--skip /,/cockpit/]（skip：由别的任务合入、这里不构建的页）"""
import argparse, html as H, json, os, re, sys, urllib.parse

ap = argparse.ArgumentParser()
ap.add_argument("out"); ap.add_argument("--dist", default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dist"))
ap.add_argument("--skip", default="/,/cockpit/")
a = ap.parse_args()
skip = [x for x in a.skip.split(",") if x]
pages = {}
for root, _, files in os.walk(a.dist):
    for f in files:
        if f.endswith(".html"):
            p = os.path.join(root, f)
            rel = "/" + os.path.relpath(p, a.dist).replace("\\", "/")
            pages[rel] = p
ids_cache = {}


def live_ids_of(path, source):
    rel = os.path.relpath(path, a.dist).replace("\\", "/")
    if not rel.startswith("live/"):
        return set()
    # 只跟随这页实际引用的同目录脚本，兼容构建后的 /releases/<指纹>/ 前缀。
    folder = "/" + rel.rsplit("/", 1)[0] + "/"
    pending = re.findall(r'<script\b[^>]*\bsrc\s*=\s*["\x27]([^"\x27]+)', source, re.I)
    modules = {}
    while pending:
        url = urllib.parse.urljoin("/" + rel, H.unescape(pending.pop()))
        parent, _, name = urllib.parse.urlsplit(url).path.rpartition("/")
        if not (parent + "/").endswith(folder) or not re.fullmatch(r"[\w.-]+\.js", name) or name in modules:
            continue
        script = os.path.join(os.path.dirname(path), name)
        if not os.path.isfile(script):
            continue
        with open(script, encoding="utf-8") as handle:
            modules[name] = js = handle.read()
        pending.extend(re.findall(r'\bimport\s*\(\s*["\x27]([^"\x27]+)', js))
        # 项目页以 [脚本, 样式] 或同目录脚本字面量选取模块，随后 import(script)。
        if "import(script)" in js:
            pending.extend(re.findall(r'\[\s*["\x27]([^"\x27]+\.js)["\x27]\s*,\s*["\x27][^"\x27]+\.css["\x27]', js))
            pending.extend(re.findall(r'["\x27]([^"\x27]*' + re.escape(folder) + r'[\w.-]+\.js)["\x27]', js))
    code = "\n".join(modules.values())
    literal = r'["\x27]([\w-]+)["\x27]'
    # A live page can render a fixed section anchor after its first data load.
    ids = set(re.findall(r'<section\b[^>]*?\s+id\s*=\s*' + literal, code))
    # LiveBoard uses ids.el for the card's DOM id, including cards created in a loop.
    ids.update(re.findall(r'\bids:\s*\{\s*el:\s*' + literal, code))
    for _, values in re.findall(r'\bfor\s*\(const (\w+) of (\[[^\]\n]+\])\)\s*\{\s*'
                                r'const \w+ = [^\n]*?\.card\(\1, [^\n]*?ids:\s*\{\s*el:\s*\1\b', code):
        ids.update(re.findall(literal, values))
    # Project sections created on demand by a deep link also own their block key as id.
    if "function block(key, kind)" in code and "el.id = key;" in code:
        ids.update(set(re.findall(r'\bblock\(\s*' + literal + r'\s*,', code)) &
                   set(re.findall(r'\blocation\.hash\s*===\s*["\x27]#([\w-]+)["\x27]', code)))
        # graphBlock 把 key 交给 block 设为 id。只认沿用它的卡，不能把 data-card 算成锚点。
        if re.search(r'function graphBlock\(key, [^)]+\)\s*\{\s*const \w+ = block\(key,', code):
            for js in modules.values():
                if re.search(r'const card = \(key, [^)]*\) => \{\s*const \w+ = graph\(key,', js):
                    ids.update(re.findall(r'(?<![\w.])card\(\s*' + literal + r'\s*,', js))
    return ids


def ids_of(path):
    if path not in ids_cache:
        s = open(path, encoding="utf-8", errors="replace").read()
        ids = set(H.unescape(x[1]) for x in re.findall(r'\bid\s*=\s*([\"\x27])(.*?)\1', s))
        ids.update(live_ids_of(path, s))
        # 项目页的卡片由同目录 content.js 的 window.PAGE_DATA 在运行时画出（公用/page.js：卡片 id、展开后的 <id>-detail-<i>），
        # 静态 HTML 里没有这些 id，按数据补上。
        page = re.search(r'<body\b[^>]*\sdata-page\s*=\s*([\"\x27])(.*?)\1', s)
        content = os.path.join(os.path.dirname(path), "content.js")
        if page and os.path.isfile(content):
            text = open(content, encoding="utf-8", errors="replace").read()
            if "window.PAGE_DATA = " in text:
                data = json.JSONDecoder().raw_decode(text.split("window.PAGE_DATA = ", 1)[1])[0]
                for item in data.get(H.unescape(page.group(2)), []):
                    if isinstance(item, dict) and item.get("id"):
                        ids.add(item["id"])
                        ids.update(f'{item["id"]}-detail-{i}' for i in range(len(item.get("detail") or [])))
        ids_cache[path] = ids
    return ids_cache[path]


def target_file(url_path):
    path = urllib.parse.unquote(url_path)
    if path.endswith("/"):
        cand = [path + "index.html"]
    elif os.path.splitext(path)[1]:
        cand = [path]
    else:
        cand = [path + "/index.html", path + ".html"]
    for c in cand:
        f = os.path.join(a.dist, *c.lstrip("/").split("/"))
        if os.path.isfile(f):
            return f
    return None


bad, skipped, total = [], 0, 0
for rel, p in sorted(pages.items()):
    s = open(p, encoding="utf-8", errors="replace").read()
    base = "https://wly0829.cn" + rel
    # data-href on livebox divs is an action id, while anchor data-href is a URL.
    pattern = r'<(?:a\b[^>]*?\s(?:href|data-href)|[a-z][\w:-]*\b[^>]*?\shref)\s*=\s*([\"\x27])(.*?)\1'
    for m in re.finditer(pattern, s, re.I):
        href = H.unescape(m.group(2)).strip()
        u = urllib.parse.urlsplit(urllib.parse.urljoin(base, href))
        if not href or u.scheme not in ('http', 'https') or u.hostname not in ('wly0829.cn', 'www.wly0829.cn'):
            continue
        total += 1
        path, frag = u.path, urllib.parse.unquote(u.fragment)
        if any(path == x for x in skip):
            skipped += 1
            continue
        f = target_file(path)
        if not f:
            bad.append({"page": rel, "href": href, "problem": "目标页或文件不在构建里"}); continue
        if frag and f.endswith(".html") and frag not in ids_of(f):
            bad.append({"page": rel, "href": href, "problem": "目标页里没有这个锚点"})
by = {}
for b in bad:
    by.setdefault(b["problem"], []).append(b)
res = {"pages": len(pages), "links": total, "skipped_other_task": skipped, "bad": len(bad), "by_problem": {k: len(v) for k, v in by.items()}, "items": bad}
json.dump(res, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{len(pages)} 页，站内链接 {total} 个（指向首页、驾驶舱的 {skipped} 个不查），有问题 {len(bad)} 个", {k: len(v) for k, v in by.items()})
for b in bad[:30]:
    print("  ", b["page"], b["href"], b["problem"])
