// 实况第二层：使用时间（/live/usage/）。Live.watch 读首页，展开前台记录再翻页；null 不当 0。
// 样子照数据页“一组一行，点开成章”：使用时间没有好坏，页头不放灯；页头下面一行“跟平常不一样的”；
// 下面一章一张整宽的卡（LiveViz.board，quiet：不放灯、不排序、默认全展开），每章里的图由 build 搭、set 换数：
//   使用状态 → 使用日历 → 每天用了多久 → 用在哪 → 几点在用 → 专注时间。
(() => {
  'use strict';
  const U = window.LiveUI;
  const Light = window.LiveLight;
  const V = window.LiveViz;
  const C = window.LiveChart;
  const S = window.LiveStat;
  const { esc, sp } = U;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const route = (path) => path + (params.has('fixture') ? `${path.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}` : '');

  const hero = $('hero');
  const part = (name) => hero.querySelector(`[data-part="${name}"]`);
  const notices = $('notices');
  const rangePicker = $('usage-range');
  const rangeStatus = $('usage-range-status');
  Light.add(hero);
  for (const a of document.querySelectorAll('.stage a[href^="/live/"]')) a.href = route(a.getAttribute('href'));

  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);

  const CAT = V.categoryNames;
  const catHue = (c) => V.categoryHues[c] || 'stone';
  const dur = V.dur;
  const YEAR_UNAVAILABLE = '近一年的统计' + U.againWord;
  const missing = (block, d = usage) => U.offline?.() ? U.offlineCardText() : !d || block?.state === 'computing' ? U.waitWord
    : U.waitMissing(usageRead?.nextAt, block?.gap || block?.reason, block?.read_error || usageRead?.readFailed);
  const read = (o, key, format = dur) => key === 'active' && o?.active_note && o.active != null ? format(o.active) : S.text(o, key, format);
  const lowerRows = (rows, key) => rows?.some((row) => S.partial(row, key));
  const clock = (iso) => U.time(iso);
  const recentClock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const BJ = 8 * 3600;
  const dayStart = (t) => Math.floor((t + BJ) / 86400) * 86400 - BJ;
  const dayKey = (t) => new Date((t + BJ) * 1000).toISOString().slice(0, 10);
  const hm = (t) => new Date((t + BJ) * 1000).toISOString().slice(11, 16);
  const shortDay = (day) => day.slice(0, 4) === dayKey(Date.now() / 1000).slice(0, 4) ? day.slice(5) : day;
  const spanDays = (a, b, sep = '–') => {
    const year = dayKey(Date.now() / 1000).slice(0, 4);
    const offset = a.slice(0, 4) === b.slice(0, 4) && a.slice(0, 4) === year ? 5 : 0;
    return `${a.slice(offset)}${sep}${b.slice(offset)}`;
  };
  const md = (t) => shortDay(dayKey(t));
  const sec = (iso) => Date.parse(iso) / 1000;
  // 数字旁边写明算到几点：页头和“用在哪”各读各的汇总，截止时刻可能差几分钟（M349）。
  // 时刻跟全站一个写法：今天只写时分，别的日子带月日（断线看随站数据时尤其要带，M1541）。
  const dayTime = (t) => `${dayKey(t) === dayKey(Date.now() / 1000) ? '' : md(t) + ' '}${hm(t)}`;
  const upTo = (iso) => { const t = sec(iso); return Number.isFinite(t) ? `（截至 ${dayTime(t)}）` : ''; };
  const FOCUS_MIN_SECONDS = 15 * 60;
  function rangeText(window) {
    const from = sec(window?.from), to = sec(window?.to);
    if (!(to > from)) return '';
    const first = dayKey(from), last = dayKey(to), year = dayKey(Date.now() / 1000).slice(0, 4);
    const offset = first.slice(0, 4) === last.slice(0, 4) && first.slice(0, 4) === year ? 5 : 0;
    return `${first.slice(offset)} ${hm(from)} 至 ${last.slice(offset)} ${hm(to)}`;
  }
  function whereRange(d, key) {
    const block = d?.blocks?.[key];
    if (block?.window) return rangeText(block.window);
    // Earlier saved packets kept only the end of this query, separate from the status timeline.
    const days = { '近 24 小时': 1, '近 72 小时': 3, '近 7 天': 7, '近一个月': 30 }[d?.window?.label];
    const end = sec(block?.at);
    return days && Number.isFinite(end)
      ? rangeText({ from: new Date((end - days * 86400) * 1000).toISOString(), to: block.at }) : '';
  }
  // 用在哪、专注时间读的是另一轮汇总的前台记录，截止时刻可能比使用状态时间带早一些：写明早多少，免得当成同一段（M349）。
  function foregroundLag(d, to) {
    const end = sec(d?.window?.to), t = sec(to);
    return end - t >= 60 ? `前台记录汇总到 ${dayTime(t)}，比使用状态时间带（到 ${dayTime(end)}）早 ${dur(end - t)}` : '';
  }
  function sourceReading(iso, meta) {
    if (!iso) return '';
    const old = U.offline?.() || meta?.state === 'stale' || Date.now() - Date.parse(iso) > 120000;
    return `${old ? '上次记录' : '记录到'} ${clock(iso)}`;
  }

  let viewer = 'public', usage = null, rawUsage = null, at = null, usageRead, drawnOffline = false;
  let shownRange = '72h';
  const rangeLabel = (range = shownRange) => rangePicker.querySelector(`[data-range="${range}"]`).textContent;
  const block = (key, host, view, unavailableText) => V.block(host, view, () => usage, key, unavailableText);

  // —— 算几样：某状态每天多久、最长一段、和平常比 ——
  function perDay(row, idx, states = usage?.states) {
    const out = new Map(), covered = new Map(), gaps = new Map();
    if (!row?.spans?.length) return { out, covered, gaps };
    const from = sec(row.from), to = sec(row.to), spans = row.spans;
    spans.forEach(([t, s], i) => {
      let a = Math.max(t, from);
      const b = Math.min(spans[i + 1]?.[0] ?? to, to);
      while (a < b) {
        const ds = dayStart(a), e = Math.min(b, ds + 86400), k = dayKey(ds);
        if (s != null && states?.[s] && states[s].id !== 'unrecorded') covered.set(k, (covered.get(k) || 0) + e - a);
        else { if (!gaps.has(k)) gaps.set(k, []); gaps.get(k).push([a, e]); }
        if (s === idx) out.set(k, (out.get(k) || 0) + e - a);
        a = e;
      }
    });
    return { out, covered, gaps };
  }
  // 横带里没采到状态的时段（缺测）：合计、段数、最长一段；结尾还没到下一轮记录的那一小段不算。
  function gapSpans(row) {
    const out = { total: 0, count: 0, longest: 0 };
    if (!row?.spans?.length) return out;
    const from = sec(row.from), to = Math.min(sec(row.to), sec(row.recorded_to || row.to));
    row.spans.forEach(([t, s], i) => {
      if (s != null) return;
      const a = Math.max(t, from), b = Math.min(row.spans[i + 1]?.[0] ?? to, to);
      if (!(b > a)) return;
      out.total += b - a; out.count++; out.longest = Math.max(out.longest, b - a);
    });
    return out;
  }
  const workIdx = () => usage?.states?.findIndex((s) => s.id === 'work' || s.id === 'active') ?? -1;
  function longestWork(row, idx) {
    if (!row?.spans?.length) return null;
    const to = sec(row.to);
    let best = null;
    row.spans.forEach(([t, s], i) => { if (s !== idx) return; const b = Math.min(row.spans[i + 1]?.[0] ?? to, to); if (!best || b - t > best[1] - best[0]) best = [t, b]; });
    return best;
  }
  // 统计时段从某天中间开始（近 72 小时从三天前的这一刻算），那一天只读到后半天：返回起点，整天的返回 null。
  function cutStart(d, day) {
    const from = sec(d?.window?.from), midnight = sec(`${day}T00:00:00+08:00`);
    return Number.isFinite(from) && midnight < from && from < midnight + 86400 ? from : null;
  }
  const span = () => sp(usage?.window?.label || rangeLabel()).replace(/^近\s*/, '');
  function versus(now, before, what = '') {
    if (now == null || before == null) return '';
    const d = now - before;
    const period = span(), past = `${/^\d/.test(period) ? '前 ' : '前'}${period}`;
    if (Math.abs(d) < 5 * 60) return `和${past}差不多`;
    return `比${past}${d > 0 ? '多' : '少'}${what} ${dur(Math.abs(d))}`;
  }

  // ================= 页头 + 跟平常不一样的 =================
  function headText(d) {
    const s = d?.summary, w = sp(d?.window?.label || rangeLabel());
    const activeLabel = typeof s?.active_label === 'string' && s.active_label.trim();
    const focusLabel = typeof s?.focus_label === 'string' && s.focus_label.trim();
    const active = s?.active != null && `${activeLabel ? `${w} ${activeLabel}` : `${w}用了`} ${read(s, 'active')}`;
    const focus = s?.focus != null && (active || focusLabel) && `${active ? '' : `${w} `}${focusLabel || '专注时间'} ${read(s, 'focus')}`;
    const to = active && sec(d?.window?.to);
    return [active, active && s.active_note, focus, Number.isFinite(to) && `数据截至 ${dayTime(to)}`].filter(Boolean).join(' · ') || missing(s || d, d);
  }
  function renderHero(d) {
    const display = ['ok', 'green'].includes(d?.level) ? { ...d, level: undefined } : d;
    const heading = headText(d);
    U.html(part('head'), U.status(display).lamp + (U.offline?.() && heading === missing() ? `<span class="vz-none">${heading}</span>` : U.head(heading, { lamp: false })));
    const reasons = d?.why || d?.reason ? [d.why || d.reason] : [...new Set((d?.groups || []).filter((g) => g.level === 'red' || g.level === 'yellow').map((g) => g.reason).filter(Boolean))], why = reasons.map(sp).join('；');
    Light.tone(hero, display);
    const s = d?.summary, top = d?.apps?.[0], attention = d?.attention_groups ?? d?.attention_count;
    // 和下面“电脑或手机在用的时间”那句对比用同一个判断：两段有一段没记全就都不比。
    const comparable = window.UsageUnion?.comparable(d?.comparison) !== false;
    const said = [...reasons, attention > 0 && `${attention} 组要留意`, s && comparable && !S.partial(s, 'active') && !S.partial(s.before, 'active') && versus(s.active, s.before?.active, '用了'), top && `${lowerRows(d.apps, 'seconds') ? '记录里排在前面的是' : '用得最多的是'} ${sp(top.name)}（${read(top, 'seconds')}）`].filter(Boolean);
    const visibility = d?.namesHidden ? U.fieldHtml({ visibility: 'owner' }, { name: '部分使用记录的名称', place: 'body', kind: viewer }) : '';
    part('note').hidden = false;
    const phone = `<span><a href="${esc(route('/live/phone/') + '#grp-usage')}">${U.withChevron('手机和电脑的时间轴')}</a></span>`;
    U.html(part('note'), U.status(d).note + said.map((x) => `<span>${U.fieldHtml(x, { name: '使用概况', kind: viewer })}</span>`).join('') + visibility + phone);
    renderLinks(d);
  }
  function renderLinks(d) {
    const back = `<a class="more more--link" href="${esc(route('/live/computer/'))}">电脑 <span class="more__chev">›</span></a>`;
    U.html(part('links'), back + V.grafanaLink(d?.grafana));
  }

  function renderOdd(d) {
    const out = [];
    const days = (d?.days || []).filter((x) => x.active != null && !cutStart(d, x.day));
    const done = days.slice(0, -1).slice(-14);
    if (d?.summary?.active != null && !S.partial(d.summary, 'active') && !lowerRows(done, 'active') && done.length >= 5 && d.window) {
      const n = Math.max((sec(d.window.to) - sec(d.window.from)) / 86400, 1);
      const avg = done.reduce((a, x) => a + x.active, 0) / done.length, diff = d.summary.active / n - avg;
      const who = n >= 1.5 ? `这 ${Math.round(n)} 天平均每天` : '这一天';
      if (Math.abs(diff) >= 30 * 60) out.push(['pink', `${who}比近两周${diff > 0 ? '多' : '少'}用 <b>${U.fieldHtml(dur(Math.abs(diff)))}</b>`]);
    }
    // 这一行只放能写出“比平常差多少”的；熬夜到几点、最长一段专注后台没有平常值，不放。
    $('odd').hidden = !out.length;
    U.html($('odd'), out.length ? `<span class="usage-odd__k">跟平常不一样的</span>${out.map(([h, t]) => `<span class="odd-pill"><i style="--c:${V.hues[h]}"></i>${t}</span>`).join('')}` : '');
  }

  // ================= 各章 =================
  function titleRows(d) {
    const appCat = new Map((d?.apps || []).map((a) => [a.name, a.category]));
    return d?.titles ? d.titles.map((t, i) => { const title = visibleTitle(t); return S.row({ key: String(t.key ?? t.id ?? `title:${i}`), visibility: t.visibility, private_value: t.title_field ?? t.title, name: sp(title ?? t.app), name_tag: title != null ? '' : appTag(t), visitor_tag: title != null ? appTag(t) : '', sub: title != null ? sp(t.app) : '', value: t.seconds, text: t.seconds == null ? (U.offline?.() ? '' : U.collectionText('使用时长', t)) : dur(t.seconds), hue: catHue(appCat.get(t.app)) }, t, 'seconds'); }) : null;
  }
  // 窗口标题两版分开（本人 2027-01-02 UI2=A）：访客版一律不展示原始窗口标题——排行原位用全站统一 visitorBlock，
  // 最近前台记录在区块标题旁挂紫色「窗口标题仅本人可见」且每行不带标题；本人版完整展示，并在两处区块标题旁挂「访客看不到」（不逐行刷屏）。
  // 程序名仍按回包 visitor_labels.app 逐条挂签；程序排行（apps）用键 name。
  const appTag = t => U.visitorLabel(t, 'app', '这个程序名', viewer);
  function visibleTitle(row) {
    if (viewer === 'public') return null;
    const field = row.title;
    if (field == null || typeof field !== 'object') return field;
    if ((field.visibility === 'owner' || field.public === 'owner') && field.text == null && field.value == null) return null;
    const text = field.text ?? field.value;
    return typeof text === 'string' || typeof text === 'number' ? String(text) : null;
  }
  function appRows(d) {
    return d?.apps ? d.apps.map((a, i) => S.row({ key: `app:${i}`, private_value: a.name_field ?? a.name, name: sp(U.programName(a.name)), visitor_tag: U.visitorLabel(a, ['$', 'name'], '这个程序名', viewer), sub: a.name_field && typeof a.name_field === 'object' ? a.name_field : CAT[a.category] || '', value: a.seconds, text: a.seconds == null ? (U.offline?.() ? '' : U.collectionText('使用时长', a)) : dur(a.seconds), hue: catHue(a.category) }, a, 'seconds')) : null;
  }
  const statesForView = (states) => states.map((s) => ({ ...s, label: { work: '在用', active: '在用', sleep: '睡着' }[s.id] || s.label, note: '' }));
  // 屏幕关闭、睡着、关机这几样，后台在这段时间一条记录都没有时给来源说明（summary.state_notes）：
  // 图例上不写一排“0 分钟”（像测过是零），写“没有这类记录”和来源说明；有记录的照常写时长，0 就是测过的 0。
  const STATE_NOTE_KEYS = { 'screen-off': 'display_off', sleep: 'sleep', off: 'off' };
  // 关机离线怎么算（本人 11-23 17:20：电脑卡死期间属于关机，不属于缺测）；哪段算关机由后台按这条算好给，页面照画（M593）
  // 后台只凭成对的关机/开机证据补关机段（成对的睡眠/唤醒补睡眠段）；蓝屏要有同轮故障和重启依据（TimeAudit live_usage.py apply_power、ARCHITECTURE.md:50）
  const OFF_NOTE = '◆ 是开机或重启的时刻。有成对的关机和开机记录，那段才算关机；蓝屏要有同一次的故障和重启记录，故障到重启那段才算关机；只有一个重启点的，前面那段空白仍是没记录';
  // 键鼠静止怎么算（M1072）：门槛取回包 idle_threshold_seconds，读不到不写数；手柄、放声音两条只能手写，核法见 docs/live-handwritten.md「使用时间」
  const awayNote = (d) => { const s = Math.round(Number(d?.idle_threshold_seconds)); return `键鼠和手柄都停满${s > 0 ? ` ${s % 60 ? `${s} 秒` : `${s / 60} 分钟`}` : '设定的时长'}，电脑也没在放声音才算`; };
  function stateNotes(d) {
    const notes = d?.summary?.state_notes, out = new Map();
    if (!notes || typeof notes !== 'object') return out;
    for (const [id, key] of Object.entries(STATE_NOTE_KEYS)) {
      const note = notes[key], total = d.summary[key];
      if (typeof note === 'string' && note.trim() && !(total > 0)) out.set(id, sp(note).replace(/缺测时段的状态无法判断。?$/, '').trim());
    }
    return out;
  }
  function dayStrips(day) {
    if (!day) return [];
    const from = sec(day.from), to = sec(day.to);
    if (!(to > from)) return [];
    const step = Math.max(1, Math.ceil((to - from) / (3 * 86400))) * 86400;
    return Array.from({ length: 3 }, (_, i) => {
      const a = from + i * step, b = Math.min(a + step, to);
      const spans = (day.spans || []).flatMap(([t, state], j, all) => {
        const end = Math.min(all[j + 1]?.[0] ?? to, b), start = Math.max(t, a);
        return end > start ? [[start, state]] : [];
      });
      return { ...day, from: new Date(a * 1000).toISOString(), to: new Date(b * 1000).toISOString(), spans,
        restart_points: day.restart_points?.filter(t => a <= t && t < b) };
    }).filter(row => sec(row.to) > sec(row.from));
  }
  function rankPercent(rows, partial) {
    if (!rows || partial || rows.some(row => row.private_count || row.value == null)) return rows;
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    return total ? rows.map(row => ({ ...row, percent: row.value / total * 100 })) : rows;
  }
  function rankTrailing({ percent }) {
    return percent == null ? '' : `<span class="use-rank-pct">${percent > 0 && percent < 1 ? '&lt;1' : Math.round(percent)}%</span>`;
  }
  function hoursForView(d) {
    const { hours, summary, window } = d;
    if (!hours?.days?.length || !Array.isArray(hours.minutes)) return hours;
    const from = sec(window?.from), to = sec(window?.to), missing = new Map();
    const minutes = hours.minutes.map(row => Array.isArray(row) ? row.map(v => Number.isFinite(v) ? v : null) : []);
    // 和后台一致，按整窗漏记的秒数判缺测。原始区间可能留着合计不足 10 微秒的浮点误差。
    const epsilon = 1e-5, coverage = summary?.coverage;
    const intervals = coverage?.missing_s != null && coverage.missing_s <= epsilon ? [] : coverage?.gaps || [];
    // 同一小时可能断过几次，跨整点的缺段分别算进两格。
    for (const interval of intervals) {
      if (!Number.isFinite(interval?.[0]) || !Number.isFinite(interval?.[1])) continue;
      const a = Math.max(interval[0], Number.isFinite(from) ? from : interval[0]);
      const b = Math.min(interval[1], Number.isFinite(to) ? to : interval[1]);
      for (let t = Math.floor(a / 3600) * 3600; t < b; t += 3600) {
        missing.set(t, (missing.get(t) || 0) + (Math.min(t + 3600, b) - Math.max(t, a)));
      }
    }
    const incompleteDays = new Set(d.days?.filter(r => r.missing_s > epsilon).map(r => r.day));
    const gaps = hours.days.map((day, i) => {
      const midnight = sec(`${day}T00:00:00+08:00`);
      // 旧数据若只知道哪天没记全，不能把当天每个 0 都断定成没用。
      const partial = S.partial(hours, 'minutes') || (coverage?.missing_s == null ? summary?.active_note : coverage.missing_s > epsilon);
      const uncertain = !missing.size && (incompleteDays.size ? incompleteDays.has(day) : partial);
      const row = minutes[i] || [];
      const roundedAway = d.days?.find(r => r.day === day)?.active > 0 && !row.some(v => v > 0);
      return Array.from({ length: 24 }, (_, h) => {
        const t = midnight + h * 3600;
        if (t >= to || t + 3600 <= from) return '';
        const lost = missing.get(t);
        if (lost > 0) return lost < 1 ? '缺不到 1 秒' : lost < 60 ? `缺 ${Math.floor(lost)} 秒` : `缺 ${dur(lost)}`;
        if (roundedAway && row[h] === 0) return '当天用过，具体时段不详';
        return uncertain ? '记录不全' : row[h] == null ? '没记录' : '';
      });
    });
    return { ...hours, minutes, from: window?.from, to: window?.to, gaps };
  }
  function rankedApps(apps, program) {
    if (!apps) return apps;
    const ranked = [], aliases = new Map();
    apps.forEach((a, i) => {
      const field = a.display_label ?? a.name, name = program(field, `程序 ${i + 1}`);
      // 原程序名也要能按现有对照表认出同一个应用。改写、隐藏和缺读的行保留原位说明。
      const known = typeof a.name === 'string' && a.name && typeof field === 'string' && name === U.programName(a.name)
        && !a.visibility && !a.visitor_labels && Number.isFinite(a.seconds);
      const key = known && `${a.category}\0${name}`;
      const prior = key && aliases.get(key);
      // 来源已按原名分组。两行原名也完全相同，可能只剩同一句占位，不能据此认作别名。
      if (!prior || prior.raw === a.name) {
        const row = { ...a, name_field: field, name };
        ranked.push(row);
        if (key) aliases.set(key, { raw: a.name, row });
      } else {
        const { row } = prior;
        row.seconds += a.seconds;
        if (S.partial(a, 'seconds')) Object.assign(row, { q: 'partial', partial: ['seconds'], gap: row.gap || a.gap });
      }
    });
    return ranked.length === apps.length ? ranked : ranked.sort((a, b) => (b.seconds ?? -1) - (a.seconds ?? -1));
  }
  function usageForView(d) {
    if (!d) return d;
    let namesHidden = false;
    const named = (value, fallback) => { if (value && typeof value === 'object' && (value.hidden || (value.visibility === 'owner' || value.public === 'owner' || value.rewrite === 'pending') && value.value == null && value.text == null)) { namesHidden = true; return fallback; } return value; };
    const currentFocus = d.focus_rule?.min_seconds > 0 || d.focus_min_seconds === FOCUS_MIN_SECONDS;
    const program = (value, fallback) => U.programName(named(value, fallback));
    const focus = currentFocus ? d.focus?.map(f => {
      const entries = f.programs ?? [{ name: f.display_label ?? f.app, visitor_labels: { name: f.visitor_labels?.app } }];
      const programs = entries.slice(0, 3).map(p => ({ ...p, name: program(p.name || '专注片段', '专注片段') }));
      return { ...f, programs };
    }) : null;
    const summary = d.summary && { ...d.summary };
    if (summary && !currentFocus) summary.focus_count = summary.focus = summary.focus_longest = null;
    if (summary && focus?.length && lowerRows(focus, 'seconds') && !S.partial(summary, 'focus')) {
      summary.q = 'partial';
      summary.partial = [...new Set([...(Array.isArray(summary.partial) ? summary.partial : []), 'focus'])];
    }
    const result = { ...d, window: d.window && { ...d.window, label: named(d.window.label, '所选时段') },
      states: d.states?.map((s, i) => ({ ...s, label: named(s.label, { work: '在用', active: '在用', away: '人不在', sleep: '睡着', off: '关机离线', 'screen-off': '屏幕关闭' }[s.id] || `状态 ${i + 1}`) })),
      categories: d.categories?.map((c, i) => ({ ...c, label: named(c.label, `分类 ${i + 1}`) })), apps: rankedApps(d.apps, program),
      titles: viewer === 'public' ? (d.titles ? [] : d.titles) : d.titles?.map((t, i) => ({ ...t, title_field: t.title, app: program(t.display_label ?? t.app, `窗口 ${i + 1}`), title: named(t.title, `窗口 ${i + 1}`), visibility: t.visibility || t.title?.visibility })),
      summary, focus, recent: d.recent?.map((r, i) => ({
        ...r,
        title_field: viewer === 'public' ? null : r.title,
        app: program(r.display_label ?? r.app, `前台记录 ${i + 1}`),
        title: viewer === 'public' ? null : named(r.title, '窗口标题'),
        visibility: viewer === 'public' ? undefined : (r.visibility || r.title?.visibility),
      })) };
    return { ...result, hours: hoursForView(d), namesHidden };
  }
  async function fetchUsagePart(query, signal) {
    let token = '';
    try { token = localStorage.getItem('wly-cockpit-device') || ''; } catch { /* 存储关闭时按访客读。 */ }
    const { url, headers, credentials } = window.Live.readRequest('computer/usage?' + query,
      /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '');
    const deadline = !AbortSignal.any && window.LiveView.deadline(signal, window.Live.readWait);
    try {
      const response = await fetch(url, { headers, cache: 'no-store', credentials,
        signal: deadline.signal || AbortSignal.any([signal, AbortSignal.timeout(window.Live.readWait)]) });
      let packet = null;
      try { packet = await response.json(); } catch { /* 非 JSON 错误正文留给调用方按状态处理。 */ }
      return { response, packet };
    } finally { deadline.release?.(); }
  }
  const sync = C.sync();
  // 每天用了多久两张图的配色（汇报页 M806COLOR1202 选 A）：在用＝正绿，上周同一天＝浅暖灰；柱子深浅在 index.html
  const IN_USE_HUE = '#00A650', LAST_WEEK_HUE = '#a9a293';
  const chapters = [
    { key: 'day', name: '时间线', pic: '/live/img/s1900-usage-clock-v1.webp', palette: ['apricot', 'pink'],
      line: (d) => {
        const w = longestWork(d?.day, workIdx());
        if (!w) return '';
        const range = `${md(w[0])} ${hm(w[0])}–${md(w[1]) === md(w[0]) ? '' : md(w[1]) + ' '}${hm(w[1])}`;
        // 日期、时分和连接号放在一起；放不下整段从括号前换行。
        const keep = range.replaceAll(' ', '\u00a0').replace(/[-–]/g, '\u2060$&\u2060');
        return `连续在用最长一段 ${S.partial(d.day, 'spans') ? '至少 ' : ''}${dur(w[1] - w[0])}（${keep}）`;
      },
      build(el) {
        el.innerHTML = '<div data-x="tl"></div><p class="use-note" data-x="tl-note" hidden></p>';
        const rows = ['day', 'day1', 'day2'].map(key => ({ key, label: '' }));
        const tl = block('day', el.firstElementChild, V.timeline(el.firstElementChild, { rows, actualEnd: true }));
        return { set: () => {
          const d = usage, unnoted = stateNotes(d), states = statesForView(d?.states || []).map(s => s.id === 'off' ? { ...s, note: OFF_NOTE } : unnoted.has(s.id) ? { ...s, note: unnoted.get(s.id) } : s.id === 'away' ? { ...s, note: awayNote(d) } : s), payload = {};
          const gap = states.length;
          states.push({ id: 'unrecorded', label: '没测到的时长', hue: 'stone' });
          const strips = dayStrips(d?.day && { ...d.day, spans: d.day.spans?.map(([t, i]) => [t, i ?? gap]) });
          rows.forEach((r, i) => {
            const strip = strips[i], node = el.querySelector(`[data-row="${r.key}"]`);
            if (node) node.hidden = !!d?.day && !strip;
            if (strip && d?.states?.length) payload[r.key] = { ...strip, label: rangeText(strip),
              short: spanDays(dayKey(sec(strip.from)), dayKey(sec(strip.to)), ' 至 ') };
          });
          tl.set(d ? { states, rows: payload } : null);
          const note = el.querySelector('[data-x="tl-note"]');
          const missed = gapSpans(d?.day);
          // 横带上画着这类的段（比如后台算好的关机），图例就照段写时长，不写“没有这类记录”
          const drawn = new Set(strips.flatMap(st => st.spans.map(([, i]) => states[i]?.id)));
          for (const id of unnoted.keys()) {
            if (drawn.has(id)) continue;
            const vals = el.querySelector(`.vz-legend__item[data-state="${CSS.escape(id)}"] .vz-legend__vals`);
            if (vals) vals.innerHTML = id === 'sleep' && d.summary.sleep_unpaired ? '<span>时长无法确定</span>' : '<span>没有这类记录</span>';
          }
          note.textContent = [sourceReading(d?.day?.recorded_to, d?.blocks?.day),
            missed.total >= 60 && `没测到的时长是电脑没关机、却没采到使用状态的时段（开机后还没采到的那一小会儿也算），不算在用也不算离开（共 ${dur(missed.total)}，${missed.longest <= 120 ? '都是一两分钟以内的零碎空档' : `最长一段 ${dur(missed.longest)}`}）`,
            d?.day?.restart_points?.length ? OFF_NOTE :
              d?.day && d.day.restart_points === null ? '等待系统关机记录补齐' : ''].filter(Boolean).join(' · ');
          note.hidden = !note.textContent;
          if (S.partial(d?.day, 'spans')) el.querySelectorAll('.vz-legend__vals > span').forEach(n => { if (!n.textContent.includes('至少') && !unnoted.has(n.closest('[data-state]')?.dataset.state)) n.append(' · 至少'); });
        } };
      } },
    { key: 'year', name: (d) => {
      const { first, days } = yearDays(d);
      if (!first) return '这一年';
      const [year, month] = first.split('-');
      return `${days.at(-1).day.startsWith(year) ? '' : `${year} 年 `}${Number(month)} 月起`;
    }, pic: '/live/img/s1900-usage-notebook-v1.webp', palette: ['apricot', 'violet'], unavailableText: YEAR_UNAVAILABLE,
      line: () => '',
      build(el) {
        el.innerHTML = `<div class="year-row"><div><div data-x="cal"></div><div class="vz-heat__key" data-x="cal-key" hidden><span class="use-key__part"><span>用得少</span>${[35, 51, 67, 84, 100].map((p) => `<i style="background:color-mix(in srgb, #ce557f ${p}%, #fff)"></i>`).join('')}<span>用得多</span></span><span class="use-key__part"><i class="vz-cal__dot is-zero"></i><span>灰点：那天有记录、没用</span></span><span class="use-key__part"><i class="vz-cal__dot is-none"></i><span>空心圈：那天缺记录，不是没用</span></span></div><p class="use-note" data-x="cal-span"></p></div><div class="year-sum"><div class="year-sum__k">累计在用</div><div class="year-sum__v" data-x="total"></div><div class="year-sum__sub" data-x="best"></div></div></div>`;
        const calHost = el.querySelector('[data-x="cal"]'), cal = block('year', calHost, V.calendar(calHost, {
          unit: '秒', weekdays: ['一', '二', '三', '四', '五', '六', '日'],
          color: value => `color-mix(in srgb, #ce557f ${Math.round(35 + 65 * Math.min(value / 86400, 1))}%, #fff)`,
        }), YEAR_UNAVAILABLE);
        return { set: () => {
          const k = yearDays(usage);
          cal.set(usage?.year ? { days: k.days, unit: '秒' } : null);
          el.querySelector('[data-x="cal-key"]').hidden = !k.days.length;
          const start = k.days[0]?.day, end = k.days.at(-1)?.day, first = k.first;
          U.html(el.querySelector('[data-x="cal-span"]'), !start ? '' : k.history
            ? `${start} 至 ${end}。${first && first !== start ? `最早有记录的是 ${first}，此前没有记录。` : ''}`
            : '旧读数只含部分日期。');
          const yearState = usage?.deferred?.year && usage.blocks?.year?.state;
          const yearFailed = yearState === 'unavailable' || (!U.offline?.() && usage?.blocks?.year?.state === 'unavailable');
          const unread = yearState === 'computing' ? (usage.blocks.year.readStartedAt === null ? U.waitCell() : U.waitWord) : yearFailed ? U.againWord : usage?.year ? '近一年缺可用的使用记录' : missing();
          U.html(el.querySelector('[data-x="total"]'), k.total != null ? `${k.lower ? '<b>至少</b> ' : ''}<span class="year-sum__amount"><b>${Math.round(k.total / 3600)}</b> <small>小时</small></span>` : `<span class="vz-none">${unread}</span>`);
          U.html(el.querySelector('[data-x="best"]'), k.best ? `最长的一天 <span class="live-unit">${k.lower ? '至少 ' : ''}${U.fieldHtml(dur(k.best.value))}</span> · ${U.nowrap(k.best.day)}` : '');
        } };
      } },
    { key: 'days', name: '每天用了多久', palette: ['teal', 'apricot'],
      // 日均只算整天：统计时段起点那天只读到后半天，算进去会把日均拉低。
      line: (d) => {
        const days = daysForView(d)?.slice(-8, -1).filter(x => x.active != null && !cutStart(d, x.day));
        if (!days?.length) return '';
        const span = `${spanDays(days[0].day, days.at(-1).day)} ${days.length}`;
        const avg = dur(days.reduce((s, x) => s + x.active, 0) / days.length);
        return lowerRows(days, 'active') ? `${span} 天有记录，日均至少 ${avg}（部分时段缺测）` : `${span} 个整天日均 ${avg}`;
      },
      build(el) {
        el.innerHTML = `<div class="use-two use-days"><div><div data-x="days"></div><p class="use-compare-key" data-x="days-key"></p></div><div><div data-x="cmp"></div><p class="use-compare-key" data-x="cmp-key"></p></div></div>`;
        const days = V.bars(el.querySelector('[data-x="days"]'), { title: '每天的在用时长', ceil: 24 * 3600, axisStep: 6 * 3600, labelWidth: 34, series: [{ id: 'active', label: '在用', hue: IN_USE_HUE }] });
        // 右图每根柱是一天：浅色是上周同一天，深色是这一天；图例的数随指着的那一天变，不是 7 天合计。
        const cmp = V.bars(el.querySelector('[data-x="cmp"]'), { title: '近 7 天每天和上周同一天比', ceil: 24 * 3600, axisStep: 6 * 3600, series: [{ id: 'last', label: '上周同一天', hue: LAST_WEEK_HUE }, { id: 'this', label: '当天', hue: IN_USE_HUE }] });
        return { set: () => {
          const list = comparisonDays(usage), key = el.querySelector('[data-x="cmp-key"]');
          const cutoff = comparisonCutoff(usage, list);
          renderDays(usage, days, cmp, list, cutoff);
          const first = daysForView(usage)?.[0], cut = first && cutStart(usage, first.day);
          U.html(el.querySelector('[data-x="days-key"]'), `<span><i style="--c:${IN_USE_HUE}"></i>在用时长</span>`
            + (cut ? `<span>${esc(shortDay(first.day))} 从 ${esc(hm(cut))} 算起（${esc(sp(usage?.window?.label || rangeLabel()))}的起点）</span>` : ''));
          key.hidden = list.length < 14;
          if (!key.hidden) U.html(key, [['上周同一天', list.slice(-14, -7), LAST_WEEK_HUE], ['当天', list.slice(-7), IN_USE_HUE]]
            .map(([name, rows, hue]) => `<span><i style="--c:${hue}"></i>${name} ${spanDays(rows[0].day, rows.at(-1).day)}</span>`).join('')
            + `<span>每根柱是一天，不是 7 天合计</span>`
            + (cutoff ? `<span>今天只算到 ${esc(hm(cutoff))}，上周同一天按全天算</span>` : ''));
        } };
      } },
    { key: 'where', name: '用在哪', pic: '/live/img/s1900-usage-apps-v1.webp', palette: ['blue', 'teal'],
      line(d) {
        const c = d?.categories?.slice().sort((a, b) => b.seconds - a.seconds)[0], label = c && sp(c.label || CAT[c.id] || c.id);
        const total = d?.categories?.reduce((s, x) => s + x.seconds, 0);
        const share = c && total ? lowerRows(d.categories, 'seconds') ? `${label} ${read(c, 'seconds')}` : `${Math.round(c.seconds / total * 100)}% 的时间在${label}` : '';
        const dates = whereRange(d, 'categories');
        return [share, dates && `${dates}（北京时间）`].filter(Boolean).join(' · ');
      },
      build(el) {
        el.innerHTML = `<div class="use-where">
          <p class="use-note" data-x="where-lag" hidden></p>
          <div data-x="share"></div>
          <div><p class="use-two__k">哪个程序在前台最久<small>只算在用的时候，键鼠静止不算</small></p><p class="use-note" data-x="apps-dates" hidden></p><div data-x="apps"></div></div>
          <div class="use-windows"><p class="use-two__k" data-x="titles-heading">窗口标题排行</p><p class="use-note" data-x="titles-dates" hidden></p><div data-x="titles"></div><div data-x="titles-veil" hidden></div></div>
        </div>`;
        const shareHost = el.querySelector('[data-x="share"]'), appHost = el.querySelector('[data-x="apps"]'), titleHost = el.querySelector('[data-x="titles"]');
        const titlesHeading = el.querySelector('[data-x="titles-heading"]'), titlesVeil = el.querySelector('[data-x="titles-veil"]');
        const shareOpts = { center: '应用使用时长' }, share = block('categories', shareHost, V.share(shareHost, shareOpts));
        // 避免逐条入场反复测布局。窗口标题可有上千条，沿用分批展开。
        const apps = block('apps', appHost, V.rank(appHost, { mark: true, animate: false, trailing: rankTrailing }));
        const titles = block('titles', titleHost, V.rank(titleHost, { show: 24, batch: 100, animate: false, trailing: rankTrailing,
          more: count => `展开（还有 ${count} 条）` }));
        const markShare = () => {
          shareHost.querySelectorAll('.vz-share__pct').forEach(pct => { if (pct.textContent === '0%') pct.textContent = '<1%'; });
          if (!lowerRows(usage?.categories, 'seconds')) return;
          shareHost.querySelectorAll('.vz-share__row').forEach((el) => { const c = usage.categories.find((c) => c.id === el.dataset.id); U.html(el.querySelector('.vz-share__v'), U.fieldHtml(read(c, 'seconds'))); el.querySelector('.vz-share__pct').hidden = true; });
          const known = usage.categories.filter((c) => c.seconds != null), total = known.length ? known.reduce((n, c) => n + c.seconds, 0) : null;
          U.html(shareHost.querySelector('.vz-share__mid'), `<em>${total == null ? (U.offline?.() ? '' : esc(missing(usage?.blocks?.categories))) : `至少 ${U.fieldHtml(dur(total))}`}</em><span>已读到的时长</span>`);
        };
        shareHost.addEventListener('pointerover', markShare); shareHost.addEventListener('pointerleave', markShare);
        return { set: () => {
          const d = usage;
          const lag = el.querySelector('[data-x="where-lag"]');
          lag.textContent = foregroundLag(d, d?.blocks?.categories?.window?.to);
          lag.hidden = !lag.textContent;
          for (const key of ['apps', 'titles']) {
            const node = el.querySelector(`[data-x="${key}-dates"]`), dates = whereRange(d, key);
            node.hidden = !dates || dates === whereRange(d, 'categories');
            node.textContent = dates;
          }
          shareOpts.center = `应用使用时长${upTo(d?.blocks?.categories?.window?.to ?? d?.blocks?.categories?.at)}`;
          share.set(d?.categories ? d.categories.map((c) => ({ id: c.id, label: c.label || CAT[c.id] || c.id, value: c.seconds, hue: catHue(c.id) })) : null);
          shareHost.querySelectorAll('.vz-share__name').forEach(el => {
            if (el.textContent.includes('远程') && !el.firstElementChild) el.innerHTML = window.LiveWords(el.textContent, /远程/g);
          });
          markShare();
          const programs = U.mergePrivateRows(appRows(d), { value: r => r.private_value, kind: viewer });
          apps.set(rankPercent(programs, lowerRows(d?.apps, 'seconds')));
          const ownerTitlesTag = d && viewer === 'owner'
            ? U.visitorLabel(d.blocks?.titles, 'title', '窗口标题', viewer) || U.visitorHiddenTag('这里的窗口标题，只看到条数', '', viewer)
            : '';
          U.html(titlesHeading, `窗口标题排行${ownerTitlesTag ? ` ${ownerTitlesTag}` : ''}`, false);
          if (viewer === 'public') {
            const tb = d?.blocks?.titles;
            const titleCount = Number.isSafeInteger(d?.window_title_count) && d.window_title_count >= 0 ? d.window_title_count : null;
            const waitingOrUnavailable = !d || (titleCount === null && !tb?.hidden_block
              && (d.titles == null || tb?.state === 'computing' || tb?.state === 'unavailable' || (U.offline?.() && tb?.cached === false)));
            if (waitingOrUnavailable) {
              titlesVeil.hidden = true;
              U.html(titlesVeil, '', false);
              titleHost.hidden = false;
              titles.set(null);
            } else if (titleCount === 0) {
              titlesVeil.hidden = true;
              U.html(titlesVeil, '', false);
              titleHost.hidden = false;
              titles.set([]);
            } else {
              titleHost.hidden = true;
              titles.set([]);
              titlesVeil.hidden = false;
              U.html(titlesVeil, U.visitorBlock('窗口标题', { count: titleCount, unit: '个' }), false);
            }
          } else {
            titlesVeil.hidden = true;
            U.html(titlesVeil, '', false);
            titleHost.hidden = false;
            const windows = U.mergePrivateRows(titleRows(d), { value: r => r.private_value, kind: viewer });
            titles.set(rankPercent(windows, lowerRows(d?.titles, 'seconds')));
          }
        } };
      } },
    { key: 'hours', name: '几点在用', pic: '/live/img/head-usage.webp', palette: ['apricot', 'apricot'],
      line(d) {
        const m = d?.hours?.minutes;
        if (!m?.length) return '';
        if (!m.some(row => row?.some(v => v != null))) return '这段时间没有可用的电脑使用记录';
        if (S.partial(d.hours, 'minutes') || d.hours.gaps?.some(row => row.some(Boolean))) return d.hours.gap || '只统计有记录的时段';
        if (d.window?.gap || sec(d.window?.to) - sec(d.window?.from) < 86400) return '';
        const by = Array.from({ length: 24 }, (_, h) => m.reduce((s, r) => s + (r?.[h] || 0), 0));
        const peak = Math.max(...by), top = by.indexOf(peak);
        return peak > 0 && top === by.lastIndexOf(peak) ? `最常在用的是 ${top}:00–${top + 1}:00` : '';
      },
      build(el) {
        el.innerHTML = '<div data-x="heat"></div>';
        const heat = block('hours', el.firstElementChild, V.heatmap(el.firstElementChild, { max: 60, what: '用了', today: true, ramp: 'hue', hue: 'pink' }));
        return { set: () => heat.set(usage?.hours) };
      } },
    { key: 'focus', name: '专注时间', pic: '/live/img/s1900-usage-headphones-v1.webp', palette: ['pink', 'violet'],
      line: () => '',
      build(el) {
        el.innerHTML = `<p class="use-focus-total" data-x="focus-total" hidden></p><p class="use-note" data-x="focus-share" hidden></p>
          <p class="use-note" data-x="focus-min"></p><p class="use-note" data-x="focus-dates" hidden></p>
          <div data-x="track-wrap"><div class="focus-track" data-x="track"></div><div class="use-focus-key" data-x="focus-key"></div>
          <section class="use-focus-list" aria-labelledby="focus-list-heading" hidden><h3 class="use-two__k" id="focus-list-heading">每一段（从新到旧）</h3><ol></ol><button type="button" class="use-focus-more"></button></section></div>
          <section class="use-recent" aria-labelledby="recent-foreground-heading"><h3 class="use-two__k" id="recent-foreground-heading">最近的前台记录</h3><p class="use-note">每次切换到前台各记一条，按开始时间从近到远排列。</p><div data-x="recent"></div><p class="use-note" data-x="rcount" role="status" hidden></p></section>`;
        const recentHeading = el.querySelector('#recent-foreground-heading');
        const recentHost = el.querySelector('[data-x="recent"]');
        const trackWrap = el.querySelector('[data-x="track-wrap"]');
        const track = block('focus', trackWrap, focusView(trackWrap));
        let snapshot = null, pending = null, notice = '';
        const cursorOf = (page) => page?.has_more === true && page.next_cursor || null;
        const recent = block('recent', recentHost, V.rank(recentHost, {
          show: 5, batch: 200, mark: true, bar: false,
          more: (n) => snapshot?.paged ? '展开' : `展开（还有 ${n} 条）`,
          missing: () => snapshot ? '没有可用记录' : '',
          hasMore: () => snapshot?.paged ? !!snapshot.cursor : null,
          remaining: () => Number.isInteger(snapshot?.total) ? snapshot.total - snapshot.count : null,
          onToggle(open) {
            if (open) loadRecent();
            else { notice = ''; cancelRecent(); showRecent(usage); }
          },
          loadMore: loadRecent,
        }));
        function recentRows(d, offset = 0) {
          if (!d?.recent) return null;
          const hues = new Map();
          for (const a of d.apps || []) if (!hues.has(a.name)) hues.set(a.name, catHue(a.category));
          return d.recent.map((r, i) => ({
            key: `recent:${offset + i}`, name: r.app, hue: hues.get(r.app) || catHue(), name_tag: appTag(r), visitor_tag: '',
            get sub() { return [Number.isFinite(Date.parse(r.at)) && recentClock.format(new Date(r.at)), visibleTitle(r), S.partial(r, 'seconds') && r.gap].filter(Boolean).map(sp).join(' · '); },
            get text() { return read(r, 'seconds', n => n >= 60 ? dur(n) : Math.round(n) + ' 秒'); },
          }));
        }
        function renderRecentHeading(d) {
          const tag = !d ? ''
            : viewer === 'owner'
              ? U.visitorLabel(d.blocks?.recent, 'title', '窗口标题', viewer) || U.visitorHiddenTag('前台记录里的窗口标题，只看到程序名、时间和时长', '', viewer)
              : U.visitorPrivateTag('窗口标题仅本人可见', viewer, '窗口标题', '', '访客版不展示前台记录里的窗口标题，只显示程序名、时间和时长。本人版能看到完整窗口标题。');
          U.html(recentHeading, `最近的前台记录${tag ? ` ${tag}` : ''}`, false);
        }
        function cancelRecent() {
          pending?.abort();
          pending = null;
          recent.setBusy?.(false);
        }
        function showRecentNote() {
          const node = el.querySelector('[data-x="rcount"]');
          const total = snapshot?.total;
          const archived = U.offline?.() && snapshot?.data?.recent_page?.has_more === false && snapshot.count < total
            ? `这份数据只带了最新 ${snapshot.count} 条` : '';
          const line = [Number.isInteger(total) ? `所选时段共 ${total.toLocaleString('zh-CN')} 条前台记录` : '', archived, notice].filter(Boolean).join(' · ');
          node.hidden = !line;
          U.html(node, line);
        }
        function showRecent(d) {
          if (snapshot && (!d || snapshot.viewer !== viewer || snapshot.range !== shownRange)) {
            cancelRecent(); recent.close?.(); snapshot = null; notice = '';
          }
          renderRecentHeading(d);
          if (snapshot && recent.isOpen?.()) return;
          setRecent(d);
        }
        function setRecent(d) {
          snapshot = d ? { data: d, viewer, range: shownRange, paged: !!d.recent_page, cursor: cursorOf(d.recent_page),
            total: d.recent_page?.total, count: d.recent?.length || 0 } : null;
          renderRecentHeading(d);
          recent.set(recentRows(d));
          showRecentNote();
        }
        async function loadRecent() {
          let shown = snapshot;
          if (!shown?.cursor || pending || !recent.isOpen()) return;
          const task = pending = new AbortController();
          recent.setBusy(true);
          try {
            const current = () => !task.signal.aborted && snapshot === shown && recent.isOpen() && viewer === shown.viewer;
            const readPage = (limit, cursor) => fetchUsagePart(new URLSearchParams({
              range: shown.range, limit, ...(cursor ? { cursor } : {}),
            }), task.signal);
            const valid = ({ response, packet }) => response.ok && response.headers.get('X-Live-Source') !== 'oss'
              && packet?.viewer?.kind === shown.viewer && Array.isArray(packet.data?.recent) && packet.data?.recent_page;
            let result = await readPage(200, shown.cursor), renewed = false;
            if (!current()) return;
            if (result.response.status === 400 && ['live_invalid_cursor', 'live_invalid_snapshot'].includes(result.packet?.error)) {
              const first = await readPage(5);
              if (!current()) return;
              if (!valid(first)) { notice = `${U.waitMissing(null, '', true)}，可以再试一次`; return; }
              const fresh = usageForView(first.packet.data);
              if (usage && shown.range === shownRange && shown.viewer === viewer) {
                usage.recent = fresh.recent;
                usage.recent_page = fresh.recent_page;
              }
              notice = '记录已更新，已从最新一条重新显示';
              setRecent(fresh);
              shown = snapshot;
              if (!shown.cursor) return;
              renewed = true;
              result = await readPage(200, shown.cursor);
              if (!current()) return;
            }
            if (!valid(result)) {
              notice = `${U.waitMissing(null, '', true)}，可以重试下一批`;
              return;
            }
            const data = result.packet.data;
            const addition = usageForView({ recent: data.recent }).recent;
            shown.cursor = cursorOf(data.recent_page);
            if (Number.isInteger(data.recent_page.total)) shown.total = data.recent_page.total;
            const offset = shown.count;
            shown.count += addition.length;
            recent.append(recentRows({ recent: addition, apps: shown.data.apps }, offset));
            if (!renewed) notice = '';
          } catch {
            if (!task.signal.aborted) notice = `${U.waitMissing(null, '', true)}，可以重试下一批`;
          } finally {
            if (pending === task) {
              pending = null;
              recent.setBusy(false);
              showRecentNote();
            }
          }
        }
        return { set: () => {
          const d = usage;
          renderFocusSummary(el, d);
          track.set(d);
          showRecent(d);
        } };
      } },
  ];
  chapters.splice(1, 0, window.UsageUnion.create(() => usage, () => renderBoard(new Set(['union'])), missing));
  let changedChapters = null;
  for (const chapter of chapters) {
    const build = chapter.build;
    chapter.build = (...args) => {
      const view = build(...args);
      return { set(...next) { if (!changedChapters || changedChapters.has(chapter.key)) view.set(...next); } };
    };
  }
  const calendarViews = new WeakMap();
  function yearDays(d) {
    const row = d?.year;
    if (!row) return { days: [] };
    const history = Array.isArray(row.days), idx = workIdx(), endpoint = d.window?.to;
    const old = calendarViews.get(row);
    if (old?.idx === idx && old.endpoint === endpoint) return old.result;
    const midnight = day => sec(`${day}T00:00:00+08:00`);
    const dayAfter = t => dayStart(t) + 86400;
    let readings, end;
    if (history) {
      end = dayAfter(row.calendar_to ? midnight(row.calendar_to) : sec(row.to || endpoint));
      if (!Number.isFinite(end)) end = dayAfter(midnight(row.days.at(-1)?.day));
      readings = row.days.filter(r => (!row.calendar_from || r.day >= row.calendar_from) && midnight(r.day) < end)
        .map(r => ({ day: r.day, value: r.active ?? null, partial: S.partial(r, 'active'), gap: r.gap }));
    } else if (row.spans?.length && idx >= 0) {
      // 旧包仅能从实际随包附带的状态时段读数。
      const { out, covered } = perDay(row, idx, d.states), to = sec(row.to);
      end = to;
      readings = [...covered].map(([day, observed]) => ({ day, value: out.get(day) || 0,
        partial: S.partial(row, 'spans') || observed < Math.min(midnight(day) + 86400, to) - midnight(day) }));
    }
    const known = readings?.filter(r => r.value != null) || [], first = known[0]?.day;
    // 年度取数口径由接口保留。画面从首个有读数的月份月初铺到读数当天。
    const days = [], byDay = new Map(readings?.map(r => [r.day, r]));
    if (first) for (let t = midnight(first.slice(0, 7) + '-01'); t < end; t += 86400) {
      const day = dayKey(t);
      days.push(byDay.get(day) || { day, value: null });
    }
    const total = known.length ? known.reduce((s, x) => s + x.value, 0) : null;
    const best = known.reduce((b, x) => (!b || x.value > b.value ? x : b), null);
    const result = { days, history, first, total, best, lower: days.some(r => r.value == null || r.partial) };
    calendarViews.set(row, { idx, endpoint, result });
    return result;
  }
  function daysForView(d) {
    if (d?.days?.length) return d.days;
    const states = d?.states || [], active = states.findIndex((s) => s.id === 'work' || s.id === 'active'), away = states.findIndex((s) => s.id === 'away');
    const rows = [d?.year, d?.day].filter((r) => r?.spans?.length), to = sec(d?.window?.to || rows[0]?.to);
    if (!rows.length || !Number.isFinite(to) || active < 0 || away < 0) return d?.days ?? null;
    const sources = rows.map((row) => ({ row, active: perDay(row, active, states), away: perDay(row, away, states) })), last = dayStart(to);
    return Array.from({ length: 14 }, (_, i) => {
      const start = last - (13 - i) * 86400, day = dayKey(start), expected = Math.min(start + 86400, to) - start;
      const source = sources.reduce((a, b) => (b.active.covered.get(day) || 0) > (a.active.covered.get(day) || 0) ? b : a);
      const covered = Math.min(expected, source.active.covered.get(day) || 0), missing = Math.max(0, expected - covered), lower = missing > 0 || S.partial(source.row, 'spans'), gaps = source.active.gaps.get(day) || [];
      const gap = !covered ? `${shortDay(day)} 使用状态${U.collectionText()}` : missing ? `${shortDay(day)} ${gaps.length === 1 && gaps[0][1] - gaps[0][0] === missing ? `${hm(gaps[0][0])}–${hm(gaps[0][1])} ` : ''}使用状态${U.collectionText()}（${dur(missing)}）` : lower ? source.row.gap || '只读到部分使用状态' : null;
      return { day, active: covered ? source.active.out.get(day) || 0 : null, away: covered ? source.away.out.get(day) || 0 : null, q: !covered ? 'unknown' : lower ? 'partial' : 'ok', partial: covered && lower ? ['active', 'away'] : [], gap };
    });
  }
  function comparisonDays(d) {
    const recent = daysForView(d) || [], year = yearDays(d).days;
    const last = recent.at(-1)?.day || year.at(-1)?.day;
    if (!last || !year.length) return recent;
    const end = sec(last + 'T00:00:00+08:00');
    const calendar = new Map(year.map(row => [row.day, row])), daily = new Map(recent.map(row => [row.day, row]));
    return Array.from({ length: 14 }, (_, i) => dayKey(end - (13 - i) * 86400)).flatMap(day => {
      const older = calendar.get(day), current = daily.get(day);
      if (older?.value != null) return [{ day, active: older.value, lower_bound: older.partial, gap: older.gap }];
      return current ? [current] : older ? [{ day, active: null, gap: older.gap }] : [];
    });
  }
  function comparisonCutoff(d, list) {
    const last = list.at(-1), calendar = yearDays(d).days.at(-1);
    const source = calendar?.day === last?.day && calendar?.value != null ? d.year : d?.day;
    const cutoff = sec(source?.recorded_to || source?.to || d?.window?.to);
    return list.length >= 14 && last?.active != null && list.at(-8)?.active != null &&
      Number.isFinite(cutoff) && dayKey(cutoff) === last.day && last.day === dayKey(Date.now() / 1000) ? cutoff : null;
  }
  function renderDays(d, days, cmp, compared, cutoff) {
    const list = daysForView(d);
    const recent = list || [];
    const last = recent.at(-1);
    const label = (x) => {
      const l = V.dayLabel(x.day), today = x.day === dayKey(Date.now() / 1000), lastRead = d?.day?.recorded_to, cut = cutStart(d, x.day);
      return { text: today ? '今天' : x.day.slice(-2), sub: l.wd, title: (today ? '今天' : l.md) + (cut ? ` · ${hm(cut)} 起` : '') + (x === last && lastRead ? ` · ${sourceReading(lastRead, d?.blocks?.day)}` : '') };
    };
    days.set(list ? { labels: recent.map(label), values: { active: recent.map((x) => x.active ?? null), away: recent.map((x) => x.away ?? null) }, quality: { active: recent.map((x) => S.partial(x, 'active') ? 'partial' : null), away: recent.map((x) => S.partial(x, 'away') ? 'partial' : null) }, notes: { active: recent.map((x) => S.partial(x, 'active') || x.active == null ? x.gap : null), away: recent.map((x) => (S.partial(x, 'away') || x.away == null) && !S.partial(x, 'active') && x.active != null ? x.gap : null) } } : null);
    if (compared.length < 14) {
      const known = compared.filter(day => day.active != null).length;
      cmp.set({ labels: [] }); cmp.wait(known ? `已有 ${known} 天在用时长，凑不齐两组 7 天` : '每日在用时长待补，凑不齐两组 7 天');
      return;
    }
    const now = compared.slice(-7), prev = compared.slice(-14, -7);
    cmp.set({
      labels: now.map((x, i) => {
        const l = V.dayLabel(x.day), today = x.day === dayKey(Date.now() / 1000), before = V.dayLabel(prev[i].day).md;
        return { text: today ? '今天' : l.wd, sub: today ? l.wd : x.day.slice(-2),
          title: today && cutoff ? `今天截至 ${hm(cutoff)} · 对上${l.wd}（${before}）全天` : today ? `今天 · 对上${l.wd}（${before}）` : `${l.md} ${l.wd} · 对上${l.wd}（${before}）` };
      }),
      values: { this: now.map((x) => x.active ?? null), last: prev.map((x) => x.active ?? null) },
      quality: { this: now.map((x) => S.partial(x, 'active') ? 'partial' : null), last: prev.map((x) => S.partial(x, 'active') ? 'partial' : null) }, notes: { this: now.map((x) => S.partial(x, 'active') || x.active == null ? x.gap : null), last: prev.map((x) => S.partial(x, 'active') || x.active == null ? x.gap : null) },
    });
  }
  const focusMinutes = d => (d?.focus_rule?.min_seconds ?? FOCUS_MIN_SECONDS) / 60;
  const focusDuration = (seconds, compact = false) => {
    const minutes = Math.round(seconds / 60), rest = minutes % 60;
    const text = minutes >= 6000 && rest ? `${Math.floor(minutes / 60)} 小时 ${rest} 分钟` : dur(seconds);
    return compact ? text?.replaceAll(' ', '').replace('分钟', '分') : text;
  };
  const focusColor = category => category === 'ai' ? '#F7C858' : V.hues[catHue(category)] || catHue(category);
  const focusAppKey = name => sp(name).replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
  const focusChartNames = new Map([['Google Chrome', 'Chrome'], ['Claude 桌面端', 'Claude']]);
  function renderFocusSummary(el, d) {
    const { summary: s, focus_rule: rule, focus_window: window } = d || {};
    const set = (key, markup) => {
      const node = el.querySelector(`[data-x="focus-${key}"]`);
      node.hidden = !markup;
      U.html(node, markup, false);
    };
    set('total', s?.focus_count == null || s.focus == null ? '' :
      `${esc(read(s, 'focus_count', String))} 段 · 共 <strong>${esc(read(s, 'focus', focusDuration))}</strong>`);
    const longest = s?.focus_longest == null ? '' : `最长一段 ${read(s, 'focus_longest', focusDuration)}`;
    const active = s?.active != null && s.focus != null ? `键鼠活跃 ${read(s, 'active')}，专注按整段计时，含段内短暂停顿` : '';
    set('share', esc([active, longest].filter(Boolean).join(' · ')));
    set('min', esc(!rule ? `同一应用连续在前台至少 ${FOCUS_MIN_SECONDS / 60} 分钟，算作一段。` :
      `${rule.switching_breaks ? '同一个程序一直在前台' : '一直在操作电脑'}、中间离开不超过 ${rule.break_idle_seconds / 60} 分钟算没断，连续满 ${focusMinutes(d)} 分钟记一段；${rule.switching_breaks ? '切到别的程序就断。' : '在 Claude 和 Chrome 之间来回切不算断。'}`));
    const dates = rangeText(window), range = shownRange === '30d' ? '近 30 天' : '近 72 小时';
    set('dates', dates ? esc(`${[dates, foregroundLag(d, window.to)].filter(Boolean).join(' · ')}（${range}）`) : '');
  }

  function focusView(host) {
    const chart = host.querySelector('.focus-track'), key = host.querySelector('.use-focus-key');
    const list = host.querySelector('.use-focus-list'), items = list.querySelector('ol'), more = list.querySelector('button');
    let rows = [], count, visible = 5, audience, range;
    let pinned = null, tip = null;
    function showList() {
      list.hidden = !rows.length;
      U.html(items, rows.slice(0, visible).map(row => `<li><i style="--c:${row.color}" aria-hidden="true"></i>
        <span class="focus-list__time">${row.date} ${row.time}</span><span>${row.programHtml}</span><b>${esc(row.duration)}</b></li>`).join(''), false);
      more.hidden = visible >= rows.length;
      more.textContent = `再显示 5 段（共 ${count} 段）`;
    }
    more.addEventListener('click', () => { visible += 5; showList(); });
    const pillOf = event => event.target.closest('.focus-track__open')?.parentElement;
    function showTip(pill) {
      if (!tip) return;
      tip.hidden = !pill;
      if (!pill) return;
      const row = rows[pill.dataset.segment], rect = pill.getBoundingClientRect(), base = chart.getBoundingClientRect();
      tip.textContent = row.detail;
      tip.style.left = `${Math.min(rect.left - base.left, Math.max(0, base.width - tip.offsetWidth))}px`;
      tip.style.top = `${rect.bottom - base.top + 5}px`;
    }
    function select(pill) {
      pinned?.querySelector('button').setAttribute('aria-pressed', 'false');
      pinned = pill;
      pinned?.querySelector('button').setAttribute('aria-pressed', 'true');
      showTip(pill);
    }
    chart.addEventListener('pointerover', event => { if (!pinned) showTip(pillOf(event)); });
    chart.addEventListener('pointerout', () => { if (!pinned) showTip(null); });
    chart.addEventListener('click', event => {
      const pill = pillOf(event);
      if (pill) select(pinned === pill ? null : pill);
    });
    document.addEventListener('click', event => { if (!pillOf(event)) select(null); });
    chart.addEventListener('keydown', event => { if (event.key === 'Escape') select(null); });
    function fitLabels() {
      const month = chart.classList.contains('is-month');
      const fits = Array.from(chart.querySelectorAll('.focus-track__pill'), pill => {
        const labels = [...pill.querySelectorAll('.focus-track__label')];
        const width = pill.getBoundingClientRect().width;
        // 月图略过 4px 以下没有标签的跨日尾片，主色块仍可看整段提示。
        const omit = month && labels.length === 0 && width < 4;
        const label = labels.find(label => label.getBoundingClientRect().width <= width);
        const badge = pill.querySelector('.focus-track__longest');
        const edge = pill.nextElementSibling?.offsetLeft ?? pill.parentElement.clientWidth;
        const beside = badge && width >= badge.offsetWidth && edge - pill.offsetLeft - width >= badge.offsetWidth + 4;
        return { pill, label, badge, beside, omit };
      });
      for (const { pill, label, badge, beside, omit } of fits) {
        pill.classList.toggle('is-omitted', omit);
        pill.querySelector('.focus-track__label.is-fit')?.classList.remove('is-fit');
        label?.classList.add('is-fit');
        badge?.classList.toggle('is-beside', beside);
      }
      if (pinned?.classList.contains('is-omitted')) select(null);
      else if (pinned) showTip(pinned);
    }
    new ResizeObserver(fitLabels).observe(chart);
    document.fonts.ready.then(fitLabels);
    return { set(d) {
      if (viewer !== audience || shownRange !== range) {
        visible = 5;
        audience = viewer;
        range = shownRange;
        select(null);
      }
      const apps = new Map((d?.apps || []).map(a => [focusAppKey(a.name), a]));
      const label = item => U.visitorLabel(item, ['$', 'name'], '这个程序名', viewer);
      rows = (d?.focus || []).map((f, id) => {
        const category = (f.programs.length && apps.get(focusAppKey(f.programs[0].name))?.category) || 'other';
        const names = f.programs.map(p => sp(p.name));
        const tags = f.programs.map(p => label(p) || (viewer === 'owner' ? label(apps.get(focusAppKey(p.name))) : ''));
        const programHtml = (name, i) => `<span class="focus-program">${esc(name)}${tags[i]}</span>`;
        const trackPrograms = names.slice(0, 2).map(name => focusChartNames.get(name) ?? name).map(programHtml);
        const a = sec(f.from), b = sec(f.to), time = `${hm(a)}–${hm(b)}`;
        const duration = read(f, 'seconds', n => names.length ? focusDuration(n, true) : `${n}秒`);
        return { id, a, b, category, color: focusColor(category), date: md(a), time, duration,
          programHtml: names.map(programHtml).join('、'), trackPrograms,
          detail: [names.join('、'), time, duration].filter(Boolean).join(' · ') };
      });
      count = d?.summary?.focus_count ?? rows.length;
      showList();
      const categories = new Set(rows.map(row => row.category));
      U.html(key, [...categories].map(c => `<span><i style="--c:${focusColor(c)}"></i>${U.fieldHtml(CAT[c] || c, { name: '应用分类', place: 'label' })}</span>`).join(''), false);
      const longest = d?.focus?.findIndex(row => row.seconds === d?.summary?.focus_longest) ?? -1;
      chart.classList.toggle('is-month', range === '30d');
      const winFrom = sec(d?.focus_window?.from), winTo = sec(d?.focus_window?.to), curYear = dayKey(Date.now() / 1000).slice(0, 4);
      chart.classList.toggle('is-cross-year', Number.isFinite(winFrom) && Number.isFinite(winTo) &&
        (dayKey(winFrom).slice(0, 4) !== curYear || dayKey(winTo).slice(0, 4) !== curYear));
      const markup = renderTrack(d, rows, longest);
      if (chart._html !== markup) {
        const picked = pinned?.dataset.part;
        select(null);
        U.html(chart, markup, false);
        tip = chart.querySelector('.focus-track__tip');
        if (picked) select(chart.querySelector(`[data-part="${picked}"]`));
        fitLabels();
      }
    } };
  }

  function renderTrack(d, rows, longest) {
    const from = sec(d?.focus_window?.from), to = sec(d?.focus_window?.to), day = 86400;
    if (!d?.focus || !(to > from)) return `<p class="vz-wait">${esc(missing(d?.blocks?.focus, d))}</p>`;
    const position = (start, end, midnight) => `left:${(start - midnight) / day * 100}%;width:${(end - start) / day * 100}%`;
    const days = new Map();
    for (let midnight = dayStart(from); midnight < to; midnight += day) {
      days.set(midnight, { line: position(Math.max(from, midnight), Math.min(to, midnight + day), midnight), pills: [] });
    }
    // 按北京时间午夜切开画图，列表仍用整段；同样长时把字放在第一截。
    for (const row of [...rows].reverse()) {
      const parts = [];
      const start = Math.max(from, row.a), end = Math.min(to, row.b);
      for (let a = start; a < end;) {
        const midnight = dayStart(a), b = Math.min(end, midnight + day);
        parts.push({ midnight, a, b });
        a = b;
      }
      const main = parts.reduce((best, p) => !best || p.b - p.a > best.b - best.a ? p : best, null);
      for (const p of parts) {
        const duration = esc(row.duration), allPrograms = row.trackPrograms.join('、');
        const programs = [...new Set([allPrograms, row.trackPrograms[0]])].filter(Boolean);
        const labels = p === main ? [
          ['full', [allPrograms, row.time, duration].filter(Boolean).join(' · ')],
          ...programs.map(names => ['program-duration', `${names} · ${duration}`]),
          ...programs.map(names => ['program', names]),
          ['duration', duration],
        ] : [];
        days.get(p.midnight).pills.push(`<span class="focus-track__pill"${row.category === 'ai' ? ' data-ai' : ''} data-segment="${row.id}" data-part="${p.a}" style="${position(p.a, p.b, p.midnight)};--c:${row.color}">
          <button type="button" class="focus-track__open" aria-pressed="false" aria-label="${esc(row.detail)}"></button>
          ${labels.map(([form, label]) => `<span class="focus-track__label" data-label="${form}">${label}</span>`).join('')}
          ${p === main && row.id === longest ? '<span class="focus-track__longest">最长</span>' : ''}</span>`);
      }
    }
    return `${[...days].map(([midnight, { line, pills }]) => `<div class="focus-track__row"><time>${md(midnight)}</time>
      <div class="focus-track__plot"><i class="focus-track__line" style="${line}"></i>${pills.join('')}</div></div>`).join('')}
      <div class="focus-track__axis">${[0, 6, 12, 18, 24].map(h => `<span class="focus-track__tick" style="left:${h / 24 * 100}%">${h}:00</span>`).join('')}</div>
      <div class="focus-track__tip" hidden></div>
      ${rows.length ? '' : `<p class="use-note">这段时间没有连续满 ${focusMinutes(d)} 分钟的记录</p>`}`;
  }

  const board = V.board($('board'), { key: 'usage', quiet: true, sync });
  function renderBoard(changed = null, updateTime = false) {
    if (updateTime) {
      board.data({ from: usage?.window?.from, to: usage?.window?.to, series: [] }, false);
    }
    changedChapters = changed;
    const display = rawUsage && { ...rawUsage, groups: rawUsage.groups?.map(g => ['ok', 'green'].includes(g.level) ? { ...g, level: undefined } : g) };
    board.blocks(display, { day: ['summary', 'states', 'day'], year: ['states', 'year'], where: ['categories', 'apps', 'titles'], focus: ['summary', 'focus', 'recent', 'apps'] }, !!U.offline?.());
    board.set(chapters.map((c) => {
      const group = usage?.groups?.find(g => g.key === c.key);
      return { ...group, sourceNotes: false, level: ['ok', 'green'].includes(group?.level) ? undefined : group?.level, key: c.key, name: typeof c.name === 'function' ? c.name(usage) : c.name, pic: c.pic, side: c.side, palette: c.palette, line: usage ? c.line(usage) : '', unavailableText: c.unavailableText, build: c.build };
    }));
    changedChapters = null;
    document.querySelectorAll('[data-gf]').forEach((a) => a.setAttribute('data-needs-pc', ''));
    if (changed?.size === 1 && changed.has('union')) return;
    const { day, year, hours } = usage || {};
    // 质量和说明在各数据块或数据系列上，时间点数组不含这些字段。
    S.finish({ ...usage, days: daysForView(usage), day: day && { ...day, spans: null }, year: year && { ...year, spans: null, days: null },
      hours: hours && { ...hours, minutes: null },
    }, { day: ['summary', 'day'], where: ['categories', 'apps', 'titles'], focus: ['summary', 'focus', 'recent', 'apps'] });
  }

  function ask() {
    if (!usage) return '';
    const s = usage.summary || {};
    const unnoted = stateNotes(usage), stateText = (id, key) => unnoted.has(id) ? '没有这类记录' : read(s, key);
    const said = [headText(usage), s.on != null && `开机 ${read(s, 'on')}`, s.away != null && `人不在 ${read(s, 'away')}`, s.display_off != null && `屏幕关着 ${stateText('screen-off', 'display_off')}`, s.sleep != null && `睡着 ${stateText('sleep', 'sleep')}`,
      usage.apps?.length && `前台记录：${usage.apps.slice(0, 3).map((a) => `${sp(a.name)} ${read(a, 'seconds')}`).join('、')}`].filter(Boolean);
    return `请看实况使用时间${at ? `（${U.time(at)} 的数）` : ''}：${said.join('；')}。请说明现在的情况。`;
  }
  const bar = U.topbar({ ask });

  // 加载中：页头在雾里，数到了由糊变清；电脑不在线、这块又没存下来时页头收成一句话
  const heroRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(1), name: '使用时间' });
  let lit = false, first = true;

  const usageCallbacks = {
    // 读前各章在雾里写“正在读…”（board 管），读完没数才写“还没读到”
    phase(state) {
      if (rangeStatus.textContent && ['ready', 'none', 'gone', 'paused'].includes(state.phase)) rangeStatus.textContent = '';
      if (!rawUsage && state.data == null && !['none', 'gone'].includes(state.phase)) { heroRead.set(state); board.phase(state); }
    },
    data(raw, meta) {
      usageRead = meta;
      if (raw || [200, 204].includes(meta.status)) shownRange = usageRange;
      viewer = meta.viewer.kind; rawUsage = receiveUsageHead(raw, meta);
      drawnOffline = !!U.offline?.();
      usage = usageForView(V.blockData(rawUsage, drawnOffline));
      at = meta.at;
      const gap = $('usage-window-gap'); gap.hidden = !raw?.window?.gap;
      U.html(gap, U.fieldHtml(raw?.window?.gap || '', { name: '统计时段说明' }));
      renderHero(usage);
      renderOdd(usage);
      renderBoard(null, true);
      if (raw && first) { heroRead.done(); first = false; }
      if (!lit) { lit = true; requestAnimationFrame(() => Light.lightUp([hero, ...board.cards(), notices])); }
    },
    link(state) {
      usageRead = state;
      const empty = state.data == null && ['none', 'gone'].includes(state.phase);
      if (empty && shownRange !== usageRange ||
          rawUsage && state.data == null && (state.publicPaused || state.viewer.kind !== viewer)) {
        usageCallbacks.data(null, state.meta);
      }
      updateDeferredUsage(state);
      if (rawUsage && drawnOffline !== state.offline) {
        drawnOffline = state.offline;
        usage = usageForView(V.blockData(rawUsage, drawnOffline));
        renderHero(usage); renderOdd(usage); renderBoard();
      }
      bar?.set(state);
      Light.offline(state.offline);
      if (usage) renderLinks(usage);
      if (!usage && empty) {
        const status = state.meta?.status;
        // 404、410 的通用提示也可能是等数记号，不能再把它画成进度条。
        const text = state.phase === 'gone' || state.offline ? U.offlineCardText()
          : !state.publicPaused && ([408, 429].includes(status) || status >= 500) ? `${rangeLabel(usageRange)}的使用时间${U.againWord}`
          : state.text && !U.isWait(state.text) ? state.text : U.collectionText('使用时间', { read_error: true });
        U.html(part('head'), U.head(text, { lamp: false }));
        heroRead.done(); board.phase(state);
      }
      if (!lit && (state.phase === 'none' || state.phase === 'gone')) { lit = true; requestAnimationFrame(() => Light.lightUp([hero, ...board.cards(), notices])); }
      [hero.querySelector('.card__body'), ...board.cards()].forEach(el => U.blockNote(el, state));
    },
  };
  let deferredUsage = null, recoveryUsed = false, recovery = null;
  const deferredBlocks = {
    day: ['tl', 'day', 'union', 'days'], year: ['cal', 'year', 'days'],
    focus: ['track-wrap', 'focus'], titles: ['titles', 'where'],
  };
  const waitingUsageBlock = (meta) => ['computing', 'unavailable'].includes(meta?.state);
  function stopWatchingBlocks() {
    for (const job of deferredUsage?.jobs || []) {
      job.cancel?.();
      job.cancel = null;
    }
  }
  function clearDeferredUsage() {
    if (deferredUsage) {
      deferredUsage.controller.abort();
      cancelAnimationFrame(deferredUsage.frame);
      stopWatchingBlocks();
    }
    deferredUsage = null;
  }
  function mergeDeferredUsage(state) {
    const data = { ...state.head, blocks: { ...state.head.blocks } };
    for (const job of state.jobs) {
      if (Object.hasOwn(job, 'value')) {
        data[job.block] = job.value;
        if (job.block === 'focus' && job.focusRule) data.focus_rule ??= job.focusRule;
        if (waitingUsageBlock(data.blocks[job.block])) delete data.blocks[job.block];
      } else data.blocks[job.block] = { state: job.failed ? 'unavailable' : 'computing', readStartedAt: job.startedAt ?? null };
    }
    return data;
  }
  function receiveUsageHead(raw, meta) {
    // 新接口用 null 与是否有补取地址区分没有记录和分批读取。
    const blocks = Object.keys(deferredBlocks);
    const skipPublicTitles = meta.viewer?.kind === 'public' && raw?.deferred && Object.hasOwn(raw.deferred, 'titles');
    const empty = blocks.filter(block => raw?.deferred && raw[block] === null &&
      (!Object.hasOwn(raw.deferred, block) || (block === 'titles' && skipPublicTitles)) && waitingUsageBlock(raw.blocks?.[block]));
    if (empty.length || skipPublicTitles) {
      raw = { ...raw, ...(skipPublicTitles && raw.titles == null ? { titles: [] } : {}), blocks: { ...raw.blocks } };
      for (const block of empty) delete raw.blocks[block];
    }
    const jobs = [];
    const prefix = '/computer-access/live/v1/computer/usage?';
    if (raw?.deferred && meta.source !== 'fallback' && !params.has('fixture')) for (const block of blocks) {
      if (block === 'titles' && meta.viewer?.kind === 'public') continue;
      const path = raw.deferred[block];
      if (raw[block] != null || typeof path !== 'string' || !path.startsWith(prefix)) continue;
      const query = new URLSearchParams(path.slice(prefix.length));
      if (query.get('range') !== usageRange || query.get('block') !== block || !query.get('snapshot') || query.has('limit') || query.has('cursor')) continue;
      query.sort();
      jobs.push({ block, query, target: $('board').querySelector(`[data-x="${deferredBlocks[block][0]}"]`) });
    }
    if (!jobs.length) { clearDeferredUsage(); return raw; }
    const snapshots = [...new Set(jobs.map(job => job.query.get('snapshot')))].sort();
    const key = JSON.stringify([meta.viewer.kind, meta.viewer.device, usageRange, snapshots]);
    if (deferredUsage?.key !== key) {
      clearDeferredUsage();
      deferredUsage = { key, viewer, jobs: [], controller: new AbortController(), changed: new Set(), frame: 0 };
    }
    const state = deferredUsage;
    stopWatchingBlocks();
    state.head = raw;
    state.jobs = jobs.map(job => state.jobs.find(old => old.query.toString() === job.query.toString()) || job);
    return mergeDeferredUsage(state);
  }
  function updateDeferredUsage(link) {
    const isRecovery = recovery !== null;
    if (recovery) {
      recovery.answered = true;
      if (recovery.finished) recovery = null;
    }
    const state = deferredUsage;
    if (link.offline) { stopWatchingBlocks(); return; }
    if (link.meta.source !== 'net' || ![200, 304].includes(link.meta.status)) return;
    if (!isRecovery) recoveryUsed = false;
    for (const job of state?.jobs || []) {
      if (job.pending || Object.hasOwn(job, 'value')) continue;
      if (job.failed && isRecovery) continue;
      job.target ||= $('board').querySelector(`[data-x="${deferredBlocks[job.block][0]}"]`);
      if (job.failed || !job.target) loadUsageBlock(state, job);
      else job.cancel ??= U.near(job.target, () => loadUsageBlock(state, job), false, 160);
    }
  }
  function redrawUsageBlock(state, job) {
    for (const key of deferredBlocks[job.block].slice(1)) state.changed.add(key);
    state.frame ||= requestAnimationFrame(() => {
      state.frame = 0;
      rawUsage = mergeDeferredUsage(state);
      usage = usageForView(V.blockData(rawUsage, !!U.offline?.()));
      renderHero(usage);
      renderOdd(usage);
      renderBoard(state.changed);
      state.changed.clear();
    });
  }
  async function loadUsageBlock(state, job) {
    if (job.pending || Object.hasOwn(job, 'value')) return;
    job.pending = true;
    job.failed = false;
    job.startedAt = Date.now();
    redrawUsageBlock(state, job);
    let invalidSnapshot = false;
    try {
      const { response, packet } = await fetchUsagePart(job.query, state.controller.signal);
      const data = packet?.data;
      if (response.ok && response.headers.get('X-Live-Source') !== 'oss' && packet?.viewer?.kind === state.viewer
          && data?.block === job.block && Object.hasOwn(data, 'value')) {
        job.value = data.value;
        if (job.block === 'focus') job.focusRule = data.focus_rule;
      }
      else {
        job.failed = true;
        invalidSnapshot = response.status === 400 && packet?.error === 'live_invalid_snapshot';
      }
    } catch { job.failed = true; }
    job.pending = false;
    if (state !== deferredUsage || !state.jobs.includes(job)) return;
    redrawUsageBlock(state, job);
    if (invalidSnapshot && !recoveryUsed) {
      recoveryUsed = true;
      const attempt = recovery = { answered: false, finished: false };
      // 从历史返回时 get 可能先交缓存，之后才发来这次重读的 link。
      window.Live.get('computer/usage', usageQuery()).then(() => {
        attempt.finished = true;
        if (recovery === attempt && attempt.answered) recovery = null;
      }, () => {
        if (recovery === attempt) recovery = null;
      });
    }
  }
  let usageRange = '72h', usageWatch = null, rangeGeneration = 0;
  const usageQuery = () => ({ range: usageRange, limit: 5 });
  function watchUsage() {
    usageWatch?.stop();
    const generation = ++rangeGeneration;
    usageWatch = window.Live.watch('computer/usage', usageQuery(), Object.fromEntries(Object.entries(usageCallbacks).map(([key, fn]) => [key, (...args) => { if (generation === rangeGeneration) fn(...args); }])));
  }
  rangePicker.addEventListener('click', (e) => {
    const button = e.target.closest('[data-range]');
    if (!button || button.dataset.range === usageRange) return;
    usageRange = button.dataset.range;
    for (const option of rangePicker.querySelectorAll('[data-range]')) option.setAttribute('aria-pressed', String(option === button));
    const shownAt = usage?.source_at ?? at;
    rangeStatus.innerHTML = rawUsage ? (Number.isFinite(Date.parse(shownAt)) ? `${U.date(shownAt)} ${U.time(shownAt)} 的数` : '') : U.waitCell();
    clearDeferredUsage();
    recoveryUsed = false;
    recovery = null;
    watchUsage();
  });
  U.onBeijingDayChange(() => {
    if (!usage) return;
    renderHero(usage);
    renderBoard();
  });
  watchUsage();
  if (!rawUsage) {
    renderBoard();
    board.phase(usageRead || { phase: 'wait' });
  }

  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
