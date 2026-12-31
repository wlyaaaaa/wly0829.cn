import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { harness, src } from './live-client-harness.mjs';

const site = 'wly0829.cn', direct = 'https://mcp.wly0829.cn/computer-access/live/v1/';
const edge = 'https://live.wly0829.cn/computer-access/live/v1/';
const at = new Date(Date.now() - 6000).toISOString();
const rules = 'a'.repeat(64), audience = 'b'.repeat(64), id = 'c'.repeat(32), file = 'd'.repeat(64), policy = 'policy-11';
const flush = () => new Promise(setImmediate);
const clocked = value => Response.json(value, { headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
const reading = (kind = 'public', data = { at }) => ({
  v: 1, at, data, seq: 1, link: { state: 'online' }, viewer: { kind, device: kind === 'owner' ? 'ok' : 'none' }
});
const metadata = () => Response.json({ v: 1, seq: 1, metadata_only: true, at, publication: { policy, rules, audience } });
const directory = path => clocked({ v: 1, policy, rules, direct_read: true, offline_generation: id,
  generations: [{ id, at, routes: { [path]: file } }] });
const code = src('_lib/live-client');
const within = (text, first, last) => {
  const start = text.indexOf(first), end = text.indexOf(last, start + 1);
  assert.ok(start >= 0 && end > start, first);
  return text.slice(start, end);
};
const oldSafari = { timeout: ms => AbortSignal.timeout(ms) };

test('本人正文、打开计数及授权状态直连，530 后只用匿名核准的公开备用，恢复时重新确认本人', async () => {
  const { live, env } = harness('backups/', true);
  assert.equal(live.readRequest('access', '').url, direct + 'access');
  assert.equal(live.readRequest('home', '').url, edge + 'home');
  const calls = [];
  let state, up = false;
  env.fetch = async (url, init) => {
    if (url.startsWith('/release-identity')) return Response.json({});
    calls.push([url, init.headers?.['X-Cockpit-Device'], init.credentials]);
    if (url.startsWith(direct)) return up ? Response.json(reading('owner')) : new Response(null, { status: 530 });
    if (url.endsWith('index.json')) return directory('backups');
    if (url.endsWith('fallback.json')) return metadata();
    return Response.json(reading());
  };
  live.watch('backups', null, { link: value => state = value });
  await flush();
  assert.ok(calls[0][0].startsWith(direct + 'backups'));
  assert.equal(state.meta.source, 'fallback');
  assert.equal(state.viewer.kind, 'public');
  assert.ok(calls.some(([url]) => url.endsWith('fallback.json')));
  assert.ok(calls.every(([url, token, credentials]) => credentials === 'omit' &&
    (url.startsWith(direct) ? !!token : !token && (url.includes('.oss.aliyuncs.com/') || url === 'https://wly-host-watch.password-factor-service.workers.dev/'))));
  up = true;
  await live.refresh(false, true);
  assert.equal(state.viewer.kind, 'owner');
  assert.equal(state.offline, false);
});

test('仅边缘连续两次跨域失败、浏览器在线且上海可达时冷却一分钟，期间切窗口不催读', async () => {
  for (const mode of ['opaque', 'status0', 'offline', 'no-oss', 'once', '429']) {
    const { env, live } = harness('project/?id=abc', false, code, site);
    const waits = [];
    let tries = 0, probes = 0, retry, now = Date.now();
    env.navigator = { onLine: mode !== 'offline' };
    env.Date = class extends Date { static now() { return now; } };
    env.setTimeout = (fn, ms) => { waits.push(ms); if (ms === 60000) retry = fn; return 1; };
    env.fetch = async url => {
      if (url.endsWith('/fallback.json')) { probes++; return mode === 'no-oss' ? new Response(null, { status: 503 }) : metadata(); }
      if (!url.startsWith(edge)) return Response.json({});
      tries++;
      if (mode === '429') return new Response(null, { status: 429 });
      if (mode === 'once' && tries === 2 || tries > 2) return Response.json(reading());
      if (mode === 'status0') return Response.error();
      throw new TypeError('Failed to fetch');
    };
    live.watch('projects/abc', null, {});
    await flush();
    const blocked = ['opaque', 'status0', '429'].includes(mode);
    assert.equal(live.rateLimited(), blocked, mode);
    assert.equal(tries, ['offline', '429'].includes(mode) ? 1 : 2, mode);
    assert.equal(probes, ['opaque', 'status0', 'no-oss'].includes(mode) ? 1 : 0, mode);
    assert.equal(waits.includes(60000), blocked);
    if (!blocked) continue;
    const before = tries;
    now += 59999;
    await live.get('projects/another');
    assert.ok(waits.includes(1), '新读口沿用剩余一毫秒');
    await live.refresh('resume');
    assert.equal(tries, before);
    now++;
    retry(); await flush();
    assert.equal(tries, before + 1);
  }
});

test('首次上海目录失败后隔一分钟恢复直读，原路对冲只在 2800 毫秒后启动', async () => {
  const { live, env } = harness('backups/', false, code, site);
  let now = Date.now(), probes = 0, origins = 0;
  const waits = [];
  env.Date = class extends Date { static now() { return now; } };
  env.setTimeout = (fn, ms) => { if (ms === 16) queueMicrotask(fn); waits.push(ms); return 1; };
  env.fetch = async url => {
    if (url.endsWith('/index.json')) return ++probes === 1 ? new Response(null, { status: 503 }) : directory('backups');
    if (url.endsWith('/fallback.json')) return metadata();
    if (url.startsWith(edge)) origins++;
    return Response.json(reading());
  };
  await live.get('backups');
  now += 59999;
  await live.get('backups');
  assert.deepEqual([probes, origins], [1, 2]);
  now++;
  await live.get('backups');
  assert.deepEqual([probes, origins], [3, 2]);
  assert.ok(waits.includes(2800) && !waits.includes(1250));
});

test('访客硬件每 30 秒取上海，旧目录复用电脑采样，已配对本人仍每 5 秒直连', async () => {
  for (const page of ['', 'computer/']) for (const route of ['computer/hardware', 'computer', 'owner']) {
    const owner = route === 'owner', calls = [];
    const { live, env } = harness(page, owner, code, site);
    let now = Date.now(), state;
    env.AbortSignal = oldSafari;
    env.Date = class extends Date { static now() { return now; } };
    env.setTimeout = (fn, ms) => { if (ms === 16) queueMicrotask(fn); return 1; };
    env.fetch = async url => {
      if (url.startsWith('/release-identity')) return Response.json({});
      calls.push(url);
      if (url.endsWith('/index.json')) return directory(route);
      if (url.endsWith('/fallback.json')) return metadata();
      return Response.json(reading(owner ? 'owner' : 'public', { at, refresh_seconds: 5, metrics: [{ id: 'cpu', at, value: 42 }] }));
    };
    live.watch('computer/hardware', null, { link: value => state = value });
    await flush();
    assert.equal(state.data?.metrics[0].at, at, route);
    assert.equal(state.data.metrics[0].value, 42);
    const before = calls.length;
    now += 5000;
    await live.refresh('resume');
    assert.equal(calls.length, before + Number(owner));
    now += 25000;
    await live.refresh('resume');
    assert.ok(calls.length > before);
    assert.ok(calls.every(url => owner ? url.startsWith(direct) : url.includes('.oss.aliyuncs.com/')));
  }
});

test('访客副屏每半分钟续查上海，同一批只取小状态，切回可见页立即补上', async () => {
  const setup = 'document.events = {}; document.addEventListener = (k, fn) => document.events[k] = fn;';
  const { env, live } = harness('../', false, setup + code, site);
  let now = Date.now(), tick, shown;
  const group = { v: 1, state: 'ready', group: 'screen', generation: id, rules, valid_until: now / 1000 + 1800 };
  const calls = [], cells = ['ai', 'need', 'maintenance', 'computer'].map(id => ({ id, at, n: 1, on: true, cpu_c: 50, uptime: 35 }));
  env.AbortSignal = oldSafari;
  env.document.documentElement = { classList: { toggle() {}, contains() { return false; } } };
  env.Date = class extends Date { static now() { return now; } };
  env.setInterval = fn => tick = fn;
  env.clearInterval = () => { tick = null; };
  env.fetch = async url => {
    if (url.startsWith('/release-identity')) return Response.json({});
    calls.push(url.split('/').at(-1));
    return clocked(url.endsWith('.state.json') ? group : { ...group, prepared_at: at, routes: { screen: reading('public', { cells }) } });
  };
  live.watch('screen', null, { link: state => shown = state });
  await flush();
  assert.equal(shown.data?.cells.length, 4);
  now += 30000;
  tick(); await flush();
  assert.deepEqual(calls, ['screen.state.json', 'screen-' + id + '.json', 'screen.state.json', 'screen.state.json']);
  now += 900000;
  tick();
  assert.equal(tick, null);
  await env.document.events.visibilitychange();
  assert.equal(calls.length, 5);
  assert.equal(calls.at(-1), 'screen.state.json');
  assert.ok(tick);
});

test('旧 Safari 组合取消覆盖整次读正文，提前取消、正常完成与失败都不留监听', async () => {
  const join = runInNewContext(within(code, 'function joinSignals(', 'const withGroupSignal') + 'withSignals',
    { AbortSignal: oldSafari, AbortController });
  for (const mode of ['before', 'during', 'success', 'failed']) {
    const source = new AbortController(), timer = new AbortController();
    if (mode === 'before') source.abort();
    const inputs = [source.signal, timer.signal];
    let seen;
    const task = join(inputs, async signal => {
      seen = signal;
      if (mode === 'failed') throw Error('failed');
      if (mode === 'during') timer.abort();
      signal.throwIfAborted();
    });
    if (mode === 'success') await task;
    else await assert.rejects(task);
    assert.equal(seen.aborted, mode === 'before' || mode === 'during');
    for (const input of inputs) assert.equal(getEventListeners(input, 'abort').length, 0);
  }
});

test('项目只载入自己的样式和脚本，雪城保留共享图标，未登记项目不拼地址', async () => {
  const page = src('project/page');
  const select = runInNewContext(within(page, 'function projectAssets(', 'const plugin = projectAssets') +
    within(page, 'function projectLookKey(', 'function applyProjectLook(') + 'projectAssets', { TextEncoder });
  for (const [id, stem] of Object.entries({
    'personal-media': 'media', 'personal-finance': 'finance', 'daily-preferences': 'manual', 'personal-health': 'health',
    'devconfig-backup': 'backup-and-launcher', 'ai-cli-profile-manager': 'backup-and-launcher', localocr: 'equipment',
    'wechatdirect': 'wechat', 'phone-collector': 'phone', 'wly0829.cn': 'site-readings', 'personal-materials': 'materials',
    'career-development': 'career', 'personal-formal-documents': 'formal-docs', 'work-delivery-copilot': 'copilot',
    timeaudit: 'timeaudit', pcconfig: 'pcconfig', agents: 'agents', 'video-scaffold': 'film-project', 'vault-tool': 'precise-projects',
    'emerald-veil': 'personal-projects', 'pc-panel-hub': 'pc-panel-hub', 'public-project-private-backup': 'companion'
  })) {
    const paths = select(id);
    assert.deepEqual([...paths.js], ['/live/project/' + stem + '.js']);
    assert.deepEqual([...paths.css], stem === 'site-readings' ? [] : ['/live/project/' + stem + '.css']);
    for (const url of [...paths.js, ...paths.css]) assert.ok(existsSync('site-v2' + url));
  }
  for (const unknown of [null, '', 'unknown', '../filename', 'constructor', '__proto__']) assert.equal(select(unknown), null);
  const frost = runInNewContext(within(page, 'function projectAssets(', 'const plugin = projectAssets') + 'projectAssets("")',
    { projectLookKey: () => '29235cca' });
  assert.deepEqual([...frost.js], ['/live/project/backup-and-launcher.js', '/live/project/frost.js']);
  const html = readFileSync('site-v2/live/project/index.html', 'utf8');
  assert.deepEqual([...html.matchAll(/(?:href|src)="\/live\/project\/([^"]+)"/g)].map(m => m[1]).sort(),
    ['additions.js', 'frozen.css', 'frozen.js', 'layout.js', 'look.css', 'page.js']);
});

test('浏览器拒绝存储时说明未切换，已选版本和本人重试保持独立', () => {
  for (const view of ['public', 'owner']) {
    const notices = [], noop = () => {};
    const button = { style: {}, classList: { toggle: noop }, setAttribute: noop, lastChild: {}, isConnected: true };
    const bar = { dataset: {}, querySelector: s => s === '#wly-preview-view' ? button : {} };
    const window = { SiteNotice: (...args) => { notices.push(args); return { set: noop }; }, Live: { offline: () => view === 'public' } };
    const ctx = { window, location: new URL('https://wly0829.cn/live/'), document: { getElementById: () => bar, head: { append: noop }, createElement: () => ({}) },
      Event, dispatchEvent: noop, requestAnimationFrame: noop, MutationObserver: class { disconnect() {} },
      localStorage: { getItem: () => 'a'.repeat(43) }, sessionStorage: { getItem: () => view, setItem() { throw Error('blocked'); } },
      AbortController, setTimeout, clearTimeout };
    runInNewContext(src('_lib/live-view-switch'), ctx);
    window.LiveView.shown(view);
    button.onclick();
    assert.equal(notices.length, 1);
    assert.match(notices[0][0], /浏览器.*存储/);
    assert.equal(window.LiveView.isPublic(), view === 'public');
    const parent = new AbortController(), child = window.LiveView.deadline(parent.signal, 5000);
    parent.abort(); child.release();
    assert.ok(child.signal.aborted);
    assert.equal(getEventListeners(parent.signal, 'abort').length, 0);
  }
});

test('连接电脑切窗口只重读到期的读数', async () => {
  const connect = readFileSync('site-v2/first-layer/connect-auth/demo/connect.js', 'utf8');
  const { live, env } = harness('../mcp/', true);
  let focus, calls = 0, now = Date.now();
  env.Date = class extends Date { static now() { return now; } };
  env.fetch = async url => { if (url.startsWith(direct)) calls++; return Response.json(reading('owner')); };
  live.watch('connect', {}, {});
  await flush();
  runInNewContext(connect.match(/window\.addEventListener\('focus'.*/)[0], { window: { Live: live, addEventListener: (_, f) => focus = f } });
  await focus(); await focus();
  assert.equal(calls, 1);
  now += 60000;
  await focus();
  assert.equal(calls, 2);
});

test('按需发布识别已有和延后执行的访客统计标签', () => {
  const snippet = within(readFileSync('scripts/content-refresh/selected_publish.py', 'utf8'), 'tag = re.search(rb\'<script data-site-visitors', '\n');
  const check = spawnSync('python', ['-B', '-X', 'utf8', '-c', [
    'import re', 'for attr in ("", " defer"):',
    '    body = (\'<script data-site-visitors\' + attr + \' src="https://example.test/beacon.js"></script>\').encode()',
    '    ' + snippet, '    assert tag[1] == b"https://example.test/beacon.js"'
  ].join('\n')], { encoding: 'utf8', windowsHide: true });
  assert.equal(check.status, 0, check.stderr);
});
