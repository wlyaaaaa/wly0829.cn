"""单一在用图片资产验收与冻结展示页签收台账（config/asset-audit-ledger.json）。

用法：
  python -B -X utf8 tools/asset_audit_ledger.py sync
  python -B -X utf8 tools/asset_audit_ledger.py mark-clean --all-verified --date 2026-12-30 --note "..."
  python -B -X utf8 tools/asset_audit_ledger.py mark-clean --paths <path1> <path2> --date 2026-12-30 --note "..."
  python -B -X utf8 tools/asset_audit_ledger.py certify-frozen --date 2026-12-30
  python -B -X utf8 tools/asset_audit_ledger.py status
"""
import argparse
import hashlib
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "site-v2/trial/first-projects/网站示意"
DEFAULT_LEDGER = ROOT / "config/asset-audit-ledger.json"
SCHEMA = "wly.asset-audit-ledger.v1"

FROZEN_SHOWCASE_PROJECTS = (
    "cacb",
    "codex-remote",
    "github-index",
    "meshclip-kit",
    "openclaw-gateway",
    "personal-expression",
    "ramdisk-guardian",
    "wechat-history-ai-bridge",
)

SOFT_FROZEN_GUIDES = {
    "cyberpunk-2077-guide": {
        "policy": "soft_frozen",
        "last_glanced_at": None,
        "note": "不主动翻修，每轮更新网页必顺手一眼过；显错直修，过时或需拍板提醒本人。",
    }
}


def today_beijing():
    return datetime.now(timezone(timedelta(hours=8))).date().isoformat()


def sha256_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def atomic_write_json(path: Path, data: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    staged = path.with_suffix(path.suffix + ".tmp")
    staged.write_text(text, encoding="utf-8")
    staged.replace(path)


def load_ledger(path: Path) -> dict:
    if not path.is_file():
        return {}
    return json.loads(path.read_text(encoding="utf-8-sig"))


def normalize_rel(value: str) -> str:
    raw = value.replace("\\", "/").strip()
    candidate = Path(raw)
    if candidate.is_absolute():
        try:
            return candidate.resolve().relative_to(ROOT.resolve()).as_posix()
        except ValueError:
            return raw
    return raw.lstrip("./")


def parse_content_js(path: Path):
    raw = path.read_text(encoding="utf-8-sig")
    decoder = json.JSONDecoder()
    cfg_marker = "window.PROJECT_CONFIG = "
    cfg_start = raw.index(cfg_marker) + len(cfg_marker)
    config, cfg_end = decoder.raw_decode(raw[cfg_start:])
    tail = raw[cfg_start + cfg_end:]
    data_marker = "window.PAGE_DATA = "
    data_start = tail.index(data_marker) + len(data_marker)
    data, _ = decoder.raw_decode(tail[data_start:])
    return config, data


def scan_in_use_webps() -> dict[str, dict]:
    """扫描所有项目讲解页与连接器入口卡在用的 WebP 文件并计算 SHA-256。"""
    assets: dict[str, dict] = {}
    for folder in sorted(WEB.iterdir()):
        if not folder.is_dir() or folder.name == "公用":
            continue
        pid = folder.name

        def register(rel_ref: str | None, kind: str):
            if not rel_ref or not str(rel_ref).lower().endswith(".webp"):
                return
            file_path = (folder / rel_ref).resolve()
            if not file_path.is_file():
                return
            try:
                key = file_path.relative_to(ROOT.resolve()).as_posix()
            except ValueError:
                return
            if key not in assets:
                assets[key] = {
                    "project": pid,
                    "kind": kind,
                    "sha256": sha256_file(file_path),
                }

        content_js = folder / "content.js"
        if content_js.is_file():
            config, data = parse_content_js(content_js)
            for cards in data.values():
                for card in cards:
                    register(card.get("image"), "screen")
            register(config.get("background"), "background")
            for page in config.get("pages", {}).values():
                register(page.get("background"), "background")

        project_json = folder / "project.json"
        if project_json.is_file():
            proj = json.loads(project_json.read_text(encoding="utf-8-sig"))
            for section in proj.get("sections", {}).values():
                register(section.get("cardImage"), "cardImage")
                register(section.get("background"), "background")
            register(proj.get("background"), "background")

    return dict(sorted(assets.items()))


def ensure_frozen_blocks(ledger: dict):
    signoff = ledger.get("showcaseSignoff")
    if not isinstance(signoff, dict):
        signoff = {}
    merged_signoff = {}
    for pid in FROZEN_SHOWCASE_PROJECTS:
        prev = signoff.get(pid) if isinstance(signoff.get(pid), dict) else {}
        merged_signoff[pid] = {
            "images_p0_zero": bool(prev.get("images_p0_zero", False)),
            "details_verified": bool(prev.get("details_verified", False)),
            "final_state_verified": bool(prev.get("final_state_verified", False)),
            "showcase_certified": bool(prev.get("showcase_certified", False)),
            "certified_at": prev.get("certified_at"),
            "note": prev.get("note", ""),
        }
    for pid, value in signoff.items():
        if pid not in merged_signoff:
            merged_signoff[pid] = value

    guides = ledger.get("soft_frozen_guides")
    if not isinstance(guides, dict):
        guides = {}
    merged_guides = {}
    for slug, default in SOFT_FROZEN_GUIDES.items():
        prev = guides.get(slug) if isinstance(guides.get(slug), dict) else {}
        merged_guides[slug] = {**default, **prev}
    for slug, value in guides.items():
        if slug not in merged_guides:
            merged_guides[slug] = value

    return merged_signoff, merged_guides


def summarize(assets: dict) -> dict:
    clean = sum(1 for row in assets.values() if row.get("status") == "clean_p0_zero")
    pending = len(assets) - clean
    return {"total": len(assets), "clean_p0_zero": clean, "pending": pending}


def cmd_sync(args):
    ledger_path = args.ledger.resolve()
    existing = load_ledger(ledger_path)
    prev_assets = existing.get("assets", {}) if isinstance(existing.get("assets"), dict) else {}
    current = scan_in_use_webps()

    merged = {}
    added = changed = unchanged = 0
    for key, info in current.items():
        prev = prev_assets.get(key)
        if isinstance(prev, dict) and prev.get("sha256") == info["sha256"]:
            merged[key] = {
                "project": info["project"],
                "kind": info["kind"],
                "sha256": info["sha256"],
                "status": prev.get("status", "pending"),
                "audited_at": prev.get("audited_at"),
                "note": prev.get("note", ""),
            }
            unchanged += 1
        else:
            merged[key] = {
                "project": info["project"],
                "kind": info["kind"],
                "sha256": info["sha256"],
                "status": "pending",
                "audited_at": None,
                "note": "",
            }
            if key in prev_assets:
                changed += 1
            else:
                added += 1

    removed = len(set(prev_assets) - set(current))
    signoff, guides = ensure_frozen_blocks(existing)
    result = {
        "schema": SCHEMA,
        "updated_at": args.date or today_beijing(),
        "summary": summarize(merged),
        "showcaseSignoff": signoff,
        "soft_frozen_guides": guides,
        "assets": merged,
    }
    atomic_write_json(ledger_path, result)
    print(json.dumps({
        "action": "sync",
        "ledger": str(ledger_path),
        "total": result["summary"]["total"],
        "clean_p0_zero": result["summary"]["clean_p0_zero"],
        "pending": result["summary"]["pending"],
        "added": added,
        "changed": changed,
        "unchanged": unchanged,
        "removed": removed,
    }, ensure_ascii=False))
    return 0


def cmd_mark_clean(args):
    ledger_path = args.ledger.resolve()
    ledger = load_ledger(ledger_path)
    assets = ledger.get("assets")
    if not isinstance(assets, dict) or not assets:
        print("台账尚未初始化，请先运行 sync", file=sys.stderr)
        return 1

    audit_date = args.date or today_beijing()
    targets: list[str] = []
    if args.all_verified:
        targets = sorted(assets.keys())
    elif args.project:
        targets = sorted(k for k, v in assets.items() if v.get("project") == args.project)
        if not targets:
            print(f"台账中未找到项目：{args.project}", file=sys.stderr)
            return 1
    elif args.paths:
        raw_paths = []
        for item in args.paths:
            raw_paths.extend(part for part in item.split(",") if part.strip())
        missing = []
        for item in raw_paths:
            key = normalize_rel(item)
            if key not in assets:
                missing.append(key)
            else:
                targets.append(key)
        if missing:
            print("以下路径不在当前在用资产台账中（请先 sync 并核对路径）：" + ", ".join(missing), file=sys.stderr)
            return 1
    else:
        print("请指定 --all-verified、--paths 或 --project", file=sys.stderr)
        return 1

    for key in targets:
        assets[key]["status"] = "clean_p0_zero"
        assets[key]["audited_at"] = audit_date
        if args.note is not None:
            assets[key]["note"] = args.note

    ledger["updated_at"] = audit_date
    ledger["summary"] = summarize(assets)
    atomic_write_json(ledger_path, ledger)
    print(json.dumps({
        "action": "mark-clean",
        "ledger": str(ledger_path),
        "marked": len(targets),
        "date": audit_date,
        "summary": ledger["summary"],
    }, ensure_ascii=False))
    return 0


def cmd_certify_frozen(args):
    ledger_path = args.ledger.resolve()
    ledger = load_ledger(ledger_path)
    if not ledger:
        print("台账尚未初始化，请先运行 sync", file=sys.stderr)
        return 1

    cert_date = args.date or today_beijing()
    signoff, guides = ensure_frozen_blocks(ledger)
    selected = args.projects or list(FROZEN_SHOWCASE_PROJECTS)
    unknown = [p for p in selected if p not in FROZEN_SHOWCASE_PROJECTS]
    if unknown:
        print("不在 8 个冻结代码仓项目名单内：" + ", ".join(unknown), file=sys.stderr)
        return 1

    assets = ledger.get("assets", {})
    pending_warnings = {}
    for pid in selected:
        pending_count = sum(
            1 for row in assets.values()
            if row.get("project") == pid and row.get("status") != "clean_p0_zero"
        )
        if pending_count:
            pending_warnings[pid] = pending_count
        signoff[pid] = {
            "images_p0_zero": True,
            "details_verified": True,
            "final_state_verified": True,
            "showcase_certified": True,
            "certified_at": cert_date,
            "note": args.note if args.note is not None else signoff[pid].get("note", ""),
        }

    for slug in SOFT_FROZEN_GUIDES:
        guides[slug]["last_glanced_at"] = cert_date
        if args.guide_note is not None:
            guides[slug]["note"] = args.guide_note

    if pending_warnings:
        print("提醒：以下冻结展示页仍有未标 clean_p0_zero 的在用图片："
              + json.dumps(pending_warnings, ensure_ascii=False), file=sys.stderr)

    ledger["updated_at"] = cert_date
    ledger["showcaseSignoff"] = signoff
    ledger["soft_frozen_guides"] = guides
    atomic_write_json(ledger_path, ledger)
    print(json.dumps({
        "action": "certify-frozen",
        "ledger": str(ledger_path),
        "certified_projects": selected,
        "soft_frozen_guides": sorted(guides.keys()),
        "date": cert_date,
        "pending_warnings": pending_warnings,
    }, ensure_ascii=False))
    return 0


def cmd_status(args):
    ledger_path = args.ledger.resolve()
    ledger = load_ledger(ledger_path)
    if not ledger:
        print("台账尚未初始化，请先运行 sync", file=sys.stderr)
        return 1
    assets = ledger.get("assets", {})
    pending = [k for k, v in assets.items() if v.get("status") != "clean_p0_zero"]
    signoff = ledger.get("showcaseSignoff", {})
    certified = sorted(k for k, v in signoff.items() if v.get("showcase_certified"))
    print(json.dumps({
        "updated_at": ledger.get("updated_at"),
        "summary": summarize(assets),
        "certified_frozen": certified,
        "uncertified_frozen": sorted(set(FROZEN_SHOWCASE_PROJECTS) - set(certified)),
        "pending_sample": pending[: args.limit],
    }, ensure_ascii=False, indent=2))
    return 0


def main():
    parser = argparse.ArgumentParser(description="网站单一在用图片资产验收与冻结展示页签收台账")
    parser.add_argument("--ledger", type=Path, default=DEFAULT_LEDGER, help="台账路径（默认 config/asset-audit-ledger.json）")
    sub = parser.add_subparsers(dest="command", required=True)

    p_sync = sub.add_parser("sync", help="扫描在用 WebP 计算 SHA-256 并合并进台账")
    p_sync.add_argument("--date", help="记录日期（默认北京时间当天 YYYY-MM-DD）")
    p_sync.set_defaults(func=cmd_sync)

    p_clean = sub.add_parser("mark-clean", help="将已验净（0 P0）图片标记为 clean_p0_zero")
    p_clean.add_argument("--all-verified", action="store_true", help="将台账中全部在用图片标记为 clean_p0_zero")
    p_clean.add_argument("--paths", nargs="+", help="指定要标记为 clean_p0_zero 的图片路径（支持空格或逗号分隔）")
    p_clean.add_argument("--project", help="将指定项目的全部在用图片标记为 clean_p0_zero")
    p_clean.add_argument("--date", help="验净日期（默认北京时间当天 YYYY-MM-DD）")
    p_clean.add_argument("--note", help="验净说明或 P1 备忘")
    p_clean.set_defaults(func=cmd_mark_clean)

    p_frozen = sub.add_parser("certify-frozen", help="记录 8 个冻结代码仓展示页三维度签收与软冻结手册巡看")
    p_frozen.add_argument("--date", help="签收日期（默认北京时间当天 YYYY-MM-DD）")
    p_frozen.add_argument("--projects", nargs="+", help="只签收指定冻结项目（默认全部 8 个）")
    p_frozen.add_argument("--note", help="签收说明")
    p_frozen.add_argument("--guide-note", help="软冻结手册巡看备注")
    p_frozen.set_defaults(func=cmd_certify_frozen)

    p_status = sub.add_parser("status", help="查看台账汇总与待验图片样本")
    p_status.add_argument("--limit", type=int, default=20, help="最多输出多少条待验图片路径")
    p_status.set_defaults(func=cmd_status)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
