// 第三层：一个 AI 对话的全过程，摆成共用模版“航线”（_lib/live-route.*，本人 11-17 20:15 点头的新模版）。
// 页头照旧：对话名、型号档位、走到第几步、干了多久、最新进展、问情况和打开对话；下面一条航线是计划各步，
// 再下面三栏：正在执行（当前这一步、正式摘要、最新回复）｜思考摘要 + 帮手（先列在做和出错的）｜过程记录（先列最近 5 轮）。
// 字一律走 LiveUI.fieldHtml / fieldText；灯一律 LiveUI.status，没有灯字段不画；计划每步的状态只照数据（completed / in_progress，或旧的 state），没给不写。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, R = window.LiveRoute, { esc, sp } = U, $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search), id = params.get('id');
  const route = path => path + (params.has('fixture') ? `${path.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}` : '');
  const hero = $('hero'), part = name => hero.querySelector(`[data-part="${name}"]`), rec = $('rec');
  const heroBody = hero.querySelector('.card__body');
  const loading = $('chat-loading');
  const source = document.referrer || window.navigation?.activation?.from?.url;
  const from = source ? new URL(source) : null;
  // 旧任务链接要先辨明是不是那一轮。只给共用的等数提示，不先画对话卡和返回链接。
  const automationEntry = from?.origin === location.origin && /^\/live\/(?:issue|ledger|automation|tasks?)(?:\/|$)/.test(from.pathname);
  if (!automationEntry) document.title = 'AI 对话详情 · 实况';
  const loadingRead = U.reading(automationEntry ? loading : heroBody, { name: automationEntry ? '详情' : 'AI 对话' });
  const runOf = chat => {
    const [type, run] = Array.isArray(chat?.automation_run) ? chat.automation_run : [];
    return typeof type === 'string' && type && typeof run === 'string' && run ? [type, run] : null;
  };
  const runPage = ([type, run]) => route(`/live/automation/run/?${new URLSearchParams({ type, run })}`);
  const { states: STATE, rowState, stepState, stepWord: knownStepWord, planInfo, helperTotal: countHelpers, contentLocked, detailReply, stageLabel, plain } = U.chatFields;
  // 对话数据 → 要显示的字：和自动任务一轮的页共用 _lib/live-chat-view.js（本人 11-26：机制共通、内容一样全）；这一页只管摆成航线
  const V = window.LiveChatView.create({ viewer: () => viewer, chat: () => chat, at: () => at, route, currentHeading: true });
  const { lockedFields, ACTIVE, marker, who, text, pending, field, replyBody, fieldTag, withTag, flatWords, chatCell, said, privateSaid, headerNote, chatTitle, when, actions,
    privatePlan, wholeOwner, chatState, stepWord, markOf, marks, visibleText, helperWords, stamp, workLine } = V;
  let viewer = 'public', chat = null, at = null, chatRead, first = true, changed = false, lit = false, lastOffline = false, leaving = false;
  let renderDay, oldStatus, gapShown;
  const stateIsOld = now => Date.parse(now ?? at) - Date.parse(chat.status_observed_at) > 120000;
  const detailGap = key => {
    gapShown = true;
    const name = key === 'helpers' ? '帮手名单' : '过程记录', failed = chat?.read_error || chatRead?.readFailed;
    return U.offline?.() ? U.offlineCardText() : U.waitMissing(chatRead?.nextAt, chat?.missing?.[key]?.text || `${name}${failed ? '这次' : ''}没读到`, failed);
  };
  const bar = U.topbar({ ask: () => chat ? `请看实况对话 ${chat.id}（${sp(chatTitle(chat))}${at ? `，${U.time(at)} 的数` : ''}）：${U.fieldText(U.chatProgressText(chat.text, chat, viewer), viewer) || STATE[chat.state] || U.collectionText()}。请说明现在的情况。` : '' });
  L.add(hero);
  for (const el of document.querySelectorAll('[data-ico]')) el.innerHTML = R.ico(el.dataset.ico);
  for (const el of document.querySelectorAll('.route-h__fold')) el.innerHTML = R.ico('chev');
  for (const el of document.querySelectorAll('.route-say__icon')) el.innerHTML = R.ico('bolt');
  const back = document.querySelector('[data-back]');
  back.href = route('/live/chats/');
  // 从自动任务的一轮详情点“看完整对话”进来的，回到那一轮（后台的对话不进 AI 对话列表）
  if (from?.origin === location.origin && ['/live/', '/live/chats/', '/live/project/', '/live/automation/run/'].includes(from.pathname)) {
    back.href = from.pathname + from.search; back.textContent = from.pathname === '/live/' ? '实况' : from.pathname === '/live/project/' ? '项目' : from.pathname === '/live/automation/run/' ? '这一轮' : 'AI 对话';
    back.addEventListener('click', U.restoreBack);
  }
  part('meta').addEventListener('click', e => {
    const link = e.target.closest?.('a[href="#plan-box"]');
    if (!link || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(history.state, '', link.hash);
    $('plan-box').scrollIntoView();
  });
  // 帮手一行：状态、名字、型号、最后记录时间和已有操作（内容由共用模块出，这里摆成航线的一行）。
  function row(d, index, opened) {
    const headline = flatWords(helperWords(d).name);
    const h = V.helperRow(d, index, value => !!value && flatWords(esc(value)) === headline);
    if (h.warming) return { key: h.key, cls: 'route-row route-row--empty', html: '<p class="route-row__line">正在准备</p>' };
    const { helperUnits } = U.chatFields, name = helperUnits(h.head);
    const metaHtml = viewer === 'owner' ? esc(h.meta) : U.fieldHtml(h.meta, { name: '对话内容', kind: viewer });
    const meta = rec.hasAttribute('data-chat-full') && !metaHtml.includes('<')
      ? metaHtml.split(' · ').map((part, i) => `<span class="chat-helper-meta">${i ? '<span class="chat-helper-dot" aria-hidden="true">· </span>' : ''}${helperUnits(part)}</span>`).join(' ')
      : helperUnits(metaHtml);
    // 共用列表按编号就地更新。回包里的文字变了，也保留当时打开的那一项。
    const openDetail = (html, label) => opened.get(h.key)?.has(label) ? html.replace('<details ', '<details open ') : html;
    const disclosures = h.detail || h.more ? `<div class="chat-helper-disclosures">${openDetail(h.detail, '帮手原名')}${openDetail(h.more, '帮手详情')}</div>` : '';
    return { key: h.key, cls: `route-row${h.running ? ' is-now' : ''}`, html: `${h.lamp}${R.ico('doc', 'route-row__ico')}<div class="chat-helper-line"><div class="route-row__main"><p class="route-row__line">${h.state ? `<b class="route-word">${helperUnits(esc(h.state))}</b>` : ''}<span class="route-row__name">${name}</span></p><p class="route-row__sub">${meta}</p>${disclosures}</div><div class="route-row__acts">${h.canOpen ? actions(d) : ''}</div></div>` };
  }

  const logBox = $('log-box'), helpersBox = $('helpers-box');
  const columns = logBox.parentElement, wideChat = matchMedia('(width > 1100px)');
  let layoutFrame = 0, lastTrack = '', lastCut = '', lastOverlap = null;
  function fitHelperRows() {
    if (!rec.hasAttribute('data-chat-full') || !wideChat.matches || rec.hidden) return;
    const log = logBox.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(columns).columnGap);
    const cut = Math.max(0, Math.round((log.bottom + gap - helpersBox.getBoundingClientRect().top) * 2) / 2);
    const track = `${Math.round((log.width + gap) * 2) / 2}px`;
    const cutPx = `${cut}px`;
    const overlap = cut > 0;
    if (track !== lastTrack) { lastTrack = track; columns.style.setProperty('--chat-log-track', track); }
    if (cutPx !== lastCut) { lastCut = cutPx; columns.style.setProperty('--chat-log-cut', cutPx); }
    if (overlap !== lastOverlap) { lastOverlap = overlap; helpersBox.toggleAttribute('data-log-overlap', overlap); }
  }
  function scheduleHelperRows() {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      fitHelperRows();
    });
  }
  // 过程记录或思考摘要变高时下一帧重排，避免回调内同步改布局触发 ResizeObserver 循环报错。
  const chatLayout = new ResizeObserver(scheduleHelperRows);
  for (const box of [logBox, $('think-box')]) chatLayout.observe(box);
  wideChat.addEventListener('change', scheduleHelperRows);

  // —— 航线：计划逐行作站点，不改名、不加项；只照数据画勾和“在做”，当前这一步按 step_index 标出（每一站的字由共用模块出） ——
  const station = V.station;
  function drawPlan(progress) {
    const { plan, total, current, label, count } = progress, box = $('plan-box'), note = $('plan-note');
    const review = chat.review_plan;
    const sub = [count, plan[current] && label].filter(Boolean).join(' · ');
    const gaps = Array.isArray(chat.field_gaps) ? chat.field_gaps.find(g => g.field === 'plan') : chat.field_gaps?.plan, reason = gaps && (typeof gaps === 'string' ? gaps : gaps.reason || gaps.gap || '');
    box.hidden = !plan.length && !review && !(viewer === 'public' && wholeOwner());
    if (!plan.length) {
      U.html($('plan'), ''); box.classList.add('is-empty');
      U.html($('plan-sub'), count);
      note.hidden = false;
      U.html(note, review ? U.fieldHtml(review, { name: '送审计划', kind: viewer }) : reason ? esc(reason) : viewer === 'public' && wholeOwner() ? marks(new Set(['owner']), '计划') : '没有步骤明细');
      return;
    }
    box.classList.remove('is-empty');
    const steps = plan.map((p, i) => station(p, i, current)), drawn = R.line('plan', steps, { current, limit: Infinity });
    $('plan').style.setProperty('--stops', Math.min(drawn.count, 7));
    U.html($('plan'), drawn.html);
    for (const node of $('plan').querySelectorAll('.route-stop__text')) node.style.webkitLineClamp = 'unset';
    U.html($('plan-sub'), sub);
    const kinds = new Set(plan.map(p => privatePlan(p) ? 'owner' : markOf(p.text, p)).filter(Boolean)), less = '';
    const words = [marks(kinds, '计划'), less].filter(Boolean).join('<span class="route-note__sep">·</span>');
    note.hidden = !words; U.html(note, words);
  }

  // —— 整页同一段字只摆一次（主控 11-26 10:02：翻译官那场第一屏同一段话出了 4 遍；相邻或上下级两处字一样只显示一次，口径同自动任务一轮页、一件活页）——
  // render 从上往下登记已经摆出来的字：页头（标题、状态、最新进展）→ 现在（这一步、正式摘要、最新回复、任务原文）→ 思考摘要 → 过程记录里摘要、回复两行的原文。
  // 后面一字不差的就不再摆，留上面那处；字不一样的照旧都摆。比的是去掉“仅本人可见”“换了说法”这类标记以后的字，只剩标记的（访客版本来藏着的）照旧摆
  let pageWords = new Set(), nowReply = '', nowReplyMark;
  const replyMark = html => html.match(/class="trust-note live-mark (live-mark--(?:reworded|rewritten))"/)?.[1];
  const once = html => { const words = flatWords(html); if (pageWords.has(words)) return false; if (words) pageWords.add(words); return true; };

  // —— 正在执行：当前这一步写大，下面是正式摘要、最新回复，各露一句、点开看全文 ——
  function nowText(progress, stillWorking) {
    const { plan, current } = progress, p = plan[current];
    return stillWorking ? `后台帮手另在处理（${stillWorking} 个）` : p ? (privatePlan(p) ? U.fieldHtml({ text: null, visibility: 'owner', hidden_what: '这一步' }, { name: '这一步', kind: viewer }) : chatCell(field(p.text, p, chat), '这一步', chat, 0, true)) : esc(chatState(chat));
  }
  function drawNow(progress, facts, currentText, stillWorking) {
    const { plan, current, label, count } = progress, active = U.chatFields.isRunning(chat), p = plan[current];
    U.html($('now-label'), stillWorking ? '对话已结束' : U.offline?.() && active ? '断开前在做' : active ? '正在执行' : '现在');
    const word = p ? stepWord(stepState(p)) : '';
    const step = p ? `${label} · ${esc(word)}` : count;
    U.html($('now-step'), step); $('now-step').hidden = !step;
    U.html($('now-text'), currentText); $('now-text').hidden = !currentText;
    $('now-text').style.webkitLineClamp = 'unset';   // 两版同一套（本人禁令 11-24 14:16）：两版都不收行、不收条数
    const open = new Set([...$('facts').querySelectorAll('details[open]')].map(el => el.dataset.original));
    U.html($('facts'), facts.map(([label, content, clip, original]) => {
      if (original) return `<details class="route-fact" data-original="${original}"${open.has(original) ? ' open' : ''}><summary class="route-clip__more">查看${original}</summary><div>${content}</div></details>`;
      const html = `<p class="route-fact"${clip ? ` id="fact-${clip}" data-clip="fact-${clip}"` : ''}>${label ? `<span class="route-fact__k">${label}：</span>` : ''}${content}</p>${clip ? logMore(`fact-${clip}`) : ''}`;
      return clip === 'reply' ? `<div class="route-fact-reply chat-bubble">${html}</div>` : html;
    }).join(''));
    // 重复的都收掉以后一个字也不剩，“现在”这张卡整张不出，不留空壳
    $('now-box').hidden = !step && !currentText && !facts.length;
  }

  // —— 帮手：顶上总数和各状态几个（只数数据里有的）；先列出错、在做的前 5 个，其余“看全部”后按批看 ——
  // 后台给的 unknown 是“只读到开始、没有结束记录”，跟帮手那一行、过程记录同一个说法；后台没给状态的帮手不进任何一格，不写“未知”（M1626）
  const CREW = { done: '做完', running: '在做', failed: '出错', quota_exhausted: '因额度停下', waiting: '等回答', queued: '等着', reconnecting: '在重连', stopped: '已停止', unknown: STATE.ended_unknown };
  const CREW_FIRST = ['running', 'reconnecting', 'waiting', 'queued'];   // 其余从新到旧，老的出错不顶在前面（M1981）
  function crewState(h) {
    const kind = U.chatFields.statusKind(h);
    if (kind === 'quota_exhausted' || kind === 'quota_overdue') return 'quota_exhausted';
    if (kind === 'waiting_owner') return 'waiting';
    if (kind === 'archived' || kind === 'unknown') {
      // 跟随主对话归档不代表帮手交回，人数和每行按同一份结局算。
      const { label, unknown } = V.helperStatus(h);
      return unknown ? 'unknown' : label === STATE.stopped ? 'stopped' : label === STATE.failed ? 'failed' : 'done';
    }
    if (kind === 'replied') return 'done';
    if (kind === 'interrupted' || kind.endsWith('_stopped')) return 'stopped';
    const state = Object.hasOwn(CREW, kind) ? kind : h.state;
    return Object.hasOwn(CREW, state) ? state : '';
  }
  function crewCounts(rows) {
    const F = U.chatFields, totals = chat.helper_counts?.by_state;
    if (totals && countHelpers(chat) > F.peopleIn(rows)) return totals;
    const counts = {};
    for (const state of ['done', 'running', 'failed']) if (Object.hasOwn(totals ?? {}, state)) counts[state] = 0;
    for (const h of rows) {
      const state = crewState(h);
      if (!state) continue;
      counts[state] = (counts[state] || 0) + (h.private_count || 1);
    }
    return counts;
  }
  function drawHelpers(helpers = U.chatFields.helperList(chat), byState = crewCounts(helpers)) {
    const total = countHelpers(chat), note = $('helpers-note');
    const box = $('helpers-box');
    box.hidden = total === 0 && !helpers?.length || total == null && (U.offline?.() || contentLocked(chat, viewer) && !helpers?.length);
    box.parentElement.hidden = box.hidden && $('think-box').hidden;
    if (!total && !helpers?.length) {
      U.html($('helpers-part'), total === 0 ? '0 个' : ''); $('helpers-tally').hidden = true;
      U.list($('helpers'), [], { animate: !first }); U.html($('helpers-more'), '');
      note.hidden = false; U.html(note, total === 0 ? '没有派帮手' : esc(detailGap('helpers')));
      return;
    }
    const { open, rest } = R.tally(helpers, crewState, CREW_FIRST), order = [...open, ...rest];
    const b = R.batch('helpers', order.length, { first: Math.min(order.length, 50), step: 50, unit: '个', what: '帮手' }), shown = order.slice(0, b.shown);
    U.html($('helpers-part'), `共 ${total} 个${order.length < total ? ` · 已列 ${order.length} 个` : ''}`);
    const states = [...new Set([...Object.keys(CREW), ...Object.keys(byState)])];
    const chips = states.filter(k => Number.isInteger(byState[k])).map(k => `<span class="route-chip route-chip--${esc(k)}">${esc(CREW[k] || '进展待确认')}<b>${esc(byState[k])}</b></span>`).join('');
    $('helpers-tally').hidden = false; U.html($('helpers-tally'), (U.offline?.() ? '<span class="route-tally__lead">断开前</span>' : '') + chips);
    const list = $('helpers'), opened = new Map();
    for (const summary of list.querySelectorAll('.chat-helper-disclosures > details[open] > summary')) {
      const key = summary.closest('li').dataset.key;
      if (!opened.has(key)) opened.set(key, new Set());
      opened.get(key).add(summary.textContent);
    }
    U.list(list, shown.map((helper, index) => row(helper, index, opened)), { animate: !first });
    const words = !order.length && !contentLocked(chat, viewer) ? esc(detailGap('helpers')) : '';
    note.hidden = !words; U.html(note, words);
    U.html($('helpers-more'), b.html);
  }

  // —— 过程记录：每轮一块，展开列表和展开一行沿用原来的按钮 ——
  const LOG_FIRST = 5;
  const redrawLog = () => { if (chat && !contentLocked(chat, viewer)) { drawLog(); R.reclip(); } };
  const turnPager = window.LiveChatView.turnPager(`chats/${encodeURIComponent(id)}`, redrawLog);
  let readEarlier = false;
  const logMore = key => `<button type="button" class="route-clip__more" data-clip-for="${key}" aria-controls="${key}" hidden>展开</button>`;
  function roundWork(round, open) {
    const helpers = round.helpers.map(V.roundHelper);
    // 没有正式摘要就用这一轮最后一句进展；页上已经摆着的那句不再摆一遍（M1053）
    let summary = round.summary || round.progress.filter(html => !pageWords.has(flatWords(html))).at(-1) || '';
    // 一字之差也可能是相反的结果。只有同一段才只留「交回」。
    const words = summary && round.reply && flatWords(summary);
    if (words && words === flatWords(round.reply)) summary = '';
    if (!helpers.length) return [summary || (round.knownEmpty ? '' : esc(detailGap('helpers'))), ''];
    const { counts } = R.tally(helpers, h => h.state || 'unknown', []);
    const results = [...counts].sort(([a], [b]) => Number(b === 'done') - Number(a === 'done'))
      .map(([state, n]) => `${esc(state === 'unknown' ? STATE.ended_unknown : CREW[state] || state)} ${n} 个`);
    const lead = counts.get('done') === helpers.length ? '都做完了' : results.join('、');
    const reasons = [...new Set(helpers.map(h => h.reason).filter(Boolean))].map(reason => `<span class="is-failed">（出错：${reason}）</span>`).join('');
    const rows = helpers.map((h, i) => {
      const name = h.name || U.fieldHtml({ visibility: 'owner' }, { name: '帮手名', kind: viewer });
      const result = U.chatFields.helperUnits(esc(h.result)).replace('最后一次动静是', '<span class="live-unit">最后一次</span>动静是');
      const key = `${round.key}-helper-${i}`;
      const returned = h.returned ? `<div class="route-round__text" id="${key}" data-clip="${key}">${h.returned}</div>${logMore(key)}` : '';
      return `<div class="route-round__helper${h.failed ? ' is-failed' : ''}">${[esc(h.model), U.chatFields.helperUnits(name), result].filter(Boolean).join(' · ')}${returned}</div>`;
    });
    const disclosure = `<details class="route-round__helpers" data-fold-anchor${open ? ' open' : ''}><summary class="route-clip__more"><span>展开帮手</span><span>收起</span></summary>${rows.join('')}</details>`;
    return [`${summary && `<div>${summary}</div>`}派了 ${helpers.length} 个帮手，${lead}${reasons}`, disclosure];
  }
  function drawLog() {
    const p = turnPager.state(), earlier = p?.before != null || !!p?.gap;
    const { rows: list, hasRoundList, unavailable } = V.rounds(p?.turns.values());
    const count = p ? p.total ?? null : list.length;
    const batch = R.batch('log', list.length, { first: LOG_FIRST, step: 20, unit: '轮', count, earlier });
    readEarlier = earlier && list.length <= batch.shown;
    const tally = (list.length > batch.shown || earlier) && batch.shown ? `${batch.open ? '已显示' : '最近'} ${batch.shown} 轮` : '';
    U.html($('log-part'), hasRoundList && (list.length || p) ? [tally, count == null ? '' : `共 ${count} 轮`].filter(Boolean).join(' · ') : '');
    const opened = new Set([...$('log').querySelectorAll('.route-round__helpers[open]')].map(el => el.closest('li').dataset.key));
    U.list($('log'), list.slice(0, batch.shown).map(r => {
      const words = flatWords(r.reply), same = words && words === nowReply;
      // 同文换成引用时，保留共用字段渲染已挂在原句里的改写签。
      const tag = r.replyTag || (same && replyMark(r.reply) === 'live-mark--reworded' && U.visitorRewrittenTag('交回', '', viewer));
      const keepTag = same && tag && replyMark(tag) === nowReplyMark ? '' : tag;
      const reply = r.reply ? [withTag(same ? '就是「最新回复」那段' : r.reply, keepTag), r.replyAt && U.nowrap(`（${r.replyAt}）`)].filter(Boolean).join('')
        : r.replyAt ? U.nowrap(`${stamp(r.record.replied_at)} 交回`)
        : r.pending ? '这一轮还没交回。'
        : r.record.field_gaps?.reply === 'host_turn_failed_without_reply' ? '这一轮执行失败，没有发出最终答复。'
        : r.record.field_gaps?.reply === 'host_reply_unavailable'
          ? chat.field_gaps?.turns === 'host_turns_updating' ? '这场对话还在补读，暂时没读到这一轮的答复。' : '还没读到这一轮的答复。'
          : '这一轮回了什么没记下。';
      const work = roundWork(r, opened.has(r.key));
      // 没人问、被叫醒的一轮写是什么叫醒的；没有进展也没派帮手的不写“做了”（M1926）
      const privateQuestion = viewer === 'public' && r.record.field_gaps?.question === 'public_excerpt_unavailable';
      const gap = r.record.field_gaps?.question === 'host_question_unavailable' ? '这轮的提问原文没读到。' : '这一轮问了什么没记下。';
      const ask = !r.question && r.woken ? ['ask', '叫醒', r.woken] : ['ask', '问',
        r.question || (privateQuestion ? U.visitorPrivateTag('提问原文仅本人可见', viewer) : gap)];
      const fields = [ask, work[0] && ['work', '做了', ...work], reply && ['reply', '交回', reply]].filter(Boolean);
      const body = fields.map(([kind, label, value, extra = '']) => {
        const key = `${r.key}-${kind}`;
        return `<div class="route-round__line is-${kind}"><b>${label}</b><div><div class="route-round__text" id="${key}" data-clip="${key}">${value.replace(/\n\s*\n/g, '\n')}</div>${logMore(key)}${extra}</div></div>`;
      }).join('');
      return { key: r.key, cls: 'route-round', html: `<div class="route-round__head"><time>${esc(stamp(r.at))}</time><b>${esc(r.title)}</b></div>${body}` };
    }), { animate: !first });
    const note = $('log-note');
    const reason = chat.missing?.rounds?.text || chat.missing?.turns?.text;
    const reading = !list.length && chat.field_gaps?.turns === 'host_turns_updating' ? '正在补读这场对话的正文' : `${list.length ? '更早的' : ''}过程记录还在读`;
    const hint = p?.error || (p?.short ? reason || reading : '');
    const missing = p?.unavailable || unavailable;
    const message = missing ? reason || missing : !list.length && !hint && (reason || (hasRoundList && count === 0 ? '没有过程记录' : detailGap('rounds')));
    note.hidden = !hint && !message;
    U.html(note, hint ? U.waitMissingHtml(null, hint) : message ? esc(message) : '');
    const footer = $('log-more'), focused = footer.contains(document.activeElement);
    U.html(footer, list.length > LOG_FIRST || earlier ? batch.html : '', false);
    const more = footer.querySelector('[data-route-act="more"]');
    if (p?.busy) U.waitBusy(more, true);
    else if (U.isBusy(more)) U.waitBusy(more, false);
    for (const button of footer.querySelectorAll('button')) {
      button.setAttribute('aria-controls', 'log');
      button.setAttribute('aria-expanded', String(batch.open));
    }
    if (focused && !footer.contains(document.activeElement)) footer.querySelector('button')?.focus({ preventScroll: true });
  }
  R.on('helpers', () => { if (chat) drawHelpers(); });
  R.on('log', act => { if (act === 'more' && readEarlier) void turnPager.more(); redrawLog(); });
  $('log').addEventListener('toggle', e => {
    if (e.target.matches('.route-round__helpers[open]')) R.clip(e.target);
  }, true);

  // 思考摘要一行几段用“ · ”接的（后台把英文原句和中文译文接成“原句 · 译文”）：每段包成一块，短的不从中间拆、要折在“ · ”处折，
  // 一段本身比一行还长的照常在块里折、不伸出去（主控 11-26 10:43，同首页时长不拆、账本那行的办法；样式在 index.html）。只拆字的部分，后面挂的签留在最后一块
  function thoughtSegments(html) {
    const cut = html.indexOf('<'), words = cut < 0 ? html : html.slice(0, cut), rest = cut < 0 ? '' : html.slice(cut), parts = words.split(' · ');
    return parts.length < 2 ? html : parts.map((part, i) => `<span class="route-think__seg">${part}${i < parts.length - 1 ? ' ·' : rest}</span>`).join(' ');
  }
  function drawThought() {
    const node = $('thinking'), box = $('think-box');
    if (!node || !box) return;
    // 思考摘要的字（标题、外文缺因、原文）由共用模块出；跟上面（页头、现在）一字不差的整块不出，它头上那行任务名跟上面哪处一样也不再写
    const t = V.thought(once), thought = t.thought, html = thought ? t.head + thoughtSegments(thought) : '';
    box.hidden = !thought; node.hidden = !thought;
    // M684：思考摘要访客那边不一样的，在这块标题后挂签（整场藏着的只在页头挂）
    const thinkHead = box.querySelector('.route-h__text');
    if (thinkHead) U.html(thinkHead, '思考摘要' + (thought && !U.visitorWholeHidden(chat) ? U.visitorLabel(chat, 'thinking', '思考摘要', viewer) : ''));
    U.html(node, html);
  }
  // 两版共用全文样式；过程记录的长段另按实际行高折叠
  function fullText(on) {
    rec.classList.toggle('route-body--full', on); hero.classList.toggle('route-head--full', on);
    for (const [el, key] of [[part('say'), 'say'], [$('thinking'), 'thinking']]) {
      if (on) { el.removeAttribute('data-clip'); el.classList.add('is-open'); } else el.dataset.clip = key;
      for (const b of document.querySelectorAll(`[data-clip-for="${key}"]`)) if (on) b.hidden = true;
    }
  }
  function render(kind, now) {
    viewer = kind === 'owner' ? 'owner' : 'public';
    renderDay = U.date(Date.now()); oldStatus = stateIsOld(now); gapShown = false;
    // 页头信息（型号档位、各项时刻、历时、登记工时、帮手几个、所属项目、App 标签）由共用模块出
    const { locked, name, hiddenName, title, missingReply, plan, progress, rawReply, hasReply, log, meta: rawMeta, project, app } = V.pageMeta();
    rec.toggleAttribute('data-chat-full', !locked);
    // 旧回包的最近一条记录也会取主对话更新时刻；新回包单列的数据截止有自己的来源。
    const sameLegacyUpdate = !V.hasNewTimes() && V.validTime(chat.at) && Date.parse(V.recordEnd(log)) === Date.parse(chat.at);
    const meta = sameLegacyUpdate ? rawMeta.filter(value => value !== `最近一条记录 ${when(chat.at)}`) : rawMeta;
    document.title = `${title} · 实况`;
    const model = who(chat, true);
    // LINK1125（本人选 A）：“Opus 5.5 · max ›”去智能体页、落在这一家；“开场读的规矩 ›”去开场页这一家。哪一家照 software，旧回包照编号前缀。
    // 落点跟首页智能体卡点一家一样（MODELJUMP1126 本人 11-26 选 A）：“今天三家干了多少”（#hours），选好今天，这一家那条横条框绿（agents/land.js）
    const family = [chat.software, /^(claude|codex|antigravity):/i.exec(chat.id || '')?.[1]].map(v => String(v || '').toLowerCase()).find(v => /^(claude|codex|antigravity)$/.test(v));
    const go = (href, words) => `<a class="route-head__go" href="${esc(route(href))}">${words} ›</a>`;
    part('meta').hidden = !meta.length && !project && !app;
    U.html(part('meta'), app + meta.map(v => !locked && v === progress ? `<a class="more" href="#plan-box">${esc(v)} ›</a>` : v === model && family ? `<span>${go(`/live/agents/?hours=today&family=${family}#hours`, U.fieldHtml(v, { name: '对话内容', kind: viewer }))}</span>` : `<span>${U.fieldHtml(v, { name: '对话内容', kind: viewer })}</span>`).join('') + (project ? `<span class="route-head__project">所属项目 ${project}</span>` : ''));
    U.draw10?.detail(part('meta'), chat, viewer);
    // “开场读的规矩 ›”接在“压缩过 N 次 ›”那一行后面（图 L-chat-v3 圈②）；没压缩过就接在上面那排最后。后台没给这场对话开场读的是哪一版，版本号先不写
    hero.querySelectorAll('[data-opening]').forEach(el => el.remove());
    if (family) {
      const compact = part('meta').parentElement.querySelector('[data-compaction]'), opening = go(`/live/agents/opening/?family=${family}`, '开场读的规矩');
      if (compact && !compact.hidden) compact.insertAdjacentHTML('beforeend', `<span data-opening> · ${opening}</span>`);
      else { part('meta').insertAdjacentHTML('beforeend', `<span data-opening>${opening}</span>`); part('meta').hidden = false; }
    }
    const { say, latest, tag: sayTag = '' } = locked ? { latest: '' } : workLine(chat, rawReply), note = locked ? '' : headerNote(chat, latest);
    const F = U.chatFields, sk = F.statusKind(chat, true);
    // 后台给了 status_kind 就只认那一套标签（同 AI 对话页）；旧回包才照“额度用完”的进展原文写
    const state = !locked && !sk && F.quota(chat, viewer) ? U.fieldText(U.chatProgressText(chat.text, chat, viewer), viewer) : chatState(chat);
    // 设计第 9 节：标签后面接“从几点起”（排序时刻＋这一类的动词，同 AI 对话页行首）和原因；状态旧了 2 分钟以上加“状态是几点读的”。后台没给的那一项不写
    const reason = F.statusReasonText(chat, viewer), rows = F.helperList(chat), helpers = crewCounts(rows);
    const delegated = /^帮手在做 \d+ 个$/.test(reason) || chat.state === 'done' && (!reason || reason === state);
    const crewReason = delegated && [helpers.running > 0 && `在做 ${helpers.running} 个`,
      helpers.reconnecting > 0 && `在重连 ${helpers.reconnecting} 个`].filter(Boolean).join('、');
    const unit = text => `<span class="live-unit">${esc(text)}</span>`;
    const since = sk ? [Number.isFinite(Date.parse(chat.sort_at)) && unit(`${F.dayClock(chat.sort_at)} ${F.ownerWords(F.sortVerb(chat), viewer)}`),
      delegated ? crewReason && unit(`帮手${crewReason}`) : reason && reason !== state && esc(reason),
      oldStatus && unit(`${F.dayClock(chat.status_observed_at)} 的状态`)].filter(Boolean).join(' · ') : '';
    // 整页登记（见 once）从页头开始：标题（连同“ · ”两边各一段）和状态标签先记下
    pageWords = new Set();
    for (const words of new Set([title, sp(title), ...sp(title).split(' · '), state])) once(esc(words));
    const titleTag = U.visitorPrivateText(title, viewer, '这场对话的标题');
    const heading = titleTag || U.head(title, { lamp: false }).replaceAll('帮手', '<span class="live-unit">帮手</span>');
    U.html(part('head'), U.status({ ...chat, level: chat.header_level ?? chat.level }).lamp + heading + (titleTag ? '' : hiddenName ? chatCell(name, '对话标题', chat) : U.visitorHiddenMark(chat, '这场对话', viewer)) + (note ? `<span class="row__meta">${note}</span>` : '') + `<span class="head__tail"${F.KINDS[sk] ? ` data-tone="${F.KINDS[sk].tone}"` : ''}>${esc(state)}</span>` + (since ? `<span class="head__since">${since}</span>` : ''));
    part('head').querySelector('.head__lead')?.classList.toggle('rewrite-pending', !locked && pending(name));
    part('privacy').hidden = !locked; U.html(part('privacy'), locked ? U.visitorPrivateTag(`${lockedFields}仅本人可见`, viewer) : '');
    // 这场对话是哪一轮自动任务开的：后台 automation_run=[类, 轮号]，照等你的事、账本写“来源：…那一轮 ›”，点了到那一轮（验收 11-24 07:28）
    const run = runOf(chat);
    const LR = window.LiveRuns, [runAt] = U.chatStart(chat);
    const runLabel = run && [LR?.categoryName(run[0], viewer) || '自动任务', runAt && LR ? `${LR.when(runAt)} 那一轮` : '那一轮'].join(' · ');
    part('source').hidden = !run;
    U.html(part('source'), run ? `来源：<a href="${esc(runPage(run))}">${esc(runLabel)} ›</a>` : '');
    part('say').hidden = !latest || !once(chatCell(say, '最新进展', chat, 0, true)); U.html(part('say'), withTag(latest, sayTag));
    U.html(part('acts'), locked ? '' : actions(chat)); part('acts').hidden = !part('acts').textContent;
    rec.classList.toggle('route-body--locked', locked);
    $('now-box').hidden = $('log-box').hidden = locked;
    L.tone(hero, { ...chat, level: chat.header_level ?? chat.level });
    // M1790：访客那边整场看不到的对话，正文那一大块走全站“整块不给”的样子（共用部件 visitorBlock，底图在 live-route.css 的 data-veil="chat"）；页头那句照旧写哪几样仅本人可见
    $('chat-veil').hidden = !locked || viewer === 'owner';
    U.html($('chat-veil'), $('chat-veil').hidden ? '' : U.visitorBlock('这场对话的计划、思考摘要和回复', { art: 'chat' }));
    if (locked) {
      for (const id of ['plan', 'plan-note', 'facts', 'now-step', 'now-text', 'thinking', 'log', 'log-part', 'log-note', 'log-more']) U.html($(id), '');
      $('think-box').querySelector('[data-thinking-original]')?.replaceChildren();
      $('plan-box').hidden = $('think-box').hidden = true;
      drawHelpers(rows, helpers);
      return;
    }
    fullText(true);   // 两版共用样式，只有过程记录的长段需要按行展开
    // 接着登记“现在”这张卡：这一步（没有计划时是状态，跟页头那颗一样就不再写大字）、正式摘要、最新回复、任务原文（后三行由共用模块出）
    // 名单已齐时，旧包的汇总可能还没跟上。页头、现在和帮手卡都认同一份逐人状态。
    const stillWorking = chat.state === 'done' && !F.statusKind(chat) &&
      (Array.isArray(chat.helpers) || Array.isArray(chat.helpers?.items) ? helpers.running : F.workingHelpers(chat));
    const current = nowText(plan, stillWorking), currentText = once(current) ? current : '';
    const facts = V.facts(rawReply, hasReply, missingReply, once), blockTag = V.blockTag;
    const latestHtml = facts.find(([, , clip]) => clip === 'reply')?.[1] || '';
    nowReply = flatWords(latestHtml);
    nowReplyMark = replyMark(latestHtml);
    $('words').hidden = !facts.length; $('rec').hidden = false;
    U.html($('plan-box').querySelector('.route-h__text'), '执行计划' + (plan.plan.length ? blockTag('plan', '执行计划') : ''));
    drawThought();
    drawPlan(plan); drawNow(plan, facts, currentText, stillWorking); drawHelpers(rows, helpers); drawLog();
    fitHelperRows();
    R.reclip();
    if (first && location.hash === '#plan-box' && !$('plan-box').hidden) requestAnimationFrame(() => $('plan-box').scrollIntoView());
  }
  function lightUp() { if (lit) return; lit = true; L.lightUp([hero, $('plan-box'), $('now-box'), $('think-box'), $('helpers-box'), $('log-box'), $('notices')]); }
  function showLoading(state) {
    const phase = !state.warming && !state.data && ([408, 429].includes(state.meta?.status) || state.meta?.status >= 500 || state.phase === 'none' && (state.readFailed || state.conn?.stage === 'retrying'))
      ? 'retry' : ['idle', 'wait', 'slow'].includes(state.phase) ? state.phase : 'slow';
    loadingRead.set({ ...state, phase });
    back.hidden = hero.hidden = automationEntry;
    loading.hidden = !automationEntry;
  }
  function showHero() {
    loadingRead.done(false);
    loading.hidden = true;
    back.hidden = hero.hidden = false;
  }
  function clearRendered() {
    turnPager.update(null);
    pageWords.clear(); nowReply = ''; nowReplyMark = null;
    document.title = 'AI 对话详情 · 实况';
    U.blockNote(heroBody, null);
    const fields = ['head', 'meta', 'say', 'acts', 'privacy', 'source'].map(part);
    ['plan', 'plan-sub', 'plan-note', 'now-step', 'now-text', 'facts', 'thinking',
      'helpers', 'helpers-part', 'helpers-tally', 'helpers-note', 'helpers-more',
      'log', 'log-part', 'log-note', 'log-more'].forEach(id => fields.push($(id)));
    for (const node of fields) {
      node.replaceChildren();
      delete node._html;
    }
    $('think-box').querySelector('[data-thinking-original]')?.remove();
    rec.hidden = true;
  }
  let rereadTurns = false;
  window.Live.chatVisibilityChanged = () => {
    if (viewer !== 'public') return;
    rereadTurns = true;
    chat = chatRead = null;
    missing('AI 对话 · 正在更新访客版');
  };
  function missing(message, denied = false) {
    clearRendered();
    U.html(part('head'), denied ? marker({ visibility: 'owner' }, 'public', '对话标题、' + lockedFields) : U.head(message));
    for (const name of ['meta', 'say', 'acts', 'privacy', 'source']) part(name).hidden = true;
    showHero();
    L.tone(hero, 'off'); rec.hidden = true; requestAnimationFrame(lightUp);
  }
  // 同一场补读时，主对话和每个帮手各有自己的活动时刻与状态观测，不能拿整包序号替代。
  const earlier = (a, b) => Date.parse(a) < Date.parse(b);
  const protectedText = v => U.privateField(v) || v?.content_locked || v?.rewrite || v?.public === 'rewrite' ||
    ['rewritten', 'pending'].includes(v?.visibility) || v?.rewritten_fields?.length ||
    v?.field_gaps?.latest_reply === 'public_excerpt_unavailable' || U.visitorFieldKind(v, ['$', 'title', 'reply', 'latest_reply', 'text', 'value', 'turns', 'helpers', 'summary', 'progress']);
  function latestStatus(row, prev) {
    const result = { ...row };
    if (earlier(row.at, prev.at)) result.at = prev.at;
    const observation = Date.parse(row.status_observed_at) - Date.parse(prev.status_observed_at);
    if (observation < 0 && !earlier(prev.at, row.at) || observation === 0 && earlier(row.at, prev.at) && U.chatFields.isRunning(row)) {
      for (const key of ['state', 'status_kind', 'status_label', 'status_reason', 'status_observed_at', 'status_at',
        'sort_at', 'sort_at_source', 'archived', 'delivered_at', 'elapsed_seconds', 'level', 'header_level']) result[key] = prev[key];
      for (const key of ['turn_elapsed_seconds', 'turn_worked_seconds']) if (Object.hasOwn(prev, key)) result[key] = prev[key];
    }
    return result;
  }
  function mergeDetail(data, meta) {
    if (!chat || !data?.id || chat.id !== data.id || viewer !== meta.viewer?.kind || meta.withdrawn || meta.publicationRevoked ||
        Date.parse(chat.turn_started_at) !== Date.parse(data.turn_started_at) ||
        chat.content_locked || data.content_locked || chat.session_started_at !== data.session_started_at) return data;
    const old = chat.turns?.at(-1), turn = data.turns?.at(-1);
    if (turn && old && (turn.id !== old.id || turn.number != null && old.number != null && turn.number !== old.number)) return data;
    const updating = data.field_gaps?.turns === 'host_turns_updating';
    const result = updating ? latestStatus(data, chat) : { ...data };
    const helpers = Array.isArray(data.helpers) ? data.helpers : data.helpers?.items;
    if (helpers?.length && ![data, chat].some(protectedText)) {
      const previous = new Map(U.chatFields.helperList(chat).map(h => [h.id, h]));
      const items = helpers.map(h => {
        const prev = h.id && previous.get(h.id);
        if (!prev || h.started_at !== prev.started_at || [h, prev].some(protectedText)) return h;
        // 主对话正文已读齐，帮手也可能还是早一批状态。只认同一个帮手自己的观测，不沿用旧正文。
        if (!updating) return h.started_at && Date.parse(h.status_observed_at) <= Date.parse(prev.status_observed_at)
          ? latestStatus(h, prev) : h;
        const item = latestStatus(h, prev);
        const behind = (a, b) => earlier(a?.at, b?.at) && ![a, b].some(protectedText);
        for (const key of ['reply', 'latest_reply', 'summary']) if (behind(h[key], prev[key])) item[key] = prev[key];
        if (behind(h.localized?.summary, prev.localized?.summary) && ![h.localized, prev.localized].some(protectedText))
          item.localized = { ...h.localized, summary: prev.localized.summary };
        return item;
      });
      result.helpers = Array.isArray(data.helpers) ? items : { ...data.helpers, items };
    }
    if (!updating) return result;
    // 归档搬移期间可能只读到状态。场次、开轮时刻都吻合且正文尚无读数时，两栏沿用同一批记录。
    if (!turn && old?.id && data.source_at == null && !detailReply(data) && data.session_started_at &&
        Date.parse(old.started_at) === Date.parse(data.turn_started_at)) {
      if ([data, chat, old, old.reply, chat.reply, chat.latest_reply, data.reply].some(protectedText)) return result;
      const field_gaps = { ...data.field_gaps, turns: chat.field_gaps?.turns, latest_reply: chat.field_gaps?.latest_reply };
      return { ...result, field_gaps, source_at: chat.source_at, reply: chat.reply, latest_reply: detailReply(chat),
        turns: chat.turns, turn_count: chat.turn_count, turns_before: chat.turns_before };
    }
    if (!old?.id || old.id !== turn?.id || Date.parse(turn.started_at) !== Date.parse(data.turn_started_at) ||
        Date.parse(turn.started_at) !== Date.parse(old.started_at)) return result;
    // 轮号是同一条记录的属性，补读无号时沿用，和正文有没有更正分开判断。
    const restored = { ...turn, number: turn.number ?? old.number };
    result.field_gaps = { ...data.field_gaps };
    result.turns = [...data.turns.slice(0, -1), restored];
    if (data.turn_count == null && chat.turn_count != null && !chat.field_gaps?.turns) {
      Object.assign(result, { turn_count: chat.turn_count, turns_before: chat.turns_before });
      delete result.field_gaps.turns;
    }
    if (!earlier(data.source_at, chat.source_at) ||
        [chat, data, old, turn, old.reply, turn.reply, chat.reply, chat.latest_reply, data.reply, data.latest_reply].some(protectedText)) return result;
    const tail = t => Array.isArray(t.progress) && t.progress.at(-1), preview = visibleText(detailReply(data));
    const last = tail(turn), known = tail(old);
    if (earlier(last?.at, known?.at) && ![last, known].some(protectedText)) restored.progress = [...turn.progress, known];
    if (turn.reply || turn.replied_at) {
      if (visibleText(turn.reply) === visibleText(old.reply) && preview === visibleText(detailReply(chat)) &&
          Date.parse(turn.reply?.at ?? turn.replied_at) === Date.parse(old.reply?.at ?? old.replied_at)) result.source_at = chat.source_at;
    } else if ((!turn.field_gaps?.reply || turn.field_gaps.reply === 'host_reply_unavailable') &&
        earlier(data.source_at, old.reply?.at ?? old.replied_at ?? known?.at) && (!preview || preview === visibleText(last))) {
      const reply = old.reply ?? detailReply(chat);
      if (!visibleText(reply) || !old.reply && (protectedText(known) || visibleText(reply) !== visibleText(known))) return result;
      if (old.reply) {
        Object.assign(restored, { reply: old.reply, field_gaps: { ...turn.field_gaps } });
        delete restored.field_gaps.reply;
      }
      Object.assign(result, { source_at: chat.source_at, latest_reply: reply, reply });
      delete result.field_gaps.latest_reply;
      // 进展预览还会填进其它栏，不让它再挤掉过程里的末条进展。
      for (const key of ['doing', 'text', 'progress', 'summary']) {
        if (preview && visibleText(data[key]) === preview && !protectedText(data[key])) result[key] = null;
      }
    }
    return result;
  }
  // 比合并后实际画出的内容。帮手状态可以先变，主对话的时刻仍取主对话。
  function detailValues() {
    const value = el => el._html?.replace(/(<details\b[^>]*) open(?=[\s>])/g, '$1');
    const rows = id => [...$(id).children].filter(li => !li.classList.contains('is-leaving'))
      .map(li => [li.dataset.key, value(li)]);
    const fields = ['now-step', 'now-text', 'facts', 'thinking', 'helpers-part', 'helpers-tally'];
    return JSON.stringify([value(part('say')), ...fields.map(id => !$(id).hidden && value($(id))), rows('helpers'), rows('log')]);
  }
  if (!id) missing('没有说是哪个对话');
  else {
    showLoading({ phase: 'idle' });
    window.Live.watch(`chats/${encodeURIComponent(id)}`, null, {
      phase(state) {
        if (!leaving && !chat && !state.offline && ['idle', 'wait', 'slow'].includes(state.phase)) showLoading(state);
      },
      data(data, meta) {
        if (chat && data && viewer === 'public' && meta.viewer?.kind === 'public' &&
            (data.visibility_revision !== chat.visibility_revision || window.Live.takesPriority(data, chat)))
          window.Live.chatVisibilityChanged();
        // 已知轮次的旧链接直接替换地址。访客点“看对话页头”仍打开公开页头。
        const run = runOf(data);
        if (run && !contentLocked(data, meta.viewer?.kind)) { leaving = true; location.replace(runPage(run)); return; }
        if (data?.q === 'warming') return;
        if (chat && (!data || viewer !== meta.viewer?.kind || !contentLocked(chat, viewer) && contentLocked(data, viewer))) clearRendered();
        data = mergeDetail(data, meta);
        // 没有可沿用的本轮正文时，过程记录也不能从旧分页里取回原文。
        if (data && !data.turns?.length) turnPager.update(null);
        turnPager.update(data, meta.viewer?.kind);
        chat = data; at = meta.at; changed = true;
        if (rereadTurns && turnPager.state()) {
          rereadTurns = false;
          void turnPager.restore(() => R.batchCounts().log);
        }
      },
      link(state) {
        if (leaving) return;
        chatRead = state;
        const withdrawal = U.chatFields.withdrawal(state, '这场对话');
        const status = state.meta?.status;
        const absent = status === 410 || status === 404 && state.meta?.withdrawn;
        const retry = !state.offline && !state.publicPaused && !state.meta?.publicationRevoked
          && (state.warming || state.data?.q === 'warming' || [408, 429].includes(status) || status >= 500 || status === 404 && !absent || state.conn?.stage === 'retrying');
        const notFound = '没有找到这场对话';
        const pill = chat && retry ? { ...state, phase: 'ready', conn: { ...state.conn, stage: 'online' } }
          : absent ? { ...state, text: notFound } : state;
        const kept = chat?.source_at && state.data?.id === chat.id && (state.data.source_at == null || earlier(state.data.source_at, chat.source_at));
        bar?.set({ ...pill, ...(kept && { readingAt: chat.source_at }), atLabel: '这场对话' }); L.offline(state.offline);
        if (state.publicPaused) { chat = null; missing(state.text); return; }
        if (withdrawal && !state.offline) { chat = null; missing(withdrawal); return; }
        const offlineChanged = lastOffline !== !!state.offline; lastOffline = !!state.offline;
        if (chat) {
          if (!changed && state.offline && !offlineChanged) return;
          showHero();
          if (!retry || changed || offlineChanged) {
            rec.hidden = false;
            const manual = state.refreshParts && !retry && !state.offline && !state.meta.withdrawn && !state.meta.publicationRevoked &&
              state.data && !state.data.read_error && !state.data.refresh_error && !state.data.query_error &&
              state.viewer?.kind === viewer && document.querySelector('.live-at[aria-busy="true"]');
            const before = manual && changed && detailValues();
            // 未变回执仍更新顶栏和重读结果。跨日、状态超过两分钟或有缺读倒数时，正文也要跟着变。
            if (changed || offlineChanged || status !== 304 || gapShown || renderDay !== U.date(Date.now()) ||
                oldStatus !== stateIsOld(state.now)) render(state.viewer?.kind, state.now);
            if (manual) {
              const missed = !contentLocked(chat, viewer) && countHelpers(chat) > 0 &&
                !U.chatFields.helperList(chat).length && !U.privateField(chat.helpers);
              state.refreshParts.push({ missed, changed: !!before && before !== detailValues() });
            }
          }
          const oldAt = !state.offline && (retry || state.fallbackNote) && stamp(state.shownAt || at);
          U.blockNote(heroBody, { fallbackNote: oldAt ? `${oldAt} 的数` : '' });
          first = changed = false;
          requestAnimationFrame(lightUp);
          return;
        }
        if (state.offline) missing(state.hostOff ? '电脑已关机，开机后可看。' : '这一条现在看不了');
        else if (absent) missing(notFound);
        else if (status === 403) missing(state.text, true);
        else if (state.meta?.publicationRevoked) missing(state.text);
        else if (retry || ['idle', 'wait', 'slow'].includes(state.phase)) showLoading(state);
        else if (status >= 400) missing(state.text || '对话链接无效');
        else showLoading(state);
      },
    });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
