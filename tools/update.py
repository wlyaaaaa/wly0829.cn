"""The selected-page checklist used by the existing website update instructions."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from functools import cache
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / part) for part in ("scripts/content-refresh", "site-astro/tools")]
from editorial_ledger import (
    Ledger, atomic_write_bytes, companion_root, read_json, validate_book_reviews, valid_time, write_json,
)
import selected_project
import update_source_diffs
from update_source_diffs import SCHEMA, publishable, readback_commit, verified_publication

RUNS = Path("E:/Cache/wly-site-build/refresh-runs")
SOURCE_REGISTRY = Path("E:/PCConfig/registries/dashboard_sources.json")
FINGERPRINT = re.compile(r"[a-f0-9]{40}")
REPORT = Path("E:/.agents/skills/report-page/scripts/New-ReportPage.ps1")
STEPS = dict(renames="查改名", before="保留改前图", convert="改稿换进网页", scan="验成品", publish="发布回读")
REQUIRED_REVIEWS = {
    "/live/": "实况：逐项核 docs/update.md 第九节（含项目页模块抽查）",
    "/rules/": "规则：对照活动版本、专题名单和适用范围",
    "/guides/": "手册：核对全部非 frozen / 非归档册（结合 watch_sources 与全站变化，B/C/A 同核本人稿，并查临时册完成转归档或清理）",
}


def now():
    return datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds")


def python(script, *args, check=True):
    return subprocess.run([sys.executable, "-B", "-X", "utf8", str(ROOT / script), *map(str, args)],
                          cwd=ROOT, check=check).returncode


def get_active():
    paths = [p for p in RUNS.glob("update-*/update-batch.json") if not read_json(p).get("finished_at")]
    if len(paths) > 1:
        raise ValueError("有多趟更新未结束，请明确传 --batch")
    return paths[0] if paths else None


@contextmanager
def run_lock(batch):
    # All entrypoints for this run share a Windows file lock. The OS releases it on interruption.
    import msvcrt
    batch.parent.mkdir(parents=True, exist_ok=True)
    lock_dir = RUNS if batch.is_relative_to(RUNS.resolve()) else batch.parent
    with (lock_dir / ".update.lock").open("a+b") as handle:
        handle.seek(0)
        try:
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            raise ValueError("这一趟已经在跑，请等当前命令结束") from None
        try:
            yield
        finally:
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)


def init(batch, plan):
    if batch.exists():
        raise ValueError("已有这趟清单，请用 status 接着跑")
    active = get_active() if batch.is_relative_to(RUNS.resolve()) else None
    if active:
        raise ValueError(f"先继续这趟更新：{active}")
    pages = plan["pages"]
    if not pages:
        raise ValueError("清单没有选定页")
    routes = set()
    for ident, row in pages.items():
        if not re.fullmatch(r"[a-z0-9][a-z0-9_.-]*", ident):
            raise ValueError(f"无效页编号：{ident}")
        if not row["title"].strip() or not row["reason"].strip():
            raise ValueError(f"漏写页名或改动原因：{ident}")
        route = row["route"]
        parsed = urlsplit(route)
        if not route.startswith("/") or parsed.netloc or parsed.query or parsed.fragment or ".." in Path(route).parts or "\\" in route:
            raise ValueError(f"无效页地址：{route}")
        if route in routes:
            raise ValueError(f"重复页：{route}")
        routes.add(route)
    if any(not entry["old"].strip() or not entry["new"].strip() for entry in plan.get("renames", [])):
        raise ValueError("改名记录须同时写原称呼和现称呼")
    validate_book_reviews(plan.get("book_reviews", {}))
    return {**plan, "schema": SCHEMA, "run_id": batch.parent.name, "created_at": now(),
            "repository": str(ROOT), "required_reviews": REQUIRED_REVIEWS, "progress": {}, "attempts": []}


def git_at(path, *args):
    proc = subprocess.run(["git", "-C", path, *args], capture_output=True, text=True, encoding="utf-8")
    return proc.stdout.strip() if proc.returncode == 0 else None


def ranges():
    # One endpoint per repository for this inventory, even if commits arrive mid-run.
    revision = cache(git_at)
    print("每轮必核页面：")
    for route, review in REQUIRED_REVIEWS.items():
        print(f"- {route} {review}")
    common = git_at(ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir")
    receipt = Path(common) / "wly-oss/published.json" if common else None
    published = read_json(receipt) if receipt and receipt.is_file() else {}
    if published.get("schema") == "wly.site-publication.v1" and published.get("deployment"):
        verified_at = datetime.fromisoformat(published["verified_at_beijing"]).astimezone(timezone(timedelta(hours=8)))
        print(f"最近正式发布：{verified_at.isoformat(timespec='seconds')}，源码 {published['source_commit']}，成品 {published['commit']}")
    else:
        print("未取得最近正式发布的成功回执")
    print()
    ledger = Ledger(ROOT)
    registry = Path("E:/PCConfig/registries")
    paths = {row["repo"].casefold(): row["path"] for row in read_json(registry / "repository-paths.json")["entries"]}
    policies = {row["repo"].casefold(): row["website"]
              for row in read_json(registry / "website-projects.json")["entries"]}
    table = ledger.companion / "files/site-v2/trial/first-projects/表/归属表.md"
    catalog = table.read_text("utf-8-sig")
    projects = {row["id"]: row.get("source", {}).get("repo", "") for row in ledger.projects}
    print("| 账 | 来源仓库 | 本机仓库 | 路径范围 | 起点 | 最早页账参考 | 本机 HEAD | 非合并提交 | 上次细读 | 状态 |")
    print("|---|---|---|---|---|---|---|---:|---|---|")
    approved = {}
    for title, prefix in (("项目表", "project-"), ("技能表", "skill-")):
        section = re.search(r"^## " + title + r"\s*\n(.*?)(?=^## |\Z)", catalog, re.M | re.S)[1]
        rows = [[cell.strip() for cell in line.strip("|").split("|")] for line in section.splitlines() if line.startswith("|")]
        status_column = rows[0].index("状态")
        approved[title] = {row[0].casefold(): (row[status_column], row[2]) for row in rows[2:]}
        for row in sorted(rows[2:]):
            ident = row[0]
            if row[status_column] not in {"做完", "要做"}:
                continue
            book = "website" if prefix == "project-" and ident == "wly0829-cn" else prefix + ident
            data = ledger.read(book)
            skill = prefix == "skill-"
            primary = "wlyaaaaa/.agents" if skill else projects.get(ident, "")
            if "/" not in primary:
                primary = next(iter(data["source_repositories"]), "") if len(data["source_repositories"]) == 1 else ""
            audited = {repo.casefold(): (repo, detail) for repo, detail in data.get("reviewed_sources", {}).items()}
            reviewed = {**({primary.casefold(): (primary, {})} if primary or not audited else {}), **audited}
            for key, (repo, detail) in sorted(reviewed.items()):
                path, tip, count = paths.get(key), None, "—"
                scope = detail.get("path", "skills/" + ident) if skill else ""
                start = detail.get("commit")
                reference = None if start else min(
                    (source for page in data["pages"].values() for name, source in page.get("checked_sources", {}).items()
                     if name.casefold() == key and valid_time(source.get("time"))),
                    key=lambda source: datetime.fromisoformat(source["time"].replace("Z", "+00:00")), default=None)
                visibility = policies.get(key, {}).get("visibility")
                if visibility == "frozen_static":
                    status = "冻结"
                elif visibility == "hidden":
                    status = "不上网站"
                elif not path or not (Path(path) / ".git").exists() or not (tip := revision(path, "rev-parse", "HEAD")):
                    status = "本机仓库未登记或不可读"
                else:
                    if scope and not (Path(path) / scope).is_dir() and (plugin := next(Path(path).glob(f"plugins/*/{scope}/SKILL.md"), None)):
                        scope = plugin.parent.relative_to(path).as_posix()
                    basis = start or (reference or {}).get("commit")
                    status = "可读" if basis else "待定起点"
                    if basis:
                        if revision(path, "merge-base", "--is-ancestor", basis, tip) is None:
                            status = "起点不在本机 HEAD 历史"
                        else:
                            count = git_at(path, "rev-list", "--full-history", "--no-merges", "--count", f"{basis}..{tip}",
                                           *(("--", scope) if scope else ())) or "—"
                            if count != "—" and not start:
                                count += "（页账参考）"
                cells = (book, repo or "无登记", path or "无登记", scope or "全仓", start or "无记录",
                         (reference or {}).get("commit", "—"), tip or "—", count, data.get("last_deep_read", "无记录"), status)
                print("| " + " | ".join(cells) + " |")
    guide_reviews(ledger.companion, paths)
    return paths, policies, ledger.projects, approved


def default_guide_slug():
    script = ROOT / "site-v2/first-layer/guides-page/guide_pages.py"
    if script.is_file():
        match = re.search(r"^DEFAULT\s*=\s*['\"]([^'\"]+)['\"]", script.read_text("utf-8-sig"), re.M)
        if match:
            return match[1]
    return "shortcuts"


def read_guide_manifests(folder):
    items = {}
    if not folder or not folder.is_dir():
        return items
    for path in sorted([*folder.glob("*.json"), *folder.glob("*/guide.json")]):
        try:
            data = read_json(path)
        except Exception:
            continue
        if slug := data.get("slug"):
            items[slug] = (path, data)
    return items


def _norm_token(text):
    return re.sub(r"[-_]+", "", text.casefold())


def _is_snapshot_file(path):
    name = Path(path).name
    return name in ("live.rules.json", "live.snapshot.json") or name.endswith(".snapshot.json")


def _is_noise_commit(subject, files):
    if subject.startswith(("刷新实况", "自动补齐", "更新待办登记")):
        return True
    return bool(files) and all(_is_snapshot_file(f) for f in files)


def _guide_since(pub_path, priv_path, updated):
    try:
        updated_date = date.fromisoformat(updated)
    except (TypeError, ValueError):
        return None
    stamps = []
    for path in (pub_path, priv_path):
        if not path or not path.is_file():
            continue
        committed = git_at(str(path.parent), "log", "-1", "--format=%cI", "--", path.name)
        if not committed:
            continue
        try:
            dt = datetime.fromisoformat(committed).astimezone(timezone(timedelta(hours=8)))
        except ValueError:
            continue
        if dt.date() == updated_date:
            stamps.append(dt)
    if stamps:
        return min(stamps).isoformat(timespec="seconds")
    return f"{updated_date.isoformat()}T00:00:00+08:00"


def _resolve_watch_repo(repo_spec, paths):
    key = repo_spec.casefold()
    if key in paths:
        return repo_spec, paths[key]
    norm = _norm_token(key)
    for repo, local in paths.items():
        if _norm_token(repo) == norm or ("/" not in key and _norm_token(repo.rsplit("/", 1)[-1]) == norm):
            return repo, local
    return repo_spec, None


def _repo_commits_since(repo_path, since_iso, cache_map):
    cache_key = (repo_path, since_iso)
    if cache_key in cache_map:
        return cache_map[cache_key]
    raw = git_at(repo_path, "log", "--no-merges", f"--after={since_iso}", "--name-only", "--format=COMMIT:%h\t%s")
    commits = []
    current = None
    for line in (raw or "").splitlines():
        if line.startswith("COMMIT:"):
            head = line[7:]
            sha, _, subject = head.partition("\t")
            current = (sha, subject, [])
            commits.append(current)
        elif line.strip() and current is not None:
            current[2].append(line.strip())
    commits = [c for c in commits if not _is_noise_commit(c[1], c[2])]
    cache_map[cache_key] = commits
    return commits


def _guide_watch_notes(sources, since_iso, paths, cache_map):
    if not sources:
        return ["未登记 watch_sources"]
    if not since_iso:
        return ["核对日无效，跳过源头提交比对"]
    hits, missing = [], []
    for raw_source in sources:
        repo_spec, _, scope_raw = raw_source.partition(":")
        repo_spec = repo_spec.strip()
        scopes = [_norm_token(part.strip()) for part in scope_raw.split(",") if part.strip()]
        _, local_path = _resolve_watch_repo(repo_spec, paths)
        if not local_path or not (Path(local_path) / ".git").exists():
            missing.append(repo_spec)
            continue
        commits = _repo_commits_since(local_path, since_iso, cache_map)
        matched = []
        sample_files = []
        for sha, subject, files in commits:
            real_files = [f for f in files if not _is_snapshot_file(f)]
            if not scopes:
                matched.append((sha, subject, real_files))
                sample_files.extend(real_files)
                continue
            hit_files = [f for f in real_files if any(tok in _norm_token(f) for tok in scopes)]
            if hit_files or (not real_files and any(tok in _norm_token(subject) for tok in scopes)):
                matched.append((sha, subject, hit_files))
                sample_files.extend(hit_files)
        if matched:
            names = list(dict.fromkeys(Path(f).name for f in sample_files))[:3]
            suffix = f"：{'、'.join(names)}" if names else ""
            hits.append(f"{raw_source}({len(matched)}条{suffix})")
    result = []
    if hits:
        result.append(f"关联源头有新提交（{'；'.join(hits)}）")
    elif not missing:
        result.append("关联源头暂无新提交")
    if missing:
        result.append(f"源头未查到（{'、'.join(missing)}）")
    return result


def guide_reviews(companion, paths=None):
    content = ROOT / "site-v2/first-layer/guides-page/content"
    public = read_guide_manifests(content)
    env_private = os.environ.get("WLY_PRIVATE_GUIDES_DIR")
    private_dir = Path(env_private).resolve() if env_private else companion / "files/.publish/private/guides"
    private = read_guide_manifests(private_dir) if private_dir.is_dir() else {}
    slugs = set(public) | set(private)
    if not slugs:
        return
    if paths is None:
        reg_path = Path("E:/PCConfig/registries/repository-paths.json")
        paths = ({row["repo"].casefold(): row["path"] for row in read_json(reg_path)["entries"]}
                 if reg_path.is_file() else {})
    log_cache = {}
    today = datetime.now(timezone(timedelta(hours=8))).date()
    rows = []
    for slug in slugs:
        pub_path, pub = public.get(slug, (None, {}))
        priv_path, priv = private.get(slug, (None, {}))
        merged = {**pub, **{k: v for k, v in priv.items() if k not in ("sections", "body_html", "body_file", "style_file")}}
        title = merged.get("title", slug)
        vis = merged.get("visibility", "?")
        is_archived = isinstance(merged.get("archived"), dict) and "retired" not in merged
        is_temp = bool(merged.get("temporary")) and not is_archived and "retired" not in merged
        maint = ("退役短卡" if "retired" in merged else "已归档" if is_archived
                 else "临时" if is_temp else merged.get("maintenance", "on_change"))
        updated = pub.get("updated_at") or priv.get("updated_at") or "—"
        sources = list(dict.fromkeys([*(pub.get("watch_sources") or ()), *(priv.get("watch_sources") or ())]))
        watch = "；".join(sources) if sources else "—"
        notes = []
        if "retired" in merged:
            done_at = (merged.get("retired") or {}).get("done_at", "")
            try:
                days = (today - date.fromisoformat(done_at)).days
            except ValueError:
                days = None
            if days is not None and days >= 30:
                notes.append(f"归档已满 {days} 天（≥30 天），本轮移除清单")
            elif days is not None:
                notes.append(f"归档短卡保留中（已 {days} 天）")
            else:
                notes.append(f"归档日期待核（{done_at or '缺 done_at'}）")
        elif is_archived:
            arch = merged.get("archived") or {}
            arch_at = (arch.get("at") or arch.get("done_at") or "").strip()
            arch_reason = (arch.get("reason") or arch.get("summary") or "").strip()
            detail = "：".join(part for part in (arch_at, arch_reason) if part)
            notes.append(f"已归档，通常不再维护，跳过（{detail}）" if detail else "已归档，通常不再维护，跳过（仅本人点名或确有必要时再动）")
        elif maint == "frozen":
            notes.append("冻结，跳过（仅本人点名才动）")
        elif is_temp:
            done_when = merged.get("done_when") or "见正文"
            notes.append(f"核完成判据（{done_when}），办妥后转归档手册留存")
        else:
            notes.append("本轮核对（公私双稿同核）" if vis in ("A", "B", "C") else "本轮核对")
            if pub and priv and pub.get("updated_at") != priv.get("updated_at"):
                notes.append(f"公私核对日不一致（公开 {pub.get('updated_at')} / 本人 {priv.get('updated_at')}）")
            if vis in ("B", "C") and private_dir.is_dir() and not priv:
                notes.append("缺少本人稿")
            if pub_path and pub_path.parent != content:
                for script in sorted(pub_path.parent.glob("sync_*.py")):
                    try:
                        proc = subprocess.run([sys.executable, "-B", "-X", "utf8", str(script), "--check"],
                                              capture_output=True, text=True, encoding="utf-8", timeout=15)
                        if proc.returncode:
                            detail = (proc.stderr or proc.stdout or "").strip().splitlines()
                            reason = detail[-1] if detail else f"退出码 {proc.returncode}"
                            notes.append(f"同步脚本已过期（{script.name}：{reason}），构建前先跑")
                        else:
                            notes.append(f"同步脚本一致（{script.name}）")
                    except (OSError, subprocess.SubprocessError) as error:
                        notes.append(f"同步核对未执行（{script.name}：{error}）")
            since_iso = _guide_since(pub_path, priv_path, updated)
            notes.extend(_guide_watch_notes(sources, since_iso, paths, log_cache))
        tier = 3 if "retired" in merged else 2 if is_archived else 1 if is_temp else 0
        sort_key = (tier, merged.get("order", 999), slug)
        rows.append((sort_key, (slug, title, vis, maint, updated, watch, "；".join(notes))))
    print()
    print("手册核对清单（每轮必核全部非 frozen、非归档册）：")
    if not private_dir.is_dir():
        print(f"提示：本人稿目录不存在（{private_dir}），核对 B/C/A 册前请先同步私有配套或设 WLY_PRIVATE_GUIDES_DIR。")
    print("| 手册 | 名称 | 档位 | 维护 | 核对日 | 关联源头 | 本轮核对提示 |")
    print("|---|---|---|---|---|---|---|")
    for _, cells in sorted(rows, key=lambda item: item[0]):
        print("| " + " | ".join(" ".join(str(cell).splitlines()).replace("|", "｜") for cell in cells) + " |")


def before(state, folder):
    prior = state["progress"].get("before", {}).get("output", {})
    return {ident: selected_project.snapshot_before(ROOT, folder, ident, row, prior.get(ident, {}))
            for ident, row in state["pages"].items() if row.get("images") and not row.get("new")}


def convert(state, folder, pages=None):
    grouped, assets, evidence = {}, {}, {}
    selected = {key: row for key, row in state["pages"].items() if row.get("draft_dir") and not row.get("deferred")}
    if pages is not None:
        requested = {page.strip() for page in pages.split(",")}
        routes = {row["route"]: key for key, row in selected.items()}
        if unknown := requested - selected.keys() - routes.keys():
            raise ValueError("不在本轮可转稿页中：" + ", ".join(sorted(unknown)))
        prior = state["progress"].get("convert", {}).get("output", {})
        evidence = {key: prior[key] for key in selected if key in prior}
        selected = {k: row for k, row in selected.items() if k in requested or row["route"] in requested}
    if selected:
        converter = selected_project.dependencies(companion_root(ROOT))
    for ident, row in selected.items():
        if row.get("images") and not row.get("new") and ident not in state["progress"].get("before", {}).get("output", {}):
            raise ValueError(f"先为这张页保存改前图：{row['title']}")
        web, settings = selected_project.section(ROOT, row)
        path = web / "content.js"
        raw = grouped[path] if path in grouped else path.read_bytes().decode("utf-8")
        grouped[path], images = selected_project.prepare_page(ROOT, folder, ident, row, converter, raw, web, settings)
        inputs = selected_project.input_hashes(row)
        for key, (target, report_image, data) in images.items():
            digest = inputs[str(Path(row["images"][key]))]
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError(f"转页期间图片改变：{key}")
            for path in (target, report_image):
                if path in assets and assets[path][1] != digest:
                    raise ValueError(f"不同图片使用同一文件名：{path.name}")
                assets[path] = data, digest
        evidence[ident] = {"images": {key: str(values[1]) for key, values in images.items()},
                           "inputs": inputs}
    for path, (data, digest) in assets.items():
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            selected_project.save_image(path, data)
    for path, raw in grouped.items():
        if path.read_bytes() != raw.encode("utf-8"):
            atomic_write_bytes(path, raw.encode("utf-8"))
    if grouped:
        # 提前提示，完整的公开检查仍在正式组装时执行。
        try:
            policy = selected_project.load("site_public_words", ROOT / "scripts/site_public_words.py")
            routes = {row["route"] for row in selected.values()}
            web = ROOT / selected_project.WEB
            included = routes | {"/" + row["project"] + "/content.js" for row in selected.values()}
            blocked = ({"file": "dist" + rel} for pattern in ("*/*.html", "*/content.js")
                       for path in web.glob(pattern) if (rel := "/" + path.relative_to(web).as_posix()) not in included)
            report = policy.legal_review_report(web, blocked)
            for route in sorted(routes & {item["page"] for item in report["pending"]}):
                print(f"讲解页词句待核对 {route}", file=sys.stderr)
            incomplete = bool(report["errors"])
        except Exception:
            incomplete = True
        if incomplete:
            print("讲解页词句提示未扫完，组装时再核对", file=sys.stderr)
    return evidence


def rename_drafts(drafts):
    """主稿和已并入的补页优先用单页稿。整稿只取转页时属于本页的图节和按钮。"""
    converter = None
    for config in sorted((ROOT / selected_project.WEB).glob("*/project.json")):
        project = config.parent.name
        directory = drafts / project
        bases = [directory] + [p.parent for p in sorted(directory.glob("只补技能页/*/已并入.txt"))]
        whole = directory / "内容稿.md"
        parsed = None
        for name, section in read_json(config)["sections"].items():
            route = f"/{project}/{section.get('file', section['slug'] + '.html')}"
            candidates = (base / "稿" / (name + ".md") for base in bases)
            source = next((p for p in candidates if p.is_file()), None)
            if source:
                yield route, source, source.read_text("utf-8-sig")
                continue
            if not whole.is_file():
                continue
            if parsed is None:
                if converter is None:
                    converter, _ = selected_project.dependencies(companion_root(ROOT))
                parsed = converter.parse_draft(whole.read_text("utf-8-sig"))
            layers, buttons, sections = parsed
            if name not in layers:
                continue
            parts = [name]
            for number in range(1, layers[name] + 1):
                parts.extend(sections[f"{name}-{number:02}"])
                parts.append(buttons.get(f"{section.get('buttonPrefix', name)}-{number:02}", ""))
            yield route, whole, "\n".join(parts)


def renames(state, folder):
    terms = state.get("renames", [])
    if any(not entry["old"].strip() or not entry["new"].strip() for entry in terms):
        raise ValueError("改名记录须同时写原称呼和现称呼")
    output = folder / "rename-hits.json"
    if not terms:
        write_json(output, {})
        return str(output)
    found = {}

    def search(route, source, data):
        hits = [term for term in terms if term["old"] in data]
        if hits:
            found.setdefault(route, []).append({"file": str(source), "renames": hits})

    for row in state.get("rename_inputs", []):
        source = Path(row["path"])
        search(row["route"], source, source.read_text("utf-8-sig"))
    if "drafts_dir" in state:
        for route, source, data in rename_drafts(Path(state["drafts_dir"])):
            search(route, source, data)
    layer = ROOT / "site-v2/first-layer"
    sources = {"connect-auth/demo": ("/computer-access/",), "list-pages/demo": ("/projects/", "/skills/"),
               "rules-page/demo": ("/rules/",),
               "header/demo": ("共用导航",), "trust-modal": ("设备验证弹窗",)}
    for relative, routes in sources.items():
        for source in sorted((layer / relative).glob("*")):
            if source.suffix in {".md", ".html", ".js"}:
                data = source.read_text("utf-8-sig")
                for route in routes:
                    search(route, source, data)
    default_slug = default_guide_slug()
    guide_roots = [layer / "guides-page/content"]
    if env_private := os.environ.get("WLY_PRIVATE_GUIDES_DIR"):
        if Path(env_private).is_dir():
            guide_roots.append(Path(env_private))
    for guide_root in guide_roots:
        for slug, (manifest, guide) in read_guide_manifests(guide_root).items():
            if "retired" in guide or isinstance(guide.get("archived"), dict) or guide.get("maintenance") == "frozen":
                continue
            route = (f"/guides/#guide={slug}" if guide.get("visibility") == "A"
                     else "/guides/" if slug == default_slug else f"/guides/{slug}/")
            files = [manifest]
            if manifest.parent != guide_root:
                for extra in (guide.get("body_file"), "body.html", "template.html"):
                    candidate = manifest.parent / extra if extra else None
                    if candidate and candidate.is_file() and candidate not in files:
                        files.append(candidate)
            for source in files:
                search(route, source, source.read_text("utf-8-sig"))
    write_json(output, found)
    return str(output)


def allowed_routes(state):
    return sorted({row["route"] for row in publishable(state).values()} | set(state.get("references", [])))


def locks_seal(attempt):
    if attempt["dry_run"]:
        return False
    path = Path(attempt["directory"]) / "publish-receipt.json"
    if not path.is_file():
        return True
    receipt = read_json(path)
    # Older receipts only prove no upload if they stopped before the upload step.
    upload_started = receipt.get("oss_upload_started", "upload_assets" in receipt.get("steps_seconds", {}))
    return not (receipt.get("dry_run") is False and receipt.get("status") == "failed"
                and receipt.get("completed_at_beijing") and receipt.get("uploaded_files") == 0
                and not upload_started and not receipt.get("commit") and not receipt.get("deployment"))


def seal(state, folder, dist):
    from publish_site import runtime
    manifest_path = dist / "release-manifest.json"
    manifest = read_json(manifest_path)
    source = manifest["source_commit"]
    rows = publishable(state)
    if not rows or not FINGERPRINT.fullmatch(source):
        raise ValueError("须先提交本轮源文件，再用成功封存的成品发布")
    converted = state["progress"].get("convert", {}).get("output", {})
    if any(row.get("draft_dir") and converted.get(ident, {}).get("inputs") != selected_project.input_hashes(row)
           for ident, row in rows.items()):
        raise ValueError("选定稿或图有新变化，先转页并重新构建")
    pages, hashes = {}, {}
    for ident, row in rows.items():
        rel = runtime.nav.route_file(row["route"])
        row_source = row.get("merged_commit", source)
        if not FINGERPRINT.fullmatch(row_source) or subprocess.run(
                ["git", "merge-base", "--is-ancestor", row_source, source], cwd=ROOT).returncode:
            raise ValueError(f"本轮成品没有合入 {row['title']} 的提交")
        if not (dist / rel).is_file():
            raise ValueError(f"本轮成品缺选定页：{row['route']}")
        hashes[rel] = manifest["files"][rel]["sha256"]
        pages[ident] = {"route": row["route"], "merged_commit": row_source}
    frozen = {"run_id": state["run_id"], "batch_id": state["run_id"], "source_commit": source,
              "release_id": manifest["release_id"], "manifest_sha256": hashlib.sha256(manifest_path.read_bytes()).hexdigest(),
              "pages": pages, "allowed_routes": allowed_routes(state), "html_hashes": hashes}
    identity = folder / "publisher-batch.json"
    if identity.is_file() and read_json(identity) != frozen and any(locks_seal(attempt) for attempt in state["attempts"]):
        raise ValueError("已有实发回执，继续使用原成品")
    write_json(identity, frozen)
    return identity


def collect(state, folder):
    sealed = folder / "publisher-batch.json"
    if not sealed.is_file():
        return None
    from publish_site import runtime
    frozen = read_json(sealed)
    receipt = runtime.retention.shared() / "published.json"
    history = [read_json(receipt)] if receipt.is_file() else []
    for attempt in reversed(state["attempts"]):
        path = Path(attempt["directory"]) / "publish-receipt.json"
        if not attempt["dry_run"] and path.is_file():
            proof = read_json(path)
            if proof.get("status") == "published":
                history.append({**proof, "schema": "wly.site-publication.v1",
                                "readback": proof["get"], "verified_at_beijing": proof.get("published_at_beijing")
                                or proof.get("started_at_beijing")})
    # Keep partial GETs in the attempt receipt. Never combine them across deployments.
    return next((proof for proof in history if verified_publication(proof, frozen, state)), None)


def result(state, folder):
    rows, galleries = [], []
    before_images = state["progress"].get("before", {}).get("output", {})
    after_images = state["progress"].get("convert", {}).get("output", {})
    attempt = state["attempts"][-1] if state["attempts"] else {}
    receipt_file = Path(attempt["directory"]) / "publish-receipt.json" if attempt else None
    receipt = read_json(receipt_file) if receipt_file and receipt_file.is_file() else {}
    partial = set()
    if not state.get("finished_at") and receipt.get("deployment"):
        partial = update_source_diffs.passed_pages(receipt, read_json(folder / "publisher-batch.json"))
    for ident, row in state["pages"].items():
        proof = state.get("public_readback", {}).get(ident)
        if row.get("deferred"):
            label = "待下次"
        elif proof and state.get("finished_at"):
            label = "已上线"
        elif proof or ident in partial:
            label = "该页已回读，整批未完成"
        elif receipt.get("status") == "dry_run":
            label = "预演通过"
        else:
            label = "已部署，回读未通过" if receipt.get("deployment") else "未上线"
        if row.get("new"):
            label += " · 新页"
        rows.append([row["title"], row.get("deferred") or row["reason"], label])
        pictures = [dict(src=path, caption=phase + " · " + picture, private=True)
                    for picture, after in after_images.get(ident, {}).get("images", {}).items()
                    for phase, path in (("改前", before_images.get(ident, {}).get(picture)), ("改后", after))
                    if path]
        if pictures:
            galleries.append({"type": "heading", "level": 3, "text": row["title"]})
            galleries.append({"type": "gallery", "items": pictures})
    steps = [[STEPS[name], f"{proof['seconds']:.1f} 秒"] for name, proof in state["progress"].items() if name in STEPS]
    blocks = [{"type": "table", "columns": ["页", "为什么改", "结果"], "rows": rows}, *galleries]
    for entry in reversed(state["attempts"]):
        path = Path(entry["directory"]) / "publish-receipt.json"
        if entry["dry_run"] or not path.is_file():
            continue
        published = read_json(path)
        if published.get("status") != "published":
            continue
        retention = published.get("oss_retention", {})
        status = retention.get("status")
        if published.get("retained_reference_gaps"):
            cleanup = "部分旧对象待核引用"
        else:
            cleanup = {"complete": "已完成（旧网址和缓存另核）", "incomplete": "未完成",
                       "skipped_by_request": "本次跳过", "pending_publication": "等待回收回执"}.get(status, "未取得回执")
        outcome = "已发布并回读" if state.get("finished_at") else "已发布，整批未完成"
        blocks.append({"type": "table", "columns": ["收尾", "结果"],
                       "rows": [["网站发布", outcome], ["OSS 旧对象回收", cleanup]]})
        break
    if notes := state.get("notes"):
        blocks.append({"type": "points", "items": notes})
    if error := receipt.get("error"):
        blocks.append({"type": "text", "text": "发布停在 " + error})
    if steps:
        blocks.append({"type": "table", "columns": ["这一步", "用时"], "rows": steps})
    output = folder / "update-result.json"
    write_json(output, {"title": "网站更新结果", "kind": "report", "report_id": state["run_id"],
                        "no_question_reason": "这页记录更新内容和发布回读。", "blocks": blocks})
    return output


def update_ledger(state, folder, batch):
    proof = collect(state, folder)
    if not proof:
        return
    selected = publishable(state)
    for ident, row in selected.items():
        state.setdefault("public_readback", {})[ident] = proof["commit"]
        advanced = state.setdefault("ledger_updated", [])
        if ident not in advanced and row.get("checked_sources"):
            if Ledger(ROOT).advance_page(row.get("ledger_page", ident), row["checked_sources"], proof,
                                         route=row["route"], project=row.get("project")):
                advanced.append(ident)
        write_json(batch, state)
    if not state.get("finished_at"):
        required = {ident for ident, row in selected.items() if row.get("checked_sources")}
        if required <= set(state.get("ledger_updated", [])):
            if reviews := state.get("book_reviews"):
                verified_at = datetime.fromisoformat(proof["verified_at_beijing"].replace("Z", "+00:00"))
                ledger = Ledger(ROOT)
                for book, review in reviews.items():
                    if skipped := ledger.advance_book(book, review, verified_at):
                        print(f"{book} 晚于发布回读，未记入：{', '.join(skipped)}", file=sys.stderr)
            state.setdefault("finished_at", now())


def record_owner_update(state):
    fields = ("schema", "run_id", "finished_at", "public_readback")
    finished = state.get("finished_at")
    if not readback_commit(state):
        raise ValueError("须使用已完成且选定页全部通过公网回读的按需更新批次")

    try:
        registered = read_json(SOURCE_REGISTRY)["cockpit"]["website_owner_update_receipt_path"]
    except (OSError, ValueError, KeyError, TypeError):
        registered = None
    if not registered:
        path = Path("E:/Data/PCConfig/LiveProjectRefresh/wly0829.cn/owner-update.json")
        print(f"读不到 PCConfig 的本人更新回执登记，使用 {path}", file=sys.stderr)
    else:
        path = Path(registered)
    try:
        previous = read_json(path).get("finished_at")
    except FileNotFoundError:
        previous = None
    if (valid_time(previous) and datetime.fromisoformat(previous.replace("Z", "+00:00"))
            >= datetime.fromisoformat(finished.replace("Z", "+00:00"))):
        return False
    write_json(path, {key: state[key] for key in fields})
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", type=Path)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("init").add_argument("--plan", required=True, type=Path)
    for name in ("status", "before"):
        commands.add_parser(name)
    commands.add_parser("convert").add_argument("--pages", help="仅转指定页，填逗号分隔的清单编号或网页地址")
    commands.add_parser("renames").add_argument("--plan", type=Path)
    scan = commands.add_parser("scan")
    scan.add_argument("--dist", required=True, type=Path)
    scan.add_argument("--retry-failed", action="store_true")
    scan.add_argument("--merge-from", type=Path)
    publish = commands.add_parser("publish")
    publish.add_argument("--dist", required=True, type=Path)
    publish.add_argument("--previous-manifest", type=Path)
    publish.add_argument("--previous-site-dist", type=Path)
    publish.add_argument("--scan-review", type=Path, help="与线上现版比对后接受的扫描提示，原样转给发布器")
    publish.add_argument("--dry-run", action="store_true")
    commands.add_parser("result").add_argument("--report-generator")
    commands.add_parser("record-owner-update", help="从已成功回读的原批次补交本人更新回执")
    commands.add_parser("ranges", help="列出项目和技能的取材范围与源头差项").add_argument(
        "--recheck", action="store_true", help="传 --batch 原批次，在本批成品仍为现役且选页全部回读后补核")
    args = parser.parse_args()
    if args.action == "record-owner-update" and not args.batch:
        parser.error("补交本人更新回执须传原批次 --batch")
    if args.action == "ranges":
        if args.recheck and not args.batch:
            parser.error("补核须用 --batch 指定已完成的原批次")
        batch = (args.batch or get_active() or RUNS / ("update-" + now()[:10].replace("-", ""))
                 / "update-batch.json").resolve()
        if batch.parent.is_relative_to(ROOT):
            parser.error("本轮差项清单须放在公开源码仓库之外")
        common = Path(git_at(str(ROOT), "rev-parse", "--path-format=absolute", "--git-common-dir"))
        with run_lock(batch):
            inputs = None if args.recheck else ranges()
            started = time.monotonic()
            update_source_diffs.run(batch.parent / update_source_diffs.NAME, ROOT, common, not args.recheck, inputs,
                                    batch=read_json(batch) if args.recheck else None)
            print(f"差项耗时 {time.monotonic() - started:.2f} 秒")
        return 0
    if args.action == "publish" and (args.previous_manifest or args.previous_site_dist) and not args.dry_run:
        parser.error("实发采用登记的上次成功发布；自选上次成品只用于演练")
    if args.action == "renames" and args.plan:
        plan = args.plan.resolve()
        folder = plan.parent
        if folder.is_relative_to(ROOT):
            parser.error("本轮资料须放在公开源码仓库之外")
        with run_lock(folder / "update-batch.json"):
            print(renames(read_json(plan), folder))
        return 0
    path = args.batch or get_active()
    if not path:
        parser.error("没有在跑的更新；开始时传 --batch")
    batch = path.resolve()
    folder = batch.parent
    if folder.is_relative_to(ROOT):
        parser.error("更新清单须放在公开源码仓库之外")
    with run_lock(batch):
        if args.action == "init":
            write_json(batch, init(batch, read_json(args.plan)))
            print(batch)
            return 0
        state = read_json(batch)
        if args.action == "record-owner-update":
            print("已补交本人更新回执" if record_owner_update(state) else "已保留同一时刻或更新的本人更新回执")
            return 0
        if state["schema"] != SCHEMA or state["repository"] != str(ROOT):
            raise ValueError("更新清单不属于此工作树")
        state["required_reviews"] = REQUIRED_REVIEWS
        if args.action == "status":
            print(json.dumps(state, ensure_ascii=False, indent=2))
            return 0
        started = time.monotonic()
        was_finished = state.get("finished_at")
        output = None
        code = 0
        if args.action in ("before", "convert", "renames"):
            step = {"before": lambda: before(state, folder), "convert": lambda: convert(state, folder, args.pages),
                    "renames": lambda: renames(state, folder)}[args.action]
            output = step()
        elif args.action == "scan":
            code = python("site-astro/tools/scan_glance.py", "--dist", args.dist.resolve(), "--pages",
                          ",".join(allowed_routes(state)), "--out", folder / "scan",
                          *(["--retry-failed"] if args.retry_failed else []),
                          *(["--merge-from", args.merge_from.resolve()] if args.merge_from else []), check=False)
            output = str(folder / "scan/scan-result.json")
        elif args.action == "publish":
            identity = seal(state, folder, args.dist.resolve())
            if not args.dry_run:
                update_ledger(state, folder, batch)
            if not state.get("finished_at"):
                attempt = folder / f"publish-{len(state['attempts']) + 1:02}"
                state["attempts"].append({"directory": str(attempt), "dry_run": args.dry_run})
                write_json(batch, state)
                command = ["--dist", args.dist.resolve(), "--update-batch", identity, "--scan-result",
                           folder / "scan/scan-result.json", "--output", attempt]
                if args.previous_manifest:
                    command.extend(["--previous-manifest", args.previous_manifest.resolve()])
                if args.previous_site_dist:
                    command.extend(["--previous-site-dist", args.previous_site_dist.resolve()])
                if args.scan_review:
                    command.extend(["--scan-review", args.scan_review.resolve()])
                if args.dry_run:
                    command.append("--dry-run")
                code = python("site-astro/tools/publish_site.py", *command, check=False)
                output = str(attempt / "publish-receipt.json")
                if not args.dry_run:
                    update_ledger(state, folder, batch)
        elif not state.get("finished_at"):
            update_ledger(state, folder, batch)
        state["progress"][args.action] = {"time": now(), "seconds": round(time.monotonic() - started, 3),
                                           "status": "failed" if code else "done", "output": output}
        write_json(batch, state)
        if (not code and not getattr(args, "dry_run", False) and state.get("finished_at")
                and state.get("public_readback") and (not was_finished or args.action == "result")):
            recorded = record_owner_update(state)
            if recorded and not was_finished:
                try:
                    common = Path(git_at(ROOT, "rev-parse", "--path-format=absolute", "--git-common-dir"))
                    update_source_diffs.run(folder / update_source_diffs.NAME, ROOT, common, False, batch=state)
                except Exception as error:
                    print(f"网站已发布回读，源头复比没完成。{error}", file=sys.stderr)
                print("请按第 7 步逐项对实际发布页判断，抽查本人版和访客版，未结项记入下次先做。")
        if args.action in ("publish", "result"):
            report = result(state, folder)
            if args.action == "result" and args.report_generator:
                subprocess.run(["pwsh", "-NoProfile", "-File", str(REPORT), "-ContentPath", str(report),
                                "-OutputPath", str(folder / "网站更新结果.html"), "-Directory", str(folder),
                                "-KeepDays", "0", "-NoOpen", "-OwnerAsked", "-Generator", args.report_generator, "-Wait"], check=True)
            print(report)
        elif output:
            print(json.dumps(output, ensure_ascii=False))
        return code


if __name__ == "__main__":
    raise SystemExit(main())
