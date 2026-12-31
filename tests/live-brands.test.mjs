import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const readText = rel => readFileSync(new URL(rel, root), 'utf8');

function loadBrands() {
  const window = {};
  vm.runInNewContext(readText('site-v2/live/_lib/live-brands.js'), {
    window, Map, Object, Array, RegExp, String, Number,
  });
  return window.LiveBrands;
}

test('live-brands.js 中引用的全部官方图标文件存在、非空，且全部采用完整静态字面路径', () => {
  const src = readText('site-v2/live/_lib/live-brands.js');
  const B = loadBrands();
  assert.ok(B && typeof B.url === 'function' && typeof B.img === 'function' && typeof B.mark === 'function');

  // 禁止动态拼接 /live/img/brands/ 路径，保证 压图.py 与发布管线可静态扫描全部图标。
  assert.doesNotMatch(src, /['"]\/live\/img\/brands\/['"]\s*\+/);
  assert.doesNotMatch(src, /`\/live\/img\/brands\/\$\{/);

  const literals = new Set([...src.matchAll(/['"](\/live\/img\/brands\/[a-z0-9._-]+\.(?:png|svg|webp))['"]/gi)].map(m => m[1]));
  assert.ok(literals.size >= 40, `expected at least 40 literal brand assets, got ${literals.size}`);

  for (const relUrl of literals) {
    const fileUrl = new URL('site-v2' + relUrl, root);
    assert.ok(existsSync(fileUrl), `missing brand asset: ${relUrl}`);
    assert.ok(statSync(fileUrl).size > 0, `empty brand asset: ${relUrl}`);
  }

  // 目录里的每一张官方图标都必须被 live-brands.js 以字面量显式引用（不留死图）。
  const diskFiles = readdirSync(new URL('site-v2/live/img/brands/', root))
    .filter(name => /\.(?:png|svg|webp)$/i.test(name));
  for (const name of diskFiles) {
    assert.ok(literals.has(`/live/img/brands/${name}`), `unreferenced brand asset on disk: ${name}`);
  }

  for (const [slug, url] of Object.entries(B.icons)) {
    assert.ok(literals.has(url), `icons.${slug} must be a static literal`);
  }
});

test('核心软件、日用程序、云盘与常见进程名都能解析到对应官方图标', () => {
  const B = loadBrands();
  const cases = [
    ['Google Chrome', '/live/img/brands/google-chrome.png'],
    ['chrome.exe', '/live/img/brands/google-chrome.png'],
    ['Claude', '/live/img/brands/claude.svg'],
    ['Claude 桌面版', '/live/img/brands/claude.svg'],
    ['Claude 桌面端', '/live/img/brands/claude.svg'],
    ['Claude Code', '/live/img/brands/claude.svg'],
    ['Codex 桌面版', '/live/img/brands/openai.png'],
    ['OpenAI Codex CLI', '/live/img/brands/openai.png'],
    ['Codex 命令行', '/live/img/brands/openai.png'],
    ['ChatGPT', '/live/img/brands/openai.png'],
    ['Antigravity', '/live/img/brands/antigravity.png'],
    ['Antigravity.exe', '/live/img/brands/antigravity.png'],
    ['Google Antigravity CLI', '/live/img/brands/antigravity.png'],
    ['Clash Verge', '/live/img/brands/clash-verge.svg'],
    ['clash-verge.exe', '/live/img/brands/clash-verge.svg'],
    ['Docker', '/live/img/brands/docker.svg'],
    ['Docker Desktop', '/live/img/brands/docker.svg'],
    ['Tailscale', '/live/img/brands/tailscale.svg'],
    ['tailscale-ipn.exe', '/live/img/brands/tailscale.svg'],
    ['NVIDIA', '/live/img/brands/nvidia.svg'],
    ['NVIDIA App', '/live/img/brands/nvidia.svg'],
    ['TrafficMonitor', '/live/img/brands/trafficmonitor.png'],
    ['PixPin', '/live/img/brands/pixpin.svg'],
    ['PixPin.exe', '/live/img/brands/pixpin.svg'],
    ['Typora', '/live/img/brands/typora.png'],
    ['Weixin.exe', '/live/img/brands/weixin.svg'],
    ['微信', '/live/img/brands/weixin.svg'],
    ['PowerShell 7', '/live/img/brands/powershell7.png'],
    ['pwsh.exe', '/live/img/brands/powershell7.png'],
    ['PowerShell 7（命令行）', '/live/img/brands/powershell7.png'],
    ['Windows PowerShell', '/live/img/brands/windows-powershell.png'],
    ['Windows 终端', '/live/img/brands/windows-terminal.png'],
    ['explorer.exe', '/live/img/brands/explorer.png'],
    ['Node.js', '/live/img/brands/nodejs.png'],
    ['Git', '/live/img/brands/git.svg'],
    ['Host Python', '/live/img/brands/python.svg'],
    ['opencode', '/live/img/brands/opencode.svg'],
    ['Sunshine', '/live/img/brands/sunshine.png'],
    ['KeePassXC', '/live/img/brands/keepassxc.png'],
    ['Veeam Agent', '/live/img/brands/veeam.svg'],
    ['夸克网盘', '/live/img/brands/quark.png'],
    ['Quark Drive Skill', '/live/img/brands/quark.png'],
    ['Google Drive', '/live/img/brands/google-drive.svg'],
    ['Google 云盘', '/live/img/brands/google-drive.svg'],
    ['Google', '/live/img/brands/google.svg'],
    ['阿里云', '/live/img/brands/aliyun.svg'],
    ['DeepSeek', '/live/img/brands/deepseek.svg'],
    ['GitHub', '/live/img/brands/github.svg'],
    ['Go', '/live/img/brands/go.svg'],
    ['Ollama', '/live/img/brands/ollama.svg'],
    ['Moonlight', '/live/img/brands/moonlight.svg'],
    ['Ubuntu', '/live/img/brands/ubuntu.svg'],
    ['Firefox', '/live/img/brands/firefox.svg'],
    ['Code.exe', '/live/img/brands/vscode.png'],
    ['动态壁纸（Wallpaper Engine）', '/live/img/brands/wallpaper-engine.svg'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(B.url(input), expected, `expected ${input} -> ${expected}`);
    const html = B.img(input, { size: 24 });
    assert.match(html, new RegExp(`src="${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    assert.match(html, /alt=""/);
    assert.doesNotMatch(html, /loading="lazy"/);
    assert.match(B.img(input, { size: 24, lazy: true }), /loading="lazy"/);
    assert.match(html, /decoding="async"/);
  }
});

test('脱敏、受限与空名称一律返回 null，绝不通过图标反向泄露受限对象', () => {
  const B = loadBrands();
  const forbidden = [
    '', '   ', null, undefined, 123, { visibility: 'owner' },
    '（仅本人可见）', '（已隐藏）', '（已脱敏）', '（某个程序）',
    'Chrome（已隐藏）', 'Claude（仅本人可见）', '微信（已脱敏）',
    'Google Chrome（私密窗口）', '仅本人可见', '已隐藏', '已脱敏',
    '(hidden)', '未登记软件',
  ];
  for (const value of forbidden) {
    assert.equal(B.url(value), null, `expected null for ${JSON.stringify(value)}`);
    assert.equal(B.img(value), '', `expected empty img for ${JSON.stringify(value)}`);
  }
});

test('environment/page.js 已彻底移除 10 处手画内联品牌 SVG 并接入 LiveBrands', () => {
  const envJs = readText('site-v2/live/environment/page.js');
  assert.doesNotMatch(envJs, /<svg viewBox="0 0 32 32"/);
  for (const marker of ['#e84b3e', '#d5734b', '#558aa1', '#2f4569', '#288cef', '#72b53a', '#63a893', '#3085ec']) {
    assert.ok(!envJs.includes(marker), `stale hand-drawn SVG color remains in environment/page.js: ${marker}`);
  }
  assert.match(envJs, /window\.LiveBrands/);

  const pages = [
    'site-v2/live/environment/index.html',
    'site-v2/live/project/index.html',
    'site-v2/live/usage/index.html',
    'site-v2/live/apps/index.html',
    'site-v2/live/traffic/index.html',
    'site-v2/live/laptop/index.html',
    'site-v2/live/backups/index.html',
    'site-v2/live/storage/index.html',
    'site-v2/live/smooth/index.html',
  ];
  for (const rel of pages) {
    const html = readText(rel);
    const brandsPos = html.indexOf('/live/_lib/live-brands.js');
    const uiPos = html.indexOf('/live/_lib/live-ui.js');
    assert.ok(brandsPos > 0, `${rel} must load live-brands.js`);
    assert.ok(brandsPos < uiPos, `${rel} must load live-brands.js before live-ui.js`);
  }
});
