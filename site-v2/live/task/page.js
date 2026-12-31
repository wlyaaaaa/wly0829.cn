(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U, $ = id => document.getElementById(id);
  const p = new URLSearchParams(location.search), id = p.get('id')?.trim(), legacyRun = p.get('run');
  const route = (path, query = {}) => {
    const u = new URL(path, location.origin);
    for (const [key, value] of Object.entries(query)) if (value) u.searchParams.set(key, value);
    if (p.has('fixture')) u.searchParams.set('fixture', p.get('fixture'));
    return u.pathname + u.search + u.hash;
  };
  const GROUP = { disabled: '已停用', backup: '备份', hardware: '硬件和灯效', daily: '听写和日常记录', ai: 'AI 工作', upkeep: '电脑维护', remote: '远程和网络', online: '云端和 GitHub', vendor: '第三方软件自带', unregistered: '用途未登记' };
  const ART = { 'task-cfd8d90a29206c0ed1e7c06c': 'pickup-review', 'task-32678228b24ebef4021d08fa': 'pickup-accept' };
  const MODE = { batch: '按时运行', event: '有事才跑', on_demand: '按需', resident: '一直开着', service_loop: '一直开着' };
  const TRIGGER = { scheduled: '按时', manual: '手动', event: '事件触发', automation: '自动触发' };
  const DAY = 864e5, BJ = 8 * 36e5, dayStart = t => Math.floor((t + BJ) / DAY) * DAY - BJ;
  const back = document.querySelector('[data-back]');
  const from = document.referrer ? new URL(document.referrer) : null;
  const hero = $('hero'), stage = $('stage');
  const runsFold = $('runs-fold'), runsToggle = $('runs-toggle');
  U.fold(runsToggle, runsFold, null, true);
  if (from?.origin === location.origin && from.pathname === '/live/automation/') {
    back.href = from.pathname + from.search; back.textContent = '自动任务';
  }
  let viewer = 'public', task, now = Date.now(), offline = false, packetAt = null, selected = false;
  const RUN_BATCH = 50;
  let restShown = RUN_BATCH;
  // 后台按页给运行记录时，保留已经翻到的后页，按开始的那一秒去重。计划任务首包已给全明细就整份换（M643、M283）。
  let olderRuns = new Map(), olderViewer = null, deepCursor, pageLoading = false, pageFailed = false, pickedRun = null, pickAsked = false;
  const pageOf = d => d?.runs_page && typeof d.runs_page === 'object' && Array.isArray(d.runs) ? d.runs_page : null;
  let detailWatches = [];
  const field = (v, name) => U.fieldHtml(v, { name, kind: viewer });
  const keepUnit = value => `<span class="live-unit">${value}</span>`;
  const keepDuration = value => value.replace(/\d+ (?:小时|分钟|秒|分)/g, keepUnit);
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const words = run => Array.from(segmenter.segment(run), ({ segment }) => segment);
  const keepExpectedWords = html => html.includes('<') ? html : html.replace(/\p{Script=Han}+/gu, run =>
    words(run).map(keepUnit).join('<wbr>'));
  // 分词器会把部分网络维护词拆成单字，先保住整词。
  const keepFactWords = html => html.replace(/<[^>]+>|\p{Script=Han}{2,}/gu, run => run.startsWith('<') ? run :
    run.split(/(断线|中转|接回|照开)/u).flatMap((part, i) => i % 2 ? [part] : words(part))
      .map(word => word.length > 1 ? `<span class="task-fact-word">${word}</span>` : word).join(''));
  const keepSchedule = html => html.replace(/<[^>]+>|每(?:[ \t]*\d+[ \t]*)?(?:分钟|小时)/g, word => word.startsWith('<') ? word : keepUnit(word));
  const text = v => U.fieldText(v, viewer);
  const time = v => typeof v === 'number' ? v : Date.parse(text(v));
  const stamp = (t, relative = false) => !Number.isFinite(t) ? '' : [
    relative && dayStart(t) === dayStart(new Date(window.Live?.clock?.() ?? Date.now()).getTime()) ? '今天' :
      relative && dayStart(t) === dayStart(new Date(window.Live?.clock?.() ?? Date.now()).getTime()) + DAY ? '明天' : U.date(t), U.time(t),
  ].filter(Boolean).join(' ');
  const duration = seconds => {
    const s = Math.round(seconds);
    if (!Number.isFinite(s) || s < 0) return '';
    if (s < 60) return `${s} 秒`;
    const wholeMinutes = U.minutes(Math.floor(s / 60));
    return s % 60 ? `${wholeMinutes} ${s % 60} 秒` : wholeMinutes;
  };
  const write = (el, html) => { U.html(el, html, false); el.hidden = !html; };
  // M783：本人版按后台给在这条任务（或这一轮）上的 visitor_labels 在原位挂“对外换了说法／访客看不到”，keys 是这个位置显示的字段；没标的不挂；访客版只挂“对外换了说法”（M930）
  const mark = (row, keys, what) => { const tag = U.visitorLabel(row, keys, what, viewer); return tag ? ` ${tag}` : ''; };
  const marked = (html, row, keys, what) => U.labeledHtml(row, keys, what, viewer, html);
  const protectedField = d => viewer === 'public' && (d?.visibility === 'owner' || d?.public === 'owner' || d?.hidden === true);
  const variantOf = d => d.automation_group === 'ai-pickup' ? 'pickup' : d.automation_group === 'ai-schedule' ? 'schedule' : 'plan';
  const purpose = (d, kind) => {
    const value = d.purpose ?? d.text;
    return kind === 'schedule' && text(value).trim() === '按设定周期运行 AI 任务' ? '' : marked(field(value, '用途'), d, ['purpose', 'text'], '用途');
  };
  const failureResult = value => value === 'failed' || value === 'stopped';
  // 平台名：三家都认（Antigravity 的定时详情 11-25 起也走这一页，M921）
  const PROVIDERS = { codex: 'Codex', claude: 'Claude', antigravity: 'Antigravity' };
  // 各家自带的定时：后台给了下一次的北京星期和时刻，重复周期就照它写成“每周二 00:00（北京）”，不写外国时区名（M921；自动任务页“各家自带的定时”同一个写法）
  const bjSchedule = d => {
    const p = typeof d.schedule === 'string' ? d.schedule.trim() : '', m = p.match(/^每\s*(\d*)\s*(周|天)/);
    const wd = typeof d.next_beijing_weekday === 'string' ? d.next_beijing_weekday.replace(/^星期/, '周') : '';
    const at = typeof d.next_beijing_time === 'string' && /^\d{2}:\d{2}$/.test(d.next_beijing_time) ? d.next_beijing_time : '';
    if (!m || !wd || !at) return null;
    const n = m[1] && m[1] !== '1' ? ` ${m[1]} ` : '';
    return m[2] === '周' ? `${n ? `每${n}周的${wd}` : `每${wd}`} ${at}（北京）` : `每${n}天 ${at}（北京）`;
  };
  // 定时任务的运行记录为空且没有上次起止时刻时，写“还没跑过”。
  const neverRan = (d, kind) => kind === 'schedule' && Array.isArray(d.runs) && !d.runs.length && !(d.runs_summary?.total > 0) && d.last && d.last.start == null && d.last.end == null;
  const provider = v => {
    const name = text(v), id = typeof name === 'string' ? name.toLowerCase() : '';
    return Object.hasOwn(PROVIDERS, id)
      ? `<span class="task-provider" data-provider="${id}">${PROVIDERS[id]}</span>`
      : field(v, '执行者');
  };
  const label = (state, variant) => ({
    ok: variant === 'pickup' ? '处理完' : variant === 'schedule' ? '完成' : '成功',
    done: variant === 'pickup' ? '处理完' : '已完成', failed: variant === 'pickup' ? '没处理成' : variant === 'schedule' ? '没跑成' : '出错',
    running: offline ? '断开前在跑' : '正在跑', stopped: '中途停了', disabled: '停用', paused: '已暂停', never: '未运行', accepted: '已接手', skipped: '跳过', not_started: '到点未启动',
    warn: '部分完成',   // 只做完一部分的那一轮（后台 result=warn，如原话补漏“这次只补完一部分消息”），用列表“要留意”的黄色（M381）
  })[state] || (variant === 'plan' ? '没记下结果' : '结果待补读数');
  // Windows 有退出码也不一定能确认任务有没有办成。原码在明细中展示。
  const monitorReason = r => r?.end != null && r.result === 'unknown' && r.reason_code === 'cockpit_monitor_receipt'
    && typeof r.reason === 'string' && r.reason.trim();
  const unknownRun = r => {
    if (r?.end == null) return r?.start != null ? '有开始记录，还没有结束记录' : '';
    if (monitorReason(r)) return '已跑完，未确认网站是否正常';
    return '程序已退出，任务是否办成还没收到回执';
  };
  const scheduleResult = (state, run) => {
    if (run?.launch_only) return state === 'failed' ? '启动失败' : '未确认启动';
    if (run?.pendingEnd && state !== 'running' && !failureResult(state)) return run.start != null ? '有开始记录，还没有结束记录' : '未确认结束';
    if (run?.end != null && run.reply_confirmed === true && ['done', 'ok', 'warn'].includes(state)) return '对话已回复';
    return state === 'done' ? '对话已跑完，结果未读到' : '';
  };
  const result = (state, variant, run) => {
    const result = ['ok', 'done', 'failed', 'warn', 'running', 'stopped', 'disabled', 'paused', 'never', 'accepted', 'skipped', 'not_started'].includes(state) ? state : 'unknown';
    const tone = result === 'stopped' ? 'failed' : result === 'not_started' ? 'unknown' : result;
    // 手机没连上的那一轮（reason_code=phone_not_connected）不是部分完成，也不算成功：直接写等下次收取（PCConfig dashboard-api-contract 920）
    const description = result === 'warn' && run?.reason_code === 'phone_not_connected' ? '未连上手机，等待下次收取'
      : variant === 'schedule' ? scheduleResult(result, run) : result === 'unknown' && variant === 'plan' && unknownRun(run);
    return `<span class="task-result" data-state="${tone}"><i class="task-dot" data-state="${tone}" aria-hidden="true"></i>${esc(description || label(result, variant))}</span>`;
  };
  const runTime = r => r.start ?? r.end ?? r.due;
  const keepRuns = rows => {
    for (const r of rows || []) {
      const key = Math.floor(time(r?.started ?? r?.start ?? r?.finished ?? r?.end) / 1000);
      if (!valid(key)) continue;
      const prior = olderRuns.get(key);
      if (prior && r.result === 'running' && variantOf(task) === 'plan' && asRun(prior).end != null) continue;
      olderRuns.set(key, r);
    }
  };
  const valid = Number.isFinite;
  function asRun(r) {
    const rawStart = r.started ?? r.start, rawEnd = r.finished ?? r.end;
    const started = time(rawStart), finished = time(rawEnd);
    // Date.parse 只保留毫秒，计算用时还要计入不足一毫秒的部分。
    const subMs = value => typeof value === 'number' ? 0 : Number('0.' + (text(value).match(/\.\d{3}(\d+)(?:Z|[+-]\d{2}:?\d{2})?$/i)?.[1] || '0'));
    const length = (finished - started + subMs(rawEnd) - subMs(rawStart)) / 1000;
    const start = valid(started) ? started : null, end = valid(finished) && finished <= now && (start == null || length >= 0) ? finished : null;
    const due = r.result === 'not_started' ? time(r.scheduled_at) : NaN;
    return { ...r, start, end, due: valid(due) ? due : null, length: start != null && end != null ? length : null };
  }
  function runsOf(d) {
    const list = Array.isArray(d.runs) && d.runs.length ? d.runs : d.recent || [], runs = new Map(), plan = variantOf(d) === 'plan';
    const strength = { ok: 3, failed: 3, stopped: 3, warn: 3, skipped: 3, done: 2, running: 1 };
    // 清理脚本比 Windows 调度器晚启动：这两份回执可以指向同一轮。
    const history = list.filter(r => r && !protectedField(r)).map(asRun);
    const last = d.last && !protectedField(d.last) ? asRun(d.last) : null;
    if (variantOf(d) === 'schedule' && last && !last.run_key) {
      const same = history.filter(run => runTime(run) === runTime(last));
      if (same.length === 1) last.run_key = same[0].run_key;
    }
    const candidates = last ? [...history, last] : history;
    const native = d.id === 'task-016904572d963efcbca591e0' ? candidates.filter(r => typeof r.run_key === 'string' && r.run_key) : [];
    const duplicates = new Set();
    for (const run of candidates) {
      const at = runTime(run);
      if (at == null || at > now) continue;
      const alias = !run.run_key && run.start != null && run.end != null && native.find(r =>
        r.start != null && r.start < run.start && r.result === run.result && (r.end === run.end ||
          r.end == null && r.run_key.startsWith('scheduler:') && r.start === time(d.windows_last_start) &&
          run.start === time(d.last?.started ?? d.last?.start) && run.end === time(d.last?.finished ?? d.last?.end)));
      if (alias) {
        const second = Math.floor(run.start / 1000);
        if (run !== last && second !== Math.floor(alias.start / 1000)) duplicates.add(second);
        run.start = alias.start; run.length = (run.end - run.start) / 1000;
      }
      // 同一轮：Windows 日志的开始时刻带毫秒，上次运行只记到秒，按秒合并，免得一轮显示成两行
      const key = plan ? Math.floor(at / 1000) : variantOf(d) === 'schedule' ? run.run_key ?? at : at, prior = runs.get(key);
      if (!prior) runs.set(key, run);
      else {
        // 同一轮的业务回执和 Windows 退出结果不同，结论和原因一起取，保留实例、起止和退出码。
        if (plan && run === last && run.reason_code === 'operation_receipt' && run.result !== prior.result
            && run.result !== 'running' && prior.result !== 'running') {
          const receiptAt = time(run.result_at), previous = time(prior.result_at);
          if (run.start == null || prior.start == null ||
              ['never', 'not_started'].includes(prior.result) ||
              (run.run_key && prior.run_key && run.run_key !== prior.run_key) ||
              (run.start !== prior.start && run.start % 1000 && prior.start % 1000)) continue;
          // 整秒时刻只能定位到这一秒，精确起止仍然限制回执范围。没有实例号时不猜同秒的多次启动。
          if (!run.run_key && history.some(r => r.start != null && Math.floor(r.start / 1000) === key &&
              ((r.run_key && prior.run_key && r.run_key !== prior.run_key) ||
               (r.start !== prior.start && r.start % 1000 && prior.start % 1000)))) continue;
          const upper = t => t % 1000 === 0 ? t + 999 : t;
          const rawEnd = d.last.finished ?? d.last.end;
          const end = rawEnd == null ? prior.end : time(rawEnd);
          if (end == null || !valid(end) || end > now) continue;
          const from = Math.max(prior.start, run.start), until = Math.min(upper(end), upper(prior.end ?? end), now);
          if (until < from) continue;
          const pending = run.result === 'unknown' && prior.result === 'ok' && !valid(previous);
          if (!pending && (!['ok', 'failed', 'warn', 'skipped'].includes(run.result) ||
              !(upper(receiptAt) >= from && receiptAt <= until) || previous > receiptAt)) continue;
          Object.assign(prior, { result: run.result, reason: run.reason, reason_code: run.reason_code,
            result_at: run.result_at, output: run.output });
          for (const name of ['visitor_labels', 'visitor_hidden_why', 'visitor_rewrite_why']) {
            const old = prior[name], next = run[name];
            if (typeof old === 'string' || typeof next === 'string') prior[name] = next;
            else if (old || next) prior[name] = { ...old, reason: next?.reason, output: next?.output };
          }
        }
        // 同轮有结束记录后，不论哪批先到，运行中的说明和状态都已失效。退出不代表成功。
        if (plan && (prior.result === 'running' || run.result === 'running')) {
          const [ended, active] = prior.result === 'running' ? [run, prior] : [prior, run];
          if (ended.end != null && ended.result !== 'running') {
            ended.run_key ??= active.run_key;
            if (!ended.trigger && !ended.trigger_text) {
              ended.trigger = active.trigger;
              ended.trigger_text = active.trigger_text;
            }
            runs.set(key, ended);
            continue;
          }
        }
        for (const [key, value] of Object.entries(run)) {
          if (prior[key] == null && value != null) prior[key] = value;
        }
        if ((strength[run.result] || 0) > (strength[prior.result] || 0)) prior.result = run.result;
      }
    }
    if (variantOf(d) === 'schedule') {
      const currentAt = time(d.current_run?.at);
      for (const r of runs.values()) {
        if (r.launch_only || r.start == null || r.end != null) continue;
        // 只按同轮开工证据判断，对话链接可能不可见。旧回执的 running 有时只表示启动过。
        r.pendingEnd = r.start === currentAt || !!(r.actual_source || r.model_executed || r.chat_id || r.result === 'running');
        if (r.result === 'running' && ['unknown', 'ran'].includes(d.execution_state)) r.result = 'unknown';
      }
    }
    return { runs: [...runs.values()].sort((a, b) => runTime(b) - runTime(a)), duplicates };
  }
  function crumbs(d, kind) {
    const plan = kind === 'plan', list = plan ? '/live/tasks/' : '/live/automation/';
    const groupId = d.state === 'disabled' ? 'disabled' : d.group, group = plan && GROUP[groupId];
    back.href = from?.origin === location.origin && from.pathname === list ? from.pathname + from.search : route(list);
    back.textContent = plan ? '计划任务' : '自动任务';
    const groupLink = $('crumb-group');
    groupLink.hidden = !group;
    if (group) { groupLink.textContent = group; groupLink.href = route(list, { group: groupId }); }
    write($('crumb-name'), kind === 'schedule' ? '' : marked(field(d.display_name ?? d.name, '任务名'), d, ['$', 'display_name', 'name'], '计划任务名称'));
  }
  back.addEventListener('click', U.restoreBack);
  $('runs-rest').addEventListener('click', e => {
    if (!task || !e.target.closest('[data-runs-more]')) return;
    if (pageOf(task)) loadOlder(); else { restShown += RUN_BATCH; render(task); }
  });
  const detailPath = () => `tasks/${encodeURIComponent(id)}`;
  let nextReadAt = null;
  const retryPage = state => U.waitMissingHtml(state?.nextAt, '', state?.readFailed ?? true) + ' · 点这里重试 ›';
  const miss = (name = '', failed = false) => offline ? '这块没存下来，连上后补上。' : U.waitMissing(nextReadAt, name ? `${name}待补读数` : '', failed);
  const receivedResponse = state => state.meta?.status === 200 && !state.offline && !state.warming;
  // 照游标向后台取下一批（每批 50 次），失败后仍可点按钮重试。
  function loadOlder() {
    const cursor = deepCursor !== undefined ? deepCursor : task.runs_page.next_cursor, who = viewer, loaded = olderRuns;
    if (pageLoading || !cursor) return;
    pageLoading = true; pageFailed = false; render(task);
    window.Live.get(detailPath(), { runs_cursor: cursor }).then(state => {
      if (!task || who !== viewer || olderRuns !== loaded) return;
      const rows = state?.data?.runs, page = state?.data?.runs_page;
      if (!Array.isArray(rows) || !page || state.viewer?.kind !== viewer) {
        pageFailed = state.meta?.publicationRevoked ? U.waitCell(U.againWord, '最近几次', true, state.nextAt) : retryPage(state);
        return;
      }
      keepRuns(rows); deepCursor = page.next_cursor ?? null;
    }, () => { if (task && olderRuns === loaded) pageFailed = retryPage(); }).finally(() => { pageLoading = false; if (task) render(task); });
  }
  // 旧链接要看的那一次不在已取的几批里：带 ?run= 让后台单独给出这一行（selected_run）
  function askPicked() {
    pickAsked = true;
    const who = viewer, loaded = olderRuns;
    window.Live.get(detailPath(), { run: legacyRun }).then(state => {
      const row = state?.data?.selected_run;
      if (!task || olderRuns !== loaded || who !== viewer || state.viewer?.kind !== viewer || !row || protectedField(row)) return;
      pickedRun = asRun(row);
      if (task) render(task);
    }, () => {});
  }
  $('root-link').href = route('/live/#tasks');
  for (const el of document.querySelectorAll('[data-icon-name]')) U.html(el, window.LiveBoard.icon(el.dataset.iconName), false);
  const weekLabel = { ok: '有成功记录', failed: '全部出错', 'observed-failed': '有出错记录，全天结果未确认', warn: '有部分完成', skipped: '跳过', none: '当天结果待补读数', 'observed-ok': '至少一轮成功', started: '跑过，结果未确认', unknown: '当天结果待补读数' };
  const dayReason = window.LiveBoard.taskDayReason;
  // 后台按当天成功、出错的次数分了档（days7[].outcome.state，M779）：全成功绿、有出错但大部分成功黄、部分成功橙、全出错红；
  // 旧包只有一次出错的证据时用黄格提醒，全天明确全出错才用红格。
  const TIER = { success: ['ok', '全部成功'], mostly_successful: ['mostly', '有出错，大部分成功'], partial_success: ['partial', '有出错，部分成功'],
    failed: ['failed', '全部出错'], warn: ['warn', '有部分完成'] };
  const tierCounts = o => Number.isInteger(o?.ok) && Number.isInteger(o?.failed) && o.ok + o.failed > 0
    ? `（${o.exact ? '' : '已读到'}成功 ${o.ok} 次、出错 ${o.failed} 次）` : '';
  const dayMark = (state, key = false) => `<span class="task-mark${key ? '' : ' task-day'}" data-state="${state}" aria-hidden="true"></span>`;
  const quietMissing = '近 7 天的运行记录待补读数';
  const quietPartial = '已有记录的这几天没跑过，其余待补读数';
  const quietEmpty = '近 7 天没跑过';
  function week(days, runs, quiet) {
    const head = '<strong>近 7 天</strong>';
    const unavailable = `<div class="task-week">${head}<span>${esc(miss('每日结果'))}</span></div>`;
    if (quiet && !(Array.isArray(days) && days.some(dayReason))) {
      return quiet === quietMissing ? unavailable : `<div class="task-week"><strong>${quiet}</strong></div>`;
    }
    const dateKey = t => new Date(t + BJ).toISOString().slice(0, 10), evidence = new Map();
    for (const run of runs) {
      if (run.start == null) continue;
      const date = dateKey(run.start);
      if (!evidence.has(date) || run.result === 'failed' || run.result === 'ok' && evidence.get(date) !== 'failed'
        || run.result === 'warn' && !['failed', 'ok'].includes(evidence.get(date))) evidence.set(date, run.result);
    }
    const dates = Array.isArray(days) && days.length ? days : Array.from({ length: 7 }, (_, i) => ({ date: dateKey(dayStart(now) - (6 - i) * DAY), state: null }));
    const cells = dates.map(day => {
      const labels = window.LiveBoard.taskDayLabels(day);
      const running = day.outcome?.running > 0;
      if (running && day.outcome.running === day.runs)
        return { ...day, state: 'started', name: labels.join('、'), started: true };
      const tier = TIER[day.outcome?.state];
      if (tier) {
        // 同时有成功、出错时，前两项沿用当天的分档，避免黄格与橙格合成同一句。
        const name = running && day.outcome.ok && day.outcome.failed ? [tier[1], ...labels.slice(2)].join('，')
          : (running || tier[0] === 'warn') && labels.length > 1 ? labels.join('、')
          : day.reason === 'run_result_unknown' ? tier[1] + '，有结果未确认' : tier[1];
        return { ...day, state: tier[0], name, key: name, counts: tierCounts(day.outcome), started: true };
      }
      const sawRun = evidence.has(day.date), outcome = evidence.get(day.date);
      const failed = day.state === 'failed' || outcome === 'failed';
      // 当天有部分完成（后台 days7 的 state=warn；旧包从已读到的轮次看出）：同一天先算出错，其次成功，再次部分完成（M676）
      const state = failed ? 'observed-failed' : day.state === 'ok' || outcome === 'ok'
        ? day.partial || day.state !== 'ok' ? 'observed-ok' : 'ok' : day.state === 'warn' || outcome === 'warn' ? 'warn'
          : day.state === 'skipped' || day.outcome?.state === 'skipped' ? 'skipped' : day.state === 'none' && !sawRun ? 'none' : 'unknown';
      const started = day.started || sawRun || state === 'skipped';
      const reason = !started && ['none', 'unknown'].includes(state) ? dayReason(day) || (state === 'none' && day.coverage_complete === true ? '这天没跑' : '') : '';
      if (labels.length && ['none', 'unknown'].includes(state)) {
        const name = labels[0] === '没记下成没成' ? '跑过，没记下成没成' : labels.join('、');
        return { ...day, state: 'started', name, started: true };
      }
      const shown = reason ? 'none' : state === 'unknown' && started ? 'started' : state;
      // 出错和跳过同日时，成败分档可能仍是 unknown。只有这一天的次数核齐才改图例。
      const { ok, failed: errors, skipped } = day.outcome || {};
      const mixed = shown === 'observed-failed' && day.coverage_complete === true && !day.partial &&
        day.reason !== 'run_result_unknown' && [ok, errors, skipped].every(Number.isInteger) &&
        ok >= 0 && errors > 0 && skipped > 0 && ok + errors + skipped === day.runs;
      const name = mixed ? (ok ? '有成功、出错和跳过' : '有出错和跳过')
        : (running || ['warn', 'skipped'].includes(shown)) && labels.length > 1 ? labels.join('、') : reason || weekLabel[shown];
      return { ...day, state: shown, name, started };
    });
    if (!cells.some(day => day.state !== 'unknown' || day.started)) return unavailable;
    const currentYear = dateKey(now).slice(0, 4);
    const marks = cells.map(day => {
      const label = esc(day.date + ' ' + (window.LiveBoard.taskDayRuns(day) || day.name + (day.counts || '')));
      const shown = day.date.slice(0, 4) === currentYear ? day.date.slice(5) : day.date;
      return `<li title="${label}">${dayMark(day.state)}<time datetime="${esc(day.date)}" aria-label="${label}">${esc(shown)}</time></li>`;
    }).join('');
    const legend = [...new Map(cells.map(day => [day.name, day])).values()].map(day => `<span>${dayMark(day.state, true)}${day.name}</span>`).join('');
    return `<div class="task-week">${head}<ol aria-label="最近七天每天的结果">${marks}</ol><div class="task-week__key">${legend}${quiet && quiet !== quietMissing ? `<span>${quiet}</span>` : ''}</div></div>`;
  }
  function count(n, exact) {
    return Number.isInteger(n) && n >= 0 && (exact || n > 0) ? `${exact ? '' : '<small>至少 </small>'}${n}<small> 次</small>` : '';
  }
  // 七日格能留住明细日志轮转前的次数。两份记录有重叠，不能相加，也不能用明细里的零覆盖日格。
  function planStats(days, stats) {
    if (!Array.isArray(days) || !days.length) return stats;
    const errors = days.some(d => d.state === 'failed' || d.outcome?.failed > 0 ||
      ['failed', 'mostly_successful', 'partial_success'].includes(d.outcome?.state));
    if (!days.some(d => d.runs > 0)) {
      if (errors && (!stats.rows[2][2] || stats.rows[2][2] === count(0, true))) {
        stats.rows[2] = ['failure', '出错', '', '', '有出错记录'];
        stats.outcome = 'warn';
      }
      return stats;
    }
    const sum = pick => days.reduce((n, d) => n + (pick(d) || 0), 0);
    const total = sum(d => d.runs), ok = sum(d => d.outcome?.ok), failed = sum(d => d.outcome?.failed);
    const skipped = sum(d => d.outcome?.skipped), warn = sum(d => d.outcome?.warn), running = sum(d => d.outcome?.running);
    const complete = days.length === 7 && days.every(d => d.coverage_complete === true && Number.isInteger(d.runs));
    const exact = complete && days.every(({ runs, outcome: o }) => !runs ||
      o?.ok + o?.failed + (o?.skipped || 0) + (o?.warn || 0) + (o?.running || 0) === runs);
    const rest = total - ok - failed - skipped - warn - running;
    const notes = [[skipped, '跳过'], [warn, '部分完成'], [running, '还在跑'], [rest, '未细分']]
      .filter(([n]) => n > 0).map(([n, word]) => `${complete ? '' : '至少 '}${n} 次${word}`);
    const note = notes.length ? `<small class="task-stat__note">${notes.join('，')}</small>` : '';
    const average = stats.rows[3];
    average[1] = '明细平均用时';
    return { ...stats, outcome: (errors && !failed || warn && !failed) ? 'warn' : outcomeTone(null, ok, failed, exact && !skipped && !running && !warn), rows: [
      ['total', '近 7 天逐日合计' + note, count(total, complete)],
      ['success', '成功', count(ok, exact), '', '次数未确认'],
      ['failure', '出错', count(failed, exact && (!errors || failed > 0)), '', errors ? '有出错记录' : '次数未确认'], average,
    ] };
  }
  const readingDash = '<span class="task-reading__dash">—</span>';
  function scheduleStats(readings) {
    return [['total', 'total', '近 7 天'], ['completed', 'success', '完成'], ['failed', 'failure', '没跑成'],
      ['average', 'average', '平均用时']].map(([name, key, title]) => {
      const { state, value, reason, samples } = readings?.[name] ?? {};
      const known = state === 'exact' || state === 'partial';
      const average = key === 'average';
      const formatted = !known || !Number.isFinite(value) ? '' : average ? duration(value / 1000) : count(value, true);
      const number = formatted && !average && state === 'partial' ? '<small>至少 </small>' + formatted : formatted;
      const note = field(reason, '读数说明') || (average && number && Number.isInteger(samples) && samples > 0 ? `按 ${samples} 次有起止时刻的运行计算` : '');
      return `<div class="glass task-stat" data-stat="${key}"${key === 'failure' && (!number || value === 0) ? ' data-none' : ''}><dt>${title}</dt><dd${number ? '' : ' data-missing'}>${number || (average ? '—' : '不知道')}</dd>${note ? `<dd class="task-stat__detail">${note}</dd>` : ''}</div>`;
    }).join('');
  }
  // 后台按全部运行记录算好的统计（runs_summary）：分页以后只拿到最新 50 次，统计照它，不拿已载入的几条重算（M643）
  // 部分完成的轮次（result=warn，M381、M676）：新包单给 warn，unknown 只算真没结果，两个数都直接用；
  // 旧包没有 warn、部分完成还算在 unknown 里：全部轮次都已载入才按已载入的数出来再从 unknown 里减，没载入完又见到部分完成的，只说“没记到结果或部分完成”，不硬拆
  function partialRuns(d, s, runs, unknown) {
    if (Number.isInteger(s.warn) && s.warn >= 0) return { warn: s.warn, unread: unknown, mixed: false };
    const page = pageOf(d), all = !page || (deepCursor === undefined ? page.next_cursor == null : deepCursor == null);
    const from = time(s.from), to = valid(time(s.to)) ? time(s.to) : now;
    const seen = (runs || []).filter(r => r.result === 'warn' && r.start != null && (!valid(from) || r.start >= from) && r.start <= to).length;
    const warn = all ? Math.min(seen, unknown) : 0;
    return { warn, unread: unknown - warn, mixed: !all && seen > 0 };
  }
  function summaryMetrics(d, s, kind, runs) {
    const plan = kind === 'plan', exact = s.exact === true, span = exact && s.covered !== true, from = time(s.from);
    const n = v => Number.isInteger(v) && v >= 0 ? v : 0, total = n(s.total), ok = n(s.ok), failed = n(s.failed), running = n(s.running), skipped = n(s.skipped);
    const { warn, unread, mixed } = partialRuns(d, s, runs, n(s.unknown));
    const why = v => !v && plan && total ? '已读部分没有' : '';
    const besides = plan && exact ? [warn && `${warn} 次部分完成`, skipped && `${skipped} 次跳过`, unread && `${unread} 次没记到结果${mixed ? '或部分完成' : ''}`, running && `${running} 次还在跑`].filter(Boolean).join('，') : plan && skipped ? `已读到 ${skipped} 次跳过` : '';
    const totalRow = ['total', `${span && valid(from) ? `${stamp(from)} 起` : '近 7 天'}${besides ? `<small class="task-stat__note">${besides}</small>` : ''}`, count(s.total, exact)];
    const success = ['success', kind === 'pickup' ? '处理完' : kind === 'schedule' ? '完成' : '成功', count(s.ok, s.success_exact === true), '', why(ok)];
    const failure = ['failure', kind === 'schedule' ? '没跑成' : '出错', count(s.failed, s.success_exact === true), '', why(failed)];
    const trace = plan && d.runs_detail_summary || s;
    const timed = n(trace.duration_count), avg = timed && Number.isFinite(trace.avg_duration_ms) ? duration(trace.avg_duration_ms / 1000) : '';
    const average = ['average', '平均用时', avg, timed ? `按 ${timed} 次有起止时刻的记录计算` : '起止时刻待补读数',
      timed || !plan ? '' : running ? '还在跑' : total ? '没记到结束' : ''];
    return { covered: s.covered === true, coverage: d.coverage, outcome: outcomeTone(s.outcome, ok, failed, s.success_exact === true && ok + failed === total),
      rows: kind === 'pickup' ? [['today', '今天', count(s.today, s.today_exact === true)], totalRow, success, average] : [totalRow, success, failure, average] };
  }
  function outcomeTone(outcome, ok, failed, exact) {
    return TIER[outcome?.state]?.[0] || (ok > 0 && failed > 0 ? ok >= failed ? 'mostly' : 'partial'
      : failed > 0 ? exact ? 'failed' : 'warn' : '');
  }
  function metrics(d, runs, kind) {
    if (d.runs_summary && typeof d.runs_summary === 'object') return summaryMetrics(d, d.runs_summary, kind, runs);
    const start = dayStart(now) - 6 * DAY, today = dayStart(now), coverage = d.coverage;
    const coveredTo = time(coverage?.to);
    const recent = runs.filter(r => r.start != null && r.start >= start);
    const covered = coverage?.complete === true && coverage.reliable !== false && time(coverage.from) <= start
      && coveredTo >= today && coveredTo <= now && recent.every(r => r.start <= coveredTo)
      && Array.isArray(d.runs) && !d.runs.some(protectedField);
    const completeResults = kind === 'plan' ? ['ok'] : ['ok', 'done'];
    // 计划任务：Windows 日志可靠、只是最早一条晚于 7 天前（日志轮转）时，从最早一条算起的次数是全的，写“几号几点起”，不写“至少”
    const from = time(coverage?.from);
    const span = kind === 'plan' && !covered && coverage?.reliable === true && valid(from) && from > start && from <= coveredTo
      && coveredTo <= now && Array.isArray(d.runs) && !d.runs.some(protectedField);
    const counted = span ? runs.filter(r => r.start != null && r.start >= from && r.start <= coveredTo) : recent;
    const exact = covered || span;
    const good = counted.filter(r => completeResults.includes(r.result)), bad = counted.filter(r => failureResult(r.result));
    const running = counted.filter(r => r.result === 'running').length;
    const warn = counted.filter(r => r.result === 'warn').length;
    const skipped = counted.filter(r => r.result === 'skipped').length;
    const unread = counted.filter(r => !completeResults.includes(r.result) && !failureResult(r.result) && !['running', 'warn', 'skipped'].includes(r.result)).length;
    const knownOutcomes = counted.every(r => completeResults.includes(r.result) || failureResult(r.result));
    const durations = counted.map(r => r.length).filter(valid);
    const lastSample = time(d.runs_at ?? d.at ?? packetAt);
    const readsToday = lastSample <= now && dayStart(lastSample) === today && ['ok', 'partial'].includes(d.today_runs_q);
    const todayCount = readsToday ? count(d.today_runs, d.today_runs_q === 'ok')
      : count(recent.filter(r => r.start >= today).length, covered);
    const plan = kind === 'plan', why = n => !n && plan && counted.length ? '已读部分没有' : '';
    const besides = plan && exact ? [warn && `${warn} 次部分完成`, skipped && `${skipped} 次跳过`, unread && `${unread} 次没记到结果`, running && `${running} 次还在跑`].filter(Boolean).join('，') : plan && skipped ? `已读到 ${skipped} 次跳过` : '';
    const total = ['total', `${span ? `${stamp(from)} 起` : '近 7 天'}${besides ? `<small class="task-stat__note">${besides}</small>` : ''}`, count(counted.length, exact)];
    const success = ['success', kind === 'pickup' ? '处理完' : kind === 'schedule' ? '完成' : '成功', count(good.length, exact && (span || knownOutcomes)), '', why(good.length)];
    const failure = ['failure', kind === 'schedule' ? '没跑成' : '出错', count(bad.length, exact && (span || knownOutcomes)), '', why(bad.length)];
    const avg = duration(durations.length ? durations.reduce((sum, n) => sum + n, 0) / durations.length : NaN);
    const average = ['average', '平均用时', avg, durations.length ? `按 ${durations.length} 次有起止时刻的记录计算` : '起止时刻待补读数',
      durations.length || !plan ? '' : running ? '还在跑' : counted.length ? '没记到结束' : ''];
    return { covered, outcome: outcomeTone(null, good.length, bad.length, exact && knownOutcomes), rows: kind === 'pickup' ? [['today', '今天', todayCount], total, success, average] : [total, success, failure, average], coverage };
  }
  function readNotice(d, coverage, runs, covered, kind) {
    const from = time(coverage?.from), to = time(coverage?.to);
    const previous = kind === 'plan' && coverage?.gap_reason === 'history_read_failed';
    const range = valid(from) && valid(to) && from <= to && to <= now
      ? `${previous ? '上次读到的时段' : '记录覆盖'} ${stamp(from)} 至 ${stamp(to)}` : '';
    if (kind === 'schedule') {
      const history = d.schedule_readings?.history;
      const prefix = runs.length ? history?.state === 'partial' ? '近 7 天其余的运行查不全' : '其余运行记录' : '运行记录';
      const gap = history?.state === 'complete' ? '' : `${prefix}：${field(history?.reason, '缺数原因') || readingDash}`;
      return [esc(range), gap].filter(Boolean).join(' · ');
    }
    const trace = kind === 'plan' && d.runs_detail_summary;
    const span = trace && [time(trace.from), time(trace.to)];
    const detail = trace && Number.isInteger(trace.total) ? `近 7 天有 ${trace.total} 次可查明细` +
      (trace.total && span.every(valid) ? `（${stamp(span[0])} 至 ${stamp(span[1])}）` : '') : '';
    const gap = covered || detail ? '' : miss(runs.length ? '其余运行记录' : '运行记录');
    const freshHistory = valid(to) && time(d.runs_at) === to && coverage.reliable !== false && !coverage.gap_reason;
    const reason = range && !previous && (text(d.gap).startsWith('最近一次记录于') || freshHistory && U.isReadingCutoff(text(d.gap)))
      ? '' : field(d.gap, '缺数原因') || (previous ? '这次没读到最新的 Windows 运行日志' : '');
    return [...new Set([esc(range), esc(detail), reason, esc(gap)].filter(Boolean))].join(' · ');
  }
  function disabledStatus(d) {
    const cutoff = time(d.disabled_since), checked = Math.min(now, time(d.at ?? packetAt));
    return valid(cutoff) && cutoff <= checked
      ? `停用中，不用排 · 已停用至少 ${duration(Math.floor((checked - cutoff) / 1000))}（${stamp(cutoff, true)} 记到停用）`
      : '停用中，不用排';
  }
  function quietWeek(d, runs, kind, covered) {
    const start = dayStart(now) - 6 * DAY;
    const days = Array.isArray(d.days7) ? d.days7 : [], last = time(d.windows_last_start);
    if (kind !== 'plan' || !d.scheduler || d.runs_summary?.total > 0 || runs.some(r => runTime(r) >= start || r.end >= start)
      || days.some(day => day.runs > 0 || day.started || day.reason === 'run_result_unknown' || ['ok', 'failed', 'warn', 'skipped'].includes(day.state) || day.outcome?.state === 'skipped')
      || (d.source_readable === true && last >= start && last <= now)) return '';
    const readDays = new Set(days.filter(day => {
      const at = time(`${day.date}T00:00:00+08:00`);
      return day.state === 'none' && day.coverage_complete === true && at >= start && at <= now;
    }).map(day => day.date));
    if (readDays.size === 7 || !days.some(day => typeof day.coverage_complete === 'boolean') && covered && time(d.coverage?.to) + 120000 >= now) return quietEmpty;
    return readDays.size ? quietPartial : quietMissing;
  }
  // Windows 登记的触发方式：没有下次时间的任务写“登录时运行”“开机时运行”，没有触发条件的写“叫了才跑”
  function triggerLine(d) {
    if (!Array.isArray(d.trigger_types)) return '';
    const kinds = d.trigger_types.filter(k => typeof k === 'string' && k && k !== '按计划');
    return !d.trigger_types.length ? '没设触发条件，叫了才跑' : kinds.length ? `${kinds.join('、')}运行` : '';
  }
  // 后台给的下次时间已经过了：Windows 核实过重复周期的往后推到下一轮；没有周期的写“原定”
  function pastNext(d) {
    const scheduled = Object.hasOwn(d, 'next_at') ? d.next_at : d.next;
    const at = time(Object.hasOwn(d.next_plan ?? {}, 'at') ? d.next_plan.at : scheduled);
    return valid(at) && at < now && !(Number(d.next_plan?.period_seconds) > 0) ? at : NaN;
  }
  function overdueStart(d, kind, last) {
    if (kind === 'schedule' && d.execution_state === 'waiting') {
      const nominal = time(d.next_nominal_at), checked = time(d.at || d.source_at || packetAt);
      const due = nominal <= now ? `原定 ${stamp(nominal, true)}，` : '';
      const until = valid(checked) ? `（截至 ${stamp(checked, true)}）` : '';
      return due + (text(d.status_text) || '等原对话空下来，这次还没跑') + until;
    }
    if (kind !== 'schedule' || d.scheduler !== 'codex' || d.source_readable !== true || d.enabled !== true
      || d.scheduled_again !== true || ['disabled', 'paused', 'not_started'].includes(d.state)) return '';
    const due = time(d.next_nominal_at), checked = Math.min(time(d.at), time(d.runs_at));
    if (!(valid(last?.start) && last.start < due && due < checked && checked <= now)) return '';
    const until = dayStart(checked) === dayStart(due) ? U.time(checked) : stamp(checked, true);
    return U.sp(`原定${stamp(due, true)}，截至${until}还没再次启动`);
  }
  function renderHero(d, kind, { due, overdue }, todayCount, runs, quiet, total) {
    // 软件周检后的空转仍列在历史里，首卡的暂缓说明和时刻一起取自实际维护回执。
    const weekly = kind === 'plan' && d.id === 'task-0178e14375c388a4e0737b81' && d.state === 'success'
      && d.last?.result === 'ok' && !protectedField(d.last) && d.last.reason && asRun(d.last);
    const showWeekly = weekly && runs[0]?.result === 'ok' && runTime(weekly) != null
      && (Math.floor(runTime(weekly) / 1000) === Math.floor(runTime(runs[0]) / 1000)
        || (weekly.reason_code === 'operation_receipt' && runs[0].start != null && runs[0].start < time(d.windows_last_start) + 1000));
    const name = d.display_name ?? d.name, last = showWeekly ? weekly : runs[0];
    U.html($('name'), (marked(field(name, '任务名'), d, ['$', 'display_name', 'name'], '计划任务名称') || esc(miss('任务名称'))) + (kind === 'schedule' ? provider(d.scheduler) : ''), false);
    document.title = `${text(name) || '任务详情'} · 实况`;
    const showLast = last && runTime(last) != null && runTime(last) <= now;
    const state = showLast ? last.result : ['disabled', 'paused', 'never'].includes(d.state) ? d.state : null;
    const partial = showLast && last.result === 'warn' && last.reason_code === 'time_limit' && field(last.reason, '运行说明');
    const skippedReason = state === 'skipped' && (marked(field(last.reason, '运行说明'), last, 'reason', '运行说明')
      || marked(field(d.status_text, '运行说明'), d, 'status_text', '运行说明'));
    const receipt = kind === 'plan' && showLast && (showWeekly ? last.reason : monitorReason(last));
    const reason = skippedReason || partial || (receipt && marked(field(receipt, '运行说明'), last, 'reason', '运行说明'));
    const stateHtml = result(state, kind, showLast ? last : null) + (reason ? ` · ${reason}` : '');
    const prefix = state === 'not_started' ? '原定' : kind === 'pickup' ? '最近' : kind === 'schedule' && (last?.pendingEnd || last?.launch_only) ? '本次' : '上次';
    const textLast = showLast ? `${prefix} ${esc(stamp(runTime(last), state !== 'skipped'))}${last.start == null && last.due == null ? ' 结束' : ''} ` : '';
    const original = valid(time(d.next_plan?.original_at)) ? time(d.next_plan.original_at) : kind === 'plan' ? pastNext(d) : NaN;
    const estimatedDue = due === time(d.next_estimated_at) && due !== time(d.next_nominal_at);
    const pending = kind === 'plan' && text(d.next_plan?.pending_text);
    const disabled = kind === 'plan' && (d.state === 'disabled' || d.enabled === false);
    const stopped = disabled || ['disabled', 'paused'].includes(d.state);
    const completed = kind === 'plan' ? ['ok', 'failed', 'warn', 'skipped'] : ['ok', 'done', 'failed', 'stopped', 'warn', 'skipped'];
    const originalFinished = valid(original) && last?.start >= original && completed.includes(last.result);
    const resident = kind === 'plan' && ['resident', 'service_loop', 'on_demand', 'event'].includes(d.mode);
    const oldRead = time(d.last_read_at), oldNext = time(d.last_read_next_at);
    const planStatus = stopped ? disabled ? disabledStatus(d) : showLast && label(d.state, kind)
      : valid(due) ? `${offline ? '原定' : '下次'} ${!offline && estimatedDue ? '预计 ' : ''}${stamp(due, true)}`
      : overdue ? overdue
      : valid(original) && !originalFinished ? /^原定/.test(pending) ? pending : `原定 ${stamp(original, true)}，${pending || miss('结果')}`
      : valid(oldRead) && valid(oldNext) ? `原定 ${stamp(oldNext, true)} · 数据截至 ${U.cutoffStamp(oldRead)}`
      : resident ? d.schedule ? '' : MODE[d.mode] : kind === 'plan' && triggerLine(d) ? triggerLine(d)
      : kind === 'plan' && Array.isArray(d.trigger_types) ? '没有排下一次' : kind !== 'pickup' ? miss('下次时间') : '';
    const failed = kind === 'plan' && d.confirmed_failure === true && d.level === 'yellow' && d.last?.result === 'failed' && !protectedField(d.last);
    const failedAt = failed && time(d.last.end ?? d.last.start);
    const warning = failed && `<span class="task-result" data-state="warn"><i class="task-dot" data-state="warn" aria-hidden="true"></i>上次${valid(failedAt) ? ` ${esc(stamp(failedAt))} ` : ''}出错</span>`;
    const why = failed && field(d.problem_reason ?? d.last.reason ?? d.why, '出错原因');
    const summary = failed ? d.state === 'running' && result('running', kind) : showLast || !planStatus ? textLast + stateHtml : '';
    const checking = kind === 'schedule' && d.execution_state === 'unknown' && !stopped && !overdue && !last?.pendingEnd && !last?.launch_only &&
      (!showLast || text(d.status_text) !== scheduleResult(state, last) && !failureResult(state) && state !== 'not_started');
    write($('task-status'), [warning, why, summary, showLast && valid(oldRead) && runTime(last) <= oldRead && `数据截至 ${esc(U.cutoffStamp(oldRead))}`, checking && field(d.status_text, '执行情况'), overdue && valid(due) && esc(overdue), esc(planStatus), todayCount && `今天 ${todayCount}`].filter(Boolean).join(' · '));
    // Windows 名册记“还没运行过”、日志里却有运行的（任务后来重新登记过），说一句，免得和列表的“没跑过”对不上
    if (kind === 'plan' && d.state === 'never' && showLast) U.html($('task-status'), `${$('task-status').innerHTML}<small class="task-status__note">Windows 名册记的是“还没运行过”（列表照这个写“没跑过”），上面是 Windows 日志里读到的运行</small>`, false);
    const group = GROUP[d.group], mode = stopped ? '' : d.schedule ?? (kind === 'plan' && !resident && triggerLine(d) || MODE[d.mode]);
    const info = kind === 'plan' ? [mode, d.scheduler === 'windows' && 'Windows 计划任务', group && `分组为${group}`]
      : kind === 'pickup' ? ['AI 自动接活', d.trigger_text, d.executor] : ['AI 定时任务', bjSchedule(d) ?? d.schedule];
    write($('task-meta'), info.filter(Boolean).map(v => field(v, '任务说明')).join(' · '));
    write($('task-purpose'), purpose(d, kind));
    const dayRuns = kind === 'plan' && pageOf(d) && d.days7?.length && olderRuns.size ? runsOf(d).runs : runs;
    const gap = kind === 'plan' && d.days7_gap ? `<small class="task-status__note">${field(d.days7_gap, '近 7 天的运行记录')}</small>` : '';
    const first = time(d.coverage?.from), end = time(d.coverage?.to);
    const range = valid(first) && first <= end && end <= now
      ? ` · ${d.coverage.gap_reason === 'history_read_failed' ? '上次日志覆盖' : '日志覆盖'} ${stamp(first)} 至 ${stamp(end)}` : '';
    const trace = d.runs_detail_summary;
    const scope = Number.isInteger(trace?.total) ? `近 7 天可逐次查看 ${trace.total} 次运行明细`
      : total ? `可逐次查看 ${total} 次运行明细` : '暂未读到逐次明细';
    const details = !quiet && (total || Array.isArray(d.runs))
      ? `<small class="task-status__note">${scope}${esc(range)}</small>` : '';
    write($('task-week'), kind === 'plan' ? week(d.days7, dayRuns, quiet) + gap + details : quiet ? `<div class="task-week"><strong>${quiet}</strong></div>` : '');
    // 后台给了这条任务能做的事（actions）就照它画，空的就不画；老包没有这个字段时照原来两个按钮，停用的不画“问停法”
    const off = d.state === 'disabled' || d.enabled === false;
    const acts = U.actions(d, Array.isArray(d.actions) ? d.actions
      : [{ kind: 'copy', label: '问情况', intent: 'ask' }, ...(off ? [] : [{ kind: 'copy', label: '问停法', intent: 'stop' }])]);
    U.html($('task-acts'), acts, false);
    $('task-acts').hidden = !acts;
  }
  function nextRuns(d, kind) {
    const known = Array.isArray(d.upcoming_runs) ? d.upcoming_runs : [];
    if (['disabled', 'paused'].includes(d.state)) return [];
    const scheduled = Object.hasOwn(d, 'next_at') ? d.next_at : d.next;
    const next = Object.hasOwn(d.next_plan ?? {}, 'at') ? d.next_plan.at : scheduled;
    const period = Number(d.next_plan?.period_seconds) * 1000;
    const roll = t => valid(t) && t < now && !offline && period > 0 ? t + Math.ceil((now - t) / period) * period : t;
    if (kind === 'schedule' && d.schedule_readings && Array.isArray(d.upcoming_runs)) {
      // 后台已合并同一轮的预计时间和名义时间。
      return [...new Set(known.map(time).filter(t => valid(t) && (offline || t >= now)))].sort((a, b) => a - b).slice(0, 3);
    }
    return [...new Set([next, ...known].map(time).map(roll).filter(t => valid(t) && (offline || t >= now)))].sort((a, b) => a - b).slice(0, 3);
  }
  function actualModel(d, run) {
    // 只读本轮的实际字段。当前设置可在执行后修改，不补到历史上。
    const model = field(run.actual_model, '型号'), effort = field(run.actual_effort, '档位');
    if (!model) return effort ? `这轮没记下型号 · ${effort}` : run.result === 'running' || run.execution_state === 'running' ? '这轮还没有型号记录' : '这轮没记下型号和档位';
    const family = text(d.scheduler).toLowerCase();
    const label = model + (effort ? ` · ${effort}` : '');
    const href = route('/live/agents/#hours', { hours: 'today', family });
    return (Object.hasOwn(PROVIDERS, family) ? `<a class="task-model" href="${esc(href)}">${label}&nbsp;›</a>` : label)
      + (effort ? '' : ' · 这轮没记下档位');
  }
  function schedulePrompt(d, kind, runs) {
    $('scheduled-prompt').hidden = kind !== 'schedule';
    const facts = $('task-prompt-facts');
    if (kind !== 'schedule') { U.html(facts, '', false); return; }
    const prompt = d.scheduled_prompt || {}, { text: raw, model } = prompt;
    const delivery = d.delivery || prompt.delivery;
    const source = PROVIDERS[text(d.scheduler).toLowerCase()];
    const send = { wake: '叫醒原来那场对话，不新开', new: '新开一场对话' };
    const thread = d.configuration_source === 'thread' || delivery === 'wake';
    const old = delivery === 'new' && !Object.hasOwn(d, 'configured_model') && model;
    const configured = [field(d.configured_model, '设置的型号'), field(d.configured_effort, '设置的档位')].filter(Boolean).join(' · ')
      || (old === 'gemini-4-hydrogen-low' ? 'Gemini 4 Hydrogen（low）' : old && field(old, '设置的型号'));
    const setting = thread ? '跟随原对话的设置' : d.configuration_source === 'timer' || delivery === 'new' ? '按定时任务的设置' : '';
    const explicit = Object.hasOwn(d, 'current_run');
    const actual = explicit ? d.current_run || d.previous_run : runs.find(r => r.pendingEnd ||
      r.start != null && r.end != null && !r.launch_only && (['done', 'ok', 'warn'].includes(r.result) || failureResult(r.result) && (r.actual_source || r.model_executed)));
    const current = explicit ? d.current_run : actual?.pendingEnd;
    const started = explicit ? time(actual?.at) : actual?.start;
    const rows = [
      ['发给 AI 的原话', `<div class="task-prompt__text">${marked(typeof raw === 'string' ? esc(raw) : field(raw, '原话'), prompt, 'text', '原话') || esc(miss('原话'))}</div>`],
      Object.hasOwn(send, delivery) && ['怎么发', send[delivery]],
      (setting || configured) && ['型号设置', [setting, configured].filter(Boolean).join(' · ')],
      [current ? d.execution_state === 'running' ? '这次正在用' : '本次实际使用' : '上次实际使用', actual ? actualModel(d, actual) +
        (valid(started) ? ` · ${esc(stamp(started))} 开始` : '') : '暂无执行记录'],
      raw && typeof source === 'string' && ['改了会怎样', `<span class="task-prompt__source">原话从 ${source} 的定时定义里直接读，改了定时，这里下一次刷新就跟着变</span>`],
    ];
    U.html(facts, rows.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''), false);
  }
  function facts(d, kind) {
    const link = (url, value) => value ? `<a href="${esc(url)}">${value} ›</a>` : '';
    const resultHref = typeof d.result_href === 'string' && /^\/live\/[\w/-]+\/(?:\?[^#]*)?#[\w-]+$/.test(d.result_href) && d.result_href;
    const project = typeof d.project === 'string' && d.project !== 'project-b9c775111c7c33539ba1941c'
      ? link(route('/live/project/', { id: d.project }), field(d.project_name, '项目名')) : field(d.project_name, '项目名');
    // M767：所属项目在访客版看不到的（后台标 visitor_labels.project_name），本人版在项目名后挂签
    const projectCell = marked(project, d, 'project_name', '所属项目');
    const rows = [
      ['做什么', purpose(d, kind)],
      kind === 'plan' && Object.hasOwn(d, 'expected_result') && ['怎么算做完', marked(keepExpectedWords(field(d.expected_result, '怎么算做完')), d, 'expected_result', '怎么算做完')
        || '<span class="task-fact-missing">登记时没写怎么算做完</span>', 'task-expected-result'],
      ['成果', marked(field(d.output, '成果'), d, 'output', '成果')],
      kind === 'pickup' ? ['什么时候触发', field(d.trigger_text, '触发条件')]
        : ['时间安排', kind === 'plan' && d.state === 'disabled' ? esc(disabledStatus(d)) : field((kind === 'schedule' ? bjSchedule(d) : null) ?? d.schedule ?? (kind === 'plan' ? triggerLine(d) || null : null), '时间安排')],
      kind === 'schedule' && typeof d.enabled === 'boolean' && ['开没开', d.enabled ? '开着' : '关着（不会按时间安排启动）'],
      kind !== 'plan' && ['谁来做', provider(d.executor ?? d.scheduler)],
      ['怎么停', marked(field(d.stop, '停止办法'), d, 'stop', '停止办法')],
      ['停了会怎样', marked(field(d.stop_effect, '停止影响'), d, 'stop_effect', '停止影响')],
      ['谁配的', field(d.configured_by, '配置者')],
      ['所属项目', projectCell],
      typeof d.ledger_id === 'string' && ['关联账本', link(route('/live/issue/', { id: d.ledger_id }), '看这件事')],
      kind === 'plan' && resultHref && ['结果去向', `<a href="${esc(route(resultHref))}">${U.withChevron('在实况里看结果')}</a>`],
    ].filter(row => row?.[1]);
    $('about-title').textContent = kind === 'pickup' ? '这个动作' : '这个任务';
    U.html($('facts'), rows.map(([k, v, css]) => {
      const body = kind === 'plan' && !css ? keepFactWords(k === '时间安排' ? keepSchedule(v) : v) : v;
      return `<div><dt>${k}</dt><dd${css ? ` class="${css}"` : ''}>${body}</dd></div>`;
    }).join('') || `<p>${esc(miss('说明'))}</p>`, false);
  }
  const timeCell = r => `<time datetime="${new Date(runTime(r)).toISOString()}">${r.due != null ? '原定 ' : ''}${stamp(runTime(r))}${r.start == null && r.due == null ? ' 结束' : ''}</time>`;
  const endStamp = r => r.start != null && dayStart(r.start) === dayStart(r.end) ? U.time(r.end) : stamp(r.end);
  const timeRange = r => r.start == null || r.end == null ? timeCell(r)
    : `<span>${timeCell(r)}–<wbr><time datetime="${new Date(r.end).toISOString()}">${endStamp(r)}</time></span>`;
  const times = r => [
    r.start != null && `${stamp(r.start)} ${r.launch_only ? '尝试启动' : '开始'}`,
    r.end != null && `${endStamp(r)} 结束`,
    r.exit_code != null && `退出码 ${text(r.exit_code)}`,
  ].filter(Boolean).map(esc).join(' · ');
  const runOutput = (d, r) => {
    const output = r.output ?? (r.end != null && r.end === time(d.last?.end) && r.end === time(d.output?.at) ? d.output : null);
    return ['对话已回复', '对话已跑完，结果未读到'].includes(text(output)) ? null : output;
  };
  const chatLink = r => typeof r.chat_id === 'string' && r.chat_id.length
    ? `<a class="task-link" href="${esc(route('/live/chat/', { id: r.chat_id }))}">看对话 ›</a>` : '';
  const linkedKey = d => d.results?.href?.match(/\/runs\/([^/]+)\/results$/)?.[1];
  function runPath(d, r) {
    if (r.run_key && r.run_key === linkedKey(d)) return d.results.href;
    return d.result_kind === 'display_recovery' && runTime(r) === runTime(asRun(d.last || {})) ? 'computer/displays/recovery' : '';
  }
  function extra(d, r, output = false, open = false, triggerGap = '') {
    const path = runPath(d, r);
    const reason = marked(field(r.reason, '运行说明'), r, 'reason', '运行说明');
    const outcome = !output && marked(field(r.output, '运行成果'), r, 'output', '运行成果');
    const repeated = outcome && outcome === reason && text(r.output) === text(r.reason);
    const info = [times(r), reason, !repeated && outcome, triggerGap].filter(Boolean);
    if (!open && !path && !triggerGap && r.end == null && r.exit_code == null && !r.reason && !(!output && r.output)) return '';
    return `<details class="task-run-extra" data-fold-anchor${open ? ' open' : ''}${path ? ` data-results="${esc(path)}"` : ''}><summary>这次的记录</summary>${info.map(v => `<p>${v}</p>`).join('')}${path ? '<div data-result-content>' + U.waitLine() + '</div>' : ''}</details>`;
  }
  function history(d, rows, kind, open, heads = true, quiet = '') {
    if (!rows.length && kind === 'plan') {
      const summary = quiet !== quietMissing || d.days7?.length ? quiet : '';
      return `<p>${summary || esc(miss('这段时间的运行记录'))}</p>`;
    }
    if (!rows.length && kind === 'schedule') {
      return d.schedule_readings?.history?.state === 'complete' ? '<p>近 7 天没有运行记录</p>' : '';
    }
    if (!rows.length) return neverRan(d, kind) ? '<p>跑过以后每一次都列在这里</p>' : d.coverage?.complete && Array.isArray(d.runs) && !d.runs.length
      ? '<p>已读区间内没有运行记录</p>' : `<p>${esc(miss('这段时间的运行记录'))}</p>`;
    const value = (v, name) => field(v, name) || esc(miss());
    if (kind === 'pickup') return `<table><thead><tr><th>时刻</th><th>起因</th><th>谁接的</th><th>结果</th><th></th></tr></thead><tbody>${rows.map(r =>
      `<tr data-time="${runTime(r)}"><td>${timeCell(r)}${r.length == null ? "" : `<small class="task-run-duration">用了 ${duration(r.length)}</small>`}</td><td>${value(r.cause ?? r.trigger_text ?? (r.trigger === 'automation' ? d.trigger_text : null), '起因')}${extra(d, r, false, open.includes(runTime(r)))}</td><td>${provider(r.executor) || esc(miss())}</td><td>${result(r.result, kind, r)}</td><td>${chatLink(r)}</td></tr>`).join('')}</tbody></table>`;
    const last = kind === 'plan' && d.state === 'running' && d.last?.result === 'running' && !protectedField(d.last) ? asRun(d.last) : null;
    const checkedAt = time(d.runs_at ?? d.source_at ?? d.at ?? packetAt);
    const labels = kind === 'plan' && heads ? '<div class="task-row task-row--labels"><span>时刻</span><span>结果</span><span>用时</span><span>触发方式</span></div>' : '';
    return labels + `<ol class="task-timeline">${rows.map(r => {
      const output = kind === 'schedule' && marked(field(runOutput(d, r), '本次成果'), r.output != null ? r : d, 'output', '本次成果');
      // 一小时以上只写到分钟，用时一栏放得下，不挤进触发方式
      const span = seconds => {
        if (kind !== 'plan') return duration(seconds);
        if (seconds >= 3600) return `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分`;
        return seconds > 0 && seconds < 1 ? '不到 1 秒' : duration(seconds);
      };
      const triggerGap = kind === 'plan' && /日志(?:读取失败|未开启|里没有)|没对上触发事件/.test(text(r.trigger_text)) && field(r.trigger_text, '触发记录');
      const trigger = (!triggerGap && field(r.trigger_text, '触发方式')) || field(TRIGGER[r.trigger], '触发方式');
      const took = span(r.length ?? NaN);
      const running = r.result === 'running' && r.start != null && last && Math.floor(r.start / 1000) === Math.floor(last.start / 1000) && last.end == null
        && checkedAt >= r.start && checkedAt <= now ? span((checkedAt - r.start) / 1000) : '';
      const cutoff = running && (offline || d.q === 'stale') ? `<small class="task-run-duration">数据截至 ${U.cutoffStamp(checkedAt)}</small>` : '';
      const amount = kind === 'plan' ? keepDuration(took || running) : took || running;
      const elapsed = took ? `用了 ${amount}` : running ? `已跑 ${amount}${cutoff}`
        : kind === 'plan' && r.end != null && r.result !== 'skipped' ? '用时没读到' : '—';
      const partial = r.result === 'warn' && r.reason_code === 'time_limit' && field(r.reason, '运行说明');
      const model = kind === 'schedule' && r.start != null && !r.launch_only ? `<small class="task-run-model">${actualModel(d, r)}</small>` : '';
      const description = kind === 'schedule' ? output || (r.due != null || failureResult(r.result) || scheduleResult(r.result, r) || r.result === 'running' ? '' : esc(miss('成果'))) : trigger || '触发方式还没读到';
      return `<li data-time="${runTime(r)}"><div class="task-row">${kind === 'schedule' ? timeRange(r) : timeCell(r)}${result(r.result, kind, r)}<span class="task-row__duration">${elapsed}</span><span>${model}${description}</span>${chatLink(r)}</div>${partial ? `<small class="task-run-duration">${partial}</small>` : ''}${extra(d, r, kind === 'schedule', open.includes(runTime(r)), triggerGap)}</li>`;
    }).join('')}</ol>`;
  }
  function checks(body) {
    if (Array.isArray(body.columns) && !body.columns.some(c => c.id === 'before')) {
      const states = { passed: '通过', failed: '没通过', skipped: '跳过', unconfigured: '没设自检' };
      const rows = U.mergePrivateRows(body.rows, { kind: viewer }) || [];
      return rows.length ? `<ul class="task-checks">${rows.map(r => `<li>${r.private_count ? U.privateSummary(r.private_count)
        : [field(r.project_name ?? r.project ?? r.name, '检查项'), field(r.state_text ?? states[r.state], '结果'), text(r.reason_text).trim() !== text(r.state_text ?? states[r.state]).trim() && field(r.reason_text, '原因')].filter(Boolean).join(' · ')}</li>`).join('')}</ul>` : field(body.note, '检查记录');
    }
    if (Array.isArray(body.rows)) {
      const words = { 'healthy-noop': '屏幕正常，没有恢复动作', repaired: '已经恢复', 'not-eligible': '这次不需要恢复', 'restart-did-not-recover-three-screens': '重启后仍未恢复三屏' };
      return body.rows.map(r => {
        const title = [stamp(time(r.at)), words[r.status], r.before?.count != null && `恢复前 ${r.before.count} 屏`,
          r.after?.count != null && `恢复后 ${r.after.count} 屏`].filter(Boolean).map(esc).join(' · ');
        const decisions = [
          ['显卡重启', r.gpu_restart], ['显卡退出码', r.gpu_exit_code], ['叠加层保留', r.rtss_preserved], ['壁纸指令已发出', r.wallpaper?.dispatched],
        ].filter(([, v]) => v != null).map(([k, v]) => `<li>${k} ${field(typeof v === 'boolean' ? v ? '是' : '否' : v, k)}</li>`);
        const screens = [['恢复前', r.before], ['恢复后', r.after]].flatMap(([label, shot]) => (shot?.screens || []).map(v =>
          `<li>${label} · ${field(v.name ?? v.DeviceName, '显示器')} ${v.Width != null && v.Height != null ? esc(`${v.Width} × ${v.Height}`) : ''}${v.Primary ? ' · 主屏' : ''}</li>`));
        return `<p>${title}</p>${decisions.length || screens.length ? `<ul>${decisions.join('')}${screens.join('')}</ul>` : ''}`;
      }).join('');
    }
    return field(body.text ?? body.note, '检查记录');
  }
  function readingNote(target, state, at) {
    const note = state.fallbackNote || state.meta?.fallbackNote;
    const sample = time(at);
    U.blockNote(target, { fallbackNote: state.data && valid(sample)
      && (note || state.offline || state.warming || ['warming', 'stale'].includes(state.data.q) || state.meta?.source === 'fallback')
      ? `数据截至 ${U.cutoffStamp(sample)}` : note });
  }
  function readChecks(resource, target) {
    if (!resource) return;
    const expected = viewer;
    let resultAt = null;
    detailWatches.push(window.Live.watch(resource, null, {
      data(d, meta) {
        if (!target.isConnected) return;
        const current = d && meta.viewer?.kind === expected && viewer === expected;
        if (current && d.q === 'warming') return;
        const body = current && checks(d);
        if (current && !body && resultAt && !meta.withdrawn && !meta.publicationRevoked) return;
        resultAt = body ? meta.at : null;
        U.html(target, current ? body || U.waitMissingHtml(meta.nextAt, U.fieldText(d.gap, viewer), meta.readFailed || d.read_error) : '', false);
      },
      link(state) {
        if (!target.isConnected) return;
        if (!state.data && ['none', 'gone'].includes(state.phase)) {
          U.html(target, state.meta?.status === 403 ? field({ visibility: 'owner' }, '逐项结果')
            : state.meta?.publicationRevoked ? U.waitLine(U.againWord, '逐项结果', state.nextAt)
              : state.offline ? esc(state.say) : U.waitMissingHtml(state.nextAt, receivedResponse(state) ? '逐项结果待补读数' : '', state.readFailed), false);
        }
        readingNote(target, state, resultAt);
      },
    }));
  }
  function failure(d, runs, kind) {
    const dLast = d.last && !protectedField(d.last) && asRun(d.last);
    const r = dLast && (runs.find(r => Math.floor(runTime(r) / 1000) === Math.floor(runTime(dLast) / 1000)) || dLast);
    const known = r?.result === 'failed';
    $('failure').hidden = kind !== 'plan' || !known;
    if ($('failure').hidden) return;
    const why = marked(field(r.reason ?? dLast.reason, '出错原因'), r.reason != null ? r : dLast, 'reason', '出错原因');
    const output = marked(field(runOutput(d, r), '本次运行结果'), r.output != null ? r : d, 'output', '本次运行结果');
    U.html($('failure-text'), [times(r), why || (r.exit_code != null ? '只读到退出码，没有出错原因的记录' : '没有出错原因的记录'), output].filter(Boolean).map(v => `<p>${v}</p>`).join(''), false);
    const target = $('failure-checks');
    const resource = runPath(d, r);
    U.html(target, resource ? U.waitLine() : '', false); readChecks(resource, target);
  }
  const bar = id && U.topbar({ ask: () => task ? `请看实况的任务「${text(task.name)}」，说明怎么跑、最近结果及该关注什么。` : '' });
  const stopChecks = () => { detailWatches.forEach(w => w.stop()); detailWatches = []; };
  function render(d) {
    const page = pageOf(d), kind = variantOf(d);
    const { runs, duplicates } = runsOf(page ? { ...d, runs: [...d.runs, ...olderRuns.values()] } : d);
    const overdue = overdueStart(d, kind, runs[0]);
    // Codex 到点后仍未启动时，预计时刻只是下一次检查。
    const upcoming = nextRuns(d, kind).filter(t => !overdue || t !== time(d.next_estimated_at) || time(d.next_nominal_at) > now);
    const cursor = page ? deepCursor !== undefined ? deepCursor : page.next_cursor ?? null : null;
    const cutoff = dayStart(now) - 6 * DAY;
    const observed = duplicates.size && cursor && runTime(runs.at(-1)) > cutoff;
    const affectedDays = new Set([...duplicates].map(second => new Date(second * 1000 + BJ).toISOString().slice(0, 10)));
    const stats = duplicates.size ? { ...d, runs_summary: null, coverage: observed ? { ...d.coverage, complete: false, reliable: false } : d.coverage,
      days7: Array.isArray(d.days7) ? d.days7.map(day => affectedDays.has(day.date) ? { ...day, outcome: null, partial: true } : day) : d.days7 } : d;
    document.body.dataset.variant = kind;
    document.body.dataset.scheme = kind === 'plan' ? d.group || 'other' : kind === 'pickup' ? d.illustration_key || ART[d.id] || 'pickup-repair' : 'moon-calendar';
    $('task-body').hidden = false;
    const details = kind === 'schedule' ? {} : metrics(stats, runs, kind);
    const { rows, covered, outcome } = kind === 'plan' ? planStats(stats.days7, details) : details;
    const quiet = quietWeek(d, runs, kind, covered) || (neverRan(d, kind) ? '还没跑过' : '');
    const total = page ? Math.max(runs.length, (Number(page.total) || 0) - duplicates.size) : runs.length;
    crumbs(d, kind); renderHero(stats, kind, { due: upcoming[0], overdue }, kind === 'pickup' && rows[0][2], runs, quiet, total);
    schedulePrompt(d, kind, runs);
    // 统计格用同一批次的结果；旧包按格里使用的次数分档。
    $('task-stats').dataset.outcome = kind === 'plan' ? outcome : '';
    // “已读部分没有”要和格名连着读：合成一整句（“已读部分没有出错”）写在一行，格名不再另起一行（主控 11-26 看 07a、07b：原来拆成“已读部分没有／出错”两行）。出错单元按已读范围写「读到的那几次都没出错」。
    // 出错那格读到的是 0 次（含“已读部分没有出错”）时不上粉色：粉色是有出错时的底色，0 次和“全成功不上色”同一个意思（M779）
    write($('task-stats'), kind === 'schedule' ? scheduleStats(d.schedule_readings) : quiet ? '' : rows.map(([key, label, number, note, reason]) => {
      const whole = !number && reason === '已读部分没有', none = key === 'failure' && (whole || number === count(0, true) || !number && reason === '次数未确认');
      const display = kind === 'plan' && key === 'average' ? keepDuration(number) : number;
      return `<div class="glass task-stat" data-stat="${key}"${whole ? ' data-whole' : ''}${none ? ' data-none' : ''}><dt>${label}</dt><dd${number ? '' : reason ? ' data-unknown data-why' : ' data-unknown'}${note ? ` title="${esc(note)}"` : ''}>${display || esc(whole ? key === 'failure' ? '读到的那几次都没出错' : reason + label : reason && !/待补读数/.test(reason) ? reason : miss(String(reason || '').replace(/待补读数$/, '')))}</dd></div>`;
    }).join(''), false);
    const second = r => Math.floor(runTime(r) / 1000);
    const old = legacyRun && (runs.find(r => r.run_key === legacyRun) || pickedRun && runs.find(r => second(r) === second(pickedRun))) || null;
    // 要看的那一次比已取的都早：先摆已取的，“再看”按钮在中间，那一次单独摆在最后并展开
    const detached = !old && pickedRun;
    if (legacyRun && !old && page && cursor && !pickAsked) askPicked();
    const open = [...$('rec').querySelectorAll('[data-time]:has(details[open])')].map(el => Number(el.dataset.time));
    if (old || detached) open.push(runTime(old || detached));
    const first = !cursor && total === runs.length && !U.shouldFold(total - 6) ? total : 6;
    U.html($('runs'), history(d, runs.slice(0, first), kind, open, true, quiet), false);
    $('more-runs').hidden = total <= first && !cursor && !detached;
    const earlier = Math.max(0, total - first);
    const countNote = earlier ? `更早的 ${earlier} 次（全部记录共 ${total} 次）` : '';
    const moreLabel = `<span class="disclosure-closed">展开${countNote}</span><span class="disclosure-open">收起${countNote}</span><span class="more__chev" aria-hidden="true">›</span>`;
    U.html(runsToggle, moreLabel, false);
    // 更早的一次只摆一批，底下“再看 50 次”接着摆；几千次一次全写进来会把页面卡死（M632）。要看的那一次在后面时摆到它为止。
    // 后台分页时已取的都摆出来，“再看”向后台取下一批；老回包一次带全的照旧本地分批摆
    const rest = runs.slice(first), target = old ? rest.indexOf(old) : -1;
    if (!page && target >= restShown) restShown = Math.ceil((target + 1) / RUN_BATCH) * RUN_BATCH;
    const shown = page || !U.shouldFold(rest.length - restShown) ? rest : rest.slice(0, restShown);
    const left = Math.max(0, total - first - shown.length - (detached ? 1 : 0));
    const readMore = left ? `再看 ${Math.min(RUN_BATCH, left)} 次（还有 ${left} 次） ›` : '再读更早的记录 ›';
    const more = cursor || !page && left ? `<button type="button" class="more" data-runs-more${pageLoading ? ' disabled' : ''}>${pageLoading ? U.waitCell(U.waitWord, '正在读', true) : pageFailed || readMore}</button>` : '';
    U.html($('runs-rest'), (shown.length ? history(d, shown, kind, open) : '') + more + (detached ? history(d, [detached], kind, open, !shown.length) : ''), false);
    if (target >= 0 || detached) runsFold._liveOpen();
    write($('run-coverage'), quiet && kind !== 'schedule' ? '' : readNotice(d, d.coverage, runs, covered, kind));
    $('future').hidden = kind !== 'schedule';
    if (kind === 'schedule') {
      U.html($('future-runs'), upcoming.map(t => `<li><time datetime="${new Date(t).toISOString()}">${esc(stamp(t, true))}</time></li>`).join(''), false);
      const future = d.schedule_readings?.future;
      const reason = field(future?.reason, '排期说明');
      const gap = overdue && !upcoming.length ? esc(overdue)
        : future?.state === 'complete' || !future && upcoming.length === 3 ? ''
        : future?.state === 'none' ? reason || '没有排下一次' : `${upcoming.length ? '其余时间' : '未来运行时间'}：${reason || esc(miss())}`;
      const scheduleAt = time(d.source_at ?? d.at ?? packetAt);
      write($('future-note'), [offline && upcoming.length && (valid(scheduleAt) ? `数据截至 ${U.cutoffStamp(scheduleAt)}` : '断开前的安排'), overdue && upcoming.length > 0 && esc(overdue), gap].filter(Boolean).join(' · '));
    }
    facts(d, kind);
    stopChecks();
    failure(d, runs, kind);
    for (const el of document.querySelectorAll('details[data-results]')) {
      delete el.dataset.loaded;
      el.ontoggle = () => {
        if (!el.open || el.dataset.loaded) return;
        el.dataset.loaded = 'true'; readChecks(el.dataset.results, el.querySelector('[data-result-content]'));
      };
      el.ontoggle();
    }
    // 滚到要看的那一次（展开着）；更早的那几次是往下长开的，等长开的动效走完、页面够高了再滚，不然只滚得动一点点
    if ((old || detached) && !selected) {
      selected = true;
      const at = runTime(old || detached);
      requestAnimationFrame(() => Promise.allSettled($('more-runs').getAnimations({ subtree: true }).map(a => a.finished)).then(() => {
        const row = $('rec').querySelector(`li[data-time="${at}"], tr[data-time="${at}"]`);
        if (row?.getClientRects().length) row.scrollIntoView({ block: 'center' }); else $('run-results').scrollIntoView({ block: 'start' });
      }));
    }
  }
  function empty(message, denied = false) {
    stopChecks(); task = null; document.title = '任务详情 · 实况';
    U.html($('task-prompt-facts'), '', false);
    for (const key of ['task-body', 'task-status', 'task-meta', 'task-purpose', 'task-week', 'task-acts', 'crumb-name', 'crumb-group']) $(key).hidden = true;
    U.html($('name'), denied ? field({ visibility: 'owner' }, '这个任务的内容') : esc(message), false);
  }
  if (!id) {
    empty('链接里没有任务编号');
    // 没有任务正文，用共用页眉读口确认当前版本。
    window.Live.watch('home', { view: 'header' }, {});
    for (const button of document.querySelectorAll('.topbar .live-at, .topbar .live-ask')) button.remove();
    $('task-acts').hidden = false;
    U.html($('task-acts'), '<a class="back" href="/live/tasks/">返回计划任务列表，选一项查看详情 ›</a>', false);
  }
  else {
    let changed = false;
    const reading = U.reading(hero.querySelector('.task-hero__copy'), { name: '任务' });
    window.Live.watch(`tasks/${encodeURIComponent(id)}`, null, {
      phase(state) { if (!task && !state.meta?.publicationRevoked && !state.publicPaused && ![403, 404].includes(state.meta?.status) && !U.detailFailure(state)) reading.set(state); },
      data(d, meta) {
        const kind = meta.viewer?.kind || 'public';
        if (kind === viewer && task && task.q !== 'warming' && (!d || !Object.keys(d).length || d.q === 'warming') && !meta.withdrawn && !meta.publicationRevoked) return;
        viewer = kind; packetAt = meta.at; nextReadAt = meta.nextAt; changed = true;
        const page = pageOf(d);
        const allRuns = page && variantOf(d) === 'plan' && page.next_cursor == null && page.total === d.runs.length;
        if (olderViewer !== viewer || meta.publicationRevoked || allRuns) { olderRuns = new Map(); deepCursor = undefined; pickedRun = null; pickAsked = pageLoading = pageFailed = false; olderViewer = viewer; }
        else if (pageOf(task)) keepRuns(task.runs);
        task = d;
      },
      link(state) {
        bar?.set(state);
        const before = offline;
        nextReadAt = state.nextAt;
        offline = !!state.offline;
        document.body.classList.toggle('task-offline', offline);
        if (valid(time(state.now))) now = time(state.now);

        if (state.meta?.status === 403 || protectedField(task)) { empty('这项任务仅本人可见', true); reading.done(false); }
        else if (task?.q === 'warming') empty(U.waitWord);
        else if (task && (changed || before !== offline)) { render(task); reading.done(); }
        else if (!task && U.detailFailure(state)) { empty(state.hostOff ? state.say : U.reconnectDetail); reading.done(false); }
        else if (!task && (state.meta?.publicationRevoked || !['idle', 'wait', 'slow'].includes(state.phase))) {
          const revoked = state.meta?.publicationRevoked;
          if (revoked) {
            for (const key of ['task-status', 'task-meta', 'task-purpose', 'task-week', 'task-acts', 'crumb-name', 'crumb-group',
              'task-stats', 'failure-text', 'failure-checks', 'runs', 'runs-rest', 'run-coverage', 'future-runs', 'future-note', 'facts']) $(key).replaceChildren();
          }
          empty(revoked ? '任务' : state.meta?.status === 404 ? '没有这个任务'
            : (state.publicPaused || state.offline) && state.say || (state.warming ? U.waitWord : miss(receivedResponse(state) ? '任务详情' : '', state.readFailed)));
          if (revoked) reading.set(state); else reading.done();
        }
        changed = false;
        readingNote(stage, state, task && task.q !== 'warming' ? task.source_at ?? task.at ?? packetAt : null);
      },
    });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
