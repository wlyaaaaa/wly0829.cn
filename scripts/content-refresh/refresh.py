"""按需运行的只读数字重取；不接入构建，不修改页面。"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import glob
import json
import os
from pathlib import Path
import re
import runpy
import sqlite3
import subprocess
import sys
import time
from uuid import uuid4

sys.dont_write_bytecode = True
sys.path.append(str(Path(__file__).resolve().parents[1]))
from rule_explanation_status import pending as pending_rule_explanations, task_lines as rule_task_lines
from checks import audit_pages
from inventory import build_inventory, write_inventory, strict_findings
from engine.content import bound_json
from validation import LEDGER, validate_entries, validate_method, registry_errors, positive
from apply_edits import qualified_date_review, proven_offset
from freshness import cadence, metadata, review_tasks, semantic_due, close_run, now
from selection import Selection

ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_RECEIPTS = Path('E:/Cache/content-refresh/repository-checks')
sys.path.append(str(ROOT / 'site-astro/tools'))
from site_consistency import project_repositories
BEIJING = timezone(timedelta(hours=8))
NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
TIERS = (("block", "发布前阻断"), ("advisory", "提醒，不阻断"))


def read_text(path):
    raw = Path(path).read_bytes()
    encoding = "utf-32" if raw.startswith((b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff")) else (
        "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig")
    return raw.decode(encoding)


def read_json(path):
    return json.loads(read_text(path))


def publication_baseline(root, fallback):
    try:
        common = bounded(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], 5, cwd=root).strip()
        record = read_json(Path(common) / "wly-oss/published.json")
        source = record.get("source_commit") or record.get("manifest", {}).get("source_commit")
        if (record.get("schema") != "wly.site-publication.v1" or record.get("status") not in {None, "published"}
                or not record.get("deployment") or not record.get("verified_at_beijing") or not record.get("readback")
                or not all(v.get("status") == "pass" for v in record["readback"].values())
                or not isinstance(source, str) or not re.fullmatch(r"[a-f0-9]{40}", source)):
            raise ValueError("成功记录缺少有效源码提交或部署回读证据")
        return dict(baseline=source, baseline_evidence="published.json 成功发布的 source_commit")
    except (OSError, ValueError, TypeError, AttributeError, RuntimeError, TimeoutError, subprocess.SubprocessError) as exc:
        return dict(baseline=fallback, baseline_evidence=f"Unknown；沿用登记基线：{exc}")


def pages(root):
    return [bound_json(p, read=read_text, root=root) for p in sorted((root / "sources/pages").glob("*/page.json"))]


def bounded(argv, seconds, cwd=None):
    flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    proc = subprocess.Popen(argv, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            encoding="utf-8", errors="replace", creationflags=flags, cwd=cwd)
    try:
        out, err = proc.communicate(timeout=seconds)
    except subprocess.TimeoutExpired:
        cleanup_unverified = False
        if os.name == "nt":
            try:
                subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               creationflags=flags, timeout=5)
            except (OSError, subprocess.SubprocessError):
                cleanup_unverified = True
        if proc.poll() is None:
            proc.kill()
        proc.wait(timeout=5)
        note = "；子进程清理未核实" if cleanup_unverified else "，已停止本次读取"
        raise TimeoutError("单条来源超时" + note) from None
    if proc.returncode:
        if proc.returncode == 4294967295 and Path(argv[0]).name.lower() == "wsl.exe":
            raise RuntimeError("WSL 来源暂不可用（退出码 4294967295）；保留旧值旧日期")
        raise RuntimeError(f"读取程序退出码 {proc.returncode}；未取得新值")
    return out


def rule_version_task(root):
    """只比较活动发布身份与本站快照，不读取候选规则源码。"""
    snapshot = None
    try:
        snapshot = read_json(root / "sources/rules/release.json").get("version")
        if not isinstance(snapshot, str) or not re.fullmatch(r"E\d+", snapshot):
            raise ValueError("本站规则快照版本缺失")
        receipt = read_json_output(bounded(["pwsh", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
            "E:/.agents/tools/Invoke-EAgentRulesRelease.ps1", "-Mode", "Inspect", "-Json"], 30))
        if receipt.get("status") != "pass" or receipt.get("reason") != "e_rules_active_verified":
            raise ValueError("活动规则核验未通过")
        active = receipt["verified_current"]["release_id"]
        status = "mismatch" if active != snapshot else "current"
        reason = f"本站规则快照 {snapshot}，活动规则 {active}；先准备并核对同版快照" if status == "mismatch" else "本站规则快照与活动规则同版"
    except (OSError, ValueError, KeyError, RuntimeError, TimeoutError, subprocess.SubprocessError) as exc:
        active, status, reason = None, "unknown", f"活动规则版本未能核验：{exc}"
    return dict(id="rules-release-identity", status=status, snapshot=snapshot, active=active, reason=reason)


def read_json_output(text):
    return json.loads(text)


def short_card(status, output, counts, failures=(), run_id=None, project_repositories=None):
    card = {"status": status, "run_id": run_id, "counts": counts,
            "failures": [{k: f.get(k) for k in ("record_id", "page", "reason")} for f in list(failures)[:5]],
            "receipt": str(output)}
    if project_repositories is not None:
        card['project_repositories'] = project_repositories
    print(json.dumps(card, ensure_ascii=False))


def source_commit_candidates(root, selected=(), manual_owner_request=()):
    """仅列本机已提交且可证明是页面基线后代的来源候选。"""
    if not (root / "config/panel-projects.json").exists():
        return []
    config = read_json(root / "config/panel-projects.json")
    projects = {p["id"]: p for p in config["projects"] if p.get("enabled")}
    selected = set(selected)
    selection = Selection(root, manual_owner_request)
    heads, candidates = {}, []
    for file in sorted((root / "sources/pages").glob("*/page.json")):
        page = read_json(file)
        if selection.reason(page["page"]):
            continue
        if selected and page["page"] not in selected and page.get("parent") not in selected:
            continue
        project = projects.get(page.get("parent") or page["page"])
        base = page.get("based_on", {}).get("commit")
        if not project or not isinstance(base, str) or not re.fullmatch(r"[0-9a-f]{40}", base):
            continue
        repo_name = project["source"]["repo"].split("/")[-1]
        paths = [Path("E:/.agents") if repo_name == ".agents" else Path("E:/PCConfig") if repo_name == "PCConfig" else Path("E:/Projects/Tools") / repo_name,
                 Path("E:/Projects/Archives") / repo_name, Path("C:/ExampleWorkspace/Projects") / repo_name]
        source = next((p for p in paths if (p / ".git").exists()), None)
        if source is None:
            continue
        if source not in heads:
            try:
                remote = bounded(["git", "-C", str(source), "remote", "get-url", "origin"], 5).strip()
                if not remote.lower().rstrip("/").removesuffix(".git").endswith("/" + project["source"]["repo"].lower()):
                    continue
                branch = project["source"].get("default_branch", "main")
                heads[source] = bounded(["git", "-C", str(source), "rev-parse", f"refs/heads/{branch}"], 5).strip()
            except (OSError, RuntimeError, TimeoutError, subprocess.SubprocessError):
                heads[source] = None
        head = heads[source]
        if not head or head == base:
            continue
        try:
            count = int(bounded(["git", "-C", str(source), "rev-list", "--count", f"{base}..{head}"], 5))
            ancestor = bounded(["git", "-C", str(source), "merge-base", base, head], 5).strip()
            if ancestor == base and count > 0:
                candidates.append(dict(page=page["page"], source_project=project["id"], based_on_commit=base,
                                       current_commit=head, commits_behind=count, evidence="本机来源仓库默认分支；仅提交领先候选"))
        except (OSError, ValueError, RuntimeError, TimeoutError, subprocess.SubprocessError):
            continue
    return sorted(candidates, key=lambda r: (-r["commits_behind"], r["page"]))


def resolve(path, root):
    p = Path(os.path.expandvars(path))
    return p if p.is_absolute() else root / p


def matching_files(method, root):
    base = resolve(method["path"], root)
    if not base.exists():
        raise FileNotFoundError("来源目录或文件不可用")
    if base.is_file():
        return [base]
    def match(rel, patterns):
        return any(re.fullmatch(glob.translate(x, recursive=True), rel) for x in patterns)
    candidates = base.rglob("*")
    if method.get("tracked"):
        names = bounded(["git", "-C", str(base), "ls-files", "-z"], 30).split("\0")
        candidates = (base / n for n in names if n)
    def text_file(path):
        with path.open("rb") as stream:
            prefix = stream.read(8192)
        return prefix.startswith((b"\xff\xfe", b"\xfe\xff", b"\x00\x00\xfe\xff")) or b"\x00" not in prefix
    return [p for p in candidates if p.is_file()
            and match(p.relative_to(base).as_posix(), method.get("include", ["**/*"]))
            and not match(p.relative_to(base).as_posix(), method.get("exclude", []))
            and (not method.get("text_only") or text_file(p))]


def field_value(value, field):
    for key in re.findall(r"[^.\[\]]+", field):
        value = value[int(key)] if isinstance(value, list) else value[key]
    return value


def pointer_value(value, method):
    for key in method.get("pointer", []):
        value = value[int(key)] if isinstance(value, list) else value[key]
    return len(value) if method.get("operation") == "length" else value


def timestamp(text):
    parsed = datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    # 无时区日志按本机时区读取；输出统一北京时间。
    return parsed.astimezone(BEIJING)


def require_ledger_coverage(entry, root, now):
    """取两路已初始化账本共同完成的日界；不要求水位覆盖正在进行的今天。"""
    ledger = resolve(entry["path"], root)
    completed = [now.astimezone(BEIJING)]
    for ai in ("codex", "claude"):
        try:
            state = read_json(ledger.with_name(f"state-{ai}.json"))
            end = datetime.fromisoformat(state["last_completed"].replace("Z", "+00:00"))
            if state.get("bootstrap_complete") is not True or end.tzinfo is None:
                raise ValueError("补采未完成或水位缺时区")
            completed.append(end.astimezone(BEIJING))
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            raise ValueError(f"Unknown：{ai} 账本覆盖不足；{exc}") from None
    return min(completed).replace(hour=0, minute=0, second=0, microsecond=0)


def ledger_values(methods, entry, root, include_metadata=False):
    path = resolve(entry["path"], root)
    now = datetime.now(BEIJING)
    end = require_ledger_coverage(entry, root, now)
    counts, last = [0] * len(methods), [None] * len(methods)
    groups = {}
    for i, method in enumerate(methods):
        filters = dict(entry.get("filter", {}), **method.get("filter", {}))
        group = groups.setdefault(json.dumps(filters, sort_keys=True), (filters, {}))
        group[1].setdefault(method["key"], []).append(i)
    with path.open(encoding="utf-8-sig") as stream:
        if entry.get("format", "jsonl") == "json":
            records = pointer_value(json.load(stream), entry)
        else:
            records = (json.loads(line) for line in stream if line.strip())
        for row in records:
            for filters, keys in groups.values():
                if any(field_value(row, k) != v for k, v in filters.items()):
                    continue
                indices = keys.get(field_value(row, entry.get("key_field", "key")), [])
                if not indices:
                    continue
                used = timestamp(field_value(row, entry.get("time_field", "used_at")))
                if used < end:
                    for i in indices:
                        if end - timedelta(days=7) <= used:
                            counts[i] += 1
                        if last[i] is None or used > last[i]:
                            last[i] = used
    values = [counts[i] if m["operation"] == "count_7d" else
            last[i].isoformat(timespec="seconds") if last[i] else None for i, m in enumerate(methods)]
    return [{"value": value, "source_coverage_end": (end - timedelta(days=1)).date().isoformat()}
            for value in values] if include_metadata else values


def retrieve(method, root, entries=None, cache=None):
    entries = entries if entries is not None else read_json(root / "sources/refresh/entries.json") if (root / "sources/refresh/entries.json").exists() else {}
    cache = cache if cache is not None else {}
    validate_method(method, entries)
    kind = method["kind"]
    if kind == "entry":
        name = method["entry"]
        entry = entries[name]
        entry_cache = cache.setdefault("entries", {})
        if name not in entry_cache:
            validate_entries({name: entry})
            try:
                if entry.get("requires_usage_ledger"):
                    require_ledger_coverage(entries[LEDGER], root, datetime.now(BEIJING))
                entry_cache[name] = json.loads(bounded(entry["argv"], cache.get("entry_timeouts", {}).get(name, method.get("timeout", entry.get("timeout", 20))),
                                                cwd=str(resolve(entry["cwd"], root))))
            except Exception as exc:
                entry_cache[name] = exc
        if isinstance(entry_cache[name], Exception):
            raise entry_cache[name]
        value = pointer_value(entry_cache[name], method)
    elif kind == "sqlite_ro":
        path = resolve(method["path"], root).resolve()
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as connection:
            allowed = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION}
            connection.set_authorizer(lambda action, a, b, c, d: sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY)
            connection.set_progress_handler(lambda: 1 if time.monotonic() > cache.get("deadline", float("inf")) else 0, 10000)
            rows = connection.execute(method["sql"]).fetchmany(2)
            if len(rows) != 1 or len(rows[0]) != 1:
                raise ValueError("sqlite_ro 必须返回单行单列计数或状态")
            value = rows[0][0]
    elif kind == "log_window":
        now, count, last = datetime.now(BEIJING), 0, None
        files = matching_files(method, root)
        if not files:
            raise ValueError("没有匹配到日志文件")
        for path in files:
            for line in read_text(path).splitlines():
                if not re.search(method["pattern"], line):
                    continue
                found = re.search(r"\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?", line)
                used = timestamp(found[0]) if found else None
                if method.get("days") is not None or method.get("operation") == "last_time":
                    if used is None:
                        raise ValueError("匹配日志缺可解析时间，不能判断时间窗或最后时间")
                    if used > now or method.get("days") is not None and used < now - timedelta(days=method["days"]):
                        continue
                count += 1
                if used and (last is None or used > last):
                    last = used
        value = last.isoformat(timespec="seconds") if method.get("operation") == "last_time" and last else None if method.get("operation") == "last_time" else count
    elif kind == "usage_ledger":
        value = ledger_values([method], entries[LEDGER], root)[0]
    elif kind == "git_count":
        value = int(bounded(["git", "-C", str(resolve(method["path"], root)),
                             "rev-list", "--count", method.get("ref", "HEAD")], 30).strip())
    elif kind in ("file_count", "line_count"):
        files = matching_files(method, root)
        if kind == "line_count" and not files:
            raise ValueError("目录可读但没有匹配到代码文件；核对统计路径和范围，不能用零冒充新数")
        value = len(files) if kind == "file_count" else sum(
            read_text(p).count("\n") if method.get("newline_only") else
            sum(bool(line) if method.get("empty_only") else bool(line.strip()) or not method.get("nonempty")
                for line in read_text(p).splitlines()) for p in files)
    elif kind in ("json", "rules_inspect"):
        value = read_json(resolve(method["path"], root)) if kind == "json" else json.loads(bounded([
            "pwsh", "-NoProfile", "-File", "E:/.agents/tools/Invoke-EAgentRulesRelease.ps1",
            "-Mode", "Inspect", "-Json"], 30))
        cache.setdefault("documents", {})[json.dumps(method, sort_keys=True)] = value
        if kind == "rules_inspect" and (value.get("status") != "pass" or value.get("reason") != "e_rules_active_verified"):
            raise ValueError("活动规则未核验通过，不能把指针文字当作现行结果")
        for key in method.get("pointer", []):
            value = value[key]
        if method.get("operation") == "length":
            value = len(value)
    elif kind == "regex_count":
        files = matching_files(method, root)
        if not files:
            raise ValueError("没有匹配到统计文件；核对路径和范围")
        value = sum(len(re.findall(method["pattern"], read_text(p),
                    re.M if "m" in method.get("flags", "") else 0)) for p in files)
    elif kind in ("page_count", "feature_count", "group_count"):
        selected = pages(root)
        if kind == "page_count":
            if method.get("project_scope") == "active_projects" and method.get("kinds") != ["project"]:
                raise ValueError("项目计数口径冲突：在用项目不能包含模块或冻结页")
            if set(method.get("kinds", [])) & {"project", "frozen"}:
                config = root / "config/panel-projects.json"
                registered = {p["id"] for p in read_json(config)["projects"] if p.get("enabled", True)}
                aliases = runpy.run_path(str(ROOT / "scripts/audit-content-refresh.py"))["PROJECT_ALIASES"]
                selected = [p for p in selected if not p.get("parent") and
                            p.get("kind") in method["kinds"] and aliases.get(p["page"], p["page"]) in registered]
            value = sum(all(k not in method or p.get(k) == method[k] for k in ("status", "public"))
                        and (not method.get("kinds") or p.get("kind") in method["kinds"]) for p in selected)
        elif kind == "feature_count":
            value = sum(1 for p in selected if p.get("kind") in ("project", "frozen")
                        for f in p.get("registry", {}).get("features", [])
                        if "status" not in method or f.get("status") == method["status"])
        else:
            p = next(p for p in selected if p["page"] == method["page"])
            value = len(next(g for g in p["registry"]["groups"] if g["id"] == method["group"])["members"])
    else:
        raise ValueError("未实现的重取办法，交人工处理")
    if isinstance(value, (list, dict)) or value is None:
        raise ValueError("来源未返回一个数字或版本值")
    if any(k in method for k in ("scale", "round_to", "digits", "offset")):
        value = Decimal(str(value)) * Decimal(str(method.get("scale", 1)))
        step = Decimal(str(method.get("round_to", 1))) if "round_to" in method else None
        if step:
            value = (value / step).quantize(Decimal(1), rounding=ROUND_HALF_UP) * step
        value += Decimal(str(method.get("offset", 0)))
        if "digits" in method:
            value = value.quantize(Decimal(10) ** -method["digits"], rounding=ROUND_HALF_UP)
        value = float(value)
    return value


def retrieve_batch(methods, root, entries, seconds, include_metadata=False):
    cache = {"deadline": time.monotonic() + seconds}
    cache["entry_timeouts"] = {name: max(m.get("timeout", entries[name].get("timeout", 20))
                                      for m in methods if m.get("entry") == name)
                               for name in {m["entry"] for m in methods if m["kind"] == "entry"} if name in entries}
    if all(m["kind"] == "usage_ledger" for m in methods):
        for method in methods:
            validate_method(method, entries)
        try:
            values = ledger_values(methods, entries[LEDGER], root, include_metadata)
            return [dict(v, **metadata(v, m, entries[LEDGER])) for v, m in zip(values, methods)] if include_metadata else values
        except Exception as exc:
            return [{"error": f"来源读取失败（{type(exc).__name__}）：{exc}"}] * len(methods)
    result = []
    method_cache = cache.setdefault("methods", {})
    for method in methods:
        try:
            key = json.dumps(method, sort_keys=True)
            if key not in method_cache:
                method_cache[key] = retrieve(method, root, entries, cache)
            value = method_cache[key]
            if include_metadata:
                entry = entries.get(method.get("entry"), {})
                document = cache.get("entries", {}).get(method.get("entry")) if method["kind"] == "entry" else cache.get("documents", {}).get(key)
                value = dict(value=value, **metadata(document, method, entry))
            result.append(value)
        except Exception as exc:
            result.append({"error": f"来源读取失败（{type(exc).__name__}）：{exc}"})
    return result


def comparable(value):
    try:
        return Decimal(str(value).replace(",", "").strip())
    except Exception:
        return str(value).strip()


def page_value(record, page, root):
    observed = record.get("as_of")
    if record.get("dynamic"):
        if record["retrieve"]["kind"] not in ("page_count", "feature_count", "group_count"):
            raise ValueError("动态页面值只能从本仓库的页面登记统计")
        return retrieve(record["retrieve"], root), observed
    screen = next(s for s in page["screens"] if s["id"] == record["screen"])
    text = screen.get("text", "")
    visible_text = text
    field = record.get("field") or record.get("page_field")
    if field:
        text = field_value(page, field)
        if not isinstance(text, (str, int, float)):
            raise ValueError("展示字段须定位字符串或标量")
        text = str(text)
    if "start" in record or "end" in record:
        start, end = proven_offset(text, record)
        return text[start:end], observed
    if field and not record.get("page_pattern") and not record.get("page_number"):
        return text, observed
    if record.get("page_number"):
        number = next(n for n in page.get("registry", {}).get("numbers", [])
                      if n["id"] == record["page_number"])
        observed = number.get("as_of", observed)
        text = number["text"]
    if record.get("page_pattern"):
        matches = list(re.finditer(record["page_pattern"], text, re.M))
        if len(matches) != 1:
            raise ValueError("页面定位未匹配；不能用登记值冒充页面现值")
        value = matches[0].group(1)
    else:
        if not record.get("page_number"):
            raise ValueError("未登记页面数值定位")
        value = NUMBER.findall(text)[record.get("value_index", 0)]
    if record.get("page_number") and record.get("automatic"):
        visible_numbers = [comparable(v) for v in NUMBER.findall(visible_text)]
        if comparable(value) not in visible_numbers and str(value) not in visible_text:
            raise ValueError("数字登记与可见正文未对上；同步登记或按正文重绑后再取数")
    return value, observed


def collect(root, registry, total_seconds=300, item_seconds=6, today=None, entries=None, workers=8, entries_path=None, targeted=(), manual_owner_request=()):
    today = today or datetime.now(BEIJING).date()
    started = time.monotonic()
    # 留出 taskkill/进程等待（各最多5秒）及审计/落盘尾段；总时限不是额外清理预算。
    deadline = started + max(0, total_seconds - 15)
    entries_path = entries_path or root / "sources/refresh/entries.json"
    entries = entries if entries is not None else read_json(entries_path) if entries_path.exists() else {}
    validate_entries(entries)
    invalid = {e["record_id"]: "; ".join(e["errors"]) for e in registry_errors(registry["records"], entries)}
    catalog = {p["page"]: p for p in pages(root)}
    selection = Selection(root, manual_owner_request)
    semantic_path = root / "sources/refresh/semantic-reviews.json"
    semantic_reviews = read_json(semantic_path).get("pages", {}) if semantic_path.exists() else {}
    rows, groups = [], {}
    for record in registry["records"]:
        row = dict(record, old_value=None, new_value=None, status="unavailable", reason="",
                   checked_at=None, source_observed_at=None, source_coverage_end=None, observation_basis="unknown")
        page = catalog.get(record["page"], {})
        row["page_title"] = page.get("title", record["page"])
        row["screen_title"] = next((s.get("title", record["screen"]) for s in page.get("screens", [])
                                    if s["id"] == record["screen"]), record["screen"])
        try:
            row["old_value"], row["page_date"] = page_value(record, catalog[record["page"]], root)
        except (KeyError, ValueError, StopIteration, IndexError) as exc:
            row["page_error"] = str(exc) or "页面或数字登记不存在"
            row["page_date"] = record.get("as_of")
        screen = next((s for s in page.get("screens", []) if s["id"] == record["screen"]), {})
        historical = (record.get("historical") or record.get("frozen")
                or page.get("status") in {"historical", "历史"}
                or screen.get("section") in {"history", "evolution", "timeline"})
        row.update(cadence(dict(record, semantic_checked_at=semantic_reviews.get(record["page"], {}).get("checked_at")), registry.get("freshness_policy"), today, historical, record["page"] in targeted))
        excluded = selection.reason(record["page"])
        if excluded:
            row.update(status="excluded", reason=excluded, refresh_due=False, overdue=False)
        elif row["freshness_class"] == "historical":
            row.update(status="historical", reason="历史事实或冻结项目，本轮不重取")
        elif row["freshness_class"] == "semantic":
            row.update(status="manual_review" if row["refresh_due"] else "semantic_current", reason=row["cadence_reason"])
        elif record.get("qualifies") and record.get("date_semantics") != "coverage_end":
            row["reason"] = "等待被注明数字的观察日期"
        elif record["id"] in invalid:
            row["reason"] = invalid[record["id"]]
        elif record.get("private") and not (record.get("automatic") and record.get("scope_status") == "verified"):
            row.update(status="domain_fact_task", reason="领域入口事实任务：按 source_location 核对；程序未读取来源")
        elif not record.get("automatic"):
            row["reason"] = record["retrieve"].get("instructions", "人工口径，未取得新值")
        elif record.get("scope_status") != "verified":
            row.update(status="scope_pending", reason=record.get("scope_reason", "统计口径未确认一致，不能算作变化"))
        elif record.get("source_precision") == "estimated" and record.get("display_precision") == "exact":
            row.update(status="scope_pending", reason="estimated_source_cannot_replace_exact")
        elif row.get("page_error"):
            row["reason"] = row["page_error"]
        else:
            method = record["retrieve"]
            key = ("entry:" + method["entry"] if method["kind"] == "entry" else
                   "usage_ledger" if method["kind"] == "usage_ledger" else json.dumps(method, sort_keys=True))
            groups.setdefault(key, []).append(row)
        row["date_unknown"] = not bool(row.get("page_date"))
        period = record.get("source_production_days")
        if period and record.get("source_observed_at"):
            row["source_cycle_due"] = (today - date.fromisoformat(record["source_observed_at"][:10])).days >= period
        rows.append(row)

    def run_group(selected):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return [{"error": "总重取时限已到，跳过剩余来源"}] * len(selected), None
        methods = [dict(r["retrieve"], **{k: r[k] for k in ("observation_basis", "source_observed_at_pointer", "source_coverage_end_pointer") if k in r and (k != "observation_basis" or r[k] != "unknown")}) for r in selected]
        for row, method in zip(selected, methods):
            if row.get("observation_basis") == "unknown" and "observation_basis" in row:
                original = next(r for r in registry["records"] if r["id"] == row["id"])
                if "observation_basis" in original:
                    method["observation_basis"] = original["observation_basis"]
        seconds = min(remaining, max([item_seconds] + [m.get("timeout", entries.get(LEDGER if m["kind"] == "usage_ledger" else m.get("entry", ""), {}).get("timeout", item_seconds)) for m in methods]))
        try:
            argv = [sys.executable, str(Path(__file__).resolve()), "--retrieve-batch", json.dumps(methods, ensure_ascii=False),
                    "--root", str(root), "--entries", str(entries_path), "--item-seconds", str(seconds)]
            values = json.loads(bounded(argv, seconds))
            if not isinstance(values, list) or len(values) != len(selected):
                raise ValueError("来源批次结果数量不符")
            return values, datetime.now(BEIJING).isoformat(timespec="seconds")
        except (OSError, ValueError, RuntimeError, TimeoutError, subprocess.SubprocessError) as exc:
            return [{"error": str(exc)}] * len(selected), None

    with ThreadPoolExecutor(max_workers=max(8, workers)) as pool:
        pending = {pool.submit(run_group, selected): selected for selected in groups.values()}
        for future in as_completed(pending):
            values, observed = future.result()
            for row, value in zip(pending[future], values):
                row["checked_at"] = observed or now()
                if isinstance(value, dict) and "value" in value:
                    row.update({k: value.get(k) for k in ("checked_at", "source_observed_at", "source_coverage_end", "observation_basis")})
                    if not row.get("checked_at"):
                        row.update(metadata(value, row["retrieve"], entries.get(row["retrieve"].get("entry")), observed or now()))
                    value = value["value"]
                elif value is not None and not isinstance(value, (dict, list)):
                    original = next(r for r in registry["records"] if r["id"] == row["id"])
                    row.update(metadata(None, dict(row["retrieve"], **{k: original[k] for k in ("observation_basis",) if k in original}),
                                        entries.get(row["retrieve"].get("entry")), observed or now()))
                if value is None or isinstance(value, (dict, list)):
                    row["reason"] = value.get("error", "来源未返回标量") if isinstance(value, dict) else "来源未返回标量"
                else:
                    row.update(new_value=value, status="unchanged" if comparable(row["old_value"]) == comparable(value) else "changed")
                    if not row.get("source_observed_at") and not row.get("source_coverage_end"):
                        row.update(status="unavailable", reason="Unknown：来源缺真实观察时间或覆盖末日；保留旧值旧日期")
    by_id = {r["id"]: r for r in rows}
    for row in rows:
        if row.get("qualifies") and row["status"] not in {"historical", "excluded"}:
            qualified = [by_id.get(ref, {}) for ref in row["qualifies"]]
            row["checked_at"] = now()
            if row["id"] in invalid or row.get("page_error") or not all(r.get("status") in {"changed", "unchanged"} and (r.get("source_observed_at") or r.get("source_coverage_end")) and r.get("page") == row["page"] and not r.get("qualifies") for r in qualified):
                row.update(new_value=None, status="unavailable", reason="被注明数字含 Unknown 或日期定位无效，保留旧截至日期")
            else:
                coverage_end = row.get("date_semantics") == "coverage_end"
                if coverage_end:
                    try:
                        if row["status"] not in {"changed", "unchanged"}:
                            raise ValueError("来源未返回覆盖末日")
                        value = date.fromisoformat(str(row["new_value"])).isoformat()
                    except ValueError:
                        row.update(new_value=None, status="unavailable", reason="覆盖末日来源 Unknown 或日期无效，保留旧截至日期")
                        continue
                else:
                    value = min(r.get("source_coverage_end") or timestamp(r["source_observed_at"]).date().isoformat() for r in qualified)
                review = None if coverage_end else qualified_date_review(catalog[row["page"]], row)
                row.update(new_value=None if review else value, date_candidate=value, manual_review_reason=review,
                           source_observed_at=min(r.get("source_observed_at") or r["source_coverage_end"] for r in qualified),
                           source_coverage_end=value if coverage_end else None,
                           observation_basis="coverage_end" if coverage_end else "snapshot_timestamp", scope_status="verified",
                           status="manual_review" if review else "unchanged" if row["old_value"] == value else "changed",
                           reason=review or ("登记来源的真实覆盖末日" if coverage_end else "被注明数字最早观察日期"))
    audit = audit_pages(root / "sources/pages", today, registry.get("retired_names", []))
    for finding in audit["findings"]:
        finding["page_title"] = catalog.get(finding["page"].split("/")[0], {}).get("title", finding["page"])
    automatic = [r for r in rows if r.get("automatic") and not r.get("qualifies") and r["status"] not in {"historical", "excluded"} and r.get("manual_reason") != "source_broken"]
    return {"schema": "content-refresh.result.v1", "run_id": str(uuid4()), "observed_at": now(),
            "manual_owner_request": selection.requested, "excluded": selection.partition(rows)[1],
            "manual_tasks": review_tasks({}, rows, targeted), "semantic_due": semantic_due({}, rows), "freshness_policy": registry.get("freshness_policy"),
            "relative_time_risks": [f for f in audit["findings"] if re.search("相对|昨天|今天|目前", f.get("message", "") + f.get("excerpt", ""))],
            "baseline": registry.get("baseline"), "baseline_evidence": registry.get("baseline_evidence", "Unknown；登记基线"), "pages_checked": audit["pages_checked"],
            "numbers_checked": len(rows), "rows": rows, "findings": audit["findings"],
            "retrieval_seconds": round(time.monotonic() - started, 3), "workers": max(8, workers),
            "automatic_total": len(automatic), "automatic_obtained": sum(r["status"] in {"changed", "unchanged"} for r in automatic),
            "automatic_success_ratio": sum(r["status"] in {"changed", "unchanged"} for r in automatic) / len(automatic) if automatic else None}


def task_text(result, registry):
    lines = ["# 按需更新任务单", ""]
    rule = result.get("rule_version_task", {})
    if rule.get("status") != "current":
        lines += ["## 首要待办：规则版本", "", rule.get("reason", "规则版本未核验"), ""]
    lines += rule_task_lines(result.get("rule_explanations_pending", []))
    candidates = result.get("source_commit_candidates", [])
    lines += ["## 来源提交领先的语义复核候选（只列候选，不决定是否改稿）", ""]
    lines += [f"- {c['page']}：来源 {c['source_project']} 本机提交领先 {c['commits_behind']} 个；"
              f"页面 {c['based_on_commit'][:10]} → 来源 {c['current_commit'][:10]}" for c in candidates] or ["无可证明的领先候选。"]
    lines += ["", "## 写法要点（本次内容审查）", ""]
    lines += [f"- {point}" for point in registry["writing_points"]]
    lines += ["", f"重取时间：{result['observed_at']}（北京时间）。本程序未修改、发布任何页面。",
              "只改变化的句子及受影响的同页解释，并同步数字登记；成功重取的过期数字更新日期。取不到时保留原日期并移出首屏。",
              "历史演进数字不动；检查命中是待复核线索，必要的技术事实移到技术依据层。", ""]
    for title, selected in (
        ("日期口径需人工核对（不自动替换）", [r for r in result["rows"] if r["status"] == "manual_review"]),
        ("已重取且变化", [r for r in result["rows"] if r["status"] == "changed"]),
        ("未取得新值（含领域入口事实任务）", [r for r in result["rows"] if r["status"] in ("unavailable", "domain_fact_task")]),
        ("本轮未纳入（保留旧快照）", [r for r in result["rows"] if r["status"] == "excluded"]),
        ("口径待核，不计入变化", [r for r in result["rows"] if r["status"] != "excluded" and r.get("automatic") and r.get("scope_status") != "verified"]),
        ("本轮应重取或复核", [r for r in result["rows"] if r["overdue"]])):
        lines += [f"## {title}", ""]
        lines += [f"- {r['page']} / {r['screen']}：{r['label']}；页面 {r['old_value']} → 重取 {r['new_value']}；"
                  f"原日期 {r.get('page_date')}；来源 {r['source_location']}；口径 {r.get('measurement_scope', '')}；{r['reason']}；{r.get('scope_reason', '')}" for r in selected] or ["无。"]
        lines.append("")
    lines += ["## 来源口径与基线缺口", ""]
    lines += [f"- 人工闭环 {t['id']}：{t['page']}；{t['kind']}；{t['reason']}" for t in result.get("manual_tasks", [])]
    lines += ["", "## 语义复核到期（独立列出，不阻断本轮事实闭环）", "", ", ".join(result.get("semantic_due", {}).get("pages", [])) or "无。"]
    lines += [f"- {r['page']} / {r['screen']}：{r['known_gap']}" for r in result["rows"] if r.get("known_gap")]
    reviews = result.get("number_edit_manual_reviews", [])
    if reviews:
        lines += ["", f"## 改数单人工配对与重绑（{len(reviews)} 项）", ""]
        lines += [f"- {r['record_id']} / {r['page']}：{r['reason']}" for r in reviews]
    for tier, title in TIERS:
        lines += ["", f"## {title}", ""]
        lines += [f"- {f['page']} / {f['screen']} / {f['field']}:{f['line']}：{f['message']}；{f['excerpt']}"
                  for f in result["findings"] if f["tier"] == tier] or ["无。"]
    return "\n".join(lines)


def report_content(result, task, task_path):
    changed = [r for r in result["rows"] if r["status"] == "changed"]
    missing = [r for r in result["rows"] if r["status"] in ("unavailable", "domain_fact_task")]
    overdue = [r for r in result["rows"] if r["overdue"]]
    pending = [r for r in result["rows"] if r["status"] != "excluded" and r.get("automatic") and r.get("scope_status") != "verified"]
    blocks = [{"type": "metrics", "items": [{"value": v, "label": k} for k, v in (
        ("检查页面", result["pages_checked"]), ("登记数字", result["numbers_checked"]),
        ("重取后变化", len(changed)), ("未取得新值", len(missing)), ("写法命中", len(result["findings"])))]}]
    for title, selected in (("同口径的真变化", changed), ("日期口径需人工核对，不自动替换", [r for r in result["rows"] if r["status"] == "manual_review"]), ("口径待核，不计入变化", pending), ("取不到哪些", missing), ("本轮应重取或复核", overdue)):
        blocks += [{"type": "heading", "text": title}, {"type": "table", "columns":
            ["页 / 段", "数字含义", "页面旧数", "重取新数", "原日期", "来源与说明"], "rows":
            [[r["page_title"] + " / " + r["screen_title"] + "（" + r["screen"] + "）", r["label"], str(r["old_value"]) if r["old_value"] is not None else "未绑定正文数字",
              str(r["new_value"]) if r["new_value"] is not None else "未取到", r.get("page_date") or "未登记日期",
              r["source_location"] + "；" + r.get("measurement_scope", "") + "；" + r["reason"] + "；" + r.get("scope_reason", "") + ("；" + r["known_gap"] if r.get("known_gap") else "")] for r in selected]}] if selected else [
                {"type": "heading", "text": title}, {"type": "text", "text": "本次无此项。"}]
    for tier, title in TIERS:
        found = [f for f in result["findings"] if f["tier"] == tier]
        blocks += [{"type": "heading", "text": f"{title}（{len(found)}项）"}, {"type": "table", "columns":
                   ["页 / 段", "位置", "原因", "原文"], "rows":
                   [[f["page_title"] + " / " + f["screen"], f"{f['field']}:{f['line']}", f["message"], f["excerpt"]] for f in found]}]
    gaps = [r for r in result["rows"] if r.get("known_gap")]
    if gaps:
        blocks += [{"type": "heading", "text": "来源口径与基线缺口"}, {"type": "points", "items":
                    [r["page_title"] + " / " + r["label"] + "：" + r["known_gap"] for r in gaps]}]
    task_block = {"type": "markdown", "text": task}
    if len(task.encode("utf-8")) > 256 * 1024:
        blocks = blocks[:1]
        task_block = {"type": "file", "src": str(task_path.resolve()), "title": "完整更新任务单",
                      "note": "完整详情已保存到本次输出目录；正文超过网页内嵌上限，可复制路径读取。"}
    blocks += [{"type": "details", "summary": "给 AI 的完整更新任务单", "blocks":
                [task_block], "open": False}]
    return {"title": "个人总看板 · 按需更新结果", "generator": "内容重取程序", "purpose":
            "把页面数字与登记来源对照，指出这次需要更新的句子。", "conclusion":
            [f"内容基线 {result['baseline']}（{result.get('baseline_evidence', 'Unknown')}）；检查于 {result['observed_at']}（北京时间）；{len(changed)} 个同口径真变化，{len(pending)} 个口径待核。",
             "本次完成的是只读检查，页面内容尚未修改或发布。已登记只读入口仅取计数和状态；人工口径与取不到的新数保留原日期。"], "blocks": blocks}


def main():
    command_started = time.monotonic()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--registry", type=Path)
    parser.add_argument("--entries", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--inventory", action="store_true", help="只清点带日期/现状的作者输入，输出分组事实任务；不重取或生成网页")
    parser.add_argument("--strict", action="store_true", help="漏登记列出页/屏/原文并非零退出")
    parser.add_argument("--only", help="只检查逗号分隔的页")
    parser.add_argument("--targeted", help="本轮点名讲解核对的页面，逗号分隔；不缩小当前事实重取范围")
    parser.add_argument("--manual-owner-request", help="本人明确点名的项目id，逗号分隔；纳入手动项目及冻结项目")
    parser.add_argument("--close-run", type=Path, help="核对本轮取数、应用与原位回读闭环")
    parser.add_argument("--apply-report", type=Path, help="同轮应用回执；人工闭环须附 manual_closures")
    parser.add_argument("--dist", type=Path, help="成品目录；闭环时额外核对新片段实际显示")
    parser.add_argument("--no-report", action="store_true", help="只交机器清单和任务文件，不生成汇报网页")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--total-seconds", type=float, default=300)
    parser.add_argument("--item-seconds", type=float, default=6)
    parser.add_argument("--retrieve", help=argparse.SUPPRESS)
    parser.add_argument("--retrieve-batch", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.close_run:
        try:
            result = close_run(args.root, read_json(args.close_run), read_json(args.apply_report) if args.apply_report else None, args.dist)
        except (OSError, ValueError, KeyError) as exc:
            short_card("incomplete", args.close_run, {}, [dict(record_id=None, page=None, reason=str(exc))])
            return 2
        destination = args.output or args.close_run.parent
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "closure.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        short_card(result["status"], destination / "closure.json", {"pending": result.get("pending", 0), "excluded": len(result.get("excluded", []))},
                   [o for o in result.get("rows", []) if o.get("status") in {"pending", "manual_pending"}], result.get("run_id"))
        return 0 if result["status"] == "closed" else 2
    entries_path = args.entries or (args.registry.parent if args.registry else args.root / "sources/refresh") / "entries.json"
    entries = read_json(entries_path) if entries_path.exists() else {}
    if args.retrieve or args.retrieve_batch:
        try:
            validate_entries(entries)
            value = retrieve_batch(json.loads(args.retrieve_batch), args.root, entries, args.item_seconds, include_metadata=True) if args.retrieve_batch else retrieve(json.loads(args.retrieve), args.root, entries)
        except Exception as exc:
            value = {"error": f"来源读取失败（{type(exc).__name__}）：{exc}"}
        print(json.dumps(value, ensure_ascii=False))
        return 0
    try:
        positive(args.total_seconds, "总时限")
        positive(args.item_seconds, "单项时限")
        validate_entries(entries)
    except ValueError as exc:
        parser.error(str(exc))
    registry = read_json(args.registry or args.root / "sources/refresh/registry.json")
    if registry.get("schema") != "content-refresh.sources.v1" or not isinstance(registry.get("records"), list):
        parser.error("来源表格式不符，records 必须是数组")
    output = args.output or Path("E:/Cache/content-refresh") / datetime.now(BEIJING).strftime("%Y%m%d-%H%M%S-%f")
    output.mkdir(parents=True, exist_ok=True)
    repositories = project_repositories(args.root)
    private_output = (REPOSITORY_RECEIPTS / datetime.now(BEIJING).strftime('%Y%m%d-%H%M%S-%f')
                      if output.resolve().is_relative_to(args.root.resolve()) else output)
    repository_receipt = private_output / 'project-repositories.json'
    repository_summary = {k: repositories[k] for k in ('status', 'counts', 'warnings')}
    try:
        private_output.mkdir(parents=True, exist_ok=True)
        repository_receipt.write_text(json.dumps(repositories, ensure_ascii=False, indent=2), encoding='utf8')
        repository_summary['receipt'] = str(repository_receipt)
    except OSError as error:
        repository_summary.update(status='unavailable', receipt=None)
        repository_summary['warnings'].append(f'项目仓库对照本机回执未能保存：{type(error).__name__}')
    def card(*values):
        short_card(*values, project_repositories=repository_summary)
    targeted = set(args.targeted.split(",")) if args.targeted else set()
    requested = args.manual_owner_request.split(",") if args.manual_owner_request else []
    selection = Selection(args.root, requested)
    only = set(args.only.split(",")) if args.only else None
    inventory = build_inventory(args.root / "sources/pages", registry["records"], entries, registry.get("freshness_policy"), targeted)
    inventory['project_repositories'] = repository_summary
    inventory["excluded"] = selection.partition(registry["records"])[1]
    inventory["rule_version_task"] = rule_version_task(args.root)
    inventory["rule_explanations_pending"] = pending_rule_explanations(args.root)
    inventory["source_commit_candidates"] = source_commit_candidates(args.root, targeted or only or (), requested)
    for key in ("items", "review_stamps", "semantic_reviews", "source_commit_candidates"):
        inventory[key] = selection.partition(inventory.get(key, []))[0]
    if only:
        inventory["items"] = [i for i in inventory["items"] if i["page"] in only]
        inventory["review_stamps"] = [i for i in inventory.get("review_stamps", []) if i["page"] in only]
        registry = dict(registry, records=[r for r in registry["records"] if r["page"] in only])
        for key in ("record_bindings", "observation_basis_gaps", "offset_binding_gaps"):
            inventory[key] = [i for i in inventory.get(key, []) if i["record_id"] in {r["id"] for r in registry["records"]}]
        for key in ("observation_basis_gaps", "offset_binding_gaps"):
            inventory["coverage"][key] = len(inventory[key])
        inventory["review_stamp_record_ids"] = sorted(set(inventory.get("review_stamp_record_ids", [])) & {r["id"] for r in registry["records"]})
    findings = strict_findings(inventory, registry["records"], entries) if args.strict else []
    inventory["strict_findings"] = findings
    write_inventory(output, inventory)
    if findings:
        card("incomplete", output / "dated-inventory.json", {"missing": len(findings)},
                   (dict(record_id=",".join(f["record_ids"]), page=f["page"], reason=f["reason"]) for f in findings))
        return 2
    if args.strict and not only and inventory["coverage"].get("required_items") and inventory["coverage"]["automatic_ratio"] < .85:
        card("insufficient_automatic_coverage", output / "dated-inventory.json", inventory["coverage"])
        return 2
    if args.inventory:
        card("inventoried", output / "dated-inventory.json", inventory["coverage"],
                   [dict(record_id=inventory["rule_version_task"]["id"], page="rules", reason=inventory["rule_version_task"]["reason"])]
                   if inventory["rule_version_task"]["status"] != "current" else [])
        return 0
    (output / "tmp").mkdir(exist_ok=True)
    for key in ("TEMP", "TMP", "TMPDIR"):
        os.environ[key] = str((output / "tmp").resolve())
    registry = dict(registry, **publication_baseline(args.root, registry.get("baseline")))
    command_deadline = command_started + args.total_seconds
    stamps = set(inventory.get("review_stamp_record_ids", []))
    registry = dict(registry, records=[r for r in registry["records"] if r["id"] not in stamps])
    result = collect(args.root, registry, max(0, command_deadline - time.monotonic() - 5), args.item_seconds, entries=entries, workers=args.workers, entries_path=entries_path, targeted=targeted, manual_owner_request=requested)
    result["registry_path"] = str((args.registry or args.root / "sources/refresh/registry.json").resolve())
    result['project_repositories'] = repository_summary
    result["manual_tasks"] = review_tasks(inventory, result["rows"], targeted)
    result["semantic_due"] = semantic_due(inventory, result["rows"])
    result["rule_version_task"] = inventory["rule_version_task"]
    result["rule_explanations_pending"] = inventory["rule_explanations_pending"]
    result["source_commit_candidates"] = inventory["source_commit_candidates"]
    from apply_edits import build_number_edits
    edits = build_number_edits(args.root, result)
    result["number_edit_manual_reviews"] = edits["manual_reviews"]
    (output / "number-edits.json").write_text(json.dumps(edits, ensure_ascii=False, indent=2), encoding="utf-8")
    task = task_text(result, registry)
    (output / "opus-task.md").write_text(task, encoding="utf-8")
    (output / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    counts = {status: sum(r["status"] == status for r in result["rows"]) for status in
              ("changed", "unchanged", "unavailable", "historical", "excluded", "manual_review", "domain_fact_task", "scope_pending")}
    counts.update(numbers=result["numbers_checked"], applicable=len(edits["edits"]), skipped=len(edits["skipped"]),
                  automatic_obtained=result.get("automatic_obtained"), automatic_total=result.get("automatic_total"))
    manual_reasons = {r["record_id"]: r["reason"] for r in edits["manual_reviews"]}
    failures = [dict(record_id=s["record_id"], page=s["page"], reason=manual_reasons.get(s["record_id"], s["reason"]))
                for s in edits["skipped"]]
    if inventory["rule_version_task"]["status"] != "current":
        failures.insert(0, dict(record_id="rules-release-identity", page="rules", reason=inventory["rule_version_task"]["reason"]))
    if args.no_report:
        card("checked", output / "result.json", counts, failures, result.get("run_id"))
        return 0
    content = output / "report-content.json"
    content.write_text(json.dumps(report_content(result, task, output / "opus-task.md"), ensure_ascii=False), encoding="utf-8")
    html = output / "result.html"
    try:
        report_seconds = min(180, command_deadline - time.monotonic() - 10)
        if report_seconds <= 0:
            raise TimeoutError("总时限已到；机器结果已保存，汇报网页未生成")
        receipt = json.loads(bounded(["pwsh", "-NoProfile", "-File",
            "E:/.agents/skills/report-page/scripts/New-ReportPage.ps1", "-ContentPath", str(content),
            "-OutputPath", str(html), "-NoOpen", "-KeepDays", "0"], report_seconds))
        (output / "report-receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
        if (not html.is_file() or receipt.get("status") != "created" or receipt.get("opened") is not False
                or receipt.get("checks", {}).get("passed") is not True
                or Path(receipt.get("path", "")).resolve() != html.resolve()):
            raise RuntimeError("汇报网页生成或自检失败，不能交付为成功结果")
    except (OSError, ValueError, RuntimeError, TimeoutError, subprocess.SubprocessError) as exc:
        card("report_failed", output / "result.json", counts, [dict(record_id=None, page=None, reason=str(exc))], result.get("run_id"))
        return 1
    card("checked", output / "result.json", counts, failures, result.get("run_id"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
