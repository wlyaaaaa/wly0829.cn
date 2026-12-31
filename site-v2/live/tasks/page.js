// 计划任务按 Windows 登记用途分组；旧维护链接继续显示当天维护记录。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, $ = id => document.getElementById(id), { esc, sp } = U;
  const p = new URLSearchParams(location.search), maintenance = p.get('scope') === 'ai-today', scope = maintenance ? 'ai-today' : 'scheduled';
  const fixture = p.has('fixture'), pageName = maintenance ? '今天 AI 后台自动维护' : '计划任务';
  let project = p.get('project');
  const route = href => { const u = new URL(href, location.href); if (fixture) u.searchParams.set('fixture', p.get('fixture')); return u.pathname + u.search + u.hash; };
  if (maintenance) {
    document.title = `${pageName} · 实况`; document.querySelector('h1').innerHTML = esc(pageName).replace('后台', '后台<wbr>'); document.body.classList.add('tasks--ai-today');
    $('task-intro').textContent = '按北京时间统计当天已观察到的维护运行。';
    $('other-tasks').insertAdjacentHTML('beforebegin', '<a class="more" href="/live/tasks/">计划任务 ›</a>');
  }
  const scheduledPacket = d => d && Object.hasOwn(d, 'readable_total') && Object.hasOwn(d, 'unreadable_total');
  const maintenanceRounds = d => Object.hasOwn(d || {}, 'maintenance_rounds') ? d.maintenance_rounds : d?.total;
  const linkedProject = id => typeof id === 'string' && id && id !== 'project-b9c775111c7c33539ba1941c'; // 电脑上别的软件是任务分类。
  const hero = $('hero'), sections = new Map(), stamp = at => at ? `${U.date(at)} ${U.time(at)}` : U.collectionText();
  let viewer = 'public', page = null, rows = [], watch = null, cursor = null, query = p.get('q') || '', headline = '', now = null, coverageNote = '';
  let board = null, dataAt = null, batchAt = null, pick = p.get('group') || '', projectList = [], projectsRequested = false, projectKey = '', generation = 0;
  let projectListKind, timer, restore, loadId = 0;
  let runningReading = null, maintenanceRowsAt = null, statPick = maintenance ? '' : p.get('stat') || '';
  let projectPages = 1, requestNext = false, nextReadAt = null;
  const taskLiveWords = new WeakMap();
  const { keepRowWords: keepTaskWords, keepWords, reading, readingNote: retainedNote } = window.AutomationPresentation;
  const readings = new Map();
  function taskWords() {
    for (const el of document.querySelectorAll('[data-task-state]')) {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), off = U.offline?.();
      for (let node; (node = walk.nextNode());) {
        const previous = taskLiveWords.get(node), live = previous?.shown === node.textContent ? previous.live : node.textContent;
        const shown = off ? live.replace(/正在跑|本轮|这一轮|下次|已跑|刚开始|还在跑/g, word => ({ '正在跑': '断开前在跑', '本轮': '断开前这一轮', '这一轮': '断开前这一轮', '下次': '原定下次', '已跑': '断开前已跑', '刚开始': '断开前刚开始', '还在跑': '断开前还在跑' })[word]) : live;
        taskLiveWords.set(node, { live, shown }); if (node.textContent !== shown) node.textContent = shown;
      }
    }
  }
  const bjDay = at => {
    const ms = typeof at === 'number' ? at : Date.parse(at);
    return Number.isFinite(ms) ? new Date(ms + 8 * 3600000).toISOString().slice(0, 10) : '';
  };
  const nextAt = at => {
    const day = bjDay(at), today = bjDay(window.Live?.clock?.() ?? Date.now());
    const date = day && today && day === today ? '今天' : day && today && day.slice(0, 4) !== today.slice(0, 4) ? day : U.date(at);
    return `${date.replace(/-/g, '\u2011')} ${U.time(at)}`;
  };
  const MODE = { event: '有事才跑', on_demand: '叫了才跑', resident: '一直开着', service_loop: '一直开着' };
  const empty = (text, words = html => html) => text ? [{ key: 'empty', cls: 'row row--flat row--empty lb-row--empty', html: `<span></span><p class="row__sub">${words(window.LiveWait.againMarksHtml(U.fieldHtml(U.offline?.() && (/还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|正在读|正在准备/.test(sp(text)) || sp(text).includes(U.waitWord)) ? '这块没存下来，连上后补上。' : text, { name: '自动任务', place: 'body', kind: viewer })))}</p>` }] : [];
  const confirmedFailure = t => t.confirmed_failure === true && t.level === 'yellow' && t.last?.result === 'failed';
  const scheduledAttention = t => Object.hasOwn(t, 'scheduled_attention') ? t.scheduled_attention
    : t.handling?.state !== 'retry' && (['red', 'yellow'].includes(t.level) || t.scheduled_issue === true)
      ? (['failed', 'late'].includes(t.state) || t.last?.result === 'failed' ? 'failed' : 'warn') : null;
  const attention = t => maintenance ? ['red', 'amber'].includes(U.status(t).tone) : !!scheduledAttention(t);
  // 没有下次时间的任务：按 Windows 登记的触发方式写“登录时”“开机时”这类，不写“没读到”
  function triggerWhen(t, next) {
    if (!Array.isArray(t.trigger_types)) return '';
    const kinds = t.trigger_types.filter(k => typeof k === 'string' && k && k !== '按计划');
    if (!t.trigger_types.length) return '叫了才跑';
    if (!kinds.length) return (t.scheduler_readable ?? t.source_readable) === true && next === null ? '没排下一次运行' : '';
    return kinds.length > 2 ? `${kinds.slice(0, 2).join('、')}等` : kinds.join('、');
  }
  // 上次结果没读到时，用后台给的原因写短一点
  function unknownWhy(t) {
    const s = typeof t.status_text === 'string' ? t.status_text : '';
    return /被终止/.test(s) ? '被终止' : /结果(?:的含义)?未确认/.test(s) ? '结果未确认' : '';
  }
  // 要留意的任务：写后台给的原因；后台只标了要留意、没给具体原因的，照实说
  function warnWhy(t) {
    const pick = v => typeof v === 'string' ? v.trim() : typeof v?.text === 'string' ? v.text.trim() : '';
    if (t.last?.result === 'warn' && t.last.reason_code === 'time_limit' && pick(t.last.reason)) return pick(t.last.reason);
    if (t.last?.result === 'warn' && t.last.reason_code === 'phone_not_connected') return '未连上手机，等待下次收取';
    const said = [typeof t.problem_reason === 'string' && t.problem_reason.trim(), pick(t.problem?.reason), t.last?.result === 'warn' && pick(t.last.output), pick(t.output), pick(t.status_note), pick(t.why)].find(v => v && !/^(?:任务有当前问题|运行有异常|有 \d+ 件事要留意)$/.test(v));
    return said || '后台只标了要留意，没给具体原因，点进去看最近几次';
  }
  // 列表那一行的原因只放第一句；后台把好几项状态用“；”拼成一长串时整段留在详情页，悬停也看得到（M1633）
  function cut(v) {
    if (typeof v !== 'string') return v;
    const first = v.match(/^(.+?)[；;。](?=\s*\S)/su)?.[1] ?? v;
    if (!first.endsWith('正常') || first === v) return first;
    // 守护回执把多项检查拼在一起，前几项正常不代表后面的也正常。
    const checks = v.split(/[；;。]/u).map(s => s.trim());
    const issue = checks.find(s => /异常|出错|未能|失败/u.test(s))
      || checks.find(s => /待确认|待完成|尚未验证/u.test(s));
    return issue === '登录前TUN联网尚未验证' ? '登录 Windows 前能否联网还没确认' : issue || v;
  }
  const firstSentence = v => typeof v?.text === 'string' && cut(v.text) !== v.text ? { ...v, text: cut(v.text) } : cut(v);
  const notRunningReason = t => ({ disabled: '停用', on_demand: '按需', never: '从没跑过' })[t.not_running_reason];
  // 看板：列名和列宽；每组的徽章、插画；不认识的组用通用齿轮和现成插画，按 id 固定分色
  const COLUMNS = [
    { label: '任务名', width: maintenance ? 'minmax(72px, 1fr)' : 'minmax(0, 1fr)' },
    ...(maintenance ? [{ label: '说明', width: 'minmax(26px, 1fr)' }] : []),
    { label: '上次运行', width: 'minmax(77px, .42fr)' }, { label: '<span data-task-state>下次</span>运行', width: maintenance ? 'minmax(84px, .42fr)' : 'minmax(86px, .46fr)' },
  ];
  const LOOK = {
    'ai-today': { name: '今天 AI 后台自动维护', icon: 'sparkle', tint: 'gold', art: 'ai' },
    online: { name: '云端和 GitHub', icon: 'loop', tint: 'green', art: 'online' },
    // “AI 工作”“电脑维护”两张卡头用强调绿（本人 11-24：“变成绿色强调色”，M778）
    ai: { name: 'AI 工作', icon: 'sparkle', tint: 'green', art: 'ai' }, upkeep: { name: '电脑维护', icon: 'wrench', tint: 'green', art: 'upkeep' }, hardware: { name: '硬件和灯效', icon: 'chip', tint: 'lilac', art: 'hardware' },
    backup: { name: '备份', icon: 'stack', tint: 'blue', art: 'backup' }, daily: { name: '听写和日常记录', icon: 'mic', tint: 'peach', art: 'daily' }, remote: { name: '远程和网络', icon: 'wifi', tint: 'cyan', art: 'remote' },
    vendor: { name: '第三方软件自带', icon: 'box', tint: 'pink', art: 'vendor' }, 'ai-schedule': { name: 'AI 定时任务', icon: 'chat', tint: 'lilac', art: 'ai-schedule' }, disabled: { name: '已停用', icon: 'moon', tint: 'blue', art: 'idle', last: true },
  };
  const look = id => {
    if (Object.hasOwn(LOOK, id)) return LOOK[id];
    const colors = ['green', 'gold', 'aqua', 'lilac', 'blue', 'peach', 'cyan', 'pink'];
    let hash = 0x811c9dc5;
    for (const ch of String(id)) hash = Math.imul(hash ^ ch.codePointAt(0), 0x01000193);
    return { icon: 'gear', tint: colors[(hash >>> 0) % colors.length], art: 'generic' };
  };
  const bar = U.topbar({ ask: () => `请看实况${pageName}：${headline || U.collectionText()}。请说明现在的情况。` });
  L.add(hero); document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => a.href = route(a.getAttribute('href')));
  const changesBox = $('changes').closest('.l2-col');
  let changesTouched = false, changesAuto = false;   // 本人点过“变化”就不再替他展开、收起
  // 右栏是固定高度、栏内滚动的：点开“变化”时把栏滚到展开内容的开头，点了马上看得到
  $('changes-box').addEventListener('toggle', e => {
    // 缺排程时页面自己展开、收起的（drawUpcoming），不跟着滚，顶上“没读到”那句留在原处
    if (e.target.dataset.auto) { delete e.target.dataset.auto; return; }
    changesTouched = true; e.target.removeAttribute('data-filled');
    if (!e.target.open) return;
    const side = $('task-side'), head = $('changes-title');
    // 展开的内容是一点点长出来的，跟着长几帧，直到“变化”标题停在栏顶
    const start = performance.now(), follow = () => {
      if (!e.target.open) return;
      const { top, bottom } = side.getBoundingClientRect();
      side.scrollTop += head.getBoundingClientRect().top - top - 8;
      if (performance.now() - start < 700) return void requestAnimationFrame(follow);
      const cut = [...$('changes').children].map(row => row.getBoundingClientRect()).find(row => row.top < bottom && row.bottom > bottom);
      if (cut) side.scrollTop += side.scrollTop >= bottom - cut.top ? cut.top - bottom : cut.bottom - bottom;
    };
    requestAnimationFrame(follow);
  });
  const changesTitle = $('changes-title') || changesBox.querySelector('.part');
  document.querySelectorAll('#groups > .part, #changes + .part').forEach(el => el.setAttribute('data-keep', ''));
  changesBox.querySelectorAll(':scope > .part').forEach(el => el.setAttribute('data-keep', ''));
  const loadingCard = U.ghost.card(1);
  const heroRead = U.reading(hero.querySelector('.card__body'), { ghost: loadingCard, name: pageName });
  const groupsRead = U.reading($('groups'), { ghost: (maintenance ? '' : '<p class="part">按用途</p>') + U.ghost.rows(4), retry: true }),
    changesRead = U.reading(changesBox, { ghost: '<p class="part">任务变化</p>' + U.ghost.rows(3), retry: true });
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  // 后台按当天成功、出错的次数分了档（days7[].outcome.state，M779）：全成功绿、有出错但大部分成功黄、部分成功橙、全出错红；
  // 旧包的 failed 只表示当天有一轮出错，没有足够记录时用黄格提醒。
  const TIER = { success: 'ok', mostly_successful: 'mostly', partial_success: 'partial', failed: 'failed', warn: 'warn', none: 'none' };
  const dayTier = day => TIER[day?.outcome?.state] || (day?.state === 'failed' ? 'observed-failed'
    : day?.state === 'ok' && day.partial ? 'observed-ok' : day?.state);
  const observedFailure = '有出错记录，全天结果未确认';
  const showDay = day => day.runs > 0 || ['mostly', 'partial', 'failed', 'observed-failed'].includes(dayTier(day));
  const dayReason = window.LiveBoard.taskDayReason, dayMissing = '那天没有结果记录';
  const tierCounts = o => Number.isInteger(o?.ok) && Number.isInteger(o?.failed) && o.ok + o.failed > 0 && o.state !== 'none'
    ? `（${o.exact ? '' : '已读到'}成功 ${o.ok} 次、出错 ${o.failed} 次）` : '';
  function week(d) {
    if (U.offline?.() && !Array.isArray(d.days7)) return '';
    const labels = { ok: '跑成了', 'observed-ok': '至少一轮成功', mostly: '有出错，大部分成功', partial: '有出错，部分成功', failed: '全部出错', 'observed-failed': observedFailure, warn: '部分完成', skipped: '跳过' }, days = d.days7;
    const marks = [...days].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
      const counts = window.LiveBoard.taskDayRuns(day);
      const state = dayTier(day) ?? 'unknown';
      const oldLabel = labels[state] || (day.started ? '跑过，结果未确认' : dayReason(day) || (state === 'none' && day.coverage_complete === true ? '这天没跑' : dayMissing));
      const label = `${U.date(day.date)} ${counts || oldLabel + (['mostly', 'partial'].includes(state) ? tierCounts(day.outcome) : '')}`;
      const tip = label.split(/(?<=[，、])/).map(part => `<span class="task-phrase">${U.nowrap(part)}</span>`).join('');
      return !counts && state === 'unknown' ? `<span class="rec-none" data-state="unknown" aria-label="${esc(label)}" title="${esc(label)}">—</span>` : `<button class="task-day" type="button" data-state="${esc(state)}" aria-label="${esc(label)}"><span class="task-day-tip">${tip}</span></button>`;
    });
    return `<div class="task-week"><div class="task-days" role="group" aria-label="近 7 天${d.days7_from ? `，记录从 ${U.date(d.days7_from)} ${U.time(d.days7_from)} 起` : ''}" data-from="${esc(d.days7_from || '')}">${marks.join('')}</div></div>`;
  }
  function taskName(t) {
    if (viewer === 'public' && (t.visibility === 'owner' || t.public === 'owner' || t.hidden || t.hidden_block || t.content_locked)) return { visibility: 'owner' };
    if (Object.hasOwn(t, 'display_name')) return t.display_name;
    const raw = t.name;
    if (typeof raw !== 'string' || /(?:仅本人可见|可信设备可见|正在换说法)$/.test(raw.trim())) return raw;
    if (raw === 'PlatformExperiencesHelper_DeleteShortcut') return '系统快捷方式清理';
    if (!/[\u3400-\u9fff]/.test(raw) && (/[\\_]|^[a-z]{2,}(?:[A-Z][a-z]+){2,}$/.test(raw) || /^[\da-f]{8}-[\da-f-]{27}$/i.test(raw))) {
      return typeof t.project_name === 'string' && t.project_name.trim() || '用途未登记的任务';
    }
    return raw;
  }
  const changeName = c => {
    const name = taskName(c), raw = typeof c.name === 'string' ? c.name.replace(/\s+[\da-f]{8}$/i, '') : '';
    if (name === '用途未登记的任务' && raw) return `用途未登记的任务（${raw}）`;
    return typeof name === 'string' && !/[\u3400-\u9fff]/.test(name) ? name.replace(/\s+[\da-f]{8}$/i, '') : name;
  };
  const stateDot = (value, label = '') => `<i class="task-state-dot" data-state="${value}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}></i>`;
  const missingTree = (reason = '', failed = false) => U.offline?.() ? '—' : U.waitMissing(nextReadAt, reason, failed);
  const taskTimeText = word => window.LiveWait.hasAgainMark(word) ? `<span class="task-missing">${esc(word)}</span>` : esc(word);
  const scheduledTimeText = word => window.LiveWait.hasAgainMark(word) ? taskTimeText(word)
    : esc(word).replace(/每\s*\d+\s*(?:分钟|小时|秒|天)|(?:\d+(?:\.\d+)?)\s*(?:分钟|小时|秒|天)|一次|每天|每小时|开机时|登录时|一直开着|有事才跑|叫了才跑|正在运行|已停用/g, '<span class="task-unit">$&</span>');
  const shortStatus = { ok: '成功', failed: '出错', warn: '要留意', running: '正在跑', skipped: '跳过', disabled: '停用', never: '没跑过', unknown: '—' };
  const ended = last => Number.isFinite(Date.parse(last?.end));
  const retainedResult = t => Number.isFinite(Date.parse(t.last_read_at)) && (ended(t.last) || ['ok', 'failed', 'warn'].includes(t.last?.result));
  function taskState(t) {
    if (t.enabled === false || t.state === 'disabled' || t.not_running_reason === 'disabled') return 'disabled';
    if (t.source_readable === false) return 'unknown';
    if (t.not_running_reason === 'never') return 'never';
    if (t.state === 'failed') return 'failed';
    if (t.state === 'warn') return 'warn';
    if (t.state === 'success' && t.last?.result === 'skipped') return 'skipped';
    return { running: 'running', success: 'ok', skipped: 'skipped', never: 'never' }[t.state]
      || (['ok', 'failed', 'skipped'].includes(t.last?.result) ? t.last.result : 'unknown');
  }
  // 页头数字格点了只看对应的任务，再点同一格回到全部（M350）。判法照后台算这几个数的口径，格里的数和筛出的行数对得上：
  // 没写用途＝分在“用途未登记”；新增、状态变化按 changes7 的 kind；要处理跟行灯共用后台判断。
  const changeIds = kinds => new Set((Array.isArray(page?.changes7) ? page.changes7 : []).filter(c => kinds.includes(c?.kind)).map(c => c.id));
  // 运行数取 Windows 盘查时的状态，行里的上次结果可能稍晚才写入。
  const runningAtSample = t => t.missing_from_windows !== true && t.enabled !== false && t.not_running_reason !== 'disabled'
    && t.source_readable !== false && !['disabled', 'failed'].includes(t.state)
    && (t.windows_activity === 'running' || t.state === 'running');
  const STAT = {
    unregistered: { what: '没写用途', test: t => t.group === 'unregistered' }, readable: { what: '读到了 Windows 设置', test: t => (t.scheduler_readable ?? t.source_readable) === true },
    running: { what: '已确认在跑', test: runningAtSample }, added: { what: '新增', kinds: ['added'] }, changed: { what: '状态变化', kinds: ['disabled', 'enabled'] },
    attention: { what: '要处理', test: attention },
  };
  const statKeep = () => { const s = page && STAT[statPick]; if (!s?.kinds) return s?.test || null; const ids = changeIds(s.kinds); return t => ids.has(t.id); };
  function taskTitle(title, href, words = true) {
    const tag = U.visitorPrivateText(title, viewer, '任务名称');
    return tag ? `<span class="task-private-title">${tag} <a class="row__title" href="${esc(href)}" aria-label="看任务详情">›</a></span>`
      : `<a class="row__title" href="${esc(href)}">${words ? keepTaskWords(title) : title}</a>`;
  }
  function nextFallback(t) {
    if (U.isStale(t)) return '排程读数已过期';
    if ((t.scheduler_readable ?? t.source_readable) === false || t.read_error) return missingTree('这次没能读取排程', true);
    return '排程未提供触发方式或下次时间';
  }
  function task(t, coverage, retainedAt) {
    const detail = route(`/live/task/?id=${encodeURIComponent(t.id)}`), last = t.last, lastAt = last?.start || last?.end;
    const resultKey = last?.result || t.result || ({ failed: 'failed', running: 'running' })[t.state] || '';
    const result = { ok: '跑成', failed: '没跑成', running: '正在跑', unknown: '结果不明' }[last?.result || t.result] || { failed: '没跑成', warn: '要留意', late: '晚了', running: '正在跑' }[t.state] || (U.offline?.() ? '' : U.collectionText());
    const hidden = viewer === 'public' && (t.visibility === 'owner' || t.public === 'owner' || t.hidden);
    const text = typeof t.text === 'string' ? t.text.replace(/^(?:\d{2}:\d{2}\s*)?(?:没跑成|跑成)\s*[·，:：]\s*/, '') : t.text;
    const privateField = v => v && typeof v === 'object' && (v.hidden || v.visibility === 'owner' || v.public === 'owner') && v.text == null && v.value == null;
    // 说明只露一句：取第一句，全文放在悬停提示里，点进详情看
    const sentence = typeof text === 'string' ? (text.match(/^[\s\S]*?[。！!？?\n](?=\s*\S)/)?.[0].trim() || text) : text;
    const description = [text && !privateField(t.text) && U.fieldHtml(sentence, { name: '说明', place: 'body', kind: viewer }), (privateField(t.project_name) || privateField(t.text)) && U.fieldHtml({ ...(privateField(t.text) ? t.text : t.project_name), hidden_what: '说明' }, { name: '说明', place: 'body', kind: viewer })].filter(Boolean);
    const projectName = !hidden && t.project_name && !privateField(t.project_name) ? U.fieldHtml(t.project_name, { name: '项目', place: 'body', kind: viewer }) : '';
    const projectCell = projectName && linkedProject(t.project) ? `<a class="lb-link" href="${esc(route(`/live/project/?id=${encodeURIComponent(t.project)}`))}">${projectName}</a>` : projectName;
    const reason = notRunningReason(t) || (t.state === 'disabled' ? '停用' : '');
    const plan = t.schedule ? U.fieldHtml(t.schedule, { name: '运行周期', place: 'body', kind: viewer }) : '';
    // 新包只要有运行就列七天，旧包沿用原来的出错条件。
    const showWeek = Array.isArray(t.days7) && t.days7.some(showDay);
    const field = (value, name) => U.fieldHtml(value, { name, kind: viewer });
    const outcome = field(Object.hasOwn(t, 'status_text') ? t.status_text : result, '运行结果');
    const lastCell = [lastAt && `<span aria-label="上次${last.start ? '运行' : '结束'} ${esc(stamp(lastAt))}">${stamp(lastAt)}</span>`, (outcome || showWeek) && `<span class="lb-run"><span data-task-state data-result="${esc(resultKey)}">${outcome}</span>${showWeek ? week(t) : ''}</span>`];
    const next = taskNext(t), nextField = Object.hasOwn(t, 'next_at') ? t.next_at : t.next;
    const name = taskName(t), title = U.fieldHtml(name || '自动任务', { name: '自动任务', place: 'title', kind: viewer });
    if (!maintenance) {
      const state = taskState(t), lastState = state === 'skipped' ? state : lastAt ? last?.result || 'unknown' : ['never', 'running'].includes(state) ? state
        // 一直开着的 Windows 不给开始时刻，在跑就写在跑；停用又没有上次的，Windows 记的是从没跑过
        : t.source_readable === false ? '' : last?.result === 'running' ? 'running' : state === 'disabled' ? 'never' : '';
      const issue = scheduledAttention(t), failed = issue === 'failed', shownAt = failed ? last?.end || lastAt : lastAt;
      // 漏跑没有运行时刻。这里的时间属于上次实跑，漏跑日期仍看七日格。
      const missed = failed && t.state === 'late';
      const lastLabel = missed ? ({ ok: '上次成功', failed: '上次出错', skipped: '上次跳过' }[lastState] || '上次运行') + ' ' : '';
      const retry = !issue && (Object.hasOwn(t, 'scheduled_retry_at') ? t.scheduled_retry_at
        : t.handling?.state === 'retry' && t.handling.next_at);
      const retryNote = retry && !U.offline?.() && Date.parse(retry) > Date.parse(now)
        ? `<p class="lb-cell lb-sub task-retry" style="grid-area:2 / 2 / auto / -2"><span class="live-unit">${esc(U.cutoffStamp(retry))} 会自己再跑一次，</span><wbr><span class="live-unit">先不算要处理</span></p>` : '';
      const issueDot = failed ? confirmedFailure(t) ? 'warn' : 'failed' : issue ? 'warn' : '';
      const oldAt = Number.isFinite(Date.parse(t.last_read_at)) ? stamp(t.last_read_at) : '';
      const oldNext = oldAt && Number.isFinite(Date.parse(t.last_read_next_at)) ? `原定 ${nextAt(t.last_read_next_at)}（${oldAt} 的数）` : '';
      // 常驻的任务出错停下时，右栏写“原定一直开着”，跟左边这次的状态分开（M1633）
      const timedOnly = t.mode === 'resident' && t.trigger_types?.length === 1 && t.trigger_types[0] === '按计划' && typeof t.schedule === 'string' && t.schedule.trim();
      const mode = timedOnly || (MODE[t.mode] === '一直开着' && (failed || lastState === 'failed') && state !== 'running' ? `原定${MODE[t.mode]}` : MODE[t.mode]);
      const scheduled = state === 'disabled' ? '已停用' : next ? nextAt(next) : oldNext
        || (state === 'running' ? '正在运行' : mode || (t.not_running_reason === 'on_demand' ? '按需' : triggerWhen(t, nextField) || nextFallback(t)));
      const triggerTitle = !next && Array.isArray(t.trigger_types) && t.trigger_types.length ? ` title="${esc(`触发方式：${t.trigger_types.join('、')}`)}"` : '';
      // 这轮未更新时，仍显示后端保留的上次结果及读数时刻。
      const unread = t.source_readable === false || (lastState === 'unknown' && t.lamp_q === 'unknown' && t.status_text === '暂未读到当前状态');
      const shown = !issue && unread && !retainedResult(t) ? 'unread' : issue === 'warn' ? 'warn' : lastState;
      // 上次那一轮只做完一部分（last.result=warn，M381）写“部分完成”，黄点照旧
      // 手机没连上的那一轮不叫“部分完成”（PCConfig dashboard-api-contract 920）
      const phoneWait = lastState === 'warn' && last?.reason_code === 'phone_not_connected';
      const lastWord = shown === 'unread' ? missingTree('上次运行结果这次没读到', true) : shown === 'warn' ? lastState === 'warn' ? phoneWait ? '未连上手机，等待下次收取' : '部分完成' : shortStatus.warn
        : shown === 'failed' && !failed ? '上次没跑成'
        : last?.result === 'unknown' && t.status_text === '没记下成没成' ? t.status_text
        : lastState === 'unknown' ? ended(last) ? '已结束，结果未确认' : state === 'disabled' ? '停用前最后一次结果没记录' : unknownWhy(t) || missingTree() : shortStatus[lastState] || missingTree();
      const monitor = last?.result === 'unknown' && last.reason_code === 'cockpit_monitor_receipt';
      const receipt = monitor && !hidden && shown !== 'unread' && typeof last.reason === 'string'
        && !(viewer === 'public' && (t.hidden_block || t.content_locked || last.visibility === 'owner' || last.public === 'owner' || last.hidden))
        && Date.parse(last.end) <= Date.parse(now) && (last.start == null || Date.parse(last.start) <= Date.parse(last.end))
        && last.reason.trim();
      const lastTitle = shown === 'skipped' && typeof last?.reason === 'string' ? ` title="${esc(last.reason)}"` : shown === 'warn' && !monitor ? ` title="${esc(warnWhy(t))}"` : '';
      const showWhy = monitor ? !!receipt : !!issue && !hidden;
      const whyFull = showWhy ? receipt || (failed ? t.problem_reason ?? last?.reason ?? t.why : warnWhy(t)) : undefined, whyLine = firstSentence(whyFull);
      const whySource = receipt || whyFull != null && whyFull === last?.reason ? last : t;
      const whyKey = whySource === last ? 'reason' : whyFull === t.problem_reason ? 'problem_reason' : 'why';
      const why = showWhy ? `<p class="lb-sub task-why"${whyLine !== whyFull ? ` title="${esc(U.fieldText(whyFull, viewer))}"` : ''}>${U.labeledHtml(whySource, whyKey, '这次运行的原因', viewer, field(whyLine, '原因'))}</p>` : '';
      const registeredPurpose = t.purpose ?? sentence;
      const purposeText = typeof registeredPurpose === 'string' ? registeredPurpose.split(/[。；，]/u, 1)[0].trim() : registeredPurpose;
      const purpose = !hidden && purposeText && (typeof purposeText !== 'string' || !/^(?:在跑|正在跑|到点没跑|已停用|停用|所需状态未读到)$/u.test(purposeText))
        ? field(purposeText, '用途') : description[1] || projectName;
      const fullPurpose = !hidden ? U.fieldText(registeredPurpose ?? t.project_name, viewer) : '';
      // 备份任务：后台给了最近一次核验过的备份（如“最近已核验备份 11-23 01:40，大部分成功，有文件跳过”）就单列一行，上次运行那格照旧（M607）
      const verified = t.last_verified_backup?.text != null ? `<p class="lb-sub task-verified">${U.labeledHtml(t.last_verified_backup, ['$', 'text'], '最近一次备份核验结果', viewer, field(t.last_verified_backup.text, '最近已核验备份'))}</p>` : '';
      // 后台标了这一项 AI 已接手在修（ai_fixing，灯是蓝的）：行灯换成蓝的，名字下写“AI 在修”，和页头“AI 在修 N 件”、工作详情一个说法；上次运行那格照旧写上次的结果（M159）
      const fixing = t.ai_fixing === true || t.level === 'blue';
      const fixAt = fixing && taskNext({ next_at: t.ai_next_at });
      const fixNote = fixing ? `<p class="lb-sub task-fixing">AI 在修${fixAt ? ` · ${esc(nextAt(fixAt))} 接着修` : ''}</p>` : '';
      // 两版同一套按钮（本人禁令 11-24 14:16）：访客也摆“问情况”，点了由共用拦截弹可信设备说明框
      const actions = U.actions(t, t.actions || [{ kind: 'copy', label: '问情况', intent: 'ask' }]);
      const outcomeDot = stateDot(issueDot || (['failed', 'warn', 'unread'].includes(shown) ? 'unknown' : shown));
      const lamp = issueDot || (fixing ? 'fixing' : ['failed', 'warn'].includes(state) ? 'unknown' : state);
      const sampled = runningAtSample(t);
      const sampledSuccess = !issue && shown !== 'unread' && sampled && state === 'ok' && lastState === 'ok';
      const successWord = Date.parse(last?.end) >= Date.parse(runningReading?.at)
        ? '盘查时在跑，后来已成功' : '盘查时在跑，上次成功';
      const outcomeWord = missed ? '到点没跑' : failed ? shortStatus.failed : shown === 'warn' && !issue ? phoneWait ? '上次没连上手机，等下次收取' : '上次部分完成' : sampledSuccess ? successWord : lastWord;
      const running = sampled && !sampledSuccess && (failed || lastState !== 'running')
        ? `<span data-task-state>${stateDot('running')}盘查时在跑</span>` : '';
      return { key: t.id, cls: `row row--flat lb-row task-compact${issue ? ' is-attention' : ''}${fixing ? ' is-fixing' : ''}`, html:
        `<span class="lb-row__lamp">${stateDot(lamp, issue ? outcomeWord : fixing ? 'AI 在修' : shortStatus[lamp])}</span><div class="lb-cell lb-cell--name"><p>${U.labeledHtml(t, ['$', 'display_name', 'name'], '这项计划任务的名称', viewer, taskTitle(title, detail))}</p>${purpose ? `<p class="lb-sub task-purpose" title="${esc(fullPurpose)}">${U.labeledHtml(t, t.purpose != null ? 'purpose' : sentence ? 'text' : 'project_name', '这项计划任务的用途', viewer, keepTaskWords(purpose))}</p>` : ''}${verified}${fixNote}${keepTaskWords(why)}</div>${retryNote}
        <div class="lb-cell lb-cell--time task-last">${shownAt ? `<time>${lastLabel}${stamp(shownAt)}</time>` : ''}${lastState || issue ? `<span data-task-state${lastTitle}>${outcomeDot}${taskTimeText(outcomeWord)}</span>` : taskTimeText(missingTree(shown === 'unread' ? '上次运行结果这次没读到' : '', shown === 'unread'))}${oldAt && shown !== 'unread' && lastState ? `<small>（${esc(oldAt)} 的数）</small>` : ''}${running}${showWeek ? week(t) : ''}</div>
        <div class="lb-cell lb-cell--time"><span data-task-state${triggerTitle}>${scheduledTimeText(scheduled)}</span></div><div class="row__acts">${actions}</div>` };
    }
    const nameBody = U.fieldHtml(name, { name: '自动任务', kind: viewer, marker: true });
    const nameNote = U.visitorPrivateText(title, viewer) ? '' : (/live-mark|trust-note/.test(nameBody) ? nameBody.slice(nameBody.startsWith(`${title} `) ? title.length + 1 : 0) : '') || U.visitorLabel(t, ['$', 'name', 'display_name'], '这个任务的名字', viewer);
    const status = U.status(t, { small: true });
    const unreliable = Array.isArray(coverage) && coverage.some(c => c?.id === t.id && c.reliable === false);
    const note = (!description.length || ['red', 'amber', 'blue'].includes(status.tone)) && status.note !== outcome && !/^(?:数据截止|这次没读到|没有记录)/.test(status.note) && status.note;
    const extra = [nameNote && `<span class="row__meta">${nameNote}</span>`, maintenance && Number.isInteger(t.rounds) && `已观察到 ${t.rounds} 次`, note, unreliable && '这段运行记录不可靠', t.ledger_id && `<a class="lb-link" href="${esc(route(`/live/issue/?id=${encodeURIComponent(t.ledger_id)}`))}">关联账本 ›</a>`].filter(Boolean).join(' · ');
    const rawName = t.name && !hidden && t.name !== name && (viewer === 'owner' || typeof name === 'string' && name.trim() && !/(?:仅本人可见|可信设备可见|正在换说法)$/.test(name.trim()));
    const facts = [rawName && `原名称：${field(t.name, '原名称')}`, plan && `原调度：${plan}`, t.at && `明细采集：${stamp(t.at)}`, t.duration && taskDuration(t.duration)].filter(Boolean);
    const future = next && Date.parse(next) > (Date.parse(now) || Date.now());
    const state = taskState(t);
    const nextText = state === 'disabled' ? '已停用' : future ? esc(nextAt(next)) : !next && nextField ? field(nextField, '下次运行')
      : state === 'running' ? '正在运行' : MODE[t.mode] || (t.trigger_text && field(t.trigger_text, '触发方式'))
        || plan || esc(triggerWhen(t, nextField) || (reason === '按需' && reason) || nextFallback(t));
    const nextNote = future && retainedAt ? `<small>${retainedNote(retainedAt)}</small>` : '';
    return { key: t.id, cls: `row row--flat lb-row${attention(t) ? ' is-attention' : ''}`, html: `<span class="lb-row__lamp">${status.lamp}</span><div class="lb-cell lb-cell--name"><p class="lb-clip">${taskTitle(title, detail, false)}</p>${projectCell ? `<p class="lb-sub">${U.labeledHtml(t, 'project_name', '计划任务所属项目', viewer, projectCell)}</p>` : ''}</div><p class="lb-cell lb-clip"${typeof text === 'string' && !privateField(t.text) ? ` title="${esc(text)}"` : ''}>${U.labeledHtml(t, 'text', '计划任务说明', viewer, description.join(' '))}</p><div class="lb-cell lb-cell--time">${lastCell.filter(Boolean).join('')}</div><div class="lb-cell lb-cell--time">${nextText ? `<span>${nextText}</span>${nextNote}` : ''}</div><div class="row__acts">${U.actions(t, t.actions || [{ kind: 'copy', label: '问情况', intent: 'ask' }])}</div>${extra ? `<p class="lb-row__extra row__sub">${extra}</p>` : ''}${facts.length ? `<details class="lb-row__extra"><summary class="lb-link">运行详情</summary><p>${facts.join(' · ')}</p></details>` : ''}` };
  }
  function taskDuration(d) {
    if (!d) return '';
    const seconds = n => `${Number(n.toFixed(1))} 秒`;
    return [d.median_seconds != null && `典型耗时 ${seconds(d.median_seconds)}`, d.samples != null && `有效样本 ${d.samples} 轮`, d.elapsed_seconds != null && `<span data-task-state>本轮已跑 ${seconds(d.elapsed_seconds)}</span>`, d.gap && U.fieldHtml(d.gap, { kind: viewer })].filter(Boolean).join(' · ');
  }
  function groupCount(group, loaded, incomplete = false) {
    if (maintenance) return `${incomplete ? '已读到' : '共'} ${loaded} 种动作`;
    if (group?.total != null) return `共 ${group.total} 项`;
    return `已读到 ${group?.known_total ?? loaded} 项`;
  }
  function registeredGroup(group) { return group?.count != null && !Object.hasOwn(group, 'total') && !Object.hasOwn(group, 'known_total') ? { ...group, total: group.count } : group; }
  function purposeCount(d, cell) {
    return !(d?.purpose_unregistered_count > 0) ? '' : cell('unregistered', 'gear', esc(d.purpose_unregistered_count), '<span title="任务清单里还没写明这项是做什么用的（按已读到的 Windows 任务计）">项没写用途</span>');
  }

  function vendorBackground(info) {
    const box = $('vendor-background');
    box.hidden = !(info?.count > 0);
    if (box.hidden) box.open = false;
    box.querySelector('summary').textContent = box.hidden ? '' : `另有 ${info.count} 个第三方软件自带计划任务（移出日常巡检）`;
    box.querySelector('span').textContent = box.hidden ? '' : info.label || '';
  }

  function waiting(text, revoked = false) {
    vendorBackground(null);
    for (const s of sections.values()) {
      s.el.hidden = s.more.hidden = true;
      if (revoked) clearGroupRows(s);
      else { U.list(s.main, empty(text)); U.list(s.rest, []); }
    }
    board?.layout();
    let ul = $('task-empty') || (!sections.size ? $('groups').querySelector('ul') : null);
    if (!ul) { ul = document.createElement('ul'); ul.className = 'rows list'; ul.id = 'task-empty'; $('groups').append(ul); }
    ul.hidden = revoked; U.list(ul, revoked ? [] : empty(text));
    U.html($('coverage'), revoked ? '' : U.fieldHtml(text, { name: '读取情况', place: 'body', kind: viewer }));
    U.html(changesTitle, '任务变化');
    if (revoked) $('changes').replaceChildren(); else U.list($('changes'), empty(text));
    showChangeEmpty(revoked ? '' : text);
    $('next').hidden = true;
    const upcoming = $('upcoming'); if (upcoming) upcoming.hidden = true;
  }
  function clearGroupRows(s) {
    for (const el of [s.main, s.rest, s.sub]) el.replaceChildren();
  }
  const nextPage = $('next'), nextLabel = nextPage.textContent;
  const GROUP_STEP = 10;
  const keepGroupWords = html => html.replace(/<[^>]+>|自动维护|计划任务|计划|任务/g, word =>
    word.startsWith('<') || !maintenance && word === '自动维护' ? word : `<span class="task-phrase">${word}</span>`);
  function showChangeEmpty(text, missing = false) {
    const show = (maintenance || missing) && !!text, panel = $('changes-empty');
    panel.hidden = !show;
    $('changes-box').hidden = show;
    if (show) {
      panel.querySelector('.part').textContent = changesTitle.textContent;
      U.list(panel.querySelector('ul'), empty(text));
    }
  }
  function drawGroup(s) {
    if (!s.groupRows) return;
    const all = [...new Map([...s.groupRows, ...(s.keep ? [] : s.loadedRows || [])].map(t => [t.id, t])).values()].filter(t => !s.preview.has(t.id));
    const remaining = Math.max(all.length, s.size - s.preview.size);
    const remote = !s.keep && s.remote && (s.loadedRows == null || s.cursor != null);
    const flat = !remote && all.length === 1 && !U.shouldFold(remaining);
    const left = remaining - all.length;
    const main = s.groupRows.slice(0, s.preview.size);
    U.list(s.main, (flat ? main.concat(all) : main).map(s.rowOf));
    U.list(s.rest, flat ? [] : all.map(s.rowOf));
    s.more.hidden = !remaining || flat;
    s.next.hidden = !remote;
    if (!s.next.disabled) U.html(s.next, s.failed ? `${U.waitMissingHtml(s.retryAt, '', s.readFailed)} · 点这里重试 ›`
      : left > 0 ? `再看 ${Math.min(GROUP_STEP, left)} 条（还有 ${left} 条） ›` : '继续看 ›', false);
  }
  function resetGroups() {
    for (const s of sections.values()) {
      s.loadedRows = s.cursor = null; s.failed = s.box._loaded = s.remote = false; s.next.hidden = true;
    }
  }
  // 翻页要等这个游标的实际答复。浏览器返回本页时，不能拿上次留下的续页先判是否同批。
  async function readPart(cursor, group, at = batchAt, kind = viewer, advance = false) {
    const ticket = generation, filter = { scope, project, q: query || null };
    const returning = performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
    const read = () => window.Live.get('tasks', { ...filter, cursor, group }, undefined, returning, at);
    const r = await read();
    if (ticket !== generation || !r.data || r.meta?.viewer?.kind !== kind || r.meta.at === at) return r;
    // 续页更早时重取一次。更晚时先核对首批；换批由订阅接手，没换才补一次原游标。
    if (Date.parse(r.meta.at) > Date.parse(at)) {
      if (advance) requestNext = true;
      const head = await window.Live.get('tasks', filter);
      if (ticket !== generation || !head.data || head.meta?.viewer?.kind !== kind ||
          head.meta.at !== at || ![200, 304].includes(head.meta.status)) return r;
    }
    return read();
  }
  async function loadGroup(id, append = false) {
    const s = sections.get(id), ticket = generation;
    if (!s.remote) return true;
    if (s.next.disabled) return false;
    const text = s.loadedRows != null || s.failed ? s.next : s.more.querySelector('.lb-more__shut'), label = text.textContent;
    s.next.disabled = true;
    text.innerHTML = U.waitCell(U.waitWord, '正在读', true);
    let loaded = false, revoked = false;
    try {
      const r = await readPart(append ? s.cursor : null, id);
      if (ticket !== generation) return false;
      s.retryAt = r.nextAt; s.readFailed = r.readFailed;
      if (r.meta?.publicationRevoked) {
        revoked = true;
        if (!append) { s.loadedRows = null; s.cursor = null; }
        return false;
      }
      if (r.meta?.viewer?.kind !== viewer || !maintenance && !scheduledPacket(r.data)) return false;
      if (r.meta?.at !== batchAt) return false;
      U.blockNote(s.el, { fallbackNote: readingNote(r) });
      if (!Array.isArray(r.data?.items)) return false;
      s.loadedRows = [...new Map([...(append ? s.loadedRows : []), ...(taskGroups({ task_purpose_catalog: page?.task_purpose_catalog }, r.data.items).get(id) || [])].map(t => [t.id, t])).values()];
      s.cursor = r.data.next !== s.cursor ? r.data.next : null;
      loaded = s.box._loaded = true;
      return true;
    } finally {
      s.next.disabled = false; text.textContent = label;
      if (ticket === generation) {
        s.failed = !loaded;
        if (loaded && (s.keep || query)) redraw(); else { drawGroup(s); L.lightUp([s.el]); taskWords(); }
      }
    }
  }
  function render(d, append = false) {
    function changeDetail(c) {
      if (typeof c.owner_detail !== 'string' || !c.owner_detail.trim()) return '';
      return `<details data-fold-anchor><summary>变更详情</summary><p class="row__sub">${U.labeledHtml(c, 'owner_detail', '这次任务变更的详情', viewer, keepTaskWords(U.nowrap(c.owner_detail)))}</p></details>`;
    }
    if (d?.q === 'warming') { page = d; waiting(U.waitWord); taskHead(); groupsRead.done(); changesRead.done(); return; }
    if (d && !maintenance && !scheduledPacket(d)) {
      page = null; rows = []; dataAt = null;
      waiting(U.waitMissing(nextReadAt, U.fieldText(d.gap, viewer), d.read_error)); taskHead(); return;
    }
    // 后台更新前的旧回包也不展示已经退出名册的记录。
    if (Array.isArray(d?.changes7)) d = { ...d, changes7: d.changes7.filter(c => c?.kind !== 'missing') };
    page = append ? { ...page, next: d.next } : d; const received = fixture && scope === 'ai-today' && d?.ai_today ? d.ai_today : d?.items ?? (d?.groups?.some(g => Array.isArray(g.items)) ? d.groups.flatMap(g => g.items || []) : maintenance && d ? [] : null);
    $('groups').dataset.audience = viewer;
    if (received == null) { waiting(d ? U.waitMissing(nextReadAt, U.fieldText(d.gap, viewer), d.read_error) : U.waitWord); taskHead(); if (d != null) { groupsRead.done(false); changesRead.done(false); } return; }
    d = page;
    vendorBackground(maintenance ? null : d.vendor_background);
    const retain = maintenance && d.q !== 'ok' && !received.length && maintenanceRowsAt && bjDay(maintenanceRowsAt) === bjDay(now);
    if (!retain) {
      rows = append ? [...new Map([...rows, ...received].map(t => [t.id, t])).values()] : received;
      if (maintenance) maintenanceRowsAt = rows.length ? dataAt : null;
    }
    const shown = U.order(fixture ? rows.filter(t => (!project || t.project === project) && sp(t.name).toLowerCase().includes(query.toLowerCase())) : rows, attention, `tasks:${scope || ''}:${project || ''}:${query}`);
    // 选了数字格时，分组里靠“加载更多”取回的行也算进去；还没取回的在本函数末尾去取（M350）
    const keep = statKeep(), full = taskGroups(page, keep ? [...shown, ...[...sections.values()].flatMap(s => s.loadedRows || [])] : shown);
    const groups = keep ? Object.assign(new Map([...full].map(([id, list]) => [id, list.filter(keep)])), { labels: full.labels }) : full;
    const labels = new Map((page?.groups || d?.groups || []).map(g => [g.id, g.name || g.label || g.id]));
    if (!board) { $('groups').replaceChildren(); board = window.LiveBoard.create($('groups'), { columns: COLUMNS }); }
    let cards = 0, matched = false;
    for (const [id, list] of groups) {
      const visible = Math.min(5, list.length);
      if (!sections.has(id)) {
        const c = board.card(id, look(id)); sections.set(id, c);
        U.fold(c.more, c.box, () => loadGroup(id), true);
        c.more.addEventListener('click', rememberView);
        c.next.addEventListener('click', () => loadGroup(id, c.cursor != null));
      }
      const group = registeredGroup((page.groups || []).find(g => g.id === id));
      const groupName = group?.name || group?.label || group?.title || group?.text;
      const incomplete = page.next != null && page.next !== '' || page.task_list_complete === false || group?.q === 'partial' || maintenance && page.q !== 'ok';
      const whole = full.get(id), wholeSize = maintenance ? whole.length : group?.total ?? group?.known_total ?? whole.length;
      const count = keep ? `筛出 ${list.length} 项` : groupCount(group, list.length, incomplete), size = keep ? list.length : wholeSize;
      const gap = group?.gap || (group?.q === 'partial' && group?.total == null ? U.collectionText('这一组的件数', group) : '');
      const groupHidden = viewer === 'public' && groupName && typeof groupName === 'object' && (groupName.hidden || groupName.visibility === 'owner' || groupName.public === 'owner' || groupName.rewrite === 'pending') && groupName.text == null && groupName.value == null;
      const s = sections.get(id); s.remote = Array.isArray(group?.items) && whole.length < wholeSize; s.keep = !!keep; s.preview = new Set(list.slice(0, visible).map(t => t.id));
      matched ||= list.length > 0 || !keep && !!s.loadedRows?.length;
      const bare = (keep || maintenance || query && !s.remote || group?.total === 0) && !list.length; s.el.hidden = bare; if (!bare) cards++;
      const name = (typeof LOOK === 'undefined' || !Object.hasOwn(LOOK, id) ? null : LOOK[id].name) || groupName || groups.labels?.get(id) || labels.get(id) || (id === 'ai-today' ? '今天 AI 后台自动维护' : id === 'other' ? '其他' : id), status = U.status(group);
      s.label = `${sp(name)}（${count}）`;
      U.html(s.title, `<b>${keepGroupWords(U.fieldHtml(name, { name: '任务分组', place: 'label', kind: viewer }))}</b><span class="lb-card__count">${U.fieldHtml(count, { kind: viewer })}</span>${status.lamp}`);
      // 卡头第二行：有缺口、有灯的原因先写；都没有就写这一组排在前面的几件
      const names = list.slice(0, 3).filter(t => viewer === 'owner' || !(t.hidden || t.hidden_block || t.content_locked)).map(t => U.fieldText(taskName(t), viewer)).filter(name => name && !/(?:仅本人可见|可信设备可见|正在换说法)$/.test(name.trim()));
      const about = [gap && U.fieldHtml(gap, { kind: viewer }), status.note, groupHidden && U.fieldHtml(groupName, { name: '任务分组', place: 'body', kind: viewer }), scope === 'ai-today' && group?.project_name && U.fieldHtml(group.project_name, { name: '项目', place: 'body', kind: viewer })].filter(Boolean);
      // 每个任务名连同后面的顿号（最后一个连同“等”）包成一段，折行只落在两段之间；一个任务名比整行还长才在它里面断（M1575）
      const nameUnits = names.map((n, i) => `<span class="task-sub-name">${U.fieldHtml(n, { kind: viewer })}${i < names.length - 1 ? '、' : size > names.length ? ' 等' : ''}</span>`).join('<wbr>');
      U.html(s.sub, keepGroupWords(about.length ? about.join(' · ') : nameUnits));
      const row = t => task(t, page.coverage, retain || d.q === 'stale' ? maintenanceRowsAt : null);
      const remaining = Math.max(0, Math.max(size, list.length) - visible);
      s.groupRows = list; s.size = size; s.rowOf = row;
      drawGroup(s);
      U.html(s.more, `<span class="lb-more__open">${incomplete && group?.total == null ? '展开' : `展开（还有 ${remaining} 条）`}</span><span class="lb-more__shut">收起</span> <span class="more__chev">›</span>`);
    }
    for (const [id, s] of sections) if (!groups.has(id)) s.el.hidden = true;
    const vendor = sections.get('vendor'), disabled = sections.get('disabled');
    const besideVendor = vendor && disabled && !vendor.el.hidden && !disabled.el.hidden;
    board.el.classList.toggle('task-pair', !!besideVendor);
    if (besideVendor && vendor.el.nextElementSibling !== disabled.el) vendor.el.after(disabled.el);
    const tail = [...board.el.children].filter(el => !el.hidden).at(-1);
    for (const s of sections.values()) {
      const full = s === disabled ? !besideVendor : cards > 1 && cards % 3 === 1 && s.el === tail;
      s.el.classList.toggle('task-full', !maintenance && full);
    }
    board.layout(); pickGroup(); pickProjects();
    if (restore) {
      for (const id of restore.open) {
        const s = sections.get(id);
        if (s && !s.el.hidden && s.more.getAttribute('aria-expanded') !== 'true') s.box._liveOpen();
      }
      restore = null;
    }
    const rounds = maintenanceRounds(d);
    const noTasks = maintenance && (d.q !== 'ok' || rounds !== 0)
      ? missingTree(U.fieldText(d.gap, viewer), d.read_error)
      : STAT[statPick]?.kinds && !Array.isArray(d.changes7) ? '任务清单已到，近 7 天的变化没取到'
      : (keep || query) && partialList(d) ? '已读部分没找到，任务清单还没读全'
      : keep ? '名册里没有对应的任务' : query ? '没有这个名字的任务' : maintenance ? `${project ? '这个项目' : ''}今天没有 AI 后台自动维护` : '没有任务';
    let none = $('task-empty'); if (!none) { none = document.createElement('ul'); none.className = 'rows list'; none.id = 'task-empty'; $('groups').append(none); } none.hidden = query ? matched : cards > 0; U.list(none, empty(noTasks));
    statChip(keep, groups, full);
    const ranges = Array.isArray(d.coverage) ? d.coverage : [];
    const wording = ranges.length ? ranges.map(c => c.text).filter(Boolean) : [d.coverage?.text].filter(Boolean);
    coverageNote = U.offline?.() ? [] : wording.flatMap(value => U.fieldText(value, viewer).match(/从 \d{2,4}-\d{2}(?:-\d{2})? 开始记/gu) || []);
    $('coverage-label').hidden = $('coverage').hidden = true;
    // 新私事规则（本人 11-24 02:56）：访客侧不再写“另有 N 个……仅本人可见”。
    const sideHidden = false;
    $('sources').hidden = !sideHidden;
    U.list($('sources'), sideHidden ? [{ key: 'hidden', cls: 'row row--flat', html: `<p class="row__sub">另有 ${d.hidden} 个${U.fieldHtml(d.hidden_what || '任务', { name: '任务', place: 'label', kind: viewer })}，${U.fieldHtml({ hidden: 1 }, { place: 'body', kind: viewer })}</p>` }] : []);
    const moved = changeCounts(page);
    U.html(changesTitle, moved?.title ? keepWords(esc(moved.title), 'narrow') : '任务变化');   // 宽不到 1920 时日期时刻不断开（“12-02｜21:54”）；横屏原样，后面的 › 不挪
    const detailLock = viewer === 'public' && Array.isArray(d.changes7) && d.changes7.length && !d.changes7.some(c => typeof c.owner_detail === 'string')
      ? [{ key: 'detail-lock', cls: 'row row--flat', html: `<span></span><p class="row__sub">${U.fieldHtml({ value: null, visibility: 'owner', hidden_what: '每条变化的详情（任务在电脑上的原名和最近运行时间）' }, { place: 'body', kind: viewer })}</p>` }] : [];
    const changeEmpty = maintenance && !Object.hasOwn(d, 'changes7') ? '任务变化在计划任务页查看。'
      : !Array.isArray(d.changes7) ? '任务清单已到，近 7 天的变化没取到'
      : !d.changes7.length ? moved.empty : '';
    showChangeEmpty(changeEmpty, !Array.isArray(d.changes7));
    U.list($('changes'), changeEmpty ? empty(changeEmpty) : [...detailLock, ...(d.changes7 || []).map(c => ({
      key: c.id, cls: 'row row--flat',
      html: `<span></span><div class="row__text"><p class="row__main">${taskTitle(U.fieldHtml(changeName(c) || '自动任务', { name: '自动任务', place: 'title', kind: viewer }), route(`/live/task/?id=${encodeURIComponent(c.id)}`))}${U.visitorLabel(c, ['$', 'name', 'display_name'], '发生变化的任务名称', viewer)}<span class="row__meta">${keepTaskWords(U.nowrap({ added: '新增', disabled: '停用了', enabled: typeof c.label === 'string' && c.label || '又开启' }[c.kind] || '有变化'))} · ${U.nowrap(stamp(c.at))}</span></p>${changeDetail(c)}</div>`,
    }))]);
    taskHead(moved);
    cursor = d.next; nextPage.hidden = !cursor; nextPage.textContent = nextLabel; groupsRead.done(); changesRead.done(); L.lightUp([hero, $('groups'), $('changes')]);
    if (!maintenance) drawUpcoming(listedTasks(keep ? taskGroups(page, shown) : groups)); U.land(); taskWords();
    if (keep) for (const [id, s] of sections) if (s.remote && !s.failed && !s.next.disabled && (s.loadedRows == null || s.cursor != null)) loadGroup(id, s.loadedRows != null);
  }
  async function readAllTasks(first, fetchPage, limit = 10) {
    let full = first, depth = 1;
    while (full?.next != null && full.next !== '' && depth < limit) {
      let r; try { r = await fetchPage(full.next); } catch { break; }
      if (!Array.isArray(r?.data?.items) || !maintenance && !scheduledPacket(r.data)) break;
      full = { ...full, items: [...new Map([...(full.items || []), ...r.data.items].map(t => [t.id, t])).values()], next: r.data.next };
      depth++;
    }
    return { all: full, depth };
  }
  function taskNext(t) {
    const value = Object.hasOwn(t, 'next_at') ? t.next_at : t.next;
    const at = value && typeof value === 'object' ? U.fieldText(value, viewer) : value;
    return Number.isFinite(Date.parse(at)) ? at : null;
  }
  function upcomingTasks(items, at) {
    const start = Date.parse(at), runAt = t => Date.parse(taskNext(t));
    return items.filter(t => taskState(t) !== 'disabled' && runAt(t) > start && runAt(t) <= start + 86400000)
      .sort((a, b) => runAt(a) - runAt(b));
  }
  function drawUpcoming(items) {
    const list = dataAt ? upcomingTasks(page?.upcoming ?? items, dataAt) : [], box = $('upcoming');
    const complete = dataAt && page?.unreadable_total === 0 && (Array.isArray(page?.upcoming) || !page?.next && page?.total != null);
    // 回包里没有排程、读到的任务也都没有下次时间：照 M1340 的说法写没读到、什么时候补上，右栏不只剩一条链接（M1377）
    const unread = dataAt && !list.length && !complete && !Array.isArray(page?.upcoming) && !items.some(t => taskNext(t));
    box.hidden = !list.length && !complete && !unread;
    // 没读到排程、又有变化时，默认展开“近 7 天的变化”填上右栏；本人点过就不再替他开关，读到排程后收回（M1377）
    const changes = $('changes-box'), fill = !!unread && Array.isArray(page?.changes7) && page.changes7.length > 0;
    if (!changesTouched && changes.open !== fill && (fill || changesAuto)) { changes.dataset.auto = '1'; changes.open = changesAuto = fill; changes.toggleAttribute('data-filled', fill); }
    box.querySelector('.part').textContent = dataAt && !unread ? `${complete ? '24 小时排程' : '已读到的排程'} · ${nextAt(dataAt)} 起${complete ? '' : ' 24 小时'}` : '24 小时排程';
    const entry = t => ({ key: t.id, cls: 'row row--flat', html: `<time class="row__meta" datetime="${esc(taskNext(t))}">${nextAt(taskNext(t))}</time><span class="upcoming-task">${taskTitle(U.fieldHtml(taskName(t), { name: '自动任务', place: 'title', kind: viewer }), route(`/live/task/?id=${encodeURIComponent(t.id)}`))}${U.visitorLabel(t, ['$', 'name', 'display_name'], '即将运行的任务名称', viewer)}</span>` });
    const split = U.shouldFold(list.length - 6) ? 6 : list.length;
    const firstRows = list.length ? list.slice(0, split).map(entry)
      : unread ? empty(U.offline?.() ? U.offlineCardText('这块没存下来，连上后补上。') : U.waitMissing(nextReadAt, U.fieldText(page?.upcoming_gap, viewer), page?.read_error), keepTaskWords)   // 按词折，“自动”不拆开
      : empty(complete ? '没有排定运行的任务' : '');
    U.list(box.querySelector('ul'), firstRows, { animate: false });
    U.list(box.querySelector('details ul'), list.slice(split).map(entry), { animate: false });
    box.querySelector('details').hidden = list.length === split;
    const moreLabel = `<span class="disclosure-closed">再看 ${list.length - 6} 个</span><span class="disclosure-open">收起</span><span class="disclosure-chev" aria-hidden="true">›</span>`;
    const summary = box.querySelector('summary'); if (summary.innerHTML !== moreLabel) summary.innerHTML = moreLabel;
  }
  const listedTasks = groups => [...new Map([...groups.values()].flat().map(t => [t.id, t])).values()];
  function taskGroups(d, shown) {
    const groups = new Map();
    groups.labels = new Map();
    const catalog = d.task_purpose_catalog || {};
    const purposes = catalog.purposes || catalog;
    const entries = Array.isArray(purposes) ? purposes : Object.entries(purposes).map(([id, value]) => ({ id, ...(typeof value === 'object' ? value : { group: value }) }));
    const catalogGroups = catalog.groups || [];
    for (const group of Array.isArray(catalogGroups) ? catalogGroups : Object.entries(catalogGroups).map(([id, value]) => ({ id, ...(typeof value === 'object' ? value : { name: value }) }))) groups.labels.set(group.id, group.name || group.label || group.title || group.text || group.id);
    const members = new Map(shown.map(t => [t.id, t]));
    for (const g of maintenance ? [] : d.groups || []) {
      if (g.id === 'not_running') continue;
      for (const t of g.items || []) if (!members.has(t.id)) members.set(t.id, { group: g.id, ...t });
    }
    for (const t of members.values()) {
      const purpose = typeof t.purpose === 'object' ? t.purpose : entries.find(p => p.id === t.purpose);
      const group = Object.hasOwn(t, 'group') ? t.group : purpose?.group || t.purpose;
      const id = typeof group === 'object' ? group?.id : group;
      const key = !maintenance && taskState(t) === 'disabled' ? 'disabled'
        : id && id !== 'not_running' ? id : maintenance ? 'ai-today' : 'other';
      const label = (typeof group === 'object' ? group?.name || group?.label || group?.title || group?.text : null) || t.group_name || t.group_label || purpose?.group_name;
      if (label) groups.labels.set(key, label);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    for (const g of d.groups || []) if (g.id !== 'not_running' && !groups.has(g.id) && (Array.isArray(g.items) || g.total != null || g.known_total != null)) groups.set(g.id, []);
    if (groups.has('disabled')) {
      const stopped = groups.get('disabled'); groups.delete('disabled'); groups.set('disabled', stopped);
    }
    return groups;
  }
  // “全部分组”：只看一组时这一组整宽摆开、自动展开；记在网址的 group= 里，刷新、分享都还在
  function pickGroup() {
    const sel = $('group-pick'), list = [...sections].filter(([, s]) => !s.el.hidden)
      .sort(([a], [b]) => Number(a === 'disabled') - Number(b === 'disabled'));
    const key = list.map(([id, s]) => `${id}\u0001${s.label}`).join('\u0002');
    if (sel.dataset.key !== key) { sel.dataset.key = key; sel.replaceChildren(new Option('全部分组', ''), ...list.map(([id, s]) => new Option(s.label, id))); }
    const want = pick && list.some(([id]) => id === pick) ? pick : '';
    sel.value = want;
    if (board.single !== (want || null)) {
      const c = board.only(want || null), s = want && sections.get(want);
      if (s && !s.more.hidden && s.more.getAttribute('aria-expanded') !== 'true') s.more.click();
      if (c && document.readyState === 'complete') c.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    evenHeads();
  }
  // 窄于 1920 时，同一排几张分组卡的卡头一样高，由最高那张撑开，几张表的表头连成一条线（M1575）。
  // 先清掉上次撑的高度量出各卡本来多高，再按每排最高的撑；1920 起照原样各自高（第三排「用途未登记」本来就高一截）。
  // 用脚本是因为 CSS subgrid 会让展开一张卡时同排别的卡跟着拉长，也会把“展开”按钮挪到排底。
  const wideBoard = matchMedia('(width >= 1920px)');
  function evenHeads() {
    const cards = [...$('groups').querySelectorAll('.lb > .lb-card')], rows = new Map();
    for (const c of cards) c.style.removeProperty('--task-head-h');
    if (wideBoard.matches) return;
    for (const c of cards) if (c.offsetParent) { const top = Math.round(c.getBoundingClientRect().top); rows.set(top, [...rows.get(top) || [], c]); }
    for (const row of rows.values()) {
      if (row.length < 2) continue;
      const tallest = Math.max(...row.map(c => c.querySelector('.lb-card__head').getBoundingClientRect().height));
      for (const c of row) c.style.setProperty('--task-head-h', `${tallest}px`);
    }
  }
  let headsWidth = 0;
  new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== headsWidth) { headsWidth = w; requestAnimationFrame(evenHeads); } }).observe($('groups'));
  document.fonts?.ready.then(() => requestAnimationFrame(evenHeads));
  $('group-pick').addEventListener('change', e => {
    pick = e.target.value; const u = new URL(location.href); pick ? u.searchParams.set('group', pick) : u.searchParams.delete('group'); history.replaceState(history.state, '', u);
    if (board) pickGroup();
  });
  // 展开时才补项目名册。名单、统计和搜索仍由任务读口按项目返回。
  function pickProjects() {
    const open = v => v != null && v !== '' && !(typeof v === 'object' && (v.hidden || v.visibility === 'owner' || v.public === 'owner' || v.rewrite === 'pending') && v.text == null && v.value == null);
    const seen = new Map();
    for (const t of [...rows, ...[...sections.values()].flatMap(s => s.loadedRows || [])]) if (typeof t.project === 'string' && t.project && open(t.project_name) && !(viewer === 'public' && t.visibility === 'owner')) seen.set(t.project, sp(t.project_name));
    const kind = page ? viewer : window.Live.viewerKind() || viewer;
    if (projectListKind === kind) for (const it of projectList) if (typeof it.id === 'string' && open(it.name) && !seen.has(it.id)) seen.set(it.id, sp(it.name));
    if (project && !seen.has(project)) seen.set(project, open(page?.project_name) ? sp(page.project_name) : '当前项目');
    const list = [...seen].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN')), key = list.map(x => x.join('\u0001')).join('\u0002'), sel = $('project-pick');
    if (key !== projectKey) { projectKey = key; sel.replaceChildren(new Option('全部项目', ''), ...list.map(([id, name]) => new Option(name, id))); }
    sel.value = project || '';
  }
  function readProjects() {
    if (projectsRequested) return;
    projectsRequested = true;
    window.Live.get('projects', { state: 'active' }).then(r => {
      if (!Array.isArray(r.data?.items) || page && r.meta?.viewer?.kind !== viewer) { projectsRequested = false; return; }
      projectListKind = r.meta?.viewer?.kind;
      projectList = r.data.items; pickProjects();
    }).catch(() => { projectsRequested = false; });
  }
  $('project-pick').addEventListener('pointerdown', readProjects);
  $('project-pick').addEventListener('keydown', e => { if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) readProjects(); });
  $('project-pick').addEventListener('click', readProjects);
  function projectLinks() {
    const all = new URL(location.href);
    all.searchParams.delete('project'); all.searchParams.delete('group');
    $('project-clear').href = all.href;
    $('project-filter').hidden = !project;
    $('other-tasks').href = route('/live/automation/' + (project ? '?project=' + encodeURIComponent(project) : ''));
  }
  function applyFilters() {
    clearTimeout(timer);
    const params = new URLSearchParams(location.search);
    project = params.get('project');
    query = params.get('q') || ''; $('q').value = query;
    pick = params.get('group') || '';
    statPick = maintenance ? '' : params.get('stat') || '';
    restore = history.state?.taskView;
    // 换项目后旧卡片、折叠按钮和它们在途的分组请求不再属于这份名单。
    U.anchor.stop();
    board?.el.remove(); board = null; sections.clear();
    const sel = $('group-pick');
    sel.replaceChildren(new Option('全部分组', '')); delete sel.dataset.key;
    const changes = $('changes-box');
    if (changes.open) { changes.dataset.auto = '1'; changes.open = false; }
    changes.removeAttribute('data-filled'); changesTouched = changesAuto = false;
    $('upcoming').querySelector('details').open = false;
    $('task-side').scrollTop = 0;
    load();
  }
  function rememberView() {
    const open = [...sections].filter(([, s]) => !s.el.hidden && s.more.getAttribute('aria-expanded') === 'true').map(([key]) => key);
    history.replaceState({ ...history.state, taskView: { open, pages: projectPages } }, '');
  }
  function chooseProject(id) {
    if ((project || '') === id) return;
    const u = searchUrl();
    rememberView();
    if (id) u.searchParams.set('project', id); else u.searchParams.delete('project');
    u.searchParams.delete('group');
    history.pushState(null, '', u);
    applyFilters();
  }
  $('project-pick').addEventListener('change', e => chooseProject(e.target.value));
  $('project-clear').addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); chooseProject('');
  });
  window.addEventListener('popstate', () => {
    if (new URLSearchParams(location.search).get('project') !== project) applyFilters();
  });
  function readingNote(s, alreadyAt) {
    const note = s.fallbackNote || s.meta?.fallbackNote || '';
    const source = s.data?.source_at ?? s.data?.at ?? s.shownAt ?? s.meta?.at;
    if (note && s.data && s.meta?.source !== 'fallback' && Number.isFinite(Date.parse(source))) {
      return Date.parse(source) === Date.parse(alreadyAt) ? '' : `清单来源截至 ${stamp(source)}`;
    }
    return note.replace(/^数据截止 /, '清单来源截至 ');
  }
  const loadingBelowBanner = s => s.data == null && (s.offline ? s.phase === 'wait' || !!window.Live?.offlineLoading?.() : !!(s.meta?.sectionUnavailable && s.meta?.sectionLoading));
  function link(s) {
    const dayChanged = s.now && bjDay(s.now) !== bjDay(now);
    const duePassed = maintenance && s.now && rows.some(t => {
      const due = Date.parse(taskNext(t));
      return due > Date.parse(now) && due <= Date.parse(s.now);
    });
    nextReadAt = s.nextAt;
    now = s.now || now; if ((dayChanged || duePassed) && page) render(page);
    bar?.set(s); L.offline(s.offline);

    if (s.meta?.publicationRevoked) {
      waiting('', true);
      $('coverage').hidden = true;
      taskHead(null, true);
      groupsRead.set(s); changesRead.set(s); heroRead.set(s);
      if (board) pickGroup();
      pickProjects();
    } else if (!page && !s.data) {
      $('coverage').hidden = true;
      const pending = s.warming || loadingBelowBanner(s) || ['idle', 'wait', 'slow'].includes(s.phase);
      waiting(pending && !s.readFailed ? U.waitWord : s.offline ? s.text : U.waitMissing(s.nextAt, '', s.readFailed));
      if (!pending && heroRead.phase !== 'retry') { taskHead(); heroRead.done(false); }
    }
    U.blockNote($('groups'), { fallbackNote: readingNote(s, dataAt) });
    if (page && !maintenance) drawUpcoming(listedTasks(taskGroups(page, rows)));
    taskWords();
  }
  function load() {
    const id = ++loadId;
    projectPages = restore?.pages || 1; requestNext = false;
    let refill = false;
    generation++; watch?.stop(); cursor = batchAt = null;
    if (nextPage.disabled) U.waitBusy(nextPage, false, U.esc(nextLabel));
    projectLinks(); U.html($('project-label'), '');
    $('stat-filter').hidden = true;
    $('changes').replaceChildren(); U.blockNote($('groups'), {});
    const start = { phase: 'idle', startedAt: Date.now() };
    for (const part of [heroRead, groupsRead, changesRead]) part.set(start);
    resetGroups();
    page = null; rows = []; dataAt = null; runningReading = maintenanceRowsAt = null; readings.clear(); coverageNote = ''; waiting(U.waitWord); taskHead(null, false, true);
    $('project-pick').value = project || '';
    if (project && !$('project-pick').value) pickProjects();
    const callbacks = {
      phase(s) {
        if (id !== loadId || page || s.meta?.publicationRevoked) return;
        const loading = loadingBelowBanner(s), state = loading ? { phase: 'wait' } : s;
        if (loading || ['idle', 'wait', 'slow', 'none'].includes(s.phase)) heroRead.set(state);
        groupsRead.set(state); changesRead.set(state);
      },
      data(d, meta) {
        if (id !== loadId) return;
        const kind = meta.viewer?.kind || 'public';
        if (!d || meta.publicationRevoked || projectListKind && projectListKind !== kind) {
          projectListKind = null; projectList = []; projectsRequested = false;
        }
        // 普通重试由 Live 保留原包。交回空值时，旧名册和正在补读的续页都已失效。
        if (kind === viewer && page && page.q !== 'warming' && d?.q === 'warming' && !meta.publicationRevoked) return;
        if (d && kind === viewer && page && !maintenance && !scheduledPacket(d) && !meta.publicationRevoked) return;
        const ticket = ++generation;
        const clear = !d || kind !== viewer || meta.publicationRevoked;
        if (clear) {
          rows = []; cursor = runningReading = maintenanceRowsAt = null; readings.clear(); coverageNote = ''; $('sources').replaceChildren();
          $('stat-filter').hidden = true; $('stat-label').replaceChildren();
          for (const s of sections.values()) clearGroupRows(s);
          $('upcoming')?.querySelectorAll('ul').forEach(list => list.replaceChildren());
        }
        const expanded = page && kind === viewer && meta.at !== batchAt && [...sections.values()].some(s =>
          (s.loadedRows || s.remote) && (s.keep || s.more.getAttribute('aria-expanded') === 'true'));
        const paint = packet => {
          if (clear) requestNext = false;
          if (clear || meta.at !== batchAt) resetGroups();
          viewer = kind; nextReadAt = meta.nextAt; batchAt = meta.at; now = meta.now || meta.at;
          dataAt = maintenance ? packet?.at : Object.hasOwn(packet || {}, 'roster_at') ? packet.roster_at : packet?.at ?? meta.at;
          if (maintenance && bjDay(page?.at) !== bjDay(now)) readings.clear();
          const reading = scheduledRunning(packet);
          if (packet?.scheduled_counts && Object.hasOwn(packet.scheduled_counts, 'running')) runningReading = reading;
          else if (reading && (!runningReading || Date.parse(reading.at) >= Date.parse(runningReading.at))) runningReading = reading;
          if (page) U.anchor(() => render(packet)); else render(packet);
        };
        // 首批已到就先画，重读则留着原来的完整列表，等同一批分页到齐后再换。
        if (!page || page.q === 'warming' || clear) paint(d);
        if (!d) { refill = false; if (board) pickGroup(); pickProjects(); return; }
        // 按项目仍从一页起步。分组另读过的行可能在末页，换批才沿原游标补齐它们。
        const depthNeeded = project && !expanded ? projectPages + Number(requestNext) : 10;
        let revoked = false;
        refill = false;
        readAllTasks(d, async cursor => {
          if (ticket !== generation) return null;
          const result = await readPart(cursor, null, meta.at, kind);
          if (ticket !== generation) return null;
          if (result.meta?.publicationRevoked) { revoked = true; return null; }
          if (result.meta?.viewer?.kind !== kind) return null;
          return result.meta?.at === meta.at ? result : null;
        }, depthNeeded).then(({ all, depth }) => {
          if (ticket !== generation) return;
          if (revoked) for (const s of sections.values()) clearGroupRows(s);
          // 续页缺了一批，下一次首包即使是 304，也要接着补。
          refill = !revoked && !!all?.next && depth < depthNeeded;
          if (refill && (expanded || project || !page?.next)) return;
          if (revoked || all !== page && (!all?.next || !page || page.next && (all.items?.length || 0) >= rows.length)) {
            projectPages = depth; requestNext = false; paint(all);
          }
          if (revoked) showRevokedPage();
        });
      },
      link(s) {
        if (id !== loadId) return;
        if (refill && s.refreshParts && s.data) callbacks.data(s.data, s.meta);
        link(s);
      },
    };
    watch = window.Live.watch('tasks', { scope, project, q: query || null }, callbacks);
  }
  function searchUrl() {
    const u = new URL(location.href), value = $('q').value.trim();
    if (value) u.searchParams.set('q', value); else u.searchParams.delete('q');
    return u;
  }
  $('q').value = query;
  $('search').addEventListener('submit', e => {
    e.preventDefault(); clearTimeout(timer); query = $('q').value.trim();
    restore = null; history.replaceState(null, '', searchUrl()); load();
  });
  $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => $('search').requestSubmit(), 300); });
  nextPage.addEventListener('click', async (event) => {
    const button = event.currentTarget, ticket = generation, id = loadId, label = button.textContent;
    U.waitBusy(button, true);
    try {
      const r = await readPart(cursor, null, batchAt, viewer, true);
      if (ticket !== generation) return;
      if (Array.isArray(r.data?.items) && (maintenance || scheduledPacket(r.data)) && r.meta?.at === batchAt && r.meta?.viewer?.kind === viewer) {
        projectPages++; requestNext = false; rememberView();
        U.anchor(() => render(r.data, true));
      }
      else if (r.meta?.publicationRevoked) showRevokedPage(r.nextAt);
      else U.html($('coverage'), r.warming ? U.waitLine() : r.offline ? U.fieldHtml(r.text, { name: '读取情况', place: 'body', kind: viewer }) : U.waitMissingHtml(r.nextAt, '', r.readFailed));
    } finally {
      if (id === loadId) {
        button.disabled = false;
        if (U.isBusy(button)) U.waitBusy(button, false, U.esc(label));
      }
    }
  });
  let lastY = scrollY;
  window.addEventListener('scroll', () => {
    const down = scrollY > lastY; lastY = scrollY;
    if (project && down && !nextPage.hidden && !nextPage.disabled && nextPage.getBoundingClientRect().top <= innerHeight * 2) nextPage.click();
  }, { passive: true });
  function showRevokedPage(nextAt) {
    nextPage.innerHTML = U.waitCell(U.againWord, '任务清单', true, nextAt);
  }
  function scheduledRunning(packet) {
    if (maintenance || !packet || !dataAt) return null;
    const counts = packet.scheduled_counts;
    if (counts && Object.hasOwn(counts, 'running')) {
      // 没核实的是上次跑没跑成，在跑几项 Windows 给得准，不用写“至少”
      const partial = packet.total == null;
      return counts.running == null || partial && counts.running === 0 ? null : { count: counts.running, at: counts.state_at, partial };
    }
    if (Object.hasOwn(packet, 'running_reading')) return packet.running_reading;
    const items = packet.items || [];
    const pageOnly = !packet.state_counts && (packet.next != null || packet.total != null && items.length < packet.total);
    const partial = pageOnly || packet.total == null || packet.unreadable_total > 0;
    const count = packet.state_counts ? packet.state_counts.running || 0
      : items.filter(t => (!pageOnly || t.source_readable === true) && runningAtSample(t)).length;
    return count || !partial ? { count, at: dataAt, partial, pageOnly } : null;
  }
  function taskHead(moved, revoked = false, pending = false) {
    hero.toggleAttribute('data-publication-revoked', revoked);
    if (pending || page?.q === 'warming') { headline = U.waitWord; U.html($('head'), U.head(headline)); $('note').hidden = true; $('count-note').hidden = true; $('asof').hidden = true; U.html($('stats'), ''); L.tone(hero, 'off'); if (!pending) heroRead.done(); return; }
    const counts = page?.scheduled_counts, total = counts ? counts.registered : page?.total, rounds = maintenanceRounds(page);
    const [observed, roundsAt] = reading(readings, 'rounds', Number.isInteger(rounds) && (rounds > 0 || page?.q === 'ok') ? rounds : null, dataAt);
    headline = revoked ? pageName : maintenance ? observed != null ? `已观察到 ${observed} 次${retainedNote(roundsAt)}` : page ? U.waitMissing(nextReadAt, U.fieldText(page.gap, viewer), page.read_error) : U.waitWord
      : total != null ? `登记 ${total} 项` : page ? U.waitMissing(nextReadAt, U.fieldText(page.gap, viewer), page.read_error) : U.waitWord;
    const cutoff = /^数据截止 /;
    // 后台那句原因只是最要紧一项的、不带任务名，页头看不懂：改写要处理的是哪几项，原因在各行里（M1994）
    const due = !maintenance && ['red', 'yellow'].includes(page?.level) ? rows.filter(attention) : [];
    const status = U.status(page && { ...page, why: due.length ? '' : cutoff.test(page.why) ? '任务名册暂时没更新' : page.why, stale_text: cutoff.test(page.stale_text) ? null : page.stale_text }, { showZeroFixing: false });
    const title = U.head(headline, { lamp: false });
    U.html($('head'), status.lamp + title);
    const inUse = !revoked && !maintenance && Number.isInteger(total) && Number.isInteger(counts?.in_use)
      ? `在用 ${counts.in_use} 项，停用 ${total - counts.in_use} 项；首页的“没跑成”只算在用的这些。` : '';
    U.html($('count-note'), keepTaskWords(esc(inUse))); $('count-note').hidden = !inUse;
    if (project) U.html($('project-label'), [linkedProject(project) && typeof page?.project_name === 'string' ? `<a href="${esc(route(`/live/project/?id=${encodeURIComponent(project)}`))}">${U.fieldHtml(page.project_name, { name: '项目筛选', kind: viewer })} ›</a>` : U.fieldHtml(page?.project_name || page?.project_name_gap || U.collectionText('项目名称', page), { name: '项目筛选', kind: viewer }), !maintenance && U.fieldHtml(total != null ? `${String(total).startsWith('至少') ? '' : '共 '}${total} 件` : U.collectionText('任务总数', page), { name: '项目筛选', kind: viewer })].filter(Boolean).join(' · '));
    // 小方块黄橙怎么分。按需更新快核（M928）核法：E:/PCConfig/tools/remote-computer-mcp/run_outcomes.py 的 run_outcome，现出错次数不超过成功次数画黄、超过画橙、全出错画红；变了改这句
    const markedDays = rows.filter(t => Array.isArray(t.days7) && t.days7.some(showDay)).flatMap(t => t.days7);
    const emptyDays = markedDays.filter(day => !day.runs && (dayTier(day) == null || ['none', 'unknown'].includes(dayTier(day))));
    const grays = [...new Set(emptyDays.map(day => dayReason(day) || (day.state === 'none' && day.coverage_complete ? '这天没跑' : day.started ? '' : '没记录')).filter(Boolean))].map(label => ({ 这天不用跑: '不用跑', 等下一轮跑: '还没到运行时间' })[label] || label);
    const tiers = new Set(markedDays.map(dayTier));
    const counted = markedDays.some(day => day.runs > 0);
    const stripes = markedDays.filter(day => (dayTier(day) ?? 'unknown') === 'unknown').flatMap(window.LiveBoard.taskDayLabels);
    const yellowError = tiers.has('mostly') || tiers.has('observed-failed') ||
      markedDays.some(day => dayTier(day) === 'warn' && (day.state === 'failed' || day.outcome?.failed > 0));
    const yellows = [yellowError && '出过错', tiers.has('warn') && '有部分完成'].filter(Boolean);
    if (tiers.has('skipped')) grays.push('跳过');
    const meanings = labels => [...new Set(labels)].join('、').replace(/、(?=[^、]*$)/, '或');
    const legend = markedDays.length && (counted ? '近 7 天跑过的带小方块，点开看次数' : '近 7 天出过事的带小方块') + [
      stripes.length && `斜纹格${meanings(stripes)}`,
      yellows.length && `黄格${meanings(yellows)}`,
      tiers.has('partial') && '橙格出错次数多于成功次数',
      grays.length && `灰格${meanings(grays)}`,
    ].filter(Boolean).map((s, i) => (i ? '，' : '：') + s).join('');
    const noteField = value => U.fieldHtml(value, { name: '任务说明', place: 'body', kind: viewer });
    const dueCount = counts ? counts.attention : page?.attention_count, dueNames = due.slice(0, 4).map(t => `<span class="task-phrase">${U.fieldHtml(taskName(t), { name: '自动任务', kind: viewer })}</span>`).join('、');
    const dueNote = dueNames && `要处理的：${dueNames}${dueCount > Math.min(due.length, 4) ? `等 ${dueCount} 项` : ''}`;
    const note = [
      ...[coverageNote, scope === 'ai-today' && '今天 AI 后台自动维护'].flat().filter(Boolean).map(noteField),
      legend && esc(legend).replace(/没记录|不用跑|停用中|这天没跑|还没到运行时间/g, '<span class="task-phrase">$&</span>'),
      ...[...new Set(rows.map(t => t.days7_gap).filter(Boolean))].map(noteField),
    ].filter(Boolean).join(' · ');
    const statusNote = !maintenance && dataAt && page?.gray_reason === 'stale' ? ''
      : status.note.replace(/(?:^| · )(?:有 \d+ 件事要留意|\d+ 项要处理)(?: · |$)/gu, ' · ').replace(/^(?: · )|(?: · )$/g, '');
    const noteLines = [dueNote, [note, statusNote].filter(Boolean).join(' · ')].filter(Boolean);
    U.html($('note'), keepTaskWords(noteLines.join('<br>'))); $('note').hidden = !noteLines.length;
    drawStats(moved);
    L.tone(hero, page);
    if (page) heroRead.done(); taskWords();
  }
  function changeCounts(d) {
    const list = d?.changes7, kinds = { added: 'added', disabled: 'changed', enabled: 'changed' };
    if (!Array.isArray(list)) return null;
    // 旧包的 to 是组装时刻，只能证明记录起点。
    const modern = Object.hasOwn(d, 'changes_window');
    const window = modern ? d.changes_window : Array.isArray(d.coverage) && d.coverage.find(c => c?.id === 'identity-changes');
    const start = Date.parse(window?.from), end = Date.parse(window?.to);
    const from = Number.isFinite(start) ? U.date(window.from).replace(/^(?:(\d{4})-)?(\d+)-(\d+)$/, (_, year, month, day) => `${year ? `${year} 年 ` : ''}${Number(month)} 月 ${Number(day)} 日`) : '';
    const since = modern && end - start >= 7 * 864e5 ? '近 7 天' : from ? `${from}起` : modern && Number.isFinite(end) ? `截至 ${U.date(window.to)}` : '已读';
    const title = since === '已读' ? '已读变化' : `${since}的变化${modern && Number.isFinite(start) && Number.isFinite(end) ? `（截至 ${U.date(window.to)} ${U.time(window.to)}）` : ''}`;
    const empty = `${since === '已读' ? '已读范围内' : since}没有任务变化`;
    const countable = list.every(c => Object.hasOwn(kinds, c?.kind));
    return { since, title, empty, countable, added: list.filter(c => kinds[c?.kind] === 'added').length, changed: list.filter(c => kinds[c?.kind] === 'changed').length };
  }
  // 选了数字格时，搜索栏那一排写清只看哪一格、筛出几项，带“看全部 ×”；状态变化里现在找不到的任务名册里没有，单写一句
  function partialList(d) {
    return !!d.next || d.task_list_complete === false || (d.groups || []).some(g => {
      const s = sections.get(g.id);
      return g.q === 'partial' || s?.remote && (s.loadedRows == null || s.cursor != null);
    });
  }
  function statChip(keep, groups, full) {
    $('stat-filter').hidden = !keep;
    if (!keep) return;
    const s = STAT[statPick], known = new Set(listedTasks(full).map(t => t.id)), n = listedTasks(groups).length;
    const gone = s.kinds ? [...changeIds(s.kinds)].filter(id => !known.has(id)).length : 0;
    const pending = partialList(page), since = s.kinds && changeCounts(page)?.since;
    U.html($('stat-label'), esc(`只看${since && since !== '已读' ? since : ''}${s.what}的${pending ? `，已读到 ${n} 项` : ` ${n} 项`}${gone && !pending ? `，另 ${gone} 项现在找不到` : ''}`));
  }
  function redraw() { if (page && page.q !== 'warming' && scheduledPacket(page)) U.anchor(() => render({ ...page, items: rows })); }
  function setStat(key) {
    statPick = key; const u = new URL(location.href); key ? u.searchParams.set('stat', key) : u.searchParams.delete('stat'); history.replaceState(history.state, '', u);
    projectLinks(); redraw();
  }
  $('stats').addEventListener('click', e => { const b = e.target.closest('button[data-stat]'); if (b) setStat(statPick === b.dataset.stat ? '' : b.dataset.stat); });
  $('stat-clear').addEventListener('click', () => setStat(''));
  function drawStats(moved = changeCounts(page)) {
    const icon = window.LiveBoard.icon, counts = page?.scheduled_counts, at = counts?.roster_at || (page && dataAt);
    const affected = counts ? counts.attention : page?.attention_count, failed = counts?.failed;
    const explanation = affected > 0 && Number.isInteger(failed) && failed <= affected
      ? failed === 0 ? `没有没跑成的，${affected} 项亮黄灯要看一眼`
        : failed === affected ? '都是上一轮没跑成的' : `其中 ${failed} 项上一轮没跑成，另 ${affected - failed} 项亮黄灯要看一眼`
      : '';
    // 能筛的格画成按钮：点了格子描绿框、只看这几项，再点还原（M350，样子照等你的事页）
    const cell = (key, glyph, value, label) => value == null || value === '' ? '' : `<${Object.hasOwn(STAT, key) ? `button type="button" aria-controls="groups" aria-pressed="${statPick === key}"` : 'div'} class="lbp-stat" data-stat="${key}">${icon(glyph)}<b${/\d/.test(sp(value)) ? '' : ' class="is-word"'}>${value}</b><small>${label}</small></${Object.hasOwn(STAT, key) ? 'button' : 'div'}>`;
    const number = (key, value) => { const [n, old] = reading(readings, key, value, at); return n == null ? '' : esc(n) + retainedNote(old); };
    U.html($('stats'), !maintenance && page ? [
      page?.purpose_unregistered_count != null ? purposeCount(page, cell) : '',
      // Windows 设置的确认数和用途登记是两回事（M452）。
      cell('readable', 'check', number('readable', counts ? counts.windows_readable : page.readable_total), '<span title="什么时候跑、跑哪个程序、开没开，都从 Windows 计划任务里读到了">项读到了 Windows 设置</span>'),
      runningReading ? cell('running', 'play', esc(`${runningReading.partial ? '至少 ' : ''}${runningReading.count}`) + retainedNote(runningReading.stale ? runningReading.at : null), `截至${esc(nextAt(runningReading.at))} 已确认在跑${runningReading.pageOnly ? ' · 已读部分' : ''}`)
        : '',
      moved?.countable ? cell('added', 'plus', esc(moved.added), `${moved.since}新增`) : '',
      moved?.countable ? cell('changed', 'refresh', esc(moved.changed), `${moved.since}状态变化`) : '',
      cell('attention', 'alert', counts ? Number.isInteger(affected) ? esc(affected) : '' : number('attention', affected),
        '项要处理' + (explanation ? `<br>${esc(explanation)}` : '')),
    ].join('') : '');
    const staleRows = maintenanceRowsAt && maintenanceRowsAt !== at ? ` · 维护明细${retainedNote(maintenanceRowsAt)}` : '';
    const sampled = time => U.cutoffStamp(time);
    const runtime = counts?.state_at && Date.parse(counts.state_at) !== Date.parse(at) ? ` · 运行状态截至 ${sampled(counts.state_at)}` : '';
    U.html($('asof'), at ? esc(`${maintenance ? '维护记录' : '任务名册'}截至 ${sampled(at)}${runtime}${staleRows}`) : ''); $('asof').hidden = !at;
  }
  load(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
