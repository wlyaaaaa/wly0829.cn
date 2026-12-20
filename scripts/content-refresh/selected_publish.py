"""Keep already published HTML when a selected update changes a shared asset address."""
import hashlib
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import quote

ASSET = re.compile(rb'https://[a-zA-Z0-9.-]+/releases/[^"\'\s<>?#]+')
FONT = re.compile(r'(公用/(?:fonts|assets/fonts)/.+)-[a-f0-9]{16}(\.(?:css|woff2))')
PROJECT_DATA = re.compile(r'([a-z0-9][a-z0-9-]*)/content\.js')
HTML_PAGE = re.compile(rb'<body\b[^>]*\bdata-page="([^"]+)"')
HTML_ASSET = re.compile(rb"""(<(?:script|link)\b[^<>]*?\s(?:src|href)\s*=\s*["'])([^"']+)(["'])""", re.I)
CLIENT = "live/_lib/live-client.js"
# These entry scripts load the live client themselves. Paths are relative to site-v2.
ENTRIES = {
    "index.html": ("home-build/site/index.html", "home.js"),
    "computer-access/index.html": ("first-layer/connect-auth/demo/auth.html", "connect-auth/auth.js"),
    "mcp/index.html": ("first-layer/connect-auth/demo/connect.html", "connect-auth/connect.js"),
}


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


def project_page(body, slug):
    decoder = json.JSONDecoder()
    config = decoder.raw_decode(body.split("window.PROJECT_CONFIG = ", 1)[1])[0]
    pages = config.pop("pages")
    content = decoder.raw_decode(body.split("window.PAGE_DATA = ", 1)[1])[0]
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
        if normalize(before, old_index, techniques, rel) != normalize(after, new_index, techniques):
            continue
        # A generated project script holds separate arrays for each page.
        # Compare the unselected page's own source data before retaining its old script.
        same_content = True
        for asset in techniques:
            old_raw, new_raw = versions(WEB / asset)
            if old_raw is not None and old_raw == new_raw:
                continue
            match = HTML_PAGE.search(after)
            if not (match and old_raw and new_raw and PROJECT_DATA.fullmatch(asset)):
                same_content = False
                break
            slug = match[1].decode("utf-8")
            try:
                same_content = project_page(old_raw.decode("utf-8-sig"), slug) == project_page(new_raw.decode("utf-8-sig"), slug)
            except (KeyError, ValueError, IndexError):
                same_content = False
            if not same_content:
                break
        if same_content:
            retained[rel] = before
    return retained
