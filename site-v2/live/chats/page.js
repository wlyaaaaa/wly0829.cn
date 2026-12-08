// 第二层：上半截总的情况和统计；下半截第一排“在干｜等你”并排（别的状态有对话才出来，补到矮的那栏），旧回包在下面整行回看近 72 小时。
// 在干、等你每栏先 5 张；回看每组先露一整排；其余展开；点名字或“看完整对话”进入详情。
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
  const COLUMN = { running: { name: '在干', about: 'AI 正在往下做的对话', icon: 'play', tint: 'green', art: 'running' }, waiting: { name: '等你', about: '要你回答或选一下才能接着做', icon: 'chat', tint: 'peach', art: 'waiting' }, queued: { name: '等着', about: '排着队，还没开始', icon: 'clock', tint: 'blue', art: 'queued' }, reconnecting: { name: '在重连', about: '连接断了，正在重新接上', icon: 'wifi', tint: 'cyan' }, failed: { name: '坏了', about: '出错停下来的对话', icon: 'alert', tint: 'pink' }, stopped: { name: '叫停', about: '中途叫停的对话', icon: 'moon' }, unknown: { name: '进展待确认', about: '最后一次记录还没有说明后续进展', icon: 'gear' } };
  const board = window.LiveBoard.create($('chat-board'), { cols: 2 });
  const runningCard = board.card('running', { ...COLUMN.running, ids: { main: 'active-list' } });
  const waitingCard = board.card('waiting', COLUMN.waiting);
  const recentBoard = window.LiveBoard.create($('chat-recent-board'), { cols: 1 });
  waitingCard.el.hidden = true;
  const doneCard = recentBoard.card('done', { icon: 'check', tint: 'lilac', art: 'done', ids: { el: 'recent', title: 'recent-title', sub: 'recent-sub', main: 'recent-list', rest: 'recent-rest', more: 'recent-more', box: 'recent-box', next: 'recent-next' } });
  doneCard.el.querySelector('.lb-card__head').setAttribute('data-keep', ''); doneCard.el.insertAdjacentHTML('beforeend', '<p class="pj-note lb-card__note" id="recent-note"></p>');
  const ARCHIVED_DAYS = 7, archivedName = '做完了 · 已归档', legacyRecentTitle = '<b>近 72 小时回看</b>';
  U.html($('recent-title'), `<b>${archivedName}</b>`);
  // 卡里的帮手先露在做和出错的前 5 个，其余每点一次再放 5 个
  function helperButton(left, first) {
    if (first) return `看帮手记录（${left > 5 ? `先看 5 条，共 ${left} 条` : `${left} 条`}） ›`;
    return left > 5 ? `再看 5 条帮手记录（还有 ${left} 条） ›` : `再看 ${left} 条帮手记录 ›`;
  }
  const helperBatches = new Map();
  let pruneHelperBatches = false;
  function helperRows(key, first, rest, preview, render) {
    const shown = Math.min(helperBatches.get(key)?.shown ?? 0, rest.length);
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
    const batch = helperBatches.get(btn.closest('.helpers').dataset.helperList);
    if (!batch) return;
    const later = batch.rest.slice(batch.shown, batch.shown + 5);
    const rows = document.createElement('ul'), more = btn.closest('li');
    U.html(rows, later.map(batch.render).join(''), false);
    more.before(...rows.children);
    batch.shown += later.length;
    const left = batch.rest.length - batch.shown;
    if (left > 0) btn.textContent = helperButton(left, false);
    else more.remove();
  });
  const bar = U.topbar({ ask: () => `请看实况 AI 对话：${$('head').textContent}。请说明各段对话现在的情况。` });
  L.add($('hero')); U.fold($('recent-more'), $('recent-box'), null, true);
  document.querySelectorAll('#active > .part, #recent > .part').forEach(el => el.setAttribute('data-keep', ''));
  const heroRead = U.reading($('hero').querySelector('.card__body'), { ghost: U.ghost.card(1), name: 'AI 对话' });
  const activeRead0 = U.reading($('active'), { ghost: '<p class="part">全部在干的、等着的</p>' + U.ghost.rows(3), retry: true }),
    recentRead = U.reading($('recent'), { ghost: U.ghost.rows(4), retry: true });
  // 在干的列表不在卡里：电脑连不上又没存下来时，页头卡已经写了“这块没存下来”，这一栏整栏先收起，不在卡外再写一遍、也不留没字的空卡（r83 返修）
  const activeRead = { set(s) { const gone = !!s?.offline && s.data == null; $('active').hidden = gone; if (gone) activeRead0.done(false); else activeRead0.set(s); },
    done(...a) { $('active').hidden = false; return activeRead0.done(...a); }, get phase() { return activeRead0.phase; } };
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
    if (task) return U.chatFields.helperUnits(chatCell(task.purpose, '帮手名', parent, task.limit, true));
    const name = field(h.title, h, parent);
    return viewer === 'public' && (name.hidden || name.hidden_block || name.visibility === 'owner')
      ? chatCell(name, '帮手名', parent) : '没有可显示的任务摘要';
  }
  function helperTime(h, now, recorded) {
    const time = recorded ? recorded.activity : helperAt(h, now);
    return time ? `<span class="helper__at">${esc(time)}</span>` : '';
  }
  // 一行里几段之间的分隔点画在段前的空当里：放不下另起一行时，行首那个点被裁掉，行尾也不留点（M1578，同实况首页 M1483 的排法）
  const phraseDot = '<span class="chat-phrases__dot" aria-hidden="true">· </span>';
  const phrases = (parts, cls = '') => {
    const list = parts.filter(Boolean);
    return list.length < 2 && !cls ? list[0] || '' : `<span class="chat-phrases${cls ? ' ' + cls : ''}">${list.map((html, i) => `<span>${i ? phraseDot : ''}${html}</span>`).join(' ')}</span>`;
  };
  const clockWithSeconds = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  function duration(seconds) {
    const hours = Math.floor(seconds / 3600), mins = Math.floor(seconds / 60) % 60, secs = seconds % 60;
    return [hours && `${hours} 小时`, mins && `${mins} 分`, (secs || !seconds) && `${secs} 秒`].filter(Boolean).join(' ');
  }
  const knownCount = v => Number.isInteger(v) && v >= 0;
  const loadingPhase = state => !!state && (state.warming || ['idle', 'wait', 'slow'].includes(state.phase));
  const listGap = (state, data) => U.offline?.() ? U.offlineCardText() : U.waitMissing(state?.nextAt, data?.gap, data?.read_error || state?.readFailed);
  const refreshReason = word => ['本轮还在读取', '正在读取', '正在重新采集，先显示上次已读结果', '对话还在读取，在干数按已确认的对话计算', '只补入本次确认的对话，完整名单正在读取'].includes(word);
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
    return `满 ${limit}没有新记录、也没有这一轮结束记录的对话会列在这里，原因见各行`;
  }
  // 排序时刻缺失时可显示已有的最后记录，仍按后台的排序规则摆。
  function whenCell(c) {
    const sorted = Number.isFinite(Date.parse(c.sort_at)), at = sorted ? c.sort_at : c.at;
    const when = dayClock(at);
    return when ? `<span class="chat-when"><b>${esc(U.time(at))}</b><small>${esc((U.date(at) !== U.date(Date.now()) ? U.date(at) + ' ' : '') + (sorted ? ownerWords(sortVerb(c), viewer) : '最后记录'))}</small></span>`
      : '<span class="chat-when chat-when--none"><small>未记录时刻</small></span>';
  }
  function statusPill(c, label = boardRowState(c)) {
    const kind = statusKind(c), k = KINDS[kind] || KINDS.unknown;
    const mark = kind === 'archived' ? `${window.LiveBoard.icon('check', 'chat-status__ico')}` : '';
    return `<span class="chat-status" data-tone="${k.tone}"${kind === 'running' ? ' data-breathe' : ''}${kind === 'unknown' ? ` title="${esc(unknownRule())}"` : ''}>${mark}${esc(label)}</span>`;
  }
  // 状态原因由后台提供。拿到的是两分钟前的状态时，标它自己的观测时刻。
  function statusReason(c, extra = []) {
    const words = U.chatFields.statusReasonText(c, viewer);
    const seen = Date.parse(c.status_observed_at), asOf = Date.parse(boardVisitorAt() || boardOf()?.as_of);
    const old = Number.isFinite(seen) && Number.isFinite(asOf) && asOf - seen > 120000 ? `${dayClock(c.status_observed_at)} 的状态` : '';
    const reason = words && words !== rowState(c, viewer) ? esc(words) : '';
    const observed = extra.length ? esc(old).replace(/的状态$/, '<span class="live-parts__keep">的状态</span>') : esc(old);
    const text = phrases([...extra, reason, observed]);
    return text ? `<p class="row__sub chat-reason">${text}</p>` : '';
  }
  function chatTitle(c, keepArrow = false) {
    const name = field(c.title, c), marked = name.hidden || viewer === 'public' && name.visibility === 'owner' || name.rewrite === 'pending' && !name.text;
    const displayName = typeof name.text === 'string' ? { ...name, value: plain(name.text), text: plain(name.text) } : name;
    const titleHtml = contentLocked(c, viewer) ? '仅本人可见' : U.fieldHtml(name.text || marked ? displayName : '无标题', { name: '对话', place: 'title', kind: viewer });
    const href = c.detail ? detailHref(c.id) : '';
    const arrow = '<span class="more__chev" aria-hidden="true">›</span>';
    // 等待栏较窄，末字（也可能是转义后的字符）和箭头一起换行。
    const linkedTitle = keepArrow && titleHtml.trim()
      ? titleHtml.replace(/(?:&[\w#]+;|\S\p{M}*)\s*$/u, tail => `<span class="live-unit">${tail} ${arrow}</span>`)
      : `${titleHtml} ${arrow}`;
    const privateTitle = U.visitorPrivateText(titleHtml, viewer, '这场对话的标题');
    const title = privateTitle ? privateTitle + (href ? ` <a class="row__title" href="${href}" aria-label="看对话详情">${arrow}</a>` : '')
      : href ? `<a class="row__title" href="${href}">${linkedTitle}</a>`
      : titleHtml ? `<span class="row__title">${titleHtml}</span>` : '';
    return { name, marked, title, href, privateTitle };
  }
  function chat(c, at, completed = false, column = '', scope = column || (completed ? 'recent' : 'active')) {
    if (c.private_count) return { key: c.key || c.id, cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${U.privateSummary(c.private_count, { unit: '场对话' })}</p>` };
    if (c.q === 'warming') return { key: c.id, cls: 'row row--flat', html: '<div class="row__text"><p class="row__sub">正在准备</p></div>' };
    const locked = contentLocked(c, viewer), [startedAt, startLabel] = locked ? U.chatStart(c) : [];
    const e = c.estimate, actual = Object.hasOwn(c, 'worked_seconds') ? c.worked_seconds : Number.isFinite(e?.worked_min) ? Math.round(e.worked_min * 60) : null;
    // M915 四栏里（column 有值）：行首已经写了排序用的时刻和状态标签，停下、做完的行不再另写“已停止 · 11-25 14:57:03”
    const clock = Number.isFinite(Date.parse(c.at)) && !(column && (completed || /没动静/.test(rowState(c, viewer)))) && (completed ? `${c.state === 'ended_unknown' ? '最后活动 ' : ''}${U.date(c.at)} ${clockWithSeconds.format(new Date(c.at))}` : c.state === 'running' ? U.chatActivity(c, at) : `最后活动 ${stamp(c.at)}`);
    const stillWorking = !column && c.state === 'done' && workingHelpers(c);
    const activity = [stillWorking ? '对话已结束' : !column && completed && !U.chatFields.quota(c, viewer) && stateText(c), stillWorking && `后台帮手另在处理（${stillWorking} 个）`, clock].filter(Boolean).join(' · ');
    const timing = [Number.isFinite(c.elapsed_seconds) && `历时 ${duration(c.elapsed_seconds)}`, Number.isFinite(actual) && `实际工时 ${duration(actual)}`,
      e?.planned_min != null && `报 ${Math.round(e.planned_min)} 分钟`, Math.round(e?.over_min) > 0 && `超 ${Math.round(e.over_min)} 分钟`, startedAt && `${startLabel} ${stamp(startedAt)}`, activity].filter(Boolean).join(' · ');
    // 这一行不在一段中间折（R14-05 同类：“2 小时前在动”的“2”和“小时”也会拆开）：“·”隔开的每一段整段排，放不下时整段挪到下一行，只在“·”处折，
    // 折开的地方行首、行尾都不留点（M1578）；在干、等你那格和停下、做完那行同一份；实况首页同一个办法
    const timingParts = timing ? timing.split(' · ').map(part => esc(part).replace(/^历时 (.+)$/, '历时 <span class="chat-green">$1</span>')) : [];
    const timingHtml = timingParts.length > 1 ? phrases(timingParts) : timingParts[0] ? `<span class="live-unit">${timingParts[0]}</span>` : '';
    const { name, marked, title, href, privateTitle } = chatTitle(c, column === 'waiting');
    // “访客看不到”小签只挂在标题那一行（同实况首页的事项、单场对话页），模型那一行不再重复挂一个（M692）
    const titleMark = privateTitle || locked || U.visitorHiddenMark(c, '这场对话', viewer) ? '' : (marked ? chatCell(name, '对话名', c) : viewer === 'owner' && name.visibility === 'owner' ? '' : U.visibilityNote(name, viewer, '对话名'));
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
    const previewTag = snippet && !U.visitorWholeHidden(c) ? U.visitorLabel(c, ['latest_reply', 'text', 'doing', 'progress'], '这句最新进展', viewer) : '';
    const latest = !snippet || repeatsStatus ? '' : recorded || retryText && !c.detail
      ? `<details class="row__sub" data-fold-anchor><summary class="more">${recorded ? '原始记录' : retryText}${previewTag}</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${snippet}</p></details>`
      : `<p class="row__line">${retryText || snippet}${previewTag}</p>`;
    const helpers = helperList(c);
    const { label, count, plan, current } = planInfo(c);
    const progress = locked ? (label || count) && `<span class="chat-pill">${esc(label || count)}</span>`
      : c.detail && plan[current] && label ? `<a class="chat-pill chat-pill--link" href="${detailHref(c.id, '#plan-box')}" aria-label="${label}，查看执行计划">${greenNum(label)} ›</a>` : '';
    const steps = !locked && progress ? `<span class="chat-steps" aria-hidden="true">${plan.map(p => `<i data-status="${esc(stepState(p) || '')}"></i>`).join('')}</span>` : '';
    const thoughtFull = locked ? '' : chatCell(c.thinking, '思考摘要', c, 0, true);
    const thoughtShort = recorded ? '' : thoughtFull;
    const thought = thoughtFull ? `<div class="chat-think row__sub"${thoughtShort !== thoughtFull ? ' data-cut' : ''}>` +
      '<span class="chat-think__label">思考摘要</span>' +
      '<button class="more chat-think__toggle" type="button" aria-expanded="false"><span class="chat-think__open">展开摘要</span><span class="chat-think__shut">收起摘要</span> <span class="more__chev" aria-hidden="true">›</span></button>' +
      (thoughtShort ? `<span class="chat-think__preview">：${thoughtShort}</span>` : '') +
      `<p class="chat-think__full">${thoughtFull}</p></div>` : '';
    // 帮手：在做和出错的先画前 5 个，其余等点按钮才画。
    const busy = h => h.private_count || ['running', 'failed'].includes(h.state) || ['running', 'reconnecting', 'queued', 'quota_exhausted', 'login_failed', 'failed'].includes(h.status_kind);
    const helperFirst = [...helpers.filter(busy), ...(locked ? helpers.filter(h => !busy(h)) : [])].slice(0, 5);
    const helperRest = helpers.filter(h => !helperFirst.includes(h));
    const helperCount = helperLabel(c, helpers), origin = shownOrigin(c);
    const source = origin ? `<span class="chat-tag">${esc(origin)}</span>` : '';
    const attribution = [U.chatFields.appTag(c), who(c, 'body', true), source].filter(Boolean).join(' ');
    const modelLine = attribution ? `<span class="chat-model">${attribution}</span>` : '';
    const context = [modelLine, titleMark, timingHtml && `<span data-steady>${timingHtml}</span>`].filter(Boolean).join('');
    const runningPreview = !Array.isArray(c.helpers) && !Array.isArray(c.helpers?.items);
    const groupedPreview = runningPreview && helpers.length === 1 && helpers[0].private_count;
    const busyCount = helperPeople(helpers), allCount = c.helper_counts?.total ?? c.helpers?.total;
    const helperPreview = runningPreview && helpers.length && !groupedPreview ? `<li class="row__sub">正在帮这场对话做事的有 ${busyCount} 个${knownCount(allCount) && allCount > busyCount ? `（一共 ${allCount} 个，${c.detail ? '全部在完整对话里' : '其余已结束'}）` : ''}</li>` : '';
    const helperHtml = helpers.length ? helperRows(`${scope}:${c.id}`, helperFirst, helperRest, helperPreview, h => {
      const recordedQuota = completed && U.chatFields.pastHelperQuota(h, viewer);
      if (h.private_count) return `<li class="helper helper--sum">${U.visibilityNote({ visibility: 'owner', hidden_what: `其中 ${h.private_count} 个${groupedPreview ? '在干的' : ''}帮手` }, viewer)}</li>`;
      if (h.q === 'warming') return '<li class="helper">正在准备</li>';
      return `<li class="helper"><div>${phrases([`<span class="helper__who" style="display:inline-flex;align-items:center;gap:8px">${lamp(h)}<span class="chat-tag">帮手</span>${who(h)}${U.visitorWholeHidden(c) ? '' : U.visitorHiddenMark(h, '这个帮手', viewer)}</span>`, helperTitle(h, c), helperTime(h, at, recordedQuota)])}${U.draw10?.helperDetailHtml?.(h, viewer) || ''}</div><span class="helper__at">${esc(recordedQuota?.label || stateText(h))}</span></li>`;
    }) : '';
    const waitBadge = waitLabel ? `<span class="chat-pill">${esc(waitLabel)}</span>` : '';
    const detailAction = href ? `<a class="btn btn--sm chat-detail-link" href="${href}" data-mo-press>${locked ? '看对话详情' : '看完整对话'} <span aria-hidden="true">›</span></a>` : '';
    const rowActions = locked ? '' : actions(c);
    const stage = locked && stageLabel(c), projectField = c.project_name || c.project;
    const project = locked && (projectField?.visibility === 'owner' ? '仅本人可见' : U.fieldText(projectField, viewer));
    const lockLine = locked ? `<p class="row__sub">${contentLock(viewer)}</p>` : '';
    const lockedMeta = [stage && esc(stage), project && `所属项目 ${U.visitorPrivateText(project, viewer, '所属项目的名称') || esc(project)}`].filter(Boolean).join(' · ');
    const meta = lockedMeta ? `<p class="row__sub">${lockedMeta}</p>` : '';
    const reason = column ? statusReason(c) : '';
    return { key: c.id, cls: `row row--chat lb-item${column ? ' row--board' : ''}${attention(c) ? ' is-attention' : ''}${completed && params.get('source') === c.source ? ` source-${c.source}` : ''}`, html: `${column ? whenCell(c) : lamp(c)}<p class="row__main">${column ? statusPill(c) : ''}${title}${waitBadge}${progress}${helperCount ? `<span class="chat-pill">${greenNum(helperCount)}</span>` : ''}${U.draw10?.badge(c) || ''}${U.visitorHiddenMark(c, '这场对话', viewer)}</p><div class="row__acts">${rowActions}${detailAction}</div><div class="row__text">${lockLine}${completed ? [modelLine, titleMark].filter(Boolean).map(value => `<p class="row__sub">${value}</p>`).join('') : context && `<p class="row__sub chat-context">${context}</p>`}${reason}${meta}${steps}${latest}${thought}${locked ? '' : U.draw10?.compactionDisclosure?.(c, viewer) || ''}${completed && timing ? `<p class="row__sub" data-steady>${timingHtml}</p>` : ''}${helperHtml}</div>` };
  }
  const stamp = at => `${U.date(at)} ${U.time(at)}`.trim();
  function readAt(at) {
    if (!Number.isFinite(new Date(at ?? NaN).getTime())) return '';
    const day = U.date(at), time = U.time(at);
    return `截至 ${[(!time || day !== U.date(Date.now())) && day, time].filter(Boolean).join(' ')}`;
  }
  let readingMerged = false;   // “同时在干”图头读数并进了图下那一句（见 drawReading）
  const chartHost = $('chat-concurrent'), gapHost = $('chat-concurrent-gaps'), gapSummary = $('chat-gap-summary');
  const gapList = window.LiveViz.rank($('chat-gap-list'), { bar: false, top: false, show: 5, batch: 5, more: n => `展开（还有 ${n} 段）` });
  const MAX_GAP_BREAK_SECONDS = 180;
  let lastGapNotes = '';
  function gapDuration(seconds) {
    const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60;
    return [hours && `${hours} 小时`, minutes && `${minutes} 分钟`, rest && `${rest} 秒`].filter(Boolean).join(' ');
  }
  function drawGapNotes(intervals) {
    const signature = JSON.stringify(intervals);
    if (signature === lastGapNotes) return;
    lastGapNotes = signature;
    gapHost.hidden = !intervals.length;
    if (!intervals.length) { gapList.close(); return; }
    const groups = [];
    for (const [from, to, reason] of [...intervals].sort((a, b) => a[0] - b[0])) {
      const last = groups.at(-1);
      if (last && from - last.to <= MAX_GAP_BREAK_SECONDS) {
        last.seconds += Math.max(0, to - Math.max(from, last.to));
        last.to = Math.max(last.to, to);
        last.reasons.add(reason);
      } else {
        groups.push({ from, to, seconds: to - from, reasons: new Set([reason]) });
      }
    }
    gapSummary.textContent = `缺记录 ${groups.length} 段 · 合计 ${gapDuration(groups.reduce((sum, g) => sum + g.seconds, 0))}`;
    const time = t => `${U.date(t * 1000)} ${clockWithSeconds.format(t * 1000)}`;
    const reasonWords = reason => reason.replace(/^这段/, '').replace('没有可用的对话执行采样', '没有可用的对话执行记录')
      .replace(/，算不出并发总数$/, '');
    gapList.set(groups.map(({ from, to, seconds, reasons }) => ({
      key: String(from), name: `${time(from)}–${time(to)} · 缺 ${gapDuration(seconds)} · ${[...new Set([...reasons].map(reasonWords))].join('；')}`, text: ''
    })));
  }
  const concurrent = window.LiveChart.create(chartHost, { small: true, unit: '个', bridge: 0, insetEdgeDots: true, lines: [{ id: 'working', label: '同时在干', hue: 'teal' }],
    onGapNotes: drawGapNotes,
    onRead([reading], pointedAt) {
      const cell = chartHost.querySelector('.chart__val b');
      if (!cell || !reading) return;
      cell.parentElement.style.display = pointedAt == null && readingMerged ? 'none' : '';
      if (reading.value == null) cell.textContent = '这个时刻没有记录';
      else if (Number.isFinite(reading.at)) cell.textContent = `${pointedAt == null ? (boardOf() ? `最近一次读数 ${dayClock(new Date(reading.at * 1000).toISOString())}` : readAt(reading.at * 1000)) : `所指记录 ${stamp(reading.at * 1000)}`} · ${reading.value} 个`;
    }
  });
  const daily = window.LiveViz.bars($('chat-days'), { stack: true, unit: '个', missingText: U.againWord, series: [{ id: 'claude', label: 'Claude', hue: 'apricot' }, { id: 'gpt', label: 'Codex', hue: 'teal' }, { id: 'antigravity', label: 'Antigravity', hue: 'violet' }] });
  // “今天”“近 7 天”两栏并排时底边拉齐：长的那栏从后往前把型号收进“展开”，总数行、说明行都算进高度，至少露 1 个型号；
  // 只多 1 个型号不收（收了也要多一行“展开”）。数据刷新、换窗口宽时重新算（M460）
  function fitModels() {
    const box = $('chat-counts'), parts = [...box.querySelectorAll(':scope > div')].map(col => ({ col,
      rows: [...col.querySelectorAll(':scope > .chat-model-row')], more: col.querySelector(':scope > .chat-models-more') })).filter(part => part.more && part.rows.length);
    parts.forEach(({ rows, more }) => { rows.forEach(row => row.classList.remove('is-extra')); more.hidden = true; });
    if (parts.length !== 2 || getComputedStyle(box).gridTemplateColumns.split(' ').filter(Boolean).length < 2) return;
    const end = col => Math.max(...[...col.children].filter(el => el.offsetHeight).map(el => el.getBoundingClientRect().bottom));
    const [a, b] = parts, long = end(a.col) > end(b.col) ? a : b, target = Math.min(end(a.col), end(b.col)), { rows, more } = long;
    const slack = rows[0].offsetHeight / 2;
    if (end(long.col) - target < slack) return;
    more.hidden = false;
    const tail = more.getBoundingClientRect().bottom - rows.at(-1).getBoundingClientRect().bottom;
    let keep = rows.length;
    while (keep > 1 && rows[keep - 1].getBoundingClientRect().bottom + (keep < rows.length ? tail : 0) > target + slack) keep -= 1;
    if (!U.shouldFold(rows.length - keep, rows.at(-1).getBoundingClientRect().bottom - rows[keep - 1].getBoundingClientRect().bottom, more.offsetHeight)) { more.hidden = true; return; }
    rows.slice(keep).forEach(row => row.classList.add('is-extra'));
    more.querySelector('.chat-models-left').textContent = rows.length - keep;
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitModels()).observe($('chat-counts'));
  // LINK1125（本人 11-25 选 A）：“今天”“近 7 天”第一行后面接“· 干了 X 小时 ›”，只算对话和帮手、不含自动任务（和这页“不含定时和自动”一致），
  // 点了去智能体页“三家干了多少”、选同一时段；“今天”再接“· 自动任务另跑了 N 轮 ›”，点了去自动任务页只看今天。
  // 数取首页回包：agents.today.activity.periods.<today|d7>.total.by_activity（智能体页同一份）、automation.results_today.finished_runs（首页自动任务卡同一个数）。
  let homeFull = null, homeFullKind, hoursState = null;
  const lastHours = new Map();
  const hoursText = m => m <= 0 ? '0' : m < 3 ? '不到 0.1' : Math.round(m / 6) >= 1000 ? Math.round(m / 60).toLocaleString('zh-CN')
    : (Math.round(m / 6) / 10).toLocaleString('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function statLinks() {
    const home = homeFullKind === viewer ? homeFull : null;
    const state = hoursState?.meta?.viewer?.kind === viewer ? hoursState : null;
    document.querySelectorAll('#chat-counts [data-links]').forEach(host => {
      const key = host.dataset.links === 'today' ? 'today' : 'd7';
      const activity = home?.agents?.today?.activity, period = activity?.periods?.[key], by = period?.total?.by_activity;
      const parts = ['conversation', 'subagent'].map(k => by?.[k]), mins = parts.map(p => p?.actual_minutes).filter(Number.isFinite);
      const isPrivate = value => viewer === 'public' && (value?.hidden === true || value?.hidden_block || value?.visibility === 'owner' || value?.public === 'owner');
      const withheld = isPrivate(home?.agents) || isPrivate(activity) || isPrivate(period) || parts.some(isPrivate) || viewer === 'public' && state?.meta.status === 403;
      const missing = parts.findIndex(p => !Number.isFinite(p?.actual_minutes) && !(p?.missing_timing === 0 && p?.in_progress === 0));
      const at = period?.as_of ?? activity?.as_of;
      const current = !withheld && (mins.length || missing === -1) ? {
        minutes: mins.reduce((a, b) => a + b, 0), missing, partial: missing >= 0 || parts.some(p => p?.missing_timing > 0), at,
      } : null;
      if (withheld || state?.publicPaused || state?.meta.withdrawn || state?.meta.publicationRevoked) lastHours.delete(key);
      else if (current && dayClock(at)) lastHours.set(key, current);
      const value = !withheld && !state?.publicPaused && !state?.meta.withdrawn && !state?.meta.publicationRevoked ? current || lastHours.get(key) : null;
      const asOf = Date.parse(fullVisitorAt || (boardOf()?.as_of ?? home?.at)), old = dayClock(value?.at);
      const cutoff = old && (!current || state?.warming || state?.meta.failingSince || U.offline?.() || asOf - Date.parse(value.at) > 120000) ? `<small>（${esc(old)} 的数）</small>` : '';
      const short = value?.missing >= 0 ? `<small>（待补${value.missing === 0 ? '对话' : '帮手'}工时）</small>` : '';
      const missingHours = state?.publicPaused ? '' : U.offline?.() ? '对话和帮手工时没存下来'
        : !home && (!state || loadingPhase(state)) ? U.waitWord : U.againWord;
      const runs = home?.automation?.results_today?.finished_runs;
      const links = [value ? `<a class="chat-stat-link" href="${esc(route(`/live/agents/?hours=${key}#hours`))}">干了 ${value.partial ? '至少 ' : ''}<strong>${hoursText(value.minutes)}</strong><small>小时</small>${short}${cutoff} ›</a>` : withheld ? U.visitorPrivateTag('对话和帮手工时仅本人可见', viewer) : U.waitCell(missingHours, '工时', true),
        key === 'today' && Number.isInteger(runs) && runs >= 0 && `<a class="chat-stat-link" href="${esc(route('/live/automation/?date=today'))}">自动任务另跑了 <strong>${runs}</strong><small>轮</small> ›</a>`].filter(Boolean);
      if (!host.firstChild) delete host._html;
      U.html(host, links.map(link => ` <span class="chat-stat-piece">${phraseDot}${link}</span>`).join(''), false);
    });
  }
  // 同时在干的采样不跟着整页的时间走。旧数照画，标自己的时刻。
  let lastCurrent = null, lastStats = null, statsVisitorAt;
  const lapse = ms => {
    const minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60), remainder = minutes % 60;
    return [hours && `${hours} 小时`, remainder && `${remainder} 分钟`].filter(Boolean).join(' ') || '不到 1 分钟';
  };
  function drawReading() {
    if (!lastCurrent) return;
    const { current, n } = lastCurrent, b = boardOf(), reading = $('chat-current-reading');
    const hasCurrent = Number.isFinite(current?.current), generic = current?.gap === '最近的对话记录已超过 120 秒';
    const stale = generic || Date.parse(statsVisitorAt || b?.as_of) - Date.parse(current?.at) >= 120000;
    const points = current?.series?.[0]?.points;
    const last = Array.isArray(points) ? points.findLast(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : null;
    const currentAt = dayClock(current?.at);
    const lastAt = last ? dayClock(new Date(last[0] * 1000).toISOString()) : '';
    const currentText = hasCurrent
      ? n(current.current, current, 'current', stale ? '上次采到时在干的主对话' : U.offline?.() ? '断开前在干的主对话' : '此刻在干的主对话') +
        (currentAt && (stale || !b) ? ` · ${U.nowrap(`${currentAt} 的数`)}` : '')
      : lastAt ? U.nowrap(`上次采到时同时在干（含帮手） ${last[1]} 个 · ${lastAt} 的数`) : '';
    readingMerged = !hasCurrent && !!lastAt || stale && !!currentText;
    const holes = b && Array.isArray(current?.coverage_gaps) ? current.coverage_gaps.filter(g => Number.isFinite(Date.parse(g?.from)) && Number.isFinite(Date.parse(g?.to))) : [];
    const lastHole = holes.reduce((a, g) => !a || Date.parse(g.to) > Date.parse(a.to) ? g : a, null);
    const holeMs = holes.reduce((sum, g) => sum + Math.max(0, Date.parse(g.to) - Date.parse(g.from)), 0);
    const history = holeMs ? U.nowrap(`${current.window?.label || '图上这段时间'}有 ${lapse(holeMs)}没有记录`) : '';
    const rawGap = U.fieldText(current?.gap, viewer).trim();
    const gap = rawGap && !generic && !refreshReason(rawGap) ? U.fieldHtml(current.gap, { name: '统计说明', place: 'body', kind: viewer }) : '';
    const ended = Date.parse(lastHole?.to), sampled = last ? last[0] * 1000 : NaN;
    const trailing = Date.parse(current?.window?.to) - ended;
    const ongoing = !hasCurrent && ended - sampled >= 120000 && Date.parse(lastHole?.from) >= sampled - 60000 &&
      trailing >= 0 && trailing <= 120000;
    const why = ongoing ? U.fieldHtml(lastHole.reason, { name: '统计说明', kind: viewer }) : '';
    const repair = typeof lastHole?.repair_href === 'string' && lastHole.repair_href.startsWith('/live/') ? `<a class="more more--link" href="${esc(route(lastHole.repair_href))}">已交自动修理 ›</a>` : '';
    const text = [currentText, history, gap, why !== gap && why, repair].filter(Boolean).join(' · ');
    U.html(reading, text.replace(/(^|>)([^<]+)/g, (_, start, part) =>
      start + part.replace(/(?:对话并发)?总数/g, '<span class="live-unit">$&</span>')));
    reading.hidden = !text;
    const val = chartHost.querySelector('.chart__val'), cell = val?.querySelector('b');
    if (val) val.style.display = readingMerged ? 'none' : '';
    if (b && cell) cell.textContent = cell.textContent.replace(/^截至 /, '最近一次读数 ');
  }
  function renderStats(stats, unavailable = '') {
    const holding = stats?.q === 'warming' && !!lastStats;
    if (holding) stats = lastStats;
    else if (stats && stats.q !== 'warming') lastStats = stats;
    const current = stats?.concurrent, { from, to } = current?.window ?? current ?? {}, peak = current?.peak;
    const plots = $('chat-counts').parentElement.querySelector('.chat-plots'); plots.style.display = stats ? '' : 'none';
    $('chat-end-date').textContent = [Number.isFinite(peak?.count) && `峰值 ${peak.count} 个${peak.at ? ` · ${stamp(peak.at)}` : ''}`,
      to && (current?.window?.from ? `${U.date(from)} 至 ${U.date(to)}` : U.date(to))].filter(Boolean).join(' · ');
    if (!stats || stats.q === 'warming') {
      lastCurrent = null;
      plots.style.display = 'none';
      // 电脑连不上又没存下来：和页上别的空卡一个样子，写卡名“对话统计”加一句（r83 返修第二轮）
      if (!unavailable && stats?.q !== 'warming' && U.offline?.() && !lastHours.size) { $('chat-counts').dataset.read = 'gone'; U.html($('chat-counts'), '<div class="fog"><p class="card__head fog__head"><span class="lamp" aria-hidden="true"></span><span class="head__lead fog__name">对话统计</span></p><p class="fog__say">这块没存下来，连上后补上。</p></div>'); return; }
      delete $('chat-counts').dataset.read;
      const text = unavailable || (stats?.q === 'warming' || !hoursState || loadingPhase(hoursState) && !hoursState.readFailed ? U.waitWord : U.waitMissing(hoursState.nextAt, '', hoursState.readFailed));
      if (recentState?.publicPaused) U.html($('chat-counts'), `<p class="row__sub">${esc(text)}</p>`);
      else {
        U.html($('chat-counts'), [['today', '今天'], ['week', '近 7 天']].map(([key, label]) =>
          `<div><h2>${label}</h2><p class="row__sub">${U.waitText(text, { name: '对话数量', nextAt: hoursState?.nextAt })}<span class="chat-stat-links" data-links="${key}"></span></p></div>`).join(''));
        statLinks();
      }
      return;
    }
    delete $('chat-counts').dataset.read;
    function n(v, d, key, label) {
      if (d?.q === 'warming') return `<span class="row__sub">${U.waitCell(U.waitWord, label)}</span>`;
      if (!Number.isFinite(v)) return `<span class="row__sub">${v != null ? U.fieldHtml(v, { name: label, place: 'body' }) : U.offline?.() ? esc(U.offlineCardText()) : U.waitMissingHtml(hoursState?.nextAt, d?.missing?.[key]?.text || d?.gap, hoursState?.readFailed)}</span>`;
      const text = U.collectionText('', { ...d, lower_bound: [d?.lower_bound, d?.at_least, d?.isPartial].includes(true) }, v, key);
      if (text === '至少 0') return `${label} <span class="row__sub">暂无已确认记录</span>`;
      const prefix = key === 'manual_opened' && text.startsWith('至少 ') ? '至少 ' : '';
      return `${label} ${prefix}<strong>${U.fieldHtml(text.slice(prefix.length), { name: label, place: 'body' })}</strong>${key === 'manual_opened' ? ' 个' : ''}`;
    }
    lastCurrent = { current, n };
    drawReading();
    const gapHtml = gap => U.fieldHtml(gap, { name: '统计说明', place: 'body' });
    // 型号先全写出来，比另一栏长的那栏由 fitModels 按高度收进“展开”（M460）
    const modelsOf = key => stats[key]?.models && (U.draw10?.modelRows(stats[key].models) || stats[key].models);
    const counts = [['today', '今天'], ['week', '近 7 天']].map(([key, label]) => {
      const d = stats[key];
      if (d?.q === 'warming') return `<div><h2>${label}</h2><p class="row__sub">正在准备</p></div>`;
      // 只因还有几条记录没确认开没开才不全的（下面单写了几条、暂未计入），已确认的对话数照实写，不写“至少”
      const pendingOnly = !d?.note && d?.unconfirmed_openings > 0 && !String(d?.gap ?? '').includes('只有部分主对话有记录');
      const sure = m => { if (!pendingOnly || !Array.isArray(m?.partial)) return m; const partial = m.partial.filter(k => k !== 'opened'); return partial.length ? { ...m, partial } : { ...m, q: 'ok', partial, gap: null }; };
      const models = d?.models && modelsOf(key).map(sure);
      const firstGap = models?.[0]?.gap;
      const modelGap = typeof firstGap === 'string' && models.every(m => m.gap === firstGap) ? firstGap : '';
      const modelRow = m => {
        // 别家的型号在 Antigravity 里跑的那行（例：Claude Opus 5.5）后面写“（Antigravity 里用）”，和本家那行分得清（主持 11-26 06:4x 定，照交回第 2 题 A）
        const viaAg = m.vendor === 'antigravity' && !/^Gemini/i.test(String(U.draw10?.modelName?.(m) ?? m.model ?? '')) ? '（Antigravity 里用）' : '';
        const model = (U.draw10?.modelHtml(m, { name: '型号', place: 'body', kind: viewer }) ?? U.fieldHtml(m.model, { name: '型号', place: 'body' })) + (viaAg && (m.model || m.model_text) ? viaAg : '');
        return `<p class="chat-model-row"><small>${phrases([model || '型号没记下', n(m.opened, m, 'opened', '对话'), n(m.helpers, m, 'helpers', '帮手'), m.gap && !modelGap && gapHtml(m.gap)])}</small></p>`;
      };
      const open = $('chat-counts').querySelector(`details[data-models="${key}"]`)?.open;
      const modelList = models ? models.map(modelRow).join('')
        + `<details class="chat-models-more" data-fold-anchor data-models="${key}"${open ? ' open' : ''} hidden><summary class="more live-disclosure"><span class="disclosure-closed">展开（还有 <span class="chat-models-left">0</span> 个型号）</span><span class="disclosure-open">收起</span> <span class="more__chev" aria-hidden="true">›</span></summary></details>`
        : `<p class="row__sub">${esc(U.collectionText('各型号', stats))}</p>`;
      const at = d?.window?.to, now = statsVisitorAt || boardOf()?.as_of;
      const old = (holding || U.offline?.() || Date.parse(now) - Date.parse(at) > 120000) && dayClock(at);
      const description = [d?.note, d?.gap].filter(Boolean).map(gapHtml).join('；');
      const notes = [...new Set([old && gapHtml(`${old} 的数`), description, modelGap && gapHtml(modelGap)].filter(Boolean))].map(html => `<p><small>${html}</small></p>`).join('');
      return `<div><h2>${label}</h2><p>${phrases([n(d?.opened, sure(d), 'opened', '对话'), `${n(d?.helpers, d, 'helpers', '帮手')} <small>${n(d?.manual_opened, d, 'manual_opened', '本人对话')}</small>`], 'chat-count-line').replace(/<\/span>$/, `<span class="chat-stat-links" data-links="${key}"></span></span>`)}</p>${notes}${modelList}</div>`;
    }).join('');
    U.html($('chat-counts'), counts);
    statLinks();
    fitModels();
    const historyQ = current?.history_q ?? (current?.q === 'warming' ? 'warming' : undefined);
    if (Array.isArray(current?.series) && historyQ !== 'warming') concurrent.set({ ...current, from, to, q: historyQ });
    else concurrent.wait(U.offline?.() ? '这块没存下来，连上后补上。' : historyQ === 'warming' ? '正在准备' : stats.accumulating ? U.accumulatingText(stats.accumulating) : U.collectionText('同时在干的对话', stats));
    $('chat-concurrent').style.display = '';
    const daysKnown = stats.days?.some(d => ['claude', 'gpt', 'antigravity'].some(k => Number.isFinite(d[k])));
    $('chat-days').style.display = ''; daily.set(daysKnown ? { labels: stats.days.map(d => ({ text: U.date(d.at) })), values: Object.fromEntries(['claude', 'gpt', 'antigravity'].map(k => [k, stats.days.map(d => d[k] ?? null)])) } : null);
    if (!daysKnown) daily.wait?.(U.offline?.() ? '这块没存下来，连上后补上。' : U.collectionText('每天开的对话', stats));
  }
  let viewer = 'public', activeChats = null, activeAt = null, homeChats = null, homeAt = null, recentAt = null, recentUsable = false, recentWarming = false, recentState = null, firstRecent = true;
  let listWithdrawal = '';
  const pages = new Map();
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
  function readViewer(meta) {
    const next = meta.viewer?.kind || 'public';
    if (next !== viewer) {
      helperBatches.clear();
      listWithdrawal = '';
      homeChats = activeChats = baseBoard = fullBoard = fullBoardStatus = null; recentUsable = false; pages.clear(); archivedPages.clear();
      activeIdleSeconds = null;
      pinRows = []; quotaReadings.clear(); lastStats = null; lastHours.clear();
      if (homeFullKind !== next) homeFull = null;
      lastAutomation = homeFull?.automation ?? null;
      $('chat-pins').hidden = true; U.html($('chat-pins'), '');
      document.querySelectorAll('.chat-board ul.rows').forEach(ul => ul.replaceChildren());
    }
    viewer = next;
  }
  function chatCount(d, key, observed) {
    if (Number.isFinite(d?.[key])) {
      const text = U.collectionText('', d, d[key], key);
      if (text !== '至少 0') return `${text} 个`;
    }
    return observed > 0 ? `至少 ${observed} 个` : '';
  }
  function recentEvidence() {
    const pack = recentUsable ? pages.get('') : listWithdrawal ? null : Array.isArray(activeChats?.recent) ? activeChats : homeChats;
    const list = recentUsable ? [...pages.values()].flatMap(p => p.items) : pack?.recent;
    const rows = list == null ? null : [...new Map(list.map(c => [c.id ?? c.key, c])).values()];
    const count = peopleIn(rows), key = recentUsable ? 'total' : 'recent_total';
    const at = pack?.window?.to ?? pack?.at ?? (recentUsable ? recentAt : pack === activeChats ? activeAt : homeAt);
    return { rows, count, at, total: pack?.[key], label: chatCount(pack, key, count) };
  }
  function chatReading(cutoff = '') {
    const r = window.Live.automaticResult?.((activeChats ?? homeChats)?.automatic_results?.['07'], {failure: '没更新'});
    return r ? `<span class="chat-automatic-reading">${cutoff}<small><b>对话读数更新</b>　${esc(r.inline)}</small></span>` : cutoff;
  }
  function renderHeading(d) {
    if (listWithdrawal) { missing(listWithdrawal, true); heroRead.done(false); return true; }
    const board = boardOf();
    const temporary = !board && d?.q === 'unknown' && !U.offline?.() && [404, 503].includes(recentState?.meta?.status);
    if (temporary) missing(U.againWord, true);
    else if (board) {
      const reading = (board === fullBoard ? fullBoardStatus : board === baseBoard ? activeChats : homeChats) ?? d;
      const status = { ...reading, level: reading?.header_level ?? reading?.level };
      U.html($('head'), U.status(status).lamp + U.head('AI 对话', { lamp: false }));
      boardHeading(board);
      L.tone($('hero'), status);
    } else if (d?.q === 'warming') {
      U.html($('head'), U.head('AI 对话', { lamp: false }));
      U.html($('chat-note'), '<span class="row__sub">正在准备</span>');
      L.tone($('hero'), 'none');
    } else if (d) {
      const status = { ...d, level: d.header_level ?? d.level };
      U.html($('head'), U.status(status).lamp + U.head('AI 对话', { lamp: false }));
      const current = (key, label) => {
        const rows = Array.isArray(d.active) ? d.active.filter(c => c.state === key && !isPinned(c)) : null;
        if (key === 'running' && rows && (rows.length || knownCount(d.running))) return `${rows.length} 场${label}`;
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
      const note = notes.length ? phrases(notes.map((text, i) => i === notes.length - 1 && sameTime ? text + reading(seen) : text), 'chat-head-phrases') : U.fieldHtml(d.text, { name: 'AI 对话', kind: viewer });
      U.html($('chat-note'), note + chatReading(), false);
      L.tone($('hero'), status);
    }
    if (d) heroRead.done();
    return temporary;
  }
  function render(d, at) {
    const selectedBoard = boardOf();
    if (quotaPick && quotaFor(selectedBoard, quotaPick)?.state !== 'denied') quotaPick = null;
    const list = currentList(d), temporary = renderHeading(list);
    board.el.hidden = !!listWithdrawal;
    if (listWithdrawal) { activeRead.done(false); return; }
    if (selectedBoard) { drawBoard(selectedBoard); U.land(); activeRead.done(); return; }
    if (!list) return;
    if (list.q === 'warming') U.list($('active-list'), wait('正在准备'));
    else if (!temporary || activeChats) {
      const none = list.active?.length || list.hidden ? null : list.active == null || list.q === 'unknown' ? listGap(list === activeChats ? activeListState : headerState, list) : U.offline?.() ? '断开前没有在干或等着的对话' : '没有在干或等着的对话';
      drawActive(list, listTime(list) ?? at, none);
      U.land();
    }
    activeRead.done();
  }
  // 在干的、等你的……各进自己那一栏：每栏先 5 张，其余收在“展开”里；一场都没有时在“在干”那栏写一句
  function drawActive(d, at, none) {
    const byState = new Map();
    for (const c of U.order((d.active || []).filter(c => !isPinned(c)), attention, 'chats:active')) { const key = COLUMN[c.state] ? c.state : 'unknown'; if (!byState.has(key)) byState.set(key, []); byState.get(key).push(c); }
    for (const key of Object.keys(COLUMN)) {
      const list = byState.get(key) || [], fixed = key === 'running' || key === 'waiting';
      if (!fixed && !list.length) { const old = board.get(key); if (old) old.el.hidden = true; continue; }
      const card = key === 'waiting' ? waitingCard : board.card(key, COLUMN[key]); card.el.hidden = false;
      if (!card.bound) { card.bound = true; U.fold(card.more, card.box, null, true); }
      const rows = list.map(c => chat(c, at)), count = peopleIn(list);
      const cut = U.shouldFold(rows.length - 5) ? 5 : rows.length;
      const main = rows.slice(0, cut), rest = rows.slice(cut), restCount = rest.reduce((n, r, i) => n + (list[i + cut]?.private_count || 1), 0);
      const countText = key === 'running' && Array.isArray(d.active) && (rows.length || knownCount(d.running)) ? `${rows.length} 场`
        : fixed && Number.isFinite(d[key]) && d[key] < count ? `已列出 ${count} 场` : fixed ? chatCount(d, key, count) : `${count} 个`;
      const emptyWaiting = key === 'waiting' && countText === '0 个', publicWaiting = key === 'waiting' && viewer === 'public';
      const label = publicWaiting ? '等本人' : COLUMN[key].name;
      const titleCount = emptyWaiting ? '0 个' : countText;
      card.el.classList.toggle('lb-card--quiet', emptyWaiting);
      U.html(card.title, `<b>${label}</b><span class="lb-card__count">${esc(titleCount)}</span>`, false);
      U.html(card.sub, esc([publicWaiting ? '要本人回答或选一下才能接着做' : COLUMN[key].about, emptyWaiting && idleWords()].filter(Boolean).join(' · ')));
      const pinnedOnly = key === 'running' && d.active?.some(c => c.state === 'running' && isPinned(c)) && !rows.length;
      const empty = pinnedOnly ? '这些对话已列在置顶区'
        : countText === '0 个' || countText === '0 场' && d.running === 0 ? `${U.offline?.() ? '断开前' : ''}没有${label}的对话`
          : countText ? '暂时只读到数量' : key === 'running' && none ? none : listGap(d === activeChats ? activeListState : headerState, d);
      // “等你”没对话时收成顶上一条，那句话写在栏头一行里，“在干”在下面占满整行（M1657，CHATSWAIT1203 选 A；样式在 index.html）
      const idle = emptyWaiting && [];
      U.list(card.main, idle || (main.length ? main : wait(empty)));
      U.list(card.rest, rest); card.more.hidden = !rest.length; U.html(card.more, `<span class="lb-more__open">展开（还有 ${restCount} 个）</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
    }
    board.el.querySelectorAll(':scope > .lb-card').forEach(el => { el.style.minHeight = ''; });
    board.layout(true);
    even();
    recentBoard.layout(true);
    fitThoughts();
    fitRecent();
  }
  // —— M915：四栏（在干｜等你，下面整行“停下了，没归档”“做完了 · 已归档”），数据是同一次读到的 board ——
  // 后台：GET chats 的 board = { as_of, columns: { working, waiting, stopped, archived: { items, total, next } }, quota_exhausted, helpers_working, quotas, automation, source_gaps }；
  // 归档首批、总数和续读用同一个近 7 天窗口。续读回 { items, total, next, as_of }。
  let baseBoard = null, fullBoard = null, fullBoardStatus = null, quotaPick = null, stoppedCard = null;
  const archivedPages = new Map();
  function readBoard(d) {
    const b = d?.board;
    if (!b?.columns || typeof b.columns !== 'object') return null;
    if (!Array.isArray(b.quotas)) return b;
    const rows = [...b.columns.working?.items || [], ...b.pinned || []];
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
    if (!baseBoard) return fullBoard || readBoard(homeChats);
    // 页眉和完整首页可能先后送数。只有明细覆盖相同的首页包才替换专用清单。
    const hasRows = fullBoard && Object.keys(baseBoard.columns).every(key =>
      !Array.isArray(baseBoard.columns[key]?.items) || Array.isArray(fullBoard.columns[key]?.items));
    return newerReading(baseBoard, hasRows ? fullBoard : null, board => board.as_of);
  }
  function boardRowState(c) {
    const kind = statusKind(c);
    const q = ['quota_exhausted', 'quota_overdue'].includes(kind) && quotaFor(boardOf(), c.software);
    if (q?.state === 'no_denial') return '上次因额度停下';
    return rowState(kind === 'quota_exhausted' && q?.state === 'denied' && q.window && q.window === c.quota_window
      ? { ...c, quota_reset_at: q.reset_conflict ? null : q.reset_at ?? c.quota_reset_at } : c, viewer);
  }
  const BOARD = {
    working: { name: '在干', about: '按进入这一类的时刻，新的在上' },
    waiting: { name: '等你', about: '要你回答或选一下才能接着做' },
    stopped: { name: '停下了，没归档', get about() { return `没归档就不算做完：接着做，或者归档。“进展待确认”：${unknownRule()}`; } },
    archived: { name: archivedName, about: '' },
  };
  const colName = key => key === 'waiting' && viewer === 'public' ? '等本人' : BOARD[key].name;
  const idleWords = () => `${U.offline?.() ? '断开前' : '现在'}没有对话在等${viewer === 'public' ? '本人' : '你'}回复`;
  // 额度条点了哪一家：在干、等你两栏只看被它卡住的（额度用完、过了预计恢复点，或后台标了 quota_affected 的）
  const stuckBy = (c, soft) => String(c.software || /^(claude|codex|antigravity):/i.exec(c.id)?.[1] || '').toLowerCase() === soft &&
    (['quota_exhausted', 'quota_overdue'].includes(statusKind(c)) || !!c.quota_affected);
  const quotaFor = (b, software) => b?.quotas?.find?.(q => q?.software === software);
  const isCurrentQuota = (c, b) => quotaFor(b, c.software)?.state !== 'no_denial';
  function columnRows(col, added = []) {
    const rows = [...(Array.isArray(col?.items) ? col.items : []), ...added];
    return bySortAt(rows.filter((c, i) => rows.findIndex(x => (x.id ?? x.key) === (c.id ?? c.key)) === i));
  }
  const matchingRows = (rows, key) => quotaPick && (key === 'working' || key === 'waiting') ? rows.filter(c => stuckBy(c, quotaPick)) : rows;
  const unpinnedRows = rows => rows.filter(c => !isPinned(c));
  const listedWorking = (col, rows) => rows.length || (Array.isArray(col?.items) && totalOf(col) != null ? 0 : null);
  function boardHeading(b) {
    const cols = b.columns || {}, work = unpinnedRows(matchingRows(columnRows(cols.working), 'working'));
    const num = key => {
      if (key === 'working') return listedWorking(cols.working, work) ?? U.waitWord;
      const n = totalOf(cols[key]), listed = listedOf(cols[key]);
      return (n ?? U.waitWord) + (listed > (n ?? 0) ? `（清单列出 ${listed} 场）` : '');
    };
    const blocked = work.filter(c => statusKind(c) === 'quota_exhausted' && isCurrentQuota(c, b)).length;
    const quota = blocked ? `（其中额度用完 ${blocked}）` : '';
    const waitingN = totalOf(cols.waiting), waiting = `${colName('waiting')} ${num('waiting')}`;
    const time = window.Live.automaticTime(b.as_of), asOf = time ? `截至 ${time}` : '';
    const pieces = [esc(`在干 ${num('working')}${quota}`), waitingN > 0 ? `<b class="chat-head-wait">${esc(waiting)}</b>` : esc(waiting),
      esc(`停下没归档 ${num('stopped')}`), esc(`近 ${ARCHIVED_DAYS} 天做完 ${num('archived')}`)].filter(Boolean).map(x => `<span class="chat-head-piece">${x}</span>`);
    const reading = chatReading(asOf ? `<span class="chat-head-piece">${esc(asOf)}</span>` : '');
    U.html($('chat-note'), phrases(pieces, 'chat-head-phrases') + (reading ? `<br>${reading}` : ''), false);
    heroRead.done();
  }
  // 三家额度条：每格写“没有额度用完的记录”或“额度用完 · 5 小时额度 · 预计 19:00 恢复 · 卡住 3 场对话、1 个自动任务 ›”，读不到写“没读到”和原因。
  // 不写“正常”，不写剩多少（设计第 4 节第 2 条）。
  const SOFT = [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']];
  let pinRows = [], pinsOffline;
  const quotaReadings = new Map();
  const isPinned = c => pinRows.some(p => p.id === c.id);
  // 置顶照后台给的画：每家有哪几场看 pinned（空的也照画），那一家几点查实的看 pin_readings；旧回包没有它就看 pin_sources。（M1978）
  function drawPins(b, data, pending = false) {
    const host = $('chat-pins'), pins = columnRows({ items: b?.pinned }).filter(c => c.pinned === true && c.id);
    const gaps = b?.source_gaps || [];
    const refreshing = pending || !data?.refresh_error && (refreshReason(data?.gap) || gaps.some(g => refreshReason(g.reason)));
    const retry = U.againWord;
    const groups = SOFT.map(([id, name]) => {
      const known = b?.pin_sources?.[id] === true;
      const reading = b?.pin_readings?.[id] ?? { at: known ? b.as_of : null, q: known ? 'ok' : 'unknown' };
      const complete = Array.isArray(b?.pinned) && reading.q === 'ok' && !U.offline?.();
      const delayed = refreshing && !gaps.some(g => (g.source === name || g.source === '对话采集') && !refreshReason(g.reason));
      const group = pins.filter(c => c.software === id), stamp = dayClock(reading.at);
      const note = complete ? (group.length ? '' : '现在没有置顶的对话')
        : stamp ? `${stamp} ${group.length ? '读到的名单' : '读到时没有置顶的对话'}` : delayed ? U.waitWord : retry;
      return { id, name, complete, group, note, stamp };
    });
    pinRows = groups.flatMap(g => g.group);
    const short = { quota_exhausted: '额度用完', waiting_owner: viewer === 'public' ? '等本人' : '等你', archived: '做完' };
    const rows = ({ id, name, group, note }) => {
      const cards = group.map(c => {
        const word = boardRowState(c), label = isCurrentQuota(c, boardOf()) && short[statusKind(c)] || word;
        const keep = html => `<span class="live-parts__keep">${html}</span>`;
        const [model, ...effort] = who(c, 'body', true).split(' · ');
        const detail = [model && keep(model), ...effort, label !== word && esc(word),
          dayClock(c.sort_at) && keep(esc(`${dayClock(c.sort_at)} ${ownerWords(sortVerb(c), viewer)}`))];
        return `<li>${statusPill(c, label)}<div>${chatTitle(c).title}${statusReason(c, detail)}</div></li>`;
      });
      return `<div data-pin-source="${id}"><h3>${name}</h3>${cards.length ? `<ul>${cards.join('')}</ul>` : ''}${note ? `<p>${U.waitCell(note, '置顶名单')}</p>` : ''}</div>`;
    };
    const allRead = groups.every(g => g.complete);
    const full = pinRows.length || !allRead && groups.some(g => g.complete || g.stamp);
    const whoPinned = viewer === 'public' ? '本人' : '你';
    const note = pinRows.length ? '下面各栏不再重复列这几场'
      : allRead ? `现在没有置顶的对话。${whoPinned}在 Claude、Codex 或 Antigravity 置顶一场，就会出现在这里。`
        : full ? '' : groups.every(g => g.note === U.waitWord) ? U.waitWord : retry;
    U.html(host, `<header><h2>置顶</h2>${pinRows.length ? `<small>${pinRows.length} 场</small>` : ''}${note ? `<p>${U.waitCell(note, '置顶')}</p>` : ''}</header>${full ? `<div class="chat-pins__grid">${groups.map(rows).join('')}</div>` : ''}`, false);
    host.hidden = false;
  }
  function drawQuota(b) {
    let host = $('chat-quota');
    const quotas = Array.isArray(b.quotas) ? Object.fromEntries(b.quotas.filter(q => q && typeof q.software === 'string').map(q => [q.software, q])) : null;
    if (!quotas) { if (host) host.hidden = true; return; }
    if (!host) { host = Object.assign(document.createElement('section'), { id: 'chat-quota', className: 'chat-quota' }); host.setAttribute('aria-label', '三家额度'); $('chat-pins').after(host); }
    host.hidden = false;
    const quotaText = parts => phrases(parts, 'chat-quota__text');
    const calm = [];
    const cells = SOFT.map(([id, name]) => {
      const reading = quotas[id] || {}, why = U.fieldText(reading.reason, viewer).trim();
      const reasons = why.split('。').map(s => s.trim()).filter(Boolean), actual = reasons.filter(word => !refreshReason(word));
      const pending = reading.state === 'unknown' && reasons.length > 0 && !actual.length;
      const previous = reading.state === 'no_denial' || reading.state === 'denied' ? null : quotaReadings.get(id);
      const q = previous?.q ?? reading, cutoff = previous && dayClock(previous.at);
      const old = cutoff ? `${cutoff} 的状态` : '';
      if (reading.state === 'denied' || reading.state === 'no_denial') quotaReadings.set(id, { q: reading, at: b.as_of });
      if (q.state === 'no_denial' && !old) { calm.push(name); return ''; }
      if (q.state === 'no_denial') return `<div class="chat-quota__cell" data-state="ok"><span class="chat-quota__dot"></span><b>${name}</b>${quotaText(['没有额度用完的记录', old].filter(Boolean))}</div>`;
      if (q.state !== 'denied') {
        const words = actual.length && !pending ? actual.map(esc) : [U.waitCell(pending ? U.waitWord : U.againWord, name)];
        return `<div class="chat-quota__cell" data-state="unknown"><span class="chat-quota__dot"></span><b>${name}</b>${quotaText(words)}</div>`;
      }
      const stuck = [Number.isInteger(q.chat_count) && q.chat_count > 0 && `${q.chat_count} 场对话`, Number.isInteger(q.automation_count) && q.automation_count > 0 && `${q.automation_count} 个自动任务`].filter(Boolean);
      const words = ['额度用完', quotaWindow(q.window), quotaRecovery(q.reset_at), stuck.length && `卡住 ${stuck.join('、')}`, old].filter(Boolean);
      const body = `<span class="chat-quota__dot"></span><b>${name}</b>${quotaText([`<em>${words[0]}</em>`, ...words.slice(1).map(esc)])}`;
      return !previous && stuck.length ? `<button type="button" class="chat-quota__cell" data-state="denied" data-soft="${id}" aria-pressed="${quotaPick === id}">${body} <span class="more__chev" aria-hidden="true">›</span></button>`
        : `<div class="chat-quota__cell" data-state="denied">${body}</div>`;
    }).filter(Boolean);
    // 没事的几家（这一轮读到没有额度用完的记录）不各占一格，收成一行小字，占这一排剩下的位置；额度用完、读不到或只剩上次状态的照原样单独一格（M1720）
    if (calm.length) {
      const names = calm.map(name => `<span class="chat-quota__calm-name"><span class="chat-quota__dot"></span><b>${name}</b></span>`).join('');
      cells.push(`<p class="chat-quota__calm" style="--span:${SOFT.length - cells.length}">${quotaText([`<span class="chat-quota__calm-names">${names}</span>`, '没有额度用完的记录'])}</p>`);
    }
    host.dataset.calm = cells.length === 1 && calm.length ? 'all' : '';
    U.html(host, cells.join(''), false);
  }
  document.addEventListener('click', e => {
    const cell = e.target.closest('.chat-quota__cell[data-soft]'), clear = e.target.closest('[data-quota-all]');
    if (!cell && !clear) return;
    quotaPick = clear || quotaPick === cell.dataset.soft ? null : cell.dataset.soft;
    const b = boardOf(); if (b) U.anchor(() => { boardHeading(b); drawBoard(b); });
    if (quotaPick) $('active').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  function stoppedColumn() {
    if (stoppedCard) return stoppedCard;
    stoppedCard = recentBoard.card('stopped', { icon: 'moon', tint: 'blue', art: 'queued', ids: { el: 'stopped' } });
    recentBoard.el.prepend(stoppedCard.el);
    stoppedCard.bound = true; U.fold(stoppedCard.more, stoppedCard.box, null, true);
    return stoppedCard;
  }
  // 已经往下读过的归档几批，名单更新（as_of 变了）后照旧留着接在后面，不退回第一批；同一场以新读到的为准，
  // 已经挪到别的栏、或已经出了归档窗口的，从留着的几批里去掉
  function laterArchived(b) {
    const elsewhere = new Set(['working', 'waiting', 'stopped'].flatMap(k => Array.isArray(b.columns?.[k]?.items) ? b.columns[k].items.map(c => c.id ?? c.key) : []));
    const from = Date.parse(b.as_of) - ARCHIVED_DAYS * 24 * 3600000;
    return [...archivedPages.values()].flatMap(p => p.items).filter(c => !elsewhere.has(c.id ?? c.key) && !(Date.parse(c.sort_at) < from));
  }
  function fillColumn(card, key, col, b) {
    const all = columnRows(col, key === 'archived' ? laterArchived(b) : []);
    const matched = matchingRows(all, key), picked = unpinnedRows(matched);
    const total = totalOf(col), listed = peopleIn(all), moved = peopleIn(matched.filter(isPinned)), completed = key === 'stopped' || key === 'archived';
    const next = key === 'archived' ? nextArchived(col) : null;
    const countsOnly = completed && total > 0 && !all.length && next == null;
    const headingCount = key === 'working' ? listedWorking(col, picked) : total;
    const rows = picked.map(c => chat(c, b.as_of, completed, key));
    const name = colName(key), extra = [];
    if (key === 'working' && Number.isInteger(b.helpers_working) && b.helpers_working > 0) extra.push(`另有帮手 ${b.helpers_working} 个在做`);
    if (total != null && total > listed) extra.push(`共 ${total} 场，这次取到 ${listed} 场`);
    if (moved && key !== 'working') extra.push(`其中 ${moved} 场见置顶`);
    if (listed > (total ?? 0)) extra.push(`清单列出 ${listed} 场${total == null ? `，总数：${U.offline?.() ? U.offlineCardText() : U.waitMissing(recentState?.nextAt, col?.gap, recentState?.readFailed)}` : `，汇总是 ${total} 场`}`);
    const about = key === 'waiting' && viewer === 'public' ? '要本人回答或选一下才能接着做' : BOARD[key].about;
    U.html(card.title, `<b>${esc(name)}</b><span class="lb-card__count chat-col-count${headingCount == null ? ' is-none' : ''}">${headingCount == null ? U.offline?.() ? esc(U.offlineCardText()) : U.waitMissingHtml(recentState?.nextAt, col?.gap, recentState?.readFailed) : esc(String(headingCount))}</span>`, false);
    const keepTogether = key === 'stopped' ? /其中 \d+ 场见置顶|\d+ 场|没归档|记录/g : /其中 \d+ 场见置顶|\d+ 场|没归档/g;
    const emptyWaiting = key === 'waiting' && total === 0 && !listed && !quotaPick;
    if (emptyWaiting) extra.push(idleWords());
    U.html(card.sub, countsOnly ? '暂时只读到数量' : esc([about, ...extra].filter(Boolean).join(' · ')).replace(keepTogether, '<span class="live-unit">$&</span>'));
    card.el.classList.toggle('lb-card--quiet', emptyWaiting || countsOnly);
    const pickNote = quotaPick && (key === 'working' || key === 'waiting') ? [{ key: 'quota-pick', cls: 'row row--flat row--empty chat-pick', html: `<span></span><p class="row__sub">只看被 ${esc(SOFT.find(([id]) => id === quotaPick)?.[1] || '')} 额度卡住的 · <button type="button" class="more" data-quota-all>看全部 ›</button></p>` }] : [];
    const noRows = !Array.isArray(col?.items) && total > 0;
    const none = matched.length > picked.length && !picked.length ? '这些对话已列在置顶区' : noRows ? '暂时只读到数量' : total === 0 ? (key === 'working' ? '现在没有在干的对话' : key === 'stopped' ? '没有停下没归档的对话' : key === 'archived' ? `近 ${ARCHIVED_DAYS} 天没有归档的对话` : '')
      : total == null ? (b.source_gaps?.length ? [...new Set(b.source_gaps.map(g => [g.source, g.reason].filter(Boolean).join(' · ')))].join('；') : U.againWord) : quotaPick ? '这一栏没有被它卡住的对话' : '暂时只读到数量';
    const idle = (emptyWaiting || countsOnly) && [];   // 栏头已经说明，下面不再放空列表。
    const cut = U.shouldFold(rows.length - 5) ? 5 : rows.length;
    const main = rows.slice(0, cut), rest = rows.slice(cut), restCount = picked.slice(cut).reduce((n, c) => n + (c.private_count || 1), 0);
    U.list(card.main, idle || [...pickNote, ...(main.length ? main : none ? wait(none) : [])]);
    U.list(card.rest, rest);
    card.more.hidden = !rest.length && next == null;
    U.html(card.more, `<span class="lb-more__open">展开${restCount ? `（还有 ${restCount} 个）` : ''}</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
    if (card.next) { card.next.hidden = next == null; if (key === 'archived') U.html(card.next, '继续读 ›'); }
  }
  function nextArchived(col) {
    const cursor = [...archivedPages.values()].at(-1)?.next ?? col?.next;
    return cursor == null || archivedPages.has(cursor) ? null : cursor;
  }
  function drawBoard(b) {
    document.body.classList.add('chats-board');
    drawQuota(b);
    const cols = b.columns || {};
    for (const key of Object.keys(COLUMN)) if (key !== 'running' && key !== 'waiting') { const old = board.get(key); if (old) old.el.hidden = true; }   // 按状态临时冒出来的小卡取消（设计第 4 节第 3 条）
    runningCard.el.hidden = waitingCard.el.hidden = false;
    for (const card of [runningCard, waitingCard]) if (!card.bound) { card.bound = true; U.fold(card.more, card.box, null, true); }
    fillColumn(runningCard, 'working', cols.working, b);
    fillColumn(waitingCard, 'waiting', cols.waiting, b);
    const stopped = stoppedColumn(); stopped.el.hidden = false;
    fillColumn(stopped, 'stopped', cols.stopped, b);
    fillColumn(doneCard, 'archived', cols.archived, b);
    $('recent-note').textContent = '';
    drawBackground(lastAutomation);
    drawReading();
    board.el.querySelectorAll(':scope > .lb-card').forEach(el => { el.style.minHeight = ''; });
    board.layout(true); even(); recentBoard.layout(true); fitThoughts();
  }
  async function readArchived() {
    const b = boardOf(), kind = viewer, button = $('recent-next'), cursor = b && nextArchived(b.columns?.archived);
    if (cursor == null) return;
    U.waitBusy(button, true);
    try {
      const r = await window.Live.get('chats', { window: `${ARCHIVED_DAYS}d`, state: 'archived', cursor });
      if (viewer !== kind || !boardOf() || r.meta?.viewer?.kind && r.meta.viewer.kind !== kind) return;
      // 读的时候名单更新了也照样接上（按编号去重），不让人再点一次（M915：读到第二页不能被更新冲掉）
      if (r.meta?.status === 400 && r.meta?.error === 'live_invalid_cursor') {
        const fresh = await window.Live.refreshPath('chats', true);
        if (viewer !== kind || !boardOf()) return;
        if (fresh.ok) { archivedPages.clear(); U.anchor(() => drawBoard(boardOf())); return; }
      } else if (Array.isArray(r.data?.items) && !r.readFailed) {
        archivedPages.set(cursor, r.data);
        U.anchor(() => drawBoard(boardOf()));
        return;
      }
      U.waitBusy(button, false, '');
      U.html(button, r.warming ? '继续读 ›' : U.fieldHtml(r.text || U.collectionText(), { name: '继续读', place: 'button', kind: viewer }), false);
    } finally { button.disabled = false; if (U.isBusy(button)) U.waitBusy(button, false, '继续读 ›'); }
  }
  // 第一排两栏底边拉齐：矮的那栏最后一张卡拉长到和另一栏一样高；卡变高变矮（展开、来了新对话、换窗口宽）时重新拉（M534）
  const evenWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => even()) : null, evenSeen = new WeakSet();
  function even() {
    const cards = [...board.el.children].filter(el => el.matches('.lb-card') && !el.hidden && !el.classList.contains('is-away'));
    // 四栏模式下“在干｜等你”并排时，两个栏头拉到一样高，两栏第一行对话从同一高度开始（在干栏头的说明比等你长）
    const heads = boardOf() ? [runningCard, waitingCard].map(card => card.el.querySelector(':scope > .lb-card__head')).filter(Boolean) : [];
    heads.forEach(head => { head.style.minHeight = ''; });
    if (heads.length === 2 && Math.abs(heads[0].getBoundingClientRect().top - heads[1].getBoundingClientRect().top) < 2) {
      const tall = Math.max(...heads.map(head => head.getBoundingClientRect().height));
      heads.forEach(head => { const css = getComputedStyle(head), extra = css.boxSizing === 'border-box' ? 0 : head.getBoundingClientRect().height - parseFloat(css.height); if (head.getBoundingClientRect().height < tall) head.style.minHeight = `${tall - extra}px`; });
    }
    cards.forEach(el => { el.style.minHeight = ''; if (!evenSeen.has(el)) { evenSeen.add(el); evenWatch?.observe(el); } });
    if (waitingCard.el.classList.contains('lb-card--quiet')) return;   // 等你 0 时上下叠着，不拉齐（M1657）
    const height = [0, 0], last = [];
    for (const el of cards) { const k = Math.min(1, Math.max(0, (parseInt(el.style.gridColumn, 10) || 1) - 1)); height[k] += el.getBoundingClientRect().height + 22; last[k] = el; }
    const low = height[0] < height[1] ? 0 : 1, gap = Math.abs(height[0] - height[1]);
    if (last[0] && last[1] && gap >= 1) last[low].style.minHeight = `${last[low].getBoundingClientRect().height + gap}px`;
  }
  // 回看包含已结束和没读到结局的对话。每组先露一整排，多的进“展开”；换了窗口宽重新算（M534）
  let recentRows = new Map(), recentCols = 3;
  function fitRecent() {
    if (boardOf()) return;
    const list = $('recent-list'), more = $('recent-more'), open = $('recent-box').classList.contains('is-open');
    const rows = [...list.children].filter(li => recentRows.has(li.dataset.key));
    if (list.offsetWidth) recentCols = Math.max(1, getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length);
    const hasFold = U.shouldFold(rows.length - recentCols);
    rows.forEach(li => li.classList.toggle('chat-ended-extra', hasFold && recentRows.get(li.dataset.key).i >= recentCols));
    const left = rows.filter(li => li.classList.contains('chat-ended-extra')).reduce((sum, li) => sum + recentRows.get(li.dataset.key).count, 0);
    more.hidden = !left && !open;
    U.html(more, `<span class="lb-more__open">展开（还有 ${left} 个）</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
  }
  $('recent-more').addEventListener('click', () => requestAnimationFrame(fitRecent));
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitRecent()).observe($('recent-list'));
  function renderRecent() {
    const recentBoardData = boardOf();
    const legacy = !recentBoardData && recentEvidence().rows != null;
    U.html($('recent-link'), legacy ? '近 72 小时回看 ›' : `近 ${ARCHIVED_DAYS} 天做完的 ›`);
    if (recentBoardData) { $('recent').hidden = false; recentRead.done(); return; }
    const title = legacy ? legacyRecentTitle : `<b>${archivedName}</b>`;
    U.html($('recent-title'), title, false);
    if (doneCard.el.classList.contains('lb-card--quiet')) {
      doneCard.el.classList.remove('lb-card--quiet');
      U.html(doneCard.sub, '');
    }
    const message = !recentUsable && withdrawal(recentState, legacy ? '72 小时记录' : '归档名单');
    if (message) {
      $('recent').hidden = false;
      U.html($('recent-note'), '');
      U.list($('recent-list'), wait(message), { animate: false }); U.list($('recent-rest'), [], { animate: false });
      $('recent-more').hidden = $('recent-next').hidden = true; recentRead.set(recentState);
      return;
    }
    $('recent').hidden = !!U.offline?.() && !recentUsable && homeChats?.recent == null;
    if (!recentUsable && !homeChats?.recent?.length && !U.offline?.() && !loadingPhase(recentState) && [404, 503].includes(recentState?.meta?.status)) { U.list($('recent-list'), wait((legacy ? '近 72 小时的回看' : '归档名单') + U.againWord)); U.list($('recent-rest'), []); $('recent-more').hidden = $('recent-next').hidden = true; recentRead.done(); return; }
    if (!recentUsable && !homeChats?.recent?.length && (recentWarming || !recentState || loadingPhase(recentState))) {
      U.list($('recent-list'), wait(U.waitWord)); return;
    }
    const { rows, at, total, count, label } = recentEvidence();
    const sections = [['done', '做完的', ['done']], ['interrupted', '没做完就停了', ['stopped', 'failed']],
      ['ended_unknown', '尚无结束记录', ['ended_unknown']]].map(([key, name, states]) => ({
      key, name, rows: (rows || []).filter(c => states.includes(c.state))
        .map(c => ({ ...chat(c, at, true), count: c.private_count || 1 })),
    }));
    const [done, stopped, unknown] = sections.map(group => group.rows.reduce((n, row) => n + row.count, 0));
    const ended = done + stopped;
    const full = count === total && ended + unknown === total && !label.startsWith('至少');
    const endedLabel = full || ended ? `已结束 ${full ? '' : '至少 '}${ended} 个` : label;
    // 每组先摆一整排，多的留在本组后面、点“展开”才露出来：组名只出一次，展开后仍按组、组里按时间排。
    const main = sections.flatMap(({ key, name, rows }) => rows.length ? [{ key: `ended:${key}`, cls: 'chat-ended-label',
      html: `<h3>${name}${key === 'ended_unknown' ? ` ${full ? '' : '至少 '}${unknown} 个` : ''}</h3>` },
      ...rows.map((row, i) => ({ ...row, i, cls: i < recentCols ? row.cls : `${row.cls} chat-ended-extra` }))] : []);
    recentRows = new Map(main.filter(row => row.count).map(row => [row.key, { count: row.count, i: row.i }]));
    U.html($('recent-title'), title + (endedLabel ? `<span class="lb-card__count">${esc(endedLabel)}</span>` : ''), false);
    U.list($('recent-list'), main.length ? main : wait(label === '0 个' ? '72 小时内没有可回看的对话'
      : label ? '暂时只读到数量' : recentState?.warming ? U.waitWord : listGap(recentState, recentState?.data)));
    U.list($('recent-rest'), []);
    U.html($('recent-note'), esc([label && readAt(at), total != null && total > count ? `已列出 ${count} 个` : ''].filter(Boolean).join(' · ')) + (pages.get('')?.hidden ? ` ${U.hiddenMore?.(pages.get('').hidden, '场', pages.get('').hidden_what || '对话') || ''}` : ''));
    $('recent-next').hidden = nextRecentCursor() == null; U.html($('recent-next'), '继续读 ›');
    if (recentUsable) recentRead.done();
    recentBoard.layout(true);
    fitThoughts();
    fitRecent();
    U.land();
  }
  function missing(text, temporary = false) { U.html($('head'), U.head('AI 对话', { lamp: false })); U.html($('chat-note'), U.fieldHtml(text, { name: 'AI 对话', place: 'body', kind: viewer })); if (temporary) { $('head').querySelector('.lamp')?.setAttribute('data-tone', 'off'); L.tone($('hero'), 'off', 'off'); } if (!activeChats) U.list($('active-list'), U.offline?.() ? [] : wait(text)); }
  renderStats(null, U.waitWord); missing(U.waitWord); U.list($('recent-list'), wait(U.waitWord));
  let first = true, activityMinute = null, homeOffline = false;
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
  let headerState = null, activeListState = null;
  const setBar = (s = headerState) => {
    if (!s) return;
    headerState = s;
    bar?.set(s);
  };
  window.LiveHeader.watch(null, { phase(s) { if (!listWithdrawal && !homeChats && !activeChats) { heroRead.set(s); activeRead.set(s); } }, data(d, meta) {
    readViewer(meta); const draw = () => {
      homeChats = d?.chats || null; headerVisitorAt = meta.visitorAt; homeSources = { data: homeChats, viewer }; drawSources(); homeAt = meta.at;
      if (!homeChats && !activeChats && !boardOf() && d?.q !== 'warming' && d != null) { missing(listGap(activeListState || meta, activeListState?.data || d)); heroRead.done(false); activeRead.done(false); }
      render(homeChats, meta.at); renderRecent();
    };
    if (first) draw(); else U.anchor(draw); if (d?.chats) first = false; L.lightUp([$('hero'), $('active'), $('recent'), $('notices')]);
  }, link(s) {
    const minute = Math.floor(Date.parse(s.now) / 60000), offlineChanged = homeOffline !== !!s.offline; homeOffline = !!s.offline;
    if (homeChats && (offlineChanged || !s.offline && minute !== activityMinute)) { activityMinute = minute; U.anchor(() => render(homeChats, s.now)); }
    setBar(s); L.offline(s.offline);
    if (!listWithdrawal && !s.data && !activeChats && !boardOf()) missing(loadingPhase(s) ? U.waitWord : s.offline ? U.collectionText() : s.text || U.collectionText());
    sourceNote($('hero').querySelector('.card__body'), s);
  } });
  window.Live.watch('home', null, { data(d, meta) {
    homeFull = d; homeFullKind = meta.viewer?.kind; fullVisitorAt = meta.visitorAt;
    if (homeFullKind !== viewer) return;
    drawBackground(d?.automation); statLinks(); fitModels();
    const before = boardOf();
    fullBoardStatus = d?.chats ?? null;
    fullBoard = readBoard(fullBoardStatus);

    if (boardOf() !== before) {
      setBar();
      U.anchor(() => { render(homeChats, meta.at); renderRecent(); });
    }
  }, link(s) {
    hoursState = s;
    if (s.publicPaused || s.meta?.withdrawn || s.meta?.publicationRevoked) { homeFull = null; lastHours.clear(); }
    if (s.meta?.viewer?.kind === viewer) statLinks();
  } });
  window.Live.watch('chats', null, { phase(s) { if (!listWithdrawal && !boardOf() && !activeChats && !homeChats?.active) activeRead.set(s); }, data(d, meta) {
    activeListState = meta;
    readViewer(meta);
    if (d && d.q !== 'warming') activeIdleSeconds = idleSeconds(d);
    if (d) listWithdrawal = '';
    activeChats = Array.isArray(d?.active) ? d : null; activeAt = d?.at ?? meta.at;
    const nextBoard = readBoard(d);
    if (!nextBoard) archivedPages.clear();   // 名单更新（as_of 变了）时已读的后续几批照旧留着，见 laterArchived
    baseBoard = nextBoard;
    baseVisitorAt = meta.visitorAt;
    if (d && d.q !== 'warming') drawPins(baseBoard, d);
    setBar();
    if (homeChats || activeChats || baseBoard) U.anchor(() => { render(homeChats, activeAt); if (!recentUsable) renderRecent(); });
    L.lightUp([$('active')]);
  }, link(s) {
    activeListState = s;
    const message = withdrawal(s, '对话列表');
    if (message && !listWithdrawal) {
      listWithdrawal = message;
      activeChats = baseBoard = null; archivedPages.clear();
      activeIdleSeconds = null;
      pinRows = []; quotaReadings.clear(); lastStats = null;
      U.html($('chat-pins'), ''); $('chat-pins').hidden = true;
      if ($('chat-quota')) { U.html($('chat-quota'), ''); $('chat-quota').hidden = true; }
      for (const host of [board.el, stoppedCard?.el, doneCard.el].filter(Boolean)) {
        host.querySelectorAll('ul.rows').forEach(ul => U.list(ul, [], { animate: false }));
        // 栏头和件数由同一次 U.html 管；清栏也更新标题的整段内容。
        host.querySelectorAll('.lb-card__sub, .lb-card__title').forEach(el => U.html(el, '', false));
      }
      if (stoppedCard) stoppedCard.el.hidden = true;
      document.body.classList.remove('chats-board');
      U.html($('recent-note'), '');
      render(homeChats, homeAt); renderRecent();
    }
    if (listWithdrawal) { heroRead.set(s); activeRead.set(s); return; }
    if (s.data && !s.warming && !homeChats && !activeChats && !boardOf()) { missing(listGap(s, s.data)); heroRead.done(false); activeRead.done(false); }
    if (!s.data && (s.offline || s.meta?.status >= 400 || ['none', 'gone'].includes(s.phase))) drawPins(null, null, loadingPhase(s));
    else if (!$('chat-pins').hidden && s.offline !== pinsOffline) drawPins(baseBoard, s.data, loadingPhase(s));
    pinsOffline = s.offline;
    sourceNote($('active'), s);
  } });
  const redrawRecent = () => {
    const draw = () => { renderRecent(); renderHeading(currentList(homeChats)); };
    if (firstRecent) draw(); else U.anchor(draw);
  };
  window.Live.watch('chats', { window: '72h' }, { phase(s) { if (!boardOf() && !recentUsable && !withdrawal(s)) recentRead.set(s); }, data(d, meta) {
    readViewer(meta);
    const before = idleLimitSeconds();
    recentSources = { data: d, viewer }; statsVisitorAt = meta.visitorAt; drawSources(); recentWarming = d?.q === 'warming';
    if (idleLimitSeconds() !== before && (homeChats || activeChats || boardOf())) U.anchor(() => render(homeChats, activeAt ?? homeAt));
    if (recentWarming) renderStats({ q: 'warming' }); else if (d) renderStats(d.stats);
    if (!recentWarming || !recentUsable) {
      recentUsable = Array.isArray(d?.items);
      if (recentUsable) { if (meta.at !== recentAt) pages.clear(); pages.set('', d); recentAt = meta.at; } else pages.clear();
    }
    redrawRecent(); if (recentUsable) firstRecent = false; else if (d != null) recentRead.done(false); L.lightUp([$('recent')]);
  }, link(s) {
    const previous = recentState; recentState = s;
    if (s.publicPaused) { lastStats = null; renderStats(null, s.say || '公开实况已暂停'); return; }
    const message = withdrawal(s, '对话统计');
    if (message) {
      if (!withdrawal(previous)) { concurrent.wait(U.againWord, s.nextAt); daily.set(null); }
      renderStats(null, U.againWord); redrawRecent(); return;
    }
    const offlineChanged = !!previous?.offline !== !!s.offline;
    if (s.data && (withdrawal(previous) || !recentUsable && s.nextAt !== previous?.nextAt)) redrawRecent();
    if (offlineChanged && s.data?.stats) renderStats(s.data.stats);
    if (!s.offline && !loadingPhase(s) && [404, 503].includes(s.meta?.status) && !s.data) { if (!listWithdrawal && !activeChats && (!homeChats || homeChats.q === 'unknown')) { missing(U.againWord, true); heroRead.done(); activeRead.done(); } renderStats(null, '对话统计' + U.againWord); redrawRecent(); }
    if (s.offline) { if (!recentUsable) renderStats(lastStats); if (homeChats || activeChats || boardOf()) render(homeChats, homeAt); else missing(U.collectionText()); redrawRecent(); }
    if (!s.data && !loadingPhase(s) && !s.offline && s.phase === 'none' && ![404, 503].includes(s.meta?.status)) renderStats(null, '对话统计' + U.againWord);
    const usable = Array.isArray(s.data?.items);
    if (!s.warming && s.data?.q !== 'warming' && usable !== recentUsable) { recentUsable = usable; redrawRecent(); }
    sourceNote($('recent'), s);
  } });
  function nextRecentCursor() {
    const cursor = [...pages.values()].at(-1)?.next;
    return cursor == null || pages.has(cursor) ? null : cursor;
  }
  $('recent-next').addEventListener('click', async () => {
    if (boardOf()) return readArchived();
    const button = $('recent-next'), cursor = nextRecentCursor(), firstPage = pages.get(''); if (cursor == null) return;
    U.waitBusy(button, true);
    try { const r = await window.Live.get('chats', { window: '72h', cursor });
      if (firstPage !== pages.get('') || r.meta?.viewer?.kind !== viewer) return;
      if (Array.isArray(r.data?.items) && r.meta.at === recentAt) { pages.set(cursor, r.data); redrawRecent(); }
      else { U.waitBusy(button, false, ''); U.html(button, r.warming ? '继续读 ›' : U.fieldHtml(r.text || U.collectionText(), { name: '继续读', place: 'button', kind: viewer })); }
    } finally { button.disabled = false; if (U.isBusy(button)) U.waitBusy(button, false, '继续读 ›'); }
  });
  U.draw10?.mountOfficialNotice();
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
