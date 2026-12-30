import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

function slice(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `missing slice: ${from} .. ${to}`);
  return src.slice(a, b);
}

// Lightweight DOM model supporting querySelector, cloneNode, hidden, children, append/prepend/after/replaceChildren,
// dataset, classList, getBoundingClientRect — accurate enough to execute real fitCard / measurePreview /
// balanceDesktopCards / renderChats / chatPreviewRows without mocking away any DOM logic.
function makeDom() {
  class El {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.dataset = {};
      this.style = {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, v); },
        getPropertyValue(k) { return this._props.get(k) || ''; },
        removeProperty(k) { this._props.delete(k); },
      };
      this.hidden = false;
      this.open = false;
      this.href = '';
      this.id = '';
      this._attrs = new Map();
      this._classes = new Set();
      this._innerHTML = '';
      this.classList = {
        add: (...c) => c.forEach(x => x && this._classes.add(x)),
        remove: (...c) => c.forEach(x => this._classes.delete(x)),
        contains: x => this._classes.has(x),
        toggle: (x, f) => (f === undefined ? !this._classes.has(x) : f) ? (this._classes.add(x), true) : (this._classes.delete(x), false),
      };
    }
    get className() { return [...this._classes].join(' '); }
    set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get innerHTML() { return this._innerHTML; }
    set innerHTML(v) { this._innerHTML = String(v ?? ''); }
    get textContent() { return this._innerHTML.replace(/<[^>]*>/g, ''); }
    setAttribute(k, v) {
      this._attrs.set(k, String(v));
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = String(v);
      }
    }
    getAttribute(k) { return this._attrs.get(k) ?? null; }
    removeAttribute(k) { this._attrs.delete(k); }
    matches(sel) {
      return sel.split(',').some(part => {
        const s = part.trim();
        if (s === '[hidden]') return this.hidden;
        if (s.startsWith('.')) return this._classes.has(s.slice(1));
        if (s.startsWith('[data-part="')) return this.dataset.part === s.slice(12, -2);
        return false;
      });
    }
    closest(sel) {
      for (let n = this; n; n = n.parentElement) if (n.matches(sel)) return n;
      return null;
    }
    remove() {
      if (!this.parentElement) return;
      const list = this.parentElement.children;
      const idx = list.indexOf(this);
      if (idx >= 0) list.splice(idx, 1);
      this.parentElement = null;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        n.remove();
        n.parentElement = this;
        this.children.push(n);
      }
    }
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (!n) continue;
        n.remove();
        n.parentElement = this;
        this.children.unshift(n);
      }
    }
    after(...nodes) {
      if (!this.parentElement) return;
      const list = this.parentElement.children;
      let idx = list.indexOf(this);
      for (const n of nodes) {
        if (!n) continue;
        n.remove();
        idx = list.indexOf(this);
        n.parentElement = this.parentElement;
        list.splice(idx + 1, 0, n);
      }
    }
    replaceChildren(...nodes) {
      for (const c of [...this.children]) c.parentElement = null;
      this.children = [];
      this.append(...nodes);
    }
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const list = this.parentElement.children;
      const idx = list.indexOf(this);
      return idx >= 0 ? list[idx + 1] || null : null;
    }
    contains(target) {
      for (let n = target; n; n = n.parentElement) if (n === this) return true;
      return false;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const c of node.children) {
          if (sel === '[data-part]' && c.dataset.part != null) out.push(c);
          else if (sel === '.chat-preview__toggle' && c._classes.has('chat-preview__toggle')) out.push(c);
          else if (sel === 'details[open]' && c.tagName === 'DETAILS' && c.open) out.push(c);
          else if (sel === '.rows' && c._classes.has('rows')) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      if (sel.startsWith('[data-part="')) {
        const key = sel.slice(12, -2);
        return this.querySelectorAll('[data-part]').find(el => el.dataset.part === key) || null;
      }
      if (sel === '.card__body > a.more') {
        const body = this.children.find(c => c._classes.has('card__body')) || this;
        return body.children.find(c => c.tagName === 'A' && c._classes.has('more')) || null;
      }
      return this.querySelectorAll(sel)[0] || null;
    }
    cloneNode(deep = false) {
      const copy = new El(this.tagName);
      copy.id = this.id;
      copy.className = this.className;
      copy.dataset = { ...this.dataset };
      copy.hidden = this.hidden;
      copy.open = this.open;
      copy.href = this.href;
      copy._innerHTML = this._innerHTML;
      copy._fixedHeight = this._fixedHeight;
      if (deep) for (const c of this.children) copy.append(c.cloneNode(true));
      return copy;
    }
    // Realistic pixel height model: hidden elements = 0px, .part = 28px, each visible chat row = 58px,
    // a.more / summary = 32px, empty notice = 34px, card base chrome = 84px.
    getBoundingClientRect() {
      if (this._fixedHeight != null) return { height: this._fixedHeight, top: 0, bottom: this._fixedHeight };
      if (this.id === 'chats') {
        let h = 84;
        const body = this.children[0] || this;
        for (const el of body.children) {
          if (el.hidden) continue;
          if (el._classes.has('part')) h += 28;
          else if (el._classes.has('rows')) h += el.children.filter(r => !r.hidden).length * 58;
          else if (el._classes.has('chat-empty')) h += 34;
          else if (el._classes.has('more') || el.tagName === 'DETAILS') h += 32;
        }
        return { height: h, top: 0, bottom: h };
      }
      return { height: 0, top: 0, bottom: 0 };
    }
  }
  return { El };
}

function buildL1Harness(nowIso = '2026-12-30T11:30:00+08:00', viewerKind = 'public') {
  const { El } = makeDom();
  const l1Src = read('site-v2/live/l1.js');
  const waitSrc = read('site-v2/live/_lib/live-wait.js');
  const uiSrc = read('site-v2/live/_lib/live-ui.js');
  const draw10Src = read('site-v2/live/chats/draw10.js');

  const fixedNow = Date.parse(nowIso);
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return fixedNow; }
  }

  // Load real LiveWait + LiveUI + draw10 (chatFields + draw10)
  const uiWindow = { Live: { clock: () => nowIso, stamp: v => v, offline: () => false } };
  const uiDoc = {
    documentElement: { childNodes: [], classList: { contains: () => false } },
    addEventListener() {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const uiSandbox = {
    window: uiWindow,
    document: uiDoc,
    location: { pathname: '/live/', search: '', origin: 'https://wly0829.cn' },
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    MutationObserver: class { observe() {} },
    queueMicrotask: () => {},
    Date: FakeDate,
    Intl, URL, URLSearchParams, Map, Set, Array, Object, Number, Math, JSON, RegExp, String, Boolean, Error,
  };
  for (const s of [waitSrc, uiSrc, draw10Src]) vm.runInNewContext(s, uiSandbox);
  const U = uiWindow.LiveUI;

  // Build real DOM skeleton matching SHELL.chats + sibling cards for balanceDesktopCards
  const makeChatsCard = () => {
    const card = new El('article');
    card.id = 'chats';
    const body = new El('div');
    body.className = 'card__body';
    card.append(body);
    const p = {};
    const add = (tag, part, cls = '', hidden = false) => {
      const el = new El(tag);
      el.dataset.part = part;
      if (cls) el.className = cls;
      el.hidden = hidden;
      body.append(el);
      p[part] = el;
      return el;
    };
    add('p', 'head', 'card__head');
    add('p', 'gap', 'row__sub', true);
    add('p', 'status', 'row__sub', true);
    add('p', 'background', 'row__sub chat-background', true);
    add('div', 'sources', '', true);
    add('span', 'working-label', 'part', true);
    add('ul', 'working', 'rows');
    add('span', 'waiting-label', 'part', true);
    add('ul', 'waiting', 'rows');
    add('span', 'stopped-label', 'part', true);
    add('ul', 'stopped', 'rows');
    add('p', 'empty', 'row__sub chat-empty', true);
    add('span', 'done-label', 'part', true);
    add('ul', 'done', 'rows');
    const details = add('details', 'recent-more', '', true);
    const rest = new El('ul');
    rest.className = 'rows';
    rest.dataset.part = 'recent-rest';
    details.append(rest);
    p['recent-rest'] = rest;
    add('a', 'more', 'more', true);
    return { card, p };
  };

  const { card: chatsCard, p: chatsParts } = makeChatsCard();
  const leftCol = new El('div'), rightCol = new El('div');
  const rightFiller = new El('article');
  rightFiller.id = 'computer';
  rightFiller._fixedHeight = 650;
  leftCol.append(chatsCard);
  rightCol.append(rightFiller);

  // Stub cards for other cardGroups keys (empty so balancing focuses purely on chats)
  const stubCard = id => {
    const c = new El('article');
    c.id = id;
    const m = new El('ul'); m.dataset.part = 'main'; m.className = 'rows';
    const more = new El('a'); more.dataset.part = 'more'; more.className = 'more'; more.hidden = true;
    c.append(m, more);
    return { c, p: { main: m, more } };
  };
  const needsS = stubCard('needs'), tasksS = stubCard('tasks'), backupsS = stubCard('backups'), autoS = stubCard('automation');

  const cards = { chats: chatsCard, needs: needsS.c, tasks: tasksS.c, backups: backupsS.c, automation: autoS.c, computer: rightFiller };
  const parts = { chats: chatsParts, needs: needsS.p, tasks: tasksS.p, backups: backupsS.p, automation: autoS.p };

  const paintList = (ul, rows) => {
    const existing = new Map(ul.children.map(el => [el.dataset.key, el]));
    const next = rows.map(r => {
      let li = existing.get(r.key);
      if (!li) {
        li = new El('li');
        li.dataset.key = r.key;
      }
      li.className = r.cls || 'row';
      li.innerHTML = r.html || '';
      return li;
    });
    ul.replaceChildren(...next);
  };

  const snippet = [
    `const previewRange = { needs: [3, 5], active: [3, 5], done: [1, 5], tasks: [0, 5], backups: [1, 3], autoWaiting: [0, 7], projectChanges: [3, 5], projectGroup: [5, 5] };`,
    `const cardGroups = { needs: ['needs'], chats: ['active', 'done'], tasks: ['tasks'], backups: ['backups'], automation: ['autoWaiting'] };`,
    `const defaultCounts = Object.fromEntries(Object.entries(previewRange).map(([id, [, max]]) => [id, max]));`,
    `const alignTolerance = 8, maxBalancePadding = 56;`,
    `const narrowBoard = { matches: false };`,
    `let home = {}, at = ${JSON.stringify(nowIso)}, source = 'net', lastState = { now: ${JSON.stringify(nowIso)}, offline: false };`,
    `let viewer = ${JSON.stringify(viewerKind)}, addressKind = ${JSON.stringify(viewerKind)};`,
    `let pendingChats = null, homeVisitorAt = null;`,
    `const addressed = text => addressKind === 'public' ? sp(text).replaceAll('你', '本人') : text;`,
    `const route = p => p; const href = id => '/live/' + id + '/';`,
    `const keepWord = w => '<span class="l1-unit">' + esc(w) + '</span>';`,
    `const fittedLine = (html, style = '') => '<span style="display:inline-block">' + html + '</span>';`,
    `const wrapPhrases = items => items.filter(Boolean).map(x => typeof x === 'string' ? x : x.html).filter(Boolean).join(' · ');`,
    `const join = list => list.filter(Boolean).map(sp).join(' · ');`,
    `const textPhrases = list => wrapPhrases(list.filter(Boolean).map(t => esc(sp(t))));`,
    `const lamp = () => '<span class="lamp"></span>';`,
    `const title = (it, text) => '<a class="row__title" href="/live/chat/?id=' + esc(it.id) + '">' + esc(text) + '</a>';`,
    `const paintHTML = (el, html) => { el.innerHTML = html; };`,
    `const paintChatHead = html => { parts.chats.head.innerHTML = html; };`,
    `const day = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(value));`,
    `const timed = value => Number.isFinite(Date.parse(value));`,
    `const blockAt = d => Object.hasOwn(d || {}, 'source_at') ? d.source_at : d?.at;`,
    slice(l1Src, 'const recordStamp =', 'const reconnecting ='),
    `const chatHistoryReady = d => Number.isInteger(d?.board?.columns?.archived?.total) || [d, d?.last_counts].some(s => s?.done72 != null && timed(s.window?.to));`,
    `const cardWarming = () => false;`,
    `const hasCardData = (id, d) => !!(d && (d.board?.columns || d.running != null || d.done72 != null || d.active?.length || d.recent?.length));`,
    `const isLower = (o, k) => o?.lower_bound === true || o?.q === 'partial';`,
    `const quantity = (o, k) => String(o?.[k] ?? '');`,
    `const readStateText = () => '没读到';`,
    `const emptyCard = (id) => { cards[id].classList.add('card--empty'); };`,
    `const balanceCalls = [];`,
    `const balanceHome = () => { balanceCalls.push(true); };`,
    `const sizeChatReplies = () => false;`,
    slice(l1Src, 'let shown = defaultCounts', 'const expandedReplies = new Set();'),
    `const expandedReplies = new Set();`,
    slice(l1Src, 'function fitCard(', 'function applyCounts('),
    slice(l1Src, 'function applyCounts(', 'function applyBalancedCounts('),
    slice(l1Src, 'function compactMore(', 'function readStateText('),
    slice(l1Src, 'const metaJoin =', 'function renderChatSources('),
    slice(l1Src, 'function renderChatSources(', 'let homeVisitorAt;'),
    slice(l1Src, 'const homeReadingNow =', '// —— 电脑、手机两张卡'),
    `({ renderChats, fitCard, applyCounts, balanceDesktopCards, previewGroups, chatPreviewRows, chatRow, chatWhen, chatEvent,
        setViewer: v => { viewer = v; addressKind = v; },
        getState: () => ({ shown, chatMode, chatActiveTotal, chatStoppedTotal, chatAllZero }),
        setRightHeight: h => { rightFiller._fixedHeight = h; } })`,
  ].join('\n');

  const ctx = vm.createContext({
    window: {
      LiveUI: U,
      Live: uiWindow.Live,
      LiveBatchHome: { backgroundRunning: () => null },
    },
    U,
    esc: U.esc,
    sp: U.sp,
    cards,
    parts,
    rightFiller,
    columns: [leftCol, rightCol],
    paintList,
    $: () => null,
    document: { activeElement: null },
    navigator: { maxTouchPoints: 0 },
    screen: { width: 1920, height: 1080 },
    getComputedStyle: () => ({ width: '560px', rowGap: '20px' }),
    Date: FakeDate,
    Intl, Map, Set, Array, Object, Number, Math, JSON, RegExp, String, Boolean, parseFloat,
  });

  const api = vm.runInContext(snippet, ctx);
  return { api, U, cards, parts, chatsCard, chatsParts, leftCol, rightCol };
}

function makeChat(id, overrides = {}) {
  return {
    id,
    title: `对话 ${id}`,
    model: 'Claude Opus 5.5',
    software: 'claude',
    state: 'running',
    status_kind: 'running',
    sort_at: '2026-12-30T11:25:00+08:00',
    at: '2026-12-30T11:25:00+08:00',
    elapsed_seconds: 197,
    ...overrides,
  };
}

function makeBoard({ working = [], waiting = [], stopped = [], archived = [], workingTotal, waitingTotal, stoppedTotal, archivedTotal, quotaExhausted = 0, done72, runningSample } = {}) {
  const nowIso = '2026-12-30T11:30:00+08:00';
  return {
    at: nowIso,
    source_at: nowIso,
    ...(done72 !== undefined ? { done72, window: { to: nowIso } } : { done72: archived.length, window: { to: nowIso } }),
    ...(runningSample !== undefined ? { running_sample: runningSample } : {}),
    board: {
      as_of: nowIso,
      quota_exhausted: quotaExhausted,
      columns: {
        working: { total: workingTotal ?? working.length, items: working },
        waiting: { total: waitingTotal ?? waiting.length, items: waiting },
        stopped: { total: stoppedTotal ?? stopped.length, items: stopped },
        archived: { total: archivedTotal ?? archived.length, items: archived },
      },
    },
  };
}

const visibleKeys = ul => ul.children.filter(r => !r.hidden).map(r => r.dataset.key);

test('Track 6 sync: KINDS places login_failed & quota_exhausted in stopped with exact Chinese labels & styles', () => {
  const { U, api, chatsParts } = buildL1Harness();
  const { KINDS } = U.chatFields;
  assert.equal(KINDS.login_failed.col, 'stopped');
  assert.equal(KINDS.login_failed.tone, 'yellow');
  assert.equal(KINDS.login_failed.label, '登录失效 · 等你重登');
  assert.equal(KINDS.login_failed.verb, '起登录失效');

  assert.equal(KINDS.quota_exhausted.col, 'stopped');
  assert.equal(KINDS.quota_exhausted.tone, 'orange');
  assert.equal(KINDS.quota_exhausted.label, '额度用完');
  assert.equal(KINDS.quota_exhausted.verb, '起额度用完');

  // Header must merge quota_exhausted into 停下没归档 — NEVER bogus 在干 0（其中额度用完 1） or duplicate wording
  api.renderChats(makeBoard({
    working: [],
    waiting: [],
    stopped: [makeChat('q1', { state: 'failed', status_kind: 'quota_exhausted', quota_window: 'five_hour' })],
    quotaExhausted: 1,
    runningSample: { n: 0, at: '2026-12-30T11:30:00+08:00', q: 'ok' },
  }));
  const headText = chatsParts.head.textContent;
  assert.doesNotMatch(headText, /在干\s*0（其中额度用完/);
  assert.match(headText, /停下没归档\s*1（其中额度用完\s*1）/);
  assert.equal(headText.split('额度用完').length - 1, 1, 'quota wording must appear once, no duplicate');

  // Even without running_sample, working=2 + stopped=3 (quota_exhausted=1) keeps quota in stopped, not working
  api.renderChats(makeBoard({
    working: [makeChat('w1'), makeChat('w2')],
    stopped: [
      makeChat('q1', { state: 'failed', status_kind: 'quota_exhausted' }),
      makeChat('s1', { state: 'stopped', status_kind: 'replied' }),
      makeChat('s2', { state: 'failed', status_kind: 'login_failed' }),
    ],
    quotaExhausted: 1,
  }));
  const head2 = chatsParts.head.textContent;
  assert.doesNotMatch(head2, /在干\s*2（其中额度用完/);
  assert.match(head2, /停下没归档\s*3（其中额度用完\s*1）/);
  assert.equal(head2.split('额度用完').length - 1, 1);
});

test('Track 6 sync: /live/chats/ countTiles, fillColumn, and readBoard handle login_failed & quota_exhausted in stopped', () => {
  const draw10Src = read('site-v2/live/chats/draw10.js');
  const pageSrc = read('site-v2/live/chats/page.js');
  const U = {
    esc: s => String(s ?? ''),
    sp: s => String(s ?? ''),
    fieldText: v => String(v ?? ''),
    fieldHtml: v => String(v ?? ''),
    date: () => '12-30',
    time: () => '11:30',
    collectionText: (_, col, n) => String(n ?? col?.total ?? ''),
    shouldFold: () => false,
    staleText: () => '',
    waitWord: '正在读',
    againWord: '正在重试',
    waitCell: (_, name) => name,
    waitMissing: (_, t) => t,
    waitMissingHtml: (_, t) => t,
    waitLine: (_, t) => t,
    waitBusy() {},
    isBusy: () => false,
    html: (el, h) => { el.html = h; },
    list: (el, rows) => { el.rows = rows; },
    offline: () => false,
  };
  const env = {
    window: { LiveUI: U, LiveBoard: { icon: () => '' } },
    U, esc: U.esc, sp: U.sp, viewer: 'public', quotaPick: null, supplement: null,
    homeChats: null, homeFullKind: null, fullBoardStatus: null, fullBoard: null, baseBoard: null, pinData: null,
    homeSources: null, activeListState: null, listWithdrawal: '', ARCHIVED_DAYS: 7,
    archive: { items: [], cursors: new Set() }, archiveRule: {},
    isPinned: () => false, countsOnlyText: '', refreshReason: () => false,
    colName: k => ({ working: '在干', waiting: '等本人', stopped: '停下了，没归档', archived: '做完了 · 已归档' })[k] || k,
    BOARD: { working: { about: '' }, waiting: { about: '' }, stopped: { about: '' }, archived: { about: '' } },
    JUMP: { working: '#chat-running', waiting: '#chat-waiting-column', stopped: '#stopped', archived: '#recent' },
    SOFT: [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']],
    chat: c => ({ key: c.id }),
    wait: t => [{ key: 'empty', html: t }],
    placeRows: (card, main, rest) => { card.main.rows = main; card.rest.rows = rest; },
    Date, Number, Array, Object, Set, Map, Math, String, Boolean, RegExp,
  };
  vm.runInNewContext(draw10Src, env);
  Object.assign(env, U.chatFields);
  const code = [
    slice(pageSrc, 'const knownCount =', 'const refreshReason ='),
    slice(pageSrc, 'function readBoard(', 'let baseVisitorAt'),
    slice(pageSrc, 'const { hasChatColumn }', 'function boardRowState'),
    slice(pageSrc, 'const stuckBy =', 'function refreshSample'),
    slice(pageSrc, 'function boardColumns(', 'function boardHeading('),
    slice(pageSrc, 'function archivedRows(', 'document.addEventListener(\'click\', async e =>'),
    `({ readBoard, countTiles, fillColumn, setQuotaPick: q => { quotaPick = q; } })`,
  ].join('\n');
  const api = vm.runInNewContext(code, env);

  // readBoard detects reset_at conflict for quota_exhausted inside columns.stopped
  const conflictBoard = api.readBoard({
    board: {
      as_of: '2026-12-30T11:30:00+08:00',
      quotas: [{ software: 'claude', state: 'denied', window: 'five_hour', reset_at: '2026-12-30T14:00:00+08:00' }],
      columns: {
        working: { total: 1, items: [makeChat('w1')] },
        waiting: { total: 0, items: [] },
        stopped: {
          total: 2,
          items: [
            makeChat('q1', { software: 'claude', state: 'failed', status_kind: 'quota_exhausted', quota_window: 'five_hour', quota_reset_at: '2026-12-30T15:00:00+08:00' }),
            makeChat('l1', { software: 'claude', state: 'failed', status_kind: 'login_failed' }),
          ],
        },
      },
      archived7: { total: 0, items: [] },
    },
  });
  assert.equal(conflictBoard.quotas[0].reset_conflict, true);
  assert.equal(conflictBoard.quotas[0].reset_at, null);

  // countTiles shows login_failed & quota_exhausted on stopped tile, NOT on working tile
  const tilesHtml = api.countTiles(conflictBoard, null, { running_sample: { n: 1, at: '2026-12-30T11:30:00+08:00', q: 'ok' } });
  const workingTile = tilesHtml.match(/data-jump="working"[\s\S]*?<\/a>/)?.[0] || '';
  const stoppedTile = tilesHtml.match(/data-jump="stopped"[\s\S]*?<\/a>/)?.[0] || '';
  assert.doesNotMatch(workingTile, /登录失效|额度用完/);
  assert.match(stoppedTile, /登录失效 1 场/);
  assert.match(stoppedTile, /额度用完 1/);

  // quotaPick filters stopped column so clicking denied provider shows the quota_exhausted row
  api.setQuotaPick('claude');
  const stoppedCard = { title: {}, sub: {}, main: {}, rest: {}, more: {}, el: { classList: { remove() {}, toggle() {} } } };
  api.fillColumn(stoppedCard, 'stopped', conflictBoard.columns.stopped, conflictBoard);
  assert.deepEqual([...stoppedCard.main.rows.filter(r => r.key !== 'quota-pick').map(r => r.key)], ['q1']);
});

test('HOMEAI1230 State 1: working=3, waiting=1, stopped=4 (active mode hides stopped from body, 0 orphan headers, exact overflow)', () => {
  for (const viewer of ['public', 'owner']) {
    const { api, chatsParts } = buildL1Harness('2026-12-30T11:30:00+08:00', viewer);
    const data = makeBoard({
      working: [makeChat('w1'), makeChat('w2'), makeChat('w3')],
      waiting: [makeChat('wa1', { state: 'waiting', status_kind: 'waiting_owner' })],
      stopped: [1, 2, 3, 4].map(i => makeChat(`s${i}`, { state: 'stopped', status_kind: 'replied' })),
      archived: [1, 2, 3, 4, 5].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
    });
    api.renderChats(data);

    assert.equal(chatsParts['working-label'].hidden, false);
    assert.equal(chatsParts['working-label'].textContent, '在干');
    assert.deepEqual(visibleKeys(chatsParts.working), ['w1', 'w2', 'w3']);

    assert.equal(chatsParts['waiting-label'].hidden, false);
    assert.equal(chatsParts['waiting-label'].textContent, viewer === 'owner' ? '等你' : '等本人');
    assert.deepEqual(visibleKeys(chatsParts.waiting), ['wa1']);

    // 停下没归档 is NOT in body — stays strictly on header link
    assert.equal(chatsParts['stopped-label'].hidden, true);
    assert.equal(chatsParts.stopped.hidden, true);
    assert.equal(chatsParts.stopped.children.length, 0);
    assert.match(chatsParts.head.textContent, /停下没归档\s*4/);

    assert.equal(chatsParts['done-label'].hidden, false);
    assert.equal(chatsParts['done-label'].textContent, '已完成');
    assert.equal(visibleKeys(chatsParts.done).length, 5);
    assert.equal(chatsParts.empty.hidden, true);

    // Overflow MUST be 0 (never counts hidden stopped=4 into active overflow!)
    assert.equal(chatsParts.more.hidden, true);
  }

  // Active overflow > 5: working=4 + waiting=2 + stopped=4 => 5 visible, overflow=1 (not 5!)
  const { api, chatsParts } = buildL1Harness();
  api.renderChats(makeBoard({
    working: [1, 2, 3, 4].map(i => makeChat(`w${i}`)),
    waiting: [1, 2].map(i => makeChat(`wa${i}`, { state: 'waiting', status_kind: 'waiting_owner' })),
    stopped: [1, 2, 3, 4].map(i => makeChat(`s${i}`, { state: 'stopped', status_kind: 'replied' })),
    archived: [makeChat('d1', { state: 'done', status_kind: 'archived' })],
  }));
  assert.equal(visibleKeys(chatsParts.working).length, 4);
  assert.equal(visibleKeys(chatsParts.waiting).length, 1);
  assert.equal(chatsParts.more.hidden, false);
  assert.equal(chatsParts.more.textContent, '还有 1 个对话 ›');

  // If working alone fills 5 slots and waiting has 1 hidden row, waiting-label MUST stay hidden (0 orphan header!)
  api.renderChats(makeBoard({
    working: [1, 2, 3, 4, 5].map(i => makeChat(`w${i}`)),
    waiting: [makeChat('wa1', { state: 'waiting', status_kind: 'waiting_owner' })],
    stopped: [makeChat('s1', { state: 'stopped', status_kind: 'replied' })],
    archived: [makeChat('d1', { state: 'done', status_kind: 'archived' })],
  }));
  assert.equal(visibleKeys(chatsParts.working).length, 5);
  assert.equal(visibleKeys(chatsParts.waiting).length, 0);
  assert.equal(chatsParts['waiting-label'].hidden, true);
  assert.equal(chatsParts.waiting.hidden, true);
  assert.equal(chatsParts.more.hidden, false);
  assert.equal(chatsParts.more.textContent, '还有 1 个对话 ›');
  assert.equal(chatsParts.working.nextElementSibling, chatsParts.more);
});

test('HOMEAI1230 State 2: working=1, waiting=0, stopped=4 hides waiting/stopped labels and stretches 已完成 via balanceDesktopCards', () => {
  const { api, chatsParts, chatsCard } = buildL1Harness();
  api.setRightHeight(720);
  api.renderChats(makeBoard({
    working: [makeChat('w1')],
    waiting: [],
    stopped: [1, 2, 3, 4].map(i => makeChat(`s${i}`, { state: 'stopped', status_kind: 'replied' })),
    archived: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
  }));
  assert.equal(chatsParts['working-label'].hidden, false);
  assert.equal(chatsParts['waiting-label'].hidden, true);
  assert.equal(chatsParts.waiting.hidden, true);
  assert.equal(chatsParts['stopped-label'].hidden, true);
  assert.equal(chatsParts.stopped.hidden, true);
  assert.equal(chatsParts.empty.hidden, true);

  const balanced = api.balanceDesktopCards(20, true, true);
  assert.equal(balanced.active, 1);
  assert.ok(balanced.done >= 7, `expected 已完成 to stretch >=7 rows to match tall right column, got ${balanced.done}`);
  api.applyCounts(balanced);
  assert.equal(visibleKeys(chatsParts.done).length, balanced.done);
  assert.equal(chatsParts['waiting-label'].hidden, true);
  assert.equal(chatsParts['stopped-label'].hidden, true);
  assert.ok(chatsCard.getBoundingClientRect().height >= 550, 'card must stay balanced, never a lonely 1-row stub');
});

test('HOMEAI1230 State 3: working=0, waiting=1, stopped=2 hides 在干 & 停下没归档, shows 等本人 + 已完成', () => {
  const { api, chatsParts } = buildL1Harness('2026-12-30T11:30:00+08:00', 'public');
  api.renderChats(makeBoard({
    working: [],
    waiting: [makeChat('wa1', { state: 'waiting', status_kind: 'waiting_owner' })],
    stopped: [makeChat('s1', { state: 'stopped', status_kind: 'replied' }), makeChat('s2', { state: 'failed', status_kind: 'login_failed' })],
    archived: [1, 2, 3].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
  }));
  assert.equal(chatsParts['working-label'].hidden, true);
  assert.equal(chatsParts.working.hidden, true);
  assert.equal(chatsParts['waiting-label'].hidden, false);
  assert.equal(chatsParts['waiting-label'].textContent, '等本人');
  assert.deepEqual(visibleKeys(chatsParts.waiting), ['wa1']);
  assert.equal(chatsParts['stopped-label'].hidden, true);
  assert.equal(chatsParts.stopped.hidden, true);
  assert.equal(chatsParts['done-label'].hidden, false);
  assert.equal(visibleKeys(chatsParts.done).length, 3);
  assert.equal(chatsParts.empty.hidden, true);
  assert.equal(chatsParts.more.hidden, true);
});

test('HOMEAI1230 State 4: working=0, waiting=0, stopped=3..5 (idle shows 停下没归档 max 3 + 已完成 expanded, never expands stopped > 3)', () => {
  const { api, chatsParts } = buildL1Harness();
  api.setRightHeight(860);
  api.renderChats(makeBoard({
    working: [],
    waiting: [],
    stopped: [1, 2, 3].map(i => makeChat(`s${i}`, { state: 'stopped', status_kind: 'replied' })),
    archived: [1, 2, 3, 4, 5, 6, 7, 8].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
  }));
  assert.equal(chatsParts['working-label'].hidden, true);
  assert.equal(chatsParts['waiting-label'].hidden, true);
  assert.equal(chatsParts['stopped-label'].hidden, false);
  assert.equal(chatsParts['stopped-label'].textContent, '停下没归档');
  assert.deepEqual(visibleKeys(chatsParts.stopped), ['s1', 's2', 's3']);
  assert.equal(chatsParts.more.hidden, true);
  assert.equal(chatsParts['done-label'].hidden, false);
  assert.equal(chatsParts.empty.hidden, true);

  // Stopped = 5 -> capped strictly at 3 even under tall right column, overflow link points to #stopped, 已完成 stretches!
  api.renderChats(makeBoard({
    working: [],
    waiting: [],
    stopped: [1, 2, 3, 4, 5].map(i => makeChat(`s${i}`, { state: 'stopped', status_kind: 'replied' })),
    archived: [1, 2, 3, 4, 5, 6, 7, 8].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
  }));
  const balanced = api.balanceDesktopCards(20, true, true);
  assert.equal(balanced.active, 3, 'idle mode must NEVER grow stopped beyond max 3 rows');
  assert.ok(balanced.done >= 7, `expected 已完成 to expand >=7 rows, got ${balanced.done}`);
  api.applyCounts(balanced);
  assert.equal(visibleKeys(chatsParts.stopped).length, 3);
  assert.equal(chatsParts.more.hidden, false);
  assert.equal(chatsParts.more.textContent, '还有 2 个停下没归档 ›');
  assert.match(chatsParts.more.href, /#stopped$/);
  assert.equal(chatsParts.stopped.nextElementSibling, chatsParts.more);
});

test('HOMEAI1230 State 5: working=0, waiting=0, stopped=0, recent=5 shows ONLY 已完成 with zero other headers', () => {
  const { api, chatsParts } = buildL1Harness();
  api.renderChats(makeBoard({
    working: [],
    waiting: [],
    stopped: [],
    archived: [1, 2, 3, 4, 5].map(i => makeChat(`d${i}`, { state: 'done', status_kind: 'archived' })),
  }));
  assert.equal(chatsParts['working-label'].hidden, true);
  assert.equal(chatsParts.working.hidden, true);
  assert.equal(chatsParts['waiting-label'].hidden, true);
  assert.equal(chatsParts.waiting.hidden, true);
  assert.equal(chatsParts['stopped-label'].hidden, true);
  assert.equal(chatsParts.stopped.hidden, true);
  assert.equal(chatsParts.empty.hidden, true);
  assert.equal(chatsParts.more.hidden, true);
  assert.equal(chatsParts['done-label'].hidden, false);
  assert.equal(chatsParts['done-label'].textContent, '已完成');
  assert.equal(visibleKeys(chatsParts.done).length, 5);
});

test('HOMEAI1230 State 6: working=0, waiting=0, stopped=0, recent=0 shows calm empty message (and obeys M1789 when loading)', () => {
  const { api, chatsParts } = buildL1Harness();
  api.renderChats(makeBoard({ working: [], waiting: [], stopped: [], archived: [], done72: 0 }));
  for (const key of ['working-label', 'working', 'waiting-label', 'waiting', 'stopped-label', 'stopped', 'done-label', 'done', 'recent-more', 'more']) {
    assert.equal(chatsParts[key].hidden, true, `expected ${key} hidden in all-zero state`);
  }
  assert.equal(chatsParts.empty.hidden, false);
  assert.equal(chatsParts.empty.textContent, '近 72 小时暂无对话记录');

  // M1789: when archived is absent and done72 is null (not yet confirmed 0), must NOT display false empty message
  const loading = makeBoard({ working: [], waiting: [], stopped: [], archived: [], done72: null });
  delete loading.board.columns.archived;
  api.renderChats(loading);
  assert.equal(chatsParts.empty.hidden, true);
});

test('HOMEAI1230 row identity reuse across transitions (working -> waiting -> stopped -> done)', () => {
  const { api, chatsParts } = buildL1Harness();
  const c = makeChat('same-id');
  api.renderChats(makeBoard({ working: [c] }));
  const node = chatsParts.working.children[0];
  assert.equal(node.dataset.key, 'same-id');

  api.renderChats(makeBoard({ waiting: [{ ...c, state: 'waiting', status_kind: 'waiting_owner' }] }));
  assert.equal(chatsParts.waiting.children[0], node, 'row DOM node must be reused from working -> waiting');

  api.renderChats(makeBoard({ stopped: [{ ...c, state: 'stopped', status_kind: 'replied' }] }));
  assert.equal(chatsParts.stopped.children[0], node, 'row DOM node must be reused from waiting -> stopped');

  api.renderChats(makeBoard({ archived: [{ ...c, state: 'done', status_kind: 'archived' }] }));
  assert.equal(chatsParts.done.children[0], node, 'row DOM node must be reused from stopped -> done');
});

test('Cross-day Beijing date visibility on /live/ home chat rows (MM-DD shown whenever timestamp is not today)', () => {
  const { api } = buildL1Harness('2026-12-30T11:30:00+08:00', 'owner');

  // 1. 8-day-old login_failed (state='failed') with elapsed_seconds: MUST display 12-22 14:53, never only duration
  const oldLogin = api.chatPreviewRows([makeChat('old-login', {
    state: 'failed',
    status_kind: 'login_failed',
    sort_at: '2026-12-22T14:53:00+08:00',
    at: '2026-12-22T14:53:00+08:00',
    elapsed_seconds: 197,
  })])[0];
  assert.match(oldLogin.html, /12-22 14:53/);
  assert.match(oldLogin.html, /登录失效/);

  // 2. Yesterday (<24h ago, across Beijing midnight): MUST show 12-29 22:15, never hide date behind "13 小时前"
  const yesterday = api.chatPreviewRows([makeChat('yest', {
    state: 'stopped',
    status_kind: 'replied',
    sort_at: '2026-12-29T22:15:00+08:00',
    at: '2026-12-29T22:15:00+08:00',
  })])[0];
  assert.match(yesterday.html, /12-29 22:15/);
  assert.doesNotMatch(yesterday.html, /13 小时前/);

  // 3. Cross-day waiting_owner: MUST show 12-28 16:40
  const oldWaiting = api.chatPreviewRows([makeChat('old-wait', {
    state: 'waiting',
    status_kind: 'waiting_owner',
    sort_at: '2026-12-28T16:40:00+08:00',
    at: '2026-12-28T16:40:00+08:00',
  })])[0];
  assert.match(oldWaiting.html, /12-28 16:40/);

  // 4. Only stopped_at present (no sort_at / at): MUST show 12-24 09:10
  const stoppedOnly = api.chatPreviewRows([makeChat('stop-only', {
    state: 'failed',
    status_kind: 'quota_exhausted',
    sort_at: null,
    at: null,
    stopped_at: '2026-12-24T09:10:00+08:00',
  })])[0];
  assert.match(stoppedOnly.html, /12-24 09:10/);

  // 5. Only last_activity_at present: MUST show 12-25 20:05
  const actOnly = api.chatPreviewRows([makeChat('act-only', {
    state: 'stopped',
    status_kind: 'interrupted',
    sort_at: null,
    at: null,
    last_activity_at: '2026-12-25T20:05:00+08:00',
  })])[0];
  assert.match(actOnly.html, /12-25 20:05/);

  // 6. Cross-year timestamp: includes full YYYY-MM-DD
  const crossYear = api.chatPreviewRows([makeChat('last-year', {
    state: 'stopped',
    status_kind: 'replied',
    sort_at: '2025-12-22T14:53:00+08:00',
    at: '2025-12-22T14:53:00+08:00',
  })])[0];
  assert.match(crossYear.html, /2025-12-22 14:53/);

  // 7. Same-day running chat stays concise with relative minutes
  const todayRun = api.chatPreviewRows([makeChat('today-run', {
    state: 'running',
    status_kind: 'running',
    sort_at: '2026-12-30T11:00:00+08:00',
    at: '2026-12-30T11:25:00+08:00',
  })])[0];
  assert.match(todayRun.html, /5 分钟前有活动/);
  assert.doesNotMatch(todayRun.html, /12-30/);
});

test('Downstream docs & walkthrough copy synced with HOMEAI1230 & Track 6 (zero stale rules)', () => {
  const homeSpec = read('site-v2/live/docs/home-cards-spec.md');
  const chatsSpec = read('site-v2/live/chats/sections-and-display.md');
  const demoCopy = read('site-v2/trial/first-projects/网站示意/wly0829-cn/content.js');

  assert.doesNotMatch(homeSpec, /在干和等人合排，接着列停下没归档的/);
  assert.match(homeSpec, /HOMEAI1230/);
  assert.match(homeSpec, /近 72 小时暂无对话记录/);

  assert.match(chatsSpec, /login_failed.*quota_exhausted/);

  assert.doesNotMatch(demoCopy, /“在干”里也算排队、重连、等恢复的/);
  assert.doesNotMatch(demoCopy, /首页在“在干”“等我回答”之后，还预览最多五场停下的对话/);
  assert.doesNotMatch(demoCopy, /还含排队、等额度和重连的/);
});

test('/live/project/ jump() skips redundant scrollIntoView when hash target is already fully visible below #topbar', () => {
  const projectSrc = read('site-v2/live/project/page.js');
  const jumpCode = slice(projectSrc, 'let first = true, jumped = false, disconnected = false;', '// 规则版本卡');

  const runJump = ({ innerHeight, barBottom, targetRect }) => {
    let scrolled = 0;
    const rafs = [];
    const target = {
      getBoundingClientRect: () => targetRect,
      scrollIntoView: () => { scrolled++; },
    };
    const topbar = { getBoundingClientRect: () => ({ bottom: barBottom }) };
    const ctx = vm.createContext({
      location: { hash: '#website-status' },
      addEventListener() {},
      performance: { now: () => 0 },
      innerHeight,
      scrollY: 0,
      requestAnimationFrame: fn => rafs.push(fn),
      document: {
        documentElement: { classList: { contains: () => false } },
        getElementById: id => (id === 'topbar' ? topbar : id === 'website-status' ? target : null),
      },
      decodeURIComponent,
    });
    const api = vm.runInContext(`${jumpCode}\n({ jump, getDeepLink: () => deepLink })`, ctx);
    api.jump();
    while (rafs.length) rafs.shift()();
    return { scrolled, deepLink: api.getDeepLink() };
  };

  // Mobile 390x844 (viewport=1440 => innerHeight ~3116): #website-status already visible below #topbar -> no scroll
  const mobile = runJump({ innerHeight: 3116, barBottom: 64, targetRect: { top: 440, bottom: 780 } });
  assert.equal(mobile.scrolled, 0);
  assert.deepEqual({ ...mobile.deepLink }, { id: 'website-status', y: 0 });

  // Desktop 1536x860: target extends below fold -> still scrolls to start
  const desktop = runJump({ innerHeight: 860, barBottom: 64, targetRect: { top: 620, bottom: 1120 } });
  assert.equal(desktop.scrolled, 1);

  // Target partially hidden behind #topbar -> scrolls back into view
  const underBar = runJump({ innerHeight: 860, barBottom: 64, targetRect: { top: 30, bottom: 320 } });
  assert.equal(underBar.scrolled, 1);
});
