import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[1]
PAGE = Path("site-v2/first-layer/rules-page")
GENERATOR = PAGE / "demo/build.py"
POLICY = Path("site-v2/配置/规则公开改写.json")


def module(path):
    spec = importlib.util.spec_from_file_location("fixture", ROOT / path)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


def put(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value if isinstance(value, str) else json.dumps(value), "utf-8")


def test_topics_follow_snapshot_not_live_catalog(tmp_path, monkeypatch):
    rules, snapshots = module(GENERATOR), module("scripts/rules_snapshot.py")
    releases = tmp_path / "releases"
    monkeypatch.setattr(rules, "RELEASES", releases)
    monkeypatch.setattr(snapshots, "RELEASES", releases)
    monkeypatch.setattr(snapshots, "SCRATCH", tmp_path / "scratch")
    release = releases / "E1"
    put(release / "AGENTS.md", "# Index")
    put(release / "release.json", {"release_id": "E1"})
    docs = ["docs/contracts/agents." + k + ".md" for k in ("future", "privacy-data", "authorization")]
    for name in docs:
        put(release / name, "# Title")
    live = tmp_path / "control-plane-contract-catalog.json"
    put(live, {"contracts": [{"e_rule_relative_path": name} for name in [docs[0], "docs/contracts/agents.missing.md"]]})
    assert rules.resolve_topics(release, live) == [("future", ("future",))]
    put(release / "rules-catalog.json", {"documents": [{"relative_path": name, "title": "New"} for name in docs],
                                         "aliases": [{"relative_path": "docs/contracts/agents.alias.md"}]})
    with snapshots.capture("E1") as frozen:
        assert rules.resolve_topics(frozen, live) == [rules.TOPICS[0], rules.TOPICS[2], ("future", ("New",))]


def test_coverage_is_global_but_scoped_rows_are_independent():
    rules = module(GENERATOR)
    first, second = "index.html", "topic-future.html"
    policy = rules.load_policy({"替换": [{"old": "fixture-old", "new": "public"},
                                        {"old": "fixture-old", "new": "again", "file": second}],
                                "收起的词": ["fixture-hidden"]})
    for name, text in [(first, "fixture-old"), (second, "~~~\nfixture-hidden\n~~~")]:
        rules.public_source(text, name, policy)
    results = rules.REWRITE_RESULTS
    assert results[-1]["kind"] == "收起句子"
    with pytest.raises(ValueError, match="未覆盖") as exc:
        rules.validate_replace_coverage(policy, results, [first, second])
    assert "[2]" in str(exc.value) and "fixture-old" not in str(exc.value)
    with pytest.raises(ValueError, match="未知页面"):
        rules.validate_replace_coverage(policy, results, [first])
    policy["replace"].pop()
    rules.validate_replace_coverage(policy, results[:2], [first, second])
    with pytest.raises(ValueError, match="首段"):
        rules.public_source("# Changed", "topic-privacy-data.html", policy)


def test_common_cases_block_preflight_without_disclosing_text(tmp_path, monkeypatch):
    build, rules = module("scripts/build-site.py"), module(GENERATOR)
    monkeypatch.setattr(build, "ROOT", tmp_path)
    monkeypatch.setattr(build, "load", lambda *_: rules)
    monkeypatch.setenv(build.rules_snapshot.ENV, str(tmp_path / "E1"))
    monkeypatch.setenv("WLY_RULES_RELEASE", "E1")
    monkeypatch.delenv("WLY_RULES_SIGNED_PAGES", raising=False)
    put(tmp_path / "E1/release.json", {"release_id": "E1"})
    put(tmp_path / "E1/rules-catalog.json", {"documents": []})
    put(tmp_path / "E1/AGENTS.md", "# Rules")
    put(tmp_path / POLICY, {"收起的词": ["示例甲", "示例乙"]})
    put(tmp_path / PAGE / "常见情形.json", '[\n"示例乙"]')
    with pytest.raises(ValueError) as exc:
        build.rule_preflight()
    assert "第 2 行" in str(exc.value) and "第 2 项" in str(exc.value) and "示例乙" not in str(exc.value)


def test_audit_is_read_only_and_reports_only_rewrites(tmp_path):
    script = tmp_path / GENERATOR
    script.parent.mkdir(parents=True)
    shutil.copyfile(ROOT / GENERATOR, script)
    put(tmp_path / POLICY, {"替换": [{"old": "fixture-old", "new": "public"}], "收起的词": ["fixture-hidden"]})
    put(tmp_path / PAGE / "常见情形.json", [])
    topic = "docs/contracts/agents.future.md"
    for version in ("E1", "E2"):
        put(tmp_path / version / "rules-catalog.json", {"documents": [{"relative_path": topic}]})
        put(tmp_path / version / "AGENTS.md", version + "\nfixture-old")
        put(tmp_path / version / topic, "unchanged")

    def audit(code=0):
        before = {f: f.stat().st_mtime_ns for f in tmp_path.rglob("*")}
        result = subprocess.run([sys.executable, "-B", "-X", "utf8", script, "--release", "E2",
                                 "--base-release", "E1", "--audit-json"], cwd=tmp_path, capture_output=True)
        assert before == {f: f.stat().st_mtime_ns for f in tmp_path.rglob("*")}
        assert b"fixture-" not in result.stdout + result.stderr
        assert result.returncode == code and not result.stderr
        return json.loads(result.stdout)

    initial = audit()
    assert not initial["public_diff_changed"] and initial["new_topics_not_in_display_table"] == ["future"]
    put(tmp_path / "E2" / topic, "~~~\nfixture-hidden\n~~~")
    assert audit()["public_diff_changed_files"] == ["topic-future.html"]
    put(tmp_path / "E2/AGENTS.md", "changed")
    assert audit(1)["issues"]
