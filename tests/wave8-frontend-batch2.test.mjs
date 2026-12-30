import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import { harness, src } from './live-client-harness.mjs';

const ROOT = new URL('..', import.meta.url);
const read = rel => readFileSync(new URL(rel, ROOT), 'utf8');
const isDirectory = s => s.endsWith('/visitor-content/index.json');
const isMeta = s => s.endsWith('/live/v1/fallback.json');

test('Batch2-1: fallbackFile.last=missing exits fog on /live/, /live/computer/, and /live/tasks/?project=', async () => {
  // 1a. /live/ with origin 503 + directory 404 + all groups 404 => fallbackLoading() settles to false, emptyHome=true
  {
    const { live, env } = harness('', false, src('_lib/live-client'), 'wly0829.cn');
    let latest;
    env.fetch = async url => {
      if (String(url).includes('/live/v1/visitor-content/') || String(url).endsWith('/live/v1/fallback.json')) return new Response(null, { status: 404 });
      return Response.json({ host_off_basis: 'windows_poweroff', host_off_at: '2026-12-30T01:00:00Z' }, {
        status: 503, headers: { 'X-Live-Connection': 'host-off', 'X-Live-Offline-Since': '2026-12-30T01:00:00Z' }
      });
    };
    live.watch('home', null, { link: s => { latest = s; } });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(live.offline(), true);
    assert.equal(live.offlineLoading(), false, 'offlineLoading must be false after readLast completes');
    assert.equal(live.fallbackLoading(), false, 'fallbackLoading must be false once homeGroupReadings settle with 404');
    assert.equal(latest.conn.emptyHome, true, 'compactHome must be true so /live/ exits fog');
    assert.doesNotMatch(latest.conn.say, /公开备用/, 'missing fallback must not claim 公开备用');
  }

  // 1b. /live/computer/ with origin 503 + directory 404 => fallbackLoading() is false immediately
  {
    const { live, env } = harness('computer/', false, src('_lib/live-client'), 'wly0829.cn');
    let latest;
    env.fetch = async url => {
      if (String(url).includes('/live/v1/visitor-content/') || String(url).endsWith('/live/v1/fallback.json')) return new Response(null, { status: 404 });
      return Response.json({ host_off_basis: 'windows_poweroff', host_off_at: '2026-12-30T01:00:00Z' }, { status: 503 });
    };
    live.watch('computer', null, { link: s => { latest = s; } });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(live.offline(), true);
    assert.equal(live.fallbackLoading(), false, '/live/computer/ must exit fallbackLoading on last=missing');
    assert.equal(latest.phase, 'gone');
  }

  // 1c. computer/page.js uses offlineWait() instead of unconditional offline() for fog flags
  const computerJs = read('site-v2/live/computer/page.js');
  assert.match(computerJs, /const offlineWait = \(\) => offline\(\) && !!\(window\.Live\?\.offlineLoading\?\.\(\) \|\| window\.Live\?\.fallbackLoading\?\.\(\)\);/);
  assert.match(computerJs, /heroRead\.set\(state\.offline && offlineWait\(\) \? \{ phase: 'wait' \} : state\);/);
  assert.doesNotMatch(computerJs, /heroRead\.set\(state\.offline \? \{ phase: 'wait' \} : state\);/);

  // 1d. tasks/page.js loadingBelowBanner does not stay true for offline phase=gone (?project= / ?q= / zero-cache)
  const tasksJs = read('site-v2/live/tasks/page.js');
  const match = /const loadingBelowBanner = ([^;]+);/.exec(tasksJs);
  assert.ok(match, 'loadingBelowBanner definition must exist');
  const loadingBelowBanner = vm.runInNewContext(`(${match[1]})`, {
    window: { Live: { offlineLoading: () => false } }
  });
  assert.equal(loadingBelowBanner({ data: null, offline: true, phase: 'gone', meta: {} }), false);
  assert.equal(loadingBelowBanner({ data: null, offline: true, phase: 'wait', meta: {} }), true);
  assert.equal(loadingBelowBanner({ data: null, offline: false, phase: 'none', meta: { sectionUnavailable: true, sectionLoading: false } }), false);
  assert.equal(loadingBelowBanner({ data: null, offline: false, phase: 'wait', meta: { sectionUnavailable: true, sectionLoading: true } }), true);
});

test('Batch2-2: no-home-pack offline home keeps projects (with extra keys), agents, phone, and works under ?item=', async () => {
  const at = new Date(Date.now() - 3_900_000).toISOString();
  const policy = 'policy-11', rules = 'a'.repeat(64), audience = 'b'.repeat(64), generation = 'c'.repeat(32);
  const phoneFile = '1'.repeat(64);

  // 2a. Directory without home, WITH phone + groups/v1/projects (including frozen & changes) + groups/v1/agents, UNDER ?item=focus-1
  const { live, env } = harness('?item=focus-1', false, src('_lib/live-client'), 'wly0829.cn');
  let latest;
  env.fetch = async url => {
    const s = String(url);
    if (isDirectory(s)) {
      return Response.json({
        v: 1, policy, rules, direct_read: false, offline_generation: generation,
        generations: [{ id: generation, at, routes: { phone: phoneFile } }]
      }, { headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
    }
    if (isMeta(s)) {
      return Response.json({ v: 1, seq: 2, metadata_only: true, at, publication: { policy, rules, audience } });
    }
    if (s.includes(`/generations/${generation}/${phoneFile}.json.gz`)) {
      return Response.json({
        v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' },
        data: { at, state: 'online', metrics: [{ id: 'screen_on', value: 1800, at }] }
      });
    }
    const gm = /groups\/v1\/(\w+)([.-])/.exec(s);
    if (gm) {
      const [, group, part] = gm;
      const head = { v: 1, state: 'ready', group, generation, rules, offline_generation: generation };
      if (part === '.') return Response.json(head, { headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
      if (group === 'projects') {
        return Response.json({
          ...head, prepared_at: at,
          routes: {
            'projects?state=active': { v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, total: 1, items: [{ id: 'p1', name: 'P1' }], next: null } },
            'projects?state=frozen': { v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, total: 0, items: [], next: null } },
            'projects/changes': { v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, items: [] } },
          }
        });
      }
      if (group === 'agents') {
        return Response.json({
          ...head, prepared_at: at,
          routes: {
            agents: {
              v: 1, seq: 1, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' },
              data: {
                schema: 'pcconfig.live-agents.v1', at,
                work_stats: { today: { date: '2026-12-30', total: { messages: 5 } } },
                health: { providers: [{ id: 'claude', status: 'ok', issues: [] }] }
              }
            }
          }
        });
      }
      return new Response(null, { status: 404 });
    }
    return Response.json({ host_off_basis: 'windows_poweroff', host_off_at: at }, { status: 503 });
  };
  live.watch('home', null, { link: s => { latest = s; } });
  await new Promise(r => setTimeout(r, 40));

  assert.equal(latest.conn.homePartial, true, '?item= must still produce homePartial cards');
  assert.ok(latest.conn.homeCards['projects?state=active'], 'projects group with extra keys (frozen/changes) must pass completeDetail on /live/');
  assert.ok(latest.conn.homeCards.agents, 'agents group must load in homeGroupReadings');
  assert.ok(latest.conn.homeCards.phone, 'phone must be fetched from visitor-content when home is absent');
  assert.equal(live.fallbackLoading(), false);

  // 2b. l1.js backupPaths + backupAgents adapter
  const l1Js = read('site-v2/live/l1.js');
  assert.match(l1Js, /phone:\s*'phone',\s*agents:\s*'agents'/);
  const adapterMatch = /function backupAgents\(data\)\s*\{[\s\S]*?\n  \}/.exec(l1Js);
  assert.ok(adapterMatch, 'backupAgents adapter must exist in l1.js');
  const backupAgents = vm.runInNewContext(`(${adapterMatch[0]})`);
  const adapted = backupAgents({
    schema: 'pcconfig.live-agents.v1',
    work_stats: { today: { date: '2026-12-30', total: { messages: 7 } } },
    health: { providers: [{ id: 'codex', status: 'ok' }] }
  });
  assert.equal(adapted.today.total.messages, 7);
  assert.equal(adapted.providers.length, 1);
  assert.equal(adapted.providers[0].id, 'codex');
});

test('Batch2-3: confirmed host-off breaks bounded retry immediately and shows 电脑已关机，开机后可看。', async () => {
  const at = '2026-12-30T01:00:00Z';
  const { live, env } = harness('item/?id=item-42', false, src('_lib/live-client'), 'wly0829.cn');
  let fetchCount = 0, retryCalls = [], latest;
  env.fetch = async () => {
    fetchCount++;
    return Response.json(
      { host_off_basis: 'windows_poweroff', host_off_at: at },
      { status: 503, headers: { 'X-Live-Connection': 'host-off', 'X-Live-Offline-Since': at } }
    );
  };
  live.watch('items/item-42', null, {
    retrying(waiting, exhausted) { retryCalls.push({ waiting, exhausted }); },
    link(s) { latest = s; }
  });
  await new Promise(r => setTimeout(r, 30));

  assert.equal(fetchCount, 1, 'bounded retry must break immediately on host-off without 120s retry loop');
  assert.equal(retryCalls.some(c => c.waiting), false, 'retrying(true) must not fire on confirmed host-off');
  assert.equal(live.hostOff(), true);
  assert.equal(latest.hostOff, true);
  assert.equal(latest.phase, 'gone');
  assert.equal(latest.say, '电脑已关机，开机后可看。');
  assert.equal(live.offlineCardText(), '电脑已关机，开机后可看。');
  assert.equal(live.offlineCardText('这块没存下来，连上后补上。'), '电脑已关机，开机后可看。');
  assert.equal(live.offlineCardText('—'), '—', 'explicit non-reconnect placeholders stay intact');

  // Verify live-tape.js placeholder shows host-off copy when hostOff=true, keeps reconnect copy otherwise
  const tapeSrc = read('site-v2/live/_lib/live-tape.js');
  const start = tapeSrc.indexOf('const placeholder =');
  const end = tapeSrc.indexOf('function paint(');
  const placeholder = vm.runInNewContext(tapeSrc.slice(start, end) + '; placeholder', {
    esc: s => String(s),
    terminalNote: () => '',
    U: {
      waitLine: () => 'wait',
      againWord: '重试',
      waitWord: '加载中',
      waitMissingHtml: (_at, label) => label,
    },
  });
  assert.match(placeholder({ offline: true, hostOff: true }, '这一轮'), /电脑已关机，开机后可看。/);
  assert.doesNotMatch(placeholder({ offline: true, hostOff: true }, '这一轮'), /正在重连/);
  assert.match(placeholder({ offline: true, hostOff: false }, '这一轮'), /这一轮暂时没读到，正在重连/);

  // Verify live-ui.js show('gone') respects hostOff
  const uiSrc = read('site-v2/live/_lib/live-ui.js');
  assert.match(uiSrc, /else if \(state\?\.hostOff \|\| window\.Live\?\.hostOff\?\.\(\)\) say = '电脑已关机，开机后可看。';/);
  assert.match(read('site-v2/live/issue/page.js'), /s\.hostOff \? '电脑已关机，开机后可看。'/);
  assert.match(read('site-v2/live/chat/page.js'), /state\.hostOff \? '电脑已关机，开机后可看。'/);
  assert.match(read('site-v2/live/ledger/board.js'), /window\.Live\?\.hostOff\?\.\(\) \? '电脑已关机，开机后可看。'/);
  for (const rel of ['site-v2/live/automation/work.js', 'site-v2/live/automation/board.js', 'site-v2/live/automation/category/page.js', 'site-v2/live/automation/page.js']) {
    assert.doesNotMatch(read(rel), /'这块暂时没读到，正在重连。'/, `${rel} must use U.offlineCardText() instead of hardcoded reconnect copy`);
  }
});

test('Batch2-4: items topbar offline, power smooth key, automation boardGroup offline >30m, responsiveness hostOff pause', async () => {
  // 4a. items/page.js updates topbar even when offline + publicationRevoked
  const itemsJs = read('site-v2/live/items/page.js');
  assert.match(itemsJs, /if \(resource === 'home' && \(s\.offline \|\| !s\.meta\.publicationRevoked\)\)/);
  assert.match(itemsJs, /const note = \(!header\?\.offline && U\.publicationNote\(/);

  // 4b. power/page.js watches computer/smooth with null query matching OSS key
  const powerJs = read('site-v2/live/power/page.js');
  assert.match(powerJs, /window\.Live\.watch\('computer\/smooth',\s*null,\s*\{/);
  assert.doesNotMatch(powerJs, /window\.Live\.watch\('computer\/smooth',\s*\{\s*range:\s*'24h'\s*\}/);

  // 4c. /live/automation/ offline >30m reuses boardGroup even when index.json is 404
  {
    const at = new Date(Date.now() - 3_900_000).toISOString();
    const generation = 'e'.repeat(32), rules = 'f'.repeat(64);
    const { live, env } = harness('automation/', false, src('_lib/live-client'), 'wly0829.cn');
    const seen = {};
    env.fetch = async url => {
      const s = String(url);
      if (isDirectory(s)) return new Response(null, { status: 404 });
      if (s.includes('/groups/v1/automation.state.json')) {
        return Response.json({
          v: 1, state: 'host_off', host_off_basis: 'windows_poweroff', host_off_at: at,
          group: 'automation', generation, offline_generation: generation, rules
        }, { headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
      }
      if (s.includes(`/groups/v1/automation-${generation}.json`)) {
        const mk = data => ({ v: 1, seq: 9, at, viewer: { kind: 'public', device: 'none' }, link: { state: 'online' }, data: { at, q: 'ok', ...data } });
        return Response.json({
          v: 1, state: 'ready', group: 'automation', generation, rules, prepared_at: at,
          routes: { automation: mk({ categories: [{ id: 'c1' }] }) },
          board: {
            'automation?view=summary': mk({ categories: [{ id: 'c1' }] }),
            'automation/runs?scope=board&status=running': mk({ items: [], total: 0, next: null }),
            'automation/runs?scope=board&status=finished': mk({ items: [{ id: 'r1' }], total: 1, next: null }),
          }
        });
      }
      return Response.json({ host_off_basis: 'windows_poweroff', host_off_at: at }, { status: 503 });
    };
    live.watch('automation', { view: 'summary' }, { link: st => { seen.summary = st; } });
    live.watch('automation/runs', { scope: 'board', status: 'running' }, { link: st => { seen.running = st; } });
    live.watch('automation/runs', { scope: 'board', status: 'finished' }, { link: st => { seen.finished = st; } });
    await new Promise(r => setTimeout(r, 40));

    assert.equal(seen.summary?.meta?.source, 'fallback', 'summary must come from boardGroup offline backup');
    assert.equal(seen.summary?.data?.categories?.[0]?.id, 'c1');
    assert.equal(seen.finished?.meta?.source, 'fallback', 'finished runs must come from boardGroup offline backup');
    assert.equal(seen.finished?.data?.items?.[0]?.id, 'r1');
  }

  // 4d. computer/responsiveness.js pauses polling on hostOff and resumes on recovery
  {
    const respJs = read('site-v2/live/computer/responsiveness.js');
    let computerLinkCb, getCalls = 0, scheduledTimers = 0, isHostOff = false, hostHtml = '';
    const timers = new Map(); let nextTimerId = 1;
    const ctx = {
      window: {
        Live: {
          hostOff: () => isHostOff,
          async get() {
            getCalls++;
            return { data: null, meta: { status: 503, viewer: { kind: 'public' } }, now: null, offline: true, hostOff: isHostOff, publicPaused: false };
          },
          watch(_res, _q, cbs) { computerLinkCb = cbs.link; }
        },
        LiveUI: {
          esc: s => String(s),
          time: s => String(s),
          cutoffStamp: s => String(s),
          waitCell: () => 'wait',
          waitWord: '加载中',
          againWord: '稍后再试',
          waitMissingHtml: (_n, msg) => msg,
          offline: () => isHostOff,
          html(_el, h) { hostHtml = h; },
          near(_el, fn) { fn(); }
        }
      },
      document: { hidden: false, addEventListener() {}, documentElement: { classList: { contains: () => false } } },
      performance: { now: () => 1000 },
      Date,
      setTimeout(fn, ms) { const id = nextTimerId++; scheduledTimers++; timers.set(id, { fn, ms }); return id; },
      clearTimeout(id) { timers.delete(id); },
    };
    vm.runInNewContext(respJs, ctx);
    const host = { hidden: false, querySelector: () => null };
    ctx.window.ComputerResponsiveness.mount(host);
    await new Promise(r => setTimeout(r, 15));
    assert.equal(getCalls, 1);
    const timersBeforeOff = timers.size;
    assert.ok(timersBeforeOff >= 1, 'normal failure schedules retry timer');

    // Now computer reports confirmed hostOff
    isHostOff = true;
    computerLinkCb({ offline: true, hostOff: true, meta: { status: 503, viewer: { kind: 'public' } } });
    assert.equal(timers.size, 0, 'hostOff must clear pending retry timer');
    assert.match(hostHtml, /电脑已关机，开机后可看。/);

    // Subsequent poll triggers while hostOff must not call Live.get
    const callsAtOff = getCalls;
    computerLinkCb({ offline: true, hostOff: true, meta: { status: 503, viewer: { kind: 'public' } } });
    assert.equal(getCalls, callsAtOff);

    // When host comes back online, polling resumes immediately
    isHostOff = false;
    computerLinkCb({ offline: false, hostOff: false, meta: { status: 200, source: 'net', viewer: { kind: 'public' } }, now: new Date().toISOString() });
    await new Promise(r => setTimeout(r, 15));
    assert.equal(getCalls, callsAtOff + 1, 'recovery from hostOff must resume responsiveness polling');
  }
});

test('Batch2-5: owner sub-card drops stale previous on failure, and restart/clock-rollback 200 is not dropped as older', async () => {
  // 5a. Sub-card with e.previous clears e.previous on failure instead of staying pinned to 24h cache
  {
    const instrumented = src('_lib/live-client').replace('window.Live = {', `window.Live = {
      __testEntry(path) { return [...entries.values()].find(e => e.path === path); },
      __seedSubPrevious(e, row) { previousViewer = { kind: 'owner', device: 'ok' }; e.previous = row; },
      __emit(e) { return emit(e); },`);
    const { live, env } = harness('', true, instrumented, 'wly0829.cn');
    env.fetch = async () => new Response(null, { status: 503 });
    let lastMeta;
    live.watch('tasks', { scope: 'scheduled' }, { link: s => { lastMeta = s.meta; } });
    const e = live.__testEntry('tasks?scope=scheduled');
    const recentAt = new Date(Date.now() - 3600_000).toISOString();
    live.__seedSubPrevious(e, { path: 'tasks?scope=scheduled', at: recentAt, data: { items: [{ id: 'old' }] } });
    // Before failure: shows previous
    let st = live.__emit(e);
    assert.equal(st.meta.source, 'previous');
    // Sub-card fails (status 503 / failure): must drop its own previous, not stay pinned to old cache
    e.status = 503;
    e.failure = { tries: 1 };
    st = live.__emit(e);
    assert.equal(e.previous, undefined, 'failed sub-card must drop e.previous');
    assert.notEqual(st.meta.source, 'previous');
    assert.notEqual(lastMeta.source, 'previous');

    // Also >24h expired sub-card previous (with expires from keepReading) is dropped on emit
    const staleAt = new Date(Date.now() - 25 * 3600_000).toISOString();
    e.status = 0; e.failure = null;
    live.__seedSubPrevious(e, { path: 'tasks?scope=scheduled', at: staleAt, expires: Date.now() - 3600_000, data: { items: [{ id: 'stale' }] } });
    st = live.__emit(e);
    assert.equal(e.previous, undefined, '>24h expired sub-card previous must be dropped');
    assert.notEqual(st.meta.source, 'previous');
  }

  // 5b. Owner direct origin 200 after backend restart (seq reset without ETag) AND clock rollback (earlier at) must be accepted
  {
    const { live, env } = harness('computer/', true, src('_lib/live-client'), 'wly0829.cn');
    const t1 = '2026-12-30T10:00:00.000Z';
    const t2 = '2026-12-30T09:58:00.000Z'; // clock rolled back 2 minutes AND seq reset from 50 -> 1, no ETag
    let step = 0, latest;
    env.fetch = async () => {
      step++;
      if (step === 1) {
        return Response.json({
          v: 1, seq: 50, rev: '50', at: t1, now: t1,
          viewer: { kind: 'owner', device: 'ok' },
          link: { state: 'online', basis: 'response' },
          data: { at: t1, label: 'before-restart' }
        });
      }
      return Response.json({
        v: 1, seq: 1, rev: '1', at: t2, now: t2,
        viewer: { kind: 'owner', device: 'ok' },
        link: { state: 'online', basis: 'response' },
        data: { at: t2, label: 'after-restart-and-clock-rollback' }
      });
    };
    live.watch('computer', null, { link: s => { latest = s; } });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(latest.data?.label, 'before-restart');
    await live.refreshPath('computer', true);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(latest.data?.label, 'after-restart-and-clock-rollback', 'valid direct owner 200 after restart/clock-rollback must not be dropped as older');
  }
});

test('Batch2-6: /rules/antigravity-adapter/ redirect, live-view-switch bfcache pageshow, and 常见情形.json E742', () => {
  // 6a. build-site.py includes all /rules/ preferred topic routes (including antigravity-adapter)
  const buildPy = read('scripts/build-site.py');
  assert.match(buildPy, /routes\.update\(r for r in preferred if r\.startswith\('\/rules\/'\)\)/);
  // If dist/ is already built, verify the redirect HTML exists and targets topic-antigravity-adapter.html
  const redirectHtml = new URL('dist/rules/antigravity-adapter/index.html', ROOT);
  if (existsSync(redirectHtml)) {
    const html = readFileSync(redirectHtml, 'utf8');
    assert.match(html, /\/rules\/topic-antigravity-adapter\.html/);
  }

  // 6b. live-view-switch.js bfcache pageshow on /rules/ resyncs publicView and clears stuck nextView
  const storage = new Map([['wly-live-view', 'owner']]);
  const local = new Map([['wly-cockpit-device', 'A'.repeat(43)]]);
  const listeners = new Map();
  let buttonEl, reloads = 0, retryCalls = 0;
  const bar = {
    dataset: {},
    querySelector: sel => sel === '.topbar__group--right' ? { prepend(el) { buttonEl = el; el.isConnected = true; } } : null
  };
  const makeEl = tag => ({
    tagName: tag, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, removeAttribute() {},
    set innerHTML(_) { this.lastChild = { textContent: '' }; }
  });
  const env = {
    location: new URL('https://wly0829.cn/rules/'),
    document: {
      readyState: 'complete',
      getElementById: id => id === 'topbar' ? bar : null,
      createElement: makeEl,
      head: { append() {} }
    },
    sessionStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    localStorage: { getItem: k => local.get(k) ?? null },
    MutationObserver: class { observe() {} disconnect() {} },
    Event: class { constructor(t) { this.type = t; } },
    dispatchEvent() {},
    requestAnimationFrame: fn => fn(),
    setTimeout: () => 1,
    clearTimeout() {},
    addEventListener(type, fn) { listeners.set(type, fn); },
    performance: { getEntriesByType: () => [{ type: 'navigate' }] },
    history: { state: null },
    navigator: { onLine: true },
  };
  env.location.reload = () => { reloads++; };
  env.window = env;
  vm.runInNewContext(src('_lib/live-view-switch'), env);
  env.LiveView.owner({ kind: 'owner', device: 'ok' });
  env.LiveView.shown('owner', true, false);
  env.LiveView.retryOwner = () => { retryCalls++; };

  // Simulate clicking switch to public (sets nextView='public'), then returning via bfcache after another tab set public
  buttonEl.onclick();
  assert.equal(storage.get('wly-live-view'), 'public');
  const pageshow = listeners.get('pageshow');
  assert.equal(typeof pageshow, 'function', 'live-view-switch must listen to pageshow');
  pageshow({ persisted: true });
  assert.equal(env.LiveView.isPublic(), true, 'pageshow must resync publicView from sessionStorage');
  assert.equal(buttonEl.lastChild.textContent, '公开版');

  // First click after bfcache return must immediately switch back to owner via retryOwner (not swallowed by stale nextView!)
  buttonEl.onclick();
  assert.equal(storage.get('wly-live-view'), 'owner');
  assert.equal(retryCalls, 1, 'first click after bfcache on /rules/ must invoke retryOwner immediately');
  assert.equal(reloads, 0);

  // 6c. 常见情形.json all 12 entries synced to E742
  const casesDoc = JSON.parse(read('site-v2/first-layer/rules-page/常见情形.json'));
  const cases = casesDoc['情形'];
  assert.equal(cases.length, 12);
  assert.ok(cases.every(c => c['核过的版号'] === 'E742'), 'all 12 常见情形 entries must be marked E742');
});
