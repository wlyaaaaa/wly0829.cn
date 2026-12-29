import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");
const distArgument = process.argv.indexOf("--dist");
if (distArgument >= 0 && !process.argv[distArgument + 1]) throw new Error("--dist requires a directory");
const distRoot = distArgument >= 0 ? path.resolve(process.argv[distArgument + 1]) : path.join(projectRoot, "dist");
const forceFull = !process.argv.includes("--incremental") || process.argv.includes("--full") || process.env.SITE_PUBLIC_FULL === "1";
const secretPatterns = [
  ["OpenAI-style key", /\bsk-(?:(?:proj|svcacct|ant-api03)-)?[A-Za-z0-9_]{20,}(?:-[A-Za-z0-9_]+)*/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{20,}/],
  ["GitHub fine-grained token", /github_pat_[A-Za-z0-9_]{20,}/],
  ["Google API key", /AIza[0-9A-Za-z_-]{30,}/],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["assigned credential", /(?:password|passwd|api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']?[A-Za-z0-9_./+=-]{8,}/i]
];

async function listDistFiles(root) {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(target);
      else if (entry.isFile()) files.push(target);
    }
  }
  const rootStat = await stat(root);
  if (!rootStat.isDirectory()) throw new Error("dist exists but is not a directory");
  await walk(root);
  return files;
}

const sourceCandidates = execFileSync("git", ["-c", "core.quotepath=false", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: projectRoot,
  windowsHide: true
}).toString("utf8").split("\0").filter(Boolean).map((relative) => path.join(projectRoot, relative));
const sourceFiles = (await Promise.all(sourceCandidates.map(async (file) => {
  try {
    return (await stat(file)).isFile() ? file : null;
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}))).filter(Boolean);
const findings = [];
let distFiles = [];
try {
  distFiles = await listDistFiles(distRoot);
} catch (error) {
  findings.push({
    file: "dist/",
    type: "production_artifact_missing",
    detail: error?.code === "ENOENT" ? "dist directory does not exist" : error.message
  });
}

const distHtmlFiles = distFiles.filter((file) => path.extname(file).toLowerCase() === ".html");
const rulesPolicyPath = path.join(projectRoot, "site-v2/配置/规则公开改写.json");
const rulesPolicy = await readFile(rulesPolicyPath).catch(error => {
  if (error.code !== "ENOENT") throw error;
  return null;
});
const ruleFindings = [], rulePages = [];
for (const file of distFiles) {
  const relative = path.relative(distRoot, file).replaceAll("\\", "/");
  if (/(^|\/)(owner-rule-pages\/|规则公开改写\.json$)/i.test(relative)) {
    ruleFindings.push({ file: "dist/" + relative, type: "private_rule_artifact" });
  }
  if (/^rules\/[^/]+\.html$/i.test(relative)) rulePages.push(relative);
}
if (rulesPolicy) {
  // Use the standard HTML parser so inline tags and character references cannot split a word.
  const result = execFileSync(process.platform === "win32" ? "python" : "python3", ["-B", "-X", "utf8", "-c", String.raw`
import html, json, re, sys
from html.parser import HTMLParser
from pathlib import Path

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.marked, self.parts = False, []
    def handle_starttag(self, tag, attrs):
        self.marked |= 'data-rule-public-mark' in dict(attrs)
    def handle_data(self, data):
        self.parts.append((self.getpos()[0], data))

def check(path, name, words, page=None):
    try:
        raw = path.read_text('utf-8-sig')
    except (OSError, UnicodeError):
        errors.append(dict(file=name, type='rule_input_unreadable'))
        return
    if page:
        page.feed(raw)
        page.close()
        if not page.marked:
            errors.append(dict(file=name, type='rule_public_mark_missing'))
        parts = page.parts
        decoded = html.unescape(raw)
    else:
        parts = []
        decoded = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), raw)
    plain = ''.join(text for _, text in parts)
    for index, word in enumerate(words, 1):
        for text, spans in ((raw, None), (decoded, None), (plain, parts)):
            at = text.find(word)
            if at >= 0:
                break
        else:
            continue
        line = 1
        if spans:
            for line, text in spans:
                if at < len(text):
                    break
                at -= len(text)
        errors.append(dict(file=name, type='rule_hidden_word', word_index=index,
                           line=line + text.count('\n', 0, at)))

errors = []
policy, pages = json.load(sys.stdin)
try:
    table = json.loads(policy.lstrip('\ufeff'))
    words = [] if isinstance(table, list) else table.get('收起的词', [])
    if not isinstance(words, list) or not all(isinstance(w, str) and w for w in words):
        raise ValueError
except (ValueError, AttributeError):
    errors.append(dict(file='规则公开改写.json', type='rule_policy_invalid'))
    words = []
for file in pages:
    check(Path(sys.argv[1]) / file, 'dist/' + file, words, Page())
if words:
    check(Path('site-v2/first-layer/rules-page/常见情形.json'), '常见情形.json', words)
print(json.dumps(errors))
`, distRoot], { cwd: projectRoot, windowsHide: true, input: JSON.stringify([rulesPolicy.toString("utf8"), rulePages]) });
  ruleFindings.push(...JSON.parse(result));
}
findings.push(...ruleFindings);
if (distFiles.length) {
  const baseline = execFileSync(process.platform === "win32" ? "python" : "python3", ["-B", "-X", "utf8", "-c",
    "import json,sys; from site_public_words import scan_baseline; print(json.dumps(scan_baseline(sys.argv[1]),ensure_ascii=False))",
    distRoot], { cwd: scriptDirectory, windowsHide: true }).toString("utf8");
  findings.push(...JSON.parse(baseline).map(hit => ({ ...hit, type: "baseline_value" })));
}
const distJavaScriptFiles = distFiles.filter((file) => path.extname(file).toLowerCase() === ".js");
let remoteJavaScriptCount = 0;
let remoteArtifactCount = 0;
let remoteTextCount = 0;
let remoteCachedCount = 0;
let remoteEvidenceCount = 0;
let hasOssManifest = false;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const manifestPath = path.join(distRoot, "release-manifest.json");
if (distFiles.includes(manifestPath)) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.oss) {
    hasOssManifest = true;
    try {
      execFileSync(process.platform === "win32" ? "python" : "python3", [
        "-c", [
          "import importlib.util,pathlib,sys",
          "s=importlib.util.spec_from_file_location('public_finalized',sys.argv[1]); o=importlib.util.module_from_spec(s); s.loader.exec_module(o)",
          "d=pathlib.Path(sys.argv[2]); m=o.read(d/o.MANIFEST)",
          "assert m.get('finalized_dist'), 'Run finalize-dist before the public gate'",
          `o.finalize_dist(d, full=${forceFull ? "True" : "False"})`
        ].join("\n"), path.join(scriptDirectory, "prepare-oss-release.py"), distRoot
      ], { cwd: projectRoot, windowsHide: true, stdio: "pipe" });
      remoteJavaScriptCount = Object.keys(manifest.oss.objects).filter(relative =>
        [".js", ".mjs"].includes(path.extname(relative)) &&
        !distFiles.includes(path.join(distRoot, relative))).length;
    } catch (error) {
      findings.push({ file: "dist/release-manifest.json", type: "production_oss_manifest_invalid", detail: error.message });
    }
  }
}
if (distFiles.length === 0 && !findings.some((item) => item.type === "production_artifact_missing")) {
  findings.push({ file: "dist/", type: "production_artifact_empty", detail: "dist contains no files" });
}
if (distFiles.length && !distHtmlFiles.length) {
  findings.push({ file: "dist/", type: "production_html_missing", detail: "dist contains no HTML entry" });
}
if (distFiles.length && !distJavaScriptFiles.length && !remoteJavaScriptCount) {
  findings.push({ file: "dist/", type: "production_javascript_missing", detail: "dist contains no JavaScript bundle" });
}

const files = [...new Set([...sourceFiles, ...distFiles])];
const cachePath = path.join(projectRoot, "site-astro/.cache/public-content.json");
let cache = {};
try { cache = JSON.parse(await readFile(cachePath, "utf8")) || {}; } catch (error) {
  if (error?.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
}
// A passed byte scan is reusable only under the same checker and rule sources.
const policyFiles = files.filter(file => {
  const relative = path.relative(projectRoot, file).replaceAll("\\", "/");
  return ["AGENTS.md", "docs/design/panel-content-contract.md", "scripts/site_public_words.py",
    "scripts/verify-public-content.mjs", "scripts/prepare-oss-release.py"].includes(relative);
});
const policyDigest = createHash("sha256");
if (rulesPolicy) policyDigest.update(rulesPolicyPath).update("\0").update(rulesPolicy);
for (const file of policyFiles.sort()) policyDigest.update(file).update("\0").update(await readFile(file));
const policy = policyDigest.digest("hex"), full = forceFull || cache.policy !== policy;
const accepted = {}, scanned = new Set();
async function stamp(file) {
  const value = await stat(file, { bigint: true });
  return [value.size, value.mtimeNs, value.ctimeNs].map(String).join(":");
}

function inspectBytes(bytes, relative) {
  const latinText = bytes.toString("latin1");
  let utf8Text = "";
  try {
    utf8Text = utf8Decoder.decode(bytes);
  } catch {
    // Binary files still receive the byte-preserving latin1 credential scan.
  }
  const searchableText = `${latinText}\n${utf8Text}`;
  for (const [name, pattern] of secretPatterns) {
    if (pattern.test(searchableText)) findings.push({ file: relative, type: "credential_value", pattern: name });
  }
}
for (const file of files) {
  const before = await stamp(file), previous = cache.files?.[file];
  if (!full && previous?.stamp === before && /^[a-f0-9]{64}$/.test(previous.sha256 || "")) {
    accepted[file] = previous; continue;
  }
  const bytes = await readFile(file);
  inspectBytes(bytes, path.relative(projectRoot, file).replaceAll("\\", "/"));
  scanned.add(file);
  if (await stamp(file) !== before) throw new Error(`File changed during public scan: ${file}`);
  accepted[file] = { stamp: before, sha256: createHash("sha256").update(bytes).digest("hex") };
}
if (!findings.length) {
  await mkdir(path.dirname(cachePath), { recursive: true });
  const temporary = `${cachePath}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify({ policy, files: accepted }));
  await rename(temporary, cachePath);
}

const report = {
  schema: "wly.public-content-gate.v1",
  status: findings.length ? "block" : "pass",
  scan_mode: full ? "full" : "incremental",
  rules_public_gate: { status: !rulesPolicy ? "skipped" : ruleFindings.length ? "block" : "pass" },
  source_scanned_file_count: sourceFiles.filter(file => scanned.has(file)).length,
  source_total_file_count: sourceFiles.length,
  dist_scanned_file_count: distFiles.filter(file => scanned.has(file)).length,
  dist_total_file_count: distFiles.length,
  production_html_count: distHtmlFiles.length,
  production_javascript_count: distJavaScriptFiles.length,
  production_remote_javascript_count: remoteJavaScriptCount,
  production_remote_text_scanned_count: remoteTextCount,
  production_remote_artifact_scanned_count: remoteArtifactCount,
  production_remote_verified_cache_used_count: remoteCachedCount,
  production_remote_content_evidence_reused_count: remoteEvidenceCount,
  inherited_remote_content: { measurement: "not_rechecked", reason: "Local finalized inventory is verified; absent inherited OSS bodies are not re-fetched by this gate" },
  ui_gate: process.env.GITHUB_ACTIONS === "true" && hasOssManifest && distRoot === path.join(projectRoot, "dist") ? { status: "warning", measurement: "not_performed", reason: "UI measurement lacks local OSS asset bodies in this CI checkout; this is not a pass" } : null,
  scanned_file_count: scanned.size + remoteArtifactCount,
  verified_cache_used_count: files.length - scanned.size,
  finding_count: findings.length,
  findings
};
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (findings.length) process.exitCode = 1;
if (process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_WORKSPACE && path.resolve(process.env.GITHUB_WORKSPACE) === projectRoot && distRoot === path.join(projectRoot, "dist") && !hasOssManifest && !findings.length) {
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, "utf8")) : {};
  let files = [], before = event.before;
  if (/^[\da-f]{40}$/.test(before || "") && !/^0+$/.test(before)) { execFileSync("git", ["fetch", "--depth=1", "origin", before], {cwd: projectRoot}); files = execFileSync("git", ["diff", "--name-only", before, "HEAD", "--", "site-release"], {cwd: projectRoot}).toString("utf8").trim().split("\n").filter(Boolean); }
  const pages = files.filter(file => /\/index\.html$|^site-release\/404\.html$/.test(file)).map(file => "/" + file.slice("site-release/".length).replace(/index\.html$/, ""));
  const full = process.env.SITE_UI_FULL === "1" || !pages.length || files.some(file => !/\.html$|release-manifest\.json$/.test(file));
  execFileSync("python3", ["-m", "pip", "install", "--disable-pip-version-check", "playwright"], {stdio: "inherit"});
  execFileSync("python3", [path.join(scriptDirectory, "check-site-ui.py"), "--root", distRoot, "--output", path.join(projectRoot, ".publish/ui-check.json"), "--chrome", process.env.CHROME_BIN || "/usr/bin/google-chrome", ...(full ? ["--full"] : ["--pages", ...pages])], {cwd: projectRoot, stdio: "inherit"});
}
