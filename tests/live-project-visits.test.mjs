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
  const events = {}, addEventListener = (name, cb) => { events[name] = cb; };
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
  let ranks;
  const window = { addEventListener, Live: { get }, LiveViz: { rank: () => ({ set: rows => { ranks = rows; } }) },
    LiveUI: { html: noop, esc: String, waitWord: 'wait', waitMissing: noop, isStale: () => false, dottedParts: noop, visitorRewrittenTag: noop },
    ProjectAdditions: { missing: noop, readingLine: noop, readingStatus: noop, retryStatus: String } };
  vm.runInNewContext(source('site-readings'), { window, document, URL, URLSearchParams, Date, setTimeout, clearTimeout,
    location: { search: '?id=' + id, href: 'https://example.org/' } });
  const page = window.ProjectPages[id], visits = { head: {}, viz: node() };
  const draw = () => page.board({ siteMetrics: {} }, 'public', key => key === 'visits' ? visits : { head: {}, viz: node() }, { dataset: {} }, {});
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
});

test('visitor filter shows progress, rolls back on timeout and polls the displayed page silently', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = {}, addEventListener = (name, cb) => { events[name] = cb; };
  const list = '/__documents/list', nodes = {}, attrs = {}, pending = Promise.withResolvers(), requests = [];
  const form = { period: '7', reset() { this.period = '7'; }, getAttribute: () => list, querySelector: noop,
    hasAttribute: key => key === 'data-document-autosubmit', requestSubmit: () => events.submit({ target: form, preventDefault: noop }) };
  const doc = { body: { hasAttribute: () => true }, addEventListener, querySelector: () => form, querySelectorAll: () => [] };
  const document = { addEventListener, querySelector: s => s.startsWith('meta') ? { content: '8123' } : null,
    createElement: tag => nodes[tag] = { addEventListener, style: {}, contentDocument: doc, remove() { delete nodes[tag]; },
      setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; }, before: noop } };
  const window = { Live: { readWait: 28000 }, LiveUI: { esc: String }, ProjectAdditions: { readingHtml: noop, readingLine: () => 'busy' } };
  const fetch = async url => {
    requests.push(url.searchParams.get('period'));
    if (requests.length === 3) return pending.promise;
    return { ok: true, json: () => ({ url: list, html: '<body>list</body>' }) };
  };
  const mount = vm.runInNewContext(source('documents').replace('export function mount', 'function mount') + '\nmount',
    { window, document, navigator: { onLine: true }, location: { protocol: 'http:', hostname: 'localhost' }, fetch,
      FormData: class { constructor(f) { return [['period', f.period]]; } }, ResizeObserver: class { observe() {} },
      URL, URLSearchParams, AbortSignal, AbortController, addEventListener, setTimeout, clearTimeout });
  mount(id, { before: noop }, () => ({ viewer: { kind: 'owner' }, meta: { source: 'net' }, data: {} }), true);
  await settle(); doc.URL = 'about:srcdoc'; events.load();
  const change = () => { form.period = '30'; events.input(); events.change({ target: { form, hasAttribute: () => false } }); };
  change();
  assert.equal(attrs['aria-busy'], 'true');
  assert.match(nodes.p.innerHTML, /busy/);
  pending.reject(new DOMException('timeout', 'TimeoutError')); await settle();
  assert.equal(form.period, '7');
  assert.equal(attrs['aria-busy'], undefined);
  assert.match(nodes.p.innerHTML, /没读到/);
  t.mock.timers.tick(60000);
  assert.equal(attrs['aria-busy'], undefined);
  await settle();
  assert.deepEqual(requests, [null, null, '30', null, null]);
  form.requestSubmit(); await settle();
  assert.equal(nodes.p, undefined);
  assert.equal(attrs['aria-busy'], undefined);
});
