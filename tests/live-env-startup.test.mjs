import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { harness } from './live-client-harness.mjs';

const read = path => readFileSync(new URL('../site-v2/' + path, import.meta.url), 'utf8');

function fakeEl(tag = 'div', id = '') {
  const classes = new Set();
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    dataset: {},
    style: {},
    hidden: false,
    children: [],
    _html: '',
    _text: '',
    parentElement: null,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: c => classes.has(c),
    },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)); },
    get className() { return [...classes].join(' '); },
    set innerHTML(v) { this._html = String(v ?? ''); },
    get innerHTML() { return this._html; },
    set textContent(v) { this._text = String(v ?? ''); this._html = this._text; },
    get textContent() { return this._text || this._html.replace(/<[^>]+>/g, ''); },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(type, fn) { listeners.set(type, fn); },
    dispatch(type, event) { return listeners.get(type)?.(event); },
    append(...nodes) { nodes.forEach(n => { if (typeof n === 'object' && n) { n.parentElement = this; this.children.push(n); } }); },
    prepend(...nodes) { nodes.forEach(n => { if (typeof n === 'object' && n) { n.parentElement = this; this.children.unshift(n); } }); },
    after(node) { if (this.parentElement && typeof node === 'object' && node) { node.parentElement = this.parentElement; this.parentElement.children.push(node); } },
    remove() {},
    closest() { return null; },
    scrollIntoView() {},
    querySelector(sel) {
      if (sel === '.grp__name') return this._nameEl || null;
      if (sel === '.grp__title') return this._titleEl || null;
      if (sel === '.grp__said') return this._saidEl || null;
      if (sel === '.env-summary') return this._summaryEl || null;
      if (sel === 'a') return this._html.includes('<a ') ? {} : null;
      if (sel === '[data-unread]') return this._unreadEl || null;
      if (sel === '.card__body') return this._bodyEl || this;
      if (sel === '.grp__ghost .fog__chart') return null;
      if (sel === '.hero__links') return this._linksEl || fakeEl('div');
      if (sel === '.live-system-project') return null;
      if (sel === '[data-more-records]') return null;
      if (sel === '[data-software-more]') return null;
      if (sel === '.env-note') return this._envNote ||= fakeEl('p');
      if (sel === '.env-versions') return this._envVersions ||= fakeEl('div');
      if (sel === '[data-metric="remote"] dt') return { style: {} };
      const metric = sel.match(/^\[data-metric="([^"]+)"\] dd$/);
      if (metric) return this._metrics[metric[1]] ||= fakeEl('dd');
      return null;
    },
    querySelectorAll() { return []; },
  };
  return el;
}

function makeAutomaticClient() {
  const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const nowIso = '2026-12-25T10:00:00+08:00';
  const stamp = at => dateFmt.format(new Date(at)).slice(5) + ' ' + timeFmt.format(new Date(at));
  const shortStamp = at => dateFmt.format(new Date(at)) === dateFmt.format(new Date(nowIso)) ? timeFmt.format(new Date(at)) : stamp(at);
  const keepReadingTime = text => text.replace(/\b\d{2}-\d{2} \d{2}:\d{2}\b/g, value => value.replace('-', '\u2011').replace(' ', '\u00a0'));
  const automaticTime = at => Number.isFinite(Date.parse(at)) ? keepReadingTime(shortStamp(at)) : '';
  const client = read('live/_lib/live-client.js');
  const source = client.slice(client.indexOf('function automaticResult('), client.indexOf('const failingStamp ='));
  const automaticResult = vm.runInNewContext(source + '\nautomaticResult', { automaticTime, keepReadingTime, clockOffset: 0 });
  return { stamp, automaticTime, automaticResult, clock: () => nowIso };
}

function loadEnvironment({ search = '', offline = false } = {}) {
  const els = new Map();
  const getEl = id => {
    if (!els.has(id)) {
      const e = fakeEl('div', id);
      e._bodyEl = fakeEl('div');
      e._linksEl = fakeEl('div');
      els.set(id, e);
    }
    return els.get(id);
  };
  const watched = [];
  const boardOpts = {};
  const boardState = {};
  const auto = makeAutomaticClient();
  const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  const LiveUI = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    sp: s => String(s ?? ''),
    html: (el, v) => { if (el) el.innerHTML = v; },
    date: at => dateFmt.format(new Date(at)).slice(5),
    time: at => timeFmt.format(new Date(at)),
    offline: () => offline,
    offlineCardText: () => '这块没存下来，连上后补上。',
    waitWord: '正在读',
    waitCell: w => `<span class="wait">${w || '正在读'}</span>`,
    waitLine: w => `<span class="wait">${w || '正在读'}</span>`,
    waitMissing: (_n, reason) => reason || '待补读数',
    isWait: () => false,
    isStale: d => d?.q === 'stale',
    collectionText: () => '待补读数',
    fieldHtml: v => String(v ?? ''),
    head: s => s,
    status: () => ({ tone: 'ok', note: '', lamp: '' }),
    reading: () => ({ set() {}, done() {} }),
    ghost: { card: () => '', rows: () => '' },
    topbar: () => ({ set() {} }),
    restoreBack() {},
    blockNote() {},
    near: (_el, fn) => fn(),
    refreshList: (_read, onData) => (d, meta) => onData(d, meta),
    withChevron: s => s + ' ›',
  };
  const LiveViz = {
    board(host, opts) {
      boardOpts[host.dataset.section] = opts;
      const card = fakeEl('article');
      card._nameEl = fakeEl('b');
      card._saidEl = fakeEl('span');
      card._titleEl = fakeEl('span');
      card._titleEl._nameEl = card._nameEl;
      card._titleEl.append(card._nameEl);
      card._nameEl.after = node => { card._titleEl._summaryEl = card._summaryEl = node; };
      card._extraEl = fakeEl('div');
      let built = null;
      boardState[host.dataset.section] = { host, card, opts };
      return {
        set(groups) {
          const g = groups[0];
          card._nameEl.textContent = g.name;
          card._saidEl.textContent = g.line || '';
          if (!built && g.build) built = g.build(card._extraEl, g);
          built?.set?.(g);
        },
        cards: () => [card],
        data() { card.classList.remove('is-gone'); },
        phase(s) {
          if (s?.phase === 'gone') card.classList.add('is-gone');
          else if (s?.phase === 'ready') card.classList.remove('is-gone');
        },
        open() {},
      };
    },
  };
  const Live = {
    ...auto,
    watch(resource, query, cbs) {
      watched.push({ resource, query, cbs });
      if (query?.section === 'software') {
        cbs.phase?.({ phase: 'ready', data: { items: [] } });
      }
      return { stop() {} };
    },
    get: async () => null,
    markOpened() {},
  };
  const document = {
    body: fakeEl('body'),
    getElementById: getEl,
    createElement: tag => fakeEl(tag),
    querySelector: sel => sel === '[data-back]' ? fakeEl('a') : null,
    querySelectorAll: () => [],
  };
  const window = {
    LiveUI, LiveLight: { add() {}, tone() {}, offline() {}, lightUp() {} }, LiveViz, Live,
    LiveWait: { tailWait: /^$/ },
    ComputerStat: { text: (n, unit) => `${n}${unit ? ' ' + unit : ''}`, partial: () => false, gap: d => d?.q === 'partial' ? d.gap || '' : '' },
    addEventListener() {},
  };
  vm.runInNewContext(read('live/environment/page.js'), {
    window, document, location: { search, hash: '', href: 'https://wly0829.cn/live/environment/' + search },
    URL, URLSearchParams, Intl, Date, Math, Number, String, Array, Object, Set, Map, JSON, RegExp, Node: { TEXT_NODE: 3 },
    requestAnimationFrame: fn => fn(),
  });
  return { watched, boardOpts, boardState, getEl, setOffline: v => { offline = v; } };
}

test('environment 页开机自启动改为读取 startup_summary 的 359 项不可折叠摘要跳转卡', () => {
  const env = loadEnvironment({ search: '?fixture=demo' });
  const startupWatch = env.watched.find(w => w.query?.section === 'startup_summary');
  assert.ok(startupWatch, 'watches section=startup_summary');
  assert.equal(startupWatch.resource, 'projects/pcconfig/records-startup_summary');
  assert.equal(env.watched.find(w => w.query?.section === 'startup'), undefined, 'no longer watches 23-item startup section');
  assert.equal(env.boardState.startup.host.id, 'startup', 'preserves #startup anchor id');
  assert.equal(env.boardOpts.startup.collapsible, false, 'startup jump card has no redundant collapse toggle');
  assert.equal(env.boardOpts.software.collapsible, true);
  assert.equal(env.boardOpts.runtime.collapsible, true);

  startupWatch.cbs.phase({ phase: 'ready' });
  startupWatch.cbs.data({
    items: [{
      total: 359, observed: 289, disabled: 45, not_run: 5, unconfirmed: 18, failed: 2,
      checked_at: '2026-12-25T00:58:00+08:00',
    }],
    automatic_results: {
      '30': { state: 'missing', detail: '登录时运行 · 灯有没有亮没回报' },
      '39': { state: 'ok', at: '2026-12-25T00:58:00+08:00', detail: '名字是旧的，实际是 Codex' },
      '40': { state: 'missing', detail: '主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己' },
    },
  }, { viewer: { kind: 'public' } });

  const card = env.boardState.startup.card;
  assert.match(card._nameEl.innerHTML, /href="\/live\/startup\/\?fixture=demo"/);
  assert.match(card._nameEl.innerHTML, /开机自启动<span class="head__tail">›<\/span>/);
  const summaryHtml = card._summaryEl.innerHTML;
  assert.match(summaryHtml, /env-boot-total">359 项</);
  assert.match(summaryHtml, /part-0" style="flex:289"/);
  assert.match(summaryHtml, /part-1" style="flex:45"/);
  assert.match(summaryHtml, /part-2" style="flex:23"/);
  assert.match(summaryHtml, /part-3" style="flex:2"/);
  assert.match(summaryHtml, /本次起来了 289 项/);
  assert.match(summaryHtml, /停用 45 项/);
  assert.match(summaryHtml, /没启\/没确认 23 项/);
  assert.match(summaryHtml, /env-boot__failed">报错 2 项/);

  const footHtml = card._extraEl.innerHTML;
  assert.match(footHtml, /12\u201125\u00a000:58 查完 · 每天零点后查一次/);
  assert.match(footHtml, /class="env-boot-cta" href="\/live\/startup\/\?fixture=demo">前往自启动页/);
  for (const forbidden of ['查看开机启动明细', '笔记本键盘灯', 'ChatGPT 开机前台', 'GoogleDriveFS']) {
    assert.ok(!footHtml.includes(forbidden) && !summaryHtml.includes(forbidden), `must not render ${forbidden}`);
  }

  // When failed === 0, omit red failed text
  startupWatch.cbs.data({
    items: [{ total: 359, observed: 291, disabled: 45, not_run: 0, unconfirmed: 23, failed: 0, checked_at: '2026-12-25T00:58:00+08:00' }],
  }, { viewer: { kind: 'public' } });
  assert.doesNotMatch(card._summaryEl.innerHTML, /报错/);
  assert.doesNotMatch(card._summaryEl.innerHTML, /part-3/);
});

test('environment 页开机自启动在空数据或离线时保留跳转入口并如实降级', () => {
  const env = loadEnvironment();
  const startupWatch = env.watched.find(w => w.query?.section === 'startup_summary');
  startupWatch.cbs.phase({ phase: 'none' });
  const card = env.boardState.startup.card;
  assert.match(card._extraEl.innerHTML, /待补读数 · 每天零点后查一次/);
  assert.match(card._extraEl.innerHTML, /class="env-boot-cta" href="\/live\/startup\/">前往自启动页/);

  env.setOffline(true);
  startupWatch.cbs.phase({ phase: 'gone', say: '这块没存下来，连上后补上。' });
  startupWatch.cbs.link({ offline: true });
  assert.equal(card.classList.contains('is-gone'), true, 'offline uncached sets .is-gone on startup card');
  assert.match(read('live/environment/page.css'), /#board #startup \.grp\.is-gone \.grp__chapter\s*\{\s*display:\s*block;\s*\}/,
    'environment CSS keeps #startup .grp__chapter visible when .is-gone');
  assert.match(card._extraEl.innerHTML, /这块没存下来，连上后补上。/);
  assert.match(card._extraEl.innerHTML, /class="env-boot-cta" href="\/live\/startup\/">前往自启动页/);

  // Unfinished scan shows tried/listed/schedule/next notice without losing CTA
  env.setOffline(false);
  startupWatch.cbs.data({
    scope: '每日盘查。本轮盘查未完成',
    attempted_at: '2026-12-25T00:05:00+08:00',
    items: [{ total: 359, observed: 280, disabled: 45, not_run: 0, unconfirmed: 34, failed: 0, checked_at: '2026-12-24T00:58:00+08:00' }],
  }, { viewer: { kind: 'public' } });
  assert.equal(card.classList.contains('is-gone'), false);
  assert.match(card._extraEl.innerHTML, /12\u201125\u00a000:05 这一轮没查完/);
  assert.match(card._extraEl.innerHTML, /列的是 12\u201124\u00a000:58 那一轮/);
  assert.match(card._extraEl.innerHTML, /每天零点后查一次/);
  assert.match(card._extraEl.innerHTML, /class="env-boot-cta" href="\/live\/startup\/">前往自启动页/);
});

function loadStartup({ getHandler } = {}) {
  const els = new Map();
  const getEl = id => {
    if (!els.has(id)) {
      const e = fakeEl('div', id);
      e._bodyEl = fakeEl('div');
      els.set(id, e);
    }
    return els.get(id);
  };
  const watched = [];
  const auto = makeAutomaticClient();
  const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  const LiveUI = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    sp: s => String(s ?? ''),
    html: (el, v) => { if (el) el.innerHTML = v; },
    date: at => dateFmt.format(new Date(at)).slice(5),
    time: at => timeFmt.format(new Date(at)),
    offline: () => false,
    offlineCardText: () => '这块没存下来，连上后补上。',
    waitWord: '正在读',
    waitCell: w => `<span class="wait">${w || '正在读'}</span>`,
    busyHtml: () => '<span class="wait">正在读</span>',
    waitMissing: () => '待补读数',
    dottedParts: parts => parts.filter(Boolean).join(' · '),
    you: v => v === 'owner' ? '你' : '本人',
    reading: () => ({ set() {}, done() {} }),
    ghost: { card: () => '', rows: () => '' },
    topbar: () => ({ set() {} }),
    restoreBack() {},
    blockNote() {},
    near: (_el, fn) => fn(),
    list() {},
  };
  const groupsBox = getEl('groups-box');
  const wrapEl = fakeEl('div');
  groupsBox.querySelector = sel => sel === ':scope > .su-groups' || sel === '.su-groups' ? wrapEl : sel === '.su-sub' ? fakeEl('p') : null;
  const createdGroupEls = {};
  const document = {
    body: fakeEl('body'),
    getElementById: getEl,
    createElement(tag) {
      const el = fakeEl(tag);
      const nEl = fakeEl('span'), stEl = fakeEl('span'), listEl = fakeEl('div');
      el.querySelector = sel => ({ '.su-bar__n': nEl, '.su-bar__state': stEl, '.su-list': listEl })[sel] || null;
      el._listEl = listEl;
      return el;
    },
    querySelector: sel => sel === '[data-back]' ? fakeEl('a') : null,
    querySelectorAll: () => [],
  };
  const origAppend = wrapEl.append.bind(wrapEl);
  wrapEl.append = (...nodes) => {
    nodes.forEach(n => { if (n?.dataset?.group) createdGroupEls[n.dataset.group] = n; });
    origAppend(...nodes);
  };
  const window = {
    LiveUI, LiveLight: { add() {}, offline() {}, lightUp() {} },
    Live: { ...auto, watch(resource, query, cbs) { watched.push({ resource, query, cbs }); return { stop() {} }; }, get: getHandler || (async () => null) },
  };
  vm.runInNewContext(read('live/startup/page.js'), {
    window, document, location: { search: '' }, URLSearchParams, Intl, Date, Math, Number, String, Array, Object, Set, Map, RegExp,
    requestAnimationFrame: fn => fn(),
  });
  return { watched, getEl, createdGroupEls };
}

test('startup 页将 39 Codex 前台与 40 Google Drive 并入对应启动行且不重复', () => {
  const su = loadStartup();
  const summaryWatch = su.watched.find(w => w.query?.section === 'startup_summary');
  assert.ok(summaryWatch);

  const codexRow = {
    name: 'Codex', raw_name: 'OpenAI.Codex!App', enabled: 'mixed', launch_state: 'observed',
    sources: [
      { source: 'startup_folder', name: 'ChatGPT 开机前台', raw_name: 'ChatGPT 开机前台.lnk', enabled: 'enabled' },
      { source: 'service', raw_name: 'CodexSandboxService', trigger: 'boot', enabled: 'enabled' },
      { source: 'packaged_app', name: 'Codex', raw_name: 'OpenAI.Codex!App', enabled: 'disabled' },
    ],
  };
  const dupCodexRow = {
    name: 'Codex (duplicate)', raw_name: 'OpenAI.Codex!App', enabled: 'enabled', launch_state: 'observed',
    sources: [{ source: 'packaged_app', name: 'Codex', raw_name: 'OpenAI.Codex!App', enabled: 'enabled' }],
  };
  const driveRow = {
    name: 'Google Drive', raw_name: 'GoogleDriveFS', enabled: 'enabled', launch_state: 'observed',
    sources: [{ source: 'registry_run', name: 'GoogleDriveFS', raw_name: 'GoogleDriveFS', enabled: 'enabled' }],
  };

  summaryWatch.cbs.data({
    items: [{
      total: 359, observed: 289, disabled: 45, not_run: 5, unconfirmed: 18, failed: 2,
      checked_at: '2026-12-25T00:58:00+08:00', boot_at: '2026-12-25T00:10:00+08:00',
      important: { own: [], common: [codexRow, dupCodexRow] },
      groups: [{ id: 'own', total: 10, enabled_unconfirmed: 0, attention: 0 }, { id: 'other', total: 20, enabled_unconfirmed: 0, attention: 0 }],
    }],
    automatic_results: {
      '39': { state: 'ok', at: '2026-12-25T00:12:00+08:00', detail: '名字是旧的，实际是 Codex；12-25 00:12 开机后把 Codex 调到前台' },
      '40': { state: 'missing', detail: '主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己', registration_count: 2 },
    },
  }, { viewer: { kind: 'public' } });

  const impHtmlBeforeDrive = su.getEl('important-box').innerHTML;
  assert.equal((impHtmlBeforeDrive.match(/class="su-auto"/g) || []).length, 1, '39 is rendered exactly once without duplicating');
  assert.match(impHtmlBeforeDrive, /窗口调到前台：上次 00:12 · 正常/);
  assert.doesNotMatch(impHtmlBeforeDrive, /名字是旧的|上次 00:12.*12-25 00:12/);
  assert.match(impHtmlBeforeDrive, /title="ChatGPT 开机前台.lnk">启动文件夹快捷方式.*启用.*<br>.*title="CodexSandboxService">沙盒服务.*登录前启动.*<br>.*title="OpenAI.Codex!App">应用自带启动项.*停用/);
  // Before any Google Drive row exists in loaded items, 40 renders as registered-only fallback note
  assert.match(impHtmlBeforeDrive, /data-automatic-fallback="40"/);
  assert.match(impHtmlBeforeDrive, /Google Drive<\/b> · 只登记、没回报结果 — 主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己/);
  assert.doesNotMatch(impHtmlBeforeDrive, /data-automatic-fallback="39"/);

  const otherWatch = su.watched.find(w => w.query?.section === 'startup_other');
  assert.ok(otherWatch);
  otherWatch.cbs.data({ items: [driveRow], total: 1 }, { viewer: { kind: 'public' } });
  const otherHtml = su.createdGroupEls.other._listEl.innerHTML;
  assert.equal((otherHtml.match(/class="su-auto"/g) || []).length, 1, '40 is rendered once on Google Drive row');
  assert.match(otherHtml, /主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己/);
  // Once matching Google Drive row arrives, the fallback note disappears automatically
  assert.doesNotMatch(su.getEl('important-box').innerHTML, /data-automatic-fallback="40"/);
});

test('startup 页在缺少匹配行、缺少 automatic_results 以及翻页后出现更高优先级行时行为正确', async () => {
  const page2Row = {
    foreground_result_id: '39', launch_evidence: 'shell_login', launch_text: '只确认启动记录，调到前台的结果另列',
    name: 'ChatGPT 开机前台', raw_name: 'ChatGPT 开机前台.lnk', enabled: 'enabled', launch_state: 'observed',
    sources: [{ source: 'startup_folder', name: 'ChatGPT 开机前台', raw_name: 'ChatGPT 开机前台.lnk', enabled: 'enabled', launch_evidence: 'shell_login' }],
  };
  let resolveNext;
  const su = loadStartup({
    getHandler: async (_res, q) => q?.cursor === 'p2'
      ? new Promise(r => { resolveNext = () => r({ data: { items: [page2Row], total: 6, next: null }, meta: { viewer: { kind: 'public' } } }); })
      : null,
  });
  const summaryWatch = su.watched.find(w => w.query?.section === 'startup_summary');

  summaryWatch.cbs.data({
    items: [{ important: { own: [page2Row], common: [] }, groups: [] }],
    automatic_results: { '39': { state: 'error', detail: '两分钟里没能调到前台' } },
  }, { viewer: { kind: 'public' } });
  const missed = su.getEl('important-box').innerHTML;
  assert.match(missed, /两分钟内没确认调到前台/);
  assert.doesNotMatch(missed, /开机时没起来/);
  assert.match(missed, /调到前台：.*两分钟内没确认调到前台[\s\S]*su-now--ok[\s\S]*进程已启动/);
  assert.match(missed, /只确认启动记录，调到前台的结果另列/);
  summaryWatch.cbs.data({
    items: [{ boot_at: '2026-12-25T12:39:00+08:00', important: { own: [page2Row], common: [] }, groups: [] }],
    automatic_results: { '39': { state: 'error', at: '2026-12-23T12:42:00+08:00', detail: '前台验证超时；名字是旧的，实际是 Codex' } },
  }, { viewer: { kind: 'owner' } });
  const past = su.getEl('important-box').innerHTML;
  assert.match(past, /本次开机前.*两分钟内没确认调到前台.*su-now--ok.*进程已启动/s);
  assert.doesNotMatch(past, /名字是旧的|su-now--bad/);

  // (b) automatic_results undefined -> clean render with zero .su-auto and zero fallback notes
  const plainRow = { name: 'Plain App', raw_name: 'PlainApp', enabled: 'enabled', launch_state: 'observed', sources: [{ source: 'registry_run', name: 'Plain App', raw_name: 'PlainApp', enabled: 'enabled' }] };
  summaryWatch.cbs.data({
    items: [{
      total: 10, observed: 8, disabled: 2, not_run: 0, unconfirmed: 0, failed: 0,
      checked_at: '2026-12-25T00:58:00+08:00', boot_at: '2026-12-25T00:10:00+08:00',
      important: { own: [plainRow], common: [] },
      groups: [{ id: 'own', total: 6, enabled_unconfirmed: 0, attention: 0 }],
    }],
  }, { viewer: { kind: 'public' } });
  assert.doesNotMatch(su.getEl('important-box').innerHTML, /su-auto|data-automatic-fallback/);

  // (a) 39 & 40 present with ZERO matching rows -> both show clean fallback notes
  summaryWatch.cbs.data({
    items: [{
      total: 359, observed: 289, disabled: 45, not_run: 5, unconfirmed: 18, failed: 2,
      checked_at: '2026-12-25T00:58:00+08:00', boot_at: '2026-12-25T00:10:00+08:00',
      important: { own: [plainRow], common: [] },
      groups: [{ id: 'own', total: 6, enabled_unconfirmed: 0, attention: 0 }],
    }],
    automatic_results: {
      '39': { state: 'ok', at: '2026-12-25T00:12:00+08:00', detail: '名字是旧的，实际是 Codex；12-25 00:12 开机后把 Codex 调到前台' },
      '40': { state: 'missing', detail: '主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己', registration_count: 2 },
    },
  }, { viewer: { kind: 'public' } });
  assert.match(su.getEl('important-box').innerHTML, /data-automatic-fallback="39"/);
  assert.match(su.getEl('important-box').innerHTML, /data-automatic-fallback="40"/);

  // (c) important initially holds lower-precedence OpenAI.Codex!App; own pagination loads higher-precedence ChatGPT 开机前台
  const lowerCodexRow = {
    name: 'Codex', raw_name: 'OpenAI.Codex!App', enabled: 'enabled', launch_state: 'observed',
    sources: [{ source: 'packaged_app', name: 'Codex', raw_name: 'OpenAI.Codex!App', enabled: 'enabled' }],
  };
  summaryWatch.cbs.data({
    items: [{
      total: 359, observed: 289, disabled: 45, not_run: 5, unconfirmed: 18, failed: 2,
      checked_at: '2026-12-25T00:58:00+08:00', boot_at: '2026-12-25T00:10:00+08:00',
      important: { own: [], common: [lowerCodexRow] },
      groups: [{ id: 'own', total: 6, enabled_unconfirmed: 0, attention: 0 }],
    }],
    automatic_results: {
      '39': { state: 'ok', at: '2026-12-25T00:12:00+08:00', detail: '名字是旧的，实际是 Codex；12-25 00:12 开机后把 Codex 调到前台' },
      '40': { state: 'missing', detail: '主机有两条启动登记；挂上没有、同步没有，看 Google Drive 自己', registration_count: 2 },
    },
  }, { viewer: { kind: 'public' } });
  assert.equal((su.getEl('important-box').innerHTML.match(/class="su-auto"/g) || []).length, 1);

  const ownWatch = su.watched.find(w => w.query?.section === 'startup_own');
  assert.ok(ownWatch);
  const filler = Array.from({ length: 5 }, (_, i) => ({
    name: `Task ${i}`, raw_name: `Task${i}`, enabled: 'enabled', launch_state: 'observed',
    sources: [{ source: 'scheduled_task', name: `Task ${i}`, raw_name: `Task${i}`, enabled: 'enabled' }],
  }));
  ownWatch.cbs.data({ items: filler, total: 6, next: 'p2' }, { viewer: { kind: 'public' } });

  // Simulate user clicking "再看剩下 1 项" on own -> triggers fill('own') loading page2Row
  const moreBtn = { dataset: { groupMore: 'own' }, value: '1', disabled: false };
  su.getEl('groups-box').dispatch('click', { target: { closest: sel => sel === '[data-group-more]' ? moreBtn : null } });
  assert.ok(resolveNext, 'fill(own) requested cursor p2');
  resolveNext();
  await new Promise(r => setImmediate(r));

  const ownHtml = su.createdGroupEls.own._listEl.innerHTML;
  const impHtmlAfter = su.getEl('important-box').innerHTML;
  assert.equal((ownHtml.match(/class="su-auto"/g) || []).length, 1, '39 moves onto higher-precedence ChatGPT 开机前台 in own');
  assert.equal((impHtmlAfter.match(/class="su-auto"/g) || []).length, 0, '39 is cleared from important-box so it never duplicates');
  assert.match(impHtmlAfter, /data-automatic-fallback="40"/, '40 fallback remains intact');
});

function loadLaptop() {
  const els = new Map();
  const page = fakeEl('section', 'laptop');
  page._metrics = {};
  els.set('laptop', page);
  const apps = fakeEl('tbody', 'laptop-apps');
  apps.closest = () => fakeEl('table');
  els.set('laptop-apps', apps);
  const title = fakeEl('h2', 'laptop-apps-title'), sort = fakeEl('small');
  sort.previousSibling = { nodeValue: '正在跑的程序 ' };
  title.querySelector = sel => sel === 'small' ? sort : null;
  els.set(title.id, title);
  const toggle = fakeEl('button', 'laptop-remote-toggle');
  toggle.firstChild = { nodeValue: '查看各入口' };
  els.set('laptop-remote-toggle', toggle);
  const getEl = id => {
    if (!els.has(id)) els.set(id, fakeEl('div', id));
    return els.get(id);
  };
  let linkCb = null;
  const auto = makeAutomaticClient();
  const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  const LiveUI = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    html: (el, v) => { if (el) el.innerHTML = v; },
    date: at => dateFmt.format(new Date(at)).slice(5),
    time: at => timeFmt.format(new Date(at)),
    minutes: m => `${m} 分钟`,
    waitWord: '正在读',
    waitCell: () => '<span>正在读</span>',
    waitMissing: () => '待补读数',
    offlineCardText: () => '这块没存下来',
    fieldHtml: v => String(v ?? ''),
    cutoffStamp: auto.automaticTime,
    laptopClock: () => Date.parse('2026-12-25T10:00:00+08:00'),
    laptopConnection: x => x,
    laptopUnavailableText: () => '',
    laptopOfflineSince: () => '',
    topbar: () => ({ set() {} }),
    restoreBack() {},
  };
  const window = {
    LiveUI,
    Live: {
      ...auto,
      watch(_res, _q, cbs) { linkCb = cbs.link; },
      get: async () => null,
    },
  };
  const document = {
    getElementById: getEl,
    createElement: tag => fakeEl(tag),
    querySelector: sel => sel === '[data-back]' ? fakeEl('a') : null,
  };
  vm.runInNewContext(read('live/laptop/page.js'), {
    window, document, Intl, Date, Math, Number, String, Array, Object, Map, RegExp,
  });
  return { deliver: state => linkCb(state), getEl, page };
}

test('laptop 页承接 30 号笔记本键盘灯状态且不污染远程入口未回应计数', () => {
  const lp = loadLaptop();
  const baseDevice = {
    id: 'secondary_laptop', state: 'online', observed_at: '2026-12-25T09:59:00+08:00',
    at: '2026-12-25T09:59:00+08:00', boot_at: '2026-12-25T08:00:00+08:00',
    rule_version: 'E692', desktop_rule_version: 'E692', reboot_pending: false,
    processes: [],
  };
  const baseRemote = [{ id: 'secondary-mcp', state: 'online', authenticated_at: '2026-12-25T09:59:00+08:00', at: '2026-12-25T09:59:00+08:00' }];

  // Case 1: 30 is missing, only 10 is missing among remote entries -> remote count must stay 1 (NOT 2!)
  lp.deliver({
    viewer: { kind: 'public' },
    data: {
      devices: [baseDevice],
      remote: baseRemote,
      automatic_results: {
        '10': { state: 'missing', detail: '通道未回报' },
        '30': { state: 'missing', detail: '登录时运行 · 灯有没有亮没回报' },
      },
    },
  });
  assert.match(lp.page._metrics.remote.textContent, /另有 1 个远程入口没回应/, '30 must not pollute missingEntries count');
  assert.match(lp.getEl('laptop-notes').textContent, /没有要注意的/);
  assert.match(lp.getEl('laptop-notes').innerHTML, /data-automatic-result="30"/);
  assert.match(lp.getEl('laptop-notes').textContent, /笔记本键盘灯.*灯有没有亮没回报/);

  // Case 2: 30 is ok -> green .laptop-ok dot, keeps 没有要注意的
  lp.deliver({
    viewer: { kind: 'public' },
    data: {
      devices: [baseDevice],
      remote: baseRemote,
      automatic_results: { '30': { state: 'ok', at: '2026-12-25T08:02:00+08:00' } },
    },
  });
  assert.doesNotMatch(lp.page._metrics.remote.textContent, /另有 .* 个远程入口没回应/);
  assert.match(lp.getEl('laptop-notes').innerHTML, /class="laptop-ok" data-automatic-result="30"/);
  assert.match(lp.getEl('laptop-notes').textContent, /上次 08:02/);

  // Case 3: 30 is error -> amber .laptop-alert dot, suppresses 没有要注意的
  lp.deliver({
    viewer: { kind: 'public' },
    data: {
      devices: [baseDevice],
      remote: baseRemote,
      automatic_results: { '30': { state: 'error', at: '2026-12-25T08:02:00+08:00', detail: '本次登录灯光初始化失败' } },
    },
  });
  assert.doesNotMatch(lp.getEl('laptop-notes').textContent, /没有要注意的/);
  assert.match(lp.getEl('laptop-notes').innerHTML, /class="laptop-alert" data-automatic-result="30"/);
  assert.match(lp.getEl('laptop-notes').textContent, /本次登录灯光初始化失败/);
  assert.doesNotMatch(lp.getEl('laptop-notes').textContent, /开机时没起来/);
});

test('日用软件临时失败保留名单，明确撤回清除名单和日用观察，冷开撤回也结束等待', async () => {
  const { watched, getEl } = loadEnvironment();
  const section = name => watched.find(w => w.query?.section === name).cbs;
  const daily = section('software_versions'), viewer = { kind: 'owner' };
  section('software').data({ items: [], total: 0 }, { viewer });
  const panel = () => getEl('daily-software').innerHTML, monitor = () => getEl('monitor').innerHTML;
  for (const status of [410, 404]) {
    const { live, calls, env } = harness('environment/', true);
    // 本例专测源站名单的保留与撤回，独立的备用目录请求不能消费下一笔源站回包。
    const origin = env.fetch;
    env.fetch = (url, init) => String(url).includes('.oss.') ? Promise.resolve(new Response(null, { status: 503 })) : origin(url, init);
    const resource = 'projects/pcconfig/records', query = { section: 'software_versions' };
    live.watch(resource, query, daily);
    const send = async response => {
      const done = live.get(resource, query);
      calls.shift().resolve(response);
      await done;
    };
    const missing = () => Response.json({ error: 'live_missing' }, { status });
    await send(missing());
    assert.match(panel(), /已不可用/);
    await send(Response.json({ viewer, at: new Date().toISOString(), seq: 1, rev: '1',
      data: { items: [{ name: '示例应用', version: '1.0' }] } }));
    await send(Response.json({}, { status: 503 }));
    assert.match(panel(), /示例应用/);
    assert.match(monitor(), /1 日用观察/);
    await send(missing());
    assert.match(panel(), /已不可用/);
    assert.doesNotMatch(panel(), /示例应用/);
    assert.doesNotMatch(monitor(), /日用观察/);
  }
});
