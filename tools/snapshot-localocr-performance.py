"""Summarize local OCR job manifests and TimeAudit CPU history for the site."""

import argparse
import json
import subprocess
from collections import Counter
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from statistics import median
from tempfile import NamedTemporaryFile


OUTPUT = Path(__file__).resolve().parents[1] / "sources/pages/localocr/performance-snapshot.json"
TIERS = ("gpu_fast", "cpu", "strong")
METHOD = (
    "取本机留存的单页已完成识字任务，按实际运行档位统计开始至结束的记录时间差中位数。"
    "结束时间记到秒的任务，核对 CPU 时覆盖到该秒末。按 TimeAudit 每秒左右的整机 CPU 采样，"
    "整机 CPU 跑满的时段照样计入，只剔除采样无法覆盖全程的任务；相邻读数间隔超过 2 秒视为缺测。"
)


def load_jobs(root):
    jobs = []
    skipped = Counter()
    for path in root.iterdir():
        if path.suffix != ".json":
            continue
        try:
            job = json.loads(path.read_bytes())
        except (OSError, ValueError):
            skipped["unreadable_manifests"] += 1
            continue
        result = job.get("result") or {}
        if (job.get("status") != "completed" or result.get("execution_status", "completed") != "completed"
                or len(result.get("pages") or []) != 1 or result.get("expected_page_count") not in (None, 1)):
            continue
        engine = result.get("engine_key") or job.get("engine")
        device = result.get("device") or ""
        if engine == "vl":
            tier = "strong"
        elif engine == "ocr" and device == "cpu":
            tier = "cpu"
        elif engine == "ocr" and (device == "gpu" or device.startswith("gpu:")):
            tier = "gpu_fast"
        else:
            continue
        try:
            start, end = (datetime.fromisoformat(job.get(key) or "") for key in ("started_at", "updated_at"))
            if start.utcoffset() is None or end.utcoffset() is None or end <= start:
                raise ValueError("unusable job timestamps")
        except ValueError:
            skipped["unusable_timing_count"] += 1
            continue
        # The manifest writer truncates the finish timestamp to a whole second.
        cpu_end = end if end.microsecond else end + timedelta(seconds=1)
        jobs.append((tier, (end - start).total_seconds(), start.astimezone(UTC), cpu_end.astimezone(UTC)))
    return jobs, skipped


def cpu_states(jobs):
    if not jobs:
        return {}
    # Pass only ordinals and time bounds to the existing local, read-only PostgreSQL lane.
    bounds = ",\n".join(f"({i}, '{start.isoformat()}'::timestamptz, '{end.isoformat()}'::timestamptz)"
                        for i, (_, _, start, end) in enumerate(jobs))
    sql = f"""
    WITH jobs(id, started, ended) AS (VALUES {bounds})
    SELECT id, CASE WHEN observed @> tstzrange(started, ended) THEN 'covered' ELSE 'uncovered' END,
           coalesce(saturated, false)
    FROM jobs CROSS JOIN LATERAL (
        SELECT bool_or(cpu >= 100 AND stamp >= started AND stamp < ended
                       OR near AND stamp > started AND prior < ended AND greatest(cpu, prior_cpu) >= 100) AS saturated,
               range_agg(tstzrange(prior, stamp)) FILTER (WHERE near AND cpu >= 0 AND prior_cpu >= 0) AS observed
        FROM (
            SELECT *, stamp - prior <= interval '2 seconds' AS near FROM (
                SELECT timestamp AS stamp, cpu_total_usage AS cpu,
                       lag(timestamp) OVER samples AS prior, lag(cpu_total_usage) OVER samples AS prior_cpu
                FROM public.fact_system_hardware
                WHERE timestamp BETWEEN started - interval '2 seconds' AND ended + interval '2 seconds'
                WINDOW samples AS (ORDER BY timestamp)
            ) readings
        ) intervals
    ) coverage;
    """
    command = [
        "docker", "exec", "-i", "-e",
        "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=1000 -c jit=off",
        "audit-postgres", "psql", "-X", "-U", "leyang", "-d", "time_audit", "-At", "-v", "ON_ERROR_STOP=1",
    ]
    try:
        lines = subprocess.run(command, input=sql, text=True, encoding="utf-8",
                               capture_output=True, check=True, timeout=45).stdout.splitlines()
    except subprocess.TimeoutExpired:
        raise SystemExit("TimeAudit CPU 历史查询超时，原快照保留。")
    except subprocess.CalledProcessError as exc:
        detail = exc.stderr.splitlines()[0] if exc.stderr else f"退出码 {exc.returncode}"
        raise SystemExit(f"TimeAudit CPU 历史查询失败，原快照保留。{detail}")
    except OSError as exc:
        raise SystemExit(f"TimeAudit CPU 历史查询无法启动，原快照保留。{exc}")
    # 满载时段照样计入（网站 AGENTS.md“满载时测的数看情况算”）；saturated 只用来报其中几张碰到过满载。
    return {i: (state, full == "t") for i, state, full in (line.split("|", 2) for line in lines)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=Path, default=Path("E:/Projects/Tools/LocalOCR/_server/jobs"))
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    today = datetime.now(timezone(timedelta(hours=8))).date()
    jobs, skipped = load_jobs(args.jobs)
    states = cpu_states(jobs)
    grouped = {tier: [] for tier in TIERS}
    for i, (tier, seconds, _, _) in enumerate(jobs):
        if states[str(i)][0] == "covered":
            grouped[tier].append(seconds)
    counts = Counter(state for state, _ in states.values())
    data = {
        "snapshot_date": today.isoformat(),
        "snapshot_date_label": f"{today.month} 月 {today.day} 日快照",
        "total_count": counts["covered"],
        "tiers": {tier: {"count": len(values), "median_seconds": round(median(values), 2) if values else None}
                  for tier, values in grouped.items()},
        "cpu_full_included_count": sum(1 for state, full in states.values() if state == "covered" and full),
        "cpu_uncovered_count": counts["uncovered"],
        "unusable_timing_count": skipped["unusable_timing_count"],
        "unreadable_manifest_count": skipped["unreadable_manifests"],
        "method": METHOD,
    }
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    output = NamedTemporaryFile(dir=args.output.parent, delete=False)
    temporary = Path(output.name)
    try:
        with output:
            output.write(payload.encode("utf-8"))
        temporary.replace(args.output)
    finally:
        temporary.unlink(missing_ok=True)
    print(payload, end="")


if __name__ == "__main__":
    main()
