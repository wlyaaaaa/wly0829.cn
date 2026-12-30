// 对话列表和详情共用的字段渲染，以及对话读数。
(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  function field(value, item, parent) {
    const v = value !== null && typeof value === 'object' ? value : { text: value };
    const mark = v.visibility || v.public ? v : item?.visibility || item?.public ? item : parent?.visibility === 'owner' || parent?.public === 'owner' ? parent : {};
    return { ...v, text: v.text != null && v.text !== '' ? v.text : v.value ?? v.text,
      visibility: mark.visibility === 'owner' || mark.public === 'owner' ? 'owner' : mark.visibility || (mark.public === 'rewrite' ? 'rewritten' : undefined),
      public: mark.public, rewrite: v.rewrite ?? item?.rewrite, hidden_what: v.hidden_what ?? item?.hidden_what };
  }
  // 保留内层字段的标记，按实际显示的字数截断。
  function cell(value, label, parent, viewer, limit, card, rawText = false) {
    if (value == null || value === '') return '';
    const v = field(value, value, parent);
    let raw = v.text ?? v.value ?? v.label;
    while (raw && typeof raw === 'object') {
      const inner = field(raw, raw);
      v.hidden ||= inner.hidden;
      v.hidden_block ||= inner.hidden_block;
      if (inner.visibility === 'owner' || !['owner', 'pending'].includes(v.visibility)) v.visibility = inner.visibility ?? v.visibility;
      v.rewrite = inner.rewrite ?? v.rewrite;
      v.hidden_what = inner.hidden_what ?? v.hidden_what;
      raw = inner.text ?? inner.value ?? inner.label;
    }
    // 卡片上私事只在卡上说一次（M1790 前就是这样），本人版逐字段的“访客看不到”只挂在详情里。
    const options = { name: label, kind: viewer, plain: rawText, tag: !card };
    const hidden = v.hidden || v.hidden_block || v.visibility === 'owner' || v.public === 'owner' || /(?:仅本人可见|可信设备可见)$/.test(raw ?? '');
    if (card && viewer === 'public' && hidden) return '';
    if (viewer === 'public' && hidden) return U.fieldHtml({ ...v, text: null, value: null, hidden: true, hidden_what: label }, options);
    if (v.visibility === 'pending' || v.rewrite === 'pending' && !raw) return U.fieldHtml({ ...v, text: null, value: null, hidden_what: label }, options);
    if (raw == null || raw === '') return '';
    const resolved = plain(U.fieldText(raw, viewer)), words = Array.from(resolved);
    const clipped = limit && words.length > limit ? words.slice(0, limit).join('') + '…' : resolved;
    const inherited = viewer === 'owner' && v.visibility === 'owner' && !v.hidden && !v.hidden_block &&
      (parent?.visibility === 'owner' || parent?.public === 'owner' || parent?.content_locked || U.visitorWholeHidden(parent));
    return (card ? '' : label + '：') + U.fieldHtml({ ...v, ...(inherited && {visibility: undefined, public: undefined}), text: clipped, value: clipped }, options);
  }
  const apps = new Map([['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']]);
  const helperSoftware = row => apps.get(row.software) || '';
  function appName(row) {
    const legacy = /^(claude|codex|antigravity):/i.exec(row.id)?.[1].toLowerCase() || row.source;
    return apps.get(Object.hasOwn(row, 'software') ? row.software : legacy) || '';
  }
  const appTag = row => {
    const name = appName(row);
    return name ? '<span class="chat-tag chat-app" data-app="' + name.toLowerCase() + '">' + name + '</span>' : '';
  };
  const contentLocked = (row, viewer) => viewer === 'public' && row?.content_locked === true;
  const contentLock = viewer => U.visitorPrivateTag('计划、思考摘要和回复仅本人可见', viewer);
  function detailReply(row) {
    if (!Object.hasOwn(row, 'latest_reply')) return row.reply;
    return row.reply?.at && row.reply.at === row.latest_reply?.at ? row.reply : row.latest_reply;
  }
  const stageLabel = d => ({ discussing: '讨论', preparing: '准备', working: '在做', 讨论: '讨论', 准备: '准备', 在做: '在做' })[d.stage || d.phase] || '';
  function originLabel({ id, source, dispatched_by }, showApp = true) {
    const dispatch = typeof dispatched_by === 'string' ? dispatched_by : dispatched_by?.kind;
    const app = showApp && appName({ id, source });
    if (dispatch === 'helper' || dispatch === 'session') return [app === 'Antigravity' && app, dispatch === 'helper' ? '帮手' : '别的对话开的'].filter(Boolean).join(' · ');
    if (dispatch === 'schedule' || source === 'scheduled') return '定时任务';
    if (source === 'automation') return '自动任务';
    if (app === 'Antigravity') return app;
    if (source === 'manual') return showApp && (app || id?.startsWith('dispatch:')) ? '本人 · ' + (app || 'Claude') : '本人';
    return apps.has(source) ? '' : '来源没认出';
  }
  function plain(words) {
    return words.replace(/^ {0,3}(?:`{3,}|~{3,}).*$/gm, '')
      .replace(/^ {0,3}(?:#{1,6} +|> +)/gm, '').replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1（$2）')
      .replace(/(\*\*|__|`+)([^\n]+?)\1/g, '$2').trim();
  }
  const states = { running: '在干', waiting: '等本人', queued: '在排队', reconnecting: '在重连', done: '做完了', stopped: '已停止', failed: '出错了', unknown: '进展待确认', ended_unknown: '尚无结束记录' };
  const stepCodes = { completed: 'done', in_progress: 'running', inProgress: 'running' };
  const stepState = p => { const s = p?.status ?? p?.state; return Object.hasOwn(stepCodes, s) ? stepCodes[s] : s; };
  const stepWord = s => s === 'pending' ? '没开始' : Object.hasOwn(states, s) ? states[s] : '进展待确认';
  // M915：后台给了 status_kind（设计第 3 节那 14 类加“做完了”）时，一场对话、一个帮手只认这一套标签。
  // col 是放哪一栏，tone 是标签颜色（薄荷绿 AI 在动、黄要你做、橙停等外部、粉出错、灰紫被叫停或中断、蓝灰停着待定、淡紫做完、灰读不到），
  // verb 是行首时刻后面那两个字（设计第 4 节排序表），label 是后台没给 status_label 时的默认说法。
  const KINDS = {
    running: { col: 'working', tone: 'mint', label: '在干', verb: '起在干' },   // 和卡头“在干”同一个说法（R20，r83 返修第二轮）
    reconnecting: { col: 'working', tone: 'cyan', label: '在重连', verb: '起在重连' },
    queued: { col: 'working', tone: 'slate', label: '排队', verb: '起排队' },
    quota_exhausted: { col: 'stopped', tone: 'orange', label: '额度用完', verb: '起额度用完' },
    login_failed: { col: 'stopped', tone: 'yellow', label: '登录失效 · 等你重登', verb: '起登录失效' },
    waiting_owner: { col: 'waiting', tone: 'yellow', label: '等你回答', verb: '问你' },
    quota_overdue: { col: 'waiting', tone: 'yellow', label: '过了预计恢复点 · 说一句“继续”', verb: '过了恢复点' },
    failed: { col: 'stopped', tone: 'pink', label: '出错停下', verb: '停下' },
    user_stopped: { col: 'stopped', tone: 'violet', label: '你叫停的', verb: '停下' },
    ai_stopped: { col: 'stopped', tone: 'violet', label: 'AI 叫停的', verb: '停下' },
    program_stopped: { col: 'stopped', tone: 'violet', label: '程序停下的', verb: '停下' },
    interrupted: { col: 'stopped', tone: 'violet', label: '被停下了 · 没记下是谁停的', verb: '停下' },
    replied: { col: 'stopped', tone: 'slate', label: '回完了 · 没归档', verb: '停下' },
    unknown: { col: 'stopped', tone: 'gray', label: '进展待确认', verb: '最后记录' },
    side_done: { col: 'archived', tone: 'lilac', label: '做完了', verb: '最后记录' },
    archived: { col: 'archived', tone: 'lilac', label: '做完了', verb: '归档' },
  };
  // 额度窗口：后台给 five_hour | weekly | null（M915 后台 00:04 定）
  const QUOTA_WINDOWS = { five_hour: '5 小时额度', weekly: '本周额度' };
  const quotaWindow = w => Object.hasOwn(QUOTA_WINDOWS, w) ? QUOTA_WINDOWS[w] : '';
  // 带日期的钟点：今天的只写钟点，别的天前面加“11-24”
  const dayClock = at => Number.isFinite(Date.parse(at)) ? [U.date(at) !== U.date(Date.now()) && U.date(at), U.time(at)].filter(Boolean).join(' ') : '';
  const quotaRecovery = at => { const when = dayClock(at); return when ? `预计 ${when} 恢复` : ''; };
  // 访客版把“你”换成“本人”（同全站“等本人回答”的说法）
  const ownerWords = (text, kind) => kind === 'public' && typeof text === 'string' ? text.replace(/等你/g, '等本人').replace(/问你/g, '问本人').replace(/^你叫停/, '本人叫停') : text;
  const withdrawal = (state, name = '这块') => !state?.publicPaused && state?.meta?.withdrawn && state.meta.status === 503
    ? `${name}正在更新访客版，稍后自动补上。` : '';
  const statusKind = (d, includeSideDone = false) => typeof d?.status_kind === 'string' &&
    Object.hasOwn(KINDS, d.status_kind) && (includeSideDone || d.status_kind !== 'side_done') ? d.status_kind : '';
  const activityOnly = row => (statusKind(row, true) || row.state) === 'running' && ['last_event', 'last_activity'].includes(row.sort_at_source);
  function sortVerb(d) {
    if (activityOnly(d)) return '有活动';
    const kind = statusKind(d, true);
    if (kind === 'archived' && d.sort_at_source === 'last_activity') return '最后动静';
    if (kind === 'side_done' && d.sort_at_source === 'ended_at') return '完成';
    return (KINDS[kind] || KINDS.unknown).verb;
  }
  function statusReasonText(row, viewer) {
    const reason = U.fieldText(row.status_reason, viewer).trim();
    return statusKind(row) === 'archived' && row.sort_at_source === 'last_activity' && dayClock(row.sort_at)
      && reason === '归档时刻没记下，按最后动静排序' ? '按最后动静排序' : reason;
  }
  // 帮手名单：新回包在 helpers.items，旧回包是数组或 helpers.active。后台按内部编号给，这里排成正在做的在前，其余从新到旧（M1981）
  const helperLive = h => ['running', 'reconnecting', 'queued'].includes(statusKind(h) || h.state);
  function helperList(d) {
    const rows = Array.isArray(d?.helpers) ? d.helpers : Array.isArray(d?.helpers?.items) ? d.helpers.items : d?.helpers?.active || [];
    return rows.map(h => [h, helperLive(h) ? 0 : h.private_count ? 1 : 2, Date.parse(h.sort_at ?? h.at) || 0])
      .sort((a, b) => a[1] - b[1] || b[2] - a[2]).map(x => x[0]);
  }
  function statusLabel(d, kind) {
    const given = d?.status_label != null ? U.fieldText(d.status_label, kind).trim() : '', k = statusKind(d);
    if (k === 'unknown') {
      if (given === '状态不明') return '不知道停没停';
      if (given === '这次没读到') return '运行状态这次没读到';
    }
    if (k === 'quota_exhausted' && (Object.hasOwn(d, 'quota_reset_at') || !given))
      return [`${quotaWindow(d.quota_window) || '额度'}用完了`, quotaRecovery(d.quota_reset_at)].filter(Boolean).join('，');
    if (k === 'interrupted' && given === '被中断 · 没记下是谁') return KINDS[k].label;
    const label = KINDS[k]?.label || '';
    return given && given !== label ? given : ownerWords(label, kind);
  }
  function rowState(d, kind) {
    const label = statusLabel(d, kind);
    if (label) return label;
    if (d.state === 'waiting' && d.wait_kind === 'final') return ownerWords('等你回答', kind);
    return U.chatWaitLabel(d, kind) || stepWord(d.state);
  }
  const quota = (d, kind) => d.state === 'failed' && /^(?:(?:5 小时|周)额度|额度)用完(?:$| · )/.test(U.fieldText(d.text, kind));
  function pastHelperQuota(h, viewer) {
    const kind = statusKind(h);
    if (!['quota_exhausted', 'quota_overdue'].includes(kind) && (kind || !quota(h, viewer))) return null;
    const text = kind ? '' : U.fieldText(h.text, viewer);
    const window = h.quota_window || (/^周额度/.test(text) ? 'weekly' : /^5 小时额度/.test(text) ? 'five_hour' : '');
    const quotaName = window === 'weekly' ? '周额度' : quotaWindow(window) || '额度';
    const stopped = h.sort_at_source === 'stopped_at' && dayClock(h.sort_at);
    const last = stopped || dayClock(h.at);
    return { label: `当时因${quotaName}用完停下`, activity: last ? `${last} ${stopped ? '停下' : '最后动静'}` : '' };
  }
  function repeatsState(value, row, kind) {
    const text = U.fieldText(value, kind);
    return text === rowState(row, kind) || (row.state === 'stopped' && text === '叫停') ||
      (row.state === 'failed' && text === '坏了') || (row.state === 'waiting' && row.wait_kind === 'final' && text === '等你回答');
  }
  function planInfo(d) {
    const plan = Array.isArray(d.plan) ? d.plan : [], summary = d.plan_summary;
    const total = summary?.total ?? (d.step_total > 0 ? d.step_total : plan.length);
    const completed = summary?.completed ?? plan.filter(p => stepState(p) === 'done').length;
    const running = plan.map(stepState).reduce((out, s, i) => s === 'running' ? [...out, i + 1] : out, []);
    const ordinal = summary ? summary.current : d.step_index ?? (running.length === 1 ? running[0] : null);
    const current = total > completed && Number.isInteger(ordinal) && ordinal >= 1 && ordinal <= total ? ordinal - 1 : -1;
    const label = current >= 0 ? `第 ${current + 1}／${total} 步` : '';
    return { plan, total, current, label, count: total > 0 ? completed === total ? `已完成 ${total} 步` : `共 ${total} 步` : '' };
  }
  const helperTotal = d => d.helper_counts?.total ?? (Array.isArray(d.helpers) || Array.isArray(d.helpers?.items) ? helperList(d).reduce((n, h) => n + (h.private_count || 1), 0) : d.helpers?.total);
  const workingHelpers = d => d.helper_counts?.by_state?.running ?? (Array.isArray(d.helpers) || Array.isArray(d.helpers?.items) ? helperList(d).filter(h => h.state === 'running' || h.status_kind === 'running').length : d.helpers?.running);
  function helperActivity(h, now) {
    // M915：帮手带了 status_kind（不在做）时，写“这一类从几点起”，不再按旧 state 写“出错于”（额度用完的帮手不是出错）
    const k = KINDS[statusKind(h)];
    if (statusKind(h) === 'archived' && Number.isFinite(Date.parse(h.delivered_at))) return `${dayClock(h.delivered_at)} 交回`;
    if (k && statusKind(h) !== 'running' && Number.isFinite(Date.parse(h.sort_at ?? h.at))) return `${dayClock(h.sort_at ?? h.at)} ${sortVerb(h)}`;
    if (!Number.isFinite(Date.parse(h.at))) return '';
    const at = [U.date(h.at), U.time(h.at)].filter(Boolean).join(' ');
    if (h.state === 'running') return U.offline?.() ? `断开前最后有动静 ${at}` : now ? `${U.ago(h.at, now)}有动静` : `最后有动静 ${at}`;
    const verb = h.state === 'done' ? '完成于' : h.state === 'stopped' ? '停止于' : h.state === 'failed' ? '出错于' : '最后记录于';
    return `${verb} ${at}`;
  }
  const peopleIn = (rows = []) => (rows || []).reduce((n, c) => n + (c.private_count || 1), 0);
  const totalOf = col => Number.isInteger(col?.total) ? col.total : null;
  const listedOf = col => Array.isArray(col?.items) ? peopleIn(col.items) : null;
  const earlierCount = (rows, state, total) => Number.isInteger(total) ? Math.max(0, peopleIn(rows?.filter(c => c.state === state)) - total) : 0;
  // 在干和等待只决定谁提供主名单。停下、归档和置顶另看各自有没有明细。
  const hasChatColumn = col => listedOf(col) > 0 || totalOf(col) === 0 &&
    !['warming', 'unknown', 'partial', 'read_failed'].includes(col.q) && !col.read_error;
  const hasChatList = b => ['working', 'waiting'].every(key => {
    const col = b?.columns?.[key], n = listedOf(col);
    // 部分读数的空名单可能是尚未确认（null）；只有计数的页眉没有名单。
    return n != null && (n === totalOf(col) || n === 0 && col.total === null && b.columns.working?.q === 'partial');
  });
  function latestBoard(list, ...summaries) {
    // 首页就算带齐在干、等待两栏，也会省掉帮手记录和部分停下、归档的明细。
    if (hasChatList(list)) return list;
    const choices = [list, ...summaries].filter(b => b?.columns);
    const latest = rows => rows.reduce((a, b) =>
      !a || (Date.parse(b.as_of) || 0) > (Date.parse(a.as_of) || 0) ? b : a, null);
    // 只有计数时不清掉正在读的行，停下和已归档也算。整份沿用原时刻，等新名单到了一起换。
    const hasRows = b => [...Object.values(b.columns), b.archived7].some(col => listedOf(col) > 0);
    const detail = latest(choices.filter(hasChatList)) || latest(choices.filter(hasRows));
    const newest = latest(choices);
    if (!detail || !hasRows(detail) && Date.parse(newest.as_of) > Date.parse(detail.as_of)) return newest;
    return detail;
  }
  const bySortAt = rows => {
    // 回包精确到微秒，Date.parse 只保留前三位小数。缺起点的放最后，同刻按编号。
    const stamp = row => {
      const ms = Date.parse(row.sort_at);
      if (activityOnly(row) || !Number.isFinite(ms)) return -Infinity;
      return ms * 1000 + Number((/\.\d{3}(\d{1,3})/.exec(row.sort_at)?.[1] || '').padEnd(3, '0'));
    };
    return rows.map(row => ({ row, time: stamp(row), id: row.id ?? row.key ?? '' }))
      .sort((a, b) => b.time - a.time || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(x => x.row);
  };
  // 两页各自选好可信读数后才交到这里。只合并绘制，名单和计数始终来自同一份。
  function makeChatUpdates() {
    let shown, pending, timer;
    function flush() {
      clearTimeout(timer);
      const draw = pending;
      timer = pending = null;
      draw?.();
    }
    function cancel() {
      clearTimeout(timer);
      shown = pending = timer = null;
    }
    function update(board, paint, immediate = false) {
      const cols = board?.columns;
      if (!cols || !Array.isArray(cols.working?.items)) { cancel(); paint(); return; }
      const waiting = JSON.stringify([totalOf(cols.waiting), bySortAt(cols.waiting?.items || []).map(c =>
        [c.id ?? c.key, c.sort_at, c.status_kind, c.status_label, c.status_reason, c.wait_kind, c.question,
          c.title, c.text, c.doing, c.latest_reply])]);
      const locks = new Map();
      for (const list of [...Object.values(cols), board.archived7, { items: board.pinned }]) {
        for (const c of list?.items || []) {
          const id = c.id ?? c.key, locked = !!c.content_locked;
          if (shown?.locks.has(id) && shown.locks.get(id) !== locked) immediate = true;
          locks.set(id, locked);
        }
      }
      pending = () => { shown = { waiting, locks }; paint(); };
      if (immediate || waiting !== shown?.waiting || document.querySelector('.live-at[aria-busy="true"]')) flush();
      else timer ??= setTimeout(flush, 1500);
    }
    document.addEventListener('click', e => { if (e.target.closest('.live-at')) flush(); }, true);
    return { update, cancel, flush };
  }
  const isRunning = row => (statusKind(row) || row.state) === 'running';
  const helperUnits = html => html.replace(/(^|>)([^<]+)/g, (_, start, text) =>
    start + text.replace(/守根首页|守根|项目|施工|停下|设计|补块|加载|恢复|删除/g, '<span class="live-unit">$&</span>'));
  function duration(seconds) {
    const hours = Math.floor(seconds / 3600), mins = Math.floor(seconds / 60) % 60, secs = seconds % 60;
    return [hours && `${hours} 小时`, mins && `${mins} 分`, (secs || !seconds) && `${secs} 秒`].filter(Boolean).join(' ');
  }
  function turnTime(row, helper = false) {
    if (!isRunning(row)) return '';
    if (Object.hasOwn(row, 'turn_worked_seconds')) return Number.isFinite(row.turn_worked_seconds)
      ? '本轮已运行 ' + duration(row.turn_worked_seconds) : '本轮运行时间未知';
    if (Number.isFinite(row.turn_elapsed_seconds)) return '本轮历时 ' + duration(row.turn_elapsed_seconds);
    return helper && Number.isFinite(row.elapsed_seconds) && row.elapsed_seconds >= 0 ? '帮手历时 ' + duration(row.elapsed_seconds) : '';
  }
  U.chatFields = { duration, turnTime, peopleIn, totalOf, listedOf, earlierCount, bySortAt, isRunning, field, cell, appTag, contentLocked, contentLock, detailReply, stageLabel, originLabel, plain, states, rowState, quota, repeatsState, stepState, stepWord, planInfo, helperTotal, workingHelpers, helperActivity,
    makeChatUpdates, latestBoard, hasChatList, hasChatColumn, KINDS, statusKind, statusLabel, statusReasonText, quotaWindow, quotaRecovery, dayClock, ownerWords, withdrawal, sortVerb, helperList, helperLive, pastHelperQuota, helperUnits, helperSoftware };
  const badge = c => c?.compaction?.count >= 1 ? `<span class="chat-pill">压缩过 ${esc(c.compaction.count)} 次</span>` : '';
  function compactionFacts(event) {
    const { trigger, pre_tokens: tokens, pre_context_ratio: ratio } = event || {};
    const size = Number.isFinite(tokens) ? (tokens >= 10000 ? `${Number((tokens / 10000).toFixed(1))} 万` : tokens) : null;
    return [
      trigger === 'auto' ? '自动' : trigger === 'manual' ? '手动' : '',
      size !== null ? `压缩前 ${size} token` : '',
      Number.isFinite(ratio) ? `占上下文 ${Number((ratio * 100).toFixed(1))}%` : '',
    ].filter(Boolean).join(' · ');
  }
  function compactionTimes(compact, events) {
    const today = U.date(new Date().toISOString()), times = compact?.times || [];
    return Array.from({ length: Math.max(times.length, events?.length || 0) }, (_, i) => {
      const event = events?.[i], at = times[i] ?? event?.at;
      const time = at ? `${U.date(at) === today ? '' : U.date(at) + ' '}${U.time(at)}` : '未记录时刻';
      return [time, compactionFacts(event)].filter(Boolean).join(' · ');
    }).join('、');
  }
  function compactionDisclosure(c) {
    const compact = c?.compaction, events = compact?.events;
    if (!(compact?.count >= 1) || !events?.some(compactionFacts)) return '';
    return `<details class="chat-think row__sub" style="grid-template-columns:minmax(max-content,1fr) minmax(0,max-content)"><summary>压缩记录</summary><p>${esc(compactionTimes(compact, events))}</p></details>`;
  }
  function detail(host, c) {
    let line = host.parentElement.querySelector('[data-compaction]');
    if (!line) { line = document.createElement('div'); line.className = 'row__sub'; line.dataset.compaction = ''; host.after(line); }
    const compact = c?.compaction, events = compact?.events;
    line.hidden = !(compact?.count >= 1);
    const label = line.hidden ? '' : esc(`压缩过 ${compact.count} 次`);
    const timed = compact?.times?.some(Boolean) || events?.some(e => e?.at);
    const open = line.querySelector?.('details')?.open ? ' open' : '';
    U.html(line, !line.hidden && timed
      ? `<details${open}><summary>${label}</summary><p>${esc(compactionTimes(compact, events))}</p></details>`
      : label);
  }
  const stamp = at => [U.date(at), U.time(at)].filter(Boolean).join(' ');
  const vendorNames = new Map([['claude', 'Claude'], ['openai', 'OpenAI']]);
  const incidentTitles = new Map([
    ['Claude unable to join meetings', '暂时无法加入会议'],
    ['Costs API data is delayed', '费用接口的数据有延迟'],
  ]);
  function official(d) {
    return (d?.official_status || []).filter(s => s.q === 'ok' && s.incidents?.length).flatMap(s => s.incidents.map(i => {
      const title = U.sp(i.title).trim();
      const chinese = [i.summary_zh, i.title_zh, title].map(value => U.sp(value).trim()).find(text => text !== '官方报告服务异常，受影响功能见原文' && /[\u4e00-\u9fff]/.test(text));
      const summary = chinese || incidentTitles.get(title) || '官方有服务通告';
      const times = [['通告发布', i.announced_at], ['事件开始', i.started_at], ['官网读取', s.at]];
      return [`${vendorNames.get(s.id) || s.id}：${summary}`, ...times.filter(([, at]) => at).map(([label, at]) => `${label} ${stamp(at).replace(/(\d)-(\d)/g, '$1\u2011$2').replace(' ', '\u00a0')}`)].join(' · ');
    })).join('\n');
  }
  // 没记下型号的：Antigravity 的写 Gemini Carbon（本人 11-23 07:53：“这个应该是gemini carbon 暂时这样改就行了”），别家照旧写“型号没记下”（M541）
  const modelName = row => {
    const name = Object.hasOwn(row, 'model_text') ? row.model_text : row.model;
    if ((name == null || name === '' || name === '型号没记下') && (row.vendor === 'antigravity' || appName(row) === 'Antigravity')) return 'Gemini Carbon';
    return name ?? (appName(row) ? '型号没记下' : undefined);
  };
  // 前面已有软件标签时，型号不再重复软件名：标签 Claude 后接 Opus 5.5，而不是 Claude Claude Opus 5.5
  const bareModel = row => { const name = modelName(row), app = appName(row); return typeof name === 'string' && app && name.startsWith(app + ' ') ? name.slice(app.length + 1) : name; };
  // 复用对话页图表色。旧包的点仍是青色，只有带家族字段的新包启用分色。
  const familyHues = { sol: 'teal', astra: 'violet', terra: 'blue', luna: 'pink' };
  const chartHues = window.LiveChart?.hues || {};
  function modelHue(row) {
    if (!Object.hasOwn(row, 'model_family')) return 'teal';
    if (Object.hasOwn(familyHues, row.model_family)) return familyHues[row.model_family];
    const palette = ['teal', 'violet', 'blue', 'pink', 'apricot'];
    const name = U.sp(modelName(row));
    const index = Array.from(name).reduce((n, c) => (n + c.codePointAt(0)) % palette.length, 0);
    return palette[index];
  }
  function modelRows(rows) {
    if (!rows.some(row => Object.hasOwn(row, 'model_family'))) return rows;
    const groups = new Map();
    for (const row of rows) {
      const key = row.model_family ? 'family:' + row.model_family : 'name:' + U.sp(modelName(row));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return [...groups.values()].flat();
  }
  function modelHtml(row, { bare, ...options } = {}) {
    const name = bare ? bareModel(row) : modelName(row);
    if (!name) return '';
    const color = Object.hasOwn(row, 'model_family') && chartHues[modelHue(row)];
    return (color ? '<span aria-hidden="true" style="display:inline-block;width:.46em;height:.46em;border-radius:50%;margin-inline-end:.35em;background:' + color + '"></span>' : '') + U.fieldHtml(name, options);
  }
  function sourceHtml(data, viewer) {
    const count = data?.unconnected_source_count;
    if (count === null) return '<p class="row__sub">压缩次数没记录到</p>';
    if (!Number.isInteger(count) || count <= 0) return '';
    const text = '还有 ' + count + ' 个没接上';
    const list = Array.isArray(data.unconnected_sources) && data.unconnected_sources;
    if (!list?.length) return '<p class="row__sub">' + text + '</p>';
    const rows = list.map(item => '<li>' + [item.tool, item.path, item.reason].filter(Boolean).map(esc).join(' · ') + '</li>').join('');
    return '<details class="row__sub"><summary class="more">' + text + '</summary><ul>' + rows + '</ul></details>';
  }
  // 帮手交回的是一段程序原文（JSON：status、reason、outputs、images）时，换成人看的几行；只剩一个“{”的摘要不摆
  const READY = { ready: '已备齐', blocked: '卡住了', done: '做完了', failed: '出错了', ok: '正常', error: '出错了' };
  function readable(value) {
    const raw = typeof value === 'object' && value !== null ? value.text ?? value.value : value;
    if (typeof raw !== 'string') return value;
    const words = raw.trim();
    if (/^[{[]$/.test(words)) return null;
    if (!/^[{[]/.test(words)) return value;
    let data;
    try { data = JSON.parse(words); } catch { return value; }
    if (!data || typeof data !== 'object') return value;
    const rows = [];
    if (typeof data.status === 'string') rows.push(`状态：${READY[data.status] || data.status}`);
    for (const key of ['reason', 'summary', 'message', 'text']) if (typeof data[key] === 'string' && data[key].trim()) rows.push(data[key].trim());
    for (const out of Array.isArray(data.outputs) ? data.outputs : []) {
      if (typeof out?.path === 'string') rows.push(`交回的文件：${out.path}`);
      if (typeof out?.content === 'string' && out.content.trim()) rows.push(out.content.trim());
    }
    if (Array.isArray(data.images) && data.images.length) rows.push(`附图 ${data.images.length} 张`);
    if (!rows.length) return value;
    const text = rows.join('\n');
    return typeof value === 'object' && value !== null ? { ...value, text, value: text } : text;
  }
  function helperDetailHtml(helper, viewer, parent) {
    if (contentLocked(helper, viewer) || contentLocked(parent, viewer)) return '';
    // 出错了的帮手先写出错原因（后台从执行记录取的 failure_reason）；本人版的 owner_detail 已是“出错原因：…”加原文，就只摆它，不重复
    const detail = helper.owner_detail ?? null, cause = typeof detail === 'string' && /^出错原因[：:]/.test(detail);
    const failure = cause ? detail.replace(/^出错原因[：:]\s*/, '') : helper.state === 'failed' ? helper.failure_reason ?? null : null;
    // 摘要：Claude 帮手的英文半句或“第 N/M 步”换成后台给的中文进展（localized.summary）；没有中文的照原文，并写清缺因
    const local = helper.localized?.summary, gaps = helper.field_gaps || {};
    const missing = [!local?.text && gaps.summary, !helper.localized?.title && gaps.title].filter(v => typeof v === 'string' && v);
    const content = [['出错原因', failure], ['摘要', local?.text ? local : readable(helper.summary)], ['最新回复', readable(helper.reply ?? helper.latest_reply)], ['详情', cause ? null : detail]]
      .map(([label, value]) => value != null && cell(field(value, helper, parent), label, parent, viewer)).filter(Boolean);
    if (missing.length) content.push(`<span style="color:var(--route-muted, #848b87)">${missing.map(esc).join('；')}</span>`);
    return content.length ? `<details class="row__sub"><summary class="more">帮手详情</summary>${content.map(html => `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${html}</p>`).join('')}</details>` : '';
  }
  function mountOfficialNotice() {
    const hero = document.querySelector('#hero .card__body'), notice = document.createElement('p'); notice.className = 'row__sub'; notice.dataset.official = ''; notice.hidden = true; hero.append(notice);
    let baseStatus, recentStatus;
    const drawNotice = () => {
      const message = official({ official_status: baseStatus ?? recentStatus });
      notice.hidden = !message;
      U.html(notice, esc(message).replaceAll('\n', '<br>'));
    };
    window.Live.watch('chats', null, { data(d) { baseStatus = d?.official_status; drawNotice(); } });
    window.Live.watch('chats', { window: '72h' }, { data(d) { recentStatus = d?.official_status; drawNotice(); } });
  }
  U.draw10 = { badge, detail, compactionDisclosure, official, mountOfficialNotice, modelName, bareModel, modelHue, modelRows, modelHtml, sourceHtml, helperDetailHtml };
})();
