"""Keep already published HTML when a selected update changes a shared asset address."""
import hashlib
import json
import os
import re
import subprocess
from functools import cache
from html import unescape
from http.client import HTTPException
from pathlib import Path
from urllib.parse import quote, unquote

ASSET = re.compile(rb'https://[a-zA-Z0-9.-]+/releases/[^"\'\s<>?#]+')
FONT = re.compile(r'(公用/(?:fonts|assets/fonts)/.+)-[a-f0-9]{16}(\.(?:css|woff2))')
PROJECT_DATA = re.compile(r'([a-z0-9][a-z0-9-]*)/content\.js')
HTML_PAGE = re.compile(rb'<body\b[^>]*\bdata-page="([^"]+)"')
HTML_ASSET = re.compile(rb"""(<(?:script|link)\b[^<>]*?\s(?:src|href)\s*=\s*["'])([^"']+)(["'])""", re.I)
BEACON, COVERS = "_site/visitor-beacon.js", "live/project/cover-links.json"
STATIC_JS = {"header/topbar.js", "motion/motion.js", "_site/footer-email-copy.js",
             "公用/page.js", "公用/button-art.js", "rules/rules.js", "principles/viz.js",
             "wall/wall.js", "live/_lib/live-view-switch.js", "trust-modal/trust-modal.js"}
STATIC_STYLE = re.compile(rb"(?:^//[^\r\n]*\r?\n)?document\.head\.append\(Object\.assign\(document\.createElement"
                          rb"\('style'\), \{ textContent: `[^`$]*` \}\)\);", re.M)
CLIENT = "live/_lib/live-client.js"
# These entry scripts load the live client themselves. Paths are relative to site-v2.
ENTRIES = {
    "index.html": ("home-build/site/index.html", "home.js"),
    "computer-access/index.html": ("first-layer/connect-auth/demo/auth.html", "connect-auth/auth.js"),
    "mcp/index.html": ("first-layer/connect-auth/demo/connect.html", "connect-auth/connect.js"),
}


def private_repos():
    path = Path(os.environ.get("WLY_REPOSITORY_PATHS") or "E:/PCConfig/registries/repository-paths.json")
    entries = json.loads(path.read_text(encoding="utf-8-sig"))["entries"]
    return {row["repo"].casefold() for row in entries if str(row.get("visibility")).upper() != "PUBLIC"}


def repo_name(link):
    match = re.match(r"(?:https?:)?//github\.com/([^/?#]+/[^/?#]+)", link or "", re.I)
    return unquote(match[1]).casefold().removesuffix(".git") if match else ""


def strip_private_sources(config, data, private, project=None):
    configs = [config] if project is None else [config, project]
    hidden = any(item.get("repository", "").casefold() in private for item in configs)
    if hidden:
        for item in configs:
            item.pop("repository", None)
            item.get("buttonArt", {}).pop("看源码", None)
            for group in ("pages", "sections"):
                for page in item.get(group, {}).values():
                    page.get("buttonArt", {}).pop("看源码", None)
    changed = hidden
    for cards in data.values():
        for card in cards:
            buttons = card.get("buttons", [])
            keep = [b for b in buttons if not (hidden and b.get("label") == "看源码")
                    and repo_name(b.get("href")) not in private]
            if keep != buttons:
                card["buttons"] = keep
                changed = True
            # page.js turns these detail rows into GitHub links independently of the cover.
            detail = card.get("detail", [])
            kept = [line for line in detail if not (hidden and line.startswith("代码公开："))
                    and not (line.startswith("源码：") and repo_name("https://github.com/" +
                             line[3:].strip().strip("`")) in private)]
            if kept != detail:
                card["detail"] = kept
                changed = True
    return changed


def routes(batch, route_file):
    return {route_file(route) for route in batch["allowed_routes"]}


def known_addresses(cloud):
    result = {row["url"].encode(): rel for rel, row in cloud["objects"].items()}
    base = cloud["asset_base_url"]
    for key in cloud.get("reference_keys", ()):
        if key.startswith("releases/") and key.count("/") >= 2:
            _, _, rel = key.split("/", 2)
            result.setdefault((base + "/" + quote(key, safe="/~!$&()*+,;=:@-._")).encode(), rel)
    return result


def project_page(body, slug, private=None):
    decoder = json.JSONDecoder()
    config = decoder.raw_decode(body.split("window.PROJECT_CONFIG = ", 1)[1])[0]
    pages = config.pop("pages")
    content = decoder.raw_decode(body.split("window.PAGE_DATA = ", 1)[1])[0]
    if private:
        # A retained page also makes the other cards in its shared script available.
        cards = [card for rows in content.values() for card in rows if isinstance(card, dict)]
        if strip_private_sources(config, {"all": cards}, private) or any(
                repo_name(link) in private for link in re.findall(r"//github\.com/[\w.-]+/[\w.-]+", body, re.I)):
            raise ValueError("旧项目成品仍包含私仓入口")
    return config, pages.get(slug), content.get(slug)


def git_file(root, commit, rel):
    if not re.fullmatch(r"[a-f0-9]{40}", commit or ""):
        return None
    result = subprocess.run(["git", "show", f"{commit}:{rel}"], cwd=root, capture_output=True)
    return result.stdout if result.returncode == 0 else None


def preserve_html(dist, source, previous, changes, allowed, read_previous, root, read_previous_asset=None):
    if not previous or previous["oss"]["asset_base_url"] != source["oss"]["asset_base_url"]:
        return {}
    from selected_project import WEB

    old_index, new_index = map(known_addresses, (previous["oss"], source["oss"]))
    source_diffs = {}
    old_commit, new_commit = previous.get("source_commit"), source.get("source_commit")

    def versions(path):
        if path not in source_diffs:
            source_diffs[path] = [git_file(root, commit, path.as_posix()) for commit in (old_commit, new_commit)]
        return source_diffs[path]

    # Derive shared assets from the frozen selection. A file changed in Git
    # alone is not evidence that this batch uses it.
    old_objects, new_objects = previous["oss"]["objects"], source["oss"]["objects"]
    selected_assets = set()
    for page in allowed & source["files"].keys():
        if not (page.startswith("live/") or page in ENTRIES):
            continue
        for _, url, _ in HTML_ASSET.findall((dist / page).read_bytes()):
            asset = new_index.get(url)
            if asset in new_objects and new_objects[asset]["url"].encode() == url:
                selected_assets.add(asset)
    if CLIENT in new_objects:
        for _, entry in ENTRIES.values():
            if entry in selected_assets and new_objects[CLIENT]["url"].encode() in ASSET.findall((dist / entry).read_bytes()):
                selected_assets.add(CLIENT)

    def unchanged(path):
        before, after = versions(Path("site-v2") / path)
        return before is not None and before == after

    def live_url(url, asset):
        old, new = old_objects.get(asset), new_objects.get(asset)
        if not (old and new) or url == new["url"].encode():
            return url
        # A previously pinned address can outlive several selected releases.
        if old["key"] == new["key"]:
            if old["sha256"] == new["sha256"] and unchanged(asset):
                return new["url"].encode()
        elif asset in selected_assets:
            before, after = versions(Path("site-v2") / asset)
            if (before is not None and after is not None and before != after
                    and hashlib.sha256(before).hexdigest() == old.get("source", {}).get("sha256")
                    and hashlib.sha256(after).hexdigest() == new.get("source", {}).get("sha256")):
                return new["url"].encode()
        return url

    def compare_links(page, body):
        page_path, entry = ENTRIES.get(page, (page, None))

        def compare_link(match):
            url = match[2]
            asset = old_index.get(url, "")
            new = new_objects.get(asset)
            if not new or url == new["url"].encode():
                return match[0]
            if asset.startswith("live/") and asset.endswith((".js", ".css")):
                target = live_url(url, asset)
            elif asset == entry and read_previous_asset and asset in old_objects:
                if not unchanged(Path(page_path).with_name(Path(entry).name)):
                    return match[0]
                raw = read_previous_asset(asset, url.decode())
                adjusted = ASSET.sub(lambda m: live_url(m[0], CLIENT) if old_index.get(m[0]) == CLIENT else m[0], raw)
                if adjusted == raw or adjusted != (dist / asset).read_bytes():
                    return match[0]
                target = new["url"].encode()
            else:
                return match[0]
            if target == url or not unchanged(page_path):
                return match[0]
            return match[1] + target + match[3]

        return HTML_ASSET.sub(compare_link, body)

    @cache
    def added_ids(url):
        pinned = url != old_objects[BEACON]["url"].encode()
        if pinned and any(old_objects[p][k] != new_objects[p][k] for p in (BEACON, COVERS) for k in ("key", "sha256")):
            return ()
        before, after = versions(Path("scripts/visitor-beacon.js"))
        if not before or before != after or not (pinned or BEACON in selected_assets):
            return ()
        maps = versions(Path("site-v2") / COVERS)
        for objects, data in zip((old_objects, new_objects), maps):
            script, table = objects[BEACON], objects[COVERS]
            if not data or any(hashlib.sha256(raw).hexdigest() != row.get("source", {}).get("sha256")
                               for raw, row in ((before, script), (data, table))):
                return ()
            rendered = before.replace(b"/live/project/cover-links.json", table["url"].encode())
            if table["source"]["sha256"] != table["sha256"] or hashlib.sha256(rendered).hexdigest() != script["sha256"]:
                return ()
        raw = read_previous_asset(BEACON, url.decode())
        refs = [ref for ref in ASSET.findall(raw) if old_index.get(ref) == COVERS]
        if len(refs) != 1 or before.replace(b"/live/project/cover-links.json", refs[0]) != raw:
            return ()
        if (dist / COVERS).read_bytes() != maps[1] or (dist / BEACON).read_bytes() != rendered:
            return ()
        original, current = json.loads(read_previous_asset(COVERS, refs[0].decode())), json.loads(maps[1])
        added = current.keys() - original.keys()
        if not original.items() < current.items():
            return ()
        if not pinned and not {f"{slug}/project.html" for slug in added} <= allowed & source["files"].keys():
            return ()
        ids = added | {current[slug] for slug in added}
        return ids if ids.isdisjoint(original.keys() | set(original.values())) else ()

    @cache
    def static_script(url):
        asset = old_index.get(url, "")
        old, new = old_objects.get(asset), new_objects.get(asset)
        if not old or not new or old["url"].encode() != url:
            return None
        if any(old[k] != new[k] for k in ("key", "url", "sha256", "source")):
            return None
        if asset not in STATIC_JS and not PROJECT_DATA.fullmatch(asset):
            return None
        raw = read_previous_asset(asset, url.decode())
        if PROJECT_DATA.fullmatch(asset):
            # Only literal project data and static style blocks. Custom code needs review.
            data = STATIC_STYLE.sub(b"", raw)
            parts = re.fullmatch(rb"window\.PROJECT_CONFIG = (.*?);\s*window\.PAGE_DATA = (.*?);\s*", data, re.S)
            try:
                if not parts or not all(isinstance(json.loads(v), dict) for v in parts.groups()):
                    return None
            except ValueError:
                return None
        return raw if raw == (dist / asset).read_bytes() else None

    check_beacon = read_previous_asset and {BEACON, COVERS} <= old_objects.keys() & new_objects.keys()

    def compare_beacon(page, body):
        if not check_beacon or page.startswith("live/") or page in ENTRIES:
            return body
        tag = re.search(rb'<script data-site-visitors(?: defer)? src="([^"]+)"></script>', body)
        if not tag or old_index.get(tag[1]) != BEACON or tag[1] == new_objects[BEACON]["url"].encode():
            return body
        ids = added_ids(tag[1])
        if not ids or re.search(rb"<[^>]*\son\w+\s*=|javascript:", body, re.I):
            return body
        sources = [body, page.encode()]
        for attrs, inline in re.findall(rb'<script\b([^>]*)>(.*?)</script>', body, re.I | re.S):
            if not attrs and inline and versions(WEB / "公用/page-loader.js") == [inline, inline]:
                continue
            match = re.search(rb'\s(?:data-)?src="([^"]+)"', attrs)
            if inline or not match:
                return body
            if match[1] != tag[1]:
                sources.append(static_script(match[1]))
        if not all(sources):
            return body
        text = unquote(unescape(b"\n".join(sources).decode()))
        if any(identity in text for identity in ids):
            return body
        return body[:tag.start(1)] + new_objects[BEACON]["url"].encode() + body[tag.end(1):]

    def normalize(body, index, techniques, old_page=""):
        if old_page.startswith("live/") or old_page in ENTRIES:
            body = compare_links(old_page, body)

        def normalize_asset(match):
            rel = index.get(match[0], "")
            if (font := FONT.fullmatch(rel)):
                return (font[1] + font[2]).encode("utf-8")
            if PROJECT_DATA.fullmatch(rel) or rel == "公用/page.css":
                techniques.add(rel)
                return rel.encode("utf-8")
            return match[0]
        return ASSET.sub(normalize_asset, body)

    current_private_repos = cache(private_repos)

    @cache
    def project_bytes(asset, url=None):
        try:
            if url is None:
                return (dist / asset).read_bytes()
            return read_previous_asset(asset, url) if read_previous_asset else None
        except (OSError, HTTPException, KeyError, ValueError):
            # Missing or unverifiable old objects cannot justify keeping the old HTML.
            return None

    @cache
    def same_project_asset(asset, url):
        # An old page may still point to an earlier release than the last manifest.
        raw = project_bytes(asset)
        if not raw:
            return False
        row = old_objects.get(asset, {})
        if row.get("url") == url and row.get("sha256"):
            return hashlib.sha256(raw).hexdigest() == row["sha256"]
        return raw == project_bytes(asset, url)

    def same_page(asset, before, after):
        old_raw, new_raw = versions(WEB / asset)
        if not PROJECT_DATA.fullmatch(asset):
            return old_raw is not None and old_raw == new_raw
        if not old_raw or not new_raw:
            return False
        urls = [url.decode() for url in ASSET.findall(before) if old_index.get(url) == asset]
        if not urls:
            return False
        if old_raw == new_raw:
            # Only build inputs changed: no selected source edit explains a new script.
            return all(same_project_asset(asset, url) for url in urls)
        match = HTML_PAGE.search(after)
        if not match:
            return False
        try:
            slug = match[1].decode("utf-8")
            if project_page(old_raw.decode("utf-8-sig"), slug) != project_page(new_raw.decode("utf-8-sig"), slug):
                return False
            current = project_bytes(asset)
            if not current:
                return False
            page = project_page(current.decode("utf-8-sig"), slug)
            for url in urls:
                prior = project_bytes(asset, url)
                if not prior or project_page(prior.decode("utf-8-sig"), slug, current_private_repos()) != page:
                    return False
        except (KeyError, ValueError, IndexError, TypeError, AttributeError):
            return False
        return True

    retained = {}
    for change in changes:
        rel = change["path"]
        if (not rel.endswith(".html") or rel in allowed or rel not in previous["files"]
                or rel not in source["files"]):
            continue
        after = (dist / rel).read_bytes()
        before = read_previous(rel)
        if hashlib.sha256(before).hexdigest() != previous["files"][rel]["sha256"]:
            raise ValueError("上一成功版本页面的字节与清单不符：" + rel)
        techniques = set()
        compared = compare_beacon(rel, before)
        if normalize(compared, old_index, techniques, rel) != normalize(after, new_index, techniques):
            continue
        if all(same_page(asset, before, after) for asset in techniques):
            retained[rel] = before
    return retained
