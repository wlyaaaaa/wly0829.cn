// 实况 · 账本一件（/live/issue/?id=…）：照“一件事的页-v1”（本人 11-26 01:04 批照图施工，AUTOPAGES 第三批）。
// 读 ledger/<id>。页头大卡：一句人话、一行状态（欠着／放着 · 在等什么 · 下次几点看 · 第几次看）、一行谁几点记下；
// 三格（发生了什么、有什么影响、接下来，后台没给的那格不画）；左边“每看一次”：每一次一行，写做了什么、哪个型号档位，
// 能点进那一轮或那场对话，最后一个空心圈是下一次；右边反复出现、来源、这件事。
// 自己一份脚本，不再和等你的事共用 item/page.js（改等你的事的那条线不会撞到这里）。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, R = window.LiveRuns, { esc } = U, $ = id => document.getElementById(id);
  const p = new URLSearchParams(location.search), id = p.get('id');
  const hero = $('hero'), part = name => hero.querySelector(`[data-part="${name}"]`);
  const SETTLED = { fixed: '已办成', repo_cleanup: '已整理仓库', repo_checked: '已检查仓库', recovered: '已恢复', wont_fix: '定了不修', to_owner: '转给你', handed_off: '交给别的线', not_worth: '不值得修', not_done: '没办成' };
  function outcomeOf(row) {
    const out = row.outcome === 'recovered' ? 'recovered' : row.resolution || row.outcome;
    return out === 'not_fixed' && (row.outcome === 'not_done' || row.event === 'Close' && ['ended', 'superseded'].includes(row.to)) ? 'not_done' : out;
  }
  const STEP = { not_fixed: '没修好', deferred: '先放着', superseded: '并进了别的一件' };
  const KIND = { repair: '修理', verify: '验收' };
  const HOST = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' };
  let viewer = 'public', item = null, history = [], misjudged = [], at = null, policy, repeat, repeatAsked = false, first = true;
  const route = href => { const u = new URL(href, location.origin); if (u.origin !== location.origin) return href; if (p.has('fixture')) u.searchParams.set('fixture', p.get('fixture')); return u.pathname + u.search + u.hash; };
  const site = h => typeof h === 'string' && h.startsWith('/live/') ? R.runPage(h) : '';
  const F = (v, name = '') => U.fieldHtml(v, { name, kind: viewer });
  const P = window.AutomationPresentation, { keepRowWords: keepWords } = P;
  const readings = new Map();
  const T = v => U.fieldText(v ?? '', viewer).trim();
  const you = () => viewer === 'owner' ? '你' : '本人';
  const keepTitleWords = html => html.replace(/<[^>]+>|已?了结|有没有|以后|超时/g, word =>
    word.startsWith('<') ? word : `<span class="iss-nowrap">${word}</span>`);
  const publicText = text => text.replace(/“[^”]*”|你(?!们)/g, word => word === '你' ? '本人' : word);
  // 保留双引号内的显示字；标签本身只处理 title，链接地址照原值。
  function publicHtml(html, viewer) {
    if (viewer === 'owner' || !html.includes('你')) return html;
    return html.replace(/<[^>]+>|“(?:[^<”]|<\/?(?:span|a|b|strong|em|i|wbr|time)\b[^>]*>)*”|你(?!(?:<[^>]+>)*们)/g, part =>
      part === '你' ? '本人' : part.replace(/<[^>]+>/g, tag => tag.replace(/(\s[\w:.-]+=)(["'])([\s\S]*?)\2/g,
        (attribute, name, quote, value) => name.trim() === 'title=' ? name + quote + publicText(value) + quote : attribute)));
  }
  const put = (el, html) => U.html(el, publicHtml(html, viewer));
  const timed = R.timed, ms = x => Date.parse(x);
  const year = x => new Date(ms(x) + 8 * 3600000).getUTCFullYear();
  const when = x => {
    const ref = at || new Date().toISOString(), text = R.when(x, ref, { relative: true });
    return /^\d\d-/.test(text) && year(x) !== year(ref) ? `${year(x)}-${text}` : text;
  };
  const cardStamp = x => `${U.date(x)} ${U.time(x)}`;
  const closeReason = kind => ({ done: `${you()}办完了`, declined: `${you()}点了“不办了”`,
    acknowledged: `${you()}点了“我知道了”`, ai_closed: 'AI 关的', merged: '并进了另一张卡' })[kind];
  const clock = x => `<time datetime="${esc(x)}">${esc(when(x))}</time>`;
  const nodot = v => typeof v === 'string' ? v.trim().replace(/[。.]$/u, '') : v;
  const go = (href, text) => site(href) ? `<a class="iss-go" href="${esc(route(site(href)))}">${text}&nbsp;›</a>` : text;
  const fact = (k, v) => v ? `<div class="rec-fact"><dt>${k}</dt><dd>${v}</dd></div>` : '';
  // 那一轮还是那场对话：看地址是自动任务的一轮还是对话页
  const goName = href => /^\/live\/chat\//.test(href) ? `${HOST[(new URL(href, location.origin).searchParams.get('id') || '').split(':')[0]] || ''} 那场对话`.trim() : '那一轮';
  const titleOf = d => T(d.plain_title) ? d.plain_title : T(d.title) ? d.title : d.text;
  const positive = n => Number.isInteger(n) && n > 0;
  const repoWork = d => d.activity === 'repo_cleanup' || ['repo_cleanup', 'repo_checked'].includes(outcomeOf(d));
  const faultOf = d => !repoWork(d) && (T(d.registered_by) === '自动修理' || T(d.registered_by_text) === '自动修理' || /^auto-/.test(String(d.id || '')));

  // 左上照定稿图是面包屑“实况 › AI 自动任务账本 › 这件”（主控 04:5x 定）；点“AI 自动任务账本”回账本页原来的位置
  for (const a of document.querySelectorAll('.iss-crumb a')) a.href = route(a.getAttribute('href'));
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  // 旧的轮次链接还指向对话。在账本上先辨明去处，让浏览器能把这一页的画面直接带到那一轮。
  // 返回页可能还在加载，等到 pagehide 才取消就晚了。每次点开的提示也标识这次选择。
  let stepNote;
  function cancelStep() {
    stepNote?.remove();
    stepNote = null;
  }
  // 等点击落定才撤提示，按下时撤会挪动后面的链接。滚动后原地保存阅读位置也会触发 navigate。
  window.addEventListener('click', cancelStep, true);
  window.addEventListener('auxclick', cancelStep, true);
  window.navigation?.addEventListener('navigate', e => {
    if (!e.destination.sameDocument || e.destination.url !== location.href || e.navigationType !== 'replace') cancelStep();
  });
  window.addEventListener('pagehide', cancelStep);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelStep(); });
  $('steps').addEventListener('click', async e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const href = new URL(a.href), chat = href.searchParams.get('id');
    if (href.origin !== location.origin || href.pathname !== '/live/chat/' || !chat || a.target && a.target !== '_self') return;
    e.preventDefault();
    const note = stepNote = document.createElement('span');
    note.className = 'iss-why';
    note.innerHTML = ' · ' + U.busyHtml();
    a.after(note);
    const result = await window.Live.get(`chats/${encodeURIComponent(chat)}`).catch(() => null);
    if (stepNote !== note) return;
    if (!a.isConnected || a.href !== href.href || !note.isConnected) return cancelStep();
    const { data, meta = {} } = result || {}, { status } = meta;
    const absent = status === 410 || status === 404 && meta.withdrawn;
    if (!data?.id || data.q === 'warming' || meta.source !== 'fallback' && (status >= 400 || result.readFailed || result.warming)) {
      note.setAttribute('role', 'status');
      note.textContent = absent ? ' · 没有找到这场对话' : status === 403 ? ' · 这部分只对本人开放' : ' · 这次没打开，再点链接重试';
      return;
    }
    const [type, run] = Array.isArray(data.automation_run) ? data.automation_run : [];
    const known = typeof type === 'string' && type && typeof run === 'string' && run &&
      (result.viewer?.kind === 'owner' || data.content_locked !== true);
    cancelStep();
    location.assign(known ? route(R.runHref({ category: type, run_id: run })) : a.href);
  });

  const bar = U.topbar({ ask: () => item ? `请看实况 AI 自动任务账本里的这一件 ${item.id}（${T(titleOf(item))}），用大白话说明它现在到哪一步、在等什么。` : '' });
  L.add(hero);
  const heroRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(2), name: '这件事' });
  const restRead = U.reading($('rest'), { ghost: U.ghost.rows(4), slow: false, retry: true, name: '这件事的经过' });

  // 现在是哪一种：了结了（修好、已恢复、定了不修、转给你）、欠着（AI 在修的或到点还没了结的）、放着（等约好的日子或某个结果）
  function stateOf(d) {
    const out = outcomeOf(d);
    if (!d.state && SETTLED[out]) return { closed: true, out, label: out === 'to_owner' ? `转给${you()}` : SETTLED[out], level: out === 'fixed' || out === 'recovered' ? 'green' : 'gray' };
    const due = d.overdue === true || timed(d.next_at) && ms(d.next_at) <= Date.now();
    const late = !d.running && due;
    const owed = d.group === 'owed' || d.group !== 'parked' && (d.running || d.state === 'working' || late);
    return { group: owed ? 'owed' : 'parked', due, late, label: owed ? '欠着' : '放着', level: late ? 'blue' : owed ? 'green' : 'gray' };
  }

  // 旧账有的只留下调用起止，整轮没有结束字段。正在办要能对上这一轮。
  function roundStatus(d, r) {
    if (timed(r.end_at)) {
      const host = { failed: '这轮执行失败', paused: '这轮已暂停', interrupted: '这轮中断', stalled: '这轮没跑完', deferred: '这轮暂缓', unclaimed: '没人接手', unrouted: '项目无人接手' };
      return host[r.execution] || (r.verdict === 'waiting_verify' ? '等下次运行核实'
        : r.kind === 'verify' && !r.verdict ? '这轮没有验收结论' : '');
    }
    if (r.id != null && d.running?.round_id === r.id ||
        r.status === 'running' && !r.stale && r.q !== 'stale') return '正在办';
    if (!r.kind && r.ai_calls?.length && r.ai_calls.every(c => timed(c.end_at))) return '这次 AI 调用已结束';
    return '已开始，没读到结束记录';
  }

  function dueStatus(d, nextAt) {
    const since = t => timed(t) && ms(t) >= ms(nextAt);
    const followed = d.rounds?.some(r => since(r?.at) || since(r?.end_at)) || d.checks?.some(c => since(c?.at));
    if (followed) return '已有跟进，还没了结';
    return d.running ? '这件事正在办' : '到点了，还没读到复查记录';
  }

  // 每看一次（待本人定的 A：每一轮都列一行）：自动修理那几件按每一轮列（修理、验收各一行，写型号档位，点进那一轮）；AI 约好的事每一轮就是到点去看一次。
  // 并入同一轮的核对记录时，直接用这一轮的详情地址。
  // 后台“经过”里另有的一步（没修好、先放着、了结）同一时刻有那一轮的，挂在那一轮的“修理”“验收”后面；没有的才另补一行。每次写的话常把前几次的也带着，只摆这一次新写的那一行，其余收着。
  // 对话被藏的那一轮（visitor_labels.conversation 是 hidden）：本人版挂“访客看不到”；访客版时刻、型号档位照给，那一轮的页后台给了链接就照给，原位写后台给的原因。
  function steps(d, repair) {
    const rows = [];
    const rounds = (Array.isArray(d.rounds) ? d.rounds : []).filter(r => r && (timed(r.end_at) || timed(r.at)));
    // 修理、验收的小签只给自动修理那几件；AI 约好的事每一轮都是到点去看一次，不写“修理”。访客版那一轮的字被藏（只剩“仅本人可见”）就不写字，原因写在下面
    for (const r of rounds) rows.push({ at: r.end_at || r.at, start: r.at || r.end_at, round: true, kind: repoWork(d) && r.kind === 'repair' ? '处理仓库' : repair ? KIND[r.kind] || '' : '', status: roundStatus(d, r), outcome: r.verdict, execution: r.execution,
      text: (t => /^仅本人可见[。.]?$/.test(T(t)) ? null : t)(r.deliverable ?? r.summary),
      who: [r.actual_model || r.executor, r.actual_effort || r.requested_effort].filter(Boolean).join(' · '), href: site(r.source_href), why: r.source_unavailable_reason, tag: hiddenTag(r) });
    const roundOf = t => rows.filter(r => r.round && ms(t) >= ms(r.start) - 2000 && ms(t) <= ms(r.at) + 600000)
      .sort((a, b) => Math.abs(ms(a.at) - ms(t)) - Math.abs(ms(b.at) - ms(t)))[0];
    for (const c of Array.isArray(d.checks) ? d.checks : []) if (c && timed(c.at)) {
      const chat = site(c.source_href), own = site(c.run_href), who = [c.model, c.effort].filter(Boolean).join(' · '), hit = roundOf(c.at);
      if (hit) {
        hit.who ||= who;
        if (!hit.href && (own || chat) || own && /^\/live\/chat\//.test(hit.href)) Object.assign(hit, { href: own || chat, why: c.source_unavailable_reason });
        hit.checkAt = c.at;
        continue;
      }
      rows.push({ at: c.at, text: c.text, kind: '', who, href: own || chat, why: c.source_unavailable_reason });
    }
    const hits = t => x => x && Math.abs(ms(x) - ms(t)) < 2000, near = t => rows.some(r => [r.at, r.checkAt].some(hits(t)));
    const start = timed(d.accepted) && history.find(e => e && hits(d.accepted)(e.at)
      && (e.event === 'Add' || /^(开始|登记)/.test(e.label || '')));
    for (const e of history) if (e && timed(e.at)) {
      if (e === start) continue;
      const out = outcomeOf(e), kind = SETTLED[out] ? (out === 'to_owner' ? `转给${you()}` : SETTLED[out]) : STEP[out] || '';
      // 同一时刻那一轮已经有一行：不另起一行，这一步的结果（先放着、修好了……）挂在那一轮“修理”“验收”后面
      const own = rows.find(r => r.round && [r.at, r.checkAt].some(hits(e.at)));
      if (own) {
        if (kind && kind !== own.kind && !own.step) {
          own.step = own.status && ['fixed', 'recovered'].includes(out) ? '事项' + kind : kind;
          if (!own.status && !own.outcome) own.outcome = out;
        }
        continue;
      }
      if (near(e.at)) continue;
      rows.push({ at: e.at, text: e.outcome_text ?? e.text, kind, outcome: out,
        who: '', href: site(R.runHref(e.automation_run)) || site(e.source_href), why: e.source_unavailable_reason, tag: hiddenTag(Array.isArray(e.rounds) ? e.rounds[0] : null) });
    }
    if (timed(d.accepted)) {
      const href = site(d.registered_by_href) || site(start?.source_href);
      rows.push({ at: d.accepted, kind: '开始', href, linkLabel: repair && href?.startsWith('/live/automation/run/') ? '自动修理那一轮' : '',
        why: d.registered_by_unavailable_reason ?? start?.source_unavailable_reason });
    }
    const closed = d.owner_closed;
    if (timed(closed?.at)) {
      const note = typeof closed.text === 'string' && closed.text.trim();
      rows.push({ at: closed.at, kind: '卡关了', text: (closeReason(closed.kind) || '已关') + (note ? `：${note}` : '') });
    }
    return rows.sort((a, b) => ms(a.at) - ms(b.at));
  }
  // 本人版：那一轮的对话访客看不到，原位挂“访客看不到”（访客版不挂）
  const hiddenTag = r => r && viewer === 'owner' ? U.visitorLabel(r, 'conversation', '这一轮的对话', viewer) : '';
  function stepText(v) {
    if (v == null) return '';
    if (typeof v !== 'string') return keepWords(F(v, '这一次做了什么'));
    const lines = v.split('\n').map(s => s.trim()).filter(Boolean);
    const tail = keepWords(esc(lines.at(-1)).replace(/\p{Script=Han}{5,8}[。！？]$/u, '<span class="live-unit">$&</span>'));
    if (lines.length < 2) return tail;
    return `${tail}<details class="iss-more" data-fold-anchor><summary>前面写的 ${esc(lines.length - 1)} 段</summary>${lines.slice(0, -1).map(s => `<p>${keepWords(esc(s))}</p>`).join('')}</details>`;
  }

  // 单件只改原件上的开关。写口已复读，详情下一版出来前先用它确认的结果。
  const notices = P.settingNotices();
  let savedMode = null;
  function switchMode(d) {
    if (d.commitment?.can_change !== true) return null;
    const mode = savedMode || d.commitment.mode;
    return mode === 'on' || mode === 'off' ? mode : null;
  }
  function switchButton(d, closed, repair) {
    const owner = viewer === 'owner', mode = switchMode(d);
    if (closed || repair || (owner ? !mode : !['waiting', 'working', 'deferred'].includes(d.state))) return '';
    // 公开读数只有等待说明，不带本人开关。这里仅用它选按钮文字。
    const resume = owner ? mode === 'off' : T(d.wait?.text).startsWith('这件约定已暂停');
    const label = resume ? '恢复这一件' : '只停这一件';
    const access = owner ? '' : ` data-need-trusted="${label}"`;
    const busy = notices.waiting(d.id) ? ' disabled aria-busy="true"' : '';
    return `<button type="button" class="btn iss-switch" data-mode="${resume ? 'on' : 'off'}"${access}${busy}><i aria-hidden="true"></i>${label}</button>`;
  }
  $('three').addEventListener('click', async e => {
    const button = e.target.closest('.iss-switch');
    if (!button || !item || notices.waiting(item.id)) return;
    if (viewer !== 'owner') return window.TrustModal.show();
    const target = item.id, mode = button.dataset.mode, current = switchMode(item);
    if (!current || mode === current) return;
    notices.start(target);
    render();
    const reply = await window.Live.automationSetting({ operation: 'commitment-mode', id: target, value: { mode } })
      .catch(() => ({ status: 'unknown' }));
    if (viewer !== 'owner' || item?.id !== target) return notices.clear();
    if (reply.status === 'saved' && reply.current?.mode === mode) {
      savedMode = mode;
      notices.finish('ok', mode === 'off' ? '只停了这一件，不影响已经开始的任务' : '已恢复这一件');
    } else if (reply.error === 'cockpit_owner_required') notices.clear();
    else notices.finish('fail', reply.message || '还没确认存上，请再点一次');
    render();
  });

  function render() {
    const d = item, s = stateOf(d), st = U.status({ level: s.level });
    hero.classList.remove('is-unavailable');
    const title = titleOf(d);
    const head = part('head');
    // 这件事对外换了说法的标题后面挂“对外换了说法”（两版都挂，M930）；本人版访客看不到的挂“访客看不到”
    const shownTitle = publicHtml(F(title, '这件事'), viewer);
    const titleText = document.createElement('template');
    titleText.innerHTML = shownTitle;
    document.title = `${titleText.content.textContent.trim() || '账本一件'} · 实况`;
    U.html(head, `<span class="head__lead">${keepTitleWords(shownTitle)}</span>${(t => t ? ` ${t}` : '')(U.visitorLabel(d, ['$', 'title', 'plain_title', 'text'], '这件账本事项的标题', viewer))}`);
    head.classList.toggle('is-long', [...T(title)].length > 40);

    // 状态一行：灯和欠着／放着 · 在等什么（和“接下来”那句一样时不重复）· 下次几点看 · 第几次看
    const limit = positive(d.check_limit) ? d.check_limit : null, looked = Number.isInteger(d.check_count) ? d.check_count : null;
    const [shownLimit, limitAt] = P.reading(readings, 'check-limit', limit, at);
    const full = looked != null && limit != null && looked >= limit;
    const repair = T(d.registered_by) === '自动修理' || T(d.registered_by_text) === '自动修理';
    const active = !s.closed && (d.running?.href || d.running?.round_id);
    const claimed = !active && d.state === 'working' && /^AI\s*已接手。?$/.test(T(d.fixer?.text));
    const waitOf = (active || claimed) && d.fixer?.text ? d.fixer : d.wait?.text ? d.wait : d.park;
    const mode = switchMode(d);
    const paused = !s.closed && !repair && (mode === 'off' || !mode && T(d.wait?.text).startsWith('这件约定已暂停'));
    const wait = paused && mode || savedMode && d.commitment?.mode === 'off' ? null
      : waitOf?.text ?? (d.wait?.kind === 'wait_claim' ? '等 AI 接手' : null);
    // 在等什么这句对外换了说法的，原位挂“对外换了说法”（两版都挂，M930；“接下来”那格是同一句时也挂）
    const waitTag = (t => t ? ` ${t}` : '')(waitOf ? U.visitorLabel(waitOf, ['$', 'text'], '这件事正在等什么', viewer) : '');
    // 看满次数不代表已经了结。自动修理仍可另有核对安排，约定的旧日期只作原定时间。
    const nextAt = !s.closed && !paused && timed(d.next_at) ? d.next_at : null;
    const original = full && !repair;
    const reason = T(wait) && T(wait) !== '等约好的时间再看。' ? wait : null;
    const pending = reason || (active ? '正在办' : repair || d.state === 'working' ? '账本还没有这次的处理结果' : '等 AI 判结局');
    const showPending = full && (original || !nextAt || reason) || !active && d.state === 'working' && !nextAt;
    const next = s.closed ? null : paused ? (mode ? '这件约定已暂停，恢复后接着做。' : d.wait.text)
      : savedMode === 'on' && !T(d.story?.next) ? '这件约定已恢复。'
      : showPending ? pending : d.story?.next ?? wait;
    const nextLabel = s.due || original ? '原定' : full ? '下次核对' : '下次';
    const look = nextAt ? `<span>${nextLabel} ${clock(nextAt)}${full ? '' : ' 看'}</span>` : '';
    const nth = s.closed || looked == null ? '' :
      `${nextAt && !full ? `第 ${esc(looked + 1)} 次看` : `看过 ${esc(looked)} 次`}${shownLimit == null ? '' : `，最多 ${esc(shownLimit)} 次${P.readingNote(limitAt)}`}`;
    // “等约好的时间再看”和后面“下次几点看”是一回事，有钟点时不写这半句
    const dateOnly = (d.park?.kind || d.wait?.kind) === 'wait_date' && nextAt;
    const bits = [`${st.lamp}<b>${esc(s.label)}</b>`, !dateOnly && T(wait) && nodot(T(wait)) !== nodot(T(next)) && F(nodot(wait), '在等什么') + waitTag, look, nth,
      active && d.running.href && go(d.running.href, '正在办')].filter(Boolean);
    put(part('state'), bits.map(b => `<span>${b}</span>`).join('')); part('state').hidden = false;
    L.tone(hero, st.tone);

    // 谁几点记下：自动修理查出来的写第一次发现的时刻，AI 约好的写记下的时刻
    const who = T(d.registered_by_text) && T(d.registered_by_text) !== '登记人未记下' ? d.registered_by_text : T(d.registered_by) ? d.registered_by : '';
    const born = repair && timed(d.first_at) ? d.first_at : timed(d.accepted) ? d.accepted : d.first_at;
    const src = [timed(born) && `${who ? `${F(who, '谁记的')} ` : ''}${clock(born)} ${repair ? '查出来记下' : '记下'}`,
      s.closed && timed(d.at) && `${clock(d.at)} ${s.out === 'to_owner' ? s.label : s.out === 'handed_off' ? '原单转交，是否解决看接手记录' : '了结'}`].filter(Boolean);
    put(part('src'), src.join(' · ')); part('src').hidden = !src.length;

    // 三格
    let what = d.story?.what ?? d.progress_summary ?? d.outcome_text ?? d.text;
    // 只用同一件、同一结案时刻的交付，旧轮次的结果不能顶替这次结论。
    if (s.closed && T(what) === '旧记录留了这轮的结论，没有写下做法或交付。') {
      const exact = (d.rounds || []).filter(r => timed(r?.end_at) && ms(r.end_at) === ms(d.at) && T(r.deliverable) && !/^仅本人可见[。.]?$/.test(T(r.deliverable)));
      if (exact.length === 1) what = exact[0].deliverable;
    }
    const cells = [['发生了什么', what], ['有什么影响', d.story?.impact], ['接下来', next, switchButton(d, s.closed, repair)]]
      .filter(([, v, button]) => T(v) || button);
    $('three').style.setProperty('--cells', String(Math.max(1, cells.length)));
    put($('three'), cells.map(([h, v, button]) => {
      const title = `<h2>${h}</h2>`;
      const text = T(v) ? `<p>${keepWords(F(v, h))}${h === '接下来' && waitTag && nodot(T(v)) === nodot(T(wait)) ? waitTag : ''}</p>` : '';
      return `<section class="dossier-card glass iss-cell">${button ? `<div class="iss-next">${title}${button}</div>` : title}${text}</section>`;
    }).join(''));

    // 每看一次
    const rows = steps(d, repair), isChat = h => /^\/live\/chat\//.test(h || ''), anyChat = rows.some(r => isChat(r.href)), anyRun = rows.some(r => r.href && !isChat(r.href));
    const row = r => {
      const failed = ['not_fixed', 'not_done'].includes(r.outcome) || ['failed', 'interrupted', 'stalled'].includes(r.execution);
      const passed = !repoWork(d) && ['fixed', 'recovered'].includes(r.outcome) && (!r.round || !r.status && r.execution === 'completed');
      const dotKind = failed ? 'bad' : passed ? 'done' : 'neutral';
      const repeated = r === rows.at(-1) && cells.some(([, v]) => nodot(T(r.text)) === nodot(T(v)));
      const meta = [r.who && esc(r.who), r.href && go(r.href, r.linkLabel || goName(r.href)), r.tag, T(r.why) && `<span class="iss-why">${F(r.why, '为什么打不开')}</span>`].filter(Boolean).join(' · ');
      const time = r.kind === '卡关了' ? cardStamp(r.at) : when(r.at);
      const status = r.status ? `<span class="iss-kind"${r.status === '正在办' ? ' data-live' : ''}>${esc(r.status)}</span>` : '';
      return `<li class="run iss-step" data-dot="${dotKind}"><div class="run__main"><p><b class="iss-when">${esc(time)}</b>${r.kind ? `<span class="iss-kind">${esc(r.kind)}</span>` : ''}${r.step ? `<span class="iss-kind">${esc(r.step)}</span>` : ''}${status}${repeated ? '' : stepText(r.text)}</p>${meta ? `<p class="iss-meta">${meta}</p>` : ''}</div></li>`;
    };
    const prefix = full || s.due ? `${nextLabel} ` : '';
    const nextRow = s.closed || paused || full && !nextAt ? ''
      : nextAt ? `<li class="run iss-step" data-dot="${s.late ? 'late' : 'next'}"><div class="run__main"><p><b class="iss-when">${prefix}${esc(when(nextAt))}</b>${!full && looked != null ? `第 ${esc(looked + 1)} 次看 · ` : ''}${original ? '' : s.due ? dueStatus(d, nextAt) : '还没到时间'}</p></div></li>`
      : T(wait) && !d.running && !claimed ? `<li class="run iss-step" data-dot="next"><div class="run__main"><p>下一次：${F(wait, '在等什么')}</p></div></li>` : '';
    const html = rows.map(row).join('') + nextRow;
    put($('steps'), html || `<li class="run run--empty"><p class="run__none">${positive(looked) ? `看过 ${esc(looked)} 次，这份记录里没有每次的经过。` : '还没看过。'}</p></li>`);
    $('looks').hidden = false;
    const foot = $('steps-foot');
    foot.textContent = rows.some(r => r.href) ? `每一轮就是那一轮 AI 的对话，点“${anyChat && anyRun ? '那一轮 ›”“那场对话' : anyChat ? '那场对话' : '那一轮'} ›”看它说了什么、做了什么。` : '';
    foot.hidden = !foot.textContent;

    // 右边三张小卡
    const side = [repeatCard(d), sourceCard(d), factsCard(d, s, repair, who, born), rawCard(d)].filter(Boolean);
    put($('side'), side.join(''));
    $('grid').dataset.shape = side.length ? 'two' : 'main';
    heroRead.done(); restRead.done();
    if (first) { first = false; requestAnimationFrame(() => L.lightUp([hero])); }
  }

  // 先取单件的当前故障次数。老读口缺这项时，可用账本里同一件的数补齐。
  const hasWindowCount = d => Number.isInteger(d.faults_in_window) || Number.isInteger(d.broken_30d);
  const faults = d => hasWindowCount(d) ? d : repeat ?? d;
  function repeatCard(d) {
    if (!faultOf(d)) return '';
    const card = body => `<section class="dossier-card glass iss-side iss-repeat"><h2>反复出现</h2><p>${keepWords(body)}</p>${basisOf(d)}</section>`;
    const f = faults(d), windowDays = policy?.repeat_window_days;
    const newCount = Number.isInteger(d.faults_in_window) ? d.faults_in_window : null;
    const range = positive(windowDays) ? `近 ${esc(windowDays)} 天` : newCount != null ? '当前统计期内' : '近 30 天';
    // 这里只解释判定规则，已转交的按原单事实显示。
    const rule = esc(`${range === '当前统计期内' ? '统计期内' : range}修好又坏、隔天又出，或两次确认恢复后又坏，仍有故障、没人接手也没定好处理办法时，先停下普通修理和例行复查。AI 先核对前后两次的原因。证据不足就等 AI 复核，${you()}不用答。原因不同就从第一轮重修，确认原因相同才发卡请${you()}选撤掉、换做法还是接受。一直失败或重复上报同一份回执不算复发。别的要${you()}定、亲手做或补只有${you()}知道的，照常转给${you()}。`);
    const reopen = Number.isInteger(d.reopen_count) ? d.reopen_count : f.reopen_count;
    const once = repeat === null && positive(windowDays) && !Number.isInteger(reopen);
    const n = newCount ?? (Number.isInteger(f.broken_30d) ? f.broken_30d : once ? 1 : null);
    const dates = (f.broken_at || []).filter(timed);
    const lastAt = dates.at(-1) || f?.last_at;
    const text = n != null ? `${range}坏了 ${esc(n)} 次${n > 0 && timed(lastAt) ? `，<span class="live-unit">最近一次</span> ${clock(lastAt)}` : ''}`
      : Number.isInteger(reopen) ? reopen > 0 ? `修好以后又出现过 ${esc(reopen)} 次` : '修好以后没再出现过' : null;
    const [said, old] = P.reading(readings, 'faults', text, at);
    const handed = f?.handed_to_owner ? `已转给${you()}${site(f.owner_href) ? ` ${go(f.owner_href, '看那张卡')}` : ''}。` : rule;
    return card(`${said ?? '故障次数 —'}${P.readingNote(old)}。${handed}`);
  }
  // 坏了几次的依据（后台 broken_basis，一句话）和误判：近 30 天当时判了坏、现在不算的次数（misjudged_30d），
  // 单件回包给原记录（misjudged_records：时刻、当时记的、为什么不算、那一轮），收在“另有 N 次是误判”里，点开看。后台没给就什么都不写
  function basisOf(d) {
    const f = faults(d);
    const pick = key => f?.[key] ?? d[key];
    const basis = T(pick('broken_basis')), n = Number.isInteger(pick('misjudged_30d')) ? pick('misjudged_30d') : misjudged.length || 0;
    const rows = misjudged.filter(r => r && (timed(r.at) || T(r.summary)));
    const line = basis ? `<p class="iss-basis">怎么算坏：${F(nodot(pick('broken_basis')), '怎么算坏')}。</p>` : '';
    if (!n) return line;
    const head = `另有 ${esc(n)} 次是误判，没算进去`;
    if (!rows.length) return `${line}<p class="iss-basis">${head}。</p>`;
    const row = r => `<li><p><b class="iss-when">${esc(when(r.at))}</b>${T(r.summary) ? F(r.summary, '当时记的') : ''}</p>${T(r.why) || site(r.href) ? `<p class="iss-meta">${[T(r.why) && `不算：${F(r.why, '为什么不算')}`, site(r.href) && go(r.href, goName(r.href))].filter(Boolean).join(' · ')}</p>` : ''}</li>`;
    const records = `<ol>${rows.map(row).join('')}</ol>`;
    if (!U.shouldFold(rows.length)) return `${line}<p class="iss-basis">${head}。</p><div class="iss-more iss-misjudged">${records}</div>`;
    return `${line}<details class="iss-more iss-misjudged" data-fold-anchor><summary class="iss-go live-disclosure">${head}<span aria-hidden="true">›</span></summary>${records}</details>`;
  }
  // 来源：记下这件事的那场对话；没有对话的写后台给的原因（自动修理自己查出来的那句）
  function sourceCard(d) {
    const sc = d.source_conversation && typeof d.source_conversation === 'object' ? d.source_conversation : null;
    if (!sc) return '';
    const host = HOST[String(sc.host || '').toLowerCase()] || '';
    const hasLink = sc.available && site(sc.href);
    const body = hasLink ? go(sc.href, `${host ? `${esc(host)} · ` : ''}${T(sc.title) ? F(sc.title, '对话标题') : '那场对话'}`) : T(sc.unavailable_reason) ? F(sc.unavailable_reason, '来源') : '';
    const tag = hasLink ? U.visitorLabel(sc, 'href', '这场来源对话的链接', viewer) : '';
    const note = hasLink && T(sc.note) ? `<small class="iss-source-note">${F(sc.note, '来源说明')}</small>` : '';
    return body ? `<section class="dossier-card glass iss-side"><h2>来源</h2><p${tag ? ' class="iss-source-tagged"' : ''}>${keepWords(body)}${tag ? ` ${tag}` : ''}${note}</p></section>` : '';
  }
  // 这件事：谁记的（点进记下它的那场对话或那一轮）、记下、谁在修、怎么算办完、属于哪一类、关联的项目和卡
  function factsCard(d, s, repair, who, born) {
    // 谁记的：后台给了那一轮的地址就点得进去（对话被藏的那一轮访客也打得开）；后台给了原因（如“这一轮的对话仅本人可见。”）照字写在下面；
    // 本人版：记下它的那一轮对话访客看不到，挂“访客看不到”
    const reg = site(d.registered_by_href);
    const regRound = reg ? [...(Array.isArray(d.rounds) ? d.rounds : []), ...history.flatMap(e => Array.isArray(e?.rounds) ? e.rounds : [])].find(r => r && site(r.source_href) === reg) : null;
    const whoHtml = who ? `${reg ? go(reg, F(who, '谁记的')) : F(who, '谁记的')}${hiddenTag(regRound) && ` ${hiddenTag(regRound)}`}${T(d.registered_by_unavailable_reason) ? `<small>${F(d.registered_by_unavailable_reason, '为什么打不开')}</small>` : ''}` : '';
    const fixer = d.running?.href ? go(d.running.href, '正在办') : d.running && T(d.fixer?.text) ? F(d.fixer.text, '谁在修') : '';
    const kind = repair ? ['auto-repair', '自动修理'] : ['ai-commitments', 'AI 约好的事'];
    const belong = `${go('/live/automation/', '自动任务')} <span class="live-unit">${go(R.listHref({ category: kind[0] }), R.categoryName(kind[0], viewer) || kind[1])}</span>`;
    const project = typeof d.project_name === 'string' && d.project_name && d.project ? go(`/live/project/?id=${encodeURIComponent(d.project)}`, esc(d.project_name)) : '';
    const closed = d.owner_closed, stamp = timed(closed?.at) ? ` ${cardStamp(closed.at)}` : '';
    const reason = closeReason(closed?.kind);
    const cardText = closed ? `那张卡${stamp} 关了${reason ? `（${reason}${closed.kind === 'ai_closed' ? `，不用${you()}管了` : ''}）` : ''}`
      : `已放进等${you()}的事`;
    const handoff = s.out === 'handed_off' && typeof d.evidence_ref === 'string' && d.evidence_ref.startsWith('/live/') && !d.evidence_ref.includes('\\') ? d.evidence_ref : '';
    const detail = s.out === 'not_worth' || s.out === 'handed_off' ? [d.repair_summary, d.outcome_text, d.reason].find(v => T(v)) : null;
    const result = handoff ? go(handoff, esc(s.label)) : esc(s.label);
    const rows = [
      fact('谁记的', whoHtml),
      fact('记下', timed(born) ? esc(when(born)) : ''),
      fact('AI 接手', repair && timed(d.accepted) && d.accepted !== born ? esc(when(d.accepted)) : ''),
      fact('重开次数', Number.isInteger(d.reopen_count) ? esc(d.reopen_count) : ''),
      fact('谁在修', fixer),
      fact('怎么算办完', T(d.done_when) ? F(d.done_when, '怎么算办完') : ''),
      fact('结局', s.closed ? result + (detail ? ` · ${F(detail, '结局说明')}` : '') + (site(d.owner_href) ? ` ${go(d.owner_href, esc(cardText))}` : '') : ''),
      fact('属于', belong),
      fact('项目', project),
      fact('关联任务', T(d.task_name) ? F(d.task_name, '关联任务') : ''),
    ].join('');
    return `<section class="dossier-card glass iss-side"><h2>这件事</h2><dl class="rec-facts iss-facts">${rows}</dl></section>`;
  }

  function rawCard(d) {
    const raw = F(d.text ?? (d.rewrite === 'pending' ? d : null), '事项')
      .replace(/<[^>]+>|数据/g, word => word === '数据' ? '<span class="live-unit">数据</span>' : word);
    const rows = fact('原文', raw) + fact('最近更新', timed(d.changed) ? esc(when(d.changed)) : '');
    if (!rows) return '';
    return `<details class="dossier-card dossier-card--raw glass" id="raw" data-fold-anchor${$('raw')?.open ? ' open' : ''}>
      <summary class="dossier-card__title dossier-fold live-disclosure"><span class="dossier-icon" data-icon="raw" aria-hidden="true"></span><span class="iss-nowrap">原始记录</span>
        <span class="live-unit" style="margin-inline-start:auto"><span class="disclosure-closed">展开看原始记录全文</span><span class="disclosure-open">收起</span> <span class="dossier-fold__chev" style="display:inline-block" aria-hidden="true">›</span></span></summary>
      <dl class="rec-facts">${rows}</dl>
      <button type="button" class="more" data-close-raw>收起 <span class="more__chev" aria-hidden="true">‹</span></button></details>`;
  }
  $('side').addEventListener('click', e => {
    const summary = e.target.closest('[data-close-raw]')?.parentElement.querySelector('summary');
    if (!summary) return;
    summary.click();
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });

  // 单件的现行读口已带齐时，省掉对账本列表的补读。
  async function loadRepeat() {
    if (repeatAsked || !item || !faultOf(item) || hasWindowCount(item) && policy) return;
    repeatAsked = true;
    const want = item, kind = viewer;
    const r = await window.Live.get('ledger', null).catch(() => null);
    if (item !== want && item?.id !== want.id || kind !== viewer) { repeatAsked = false; return; }
    policy ??= r?.data?.policy;
    const repeats = r?.data?.repeat_fixes, rows = repeats?.items;
    repeat = Array.isArray(rows) && !repeats.missing
      ? rows.find(x => x && (x.id === item.id || x.issue && x.issue === item.issue)) ?? null : undefined;
    if (item) render();
  }

  // 定了说法（不在账上、读不到、没权限）以后，读数状态再报一遍也不把这句盖回“这件事暂时读不到”；真读到这一件再照常画
  let ended = false;
  function empty(message, detail = '') {
    ended = true; delete hero.dataset.updating;
    const head = part('head'), src = part('src');
    U.html(head, `<span class="head__lead">${keepTitleWords(esc(message).replace(/\b\d{1,2}-\d{2} \d{2}:\d{2}\b/g, '<span class="iss-nowrap">$&</span>'))}</span>`);
    head.classList.toggle('is-long', Boolean(detail) && [...message].length > 40);
    U.html(src, detail); src.hidden = !detail; part('state').hidden = true;
    $('rest').hidden = true; L.tone(hero, 'gray'); heroRead.done(); restRead.done(); L.lightUp([hero]);
  }
  // 访客版读口撤回（503 live_publication_revoked，访客版正在重新生成）：这一件旧的标题、状态、三格、经过、右栏全清，
  // 更新提示仍在这件事的封面内，用实况共用的重读样子；读口恢复后 data() 照常画回。
  const UPDATING = '这件事的访客版整理好后会自动显示。';
  function updating() {
    if (ended === UPDATING) return;
    ended = UPDATING; item = at = null; history = []; misjudged = []; policy = repeat = undefined; repeatAsked = false;
    readings.clear();
    document.title = '账本一件 · 实况';
    U.html(part('head'), `<span class="head__lead">${UPDATING}</span>`);
    part('head').classList.remove('is-long');
    for (const name of ['state', 'src']) { U.html(part(name), ''); part(name).hidden = true; }
    for (const key of ['three', 'steps', 'side']) U.html($(key), '');
    $('steps-foot').textContent = ''; $('steps-foot').hidden = $('looks').hidden = $('rest').hidden = true;
    hero.dataset.updating = '';
    L.tone(hero, 'gray'); heroRead.done(); restRead.done(); L.lightUp([hero]);
  }

  let checkedViewer = false;
  const readBody = s => {
    const waiting = !s.offline && s.data?.q === 'warming';
    const reading = waiting ? { ...s, phase: 'wait' } : s;
    heroRead.set(reading); restRead.set(reading);
    return heroRead.phase;
  };
  if (!id) empty('没有说是哪一件');
  else window.Live.watch(`ledger/${encodeURIComponent(id)}`, null, {
    phase(s) { if (!item && !ended && !s.readFailed && s.phase !== 'gone') readBody(s); },
    data(d, meta) {
      const kind = meta.viewer?.kind || 'public';
      if (kind !== viewer && item && (!d?.item?.id || d.q === 'warming')) { item = null; empty(U.waitWord); ended = false; }
      if (kind !== viewer) { viewer = kind; policy = undefined; repeat = undefined; repeatAsked = false; readings.clear(); }
      if (!d?.item?.id || d.q === 'warming') return;
      savedMode = null;
      if (item?.id && item.id !== d.item.id) readings.clear();
      $('rest').hidden = false; ended = false; delete hero.dataset.updating;
      at = meta.at || d.at || null; item = d.item; policy = d.policy ?? policy; history = Array.isArray(d.history) ? d.history : [];
      misjudged = Array.isArray(d.misjudged_records) ? d.misjudged_records : Array.isArray(d.item.misjudged_records) ? d.item.misjudged_records : [];
      render(); loadRepeat();
    },
    link(s) {
      try {
        const missing = s.meta?.status === 404 ? s.link?.ledger_missing : null;
        const holding = item && at && s.data?.q === 'warming';
        bar?.set(missing?.text || missing?.prefix ? { ...s, data: null, readingAt: null }
          : holding ? { ...s, meta: { ...s.meta, at } } : s);
        L.offline(s.offline);
        if (!s.offline && s.meta?.publicationRevoked) { updating(); heroRead.set(s); return; }
        if ([401, 403, 410].includes(s.meta?.status)) { item = null; readings.clear(); empty(s.meta.status === 410 ? '这件已撤下' : '没有权限读这一件'); return; }
        if (s.meta?.status === 404) {
          item = null; readings.clear();
          // 缺件回包没有 viewer；沿用授权读口核对设备，由 Live 更新版本切换。
          if (!checkedViewer && !window.LiveView?.isPublic()) {
            checkedViewer = true;
            void window.Live.get('access');
          }
          const { text, prefix, target, headline, original_title: originalTitle } = missing ?? {};
          const titleLine = headline && typeof originalTitle === 'string' && [...originalTitle].length > 24;
          const related = target ? (text ? `${esc(prefix)}<br>` : '') +
            go(`/live/issue/?id=${encodeURIComponent(target.id)}`, keepTitleWords(esc(target.title))) +
            U.visitorLabel(target, '$', '换号后的那件', 'owner') : '';
          return empty((titleLine && headline) || text || prefix || '这件暂时打不开',
            [titleLine && `原题：${esc(originalTitle)}`, related].filter(Boolean).join('<br>'));
        }
        if (item) { if (s.offline) render(); return; }
        if (ended) return;
        const phase = readBody(s);
        if (phase === 'gone' || s.readFailed) { empty(U.waitMissing(s.nextAt, '这件的详情暂时没读到，正在重连', true)); ended = false; }
        else if (phase === 'none') { empty(U.waitMissing(s.nextAt, U.fieldText(s.data?.gap, viewer), s.readFailed)); ended = false; }
      } finally {
        const old = !ended && item && at && !s.offline && (s.warming || s.meta?.status >= 500) && !s.meta?.publicationRevoked;
        U.blockNote(hero.querySelector('.card__body'), old && !s.fallbackNote ? { fallbackNote: `截至 ${when(at)}` } : s);
        U.blockNote($('rest'), s);
      }
    },
  });
  P.onWideChange(() => item && render());   // 页面宽跨过 1920 照新宽度重切字（presentation.js onWideChange）
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
