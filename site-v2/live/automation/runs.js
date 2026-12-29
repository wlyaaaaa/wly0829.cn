// 实况 · 自动任务：每一轮的读数 → 页面要的样子。自动任务页（board.js）和一轮的详情页（run/run.js）共用。
// 读口照《数据约定-前端升级》：列表 automation/runs（?category= &status= &date=），详情 automation/runs/{类}/{轮号}。
// 后台给什么都只在这里转；页面只认这里交出来的字段。约定以外、页面先认着的几个字段（后台还没给就照下面的退路写）：
//   列表行 subject {id,title,href,round}（自动修理把几轮收进同一件）、activity（在跑的这会儿在干什么）、outputs（列表里就带上做出来的东西）；
//   详情 why_text、timeline[]、prompt_text、prev_run_id / next_run_id。思考摘要和最后的回复照约定去读 conversation.href 那份对话（chats/{id}）。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, P = window.AutomationPresentation;
  const CATS = ['auto-repair', 'message-review', 'translator', 'weekly-rules', 'weekly-laptop', 'excerpt', 'ai-commitments'];
  const RETIRED = 'weekly-live';
  // 后台的 categories[].title 优先；已退役的 weekly-live 仅保留给历史旧轮详情回看（live-runs.js / batch-home.js 同步保留），不进当前 activeCategories。
  const NAMES = { 'auto-repair': '自动修理', 'message-review': '替你看新消息', translator: '翻译官', 'weekly-rules': '每周规矩复核',
    'weekly-laptop': '笔记本每周巡检', 'weekly-mcp': '主副机 MCP 每周治理', 'weekly-live': '实况每周对一遍', excerpt: '摘一句', 'ai-commitments': 'AI 约好的事' };
  const FAMILIES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' };
  const list = v => Array.isArray(v) ? v : [];
  const str = v => typeof v === 'string' ? v.trim() : '';
  const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const isCategoryId = id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
  const hasRoster = d => d?.q !== 'warming' && Array.isArray(d?.categories);
  // 摘一句的今日条数独立订阅。新日期没读到前，旧数带原日期。
  function watchDates(redraw, { excerpt, rollover } = {}) {
    let day, sub, last, offlineDay;
    const today = () => T.dayKey(window.Live?.clock?.() ?? new Date().toISOString());
    function readExcerpt() {
      const now = today(), date = offlineDay && offlineDay < now ? offlineDay : now;
      if (day === date) return;
      day = date;
      sub?.stop();
      sub = window.Live.watch('automation/runs', { category: 'excerpt', date }, { phase(st) {
        if (day !== date) return;
        // 只用主表的原采时，不借别的卡片的时间。恢复后再订阅今天。
        offlineDay = st.offline && st.conn?.mainShownAt ? T.dayKey(st.conn.mainShownAt) : null;
        const now = today();
        if (date !== (offlineDay && offlineDay < now ? offlineDay : now)) {
          last = null;
          redraw();
          queueMicrotask(readExcerpt);
          return;
        }
        const viewer = T.viewerOf(st);
        if (st.publicPaused || st.meta?.withdrawn || st.meta?.publicationRevoked) last = null;
        else if (T.known(st.data?.total)) last = { date, total: st.data.total, viewer };
        else if (last?.viewer !== viewer || !st.offline && st.meta?.status >= 400 && !window.AutomationPresentation.retrying(st)) last = null;
        redraw();
      } });
    }
    if (excerpt) queueMicrotask(readExcerpt);
    window.AutomationPresentation.onDayChange(() => {
      rollover?.();
      if (excerpt) readExcerpt();
      // 暂停弹窗里只有相对日名会变，保留所有选项和手选值。
      const midnight = Date.parse(today());
      for (const option of document.querySelectorAll('#au-pause[open] select[name="day"] option')) {
        const distance = (Date.parse(option.value) - midnight) / 86400000;
        const suffix = ['（今天）', '（明天）', '（后天）'][distance] || '';
        const text = option.textContent.replace(/（(?:今天|明天|后天)）$/, '') + suffix;
        if (option.textContent !== text) option.textContent = text;
      }
      redraw();
    });
    return viewer => last?.viewer === viewer ? `${last.date === today() ? '今天' : last.date + ' '}摘了 ${T.int(last.total)} 句` : '';
  }
  function activeCategories(d) {
    const rows = new Map(list(d?.categories).map(c => [c.id, c]));
    const ids = Array.isArray(d?.board_category_ids) ? d.board_category_ids : CATS;
    return ids.filter(id => id !== RETIRED && isCategoryId(id)).map(id => rows.get(id)).filter(Boolean);
  }

  // 这类任务的“你”指本人，访客版换称呼。
  function catName(id, viewer, title) {
    const fallback = Object.hasOwn(NAMES, id) ? NAMES[id] : id || '';
    const name = id === 'message-review' ? fallback : typeof title === 'string' && title ? title : fallback;
    return viewer === 'owner' ? name.replace(/^替本人/, '替你') : name.replace(/^替你/, '替本人');
  }
  // 哪一家：worker.host 优先；没给就按型号猜（GPT 走 Codex，Gemini 走 Antigravity）
  function familyOf(worker) {
    const host = str(worker?.host).toLowerCase();
    if (FAMILIES[host]) return host;
    const model = str(worker?.model).toLowerCase();
    return /^(claude|opus|sonnet|haiku|fable)/.test(model) ? 'claude' : /^(gpt|codex)/.test(model) ? 'codex' : /^gemini/.test(model) ? 'antigravity' : '';
  }
  // “GPT-6.2 Sol · xhigh”“Claude Opus 5.5 · medium”；程序自己办的写“程序”
  function whoOf(worker) {
    if (worker?.kind === 'program') return { program: true, text: '程序直接办，没叫 AI', short: '程序直接办，没叫 AI' };
    const family = familyOf(worker), model = str(worker?.model);
    const name = model && family === 'claude' && !/^claude/i.test(model) ? `Claude ${model}` : model;
    const text = [name, str(worker?.effort)].filter(Boolean).join(' · ');
    return { program: false, text: text || (worker?.kind === 'ai' ? 'AI（型号没记下）' : ''), short: text };
  }
  const runPath = (category, id) => category && id ? T.path('/live/automation/run/', { type: category, run: id }) : '';
  function shortTitle(value) {
    if (typeof value !== 'string') return value;
    const chars = Array.from(value.trim().split(/(?<=[。！？；])|\r?\n/u, 1)[0]);
    return chars.length > 60 ? chars.slice(0, 59).join('') + '…' : chars.join('');
  }
  // “用谁”点进智能体页看这一家干了多少：落在“三家各干了多少活”那块、亮出这一家（和首页智能体卡同一个落点，只看一家一律 ?family=）
  const agentsPath = (family, today = false) => !FAMILIES[family] ? '' : today
    ? `/live/agents/?hours=today&family=${family}#hours` : `/live/agents/?family=${family}#work`;
  const minutesBetween = (a, b) => { const x = T.stamp(a), y = T.stamp(b); return x != null && y != null && y >= x ? (y - x) / 60000 : null; };
  function elapsedTime(seconds, precise = false) {
    if (num(seconds) == null || seconds < 0) return '';
    if (seconds < 60) return seconds > 0 && seconds < 1 ? '不到 1 秒' : `${T.dec(seconds)} 秒`;
    return precise ? `${T.dec(seconds / 60)} 分钟` : U.minutes(seconds / 60);
  }
  function runningTime(row, reading) {
    const elapsed = row?.queuedOnly ? null : minutesBetween(row?.startedAt, reading?.meta?.at);
    return elapsed == null ? '' : elapsedTime(elapsed * 60);
  }
  // 旧包把缺用时也算成 0。合计和每一类只认各自时段的覆盖情况，不用七天的 q 推断今天。
  function usageTime(d, period, category) {
    const u = d.ai_usage || {}, row = category ? category.ai_usage : u.total;
    const result = period === 'today' ? d.results_today : d.results_7d;
    const raw = row?.[period + '_seconds'];
    const s = raw === undefined && !category ? result?.ai_seconds : raw;
    const complete = category ? row?.today_coverage_complete === true :
      (u.seven_day_coverage_complete ?? d.results_7d?.ai_coverage_complete) != null &&
      (u[period + '_coverage_complete'] ?? result?.ai_coverage_complete) === true;
    if (!T.known(s) || !s && !complete) {
      const reason = s === 0 ? '未确认' : '没记到';
      return { text: '用时' + reason, reason };
    }
    const minutes = complete ? Math.round(s / 60) : Math.floor(s / 60);
    const amount = s < 60 ? `${s} 秒` : `${T.int(minutes)} 分钟`;
    return { seconds: s, minutes, complete, amount, text: (complete ? '已用 ' : '至少用了 ') + amount };
  }
  function callUsage(d, period, category) {
    const u = d.ai_usage || {}, calls = (category ? category.ai_usage : u.total)?.[period + '_calls'];
    const t = usageTime(d, period, category);
    const checked = t.complete && !(u.unregistered_today > 0) && (!u.unregistered_q || u.unregistered_q === 'ok');
    const count = !T.known(calls) || !calls && u.q === 'unknown' ? '调用次数没查全'
      : calls > 0 ? `记到 ${T.int(calls)} 次新调用` : checked ? '没有新调用' : '没记到新调用';
    return count + '，' + (t.reason ? t.text : (t.complete ? '计入用时 ' : '至少计入用时 ') + t.amount);
  }
  const callBasis = 'AI 调用次数按启动当天算，用时按天分';
  const OUTPUT = {
    owner_item: { where: '等你的事那张卡', go: '去那张卡' },
    ledger_item: { where: '账本那件', go: '去账本那件' },
    commit: { where: '提交', go: '看提交' },
    document: { where: '文档', go: '打开' },
  };
  function output(o, viewer) {
    const kind = OUTPUT[o?.kind] ? o.kind : 'document', meta = OUTPUT[kind];
    const action = str(o?.action_text) || (o?.action === 'created' ? '新建了' : o?.action === 'updated' ? '更新了' : '');
    const where = viewer === 'owner' ? meta.where : meta.where.replace('等你的事', '等本人的事');
    // 提交：后台给的是 GitHub 地址（站外）。本人版照给链接；访客版 href 不给：本人的仓库有公开有私有，后台没标是哪种，访客点到私有的会 404（验收 11-24 07:15）。
    // githubHref 两版都留着原地址：一轮页访客版照样摆同一颗“看提交 ›”，点了由可信设备说明框拦下、不跳走（本人 11-26 改选）；自动任务页的卡片仍只认 href
    const github = kind === 'commit' && typeof o?.href === 'string' && o.href.startsWith('https://github.com/');
    // file：成品的本机文件（local_path，一轮页拿它和回执里记下的那条对是不是同一份文件）
    return { kind, id: o?.id, title: o?.title, labels: o?.visitor_labels, action, where: str(o?.card_text) || where, version: o?.version, file: str(o?.local_path),
      href: T.path(o?.href) || (github && viewer === 'owner' ? o.href : ''), github, githubHref: github ? o.href : '', go: meta.go };
  }

  const repairStepCopy = {
    verify: ['复看', '这一轮不修，只看上次的问题有没有又出现、是不是已经好了。'],
    install_wait: ['等安装', '修法已经做好，这一轮在等机会装上；还没装，所以不算试过。'],
    rolled_back: ['试装后退回', '修法装上去试了，验收没过，已经退回上一版，原来的样子没变。'],
    installed: ['装上修法', '这一轮把已经做好的修法装进电脑上正在用的版本，装完核对过结果。'],
    await_run: ['等原任务再跑', '修法已经装上，要等原来那个任务下次自己跑一遍，才知道好没好；这一轮不算又修了一次。'],
    handoff: ['转给你', '这件要你拿主意或动手，这一轮把它交给了你，自动修理不再自己接着修。'],
    judged: ['看过', '这一轮看了现在的情况，判断先不修，没有改东西。'],
    other: ['处理', '这一轮不算一轮修理，做了什么看下面的结果。'],
  };
  const repairStepResult = {
    recovered: '已经好了', still_open: '还没好，接着看', verify_failed: '这次没看成',
    publication_busy: '发版占着，排下一次', preflight_failed: '装前检查没过，没装',
    rolled_back: '装上后验不过，已退回原样',
    verified_both: '装上了，两版都核过', verified_visitor: '装上了，资料锁着只核了访客版',
    installed: '修法已装上', choose: '请你选', do: '请你动手', know: '告诉你一声',
    wont_fix: '定了不修',
  };
  function repairStep(r, viewer) {
    const step = r.repair_step;
    if (r.category !== 'auto-repair' || r.subject?.round > 0 || !step || !Object.hasOwn(repairStepCopy, step.kind)) return null;
    const [label, intro] = repairStepCopy[step.kind];
    const deferred = step.result === 'deferred';
    const review = deferred ? T.when(step.next_at) : '';
    const result = deferred ? (review ? `约好 ${review} 再看` : '先放着')
      : Object.hasOwn(repairStepResult, step.result) ? repairStepResult[step.result] : '';
    let next = '';
    if (!deferred && T.stamp(step.next_at) != null) next = step.kind === 'await_run' ? T.when(step.next_at) : T.clock(step.next_at);
    const description = viewer === 'owner' ? intro : asOwner(intro, viewer).replace('交给了你', '交给了本人');
    return { label: asOwner(label, viewer), intro: review ? `${description}${result}。` : description, result: asOwner(result, viewer), next };
  }

  // 汇总和轮次表各自刷新。只用同版已结束的结果补上较慢的汇总，链接和文字一起换。
  function latestResult(c, rows, state, runs) {
    let result = c.last_result;
    if (!result || !runs?.data || T.viewerOf(runs) !== T.viewerOf(state) || runs.publicPaused ||
        runs.meta?.withdrawn || runs.meta?.publicationRevoked ||
        state.meta?.manualReading || runs.meta?.manualReading || U.visitorWholeHidden(c) ||
        U.visitorWholeHidden(result) || U.visitorWholeHidden(result, ['$', 'text'])) return result;
    for (const row of rows) {
      if (row.category !== c.id || row.from === 'running' || !row.finishedResult || !row.summary ||
          !window.Live.olderBlock(result, { at: row.finishedAt })) continue;
      result = { at: row.finishedAt, started_at: row.startedAt, run_id: row.id,
        success: row.status === 'completed', text: row.summary, counts_as_round: true,
        visitor_labels: { text: row.visitor_labels?.summary },
        visitor_hidden_fields: { text: row.visitor_hidden_fields?.summary } };
    }
    return result;
  }

  // 列表一行
  // 程序交回一轮和原故障恢复是两件事，不能拿 completed 当修好的证据。
  function repairResult(r) {
    if (r.category !== 'auto-repair' || r.status === 'running' || !r.subject || U.visitorWholeHidden(r)) return '';
    const result = r.repair_step?.result;
    const verdict = r.outcome === 'waiting_verify' ? '原问题等下次运行验证'
      : ['not_fixed', 'not_done'].includes(r.outcome) || ['still_open', 'rolled_back'].includes(result) ? '原问题还没解决'
      : r.outcome === 'fixed' || result === 'recovered' ? '原问题已解决'
      : ['repo_cleanup', 'repo_checked'].includes(r.outcome) ? '' : '原问题是否解决还没确认';
    return [r.status === 'completed' && '程序这轮跑完', verdict].filter(Boolean).join(' · ');
  }
  function run(raw, viewer) {
    const r = raw || {}, category = str(r.category), status = ['running', 'completed', 'incomplete'].includes(r.status) ? r.status : 'unknown';
    const who = whoOf(r.worker), started = r.started_at || r.queued_at;
    // 业务结束可能是后来发现缺回执的时刻。AI 用时只取实测，旧包只有分钟时保留它的精度。
    const seconds = num(r.duration_seconds);
    const minutes = r.duration_partial && !(seconds > 0) ? null : seconds != null ? seconds / 60
      : Object.hasOwn(r, 'duration_seconds') ? null : num(r.duration_minutes);
    const workedTime = minutes == null ? '' : r.duration_partial ? `至少 ${seconds < 60 ? elapsedTime(seconds) : U.minutes(Math.floor(minutes))}`
      : seconds != null ? elapsedTime(seconds, true)
      : minutes === 0 ? '不到 1 分钟' : `${T.dec(minutes)} 分钟`;
    // 暂缓：后台把“暂时不修”（自动修理修了还没好、由做事的 AI 判断先等下一次检查点）记成 outcome deferred，status 有时是 incomplete、有时是 completed。
    // 这不是失败：页面上灰点、写“暂时不修”，不写“没做成”、不标红（M674）。不管记的是跑完还是没做成，标了 deferred 的都照暂缓显示（主控 11-25 定）。
    // status 照后台原样；自动任务页“只看跑完的”“只看没做成的”两个筛选都不含暂缓的轮次（board.js）。
    const deferred = status !== 'running' && str(r.outcome) === 'deferred';
    // 笔记本每周巡检真离线（outcome offline：台式机读到笔记本明确不在线）只记“笔记本这周没连上”，按设计不算故障（M1457）：
    // 跟暂缓同一档灰点、不标红，不写“没做成”。读不出在不在线（outcome online_unreadable）照旧算没做成、标红
    const away = status === 'incomplete' && category === 'weekly-laptop' && str(r.outcome) === 'offline';
    const checked = num(r.checked_messages) ?? num(r.messages);
    const emptyCheck = status === 'completed' && r.check_only === true && r.outcome === 'no_new' && (checked == null || checked === 0);
    const subject = r.subject && (r.subject.id || r.subject.title) ? {
      id: r.subject.id || r.subject.title, title: r.subject.title, visitor_labels: r.subject.visitor_labels, visitor_hidden_why: r.subject.visitor_hidden_why, visitor_rewrite_why: r.subject.visitor_rewrite_why, visitor_hidden_fields: r.subject.visitor_hidden_fields, href: T.path(r.subject.href),
      round: num(r.subject.round), installProgress: r.subject.install_progress_label,
    } : null;
    return {
      key: `${category}:${r.run_id}`, category, id: str(r.run_id), status, outcome: str(r.outcome), deferred, away, emptyCheck, trigger: r.trigger, who, family: familyOf(r.worker),
      excerptFallback: category === 'excerpt' && status === 'incomplete' && r.outcome === 'fallback',
      queuedAt: r.queued_at, startedAt: started, finishedAt: r.finished_at, lastAt: r.last_activity_at || r.finished_at || started,
      finishedResult: !deferred && !away && !r.check_only && r.counts_as_round === true &&
        !U.visitorWholeHidden(r) && !U.visitorWholeHidden(r, ['$', 'summary']) && (status === 'completed' && r.run_state?.kind === 'completed' ||
          status === 'incomplete' && r.run_state?.kind === 'problem'),
      minutes, workedTime, queuedOnly: !r.started_at && !!r.queued_at,
      recordedOnly: seconds == null || category === 'message-review' && r.outcome === 'failed',
      missingTime: status !== 'running' && r.worker?.kind === 'ai' && minutes == null,
      summary: r.summary, reason: r.reason, previousVersion: num(r.previous_version), activity: r.activity, subject,
      three: r.three && typeof r.three === 'object' ? r.three : null,
      repairStep: repairStep(r, viewer), repairResult: repairResult(r),
      outputs: list(r.outputs).map(o => output(o, viewer)), outputCount: num(r.output_count),
      resumes: str(r.resumes_run_id), resumedBy: str(r.resumed_by_run_id),
      conversation: r.conversation_available === true, receipt: r.receipt_available === true,
      // M684：本人读口给的访客差异标记（conversation 标的是这轮所挂的对话），原样带着给页面挂签
      visitor_labels: r.visitor_labels, visitor_hidden_fields: r.visitor_hidden_fields, visitor_hidden_why: r.visitor_hidden_why, visitor_rewrite_why: r.visitor_rewrite_why,
      // 对话本身不公开，结果和对话的可见性分开看。
      hidden: r.conversation?.unavailable_reason === 'private' || r.visitor_labels?.conversation === 'hidden', hiddenWhy: str(r.conversation?.hidden_why),
      href: runPath(category, r.run_id),
      // 这一轮的状态标签（后台第 12 轮起给，列表和详情同源）：行上直接写 label 和 reason；登录失效、转给你有事项时 statusHref 能点；
      // 列表按 sortAt 从新到旧排。没给时为空，页面照原来的写法
      statusKind: str(r.status_kind), statusLabel: r.status_label,
      statusReason: r.status_reason ?? (category === 'translator' && ['failed', 'error'].includes(r.outcome) ? r.headline : null),
      statusHref: T.path(r.status_href), sortAt: r.sort_at,
    };
  }

  // 暂缓的轮次标题一律短：只写“暂时不修”，说明不进标题（主控 11-25：同一种暂缓轮次只留一种排法）。
  // 说明：summary 去掉这件活的名字（标题前半已写过）和打头的“暂时不修”后剩下的；后台的 reason 写了“暂时不修”以外的原因、summary 又是空的，就用 reason。
  // 一轮页“这一轮做成了什么”写全文，列表卡那行小字也照它写（见下）。F 是页面的转义写法
  function deferredNote(r, F) {
    const summary = F(r.summary, '结果'), thing = r.subject ? F(r.subject.title, '这件活') : '', reason = F(r.reason, '原因');
    let note = thing ? withoutSubject(summary, thing) : summary;
    for (const lead of [reason, '暂时不修']) if (lead && note.startsWith(lead)) note = note.slice(lead.length).replace(/^\s*[·:：。]\s*/, '');
    return note || (reason && reason !== '暂时不修' ? reason : '');
  }
  // 列表卡那行小字：为什么放着、现在在等什么（本人要知道为什么放着、在等什么，R53）。
  // 后台 reason 写了真原因就用它；否则用说明全文，整段照给、能换行，不截断。卡顶那行已经说过的句子不再写
  function deferredWhy(r, F) {
    // 卡片上面那行已经写了这件活的名字：原因或其中一句的意思已经包含在那行里（去掉标点、空格再比），就不再写一遍
    const thing = r.subject ? F(r.subject.title, '这件活') : '', bare = x => String(x || '').replace(/[\s\p{P}\p{S}]/gu, '');
    const same = x => !bare(x) || x === '暂时不修' || !!thing && bare(thing).includes(bare(x));
    const reason = F(r.reason, '原因');
    if (!same(reason)) return reason;
    // 按句分开（句号、问号、叹号，分号不拆），去掉卡顶那行已经说过的句子，剩下的连成一段，末尾的句号去掉（后面还接着“ · 几点”）
    const parts = deferredNote(r, F).split(/(?<=[。！？])/).map(x => x.trim()).filter(x => x && !same(x));
    return parts.join('').replace(/[。！？\s]+$/, '');
  }

  // 后台的 summary 常把这件活的名字再写一遍（“转给你 · 收拾仓库……”“暂时不修 · 内存守护……。独立复核通过……”）。
  // 那件已经写在前面（标题前半、卡片上面那行）时，summary 里那件的名字去掉，留下前面的结论和后面的交代；
  // 只在那件的名字单独成段（前后是开头结尾、“ · ”、冒号、句号）时去，夹在句子中间的不动。都是 F 转义过的字
  function withoutSubject(summary, thing) {
    const at = summary && thing ? summary.indexOf(thing) : -1;
    if (at < 0) return summary;
    const before = summary.slice(0, at), after = summary.slice(at + thing.length);
    if (before && !/(\s*[·:：]\s*|[。！？；])$/.test(before) || after && !/^(\s*[·:：]|[。！？；])/.test(after)) return summary;
    const head = before.replace(/\s*[·:：]\s*$/, ''), tail = after.replace(/^(\s*[·:：]\s*|[。！？；]\s*)/, '');
    return head && tail ? `${head}${/[。！？；]$/.test(head) ? '' : ' · '}${tail}` : head || tail;
  }

  // 翻译官早先几轮的结果把同一版说了两遍（“写好了《他要什么》第 18 版。《他要什么》第18版已写好，还有……”），后半那遍去掉；后来的轮次后台只写一遍，不受影响
  const oneVersion = (s, withMessageCount = false) => typeof s === 'string'
    ? s.replace(/(写好了(《[^》]+》)第\s*(\d+)\s*版)(，本次依据\s*\d+\s*条消息)?。\s*\2第\s*\3\s*版已写好(?=[，。！？；]|$)/u,
      (match, lead, _title, _version, count) => count && !withMessageCount ? match : lead + (count || ''))
    : s;

  // 对话正文和访客可见页头都通过同一轮内的后台读口显示。
  function chatOf(conv) {
    const chatId = href => {
      const id = /\/chats\/([^/?#]+)/.exec(href)?.[1] || (/^\/live\/chat\/\?(?:.*&)?id=([^&#]+)/.exec(href)?.[1]);
      return id ? decodeURIComponent(id) : '';
    };
    const chat = chatId(str(conv?.href));
    const header = conv?.content_locked === true ? chatId(str(conv.header_href)) : '';
    return { available: conv?.available === true && !!chat, id: chat, resource: chat || header ? `chats/${encodeURIComponent(chat || header)}` : '',
      state: str(conv?.state), locked: conv?.content_locked === true,
      // 看不到的原因：private 是对访客藏了（hidden_why 写为什么），not_saved 是真没存下来；后台第 17 轮起给（主持 11-24 07:24）
      reason: ['private', 'not_saved'].includes(conv?.unavailable_reason) ? conv.unavailable_reason : '', why: str(conv?.hidden_why),
      // 卡头的事实：几条消息，和对话的软件、型号档位、状态、时刻、第几步、帮手数（metadata，有记录才给）；对话对访客藏着时两版也都给
      count: num(conv?.message_count), meta: conv?.metadata && typeof conv.metadata === 'object' ? conv.metadata : null };
  }
  // 一轮的详情
  function detail(raw, viewer) {
    const d = raw || {}, base = run(d, viewer), receipt = d.receipt || {};
    const site = h => typeof h === 'string' && h.startsWith('/live/') ? T.path(h) : '';
    return { ...base,
      workedMinutes: base.minutes,
      why: d.why_text,
      // 暂缓那一轮的“暂时不修”一步是灰点：后台对记成没做成的给 warn（这里落成灰），记成跑完的却给 ok（绿），这里一律落成灰（主控 11-25）
      timeline: list(d.timeline).map(t => ({ at: t.at, text: t.text, tone: base.deferred && typeof t.text === 'string' && t.text.includes('暂时不修') ? 'info' : ['ok', 'bad', 'info'].includes(t.tone) ? t.tone : 'info', href: t.run_id ? runPath(base.category, t.run_id) : T.path(t.href) })),
      conversation: chatOf(d.conversation),
      steps: viewer !== 'owner' && (base.hidden || d.conversation?.content_locked) ? [] : list(d.steps),
      stepsGap: str(d.steps_gap),
      receipt: { visitor_labels: receipt.visitor_labels, available: receipt.available === true, href: site(receipt.href), recorded: list(receipt.recorded), told: receipt.told, scan: receipt.scan,
        ...(viewer === 'owner' ? { checks: receipt.checks, following: list(receipt.following),
          recovered: list(receipt.recovered), cleanup: str(receipt.cleanup) } : {}),
        closingNote: receipt.closing_note,
        originalText: typeof receipt.original_text === 'string' && (viewer === 'owner' || !receipt.source?.content_locked) ? receipt.original_text : '' },
      prompt: d.prompt_text, prev: str(d.prev_run_id), next: str(d.next_run_id),
      // 一轮的页照“一轮的页-v1”：三格（发生了什么、有什么影响、接下来）、没做成的真原因（stop）、属于账本哪件（ledger_item，group 是欠着 owed／放着 parked）、
      // AI 约好的事是谁约的（promised_by）。后台没给的是 null，页面照现在的样子退回
      headline: d.headline,
      stop: d.stop && typeof d.stop === 'object' ? { kind: str(d.stop.kind), text: d.stop.text, step: d.stop.step,
        until: d.stop.until_at, visitor_labels: d.stop.visitor_labels, visitor_hidden_why: d.stop.visitor_hidden_why, visitor_rewrite_why: d.stop.visitor_rewrite_why } : null,
      ledger: d.ledger_item && typeof d.ledger_item === 'object' ? { visitor_labels: d.ledger_item.visitor_labels, title: d.ledger_item.title, href: T.path(d.ledger_item.href), look: num(d.ledger_item.look), lookMax: num(d.ledger_item.look_max), group: str(d.ledger_item.group) } : null,
      promisedBy: d.promised_by && typeof d.promised_by === 'object' ? { visitor_labels: d.promised_by.visitor_labels, title: d.promised_by.title, href: T.path(d.promised_by.href), host: str(d.promised_by.host) } : null,
    };
  }

  // 列表读口的一页 → 行；读不到（读口还没装上是 404）时 rows 为 null
  function page(data, viewer) {
    if (!data || !Array.isArray(data.items)) return null;
    return { rows: data.items.map(r => run(r, viewer)).filter(r => r.category && r.id), total: num(data.total), more: !!data.next, window: data.window };
  }

  // 老读数的退路：每一轮的读口还没装上时，拿 automation 里已有的在跑、最近几次拼出卡片（点不开经过）
  function fallback(d, viewer) {
    const rows = [];
    for (const a of list(d?.active_categories)) rows.push({ key: `active:${a.category}:${a.started_at}`, category: a.category, id: '', status: 'running', trigger: '',
      who: whoOf(null), family: '', startedAt: a.started_at, lastAt: a.started_at, summary: a.title, activity: a.step_text, outputs: [], href: '', legacy: true });
    for (const c of list(d?.categories)) for (const r of list(c.recent_runs)) rows.push({ key: `recent:${c.id}:${r.at}`, category: c.id, id: '', status: 'completed', trigger: '',
      who: whoOf({ kind: 'ai', model: c.model, effort: c.model_effort }), family: familyOf({ model: c.model }), finishedAt: r.at, lastAt: r.at, summary: r.summary,
      visitor_labels: r.visitor_labels, visitor_hidden_fields: r.visitor_hidden_fields, visitor_hidden_why: r.visitor_hidden_why, visitor_rewrite_why: r.visitor_rewrite_why,
      outputs: r.ledger_href ? [output({ kind: 'ledger_item', href: r.ledger_href }, viewer)] : [], href: '', legacy: true });
    return rows;
  }

  // 快讯条：只放开始、跑完、停了，不放摘一句（本人 11-24 01:36 FEDQ1）。有每一轮的行就照它排，没有就拿后台的 feed 筛
  function ticker(d, rows, viewer) {
    const cut = Date.now() - 3 * 86400000, out = [], cats = list(d?.categories);
    const title = id => U.fieldText(catName(id, viewer, cats.find(c => c.id === id)?.title), viewer);
    const text = v => U.fieldText(v, viewer) || '';
    const say = v => U.visitorPrivateText(v, viewer, '这一轮的描述') || U.esc(v);
    const message = (word, body) => `<span><em>${word}</em>${body ? ' ' + say(body) : ''}</span>`;
    const fieldMark = (item, key) => P.resultTag(item, key, viewer, say(text(item[key]).trim()), '这条快讯');
    const startBody = (body, actor) => {
      const words = asOwner(body, viewer).trim().replace(/[。.]$/u, ''), name = asOwner(actor, viewer).trim();
      return name && (words === name || words === `${name}正在进行`) ? '' : body;
    };
    const stoppedBody = (body, version) => {
      const reason = body
        .replace(/^(?:[^。]+? · )?(?:这一轮)?没做成[：:]\s*/u, '')
        .replace(/权限不够，停了；/u, '权限不够，')
        .replace(/权限不够，停了(?=[。]|$)/u, '权限不够')
        .replace(/。(?=仍用第\s*\d+\s*版。?$)/u, '；');
      return version > 0 && !/仍用第\s*\d+\s*版。?$/u.test(reason)
        ? `${reason.replace(/[。.]$/u, '')}；仍用第 ${version} 版。` : reason;
    };
    if (rows?.length) {
      for (const r of rows) {
        if (r.category === 'excerpt' || r.legacy) continue;
        const mark = key => fieldMark(r, key);
        const actor = title(r.category), what = r.subject ? `${text(r.subject.title)}${r.subject.round ? ` 第 ${r.subject.round} 轮` : ''}` : text(r.summary);
        if (r.status === 'running' && T.stamp(r.startedAt)) {
          const body = startBody(what, actor);
          out.push({ at: r.startedAt, actor, mark: body && (r.subject ? fieldMark(r.subject, 'title') : mark('summary')), html: message('开始', body), href: r.href, tone: 'ok' });
        }
        if (r.status === 'completed' && !r.deferred && T.stamp(r.finishedAt)) {
          const empty = r.category === 'translator' && r.emptyCheck;
          const label = empty ? '空查' : r.repairResult || '跑完', summary = text(r.summary) || (empty ? '查过，没有新消息' : r.repairResult ? '' : '跑完了');
          out.push({ at: r.finishedAt, actor, mark: mark('summary'), html: message(label, summary), href: r.href, tone: empty ? 'info' : 'ok' });
        }
        if (r.deferred && T.stamp(r.finishedAt || r.lastAt)) out.push({ at: r.finishedAt || r.lastAt, actor, mark: mark('summary'), html: message('暂时不修', text(r.summary).replace(/^暂时不修\s*[·:：]\s*/, '') || '等下一次检查'), href: r.href, tone: 'info' });
        else if (r.away && T.stamp(r.finishedAt || r.lastAt)) out.push({ at: r.finishedAt || r.lastAt, actor, mark: mark(text(r.reason) ? 'reason' : 'summary'), html: message('没查', text(r.reason) || text(r.summary) || '笔记本这周没连上'), href: r.href, tone: 'info' });
        else if (r.status === 'incomplete' && T.stamp(r.finishedAt || r.lastAt)) {
          const reason = text(r.reason) || '没做成';
          out.push({ at: r.finishedAt || r.lastAt, actor, mark: mark('reason'), html: message('停了', r.category === 'translator' ? stoppedBody(reason, r.previousVersion) : reason), href: r.href, tone: 'bad' });
        }
      }
    } else {
      const excerpt = title('excerpt');
      const active = new Set(list(d?.active_categories).map(r => `${title(r.category)}|${T.stamp(r.started_at)}`));
      for (const r of list(d?.feed)) {
        const actor = text(r.actor);
        if (actor === excerpt || /[?&]type=excerpt\b/.test(r.href || '') || !/start|done|finish|fail|stop|pause|incomplete/.test(r.kind || '')) continue;
        const word = /start/.test(r.kind) ? '开始' : /done|finish/.test(r.kind) ? '跑完' : '停了';
        if (word === '开始' && !active.has(`${actor}|${T.stamp(r.at)}`)) continue;
        let body = text(r.text).replace(/^(正在跑|已经?跑完|停了)[：:]\s*/, '');
        const stopped = word === '停了' && actor === title('translator');
        if (stopped) body = stoppedBody(text(r.reason) || body, num(r.previous_version));
        if (word === '开始') body = startBody(body, actor);
        out.push({ at: r.at, actor, mark: body && fieldMark(r, stopped && text(r.reason) ? 'reason' : 'text'), html: message(word, body), href: r.href, tone: word === '停了' ? 'bad' : 'ok' });
      }
    }
    for (const p of list(d?.provider_pauses)) out.push({ at: p.started_at, actor: list(p.categories).map(title).join('、'), html: message('停了', p.reason === 'login' ? '登录过期' : '额度用完'), tone: 'bad' });
    return out.filter(r => T.stamp(r.at) > cut).sort((a, b) => T.stamp(b.at) - T.stamp(a.at)).slice(0, 30)
      .map(r => ({ ...r, html: oneVersion(r.html) })).map(r => viewer === 'owner' ? r : { ...r, actor: asOwner(r.actor, viewer), html: asOwner(r.html, viewer) });
  }

  // 对话不公开时，仍可公开这一轮的结果。两处各自标明。
  const HIDDEN_NOTE = '计划、思考摘要和回复仅本人可见';
  function roundTag(r, viewer, summaryShown) {
    const chat = U.visitorLabel(r, 'conversation', '这一轮的对话', viewer) || (r.hidden ? U.visitorHiddenTag('这一轮的对话', r.hiddenWhy && r.hiddenWhy !== HIDDEN_NOTE ? r.hiddenWhy : '', viewer, '访客看不到对话') : '');
    const labels = { $:'这一轮自动任务', activity:'这一轮自动任务的进展', title:'这一轮自动任务的标题', ...(!summaryShown && {summary:'这一轮的结果摘要'}) };
    return chat + Object.entries(labels).map(([key, name]) => U.visitorLabel(r, key, name, viewer)).join('');
  }

  // 文档后面补的“第 N 版”：后台的标题里已经写了这一版（“《他要什么》第 15 版”）就不再补，免得“第 15 版 第 15 版”
  function versionTail(o, viewer) {
    if (!o?.version) return '';
    const title = U.fieldText(o.title, viewer).replace(/\s+/g, ''), v = String(o.version).replace(/\s+/g, '');
    return title.includes(`第${v}版`) ? '' : ` 第 ${U.esc(String(o.version))} 版`;
  }

  // 访客版称呼：页面上指本人的“你”写“本人”（如替本人看新消息、等本人打开、需要本人操作）。
  // 接口里的字后台不改，由页面在画之前换；只换指本人的那几种说法（前面是替、转给、等、需要……，或后面跟着的、来、定、操作……），引号里别人说的“你好”这类不碰
  const YOU = /(替|转给|交给|发给|留给|给|等|需要|要|请|提醒|告诉|让|帮|问|叫|找)你(?!们)|你(?!们)(?=的|来|定|选|看|点|操作|确认|打开|处理|拍板|验证|登录|决定|知道|过目|回复|手动|亲自)/g;
  const original = html => `<!--automation-original-->${html}<!--/automation-original-->`;
  const asOwner = (html, viewer) => viewer === 'owner' || typeof html !== 'string' ? html
    : html.split(/(<!--automation-original-->[\s\S]*?<!--\/automation-original-->)/g)
      .map((part, i) => i % 2 ? part : part.replace(YOU, (_, verb) => verb ? `${verb}本人` : '本人')).join('');

  window.AutomationRuns = { CATS, NAMES, RETIRED, FAMILIES, isCategoryId, hasRoster, watchDates, activeCategories, catName, familyOf, whoOf, latestResult, run, detail, page, fallback, runPath, shortTitle, agentsPath, minutesBetween, elapsedTime, runningTime, usageTime, callUsage, callBasis, ticker, deferredNote, deferredWhy, withoutSubject, oneVersion, asOwner, original, roundTag, versionTail };
})();
