import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { harness, src } from './live-client-harness.mjs';
import onRequest from './cloudflare-edge-loader.mjs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const flush = () => new Promise(setImmediate);

function sliceBetween(code, start, end) {
  const from = code.indexOf(start);
  assert.ok(from >= 0, `missing marker: ${start}`);
  const to = end ? code.indexOf(end, from) : code.length;
  assert.ok(to > from, `missing end marker: ${end}`);
  return code.slice(from, to);
}

// ------------------------------------------------------------------ 1. P0-7 Home side-panel invariants
test('P0-7 home.js: faceLatest wall-clock fallback and 600ms stalled bootT auto-fallback to stillPanels', async () => {
  const homeCode = read('site-v2/home-build/site/home.js');
  const snippet = sliceBetween(homeCode, 'let litMode =', '// 数：三格是个数');

  function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
      add: (...c) => c.forEach(x => set.add(x)),
      remove: (...c) => c.forEach(x => set.delete(x)),
      contains: c => set.has(c),
      toggle: (c, v) => (v === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (v ? set.add(c) : set.delete(c))),
      list: () => [...set],
    };
  }
  function makeNode() {
    return {
      classList: makeClassList(),
      style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
      get offsetWidth() { return 100; },
    };
  }
  const panel = {
    screen: 'screen1',
    box: makeNode(),
    face: makeNode(),
    cells: [0, 1, 2, 3].map(index => ({ index, title: makeNode(), main: makeNode(), sub: makeNode() })),
  };
  panel.box.classList.add('on-canvas');

  let now = 1000;
  const rafs = [], timers = new Map();
  let nextTimerId = 1;
  const env = {
    SCREEN: { edges: [0, 100, 200, 300, 400] },
    panels: [panel],
    panelArtReady: Promise.resolve(true),
    document: { hidden: false },
    performance: { now: () => now },
    requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
    setTimeout: (fn, ms) => { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
    clearTimeout: id => timers.delete(id),
  };
  const api = runInNewContext(snippet + '\n({ lightPanels, stillPanels, holdTick, getLitMode: () => litMode, setLitMode: v => { litMode = v; }, getBootClock: () => bootClock })', env);

  // Case A: bootT stuck at 0 -> holdTick wall-clock faceLatest guarantees panel.face gets .shown
  api.setLitMode('boot');
  api.lightPanels({ at: y => y / 100, done: 3, now: () => 0 });
  assert.equal(panel.face.classList.contains('shown'), false);
  assert.equal(panel.cells[0].title.classList.contains('held'), true);
  now += 15000;
  rafs.shift()();
  assert.equal(panel.face.classList.contains('shown'), true, 'faceLatest must reveal panel.face even if bootT stays 0');
  assert.equal(panel.cells[0].title.classList.contains('held'), false, 'held spans must release by wall clock');

  // Case B: bootT stalled after 600ms -> bootGuard automatically falls back to stillPanels(true)
  panel.box.classList.add('on-canvas');
  panel.face.classList.remove('shown');
  timers.clear();
  rafs.length = 0;
  now = 2000;
  api.setLitMode('boot');
  api.lightPanels({ at: y => y / 100, done: 3, now: () => 0 });
  const guard = [...timers.values()].find(t => t.ms === 600);
  assert.ok(guard, '600ms bootGuard timer must be scheduled');
  guard.fn();
  await flush();
  assert.equal(api.getLitMode(), 'still');
  assert.equal(panel.box.classList.contains('on-canvas'), false);
  assert.equal(panel.box.classList.contains('still'), true);
  assert.equal(panel.face.classList.contains('shown'), true);
  assert.equal(panel.cells[0].title.classList.contains('held'), false);
});

test('P0-7 lights.js & mount.js: observe .stage container, force visible at scrollY=0, and 600ms mount fallback', () => {
  const lightsCode = read('site-v2/home-build/site/fx/lights.js');
  const mountCode = read('site-v2/home-build/site/fx/mount.js');
  assert.match(lightsCode, /closest\('\.stage'\)/, 'lights.js must observe outer .stage instead of transformed .world');
  assert.match(lightsCode, /visible = intersecting \|\| \(ioTarget !== root && \(global\.scrollY \|\| 0\) <= 1\)/);
  assert.match(lightsCode, /boot:\s*function[\s\S]*if \(\(global\.scrollY \|\| 0\) <= 1\) visible = true;[\s\S]*if \(ready\) \{ drawAll\(\); if \(!running\) start\(\); \}/);
  assert.match(mountCode, /bootWatch = setTimeout\(\(\) => \{[\s\S]*home\.screen\?\.still\?\.\(true\)[\s\S]*\}, 600\)/);
});

// ------------------------------------------------------------------ 2. P0-8 Edge unlisted cursor budget & live-client paging exemption
test('P0-8 edge/cloudflare/live.js: unlisted cursor= route skips fallback.json and preserves full 22s origin budget', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-12-30T12:00:00Z') });
  const id = '1'.repeat(32), file = 'a'.repeat(64), rules = 'b'.repeat(64);
  const at = new Date(Date.now() - 30_000).toISOString();
  const reads = [];
  let originBudget = null;
  let originAbortedAt = null;
  const manifest = {
    v: 1, policy: 'policy-11', rules,
    generations: [{ id, at, published_at: at, routes: { ledger: file, 'tasks?cursor=50&scope=scheduled': file } }],
  };
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/visitor-content/index.json')) {
      reads.push('index');
      // Simulate slow OSS directory read (2.5s)
      await new Promise(resolve => setTimeout(resolve, 2500));
      return Response.json(manifest, { headers: { ETag: '"dir-v1"' } });
    }
    if (u.endsWith('/fallback.json')) {
      reads.push('metadata');
      return Response.json({ v: 1, seq: 1, metadata_only: true, at, publication: { policy: 'policy-11', rules, audience: 'c'.repeat(64) } });
    }
    if (u.endsWith(`/${file}.json.gz`)) {
      reads.push('body');
      return Response.json({ via: 'oss' });
    }
    if (u.startsWith('https://mcp.wly0829.cn/')) {
      reads.push('origin');
      originBudget = init.headers['X-Live-Origin-Budget-Ms'];
      return new Promise((resolve, reject) => {
        init.signal?.addEventListener('abort', () => { originAbortedAt = Date.now(); reject(new DOMException('aborted', 'AbortError')); });
      });
    }
    return new Response(null, { status: 404 });
  });

  // Unlisted cursor route: ledger?cursor=50
  const start = Date.now();
  const pending = onRequest({ request: new Request('https://live.wly0829.cn/computer-access/live/v1/ledger?cursor=50') });
  await new Promise(setImmediate);
  t.mock.timers.tick(2500);
  await new Promise(setImmediate);
  assert.deepEqual(reads, ['index', 'origin'], 'unlisted cursor= must not fetch fallback.json');
  assert.equal(originBudget, '22000', 'unlisted cursor= must give origin full 22000ms budget');
  // Still running at 21999ms after origin started; aborts at 22000ms
  t.mock.timers.tick(21999);
  assert.equal(originAbortedAt, null);
  t.mock.timers.tick(1);
  assert.equal(originAbortedAt - (start + 2500), 22000);
  // Finish shutdown checks
  for (let i = 0; i < 6; i++) { await new Promise(setImmediate); t.mock.timers.tick(5000); }
  await pending;

  // Listed cursor route: tasks?scope=scheduled&cursor=50 still serves from OSS
  reads.length = 0;
  const listedPending = onRequest({ request: new Request('https://live.wly0829.cn/computer-access/live/v1/tasks?scope=scheduled&cursor=50') });
  for (let i = 0; i < 6; i++) { await new Promise(setImmediate); t.mock.timers.tick(2500); }
  const listedRes = await listedPending;
  assert.equal(listedRes.status, 200);
  assert.deepEqual(await listedRes.json(), { via: 'oss' });
  assert.equal(reads.includes('origin'), false);
});

test('P0-8 live-client.js: manual/background fresh refresh exempts visitor in-flight paged requests (cursor=50)', async () => {
  const at = new Date().toISOString();
  const { live, env } = harness('ledger/', false, undefined, 'wly0829.cn');
  let cursorResolve;
  let headCalls = 0;
  env.fetch = async url => {
    const u = String(url);
    if (u.startsWith('/release-identity')) return Response.json({});
    if (u.includes('visitor-content/index.json')) return Response.json({ v: 1, direct_read: false, generations: [] });
    if (u.includes('cursor=50')) {
      return new Promise(resolve => { cursorResolve = resolve; });
    }
    headCalls++;
    return Response.json({ v: 1, seq: headCalls, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, history: [{ id: 'a' }], next: '50' } });
  };
  live.watch('ledger', null, {});
  await flush();
  const pagedPromise = live.get('ledger', { cursor: '50' }, undefined, true);
  await flush();
  assert.ok(cursorResolve, 'visitor cursor=50 request must be in flight');
  // Trigger a fresh refresh while visitor cursor=50 is in flight
  await live.refresh(false, 'manual');
  // Resolve cursor=50 AFTER manual refresh — must NOT be discarded with status=0
  cursorResolve(Response.json({ v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, history: [{ id: 'b' }], next: null } }));
  const result = await pagedPromise;
  assert.equal(result.meta.status, 200, 'visitor paged request must survive manual refresh');
  assert.equal(result.data.history[0].id, 'b');
});

test('P0-8 ledger/board.js: unlockTimer is 15000ms and re-click does not prematurely fail', () => {
  const boardCode = read('site-v2/live/ledger/board.js');
  assert.match(boardCode, /Math\.min\(Live\.readWait,\s*15000\)/);
  assert.doesNotMatch(boardCode, /Math\.min\(Live\.readWait,\s*8000\)/);
});

// ------------------------------------------------------------------ 3 & 4. P0-9 & P1-3 Polling cadence invariants
test('P0-9 & P1-3 live-client.js: 8 visitor OSS groups use true backend cadences (no 10s) and slow/scheduled routes relax cap to 300s', () => {
  const code = read('site-v2/live/_lib/live-client.js');
  assert.doesNotMatch(code, /return 2 \* TICK_SECONDS/, 'hardcoded 10s group polling override must be removed');

  function evalPoll(route, entry) {
    const snippet = sliceBetween(code, '  const ACTIVITY_POLL_SECONDS =', '  function pollDue(');
    const groupName = {
      '/live/items': 'items', '/live/chats': 'chats', '/live/agents': 'agents',
      '/live/automation': 'automation', '/live/automation/category': 'automation',
      '/live/backups': 'backups', '/live/projects': 'projects',
      '/live/security': 'security', '/live/project': 'blackbox',
      '': 'screen', '/live/smooth': 'smooth',
    }[route] || null;
    const screenGroup = route === '';
    const smoothKey = route === '/live/smooth' && 'computer/smooth';
    const mainGroup = { name: groupName, ready: Boolean(groupName && route !== '/live/automation') };
    const boardGroup = route === '/live/automation' ? { name: 'automation', keys: new Set(['automation?view=summary']) } : null;
    const boardRoute = e => Boolean(boardGroup && boardGroup.keys.has(e.path));
    const readingGroup = e => boardRoute(e) ? boardGroup : mainGroup;
    const env = {
      ACCESS: 'access',
      screenGroup, smoothKey, mainGroup, boardRoute, readingGroup,
      groupTag: '"visitor-group-',
      visitorHardware: e => e.path === 'computer/hardware' && Boolean(e._visitorHw),
    };
    const pollEvery = runInNewContext(snippet + '\npollEvery', env);
    return pollEvery(entry);
  }

  const gTag = '"visitor-group-abc-def"';
  // 8 OSS visitor groups
  assert.equal(evalPoll('/live/items', { path: 'items', etag: gTag }), 30);
  assert.equal(evalPoll('/live/chats', { path: 'chats', etag: gTag }), 30);
  assert.equal(evalPoll('/live/agents', { path: 'agents', etag: gTag }), 60);
  assert.equal(evalPoll('/live/automation', { path: 'automation?view=summary', etag: gTag }), 60);
  assert.equal(evalPoll('/live/automation/category', { path: 'automation', etag: gTag }), 60);
  assert.equal(evalPoll('/live/backups', { path: 'backups', etag: gTag }), 60);
  assert.equal(evalPoll('/live/projects', { path: 'projects?state=active', etag: gTag }), 60);
  assert.equal(evalPoll('/live/security', { path: 'computer/security', etag: gTag }), 60);
  assert.equal(evalPoll('/live/project', { path: 'projects/pcconfig', etag: gTag }), 60);

  // Unaffected fast/special paths
  assert.equal(evalPoll('', { path: 'screen', etag: gTag, data: { refresh_seconds: 30 } }), 30);
  assert.equal(evalPoll('/live/smooth', { path: 'computer/smooth', etag: gTag, refresh_seconds: 300, refresh_mode: 'scheduled' }), 300);
  assert.equal(evalPoll('/live/computer', { path: 'computer/hardware', _visitorHw: true }), 30);
  assert.equal(evalPoll('/live/computer', { path: 'computer/hardware', _visitorHw: false }), 5);
  assert.equal(evalPoll('/live/computer', { path: 'access' }), 5);

  // P1-3 slow/scheduled routes relaxed from 60s cap to 300s
  assert.equal(evalPoll('/live/traffic', { path: 'computer/traffic', data: { refresh_mode: 'scheduled', refresh_seconds: 3600 } }), 300);
  assert.equal(evalPoll('/live/security', { path: 'computer/security', refresh_mode: 'scheduled', refresh_seconds: 3600 }), 300);
  assert.equal(evalPoll('/live/computer', { path: 'computer/stability', data: { refresh_mode: 'scheduled', refresh_seconds: 600 } }), 300);
  assert.equal(evalPoll('/live/phone', { path: 'phone/charts', data: { refresh_mode: 'scheduled', refresh_seconds: 1800 } }), 300);
  assert.equal(evalPoll('/live/project', { path: 'projects/demo', data: { refresh_mode: 'async', refresh_seconds: 600 } }), 300);
  assert.equal(evalPoll('/live/environment', { path: 'environment', data: { refresh_mode: 'scheduled', refresh_seconds: 604800 } }), 300);
  // Normal async routes stay 60s/30s
  assert.equal(evalPoll('/live/computer', { path: 'computer', data: { refresh_mode: 'async', refresh_seconds: 30 } }), 30);
  assert.equal(evalPoll('/live/backups', { path: 'backups', data: { refresh_mode: 'async', refresh_seconds: 120 } }), 60);
});

// ------------------------------------------------------------------ 5. P1-2 Copy alignment invariants
test('P1-2 dynamic refresh cadence copy in automation, smooth, and pcconfig', () => {
  const autoCode = read('site-v2/live/automation/board.js');
  const autoFn = runInNewContext(
    sliceBetween(autoCode, '  function automationReading(d)', '  function callSummary(d)') + '\nautomationReading',
    {
      Live: { clock: () => '2026-12-30T12:00:00Z', automaticResult: () => ({ inline: '正常' }) },
      known: v => typeof v === 'number' && Number.isFinite(v),
      esc: s => String(s),
    }
  );
  assert.match(autoFn({ refresh_seconds: 120, at: '2026-12-30T11:59:00Z' }), /自动任务读数（每 2 分钟更新）/);
  assert.match(autoFn({ at: '2026-12-30T11:59:00Z' }), /自动任务读数（每 2–3 分钟更新）/);
  assert.doesNotMatch(autoFn({ refresh_seconds: 120, at: '2026-12-30T11:59:00Z' }), /每分钟更新/);

  const smoothCode = read('site-v2/live/smooth/page.js');
  assert.match(smoothCode, /viewerKind\(\) === 'owner' \? '帧率每 5 秒刷新' : '帧率按公开更新节奏同步'/);
  assert.match(smoothCode, /viewerKind\(\) === 'owner' \? '网页每 5 秒读取前台和帧率' : '网页按公开更新节奏同步前台和帧率'/);

  const pcCode = read('site-v2/live/project/pcconfig.js');
  assert.doesNotMatch(pcCode, /at\('remote',\s*'每分钟读'\)/);
  assert.match(pcCode, /约每 \$\{Math\.round\(s \/ 60\)\} 分钟读/);
});

// ------------------------------------------------------------------ 6. P1-B1 Static ticker on empty/degraded
test('P1-B1 live-tape.js: empty/degraded ticker renders single static notice without repeat or marquee', () => {
  const tapeCode = read('site-v2/live/_lib/live-tape.js');
  const tapeCss = read('site-v2/live/_lib/live-tape.css');
  const classes = new Set();
  const track = {
    innerHTML: '',
    style: { animation: '', setProperty(k, v) { this[k] = v; } },
    addEventListener() {},
    contains: () => false,
    querySelectorAll: () => [],
    get scrollWidth() { return 120; },
    get offsetWidth() { return 120; },
  };
  const bar = {
    dataset: { state: 'on' },
    clientWidth: 1000,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    setAttribute() {},
    querySelector: sel => sel === '.tp-ticker__track' ? track
      : sel === '.tp-ticker__window' ? { clientWidth: 900 }
      : { lastChild: { textContent: '' } },
  };
  const host = { innerHTML: '', firstChild: bar };
  const env = {
    window: {
      LiveUI: {
        esc: s => String(s ?? ''),
        waitWord: '加载中',
        waitText: s => s,
        waitLine: (_w, n) => `正在读${n}`,
        waitMissingHtml: () => '快讯这次没读到',
        offlineCardText: () => '这一块暂时没读到，正在重连',
        fieldHtml: s => String(s),
        fieldText: s => String(s),
      },
      Live: { clock: () => '2026-12-30T12:00:00Z', stamp: s => s },
    },
    location: { search: '', origin: 'https://wly0829.cn' },
    URL, URLSearchParams,
    document: { activeElement: null },
  };
  runInNewContext(tapeCode, env);
  const t = env.window.LiveTape.ticker(host);

  // Degraded/offline empty rows
  t.set([], { off: true, state: { offline: true } });
  assert.equal(classes.has('tp-ticker--static'), true);
  assert.equal(track.style.animation, 'none');
  assert.equal((track.innerHTML.match(/tp-ticker__item/g) || []).length, 1, 'degraded notice must appear exactly once');
  assert.equal((track.innerHTML.match(/这一块暂时没读到，正在重连/g) || []).length, 1);

  // Normal rows resume marquee
  t.set([{ at: '2026-12-30T11:55:00Z', actor: 'AI', text: '跑完一轮' }], { off: false, state: { data: {} } });
  assert.equal(classes.has('tp-ticker--static'), false);
  assert.equal(track.style.animation, '');
  assert.ok((track.innerHTML.match(/tp-ticker__item/g) || []).length >= 2);
  assert.match(tapeCss, /\.tp-ticker--static \.tp-ticker__track\s*\{[^}]*animation:\s*none/);
});

// ------------------------------------------------------------------ 7. P1-B2 Compact degraded pill & no residual brand collapse
test('P1-B2 live-ui.js & CSS: compact degraded pill copy and residual brand collapse overrides removed', () => {
  const uiCode = read('site-v2/live/_lib/live-ui.js');
  assert.match(uiCode, /`缓存 \$\{stamp\}\$\{previewLate \? '' : ' · 补新中'\}`/);
  assert.match(uiCode, /revoked \? '访客版更新中'/);
  assert.doesNotMatch(read('site-v2/live/backup/index.html'), /#topbar\[data-fit="zoom"\] \.brand/);
  assert.doesNotMatch(read('site-v2/live/_lib/live-project-look.css'), /@container\s*\(max-width:\s*248px\)/);
});

// ------------------------------------------------------------------ 8. P1-B3 No repeated title in live-viz & live-chart
test('P1-B3 live-viz.js & live-chart.js: missing/loading chip & chart values never repeat label', () => {
  const vizCode = read('site-v2/live/_lib/live-viz.js');
  const chartCode = read('site-v2/live/_lib/live-chart.js');
  assert.match(vizCode, /collectionText\('', \{ \.\.\.payload, \.\.\.c \}\)\), \{ name: c\.label \}/);
  assert.match(vizCode, /collectionText\('', f\), \{ name: f\.label \}/);
  assert.match(chartCode, /singleName && lineLabel === singleName \? '' : lineLabel/);
});

// ------------------------------------------------------------------ 9 & 10. P1-B4 & P1-B5 Chats tiles & adaptive pins grid
test('P1-B4 & P1-B5 chats/page.js & page.css: compact tile degradation and adaptive pin grid across all distributions', () => {
  const chatsJs = read('site-v2/live/chats/page.js');
  const chatsCss = read('site-v2/live/chats/page.css');
  const U = {
    esc: s => String(s ?? ''),
    html: (el, h) => { el.html = h; },
    fieldText: s => (typeof s === 'string' ? s : ''),
    collectionText: (_l, _m, v) => String(v),
    offline: () => false,
    offlineCardText: () => '这一块暂时没读到，正在重连',
    waitWord: '加载中', againWord: '正在重试',
    date: () => '12-30', time: () => '11:30',
    waitCell: () => '<span class="wait"></span>',
    waitMissingHtml: () => '这项读数这次没读到',
  };
  runInNewContext(src('chats/draw10'), { window: { LiveUI: U }, U, Intl, Date });

  const nodes = {};
  const $ = id => nodes[id] ??= { html: '', hidden: false, dataset: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; } } };
  const portion = (a, b) => sliceBetween(chatsJs, a, b);
  const env = {
    window: { LiveUI: U, LiveBoard: { icon: () => '<svg/>' } },
    U, $, esc: U.esc, viewer: 'public', quotaPick: null,
    refreshReason: () => false, bySortAt: rows => rows,
    ARCHIVED_DAYS: 7, archivedName: '做完了 · 已归档', JUMP: { working: '#w', waiting: '#wa', stopped: '#s', archived: '#a' },
    listWithdrawal: '', activeListState: null,
    fullBoard: null, baseBoard: null, fullBoardStatus: null, pinData: null,
    homeChats: null, homeFullKind: null, homeSources: null,
    who: () => 'GPT-5', chatTitle: c => ({ title: `<a>${c.title}</a>` }),
    statusPill: (_c, l) => `<span class="chat-status">${l}</span>`,
    statusReason: () => '', sortVerb: () => '更新', ownerWords: s => s,
    rowState: () => '停下了', boardOf: () => ({}),
    document: { addEventListener() {} },
  };
  const { dayClock, listedOf, totalOf, peopleIn, statusKind } = U.chatFields;
  Object.assign(env, { dayClock, listedOf, totalOf, peopleIn, statusKind });
  runInNewContext(
    portion('const loadingPhase =', 'const listGap =') +
    portion('const { hasChatColumn } =', 'function boardHeading(') +
    portion('const SOFT =', 'function clearPins('),
    env
  );

  // P1-B4: Degraded / withdrawn / loading tiles use short words, never repeat column names
  env.listWithdrawal = '已撤回';
  const withdrawnTiles = env.countTiles({ columns: {} }, null);
  assert.doesNotMatch(withdrawnTiles, /停下没归档的场数没读到|在干场数没读到|等本人的场数没读到/);
  assert.equal((withdrawnTiles.match(/>没读到<\/b>/g) || []).length, 4);

  env.listWithdrawal = '';
  env.activeListState = { phase: 'wait' };
  const loadingTiles = env.countTiles({ columns: {} }, null);
  assert.equal((loadingTiles.match(/>读取中<\/b>/g) || []).length, 4);

  // P1-B5: Test 0/0/0, 0/0/12, 0/1/12, 1/12/1, 1/1/1, 0/2/3
  const mkPins = (counts) => {
    const pinned = [];
    for (const [soft, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) pinned.push({ id: `${soft}-${i}`, software: soft, pinned: true, title: `${soft} #${i}`, at: '2026-12-30T11:00:00Z' });
    }
    return {
      pinned,
      pin_readings: { claude: { q: 'ok', at: '2026-12-30T11:30:00Z' }, codex: { q: 'ok', at: '2026-12-30T11:30:00Z' }, antigravity: { q: 'ok', at: '2026-12-30T11:30:00Z' } },
    };
  };

  // 0 / 1 / 12: Claude in .chat-pins__empty, Codex & Antigravity both wide (no empty side column!)
  env.drawPins(mkPins({ claude: 0, codex: 1, antigravity: 12 }));
  let g = $('chat-pins-grid');
  assert.equal(g.dataset.cols, '1');
  assert.match(g.html, /class="chat-pins__empty"[\s\S]*data-pin-source="claude"/);
  assert.equal((g.html.match(/chat-pins__group--wide/g) || []).length, 2);

  // 0 / 0 / 12: Claude + Codex in .chat-pins__empty, Antigravity wide
  env.drawPins(mkPins({ claude: 0, codex: 0, antigravity: 12 }));
  assert.equal(g.dataset.cols, '1');
  assert.equal((g.html.match(/chat-pins__empty-item/g) || []).length, 2);
  assert.equal((g.html.match(/chat-pins__group--wide/g) || []).length, 1);

  // 1 / 12 / 1: Claude & Antigravity paired side-by-side (2 cols), Codex wide below
  env.drawPins(mkPins({ claude: 1, codex: 12, antigravity: 1 }));
  assert.equal(g.dataset.cols, '2');
  assert.doesNotMatch(g.html, /chat-pins__empty/);
  assert.equal((g.html.match(/chat-pins__group--wide/g) || []).length, 1);
  assert.ok(g.html.indexOf('data-pin-source="antigravity"') < g.html.indexOf('data-pin-source="codex"'),
    'narrow providers must pair before wide provider to prevent sparse row hole');

  // 1 / 1 / 1: classic 3 columns, zero wide, zero empty
  env.drawPins(mkPins({ claude: 1, codex: 1, antigravity: 1 }));
  assert.equal(g.dataset.cols, '3');
  assert.doesNotMatch(g.html, /chat-pins__group--wide|chat-pins__empty/);

  // 0 / 2 / 3: Claude in empty strip, Codex & Antigravity fill 2 equal columns
  env.drawPins(mkPins({ claude: 0, codex: 2, antigravity: 3 }));
  assert.equal(g.dataset.cols, '2');
  assert.equal((g.html.match(/chat-pins__empty-item/g) || []).length, 1);
  assert.doesNotMatch(g.html, /chat-pins__group--wide/);

  // 0 / 0 / 0: all 3 in single compact empty strip
  env.drawPins(mkPins({ claude: 0, codex: 0, antigravity: 0 }));
  assert.equal((g.html.match(/chat-pins__empty-item/g) || []).length, 3);
  assert.doesNotMatch(g.html, /chat-pins__group\b/);

  // CSS split & responsive media query
  assert.doesNotMatch(chatsCss, /\.chat-pins__grid,\s*\.chat-quota/);
  assert.match(chatsCss, /@media\s*\(max-width:\s*960px\)/);
});

// ------------------------------------------------------------------ 11. P1-B6 backupTimer zero-leak & owner 200 streaming safety
test('P1-B6 live-client.js: owner direct 200 stream cancels backupTimer and 429 never leaks 5s backupTimer', async () => {
  const host = 'wly0829.cn';
  const at = new Date().toISOString();

  // Case A: Owner direct 200 streaming -> backupTimer cleared immediately on 200 headers
  {
    const { live, env } = harness('backups/', true, undefined, host);
    const activeTimers = new Map();
    let timerId = 1, readFallback = 0;
    env.setTimeout = (fn, ms) => { const id = timerId++; activeTimers.set(id, { fn, ms }); return id; };
    env.clearTimeout = id => activeTimers.delete(id);
    let releaseBody;
    env.fetch = async url => {
      const u = String(url);
      if (u.startsWith('/release-identity')) return Response.json({});
      if (u.includes('.oss.')) { readFallback++; return new Response(null, { status: 404 }); }
      const stream = new ReadableStream({
        start(ctrl) {
          releaseBody = () => {
            ctrl.enqueue(new TextEncoder().encode(JSON.stringify({ v: 1, seq: 1, at, viewer: { kind: 'owner', device: 'ok' }, link: { state: 'online' }, data: { at, sets: [] } })));
            ctrl.close();
          };
        },
      });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    live.watch('backups', null, {});
    await flush(); await flush();
    // All 5000ms timers for backupTimer must have been cleared once 200 headers arrived
    for (const { fn, ms } of [...activeTimers.values()]) if (ms === 5000) fn();
    await flush();
    assert.equal(readFallback, 0, 'owner direct 200 stream must NOT trigger public fallback');
    releaseBody?.();
    await flush();
  }

  // Case B: Visitor 429 -> backupTimer is unconditionally cleared in finally (no leaked 5000ms timer)
  {
    const { live, env } = harness('backups/', false, undefined, host);
    const activeTimers = new Map();
    let timerId = 1;
    env.setTimeout = (fn, ms) => { const id = timerId++; activeTimers.set(id, { fn, ms }); return id; };
    env.clearTimeout = id => activeTimers.delete(id);
    env.fetch = async url => {
      const u = String(url);
      if (u.startsWith('/release-identity')) return Response.json({});
      if (u.includes('visitor-content/index.json')) return Response.json({ v: 1, direct_read: false, generations: [] });
      if (u.includes('fallback.json')) return new Response(null, { status: 503 });
      return new Response('<html>429</html>', { status: 429, headers: { 'Content-Type': 'text/html' } });
    };
    live.watch('backups', null, {});
    await flush(); await flush();
    const leaked5s = [...activeTimers.values()].filter(t => t.ms === 5000);
    assert.equal(leaked5s.length, 0, '429 must not leave a leaked 5000ms backupTimer');
  }
});

// ------------------------------------------------------------------ 12. P1-B7 Backups summary chevron never orphans
test('P1-B7 live-page.css: #backup-summary .backup-info summary pins chevron in reserved right gutter', () => {
  const css = read('site-v2/live/_lib/live-page.css');
  assert.match(css, /#backup-summary \.backup-info > summary\s*\{[^}]*position:\s*relative[^}]*padding-right:\s*14px/);
  assert.match(css, /#backup-summary \.backup-info > summary::after\s*\{[^}]*position:\s*absolute[^}]*right:\s*0[^}]*top:\s*0/);
});
