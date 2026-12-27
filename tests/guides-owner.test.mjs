import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
test('本人手册的目录、篇目和重试各有完整时限，撤权后立即退回公开稿', async () => {
  const source = readFileSync(new URL('../site-v2/first-layer/guides-page/guides.js', import.meta.url), 'utf8');
  const item = { slug: 'example', visibility: 'D', devices: [] };
  const data = { schema: 'wly.owner-guides.v1', version: 'G-0123456789ab', catalog: [item], item };
  const shown = [], budgets = [], paths = [], statuses = [200, 503, 200, 404];
  const noop = () => {}, node = { children: [], childNodes: [], parentElement: {}, style: {}, dataset: { slug: item.slug }, addEventListener: noop,
    querySelector: s => s.includes('.swim') ? null : node, querySelectorAll: () => [], cloneNode: () => node,
    append: noop, insertBefore: noop, removeAttribute: noop, setAttribute: noop, replaceChildren: noop, toggleAttribute: noop };
  let poll;
  vm.runInNewContext(source, {
    document: { ...node, createElement: () => node }, location: { hostname: 'wly0829.cn', hash: '' }, URLSearchParams,
    localStorage: { getItem: () => 'x'.repeat(43) }, navigator: { onLine: true }, addEventListener: noop, requestAnimationFrame: noop,
    window: { LiveView: { isPublic: () => false, shown: kind => shown.push(kind), owner: noop } },
    AbortController, AbortSignal: { any: AbortSignal.any, timeout(ms) { budgets.push(ms); return AbortSignal.timeout(ms); } },
    fetch: async url => { paths.push(url.split('guides/')[1]); return { status: statuses.shift(), json: async () => data }; },
    clearTimeout: noop, setTimeout: (fn, ms) => ms < 15000 ? queueMicrotask(fn) : (poll = fn)
  });
  await new Promise(setImmediate);
  assert.deepEqual(paths, ['catalog', ...Array(2).fill('item/example?version=' + data.version)]);
  assert.ok(budgets.length === 3 && budgets.every(ms => ms >= 8000));
  assert.deepEqual(shown, ['owner']);
  await poll();
  assert.deepEqual([shown, paths.length], [['owner', 'public'], 4]);
});

const script = path => readFileSync(new URL('../site-v2/' + path, import.meta.url), 'utf8');
const flush = () => new Promise(setImmediate);
const noop = () => {};

async function openGuide(view = 'owner', getItem) {
  const events = {}, paths = [], scrolls = [], slow = [];
  const session = new Map([['wly-live-view', view]]);
  const location = { hostname: 'wly0829.cn', pathname: '/guides/', hash: '', reloads: 0, reload() { this.reloads++; } };
  const listen = (name, handler) => { events[name] = handler; };
  const node = () => ({
    style: {}, dataset: {}, children: [], childNodes: [], parentElement: {}, addEventListener: noop,
    append: noop, replaceChildren: noop, setAttribute: noop, removeAttribute: noop, toggleAttribute: noop,
    querySelectorAll: () => [], querySelector: node, cloneNode: node
  });
  const main = node(), article = node(), initial = node(), chapters = node();
  main.dataset.slug = article.dataset.slug = initial.dataset.slug = 'example';
  main.cloneNode = () => initial;
  main.querySelector = s => s === '.guide-body' ? article : s === '.chapters' ? chapters : node();
  chapters.addEventListener = (_, fn) => { events.chapter = fn; };
  article.querySelector = s => s.startsWith('[id=') ? { scrollIntoView: () => scrolls.push(s) } : null;
  const document = { head: node(), title: '公开稿', querySelector: () => main, createElement: node,
    getElementById: () => null, addEventListener: listen };
  const home = { slug: 'example', title: '原册', visibility: 'D', devices: [] };
  const other = { slug: 'other', title: '另册', visibility: 'A', devices: [], body_html: '另册正文' };
  const data = { schema: 'wly.owner-guides.v1', version: 'G-0123456789ab', catalog: [home, other] };
  const context = vm.createContext({
    document, location, window: {}, URLSearchParams, AbortController, AbortSignal, scrollY: 0, innerHeight: 800,
    navigator: { onLine: true }, addEventListener: listen, requestAnimationFrame: noop, scrollTo: () => scrolls.push('top'),
    sessionStorage: { getItem: getItem ?? (key => session.get(key) ?? null), removeItem: key => session.delete(key) },
    localStorage: { getItem: () => 'x'.repeat(43) }, setTimeout: noop, clearTimeout: noop,
    history: { pushState: (_, __, hash) => { location.hash = hash; } },
    fetch: async (url, { signal }) => {
      const path = url.split('guides/')[1];
      paths.push(path);
      // 即使请求已取消，仍让已经到手的响应体解析完成。
      if (path.startsWith('item/other?')) return { status: 200, json: () => new Promise(resolve =>
        slow.push({ signal, finish: () => resolve({ ...data, item: other }) })) };
      return { status: 200, json: async () => ({ ...data, item: home }) };
    }
  });
  vm.runInContext(script('live/_lib/live-view-switch.js'), context);
  vm.runInContext(script('first-layer/guides-page/guides.js'), context);
  await flush();
  const navigate = async hash => { location.hash = hash; events.hashchange(); await flush(); };
  return { events, paths, slow, scrolls, location, document, session, main, article, navigate, liveView: context.window.LiveView };
}

test('初载或往返恢复时存储被禁，保留文档选版并继续读取手册', async () => {
  for (const initiallyBlocked of [true, false]) {
    let blocked = initiallyBlocked;
    const p = await openGuide('public', key => {
      if (blocked) throw new DOMException('存储不可用', 'SecurityError');
      return key === 'wly-live-view' ? 'public' : null;
    });
    assert.equal(p.liveView.isPublic(), !initiallyBlocked);
    p.events.pagehide();
    blocked = true;
    assert.equal(p.liveView.selectionChanged(), false);
    p.events.pageshow({ persisted: true });
    await flush();
    assert.equal(p.location.reloads, 0);
    assert.equal(p.paths.length, initiallyBlocked ? 4 : 0);
    assert.equal(p.document.title, initiallyBlocked ? '原册 · 手册' : '公开稿');
  }
});

test('往返缓存恢复手册时双向核对标签页选版，换版才重载，旧文档不再发请求', async () => {
  for (const before of ['public', 'owner']) {
    const { events, paths, session, location } = await openGuide(before);
    events.pagehide();
    events.pageshow({ persisted: true });
    await flush();
    assert.equal(location.reloads, 0);
    assert.equal(paths.length, before === 'public' ? 0 : 4);
    events.pagehide();
    session.set('wly-live-view', before === 'public' ? 'owner' : 'public');
    const count = paths.length;
    events.visibilitychange();
    events.pageshow({ persisted: true });
    await flush();
    assert.equal(location.reloads, 1);
    assert.equal(paths.length, count);
  }
});

test('跨册慢回包不能覆盖无锚点后退、章节点击或尚未派发 hashchange 的原页', async () => {
  for (const back of ['history', 'chapter', 'before-event']) {
    const p = await openGuide();
    await p.navigate('#guide=other');
    const [body] = p.slow;
    if (back === 'history') await p.navigate('');
    if (back === 'chapter') p.events.chapter({ target: { closest: () => ({ hash: '#intro' }) }, preventDefault: noop });
    if (back === 'before-event') p.location.hash = '';
    else assert.ok(body.signal.aborted);
    body.finish();
    await flush();
    assert.equal(p.document.title, '原册 · 手册');
    assert.equal(p.main.dataset.slug, 'example');
    assert.notEqual(p.article.innerHTML, '另册正文');
    assert.deepEqual(p.scrolls, back === 'chapter' ? ['[id="intro"]'] : []);
  }
});

test('同一册还在下载时切章节，复用正文并定位最后选的章节', async () => {
  const p = await openGuide();
  await p.navigate('#guide=other&part=first');
  await p.navigate('#guide=other&part=second');
  assert.equal(p.slow.length, 1);
  assert.equal(p.slow[0].signal.aborted, false);
  p.slow[0].finish();
  await flush();
  assert.equal(p.article.innerHTML, '另册正文');
  assert.equal(p.scrolls.at(-1), '[id="second"]');
});

test('键盘移入立即展开顶栏，焦点仍在时下滚不收，移出后恢复滚动收放', () => {
  const events = {}, listen = (k, fn) => { events[k] = fn; };
  const window = { scrollY: 0, innerHeight: 800, addEventListener: listen };
  const node = () => ({ textContent: 'AI', style: { setProperty: noop }, appendChild: noop, setAttribute: noop,
    classList: { add: noop, remove: noop } });
  let focus = null;
  const bar = { dataset: {}, addEventListener: listen, querySelectorAll: () => [],
    querySelector: s => s === ':focus-visible' ? focus : node() };
  const document = { addEventListener: noop, getElementById: () => bar, querySelectorAll: () => [], createElement: node };
  class Observer { observe() {} }
  vm.runInNewContext(script('first-layer/header/demo/topbar.js'), { window, document, location: { hash: '' },
    MutationObserver: Observer, IntersectionObserver: Observer, ResizeObserver: Observer, URLSearchParams,
    requestAnimationFrame: fn => fn() });
  function scroll(y, hidden) {
    window.scrollY = y;
    events.scroll();
    assert.equal(bar.dataset.hidden, String(hidden));
  }
  scroll(900, true);
  focus = { id: 'wly-preview-view' };
  events.focusin({ target: focus });
  assert.equal(bar.dataset.hidden, 'false');
  scroll(1050, false);
  focus = null;
  scroll(1150, true);
  scroll(1000, false);
  // 鼠标点完顶栏按钮仍保留焦点，但不匹配 :focus-visible。
  events.focusin({ target: { id: 'wly-preview-view' } });
  scroll(1200, true);
  for (const key of ['ArrowDown', 'PageDown', 'Shift', 'Tab']) {
    events.keydown({ key });
    assert.equal(bar.dataset.hidden, 'true', key);
  }
  for (const key of ['Enter', ' ']) {
    events.keydown({ key });
    assert.equal(bar.dataset.hidden, 'false', key);
    scroll(window.scrollY + 100, true);
  }
});
