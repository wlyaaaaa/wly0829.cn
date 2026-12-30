import test from 'node:test';
import assert from 'node:assert/strict';
import edge from './cloudflare-edge-loader.mjs';
import { harness } from './live-client-harness.mjs';

const host = 'wly0829.cn', base = 'https://live.wly0829.cn/computer-access/live/v1/';
const call = (path, headers) => edge({ request: new Request(base + path, { headers }) });
const iso = ms => new Date(ms).toISOString();
const publication = { policy: 'policy-11', rules: 'a'.repeat(64), audience: 'b'.repeat(64) };
const snapshot = () => Response.json({ v: 1, seq: 1, metadata_only: true, at: iso(Date.now()), publication });
const viewer = { kind: 'public', device: 'none' };
const ok = () => Response.json({ v: 1, viewer, data: {}, at: iso(Date.now()), seq: 1, rev: '1' });

test('智能体来源 503 原样通过边缘，网页仍在线，其他 503 仍判服务故障', async t => {
  let body;
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('fallback.json') ? snapshot() : Response.json(body, { status: 503 }));
  for (const [path, error] of [['agents/startup', 'agents_startup_unavailable'], ['agents', 'agent_hooks_source_unavailable']]) {
    body = { error, text: '来源暂不可用', data: null };
    const response = await call(path, path === 'agents' ? { 'X-Cockpit-Device': 'x'.repeat(43) } : {});
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('X-Live-Connection'), null);
    assert.deepEqual(await response.clone().json(), body);
    const { live, env } = harness('agents/opening/', path === 'agents', undefined, host);
    env.fetch = async () => response;
    const state = await live.get(path);
    assert.equal(state.link.state, 'online');
    assert.equal(state.offline, false);
  }
  body = { error: 'unknown' };
  const failed = await call('agents/startup');
  assert.equal(failed.headers.get('X-Live-Connection'), 'service');
  assert.equal((await failed.json()).error, 'snapshot_metadata_only');
});

test('在线详情不占目录时间，回电脑可用 22 秒，断连仍查关机', async t => {
  const calls = [], timers = [], original = setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { timers.push(ms); return original(fn, ms); });
  let down = false;
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.endsWith('fallback.json')) return snapshot();
    if (url.includes('host-watch')) return Response.json({ state: 'offline', diagnosis: 'host_offline',
      checked_at: iso(Date.now()), host_off_at: iso(Date.now() - 60000) });
    return down ? new Response(null, { status: 502 }) : ok();
  });
  for (const path of ['projects/example', 'projects/example/records?section=days',
    'projects/wly0829.cn/records?section=days&cursor=1', 'projects/changes?project=phone-collector',
    'projects/changes?project=personal-finance', 'automation/types/auto-repair', 'agents/startup']) {
    assert.equal((await call(path)).status, 200);
    assert.deepEqual(calls.splice(0), [base.replace('live.', 'mcp.') + path]);
    assert.deepEqual(timers.splice(0), [22000]);
  }
  down = true;
  assert.equal((await call('projects/example')).headers.get('X-Live-Connection'), 'host-off');
  assert.equal(calls.some(url => url.endsWith('index.json')), false);
});

test('初查、502 和同步 504 重读按解析完成时刻判龄，仍拒未来目录并终检', async t => {
  let now = Date.now(), status, future, confirms, origin;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('fallback.json')) return snapshot();
    if (url.includes('host-watch')) return Response.json({ state: 'online', checked_at: iso(now) });
    if (url.includes('/generations/')) return ok();
    if (!url.endsWith('index.json')) { origin++; return new Response(null, { status: status || 503 }); }
    const headers = { ETag: `"index-${status}-${future}-${origin}"` };
    if (init.headers['If-None-Match'] === headers.ETag) { confirms++; return new Response(null, { status: 304, headers }); }
    const stamp = iso(now + (future ? 1201 : 200)), listed = !status || origin;
    const index = Response.json({ v: 1, ...publication, generations: [{ id: '1'.repeat(32), at: stamp,
      published_at: stamp, routes: listed ? { items: 'f'.repeat(64) } : {} }] }, { headers });
    const read = index.arrayBuffer.bind(index);
    index.arrayBuffer = () => { now += 1200; return read(); };
    return index;
  });
  for (status of [0, 502, 504]) for (future of [false, true]) {
    confirms = origin = 0;
    const response = await call('items', status === 504 ? { 'X-Live-Origin-Sync': '1' } : {});
    assert.equal(response.status, future ? 503 : 200);
    assert.equal(response.headers.get('X-Live-Source'), future ? 'oss' : 'visitor-content');
    assert.equal(origin, status || future ? 1 : 0);
    assert.equal(confirms, future ? 0 : 1);
  }
});

test('分组失败、七天摘要与明细、旧接口共用首次读取的 28 秒', async () => {
  for (const [page, path, group] of [['items/', 'items', 'items'], ['chats/', 'chats', 'chats'],
    ['security/', 'computer/security', 'security'], ['project/?id=timeaudit', 'projects/timeaudit', 'blackbox'],
    ['automation/', 'automation']]) {
    const { live, env } = harness(page, !group, undefined, host);
    let ms = 0;
    const calls = [], start = Date.now();
    env.Date = class extends Date { static now() { return start + ms; } };
    env.AbortSignal = { timeout: delay => ({ end: ms + delay }), any: signals => signals.reduce((a, b) => a.end < b.end ? a : b) };
    env.fetch = async (url, { signal }) => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      const endpoint = group ? base : base.replace('live.', 'mcp.');
      const route = url.startsWith(endpoint) ? url.slice(endpoint.length).split('&opened=')[0] : url.split('/').at(-1);
      calls.push([route, signal.end]);
      if (route.endsWith('.state.json')) { ms += 4200; throw Error('timeout'); }
      if (route === 'automation?view=summary') { ms += 12000; return new Response(null, { status: 404 }); }
      ms += 1000;
      return ok();
    };
    await live.get(path, group ? {} : { view: 'summary' });
    const first = group ? [group + '.state.json', 4200] : ['automation?view=summary', 28000];
    const days = group === 'blackbox' ? [['projects/timeaudit/records?section=days', 28000]] : [];
    assert.deepEqual(calls, [first, [path, 28000], ...days], page);
  }
});

test('网页跳过在线详情的目录，事项组只共享页眉，对话组仍共享两份首页', async () => {
  for (const [page, path, query, first] of [
    ['', 'home', { project: 'sample' }],
    ['tasks/', 'tasks', { project: 'sample' }],
    ['items/', 'items', { project: 'sample' }],
    ['ledger/', 'ledger', { project: 'sample' }],
    ['items/', 'reports', { project: 'sample' }],
    ['project/', 'projects/changes', { project: 'personal-finance' }, 'index.json'],
    ['project/', 'projects/changes', { cursor: '50', project: 'personal-finance' }],
    ['project/', 'projects/changes', { project: 'personal-finance', view: 'groups' }],
    ['project/', 'projects/phone-collector/records', { cursor: '50', section: 'daily_exact' }],
    ['project/', 'projects/pcconfig/records', { record: 'foo' }],
    ['automation/work/', 'automation/types/auto-repair'], ['agents/opening/', 'agents/startup'],
    ['items/', 'home', {}, 'index.json'], ['items/', 'home', { view: 'header' }, 'items.state.json'],
    ['chats/', 'home', {}, 'chats.state.json'], ['chats/', 'home', { view: 'header' }, 'chats.state.json'],
    ['automation/category/', 'automation/runs', { category: 'ai-commitments' }, 'index.json']]) {
    const { live, env } = harness(page, false, undefined, host);
    const calls = [];
    env.fetch = async url => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      calls.push(url.startsWith(base) ? url.slice(base.length) : url.split('/').at(-1));
      return url.startsWith(base) ? ok() : new Response(null, { status: 404 });
    };
    await live.get(path, query);
    const params = new URLSearchParams(query);
    params.sort();
    const target = path + (params.size ? '?' + params : '');
    assert.deepEqual(calls, first ? [first, target] : [target], page + target);
  }
});

test('Wave 9.2 单项目详情、成品含同代续页、记录首页与变化首页直读上海 OSS，缺项与隐藏项目回源不卡顿', async () => {
  const now = Date.now(), at = iso(now - 60_000), id = '1'.repeat(32);
  const headers = { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' };
  const routeList = [
    'projects/wly0829.cn',
    'projects/wly0829.cn/artifacts',
    'projects/wly0829.cn/artifacts?cursor=50',
    'projects/wly0829.cn/records?section=daily',
    'projects/changes?project=personal-finance',
    'projects/changes?project=personal-finance&range=30d',
    'projects/changes?project=personal-finance&range=all',
  ];
  const files = new Map();
  const routes = {};
  for (const key of routeList) {
    const hash = (files.size + 1).toString(16).padStart(64, '0');
    routes[key] = hash;
    files.set(hash, key === 'projects/wly0829.cn/records?section=daily'
      ? { via: 'oss', key, external_visits: true } : { via: 'oss', key });
  }
  const { live, env } = harness('project/?id=wly0829.cn', false, undefined, host);
  const calls = [], timers = [];
  env.Date = class extends Date { static now() { return now; } };
  env.setTimeout = (fn, ms) => { timers.push(ms); if (ms === 16) queueMicrotask(fn); return timers.length; };
  env.fetch = async (url, init = {}) => {
    if (url.startsWith('/release-identity.json')) return Response.json({});
    calls.push({ url, generation: init.headers?.['X-Live-Visitor-Content-Generation'] || null });
    if (url.endsWith('/visitor-content/index.json')) {
      return Response.json({ v: 1, ...publication, direct_read: true, generations: [{ id, at, published_at: at, routes }] }, { headers });
    }
    if (url.endsWith('/fallback.json')) return Response.json({ v: 1, seq: 1, metadata_only: true, at, publication });
    const hash = url.match(/\/generations\/[a-f0-9]{32}\/([a-f0-9]{64})\.json\.gz$/)?.[1];
    if (hash && files.has(hash)) {
      return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: files.get(hash) });
    }
    if (url.startsWith(base)) {
      const route = url.slice(base.length);
      if (route === 'projects/hidden-demo') return Response.json({ error: 'live_missing' }, { status: 404 });
      return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: { via: 'origin', key: route } });
    }
    return new Response(null, { status: 404 });
  };

  for (const [resource, query, expectedKey] of [
    ['projects/wly0829.cn', null, 'projects/wly0829.cn'],
    ['projects/wly0829.cn/artifacts', null, 'projects/wly0829.cn/artifacts'],
    ['projects/wly0829.cn/artifacts', { cursor: '50' }, 'projects/wly0829.cn/artifacts?cursor=50'],
    ['projects/wly0829.cn/records', { section: 'daily' }, 'projects/wly0829.cn/records?section=daily'],
    ['projects/changes', { project: 'personal-finance' }, 'projects/changes?project=personal-finance'],
    ['projects/changes', { project: 'personal-finance', range: '30d' }, 'projects/changes?project=personal-finance&range=30d'],
    ['projects/changes', { project: 'personal-finance', range: 'all' }, 'projects/changes?project=personal-finance&range=all'],
  ]) {
    const result = await live.get(resource, query);
    assert.deepEqual(result.data, expectedKey === 'projects/wly0829.cn/records?section=daily'
      ? { via: 'oss', key: expectedKey, external_visits: true } : { via: 'oss', key: expectedKey }, expectedKey);
  }
  assert.equal(calls.some(c => c.url.startsWith(base)), false, 'listed project routes must not touch Cloudflare origin');

  // Click-on-demand continuation not listed in index.json falls back cleanly to Cloudflare with same-generation pin.
  calls.length = 0;
  const cursorFallback = await live.get('projects/wly0829.cn/artifacts', { cursor: '100' });
  assert.deepEqual(cursorFallback.data, { via: 'origin', key: 'projects/wly0829.cn/artifacts?cursor=100' });
  assert.equal(calls.find(c => c.url.startsWith(base))?.generation, id);

  // Unlisted/hidden project immediately falls back to Cloudflare without fetching fallback.json or body.
  calls.length = 0;
  const hidden = await live.get('projects/hidden-demo');
  assert.equal(hidden.meta.status, 404);
  assert.equal(hidden.meta.withdrawn, true);
  assert.equal(calls.some(c => c.url.endsWith('/visitor-content/index.json')), true);
  assert.equal(calls.some(c => c.url.endsWith('/fallback.json')), false);
  assert.equal(calls.some(c => c.url === base + 'projects/hidden-demo'), true);
});

test('Wave 9.2 blackbox 组优先级不变，黑匣子项目的辅助读口走普通上海目录', async () => {
  const now = Date.now(), at = iso(now - 60_000), id = '2'.repeat(32), file = 'e'.repeat(64);
  const headers = { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' };
  const blackboxRoutes = {
    'projects/pcconfig': { v: 1, seq: 1, at, viewer, link: { state: 'online' },
      data: { via: 'blackbox', sections: [{ metrics: [{ id: 'blackbox_retained_span', at }] }] } },
    'projects/timeaudit': { v: 1, seq: 1, at, viewer, link: { state: 'online' },
      data: { via: 'blackbox', sections: [{ metrics: [{ id: 'blackbox', at }, { id: 'days', at }] }] } },
    'projects/timeaudit/records?section=days': { v: 1, seq: 1, at, viewer, link: { state: 'online' },
      data: { via: 'blackbox', at, items: [{ day: '2026-12-30' }], next: null } },
  };
  const directoryRoutes = {
    'projects/pcconfig': file,
    'projects/timeaudit': file,
    'projects/timeaudit/records?section=days': file,
    'projects/pcconfig/artifacts': file,
    'projects/changes?project=pcconfig': file,
    'projects/timeaudit/records?section=dashboards': file,
  };
  for (const [page, blackboxCalls, dirCalls] of [
    ['project/?id=pcconfig', [['projects/pcconfig', null]],
      [['projects/pcconfig/artifacts', null], ['projects/changes', { project: 'pcconfig' }]]],
    ['project/?id=timeaudit', [['projects/timeaudit', null], ['projects/timeaudit/records', { section: 'days' }]],
      [['projects/timeaudit/records', { section: 'dashboards' }]]],
  ]) {
    const { live, env } = harness(page, false, undefined, host);
    const seen = [];
    env.Date = class extends Date { static now() { return now; } };
    env.setTimeout = (fn, ms) => { if (ms === 16) queueMicrotask(fn); return 1; };
    env.fetch = async url => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      seen.push(url);
      if (url.endsWith('/groups/v1/blackbox.state.json')) {
        return Response.json({ v: 1, state: 'ready', group: 'blackbox', generation: id, rules: publication.rules,
          valid_until: now / 1000 + 300 }, { headers });
      }
      if (url.endsWith(`/groups/v1/blackbox-${id}.json`)) {
        return Response.json({ v: 1, state: 'ready', group: 'blackbox', generation: id, rules: publication.rules,
          prepared_at: at, routes: blackboxRoutes });
      }
      if (url.endsWith('/visitor-content/index.json')) {
        return Response.json({ v: 1, ...publication, direct_read: true,
          generations: [{ id, at, published_at: at, routes: directoryRoutes }] }, { headers });
      }
      if (url.endsWith('/fallback.json')) return Response.json({ v: 1, seq: 1, metadata_only: true, at, publication });
      if (url.endsWith(`/${file}.json.gz`)) {
        return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: { via: 'visitor-content' } });
      }
      return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: { via: 'origin' } });
    };
    for (const [resource, query] of blackboxCalls) {
      seen.length = 0;
      const result = await live.get(resource, query);
      assert.equal(result.data.via, 'blackbox', page + ':' + resource);
      assert.equal(seen.some(url => url.endsWith('/visitor-content/index.json')), false, page + ' must not use index.json for blackbox');
    }
    for (const [resource, query] of dirCalls) {
      seen.length = 0;
      const result = await live.get(resource, query);
      assert.equal(result.data.via, 'visitor-content', page + ':' + resource);
      assert.equal(seen.some(url => url.endsWith('/visitor-content/index.json')), true, page + ' auxiliary route must use index.json');
      assert.equal(seen.some(url => url.startsWith(base)), false, page + ' auxiliary route must not touch origin');
    }
  }
});

test('Wave 9.2 主机关机或断连时，单项目页 cloudPage 离线兜底直读 offline_generation 且排除 onlineOnly', async () => {
  const now = Date.now(), at = iso(now - 120_000), offAt = iso(now - 60_000), id = '3'.repeat(32);
  const fileMain = 'a'.repeat(64), fileArts = 'b'.repeat(64), fileChanges = 'c'.repeat(64);
  const headers = { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' };
  const routes = {
    'projects/wly0829.cn': fileMain,
    'projects/wly0829.cn/artifacts': fileArts,
    'projects/changes?project=wly0829.cn': fileChanges,
    'projects/changes?cursor=50&project=wly0829.cn': 'd'.repeat(64),
  };
  for (const owner of [false, true]) {
    const { live, env } = harness('project/?id=wly0829.cn', owner, undefined, host);
    const seen = [];
    let mainState, artsState;
    env.Date = class extends Date { static now() { return now; } };
    env.fetch = async (url, init = {}) => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      seen.push({ url, credentials: init.credentials, device: init.headers?.['X-Cockpit-Device'] || null });
      if (url.endsWith('/visitor-content/index.json')) {
        return Response.json({ v: 1, ...publication, direct_read: true, offline_generation: id,
          generations: [{ id, at, published_at: at, routes }] }, { headers });
      }
      if (url.endsWith('/fallback.json')) {
        return Response.json({ v: 1, seq: 1, metadata_only: true, at, publication,
          host_off_basis: 'windows_poweroff', host_off_at: offAt });
      }
      if (url.endsWith(`/${fileMain}.json.gz`)) {
        return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: { id: 'wly0829.cn', name: '个人网站' } });
      }
      if (url.endsWith(`/${fileArts}.json.gz`)) {
        return Response.json({ v: 1, seq: 1, at, viewer, link: { state: 'online' }, data: { items: [{ title: '发布版' }], next: null } });
      }
      return Response.json({ error: 'snapshot_metadata_only', host_off_basis: 'windows_poweroff', host_off_at: offAt },
        { status: 503, headers: { 'X-Live-Source': 'oss', 'X-Live-Connection': 'host-off', 'X-Live-Offline-Since': offAt } });
    };
    live.watch('projects/wly0829.cn', null, { link: s => mainState = s });
    live.watch('projects/wly0829.cn/artifacts', null, { link: s => artsState = s });
    await new Promise(setImmediate);
    assert.equal(mainState.meta.source, 'fallback', String(owner));
    assert.equal(mainState.hostOff, true, String(owner));
    assert.equal(mainState.data.name, '个人网站', String(owner));
    assert.equal(artsState.meta.source, 'fallback', String(owner));
    assert.equal(artsState.data.items[0].title, '发布版', String(owner));
    assert.ok(seen.filter(c => c.url.includes('.oss.')).every(c => c.credentials === 'omit' && !c.device));
  }

  // An onlineOnly route on /live/project/ must not trigger OSS offline_generation lookup.
  const { live, env } = harness('project/?id=wly0829.cn', false, undefined, host);
  const urls = [];
  env.fetch = async url => {
    if (url.startsWith('/release-identity.json')) return Response.json({});
    urls.push(url);
    return new Response(null, { status: 502 });
  };
  live.watch('projects/changes', { cursor: '50', project: 'wly0829.cn' }, {});
  await new Promise(setImmediate);
  assert.equal(urls.some(u => u.includes('.oss.')), false);
});
