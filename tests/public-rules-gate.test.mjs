import { strict as assert } from "node:assert";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

test("public gate separates private artifacts, policy availability and rendered words", t => {
  const root = mkdtempSync(join(tmpdir(), "public-rule-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, data) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), data);
  };
  const policy = "site-v2/配置/规则公开改写.json";
  const cases = "site-v2/first-layer/rules-page/常见情形.json";
  const page = "dist/rules/index.html";
  const marker = "<p data-rule-public-mark>public</p>";
  put(".gitignore", "dist/\nsite-astro/.cache/\n" + policy + "\n");
  put(page, marker);
  put("dist/app.js", "void 0;");
  put(cases, "[]");
  mkdirSync(join(root, "scripts"));
  for (const name of ["verify-public-content.mjs", "site_public_words.py"])
    copyFileSync(new URL("../scripts/" + name, import.meta.url), join(root, "scripts", name));
  execFileSync("git", ["init", "--quiet"], { cwd: root, windowsHide: true });
  const scan = (status = 0) => {
    const result = spawnSync(process.execPath, ["scripts/verify-public-content.mjs", "--incremental"], {
      cwd: root, encoding: "utf8", windowsHide: true, env: { ...process.env, GITHUB_WORKSPACE: "", SITE_PUBLIC_FULL: "0" }
    });
    assert.equal(result.status, status);
    assert.doesNotMatch(result.stdout + result.stderr, /fixture-hidden|fixture-old/);
    return JSON.parse(result.stdout);
  };
  assert.equal(scan().rules_public_gate.status, "skipped");
  const artifacts = ["dist/private/owner-rule-pages/E1.json", "dist/规则公开改写.json"];
  for (const file of artifacts) put(file, "{}");
  assert.equal(scan(1).findings.filter(hit => hit.type === "private_rule_artifact").length, 2);
  for (const file of artifacts) rmSync(join(root, file));
  put(policy, JSON.stringify({ 收起的词: ["fixture-old"] }));
  assert.equal(scan().rules_public_gate.status, "pass");
  assert.equal(scan().scan_mode, "incremental");
  put(policy, JSON.stringify({ 收起的词: ["fixture-hidden"] }));
  assert.equal(scan().scan_mode, "full");
  put(page, "<!-- data-rule-public-mark -->\nfixture-<b>hidd&#101;n</b>");
  put("dist/rules/topic-one.html", marker + '\n<i title="fixture-hidden">text</i>');
  put(cases, '[\n"fixture-hidden"]');
  const blocked = scan(1);
  assert.equal(blocked.rules_public_gate.status, "block");
  assert.ok(blocked.findings.some(hit => hit.type === "rule_public_mark_missing"));
  const words = blocked.findings.filter(hit => hit.type === "rule_hidden_word");
  assert.equal(words.length, 3);
  assert.ok(words.every(hit => hit.line === 2 && hit.word_index === 1));
});
