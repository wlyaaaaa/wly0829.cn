// 第二层，从上到下：标题卡（四个数格点了跳到那一栏）→ 今天、近 7 天、每天开了几个 → 等你 → 置顶 → 在干 → 停下没归档 → 近 7 天归档。
// 每栏先露一批，点名字或“看完整对话”进入详情。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, $ = id => document.getElementById(id), { esc, sp } = U;
  const params = new URLSearchParams(location.search);
  const route = href => { const u = new URL(href, location.origin); if (u.origin !== location.origin) return href; if (params.has('fixture') && u.pathname.startsWith('/live/')) u.searchParams.set('fixture', params.get('fixture')); return u.pathname + u.search + u.hash; };
  const actions = it => {
    const list = [...(it.actions?.length ? it.actions : [{ kind: 'copy', label: '问情况', intent: 'ask' }])];
    if (it.open && !list.some(a => a.kind === 'open')) { const open = typeof it.open === 'string' ? { target: it.open } : it.open; list.push({ ...open, kind: 'open', label: '打开对话', ...(!open.guard && !open.target && !open.href ? { target: `chat:${it.id}` } : {}) }); }
    return U.actions(it, list.map(a => ({ ...a, ...(a.kind === 'open' ? { label: '打开对话' } : a.intent === 'ask' ? { label: '问情况' } : {}), ...(a.href ? { href: route(a.href) } : {}) })));
  };
  const { rowState, stepState, planInfo, helperTotal, workingHelpers, helperActivity: helperAt, contentLocked, contentLock, stageLabel, plain } = U.chatFields;
  const stateText = c => (U.offline?.() && ['running', 'waiting', 'queued', 'reconnecting'].includes(c.state) ? '断开前' : '') + rowState(c, viewer);
  const attention = c => ['waiting', 'failed', 'reconnecting'].includes(c.state);
  const lamp = payload => U.status(payload, { small: true }).lamp;
  const who = (c, place = 'body', bare = false) => [U.draw10?.modelHtml(c, { name: place === 'title' ? 'AI 帮手' : '型号', place, kind: viewer, bare }) ?? U.fieldHtml(c.model, { name: '型号', place, kind: viewer }), c.effort && U.fieldHtml(c.effort, { name: '型号', place, kind: viewer })].filter(Boolean).join(' · '), wait = text => [{ key: 'empty', cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${U.fieldHtml(U.offline?.() && /还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|正在读|正在准备/.test(text) ? '这块没存下来，连上后补上。' : text, { name: 'AI 对话', place: 'body', kind: viewer })}</p>` }];
  // 下半截各栏：照对话数据里本来的状态分；在干、等你一直摆着，别的状态有对话才出来。
  const COLUMN = { running: { name: '在干', about: 'AI 正在往下做的对话', icon: 'play', tint: 'green', art: 'running' }, waiting: { name: '等你', about: '要你回答或选一下才能接着做', icon: 'chat', tint: 'pink', art: 'waiting' }, queued: { name: '等着', about: '排着队，还没开始', icon: 'clock', tint: 'blue', art: 'queued' }, reconnecting: { name: '在重连', about: '连接断了，正在重新接上', icon: 'wifi', tint: 'cyan' }, failed: { name: '坏了', about: '出错停下来的对话', icon: 'alert', tint: 'pink' }, stopped: { name: '叫停', about: '中途叫停的对话', icon: 'moon' }, unknown: { name: '进展待确认', about: '最后一次记录还没有说明后续进展', icon: 'gear' } };
  // “等你”“在干”“停下了”“做完了”从上到下各占一整行，“置顶”夹在“等你”和“在干”中间（M1907；M1932，本人 2026-12-09 批准）
  const waitingBoard = window.LiveBoard.create($('chat-waiting'), { cols: 1, gap: 18 });
  const waitingCard = waitingBoard.card('waiting', { ...COLUMN.waiting, ids: { el: 'chat-waiting-column' } });
  const board = window.LiveBoard.create($('chat-board'), { cols: 1, gap: 18 });
  const runningCard = board.card('running', { ...COLUMN.running, ids: { el: 'chat-running', main: 'active-list' } });
  const recentBoard = window.LiveBoard.create($('chat-recent-board'), { cols: 1, gap: 18 });
  const layoutBoards = () => { for (const b of [waitingBoard, board, recentBoard]) b.layout(true); fitThoughts(); };
  const doneCard = recentBoard.card('done', { icon: 'check', tint: 'lilac', art: 'done', ids: { el: 'recent', title: 'recent-title', sub: 'recent-sub', main: 'recent-list', rest: 'recent-rest', more: 'recent-more', box: 'recent-box', next: 'recent-next' } });
  const ARCHIVED_DAYS = 7, archivedName = '做完了 · 已归档';
  U.html($('recent-title'), `<b>${archivedName}</b>`);
  doneCard.sub.insertAdjacentHTML('afterend', `<details class="chat-archive-rule" data-fold-anchor hidden>
    <summary class="more">侧边对话怎么算？<span class="more__chev" aria-hidden="true">›</span></summary>
    <p class="row__sub">已确认回复的侧边对话算做完。Claude 侧边对话没有归档入口、状态又不明时，连续 12 小时没运行才算做完。</p>
  </details>`);
  const archiveRule = doneCard.sub.nextElementSibling;
  // 卡里的帮手先露在做和出错的前 5 个，其余每点一次再放 5 个
  function helperButton(left, first) {
    if (first) return `看帮手记录（${left > 5 ? `先看 5 条，共 ${left} 条` : `${left} 条`}） ›`;
    return left > 5 ? `再看 5 条帮手记录（还有 ${left} 条） ›` : `再看 ${left} 条帮手记录 ›`;
  }
  const helperBatches = new Map();
  let pruneHelperBatches = false;
  function helperRows(key, first, rest, preview, render) {
    const resume = returning?.viewer === viewer && returning.key === key ? returning.helpers : 0;
    const shown = Math.min(Math.max(helperBatches.get(key)?.shown || 0, resume || 0, archive.progress?.get(key)?.helpers || 0), rest.length);
    helperBatches.set(key, { rest, shown, render });
    if (!pruneHelperBatches) {
      pruneHelperBatches = true;
      // 列表同步更新之后，放掉已移出页面的对话名单。
      queueMicrotask(() => {
        pruneHelperBatches = false;
        const present = new Set([...document.querySelectorAll('li.row--chat[data-key] [data-helper-list]')].map(el => el.dataset.helperList));
        for (const key of helperBatches.keys()) if (!present.has(key)) helperBatches.delete(key);
      });
    }
    const left = rest.length - shown;
    return `<ul class="helpers" data-helper-list="${esc(key)}">${preview}${first.map(render).join('')}${rest.slice(0, shown).map(render).join('')}${left ? `<li class="helper helper--more"><button class="more" type="button" data-helpers-more>${helperButton(left, !first.length && !shown)}</button></li>` : ''}</ul>`;
  }
  // 一行放得下、也没截字的思考摘要，不摆“展开摘要”（点了也看不到更多）；没露出来的先不量
  const fitThoughts = () => document.querySelectorAll('.chat-think:not([data-cut]):has(> .chat-think__preview)').forEach(el => {
    const preview = el.querySelector('.chat-think__preview');
    if (preview.clientWidth && el.querySelector('.chat-think__toggle').getAttribute('aria-expanded') !== 'true')
      el.classList.toggle('chat-think--fits', preview.scrollWidth <= preview.clientWidth);
  });
  document.fonts?.ready.then(fitThoughts);
  document.addEventListener('click', e => {
    const toggle = e.target.closest('.chat-think__toggle');
    if (toggle) {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      const set = () => toggle.setAttribute('aria-expanded', String(!open));
      if (open) U.anchorFold(toggle, set); else set();
    }
    const btn = e.target.closest('[data-helpers-more]');
    if (!btn) return;
    const key = btn.closest('.helpers').dataset.helperList, batch = helperBatches.get(key);
    if (!batch) return;
    const later = batch.rest.slice(batch.shown, batch.shown + 5);
    const rows = document.createElement('ul'), more = btn.closest('li');
    U.html(rows, later.map(batch.render).join(''), false);
    more.before(...rows.children);
    batch.shown += later.length;
    const saved = archive.progress?.get(key);
    if (saved) saved.helpers = Math.max(saved.helpers, batch.shown);
    const left = batch.rest.length - batch.shown;
    if (left > 0) btn.textContent = helperButton(left, false);
    else more.remove();
  });
  let shownReading, viewer = 'public';
  const bar = U.topbar({ readPrimary: kind => kind === viewer ? shownReading : undefined, ask: () => `请看实况 AI 对话：${$('head').textContent}。请说明各段对话现在的情况。` });
  L.add($('hero')); U.fold($('recent-more'), $('recent-box'), null, true);
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  document.querySelectorAll('a[href^="/live/"]').forEach(a => a.href = route(a.getAttribute('href')));
  const field = (value, item, parent) => U.chatFields.field(value, item, parent);
  const chatCell = (value, label, parent, limit = 0, card = false, plain = false) => {
    return U.chatFields.cell(value, label, parent, viewer, limit, card, plain);
  };
  function shownOrigin(c) {
    const label = U.chatFields.originLabel(c, false);
    return label === '本人' ? '' : label;
  }
  const detailHref = (id, hash = '') => esc(route(`/live/chat/?id=${encodeURIComponent(id)}${hash}`));
  function helperTitle(h, parent) {
    if (contentLocked(h, viewer) || contentLocked(parent, viewer)) return '';
    const task = U.chatHelperPurpose(h, parent, viewer);
    if (task) {
      const name = U.chatFields.helperUnits(chatCell(task.purpose, '帮手名', parent, task.limit, true));
      return !name || name.includes('live-mark') ? name : name + U.helperNameTag(h, parent, viewer, task.purpose, task.key);
    }
    const name = field(h.title, h, parent);
    return viewer === 'public' && (name.hidden || name.hidden_block || name.visibility === 'owner')
      ? chatCell(name, '帮手名', parent) : '这项任务没有标题';
  }
  function helperTime(h, now, recorded) {
    const time = [recorded ? recorded.activity : helperAt(h, now), turnTime(h, true)].filter(Boolean).join(' · ');
    return time ? `<span class="helper__at">${esc(time)}</span>` : '';
  }
  // 一行里几段之间的分隔点画在段前的空当里：放不下另起一行时，行首那个点被裁掉，行尾也不留点（M1578，同实况首页 M1483 的排法）
  const phraseDot = '<span class="chat-phrases__dot" aria-hidden="true">· </span>';
  const phrases = (parts, cls = '') => {
    const list = parts.filter(Boolean);
    return list.length < 2 && !cls ? list[0] || '' : `<span class="chat-phrases${cls ? ' ' + cls : ''}">${list.map((html, i) => `<span>${i ? phraseDot : ''}${html}</span>`).join(' ')}</span>`;
  };
  const clockWithSeconds = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const { duration, turnTime } = U.chatFields;
  const knownCount = v => Number.isInteger(v) && v >= 0;
  const loadingPhase = state => !!state && (state.warming || ['idle', 'wait', 'slow'].includes(state.phase));
  const listGap = data => {
    const { state, blocked, loading, failed, nextAt } = listRead();
    const gap = (data ?? state?.data)?.gap;
    return blocked || (loading ? U.waitWord : U.waitMissing(nextAt, gap || `对话名单${failed ? '这次' : ''}没读到`, failed));
  };
  const refreshReason = word => ['本轮还在读取', '正在读取', '正在重新采集，先显示上次已读结果', '对话还在读取，在干数按已确认的对话计算', '只补入本次确认的对话，完整名单正在读取'].includes(word);
  const countsOnlyText = '这次只读到件数，明细没读到';
  function sourceNote(el, state) {
    const note = state.fallbackNote || state.meta?.fallbackNote, at = dayClock(state.shownAt ?? state.meta?.at);
    U.blockNote(el, state.data && at && /旧数[，。]|读不到新的/.test(note || '') ? { ...state, fallbackNote: `${at} 的数` } : state);
  }
  // 加绿（GREENIMG1126）：历时、帮手数、第几步的数字套一层 chat-green，只在在干、等你两栏里变绿（样式在 index.html）
  // 小药丸是 inline-flex，数字前后的普通空格会被吞掉（“帮手53个”），换成不断行空格
  const greenNum = s => s.replace(/(\s?)(\d+)(\s?)/, (m, a, n, b) => `${a ? '&nbsp;' : ''}<span class="chat-green">${n}</span>${b ? '&nbsp;' : ''}`);
  const helperPeople = helpers => helpers.reduce((sum, h) => sum + (h.private_count || 1), 0);
  function helperLabel(c, helpers) {
    const exact = c.helper_counts?.total ?? c.helpers?.total;
    if (knownCount(exact)) return exact ? `帮手 ${exact} 个` : '';
    const active = helperPeople(helpers);
    if (Array.isArray(c.helpers) || Array.isArray(c.helpers?.items)) return active ? `帮手 ${active} 个` : '';
    const observed = [Math.max(knownCount(c.helpers?.running) ? c.helpers.running : 0, active),
      c.helpers?.done, c.helpers?.failed].filter(knownCount).reduce((sum, n) => sum + n, 0);
    return observed ? `已读到 ${observed} 个帮手` : '';
  }
  function retryMessage(text) {
    const reason = text.replace(/^API Error:\s*/i, '');
    if (/^Connection refused\b/i.test(reason)) return /firewall|proxy/i.test(reason) ? '连接被拒绝，可能被防火墙或代理拦截' : '连接被拒绝';
    if (/^Stream disconnected before completion\b/i.test(reason)) return '回复还没结束，连接就断开了';
    if (/^(?:Stream (?:disconnected|closed|interrupted)|Connection (?:closed|reset|interrupted)|ECONNRESET)\b/i.test(reason)) return '连接中断';
    return /^(?:API Error:|Error:)/i.test(text) ? '连接出错，正在重连' : '';
  }
  // —— M915 第一批：后台回包带 board（四栏、三家额度、页头数）时照设计第 3–5 节摆；没有 board 的旧回包照旧 ——
  const { KINDS, peopleIn, totalOf, listedOf, bySortAt, statusKind, dayClock, ownerWords, withdrawal, quotaWindow, quotaRecovery, sortVerb, helperList } = U.chatFields;
  let activeIdleSeconds = null;
  const idleSeconds = d => Number.isInteger(d?.status_unknown_after_seconds) && d.status_unknown_after_seconds > 0 ? d.status_unknown_after_seconds : null;
  const idleLimitSeconds = () => activeIdleSeconds ?? (recentSources?.viewer === viewer ? idleSeconds(recentSources.data) : null) ?? 7200;
  function unknownRule() {
    const seconds = idleLimitSeconds();
    const limit = seconds % 3600 === 0 ? `${seconds / 3600} 小时` : `${seconds / 60} 分钟`;
    return `没有活动和结束时刻，或满 ${limit}没有新记录、也没有这一轮结束记录时，进展还不能确认。原因见各行`;
  }
  // 排序时刻缺失时可显示已有的最后记录，仍按后台的排序规则摆。
  function whenCell(c) {
    const sorted = Number.isFinite(Date.parse(c.sort_at));
    const at = sorted ? c.sort_at : [c.stopped_at, c.last_activity_at, c.at].find(t => Number.isFinite(Date.parse(t)));
    const when = dayClock(at);
    return when ? `<span class="chat-when"><b>${esc(U.time(at))}</b><small>${esc((U.date(at) !== U.date(Date.now()) ? U.date(at) + ' ' : '') + (sorted ? ownerWords(sortVerb(c), viewer) : '最后记录'))}</small></span>`
      : '<span class="chat-when chat-when--none"><small>未记录时刻</small></span>';
  }
  function statusPill(c, label = boardRowState(c)) {
    const kind = statusKind(c, true), k = KINDS[kind] || KINDS.unknown;
    const mark = k.col === 'archived' ? `${window.LiveBoard.icon('check', 'chat-status__ico')}` : '';
    return `<span class="chat-status" data-tone="${k.tone}"${kind === 'running' ? ' data-breathe' : ''}${kind === 'unknown' ? ` title="${esc(unknownRule())}"` : ''}>${mark}${esc(label)}</span>`;
  }
  // 名单齐全才能从逐人状态核对在做人数。部分名单、合并行仍沿用回包的说明。
  function listedRunning(c, kind = 'running') {
    const rows = Array.isArray(c.helpers) ? c.helpers : c.helpers?.items;
    const total = c.helper_counts?.total ?? c.helpers?.total;
    if (!Array.isArray(rows) || c.helpers?.q === 'partial' || c.helpers?.next != null || total != null && rows.length !== total ||
        rows.some(h => h.private_count || !statusKind(h, true) && !h.state)) return null;
    return rows.filter(h => (statusKind(h, true) || h.state) === kind).length;
  }
  // 状态原因由后台提供。拿到的是两分钟前的状态时，标它自己的观测时刻。
  function reasonParts(c, keep = false) {
    let words = U.chatFields.statusReasonText(c, viewer);
    if (/^(?:帮手在做 \d+ 个(?: · \d+ 个帮手在重连)?|\d+ 个帮手在重连)$/.test(words)) {
      const running = listedRunning(c);
      if (running != null) {
        const reconnecting = listedRunning(c, 'reconnecting');
        words = [running && `帮手在做 ${running} 个`, reconnecting && `${reconnecting} 个帮手在重连`].filter(Boolean).join(' · ');
      }
    }
    const seen = Date.parse(c.status_observed_at), asOf = Date.parse(boardVisitorAt() || boardOf()?.as_of);
    const old = Number.isFinite(seen) && Number.isFinite(asOf) && asOf - seen > 120000 ? esc(`${dayClock(c.status_observed_at)} 的状态`) : '';
    return [words && words !== rowState(c, viewer) && esc(words), keep ? old.replace(/的状态$/, '<span class="live-parts__keep">的状态</span>') : old].filter(Boolean);
  }
  function statusReason(c, extra = []) {
    const text = phrases([...extra, ...reasonParts(c, extra.length > 0)]);
    return text ? `<p class="row__sub chat-reason">${text}</p>` : '';
  }
  function chatTitle(c, keepArrow = false, compact = false) {
    const name = field(c.title, c), marked = name.hidden || viewer === 'public' && name.visibility === 'owner' || name.rewrite === 'pending' && !name.text;
    const displayName = typeof name.text === 'string' ? { ...name, value: plain(name.text), text: plain(name.text) } : name;
    const titleHtml = contentLocked(c, viewer) ? '仅本人可见' : U.fieldHtml(name.text || marked ? displayName : '无标题', { name: '对话', place: 'title', kind: viewer });
    const href = c.detail ? detailHref(c.id) : '';
    const arrow = '<span class="more__chev" aria-hidden="true">›</span>';
    // 等待栏较窄，末字（也可能是转义后的字符）和箭头一起换行。
    const titleText = compact ? `<span class="chat-name" title="${titleHtml}">${titleHtml}</span>` : titleHtml;
    const linkedTitle = keepArrow && titleHtml.trim()
      ? titleHtml.replace(/(?:&[\w#]+;|\S\p{M}*)\s*$/u, tail => `<span class="live-unit">${tail} ${arrow}</span>`)
      : `${titleText} ${arrow}`;
    const privateTitle = U.visitorPrivateText(titleHtml, viewer, '这场对话的标题');
    const title = privateTitle ? privateTitle + (href ? ` <a class="row__title" href="${href}" aria-label="看对话详情">${arrow}</a>` : '')
      : href ? `<a class="row__title" href="${href}">${linkedTitle}</a>`
      : titleHtml ? `<span class="row__title">${titleText}</span>` : '';
    return { name, marked, title, href, privateTitle };
  }
  function initialHelpers(c, helpers, at) {
    const helperNow = h => h.private_count || U.chatFields.helperLive(h) ||
      ['failed', 'quota_exhausted', 'login_failed'].includes(statusKind(h) || h.state) && Date.parse(at) - Date.parse(h.sort_at ?? h.at) < 24 * 3600000;
    return contentLocked(c, viewer) || helpers.some(helperNow) ? 5 : 0;
  }
  function visibleRows(b) {
    const brief = (c, helper = false) => c.private_count || [c.id ?? c.key, c.model, c.effort, rowState(c, viewer), c.sort_at,
      !helper && (Object.hasOwn(c, 'worked_seconds') ? c.worked_seconds : c.estimate?.worked_min * 60), turnTime(c, helper),
      !contentLocked(c, viewer) && [c.title, c.text ?? c.doing, c.latest_reply, c.thinking, c.summary].map(v => U.fieldText(v, viewer))];
    const row = c => {
      const helpers = helperList(c);
      const shown = initialHelpers(c, helpers, b.as_of) + (helperBatches.get(String(c.id))?.shown || 0);
      return [brief(c), helperLabel(c, helpers), helpers.slice(0, shown).map(h => brief(h, true))];
    };
    return JSON.stringify([b.pinned?.map?.(row), ...[b.columns.working, b.columns.waiting, b.columns.stopped, b.columns.unknown, b.archived7]
      .map(col => [col?.total, col?.items?.map?.(row)])]);
  }
  function chat(c, at, completed = false, column = '') {
    if (archive.progress && (c.private_count || restricted(c))) archive.progress.delete(String(c.id ?? c.key));
    if (c.private_count) return { key: c.key || c.id, cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${U.privateSummary(c.private_count, { unit: '场对话' })}</p>` };
    if (c.q === 'warming') return { key: c.id, cls: 'row row--flat', html: '<div class="row__text"><p class="row__sub">正在准备</p></div>' };
    const locked = contentLocked(c, viewer);
    const start = c.sort_at_source === 'turn_started' && dayClock(c.sort_at) ? { ...c, turn_started_at: c.sort_at } : c;
    const [startedAt, startLabel] = locked ? U.chatStart(start) : [];
    const compactStart = completed && column && startedAt;
    const startNote = compactStart && esc(startLabel === '对话开始'
      ? `这场对话于 ${stamp(startedAt)} 开始` : `${startLabel} ${stamp(startedAt)}`);
    const e = c.estimate, actual = Object.hasOwn(c, 'worked_seconds') ? c.worked_seconds : Number.isFinite(e?.worked_min) ? Math.round(e.worked_min * 60) : null;
    // M915 四栏里（column 有值）：行首已经写了排序用的时刻和状态标签，停下、做完的行不再另写“已停止 · 11-25 14:57:03”
    const clock = Number.isFinite(Date.parse(c.at)) && !(column && (completed || /没动静/.test(rowState(c, viewer)))) && (completed ? `${c.state === 'ended_unknown' ? '最后活动 ' : ''}${U.date(c.at)} ${clockWithSeconds.format(new Date(c.at))}` : c.state === 'running' ? U.chatActivity(c, at) : `最后活动 ${stamp(c.at)}`);
    const stillWorking = !column && c.state === 'done' && (listedRunning(c) ?? workingHelpers(c));
    const activity = [stillWorking ? '对话已结束' : !column && completed && !U.chatFields.quota(c, viewer) && stateText(c), stillWorking && `后台帮手另在处理（${stillWorking} 个）`, clock].filter(Boolean).join(' · ');
    const timing = [Number.isFinite(c.elapsed_seconds) && `历时 ${duration(c.elapsed_seconds)}`, Number.isFinite(actual) && `上次登记工时 ${duration(actual)}`, turnTime(c),
      e?.planned_min != null && `报 ${Math.round(e.planned_min)} 分钟`, Math.round(e?.over_min) > 0 && `超 ${Math.round(e.over_min)} 分钟`, startedAt && !compactStart && `${startLabel} ${stamp(startedAt)}`, activity].filter(Boolean).join(' · ');
    // 这一行不在一段中间折（R14-05 同类：“2 小时前在动”的“2”和“小时”也会拆开）：“·”隔开的每一段整段排，放不下时整段挪到下一行，只在“·”处折，
    // 折开的地方行首、行尾都不留点（M1578）；在干、等你那格和停下、做完那行同一份；实况首页同一个办法
    const timingParts = timing ? timing.split(' · ').map(part => esc(part).replace(/^历时 (.+)$/, '历时 <span class="chat-green">$1</span>')) : [];
    const timingHtml = timingParts.length > 1 ? phrases(timingParts) : timingParts[0] ? `<span class="live-unit">${timingParts[0]}</span>` : '';
    const { name, marked, title, href, privateTitle } = chatTitle(c, column === 'waiting', completed);
    // “访客看不到”小签只挂在标题那一行（同实况首页的事项、单场对话页），模型那一行不再重复挂一个（M692）
    const titleMark = privateTitle || locked && !U.visitorFieldKind(c, ['$', 'title']) ? '' : U.visitorHiddenMark(c, '这场对话', viewer) || (marked ? chatCell(name, '对话名', c) : viewer === 'owner' && name.visibility === 'owner' ? '' : U.visibilityNote(name, viewer, '对话名'));
    const waitLabel = !column && c.state === 'waiting' && stateText(c);
    const raw = locked ? null : U.chatProgressText(c.text ?? c.doing, c, viewer) ?? c.latest_reply;
    const status = statusKind(c);
    const repeatsReply = c.state === 'running' && !c.doing && c.latest_reply && U.fieldText(raw, viewer) === U.fieldText(c.latest_reply, viewer);
    const recorded = completed || status === 'archived' || status === 'replied' || repeatsReply;
    const record = recorded && !locked ? c.text ?? c.doing ?? c.latest_reply : null;
    const shown = recorded ? record : raw;
    const repeatsStatus = ((waitLabel || recorded && !stillWorking) && U.chatFields.repeatsState(shown, c, viewer)) ||
      (!recorded && column && !isCurrentQuota(c, boardOf()) && U.chatFields.quota({ ...c, text: shown }, viewer));
    const retry = c.state === 'reconnecting' && retryMessage(U.fieldText(shown, viewer));
    const snippet = chatCell(shown, '最新进展', c, 0, true);
    const retryText = retry && chatCell({ ...field(shown, c), text: retry }, '最新进展', c, 0, true);
    // 历史回复保留全文，卡片上仍看这场的短标题和状态。两版用同一套原始记录入口。
    const previewTag = snippet && !snippet.includes('data-trust-view') ? U.visitorLabel(c, shown === c.latest_reply ? 'latest_reply' : [c.text != null ? 'text' : 'doing', 'progress'], '这句最新进展', viewer) : '';
    const latest = !snippet || repeatsStatus ? '' : recorded || retryText && !c.detail
      ? `<details class="row__sub${completed ? ' chat-record' : ''}" data-fold-anchor><summary class="more">${recorded ? '原始记录' : retryText}${previewTag}</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${snippet}</p></details>`
      : `<div class="chat-bubble"><p class="row__line">${retryText || snippet}${previewTag}</p></div>`;
    const helpers = helperList(c);
    const { label, count, plan, current } = planInfo(c);
    const progress = locked ? (label || count) && `<span class="chat-pill">${esc(label || count)}</span>`
      : c.detail && plan[current] && label ? `<a class="chat-pill chat-pill--link" href="${detailHref(c.id, '#plan-box')}" aria-label="${label}，查看执行计划">${greenNum(label)} ›</a>` : '';
    const steps = !locked && progress ? `<span class="chat-steps" aria-hidden="true">${plan.map(p => `<i data-status="${esc(stepState(p) || '')}"></i>`).join('')}</span>` : '';
    const thoughtFull = locked ? '' : chatCell(c.thinking, '思考摘要', c, 0, true);
    const thoughtShort = recorded ? '' : thoughtFull;
    const thought = thoughtFull ? `<div class="chat-think row__sub"${thoughtShort !== thoughtFull ? ' data-cut' : ''}>` +
      '<span class="chat-think__label">思考摘要</span>' + (thoughtFull.includes('data-trust-view') ? '' : U.visitorLabel(c, 'thinking', '这场对话的思考摘要', viewer)) +
      '<button class="more chat-think__toggle" type="button" aria-expanded="false"><span class="chat-think__open">展开摘要</span><span class="chat-think__shut">收起摘要</span> <span class="more__chev" aria-hidden="true">›</span></button>' +
      (thoughtShort ? `<span class="chat-think__preview">${thoughtShort}</span>` : '') +
      `<p class="chat-think__full">${thoughtFull}</p></div>` : '';
    // 帮手：helperList 已排成正在做的在前、其余从新到旧。有正在做的、或近一天出过错，就先画 5 个；其余等点按钮才画（M1981）
    const helperFirst = helpers.slice(0, initialHelpers(c, helpers, at));
    const helperRest = helpers.slice(helperFirst.length);
    const helperCount = helperLabel(c, helpers), origin = shownOrigin(c);
    const source = origin ? `<span class="chat-tag">${esc(origin)}</span>` : '';
    const attribution = [U.chatFields.appTag(c), who(c, 'body', true), source].filter(Boolean).join(' ');
    const modelLine = attribution ? `<span class="chat-model">${attribution}</span>` : '';
    // 在干、等你的每场第二行：哪家、型号、历时、状态，用细竖线隔开（同对话详情的页头）
    const facts = [modelLine, ...timingParts, ...(column ? reasonParts(c) : [])].filter(Boolean);
    const context = facts.length ? `<p class="row__sub chat-meta" data-steady>${facts.map(html => `<span>${html}</span>`).join('')}</p>` : '';
    const runningPreview = !Array.isArray(c.helpers) && !Array.isArray(c.helpers?.items);
    const groupedPreview = runningPreview && helpers.length === 1 && helpers[0].private_count;
    const busyCount = helperPeople(helpers), allCount = c.helper_counts?.total ?? c.helpers?.total;
    const helperPreview = runningPreview && helpers.length && !groupedPreview ? `<li class="row__sub">正在帮这场对话做事的有 ${busyCount} 个${knownCount(allCount) && allCount > busyCount ? `（一共 ${allCount} 个，${c.detail ? '全部在完整对话里' : '其余已结束'}）` : ''}</li>` : '';
    const helperHtml = helpers.length ? helperRows(String(c.id), helperFirst, helperRest, helperPreview, h => {
      const recordedQuota = completed && U.chatFields.pastHelperQuota(h, viewer);
      if (h.private_count) return `<li class="helper helper--sum">${U.visibilityNote({ visibility: 'owner', hidden_what: `其中 ${h.private_count} 个${groupedPreview ? '在干的' : ''}帮手` }, viewer)}</li>`;
      if (h.q === 'warming') return '<li class="helper">正在准备</li>';
      return `<li class="helper" data-helper-id="${esc(h.id ?? h.key ?? '')}"><div>${phrases([`<span class="helper__who" style="display:inline-flex;align-items:center;gap:8px">${lamp(h)}<span class="chat-tag">帮手</span>${who(h)}</span>`, helperTitle(h, c), helperTime(h, at, recordedQuota)])}${U.draw10?.helperDetailHtml?.(h, viewer, c) || ''}</div><span class="helper__at${U.chatFields.isRunning(h) ? ' is-now' : ''}">${esc(recordedQuota?.label || stateText(h))}</span></li>`;
    }) : '';
    const waitBadge = waitLabel ? `<span class="chat-pill">${esc(waitLabel)}</span>` : '';
    const detailAction = href ? `<a class="btn btn--sm chat-detail-link" href="${href}" data-mo-press>${locked ? '看对话详情' : '看完整对话'} <span aria-hidden="true">›</span></a>` : '';
    const rowActions = locked ? '' : actions(c);
    const stage = locked && stageLabel(c), projectField = c.project_name || c.project;
    const project = locked && (projectField?.visibility === 'owner' ? '仅本人可见' : U.fieldText(projectField, viewer));
    const lockLine = locked ? `<p class="row__sub">${contentLock(viewer)}</p>` : '';
    const lockedMeta = [stage && esc(stage), project && `所属项目 ${U.visitorPrivateText(project, viewer, '所属项目的名称') || U.labeledHtml(c, ['project_name', 'project'], '这场对话所属项目的名称', viewer, esc(project))}`].filter(Boolean).join(' · ');
    const meta = lockedMeta ? `<p class="row__sub">${lockedMeta}</p>` : '';
    const folds = (completed ? '' : latest) + thought + (locked ? '' : U.draw10?.compactionDisclosure?.(c, viewer) || '');
    const when = column ? whenCell(c) : lamp(c), acts = `<div class="row__acts">${rowActions}${detailAction}</div>`;
    const main = `<p class="row__main">${column ? statusPill(c) : ''}${title}${titleMark}${waitBadge}${progress}${completed ? steps : ''}${helperCount ? `<span class="chat-pill">${greenNum(helperCount)}</span>` : ''}${U.draw10?.badge(c) || ''}</p>`;
    const rest = completed && modelLine ? `<p class="row__sub chat-who__meta">${modelLine}</p>` : '';
    const spanFacts = (timing ? `<p class="row__sub" data-steady>${timingHtml}</p>` : '')
      + (column ? statusReason(c, startNote ? [startNote] : []) : '') + meta;
    // 停下的、已归档的每场对齐成几列：时刻｜名字、型号｜历时、原因｜几个“点开看”｜按钮
    const html = completed
      ? `${when}<div class="chat-who">${main}${rest}</div><div class="chat-span"><div class="chat-span__facts">${spanFacts}</div>${latest}</div><div class="chat-folds">${lockLine}${folds}${helperHtml}</div>${acts}`
      : `${when}${main}${acts}<div class="row__text">${context}${lockLine}${meta}${steps}${folds}${helperHtml}</div>`;
    return { key: c.id, cls: `row row--chat lb-item${column ? ' row--board' : ''}${completed ? ' row--rest' : ''}${attention(c) ? ' is-attention' : ''}${completed && params.get('source') === c.source ? ` source-${c.source}` : ''}`, html };
  }
  const stamp = at => `${U.date(at)} ${U.time(at)}`.trim();
  function readAt(at) {
    if (!Number.isFinite(new Date(at ?? NaN).getTime())) return '';
    const day = U.date(at), time = U.time(at);
    return `截至 ${[(!time || day !== U.date(Date.now())) && day, time].filter(Boolean).join(' ')}`;
  }
  const daily = window.LiveViz.bars($('chat-days'), { stack: true, unit: '个', missingText: label => `${label}对话数没读到`, series: [{ id: 'claude', label: 'Claude', hue: 'apricot' }, { id: 'gpt', label: 'Codex', hue: 'teal' }, { id: 'antigravity', label: 'Antigravity', hue: 'violet' }] });
  // LINK1125（本人 11-25 选 A）：“今天”“近 7 天”第二行写“干了 X 小时 ›”，只算对话和帮手、不含自动任务（和这页“不含定时和自动”一致），
  // 点了去智能体页“三家干了多少”、选同一时段；“今天”再接“自动任务另跑了 N 轮 ›”，点了去自动任务页看这份读数对应的北京日期。
  // 数取首页回包：agents.today.activity.periods.<today|d7>.total.by_activity（智能体页同一份）、automation.results_today.finished_runs（首页自动任务卡同一个数）。
  let homeFull = null, homeFullKind, hoursState = null;
  const lastHours = new Map();
  const hoursText = m => m <= 0 ? '0' : m < 3 ? '不到 0.1' : Math.round(m / 6) >= 1000 ? Math.round(m / 60).toLocaleString('zh-CN')
    : (Math.round(m / 6) / 10).toLocaleString('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const isPrivate = value => viewer === 'public' && (value?.hidden === true || value?.hidden_block || value?.visibility === 'owner' || value?.public === 'owner');
  function refreshCounts(s, previous, hours = false) {
    if (!s.refreshParts || s.meta.viewer?.kind !== viewer || !s.data || s.offline || s.warming || s.meta.withdrawn || s.meta.publicationRevoked) return;
    if (s.data.read_error || s.data.refresh_error || s.data.query_error || ['warming', 'error', 'unavailable'].includes(s.data.q)) return;
    // 每笔回包只交本次读到的值。名单的时刻不替统计和工时作判断。
    const rows = d => {
      if (!hours) {
        const count = r => r && r.q !== 'warming' ? [r.opened, r.helpers, r.manual_opened, r.models, r.note, r.gap, r.partial] : null;
        const stats = d?.stats;
        return [count(stats?.today), count(stats?.week), stats?.days?.map(r => [r.at, r.claude, r.gpt, r.antigravity, r.q, r.gap])];
      }
      const activity = d?.agents?.today?.activity, runs = d?.automation?.results_today?.finished_runs;
      return ['today', 'd7'].map(key => {
        const p = activity?.periods?.[key], by = p?.total?.by_activity;
        if ([d?.agents, activity, p, by?.conversation, by?.subagent].some(isPrivate)) return false;
        const parts = [by?.conversation, by?.subagent];
        return parts.some(Boolean) ? parts.map(v => [v?.actual_minutes, v?.missing_timing]) : null;
      }).concat(Number.isInteger(runs) && runs >= 0 ? runs : false);
    };
    const next = rows(s.data), old = rows(previous?.meta.viewer?.kind === viewer ? previous.data : null);
    const changed = next.some((r, i) => r !== false && JSON.stringify(r) !== JSON.stringify(old[i]));
    s.refreshParts.push({ missed: next.some(r => r == null), changed });
  }
  // 统计、工时、自动任务分别到达，跨零点时各用自己的北京日期。
  function beijingDay(...dates) {
    for (const at of dates) {
      const ms = typeof at === 'number' ? at : Date.parse(at);
      if (Number.isFinite(ms)) return new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
    }
    return '';
  }
  function statDate(day, today) {
    if (!day) return '日期未注明';
    if (day === today) return '今天';
    return day.slice(0, 4) === today.slice(0, 4) ? day.slice(5) : day;
  }
  function statLinks() {
    const now = Date.now(), today = beijingDay(now), yesterday = beijingDay(now - 86400000);
    const prefix = day => day === today && (!statsDay || statsDay === today) ? '' : `${statDate(day, today)} `;
    const home = homeFullKind === viewer ? homeFull : null;
    const agents = home?.agents?.today;
    const results = home?.automation?.results_today, runs = results?.finished_runs;
    const runsDay = beijingDay(results?.from, results?.at);
    const runsHref = '/live/automation/' + (runsDay ? `?date=${runsDay === today ? 'today' : runsDay}` : '');
    const state = hoursState?.meta?.viewer?.kind === viewer ? hoursState : null;
    document.querySelectorAll('#chat-counts [data-links]').forEach(host => {
      const key = host.dataset.links === 'today' ? 'today' : 'd7';
      const activity = agents?.activity, period = activity?.periods?.[key], by = period?.total?.by_activity;
      const parts = ['conversation', 'subagent'].map(k => by?.[k]), mins = parts.map(p => p?.actual_minutes).filter(Number.isFinite);
      const withheld = isPrivate(home?.agents) || isPrivate(activity) || isPrivate(period) || parts.some(isPrivate) || viewer === 'public' && state?.meta.status === 403;
      const missing = parts.flatMap((p, i) => Number.isFinite(p?.actual_minutes) || p?.missing_timing > 0 ? [] : [i ? '帮手' : '对话']);
      // 后台按有时间缺口的工作记录计数，一场对话可以有多条。
      const gaps = parts.map((p, i) => p?.missing_timing > 0 && `${p.missing_timing} 条${i === 0 ? '对话' : '帮手'}记录`).filter(Boolean);
      const at = period?.as_of ?? activity?.as_of ?? (key === 'today' ? agents?.as_of : null);
      const current = !withheld && parts.some(Boolean) ? {
        day: key === 'today' && beijingDay(period?.date, agents?.date, period?.window_start, at),
        minutes: mins.reduce((a, b) => a + b, 0), missing, partial: missing.length > 0 || gaps.length > 0, gaps, at,
      } : null;
      if (withheld || state?.publicPaused || state?.meta.withdrawn || state?.meta.publicationRevoked) lastHours.delete(key);
      else if (current && dayClock(at)) lastHours.set(key, current);
      const value = !withheld && !state?.publicPaused && !state?.meta.withdrawn && !state?.meta.publicationRevoked ? current || lastHours.get(key) : null;
      const asOf = Date.parse(fullVisitorAt || (boardOf()?.as_of ?? home?.at)), old = dayClock(value?.at);
      const cutoff = old && (!current || state?.warming || state?.meta.failingSince || U.offline?.() || asOf - Date.parse(value.at) > 120000) ? `<small>（${esc(old)} 的数）</small>` : '';
      const short = value?.missing.length ? `<small>（${value.missing.join('和')}工时没读到）</small>` : '';
      const timingGap = value?.gaps.length ? `<small>（有 ${esc(value.gaps.join('、'))}计时不全）</small>` : '';
      const missingHours = state?.publicPaused ? '' : U.offline?.() ? '对话和帮手工时没存下来'
        : !home && (!state || loadingPhase(state)) ? U.waitWord : U.againWord;
      const hours = key !== 'today' || value?.day === today ? key : value?.day === yesterday ? 'yesterday' : '';
      const hoursHref = hours ? `/live/agents/?hours=${hours}#hours` : '/live/agents/#hours';
      const worked = value?.partial && value.minutes < 3 ? (value.minutes ? `至少 ${value.minutes.toFixed(2)} 分钟` : '计时不全')
        : value && `干了 ${value.partial ? '至少 ' : ''}<strong>${hoursText(value.minutes)}</strong><small>小时</small>`;
      const links = [value ? `<a class="chat-stat-link" href="${esc(route(hoursHref))}">${key === 'today' ? prefix(value.day) : ''}${worked}${timingGap}${short}${cutoff} ›</a>` : withheld ? U.visitorPrivateTag('对话和帮手工时仅本人可见', viewer) : U.waitCell(missingHours, '工时', true),
        key === 'today' && Number.isInteger(runs) && runs >= 0 && `<a class="chat-stat-link" href="${esc(route(runsHref))}">${prefix(runsDay)}自动任务另跑了 <strong>${runs}</strong><small>轮</small> ›</a>`].filter(Boolean);
      if (!host.firstChild) delete host._html;
      U.html(host, links.map(link => `<span class="chat-stat-piece">${link}</span>`).join(' '), false);
    });
  }
  let lastStats = null, statsVisitorAt, statsDay = '';
  const STATS = {
    today: ['今天', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'],
    week: ['近 7 天', '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
  };
  const statCard = (key, body, at = '', title = STATS[key][0]) => `<div class="glass chat-stat" data-stat="${key}"><header class="chat-stat__head"><span class="lb-card__badge" aria-hidden="true"><svg class="lb-ico" viewBox="0 0 24 24">${STATS[key][1]}</svg></span><h2>${title}</h2>${at ? `<small>${at}</small>` : ''}</header><div class="chat-stat__body">${body}</div></div>`;
  const statLinksRow = key => `<p class="chat-go" data-links="${key}"></p>`;
  function renderStats(stats, unavailable = '') {
    const state = recentState;
    const holding = stats?.q === 'warming' && !!lastStats;
    if (holding) stats = lastStats;
    else if (stats && stats.q !== 'warming') lastStats = stats;
    statsDay = beijingDay(stats?.today?.window?.to, stats?.today?.window?.from);
    const today = beijingDay(Date.now());
    $('chat-days-card').hidden = false;
    if (!stats || stats.q === 'warming') {
      // 暂停公开、电脑连不上又没存下来：整排收成一张，写卡名“对话统计”加一句
      const gone = !unavailable && stats?.q !== 'warming' && U.offline?.() && !lastHours.size;
      const text = gone ? U.offlineCardText() : unavailable || (stats?.q === 'warming' || !state || loadingPhase(state) && !state.readFailed ? U.waitWord : U.waitMissing(state.nextAt, `对话数量${state.readFailed ? '这次' : ''}没读到`, state.readFailed));
      if (gone || recentState?.publicPaused) {
        $('chat-days-card').hidden = true;
        U.html($('chat-counts'), `<div class="glass chat-stat chat-stat--say"><h2>对话统计</h2><p class="row__sub">${esc(text)}</p></div>`);
        return;
      }
      U.html($('chat-counts'), Object.keys(STATS).map(key => statCard(key,
        `<p class="row__sub">${U.waitText(text, { name: '对话数量', nextAt: state?.nextAt, block: true })}</p>${statLinksRow(key)}`)).join(''));
      statLinks();
      daily.wait(text);
      return;
    }
    // named 为假时不带前面的“对话”“帮手”（各型号那张小表的列名已经写了）
    function n(v, d, key, label, named = true) {
      const lead = named ? `${label} ` : '';
      if (d?.q === 'warming') return `${lead}<span class="row__sub">${U.waitCell(U.waitWord, label)}</span>`;
      if (!Number.isFinite(v)) {
        const gapVal = d?.missing?.[key]?.text || d?.gap || '';
        const gapText = typeof gapVal === 'string' ? gapVal : U.fieldText ? U.fieldText(gapVal, viewer) : '';
        if (!named && (v == null || typeof v === 'string' && gapText && v.trim() === gapText.trim())) {
          const tip = gapText ? ` title="${esc(gapText)}"` : '';
          return `<span class="row__sub"${tip} aria-label="${esc(label + '未确认')}">—</span>`;
        }
        return `${lead}<span class="row__sub">${v != null ? U.fieldHtml(v, { name: label, place: 'body' }) : U.offline?.() ? esc(U.offlineCardText()) : U.waitMissingHtml(state?.nextAt, d?.missing?.[key]?.text || d?.gap, state?.readFailed)}</span>`;
      }
      const text = U.collectionText('', { ...d, lower_bound: [d?.lower_bound, d?.at_least, d?.isPartial].includes(true) }, v, key);
      if (text === '至少 0') {
        const note = `${key === 'helpers' ? '帮手' : '对话'}数还确认不了`;
        return `${lead}<span class="row__sub"${!named ? ` title="${esc(note)}" aria-label="${esc(note)}"` : ''}>${!named ? '—' : note}</span>`;
      }
      const prefix = text.startsWith('至少 ') ? '至少 ' : '';
      return `${lead}${prefix}<strong>${U.fieldHtml(text.slice(prefix.length), { name: label, place: 'body' })}</strong>${key === 'manual_opened' ? ' 个' : ''}`;
    }
    const gapHtml = gap => U.fieldHtml(gap, { name: '统计说明', place: 'body' });
    const modelsOf = key => stats[key]?.models && (U.draw10?.modelRows(stats[key].models) || stats[key].models);
    const vendor = m => ({ gpt: 'codex', claude: 'claude', antigravity: 'antigravity' })[m.vendor] || '';
    const counts = Object.keys(STATS).map(key => {
      const d = stats[key];
      if (d?.q === 'warming') return statCard(key, `<p class="row__sub">${U.waitLine(U.waitWord, '对话数量')}</p>${statLinksRow(key)}`);
      // 只因还有几条记录没确认开没开才不全的（下面单写了几条、暂未计入），已确认的对话数照实写，不写“至少”
      const pendingOnly = !d?.note && d?.unconfirmed_openings > 0 && !String(d?.gap ?? '').includes('只有部分主对话有记录');
      const sure = m => { if (!pendingOnly || !Array.isArray(m?.partial)) return m; const partial = m.partial.filter(k => k !== 'opened'); return partial.length ? { ...m, partial } : { ...m, q: 'ok', partial, gap: null }; };
      const models = d?.models && modelsOf(key).map(sure);
      const firstGap = models?.[0]?.gap;
      const modelGap = typeof firstGap === 'string' && models.every(m => m.gap === firstGap) ? firstGap : '';
      const keep = models && U.shouldFold(models.length - 4) ? 4 : Infinity;   // 先露 4 个型号，只多 1 个就不收
      const modelRow = (m, i) => {
        // 别家的型号在 Antigravity 里跑的那行（例：Claude Opus 5.5）后面写“（Antigravity 里用）”，和本家那行分得清（主持 11-26 06:4x 定，照交回第 2 题 A）
        const name = U.draw10?.modelName?.(m) ?? m.model;
        const viaAg = name && m.vendor === 'antigravity' && !/^Gemini/i.test(String(name)) ? '（Antigravity 里用）' : '';
        return `<tr${i >= keep ? ' class="is-extra"' : ''}><th scope="row"><i data-app="${vendor(m)}"></i>${name ? U.fieldHtml(name, { name: '型号', place: 'body', kind: viewer }) + viaAg : '型号没记下'}${m.gap && !modelGap ? `<small>${gapHtml(m.gap)}</small>` : ''}</th><td>${n(m.opened, m, 'opened', '对话', false)}</td><td>${n(m.helpers, m, 'helpers', '帮手', false)}</td></tr>`;
      };
      const open = $('chat-counts').querySelector(`details[data-models="${key}"]`)?.open;
      const modelList = !models ? `<p class="row__sub">${esc(U.collectionText('各型号', stats))}</p>` : !models.length ? ''
        : `<table class="chat-models"><thead><tr><th scope="col">型号</th><th scope="col">对话</th><th scope="col">帮手</th></tr></thead><tbody>${models.map(modelRow).join('')}</tbody></table>`
          + (models.length > keep ? `<details class="chat-models-more" data-fold-anchor data-models="${key}"${open ? ' open' : ''}><summary class="more live-disclosure"><span class="disclosure-closed">展开（还有 ${models.length - keep} 个型号）</span><span class="disclosure-open">收起</span> <span class="more__chev" aria-hidden="true">›</span></summary></details>` : '');
      const at = d?.window?.to, now = statsVisitorAt || boardOf()?.as_of;
      const old = (holding || U.offline?.() || Date.parse(now) - Date.parse(at) > 120000) && dayClock(at);
      const description = [d?.note, d?.gap].filter(Boolean).map(gapHtml).join('；');
      const notes = [...new Set([description, modelGap && gapHtml(modelGap)].filter(Boolean))].map(html => `<p class="chat-stat__note">${html}</p>`).join('');
      const title = key === 'today' && d ? statDate(statsDay, today) : STATS[key][0];
      return statCard(key, `<p class="chat-nums"><span>${n(d?.opened, sure(d), 'opened', '对话')}</span> <span>${n(d?.helpers, d, 'helpers', '帮手')}</span> <span class="is-mine">${n(d?.manual_opened, d, 'manual_opened', '本人对话')}</span></p>${statLinksRow(key)}${modelList}${notes}`, old && gapHtml(`${old} 的数`), title);
    }).join('');
    U.html($('chat-counts'), counts);
    statLinks();
    const daysKnown = stats.days?.some(d => ['claude', 'gpt', 'antigravity'].some(k => Number.isFinite(d[k])));
    const dayKeys = (stats.days || []).map(d => beijingDay(d.at));
    const bjYear = today.slice(0, 4);
    const crossYear = dayKeys.some(k => k && k.slice(0, 4) !== bjYear) || new Set(dayKeys.map(k => k.slice(0, 4)).filter(Boolean)).size > 1;
    daily.set(daysKnown ? { labels: stats.days.map((d, i) => {
      const k = dayKeys[i], full = U.date(d.at);
      return {
        text: k ? k.slice(5) : full,
        sub: crossYear && k && (i === 0 || k.slice(0, 4) !== dayKeys[i - 1]?.slice(0, 4)) ? k.slice(0, 4) : '',
        title: k || full,
        note: d.q === 'partial' ? U.fieldText(d.gap, viewer) : '',
      };
    }), values: Object.fromEntries(['claude', 'gpt', 'antigravity'].map(k => [k, stats.days.map(d => d[k] ?? null)])) } : null);
    if (!daysKnown) daily.wait(U.offline?.() ? U.offlineCardText() : U.collectionText('每天开的对话', stats));
  }
  U.onBeijingDayChange(() => {
    if (statsDay) renderStats(recentState?.warming ? { q: 'warming' } : lastStats);
    else statLinks();
  });
  let activeChats = null, activeAt = null, homeChats = null, homeAt = null, recentState = null;
  let listWithdrawal = '';
  function newerReading(primary, other, time) {
    if (!primary) return other;
    return other && (Date.parse(time(other)) || 0) > (Date.parse(time(primary)) || 0) ? other : primary;
  }
  const listTime = reading => reading.source_at ?? reading.at ?? (reading === activeChats ? activeAt : homeAt);
  const currentList = home => listWithdrawal ? null : newerReading(activeChats, Array.isArray(home?.active) || !activeChats ? home : null, listTime);
  let homeSources, recentSources;
  function drawSources() {
    const record = [homeSources, recentSources].find(r => r?.viewer === viewer && r.data && Object.hasOwn(r.data, 'unconnected_source_count'));
    U.html($('chat-sources'), U.draw10.sourceHtml(record?.data, viewer), false);
  }
  function readViewer(meta, data) {
    const next = contentKind(data, meta);
    if (!next) return false;
    holdReturn(meta);
    if (pendingReturn && !missingBackup(meta) && (meta.viewer?.device === 'invalid' ||
        meta.source === 'net' && next !== pendingReturn.viewer)) stopReturn();
    if (next !== viewer) {
      if (returning && returning.viewer !== next) stopReturn();
      updates.cancel(); supplement = pinData = shownReading = priorList = null;
      helperBatches.clear();
      listWithdrawal = '';
      homeChats = activeChats = headerBoard = baseBoard = fullBoard = fullBoardStatus = null; resetArchive();
      activeIdleSeconds = null;
      pinRows = []; quotaReadings.clear(); quotaPick = null; lastStats = null; lastHours.clear();
      if (homeFullKind !== next) homeFull = null;
      lastAutomation = homeFull?.automation ?? null;
      clearPins();
      clearBoards();
      U.html($('chat-sources'), '', false);
      viewer = next;
      missing(U.waitWord);
      renderRecent();
      renderStats(null, U.waitWord);
      drawBackground(lastAutomation);
    }
    return true;
  }
  function chatCount(d, key, observed) {
    if (Number.isFinite(d?.[key])) {
      const text = U.collectionText('', d, d[key], key);
      if (text !== '至少 0') return `${text} 个`;
    }
    return observed > 0 ? `至少 ${observed} 个` : '';
  }
  // 页头：四格始终能跳；缺数时沿用栏目的等数或缺数状态。
  let headingReading = null;
  function drawReadingStatus(d) {
    const own = d?.automatic_results?.['07'], saved = activeChats?.automatic_results?.['07'];
    let row = own ?? (d && saved?.state === 'recovered' ? saved : null);
    const at = d?.source_at ?? own?.source_at ?? (d?.source_at === undefined ? d?.at : null);
    const limit = (d?.stale_after ?? own?.stale_after) * 1000;
    const age = Date.parse(window.Live.clock()) - Date.parse(at);
    if (age >= 0 && limit > 0) {
      const shortGap = row?.state === 'recovered' && row.stale_after == null && row.detail?.startsWith('读数停了 ')
        && !(Date.parse(row.recovered_at) - Date.parse(row.at) > limit);
      if (age > limit) row = { state: 'error', at, detail: `读数停了 ${Math.round(age / 60000)} 分钟没更新` };
      else if (!row || row.state === 'error' || shortGap) row = { state: 'ok', at };
    }
    const r = window.Live.automaticResult?.(row, {failure: '没更新'});
    U.html($('chat-health'), r ? `<b>对话读数更新</b>　${esc(r.inline)}` : '', false);
    $('chat-health').hidden = !r;
  }
  function heading({ asOf = '', tiles = countTiles(), note = '', reading = null }) {
    headingReading = reading;
    drawReadingStatus(headingReading);
    for (const [id, html] of [['chat-asof', esc(asOf)], ['chat-tiles', tiles], ['chat-note', note]]) {
      U.html($(id), html, false);
      $(id).hidden = !html;
    }
  }
  function renderHeading(d) {
    if (listWithdrawal) { missing(listWithdrawal, true); return true; }
    const board = boardOf();
    const temporary = !board && d?.q === 'unknown' && !U.offline?.() &&
      (recentState?.readFailed || [404, 408, 429, 500, 502, 503, 504].includes(recentState?.meta?.status));
    if (temporary) missing(U.againWord, true);
    else if (board) {
      const reading = boardReading(board) ?? d;
      const status = { ...reading, level: reading?.header_level ?? reading?.level };
      U.html($('head'), U.status(status).lamp + U.head('AI 对话', { lamp: false }));
      boardHeading(board, reading);
      L.tone($('hero'), status);
    } else if (d?.q === 'warming') {
      U.html($('head'), U.head('AI 对话', { lamp: false }));
      heading({ note: '正在准备' });
      L.tone($('hero'), 'none');
    } else if (d) {
      const status = { ...d, level: d.header_level ?? d.level };
      U.html($('head'), U.status(status).lamp + U.head('AI 对话', { lamp: false }));
      const current = (key, label) => {
        const rows = Array.isArray(d.active) ? d.active.filter(c => c.state === key) : null;
        if (key === 'running' && rows && (rows.length || knownCount(d.running))) return `${Math.max(peopleIn(rows), knownCount(d.running) ? d.running : 0)} 场${label}`;
        const count = chatCount(d, key, peopleIn(rows));
        return count && count + label;
      };
      const running = current('running', U.isStale(d) || U.offline?.() ? '当时在干' : '在干');
      const waiting = current('waiting', viewer === 'public' ? '等本人回答' : '等你回答');
      const done = chatCount(d, 'done72', 0), active = [running, waiting].filter(Boolean).join(' · ');
      const seen = readAt(listTime(d)), cutoff = readAt(d.window?.to ?? d.at ?? (d === activeChats ? activeAt : homeAt));
      const sameTime = active && done && seen && seen === cutoff;
      const reading = text => `<span class="live-unit">（${esc(text)}）</span>`;
      const notes = [active && U.nowrap(active) + (seen && !sameTime ? reading(seen) : ''),
        done && `近 72 小时已回复 ${U.nowrap(done)}${cutoff && !sameTime ? reading(cutoff) : ''}`].filter(Boolean);
      if (sameTime) notes[notes.length - 1] += reading(seen);
      if (!notes.length) notes.push(U.fieldHtml(d.text, { name: 'AI 对话', kind: viewer }));
      const note = phrases(notes, 'chat-head-phrases');
      heading({ note, tiles: countTiles(null, d), reading: d });
      L.tone($('hero'), status);
    }
    return temporary;
  }
  let listShown = false;
  function markList(shown, home) {
    U.chatFields.shownHome = shown && viewer === 'owner' ? home : null;
    if (shown || listShown) window.LiveView?.shown?.(shown ? viewer : null, !!shown, activeListState?.meta?.source === 'fallback');
    listShown = shown;
  }
  function render(d, at) {
    const selectedBoard = boardOf();
    const source = quotaBoard(selectedBoard), progress = returning || pendingReturn;
    // 页眉先到时，尚未核实的额度不能替完整名单取消返回前的筛选。
    const restore = progress?.viewer === viewer && progress.quotaPick;
    if (restore && ['denied', 'no_denial'].includes(quotaFor(source, restore)?.state)) {
      quotaPick ||= restore;
      progress.quotaPick = null;
    }
    if (quotaPick) {
      const q = quotaFor(source, quotaPick);
      if (q?.state !== 'denied' || !quotaImpact(q).some(Boolean)) quotaPick = null;
    }
    const list = currentList(d), temporary = renderHeading(list);
    if (listWithdrawal) return;
    if (selectedBoard) {
      drawBoard(selectedBoard);
      markList(selectedBoard === baseBoard || U.chatFields.hasChatList(selectedBoard) ||
        Object.values(selectedBoard.columns).some(col => col?.items?.length), selectedBoard === fullBoard ? fullBoardStatus : null);
      U.land(); return;
    }
    if (!list) return;
    if (list.q === 'warming') U.list($('active-list'), wait('正在准备'));
    else if (!temporary || activeChats) {
      const none = list.active?.length || list.hidden ? null : list.active == null || list.q === 'unknown' ? listGap(list) : U.offline?.() ? '断开前没有在干或等着的对话' : '没有在干或等着的对话';
      drawActive(list, listTime(list) ?? at, none);
      markList(Array.isArray(list.active));
      U.land();
    }
  }
  // 重画可能更换节点或换栏。展开状态跟对话和帮手编号走，重读期间最后一次手动选择优先。
  const rowControls = '.chat-board .row--chat[data-key] :is(details,.chat-think__toggle)';
  function rowControlKey(el) {
    const helper = el.closest('.helper');
    return helper && !helper.dataset.helperId ? el : JSON.stringify([el.closest('.row--chat').dataset.key, el.className, helper?.dataset.helperId]);
  }
  function openRows(root, progress) {
    const shown = new Set();
    for (const el of root.querySelectorAll(rowControls)) {
      const open = el.open || el.getAttribute('aria-expanded') === 'true';
      if (!open && !progress?.size) continue;
      const key = rowControlKey(el);
      if (open) shown.add(key);
      // 多份摘要先后到时，只用实际出现的控件更新选择。下一批缺了这段，不等于手动收起。
      if (progress && typeof key === 'string') {
        const saved = progress.get(el.closest('.row--chat').dataset.key);
        if (open) saved?.open.add(key);
        else saved?.open.delete(key);
      }
    }
    return shown;
  }
  function rememberOpenRows() {
    const shown = openRows(document, archive.progress);
    if (returning?.viewer === viewer) for (const key of returning.open || []) shown.add(key);
    return () => {
      const progress = archive.progress;
      if (!shown.size && !progress?.size) return;
      for (const el of document.querySelectorAll(rowControls)) {
        const key = rowControlKey(el);
        if (!shown.has(key) && !progress?.get(el.closest('.row--chat').dataset.key)?.open.has(key)) continue;
        if (el.tagName === 'DETAILS') el.open = true;
        else el.setAttribute('aria-expanded', 'true');
      }
      // 摘要和未读回的归档可能还缺明细。完整名单回到原深度后，没再出现的编号也不再等。
      if (progress && U.chatFields.hasChatList(baseBoard) &&
          (archive.cursors.size >= archive.depth || nextArchived(archivedOf()) == null)) archive.progress = null;
    };
  }
  // 同一行越过前五条的分界时移走原节点，保留阅读锚点。
  function placeRows(card, main, rest) {
    const rows = [...card.el.querySelectorAll('.row--chat[data-key]')], focused = document.activeElement;
    const keys = new Set(main.map(r => r.key)), tail = new Set(rest.map(r => r.key));
    for (const [key, saved] of archive.progress || []) if (saved.visible && tail.has(key)) {
      if (card.box.inert) card.box._liveOpen();
      saved.visible = false;
    }
    if (returning?.viewer === viewer && tail.has(returning.key) && card.box.inert) card.box._liveOpen();
    for (const row of rows) {
      const to = keys.has(row.dataset.key) ? card.main : tail.has(row.dataset.key) ? card.rest : null;
      if (!to || row.parentNode === to) continue;
      if (to === card.rest && row.matches(':focus-within,:has(details[open],.chat-think__toggle[aria-expanded="true"])')) card.box._liveOpen();
      to.append(row);
    }
    const animate = !card.el.classList.contains('lb-card--quiet');
    U.list(card.main, main, { animate, keepRank: false });
    U.list(card.rest, rest, { animate, keepRank: false });
    if (focused && card.el.contains(focused) && !focused.closest('.is-leaving') && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }
  // 置顶链接按位置更新，按住时链接换了就不打开另一场。
  let pressed;
  document.addEventListener('pointerdown', e => {
    const link = e.target.closest('#chat-pins a');
    pressed = link && { link, href: link.href };
  }, true);
  document.addEventListener('click', e => {
    if (e.detail && pressed?.link.contains(e.target) && pressed.link.href !== pressed.href) { e.preventDefault(); e.stopImmediatePropagation(); }
    pressed = null;
  }, true);
  function drawActive(d, at, none) {
    const byState = new Map();
    for (const c of bySortAt((d.active || []).filter(c => c.state === 'running' || c.state === 'waiting' || !isPinned(c)))) { const key = COLUMN[c.state] ? c.state : 'unknown'; if (!byState.has(key)) byState.set(key, []); byState.get(key).push(c); }
    for (const key of Object.keys(COLUMN)) {
      const list = byState.get(key) || [], fixed = key === 'running' || key === 'waiting';
      if (!fixed && !list.length) { const old = board.get(key); if (old) old.el.hidden = true; continue; }
      const card = key === 'waiting' ? waitingCard : board.card(key, COLUMN[key]); card.el.hidden = false;
      if (!card.bound) { card.bound = true; U.fold(card.more, card.box, null, true); }
      const rows = list.map(c => chat(c, at)), count = peopleIn(list);
      const cut = U.shouldFold(rows.length - 5) ? 5 : rows.length;
      const main = rows.slice(0, cut), rest = rows.slice(cut), restCount = rest.reduce((n, r, i) => n + (list[i + cut]?.private_count || 1), 0);
      const countText = key === 'running' && Array.isArray(d.active) && (rows.length || knownCount(d.running)) ? `${Math.max(count, knownCount(d.running) ? d.running : 0)} 场`
        : fixed && Number.isFinite(d[key]) && d[key] < count ? `已列出 ${count} 场` : fixed ? chatCount(d, key, count) : `${count} 个`;
      const emptyWaiting = key === 'waiting' && countText === '0 个', publicWaiting = key === 'waiting' && viewer === 'public';
      const label = publicWaiting ? '等本人' : COLUMN[key].name;
      const titleCount = emptyWaiting ? '0 个' : countText;
      card.el.classList.toggle('lb-card--quiet', emptyWaiting);
      U.html(card.title, `<b>${label}</b><span class="lb-card__count">${esc(titleCount)}</span>`, false);
      U.html(card.sub, esc([publicWaiting ? '要本人回答或选一下才能接着做' : COLUMN[key].about, emptyWaiting && idleWords()].filter(Boolean).join(' · ')));
      const empty = countText === '0 个' || countText === '0 场' && d.running === 0 ? `${U.offline?.() ? '断开前' : ''}没有${label}的对话`
          : countText ? countsOnlyText : key === 'running' && none ? none : listGap(d);
      // “等你”没对话时收成一条，那句话写在栏头一行里（M1657，CHATSWAIT1203 选 A；样式在 index.html）
      const idle = emptyWaiting && [];
      placeRows(card, idle || (main.length ? main : wait(empty)), rest);
      card.more.hidden = !rest.length; U.html(card.more, `<span class="lb-more__open">展开（还有 ${restCount} 个）</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
    }
    layoutBoards();
  }
  // —— M915：四栏（在干｜等你，下面整行“停下了，没归档”“做完了 · 已归档”），数据是同一次读到的 board ——
  // 名单专口的 archived7 给归档的首批和总数，首页可能只有总数。续读回 { items, total, next, as_of }。
  let baseBoard = null, headerBoard = null, fullBoard = null, fullBoardStatus = null, quotaPick = null, stoppedCard = null;
  let archive = { cursors: new Set(), items: [] };
  function resetArchive() {
    archive = { cursors: new Set(), items: [] };
    U.waitBusy(doneCard.next, false, '继续读 ›');
  }
  function readBoard(d) {
    const b = d?.board;
    if (!b?.columns || typeof b.columns !== 'object') return null;
    if (!Array.isArray(b.quotas)) return b;
    const rows = [...b.columns.working?.items || [], ...b.columns.stopped?.items || [], ...b.pinned || []];
    // 同一额度窗口的结构化恢复时间打架，两处都不报时刻。
    const quotas = b.quotas.map(q => {
      const at = Date.parse(q?.reset_at);
      const conflict = q?.window && Number.isFinite(at) && rows.some(c => c.software === q.software && c.quota_window === q.window &&
        statusKind(c) === 'quota_exhausted' && Number.isFinite(Date.parse(c.quota_reset_at)) && Date.parse(c.quota_reset_at) !== at);
      return conflict ? { ...q, reset_at: null, reset_conflict: true } : q;
    });
    return { ...b, quotas };
  }
  let baseVisitorAt, fullVisitorAt, headerVisitorAt;
  function boardVisitorAt() {
    const board = boardOf();
    return board && (board === fullBoard ? fullVisitorAt : board === baseBoard ? baseVisitorAt : headerVisitorAt);
  }
  function boardOf() {
    if (listWithdrawal) return null;
    return U.chatFields.latestBoard(baseBoard, fullBoard, headerBoard);
  }
  const { hasChatColumn } = U.chatFields;
  // 空回执只有请求进度。默认访客和上次记住的本人都不代表本次已收到那一版内容。
  function contentKind(data, meta) {
    if (meta?.source === 'fallback' || meta?.viewer?.device === 'invalid') return 'public';
    return data != null || meta?.withdrawn || meta?.publicationRevoked ? meta?.viewer?.kind : null;
  }
  function listRead(col) {
    const raw = activeListState, kind = contentKind(raw?.data, raw?.meta);
    const state = !kind || kind === viewer ? raw : null;
    const blocked = listWithdrawal || (state?.publicPaused && state.say) || ((state?.offline || U.offline?.()) && U.offlineCardText());
    const error = state?.readFailed || state?.meta?.status >= 400 || state?.data?.read_error || state?.data?.q === 'read_failed';
    const loading = !blocked && !error && (!state || loadingPhase(state) || state.data?.q === 'warming' || col?.q === 'warming');
    const failed = !!(error || !loading && (col?.read_error || col?.q === 'read_failed'));
    return { state, blocked, loading, failed, nextAt: state?.readFailed ? state.nextAt : null };
  }
  const showListTime = b => baseBoard || U.chatFields.hasChatList(b) || !listRead().loading;
  let supplement;
  const columnOf = (col, extra) => !hasChatColumn(col) &&
    (totalOf(col) > 0 ? listedOf(extra) > 0 : hasChatColumn(extra)) ? extra : col;
  const archivedOf = (board = boardOf()) => columnOf(board?.archived7, supplement?.archived7);
  const boardReading = b => b === fullBoard ? fullBoardStatus : b === baseBoard || b === supplement ? pinData : homeChats;
  // 各家置顶独立补齐。名单、核对时刻和缺口都取自提供这一家的同一份读数。
  function pinsOf(board, id) {
    if (!supplement?.pin_readings || !Array.isArray(supplement.pinned)) return board;
    if (!board?.pin_readings || !Array.isArray(board.pinned)) return supplement;
    return !board.pin_readings[id] && supplement.pin_readings[id] ? supplement : board;
  }
  function countHtml(value, col, name, detail = false, compact = false) {
    if (value != null) return esc(String(value));
    const { blocked, loading, nextAt, failed } = listRead(col);
    if (compact) {
      if (blocked) return esc(listWithdrawal || !loading ? '没读到' : '读取中');
      if (loading) return esc('读取中');
      return esc(failed ? '没读到' : '待补');
    }
    if (blocked) return esc(listWithdrawal ? '没读到' : blocked);
    return detail && !loading ? U.waitMissingHtml(nextAt, col?.gap, failed)
      : U.waitCell(loading ? U.waitWord : U.againWord, name, false, nextAt);
  }
  function archiveCount(col, compact = false) {
    const total = totalOf(col);
    return countHtml(total != null && col.q !== 'warming' ? U.collectionText('', col, total, 'total') : null, col, '近 7 天做完数', !!col, compact);
  }
  function boardRowState(c) {
    const kind = statusKind(c);
    const q = ['quota_exhausted', 'quota_overdue'].includes(kind) && quotaFor(boardOf(), c.software);
    if (q?.state === 'no_denial') return '上次因额度停下';
    return rowState(kind === 'quota_exhausted' && q?.state === 'denied' && q.window && q.window === c.quota_window
      ? { ...c, quota_reset_at: q.reset_conflict ? null : q.reset_at ?? c.quota_reset_at } : c, viewer);
  }
  const BOARD = {
    working: { name: '在干', about: '按这一轮开工的时刻，新的在上；查不到开工时刻的排在最后' },
    waiting: { name: '等你', about: '要你回答或选一下才能接着做' },
    unknown: { name: '状态还没确认', about: '还不能确定这些对话是否已经停下' },
    stopped: { name: '停下了，没归档', about: '一般对话没归档就不算做完：接着做，或者归档' },
    archived: { name: archivedName, about: `近 ${ARCHIVED_DAYS} 天已归档的对话和做完的侧边对话` },
  };
  const colName = key => key === 'waiting' && viewer === 'public' ? '等本人' : BOARD[key].name;
  const idleWords = () => `${U.offline?.() ? '断开前' : '现在'}没有对话在等${viewer === 'public' ? '本人' : '你'}回复`;
  // 额度条点了哪一家：在干、等你、停下没归档三栏只看被它卡住的（额度用完、过了预计恢复点，或后台标了 quota_affected 的）
  const stuckBy = (c, soft) => String(c.software || /^(claude|codex|antigravity):/i.exec(c.id)?.[1] || '').toLowerCase() === soft &&
    (['quota_exhausted', 'quota_overdue'].includes(statusKind(c)) || !!c.quota_affected);
  const quotaBoard = b => b && !b.quotas && supplement?.quotas ? supplement : b;
  const quotaImpact = q => [
    Number.isInteger(q.chat_count) && q.chat_count > 0 && `${q.chat_count} 场对话`,
    q.software !== 'claude' && Number.isInteger(q.automation_count) && q.automation_count > 0 && `${q.automation_count} 个自动任务`,
  ];
  const quotaFor = (b, software) => b?.quotas?.find?.(q => q?.software === software);
  const isCurrentQuota = (c, b) => quotaFor(b, c.software)?.state !== 'no_denial';
  function columnRows(col, added = []) {
    const rows = new Map();
    for (const c of [...(Array.isArray(col?.items) ? col.items : []), ...added]) {
      const id = c.id ?? c.key;
      if (!rows.has(id)) rows.set(id, c);
    }
    return bySortAt([...rows.values()]);
  }
  const matchingRows = (rows, key) => quotaPick && (key === 'working' || key === 'waiting' || key === 'stopped') ? rows.filter(c => stuckBy(c, quotaPick)) : rows;
  const loginFailures = rows => peopleIn(rows.filter(c => statusKind(c) === 'login_failed'));
  const uncertainColumn = col => {
    const total = totalOf(col), listed = listedOf(col);
    return total == null || listed != null && listed < total || col?.read_error || ['partial', 'unknown', 'warming', 'read_failed'].includes(col?.q);
  };
  function filteredCount(col, rows) {
    if (!hasChatColumn(col)) return null;
    const n = peopleIn(rows);
    if (!uncertainColumn(col) && (listedOf(col) ?? 0) === totalOf(col)) return n;
    return n ? `至少 ${n}` : null;
  }
  function workingCount(b, col, rows, reading) {
    if (quotaPick) return filteredCount(col, rows);
    const sample = runningSampleFor(b, reading);
    if (sample) return sample.partial ? `已确认 ${sample.n}` : sample.n;
    // 在干栏也可能含排队、重连等对话。部分名单只能确认其中正在运行的场数。
    const partial = uncertainColumn(col);
    if (!hasChatColumn(col)) return !partial && totalOf(col) > 0 ? totalOf(col) : null;
    const n = peopleIn(rows.filter(U.chatFields.isRunning));
    return partial ? (n ? `已确认 ${n}` : null) : n;
  }
  // 完整名单专口（chats）不带 running_sample 时，跨口取样必须直接核对样本自身时间 (sample.source_at || sample.at) === boardAt；
  // 样本无自身时间或不等一律返回 null 退回当前名单列数，绝不用来源 board.as_of 顶替样本自身时间。
  function runningSampleFor(b, reading) {
    const boardAt = Date.parse(b?.as_of ?? reading?.source_at ?? reading?.at);
    const sources = [
      reading,
      homeFullKind === viewer ? fullBoardStatus : null,
      homeSources?.viewer === viewer ? homeChats : null,
    ].filter(src => src?.running_sample && typeof src.running_sample === 'object');
    let best = null, bestRank = -1;
    for (const src of sources) {
      const s = src.running_sample;
      const partial = s.q === 'partial' || s.q === 'stale' && s.gap === '只显示有记录的部分';
      if (!Number.isInteger(s.n) || s.read_error || ['unknown', 'warming', 'read_failed'].includes(s.q) || partial && s.n === 0) continue;
      const ownSampleAt = Date.parse(s.source_at || s.at);
      if (src !== reading) {
        if (!Number.isFinite(boardAt) || !Number.isFinite(ownSampleAt) || ownSampleAt !== boardAt) continue;
      }
      const rank = src === reading ? 2 : 1;
      if (rank > bestRank) {
        best = { n: s.n, partial, at: s.source_at || s.at || null };
        bestRank = rank;
      }
    }
    return best;
  }
  const sampleKeyOf = b => {
    const s = b && runningSampleFor(b, boardReading(b));
    return s ? `${s.n}|${s.partial ? 1 : 0}|${s.at || ''}` : '';
  };
  function refreshSample() {
    const run = () => {
      renderHeading(currentList(homeChats));
      const b = boardOf(), col = b?.columns.working;
      if (col && col.q !== 'warming') fillColumn(runningCard, 'working', col, b, true);
    };
    returning?.watch ? run() : U.anchor(run);
  }
  function boardColumns(b) {
    const cols = { ...b?.columns };
    // 较早的专口只补其他栏，不能用旧名单填上这次还没确认的在干和等待。
    for (const key of ['stopped', 'unknown']) cols[key] = columnOf(cols[key], supplement?.columns?.[key]);
    const stopped = cols.stopped;
    const unknown = stopped?.items?.filter(c => c.status_kind === 'unknown') || [];
    if (!unknown.length) return cols;
    const items = stopped.items.filter(c => c.status_kind !== 'unknown');
    const total = totalOf(stopped) == null ? null : Math.max(peopleIn(items), stopped.total - peopleIn(unknown));
    return { ...cols, stopped: { ...stopped, items, total }, unknown: cols.unknown ?? { items: unknown, total: peopleIn(unknown) } };
  }
  function workingScope(rows, count, login) {
    if (quotaPick) return '';
    const listed = peopleIn(rows);
    return listed > peopleIn(rows.filter(U.chatFields.isRunning)) + login || Number.isInteger(count) && listed > count + login
      ? `本栏共 ${listed} 场` : '';
  }
  function countTiles(b, old, reading = null) {
    const cols = boardColumns(b), work = matchingRows(columnRows(cols.working), 'working');
    const stoppedRows = matchingRows(columnRows(cols.stopped), 'stopped');
    const workBlocked = work.filter(c => statusKind(c) === 'quota_exhausted' && isCurrentQuota(c, b)).length;
    const stoppedBlocked = stoppedRows.filter(c => statusKind(c) === 'quota_exhausted' && isCurrentQuota(c, b)).length;
    const waiting = quotaPick ? filteredCount(cols.waiting, matchingRows(columnRows(cols.waiting), 'waiting')) : totalOf(cols.waiting) ?? old?.waiting;
    const stoppedVal = quotaPick ? filteredCount(cols.stopped, stoppedRows) : totalOf(cols.stopped);
    const tile = (key, icon, name, value, extra = '') => `<a class="chat-tile" href="${JUMP[key]}" data-jump="${key}"${key === 'waiting' && waiting ? ' data-on' : ''}><i aria-hidden="true">${window.LiveBoard.icon(icon)}</i><b${/^(?:至少 )?\d+$/.test(value) ? '' : ' class="is-word"'}>${value}</b><small>${esc(name)}${extra && ` · ${esc(extra)}`}</small><span class="chat-tile__go" aria-hidden="true">›</span></a>`;
    const listed = key => { const n = listedOf(cols[key]); return n > (totalOf(cols[key]) ?? 0) ? `清单列出 ${n} 场` : ''; };
    const archived = b && archivedOf(b);
    const workingVal = b ? workingCount(b, cols.working, work, reading) : old?.running;
    const workLogin = loginFailures(work), stoppedLogin = loginFailures(stoppedRows);
    const unconfirmed = totalOf(cols.unknown) ?? listedOf(cols.unknown);
    const scope = workingScope(work, workingVal, workLogin);
    const workExtra = [scope, workLogin && `登录失效 ${workLogin} 场`, workBlocked && `额度用完 ${workBlocked}`].filter(Boolean).join(' · ');
    const stoppedExtra = [stoppedLogin && `登录失效 ${stoppedLogin} 场`, stoppedBlocked && `额度用完 ${stoppedBlocked}`,
      unconfirmed && `另有 ${unconfirmed} 场状态还没确认`, !quotaPick && listed('stopped')].filter(Boolean).join(' · ');
    return tile('working', 'play', '在干', countHtml(workingVal, cols.working, '在干场数', false, true), workExtra)
      + tile('waiting', 'chat', colName('waiting'), countHtml(waiting, cols.waiting, `${colName('waiting')}的场数`, false, true), quotaPick ? '' : listed('waiting'))
      + tile('stopped', 'moon', '停下没归档', countHtml(stoppedVal, cols.stopped, '停下没归档的场数', false, true), stoppedExtra)
      + tile('archived', 'check', `近 ${ARCHIVED_DAYS} 天做完`, archiveCount(archived, true));
  }
  function boardHeading(b, reading) {
    // 名单还在读时不写摘要的时刻，名单一到会往回倒（M1968）
    const time = showListTime(b) && window.Live.automaticTime(b.as_of);
    heading({ asOf: time ? `截至 ${time}` : '', tiles: countTiles(b, null, reading), reading });
  }
  // 每格锚定本栏。等数、空栏和缺数也使用同一个位置。
  const JUMP = { working: '#chat-running', waiting: '#chat-waiting-column', stopped: '#stopped', archived: '#recent' };
  document.addEventListener('click', e => {
    const key = e.target.closest('[data-jump]')?.dataset.jump;
    if (!key || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const el = document.querySelector(JUMP[key]);
    if (!el) return;
    U.anchor.stop();
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('is-found'); void el.offsetWidth; el.classList.add('is-found');
  });
  // 只说这次读到的报错和缺口，Claude 只含桌面对话。
  // 不写“正常”，不写剩多少（设计第 4 节第 2 条）。
  const SOFT = [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']];
  let pinRows = [], pinsOffline;
  const quotaReadings = new Map();
  const isPinned = c => pinRows.some(p => p.id === c.id);
  // 置顶照后台给的画：每家有哪几场看 pinned（空的也照画），那一家几点查实的看 pin_readings；旧回包没有它就看 pin_sources。（M1978）
  function drawPins(board, pendingData) {
    const host = $('chat-pins');
    const { loading, failed, blocked } = listRead();
    const groups = SOFT.map(([id, name]) => {
      const b = pinsOf(board, id), data = b ? boardReading(b) : pendingData;
      const gaps = b?.source_gaps || [];
      const refreshing = !failed && !blocked && (loading && !b?.pin_readings ||
        !data?.refresh_error && (refreshReason(data?.gap) || gaps.some(g => refreshReason(g.reason))));
      const known = b?.pin_sources?.[id] === true;
      const reading = b?.pin_readings?.[id] ?? { at: known ? b.as_of : null, q: known ? 'ok' : 'unknown' };
      const complete = Array.isArray(b?.pinned) && reading.q === 'ok' && !U.offline?.();
      const delayed = refreshing && !gaps.some(g => (g.source === name || g.source === '对话采集') && !refreshReason(g.reason));
      const items = Array.isArray(b?.pinned) ? b.pinned.filter(c => c.pinned === true && c.id && c.software === id) : [];
      const group = columnRows({ items });
      const stamp = dayClock(reading.at);
      const last = stamp && `上次读到 ${stamp}`;
      const note = complete ? (group.length ? last : '现在没有置顶的对话')
        : reading.q === 'partial' ? ['置顶名单没读全', last].filter(Boolean).join(' · ')
        : last || (delayed || !blocked && !failed && reading.q === 'warming' ? '正在核对' : '置顶名单没读全');
      return { id, name, complete, group, note, stamp };
    });
    pinRows = groups.flatMap(g => g.group);
    const short = { quota_exhausted: '额度用完', waiting_owner: viewer === 'public' ? '等本人' : '等你', archived: '做完' };
    const rows = ({ id, name, group, note }, wide) => {
      const cards = group.map(c => {
        const word = boardRowState(c), label = isCurrentQuota(c, boardOf()) && short[statusKind(c)] || word;
        const keep = html => `<span class="live-parts__keep">${html}</span>`;
        const [model, ...effort] = who(c, 'body', true).split(' · ');
        const detail = [model && keep(model), ...effort, label !== word && esc(word),
          dayClock(c.sort_at) ? keep(esc(`${dayClock(c.sort_at)} ${ownerWords(sortVerb(c), viewer)}`)) : dayClock(c.at) && keep(esc(`${dayClock(c.at)} 最后记录`))];
        return `<li>${statusPill(c, label)}<div>${chatTitle(c).title}${statusReason(c, detail)}</div></li>`;
      });
      return `<div class="chat-pins__group${wide ? ' chat-pins__group--wide' : ''}" data-pin-source="${id}" data-app="${id}"><h3 class="chat-tag chat-app">${name}</h3>${cards.length ? `<ul>${cards.join('')}</ul>` : ''}${note ? `<p>${esc(note)}</p>` : ''}</div>`;
    };
    const emptyRow = ({ id, name, note }) =>
      `<div class="chat-pins__empty-item" data-pin-source="${id}" data-app="${id}"><h3 class="chat-tag chat-app">${name}</h3>${note ? `<p>${esc(note)}</p>` : ''}</div>`;
    const filled = groups.filter(g => g.group.length > 0);
    const empty = groups.filter(g => !g.group.length);
    const narrow = filled.filter(g => g.group.length <= 4);
    const useSideBySide = narrow.length >= 2;
    const cols = useSideBySide ? narrow.length : 1;
    const orderedFilled = useSideBySide ? [...narrow, ...filled.filter(g => g.group.length > 4)] : filled;
    const emptyHtml = empty.length ? `<div class="chat-pins__empty">${empty.map(emptyRow).join('')}</div>` : '';
    const filledHtml = orderedFilled.map(g => rows(g, !useSideBySide || g.group.length > 4)).join('');
    const allRead = groups.every(g => g.complete);
    const whoPinned = viewer === 'public' ? '本人' : '你';
    const note = !pinRows.length && allRead ? `<p>${whoPinned}在 Claude、Codex 或 Antigravity 置顶一场，就会出现在这里。</p>` : '';
    U.html($('chat-pins-title'), `<h2>置顶${pinRows.length ? `<small>${pinRows.length} 场</small>` : ''}</h2>${note}`, false);
    const grid = $('chat-pins-grid');
    if (grid.style?.setProperty) grid.style.setProperty('--pin-cols', String(cols));
    if (grid.dataset) grid.dataset.cols = String(cols);
    U.html(grid, emptyHtml + filledHtml, false);
    host.hidden = false;
  }
  function clearPins() {
    for (const id of ['chat-pins-title', 'chat-pins-grid', 'chat-quota']) U.html($(id), '', false);
    $('chat-quota').hidden = $('chat-pins').hidden = true;
  }
  function quotaLayout(cells, calm) {
    if (calm.length !== SOFT.length) return cells.join('');
    const names = calm.map(name => `<span class="chat-quota__calm-name"><span class="chat-quota__dot"></span><b>${name}</b></span>`).join('');
    return `<p class="chat-quota__calm">${phrases([`<span class="chat-quota__calm-names">${names}</span>`, '均未见额度报错'], 'chat-quota__text')}</p>`;
  }
  function drawQuota(b) {
    const host = $('chat-quota');
    const quotas = Array.isArray(b.quotas) ? Object.fromEntries(b.quotas.filter(q => q && typeof q.software === 'string').map(q => [q.software, q])) : null;
    host.hidden = !quotas;
    if (!quotas) return;
    if ($('chat-pins').hidden) drawPins(null, null);   // 额度写在置顶的栏头里：名单还没读到时先摆栏头
    const quotaText = parts => phrases(parts, 'chat-quota__text');
    const calm = [];
    const cells = SOFT.map(([id, soft]) => {
      // Claude 这格只看桌面对话：后台自动任务用的是另一个登录，它的额度在自动任务页看（M1682）
      const desktop = id === 'claude', name = desktop ? `${soft} 桌面对话` : soft;
      const reading = quotas[id] || {}, why = U.fieldText(reading.reason, viewer).trim();
      const reasons = why.split('。').map(s => s.trim()).filter(Boolean), actual = reasons.filter(word => !refreshReason(word));
      const pending = reading.state === 'unknown' && reasons.length > 0 && !actual.length;
      const previous = reading.state === 'no_denial' || reading.state === 'denied' ? null : quotaReadings.get(id);
      const q = previous?.q ?? reading, cutoff = previous && dayClock(previous.at);
      const old = cutoff ? `${cutoff} 的状态` : previous ? '上次读到' : '';
      if (reading.state === 'denied' || reading.state === 'no_denial') quotaReadings.set(id, { q: reading, at: b.as_of });
      const missing = r => Array.isArray(r.coverage?.gaps) ? r.coverage.gaps.map(g => U.fieldText(g, viewer).trim()) : [];
      const [chats, tasks] = quotaImpact(q);
      // reason 也含状态本身。只合并已由结构化字段表达的同一句，保留暂停、过期和其他来源说明。
      const notes = actual.filter(s => !(reading.state === 'no_denial' &&
        ['本轮未见对话因额度受限', '这轮已读来源没有发现额度拒绝'].includes(s)));
      const gaps = [...new Set([...notes, ...missing(reading), ...missing(q)].filter(Boolean).map(s => {
        if (s === '自动任务暂停状态没读到') return '自动任务是否因额度暂停未查到';
        if (reading.state !== 'denied' || !/^(?:5 小时|本周)?额度用完了，/.test(s)) return s;
        const detail = s.slice(s.indexOf('，') + 1);
        return (q.reset_at || q.reset_conflict) && /^预计 [0-9: -]+ 恢复$/.test(detail) ? '' : detail;
      }))].filter(Boolean).map(esc);
      if (tasks && q.state !== 'denied') gaps.push(`自动任务中有 ${q.automation_count} 个因额度暂停`);
      if (q.state === 'no_denial') {
        if (!gaps.length && !previous) calm.push(name);
        const word = !gaps.length || desktop ? '未见额度报错'
          : gaps.every(s => s.includes('自动任务')) ? '对话未见额度报错' : '已读记录未见额度报错';
        return `<div class="chat-quota__cell" data-state="${gaps.length || previous ? 'unknown' : 'ok'}"><span class="chat-quota__dot"></span><b>${name}</b>${quotaText([old, word, ...gaps])}</div>`;
      }
      if (q.state !== 'denied') {
        const words = gaps.length ? gaps : [pending ? '正在核对额度报错' : '额度报错记录没读到'];
        return `<div class="chat-quota__cell" data-state="unknown"><span class="chat-quota__dot"></span><b>${name}</b>${quotaText(words)}</div>`;
      }
      const stuck = [chats, tasks].filter(Boolean);
      const overdue = gaps.some(s => s.includes('尚未确认恢复'));
      const words = [overdue ? '上次额度用完' : '额度用完', quotaWindow(q.window), !overdue && quotaRecovery(q.reset_at),
        stuck.length && `卡住 ${stuck.join('、')}`, old].filter(Boolean);
      const body = `<span class="chat-quota__dot"></span><b>${name}</b>${quotaText([`<em>${words[0]}</em>`, ...words.slice(1).map(esc), ...gaps])}`;
      return !previous && stuck.length ? `<button type="button" class="chat-quota__cell" data-state="denied" data-soft="${id}" aria-pressed="${quotaPick === id}">${body} <span class="more__chev" aria-hidden="true">›</span></button>`
        : `<div class="chat-quota__cell" data-state="denied">${body}</div>`;
    }).filter(Boolean);
    U.html(host, quotaLayout(cells, calm), false);
  }
  document.addEventListener('click', e => {
    const cell = e.target.closest('.chat-quota__cell[data-soft]'), clear = e.target.closest('[data-quota-all]');
    if (!cell && !clear) return;
    quotaPick = clear || quotaPick === cell.dataset.soft ? null : cell.dataset.soft;
    if (boardOf()) updateBoard(activeAt ?? homeAt, true);
    if (quotaPick) $('active').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  let unknownCard;
  function stoppedColumn() {
    if (stoppedCard) return stoppedCard;
    stoppedCard = recentBoard.card('stopped', { icon: 'moon', tint: 'blue', art: 'queued', ids: { el: 'stopped' } });
    unknownCard = recentBoard.card('unknown', { icon: 'clock', tint: 'blue', art: 'queued', ids: { el: 'chat-unknown' } });
    unknownCard.el.hidden = true;
    doneCard.el.before(unknownCard.el);
    U.fold(unknownCard.more, unknownCard.box, null, true);
    unknownCard.sub.insertAdjacentHTML('afterend', `<details class="chat-archive-rule" data-fold-anchor hidden>
      <summary class="more">“进展待确认”怎么算？<span class="more__chev" aria-hidden="true">›</span></summary>
      <p class="row__sub"></p>
    </details>`);
    unknownCard.rule = unknownCard.sub.nextElementSibling;
    recentBoard.el.prepend(stoppedCard.el);
    stoppedCard.bound = true; U.fold(stoppedCard.more, stoppedCard.box, null, true);
    return stoppedCard;
  }
  // 已经往下读过的归档几批，名单更新（as_of 变了）后照旧留着接在后面，不退回第一批；同一场以新读到的为准，
  // 已经挪到别的栏、或已经出了归档窗口的，从留着的几批里去掉
  function archivedRows(b, col) {
    if (archive.cursors.size && col.next == null && listedOf(col) === totalOf(col) && totalOf(col) != null) resetArchive();
    const elsewhere = new Set([b.columns.working, b.columns.waiting, b.columns.stopped, b.columns.unknown].flatMap(c => c?.items?.map(x => x.id ?? x.key) || []));
    const from = Date.parse(col.as_of ?? b.as_of) - ARCHIVED_DAYS * 24 * 3600000;
    // 把本次首批也留在已读名单里，下一次新归档挤走首批末条时仍接得上。
    const rows = columnRows(col, archive.items).filter(c => !elsewhere.has(c.id ?? c.key) && !(Date.parse(c.sort_at) < from));
    if (archive.cursors.size) archive.items = rows;
    return rows;
  }
  function fillColumn(card, key, col, b, headingOnly = false) {
    const archived = key === 'archived';
    const { blocked, loading, failed, nextAt, state } = listRead(col);
    if (!hasChatColumn(col) && (!archived || col?.next == null || !loading && state?.phase === 'ready')) {
      if (archived) archiveRule.hidden = true;
      if (card.rule) card.rule.hidden = true;
      U.html(card.title, `<b>${colName(key)}</b>`, false);
      U.html(card.sub, '');
      card.el.classList.remove('lb-card--quiet');
      const reason = U.fieldText(col?.gap, viewer);
      const total = totalOf(col);
      const name = {
        waiting: `${colName(key)}回复的对话名单`, working: '进行中的对话名单',
        stopped: '已停下但没归档的对话名单', unknown: '状态还没确认的对话名单', archived: `近 ${ARCHIVED_DAYS} 天的归档名单`,
      }[key];
      const count = total > 0 && !(key === 'working' && uncertainColumn(col)) ? `共 ${total} 场，` : '';
      const status = blocked ? U.waitText(blocked, { name, block: true }) : !loading
        ? count + U.waitMissingHtml(nextAt, `${name.replace('的归档', '归档')}这次没读到`, true) +
          ' <button type="button" class="more" data-reload-chats>立刻重读</button>'
        : count ? count + '正在读名单' : U.waitLine(U.waitWord, name);
      const gap = !blocked && reason && !refreshReason(reason) ? ' · ' + esc(reason) : '';
      U.list(card.main, [{ key: 'empty', cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${status}${gap}</p>` }]);
      U.list(card.rest, []);
      card.more.hidden = true;
      if (card.next) card.next.hidden = true;
      return;
    }
    const all = archived ? archivedRows(b, col) : columnRows(col);
    const completed = key === 'stopped' || key === 'unknown' || archived;
    const matched = matchingRows(all, key), picked = completed ? matched.filter(c => !isPinned(c)) : matched;
    const total = totalOf(col), listed = peopleIn(all), moved = peopleIn(matched) - peopleIn(picked);
    const next = key === 'archived' ? nextArchived(col) : null;
    const countsOnly = completed && total > 0 && !all.length && next == null;
    if (archived) archiveRule.hidden = countsOnly;
    if (card.rule) {
      card.rule.hidden = countsOnly;
      U.html(card.rule.lastElementChild, esc(unknownRule()), false);
    }
    const login = (key === 'working' || key === 'stopped') ? loginFailures(picked) : 0;
    const quotaBlocked = key === 'stopped' ? picked.filter(c => statusKind(c) === 'quota_exhausted' && isCurrentQuota(c, b)).length : 0;
    const reading = boardReading(b);
    const headingCount = key === 'working' ? workingCount(b, col, picked, reading)
      : (key === 'waiting' || key === 'stopped') && quotaPick ? filteredCount(col, picked) : total;
    const name = colName(key), extra = [];
    const scope = quotaPick && (key === 'working' || key === 'waiting' || key === 'stopped') ? '筛选前' : '';
    if (key === 'working') extra.push(workingScope(picked, headingCount, login));
    if (key === 'working' && login) extra.push(`另有 ${login} 场登录失效`);
    if (key === 'stopped' && login) extra.push(`其中 ${login} 场登录失效`);
    if (key === 'stopped' && quotaBlocked) extra.push(`其中 ${quotaBlocked} 场额度用完`);
    if (key === 'working' && Number.isInteger(b.helpers_working) && b.helpers_working > 0) extra.push(`另有帮手 ${b.helpers_working} 个在做`);
    if (total != null && total > listed) extra.push(`${scope}共 ${total} 场，已读到 ${listed} 场${next != null ? '，展开后点“继续读”' : `，还有 ${total - listed} 场没读到`}`);
    const gap = archived && (U.fieldText(col.gap, viewer) || U.staleText(col, col.as_of));
    if (gap && total != null) extra.push(gap);
    if (moved) extra.push(`其中 ${moved} 场见置顶`);
    if (key !== 'working' && listed > (total ?? 0)) extra.push(`${scope}清单列出 ${listed} 场${total == null ? `，总数：${blocked || (loading ? U.waitWord : U.waitMissing(nextAt, col?.gap, failed))}` : `，汇总是 ${total} 场`}`);
    const about = key === 'waiting' && viewer === 'public' ? '要本人回答或选一下才能接着做' : BOARD[key].about;
    U.html(card.title, `<b>${esc(name)}</b><span class="lb-card__count chat-col-count${headingCount == null ? ' is-none' : ''}">${archived ? archiveCount(col) : countHtml(headingCount, col, name, true)}</span>`, false);
    const keepTogether = key === 'stopped' ? /其中 \d+ 场见置顶|\d+ 场|没归档|记录/g : /其中 \d+ 场见置顶|\d+ 场|没归档/g;
    const emptyWaiting = key === 'waiting' && total === 0 && !listed && !quotaPick;
    if (emptyWaiting) extra.push(idleWords());
    U.html(card.sub, countsOnly ? esc([countsOnlyText, gap].filter(Boolean).join(' · ')) : esc([about, ...extra].filter(Boolean).join(' · ')).replace(keepTogether, '<span class="live-unit">$&</span>'));
    if (headingOnly) return;
    const rows = picked.map(c => chat(c, archived ? col.as_of ?? b.as_of : b.as_of, completed, key));
    card.el.classList.toggle('lb-card--quiet', emptyWaiting || countsOnly);
    const pickNote = quotaPick && (key === 'working' || key === 'waiting' || key === 'stopped') ? [{ key: 'quota-pick', cls: 'row row--flat row--empty chat-pick', html: `<span></span><p class="row__sub">只看被 ${esc(SOFT.find(([id]) => id === quotaPick)?.[1] || '')} 额度卡住的 · <button type="button" class="more" data-quota-all>看全部 ›</button></p>` }] : [];
    const noRows = !all.length && total > 0;
    const none = matched.length > picked.length && !picked.length ? '这些对话已列在置顶区' : noRows ? countsOnlyText : total === 0 ? (key === 'working' ? '现在没有在干的对话' : key === 'stopped' ? '没有停下没归档的对话' : archived ? `近 ${ARCHIVED_DAYS} 天没有归档` : '')
      : total == null ? (b.source_gaps?.length ? [...new Set(b.source_gaps.map(g => [g.source, g.reason].filter(Boolean).join(' · ')))].join('；') : U.againWord) : quotaPick ? headingCount == null ? '已读名单中没有被它卡住的对话' : '这一栏没有被它卡住的对话' : countsOnlyText;
    const idle = (emptyWaiting || countsOnly) && [];   // 栏头已经说明，下面不再放空列表。
    const cut = U.shouldFold(rows.length - 5) ? 5 : rows.length;
    const main = rows.slice(0, cut), rest = rows.slice(cut), restCount = picked.slice(cut).reduce((n, c) => n + (c.private_count || 1), 0);
    placeRows(card, idle || [...pickNote, ...(main.length ? main : none ? wait(none) : [])], rest);
    card.more.hidden = !rest.length && next == null;
    U.html(card.more, `<span class="lb-more__open">展开${restCount ? `（还有 ${restCount} 个）` : ''}</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
    if (archived) {
      card.next.hidden = next == null;
      const cursor = String(next ?? '');
      if (card.next.dataset.cursor !== cursor) {
        card.next.dataset.cursor = cursor;
        U.waitBusy(card.next, false, '继续读 ›');
        if (archive.request) U.waitBusy(card.next, true);
      }
    }
  }
  document.addEventListener('click', async e => {
    const button = e.target.closest('[data-reload-chats]');
    if (!button || button.disabled) return;
    U.waitBusy(button, true);
    try { await window.Live.refreshPath('chats', true); }
    finally { U.waitBusy(button, false, '立刻重读'); }
  });
  function nextArchived(col) {
    if (!col || col.q === 'warming') return null;
    const cursor = archive.cursors.size ? archive.next : col.next;
    return cursor == null || archive.cursors.has(cursor) ? null : cursor;
  }
  function drawBoard(b) {
    document.body.classList.add('chats-board');
    drawQuota(quotaBoard(b));
    const cols = boardColumns(b);
    for (const key of Object.keys(COLUMN)) if (key !== 'running' && key !== 'waiting') { const old = board.get(key); if (old) old.el.hidden = true; }   // 按状态临时冒出来的小卡取消（设计第 4 节第 3 条）
    runningCard.el.hidden = waitingCard.el.hidden = false;
    for (const card of [runningCard, waitingCard]) if (!card.bound) { card.bound = true; U.fold(card.more, card.box, null, true); }
    fillColumn(runningCard, 'working', cols.working, b);
    fillColumn(waitingCard, 'waiting', cols.waiting, b);
    const stopped = stoppedColumn(); stopped.el.hidden = false;
    fillColumn(stopped, 'stopped', cols.stopped, b);
    unknownCard.el.hidden = !(totalOf(cols.unknown) || listedOf(cols.unknown));
    if (!unknownCard.el.hidden) fillColumn(unknownCard, 'unknown', cols.unknown, b);
    else { unknownCard.main.replaceChildren(); unknownCard.rest.replaceChildren(); }
    fillColumn(doneCard, 'archived', archive.rebuild && archive.first || archivedOf(b), b);
    drawBackground(lastAutomation);
    layoutBoards();
  }
  // 在共用的点击处理保存展开状态之前，给本条历史记下续读深度和落点，不存名单或旧游标。
  window.addEventListener('click', e => {
    const link = e.target.closest('a[href]');
    if (!link || e.button || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const pages = archive.cursors.size;
    const row = link.pathname === '/live/chat/' && link.closest('.row--chat[data-key]');
    if (!row && !history.state?.chatReturn) return;
    const chatReturn = row ? { viewer, quotaPick, pages, key: row.dataset.key, top: row.getBoundingClientRect().top,
      helpers: helperBatches.get(row.dataset.key)?.shown || 0, open: [...openRows(row)].filter(key => typeof key === 'string') } : null;
    try { history.replaceState({ ...history.state, chatReturn }, ''); } catch { /* 不影响正常跳转 */ }
  }, true);
  // 浏览器直接复用文档时保留原名单。重建时用当前这一版给的游标，逐批读回原来的深度。
  const saved = window.performance?.getEntriesByType?.('navigation')[0]?.type === 'back_forward' && window.history?.state?.chatReturn;
  // 重建本人列表时，先来的公开备用也能画出同编号的行。只等本人名单确认后再交给展开和定位。
  let returning = saved?.viewer === 'public' ? { ...saved } : null;
  let pendingReturn = saved?.viewer === 'owner' && !window.LiveView?.isPublic?.() ? { ...saved, rebuilding: true } : null;
  function stopReturn() {
    if (returning?.frame) cancelAnimationFrame(returning.frame);
    returning?.watch?.disconnect();
    returning = pendingReturn = null;
  }
  // 备用组没有可用的稿，照常清旧内容。只留原在线名单的浏览进度，不带观察器或旧游标。
  const missingBackup = meta => meta.source === 'fallback' && meta.publicationRevoked;
  function holdReturn(meta) {
    if (!returning || !listShown || !missingBackup(meta) || activeListState?.meta?.source !== 'net') return;
    const { viewer, key, pages, top, helpers, open, quotaPick: savedPick } = returning;
    stopReturn();
    pendingReturn = { viewer, quotaPick: quotaPick || savedPick, key, pages, top, helpers, open };
  }
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide', 'hashchange'])
    window.addEventListener(type, stopReturn, { capture: true, passive: true });
  // 顶栏装好按钮会主动派发 resize 排版，不能因此放弃恢复。
  window.addEventListener('resize', e => { if (e.isTrusted) stopReturn(); }, { capture: true, passive: true });
  const findRow = target => [...document.querySelectorAll(`.chat-board .row--chat[data-key="${CSS.escape(target.key)}"]`)]
    .find(row => !row.closest('[hidden],[inert]'));
  function alignReturn(target) {
    if (returning !== target) return;
    const row = findRow(target);
    if (!row?.getClientRects().length) { stopReturn(); return; }
    U.anchor.stop();
    const dy = row.getBoundingClientRect().top - target.top;
    if (Math.abs(dy) > .5) window.scrollBy({ top: dy, behavior: 'instant' });
  }
  // 上方各块后到的读数改变高度时，只校正这一行。重建名单排好后也沿用这一步。
  function followReturn(target) {
    if (typeof ResizeObserver !== 'function') { stopReturn(); return; }
    target.watch = new ResizeObserver(() => {
      if (target.frame || returning !== target) return;
      target.frame = requestAnimationFrame(() => {
        target.frame = 0;
        alignReturn(target);
      });
    });
    target.watch.observe(document.body);
    for (const block of $('stage').children) target.watch.observe(block);
  }
  window.addEventListener('pageshow', e => {
    const prior = e.persisted && window.history?.state?.chatReturn;
    if (!prior || prior.viewer !== viewer || !listShown || listWithdrawal) return;
    returning = { ...prior };
    followReturn(returning);
  });
  async function resumeArchive() {
    const target = returning, held = archive, first = archivedOf();
    if (!target || target.started || (target.pages ? !first?.items || first.q === 'warming' : !listShown)) return;
    if (target.viewer !== viewer) { returning = null; return; }
    // 摘要没有续页和帮手明细，不能用它结束相应的展开恢复。
    if ((target.pages || target.helpers) && !baseBoard && !supplement) return;
    // 首批不用等归档；页眉的预览可能还没列到这一场，等完整名单再判。
    if (!target.pages && !findRow(target) && !baseBoard && !activeChats) return;
    target.started = true;
    const current = () => returning === target && held === archive && target.viewer === viewer;
    while (current() && held.cursors.size < target.pages && nextArchived(archivedOf()) != null) {
      const before = held.cursors.size;
      await readArchived(target);
      if (before === held.cursors.size) break;
    }
    // 等名单入场和上方各栏排好，跟着原卡定位。找不到时沿用浏览器的原位置。
    const end = performance.now() + 1500;
    function align() {
      if (!current()) { if (returning === target) returning = null; return; }
      alignReturn(target);
      if (!returning) return;
      if (performance.now() < end) requestAnimationFrame(align);
      else followReturn(target);
    }
    requestAnimationFrame(align);
  }
  // 本人名单换版时，第二批以后的标题和成员也可能变了。新游标补到原深度再整份换。
  function refreshArchive() {
    if (viewer !== 'owner') return;
    const first = archivedOf();
    const depth = Math.max(archive.cursors.size, archive.rebuild || 0, archive.request?.depth || 0);
    if (!depth || !hasChatColumn(first) || first.q === 'warming') return;
    if (first.next == null) {
      if (listedOf(first) === totalOf(first)) resetArchive();
      return;
    }
    archive.rebuild = depth;
    void readArchived();
  }
  async function readArchived(target) {
    const kind = viewer, button = $('recent-next'), held = archive, first = archivedOf();
    const next = held.rebuild ? first?.next : nextArchived(first);
    if (next == null) return;
    const request = held.request = { depth: held.rebuild || held.cursors.size + 1 };
    const owns = () => held === archive && held.request === request;
    const current = () => owns() && (!target || target === returning) && viewer === kind && archivedOf();
    const batch = held.rebuild ? { cursors: new Set(), items: [] } : held;
    U.waitBusy(button, true);
    try {
      // 归档重新开工会使后面每页前移。用已拿到的上一页游标补齐缺口，再接原来要读的那一批。
      const cursors = [...batch.cursors, next];
      const queue = cursors.slice(cursors.findLastIndex(n => Number(n) <= batch.items.length));
      for (const cursor of queue) {
        const r = await window.Live.get('chats', { window: `${ARCHIVED_DAYS}d`, state: 'archived', cursor }, undefined, true);
        if (!current() || r.meta?.viewer?.kind && r.meta.viewer.kind !== kind) return;
        if (r.warming) { held.rebuild = 0; return; }
        if (r.meta?.status === 400 && r.meta?.error === 'live_invalid_cursor') {
          const fresh = await window.Live.refreshPath('chats', true);
          if (!current()) return;
          if (fresh.ok) { resetArchive(); updateBoard(activeAt ?? homeAt, true); return; }
        } else if ([200, 304].includes(r.meta?.status) && Array.isArray(r.data?.items) && !r.readFailed && !r.meta?.withdrawn && !r.meta?.publicationRevoked) {
          batch.items = columnRows(r.data, [...batch.items, ...(first.items || [])]);
          if (batch === held && cursor !== next && r.data.next != null) continue;
          batch.cursors.add(cursor); batch.next = r.data.next;
          if (batch.cursors.size < request.depth && batch.next != null && !batch.cursors.has(batch.next)) {
            queue.push(batch.next);
            continue;
          }
          Object.assign(held, { items: batch.items, cursors: batch.cursors, next: batch.next, first, rebuild: 0 });
          updateBoard(activeAt ?? homeAt, true);
          return;
        }
        U.waitBusy(button, false, '这一批没读到，再试一次 ›');
        return;
      }
    } catch {
      if (current()) U.waitBusy(button, false, '这一批没读到，再试一次 ›');
    } finally {
      if (owns()) {
        held.request = null;
        if (U.isBusy(button)) U.waitBusy(button, false, '继续读 ›');
      }
    }
  }
  function clearBoards(progress) {
    // 仅公开范围变动时记展开进度，不带旧节点、正文、渲染函数和翻页游标。
    if (progress) {
      for (const row of document.querySelectorAll('.chat-board .row--chat[data-key]')) {
        const key = row.dataset.key, helpers = helperBatches.get(key)?.shown || 0;
        // 上次重读还没补齐时，只更新这一次已出现的控件，缺席的行等完整名单裁定。
        const saved = progress.get(key), shown = openRows(row, progress);
        const open = saved?.open || new Set([...shown].filter(id => typeof id === 'string'));
        if (helpers || open.size || saved) progress.set(key, {
          helpers: Math.max(helpers, saved?.helpers || 0), open, visible: !row.closest('[hidden],[inert]') });
      }
      if (progress.size) archive.progress = progress;
    }
    markList(false);
    for (const list of document.querySelectorAll('.chat-board ul.rows')) list.replaceChildren();
    for (const head of document.querySelectorAll('.chat-board :is(.lb-card__sub, .lb-card__title)')) U.html(head, '', false);
  }
  function renderRecent() {
    if (boardOf()) return;
    const list = currentList(homeChats);
    if (!list || list.q === 'warming' || listRead().state?.publicPaused) {
      markList(false);
      for (const key of Object.keys(COLUMN)) if (key !== 'running' && board.get(key)) board.get(key).el.hidden = true;
      fillColumn(runningCard, 'working', null, {});
      fillColumn(waitingCard, 'waiting', null, {});
    }
    fillColumn(stoppedColumn(), 'stopped', null, {});
    unknownCard.el.hidden = true;
    fillColumn(doneCard, 'archived', null, {});
    layoutBoards();
  }
  function missing(text, temporary = false) {
    U.html($('head'), U.head('AI 对话', { lamp: false }));
    heading({ note: U.fieldHtml(text, { name: 'AI 对话', place: 'body', kind: viewer }) });
    if (temporary) { $('head').querySelector('.lamp')?.setAttribute('data-tone', 'off'); L.tone($('hero'), 'off', 'off'); }
  }
  let activityMinute = null, homeOffline = false, pinData = null;
  // 这页不列后台的对话（本人定的）；后台自动任务这会儿在跑的，顶上另起一行“后台另有 N 个在跑 ›”，点了到自动任务页。
  // 个数和实况首页 AI 对话卡同一个读口、同一个数法：完整的 home 回包里的 automation；页头用的 home?view=header 不带 automation，读它就永远是 0（M740）
  // M915：board.automation 在时照设计第 6 节写“后台另有 2 个在跑 · 1 个额度用完停等 ›”；读 running、quota_exhausted（后台 00:04 定），null 是没读到，在跑数退回首页 automation
  let lastAutomation = null;
  function drawBackground(auto) {
    lastAutomation = auto;
    const own = boardOf()?.automation && typeof boardOf().automation === 'object' ? boardOf().automation : null;
    const n = U.offline?.() ? 0 : Number.isInteger(own?.running) ? own.running : Number.isInteger(auto?.running_total) ? auto.running_total : Array.isArray(auto?.running) ? auto.running.length : 0;
    const paused = own && !U.offline?.() && Number.isInteger(own.quota_exhausted) ? own.quota_exhausted : 0;
    const words = [n > 0 && `后台另有 ${n} 个在跑`, paused > 0 && `${paused} 个额度用完停等`].filter(Boolean).join(' · ');
    $('chat-background').hidden = !words; U.html($('chat-background'), words ? `<a class="chat-background" href="${esc(route(typeof own?.href === 'string' && own.href.startsWith('/live/') ? own.href : '/live/automation/'))}">${esc(words)} ›</a>` : '');
  }
  // M915 设计第 10 节：整页只有一个时刻。四栏在时，顶栏“HH:MM 读到”和页头“截至”都用四栏那一次读到的时刻（board.as_of）；
  // 断线、暂停公开时照旧由顶栏自己说“最后一份”
  let headerState = null, activeListState = null, priorList;
  const setBar = (s = headerState) => {
    if (!s) return;
    headerState = s;
    bar?.set(s);
  };
  const updates = U.chatFields.makeChatUpdates();
  const olderBoard = (next, previous) => !U.offline?.() && Date.parse(next?.as_of) < Date.parse(previous?.as_of);
  // 共用客户端只在主订阅仍属当前配对时给出标记。只比设备部分，公开备用和本人恢复仍由正文判定。
  // 回前台时，订阅也可能先于 storage 被换掉，所以回执到达时同样核对。
  let pairedDevice;
  function checkPairing() {
    const device = window.Live.navigationAudience()?.split(':', 1)[0];
    const changed = pairedDevice && pairedDevice !== device;
    pairedDevice = device;
    if (changed) {
      viewer = 'public';
      quotaPick = homeFullKind = null;
      resetView();
      window.LiveView?.shown?.(null, false);
      setBar({ viewer: { kind: 'public' }, phase: 'idle', meta: {} });
    }
    return device;
  }
  window.addEventListener('storage', event => {
    if (event.key === 'wly-cockpit-device' || event.key === null) checkPairing();
  }, true);
  // 换配对时，名单、读数、版名都等当前订阅接手。
  function forPairing(callbacks) {
    return {
      data(d, meta) { if (checkPairing()) callbacks.data(d, meta); },
      link(s) { if (checkPairing()) callbacks.link(s); },
      phase(s) { if (callbacks.phase && checkPairing()) callbacks.phase(s); }
    };
  }
  function clearList(message, waiting = false, keepRows = false) {
    listWithdrawal = message; priorList = null;
    if (!waiting || !pendingReturn) stopReturn();
    const progress = keepRows ? archive.progress || new Map() : null;
    updates.cancel(); resetArchive();
    supplement = pressed = null;
    shownReading = { at: null }; setBar();
    homeChats = activeChats = headerBoard = baseBoard = fullBoard = fullBoardStatus = pinData = null;
    activeIdleSeconds = null;
    pinRows = []; quotaReadings.clear();
    clearPins();
    clearBoards(progress); helperBatches.clear();
    document.body.classList.remove('chats-board');
    if (message) { render(homeChats, homeAt); renderRecent(); }
  }
  // 提示已收回或同一场改为仅本人可见时，连同已翻出的归档和待画的名单一起清掉。
  const restricted = row => row?.withdrawn || isPrivate(row) || viewer === 'public' && (row?.content_locked || U.visitorWholeHidden(row));
  function resetView(depth = 0, keepRows = false) {
    activeListState = headerState = homeFull = homeSources = recentSources = recentState = headingReading = hoursState = lastStats = null;
    lastHours.clear(); drawSources();
    clearList('', false, keepRows);
    archive.depth = depth;
    renderStats(null, U.waitWord); drawBackground(null);
    missing(U.waitWord); renderRecent();
  }
  window.Live.chatVisibilityChanged = () => {
    if (viewer === 'public') resetView(Math.max(archive.cursors.size, archive.depth || 0, returning?.pages || 0), true);
  };
  async function reloadArchive(held) {
    if (!held.depth || held.reading || !baseBoard && (!supplement || nextArchived(archivedOf()) == null)) return;
    held.reading = true;
    while (archive === held && held.cursors.size < held.depth && nextArchived(archivedOf()) != null) {
      const count = held.cursors.size;
      await readArchived();
      if (count === held.cursors.size) break;
    }
    held.depth = 0; held.reading = false;
  }
  function resumeList(s) {
    const { meta, data: d } = s;
    if (!pendingReturn || !d) return;
    if (pendingReturn.rebuilding && meta.source === 'fallback') return;
    if (meta.source !== 'net' || viewer !== pendingReturn.viewer) return stopReturn();
    // 页眉先恢复也会重送上一份名单。等名单自己收到正文或确认未变，再按实际能显示的行恢复。
    if (!s.refreshParts || s.offline || s.readFailed || d.read_error || d.q === 'warming' ||
        !U.chatFields.hasChatList(baseBoard) || d.board?.as_of !== baseBoard.as_of) return;
    const cols = baseBoard.columns;
    const row = [...Object.values(cols), baseBoard.archived7].flatMap(col => col?.items || [])
      .find(row => String(row.id) === pendingReturn.key);
    if (row && restricted(row)) return stopReturn();
    if (!row && (cols.working.total == null || cols.waiting.total == null)) return;
    if (row || pendingReturn.pages && baseBoard.archived7?.next != null) returning = pendingReturn;
    pendingReturn = null;
    if (returning) updateBoard(activeAt, true);
  }
  function acceptsList(d) {
    if (restricted(d) || restricted(d?.board)) { clearList(U.waitWord); return false; }
    const current = boardOf(), next = d?.board;
    if (!current || !next?.columns || viewer !== 'public') return true;
    const rows = b => [...Object.values(b.columns), b.archived7, { items: b.pinned }].flatMap(c => c?.items || []);
    const blocks = (source, previous) => {
      const locked = new Set(rows(source).filter(restricted).map(c => c.id ?? c.key));
      return locked.size && previous.some(c => locked.has(c.id ?? c.key) && !restricted(c));
    };
    if (blocks(next, [...rows(current), ...(supplement ? rows(supplement) : []), ...archive.items])) {
      window.Live.chatVisibilityChanged();
      return true;
    }
    const delta = Date.parse(next.as_of) - Date.parse(current.as_of);
    if (!(delta > 0) && blocks(current, rows(next))) return false;
    return true;
  }
  function reportList(s, source) {
    const prior = priorList, current = priorList = boardOf();
    // 页头、首页全文和名单都能给出对话。只比较实际入选、同主时刻的补读。
    if (s.refreshParts && s.data && !s.offline && !s.warming && !s.meta.withdrawn && !s.meta.publicationRevoked &&
        s.meta.viewer?.kind === viewer && current === source && current !== prior &&
        prior?.as_of && current?.as_of === prior.as_of && document.querySelector('.live-at[aria-busy="true"]') &&
        visibleRows(current) !== visibleRows(prior)) s.refreshParts.push({ changed: true });
  }
  function updateBoard(at, immediate = false) {
    const paint = () => {
      const b = boardOf();
      shownReading = listWithdrawal ? { at: null } : b && dayClock(b.as_of) && showListTime(b)
        ? { at: new Date(b.as_of).toISOString(), path: b === baseBoard ? 'chats' : b === fullBoard ? 'home' : 'home?view=header' } : undefined;
      setBar();
      if (!listWithdrawal && b) drawPins(b);
      const restore = rememberOpenRows();
      render(homeChats, at); renderRecent(); restore();
      if (returning?.watch) alignReturn(returning);
      else if (returning) resumeArchive();
      else if (archive.depth) void reloadArchive(archive);
    };
    updates.update(boardOf(), () => returning?.watch ? paint() : U.anchor(paint), immediate);
  }
  renderStats(null, U.waitWord); missing(U.waitWord); renderRecent();
  window.LiveHeader.watch(null, forPairing({ data(d, meta) {
    if (!readViewer(meta, d)) return;
    if (listWithdrawal || !acceptsList(d?.chats) || olderBoard(d?.chats?.board, homeChats?.board)) return;
    const beforeSample = sampleKeyOf(boardOf());
    homeChats = d?.chats || null; headerBoard = readBoard(homeChats);
    headerVisitorAt = meta.visitorAt; homeSources = { data: homeChats, viewer }; drawSources(); homeAt = meta.at;
    if (!homeChats && !activeChats && !boardOf() && d?.q !== 'warming' && d != null) missing(listGap());
    // 完整名单已经由专口接管。页眉只在自身接管时重绘名单；同版 running_sample 变化只更新页头和在干栏头，不重排已展开名单。
    const clear = !d || meta.withdrawn || meta.publicationRevoked;
    if (clear || !U.chatFields.hasChatList(baseBoard)) updateBoard(meta.at, clear);
    else if (sampleKeyOf(boardOf()) !== beforeSample) refreshSample();
    L.lightUp([$('hero'), $('active'), $('recent'), $('notices')]);
  }, link(s) {
    reportList(s, headerBoard);
    const minute = Math.floor(Date.parse(s.now) / 60000), offlineChanged = homeOffline !== !!s.offline; homeOffline = !!s.offline;
    if (homeChats && (offlineChanged || !s.offline && minute !== activityMinute)) { activityMinute = minute; updateBoard(s.now, offlineChanged); }
    setBar(s); L.offline(s.offline);
    if (!listWithdrawal && !s.data && !activeChats && !boardOf()) missing(listGap());
    sourceNote($('hero').querySelector('.card__body'), s);
  } }));
  window.Live.watch('home', null, forPairing({ data(d, meta) {
    homeFull = d; homeFullKind = meta.viewer?.kind; fullVisitorAt = meta.visitorAt;
    // 退出公开备用时，全文比名单专口先到。若它已经带齐本人名单，先清掉公开内容，再按原顺序挑选。
    const resumeOwner = homeFullKind === 'owner' && meta.viewer.device !== 'invalid' && meta.source === 'net' && meta.status === 200 &&
      activeListState?.meta?.source === 'fallback' && !listWithdrawal && !meta.withdrawn && !meta.publicationRevoked &&
      !U.offline?.() && ![d, d?.chats, d?.chats?.board].some(row => row?.read_error || row?.q === 'warming') &&
      U.chatFields.hasChatList(d?.chats?.board);
    if (homeFullKind !== viewer && (homeChats || activeChats || baseBoard) && !resumeOwner) return;
    if (!readViewer(meta, d)) return;
    drawBackground(d?.automation); statLinks();
    const before = boardOf(), beforeArchived = archivedOf(before), beforeSample = sampleKeyOf(before);
    if (listWithdrawal || !acceptsList(d?.chats) || olderBoard(d?.chats?.board, fullBoard)) return;
    fullBoardStatus = d?.chats ?? null;
    fullBoard = readBoard(fullBoardStatus);

    if (boardOf() !== before || archivedOf() !== beforeArchived) {
      setBar();
      updateBoard(meta.at, !d || meta.withdrawn || meta.publicationRevoked);
    } else if (sampleKeyOf(boardOf()) !== beforeSample) {
      refreshSample();
    }
  }, link(s) {
    reportList(s, fullBoard);
    refreshCounts(s, hoursState, true);
    hoursState = s;
    if (s.publicPaused || s.meta?.withdrawn || s.meta?.publicationRevoked) { homeFull = null; lastHours.clear(); }
    if (s.meta?.viewer?.kind === viewer) statLinks();
  } }));
  window.Live.watch('chats', null, forPairing({ data(d, meta) {
    if (!readViewer(meta, d)) return;
    const received = { ...meta, meta, data: d, phase: d ? 'ready' : 'idle', warming: meta.status === 202 || d?.q === 'warming' };
    if (meta.withdrawn || meta.publicationRevoked || !acceptsList(d) || olderBoard(d?.board, baseBoard)) return;
    // 专口还没追上首页，不替换已经画出的主名单。单独补首页没给的归档、停下和置顶。
    const current = boardOf();
    if (U.chatFields.hasChatList(current) && olderBoard(d?.board, current)) {
      if (!d.read_error && d.q !== 'warming' && d.board.columns && !olderBoard(d.board, supplement)) {
        activeListState = received;
        supplement = readBoard(d); pinData = d;
        refreshArchive();
        updateBoard(meta.at, true);
      }
      return;
    }
    if (d && !U.offline?.() && U.chatFields.hasChatList(baseBoard) &&
        (d.read_error || d.q === 'warming' || !U.chatFields.hasChatList(d.board))) return;
    activeListState = received;
    if (d && d.q !== 'warming') activeIdleSeconds = idleSeconds(d);
    const initial = !baseBoard;
    if (d) listWithdrawal = '';
    activeChats = Array.isArray(d?.active) ? d : null; activeAt = d?.at ?? meta.at;
    supplement = null;
    baseBoard = readBoard(d);
    if (baseBoard) refreshArchive();
    baseVisitorAt = meta.visitorAt;
    pinData = d && d.q !== 'warming' ? d : null;
    setBar();
    if (homeChats || activeChats || baseBoard || fullBoard) updateBoard(activeAt, initial || !d);
    L.lightUp([$('active')]);
  }, link(s) {
    const prior = listRead();
    activeListState = s;
    const message = withdrawal(s, '对话列表') || ((s.publicPaused || s.meta?.withdrawn || s.meta?.publicationRevoked) && (s.say || U.waitWord));
    // 名单还没到就已失权时，正文仍为空，只有状态通知。
    if (pendingReturn && (s.meta?.viewer?.device === 'invalid' || message && (s.publicPaused || !missingBackup(s.meta)))) stopReturn();
    if (message && !listWithdrawal) clearList(message, missingBackup(s.meta));
    if (!message && !listWithdrawal && pendingReturn) resumeList(s);
    reportList(s, baseBoard);
    if (listWithdrawal) { renderRecent(); return; }
    drawReadingStatus(headingReading);
    const b = boardOf(), read = listRead();
    if (read.blocked !== prior.blocked || read.loading !== prior.loading || read.failed !== prior.failed || read.nextAt !== prior.nextAt ||
        s.offline !== pinsOffline) updateBoard(s.now, true);
    pinsOffline = s.offline;
    sourceNote($('active'), read.state || {});
    if (!b) {
      drawPins(null, read.state?.data);
      if (!currentList(homeChats)) missing(listGap());
      renderRecent();
    }
  }, phase(s) {
    if (!listShown && s.listView) {
      const { kind, done } = s.listView;
      window.LiveView?.shown?.(listWithdrawal && kind === 'owner' ? null : kind, done, s.meta?.source === 'fallback');
    }
  } }));
  window.Live.watch('chats', { window: '72h' }, forPairing({ data(d, meta) {
    // 退出公开备用时，统计可能还没回来。空回调携带的默认受众不能清掉刚画出的名单。
    if (d || meta.viewer?.device === 'invalid') readViewer(meta, d);
    const before = idleLimitSeconds();
    recentSources = { data: d, viewer }; statsVisitorAt = meta.visitorAt; drawSources();
    if (idleLimitSeconds() !== before && (homeChats || activeChats || boardOf())) updateBoard(activeAt ?? homeAt);
    if (d?.q === 'warming') renderStats({ q: 'warming' });
    else if (d?.stats) renderStats(d.stats);
    else if (d) renderStats(null, U.fieldText(d.gap, viewer) || '对话统计没读到');
    L.lightUp([$('recent')]);
  }, link(s) {
    refreshCounts(s, recentState);
    const previous = recentState; recentState = s;
    if (s.publicPaused) { lastStats = null; renderStats(null, s.say || '公开实况已暂停'); return; }
    const withdrawn = withdrawal(s, '对话统计');
    if (withdrawn) { lastStats = null; renderStats(null, withdrawn); return; }
    const offlineChanged = !!previous?.offline !== !!s.offline;
    if (offlineChanged && s.meta?.viewer?.kind === viewer && s.data?.stats) renderStats(s.data.stats);
    if (!s.offline && !s.data && s.meta?.status >= 400) renderStats(lastStats, U.againWord);
    if (s.offline) { if (!s.data?.stats) renderStats(lastStats); if (homeChats || activeChats || boardOf()) updateBoard(homeAt, true); else { missing(U.collectionText()); renderRecent(); } }
    if (!s.data && !s.offline && s.phase === 'none' && s.meta?.status < 400) renderStats(null, U.againWord);
  } }));
  $('recent-next').addEventListener('click', () => readArchived());
  U.draw10?.mountOfficialNotice();
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
