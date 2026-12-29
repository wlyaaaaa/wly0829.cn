import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../tools/audit-ui-impeccable.mjs', import.meta.url));
function fixture(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'wly-ui-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, data] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  return (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [tool, '--dist', root, '--json', ...args],
      { cwd: root, encoding: 'utf8', windowsHide: true });
    assert.equal(stderr, '');
    return { status, ...JSON.parse(stdout) };
  };
}

test('白底正绿、深绿数字、状态色、图表和原生控件均通过，保留稳定的 JSON 结构', t => {
  const run = fixture(t, {
    'index.html': '<link rel="stylesheet" href="/base.css"><h1>总览</h1><p>读数</p><button>打开</button>',
    'live/index.html': `<link href="../base.css?v=1" rel="stylesheet">
      <article class="card"><div class="card__body"><span class="badge">在线</span></div></article>
      <label for="query">查找</label><input id="query"><button aria-label="关闭"></button>
      <script>const template = '<button></button>';</script>`,
    'base.css': `@import "font.css"; :root { --accent:#00A650; } body { background: white }
      .primary { background: var(--accent); color: #fff } .primary:hover { background: #008a43 }
      .primary dd { color: #008040 } .status-error { color: red } .chart__key { background: linear-gradient(#6366f1,#7c3aed) }
      .illustration { background: linear-gradient(blue,purple) } .card:focus-visible { outline: none }
      .card:focus-visible::after { outline-color: black } .search:focus-within { box-shadow: 0 0 2px #000 }
      .entry input { outline: none; border-bottom: 1px solid silver } .entry input:focus { border-bottom-color: black }
      .search input { outline: 0 } .data-progress { accent-color: #3197af }`,
    'font.css': 'body { font-family: "Microsoft YaHei", sans-serif }',
    'routes.txt': '/\n/live/\n',
    'other.html': '<body style="background:#111"></body>',
  });
  const expected = { status: 0, pages: ['index.html', 'live/index.html'], errors: [], advisories: [], skippedStylesheets: [] };
  assert.deepEqual(run('--pages', '/,/live/'), expected);
  assert.deepEqual(run('--pages', 'routes.txt'), expected);
});

test('暗色页面、主按钮渐变、模板色、三层卡片和徽章有明确位置与级别', t => {
  const run = fixture(t, {
    'index.html': `<link rel="stylesheet" href="theme.css">
      <div class="card"><div class="card"><div class="card">${'<span class="badge">✨</span>'.repeat(3)}</div></div></div>
      <button aria-labelledby="missing"></button><h2>结尾</h2>`,
    'theme.css': `:root { --primary:#6366f1 } body { background: #0f172a; font-family: system-ui }
      .primary { background: linear-gradient(120deg,#6366f1,#7c3aed) }
      .hero { background: #111 } button:focus { outline:none !important }`,
  });
  const { status, errors, advisories } = run();
  assert.equal(status, 1);
  assert.deepEqual(errors.map(e => e.rule).sort(), ['accent-color', 'dark-page', 'neon-gradient']);
  assert.deepEqual(Object.keys(errors[0]), ['page', 'file', 'rule', 'message']);
  assert.ok(errors.every(e => e.file === 'theme.css' && e.page === 'index.html' && e.message));
  assert.deepEqual(advisories.map(e => e.rule).sort(), ['control-label', 'dark-block', 'decorative-badges',
    'focus-visible', 'font-stack', 'isolated-heading', 'nested-cards']);
});

test('单文件、浅色降级、长句和重复行内色只给建议，外部样式不联网', t => {
  const run = fixture(t, {
    'page.html': `<link href="https://example.org/demo.css" rel="stylesheet">
      <style>body{background:#fff}@media (prefers-color-scheme: dark){body{background:#101010}}</style>
      <p>${'连续文字'.repeat(55)}</p>${'<i style="color:#123456"></i>'.repeat(4)}`,
  });
  const result = run('--pages', 'page.html');
  assert.equal(result.status, 0);
  assert.deepEqual(result.skippedStylesheets, ['https://example.org/demo.css']);
  assert.deepEqual(result.advisories.map(e => e.rule).sort(), ['inline-color', 'long-paragraph']);
});

test('从成品清单找回带指纹的本地样式，保留控件焦点和插图例外', t => {
  const run = fixture(t, {
    'index.html': `<link rel="stylesheet" href="https://example.org/releases/hash/theme.css">
      <button aria-label="确定"></button><label>姓名<input></label>`,
    'release-manifest.json': JSON.stringify({ oss: { objects: { 'theme.css': { key: 'releases/hash/theme.css' } } } }),
    'theme.css': `body { font-family: Arial, sans-serif; background: hsl(230 20% 9%) }
      button { background: rgb(0 166 80); outline: 0 } button:focus-visible { outline: 2px solid black }
      .artwork { background: linear-gradient(#6366f1,#7c3aed) }
      .warning { color: #7c3aed } .panel { background: rgba(0,0,0,0.1) }
      .highlight { color: rgb(242, 32, 100) }`,
  });
  const result = run();
  assert.deepEqual(result.skippedStylesheets, []);
  assert.deepEqual(result.errors.map(e => e.rule).sort(), ['accent-color', 'dark-page']);
  assert.deepEqual(result.advisories, []);
});
