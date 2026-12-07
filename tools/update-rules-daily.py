"""Check the published rules version and rehearse or publish only rules pages."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
from http.client import RemoteDisconnected
import json
import os
from pathlib import Path
import re
import ssl
import runpy
from shutil import copyfile
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import URLError
from urllib.request import Request, urlopen

ORIGIN = "https://wly0829.cn/"
CONTROL_FILES = {"release-identity.json", "release-manifest.json", "sitemap.xml"}
SHARED_CSS = Path("公用/page.css")
SHARED_FONT_DIR = Path("公用/assets/fonts")
SHARED_FONT = re.compile(rb"\b(body-bold|body|title)-[0-9a-f]{16}\.woff2\b")
FONT_CSS = re.compile(rb"\b(article|ui)-[0-9a-f]{16}\.css\b")


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def public(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"Cache-Control": "no-cache"}), timeout=30) as response:
                return response.read()
        except (URLError, ssl.SSLEOFError, RemoteDisconnected) as error:
            cause = error.reason if isinstance(error, URLError) else error
            if not isinstance(cause, (ssl.SSLEOFError, RemoteDisconnected)) or attempt == 2:
                raise
            # 新连接被掐断常连着几秒，隔一会儿再试，免得三次挤在同一阵里。
            time.sleep(10 * (attempt + 1))


def version(html):
    return re.search(rb'data-rule-release="(E\d+)"', html)[1].decode("ascii")


def rule_page(path):
    return path.startswith("rules/") and path.endswith(".html")


def stage_live_project_settings(worktree, pcconfig):
    registry = read(pcconfig / 'registries/dashboard_sources.json')
    sources = registry['project_sources']['wlyaaaaa/wly0829.cn']['sources']
    paths = {audience: sources[f'website.{audience}']['path'] for audience in ('public', 'owner')}
    config = worktree / '.publish/private/live-project.json'
    config.parent.mkdir(parents=True, exist_ok=True)
    config.write_text(json.dumps(paths, ensure_ascii=False), 'utf-8')


def run(args, cwd, *, env=None, output=None, capture=False):
    return subprocess.run([str(arg) for arg in args], cwd=cwd, env=env, check=True, text=True,
                          encoding="utf-8", errors="replace", stdout=subprocess.PIPE if capture else output,
                          stderr=output, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout


def shared_font_names(css):
    names = {match[1]: match[0].decode("ascii") for match in SHARED_FONT.finditer(css)}
    if names.keys() != {b"body", b"body-bold", b"title"}:
        raise ValueError("规则日更无法辨认已发布的三份共用字体")
    return names


def stage_published_resources(saved, destination):
    objects = saved["manifest"]["oss"]["objects"]

    def stage(relative):
        record = objects[relative.as_posix()]
        local = Path(saved["dist_root"]) / relative
        raw = local.read_bytes() if local.is_file() else b""
        if hashlib.sha256(raw).hexdigest() != record["sha256"]:
            raw = public(record["url"])
        if hashlib.sha256(raw).hexdigest() != record["sha256"]:
            raise ValueError("资源与上次成功发布不一致：" + relative.as_posix())
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        return raw

    fonts = shared_font_names(stage(SHARED_CSS))
    fallback = [Path(name) for name in objects if name.startswith("live/_fallback/")]
    for relative in [*(SHARED_FONT_DIR / name for name in fonts.values()), Path("live/_fallback.json"), *fallback]:
        stage(relative)
    for name in ("_site/footer-email-copy.js", "_site/visitor-beacon.js"):
        stage(Path(name))
    font_css = [stage(Path(name)) for name in objects
                if name.startswith("公用/fonts/") and FONT_CSS.fullmatch(Path(name).name.encode())]
    for name, row in objects.items():
        if name.startswith("公用/assets/fonts/") and any(row["url"].encode() in css for css in font_css):
            stage(Path(name))


def build_rules_site(destination, shared, previous):
    # Feed the published fonts and fallback into the ordinary builder before sealing.
    build = runpy.run_path("scripts/build-site.py")["build"]
    seal = build.__globals__["seal"]
    published = shared_font_names((shared / SHARED_CSS).read_bytes())
    prior_oss = read(previous)["oss"]

    def seal_with_published_resources(dist, runtime, *args):
        css = dist / SHARED_CSS
        raw = css.read_bytes()
        generated = shared_font_names(raw)
        for name in set(generated.values()) - set(published.values()):
            (dist / SHARED_FONT_DIR / name).unlink()
        for name in published.values():
            relative = SHARED_FONT_DIR / name
            copyfile(shared / relative, dist / relative)
        css.write_bytes(SHARED_FONT.sub(lambda match: published[match[1]].encode("ascii"), raw))
        font_css = {FONT_CSS.fullmatch(path.name.encode())[1]: path.name.encode()
                    for path in (shared / "公用/fonts").glob("*.css")}
        for page in (dist / "rules").rglob("*.html"):
            raw = page.read_bytes()
            page.write_bytes(FONT_CSS.sub(lambda match: font_css[match[1]], raw))
        for source in (p for p in shared.rglob("*") if p.is_file() and p.relative_to(shared) != SHARED_CSS):
            target = dist / source.relative_to(shared)
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(source, target)

        finalize = runtime.oss.finalize_dist

        def finalize_with_previous(dist, **options):
            manifest = dist / runtime.oss.MANIFEST
            runtime.oss.write(manifest, {**read(manifest), "previous_oss": prior_oss})
            return finalize(dist, **options)

        runtime.oss.finalize_dist = finalize_with_previous
        return seal(dist, runtime, *args)

    build.__globals__["seal"] = seal_with_published_resources
    build(destination.resolve())


def update(args, result, log):
    # The installed entry script lives outside the website checkout.
    sys.path.insert(0, str(args.repo.resolve() / "scripts"))
    import rules_snapshot
    if args.publish or args.rehearse:
        with rules_snapshot.capture(args.rules_release) as snapshot:
            return update_site(args, result, log, snapshot.name, snapshot)
    return update_site(args, result, log, rules_snapshot.active_release(), None)


def update_site(args, result, log, active, snapshot):
    online = version(public(ORIGIN + "rules/"))
    result.update(active=active, online=online)
    if online == active:
        return "unchanged", "规则没变，没发"
    if not (args.publish or args.rehearse):
        return "publication_off", "规则有变化，自动发布尚未开启"

    def command(*cmd, cwd=args.repo, env=None, capture=False):
        log.write("+ " + subprocess.list2cmdline([str(arg) for arg in cmd]) + "\n")
        return run(cmd, cwd, env=env, output=log, capture=capture)

    python_exe = sys.executable.replace("pythonw.exe", "python.exe")

    def python(path, *options):
        command(python_exe, "-B", "-X", "utf8", path, *options, cwd=worktree, env=env)

    shared = Path(command("git", "rev-parse", "--path-format=absolute", "--git-common-dir", capture=True).strip())
    pointer = shared / "wly-oss/published.json"
    saved = read(pointer)
    prior = saved["manifest"]
    if json.loads(public(ORIGIN + "release-identity.json"))["release_id"] != prior["release_id"]:
        raise ValueError("公网版本与本机成功发布记录不一致")
    source = saved["source_commit"]
    result["source_commit"] = source
    holder = f"rules-daily:{os.getpid()}"
    with TemporaryDirectory(prefix="run-", dir=args.state) as folder:
        scratch = Path(folder)
        worktree, dist = scratch / "src", scratch / "dist"
        previous = scratch / "previous.json"
        previous.write_text(json.dumps(prior, ensure_ascii=False), "utf-8")
        shared_assets = scratch / "published-shared"
        stage_published_resources(saved, shared_assets)
        pcconfig = args.pcconfig.resolve()
        env = dict(os.environ, WLY_RULES_RELEASE=active, WLY_RULES_SNAPSHOT=str(snapshot),
                   WLY_LIVE_PCCONFIG_ROOT=str(pcconfig), WLY_OWNER_RULES_OUT=str(scratch / "owner"))
        env.pop("WLY_RULES_SIGNED_PAGES", None)
        env.pop("WLY_LIVE_FALLBACK_CMD", None)
        command("git", "worktree", "add", "--detach", worktree, source)
        try:
            python(args.prepare, "prepare", "--worktree", worktree)
            python(Path(__file__).resolve(), "--build-rules-site", dist, shared_assets, previous)
            if version((dist / "rules/index.html").read_bytes()) != active:
                raise ValueError("规则成品版本与本轮检查不一致")
            manifest = dist / "release-manifest.json"
            built = read(manifest)
            pages = {path: row for path, row in built["files"].items() if rule_page(path)}
            def route(path):
                return "/" + (path[:-10] if path.endswith("/index.html") else path)
            routes = sorted(map(route, pages))
            batch = scratch / "batch.json"
            batch.write_text(json.dumps(dict(run_id=holder, batch_id=holder, source_commit=source,
                release_id=built["release_id"], manifest_sha256=hashlib.sha256(manifest.read_bytes()).hexdigest(),
                allowed_routes=sorted(set(routes) | {route(path) for path in prior["files"] if rule_page(path)}),
                pages={url: dict(route=url, merged_commit=source) for url in routes})), "utf-8")
            scan, dry = scratch / "scan", scratch / "dry"
            python("site-astro/tools/scan_glance.py", "--dist", dist, "--pages", ",".join(routes), "--out", scan)
            publish = ["site-astro/tools/publish_site.py", "--dist", dist, "--scan-result", scan / "scan-result.json",
                       "--update-batch", batch, "--lock-holder", holder, "--rules-only-base", prior["release_id"],
                       "--previous-manifest", previous, "--previous-site-dist", saved["site_dist"]["root"],
                       "--skip-retention"]
            try:
                python(*publish, "--dry-run", "--output", dry)
            except subprocess.CalledProcessError as error:
                receipt = dry / "publish-receipt.json"
                if receipt.is_file():
                    raise ValueError(read(receipt)["error"]) from error
                raise
            plan = read(dry / "publish-receipt.json")
            documents = plan["site_dist"]["changed_files"]
            assets = plan["planned_assets"] + plan["planned_origin_readbacks"]
            result.update(pages=[p for p in documents if rule_page(p)], assets=len(assets),
                          control_files=sorted(set(documents) & CONTROL_FILES))
            if args.publish:
                stage_live_project_settings(worktree, args.pcconfig)
                python(*publish)
                return "published", "规则页已发布并回读"
        finally:
            command("git", "worktree", "remove", "--force", worktree)
    return "dry_run", "发布预演通过，未发布"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("repo", "state", "pcconfig", "prepare"):
        parser.add_argument("--" + name, type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--publish", action="store_true")
    mode.add_argument("--rehearse", action="store_true")
    parser.add_argument("--rules-release", type=lambda value: re.fullmatch(r"E\d+", value)[0])
    args = parser.parse_args()
    if args.rules_release and not args.rehearse:
        parser.error("--rules-release requires --rehearse")
    args.state.mkdir(parents=True, exist_ok=True)
    result = {}
    with (args.state / "latest.log").open("w", encoding="utf-8", buffering=1) as log:
        try:
            status, summary = update(args, result, log)
        except Exception as error:
            status, summary = "failed", "规则检查或更新失败，查看本轮记录"
            log.write(str(error) + "\n")
            result["error"] = str(error)
    result.update(status=status, summary=summary, finished_at=datetime.now(timezone(timedelta(hours=8))).isoformat())
    tmp = args.state / "latest.tmp"
    tmp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", "utf-8")
    tmp.replace(args.state / "latest.json")
    print(json.dumps(result, ensure_ascii=False))
    return int(status == "failed")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--build-rules-site"]:
        build_rules_site(*(Path(value) for value in sys.argv[2:]))
    else:
        sys.exit(main())
