// 实况 · 自动任务：后台 AI 替本人干的各类活。照本人 01:04 批的“自动任务页第一屏-v1”（本人 11-24 13:00：图 8 融进图 9）：
// 页头、停等条、四个按钮（全部、进行中、当前问题、近 72 小时已结束，带各自的单位）；“全部”是现役类别表（任务和怎么干、现在、上次结果、近 30 天、用谁、开关），
// 表下各家自带的定时、这周替你做成了、近 7 天用时；“进行中”“近 72 小时已结束”是一轮一张卡（自动修理一件一张卡），“当前问题”按天排一长列。
// 一类点进去是这一类的页 /live/automation/category/?type=<类>，“怎么干 ›”是 /live/automation/how/?type=<类>（主控 01:29 定单做一页）。
// 读 /computer-access/live/v1/automation 和每一轮的列表 automation/runs（取数和转换在 runs.js）。
// 网址：?view=running|problems|done 按下哪个按钮；?family=claude|codex|antigravity 只看一家（旧链接的 ?host= 也认）；?date=today|yesterday|YYYY-MM-DD 只看那天；?status=running|completed|incomplete 只看一种结局。
// 旧链接：?category=<类>、?type=<类> 转到这一类的页，?type=<类>#prompt-… #cat-… 转到怎么干页；一轮的详情在 /live/automation/run/?type=<类>&run=<轮号>（后台给的 ?type=…&run=… 转过去）。
// 单件活（?work=）、修理的小类（?type=backup 这类）、按项目看（?project=）仍走原来的页 /live/automation/work/。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const R = window.AutomationRuns, IDS = R.CATS;
  const typeParam = params.get('type'), categoryParam = params.get('category');
  if (params.has('run')) {
    location.replace('/live/automation/run/' + location.search + location.hash);
    return;
  }
  if (typeParam === R.RETIRED) { location.replace('/live/automation/'); return; }
  if (params.has('work') || params.has('project')) {
    location.replace('/live/automation/work/' + location.search + location.hash);
    return;
  }
  // 一类：以前在这页原地展开（?type=）或只看这一类（?category=），现在各有一页；链到“怎么干”“提示词”的锚点转到怎么干页
  function goToCategory(catParam) {
    const how = /^#(prompt|cat|why|fail)-/.test(location.hash);
    const path = new URL(how ? '/live/automation/how/' : '/live/automation/category/', location.origin);
    path.searchParams.set('type', catParam);
    if (params.has('fixture')) path.searchParams.set('fixture', params.get('fixture'));
    if (how && location.hash.startsWith('#prompt-')) path.hash = 'prompt';
    location.replace(path.pathname + path.search + path.hash);
  }
  const catParam = typeParam || categoryParam;
  if (catParam && catParam !== R.RETIRED && Object.hasOwn(R.NAMES, catParam)) { goToCategory(catParam); return; }
  const T = window.LiveTape, U = window.LiveUI, Live = window.Live, { esc } = U;
  const { list, known, int, dec, link, when, big, clock } = T;
  let state, viewer = 'public', busy = false, failedPause = null, landed = false, pausing = null, olderOpen = false;
  let lastDispatch = {};
  // 长列表全站一个规则（本人 11-26 02:12）：先摆一部分，点一次再多摆一批，一直能摆到底
  const STEP = 20;
  let doneShown = STEP;
  const catPath = id => T.path('/live/automation/category/', { type: id }), howPath = id => T.path('/live/automation/how/', { type: id });
  const F = (v, name) => T.field(v, viewer, name);
  const P = window.AutomationPresentation, notices = P.settingNotices();
  const waitCell = (s, name) => U.waitCell(s?.phase === 'none' || s?.readFailed ? U.againWord : U.waitWord, name);
  // 整块、列表区在等：共用的整块一行（等过 10 秒写已等多久，读失败写几秒后再读）。
  const waitBlock = s => U.waitLine(s?.phase === 'none' || s?.readFailed ? U.againWord : U.waitWord, '', s?.nextAt);
  const wordsIn = html => window.LiveBoardWrap.html(R.asOwner(html, viewer));
  const cn = (v, id) => id === 'message-review' ? R.catName(id, viewer)
    : viewer === 'owner' || typeof v !== 'string' ? v : v.replace(/^替你/, '替本人');
  const you = () => T.you(viewer);
  const mode = c => c?.setting?.mode;
  // 总表只列后台仍在提供的现役类别。
  const shownCats = R.activeCategories;
  // 写在字里的类数照总表实际几行；一行也没有时不写数
  const kinds = d => { const n = shownCats(d).length; return n ? `${n <= 10 ? '一二三四五六七八九十'[n - 1] : n}类` : '各类'; };
  const pauseOf = (d, id) => list(d.provider_pauses).find(p => list(p.categories).includes(id));

  // —— 筛选：网址里带的，和点分类按钮改的 ——
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const relative = date => date === 'today' || date === 'yesterday';
  // 按下哪个按钮：没写是“全部”；旧链接只看在跑的（?status=running）算“进行中”，只看某天、某种结局的算“近 72 小时跑完的”
  const VIEWS = ['running', 'problems', 'done'];
  const filter = {
    view: VIEWS.includes(params.get('view')) ? params.get('view') : params.get('status') === 'running' ? 'running'
      : params.get('status') || params.get('date') ? 'done' : null,
    // 只看一家一律写 ?family=；后台旧链接带 ?host= 的也认
    family: [params.get('family'), params.get('host')].map(v => String(v || '').toLowerCase()).find(v => Object.hasOwn(R.FAMILIES, v)) || null,
    date: relative(params.get('date')) || DAY.test(params.get('date') || '') ? params.get('date') : null,
    status: ['completed', 'incomplete'].includes(params.get('status')) ? params.get('status') : null,
  };
  // 今天的北京日期（YYYY-MM-DD）
  const today = () => T.dayKey(Live?.clock?.() ?? new Date().toISOString());
  const dayOf = date => date === 'today' ? today() : date === 'yesterday' ? T.dayKey(new Date(Date.parse(Live?.clock?.() ?? new Date().toISOString()) - 86400000).toISOString()) : date;
  let shownDate = dayOf(filter.date);
  const relativeTitle = () => shownDate === today() ? '今天' : filter.date === 'yesterday' && shownDate === dayOf(filter.date) ? '昨天' : '';
  // 暂停到几点：后台的 until_at 是 Unix 秒数（ISO 字符串也认），先换成 ISO 再交给 T.clock 这些（M801）
  const untilIso = v => { const t = typeof v === 'number' ? v * 1000 : T.stamp(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
  // 北京时间、看得懂的中文日期：今天的写“暂停到今天 22:00”，别的日子写“暂停到 11 月 25 日 周三 08:00”（跨年带年份）；读不出时刻给空。
  // 按钮上（brk）在日期后折一行，免得开关这一列撑宽、把“上次结果”挤成一条
  const pausedText = (v, brk = ' ') => {
    const at = untilIso(v);
    if (!at) return '';
    const d = new Date(T.stamp(at) + 8 * 3600000), key = T.dayKey(at);
    const year = key.slice(0, 4) !== today().slice(0, 4) ? `${d.getUTCFullYear()} 年 ` : '';
    return key === today() ? `暂停到今天 ${T.clock(at)}` : `暂停到 ${year}${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日${brk}周${'日一二三四五六'[d.getUTCDay()]} ${T.clock(at)}`;
  };
  function setFilter(next) {
    const before = filter.date;
    Object.assign(filter, next);
    doneShown = STEP;
    const url = new URL(location.href);
    url.searchParams.delete('host');
    // 只看某天、某种结局是“近 72 小时跑完的”下面的筛选，换到别的按钮就不带了
    if (filter.view !== 'done') Object.assign(filter, { date: null, status: null });
    for (const key of ['view', 'family', 'date', 'status']) if (filter[key]) url.searchParams.set(key, filter[key]); else url.searchParams.delete(key);
    url.searchParams.delete('category');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    if (filter.date !== before) watchRuns();
    draw();
  }

  // —— 每一轮：后台第四段给了“进行中”“近 72 小时跑完的”两张列表（scope=board，按钮上的件数就是各自回包的 total，程序空查和摘一句不在里面）。
  // 老后台不认这个读口（回 4xx）、或者只看某一天时，每类各读一份；都读不到时退回 automation 里已有的在跑和最近几次。摘一句只读今天的条数 ——
  const pages = new Map(), BOARD = ['running', 'finished'];
  // 已撤的类仍能按天看历史轮次（R44）。
  const runIdsFor = d => [...(R.hasRoster(d) ? shownCats(d).map(c => c.id) : IDS).filter(id => id !== 'excerpt'), R.RETIRED];
  let ledger, subs = new Map(), board = null, boardOff = false, watchedDate;
  let runIds = [];
  function watchRuns(rollover = false) {
    const date = dayOf(filter.date), useBoard = !date && !boardOff;
    const switchDate = () => { shownDate = date; pages.clear(); backPages.clear(); };
    // 直达某天时，先按已知类别读。总览的名单稍后到，不打断同日同类正在读的首页、续页和补读。
    if (useBoard || board || date !== watchedDate) {
      for (const s of subs.values()) s.stop();
      subs = new Map(); board = null; watchedDate = date;
      if (!rollover || !pages.size) switchDate();
    }
    if (useBoard) {
      board = {};
      const mine = board;
      for (const status of BOARD) subs.set(status, Live.watch('automation/runs', { scope: 'board', status }, { phase(st) {
        if (board !== mine) return;
        if (!st.data && [400, 404].includes(st.meta?.status)) { boardOff = true; queueMicrotask(() => { if (board === mine) { watchRuns(); schedule(); } }); return; }
        board[status] = st; readBack(status, st, { scope: 'board', status }); schedule();
      } }));
    } else {
      const active = subs;
      runIds = runIdsFor(state?.data);
      for (const [id, s] of subs) if (!runIds.includes(id)) {
        s.stop(); subs.delete(id); pages.delete(id); backPages.delete(id);
      }
      for (const id of runIds) {
        if (subs.has(id)) continue;
        const query = { category: id, date, exclude_check_only: 1 };
        subs.set(id, Live.watch('automation/runs', query, { phase(st) {
          if (active !== subs) return;
          // 新日期还没读到时，旧轮次连同原日期留在原处。换身份或撤回时不能沿用。
          if (shownDate !== date) {
            const waiting = !Array.isArray(st.data?.items) && (!loaded(st) || st.offline || st.warming || P.retrying(st));
            if (waiting && !st.publicPaused && !st.meta?.withdrawn && !st.meta?.publicationRevoked && T.viewerOf(st) === viewer) return;
            switchDate();
          }
          pages.set(id, st); readBack(id, st, query); schedule();
        } }));
      }
    }
  }
  let queued = 0;
  const schedule = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };

  // 近 72 小时：一类跑得多、第一页 50 轮没铺到 72 小时的边时，用读口现成的翻页（cursor）接着往后读，读到 72 小时以前那一轮为止（主控 11-25）。
  // 两张总列表（scope=board）后台已经截在 72 小时，一直读到最后一页。
  // 第一页换了就补齐新一轮；同版先保留已读的轮次，续页没读到时下次继续。
  const backPages = new Map();
  const lastAtOf = x => T.stamp(x?.last_activity_at || x?.finished_at || x?.started_at || x?.queued_at);
  const cursorOf = page => page.next ?? page.next_cursor;
  function readBack(id, st, query) {
    const d = st?.data;
    if (!Array.isArray(d?.items)) { backPages.delete(id); return; }
    const edge = query.scope || query.date ? -Infinity : Date.now() - 72 * 3600000;
    const past = items => items.length > 0 && (lastAtOf(items.at(-1)) ?? Infinity) < edge;
    const audience = U.listAudience(st.meta), next = cursorOf(d);
    const sign = JSON.stringify([audience, st.meta.viewer?.device, d.items[0]?.run_id, d.items.length, next]);
    // 即时首批与上海续页可能相差几轮；按位置拼两批会把新插入位置之后的轮次挤掉。
    const old = backPages.get(id);
    const visitor = T.viewerOf(st) === 'public';
    const publicBoard = visitor && query.scope === 'board';
    const sameBatch = s => s.meta.at === st.meta.at && s.meta.seq === st.meta.seq &&
      s.meta.visitorAt === st.meta.visitorAt && s.data.at === d.at && s.data.total === d.total;
    if (publicBoard && next && old?.done && old.audience === audience && sameBatch(old.confirmed) &&
        old.confirmed.meta.rev === st.meta.rev && old.first.length + old.rows.length === d.total &&
        (old.first === d.items || JSON.stringify(d.items) === JSON.stringify(old.first.slice(0, d.items.length)))) {
      if (old.first.length > d.items.length) old.rows = old.first.slice(d.items.length).concat(old.rows);
      old.first = d.items; old.confirmed = st;
      return;
    }
    const same = old?.sign === sign && (!st.refreshParts || old.confirmed === st) && (visitor
      ? old.first === d.items && (!publicBoard || sameBatch(old.confirmed))
      : sameBatch(old.confirmed) && old.confirmed.meta.rev === st.meta.rev && old.confirmed.readingAt === st.readingAt &&
        old.confirmed.data.source_at === d.source_at && (old.first === d.items || JSON.stringify(old.first) === JSON.stringify(d.items)));
    if (same) old.first = d.items;
    if (same && (old.done || old.busy || old.mismatch)) return;
    const job = same ? old : { sign, audience, viewer: T.viewerOf(st), confirmed: st, first: d.items, rows: [], next, done: next == null || past(d.items),
      reread: old?.checkingHead, visible: !publicBoard && old?.audience === audience && old.confirmed.meta.viewer?.device === st.meta.viewer?.device &&
        (old.visible || (old.rows.length || old.done ? old : null)) };
    backPages.set(id, job);
    if (job.done) { job.visible = null; return; }
    job.busy = true;
    const current = () => backPages.get(id) === job && (!query.date || query.date === dayOf(filter.date));
    (async () => {
      const seen = new Set();
      try {
        while (job.next != null && !seen.has(String(job.next))) {
          seen.add(String(job.next));
          const s = await Live.get('automation/runs', { ...query, cursor: job.next }, null, !visitor, visitor ? undefined : st.meta.at).catch(() => null);
          if (!current()) break;
          // 续页用完共用重读后，主读恢复时接着读原游标。换日、换批或先已补齐就让旧通知失效。
          job.retrying = s?.again ? s : null;
          if (job.retrying) {
            s.again.then(() => {
              if (current() && job.retrying === s) readBack(id, board ? board[id] : pages.get(id), query);
            });
            break;
          }
          if (s?.readFailed || !Array.isArray(s?.data?.items) || U.listAudience(s.meta) !== audience ||
              !visitor && s.meta.viewer?.device !== st.meta.viewer?.device) break;
          const changedAt = !visitor && s.meta.at !== st.meta.at;
          if (publicBoard || !visitor && query.scope === 'board' || changedAt) {
            const all = cursorOf(s.data) == null && [...d.items, ...job.rows, ...s.data.items];
            const mismatch = publicBoard ? !sameBatch(s) : changedAt || s.data.total != null && s.data.total !== d.total;
            if (mismatch || all && (publicBoard || Number.isFinite(d.total)) && (all.length !== d.total ||
                new Set(all.map(row => row.category + ':' + row.run_id)).size !== d.total)) {
              // 首批走原订阅重新确认一次，有整组就整组换；仍错批则保留新首批和缺读提示，等正常刷新。
              job.mismatch = true;
              if (!job.reread && st.meta.source === 'net' && !st.offline) {
                job.checkingHead = true;
                try { await Live.get('automation/runs', query, null, true).catch(() => null); }
                finally { job.checkingHead = false; }
              }
              break;
            }
          }
          job.rows.push(...s.data.items);
          job.next = cursorOf(s.data);
          if (job.next == null || past(s.data.items)) { job.done = true; break; }
        }
      } finally { job.busy = false; if (job.done) job.visible = null; }
      if (backPages.get(id) === job) schedule();
    })();
  }

  const loaded = st => st && (st.data || st.meta?.status >= 400 || ['none', 'gone', 'paused'].includes(st.phase));
  // 按类读口同时带程序检查和未开工的记录。总览的历史只列实际结束的 AI 轮次。
  const genuine = raw => {
    if (!raw || raw.check_only || raw.worker?.kind !== 'ai' || raw.outcome === 'missed') return false;
    if (raw.status === 'running') return true;
    const kind = raw.run_state?.kind;
    return T.stamp(raw.finished_at) != null && !['login', 'quota', 'paused', 'off'].includes(kind)
      && (raw.status === 'completed' || raw.status === 'incomplete' && (kind == null || kind === 'problem'));
  };
  // 拼合原轮次。各列表独立保留读数状态，避免把读不到的一份当成零轮。
  function collect(d) {
    const ids = board ? BOARD : runIds;
    const rows = [], keys = new Set(), totals = {}, waiting = new Set(), missing = new Set();
    const paging = new Set(), pageFailed = new Set();
    let supplied = 0;
    for (const id of ids) {
      const st = board ? board[id] : pages.get(id), data = st?.data;
      if (!Array.isArray(data?.items)) { (loaded(st) ? missing : waiting).add(id); continue; }
      supplied++;
      const extra = backPages.get(id);
      if (cursorOf(data) && !extra?.done) (extra?.busy ? paging : pageFailed).add(id);
      const visible = !extra?.done && extra?.visible?.viewer === viewer ? extra.visible : null;
      totals[id] = (visible?.confirmed.data || data).total;
      for (const raw of [...(visible?.first || data.items), ...list((visible || extra)?.rows)]) {
        if (!board && !genuine(raw)) continue;
        const r = R.run(raw, viewer);
        if (board) r.from = id;
        if (r.category && r.id && !keys.has(r.key)) { keys.add(r.key); rows.push(r); }
      }
    }
    const legacy = !supplied && !waiting.size;
    return { rows: legacy ? R.fallback(d, viewer) : rows, legacy, board: !!board && !legacy, totals, waiting, missing, paging, pageFailed };
  }
  const inWindow = r => {
    const end = r.finishedAt;
    if (filter.date) return T.dayKey(end) === shownDate;
    return r.status === 'running' || Date.now() - (T.stamp(end) || 0) < 72 * 3600000;
  };
  // 自动修理一件一张卡，几轮收在卡里；别的一轮一张卡
  function cards(rows) {
    const out = [], repairs = new Map();
    for (const r of rows) {
      if (r.category === 'auto-repair' && r.subject) {
        const key = `repair:${r.subject.id}`;
        if (!repairs.has(key)) { const card = { kind: 'repair', key, category: r.category, subject: r.subject, rounds: [] }; repairs.set(key, card); out.push(card); }
        repairs.get(key).rounds.push(r);
      } else out.push({ kind: 'run', key: r.key, category: r.category, run: r });
    }
    for (const c of repairs.values()) {
      c.rounds.sort((a, b) => (T.stamp(a.startedAt) || 0) - (T.stamp(b.startedAt) || 0));
      c.run = c.rounds.find(r => r.status === 'running') || c.rounds.at(-1);
    }
    // 后台给了 sort_at（进入现在这一类的时刻）就照它从新到旧排；没给照最后动静
    for (const c of out) { c.status = c.run.status; c.at = T.stamp(c.run.sortAt) || T.stamp(c.run.lastAt) || T.stamp(c.run.startedAt) || 0; }
    return out.sort((a, b) => b.at - a.at);
  }
  function view(d) {
    const got = collect(d);
    // 总列表已由后台按类筛过。总览没到时，不能用旧名单挡住新增类别的轮次。
    const categories = got.board && !R.hasRoster(d) ? null : runIdsFor(d);
    // 两张总列表后台已经截好 72 小时（照它发布的时刻），不再按这台的钟另截一次，免得和按钮上的数对不上
    const rows = got.rows.filter(r => (!categories || categories.includes(r.category)) && (got.board || inWindow(r))
      // 暂缓的轮次照暂缓显示，不算“跑完的”也不算“没做成的”（没有单独的“暂时不修”筛选，主控 11-25）
      && (!filter.family || r.family === filter.family) && (!filter.status || r.status === filter.status && !r.deferred && !r.away));
    let live, done, counts, doneRounds = null;
    const counted = (status, actual) => {
      if (got.board && !filter.family && !filter.status && known(got.totals[status])) return got.totals[status];
      const partial = [got.missing, got.waiting, got.paging, got.pageFailed].some(ids => got.board ? ids.has(status) : ids.size);
      return partial || got.legacy ? null : actual;
    };
    if (got.board) {
      // 两张列表各排各的：自动修理一件在修、之前几轮已跑完的，在修那轮在“进行中”，跑完的几轮在“近 72 小时跑完的”，件数和后台一致（按轮数）
      const lr = rows.filter(r => r.from === 'running'), dr = rows.filter(r => r.from === 'finished');
      [live, done] = [cards(lr), cards(dr)];
      doneRounds = dr.length;
      counts = { running: counted('running', lr.length), finished: counted('finished', dr.length) };
    } else {
      const lr = rows.filter(r => r.status === 'running'), dr = rows.filter(r => r.status !== 'running');
      [live, done] = [cards(lr), cards(dr)];
      doneRounds = dr.length;
      counts = { running: counted('running', lr.length), finished: counted('finished', dr.length) };
    }
    const problems = problemsOf(d);
    return { ...got, live, done, counts, doneRounds, problems, total: live.length + done.length + problems.length, byId: new Map(got.rows.map(r => [r.key, r])) };
  }
  // 出毛病的：现在还挂着的那一处；正在修的照样列，写“AI 在修”（按钮分开以后不会和“进行中”摆在同一处）。
  // 后台第四段给了 board_problems（登录、额度停等的类不在里面，在页头停等条）就照它；没给照各类下的 problem
  function problemsOf(d) {
    const cats = shownCats(d);
    if (Array.isArray(d.board_problems)) return d.board_problems.filter(p => cats.some(c => c.id === p?.category));
    return cats.filter(c => c.problem && (c.problem.text || c.problem.title || c.problem.headline)).map(c => ({ category: c.id, ...c.problem }));
  }

  // —— 卡片 ——
  const catTitle = (d, id) => cn(list(d.categories).find(c => c.id === id)?.title || R.catName(id, viewer), id);
  const catLabel = (d, id) => F(catTitle(d, id), '类别');
  const range = r => {
    const a = r.startedAt || r.queuedAt, b = r.finishedAt;
    if (!T.stamp(a)) return b ? esc(when(b)) : '';
    if (!T.stamp(b) || T.clock(a) === T.clock(b) && T.dayKey(a) === T.dayKey(b)) return esc(when(a));
    return `${esc(when(a))}–${esc(T.dayKey(a) === T.dayKey(b) ? T.clock(b) : when(b))}`;
  };
  const who = r => r.who?.text ? esc(r.who.text) : '';
  const go = (href, text = '看经过') => href ? `<a class="au-card__go" href="${esc(href)}">${text} <span aria-hidden="true">›</span></a>` : '';
  // 私事线 11-26：“仅本人可见”只许出现在整轮被藏那一轮的标题处；卡片下面那行、做成的东西里后台还标着藏的，访客版不写这几个字，空着
  const Fm = (v, name) => { const h = F(v, name); return viewer !== 'owner' && /仅本人可见/.test(h) ? '' : h; };
  const outLink = o => {
    const label = o.kind === 'owner_item' ? `${Fm(o.title, '那张卡') || ''}那张卡` : o.kind === 'ledger_item' ? `账本${o.title && Fm(o.title, '账本那件') ? `：${Fm(o.title, '账本那件')}` : '那件'}`
      : o.kind === 'commit' ? `提交${o.title && Fm(o.title, '提交') ? `：${Fm(o.title, '提交')}` : ''}` : `${Fm(o.title, '文档') || '文档'}${R.versionTail(o, viewer)}`;
    return o.href ? `<a class="tp-link" href="${esc(o.href)}">${label} ›</a>` : `<span>${label}</span>`;
  };
  function outputs(r) {
    if (r.outputs.length) return `<p class="au-card__outs">${r.outputs.map(outLink).join('')}</p>`;
    if (r.outputCount > 0 && r.href) return `<p class="au-card__outs"><a class="tp-link" href="${esc(r.href)}">做出 ${int(r.outputCount)} 样，看经过 ›</a></p>`;
    return '';
  }
  // 两轮互相指着：没做成的写“几点接着做了 ›”，接着做的写“接着 几点 那一轮 ›”
  function chain(r, v) {
    const other = id => v.byId.get(`${r.category}:${id}`);
    if (r.resumedBy) { const o = other(r.resumedBy); return link(R.runPath(r.category, r.resumedBy), `${o ? esc(when(o.startedAt)) + ' ' : '后来'}接着做了 ›`); }
    if (r.resumes) { const o = other(r.resumes); return link(R.runPath(r.category, r.resumes), `接着 ${o ? esc(when(o.startedAt)) + ' ' : '上次'}那一轮 ›`); }
    return '';
  }
  // 暂缓（暂时不修）是灰点，和没做成的红点分开（M674）
  const tone = r => r.status === 'running' ? 'run' : r.deferred || r.away ? 'off' : r.status === 'incomplete' ? 'bad' : r.status === 'completed' ? 'ok' : 'off';
  // 暂缓的轮次大字只写“暂时不修”，为什么放着单独写一行小字（主控 11-25；QA 11-26 从下面那行拆出来）
  // 笔记本真离线（M1457）不算故障：大字只写后台那句“笔记本这周没连上”，不写“没做成：”
  const translatorFailures = {
    TimeoutError: '等待操作完成超时', TimeoutExpired: '等待程序返回超时', PermissionError: '读写权限不足',
    FileNotFoundError: '需要的文件没找到', OperationalError: '数据库操作没完成', OSError: '系统操作失败',
    ValueError: '收到的数据不符合要求', KeyError: '缺少必需的数据项', JSONDecodeError: '返回的内容格式不完整',
    ModelExecutionError: '调用 AI 时出错', model_timeout: '等待 AI 回复超时', model_empty_result: 'AI 没有交回稿件',
    model_exit_without_error_event: 'AI 中途退出，没留下错误说明', model_http_5xx: 'AI 服务暂时出错',
    model_error_event: 'AI 报错中断', model_turn_failed: 'AI 没能完成这一段', worker_timeout: '翻译超时',
    worker_interrupted: '翻译程序中途退出', translator_ledger_busy: '派活记录正被占用，没写进去',
    translator_document_changed: '翻译期间底稿有改动', translator_document_exists_without_version: '已有底稿缺少版本号',
    translator_review_unknown_entry: '没找到要校对的条目', translator_review_source_not_specific: '缺少具体的校对依据',
  };
  function translatorText(value) {
    if (value && typeof value === 'object') {
      const key = typeof value.value === 'string' ? 'value' : 'text';
      return typeof value[key] === 'string' ? { ...value, [key]: translatorText(value[key]) } : value;
    }
    if (typeof value !== 'string') return value;
    return value.replace(/出错了[（(]([\w]+)[）)]|\b((?:translator|model|worker)_[a-z0-9_]+|[A-Z]\w*(?:Error|Exception))\b/g,
      (_, wrapped, raw) => Object.hasOwn(translatorFailures, wrapped || raw) ? translatorFailures[wrapped || raw] : '翻译程序出错，回执没说明具体原因');
  }
  const endText = r => r.deferred ? '暂时不修' : r.away ? F(R.shortTitle(r.reason || r.summary), '结局') || '笔记本这周没连上' : `没做成：${F(R.shortTitle(r.category === 'translator' ? translatorText(r.reason) : r.reason), '原因') || '原因没记下'}`;
  function repairResultParts(result, fixed) {
    // 修好的结论和后续核验分行。其余长摘要也沿原文拆开；带可见性标记的 HTML 整段保留。
    if (result.includes('<') || !fixed && result.length <= 38) return [result, ''];
    const lead = /^(.{1,38}?)([。！？；]|\r?\n| · )/u.exec(result) || /^(.{1,38}?)(，)/u.exec(result);
    const detail = lead ? result.slice(lead[0].length).trim() : '';
    return detail ? [lead[1] + (/[。！？]/u.test(lead[2]) ? lead[2] : ''), detail] : [result, ''];
  }
  function card(d, v, c) {
    const r = c.run, since = T.stamp(r.startedAt);
    let head = `<p class="au-card__cat">${catLabel(d, c.category)}</p>`;
    // why：暂缓的为什么放着、在等什么，单独一行；rounds：自动修理一件之前几轮的小条，放在原因那行下面（原因紧跟大字，主控 11-26 复查）
    let title, body = '', meta, why = '', rounds = '', progress = '';
    if (c.kind === 'repair') {
      // 第几轮只用后台给的 subject.round；没给就不写，不按列表里排第几自己编（列表和详情要对得上，验收 11-24 07:15）
      const nth = x => known(x.subject?.round) && x.subject.round > 0 ? x.subject.round : null;
      // 这件活的名字已经写在卡片上面那行，后台 summary 里又带着它的就去掉（前端 QA 11-25）
      const thing = F(c.subject.title, '这件活'), result = x => R.withoutSubject(F(x.summary, '结果'), thing) || '跑完了';
      const what = `${thing || '一件活'}${nth(r) ? ` · 第 ${int(nth(r))} 轮` : ''}`;
      if (r.status === 'running') title = what;
      else {
        head = `<p class="au-card__cat">${catLabel(d, c.category)} · ${what}</p>`;
        if (r.status === 'incomplete' || r.deferred) title = endText(r);
        else {
          const [lead, detail] = repairResultParts(result(r), r.outcome === 'fixed');
          title = lead;
          if (detail) body = `<p class="au-card__meta">${detail}</p>`;
        }
        if (r.subject?.installProgress) {
          const label = Fm(r.subject.installProgress, '这件的进度');
          if (label) progress = label.startsWith('修法') ? `这件的${label}` : `这件的修法${label}`;
        }
      }
      const earlier = c.rounds.filter(x => x !== r);
      // 正式轮号优先。没有轮号的复看、等安装和试装后退回，用后台确认的动作及结局。
      const word = x => x.deferred ? '暂时不修' : x.status === 'incomplete' ? '没做成' : x.status === 'running' ? '正在跑' : '跑完';
      if (earlier.length) rounds = `<p class="au-card__rounds">${earlier.map(x => {
        const step = x.repairStep, name = nth(x) ? `第 ${int(nth(x))} 轮` : step?.label || '处理';
        const next = step?.next ? ` · 下次 ${esc(step.next)}` : '';
        return `<a href="${esc(x.href)}" data-tone="${tone(x)}">${name} · ${range(x)} · ${[step?.result, x.repairResult].filter(Boolean).join(' · ') || word(x)}${next} ›</a>`;
      }).join('')}</p>`;
    } else if (r.status === 'incomplete' || r.deferred) title = endText(r);
    else title = F(R.shortTitle(r.subject?.title || R.oneVersion(r.summary)), '这一轮做了什么') || (r.status === 'running' ? '正在跑' : '跑完了');
    if (r.status === 'running') {
      const doing = Fm(r.activity, '正在干什么');
      const elapsed = elapsedRun(r);
      meta = [who(r), since ? `${esc(U.cutoffStamp(r.startedAt))} ${r.queuedOnly ? '排上' : '起'}${elapsed ? `，跑了 ${elapsed}` : ''}` : '', doing && `正在${doing.replace(/^正在/, '')}`].filter(Boolean).join(' · ');
    } else {
      body += r.status === 'incomplete' && !r.deferred ? '' : outputs(r);
      // 暂缓的为什么放着、在等什么单独一行；下面那行照别的卡只写几点、谁、为什么开这一轮
      why = r.deferred ? R.deferredWhy(r, Fm) : '';
      if (progress && (why === progress || why === Fm(r.subject.installProgress, '这件的进度'))) why = '';
      if (progress && why) why = `那一轮 · ${why}`;
      meta = [r.repairResult, range(r), who(r), Fm(r.trigger, '为什么开这一轮'), chain(r, v)].filter(Boolean).join(' · ');
    }
    if (c.kind === 'repair' && c.subject.href) meta += ` · ${link(c.subject.href, '这件的全部经过 ›')}`;
    const privateTitle = title.includes('data-trust-view="private"');
    const summaryShown = !r.subject?.title && !r.deferred && r.status !== 'incomplete' && !!r.summary;
    const resultMark = summaryShown ? P.resultTag(r, 'summary', viewer, title, '这一轮的结果',
      title !== F(R.oneVersion(r.summary), '这一轮做了什么')) : '';
    meta += R.roundTag(r, viewer, summaryShown);
    if (c.kind === 'repair') meta += U.visitorLabel(c.subject, ['$', 'title'], '这件修理的名称', viewer);
    return `<article class="au-card" data-tone="${tone(r)}" data-key="${esc(c.key)}"><span class="au-card__dot${r.status === 'running' ? ' is-live' : ''}" aria-hidden="true"></span>
      <div class="au-card__body">${head}<h3 class="au-card__title">${r.href && !privateTitle ? `<a href="${esc(r.href)}">${title}</a>` : title}${resultMark}</h3>${progress ? `<p class="au-card__meta">${progress}</p>` : ''}${body}${why ? `<p class="au-card__meta">${why}</p>` : ''}<p class="au-card__meta">${meta}</p>${rounds}</div>${go(r.href)}</article>`;
  }
  // 各类下次时间沿用派活间隔判断。
  const dispatchReadingAt = d => P.staleAt(state) || state?.shownAt || d?.at;
  const stalled = d => {
    const x = d?.dispatch, tick = T.stamp(x?.last_tick_at || x?.heartbeat_at);
    const at = T.stamp(dispatchReadingAt(d));
    return at != null && tick != null && known(x?.interval_seconds) && x.interval_seconds > 0 && at - tick > 2.5 * x.interval_seconds * 1000;
  };
  // —— 页头右边：派活程序最近一次检查任务的时间 ——
  function dispatchText(d) {
    const x = d.dispatch || {}, at = dispatchReadingAt(d);
    const interval = x.interval_seconds > 0 && known(x.interval_seconds) ? x.interval_seconds : null;
    const tick = x.last_tick_at || x.heartbeat_at;
    const tickAt = T.stamp(tick);
    const failure = x.last_failure, failedStart = failure?.started_at, failedAt = when(failedStart);
    const failureText = at => {
      if (!failure.stage) return `<span class="live-unit">${esc(at)} 那轮检查没完成</span>（${R.original(esc(failure.reason || '当时没留下原因'))}）`;
      const cause = failure.database_busy ? '：存派活记录的库当时被占着，没读写成' : '，程序出错';
      return `<span data-dispatch-failure><time class="live-unit">${esc(at)}</time> 那轮派活停在“${esc(failure.stage)}”这一步${cause}，这轮没做完。</span>`;
    };
    const failed = failedAt ? failureText(failedAt) : '';
    const withFailure = status => [status, failed].filter(Boolean).join(failure?.stage ? '。' : '；');
    if (T.stamp(at) != null) {
      if (tickAt != null) lastDispatch.tick = { value: tick, at };
      if (interval != null) lastDispatch.interval = { value: interval, at };
    }
    const pass = x.active_pass, readAt = T.stamp(at);
    if (pass && T.stamp(pass.started_at) != null) {
      const start = esc(when(pass.started_at)), progress = tickAt != null ? tick : pass.started_at;
      const deadline = T.stamp(pass.deadline_at);
      if (readAt != null && deadline != null && readAt >= deadline) {
        const elapsed = Math.max(0, Math.floor((readAt - T.stamp(progress)) / 60000));
        return withFailure(`<span class="au-warn">派活程序这一轮 ${start} 开始，已 ${elapsed} 分钟没有新进展</span>`);
      }
      return withFailure(`派活程序这一轮 ${start} 开始，还在跑（最后一次进展 ${esc(when(progress))}）`);
    }
    const old = reading => reading ? `<span class="au-reading-old live-unit">（${esc(when(reading.at))} 的数）</span>` : '';
    const priorTick = tickAt == null ? lastDispatch.tick : null;
    const priorInterval = interval == null ? lastDispatch.interval : null;
    const seconds = interval ?? priorInterval?.value;
    const every = seconds ? (seconds % 60 === 0 ? `${int(seconds / 60)} 分钟` : `${int(seconds)} 秒`) : '';
    const frequency = every ? `<span class="live-unit">每 ${every}一次</span>` : '';
    if (stalled(d)) return withFailure(`<span class="au-warn">派活程序 ${esc(when(tick))} 以后没有新的检查记录（该${frequency}）</span>`);
    const plan = frequency ? frequency + old(priorInterval) : '';
    // last_tick_at 是最近动静。成功收尾要看终态回执或成功心跳。
    const finished = x.last_result === 'ok' ? x.last_finished_at || x.heartbeat_at : x.heartbeat_at;
    const successAt = T.stamp(finished), failureEnd = T.stamp(failure?.finished_at) ?? T.stamp(failure?.started_at);
    if (failed && (successAt == null || successAt < failureEnd ||
        x.last_result === 'failed' && T.stamp(x.last_finished_at) === failureEnd)) {
      if (failure.stage) return withFailure(plan && `派活程序${plan}`);
      return `派活程序 ${[failed, plan].filter(Boolean).join('，')}`;
    }
    const lastTick = failed ? finished : priorTick?.value ?? (tickAt != null ? tick : null);
    const checked = successAt != null && successAt === T.stamp(lastTick);
    const sameMinute = failed && Math.floor(successAt / 60000) === Math.floor(T.stamp(failedStart) / 60000);
    const withSeconds = at => `${when(at)}:${String(new Date(T.stamp(at)).getUTCSeconds()).padStart(2, '0')}`;
    const turns = lastTick ? `${esc(sameMinute ? withSeconds(lastTick) : when(lastTick))} ${checked ? '已检查到期任务' : '有运行记录'}${!failed && priorTick?.at !== priorInterval?.at ? old(priorTick) : ''}` : '';
    const status = turns || plan ? `派活程序 ${[turns, plan].filter(Boolean).join('，')}` : '';
    const detail = sameMinute ? failureText(withSeconds(failedStart)) : failed;
    return [status, detail].filter(Boolean).join('；<br>');
  }

  // —— 上半部 ——
  const shortDay = key => typeof key === 'string' && DAY.test(key) ? (key.slice(0, 4) === today().slice(0, 4) ? key.slice(5) : key) : key;
  function chips(d) {
    const out = [];
    if (filter.family) out.push(['family', `只看 ${R.FAMILIES[filter.family]} 做的`]);
    if (filter.date) out.push(['date', '只看' + (relativeTitle() || ' ' + esc(shortDay(shownDate)))]);
    if (filter.status) out.push(['status', { running: '只看在跑的', completed: '只看跑完的', incomplete: '只看没做成的' }[filter.status]]);
    return out.map(([key, text]) => `<span class="au-chip">${text}<button type="button" data-clear="${key}" aria-label="不${text}">×</button></span>`).join('');
  }
  // 按天筛选后，按钮和列表都写这一天，不把当天的轮数说成近 72 小时。
  const finishedTitle = () => {
    const period = filter.date ? relativeTitle() || `${esc(shortDay(shownDate))} 那天` : '近 72 小时';
    return period + (filter.status === 'incomplete' ? '没做成的' : filter.status === 'completed' ? '跑完的' : '已结束');
  };
  const problemCount = (d, v) => d.board_problems === null ? null : v.problems?.length;
  // 件数：两张总列表读到了，进行中、跑完的就是各自回包的 total（按轮数）；还没读到先用 automation 里的 board_counts；
  // 只看一家、一种结局、某一天时照下面实际列出的数。全部＝表里实际显示的类数。
  function buttons(d, v) {
    const bc = d.board_counts || {}, plain = !filter.family && !filter.status && !filter.date;
    const count = key => v.counts[key] ?? (plain && known(bc[key]) ? bc[key] : null);
    const btn = (key, label, n, unit = '') => `<button type="button" class="au-view" data-view="${key}" aria-pressed="${(filter.view || 'all') === key}">${label}${n != null ? ` <b>${int(n)}</b>${unit}` : ''}</button>`;
    const all = shownCats(d).length || null;
    return `<nav class="au-views" aria-label="看哪些">${btn('all', '全部', all, ' 类')}${btn('running', '进行中', count('running'), ' 轮')}${btn('problems', '当前问题', problemCount(d, v), ' 件')}${btn('done', finishedTitle(), count('finished'), ' 轮')}${chips(d)}</nav>`;
  }
  const sec = (id, name, n, html, extra = '') => `<section class="au-sec" id="${id}"><h2 class="au-sec__head">${name}${n != null ? `<b> · ${int(n)} ${id === 'trouble' ? '件' : '轮'}</b>` : ''}${extra}</h2>${html}</section>`;
  // 北京日期写成“11 月 24 日 周二”（跨年带年份），今天的前面加“今天 · ”
  const zhDay = key => { const x = new Date(key + 'T12:00:00Z'); const year = key.slice(0, 4) !== today().slice(0, 4) ? `${x.getUTCFullYear()} 年 ` : ''; return `${key === today() ? '今天 · ' : ''}${year}${x.getUTCMonth() + 1} 月 ${x.getUTCDate()} 日 周${'日一二三四五六'[x.getUTCDay()]}`; };
  // 出毛病的：按天排一长列（本人 11-24 选的 03 那种）：几点、哪一类、坏了什么、谁在处理、看这一轮
  const problemCopy = (d, p, category = p.category) => {
    if (category === 'translator') {
      const text = translatorText(U.fieldText(p.text, viewer).trim());
      const match = /^(?:(.*?)\s*·\s*)?这一轮没做成[：:]\s*(.+)$/u.exec(text);
      if (match && match[2].split('。').some(Boolean)) {
        const [, project, body] = match;
        const [first, ...rest] = body.split('。').filter(Boolean);
        const reason = '没留下错误说明';
        const hasReason = first.endsWith('，' + reason);
        const title = hasReason ? first.slice(0, -reason.length - 1).replace(/时，(?=AI 中途退出)/u, '时 ') : first;
        const version = rest.find(part => /^仍用第\s*\d+\s*版$/u.test(part));
        const detail = [project === '翻译官' ? '' : project, hasReason && reason, ...rest.filter(part => part !== version)].filter(Boolean);
        return { title, detail, version, whole: true };   // whole：这格就是把这一轮那句原因拆开写的
      }
    }
    const href = T.path(p.href), work = href && list(d.works).find(w => T.path(w.href) === href);
    const title = work?.title || p.title || p.headline || p.text;
    return { title: R.shortTitle(category === 'translator' ? translatorText(title) : title) };
  };
  function problemHandler(d, p, category = p.category) {
    if (category !== 'translator' && !p.handler && !p.repairing) return '';
    const handler = F(p.handler_text, '谁在处理') || (p.handler ? `已交${catLabel(d, p.handler)}` : '');
    if (category !== 'translator' || p.repairing || p.handler) return handler;
    const c = list(d.categories).find(row => row.id === category), pause = pauseOf(d, category);
    if (mode(c) === 'off') return '翻译官已关闭，未安排续办';
    if (mode(c) === 'paused' || pause) return '翻译官已暂停，恢复后再检查';
    if (stalled(d)) return '派活程序没按时运行，翻译官下次检查时间未定';
    if (c?.running || c?.state?.kind === 'running') return '翻译官正在处理新一轮';
    const next = c?.state?.next_at || c?.next_at;
    const check = T.stamp(next) > (T.stamp(d.at) ?? Date.now()) ? `翻译官计划 ${esc(when(next))} 再检查` : '翻译官下次检查时间未定';
    return [handler, check].filter(Boolean).join(' · ');
  }
  function problemList(d, v) {
    const partial = d.board_problems === null ? '<p class="tp-note" data-tone="off">这次没读到问题清单，只能看各类任务自己报出的问题。</p>' : '';
    if (!v.problems.length) return partial || '<p class="au-empty">现在没有挂着的毛病。</p>';
    const days = new Map(), lastResults = new Map(list(d.categories).map(c => [c.id, c.last_result]));
    const problems = v.problems.map(p => {
      const last = lastResults.get(p.category), run = v.byId.get(`${p.category}:${p.run_id}`);
      const start = p.run_id && (p.started_at || (last?.run_id === p.run_id && last.started_at) || run?.startedAt);
      return { ...p, at: start || p.at };
    });
    for (const p of problems.sort((a, b) => (T.stamp(b.at) || 0) - (T.stamp(a.at) || 0))) {
      const key = T.dayKey(p.at) || '';
      if (!days.has(key)) days.set(key, []);
      days.get(key).push(p);
    }
    const row = p => {
      const run = p.run_id ? R.runPath(p.category, p.run_id) : T.path(p.href);
      const { title, detail = [], version } = problemCopy(d, p);
      const who = [[version, ...detail].filter(Boolean).map(esc).join(' · '), p.repairing === true ? '<b class="au-ok">AI 在修</b>' : '',
        problemHandler(d, p)].filter(Boolean).join(' · ');
      const once = p.counts_as_round === false || v.byId.get(`${p.category}:${p.run_id}`)?.who.program;
      const label = !p.run_id ? (run && new URL(run, location.origin).searchParams.has('work') ? '看这件事' : '看详情')
        : once ? '看这一次' : known(p.round) && p.round > 0 ? `看第 ${int(p.round)} 轮` : '看这一轮';
      const go = run ? `<a class="au-prob__go" href="${esc(run)}">${label} <span aria-hidden="true">›</span></a>` : '';
      return `<li class="au-prob"><span class="au-prob__dot" aria-hidden="true"></span><time>${esc(U.cutoffStamp(p.at) || '')}</time><span class="au-prob__cat">${link(catPath(p.category), catLabel(d, p.category))}</span>
        <b class="au-prob__what">${F(title, '哪里坏了')}</b><span class="au-prob__who">${who}</span>${go}</li>`;
    };
    return `${partial}${[...days.entries()].map(([key, ps]) => `<div class="au-probday"><h3>${key ? zhDay(key) : '时间没记下'}</h3><ul>${ps.map(row).join('')}</ul></div>`).join('')}
      <p class="tp-small au-probnote">同一类任务可以有多件问题，正在修或等验证的也算在内。按“全部”回到${kinds(d)}表。</p>`;
  }
  // 按下“全部”以外的按钮时，下面换成的那块
  function lists(d, v) {
    // 各份列表都回了、一份也没读到（连不上、服务出错这类）才退回老读数：照实说这会儿读不到（M980）。
    // 列表没读到时页面上没有“从几点起读不到”的时刻（摘要的“截至”是别的读数的时刻），所以不写几点起
    if (filter.view === 'problems') return sec('trouble', '当前问题', problemCount(d, v), problemList(d, v));
    const running = filter.view === 'running', status = running ? 'running' : 'finished';
    const affected = set => v.board ? set.has(status) : set.size > 0;
    const cards = running ? v.live : v.done;
    const sources = v.board ? [[status, board[status]]] : board ? Object.entries(board) : [...pages];
    const listName = running ? '进行中的轮次' : '跑完的轮次';
    const waiting = `<p class="au-empty">${waitBlock(sources.find(([, st]) => P.retrying(st))?.[1])}</p>`;
    const loading = sources.some(([, s]) => !Array.isArray(s?.data?.items) && P.retrying(s));
    const reading = affected(v.waiting) || affected(v.paging) || loading && !cards.length;
    const missing = affected(v.missing) || affected(v.pageFailed);
    const stamps = [...new Set(sources.filter(([, st]) => Array.isArray(st?.data?.items))
      .map(([key, st]) => {
        const page = backPages.get(key);
        if (v.board && !page?.done && page?.visible?.viewer === viewer) {
          const shown = page.visible.confirmed;
          return shown.readingAt || shown.data.source_at || shown.meta.at;
        }
        if (v.board && st.meta?.viewer?.kind === 'public' && st.meta.viewer.device === 'none') {
          const at = st.readingAt || st.meta.at;
          if (at && when(at) !== when(state?.readingAt || d.at)) return at;
        }
        return P.staleAt(st) || (page?.retrying ? st.meta?.at : '');
      }).filter(T.stamp))];
    if (!stamps.length && loading && v.legacy && cards.length && T.stamp(state?.meta?.at || d.at)) stamps.push(state?.meta?.at || d.at);
    const datedRead = stamps.length ? `<p class="tp-note" data-tone="off">${stamps.length > 1 ? '其中有 ' : ''}${stamps.map(at => esc(when(at))).join('、')} 的数。</p>` : '';
    const hardMissing = sources.filter(([key, st]) => {
      if (!Array.isArray(st?.data?.items)) return P.retrying(st) ? cards.length && st.readFailed : loaded(st);
      return v.pageFailed.has(key);
    });
    const legacy = v.legacy && cards.length && hardMissing.length
      ? `<p class="tp-note" data-tone="off">轮次列表暂不可用：下面先用${kinds(d)}各自最近几次拼出来，点不开经过。</p>` : '';
    const loadedRows = v.board ? hardMissing.reduce((n, [key, st]) => n + (st?.data?.items?.length || 0) + (backPages.get(key)?.rows.length || 0), 0) : 0;
    const gap = v.board && backPages.get(status)?.visible?.viewer === viewer ? `${listName}这次没读全，先显示上一次的记录`
      : loadedRows && !filter.family && !filter.status ? `${listName}先读到 ${int(loadedRows)} 轮，后面的还没读到` : cards.length ? `${listName}还有一部分没读到` : `${listName}这次没读到`;
    const absent = !board && hardMissing.map(([id]) => U.fieldText(catTitle(d, id), viewer)).join('、');
    const again = hardMissing.map(([id, st]) => !backPages.get(id)?.retrying && st?.nextAt).filter(U.waitLeft).sort()[0];
    const incomplete = hardMissing.length && !legacy ? `<p class="tp-note" data-tone="off">${U.waitMissingHtml(again, absent ? `${absent}的轮次还没读全` : gap, true)}</p>` : '';
    if (filter.view === 'running') {
      const next = shownCats(d).filter(c => c.next_at).sort((a, b) => T.stamp(a.next_at) - T.stamp(b.next_at))[0];
      const idle = `<p class="au-empty">这会儿没在跑${next ? ` · 下一个：${esc(when(next.next_at))} ${catLabel(d, next.id)}` : ''}</p>`;
      return datedRead + (legacy || incomplete) + sec('running', '进行中', v.counts.running, v.live.length ? v.live.map(c => card(d, v, c)).join('') : reading ? waiting : missing ? '' : idle);
    }
    const doneWhat = `${filter.status === 'incomplete' ? '没做成' : '跑完'}的`;
    // 下面实际有几种结局，标题下面一行用点的颜色说清是哪几类（“已经结束的轮次：绿点跑完，红点没做成。”），看得出不止“跑完”一类（r83 返修，主控 g4 第 2 条）。
    // 几类只说一遍，不在图例前再列一遍；标题仍和按钮同一个叫法，所以写在标题下面；只有一种、又正好是标题那种时不写
    const doneKinds = ['跑完', '没做成', '暂时不修', '没查'].filter(k => v.done.some(c => (c.run.deferred ? '暂时不修' : c.run.away ? '没查' : c.status === 'incomplete' ? '没做成' : c.status === 'completed' ? '跑完' : '') === k));
    const dots = { 跑完: '绿点跑完', 没做成: '红点没做成', 暂时不修: '灰点暂时不修', 没查: '灰点笔记本没连上、这周没查' };
    const kindsNote = doneKinds.length && !(doneKinds.length === 1 && `${doneKinds[0]}的` === doneWhat)
      ? `<p class="tp-small au-kindsnote">已经结束的轮次：${doneKinds.map(k => dots[k]).join('，')}。</p>` : '';
    // 按钮和标题上的数是轮数（后台两张列表的 total），自动修理同一件的几轮收在一张卡里，卡片张数会少：都读完了、张数确实少时，标题下面说一句（复查挑过对不上）
    const rounds = v.doneRounds != null && v.doneRounds === (v.counts.finished ?? -1) && v.done.length < v.doneRounds
      ? `<p class="tp-small au-roundsnote">${int(v.doneRounds)} 是轮数：自动修理同一件修了几轮的，收在同一张卡里，所以下面是 ${int(v.done.length)} 张卡。</p>` : '';
    const countText = excerptText(viewer), excerpt = countText ? `摘一句不在这里列，${countText}。` : '';
    const limit = !reading && !missing && !U.shouldFold(v.done.length - doneShown) ? v.done.length : doneShown;
    const left = v.done.length - limit;
    const more = left > 0 ? `<button type="button" class="au-more-btn" data-more-done>再看 ${int(Math.min(STEP, left))} 张 <span aria-hidden="true">›</span><small>还有 ${int(left)} 张</small></button>` : '';
    const content = v.done.length ? kindsNote + rounds + v.done.slice(0, limit).map(c => card(d, v, c)).join('') + more : '';
    const empty = !missing && !content ? `<p class="au-empty">${filter.date ? '这天' : '这 72 小时'}没有${doneWhat}</p>` : '';
    return datedRead + (legacy || incomplete) + sec('done', finishedTitle(), v.counts.finished, content + (reading && !content ? waiting : empty),
      filter.date ? `<button type="button" class="au-sec__back" data-clear="date">回到近 72 小时 ›</button>` : '') + (excerpt ? `<p class="tp-small au-capped">${excerpt}</p>` : '') + older(d);
  }
  // 更早的：近 30 天每天跑了几轮（总表里各类的 30 天成坏加起来，摘一句不算），点一天只看那天
  function older(d) {
    const days = new Map();
    for (const c of shownCats(d)) if (c.id !== 'excerpt') for (const x of list(c.daily_30d)) {
      if (!DAY.test(x.date || '')) continue;
      const n = (x.success || 0) + (x.failed || 0), had = x.success != null || x.failed != null;
      const prev = days.get(x.date) || { n: 0, bad: 0, had: false };
      days.set(x.date, { n: prev.n + n, bad: prev.bad + (x.failed || 0), had: prev.had || had });
    }
    const rows = [...days.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    // date 是北京日期 YYYY-MM-DD：按 UTC 解析再取 UTC 星期，不随浏览器本机时区变
    const week = ['日', '一', '二', '三', '四', '五', '六'];
    const grid = rows.length ? `<div class="au-days">${rows.map(([date, x]) => `<button type="button" class="au-day" data-day="${date}"${x.had ? '' : ' disabled title="这一天没有运行记录，不能按天查看"'} aria-pressed="${shownDate === date}">
      <b>${esc(shortDay(date))}</b><small>周${week[new Date(date + 'T12:00:00Z').getUTCDay()]}</small><span>${x.had ? `${int(x.n)} 轮${x.bad ? `<em> · 坏 ${int(x.bad)}</em>` : ''}` : '没记'}</span></button>`).join('')}</div>`
      : '<p class="au-empty">近 30 天每天的轮数后台还没给。</p>';
    return `<div class="au-older"><button type="button" class="au-older__toggle" data-older aria-expanded="${olderOpen}">更早的 · 近 30 天按天看 <span aria-hidden="true">${olderOpen ? '‹' : '›'}</span></button>${olderOpen ? grid : ''}</div>`;
  }

  // —— 下半部：近 7 天替你做成了 ——
  function results(d) {
    const r = d.results_7d || {};
    // 没有数时后台说了为什么空（如翻译官没登记项目），就照写那句。
    const cell = (label, value, unit, tail, key, why) => `<div class="au-win"><p class="au-win__label">${label}</p>
      ${known(value) ? `<p class="tp-big">${big(value, 'win-' + key)}<small>${unit}</small></p>${tail ? `<p class="au-win__tail">${wordsIn(tail)}</p>` : ''}`
        : why ? `<p class="tp-big tp-fog">—</p><p class="au-win__tail">${why}</p>` : '<p class="tp-big tp-fog">—</p>'}</div>`;
    const split = known(r.repo_cleanup);
    const repairNote = split ? [`<b>另整理仓库 ${int(r.repo_cleanup)} 件。</b>`, basis(r.repaired_basis, true), basis(r.repo_cleanup_basis)].filter(Boolean).join(' ')
      : '旧记录没有把修好故障和整理仓库分开。';
    const translatorWhy = F(r.translator_versions_missing ?? list(d.categories).find(c => c.id === 'translator')?.result_7d?.missing_reason, '为什么空着');
    return `<section class="tp-panel au-wins" id="results"><div class="tp-panel__head"><h2>近 7 天替${you()}做成了</h2><span class="tp-asof">截至 ${esc(when(r.at || d.at))}</span></div>
      <div class="tp-grid au-wins__grid tp-divide">${cell(!split && known(r.repaired) ? '未分类' : '修好故障', r.repaired, '件', repairNote, 'repaired', split ? repairNote : '')}${cell(`替${you()}记下消息`, r.messages_logged, '件', '', 'messages')}
      ${cell('规矩改好', r.rules_fixed, '处', '', 'rules')}${cell('工程需求更新', r.translator_versions, '版', '翻译官把对话整理成《他要什么》', 'translator', translatorWhy)}</div>${missingWeek(d)}</section>`;
  }
  // 后台给的口径说明 {text, from}：数下面照写一行小字（自动修理的“修好”、成和坏、账本的修好各数各的）；
  // 页上已经写了起算日（shown）或 text 里自己写了日子的，不再补“几号起”
  const dated = text => /\d{1,2} *[-月.\/] *\d{1,2}/.test(text);
  function basis(b, shown) {
    const text = b ? U.fieldText(b.text, viewer).trim() : '';
    if (!text) return '';
    const stop = /[。！？]$/u.test(text) ? '' : '。';
    return F(b.text, '口径说明') + (!shown && T.stamp(b.from) && !dated(text) ? `${stop} <span class="au-nobr">${esc(T.day(b.from))} 起</span>` : '');
  }
  // 这周的合计后台没给时写为什么：派活记录从哪天才有
  function missingWeek(d) {
    const r = d.results_7d || {};
    if (['repaired', 'repo_cleanup', 'messages_logged', 'rules_fixed', 'translator_versions'].some(k => known(r[k]))) return '';
    const since = list(d.categories).map(c => T.stamp(c.result_7d?.recorded_since)).filter(Boolean).sort((a, b) => a - b)[0];
    const from = T.stamp(r.from);
    return `<p class="tp-small au-why-missing">${since && (!from || since > from) ? `派活记录从 ${esc(when(new Date(since).toISOString()))} 才有，不满一整周，后台先不给这周的合计。` : '这周的合计后台还没给。'}</p>`;
  }
  // 几秒、几分钟、几小时几分
  const WEEK_HOURS = '/live/agents/?hours=d7#hours';
  const usageWeek = day => day === '今天' ? '近 7 天' : `截至 ${day}的 7 天`;
  function usage(d) {
    const { seconds, minutes, complete, reason } = R.usageTime(d, 'seven_day');
    const days = list(d.ai_usage?.total?.days_7), currentDay = today();
    const u = d.ai_usage || {}, since = T.stamp(u.covered_since), weekStart = T.stamp(d.results_7d?.from) || Date.now() - 7 * 86400000;
    const amount = !known(seconds) ? '' : seconds < 60 ? `${big(seconds, 'use-m')}<small>秒</small>`
      : minutes < 60 ? `${big(minutes, 'use-m')}<small>分钟</small>`
      : `${big(Math.floor(minutes / 60), 'use-h')}<small>小时</small> ${big(minutes % 60, 'use-m')}<small>分</small>`;
    const number = known(seconds) ? `<span class="tp-mid">${complete ? '' : '<small>至少</small>'}${amount}</span>` : reason;
    // 合计和“三家各干了多少”点了都到智能体页“三家干了多少”那块，先选好“近 7 天”（这个数本来就是从 6 天前 0 点算到现在，和那边“近 7 天”同一段时间；
    // 两边算法不同：这里只算自动任务各类登记的每次调用，那边按三家日志里实际干活的时间算，所以数会不一样，数旁边写明这里的口径）
    const label = known(seconds) ? `<a class="au-use__go" href="${esc(T.path(WEEK_HOURS))}">${number}<span class="au-use__chev" aria-hidden="true">›</span></a>` : number;
    const covered = `<small class="au-use__since">${known(seconds) && since && since > weekStart ? `<span>从 ${esc(when(u.covered_since))} 起记，更早的还没开始记</span>` : ''}${link(WEEK_HOURS, '三家各干了多少 ›', 'tp-link au-use__more')}</small>`;
    // 星期照上面日期格子的取法，按北京日期本身算，不用浏览器本机时区
    const names = ['日', '一', '二', '三', '四', '五', '六'];
    const compact = (s, partial) => s < 60 ? `${dec(s)}秒` : s < 3600 ? `${partial ? Math.floor(s / 60) : int(s / 60)}分`
      : `${dec(partial ? Math.floor(s / 360) / 10 : s / 3600)}h`;
    const peak = Math.max(0, ...days.map(x => x.seconds || 0));
    const scale = peak < 60 ? 1 : peak < 3600 ? 60 : 3600;
    const chart = days.length ? T.columns({ rows: days.map(x => {
      const partial = x.missing_reason || (u.seven_day_coverage_complete ?? d.results_7d?.ai_coverage_complete) == null;
      const label = x.date === currentDay ? '今天' : names[new Date(x.date + 'T12:00:00Z').getUTCDay()];
      if (!known(x.seconds) || !x.seconds && partial) return { label, parts: [], text: x.seconds === 0 ? '未确认' : '没记' };
      return { label, parts: [{ value: x.seconds / scale, color: x.date === currentDay ? '#00a650' : '#9fdcb9' }],
        text: (partial ? '≥' : '') + compact(x.seconds, partial) };
    }), width: 380, height: 150, fmt: v => peak ? compact(v * scale, false) : '', grow: !drawn }) : `<p class="tp-small">每天各用多久后台还没分开给${known(seconds) ? '，先只有合计' : ''}。</p>`;
    const gaps = days.filter(x => x.missing_reason).map(x => `${esc(shortDay(x.date))}：${F(x.missing_reason, '为什么不全')}${x.seconds > 0 ? `，至少 ${x.seconds < 60 ? x.seconds + ' 秒' : U.minutes(Math.floor(x.seconds / 60))}` : ''}`);
    return `<section class="tp-panel au-use" id="usage"><div class="tp-panel__head"><h2>${usageWeek(usageDay(d))}后台 AI 用时</h2></div><p class="au-use__num">${label}${known(seconds) ? '<small class="au-use__basis">只算自动任务各类登记的每次调用</small>' : ''}${covered}</p>${chart}${gaps.length ? `<p class="tp-small au-use__gaps">${gaps.join('；')}</p>` : ''}</section>`;
  }

  // 两处用同一份运行列表的时刻，刷新后一起更新。
  const elapsedRun = run => {
    const reading = board?.running || pages.get(run?.category);
    return R.runningTime(run, reading);
  };

  // 停等条：哪几类因为登录过期、额度用完停着，几点起，期间看了几次（后台 check_count）；
  // 接上后 24 小时内从 feed 里读恢复时间。同一家再次停等时，顶部只显示当前停等。
  // 后台的 text 里已经写了“期间看了 N 次”就不再补一遍
  const checks = (n, said = '') => known(n) && !said.includes('期间看了') ? ` · 期间看了 ${int(n)} 次` : '';
  function pauses(d) {
    const names = ids => list(d.categories).filter(c => list(ids).includes(c.id)).map(c => U.fieldText(cn(c.title, c.id), viewer)).join('、');
    const review = list(d.categories).find(c => c.id === 'message-review');
    const now = list(d.provider_pauses).filter(p => list(p.categories).length || p.fallback_works).map(p => {
      const backup = P.reviewBackup(p, review);
      const body = pauseText(p), what = list(p.categories).length ? `${esc(names(p.categories))}停着：${body}` : body;
      return `<p class="tp-note au-pause" data-tone="warn">${what}${checks(p.check_count, body)}${backup ? '；' + backup : p.fallback_works ? '；有任务由后备模型接手' : ''}${copyLogin(p)}</p>`;
    });
    const pausedProviders = new Set(list(d.provider_pauses).map(p => p.provider));
    const back = list(d.feed).filter(f => f.kind === 'resumed' && f.provider && T.stamp(f.started_at) && T.stamp(f.resumed_at || f.at) > Date.now() - 86400000
      && !pausedProviders.has(f.provider)).map(f => {
      const why = !f.reason ? '' : f.reason === 'login' ? '登录过期' : '额度用完';
      const who = names(f.categories) || U.fieldText(f.actor, viewer);
      return `<p class="tp-note au-pause" data-tone="ok">${esc(who)}：${esc(when(f.started_at))} 起${why ? `${why}停等` : '停等'}，${esc(when(f.resumed_at || f.at))} 接上${checks(f.check_count)}</p>`;
    });
    return now.join('') + back.join('');
  }
  function pauseText(p) {
    const why = p.reason === 'login' ? '登录过期' : '额度用完';
    // 本人版：登录过期一律写这句并链到那张卡；后台还没给卡的地址时先链到等你的事清单
    // 两版同一套（本人禁令 11-24 14:16）：登录过期两版都链到那张卡，访客点进等你的事页照常看
    const card = p.reason === 'login';
    // 后台的 text 自己带了“停着：”开头、也写了几点起：外面已经写了“停着”，开头去掉；text 里有那个钟点就不再补“· 几点起”。没带的照旧
    const text = card ? '' : U.fieldText(p.text, viewer).replace(/^停着[：:，,]\s*/, '');
    const since = p.started_at && !(text && text.includes(T.clock(p.started_at))) ? ` · ${esc(when(p.started_at))} 起` : '';
    // 照后台给的操作写去哪看登录办法：网站登录是在卡上打开登录页；访客只看原因和原卡（PCConfig dashboard-api-contract 1021）
    // 本人版有登录命令时旁边就有“复制登录命令”，链接只说去卡上看
    const how = viewer !== 'owner' || p.login_command ? `看等${you()}的事里那张卡` : `登录办法看等${you()}的事那张卡`;
    return (card ? link(p.href || '/live/items/', `登录过期，${how} ›`, 'tp-link au-warn') : esc(text || why)) + since;
  }
  // 后台 Claude、Codex 因登录过期或额度用完停等期间，本人版停等条常驻“复制登录命令”；恢复后后台不再给命令，按钮跟着撤下。
  // 命令不拼进页面，点的时候按 provider＋reason 从这份读数里取；访客版不画（后台也不给访客命令）
  const copyLogin = p => viewer === 'owner' && p.login_command ? ` <button type="button" class="au-pause__copy au-nobr" data-copy-login="${esc(p.provider)}"`
    + ` data-copy-reason="${esc(p.reason || '')}" data-label="复制登录命令">复制登录命令</button>` : '';
  async function copyCommand(btn) {
    if (viewer !== 'owner') { window.TrustModal?.show(); return; }
    const p = list(state?.data?.provider_pauses).find(x => x.provider === btn.dataset.copyLogin && (x.reason || '') === btn.dataset.copyReason);
    const ok = !!p?.login_command && await U.copy(p.login_command);
    if (ok) U.flash(btn, '已复制');
    window.SiteNotice?.(ok ? '已复制登录命令' : '没复制成')?.set(ok ? 'ok' : 'fail', ok ? '已复制登录命令，粘到电脑终端回车' : '没复制成，请再点一次');
  }

  // —— 八行总表 ——
  // 只有本人能点的按钮：访客版加 data-need-trusted，现成的可信设备弹框（trust-modal.js）在捕获阶段拦下、弹“这一步只有可信设备能做”；本人版不加，照常
  const ownerOnly = action => viewer === 'owner' ? '' : ` data-need-trusted="${esc(action)}"`;
  const waitingOn = id => notices.waiting(id) ? ' aria-busy="true"' : '';
  const categoryGap = () => state?.offline ? esc(U.offlineCardText()) : U.waitMissingHtml(state?.nextAt, '', state?.readFailed);
  function switchCell(c, offline) {
    if (state?.meta?.source === 'previous') return U.waitCell(U.waitWord, '开关');
    // 开关只照读数和后台回包里的 current 显示：后台回之前留在原档，浮窗写“正在保存…”
    const [setting, old] = categoryReading(c, 'setting', mode(c) && c.setting);
    const m = setting?.mode, until = setting?.until_at, paused = esc(pausedText(until) || '暂停中');
    const text = m === 'on' ? '开着' : m === 'off' ? '关着' : m === 'paused' ? paused : categoryGap();
    if (offline || !m || old) return `<span class="au-state" data-mode="${esc(m || '')}">${text}${P.readingNote(old)}</span>`;
    // 访客版照样摆同一套开关和“暂停到…”（M716，定稿：公开版保留已定按钮）；点了由现成的可信设备弹框拦下，只提示本人才能操作，什么都不改
    return `<button type="button" class="au-switch" role="switch" aria-checked="${m === 'on'}" data-toggle="${esc(c.id)}" data-mode="${esc(m)}"${waitingOn(c.id)}${ownerOnly('开关自动任务')} aria-label="${esc(U.fieldText(cn(c.title, c.id), viewer))} · ${text}"><i></i><span>${m === 'on' ? '开' : '关'}</span></button>
      <button type="button" class="au-pausebtn" data-pause="${esc(c.id)}"${ownerOnly('暂停自动任务')}>${m === 'paused' ? esc(pausedText(until, '\n')).replace('\n', '<br>') || '暂停中' : '暂停到…'}</button>`;
  }
  // 件数与账本“约好再查的”一致；已经在办的仍是未了结，但不参与下一件的排期。
  function promised() {
    const items = ledger?.data?.items;
    if (!Array.isArray(items)) return null;
    const mine = items.filter(it => it.state && [it.registered_by, it.registered_by_text]
      .every(v => U.fieldText(v ?? '', viewer).trim() !== '自动修理'));
    const full = it => known(it.check_count) && Number.isInteger(it.check_limit) && it.check_limit > 0 && it.check_count >= it.check_limit;
    const next = mine.filter(it => it.state !== 'working' && !full(it)).map(it => it.next_at || it.wait?.at)
      .filter(at => T.stamp(at) > Date.now()).sort((a, b) => T.stamp(a) - T.stamp(b))[0];
    return { count: mine.length, next };
  }
  // “现在”那格（照第一屏图）：灯＋一句话，下面一行小字。先后：停等（登录过期、额度用完）＞出毛病＞正在跑＞关着＞暂停到＞空着等下次
  function nowCell(d, c, v) {
    if (state?.meta?.source === 'previous') return U.waitCell(U.waitWord, '正在办的事') +
      (c.schedule_text ? '<small>' + F(c.schedule_text, '排期说明') + '</small>' : '');
    const p = pauseOf(d, c.id), pr = c.problem, st = c.state || {}, m = mode(c);
    const live = v.live.find(x => x.category === c.id)?.run;
    const waiting = F(st.waiting_for ?? c.waiting_for, '在等什么');
    let tone = 'idle', main, sub = F(c.schedule_text, '排期说明');
    if (p) {
      tone = 'warn';
      const reset = p.reason !== 'login' && when(p.reset_at);
      main = p.reason === 'login' ? '停着 · 登录过期，登录后接着跑'
        : `停着 · 额度用完，${reset ? `<span class="au-nobr">${esc(reset)}</span> 重置后接着跑` : '恢复后接着跑'}`;
    } else if (pr && (pr.headline || pr.title || pr.text)) {
      const { title, detail = [], version } = problemCopy(d, pr, c.id);
      const headline = F(title, '哪里坏了');
      const name = F(c.title, '类别'), prefix = `${name} · `;
      const problem = name && headline.startsWith(prefix) ? headline.slice(prefix.length) : headline;
      tone = 'warn'; main = `出毛病：${problem || headline}`;
      sub = [[...detail, version].filter(Boolean).map(esc).join(' · '), pr.repairing === true ? 'AI 在修' : '', problemHandler(d, pr, c.id),
        (pr.handler || pr.repairing) && known(pr.round) && pr.round > 0 ? `第 ${int(pr.round)} 轮` : ''].filter(Boolean).join('，');
    } else if (c.running || st.kind === 'running' || live) {
      tone = 'run';
      const elapsed = elapsedRun(live) || R.elapsedTime(st.elapsed_seconds);
      const ran = elapsed ? `<span class="au-nobr">已 ${elapsed}</span>` : '';
      const doing = live && (F(live.activity, '正在干什么') || (live.subject ? F(live.subject.title, '这件活') : ''));
      main = `正在跑${ran ? ` · ${ran}` : ''}`; sub = doing ? `${doing.replace(/^正在/, '')}` : sub;
    } else if (m === 'off') { tone = 'off'; main = '关着，不用排时间'; sub = waiting || sub; }
    else if (m === 'paused') { tone = 'off'; main = esc(pausedText(c.setting?.until_at) || '暂停中'); }
    else if (c.id === 'excerpt') main = excerptText(viewer) || '空着';
    else if (c.id === 'ai-commitments') main = '空着';
    else {
      const next = st.next_at || c.next_at;
      const nextAt = T.stamp(next), asOf = T.stamp(d.at) ?? Date.now();
      // 看新消息的定点排程每天一次。旧快照若仍报当天已经过了的定点，用下一天。
      const due = c.id === 'message-review' && nextAt != null && nextAt <= asOf && T.dayKey(next) === T.dayKey(d.at)
        ? new Date(nextAt + 86400000).toISOString() : next;
      const nextText = c.id === 'message-review' && T.dayKey(due) === T.dayKey(new Date(Date.now() + 86400000).toISOString())
        ? `明天 ${clock(due)}` : when(due);
      main = nextText ? `空着 · 下次 ${esc(nextText)}` : stalled(d) ? '空着 · 派活程序没按时跑，下次几点暂时算不出' : waiting ? `空着 · ${waiting}` : '空着';
      if (T.stamp(next) == null && !stalled(d) && waiting && sub === waiting) sub = '';   // 在等的和排期是同一句时，下面小字不再写一遍
    }
    if (c.id === 'ai-commitments') {
      const owed = promised(), count = owed ? (owed.count ? `${int(owed.count)} 件在等` : '没有在等的') : '约好再查';
      const entry = link('/live/ledger/?kind=promised#kinds', `${count} ›`, 'tp-link au-nobr');
      sub = [main === '空着' ? '' : main, sub].filter(Boolean).join(' · ');
      main = owed?.next ? `${entry} · <span class="au-nobr">下一件 ${esc(when(owed.next))}</span>` : entry;
    }
    return `<div class="au-now" data-tone="${tone}"><span class="au-now__dot" aria-hidden="true"></span><p><b>${wordsIn(dotNext(main))}</b>${sub ? `<small>${wordsIn(dotNext(sub))}</small>` : ''}</p></div>`;
  }
  function usageDay(d) {
    const date = T.dayKey(d.results_today?.from || d.at || state.shownAt);
    return date && date !== today() ? (date.slice(0, 4) === today().slice(0, 4) ? date.slice(5) : date) + ' ' : '今天';
  }
  function todayText(c) {
    const d = state.data, label = usageDay(d);
    const n = c.id === 'ai-commitments' ? c.result_today?.count : null;
    const time = R.usageTime(d, 'today', c).text;
    return [known(n) ? `${label}做完 ${int(n)} 件` : '', (known(n) ? '' : label) + time]
      .filter(Boolean).map(x => `<span class="au-nobr">${x}</span>`).join('，');
  }
  const keepDates = html => html.replace(/<[^>]*>|(?:(?:\d{4}-)?\d{1,2}-\d{1,2}|(?:\d{4} *年 *)?\d{1,2} *月 *\d{1,2} *日) +\d{1,2}:\d{2}(?::\d{2})?/gu,
    part => part.startsWith('<') ? part : `<span class="au-nobr au-date"><span class="au-nobr">${part.replace(/ +(?=\d{1,2}:\d{2})/u, '</span> <span class="au-nobr">')}</span></span>`);
  // 只处理正文里的分隔点，保留说明按钮的 title 等属性。
  const dotNext = html => html.replace(/<[^>]*>| · /g, part => part.startsWith('<') ? part : ' ' + T.lineDot);
  const categoryReadings = new Map();
  const expandedResults = new Set();
  // 视图、日期、状态和平台已在当前地址，补上“再看”和展开的结果。
  let resume = U.rememberList(() => ({ viewer, doneShown, olderOpen, expanded: [...expandedResults] }));
  const resultSentences = new Intl.Segmenter('zh-CN', { granularity: 'sentence' });
  const categoryReading = (c, key, value, at = state?.shownAt || state?.data?.at) => P.reading(categoryReadings, c.id + ':' + key, value, at);
  // 同一行「现在」有没有把这一轮为什么没做成说清（页内说明「已定」那条）：翻译官那格就是把这一轮那句原因拆开写；
  // 别的类「现在」写事项或毛病的标题，标题本身写着这一轮的原因才算说清。没说清的，「上次结果」照常写原因和时间
  // （M807：AI 约好的事「现在」写的是事项标题，原来只要编号对上就只写“这一轮没做成”，原因和时间都丢了）
  const flat = value => U.fieldText(value, viewer).replace(/\s+/g, '').replace(/[。.]$/u, '');
  function nowSaysWhy(d, c, p, r) {
    const why = flat(r.text);
    if (!why) return true;   // 回包里这一轮没带原因（旧轮、后台还没装）：照原来的兜底只写“这一轮没做成”
    const copy = problemCopy(d, p, c.id);
    return copy.whole ? flat(p.text) === why : [copy.title, ...(copy.detail || [])].map(flat).join('').includes(why);
  }
  // 回两样：格子里的字，和窄窗点开时接在这一行下面的全文那一行（没有可展开的字就是空）
  function lastCell(d, c, problem, rows) {
    const resultRow = R.latestResult(c, rows, state, board?.finished);
    const [r, old] = categoryReading(c, 'last', resultRow || (Array.isArray(c.recent_runs) && !c.recent_runs.length ? false : null));
    const today = todayText(c);
    if (!r) return [`<small class="au-today">${today}</small><span class="tp-muted">${r === false ? '最近没有运行记录' : categoryGap()}</span>`, ''];
    const repair = c.id === 'auto-repair' && r.run_id && rows.find(row => row.category === c.id && row.id === r.run_id)?.repairResult;
    const once = r.counts_as_round === false || r.run_id === problem?.run_id && problem?.counts_as_round === false;
    if (r.success === false && r.run_id && r.run_id === problem?.run_id && nowSaysWhy(d, c, problem, r)) {
      const at = when(r.started_at || r.at);
      return [`<small class="au-today">${today}</small><span class="au-last-summary">${at ? esc(at) + ' ' : ''}${once ? '那次没做成' : '这一轮没做成'}${P.readingNote(old)}</span>`, ''];
    }
    const headline = problem?.headline || problem?.title || problem?.text;
    const bare = s => s.trim().replace(/[。.]$/, '');
    const duplicate = typeof headline === 'string' && typeof r.text === 'string' && bare(headline) === bare(r.text);
    const result = c.id === 'translator' ? translatorText(R.oneVersion(r.text)) : r.text;
    const detail = [repair, today, keepDates(esc(when(r.at) + P.readingNote(old)))].filter(Boolean).join(' ' + T.lineDot);
    const words = duplicate ? '' : dotNext(keepDates(F(result, '上次结果')));
    const copy = once ? words.replace('这一轮没做成', '那次没做成') : words;
    const text = c.id === 'auto-repair' ? copy.replace(/\p{Script=Han}{5,8}[。！？]$/u, '<span class="au-nobr">$&</span>') : copy;
    const open = expandedResults.has(c.id), id = `last-result-${esc(c.id)}`;
    const sentences = c.id === 'ai-commitments' && text ? [...resultSentences.segment(U.fieldText(result, viewer).trim())] : [];
    const brief = sentences.length > 2 ? sentences.slice(0, 2).map(x => x.segment).join('').trimEnd() : '';
    const briefHtml = brief && dotNext(typeof result === 'object' ? F({ ...result, value: brief, text: brief }, '上次结果') : esc(brief));
    const preview = once ? briefHtml.replace('这一轮没做成', '那次没做成') : briefHtml;
    // 签在折叠区外，三行预览不会截掉说明按钮，窄窗的整行全文也带本轮的签。
    const mark = P.resultTag(r, 'text', viewer, text, '上次结果');
    const summary = text ? `<span class="au-last-summary" id="${id}">${preview
      ? `<span data-last-preview>${wordsIn(keepDates(preview))}</span><span data-last-full>${wordsIn(text)}</span>` : wordsIn(text)}</span>${mark}
      <button type="button" class="au-how" data-last-result="${esc(c.id)}" aria-controls="${id} ${id}-full" aria-expanded="${open}" hidden>${open ? '收起' : '展开&nbsp;›'}</button>` : '';
    const foot = `<small class="au-today">${detail}</small>`;
    // 窄窗（页面宽不到 1440）点开时格子里留预览，全文放这一行，横跨整张表；平时和宽窗都不显示，切换只靠 board.css 按宽度判
    const full = text ? `<tr class="au-fullrow" id="${id}-full"><td colspan="7"><div class="au-full">${detail ? `<small>${detail}</small>` : ''}<p>${wordsIn(text)}${mark}</p></div></td></tr>` : '';
    return [c.id === 'ai-commitments' ? foot + summary : summary + foot, full];
  }
  // 近 30 天：小柱图和“成 N · 坏 N”，从几号起记；成坏怎么数的口径放在这一类的页上（表里只留数，照第一屏图）
  function trendCell(c) {
    const current = c.recent_stats;
    const compatible = !['translator', 'message-review', 'weekly-rules', 'weekly-laptop', 'weekly-mcp'].includes(c.id) || current?.count_basis === 'actual_rounds';
    const [days] = categoryReading(c, 'trend', compatible && Array.isArray(c.daily_30d) ? c.daily_30d : null);
    const [s] = categoryReading(c, 'stats', compatible ? current : null, current?.at);
    const [success, successAt] = categoryReading(c, 'success', compatible && known(current?.success) ? current.success : null, current?.at);
    const [failed, failedAt] = categoryReading(c, 'failed', compatible && known(current?.failed) ? current.failed : null, current?.at);
    const hasCounts = known(success) || known(failed), old = successAt === failedAt ? successAt : null;
    if (!days?.length && !hasCounts) return categoryGap();
    const agrees = (key, value) => !known(value) || days.reduce((total, day) => total + (day[key] ?? 0), 0) === value;
    // 栏窄时图只横着缩、高度不缩（board.css 窄窗给定高度），30 根柱还看得出（M1577）；栏够宽时图照原比例，跟原来一样
    const chart = days?.length && agrees('success', success) && agrees('failed', failed) ? T.posneg(days, { width: 140, height: 30 }).replace('<svg ', '<svg preserveAspectRatio="none" ') : '';
    const since = T.stamp(s?.recorded_since), late = since && since > (T.stamp(s.from) || 0) + 86400000;
    // 颜色跟柱图一样：成是绿字，坏了才是红字（M1096：原来整行一坏就全红，成也成了红字）
    const note = at => at ? `<small>${P.readingNote(at)}</small>` : '';
    const count = (label, value, tone, at) => `<span><span class="au-n" data-tone="${tone}">${label} ${known(value) ? int(value) : categoryGap()}</span>${old ? '' : note(at)}</span>`;
    const nums = hasCounts ? `<span class="au-trend__nums">${count('成', success, 'ok', successAt)}${count('坏', failed, failed > 0 ? 'bad' : '', failedAt)}</span>` : categoryGap();
    return `<div class="au-trend">${chart}${nums}${note(old)}${late ? `<small>${esc(T.day(s.recorded_since))} 起记</small>` : ''}</div>`;
  }
  // 用谁：点了到智能体页看这一家干了多少；认不出哪一家的照原样写字
  function modelCell(c) {
    const [choice, old] = categoryReading(c, 'model', c.model && { host: c.host, model: c.model, effort: c.model_effort });
    if (!choice) return categoryGap();
    const [model, effort] = [choice.model, choice.effort].filter(Boolean).map(esc);
    const family = R.agentsPath(R.familyOf(choice));
    const arrow = family ? '&nbsp;›' : '';
    // 型号一整块；档位和箭头一起走。
    const text = effort ? `<span class="au-nobr">${model}&#8239;</span><wbr><span class="au-nobr">${T.lineDot}${effort}${arrow}</span>` : `<span class="au-nobr">${model}${arrow}</span>`;
    return (family ? link(family, text) : text) + (old ? ` <span class="au-nobr">${P.readingNote(old)}</span>` : '');
  }
  // 类别表（照第一屏图）：任务和怎么干、现在、上次结果、近 30 天、用谁、开关、›。点一行到这一类的页，“怎么干 ›”到怎么干页。
  function table(d, v) {
    const cats = shownCats(d);
    if (!cats.length) return `<section class="tp-panel" id="types"><p class="tp-placeholder">${Array.isArray(d.categories) && !d.categories.length && d.q === 'ok' ? '没有登记自动任务' : categoryGap()}</p></section>`;
    const offline = state?.offline;
    return `<section class="tp-panel au-board" id="types">
      <table class="tp-table au-table"><thead><tr><th scope="col">任务</th><th scope="col">现在</th><th scope="col">上次结果</th><th scope="col">近 30 天</th><th scope="col">用谁</th><th scope="col">开关</th><th scope="col" aria-label="进这一类"></th></tr></thead>
      <tbody>${cats.map(c => {
        const g = c.how_to || {}, p = pauseOf(d, c.id), [last, full] = lastCell(d, c, !p && c.problem, v.rows);
        return `<tr id="cat-${c.id}" data-row="${c.id}" class="au-row${p ? ' is-paused' : ''}" data-mode="${esc(mode(c) || '')}">
          <th scope="row"><a class="au-name" href="${esc(catPath(c.id))}"><b>${P.keepWords(F(cn(c.title, c.id)))}</b><span>${wordsIn(esc(g.short || ''))}</span></a><a class="au-how" href="${esc(howPath(c.id))}">怎么干&nbsp;›</a></th>
          <td class="au-nowcell">${nowCell(d, c, v)}</td><td class="au-last">${last}</td><td>${trendCell(c)}</td><td class="au-model">${modelCell(c)}</td>
          <td class="au-switchcell">${switchCell(c, offline)}</td><td class="au-go"><a href="${esc(catPath(c.id))}" aria-label="进${esc(U.fieldText(cn(c.title, c.id), viewer))}这一类">›</a></td></tr>${full}`;
      }).join('')}</tbody></table>
      <p class="tp-small au-foot">点一行看这一类；不叫 AI 的备份、同步、守护在 ${link('/live/tasks/', '计划任务 ›')}；一件件修了什么、约了什么在 ${link('/live/ledger/', 'AI 自动任务账本 ›')}。摘一句每答完一次就跑一下、单独记数，不计入进行中和已结束的轮数。</p>${scheduled(d)}</section>`;
  }

  // —— 各家自带的定时（M183、M921）：三家都列，没有就写没有。各家原生定时也可能开一场新对话，所以不再说“只用来叫醒当前对话” ——
  // 周期随任务名显示，原定和预计归排期，实际起点只取那一轮的记录。
  const zhDate = (at, withYear = true) => {
    const t = T.stamp(at);
    if (t == null) return '';
    const d = new Date(t + 8 * 3600000), year = withYear && T.dayKey(at).slice(0, 4) !== today().slice(0, 4) ? `${d.getUTCFullYear()} 年 ` : '';
    return `${year}${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
  };
  const zhAt = at => T.stamp(at) == null ? '' : `<span class="au-nobr">${zhDate(at)} ${clock(at)}</span>`;
  const alarmIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="13" r="9"/><path d="M12 7.5V13l3 2M4 8a3.3 3.3 0 1 1 5-4m6 0a3.3 3.3 0 1 1 5 4M6 20l-1 2m13-2 1 2"/></svg>';
  const chatIcon = '<svg aria-hidden="true" viewBox="0 0 26 22"><path d="M4 16c-1.5-1.6-2-3-2-5 0-5 5-9 11-9s11 4 11 9c0 2-.8 4-2.5 5.5L23 20l-5-1.5a14 14 0 0 1-10 0L2 20z"/><path stroke-width="2" d="M8 11h.1m4.9 0h.1m4.9 0h.1"/></svg>';
  function plan(r) {
    const p = typeof r.period === 'string' ? r.period.trim() : '';
    const wd = typeof r.next_beijing_weekday === 'string' ? r.next_beijing_weekday.replace(/^星期/, '周') : '';
    const at = typeof r.next_beijing_time === 'string' && /^\d{2}:\d{2}$/.test(r.next_beijing_time) ? r.next_beijing_time : '';
    const m = p.match(/^每\s*(\d*)\s*(周|天|月|年)/);
    if (!wd || !at || !m) return '';
    const n = m[1] && m[1] !== '1' ? ` ${m[1]} ` : '', about = p.includes('左右') ? ' 左右' : '';
    const date = zhDate(r.next_nominal_at, false);
    const cycle = m[2] === '周' ? (n ? `每${n}周的${wd}` : `每${wd}`) : m[2] === '天' ? `每${n || ''}天`
      : !date ? '' : m[2] === '月' ? `每${n ? `${n}个月的 ` : '月 '}${date.replace(/^\d+ 月 /, '')}` : `每年 ${date}`;
    return cycle ? `${cycle} ${at}${about}` : '';
  }
  function timerNext(r, current) {
    const waiting = r.execution_state === 'waiting';
    const due = r.next_nominal_at || (!waiting && r.next_at);
    const nominal = T.stamp(r.next_nominal_at), est = T.stamp(r.next_estimated_at);
    const past = nominal != null && nominal < T.stamp(r.source_at);
    const pending = waiting || (past && r.producer === 'Codex' && est > nominal && T.stamp(r.at) < nominal);
    const note = current && !r.paused ? '' : F(r.state_text) || (waiting ? '等原对话空下来，这次还没跑' : '');
    if (r.paused) return note || '已暂停';
    const date = zhAt(due);
    // 两个钟点都只显示到分，跨过午夜也按显示的分钟数相减。
    const off = est != null && nominal != null ? Math.floor(est / 60000) - Math.floor(nominal / 60000) : 0;
    const shift = !off || Math.abs(off) >= 180 ? '' : `${off < 0 ? '早' : '晚'} ${Math.abs(off)} 分钟，`;
    const late = pending && est != null && est > nominal ? `预计 ${zhAt(r.next_estimated_at)} 再检查` : !off ? '' : `这次预计${shift}${zhAt(r.next_estimated_at)}`;
    const notice = F(r.notice);
    const notes = [note !== '等下次' || !date ? note : '', notice !== note && notice, late].filter(Boolean);
    return (date ? `<b>${past ? '原定 ' : ''}${date}</b><small>北京时间</small>` : '') +
      notes.map(n => `<small>${n}</small>`).join('') || '暂无下次安排';
  }
  function timerModel(r, evidence, running = false) {
    const actual = evidence.actual_source && F(evidence.actual_model, '型号');
    const effort = evidence.actual_source && F(evidence.actual_effort, '档位');
    if (!actual) return effort ? `型号没记下 · ${effort}` : running ? '这轮还没有型号记录' : '这轮没记下型号和档位';
    const family = R.agentsPath(R.familyOf({ host: r.producer }), true);
    const label = `<span class="au-nobr">${actual}</span>${effort ? ` <wbr><span class="au-nobr">${T.lineDot}${effort}&nbsp;›</span>` : '&nbsp;›'}`;
    return link(family, label) + (effort ? '' : ' · 这轮没记下档位');
  }
  // 型号能证明开过工，不能证明结束。状态暂时读不到时仍把本轮和上次分开。
  const timerEnded = t => T.stamp(t.end_at) != null && (['done', 'ok', 'warn'].includes(t.status) ||
    ['failed', 'stopped'].includes(t.status) && (t.actual_source || t.model_executed));
  function timerRounds(r) {
    if (Object.hasOwn(r, 'current_run')) return [r.current_run, r.previous_run];
    const runs = list(r.recent_runs).filter(t => !t.launch_only);
    const latest = runs[0];
    const current = runs.find(t => t.chat_state === 'running' && !t.end_at)
      || (r.execution_state !== 'waiting' && latest?.at && !latest.end_at && (latest.actual_source || latest.run_id) && latest);
    return [current, runs.find(timerEnded)];
  }
  function timerNow(r, run) {
    if (!run) return '';
    const at = zhAt(run.at);
    const status = run.chat_state === 'running' || r.execution_state === 'running' ? '正在跑' : '本次还没确认结束';
    return `<small class="au-model">${status} · ${timerModel(r, run, true)}${at ? ` · ${at} 开始` : ''}</small>`;
  }
  function timerActual(r, w, current) {
    if (!w) return current ? '暂无上次记录' : '暂无执行记录';
    const model = timerModel(r, w);
    const started = zhAt(w.at);
    const timeText = started && `${started} 开始`;
    const same = t => t?.at && T.stamp(t.at) === T.stamp(w.at);
    const wake = same(r.last_wake) ? r.last_wake : list(r.recent_runs).find(same) || w;
    const title = F(wake?.chat_title, '那一场对话'), href = T.path(wake?.chat_href);
    const chat = !href ? title : (title.includes('data-trust-view="private"') ? title : '') +
      link(href, `${chatIcon}<span title="${esc(U.fieldText(wake.chat_title, viewer))}">看上次对话&nbsp;›</span>`, 'tp-link au-sched-link');
    return model + [timeText, chat]
      .filter(Boolean).map(t => `<small>${t}</small>`).join('');
  }
  function scheduled(d) {
    if (!Array.isArray(d.scheduled_activities)) return '';
    const rows = list(d.scheduled_activities), gaps = list(d.scheduled_gaps).map(g => U.fieldText(g, viewer)).filter(Boolean);
    const hosts = ['Claude', 'Codex', 'Antigravity'];
    for (const r of rows) if (r.producer && !hosts.includes(r.producer)) hosts.push(r.producer);
    const item = r => {
      const send = r.delivery === 'wake' ? '接着原对话做' : r.delivery === 'new' ? '新开一场对话' : '';
      const line = [wordsIn(esc(plan(r))) || F(r.period), send].filter(Boolean).join(' · ');
      const name = P.keepWords(F(r.label, '这个定时').replace(/^⏰️?\s*/u, ''));
      const task = T.path(r.href) ? link(r.href, `${alarmIcon}<span>${name}</span>`, 'tp-link au-sched-link') : name;
      const [current, last] = timerRounds(r);
      return `<td>${task}<small>${line}</small>${timerNow(r, current)}</td>
        <td>${timerNext(r, current)}</td><td class="au-model">${timerActual(r, last, current)}</td>`;
    };
    const body = hosts.map(h => {
      const mine = rows.filter(r => r.producer === h).sort((a, b) => T.stamp(b.next_at || b.at) - T.stamp(a.next_at || a.at));
      const missing = gaps.filter(g => g.includes(h));
      const lines = mine.map(item);
      if (missing.length || !mine.length) lines.push(`<td colspan="3">${missing.length ? missing.map(g => wordsIn(esc(g))).join('<br>') : '没有定时任务'}</td>`);
      const host = `<th scope="rowgroup" rowspan="${lines.length}">${esc(h)}${mine.length > 1 ? `<small>${int(mine.length)} 个</small>` : ''}</th>`;
      return `<tbody>${lines.map((line, i) => `<tr>${i ? '' : host}${line}</tr>`).join('')}</tbody>`;
    }).join('');
    const rest = gaps.filter(g => !hosts.some(h => g.includes(h))).map(g => `<p class="tp-small">${esc(g)}</p>`).join('');
    return `<div class="au-extra au-sched" id="scheduled"><h2 class="tp-sub">各家自带的定时<small>这里只列本机执行的定时</small></h2>
      <table class="tp-table" aria-label="各家自带的定时"><thead><tr><th scope="col">平台</th><th scope="col">任务与时间</th>
        <th scope="col">下次执行</th><th scope="col">上次实际使用</th></tr></thead>${body}</table>${rest}</div>`;
  }

  // —— 快讯：只放开始、跑完、停了，不放摘一句（runs.js 里拼）——
  // 快讯一条都没摆出来、又有一份轮次读口这次没读到或还在读时，照共用的等数说法写（正在读快讯／快讯这次没读到 · N 秒后再读），
  // 不说成“最近没有新动静”；没读到的那份用它自己的下次再读时刻倒数（M1789）
  function tickState(got) {
    const of = id => board ? board[id] : pages.get(id);
    const failed = [...got.missing].map(of).find(st => st?.readFailed);
    return failed ? { ...failed, data: null } : got.waiting.size ? { ...state, data: null, readFailed: false } : state;
  }

  let drawn = false;
  function measureResults() {
    for (const button of page.root.querySelectorAll('[data-last-result]')) {
      const summary = button.parentElement.querySelector('.au-last-summary');
      const long = button.dataset.lastResult !== 'ai-commitments' && summary.scrollHeight > parseFloat(getComputedStyle(summary).lineHeight) * 4 + 1;
      summary.classList.toggle('is-clipped', long && button.getAttribute('aria-expanded') !== 'true');
      button.hidden = !long && !summary.querySelector('[data-last-preview]');
    }
    T.fitDots(page.root, '.au-now b, .au-now small, .au-last, .au-model, .au-full');
  }
  function automationReading(d) {
    let row = d?.automatic_results?.['06'];
    const at = d?.source_at ?? row?.source_at ?? (d?.source_at === undefined ? d?.at : null);
    const limit = (d?.stale_after ?? row?.stale_after) * 1000;
    const age = Date.parse(Live.clock()) - Date.parse(at);
    if (age >= 0 && limit > 0) {
      const shortGap = row?.state === 'recovered' && row.stale_after == null && row.detail?.startsWith('读数停了 ')
        && !(Date.parse(row.recovered_at) - Date.parse(row.at) > limit);
      if (age > limit) {
        const detail = `读数停了 ${Math.round(age / 60000)} 分钟没更新`;
        if (row?.state !== 'error' || Date.parse(row.at) !== Date.parse(at) || row.detail !== detail) {
          row = { state: 'error', at, detail };
        }
      } else if (!row || row.state === 'error' || shortGap) row = { state: 'ok', at };
    }
    const text = Live.automaticResult?.(row, {failure: '没更新'})?.inline;
    const interval = known(d?.refresh_seconds) && d.refresh_seconds > 0 ? d.refresh_seconds
      : known(row?.refresh_seconds) && row.refresh_seconds > 0 ? row.refresh_seconds : null;
    const cadence = interval == null ? '每 2–3 分钟更新'
      : interval >= 3600 && interval % 3600 === 0 ? `每 ${interval / 3600} 小时更新`
      : interval >= 60 ? (interval === 60 ? '每分钟更新' : `每 ${Math.round(interval / 60)} 分钟更新`)
      : `每 ${Math.round(interval)} 秒更新`;
    const tone = row?.state === 'error' ? 'amber'
      : row?.state === 'ok' || row?.state === 'recovered' ? 'ok' : 'gray';
    return text ? `<span class="au-automatic-reading" data-tone="${tone}"><i class="au-automatic-reading__dot" aria-hidden="true"></i><b>自动任务读数（${esc(cadence)}）</b><span>${esc(text)}</span></span>` : '';
  }
  function callSummary(d) {
    const u = d.ai_usage || {}, day = usageDay(d);
    const missing = u.unregistered_today;
    const checked = T.stamp(u.unregistered_at) != null ? `${day}截至 ${clock(u.unregistered_at)} ` : day;
    const gap = u.unregistered_q !== 'ok' && u.unregistered_gap && F(u.unregistered_gap, '漏登核对');
    const check = known(missing) && missing > 0 ? `${checked}有 ${int(missing)} 次 AI 调用没登记${u.unregistered_q === 'ok' ? '' : '，' + (gap || '还没查全')}`
      : u.unregistered_q === 'ok' && missing === 0 ? `${checked}没发现漏登的 AI 调用` : gap || `${day}有没有漏登的 AI 调用还没查全`;
    const doubled = list(u.doubled).map(id => F(cn(list(d.categories).find(c => c.id === id)?.title || R.catName(id, viewer), id)));
    const alert = doubled.length ? `<p><strong class="au-warn">${wordsIn(`${day}${doubled.join('、')}的 AI 用时已超过前 7 天日均的两倍`)}</strong></p>` : '';
    return `<p>${wordsIn(`${day}${R.callUsage(d, 'today')} · ${usageWeek(day)}${R.callUsage(d, 'seven_day')} · ${R.callBasis} · ${check}`)}</p>${alert}`;
  }
  function heading(d) {
    const at = dispatchReadingAt(d), stamp = T.stamp(at), interval = d?.dispatch?.interval_seconds;
    const old = P.staleAt(state) || (stamp != null && known(interval) && interval > 0 && (T.stamp(state?.meta?.visitorAt) ?? Date.now()) - stamp >= interval * 1000);
    const whenRead = (state?.offline || state?.meta?.source === 'fallback') && stamp != null ? Live.stamp(at, true) : when(at);
    const reading = whenRead && (old
      ? `<span class="au-reading-old au-reading-old--marked live-unit"><span class="lamp" data-tone="gray" aria-hidden="true"></span>${esc(whenRead)} 的数</span>`
      : `截至 ${esc(whenRead)}`);
    const side = d ? [reading, dispatchText(d)].filter(Boolean).join(' · ')
      : !state?.offline && (!state?.phase || ['idle', 'wait', 'slow'].includes(state.phase)) ? '截至 ' + waitCell(state, '自动任务读数') : '';
    const automaticReading = automationReading(d);
    const failure = d?.dispatch?.last_failure;
    const detail = failure?.stage && failure.original_error ? `<details class="au-dispatch-error" id="au-dispatch-error-${T.stamp(failure.started_at)}">
      <summary class="au-how live-disclosure"><span class="disclosure-closed">原始报错&nbsp;›</span><span class="disclosure-open">收起原始报错</span></summary>
      <code>${esc(failure.original_error)}</code></details>` : '';
    const readingSide = side || automaticReading ? `${side ? `<span>${side}</span>` : ''}${automaticReading}` : '';
    const right = detail ? `<div class="tp-head__side"><div>${readingSide ? `<p>${readingSide}</p>` : ''}${detail}</div></div>`
      : readingSide ? `<p class="tp-head__side">${readingSide}</p>` : '';
    return `<div class="tp-head"><div><h1>自动任务</h1><p>${wordsIn(`后台 AI 替${you()}干的${kinds(d)}活。在干什么、刚干完什么、几点跑、用谁、开没开。`)}</p>
      <p class="au-crosslinks">也看：${link('/live/chats/', 'AI 对话 ›')} · ${link('/live/agents/', '智能体 ›')}</p></div>
      ${d ? callSummary(d) : ''}${right}</div>`;
  }
  function draw() {
    const d = state?.data;
    const kind = T.viewerOf(state);
    if (kind !== viewer || state?.meta?.publicationRevoked || state?.publicPaused) {
      lastDispatch = {}; categoryReadings.clear(); expandedResults.clear();
      if (shownDate !== dayOf(filter.date)) { pages.clear(); backPages.clear(); shownDate = dayOf(filter.date); }
    }
    viewer = kind;
    if (resume && d) {
      if (resume.viewer === kind) {
        doneShown = resume.doneShown;
        olderOpen = resume.olderOpen;
        for (const id of resume.expanded) expandedResults.add(id);
        landed = true;
      }
      resume = null;
    }
    if (!d) {
      const v = view({});
      const runList = ['running', 'done'].includes(filter.view) && !state?.publicPaused;
      T.paint(page.root, R.asOwner(heading(null) + buttons({}, { ...v, problems: null }) +
        (runList ? `<div class="au-list">${lists({}, v)}</div>` : state?.offline ? T.placeholder(state, '自动任务')
          : `<p class="tp-placeholder">${waitBlock(state)}</p>`), viewer));
      page.tick.set([], { off: true, state });
      return;
    }
    const v = view(d), all = !filter.view;
    T.paint(page.root, R.asOwner(`${heading(d)}
      ${T.stateNote(state)}${pauses(d)}${buttons(d, v)}
      ${all ? `${table(d, v)}<div class="tp-grid au-top">${results(d)}${usage(d)}</div>` : `<div class="au-list">${lists(d, v)}</div>`}`, viewer),
      all ? measureResults : null, '.tp-head p, .tp-note, .au-now p, .au-last-summary, .au-full p, .au-name > span, .au-foot, .au-win__tail, .au-sched .tp-sub > small');
    drawn = true;
    // 快讯用这次绘制已经整理好的全部轮次，不跟着下方列表的筛选走。
    const previous = state.meta?.source === 'previous';
    const news = previous ? list(d.priorNews) : R.ticker(d, v.legacy ? null : v.rows, viewer);
    if (!previous && state.meta?.source === 'net' && viewer === 'owner') Live.rememberTicker(news);
    if (previous && !news.length) news.push({ html: U.waitLine(U.waitWord, '快讯') });
    page.tick.set(news, { off: state.offline, backup: state.meta?.source === 'fallback' && state.meta.viewer?.kind === 'public', state: news.length ? state : tickState(v) });
    // 只在进页那一次按地址里的 #… 滚过去
    if (!landed) { landed = true; if (location.hash) T.reveal(location.hash.slice(1)); }
  }

  async function save(id, value) {
    if (busy) return null;
    busy = true;
    try { return await Live.automationSetting({ operation: 'type-mode', id, value }); } finally { busy = false; }
  }
  // 没存上时写原因：后台给了中文就照写；超时、断线、电脑回不了话（status unknown）只说还没确认，不说没存上
  function failText(reply) {
    if (reply?.error === 'cockpit_owner_required') return '没存上：这台设备还没配对成本人设备';
    if (!reply || reply.status === 'unknown') return '还没确认存上';
    if (typeof reply?.message === 'string' && /[一-鿿]/.test(reply.message)) return `没存上：${reply.message}`;
    return '没存上：电脑没写进去，再点一次';
  }
  // 时刻可能是秒数（后台回包）或时刻字符串（读数）：一律换成时刻字符串再比、再写
  const isoOf = v => typeof v === 'number' ? new Date(v * 1000).toISOString() : v;
  const rowOf = (id, data = state?.data) => list(data?.categories).flatMap(c => [c, ...list(c.subcategories)]).find(row => row.id === id);
  // 后台回包里的 until_at 是秒数，读数里是时刻字符串：并进来时换成时刻字符串，页面照常写“暂停到 几点”
  const asSetting = cur => ({ ...cur, ...(typeof cur.until_at === 'number' ? { until_at: isoOf(cur.until_at) } : {}) });
  // 回包到了才动开关：存上了照回包里的 current 滑过去；没存上但后台带回了电脑上读到的 current（读回和请求不一致），照它显示；
  // 别的没存上、还没确认的，开关留在原档，之后照新读数显示
  async function saved(id, reply, want) {
    const update = notices.finish(reply.status === 'saved' ? 'ok' : 'fail',
      reply.error === 'cockpit_owner_required' ? '' : reply.status === 'saved' ? '已保存'
        : reply.status === 'retired' ? reply.message || '已撤' : failText(reply));
    const row = rowOf(id);
    if (row && reply.current && typeof reply.current === 'object') row.setting = { ...row.setting, ...asSetting(reply.current) };
    // 主开关在原地滑到新档（圆钮滑、底色跟着变），滑完再整块重画
    const el = page.root.querySelector(`.au-switch[data-toggle="${CSS.escape(id)}"]`), m = row && mode(row);
    if (el && m && el.dataset.mode !== m) {
      el.dataset.mode = m; el.setAttribute('aria-checked', String(m === 'on')); el.removeAttribute('aria-busy');
      el.querySelector('span').textContent = m === 'on' ? '开' : '关';
      await new Promise(r => setTimeout(r, 320));
    }
    draw();
    Live.get('automation', { view: 'summary' }).then(read => {
      if (reply.status === 'unknown' && want && read.data && read.meta.status >= 200 && read.meta.status < 400) {
        P.settingReadback(update, rowOf(id, read.data)?.setting, want, when);
      }
    });
  }
  const dialog = document.getElementById('au-pause'), form = dialog.querySelector('form');
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'], pad = n => String(n).padStart(2, '0');
  const bjNow = () => new Date(Date.now() + 8 * 3600000);
  // 打开时填好下拉：今天起 14 天，00–23 时，每 5 分钟；先选好原来暂停到的那个钟点，没有就选下一个整点
  function fillWhen(untilAt) {
    const until = T.stamp(untilIso(untilAt)), now = bjNow(), from = until > Date.now() ? new Date(until + 8 * 3600000) : new Date(now.getTime() + 3600000);
    if (!(until > Date.now())) from.setUTCMinutes(0, 0, 0);
    const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i)));
    const key = x => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
    if (key(from) > key(days.at(-1))) days.push(from);
    form.elements.day.innerHTML = days.map((x, i) => `<option value="${key(x)}">${x.getUTCMonth() + 1}月${x.getUTCDate()}日 周${WEEK[x.getUTCDay()]}${['（今天）', '（明天）', '（后天）'][i] || ''}</option>`).join('');
    form.elements.hour.innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${pad(h)}">${pad(h)} 点</option>`).join('');
    const minute = from.getUTCMinutes();
    const choices = [...new Set([...Array.from({ length: 12 }, (_, m) => m * 5), minute])].sort((a, b) => a - b);
    form.elements.minute.innerHTML = choices.map(m => `<option value="${pad(m)}">${pad(m)} 分</option>`).join('');
    form.elements.day.value = key(from); form.elements.hour.value = pad(from.getUTCHours()); form.elements.minute.value = pad(minute);
    form.dataset.originalUntil = until > Date.now() ? untilIso(untilAt) : '';
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!pausing || busy) return;
    const id = pausing, result = form.querySelector('[data-result]');
    const selected = `${form.elements.day.value}T${form.elements.hour.value}:${form.elements.minute.value}:00+08:00`;
    const original = form.dataset.originalUntil;
    const until = Math.floor(Date.parse(original) / 60000) === Date.parse(selected) / 60000 ? original : selected;
    if (!(Date.parse(until) > Date.now())) { result.textContent = '要选比现在晚的时间'; return; }
    dialog.close();
    notices.start(id);
    draw();
    const reply = await save(id, { mode: 'paused', until_at: until });
    if (!reply) return;
    failedPause = reply.status === 'saved' || reply.error === 'cockpit_owner_required' ? null : { id, until };
    saved(id, reply, { mode: 'paused', until });
  });

  let page;
  page = T.boot({ resource: 'automation', query: { view: 'summary' }, back: '/live/#automation',
    ask: () => '请看实况自动任务页：后台 AI 现在在干什么、刚跑完什么、哪类坏了或停着、要不要我出面。先用大白话说，别动手。',
    onState(next) {
      state = next;
      if (R.hasRoster(next.data)) {
        const matched = catParam && shownCats(next.data).find(c => c.id === catParam);
        if (matched) { goToCategory(matched.id); return; }
        if (typeParam) { location.replace('/live/automation/work/' + location.search + location.hash); return; }
        if (!board && runIds.length && runIds.join(',') !== runIdsFor(next.data).join(',')) watchRuns();
      }
      schedule();
    } });
  let resultsFrame = 0;
  const scheduleMeasureResults = () => {
    if (resultsFrame) return;
    resultsFrame = requestAnimationFrame(() => { resultsFrame = 0; measureResults(); });
  };
  new ResizeObserver(scheduleMeasureResults).observe(page.root);
  const excerptText = R.watchDates(schedule, { excerpt: true, rollover() { if (relative(filter.date)) watchRuns(true); } });
  P.onWideChange(schedule);   // 页面宽跨过 1920 照新宽度重切字（presentation.js onWideChange）
  document.fonts.ready.then(measureResults);
  const tickerWindow = document.querySelector('#tp-ticker .tp-ticker__window');
  const tickerTrack = tickerWindow.firstElementChild;
  // 钟点、任务名和状态各自整块淡出，正文仍照常滚动。
  const tickerClocks = new IntersectionObserver(entries => {
    for (const { target, boundingClientRect, rootBounds } of entries) {
      target.style.opacity = rootBounds && boundingClientRect.left < rootBounds.left ? '0' : '';
    }
  }, { root: tickerWindow, rootMargin: '0px 0px 0px -12px', threshold: 1 });
  new MutationObserver(() => {
    tickerClocks.disconnect();
    tickerTrack.querySelectorAll('.tp-ticker__item :is(b, strong, em)').forEach(el => tickerClocks.observe(el));
  }).observe(tickerTrack, { childList: true });
  // 等 T.boot 先订上 automation 本身再订各类运行列表：页顶那条“下面是几点的数据”说的是本页主数据（第一个订的那份），
  // 原来各类运行列表先订、成了主数据，断线时页顶写列表的时刻、标题下灰条写总览的时刻，一页两个时间（M960）
  queueMicrotask(() => {
    watchRuns();
    // 总表里“AI 约好的事”那一行的在等几件、下一件几点从账本数
    Live.watch('ledger', {}, { phase(st) { ledger = st; schedule(); } });
  });
  page.root.addEventListener('click', async e => {
    const expand = e.target.closest('[data-last-result]');
    if (expand) {
      const id = expand.dataset.lastResult, open = !expandedResults.has(id);
      if (open) expandedResults.add(id); else expandedResults.delete(id);
      expand.setAttribute('aria-expanded', String(open));
      expand.innerHTML = open ? '收起' : '展开&nbsp;›';
      measureResults();   // 预览和全文哪个露出来、窄窗下面那一行显不显示，都由 board.css 照按钮的 aria-expanded 和页面宽定
      return;
    }
    const login = e.target.closest('[data-copy-login]');
    if (login) { copyCommand(login); return; }
    const toggle = e.target.closest('[data-toggle]'), pause = e.target.closest('[data-pause]');
    const pick = e.target.closest('[data-view]'), clear = e.target.closest('[data-clear]'), day = e.target.closest('[data-day]');
    // 四个按钮：换下面那块，按钮停在原处
    if (pick) { T.keep(page.root, '.au-views', () => setFilter({ view: pick.dataset.view === 'all' ? null : pick.dataset.view })); return; }
    if (clear) { setFilter({ [clear.dataset.clear]: null }); return; }
    if (day) { setFilter({ view: 'done', date: day.dataset.day }); T.reveal('done'); return; }
    if (e.target.closest('[data-more-done]')) { T.keep(page.root, '[data-more-done]', () => { doneShown += STEP; draw(); }); return; }
    const older = e.target.closest('[data-older]');
    if (older) {
      if (olderOpen) U.anchorFold(older, () => { olderOpen = false; draw(); }, () => page.root.querySelector('[data-older]'));
      else T.keep(page.root, '[data-older]', () => { olderOpen = true; draw(); });
      return;
    }
    // 整行都能点：点在开关、暂停、链接以外的地方，等于点了这一行，到这一类的页
    const row = !e.target.closest('a, button, input, select') && e.target.closest('tr[data-row]');
    if (row) { location.href = catPath(row.dataset.row); return; }
    if (toggle) {
      const id = toggle.dataset.toggle, next = toggle.dataset.mode === 'on' ? 'off' : 'on';
      if (busy) return;
      // 后台回之前开关留在原档，浮窗先写“正在保存…”；回包到了才照它滑过去或写原因（saved）。主开关、“怎么干”里的小类开关一个样
      notices.start(id);
      T.keep(page.root, `[data-toggle="${CSS.escape(id)}"]`, draw);
      saved(id, await save(id, { mode: next }) || { status: 'unknown' }, { mode: next });
      return;
    }
    if (pause) {
      if (busy) return;
      notices.clear();
      busy = true;
      const access = await Live.automationSetting({ operation: 'access' });
      busy = false;
      // 只是先问一声能不能操作，还没保存什么：电脑没回话就照实说，不写“还没确认存上”
      if (access.status === 'unknown') { notices.finish('fail', '电脑没回话，再点一次'); return; }
      if (access.status !== 'pass') { saved(pause.dataset.pause, access); return; }
      pausing = pause.dataset.pause;
      fillWhen(failedPause?.id === pausing ? failedPause.until : rowOf(pausing)?.setting?.until_at);
      form.querySelector('[data-result]').textContent = '';
      dialog.showModal();
    }
  });
})();
