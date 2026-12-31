// 第二层：四种等你的事、退出记录、两小时没答的汇报。详情在点开时取。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, $ = id => document.getElementById(id), { esc, sp, addressed } = U;
  const params = new URLSearchParams(location.search), project = params.get('project'), states = new Map();
  const matchesQuery = it => U.fieldText(U.itemTitleField(it), viewer).toLowerCase().includes(query);
  let at = null, viewer = 'public', pendingItems = new Set(), reportsData = null, reportCount = null, reportsUnavailable = false, openTrend = null, recentClosed = null;
  let reportStatNote = '';
  const route = href => { const u = new URL(href, location.origin); if (u.origin !== location.origin) return href; if (params.has('fixture') && u.pathname.startsWith('/live/')) u.searchParams.set('fixture', params.get('fixture')); return u.pathname + u.search + u.hash; };
  // M567：同一件事了结后又重新打开时编号不变；关闭清单的链接带上那次了结的时刻，详情页才找得到当时的结局。
  const closedHref = it => it.detail === false ? '' : route('/live/item/?id=' + encodeURIComponent(it.id) + (!it._landed && it.closed?.at ? '&closed=' + encodeURIComponent(it.closed.at) : ''));
  const actions = it => {
    // M458：卡上不单独放“复制给 AI”，问情况就是复制给 AI（定稿卡-等你的事 开头，本人 11-22 16:04）
    const list = (it.actions || [])
      .filter(a => it.closed ? a.intent === 'ask' : !['done', 'reopen'].includes(a.intent))
      .map(a => ({ ...a, label: a.intent === 'ask' ? '问情况' : !a.label || typeof a.label === 'object' && !a.label.text && !a.label.value ? ({ ack: '我知道了', close_report: '关掉', later: '晚点提醒', decline: '不办了' })[a.intent] || (a.target === 'report' ? '看汇报' : '打开对话') : a.label }));
    if (!list.some(a => a.intent === 'ask')) list.unshift({ kind: 'copy', label: '问情况', intent: 'ask' });
    const reopen = U.itemReopenAction(it);
    if (reopen) list.unshift(reopen);
    if (!it.closed && it.open && !list.some(a => a.kind === 'open')) list.push({ ...(typeof it.open === 'string' ? (/^(https?:|\/)/.test(it.open) ? { href: it.open } : { target: it.open }) : it.open), kind: 'open', label: it.open.label || '打开对话' });
    return U.goActions(it, list.map(a => typeof a.href === 'string' && a.href.startsWith('/live/') ? { ...a, href: route(a.href) } : a),
      label => `<span>${markItemWords(label)}</span>`);
  };
  const optionActions = (d, q) => U.actions({ id: `${d.id}:question:${q.id}`, text: itemText(d) }, (q.options || []).map(o => ({ kind: 'copy', label: o, text: U.choiceText(d, itemText(d), q, o) })));
  function itemOrder(a, b) {
    const stamp = value => Date.parse(value) || 0;
    if (a.kind === 'later' && b.kind === 'later') {
      const soon = (stamp(a.act_from || a.due) || Infinity) - (stamp(b.act_from || b.due) || Infinity);
      if (soon && !Number.isNaN(soon)) return soon;
    }
    return stamp(b.episode_at || b.born) - stamp(a.episode_at || a.born);
  }
  const KIND = { do: '要你做', choose: '要你选', later: '你放着', know: '要你知道' }, CLOSED = { done: '你办完了', declined: '你说不办了', expired: '展示期已到', ai_closed: 'AI 已关闭这条事项', acknowledged: '本人已知', merged: '并进了别的条', unknown: '当时只记了关闭' };
  const wait = text => {
    const loading = typeof text === 'string' && (/还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|正在读|正在准备/.test(text) ||
      text.includes(U.waitWord) || text.includes(U.againWord));
    const note = loading && U.offline?.() ? U.offlineCardText('—') : text;
    const html = U.fieldHtml(note, { kind: typeof text === 'object' ? 'public' : viewer });
    return [{ key: 'empty', cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${html}</p>` }];
  };
  function readGap(meta = {}, name = '', warming = false) {
    if (meta.status === 403) return { visibility: 'owner', hidden_what: name };
    if (U.offline?.()) return U.offlineCardText('—');
    if (meta.withdrawn) return U.publicationNote(name || '这块', meta) || '没有这份记录';
    if (warming || meta.status === 202 || meta.sectionLoading) return U.waitWord;
    return U.waitMissing(meta.nextAt, '', meta.readFailed || meta.status === 0 || meta.status >= 400 && ![404, 410].includes(meta.status));
  }
  const itemText = it => U.fieldText(U.itemTitleField(it), viewer);
  const closedText = it => it.closed?.kind === 'unknown' || it.closed?.text === '本人关掉了这份汇报' ? it.closed.text || '' : addressed(CLOSED[it.closed?.kind] || '', viewer);
  // 后端结局原句已含“办完了／说不办了”时只写原句；原句开头是“你”还是“本人”都算同一句（后端 11-17 起写“本人办完了，AI 已核实”）
  const sameStart = (text, label) => !!text && sp(text).replace(/^(?:你|本人)/, '').startsWith(sp(label).replace(/^(?:你|本人)/, ''));
  const expiredText = /^展示期到了?(?=[，,、；;。\s]|$)/;
  const displayClock = () => U.offline?.() ? states.get('home')?.now || at : window.Live.clock();
  const waitingMs = it => Math.max(0, Date.parse(displayClock()) - Date.parse(it.waiting_at || it.episode_at || it.born));
  const duration = ms => ms >= 86400000 ? `${Math.floor(ms / 86400000)} 天` : ms < 60000 ? '不到 1 分钟' : U.minutes(Math.floor(ms / 60000));
  const waited = it => { const ms = waitingMs(it); return Number.isFinite(ms) ? `已等${ms < 60000 ? '' : ' '}${duration(ms)}` : U.collectionText("等待时长"); };
  function itemAge(it) {
    return it.age_days > 0 ? `挂了 ${sp(it.age_days)} 天` : '';
  }

  // 访客版页头不把访客当“你”：标题和第一句写“本人”，和数字卡“等本人”一个说法；本人版照原样（M681）。
  // 第一次显示前就定好：这台设备存着有效配对标记、又没切到“看公开版”的按本人版写，其余按访客版写（页头随动效在脚本跑完后才露出来）；回包到了再按 viewer 核一次
  const titleParts = [[document.querySelector('title'), '等你的事 · 实况'],
    [document.querySelector('.lbp-title h1'), '等你的事'], [document.querySelector('.lbp-title p > span'), '需要你查看、确认']];
  const pageTitle = (kind = viewer) => titleParts.forEach(([el, text]) => { el.textContent = addressed(text, kind); });
  const pairedHere = (() => { try { return /^[A-Za-z0-9_-]{43}$/.test(localStorage.getItem('wly-cockpit-device') || '') && !window.LiveView?.isPublic?.(); } catch { return false; } })();
  pageTitle(pairedHere ? 'owner' : 'public');
  let shownReading;
  const bar = U.topbar({ readPrimary: kind => kind === viewer ? shownReading : undefined, ask: () => `请看实况等你的事：${$('head').textContent}。请说明各项现在的情况。` });
  L.add($('hero'));
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  document.querySelectorAll('a[href^="/live/"]').forEach(a => a.href = route(a.getAttribute('href')));
  // “近 7 天下去的”和别的组在同一块两栏里，接在短的那一栏下面（M504）
  const board = window.LiveBoard.create($('groups'), { columns: [], cols: 2 });
  document.querySelector('.lbp-tools__end').insertAdjacentHTML('afterbegin', '<button id="open-next" class="more" type="button" hidden></button>');
  // M1789：带 ?project= 只看一个项目时，筛选那一排写明看的是哪个项目（项目名读一次 projects/<id>，完整首页回包带 filter.name 时也用它；读到前或读不到写项目编号），并能一键清除；不带 project 时不加这块
  let projectName = null;
  const projectScope = (link = false) => {
    const named = projectName != null && projectName !== '', text = named ? U.fieldHtml(projectName, { name: '项目筛选', kind: viewer }) : esc(project);
    return link && (!named || typeof projectName === 'string') ? `<a href="${esc(route('/live/project/?id=' + encodeURIComponent(project)))}">${text} ›</a>` : text;
  };
  const drawProjectFilter = () => { if (project) U.html($('project-label'), projectScope(true)); };
  if (project) {
    const all = new URL(location.href); all.searchParams.delete('project');
    document.querySelector('.lbp-tools__end').insertAdjacentHTML('beforebegin', `<div class="l2-nav" id="project-filter"><span id="project-label"></span><a class="more more--link" id="project-clear" href="${esc(all.pathname + all.search + all.hash)}">清除项目筛选 ×</a></div>`);
    drawProjectFilter();
    window.Live.get(`projects/${encodeURIComponent(project)}`).then(read => {
      const name = read?.data?.name;
      if (projectName == null && name != null && name !== '') { projectName = name; drawProjectFilter(); renderSide(); }
    }).catch(() => {});
  }
  const openMore = $('open-next'); openMore.addEventListener('click', () => readOpen(true));
  function retryNote(button, show) {
    const next = button.nextElementSibling;
    const note = next?.hasAttribute('data-page-retry') ? next : null;
    if (!show) note?.remove();
    if (!show || note) return;
    const style = button.id === 'closed-next' ? ' style="display:block;text-align:center;margin:0 0 10px"' : '';
    button.insertAdjacentHTML('afterend', `<span class="row__sub" role="status" data-page-retry${style}>${U.waitMissingHtml(null, '续页这会儿读不到', true)}，过几分钟再点一次</span>`);
  }
  const cards = new Map(), collections = new Map();
  const boardColumns = new Map();
  let query = '', balancePending = false;
  const hiddenWhileWriting = new Map();
  const hiddenByWrite = item => {
    const entry = hiddenWhileWriting.get(item.id);
    return viewer === 'owner' && entry && entry.version === item.item_version;
  };
  // 办成后马上跟上（M903）：后台从登记到写成要几秒，办成那一刻重读的退出列表和清单可能还是旧的。
  // 回执已确认写成的，先照办成的结果摆上：“我知道了”“不办了”“关掉汇报”放进“近 7 天下去的”，“晚点提醒”放进“你放着”；
  // 后台读数里出现这件（退出记录里有这一次，或清单里换成了新版本）就换成后台那条，旧读数不把它盖回去。
  // 这期间照办理回查的节奏接着重读（前一分钟每 3 秒，之后每 15 秒），最多两分半，到点照后台读数。
  const landed = new Map(), writeStarted = new Map();
  const LANDED_KIND = { ack: 'acknowledged', decline: 'declined', close_report: 'declined' };
  const LANDED_KEEP_MS = 150000;
  let closedItems = [], closedTotal = null, next = null, closedRead;
  let closedBuffered = 0, closedRemaining = null;
  const wideHistory = matchMedia('(min-width: 1920px)');
  const closedBatch = () => wideHistory.matches ? 10 : 6;
  const closedDepth = new Map();
  const closedDepthKey = () => JSON.stringify([closedBackup ? 'public' : viewer, project]);
  function closedLimit() {
    const key = closedDepthKey();
    if (!closedDepth.has(key)) {
      let saved = 0;
      try { saved = Number(sessionStorage.getItem('wly-items-history:' + key)) || 0; } catch { /* 本页仍保留展开深度 */ }
      closedDepth.set(key, saved);
    }
    return Math.max(closedBatch(), closedDepth.get(key));
  }
  function expandClosed(limit) {
    const key = closedDepthKey();
    closedDepth.set(key, limit);
    try { sessionStorage.setItem('wly-items-history:' + key, limit); } catch { /* 本页仍保留展开深度 */ }
  }
  const closeThreshold = (receipt, fallback) => Date.parse(receipt?.created_at) || (fallback - 120000);
  const hasClosed = (rows, id, kind, since) => rows.some(it => it.id === id && it.closed?.kind === kind && Date.parse(it.closed?.at) >= since);
  function landItem(item, intent, receipt) {
    // 本人 11-26 00:13：先摆上的那条只写后台回执里有的，不拿浏览器的钟算。下去的时刻用回执的 created_at（后台收下这一笔的时刻）；
    // 晚点提醒几点再提醒用回执的 until，回执没给就写“提醒时间还没确认”，等清单读回来换成后台那条
    const at = receipt?.created_at || null, base = { intent, since: closeThreshold(receipt, writeStarted.get(item.id) ?? receipt?.at ?? Date.now()), saved: receipt?.at ?? Date.now(), version: item.item_version };
    // 先摆上的“你放着”和后台那条一个样子：只留问情况、不办了和网站链接，不再挂“晚点提醒”
    if (intent === 'later') landed.set(item.id, { ...base, key: 'later', row: { ...item, kind: 'later', act_from: receipt?.until || null, now: null, actions: (item.actions || []).filter(a => a.intent === 'ask' || a.intent === 'decline' || a.href), _landed: true } });
    else if (intent === 'close_report') {
      const id = item.owner_item || item.item_id || item.item || item.id;
      landed.set(id, { ...base, key: 'closed', row: { id, kind: 'choose', text: item.text, title: item.title, actions: [], closed: { at, kind: 'declined', text: '本人关掉了这份汇报' }, _landed: true } });
    } else if (LANDED_KIND[intent]) landed.set(item.id, { ...base, key: 'closed', row: { ...item, closed: { at, kind: LANDED_KIND[intent] }, _landed: true } });
  }
  // 后台读数已经有这一次的结果，就不再摆先放上去的那条
  function withLanded(key, rows) {
    if (viewer !== 'owner' || !Array.isArray(rows) || !landed.size) return rows;
    const extra = [];
    for (const [id, w] of landed) {
      if (w.key !== key) continue;
      const seen = key === 'closed' ? hasClosed(rows, id, w.row.closed.kind, w.since)
        : [...collections].some(([k, c]) => k !== 'closed' && k !== 'reports' && c.items?.some(it => it.id === id && it.item_version !== w.version));
      if (seen) landed.delete(id); else extra.push(w.row);
    }
    return extra.length ? [...extra, ...rows] : rows;
  }
  // 只查本页已订阅的相关读口。件数随清单更新，清单还没到时才需要页眉里的统计。
  window.Live.refreshItemWrites = writes => {
    if (!writes.length || document.hidden || viewer !== 'owner') return Promise.resolve();
    const suffix = project ? '?' + new URLSearchParams({ project }) : '';
    const paths = new Set(['items' + suffix]);
    const header = states.get('home')?.readingPath;
    if (!openRows?.items && header) paths.add(header);
    for (const { item, intent } of writes) {
      if (intent !== 'later') paths.add('items/closed' + suffix);
      if (intent === 'close_report') paths.add('reports' + suffix);
      paths.add('items/' + encodeURIComponent(intent === 'close_report' ? item.owner_item || item.item_id || item.item || item.id : item.id));
    }
    return Promise.all([...paths].map(path => window.Live.refreshPath(path)));
  };
  let landedTimer = 0;
  function followLanded() {
    clearTimeout(landedTimer);
    const now = Date.now(), before = landed.size;
    for (const [id, w] of landed) if (now - w.saved > LANDED_KEEP_MS) landed.delete(id);
    if (landed.size !== before) { redrawItems(); drawClosed(); if (lastHome) renderHome(...lastHome); }
    if (!landed.size) return;
    const first = Math.min(...[...landed.values()].map(w => w.saved));
    landedTimer = setTimeout(() => {
      const writes = [...landed.values()].map(w => ({ item: w.row, intent: w.intent }));
      window.Live.refreshItemWrites(writes).finally(followLanded);
    }, now - first < 60000 ? 3000 : 15000);
  }
  $('item-action-receipts').addEventListener('item-write', ({ detail: { items, saved, intent, at, receipts } }) => {
    if (intent === 'reopen') { if (saved?.length) drawClosed(); return; }
    for (const item of items) {
      if (saved === null) writeStarted.set(item.id, at ?? Date.now());   // 回到页面接着查的（M945）按当初点的时刻算
      // 本人 11-26 00:13：页面上显示的结果必须是后台真回的。后台还没回之前这件照旧摆在原处（按钮写“正在办…”，回执写“正在保存…”），回了“已写成”才撤下；没写上、没回结果的留在原处
      if (saved?.includes(item.id)) hiddenWhileWriting.set(item.id, { version: item.item_version });
      else if (saved) hiddenWhileWriting.delete(item.id);
      if (saved?.includes(item.id) && viewer === 'owner') landItem(item, intent, receipts?.[item.id]);
    }
    // 旧滚动锚点可能正是要撤下的那行，不能再用它锁位置。
    U.anchor.stop();
    redrawItems();
    // 页头总数和四个数跟着撤下、挪走的卡一起变（M981、M903），不等清单统计重读
    if (saved && lastHome) renderHome(...lastHome);
    if (reportsData) renderReports(reportsData);
    if (saved?.length) { drawClosed(); followLanded(); }
  });
  // 已有成功回执时，核对读数是不是这一次。老回执没给后台时刻才和本机时间留钟差。
  const foundWrite = (item, intent, receipt) => intent === 'later'
    ? collections.get('later')?.items?.find(it => it.id === item.id && !it._landed && it.item_version !== item.item_version)
    : hasClosed(closedItems, intent === 'close_report' ? item.owner_item || item.item_id || item.id : item.id,
      LANDED_KIND[intent], closeThreshold(receipt, receipt.at));
  function redrawItems() { for (const [key, c] of collections) list(key, c.items, c.empty, c.renderer, true, c.partial); balanceBoard(); }
  $('due-sort').addEventListener('change', redrawItems);
  function dueOrder(items) {
    if ($('due-sort').value !== 'due') return items;
    const when = it => { const t = Date.parse(it.due || it.act_from); return Number.isFinite(t) ? t : Infinity; };
    return [...items].sort((a, b) => when(a) - when(b));
  }
  const labels = { ...KIND, reports: '等你答的汇报', closed: '近 7 天下去的' };
  for (const kind of ['do', 'choose', 'later', 'know', 'reports', 'closed']) {
    const c = board.card(kind, { icon: ({ do: 'sparkle', choose: 'chat', closed: 'check', reports: 'chat' })[kind] || 'clock', art: kind, tint: ({do:'peach',choose:'lilac',later:'cyan',know:'blue',reports:'pink',closed:'green'})[kind], ids: { el: kind, main: kind+'-list', rest: kind+'-rest', more: kind+'-more', box: kind+'-box', next: kind === 'closed' ? 'closed-next' : kind+'-next' } });
    c.el.firstElementChild.dataset.keep = '';
    c.title.textContent = addressed(labels[kind], pairedHere ? 'owner' : 'public');
    c.sub.hidden = true; cards.set(kind, c);
    const option = $('kind-pick').appendChild(new Option(labels[kind], kind));
    titleParts.push([option, labels[kind]]);
  }

  pageTitle(pairedHere ? 'owner' : 'public');
  const closedCard = cards.get('closed');
  let closedBackup = false;
  // 页眉已连上也不能拿备用记录重新办或取下一页。卡内已读到的行仍可展开。
  closedCard.el.addEventListener('click', event => {
    if (!closedBackup || !event.target.closest('[data-needs-pc]')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    U.itemFeedback('请重读后再试');
  }, true);
  closedCard.box.after(closedCard.next);
  closedCard.next.setAttribute('aria-controls', 'closed-list');
  wideHistory.addEventListener('change', () => { redrawClosed(); queueBalance(); });
  const balancedItems = matchMedia('(width: 1440px) and (min-height: 2400px) and (pointer: fine), (min-width: 1440px) and (min-height: 900px) and (orientation: landscape) and (pointer: fine)');
  balancedItems.addEventListener('change', queueBalance);
  function queueBalance() {
    if (balancePending) return;
    balancePending = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      balancePending = false;
      balanceBoard(true);
    }));
  }
  function balanceBoard(persist = false) {
    const shown = [...cards].filter(([kind, c]) => kind !== 'closed' && !c.el.hidden);
    const history = cards.get('closed').el;
    const single = $('kind-pick').value || $('state-pick').value === 'closed';
    const assign = (el, column) => { el.dataset.itemsCol = ''; el.style.setProperty('--items-column', column); };
    if (single) {
      for (const [, c] of shown) assign(c.el, '1 / -1');
      history.toggleAttribute('data-wide', true);
      assign(history, '1 / -1');
      board.layout();
      return;
    }
    // 初排算进历史的窗口单独记栏位；刷新、撤下事项和筛选不挪已定栏位。
    const balanceHistory = balancedItems.matches, viewKey = [viewer, innerWidth, project];
    if (balanceHistory) viewKey.push('tall');
    const view = JSON.stringify(viewKey), storage = 'wly-live-items-columns-v2';
    let previous = boardColumns.get(view);
    if (!previous) try { previous = JSON.parse(sessionStorage.getItem(storage) || '{}')[view]; } catch { /* 本页仍保留栏位 */ }
    const withHistory = balanceHistory && !history.hidden && !!collections.get('closed')?.items;
    const closedExpanded = !history.hidden && closedLimit() > closedBatch();
    const header = states.get('home'), reports = states.get('reports');
    const settled = s => s?.data != null || ['none', 'gone'].includes(s?.phase);
    const ready = persist && (!balanceHistory || withHistory && !query) && collections.get('do')?.items && settled(header) && settled(reports);
    if (ready && withHistory && !previous) {
      // 首次分栏等入场行撑到实际高度，免得把动画中的矮卡记成最终栏位。
      const sizing = $('groups').getAnimations({ subtree: true })
        .filter(a => a.playState === 'running' && a.effect?.getKeyframes().some(frame => 'height' in frame));
      const fonts = document.fonts;
      if (sizing.length || fonts.status === 'loading') {
        if (!balancePending) {
          balancePending = true;
          Promise.allSettled([fonts.ready, ...sizing.map(a => a.finished)]).then(() => {
            balancePending = false;
            queueBalance();
          });
        }
        return;
      }
    }
    const placement = { ...previous }, heights = [0, 0];
    const sizes = shown.map(([, c]) => c.el.getBoundingClientRect().height + 22);
    if (withHistory && !closedExpanded && history.hasAttribute('data-wide')) {
      history.removeAttribute('data-wide');
      assign(history, 1);
    }
    const historySize = withHistory && !closedExpanded ? history.getBoundingClientRect().height + 22 : 0;
    if (!shown.some(([kind]) => placement[kind])) {
      let best = 1, delta = Infinity;
      for (let mask = 1; mask < (1 << shown.length) - 1; mask += 2) {
        const gap = Math.abs(sizes.reduce((sum, h, i) => sum + (mask & (1 << i) ? h : -h), 0));
        // 历史仍排在短栏其他卡之后，按放进历史后的栏底差选布局。
        const diff = Math.abs(gap - historySize);
        if (diff < delta) { delta = diff; best = mask; }
      }
      shown.forEach(([kind], i) => { placement[kind] = best & (1 << i) ? 1 : 2; });
    }
    shown.forEach(([kind], i) => { if (placement[kind]) heights[placement[kind] - 1] += sizes[i]; });
    shown.forEach(([kind, c], i) => {
      if (!placement[kind]) {
        placement[kind] = heights[0] <= heights[1] ? 1 : 2;
        heights[placement[kind] - 1] += sizes[i];
      }
      assign(c.el, placement[kind]);
    });
    // 窄窗里历史卡确实很长，或展开更多退出记录后留在单栏会高出另一栏 400px 以上时，改占两栏下方整宽双列。
    const gap = Math.abs(heights[0] - heights[1]), own = history.getBoundingClientRect().height + 22;
    const baseHistoryColumn = placement.closed || (!shown.length || innerWidth < 1200 && Math.abs(own - gap) > gap + 400
      ? '1 / -1' : heights[0] <= heights[1] ? 1 : 2);
    const singleOwn = history.hasAttribute('data-wide') ? own * 1.8 : own;
    const promoteClosed = closedExpanded && (baseHistoryColumn === 1 || baseHistoryColumn === 2) &&
      heights[baseHistoryColumn - 1] + singleOwn - heights[2 - baseHistoryColumn] > 400;
    const historyColumn = promoteClosed ? '1 / -1' : baseHistoryColumn;
    history.toggleAttribute('data-wide', historyColumn === '1 / -1');
    assign(history, historyColumn);
    if (closedExpanded && historyColumn !== '1 / -1') {
      const historySizing = history.getAnimations?.({ subtree: true })
        .filter(a => a.playState === 'running' && a.effect?.getKeyframes().some(frame => 'height' in frame)) || [];
      if (historySizing.length) Promise.allSettled(historySizing.map(a => a.finished)).then(queueBalance);
    }
    // 首批事项可以先画；等页眉与汇报的首读状态也落定，再记住两栏，免得按临时占位定下来。
    if (ready) {
      if (collections.get('closed')?.items && !closedExpanded) placement.closed = historyColumn;
      boardColumns.set(view, placement);
      if (JSON.stringify(previous) !== JSON.stringify(placement)) try {
        const saved = JSON.parse(sessionStorage.getItem(storage) || '{}');
        sessionStorage.setItem(storage, JSON.stringify({ ...saved, [view]: placement }));
      } catch { /* 本页仍保留栏位 */ }
    }
    board.layout();
    requestAnimationFrame(() => {
      for (const [kind] of shown.sort(([,a],[,b]) => a.el.offsetTop - b.el.offsetTop || a.el.offsetLeft - b.el.offsetLeft)) {
        const stat = $('stats').querySelector(`[data-kind="${kind}"]`);
        if (stat) $('stats').append(stat);
      }
      const reportStat = $('stats').querySelector('[data-kind="reports"]');
      if (reportStat && $('reports').hidden) $('stats').append(reportStat);
    });
  }
  function statButton(key, label, value, shown) {
    const pressed = $('kind-pick').value === key && $('state-pick').value !== 'closed';
    return `<button class="lbp-stat" type="button" data-kind="${key}" aria-controls="groups" aria-pressed="${pressed}">${window.LiveBoard.icon('check')}<b${value > 0 ? ' class="is-some"' : ''}>${shown}</b><small>${addressed(label, viewer)}</small></button>`;
  }
  function reportStatValue() {
    if (reportCount != null) return reportsData?.next != null ? `已读 ${reportCount}` : String(reportCount);
    if (U.offline?.()) return '—';
    return reportStatNote ? U.fieldHtml(reportStatNote, { kind: viewer }) : U.waitMissingHtml(states.get('reports')?.nextAt);
  }
  function drawReportStat() {
    const number = $('stats').querySelector('[data-kind="reports"] b');
    if (!number) return;
    number.classList.toggle('is-some', reportCount > 0);
    U.html(number, reportStatValue());
  }
  function filterBoard() {
    const picked = $('kind-pick').value, status = $('state-pick').value;
    $('stats').querySelectorAll('[data-kind]').forEach(button => {
      button.setAttribute('aria-pressed', String(status !== 'closed' && button.dataset.kind === picked));
    });
    for (const [kind, c] of cards) {
      // 退出记录在另一张卡里，按原类型筛行；“全部状态”同时保留当前和退出两张卡。
      if (kind === 'closed') c.el.hidden = status === 'pending' || picked === 'reports';
      else c.el.hidden = status === 'closed' || !!picked && picked !== kind ||
        kind === 'reports' && !reportsUnavailable && (reportCount == null && readers.reports[0].phase === 'ready' || reportCount === 0 && picked !== 'reports');
    }
    redrawClosed();
    board.only(picked && !cards.get(picked).el.hidden && closedCard.el.hidden ? picked : null);
    $('board-empty').hidden = [...cards].some(([, c]) => !c.el.hidden); showOpenMore(); balanceBoard();
  }
  $('kind-pick').addEventListener('change', filterBoard); $('state-pick').addEventListener('change', filterBoard);
  $('stats').addEventListener('click', event => {
    const button = event.target.closest('button[data-kind]');
    if (!button) return;
    $('kind-pick').value = button.getAttribute('aria-pressed') === 'true' ? '' : button.dataset.kind;
    if ($('state-pick').value === 'closed') $('state-pick').value = '';
    filterBoard();
  });
  document.querySelectorAll('a[href="#reports"], a[href="#closed"]').forEach(a => a.addEventListener('click', e => {
    const target = a.hash.slice(1);
    if (!$(target).hidden) return;
    e.preventDefault();
    $('state-pick').value = '';
    $('kind-pick').value = target === 'reports' ? 'reports' : '';
    filterBoard();
    $(target).scrollIntoView({ block: 'start' });
  }));
  $('search').addEventListener('submit', e => e.preventDefault());
  $('q').addEventListener('input', () => { query = $('q').value.trim().toLowerCase(); redrawItems(); if (reportsData) renderReports(reportsData); });
  // 卡头已经说明分组。正文只保留一行状态，等得久或读失败时照常显示用时和再读倒数。
  const readCard = (el, subject) => Object.assign(U.reading(el, {
    ghost: U.ghost.rows(1), retry: true, waitName: () => subject,
  }), { el, subject });
  const openReaders = Object.keys(KIND).map(key => readCard($(key), '事项清单'));
  const readers = {
    home: [readCard($('hero').querySelector('.card__body'), '事项统计'), ...openReaders],
    'items/closed': [readCard($('closed'), '退出记录')], reports: [readCard($('reports'), '待答汇报')],
  };
  function showRead(r, s) {
    if (r === readers.home[0] && s.offline && savedCounts(openRows)) return r.done();
    if (!s.meta.publicationRevoked && s.phase === 'none' && readGap(s.meta) !== U.againWord) return r.done(false);
    r.set(s);
    if (r.phase === 'gone') {
      const line = r.el.querySelector(':scope > .fog > .fog__say');
      line.innerHTML = r === readers.home[0] ? '连上后自动更新事项清单' :
        `<span role="img" aria-label="${r.subject}暂无缓存">—</span>`;
    }
  }
  for (const key of [...Object.keys(KIND), 'reports']) U.fold($(key + '-more'), $(key + '-box'), null, true);
  function sideHtml(trend, closed) {
    if (!Array.isArray(trend) && closed == null) {
      const s = states.get('items/closed');
      if (!s?.offline && s?.meta.publicationRevoked) return U.waitLine(U.againWord, '近 7 天下去的', s.nextAt);
      if (s?.offline) return `<p>${esc(U.offlineCardText('暂无历史记录缓存'))}</p>`;
      const note = collections.get('closed')?.empty || (s?.data || s?.readFailed ? readGap(s.meta) : U.waitWord);
      return `<p>${U.fieldHtml(note, { kind: typeof note === 'object' ? 'public' : viewer })}</p>`;
    }
    if (!Array.isArray(trend)) return closed.length ? [...closed].sort((a,b) => Date.parse(b.closed?.at || 0) - Date.parse(a.closed?.at || 0)).slice(0, 4).map(it => {
      const href = closedHref(it);
      const contents = `<span>${U.fieldHtml(U.itemTitleField(it), {kind:viewer})}</span><time>${itemDate(it.closed?.at)}</time>`;
      return href ? `<a class="closed-peek" href="${esc(href)}">${contents}</a>` : `<div class="closed-peek">${contents}</div>`;
    }).join('') : '<p>近 7 天没有下去的事</p>';
    const days = trend.slice(-7), values = days.map(d => d.open).filter(Number.isFinite);
    const C = window.LiveChart, bounds = C.limits([values]);
    const min = bounds.min, max = bounds.max;
    const step = Math.max(max >= 10 ? 2 : 1, Math.ceil((max - min + 2) / 4));
    const bottom = Math.max(0, Math.floor((min - step) / step) * step);
    const top = Math.max(bottom + 3 * step, Math.ceil((max + step) / step) * step);
    const left = Math.max(30, String(top).length * 7 + 14);
    const x = i => left + i * (284 - left) / Math.max(1, days.length - 1), y = n => 86 - (Math.min(top, n) - bottom) * 64 / (top - bottom);
    const scale = values.length ? Array.from({ length: (top - bottom) / step + 1 }, (_, i) => {
      const n = bottom + i * step;
      return `<line class="needs-trend__grid" x1="${left}" x2="284" y1="${y(n)}" y2="${y(n)}"/><text class="needs-trend__tick" x="${left - 8}" y="${y(n) + 3}" text-anchor="end">${n}</text>`;
    }).join('') : '';
    const line = C.discrete(days.map(d => d.open), x, y, { min: bottom, max: top }, { color: '#00A650' });
    const marks = C.extremes(line.marks, left, 284, 22, 86, v => v + ' 件');
    const last = days[days.length-1];
    // M946：后台每天数的是那天结束时清单上还挂着的全部事项，四类都算（你放着、要你知道也在里面），不只是要你做、要你选；不叫“未办／待办”，免得和页头“等你 N 件”对不上
    const also = addressed('含你放着、要你知道', viewer);
    const bjYear = new Date((Date.parse(window.Live?.clock?.() || '') || Date.now()) + 8 * 3600000).toISOString().slice(0, 4);
    const crossYear = days.some(d => typeof d.date === 'string' && d.date.slice(0, 4) !== bjYear);
    return `<p class="trend-last">${project ? projectScope() : '全站'} · 最后一天清单上共 <b>${last?.open == null ? U.offline?.() ? '—' : U.waitMissingHtml(states.get('home')?.nextAt, U.fieldText(last?.gap, viewer)) : esc(last.open)}</b> 件<span style="white-space: nowrap">（${also}）</span></p><svg class="needs-trend" viewBox="0 0 300 ${crossYear ? 124 : 118}" role="img" aria-label="近 7 天每天清单上共几件（${also}），缺数的日期留空">${scale}<path class="needs-trend__line" d="${line.line}"/>${marks}${days.map((d,i) => {
      const showYear = crossYear && (i === 0 || d.date.slice(0, 4) !== days[i - 1].date.slice(0, 4));
      return `${d.open == null ? '' : `<circle cx="${x(i)}" cy="${y(d.open)}" r="3"><title>${esc(d.date)} · ${esc(d.open)} 件</title></circle>`}<text x="${x(i)}" y="108" text-anchor="middle"><title>${esc(d.date)} · ${esc(d.open == null ? d.gap || '待补读数' : `清单上共 ${d.open} 件`)}</title>${esc(d.date.slice(5))}${showYear ? `<tspan x="${x(i)}" dy="11" font-size="9">${esc(d.date.slice(0, 4))}</tspan>` : ''}</text>`;
    }).join('')}</svg>`;
  }
  function renderSide() { U.html($('side-body'), sideHtml(openTrend, recentClosed)); }
  // 展开后的说明和问题整段照原文显示，不按字数截（M690，本人 11-24：字数上限是让写的人在这个字数内说清，不是显示时省略）。
  // 经过只画有内容的：后台“登记事项”“核对事项”这类纯流水（和旧的“事项已加入等你的清单”）对这件事没有信息，不画；时间取 occurred_at（M691）
  const detailReads = new Map();
  // 清单和单件分开刷新。只在当前访客名单内共用同号来源，同版或版本不明时保留受限的说法。
  let publicOrigins = new Map();
  function chooseOrigin(it, meta, prior) {
    const o = it.origin, source = U.itemOrigin(it, 'public');
    // 整条受限时清单省略来源，单件另给“事项来源仅本人可见”占位，保留这句。
    const restriction = (field, keys) => {
      if (U.privateField(o)) return 4;
      if (!o && U.visitorWholeHidden(it, '$')) return 3;
      const label = U.visitorFieldKind(o, keys);
      if (label === 'hidden' || U.privateField(o?.[field]) ||
          field === 'title' && o?.label === '来源对话标题仅本人可见') return 2;
      return label === 'rewritten' ? 1 : 0;
    };
    const title = restriction('title', ['$', 'title', 'label', 'text', 'name']);
    const model = restriction('model', 'model');
    if (title >= 2) source.href = '';
    const at = Date.parse(meta.at), group = !!meta.visitorAt, seq = meta.seq;
    const next = { at, group, seq, source, title, model };
    if (!prior) return next;
    // 同一限制的两种回包：沿用较新快照的时刻和序号，展开处用单件给的占位。
    if (title === 3 && prior.title === 4 || title === 4 && prior.title === 3) {
      const clock = meta.source !== 'fallback' && at > prior.at ? next : prior;
      return { ...clock, title: 4, model: 4, source: title === 4 ? source : prior.source };
    }
    // 两个读口同用事项快照时刻。访客成品和直读不能横比序号，后台重启也会从头数。
    if (at < prior.at) return prior;
    const numbered = Number.isSafeInteger(seq) && seq >= 0;
    const ordered = numbered && Number.isSafeInteger(prior.seq) && prior.seq >= 0;
    const fresh = meta.source !== 'fallback' && at > prior.at;
    // 同一路的新序号比旧版小，先只接收收紧；下一份快照和序号都前进才确认恢复。
    if (fresh && (group !== prior.group || ordered && seq > prior.seq ||
        numbered && at > prior.checkAt && seq > prior.checkSeq)) return next;
    // 不能确认换了新批次，分别保留各字段的限制。改写稿同刻冲突时不按到达顺序挑一份。
    for (const key of ['title', 'model']) {
      if (next[key] < prior[key]) {
        next[key] = prior[key];
        source[key] = prior.source[key];
        if (key === 'title') source.mark = prior.source.mark;
      } else if (next[key] === prior[key] && source[key] !== prior.source[key] &&
          !(fresh && (!ordered || seq === prior.seq))) {
        source[key] = '';
        if (key === 'title') source.mark = '';
      }
    }
    if (source.href !== prior.source.href || source.title !== prior.source.title) source.href = '';
    if (next.title !== prior.title || next.model !== prior.model || source.href !== prior.source.href ||
        source.title !== prior.source.title || source.model !== prior.source.model || source.mark !== prior.source.mark) return next;
    return fresh && numbered ? { ...prior, checkAt: at, checkSeq: seq } : prior;
  }
  function syncOrigins(rows, meta) {
    if (!publicOrigins.size || meta.viewer?.kind !== 'public' || meta.source === 'fallback') return;
    let changed = false;
    for (const it of rows) {
      const prior = publicOrigins.get(it.id);
      if (!prior) continue;
      const next = chooseOrigin(it, meta, prior);
      publicOrigins.set(it.id, next);
      changed ||= U.itemOriginHtml(next.source) !== U.itemOriginHtml(prior.source) || next.source.href !== prior.source.href;
    }
    if (changed) redrawItems();
  }
  const ledgerOnly = h => /^(?:登记事项|核对事项|事项已加入等你的清单)$/u.test(String((h?.text && typeof h.text === 'object' ? h.text.text : h?.text) ?? '').trim());
  function details(ul) {
    for (const [btn, stop] of detailReads) if (!btn.isConnected) stop();
    for (const btn of ul.querySelectorAll('[data-text-toggle]')) {
      const row = btn.closest('.row'), title = row.querySelector('.row__title'), opened = row.dataset.textOpen === 'true';
      requestAnimationFrame(() => { btn.hidden = !opened && title.scrollHeight <= title.clientHeight + 1; }); btn.textContent = opened ? '收起' : '展开'; btn.setAttribute('aria-expanded', String(opened));
      btn.onclick = () => {
        const open = row.dataset.textOpen !== 'true';
        const update = () => { row.dataset.textOpen = String(open); btn.textContent = open ? '收起' : '展开'; btn.setAttribute('aria-expanded', String(open)); };
        if (open) update(); else U.anchorFold(btn, update);
      };
    }
    for (const btn of ul.querySelectorAll('[data-detail]')) {
      if (btn._fold) { btn._paintOrigin?.(); continue; }
      btn._fold = true;
      const row = btn.closest('.row'), box = document.createElement('div'); box.className = 'fold row__detail'; box.innerHTML = '<div></div>'; row.querySelector('.row__text').append(box);
      U.fold(btn, box, target => new Promise(resolve => {
        btn._paintOrigin = null;
        U.html(target, '');
        const reading = U.reading(target, { ghost: U.ghost.rows(2) }); let detailWatch;
        const stop = () => { detailReads.delete(btn); detailWatch?.stop(); if (!btn.isConnected) box.remove(); box._loaded = false; resolve(false); };
        detailReads.set(btn, stop);
        detailWatch = window.Live.watch(`items/${encodeURIComponent(btn.dataset.detail)}`, null, {
            phase(s) { if (s.data == null && !s.meta.publicationRevoked && s.phase !== 'none') reading.set(s); },
          link(s) {
            if (!btn.isConnected) { stop(); return; }
            const revoked = U.publicationNote('这件事', s.meta);
            if (s.data == null && (revoked || ['none', 'gone'].includes(s.phase))) {
                btn._paintOrigin = null;
                const note = revoked || (s.offline ? '这块没存下来，连上后补上。' : readGap(s.meta, '这件事', s.warming));
                U.html(target, `<p class="row__sub">${U.fieldHtml(note, { kind: s.meta.status === 403 ? 'public' : viewer })}</p>`, false);
              reading.done(false); resolve(false);
            }
            U.blockNote(target, s);
          },
          data(d, meta) {
            btn._paintOrigin = null;
            if (!d) { U.html(target, '', false); return; }
            // 展开里最后一行“看这件的详情 ›”，进这件事自己的详情页（和“近 7 天下去的”点标题进的是同一页；本人 SHIP10 选 A）。
            // 访客能看到这张卡就能进，那页里只给本人看的照那页原来的权限
            const href = closedHref({ ...d, id: btn.dataset.detail });
            const openLink = href ? `<a class="more item-open" href="${esc(href)}">看这件的详情 ›</a>` : '';
            const id = btn.dataset.detail, prior = publicOrigins.get(id);
            const shared = prior && (d.origin || U.visitorWholeHidden(d, '$')) && viewer === 'public' && meta.viewer?.kind === viewer && meta.source !== 'fallback' && d.id === id && !d.closed;
            if (shared) syncOrigins([d], meta);
            let content = (d.detail_text ? `<p class="row__line" style="white-space: pre-line">${U.itemExplanation(d, 'detail_text', U.fieldHtml(d.detail_text, { kind: viewer }), viewer)}</p>` : '') + (Array.isArray(d.questions) ? d.questions : []).map(q => `<p class="row__line" style="white-space: pre-line">${U.labeledHtml(q, ['$', 'text'], '这道待答问题', viewer, U.fieldHtml(U.capText(q.text && typeof q.text === 'object' ? q.text : q, Infinity), { kind: viewer }))} </p><div class="item-options">${optionActions(d, q)}</div>`).join('') + (Array.isArray(d.history) ? d.history : []).filter(h => !ledgerOnly(h)).map(h => `<p class="row__sub">${U.date(h.occurred_at || h.at)} ${U.time(h.occurred_at || h.at)} · ${U.labeledHtml(h, ['$', 'text'], '这一步的处理记录', viewer, U.fieldHtml(h.text, { kind: viewer }))}</p>`).join('');
            if (d.rewrite === 'pending' && itemText(d) != null && itemText(d) !== '') content = `<p class="row__line">${U.fieldHtml(U.itemTitleField(d), { kind: viewer })}${d.at ? ` · ${U.date(d.at)} ${U.time(d.at)}` : ''}</p>` + content;
            let tail = row.querySelector('.item-source') ? '' : runSource(d);
            if (d.closed) tail += `<p class="row__sub">${U.fieldHtml(closedText(d), { kind: viewer })} · ${U.date(d.closed.at)} ${U.time(d.closed.at)}</p>${d.closed.to ? `<a class="more" href="${esc(route('/live/item/?id=' + encodeURIComponent(d.closed.to)))}">看并入的事 ›</a>` : ''}`;
            const paint = source => {
              const line = source.href ? U.itemOriginHtml({ ...source, title: source.title || '打开来源' }, title => `<a class="more" href="${esc(route(source.href))}">${title} ›</a>`) : U.itemOriginHtml(source);
              U.html(target, content + (line ? `<p class="row__sub">${source.href ? '' : '来源：'}${line}</p>` : '') + tail + openLink);
            };
            if (shared) {
              btn._paintOrigin = () => paint(publicOrigins.get(id)?.source || {});
              btn._paintOrigin();
            } else paint(U.itemOrigin(d, viewer));
            reading.done(); resolve(true);
          },
        });
      }), true);
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        row.classList.toggle('is-expanded', open);
        if (!open) detailReads.get(btn)?.();
      });
    }
  }
  // 这张卡是哪一轮自动任务弄出来的：后台 automation_runs 写明了才写，点了到那一轮；老卡没写的不按标题、时间去猜（本人 11-24 定的来回的路）
  const runSource = it => { const runs = window.LiveRuns?.sources(it, viewer) || []; return runs.length ? `<p class="row__sub item-source">来源：${runs.map(r => r.href ? `<a href="${esc(route(r.href))}">${esc(r.label)} ›</a>` : esc(r.label)).join('、')}</p>` : ''; };
  const sourceAt = data => Object.hasOwn(data, 'source_at') ? data.source_at : data.at;
  function showCutoff(key, data) {
    const text = data ? U.olderNote(sourceAt(data), { q: data.q, stale: data.stale }) : '';
    const sub = cards.get(key).sub;
    U.html(sub, esc(text));
    sub.hidden = !text;
    return !!text;
  }
  const itemRecordedAt = it => it.recorded_at || it.changed || it.born;
  const selected = new Map(), selectable = new Map(); // 事项 → 是否先用勾选框或行空白勾上
  const selection = $('item-selection'), selectionActions = $('item-selection-actions');
  // 多选按类选办法：类的顺序照页面上的组；办法的顺序照卡上的按钮
  const PLAN_ORDER = ['ack', 'later', 'decline', 'close_report'], PLAN_KINDS = ['do', 'choose', 'later', 'know', 'reports'], PLAN_LABEL = { ...KIND, reports: '汇报' };
  const planPicks = new Map();   // 勾上的哪一件 → 选中的办法
  let planAvailable = new Map(), planWriting = false;
  // 这一行的这颗按钮是哪种办法（不办了、晚点提醒、我知道了、关掉）；问情况、去办这类不算
  const planIntent = (item, action) => { const key = pickIntent(item, action), intent = key === 'decline_copy' ? 'decline' : key; return PLAN_ORDER.includes(intent) ? intent : ''; };
  const rowIntents = item => PLAN_ORDER.filter(intent => item.actions.some(action => planIntent(item, action) === intent));
  const planKind = item => rowIntents(item).includes('close_report') ? 'reports' : item.kind;
  // M663：访客版按钮照样摆出来（多选框也是），没配对的设备点了弹全站共用的可信设备说明框（M803），什么都不改（定稿卡-等你的事 第一节第 4 条）。
  const CLOSE_INTENTS = ['ack', 'later', 'decline', 'close_report'];
  const pickIntent = (it, action) => viewer === 'owner' ? (action.intent === 'done' ? '' : U.itemIntent(it, action)) : CLOSE_INTENTS.includes(action.intent) ? action.intent : '';
  function checkbox(it) {
    if (!it.actions?.some(action => pickIntent(it, action))) return '';
    selectable.set(it.id, it);
    return '<label class="items-choice" data-slot="pick" title="多选：勾上几件，一起确认"><input type="checkbox" data-select-item="' + esc(it.id) + '" aria-label="选择 ' + esc(itemText(it)) + '"' + (selected.has(it.id) ? ' checked' : '') + '></label>';
  }
  function renderSelection() {
    const available = new Map();
    const boxes = document.querySelectorAll('[data-select-item]');
    for (const box of boxes) {
      const id = box.dataset.selectItem, item = selectable.get(id);
      if (item) available.set(id, item);
    }
    // M972：清单一时没读到（后台正在准备、读不到时整块换成一句话）时，勾上的不丢，栏也不收，读回来照样勾着；读回来了还找不到（办掉了、被筛掉了）才去掉
    const unread = Object.keys(KIND).some(key => collections.has(key) && collections.get(key).items == null) || reportCount === null && !!reportsData;
    for (const [id, checkedFirst] of selected) {
      if (!available.has(id) && unread && selectable.has(id)) available.set(id, selectable.get(id));
      const item = available.get(id);
      if (item && rowIntents(item).includes(planPicks.get(id))) continue;
      planPicks.delete(id);
      if (!item || !checkedFirst) selected.delete(id);
    }
    for (const id of planPicks.keys()) if (!selected.has(id)) planPicks.delete(id);
    for (const box of boxes) box.checked = selected.has(box.dataset.selectItem);
    planAvailable = available;
    const open = selected.size > 0;
    selection.classList.toggle('is-open', open); selection.inert = !open; selection.setAttribute('aria-hidden', String(!open));
    U.html($('item-selection-count'), '已选<b>' + selected.size + '</b>件');
    markPicks();
    const picked = planPicks.size;
    const signature = JSON.stringify([picked, planWriting]);
    if (selectionActions.dataset.signature === signature) return;
    selectionActions.dataset.signature = signature;
    U.html(selectionActions, '<button class="btn btn--sm items-plan__go" type="button" data-plan-go aria-haspopup="dialog"'
      + (planWriting ? ' disabled title="正在保存选择"' : !picked ? ' disabled title="勾上的几行还没点办法"' : '') + '>' + (planWriting ? '正在办…' : picked ? '确认（' + picked + ' 件）' : '确认') + '</button>');
  }
  // 勾上的行里，选中的那颗办法按钮标成按下（绿字绿边）；行重画以后跟着 renderSelection 再标一遍
  function markPicks() {
    for (const btn of document.querySelectorAll('button[data-action-set][data-act]')) {
      const id = btn.dataset.item, hit = selected.has(id) && U.actionAt?.(btn);
      const intent = hit?.action && planIntent(hit.item, hit.action);
      if (intent) btn.setAttribute('aria-pressed', String(intent === planPicks.get(id))); else btn.removeAttribute('aria-pressed');
    }
  }
  // 多选开启后，办法按钮也能勾上这一行。再点同一个办法时，只保留原先就勾着的行。
  document.addEventListener('click', event => {
    const btn = event.target.closest?.('button[data-action-set][data-act]');
    const id = btn?.dataset.item;
    if (!selected.size || !planAvailable.has(id)) return;
    const hit = U.actionAt?.(btn), intent = hit?.action && planIntent(hit.item, hit.action);
    if (!intent) return;
    event.preventDefault(); event.stopPropagation();
    if (planPicks.get(id) === intent) {
      planPicks.delete(id);
      if (!selected.get(id)) selected.delete(id);
    } else {
      if (!selected.has(id)) selected.set(id, false);
      planPicks.set(id, intent);
    }
    renderSelection();
  }, true);
  $('groups').addEventListener('click', event => {
    if (event.target.closest('button, a, label, input, select, summary, .row__detail')) return;
    event.target.closest('.lb-item')?.querySelector('[data-select-item]')?.click();
  });
  // 多选核对框（本人 11-26 02:12、03:0x：“核对框最终看一下”）。放在本页自己的代码里，不动全站共用的确认框（本人 03:19：共用特别容易改旧出新）。
  // 一件一行“类 · 这件 → 办法”，勾了没选办法的写“没选办法，这次不动”；框底一句去向，“返回改”“确认，办这 N 件”（N 只数选了办法的）。
  // 不同办法一次提交；只有后台确认写成的才撤下。
  const PLAN_TO = { ack: '我知道了', later: '晚点提醒（挪到“你放着”）', decline: '不办了', decline_copy: '不办了（有后续，复制给 AI）', close_report: '关掉' };
  function confirmPlan(trigger, all, { start, done, complete }) {
    const live = window.Live, plan = all.filter(p => p.intent);
    if (!plan.length || plan.some(p => U.itemWriting(p.item.id)) || document.querySelector('.live-item-confirm[open]')) return;
    if (!live?.canOwnerAct?.()) { if (viewer !== 'owner') window.TrustModal?.show(); else U.itemFeedback('不是可信设备'); return; }
    const intentOf = p => p.intent === 'decline' && p.item.decline_followup ? 'decline_copy' : p.intent;
    const writes = plan.filter(p => U.itemWriteAction(intentOf(p)));
    if (writes.length > 30) { U.itemFeedback('一次最多办理 30 件，请少选几件再确认。'); return; }
    if (writes.some(p => !p.item.item_version || !p.item.owner_actions?.includes(U.itemWriteAction(intentOf(p))))) {
      U.itemFeedback('这件事刚刚有变化，请重读后再试。'); return;
    }
    const used = new Set(plan.map(intentOf)), off = ['ack', 'decline'].filter(intent => used.has(intent)).map(intent => U.itemLabels[intent]);
    const note = [off.length && off.join('、') + '的从“等你的事”撤下', used.has('later') && '晚点提醒的挪到“你放着”', used.has('close_report') && '关掉的汇报从“等你答的汇报”撤下',
      used.has('decline_copy') && '有后续的不办了复制成一段话，贴给 AI 处理后续'].filter(Boolean).join('；') + '。';
    const dialog = document.createElement('dialog');
    dialog.className = 'live-item-confirm live-item-confirm--plan';
    dialog.setAttribute('aria-labelledby', 'live-item-confirm-title');
    dialog.setAttribute('aria-describedby', 'live-item-confirm-name live-item-confirm-note');
    dialog.innerHTML = `<div class="live-item-confirm__card">
      <button type="button" data-cancel class="live-item-confirm__x" aria-label="关闭核对框">×</button>
      <h2 id="live-item-confirm-title">核对一下，办这 ${plan.length} 件？</h2>
      <ul id="live-item-confirm-name" class="item-plan">${all.map(p => `<li><span class="item-plan__kind" data-kind="${esc(p.kind)}">${esc(p.label)}</span><span class="item-plan__name">${esc(U.fieldText(p.item.text || p.item.title, 'owner'))}</span>${p.intent ? `<span class="item-plan__to">→ <b>${esc(addressed(PLAN_TO[intentOf(p)], viewer))}</b></span>` : '<span class="item-plan__to is-skip">→ 没选办法，这次不动</span>'}</li>`).join('')}</ul>
      <div class="item-plan__foot"><p id="live-item-confirm-note">${esc(addressed(note, viewer))}</p>
      <div class="live-item-confirm__buttons"><button type="button" data-cancel autofocus>返回改</button><button type="button" data-apply>确认，办这 ${plan.length} 件</button></div></div></div>`;
    U.showItemDialog(dialog, trigger, async () => {
      start();
      try { await U.saveItems(plan.map(p => ({ item: p.item, intent: intentOf(p) })), { complete, batch: true }); }
      finally { done(); }
    });
  }
  // 点“确认”弹核对框（confirmPlan）；办成的从勾选里去掉，没办成、没回结果的和没选办法的照旧勾着、选的办法也留着，能再点
  selectionActions.addEventListener('click', event => {
    const go = event.target.closest('[data-plan-go]');
    if (!go || go.disabled) return;
    const order = item => PLAN_KINDS.indexOf(planKind(item));
    const plan = [...selected.keys()].map(id => planAvailable.get(id)).filter(Boolean).sort((a, b) => order(a) - order(b))
      .map(item => ({ item, intent: planPicks.get(item.id) || '', kind: planKind(item), label: PLAN_LABEL[planKind(item)] || '其他' }));
    confirmPlan(go, plan, {
      start() { planWriting = true; renderSelection(); },
      done() { planWriting = false; renderSelection(); },
      complete(ids) { ids.forEach(id => selected.delete(id)); redrawItems(); if (reportsData) renderReports(reportsData); renderSelection(); },
    });
  });
  document.addEventListener('change', event => {
    const id = event.target.dataset.selectItem;
    if (!id) return;
    if (event.target.checked) selected.set(id, true); else selected.delete(id);
    renderSelection();
  });
  selection.querySelector('[data-clear]').addEventListener('click', () => {
    selected.clear(); renderSelection();
  });
  const normalizeNote = note => sp(note).replace(/\s+/g, ' ').trim();
  const stalePrefix = /^(?:这次没读到[，,]\s*(?:最近一次记录于|上一次读到是)|数据截止|数据停在)\s*/;
  function staleReading(it) {
    if (!['gray', 'off'].includes(it.light) || (it.gray_reason && it.gray_reason !== 'stale') || it.last_level === 'red') return;
    const source = itemRecordedAt(it), stamp = Date.parse(source), why = normalizeNote(U.fieldText(it.why, viewer));
    if (!Number.isFinite(stamp) || (why && !stalePrefix.test(why)) || /最后读到/.test(why)) return;
    const time = U.time(source, Object.hasOwn(it, 'source_at') ? undefined : it.at_precision);
    const { note } = U.status({ ...it, source_at: source, level: it.light, partial: [], attention_count: 0, gray_count: 0, ai_fixing_count: null });
    if (note) return { stamp, time, note, key: JSON.stringify([stamp, time, normalizeNote(note)]) };
  }
  // M947：日期一并显示本期起办日和每月的日号（后台给整数 monthly_day）。
  const monthlyDay = it => Number.isInteger(it.monthly_day) && it.monthly_day >= 1 && it.monthly_day <= 31 ? `每月 ${it.monthly_day} 日` : '';
  const itemDate = stamp => stamp ? U.cutoffStamp(stamp, 'date', displayClock(), false) : '';
  const itemWhen = stamp => [itemDate(stamp), U.time(stamp)].filter(Boolean).join(' ');
  const narrowItems = matchMedia('(max-width: 900px)');
  const itemWords = Intl.Segmenter && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  narrowItems.addEventListener('change', redrawItems);
  function markItemWords(html) {
    // 字段已经过转义，只给汉字词加标记，保留原来的时间标记和链接。
    return itemWords ? html.replace(/<[^>]*>|[\p{Script=Han}]{2,}/gu, part => part.startsWith('<') ? part :
      Array.from(itemWords.segment(part), ({ segment }) => segment.length > 1 ? `<span class="item-word">${segment}</span>` : segment).join('')) : html;
  }
  const wrapItemWords = html => narrowItems.matches ? markItemWords(html) : html;
  function detailTitle(text) {
    const title = text.replace(/\p{Script=Han}{2}(?=[。！？]?$)/u, '<span class="live-unit">$&</span>');
    return `${title}&nbsp;<span class="more__chev">›</span>`;
  }
  function row(it, closed = false, shared = '') {
    function brief(html) {
    return html;   // 两版同一套（本人禁令 11-24 14:16）：两版都给全文，访客版不再先收成一句
    }
    const field = U.itemTitleField(it);
    const mark = U.itemTitleMark(it, viewer, U.visibilityNote(field, viewer, '这件事的内容'));
    const monthly = monthlyDay(it);
    const deadline = it.due && `${itemWhen(it.due)} 前${it.kind === 'choose' ? '要选' : '要办'}`;
    // 晚点提醒只改 act_from。转回待办时，截止后的提醒也不能当成起办时间。
    const from = it.act_from && (it.due ? itemWhen(it.act_from) : itemDate(it.act_from));
    const reminder = from && it.due && (it.kind === 'later' || Date.parse(it.act_from) >= Date.parse(it.due));
    const start = from ? `${from} ${reminder ? '提醒' : monthly ? '起办' : '起该办了'}`
      : it._landed && it.kind === 'later' ? '提醒时间还没确认' : '';
    const schedule = [start, monthly].filter(Boolean).join(' · ');
    let closing = it.closed?.text;
    if (typeof closing === 'string') closing = viewer === 'owner' ? closing.replace(/^本人(?=已|在|提交|关掉)/, '你') : addressed(closing, viewer);
    if (typeof closing === 'string' && it.closed?.kind === 'expired') closing = closing.replace(expiredText, '展示期已到');
    const mobile = it.mobile && typeof it.mobile === 'object' ? it.mobile : ({ phone: '手机能办', computer: '要在电脑上办', in_person: '要本人到场' })[it.mobile];
    const endedAt = it.closed?.at;
    const endedLabel = endedAt ? itemWhen(endedAt) : it._landed && '时刻还没确认';
    const age = closed || it.kind === 'later' ? '' : (it.waiting_at ? '' : itemAge(it))
      || (it.kind === 'know' ? U.ago(it.episode_at || it.born, displayClock()) : waited(it));
    const now = !closed && U.capText(it.now, 60, true);
    const sub = closed ? [...(sameStart(closing, closedText(it)) || it.closed?.kind === 'expired' && expiredText.test(sp(closing)) ? [closing] : [closedText(it), closing]), endedLabel, it.repeats > 1 && `同一件事关过 ${it.repeats} 次`] : [now, it.kind !== 'know' && mobile, it.kind !== 'know' && it.minutes != null ? `约 ${sp(it.minutes)} 分钟` : '', age, deadline, schedule];
    if (closed && KIND[it.kind]) sub.unshift('原分类：' + (addressed(KIND[it.kind], viewer)));
    // 标题和来源整句显示，放不下就换行，不按字数截成“…”（M760，同 M690：字数上限是给写的人的，不是显示时省略）
    const titleField = U.fieldHtml(field, { name: closed ? '已关闭事项' : '待办事项', place: 'title', kind: viewer });
    const privateTitle = U.visitorPrivateText(titleField, viewer, '事项标题');
    const titleText = U.itemTextUnits(titleField);
    // 占位行的标题已写清“〈哪一样〉仅本人可见”时，旁边不再重复同一句。
    const markSaid = mark.replace(/<[^>]*>|🔒/g, '').trim(), shownMark = privateTitle || markSaid === titleText.replace(/<[^>]*>/g, '').trim() ? '' : mark;
    // 已关掉的不再加“当时记录：”，直接说是什么事（本人 11-23 11:54）。
    const href = closed && closedHref(it);
    const title = privateTitle ? `<span class="item-private-title">${privateTitle}${href ? `<a class="row__title" href="${esc(href)}" aria-label="看事项详情">›</a>`
      : !closed && it.detail ? `<button class="row__title detail-toggle" type="button" data-detail="${esc(it.id)}" aria-label="看事项详情">›</button>` : ''}</span>`
      : href ? `<a class="row__title" href="${esc(href)}">${titleText}</a>` : !closed && it.detail
      ? `<button class="row__title detail-toggle" type="button" data-detail="${esc(it.id)}">${wrapItemWords(detailTitle(titleText))}</button>`
      : `<span class="row__title">${closed ? titleText : wrapItemWords(titleText)}</span>`;
    const sourceText = closed ? '' : U.itemOriginHtml(it.origin && publicOrigins.get(it.id)?.source || U.itemOrigin(it, viewer));
    const subtitle = sub.filter(s => s && !(/正在换说法|仅本人可见/.test(sp(s)) && sp(s) === itemText(it)) && !(U.offline?.() && /还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|正在读/.test(sp(s)))).map((s, i, all) => {
      let html = U.itemTextUnits(U.fieldHtml(s, { kind: viewer }));
      if (!closed && i === 0 && s === now) html = U.itemExplanation(it, 'now', html, viewer, true);
      if (s === closing) html = html.replace(/(?:自动任务页|跟进(?=[。<]|$))(?![^<]*>)/g, '<span class="live-unit">$&</span>');
      if (i < all.length - 1 || sourceText) html = html.replace(/。((?:<\/[a-z]+>)*)$/, '$1');
      return `<span class="item-bit${s === schedule || /^(?:已等|约 |挂了 |(?:\d{4}-)?\d\d-\d\d|同一件事关过 )/.test(sp(s)) ? ' item-keep' : ''}">${closed ? html : wrapItemWords(html)}</span>`;
    }).join('') + (sourceText ? `<span class="item-bit">${wrapItemWords(sourceText)}</span>` : '');   // 后面还接“ · ”的一段，句尾“。”去掉，不写成“到了。 · 约 2 分钟”（r83 返修第三轮）
    // M225：卡片只报自己的记录时刻；整组采集时刻（stale_text/gap）已在页头说过，不再逐卡重复。
    const { lamp, note } = U.status({ ...it, source_at: itemRecordedAt(it), stale_text: null, gap: null, level: it.light }, { small: true });
    const detail = shared && (note === shared || note.startsWith(`${shared} · `)) ? note.slice(shared.length + 3) : note;
    return { key: it.historyKey || it.id, cls: 'row row--flat lb-item', html: `${['green', 'ok'].includes(it.light) ? '' : lamp}<div class="row__text"><p class="row__main">${title}${shownMark ? `<span class="row__meta">${shownMark}</span>` : ''}<button type="button" class="more item-expand" data-text-toggle hidden aria-expanded="false">展开</button></p>${subtitle ? `<div class="row__sub">${brief(subtitle)}</div>` : ''}${detail ? `<p class="row__sub">${detail}</p>` : ''}${runSource(it)}${it.closed?.to ? `<a class="more" href="${esc(route('/live/item/?id=' + encodeURIComponent(it.closed.to)))}">看并入的事 ›</a>` : ''}</div><div class="row__acts">${actions(it)}${!closed ? checkbox(it) : ''}</div>` };
  }
  function list(key, items, empty, renderer = row, animate = true, partial = false) {
    collections.set(key, { items, empty, renderer, partial });
    const known = Array.isArray(items);
    const closedKind = key === 'closed' ? $('kind-pick').value : '';
    if (key !== 'closed' && key !== 'reports') items = withLanded(key, items);
    items = (items || []).filter(it => (key === 'closed' || it._landed || !hiddenByWrite(it) && !U.justSaved(it)) && (!query || matchesQuery(it)) && (!KIND[closedKind] || it.kind === closedKind));
    if (key !== 'closed' && key !== 'reports') {
      U.blockNote($(key), null);
      items = dueOrder(items);
    }
    // 新私事规则（本人 11-24 02:56）：访客版不再按条藏，组标题只数看得到的行，也不再写“另有 N 件仅本人可见”。
    // 退出记录的总数由接口给。合并成一行的同名记录仍按原件数算。
    const pieces = key === 'closed' ? items.reduce((n, it) => n + (it.repeats || 1), 0) : items.length;
    const green = n => n > 0 ? '<b class="lb-count__n">' + n + '</b>' : n;   // 加绿（GREENIMG1126）：大于 0 的件数绿
    let count = partial ? '已读部分' + (items.length ? ' · ' + green(items.length) + ' 件' : '') : known ? green(pieces) + ' 件' : '';
    const limit = key === 'closed' ? closedLimit() : null;
    if (key === 'closed' && known) {
      const filtered = !!closedKind || !!query;
      const total = closedTotal == null ? (partial || filtered ? null : pieces) : Math.max(closedTotal, pieces);
      const tally = (label, n, unit = '件') => `<span class="live-unit">${label} ${green(n)} ${unit}</span>`;
      const loaded = (filtered && partial ? '<span class="live-unit">已读部分</span><wbr>' : '') + tally(filtered ? '匹配' : '已读', pieces);
      const parts = [total == null ? loaded : tally('下去了', total)];
      if (total != null && (partial || filtered || total !== pieces)) parts.push(loaded);
      if (items.length > limit || pieces !== items.length) parts.push(tally('已列出', Math.min(items.length, limit), '条'));
      count = parts.join('&nbsp;· ');
    }
    U.html(cards.get(key).title, (addressed(labels[key], viewer)) + (count ? '<span class="lb-count">（' + count + '）</span>' : ''));
    // M1827（取代 M665、M852）：近 7 天下去的两版都不按类别分组，首批和续页合起来按下去的时间倒序。
    // 时刻相同的保留回包原来的先后。
    const ul = $(key + '-list');
    if (key === 'closed') {
      const when = it => Date.parse(it.closed?.at) || 0;
      items.sort((a, b) => when(b) - when(a));
      closedBuffered = Math.max(0, items.length - limit);
      // 接口总数包含会合在同一行的重复记录。取齐后才知道还剩多少行。
      closedRemaining = partial ? null : closedBuffered;
      items = items.slice(0, limit);
    }
    U.list(ul, items.length ? items.map(it => renderer(it)) : wait(empty), { animate });
    if (key === 'closed') showClosedMore();
    details(ul); renderSelection();
  }
  let openRows = null, openReading = null, readOpen;
  function savedCounts(page) {
    return page?.kind === 'public' && page.meta.source === 'fallback' && page.items && !page.meta.withdrawn &&
      !page.meta.publicationRevoked && Object.keys(KIND).some(key => Number.isFinite(page.counts?.[key]));
  }
  function showOpenMore() {
    const picked = $('kind-pick').value;
    openMore.hidden = shownPage?.cursor == null || !collections.get('do')?.partial || $('state-pick').value === 'closed' || !!picked && !Object.hasOwn(KIND, picked);
    retryNote(openMore, !openMore.hidden && openReading.exhausted);
    if (openMore.hidden) return;
    openMore.disabled = !!openReading.loading;
    openMore.title = openMore.disabled ? '正在读取后续事项' : '';
    openMore.innerHTML = openReading.retrying ? U.waitCell(U.againWord, '后续事项', true, openReading.retryAt) : openReading.loading ? U.waitCell(U.waitWord, '正在读后续事项', true) : U.esc(openReading.withdrawn ||
      (openReading.failed && !openReading.exhausted ? '重试后续事项 ›' : '继续读后续事项 ›'));
  }
  function watchOpen(render) {
    function draw(firstOpen) {
      const s = states.get('home'), meta = s?.meta;
      const hasHeader = s?.viewer?.kind === openRows.kind && s.data?.needs && !s.warming;
      if (openRows.items || hasHeader || openRows.meta.withdrawn || openRows.meta.publicationRevoked || openRows.meta.source === 'fallback') U.anchor(() => {
        if (!hasHeader && !savedCounts(openRows) && (openRows.meta.source === 'fallback' || openRows.meta.withdrawn)) {
          missingHome(readGap(openRows.meta), openRows.meta);
          if (s && !s.data) showRead(readers.home[0], s);
          return;
        }
        render(hasHeader ? s.data : { needs: {} }, {
          ...(hasHeader ? meta : openRows.meta), now: hasHeader ? s.now : openRows.at, firstOpen, headerMissing: !hasHeader,
        });
        queueBalance();
      });
    }
    readOpen = expand => {
      const page = openReading, cursor = page?.cursor;
      if (cursor == null || page.kind !== viewer || page.loading) return;
      if (expand) page.target = Math.max(page.target, page.depth + 1);
      page.loading = true;
      page.exhausted = false;
      page.readResult = false;
      showOpenMore();
      const query = { project, cursor };
      page.follow?.stop();
      // 续页失败时保留订阅，和第一页一起参与页眉重读，即使第一页返回 304。
      page.follow = window.Live.watch('items', query, { retrying(waiting, exhausted) {
        if (page !== openReading || page.cursor !== cursor) return;
        page.retrying = waiting; page.exhausted = exhausted; page.readResult = !waiting;
        if (waiting) { page.loading = true; showOpenMore(); }
      }, link(s) {
        if (page !== openReading || page.cursor !== cursor || !page.follow) return;
        page.retryAt = s.nextAt;
        if (page.retrying) showOpenMore();
        if (s.warming || !page.readResult && !s.publicPaused) return;
        const valid = s.viewer?.kind === page.kind && Array.isArray(s.data?.items) && s.meta.status >= 200 && s.meta.status < 400;
        const changed = valid && s.data.source_rev !== page.version;
        const failed = !valid || s.meta.at !== page.at || changed;
        if (valid && failed && (Date.parse(s.meta.at) > Date.parse(page.at) || changed && s.meta.at === page.at) && !page.reloading) {
          page.reloading = true;
          window.Live.get('items', { project }).finally(() => { page.reloading = false; });
        }
        if (failed && page.failed && !page.loading) return;
        page.loading = false;
        page.failed = failed;
        page.withdrawn = U.publicationNote('后续事项', s.meta);
        if (!failed) {
          const rows = new Map([...page.items, ...s.data.items].map(it => [it.id, it]));
          for (const it of s.data.items) page.origins.set(it, s.meta);
          page.items = [...rows.values()];
          page.cursor = s.data.next;
          page.follow.stop();
          page.follow = null;
          if (++page.depth < page.target && page.cursor != null) { syncOrigins(s.data.items, s.meta); readOpen(); return; }
          openRows = page;
        }
        draw(false);
      } });
    };
    const refresh = (d, meta) => {
      const kind = meta.viewer?.kind || 'public', firstOpen = openRows?.kind !== kind || openRows.items == null;
      const keep = !firstOpen && U.listAudience(openRows.meta) === U.listAudience(meta) && !meta.withdrawn && !meta.publicationRevoked;
      const target = keep ? Math.max(openRows.depth, openReading?.target || 0) : 2;
      const replace = firstOpen || openRows.at !== meta.at || openRows.version !== d?.source_rev;
      const items = Array.isArray(d?.items) ? [...new Map(d.items.map(it => [it.id, it])).values()] : null;
      openReading?.follow?.stop();
      const incomplete = ['partial', 'unknown', 'warming'].includes(d?.q) || d?.counts?.q === 'partial' || d?.partial?.includes('items');
      openReading = { kind, items, origins: new WeakMap(), block: d, incomplete, counts: d?.counts, version: d?.source_rev,
        hidden: d?.hidden, hiddenCounts: d?.hidden_summary?.counts, cursor: items == null ? null : d.next, at: meta.at, sourceAt: d && sourceAt(d), depth: 1, target,
        meta };
      if (!keep || target <= 1 || openReading.cursor == null) { openRows = openReading; draw(replace); }
      else syncOrigins(items, meta);
      if (items) openReaders.forEach(r => r.done());
      if (target > 1) readOpen();
    };
    window.Live.watch('items', { project }, { data: refresh, phase(s) {
      if (!s.data && !openRows?.items) openReaders.forEach(r => showRead(r, s));
    }, link(s) {
      if (!s.data && (s.meta.publicationRevoked || s.phase === 'none')) refresh(null, s.meta);
    } });
  }
  function watch(resource, render, missing) {
    let first = true;
    const query = project ? { project } : null;
    const subscribe = resource === 'home' ? cb => window.LiveHeader.watch(query, cb, { keepRevoked: true }) : cb => window.Live.watch(resource, query, cb);
    const label = resource === 'reports' ? '待答汇报' : resource === 'items/closed' ? labels.closed : '';
    const unavailable = (meta, warming) => missing((!states.get(resource)?.offline && label && U.publicationNote(label, meta)) || readGap(meta, label || addressed('等你的事', viewer), warming), meta);
    const show = s => (resource === 'home' ? readers.home.slice(0, 1) : readers[resource]).forEach(r => showRead(r, s));
    subscribe({ phase(s) { if (s.data == null && !s.meta.publicationRevoked) show(s); }, data(d, meta) {
      viewer = meta.viewer?.kind || 'public';
      if (states.get(resource)?.viewer?.kind !== viewer || meta.withdrawn || meta.publicationRevoked) {
        if (resource === 'items/closed') recentClosed = null;
        if (resource === 'reports') reportsData = null;
      }
      const draw = () => d?.q === 'warming' ? missing(U.waitWord, meta) : d ? render(d, meta) : unavailable(meta);
      if (first) draw(); else U.anchor(draw);
      // 旁卡按自己的受众画，主清单的操作身份仍以画在页面上的主表为准。
      if (resource !== 'home' && document.body.dataset.viewer) viewer = document.body.dataset.viewer;
      if (d) {
        const shown = resource === 'home' && d.needs && !Object.hasOwn(d.needs, 'items') ? readers.home.slice(0, 1) : readers[resource];
        shown.forEach(r => r.done()); first = false; queueBalance();
      }
      L.lightUp([$('hero'), $('groups'), $('closed'), $('reports'), $('notices')]); }, link(s) {
      states.set(resource, s);
      if (resource === 'home' && (s.offline || !s.meta.publicationRevoked)) {
        if (shownReading?.at && !shownReading.path) shownReading.path = s.readingPath;
        bar?.set(s);
      }
      if (resource === 'home' && s.data && s.now && s.now !== at) render(s.data, { ...s.meta, now: s.now });
      L.offline(s.offline);
      const reportsWarming = resource === 'reports' && s.warming && !s.offline && !reportsUnavailable;
      if (s.data == null && (s.meta.publicationRevoked || s.phase === 'none' || reportsWarming)) {
        show(s);
        unavailable(s.meta, s.warming);
      }
      if (resource === 'items/closed') closedNote(s);
      else U.blockNote(resource === 'home' ? $('hero').querySelector('.card__body') : $('reports'), s);
    } });
  }
  const missingHome = (text, meta = {}) => {
    const currentViewer = ((meta.publicationRevoked || savedCounts(openRows)) && openRows?.items && openRows.meta.viewer) || meta.viewer;
    viewer = currentViewer?.kind || viewer;
    const header = states.get('home');
    if (header?.meta.publicationRevoked && !header.offline) bar?.set({ ...header, viewer: currentViewer || header.viewer });
    pageTitle();
    const note = (!header?.offline && U.publicationNote(addressed('等你的事', viewer), meta)) || text;
    U.html($('stats'), ''); U.html($('head'), ''); U.html($('note'), U.fieldHtml(note, { kind: meta.status === 403 ? 'public' : viewer }));
    L.tone($('hero'), 'off');
    renderHome({ needs: {} }, { ...meta, viewer: { kind: viewer }, headerMissing: true, blockMissing: meta.publicationRevoked ? '' : text });
  };
  // M981、M903：回执到了、卡已撤下（或挪进“你放着”）而清单统计还没跟上时，页头“等你 N 件”和四个数照页面上实际摆着的算；
  // 后台读数跟上以后（这件不在清单里了、或换成新版本）就照后台的数，不再另减另加
  function movedCounts(rows) {
    const moved = Object.fromEntries(Object.keys(KIND).map(key => [key, 0]));
    for (const it of rows || []) if (Object.hasOwn(moved, it.kind) && (hiddenByWrite(it) || U.justSaved(it))) moved[it.kind]--;
    for (const [id, w] of landed) if (w.key === 'later' && !(rows || []).some(it => it.id === id && it.item_version !== w.version)) moved.later++;
    return moved;
  }
  let lastHome = null, shownPage, filling, syncedList;
  const audience = m => U.listAudience(m) + ':' + m.viewer?.device;
  // 收紧公开范围的标记只比较两份中都在的事项。已经退出的一件不能凭旧标记把整张旧名单留下。
  function olderList(page, next) {
    const ids = new Set(next.items.map(it => it.id));
    return window.Live.olderBlock({ ...page.block, items: page.items.filter(it => ids.has(it.id)) }, next);
  }
  // 页眉只有件数。两路都读到了而且统计确实矛盾，才向同一项目的完整首页补这份名单。
  function alignList(page, needs, meta) {
    const scope = audience(meta), keys = Object.keys(KIND);
    const online = page?.items && !page.incomplete && !meta.headerMissing && !U.offline() && !Object.hasOwn(needs, 'items') &&
      meta.source === 'net' && scope === audience(page.meta) && !meta.withdrawn && !meta.publicationRevoked &&
      !page.meta.withdrawn && !page.meta.publicationRevoked && !U.visitorWholeHidden(needs) && !U.visitorWholeHidden(page.block);
    if (syncedList && (!online || scope !== audience(syncedList.meta) || !olderList(page, syncedList.block) ||
        page.meta.manualReading && syncedList.base !== page || meta.manualReading && syncedList.header !== needs &&
        Date.parse(sourceAt(needs)) <= Date.parse(syncedList.sourceAt))) syncedList = null;
    if (syncedList) page = syncedList;
    const conflict = online && Date.parse(sourceAt(needs)) > Date.parse(page.sourceAt) && !needs.read_error &&
      !['partial', 'unknown', 'warming'].includes(needs.q) && needs.counts?.q !== 'partial' &&
      keys.some(k => Number.isFinite(needs.counts?.[k]) && Number.isFinite(page.counts?.[k]) && needs.counts[k] !== page.counts[k]);
    if (filling && (!conflict || filling.scope !== scope)) {
      const prior = filling;
      filling = null;
      prior.read.stop();
    }
    if (!conflict) return page;
    if (!filling) {
      const request = filling = { scope };
      request.read = window.Live.watch('home', project ? { project } : null, { link(s) {
        if (request !== filling) return;
        const full = s.data?.needs;
        if (s.meta.withdrawn || s.meta.publicationRevoked || s.publicPaused || full?.withdrawn || U.visitorWholeHidden(full)) {
          if (syncedList) {
            syncedList = shownPage = null;
            U.anchor(() => renderHome(...lastHome));
          }
          return;
        }
        if (s.readFailed && !shownPage?.items) {
          request.failed = s.meta;
          U.anchor(() => renderHome(...lastHome));
          return;
        }
        // 重新订阅可同步回放旧正文，只用这次收到的正文或未变确认。
        if (!s.refreshParts || s.warming || s.offline || s.readFailed) return;
        if (audience(s.meta) !== scope || (s.data?.filter?.id || null) !== (project || null) ||
            !Array.isArray(full?.items) || full.read_error || full.counts?.q === 'partial' || !['ok', 'stale'].includes(full.q) ||
            !keys.every(k => full.counts?.[k] === full.items.filter(it => it.kind === k).length)) return;
        const header = lastHome[0].needs;
        const sampled = Date.parse(sourceAt(full)), expected = Date.parse(sourceAt(header));
        if (!(sampled >= expected) || !olderList(openRows, full) ||
            sampled === expected && keys.some(k => full.counts[k] !== header.counts[k])) return;
        syncedList = { items: full.items, counts: full.counts, sourceAt: sourceAt(full), at: s.meta.at,
          meta: s.meta, block: full, base: openRows, header };
        U.anchor(() => renderHome(...lastHome));
        openReaders.forEach(r => r.done());
      } });
    }
    // 先有完整清单就成组保留；先有新件数则继续等对应的名单，不能用旧行拼上。
    return shownPage?.items && audience(shownPage.meta) === scope ? page : null;
  }
  watch('home', renderHome, missingHome);
  watchOpen(renderHome);
  function renderHome(d, meta) {
    lastHome = [d, meta];
    viewer = meta.viewer?.kind || 'public';
    document.body.dataset.viewer = viewer;   // 本人版标题不收行
    pageTitle();
    at = meta.now || meta.at;
    const needs = d.needs; if (d.q === 'warming' || needs?.q === 'warming') { missingHome(U.waitWord, meta); return; } if (!needs) { missingHome(readGap(meta), meta); return; }
    let page = openRows?.kind === viewer || openRows?.meta.publicationRevoked ? openRows : null;
    const withdrawn = page?.meta.withdrawn || page?.meta.publicationRevoked;
    page = alignList(page, needs, meta);
    if (!withdrawn && page?.items && Array.isArray(needs.items) && olderList(page, needs)) page = null;
    shownPage = page;
    const embedded = !withdrawn && !page?.items && Object.hasOwn(needs, 'items');
    const rows = embedded ? needs.items : page?.items;
    const listMeta = embedded ? { ...meta, at: needs.at || meta.at }
      : page?.header ? { ...page.meta, at: page.block.at || page.meta.at } : page?.meta;
    publicOrigins = new Map(viewer === 'public' ? (rows || []).map(it =>
      [it.id, chooseOrigin(it, page?.origins?.get(it) || listMeta, publicOrigins.get(it.id))]) : []);
    // 刷新仍读到旧清单时，按同一份成功回执接回刚移走的那条。
    let restored = false;
    if (viewer === 'owner') for (const item of rows || []) {
      const saved = U.savedWrite(item);
      if (!saved || landed.has(item.id) || Date.now() - saved.at > LANDED_KEEP_MS) continue;
      if ((saved.intent === 'later' || LANDED_KIND[saved.intent]) && !foundWrite(item, saved.intent, saved)) {
        landItem(item, saved.intent, saved); restored = true;
      }
    }
    const partial = embedded ? needs.q === 'partial' : page?.cursor != null || page?.incomplete;
    if (project) { if (d.filter?.id === project && d.filter.name != null) projectName = d.filter.name; drawProjectFilter(); }
    openTrend = needs.open_trend7; renderSide();
    pendingItems = new Set((rows || []).map(it => it.id)); if (reportsData) renderReports(reportsData);
    if (!project && meta.viewer?.kind === 'owner' && rows && !partial) U.pruneReceipts(rows);
    const fromList = meta.headerMissing && savedCounts(page);
    const showSummary = !meta.headerMissing || fromList;
    if (fromList) { readers.home[0].done(); L.tone($('hero'), 'off'); }
    let counts = withdrawn ? null : needs.counts;
    if (page?.items) {
      counts = page.counts;
      if (!counts && page.meta.source !== 'fallback') {
        counts = Object.fromEntries(Object.keys(KIND).map(key => {
          const count = rows.filter(it => it.kind === key).length;
          return [key, partial && !count ? null : count];
        }));
        if (partial) counts.q = 'partial';
      }
    }
    const moved = movedCounts(rows);
    if (counts && Object.values(moved).some(Boolean)) counts = { ...counts, ...Object.fromEntries(Object.keys(KIND).filter(key => Number.isFinite(counts[key])).map(key => [key, Math.max(0, counts[key] + moved[key])])) };
    const lower = key => counts?.q === 'partial' ? !Array.isArray(counts.partial) || counts.partial.includes(key) : fromList && page.incomplete;
    const waiting = (counts?.choose ?? 0) + (counts?.do ?? 0), waitingLower = ['choose', 'do'].some(lower);
    const total = waitingLower ? waiting || null : counts?.choose != null && counts?.do != null ? waiting : null;
    const head = addressed('等你', viewer) + (total == null ? '' : ` ${waitingLower ? '至少 ' : ''}${total} 件`);
    if (showSummary) U.html($('head'), U.status({ ...needs, level: needs.header_level ?? needs.level }).lamp + U.head(head?.replace(/(等你|等本人)\s*·\s*(\d+\s*件)/, '$1 $2'), { lamp: false }));
    const waits = (rows || []).filter(it => ['choose', 'do'].includes(it.kind) && !hiddenByWrite(it) && !U.justSaved(it)).map(waitingMs).filter(Number.isFinite);
    const phone = needs.phone;
    const status = U.status({ ...needs, level: needs.header_level ?? needs.level });
    const listAt = page?.sourceAt;
    const header = states.get('home'), headline = sourceAt(needs), priorAt = shownReading?.at;
    const fromPage = listAt && (!headline || Date.parse(listAt) > Date.parse(headline));
    const time = Date.parse(fromPage ? listAt : headline);
    const resource = fromPage ? page === syncedList ? 'home' : 'items' : null;
    shownReading = withdrawn ? { at: null } : Number.isFinite(time) ? { at: new Date(time).toISOString(),
      path: resource ? resource + (project ? '?' + new URLSearchParams({ project }) : '') : header?.readingPath } : undefined;
    if (shownReading?.at !== priorAt && header?.viewer?.kind === viewer && !header.meta.publicationRevoked) bar?.set(header);
    const listCutoff = page?.items && listAt && Date.parse(listAt) !== Date.parse(sourceAt(needs)) && `名单和统计截至 ${itemWhen(listAt)}`;
    const notes = [listCutoff, waits.length ? `最久一件已等 ${duration(Math.max(...waits))}` : '', phone && U.fieldHtml(phone, { kind: viewer }), ...new Set([needs, counts].filter(x => x?.q === 'partial' && x.gap).map(x => U.fieldHtml(x.gap, { kind: viewer }))), status.note];
    const headerNotes = ` · ${normalizeNote(notes.filter(Boolean).join(' · '))} · `;
    const headerAt = sourceAt(needs) ?? sourceAt(d), groups = new Map(), shared = new Map();
    for (const it of rows || []) {
      const read = Object.hasOwn(KIND, it.kind) && staleReading(it);
      if (!read) continue;
      if (!groups.has(read.key)) groups.set(read.key, []);
      groups.get(read.key).push({ it, ...read });
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const [{ stamp, time, note }] = group;
      const sameNote = headerNotes.includes(` · ${normalizeNote(note)} · `);
      const sameTime = headerAt == null ? embedded || page?.at === meta.at : Date.parse(headerAt) === stamp;
      for (const read of group) shared.set(read.it, read.note);
      if (sameNote && sameTime && !partial && group.length === rows.length) continue;
      const day = itemDate(stamp), when = [time && day === itemDate(at) ? '' : day, time].filter(Boolean).join(' ');
      const statedTime = normalizeNote(note).replace(stalePrefix, '').replace(/。$/, '');
      const extra = sameNote || statedTime === when || statedTime === time ? '' : `（${note}）`;
      notes.push(`${partial ? '已读的事项中，' : '其中 '}${group.length} 件沿用 ${when} 的记录${extra}`);
    }
    if (showSummary) {
      if (notes[1]) notes[1] = U.nowrap(notes[1]);
      U.html($('note'), notes.filter(Boolean).join(' · ').replace(/ {2,}/g, ' '));
    }
    if (showSummary) {
      const itemStats = Object.entries(KIND).map(([key, label]) => {
        const value = counts?.[key], bounded = lower(key);
        const shown = value == null || bounded && value === 0 ? U.offline?.() ? '—' : U.waitMissingHtml(states.get('home')?.nextAt, U.fieldText(counts?.gap, viewer)) : `${bounded ? '至少 ' : ''}${esc(value)}`;
        return statButton(key, label, typeof value === 'number' ? value : null, shown);
      });
      const stats = $('stats');
      if (U.html(stats, itemStats.join('') + statButton('reports', '等答的汇报', reportCount, reportStatValue()))) {
        delete stats.querySelector('[data-kind="reports"] b')._html;
      }
    }
    if (!meta.headerMissing) L.tone($('hero'), { ...needs, level: needs.header_level ?? needs.level });
    for (const key of Object.keys(KIND)) {
      const name = addressed(KIND[key], viewer);
      const reading = page?.meta || filling?.failed;
      const missing = U.publicationNote(name, reading) || meta.blockMissing || (embedded || reading ? readGap(reading, name) : U.waitWord);
      const empty = rows == null ? missing : partial ? U.offline?.() ? '已读范围还没有这类事项' : U.waitMissing(page?.meta?.nextAt || states.get('home')?.nextAt) : `没有${name}的事`;
      list(key, rows?.filter(it => it.kind === key).sort(itemOrder), empty, it => row(it, false, shared.get(it)), !meta.firstOpen && !page?.meta?.publicationRevoked && !meta.publicationRevoked, partial);
    }
    if (restored) { drawClosed(); followLanded(); }
    showOpenMore(); renderSelection();
  }
  function redrawClosed() {
    const shown = collections.get('closed');
    if (shown) list('closed', shown.items, shown.empty, shown.renderer, true, shown.partial);
  }
  function closedRows(items) {
    const seen = new Map(), ids = new Set();
    for (const it of items) {
      // 只用回包里的标记识别需要逐条保留的退出记录。
      const field = U.itemTitleField(it), shown = U.fieldText(field, viewer);
      const hiddenRow = viewer === 'public' && U.privateField(field);
      const key = hiddenRow || !shown ? it.id : it.kind + '|' + shown.replace(/\s+/g, '').replace(/[。.]$/, '');
      if (seen.has(key)) seen.get(key).repeats++;
      else {
        seen.set(key, { ...it, repeats: 1, historyKey: ids.has(it.id) ? `${it.id}:${it.closed?.at || seen.size}` : it.id });
        ids.add(it.id);
      }
    }
    return [...seen.values()];
  }
  function renderClosed(d, append = false, meta = states.get('items/closed') || {}) {
    if (!append) {
      const displayed = closedBackup && closedLimit();
      closedBackup = meta.source === 'fallback';
      if (displayed && !closedBackup && displayed > closedLimit()) expandClosed(displayed);
      if (sourceAt(d) || closedBackup) showCutoff('closed', d);
      if (closedBackup) closedRead = null;
    }
    closedItems = append ? [...new Map([...closedItems, ...d.items].map(it => [`${it.id}:${it.closed?.at || ''}`, it])).values()] : d.items || [];
    if (!append || Number.isInteger(d.total)) closedTotal = Number.isInteger(d.total) ? d.total : null;
    let restored = false;
    if (!closedBackup && viewer === 'owner' && d.items != null) for (const saved of U.savedItemClosures()) {
      const item = saved.exit || saved.ack;
      if (Date.now() - saved.at > LANDED_KEEP_MS || project && item.project !== project || landed.has(item.id)) continue;
      if (foundWrite(item, saved.intent, saved)) continue;
      landItem(item, saved.intent, saved); restored = true;
    }
    next = d.next;
    const partial = next != null;
    const empty = d.items == null ? U.offline?.() ? U.offlineCardText('—') : U.waitMissing(meta.nextAt, U.fieldText(d.gap, viewer), d.read_error) : partial ? '已读范围还没有这类事项' : '近 7 天没有下去的事';
    const shown = d.items == null ? null : closedRows(closedBackup ? closedItems : withLanded('closed', closedItems));
    list('closed', shown, empty, it => row(it, true), true, partial);
    recentClosed = shown;
    if (reportsData) renderReports(reportsData);
    renderSide();
    queueBalance();
    if (restored) followLanded();
  }
  // 先摆上的那几件变了（办成、换成后台那条、到点不摆）时重画退出列表；退出列表还没读到时不先画
  function drawClosed() { if (!closedBackup && collections.get('closed')?.items != null) renderClosed({ items: closedItems, total: closedTotal, next }); }
  let closedGap = '';
  const closedNote = s => U.blockNote($('closed'), closedGap ? { fallbackNote: closedGap } : s);
  const refreshClosed = U.refreshList(cursor => window.Live.get('items/closed', { project, cursor }, undefined, true), (d, meta) => {
    if (d && viewer === meta.viewer?.kind) U.anchor(() => renderClosed(d, false, meta));
  }, () => closedBackup ? null : ({ items: closedItems, next }), undefined, meta => viewer === meta.viewer?.kind, text => {
    closedGap = text; closedNote(states.get('items/closed'));
  });
  watch('items/closed', refreshClosed, (text, meta) => {
    refreshClosed(null, meta);
    closedBackup = false; closedRead = null;
    showCutoff('closed');
    closedItems = []; closedTotal = next = recentClosed = null; list('closed', null, text, undefined, false);
    renderSide();
    if (reportsData) renderReports(reportsData);
  });
  const canExpandClosed = () => closedBuffered >= (closedBackup ? 1 : closedBatch());
  function showClosedMore() {
    const button = $('closed-next');
    const read = closedRead && closedRead.cursor === next && closedRead.kind === viewer ? closedRead : null;
    button.hidden = next == null && !closedBuffered;
    button.disabled = !!read?.loading;
    button.title = button.disabled ? '正在读取退出记录' : '';
    button.toggleAttribute('data-needs-pc', next != null && !canExpandClosed() && !read?.exhausted);
    button.style.backgroundColor = read?.exhausted ? 'rgb(255 255 255 / .6)' : '';
    button.style.color = read?.exhausted ? 'var(--ink)' : '';
    U.html(button, read?.label || (closedRemaining > 0 ? `展开（还有 ${closedRemaining} 条）` : '展开'), false);
    retryNote(button, !button.hidden && read?.exhausted);
  }
  $('closed-next').addEventListener('click', () => {
    const limit = closedLimit() + closedBatch();
    const cursor = next, kind = viewer;
    if (cursor == null || canExpandClosed()) {
      expandClosed(limit);
      U.anchor(redrawClosed);
      queueBalance();
      return;
    }
    const read = closedRead = { cursor, kind, loading: true, label: `正在读退出记录 ${U.waitCell(U.waitWord, '退出记录')}` };
    showClosedMore();
    const follow = window.Live.watch('items/closed', { project, cursor }, { retrying(waiting, exhausted) {
      read.finished = !waiting; read.exhausted = exhausted;
      if (waiting && closedRead === read) { read.label = U.waitCell(U.againWord, '退出记录', false, read.retryAt); showClosedMore(); }
    }, link(r) {
      read.retryAt = r.nextAt;
      if (!read.finished && !r.publicPaused) {
        if (read.loading && closedRead === read && r.readFailed) { read.label = U.waitCell(U.againWord, '退出记录', false, r.nextAt); showClosedMore(); }
        return;
      }
      read.finished = false;
      queueMicrotask(() => follow.stop());
      if (closedRead !== read || viewer !== kind || next !== cursor) return;
      read.loading = false;
      // 续页的采集时刻可能晚于首屏，同一受众的事项按编号合并。
      if (r.viewer?.kind === kind && Array.isArray(r.data?.items) && r.meta.status >= 200 && r.meta.status < 400) {
        closedRead = null;
        expandClosed(limit);
        U.anchor(() => renderClosed(r.data, true));
      } else {
        read.label = U.publicationNote('退出记录', r.meta) || (read.exhausted || r.warming ? '' : U.waitMissingHtml(r.nextAt, '', r.readFailed) + ' · 重试 ›');
        showClosedMore();
      }
    } });
  });
  // M662：“近 7 天下去的”里已经记着关掉的汇报，上面“等你答的汇报”不再挂着（两处、两版同一个结果）。
  // 同一份汇报关掉后又重新弹出（编号不变，M567）时，按弹出时刻比：关掉的时刻不早于这次弹出，才算已经关了。
  const closedAt = () => new Map(closedItems.map(it => [it.id, Date.parse(it.closed?.at) || 0]));
  const closedSince = (gone, id, opened) => gone.has(id) && gone.get(id) >= (Date.parse(opened) || 0);
  // M663：访客版也摆“关掉”，点了弹全站共用的可信设备说明框（M803）。
  const reportActions = it => viewer === 'owner' || (it.actions || []).some(a => a.intent === 'close_report') ? it : { ...it, actions: [...(it.actions || []), { kind: 'direct', intent: 'close_report', label: '关掉' }] };
  function renderReports(d, meta = states.get('reports') || {}) {
    if (!Array.isArray(d.items)) {
      if (!reportsData) missingReports(U.offline?.() ? U.offlineCardText('—') : U.waitMissing(meta.nextAt, U.fieldText(d.gap, viewer), d.read_error));
      return;
    }
    reportsData = d; reportsUnavailable = showCutoff('reports', d) || d.next != null;
    const gone = closedAt();
    const rows = d.items.filter(it => !hiddenByWrite(it) && !U.justSaved(it) && (!query || matchesQuery(it)) && !closedSince(gone, it.id, it.opened) && !closedSince(gone, it.owner_item || it.item_id || it.item, it.opened) && !pendingItems.has(it.owner_item || it.item_id || it.item || it.id) && !(it.actions || []).some(a => a.href && pendingItems.has(new URL(a.href, location.origin).searchParams.get('id')))).map(reportActions);
    const drawn = rows.length ? rows.map(it => ({ key: it.id, cls: 'row row--flat lb-item', html: `${['green', 'ok'].includes(it.light) ? '' : U.status({ ...it, level: it.light }, { small: true }).lamp}<div class="row__text"><p class="row__main"><span class="row__title">${U.fieldHtml(it.text && typeof it.text === 'object' ? { ...it, ...it.text } : it, { name: '待答汇报', place: 'title', kind: viewer })}</span></p><p class="row__sub">${[it.unanswered != null ? `${sp(it.unanswered)} 题没答` : !U.offline?.() && U.waitMissingHtml(meta.nextAt), it.opened && `${itemWhen(it.opened)} 弹出`].filter(Boolean).join(' · ')}</p></div><div class="row__acts">${actions(it)}${checkbox(it)}</div>` })) : wait(d.items.length ? '汇报里的待答问题已列在前面的事里' : '没有两小时没答的汇报');
    reportCount = rows.length; reportStatNote = ''; drawReportStat(); filterBoard();
    U.html(cards.get('reports').title, `${addressed(labels.reports, viewer)}<span class="lb-count">（${d.next != null ? '已读 ' : ''}${reportCount > 0 ? `<b class="lb-count__n">${reportCount}</b>` : reportCount} 件）</span>`);
    U.list($('reports-list'), !rows.length && (query || d.next != null) ? wait(d.next != null ? '已读部分没有匹配的汇报' : '没有匹配的汇报') : drawn);
    renderSelection();
  }
  const reportMore = $('reports-next');
  cards.get('reports').box.after(reportMore);
  let reportRead;
  function resetReports() {
    reportRead?.follow?.stop();
    reportRead = null;
    reportMore.hidden = true;
    retryNote(reportMore, false);
  }
  // 两版的汇报卡都列全。沿首包的项目和原采时逐页读，搜索、去重、件数都用同一份清单。
  function readReports() {
    const page = reportRead, cursor = page?.data.next;
    if (cursor == null || page.follow) return;
    const { data, meta } = page;
    reportMore.hidden = false; reportMore.disabled = true; reportMore.title = '正在读取后续汇报';
    retryNote(reportMore, false);
    U.html(reportMore, U.waitCell(U.waitWord, '后续汇报'), false);
    let finished = false, exhausted = false;
    page.follow = window.Live.watch('reports', { project, cursor }, { retrying(waiting, done, nextAt) {
      finished = !waiting; exhausted = done;
      if (waiting) U.html(reportMore, U.waitCell(U.againWord, '后续汇报', false, nextAt), false);
    }, link(s) {
      if (page !== reportRead || !finished && !s.publicPaused && !s.meta.publicationRevoked) return;
      finished = false;
      queueMicrotask(() => {
        if (page !== reportRead || page.data.next !== cursor) return;
        page.follow.stop(); page.follow = null;
        const ok = Array.isArray(s.data?.items) && s.meta.status >= 200 && s.meta.status < 400 && !s.readFailed && !s.warming;
        const switched = ok && (s.viewer.kind !== meta.viewer.kind || viewer !== meta.viewer.kind);
        if (s.meta.publicationRevoked || s.meta.withdrawn || s.publicPaused || s.meta.status === 403 || switched) {
          missingReports(readGap(s.meta, '待答汇报'));
          if (switched) window.Live.get('reports', { project }, null, true);
          return;
        }
        const same = ok && U.listAudience(s.meta) === U.listAudience(meta) && s.meta.at === meta.at &&
          s.data.total === data.total && s.data.source_rev === data.source_rev;
        if (!same || s.data.next === cursor) {
          reportMore.disabled = false; reportMore.title = '';
          U.html(reportMore, '重试后续汇报 ›', false);
          retryNote(reportMore, exhausted);
          if (ok && !same) window.Live.get('reports', { project }, null, true);
          return;
        }
        page.data = { ...data, items: [...data.items, ...s.data.items], next: s.data.next };
        if (page.data.next == null || !page.keep) U.anchor(() => renderReports(page.data, meta));
        if (page.data.next != null) readReports(); else resetReports();
      });
    } });
  }
  reportMore.addEventListener('click', readReports);
  function missingReports(text) {
    resetReports();
    showCutoff('reports');
    reportsData = reportCount = null; reportsUnavailable = true; reportStatNote = text; drawReportStat(); filterBoard();
    U.html(cards.get('reports').title, addressed(labels.reports, viewer)); U.list($('reports-list'), wait(text), { animate: false });
    U.list($('reports-rest'), [], { animate: false }); $('reports-more').hidden = true;
  }
  watch('reports', (d, meta) => {
    resetReports();
    // 本人版重读时补齐后再换，保住后页勾选。换受众、撤回或公开范围变化时不沿用旧行。
    const keep = meta.viewer.kind === 'owner' && !meta.withdrawn && !meta.publicationRevoked &&
      reportsData?.items.length > d.items?.length && d.next != null;
    if (!keep) renderReports(d, meta);
    if (Array.isArray(d.items) && d.next != null) {
      reportRead = { data: d, meta, keep };
      readReports();
    }
  }, missingReports);
  U.onBeijingDayChange(() => {
    if (lastHome) U.anchor(() => renderHome(...lastHome));
    if (reportsData) U.anchor(() => renderReports(reportsData));
    renderSide();
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
