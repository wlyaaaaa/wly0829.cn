"""Read-only source comparisons for the website update run."""
import ast
import hashlib
import json
import re
import sqlite3
import zlib
from base64 import b64decode
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from editorial_ledger import read_json, valid_time, write_json

SCHEMA = "wly.selected-site-update.v1"
NAME = "源头与网页差项.json"
PC = Path("E:/PCConfig")
AGENTS = Path("E:/.agents")
RUNTIME = Path("E:/Data/RemoteComputerMCP")
AUTO_DB = Path("E:/Data/PCConfig/AutoTasks/state.sqlite3")
GROUPS = ("项目", "技能", "自动任务", "计划任务", "智能体", "钩子", "开场", "等你的事、AI 对话、AI 账本",
          "电脑、笔记本", "软件、运行环境、自启动", "手机", "备份", "项目专项读数、成品、变化", "规则页")
PAGES = ("/live/projects/、项目详情和讲解页项目列表", "/live/agents/ 和技能讲解页", "/live/automation/ 和实况值守",
         "/live/tasks/", "/live/agents/ 和 AI 百工谱", "/live/agents/ 钩子表和 AI 百工谱", "/live/agents/opening/",
         "/live/items/、/live/chats/、/live/ledger/ 和实况值守", "/live/computer/、/live/laptop/ 和电脑大本营",
         "/live/environment/ 和电脑大本营", "/live/phone/、应用子页和电脑页设备卡", "/live/backups/ 和电脑大本营",
         "实况首页、项目详情、变化汇总", "/rules/")
# 后台缺完整值时撤掉这一项、只给替代项（PCConfig cockpit_projects.py 同一规则）；替代项在，就不算网页缺
SUBSTITUTES = {("projects/career-development", "learning/learning_minutes"): "learning/known_minutes"}


def optional(path, read=read_json):
    try:
        return read(path)
    except (OSError, ValueError, sqlite3.Error):
        return None


def digest(value):
    raw = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False, sort_keys=True).encode()
    return hashlib.sha256(raw).hexdigest()


def ids(rows, key="id"):
    return sorted({row[key] for row in rows if row.get(key)}) if isinstance(rows, list) else None


def unpack_page(raw, route, errors):
    # PCConfig 的完成包可以逐页压缩，坏掉的一页不影响同一轮的其他读口。
    try:
        page = json.loads(raw)
        if isinstance(page, dict) and "_deflate_v1" in page:
            if len(page) != 1 or not isinstance(page["_deflate_v1"], str):
                raise ValueError("压缩封装不完整")
            page = json.loads(zlib.decompress(b64decode(page["_deflate_v1"], validate=True)))
        if not isinstance(page, dict) or "_deflate_v1" in page or not isinstance(page.get("data"), dict):
            raise ValueError("正文格式不对")
        return page
    except (TypeError, ValueError, zlib.error) as error:
        errors.append(f"{route} 完成包解析失败，请核读口（{error}）")
        return {}


def live_packets(path):
    raw = path.read_bytes()
    with closing(sqlite3.connect(":memory:")) as db:
        seq, roster = db.execute("""SELECT json_extract(?1,'$.seq'),
            json_extract(?1,'$.views.public."projects?state=active"')""", (raw,)).fetchone()
        rows = db.execute("""SELECT key,value FROM json_each(?, '$.views.owner')
            WHERE key IN ('computer','phone','phone/apps','automation','tasks?scope=scheduled','backups')
            OR key GLOB 'projects/*' AND instr(substr(key,10),'/')=0 AND instr(key,'?')=0""", (raw,))
        errors = []
        public = unpack_page(roster, "views.public/projects?state=active", errors)
        owner = {key: unpack_page(value, f"views.owner/{key}", errors) for key, value in rows}
        return seq, public, owner, errors


def publishable(batch):
    return {key: row for key, row in batch["pages"].items() if not row.get("deferred")}


def readback_commit(batch):
    back = batch.get("public_readback")
    if (batch.get("schema") == SCHEMA and batch.get("run_id") and valid_time(batch.get("finished_at"))
            and batch.get("pages") and isinstance(back, dict) and back and back.keys() == publishable(batch).keys()):
        commit = next(iter(back.values()))
        if re.fullmatch("[a-f0-9]{40}", str(commit)) and all(value == commit for value in back.values()):
            return commit


def verified_publication(proof, frozen, batch):
    selected = publishable(batch)
    return (bool(selected) and frozen.get("run_id") == batch["run_id"]
            and proof.get("schema") == "wly.site-publication.v1" and proof.get("status") in {None, "published"}
            and valid_time(proof.get("verified_at_beijing")) and re.fullmatch("[a-f0-9]{40}", str(proof.get("commit")))
            and passed_pages(proof, frozen) == selected.keys()
            and all(frozen["pages"][key]["route"] == row["route"] for key, row in selected.items()))


def passed_pages(proof, frozen):
    from publish_site import runtime
    if not proof.get("deployment") or proof.get("update_batch") != frozen:
        return set()
    found = set()
    readback = proof.get("readback", proof.get("get", {}))
    for ident, row in frozen["pages"].items():
        rel = runtime.nav.route_file(row["route"])
        back = readback.get(rel, {})
        if (back.get("status") == "pass" and back.get("http") == 200
                and back.get("sha256") == back.get("expected_sha256") == frozen["html_hashes"][rel]):
            found.add(ident)
    return found


def inventory(common, settings, batch=None, frozen=None):
    published = optional(common / "wly-oss/published.json") or {}
    manifest = published.get("manifest", {})
    if batch is not None and (not frozen or not manifest.get("release_id")
            or published.get("commit") != readback_commit(batch) or not verified_publication(published, frozen, batch)):
        raise ValueError("现役成品或逐页回读与本批不符。请用本批 publish-receipt.json 和对应的 site_dist.root 人工核对，保留原差项")
    files = manifest.get("files") if published.get("readback") and published.get("deployment") else None
    snapshot = RUNTIME / settings["live_snapshot"]["relative_path"]
    seq, public, owner, errors = optional(snapshot, live_packets) or (None, {}, {}, ["实况完成包读不到，请核快照"])
    raw = optional(Path(published.get("site_dist", {}).get("root", "")) / "rules/index.html", Path.read_bytes)
    rule_sha = (files or {}).get("rules/index.html", {}).get("sha256")
    rule = re.search(rb'data-rule-release="(E[0-9]+)"', raw) if raw and digest(raw) == rule_sha else None
    seen = {"file": sorted(files) if files is not None else None, "rules": [rule[1].decode()] if rule else None,
            "projects": ids(public.get("data", {}).get("items"))}
    for bucket, route in (("categories", "automation"), ("types", "automation"), ("sets", "backups")):
        seen["backups" if bucket == "sets" else bucket] = ids(owner.get(route, {}).get("data", {}).get(bucket))
    for route, packet in owner.items():
        if route.startswith("projects/") and isinstance((data := packet.get("data", {})).get("sections"), list):
            seen[route] = sorted(f"{s['id']}/{m['id']}" for s in data["sections"] for m in s.get("metrics", [])
                                 if s.get("id") and m.get("id"))
    seen["project details"] = [route[9:] for route in seen if route.startswith("projects/")] if owner else None
    return {"release_id": manifest.get("release_id"), "commit": published.get("commit"), "live_seq": seq}, seen, owner, errors


def capture(paths, policies, projects, catalog, settings):
    groups = {group: {"fingerprints": {}, "expected": {}, "retired": {}, "review": []} for group in GROUPS}

    def watch(index, path, value=None):
        group = groups[GROUPS[index]]
        if value is None:
            value = optional(path, Path.read_bytes)
        if value is None:
            group["review"].append(f"来源读不到，请 AI 看 {path}")
        else:
            group["fingerprints"][str(path)] = digest(value)

    def expect(index, bucket, ident, retired=False):
        field = "retired" if retired else "expected"
        groups[GROUPS[index]][field].setdefault(bucket, []).append(ident)

    registrations = {repo.casefold(): row for repo, row in settings.get("project_sources", {}).items()}
    frozen = set()
    for repo, policy in policies.items():
        short = repo.split("/")[-1].lstrip(".")
        identity = policy.get("live_id") or short
        options = [row["id"] for row in projects if row.get("source", {}).get("repo", "").casefold() == repo]
        options = options or ["learning" if short == "career-development" else short]
        if policy["visibility"] == "frozen_static":
            frozen.update(options)
            groups[GROUPS[0]].setdefault("excluded", []).extend([identity, *(f"{p}/project.html" for p in options)])
            continue
        wanted = [p for p in options if catalog["项目表"].get(p.casefold(), ("",))[0] not in {"不上网站", "不进流水线"}]
        for project in wanted:
            expect(0, "file", f"{project}/project.html", retired=policy["visibility"] != "public")
        expect(0, "projects", identity, retired=policy["visibility"] != "public")
        if policy["visibility"] != "public":
            continue
        expect(0, "project details", identity)
        watch(0, f"website-projects.json#{repo}", policy)
        if repo not in paths:
            groups[GROUPS[0]]["review"].append(f"{identity} 本机仓库未登记，接入单请 AI 核对")
            continue
        registered = registrations.get(repo, {}).get("contract")
        contract = Path((registered.get("path") if isinstance(registered, dict) else registered)
                        or Path(paths[repo]) / "docs/live.contract.json")
        spec = optional(contract)
        if not spec or spec.get("v") != 1 or spec.get("id") != identity:
            groups[GROUPS[0]]["review"].append(f"{identity} 接入单缺失、读不到或 ID 不一致，请核实况详情")
            continue
        watch(12, contract, spec)
        optional_metrics = {m["id"] for m in spec.get("metrics", []) if m.get("hide_zero") or m.get("public") == "owner"}
        for section in spec.get("sections", []):
            for metric in section.get("metrics", []):
                if metric not in optional_metrics:
                    expect(12, f"projects/{identity}", f"{section['id']}/{metric}")

    supply_path = AGENTS / "config/personal-skill-supply.json"
    supply = optional(supply_path) or {}
    for row in supply.get("skills", []):
        if row.get("install"):
            watch(1, f"{supply_path}#{row['name']}", row)
            watch(1, AGENTS / row["source"] / "SKILL.md")
    for name, (status, parent) in catalog["技能表"].items():
        if status in {"要做", "做完"} and parent not in frozen:
            expect(1, "file", f"{parent}/{name}.html")
        if parent in frozen:
            groups[GROUPS[1]].setdefault("excluded", []).append(f"{parent}/{name}.html")
    watch(1, supply_path, supply.get("retired_skills"))

    auto = PC / "tools/remote-computer-mcp/automation"
    def constants(filename, names):
        source = optional(auto / filename, lambda p: ast.parse(p.read_text("utf-8-sig")))
        return {n.targets[0].id: ast.literal_eval(n.value) for n in source.body
                if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name)
                and n.targets[0].id in names and isinstance(n.value, (ast.Dict, ast.Set))} if source else {}

    core = constants("core.py", {"CATEGORIES", "TYPES"})
    retired = constants("projection.py", {"RETIRED_TYPE_CARDS"}).get("RETIRED_TYPE_CARDS")
    if not isinstance(retired, set):
        groups[GROUPS[2]]["review"].append("自动任务已撤的卡片名单读不到，请核 RETIRED_TYPE_CARDS")
        retired = set()
    for bucket, constant in (("categories", "CATEGORIES"), ("types", "TYPES")):
        if isinstance(core.get(constant), dict):
            for identity, title in core[constant].items():
                expect(2, bucket, identity, retired=bucket == "types" and identity in retired)
                watch(2, f"{constant}#{identity}", title)
        else:
            groups[GROUPS[2]]["review"].append(f"登记 {constant} 读不到，请 AI 看")
    watch(2, "dashboard_sources.json#任务来源", {k: settings.get(k) for k in ("linked_automations", "related_receipts")})

    for index, paths_to_watch in {
        2: [auto / f"{name}.py" for name in ("category_view", "translator", "commitments")],
        3: [PC / "registries/task_purpose_catalog.json"],
        4: [AGENTS / "config/model-roster.json", AGENTS / "config/agent-hook-coverage.json"],
        5: [AGENTS / "config/hook-catalog.json", AGENTS / "config/agent-hook-coverage.json"],
        6: [AGENTS / "docs/operations/context-hooks.md"],
        7: [
            PC / "docs/runtime/owner-items-v2-write-contract.md",
            PC / "docs/runtime/dashboard-api/live-items.md",
            PC / "docs/runtime/dashboard-api/live-chats.md",
        ],
        8: [PC / "registries/machine.json", PC / "registries/remote_computer_mcp.secondary_laptop.json"],
        10: [PC / "docs/runtime/phone-direct.md"],
    }.items():
        for path in paths_to_watch:
            watch(index, path)
    if phone := paths.get("wlyaaaaa/phone-collector"):
        watch(10, Path(phone) / "config/phone-app-categories.json")
    environment = PC / "docs/live.contract.json"
    watch(9, environment, [m for m in (optional(environment) or {}).get("metrics", [])
                           if m["id"].startswith(("software", "runtimes", "startup"))] or None)
    core_path = PC / "registries/core_recovery.json"
    recovery = optional(core_path) or {}
    sets = recovery.get("backup_sets", []) + recovery.get("external_owners", [])
    watch(11, core_path, sets or None)
    for row in sets:
        expect(11, "backups", row["id"].replace("recovery_kit", "recovery-kit"))
    pointer = AGENTS / "releases/current-rules.json"
    if rule := (optional(pointer) or {}).get("current", {}).get("release_id"):
        expect(13, "rules", rule)
        watch(13, pointer, rule)
    else:
        groups[GROUPS[13]]["review"].append("活动规则指针读不到，请 AI 核规则页版本")
    return groups


def compare(groups, seen, previous):
    rows = {}
    for name, page in zip(GROUPS, PAGES, strict=True):
        group = groups[name]
        old = previous.get(name, {})
        expected, retired = group["expected"], group["retired"]
        row = rows[name] = {"website": page, "missing": [], "retired": [], "changed": [], "review": group["review"][:]}
        for bucket in sorted(expected.keys() | retired.keys()):
            if seen.get(bucket) is None:
                row["review"].append(f"网页对应证据读不到，请 AI 看 {bucket}")
                continue
            live, source = set(seen[bucket]), set(expected.get(bucket, []))
            gone = set(retired.get(bucket, []))
            missing = {entry for entry in source - live if SUBSTITUTES.get((bucket, entry)) not in live}
            row["missing"].extend(sorted(f"{bucket} {entry}" for entry in missing))
            row["retired"].extend(sorted(f"{bucket} {entry}" for entry in live & gone))
        before = old.get("fingerprints", {})
        if old:
            row["changed"] = sorted(path for path, key in group["fingerprints"].items() if before.get(path) != key)
        elif name == "技能":
            row["review"].append("新装、插件技能核技能榜和讲解归属；退役讲解页核去向")
        elif group["fingerprints"] and not expected:
            row["review"].append("首次无对照指纹，请 AI 对现行来源和对应说明核一遍")
    return rows


def no_data_receipt(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        receipt = db.execute("""SELECT cursor, sources.at FROM sources JOIN settings ON settings.type_id=sources.id
            WHERE sources.id='no-data-scan' AND (mode='on' OR mode='paused' AND until_at<=unixepoch())""").fetchone()
        if not receipt or not receipt[0]:
            return {}
        check = json.loads(receipt[0])
        if not check or not receipt[1]:
            return check
        check["checked_at"] = datetime.fromtimestamp(receipt[1], timezone(timedelta(hours=8))).isoformat()
        # 游标保留未结历史。只用同轮修理单的 observed 区分本次实见和沿用的缺口。
        periods = check["periods"] = {}
        for (raw,) in db.execute("""SELECT evidence FROM work WHERE source='no-data-scan'
                AND object_key IN ('readings','phone-readings') AND fingerprint=? AND occurred_at=?""",
                (check.get("day"), receipt[1])):
            evidence = json.loads(raw)
            observed = evidence.get("observed")
            if isinstance(observed, dict):
                for key in evidence.get("resources", {}):
                    periods[key] = "本次读到缺口" if key in observed else "历史缺口待复核"
    return check


def freshness(owner, settings):
    policy = read_json(PC / "registries/live_refresh_policy.json")["blocks"]
    findings = []
    for resource in ("computer", "phone", "phone/apps", "automation", "tasks?scope=scheduled", "backups"):
        data = owner.get(resource, {}).get("data") or {}
        rule = policy.get("tasks/roster" if resource.startswith("tasks?") else resource, {})
        at = data.get("roster_at") or data.get("source_at") or data.get("at")
        mode, limit = data.get("refresh_mode", rule.get("refresh_mode")), data.get("stale_after", rule.get("stale_after"))
        if not data:
            findings.append(f"{resource} 完成包缺正文，请核读口")
        elif mode in {"realtime", "async", "scheduled"}:
            if not valid_time(at) or not isinstance(limit, (int, float)):
                findings.append(f"{resource} 读数时刻或刷新周期不全，无法判新旧")
                continue
            age = (datetime.now().astimezone() - datetime.fromisoformat(at)).total_seconds()
            if age > limit:
                findings.append(f"{resource} 完成包读数截至 {at}，已超过登记的 {limit} 秒")
    if (check := optional(AUTO_DB, no_data_receipt)) is None:
        findings.append("没数据扫描回执读不到，请 AI 核对")
    elif not check:
        findings.append("没数据扫描未启用或尚无回执，请核原任务")
    else:
        at = check.get("checked_at") or check.get("day") or "时刻不明"
        gaps, unchecked = check.get("gaps"), check.get("unchecked")
        if not check.get("day") or not isinstance(gaps, dict) or not isinstance(unchecked, list):
            findings.append(f"没数据扫描 {at} 回执不完整，请核原任务")
        # 原回执保留具体字段与查询参数。按原因合并线索，不能把历史缺口算成现存故障数。
        reasons = {}
        for key, reason in (gaps.items() if isinstance(gaps, dict) else ()):
            period = check.get("periods", {}).get(key, "缺口待核，未分轮次")
            reasons.setdefault((period, reason or "原因未记"), set()).add(key.partition("?")[0])
        for (period, reason), routes in reasons.items():
            findings.append(f"没数据扫描 {at} {period}｜{reason}｜{'、'.join(sorted(routes))}")
        if isinstance(unchecked, list) and unchecked:
            routes = sorted({key.partition("?")[0] for key in unchecked})
            findings.append(f"没数据扫描 {at} 未查到｜{'、'.join(routes)}")
    path = settings.get("nightly_project_checks", {}).get("receipt_path")
    nightly = (optional(Path(path)) if path else None) or {}
    rows = nightly.get("live_refresh") or {}
    finished = nightly.get("finished_at")
    if not rows or not valid_time(finished) or nightly.get("status") != "completed":
        findings.append(f"项目夜检缺完整刷新回执，请核原任务（{nightly.get('started_at') or '未见开始时刻'}）")
    for identity, row in rows.items():
        status = row.get("status")
        if status != "ok":
            state = "刷新失败" if status == "failed" else f"本轮未确认刷新（{status or '状态缺失'}，按原周期核）"
            findings.append(f"{identity} 夜检{state}（{row.get('at') or finished or '时刻不明'}）｜{row.get('reason') or '核原回执'}")
    return findings


def previous_run(path):
    for candidate in sorted(path.parent.parent.glob("update-*/" + NAME), reverse=True):
        if candidate >= path:
            continue
        batch = optional(candidate.with_name("update-batch.json")) or {}
        if batch.get("run_id") != candidate.parent.name or not (commit := readback_commit(batch)):
            continue
        record = optional(candidate) or {}
        if record.get("opening") and record.get("scope") and record.get("repository") == batch.get("repository"):
            return record, record.get("recheck", {}).get("proof", {}).get("commit") != commit
    return {}, False


def run(path, root, common, start, inputs=None, *, batch=None):
    settings = read_json(PC / "registries/dashboard_sources.json")
    frozen = None
    if not start:
        if (not batch or batch.get("repository") != str(root) or batch.get("run_id") != path.parent.name
                or not readback_commit(batch)):
            raise ValueError("请用本轮工作副本和已完成全部选页公网回读的原批次补核")
        frozen = optional(path.with_name("publisher-batch.json"))
    proof, seen, owner, errors = inventory(common, settings, batch, frozen)
    if path.exists():
        state = read_json(path)
        if state.get("repository") != str(root):
            raise ValueError("差项清单不属于此工作副本")
    elif not start:
        raise ValueError(f"找不到本轮差项清单 {path}")
    else:
        previous, opening_only = previous_run(path)
        scope = capture(*inputs, settings)
        for name, group in scope.items():
            old = previous.get("scope", {}).get(name, {})
            for bucket in group["expected"].keys() - {"rules"}:
                gone = set(old.get("expected", {}).get(bucket, [])) | set(old.get("retired", {}).get(bucket, []))
                gone.update(group["retired"].get(bucket, []))
                group["retired"][bucket] = sorted(gone - set(group["expected"][bucket]) - set(group.get("excluded", [])))
        state = {"repository": str(root), "captured_at": datetime.now(timezone(timedelta(hours=8))).isoformat(), "scope": scope,
                 "previous_at": previous.get("captured_at"), "previous_scope": previous.get("scope", {})}
        if opening_only:
            state["previous_opening_only"] = True
    result = {"proof": proof, "rows": compare(state["scope"], seen, state["previous_scope"]),
              "freshness": errors + freshness(owner, settings)}
    if count := (owner.get("tasks?scope=scheduled", {}).get("data") or {}).get("purpose_unregistered_count"):
        result["rows"]["计划任务"]["review"].append(f"计划任务页有 {count} 条用途未登记，请回原登记核对")
    step = "opening" if start else "recheck"
    if not start or step not in state:
        state[step] = result
        write_json(path, state)
    result = state[step]
    print(f"\n## 源头与网页差项（{'开头' if start else '收尾'}）\n{path}\n"
          f"正式成品 {result['proof']['release_id']}｜实况完成包 {result['proof']['live_seq']}｜"
          f"上一轮来源指纹时刻 {state['previous_at'] or '暂无，本轮留下起点'}")
    if state.get("previous_opening_only"):
        print("上轮已完成选页回读，但缺发后复比。只借上轮盘点名单对照变化，仍要核实未结项。")
    for name, row in result["rows"].items():
        print(f"- {name} → {row['website']}｜网页缺 {len(row['missing'])}，源头已撤但网页仍有 {len(row['retired'])}，"
              f"来源版本变化 {len(row['changed'])}，请 AI 看 {len(row['review'])}")
        for field, title in (("missing", "网页缺"), ("retired", "源头已撤但网页仍有"),
                             ("changed", "请 AI 判断说明是否仍对"), ("review", "核对提示")):
            for item in row[field]:
                print(f"  - {title}｜{item}")
    print("\n### 自动更新待核线索（按原时刻回查，未查到不等于正常）")
    for item in result["freshness"]:
        print(f"- {item}")
