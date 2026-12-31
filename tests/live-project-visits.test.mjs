import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../site-v2/live/project/' + name + '.js', import.meta.url), 'utf8');
const settle = () => new Promise(setImmediate);
const id = 'wly0829.cn';
const noop = () => {};

test('visit charts retry only the missing section, pause when hidden and ignore late reconnects', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 });
  const navigator = { onLine: true }, events = {};
  const addEventListener = (name, cb, { signal }) => {
    events[name] = () => cb({ type: name });
    signal.addEventListener('abort', () => { delete events[name]; });
  };
  const node = () => ({ appendChild: x => x, append: noop, prepend: noop, firstChild: { setAttribute: noop },
    childNodes: [], children: [{}, {}, {}], contains: () => false, replaceChildren: noop,
    parentElement: { querySelector: noop }, querySelector: node });
  const document = { addEventListener, createElement: node, head: node(), getElementById: node };
  const calls = [], reconnect = Promise.withResolvers();
  const get = async (_, { section }) => {
    calls.push(section);
    if (section === 'top_pages' && calls.length === 2) return { meta: { status: 503 }, again: reconnect.promise };
    if (section === 'daily' && calls.length <= 3) throw new TypeError('disconnected');
    return { meta: { status: 200 }, data: { items: [{ page: '/', opens: 9 }], total: 1, at: 'now' } };
  };
  let ranks, emptyRank, visitHtml;
  const window = { addEventListener, Live: { get }, LiveViz: { rank: (_, opts) => ({ set: rows => { ranks = rows; emptyRank = opts.empty; } }) },
    LiveUI: { html(_, text) { if (text?.includes('site-visit-counts')) visitHtml = text; }, esc: String, fieldText: v => v || '',
      waitWord: 'wait', waitLine: noop, waitMissing: (_, reason) => reason || '待补读数', offlineCardText: () => '离线',
      isStale: () => false, dottedParts: noop, visitorRewrittenTag: noop } };
  vm.runInNewContext(source('additions'), { window });
  vm.runInNewContext(source('site-readings'), { window, document, navigator, AbortController, URL, URLSearchParams, Date, setTimeout, clearTimeout,
    location: { search: '?id=' + id, href: 'https://example.org/' } });
  const page = window.ProjectPages[id], visits = { head: {}, viz: node() };
  const draw = (siteMetrics = {}) => page.board({ siteMetrics }, 'public', key => key === 'visits' ? visits : { head: {}, viz: node() }, { dataset: {} }, {});
  draw(); await settle(); draw();
  t.mock.timers.tick(1999);
  assert.deepEqual(calls, ['daily', 'top_pages']);
  t.mock.timers.tick(1); await settle();
  assert.equal(ranks[0].value, 9);
  document.hidden = true; events.visibilitychange(); t.mock.timers.tick(5000);
  assert.deepEqual(calls, ['daily', 'top_pages', 'daily', 'top_pages']);
  document.hidden = false; events.visibilitychange(); t.mock.timers.tick(1); await settle();
  reconnect.resolve(); await settle(); t.mock.timers.tick(60000);
  assert.deepEqual(calls, ['daily', 'top_pages', 'daily', 'top_pages', 'daily']);
  assert.equal(visits.siteVisits.daily.rows.length, 1);
  page.clear();
  const early = Promise.withResolvers();
  window.Live.get = async () => ({ meta: { status: 503 }, again: early.promise });
  draw(); await settle();
  window.Live.get = get;
  early.resolve(); await settle();
  assert.equal(calls.length, 7);
  t.mock.timers.tick(10000);
  assert.equal(calls.length, 7);
  page.clear();
  window.Live.get = async () => ({ meta: { status: 503 } });
  draw(); await settle();
  window.Live.get = get;
  page.clear(); t.mock.timers.tick(10000);
  assert.equal(calls.length, 7);
  assert.deepEqual(Object.keys(events), []);

  for (const state of [{ offline: true }, { hostOff: true }, { meta: { viewer: { kind: 'owner' } } }]) {
    const back = Promise.withResolvers();
    window.Live.get = async () => ({ meta: { status: 0 }, ...state, again: back.promise });
    draw(); await settle();
    window.Live.get = get;
    t.mock.timers.tick(60000); await settle();
    assert.equal(calls.length, 7);
    if (state.meta) { back.resolve(); await settle(); assert.equal(calls.length, 7); }
    page.clear();
  }
  window.Live.get = async () => ({ meta: { status: 503 } });
  draw(); await settle(); window.Live.get = get;
  navigator.onLine = false; events.offline(); t.mock.timers.tick(60000);
  assert.equal(calls.length, 7);
  navigator.onLine = true; window.LiveUI.offline = () => true;
  events.online(); t.mock.timers.tick(60000);
  assert.equal(calls.length, 7);
  window.LiveUI.offline = () => false;
  events.online(); t.mock.timers.tick(1); await settle();
  assert.equal(calls.length, 9);
  page.clear();
  window.Live.get = async () => ({ meta: { viewer: { kind: 'owner' } } });
  draw(); await settle(); window.Live.get = get;
  visits.siteVisits.retryMissing('owner', []);
  assert.equal(calls.length, 9);
  visits.siteVisits.retryMissing('public', []);
  await settle();
  assert.equal(calls.length, 11);
  page.clear();

  window.Live.get = async () => ({ meta: { status: 200 }, data: { items: [], total: 0 } });
  const groups = { cohorts: { value: { first_observed_in_window: 0, returning_observed_before_window: 0 } }, cv_visitors: { value: 0 } };
  draw({ ...groups, visitors: { value: null, q: 'unknown', gap: '未能核对站外来访' }, pageviews: { value: null } });
  await settle();
  assert.match(visitHtml, /未能核对站外来访/);
  assert.match(visitHtml, /首次来 待补读数 · 以前来过 待补读数/);
  assert.match(visitHtml, /site-cv-reading[^<]*<span>待补读数<\/span>/);
  assert.doesNotMatch(visitHtml, /0 个|0 次/);
  assert.equal(emptyRank, '待补读数');
  draw({ ...groups, visitors: { value: 0 }, pageviews: { value: 0 } });
  await settle();
  assert.match(visitHtml, /0 个浏览器来过，页面被打开 0 次/);
  assert.match(visitHtml, /首次来 0 个 · 以前来过 0 个/);
  assert.match(visitHtml, /site-cv-reading[^<]*<span>0 个<\/span>/);
  assert.equal(emptyRank, '这段时间没有打开记录');
  page.clear();

  let attempts = 0;
  window.Live.get = async (...args) => {
    assert.equal(args[5]?.single, true);
    attempts++;
    return { meta: { status: 502 } };
  };
  draw(); await settle();
  for (const delay of [2000, 4000, 10000, 30000, 60000]) { t.mock.timers.tick(delay); await settle(); }
  assert.equal(attempts, 6);
  assert.equal(visits.siteVisits.daily.retry, null);
  window.Live.get = get;
  visits.siteVisits.retryMissing('public', []);
  await settle();
  assert.equal(visits.siteVisits.daily.rows.length, 1);
  page.clear();
});

test('边缘外探、源码更新与真实部署各用自己的时刻，旧回执仍显示原平台', () => {
  const js = source('site-readings');
  const Live = { automaticResult: row => row, automaticTime: at => at || '' };
  const render = vm.runInNewContext(js.slice(js.indexOf('function probeRow('), js.indexOf('const probeMissReasons')) +
    ';edgeRelease', { window: { Live }, esc: String });
  const row = { state: 'ok', at: '12:30', source_commit_at: '12:00', source_commit_message: '改进转发' };
  const draw = () => render(row, '11:30', [], 'ok').split('</li>')[1];
  assert.match(draw(), /历史边缘节点.*上次发布 12:30/);
  assert.doesNotMatch(draw(), /EdgeOne/);
  row.provider = 'cloudflare';
  assert.match(draw(), /Cloudflare 边缘.*线上正常 · 12:30.*源码最近更新 12:00（改进转发）/);
  assert.doesNotMatch(draw(), /发布|部署/);
  delete row.source_commit_at;
  assert.doesNotMatch(draw(), /源码|改进转发/);
  row.deployed_at = '12:15';
  assert.match(draw(), /上次部署 12:15/);
});

test('visitor filter shows progress, rolls back on timeout and polls the displayed page silently', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = {}, addEventListener = (name, cb) => { events[name] = cb; };
  const list = '/__documents/list', nodes = {}, attrs = {}, pending = Promise.withResolvers(), requests = [];
  const form = { period: '7', reset() { this.period = '7'; }, getAttribute: () => list, querySelector: noop,
    hasAttribute: key => key === 'data-document-autosubmit', requestSubmit: () => events.submit({ target: form, preventDefault: noop }) };
  const doc = { body: { hasAttribute: () => true }, addEventListener, querySelector: () => form, querySelectorAll: () => [] };
  const document = { addEventListener, body: { matches: () => true }, querySelectorAll: () => [],
    querySelector: s => s.startsWith('meta') ? { content: '8123' } : null,
    createElement: tag => nodes[tag] = { addEventListener, style: {}, contentDocument: doc, remove() { delete nodes[tag]; },
      setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; }, before: noop } };
  const window = { Live: { readWait: 28000 }, LiveUI: { esc: String } };
  vm.runInNewContext(source('../_lib/live-wait'), { window, document, performance: { now: () => 3000 }, setTimeout });
  Object.assign(window.LiveUI, window.LiveWait);
  vm.runInNewContext(source('additions'), { window });
  const responses = [];
  const fetch = async url => {
    requests.push(url.searchParams.get('period'));
    if (requests.length === 3) return pending.promise;
    if (responses.length) return responses.shift();
    return { ok: true, json: () => ({ url: list, html: '<body>list</body>' }) };
  };
  const mount = vm.runInNewContext(source('documents').replace('export function mount', 'function mount') + '\nmount',
    { window, document, navigator: { onLine: true }, location: { protocol: 'http:', hostname: 'localhost' }, fetch,
      FormData: class { constructor(f) { return [['period', f.period]]; } }, ResizeObserver: class { observe() {} disconnect() {} },
      URL, URLSearchParams, AbortSignal, AbortController, addEventListener, setTimeout, clearTimeout });
  const update = mount(id, { before: noop }, () => ({ viewer: { kind: 'owner' }, meta: { source: 'net' }, data: {} }), true);
  await settle(); doc.URL = 'about:srcdoc'; events.load();
  const change = (period = '30') => { form.period = period; events.input(); events.change({ target: { form, hasAttribute: () => false } }); };
  change();
  assert.equal(attrs['aria-busy'], 'true');
  assert.equal(attrs.role, undefined);
  assert.equal(nodes.p.innerHTML.match(/role="status"/g).length, 1);
  assert.match(nodes.p.innerHTML, /wait__say">正在读所选来访记录<.*wait__track.*site-document-status__sub">表中仍是上次的结果</);
  pending.reject(new DOMException('timeout', 'TimeoutError')); await settle();
  assert.equal(form.period, '7');
  assert.equal(attrs['aria-busy'], undefined);
  assert.match(nodes.p.innerHTML, /没读到.*。 页面载入于/);
  t.mock.timers.tick(60000);
  assert.equal(attrs['aria-busy'], undefined);
  await settle();
  assert.deepEqual(requests, [null, null, '30', null, null]);
  form.requestSubmit(); await settle();
  assert.equal(nodes.p, undefined);
  assert.equal(attrs['aria-busy'], undefined);

  const first = Promise.withResolvers(), last = Promise.withResolvers();
  responses.push(first.promise, last.promise);
  change(); change('today');
  first.resolve({ ok: false, status: 403 }); await settle();
  assert.equal(form.period, 'today');
  assert.equal(attrs['aria-busy'], 'true');
  last.resolve({ ok: false, status: 503 }); await settle();
  assert.equal(form.period, '7');
  assert.equal(attrs['aria-busy'], undefined);

  responses.push(new Promise(noop), { ok: true, json: () => ({ url: list + '2' }) }, { ok: false, status: 500 });
  change(); document.hidden = true; events.visibilitychange();
  document.hidden = false; events.visibilitychange(); await settle();
  assert.equal(attrs['aria-busy'], undefined);
  assert.equal(form.period, '7');
  for (const status of [401, 403]) {
    responses.push({ ok: false, status });
    change(); await settle();
    assert.deepEqual(Object.keys(nodes), []);
    const count = requests.length;
    t.mock.timers.tick(60000);
    assert.equal(requests.length, count);
    if (status === 401) { update(); await settle(); events.load(); }
  }
});

test('来访翻页在首页、末页及读取中都说明禁用原因', () => {
  const text = source('site-readings'), start = text.indexOf('function pager(');
  const pager = vm.runInNewContext(text.slice(start, text.indexOf('\n  }', start) + 4) + ';pager', { document: {}, first5: 5 });
  const host = { firstChild: {}, children: [{}, {}, {}], contains: () => false };
  for (const state of [{page:0}, {page:1}, {page:0, busy:true}]) {
    pager(host, state, 10, 10, false, noop);
    const buttons = host.children.slice(1).filter(b => b.disabled);
    assert.equal(buttons.length, state.busy ? 2 : 1);
    for (const b of buttons) assert.match(b.title, /不能|正在/);
  }
});
