// 手机二层沿用电脑页 board；示意数和真接口走同一渲染，缺数不当 0。
(() => {
  'use strict';
  const U = window.LiveUI, V = window.LiveViz, C = window.LiveChart, Light = window.LiveLight, { esc, sp } = U;
  const bjDay = t => { if (typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t)) return t; const n = typeof t === 'number' ? t : Date.parse(t); return Number.isFinite(n) ? new Date(n + 8 * 3600000).toISOString().slice(0, 10) : ''; }, isTodayDay = t => { const d = bjDay(t); return !!d && d === bjDay(Date.now()); }, showDay = t => { const d = bjDay(t); return !d ? U.date(t) : d.slice(0, 4) === bjDay(Date.now()).slice(0, 4) ? d.slice(5) : d; }, shortDate = showDay;
  const SIM1_HUE = 'teal';
  U.date = window.LiveChart.date;
  const $ = id => document.getElementById(id), hero = $('hero'), part = k => hero.querySelector(`[data-part="${k}"]`);
  const params = new URLSearchParams(location.search), route = href => href + (params.has('fixture') ? `${href.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}` : '');
  const names = { usage: '手机和电脑的使用记录', network: '上网和流量', collect: '手机的数电脑收全了没有', battery: '电量和温度', storage: '存储和内存', apps: '装了什么、系统' };
  const chartNames = { usage: '用机时间图和应用排行', network: '上网记录和流量图', collect: '采集记录时间带', battery: '电量和温度曲线', storage: '存储占用图', apps: '应用和系统明细' };
  const readingNames = { usage: names.usage, collect: '采集和收件记录', apps: '应用和系统信息' };
  // 图址写全，构建才认得出、换成云端地址（页面里拼出来的地址构建认不出，图收不进产物）
  const groupPics = { usage: '/live/img/s1900-phone-corridor-v1.webp', network: '/live/img/s1900-phone-tower-v1.webp', collect: '/live/img/grp-phone-collect.webp', battery: '/live/img/grp-phone-battery.webp', storage: '/live/img/grp-phone-storage.webp', apps: '/live/img/grp-phone-apps.webp' };
  const palettes = [['violet', 'blue'], ['teal', 'blue'], ['blue', 'violet'], ['pink', 'apricot'], ['apricot', 'violet'], ['violet', 'teal']];
  // 手机和电脑的使用记录（近 24 小时横带、近 7 天叠柱）共用一套状态顺序、名字和颜色（本人 11-24：两张图保持一致、色彩分明）：
  // 手机亮屏用强调绿、电脑在用用青，两台一眼分得开；锁屏浅灰蓝、关机深灰蓝；锁屏是两台共用的一类。
  const USAGE_ORDER = ['on', 'active', 'away', 'no_foreground', 'off', 'sleep', 'shutdown', 'unrecorded', 'pending'];
  const USAGE_HUES = { on: '#00A650', active: 'teal', away: 'apricot', no_foreground: 'blue', off: '#8f9bb3', sleep: 'violet', shutdown: '#3a4459', unrecorded: 'stone', pending: 'teal' };
  const USAGE_LABELS = { no_foreground: '没有前台窗口', pending: '等下一轮传上来' };
  const unrecordedDevices = (phone, computer) => `${[phone && '手机', computer && '电脑'].filter(Boolean).join('、') || '设备'}没记录到`;
  // 断线看随站数据时，“等下一轮”是存那份数据那一刻的说法，电脑关着不会再有下一轮：照实写存的时候还没收到（M1541）
  const ARCHIVED_PENDING = '存这份数据时还没收到';
  const usageRank = id => { const k = USAGE_ORDER.indexOf(id); return k < 0 ? USAGE_ORDER.length : k; };
  let phoneVisitorAt;
  let phone = null, viewer = 'public', done = false, linkOff = '', trafficProject = null, trafficDays = null, trafficDaysWatch = null;
  let trafficOpen = false, trafficPhase, trafficRead, phoneRead, trafficStarted = false;
  const denied = meta => meta?.withdrawn || meta?.publicationRevoked || [401, 403, 410].includes(meta?.status);
  function canReadDays() {
    const project = trafficProject?.viewer === viewer && trafficProject;
    const section = project?.data?.sections?.find(s => s.id === 'traffic' || s.metrics?.some(m => m.id === 'traffic_days30'));
    const row = section?.metrics?.find(m => m.id === 'traffic_days30');
    const traffic = phone?.network?.traffic;
    if (!phone || phoneRead?.publicPaused || denied(phoneRead?.meta || phoneRead) ||
        project?.denied || [project?.data, section, row, traffic].some(chartPrivate)) return false;
    // 流量摘要已到就可按需向明细读口取当下获准的记录，无须等整个项目页。
    return section ? !!row?.expandable : ['ok', 'stale', 'partial'].includes(traffic?.state);
  }
  const ranges = {}, shownRanges = {}, watches = {}, generations = {}, chartStates = {}, chartStarts = {};
  const packs = new Map(), chartDone = new Set(), sync = C.sync(), metric = id => phone?.metrics?.find(m => m.id === id);
  // 装卸和采集次数变旧时 q 会改成 stale，统计期内仍有空档要看这一项自己的 partial。
  const isPartial = (o, key) => (o?.id === 'changes7_count' || o?.id === 'runs24h') && key === 'value' ? atLeast(o)
    : o?.lower_bound === true || o?.at_least === true || o?.q === 'partial' && (o.partial == null || o.partial.includes(key));
  const pcOffline = () => !!linkOff || !!U.offline?.(), unread = (waiting = false) => pcOffline() ? '' : !done || waiting ? U.waitWord : pendingRead(), missing = '这块没存下来，连上后补上。';
  const networkTotals = ['sim_seconds', 'network_switches'];
  const noNetworkCoverage = id => networkTotals.includes(id) && metric(id)?.coverage?.observed_s === 0;
  const pendingRead = (state = phoneRead, reason = '', failed = state?.readFailed) => pcOffline() ? missing : U.waitMissing(state?.nextAt, reason, failed);
  const networkCoverageNote = id => pendingRead(phoneRead, metric(id)?.gap);
  // 流量柱图图例：电脑断开时图上是断开前的读数，这一格断开前就没有记录；写明原因，不留空白。
  const trafficMissing = () => pcOffline() ? '电脑断开前没有记录' : '这天没有可用的流量读数';
  const lowerText = (o, key, text) => o?.[key] != null && isPartial(o, key) && !/^不到/.test(sp(text)) ? `至少 ${sp(text)}` : sp(text);
  // 页顶大字和插画上的读数：只统计了一部分时写“至少”，跟实况首页手机卡同一个条件（l1.js isLower：标了 lower_bound／at_least，或 partial 里列了这一项，没给列表时看 q）；读数旧了（q 为 stale）也照样写。下面各组的大数仍照 isPartial（M1634）
  const atLeast = m => [m, m?.value].some(x => x?.lower_bound === true || x?.at_least === true || x?.isPartial === true) || (Array.isArray(m?.partial) ? m.partial.includes('value') : m?.q === 'partial');
  const topReading = id => { const text = reading(id), n = val(id); return n != null && typeof n !== 'object' && atLeast(metric(id)) && !/^(?:至少|不到)/.test(sp(text)) ? `至少 ${sp(text)}` : text; };
  const val = id => { if (noNetworkCoverage(id)) return null; const m = metric(id), b = V.blockState(m, pcOffline()); return isPartial(m, 'value') && typeof m.value === 'number' ? m.value : b?.empty || b?.wait || typeof m?.value === 'string' && !m.value.trim() ? null : m?.value ?? null; };
  const fh = (value, name = '手机', place = 'body') => U.fieldHtml(value, { name, place, kind: viewer });
  const readValue = id => typeof val(id) === 'object' && val(id) != null ? val(id) : reading(id);
  const readHtml = (id, name) => fh(readValue(id), name);
  const stampValue = value => value && typeof value === 'object' ? value : stamp(value);
  const stampHtml = value => fh(stampValue(value), '时间');
  const batteryAt = () => {
    const reading = metric('battery'), at = reading?.source_at ?? reading?.at;
    return Number.isFinite(Date.parse(at)) ? stamp(at) : '';
  };
  const formattedHtml = (raw, text, name) => fh(raw && typeof raw === 'object' ? raw : text, name);
  // 先认结构标记，再认占位字（“〈哪一样〉仅本人可见”，和旧的两种写法）。
  const marked = value => !!(value && typeof value === 'object' && (value.hidden || value.hidden_block || viewer === 'public' && (value.visibility === 'owner' || value.public === 'owner'))) || /(?:仅本人可见|可信设备可见|正在换说法)$/.test(sp(value));
  const nameMark = (label, values) => { const v = values?.find(marked); return v ? U.fieldHtml(v, { name: label, place: 'body', kind: viewer }) : ''; };
  const markNote = (label, values) => { const mark = nameMark(label, values); return mark ? `<p class="use-note">${mark}</p>` : ''; };
  function markBelow(host, mark) { if (!host._privateNote) { host._privateNote = document.createElement('p'); host._privateNote.className = 'use-note'; host.after(host._privateNote); } U.html(host._privateNote, mark); host._privateNote.hidden = !mark; }
  const metricLabel = (m, key) => nightText(m?.id, marked(m?.label) ? figures[key]?.find(([id]) => id === m.id)?.[1] || names[key] : sp(m?.label));
  const bytes = n => n != null && typeof n === 'object' ? sp(n) : C.value(n, 'B') ?? unread();
  function trafficLimit(l) {
    const sim = formattedHtml(l.sim, sp(l.sim).toUpperCase(), 'SIM 卡');
    const limit = formattedHtml(l.limit, bytes(l.limit), '系统流量限额');
    const reset = l.reset_day ? ` · 每月 ${fh(l.reset_day, '流量重置日')} 日重置` : '';
    const partial = l.q === 'partial' || l.partial?.includes('remaining');
    const unknown = () => fh(l.gap && !sp(l.gap).includes('剩余数只是上限') ? l.gap : '未读到本账期系统限额用量', '用量说明');
    const usage = l.q === 'unknown' ? unknown()
      : l.exceeded_bytes > 0 ? `已超额 ${partial ? '至少 ' : ''}${formattedHtml(l.exceeded_bytes, bytes(l.exceeded_bytes), '超额流量')}`
      : l.remaining == null ? unknown()
      : `本账期${partial ? '最多还剩' : '还剩'} ${formattedHtml(l.remaining, bytes(l.remaining), '剩余流量')}`;
    return `<p class="use-note">${sim} 系统流量限额 ${limit} · ${usage}${reset}</p>`;
  }
  const temperature = n => n == null ? unread() : typeof n === 'number' ? `${Number(n.toFixed(1))}℃` : sp(n);
  const stamp = t => t && typeof t === 'object' ? sp(t) : t ? `${showDay(t)} ${U.time(t)}` : unread();
  const humanText = text => window.LiveWait.hasAgainMark(text) ? text : sp(sp(text ?? (pcOffline() ? missing : unread())).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, stamp).replace(/\b\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?\b/g, t => t.includes(' ') ? stamp(t.replace(' ', 'T') + '+08:00') : showDay(t)));
  function nightText(id, text) {
    if (id !== 'night_gap' || typeof text !== 'string') return text;
    // 旧包的 at 是手机执行时刻，不能据此推算哪一夜。
    const end = Date.parse(metric(id)?.period_date), dated = Number.isFinite(end);
    if (dated && !pcOffline() && isTodayDay(end)) return text;
    const start = dated ? showDay(end - 86400000) : '';
    return text.replaceAll('昨夜', dated ? `${start} 夜间` : '夜间')
      .replace('昨晚', dated ? ` ${start}` : '晚上').replace(/今早|今天早上/, dated ? ` ${showDay(end)} 早上` : '次日早上');
  }
  function reading(id) {
    const m = metric(id), n = val(id);
    if (n == null) {
      const reason = U.collectionText('', m);
      if (/^(?:不适用|未登记)$/.test(reason)) return reason;
      if (phone?.presence?.state === 'offline') return '手机离线，没有留存读数';
      if (noNetworkCoverage(id)) return networkCoverageNote(id);
      return !done || m?.q === 'warming' ? unread(true) : pendingRead(phoneRead, nightText(id, m?.gap || (U.isWait(reason) ? '' : reason)), phoneRead?.readFailed || U.isAgain(reason));
    }
    if (typeof n === 'object') return sp(n);
    const text = m.unit === 'B' ? bytes(n) : m.unit === '℃' ? temperature(n) : m.unit === 's' ? V.dur(n) : typeof n === 'number' ? C.value(n, m.unit) : sp(n);
    return lowerText(m, 'value', sp(text));
  }
  function netText() { const kind = val('net_kind'); return kind == null ? unread() : kind === 'wifi' ? `Wi-Fi${val('ssid') != null ? ` ${sp(val('ssid'))}` : ''}` : kind === 'none' ? '没网' : `${sp(kind).toUpperCase()}${val('carrier') ? ` ${sp(val('carrier'))}` : ''}`; }
  function readingDay(id, archived = pcOffline(), m = metric(id), unknown = '上次') {
    const at = [m?.period_date, m?.coverage?.from, m?.source_at, m?.at].find(t => Number.isFinite(Date.parse(t)));
    if (archived) {
      const stamp = U.archiveStamp(at, 'date');
      return stamp ? `${stamp} ` : unknown;
    }
    if (!at) return unknown;
    return typeof isTodayDay === 'function' ? (isTodayDay(at) ? '今天' : `${showDay(at)} `) : U.date(at) === U.date(Date.now()) ? '今天' : `${U.date(at)} `;
  }
  function networkDay(id) {
    return networkPrivate(metric(id)) ? '' : readingDay(id).trim();
  }
  function usagePeriod(row, peer) {
    if (row?.basis === 'last_7_calendar_days' || row?.basis !== 'today' && shownRanges.usage === '7d') return '近 7 天';
    if (!row) return '';
    // 分类和排行取自同一用机图包，主卡独立刷新，不借主卡日期给旧图。
    return readingDay(row.id, pcOffline(), row, '') || (peer && peer.basis !== 'last_7_calendar_days' ? readingDay(peer.id, pcOffline(), peer, '') : '');
  }
  function usageDay() {
    const visible = figures.usage.map(([id]) => metric(id)).filter(m => m && !chartPrivate(m) && Number.isFinite(val(m.id)));
    if (!visible.length) return '';
    return visible.map(m => readingDay(m.id, pcOffline(), m, '')).find(Boolean) || readingDay('usage', pcOffline(), { at: phone?.usage_at }, '');
  }
  function datedReadingText(m, text) {
    if (!m || chartPrivate(m) || typeof text !== 'string' || !text.startsWith('今天')) return text;
    const usage = figures.usage.some(([id]) => id === m.id);
    if (!usage && !['charges_today', 'max_temp', ...networkTotals].includes(m.id)) return text;
    return (readingDay(m.id, pcOffline(), m, '') || (usage ? usageDay() : '')) + text.slice(2);
  }
  function headText(d) {
    // 和实况首页手机卡同一套说法（主持 11-26 定）：调试连接和 Tailscale 都找不到手机才叫离线，只有调试连接断叫“电脑连不上手机”
    const at = value => Number.isFinite(Date.parse(value)) ? `${!isTodayDay(value) ? `${showDay(value)} ` : ''}${U.time(value)}` : '';
    if (d?.presence?.state === 'offline') return at(d.offline_since) ? `手机 ${at(d.offline_since)} 起离线` : '手机离线';
    if (d?.state === 'offline') return `电脑连不上手机${at(d.offline?.since) ? ` · ${at(d.offline.since)} 起` : ''}`;
    const screenOn = val('screen_on');
    const primary = screenOn == null && (d?.metrics || []).find(m => typeof val(m.id) === 'number');
    if (screenOn != null) return `${usageDay()}亮屏 ${topReading('screen_on')}`;
    if (primary) return `${marked(primary.label) ? ({unlocks:'解锁',battery:'电量',battery_temp:'电池温度',screen_on:'亮屏',storage_free:'存储剩',storage_used:'存储已用',memory_used:'内存已用'})[primary.id] || '手机' : nightText(primary.id, sp(primary.label || ''))} ${topReading(primary.id)}`.trim();
    // 一样读数都没有、连接证据也不够时，整句写“手机连接正在核对”（主持 11-26 定）
    if (!d || d.state === 'unknown') return pcOffline() ? '手机' : d?.presence?.state === 'unknown' ? '手机连接正在核对' : '手机实况' + U.againWord;
    return `${readingDay('screen_on')}亮屏 ${reading('screen_on')}`;
  }
  // 采到了、今天没用（亮屏和解锁都是 0、不是读不全、带统计到哪一刻）写成一句；还没采到是 null 加 gap，不走这句（统筹 11-17 04:55）
  function idleToday() {
    const on = metric('screen_on'), un = metric('unlocks'), until = on?.coverage?.to || on?.source_at || on?.at;
    return [on, un].every(m => m && !chartPrivate(m) && readingDay(m.id, false, m) === '今天') && ['online', 'partial'].includes(phone?.state) && on?.value === 0 && un?.value === 0 && !isPartial(on, 'value') && !isPartial(un, 'value') && until
      ? `今天还没用过（统计到 ${U.cutoffStamp(until)}）` : '';
  }
  // 本人版给完整版，不挂“仅你可见”；对外换了说法的照旧提一句。
  const note = (item, what = '应用名') => viewer === 'owner' && item?.visibility === 'owner' ? '' : U.visibilityNote(item, viewer, item?.hidden_what || what) ? fh(item?.visibility === 'rewritten' ? '对外换了说法' : item, what) : '';
  const listName = (a, keepRankHeight = false) => {
    if (marked(a.name) || viewer !== 'owner' && a.name == null && a.visibility === 'owner') return '';
    const tag = U.visitorLabel(a, ['name', '$'], '这个应用名', viewer)
      || U.visitorRewrittenField(a, ['name', '$'], '这个应用名', viewer) || note(a);
    if (a.name == null && a.visibility === 'owner') return tag;
    // 流量排行的胶囊保持原大小，外层只占原来一行的高度，免得双列重新分行。
    const markStyle = keepRankHeight && tag.includes('live-mark--reworded') ? ' style="display:inline-block;block-size:1lh;vertical-align:top"' : '';
    return `${fh(a.name ?? (pcOffline() ? '应用' : '应用 · ' + unread()), '应用名', 'label')}${tag ? ` <span class="phone-mark"${markStyle}>${tag}</span>` : ''}`;
  };
  const paragraph = text => `<p class="use-note">${fh(text && typeof text === 'object' ? text : humanText(text))}</p>`;
  const detail = (label, text) => pcOffline() && !text ? '' : `<div><dt>${fh(label, '读数', 'label')}</dt><dd>${fh(text ?? unread(), sp(label))}</dd></div>`;
  const chartsBlocked = () => phoneRead?.publicPaused || denied(phoneRead?.meta || phoneRead);
  const chartPack = key => packs.get(key)?.viewer === viewer && !chartsBlocked() ? packs.get(key) : null;
  const series = (key, id) => chartPack(key)?.series?.find(s => s.id === id);
  const chartPrivate = value => viewer !== 'owner' && value &&
    (value.hidden === true || value.hidden_block || value.visibility === 'owner' || value.public === 'owner');
  function chartMessage(key, name, reading, entries) {
    const state = chartStates[key];
    if (chartPrivate(reading) || viewer === 'public' && state?.meta?.viewer?.kind === 'public' && state.meta.status === 403) return `${name}仅本人可见`;
    if (state?.publicPaused) return state.say || '公开实况已暂停';
    if (state?.readFailed && !chartPack(key)) return pendingRead(state);
    if (!chartDone.has(key) || reading?.state === 'computing' || reading?.q === 'warming') return U.waitWord;
    if (pcOffline() && !chartPack(key)) return missing;
    const reason = U.fieldText(reading?.gap || reading?.read_error || reading?.reason || reading?.note, viewer).trim();
    if (Array.isArray(entries) && !entries.length) return reason || `这段时间没有${name}记录`;
    if (reason) return pendingRead(state, reason);
    return pendingRead(state);
  }
  function chartWait(host, key, name, reading, entries) {
    for (const el of host.querySelectorAll('.vz-wait:not([hidden]), .vz-rank__none')) U.html(el, U.waitText(chartMessage(key, name, reading, entries), { name, block: true }));
  }
  function trafficBars(s) {
    const bars = s?.bars;
    if (!bars) return bars;
    const columns = Object.entries(bars.values);
    const notes = Object.fromEntries(columns.map(([key, values]) => [key, values.map((value, i) => {
      if (value != null) return '';
      const coverage = bars.days?.[i]?.[key];
      return U.fieldText(coverage?.gap, viewer).trim() || (coverage?.covered_s === 0 ? '这天这项的采集覆盖为 0 秒' : !coverage ? '这天没有这项流量的采集覆盖记录' : '');
    })]));
    const fallback = isPartial(s, 'values') ? 'partial' : null;
    const quality = Object.fromEntries(columns.map(([key, values]) => [key, values.map((value, i) =>
      value > 0 ? bars.days?.[i]?.[key]?.q ?? bars.quality?.[key]?.[i] ?? fallback : null
    )]));
    return { ...bars, notes, quality };
  }
  const storageItems = s => s?.items?.filter(item => item.id !== 'free');
  const seconds = t => Date.parse(t) / 1000, iso = t => new Date(t * 1000).toISOString();
  function collectTimeline(s) {
    const rows = s.timeline.rows, link = rows.link, month = 30 * 86400;
    const full = ['usage', 'location', 'packages', 'runs'].map(k => rows[k]).find(r => seconds(r?.to) - seconds(r?.from) >= month);
    const to = [full?.to, s.timeline.to, s.to, link?.to, s.at].map(seconds).find(Number.isFinite);
    if (!Number.isFinite(to)) return s.timeline;
    const from = full ? seconds(full.from) : to - month, display = [from, to];
    if (!link) return { ...s.timeline, display };
    const rowFrom = seconds(link.from), rowTo = seconds(link.to), sameWindow = rowFrom === from && rowTo === to;
    const coverage = sameWindow ? link.coverage : null;
    const start = [seconds(coverage?.from), sameWindow ? seconds(phone?.collect?.since) : NaN, rowFrom].find(Number.isFinite);
    const left = Math.max(from, rowFrom, start), right = Math.min(to, rowTo, seconds(coverage?.to ?? link.to));
    const spans = right > left ? (link.spans || []).filter(([t]) => t >= left && t < right) : [];
    const previous = right > left && link.spans?.findLast(([t]) => t < left);
    if (previous && spans[0]?.[0] !== left) spans.unshift([left, previous[1]]);
    const cropped = spans.length ? { ...link, from: iso(left), to: iso(right), spans } : { ...link, spans };
    return { ...s.timeline, display, linkStart: spans.length && start > from && start < to ? start : null, rows: { ...rows, link: cropped } };
  }
  // 手机多久采一轮、多久没新记录算晚，照回包 collect.schedule 写（后台从手机实际排程和判断采集停了的门槛取，M1132、M1536）；没送到就不写数。
  const scheduleSeconds = key => { const s = Number(phone?.collect?.schedule?.[key]); return Number.isFinite(s) && s > 0 ? s : null; };
  const pendingSeconds = () => scheduleSeconds('late_after_seconds');
  const scheduleDuration = s => s % 60 ? `${s} 秒` : V.dur(s);
  const lateText = () => { const s = pendingSeconds(); return s ? `超过 ${scheduleDuration(s)}` : ''; };
  const periodText = () => { const s = scheduleSeconds('period_seconds'); return s ? `手机每 ${scheduleDuration(s)}采一轮` : ''; };
  // 图上的手机读数要等电脑汇总后才出现，末尾“等下一轮”有多长也取决于汇总间隔
  const exportText = () => { const s = scheduleSeconds('export_period_seconds'); return s ? `电脑每 ${scheduleDuration(s)}把手机的数汇总一次` : ''; };
  // 一条带子最后一次记到的时刻：后台给了 recorded_to 就用它，没给就取最后一段有状态的结尾。
  function recordedTo(row) {
    const given = seconds(row?.recorded_to);
    if (Number.isFinite(given)) return given;
    const spans = row?.spans || [], to = seconds(row?.to), last = spans.findLastIndex(([, v]) => v != null);
    return last < 0 ? NaN : Math.min(spans[last + 1]?.[0] ?? to, to);
  }
  const roundOnTime = () => {
    const round = phone?.collect?.collector, age = seconds(phone?.at) - seconds(round?.confirmed_at ?? round?.at), limit = pendingSeconds();
    return round?.state === 'online' && round.status_current !== false && !round.read_error && limit != null && age >= 0 && age <= limit;
  };
  function roundText(round) {
    if (pcOffline()) {
      const archive = round?.archive_status;
      const confirmed = U.archiveStamp(archive ? archive.confirmed_at : round?.confirmed_at);
      const received = U.archiveStamp(archive ? archive.received_at : round?.at);
      // confirmed 是知道的手机最近一轮采集，received 是电脑手里最近那一轮的执行记录（后台 collection_status）
      if (confirmed) return `最后一次采集在 ${confirmed}${received && received !== confirmed ? `，电脑收到的是 ${received} 那一轮` : ''}`;
      return received ? `电脑最后收到的是 ${received} 那一轮` : missing;
    }
    if (round?.read_error) return round?.text;
    if (roundOnTime() && (!round.waiting_for || round.waiting_for === 'next_run')) return `${periodText() ? `${periodText()}，` : ''}上次 ${U.archiveStamp(round.confirmed_at ?? round.at)} 采的，下一轮还没到`;
    const age = seconds(phone?.at) - seconds(round?.confirmed_at ?? round?.at), limit = pendingSeconds();
    return round?.state === 'offline' && limit != null && age > limit
      ? `手机已经 ${Math.ceil(age / 60)} 分钟没采了，${lateText()}算晚` : round?.text;
  }
  // 小标签折行时不在“没”后面断开：“超过 35 分钟没 / 有新采集记录”单看下一行意思正好反了，用看不见的 U+2060 把“没”和后一个字连住
  const keepNo = html => typeof html === 'string' ? html.replace(/没(?=[\u4e00-\u9fff])/g, '没\u2060') : html;
  function helperText(helper) {
    const live = helper.text || (helper.state === 'online' ? '在跑' : helper.state === 'offline' ? '没在跑' : unread());
    // 手机连不上时看到的是断开前那一次，跟电脑断线一样写几点看到的（M1841）
    const away = !pcOffline() && phone?.state === 'offline';
    if (!pcOffline() && !away || !['MacroDroid', 'TailSocks'].includes(helper.name)) return live;
    const archive = helper.archive_status;
    const state = { online: '在跑', offline: '没在跑', frozen: '进程被冻结' }[archive?.state ?? (live === '进程已冻结' ? 'frozen' : helper.state)];
    const at = U.archiveStamp(archive ? archive.at : helper.checked_at || helper.source_at || helper.at || away && (phone.collect?.collector?.status_read_at || phone.last_online));
    if (!state) return away ? live : missing;
    // 后台没给它单独的时刻时不另写“没记下几点”：页顶横幅已经写了这是几点的数据
    return at ? `${at} 时${state}` : `最后一次看是${state}`;
  }
  // 只有这次收到的使用记录末尾仍可在等下一轮；历史空档和已经确认的缺口保留原判。
  const waitingGap = g => g?.kind === 'data_gap' && !g.recovered && (g.waiting_for || roundOnTime()
    && seconds(g.from) === seconds(phone?.usage_at) && seconds(phone?.at) - seconds(g.from) <= pendingSeconds());
  function collectionMeta(row) {
    if (!row || pcOffline() || !roundOnTime() || row.q !== 'stale' || row.state === 'stale' || row.read_error || row.error
      || seconds(row.source_at ?? row.at) !== seconds(phone.collect.collector.at)) return row;
    return { ...row, q: row.lamp_q ?? row.state, stale: false, stale_text: null, gap: U.isReadingCutoff(row.gap) ? null : row.gap };
  }
  // round：采集图最近一轮执行的时刻。某条（如定位）自己最后一条记录早，但最近一轮已经跑过，那之后的末尾一样是等下一轮
  function markSpans(row, gap, pending, since, omitted, round = NaN) {
    const own = recordedTo(row), spans = row.spans || [], from = seconds(row.from), to = seconds(row.to), cutoff = Number.isFinite(round) && !(own >= round) ? round : own;
    const limit = pendingSeconds(), waiting = limit != null && Number.isFinite(cutoff) && to - cutoff > 0 && to - cutoff <= limit;
    return spans.map(([t, v], i) => {
      if (v === omitted) return [t, null];
      if (v != null) return [t, omitted >= 0 && v > omitted ? v - 1 : v];
      const end = Math.min(spans[i + 1]?.[0] ?? to, to);
      // 按整天统计的图，起点那天不满一天的那一小截不在统计里，不画、不算“没记录”。
      if (i === 0 && t <= from + 1 && end < from + 86400 && end === Math.floor((end + 8 * 3600) / 86400) * 86400 - 8 * 3600) return [t, null];
      // 手机从某一刻才开始记上网（采集起点），那之前不是缺记录，不画、不算“没记录”，图上标“几点起才有记录”。
      if (i === 0 && t <= from + 1 && Math.abs(end - since) <= 60) return [t, null];
      return [t, waiting && t >= cutoff ? pending : gap];
    });
  }
  function cutoffText(data, lanes = [['phone', '手机'], ['computer', '电脑']], { clock = t => U.time(iso(t)), tail = true, pendingLabel = '等下一轮记录' } = {}) {
    const shown = lanes.map(([key, name]) => [name, data?.rows?.[key], key]).filter(([, row]) => row?.spans?.length);
    const parts = shown.map(([name, row, key]) => { const at = recordedTo(row), to = seconds(row.to); return Number.isFinite(at) ? [name, at, to - at, key] : null; }).filter(Boolean);
    if (!parts.length) return '';
    // 断线看随站数据：各条记到的实际时刻带日期，跟页顶横幅同一写法；不写导出那一刻的“等下一轮”“超过多久没新记录”（M1541）
    if (pcOffline()) {
      const dated = new Map();
      for (const [name, at] of parts) { const when = U.archiveStamp(iso(at)) || clock(at); dated.set(when, [...(dated.get(when) || []), name]); }
      return [...dated].map(([at, names]) => `${names.join('、')}记到 ${at}`).join('，') + '。';
    }
    const limit = pendingSeconds(), waiting = parts.filter(([, , tail]) => limit != null && tail > 60 && tail <= limit);
    const late = parts.filter(([, , tail]) => tail > (limit ?? 60)), times = new Map();
    for (const [name, at] of parts) times.set(clock(at), [...(times.get(clock(at)) || []), name]);
    // 采集间隔是手机的，电脑那条带不挂这句
    const period = waiting.some(([, , , key]) => key !== 'computer') && [periodText(), exportText()].filter(Boolean).join('，');
    return [...times].map(([at, names]) => `${names.join('、')}记到 ${at}`).join('，')
      + (waiting.length ? `；${waiting.map(([name]) => name).join('、')}末尾${pendingLabel}${period ? `（${period}）` : ''}` : '')
      + (tail && late.length ? `；${late.map(([name]) => name).join('、')}${lateText() || '之后'}没有新记录` : '') + '。';
  }
  // 采集图、上网图也写清各条记到几点和缺口怎么算（M380）：后台给的各条说明原样接上；上网图的“没记录”不是没网。
  function timelineNote(id, data) {
    if (id === 'usage-timeline') return cutoffText(data) + (Object.values(data?.rows || {}).some(row => row?.restart_points?.some(t => t >= seconds(row.from) && t <= seconds(row.to))) ? '◆ 是电脑开机或重启的时刻。' : '');
    if (id === 'collect-timeline') {
      const lanes = [['usage', '使用记录'], ['location', '定位'], ['packages', '装机清单'], ['runs', '采集执行情况']];
      const notes = lanes.filter(([key]) => key !== 'runs').map(([key, name]) => { const note = data?.rows?.[key]?.note; return typeof note === 'string' && note.trim() ? `${name}：${sp(note).replace(/[。.]?$/, '。')}` : ''; }).filter(Boolean);
      return [cutoffText(data, lanes, { clock: t => stamp(iso(t)), tail: false }), ...notes].filter(Boolean).join(' ');
    }
    if (id === 'network-timeline') {
      const totals = stateTotals(data)?.day, gap = data?.states?.findIndex(s => s.id === 'unrecorded');
      const missingSeconds = gap >= 0 ? totals?.[gap] : 0;
      if (!data) return '';
      const at = recordedTo(data.rows?.day), when = Number.isFinite(at) && (pcOffline() ? U.archiveStamp(iso(at)) : readingStamp(iso(at)));
      const missingNote = missingSeconds > 0 ? `有 ${V.dur(missingSeconds)}没有上网状态记录。` : '';
      const period = scheduleSeconds('period_seconds'), exportPeriod = scheduleSeconds('export_period_seconds');
      const pace = [period && `手机每 ${scheduleDuration(period)}采一轮`, exportPeriod && `电脑每 ${scheduleDuration(exportPeriod)}汇总一次`].filter(Boolean).join('，');
      return [when && `上网状态记到 ${when}。`, missingNote, pace && `${pace}。`].filter(Boolean).join('');
    }
    return '';
  }
  function timeline(s) {
    if (Array.isArray(s?.timeline?.states) && s.timeline.rows) {
      // 锁屏用自己的颜色：和“没记录”同为石灰色时，点图例“锁屏”带子上看不出哪段亮了。
      // SIM1 跟下面“近 30 天每天流量”同一个青色；橙在实况里表示出毛病（M1268）
      const hues = { wifi: 'blue', sim2: 'violet', none: 'stone', off: '#8f9bb3' };
      const usage = s.id === 'usage-timeline';
      const states = s.timeline.states.map((state, i) => ({
        ...state,
        label: usage && state.id === 'no_foreground' ? USAGE_LABELS.no_foreground
          : s.group === 'collect' && state.id === 'tailscale' ? '远程线路' : state.label,
        hue: (s.id === 'network-timeline' && state.id === 'sim1' ? SIM1_HUE : usage && USAGE_HUES[state.id]) || state.hue || hues[state.id] || V.stateHues[state.id] || ['teal', 'violet', 'pink', 'apricot'][i % 4]
      }));
      if (!['network-timeline', 'usage-timeline', 'collect-timeline'].includes(s.id)) return { ...s.timeline, states };
      let data = s.id === 'collect-timeline' ? collectTimeline(s) : s.timeline;
      // 近 24 小时横带和近 7 天叠柱用同一套图例顺序，横带上的状态号跟着换。
      if (usage) {
        const sorted = states.map((state, i) => [state, i]).sort((a, b) => usageRank(a[0].id) - usageRank(b[0].id) || a[1] - b[1]);
        const moved = new Map(sorted.map(([, old], i) => [old, i]));
        states.splice(0, states.length, ...sorted.map(([state]) => state));
        data = { ...data, rows: Object.fromEntries(Object.entries(data.rows || {}).map(([key, row]) => [key, { ...row, spans: (row.spans || []).map(([t, v]) => [t, v == null ? v : moved.get(v) ?? v]) }])) };
      }
      const omitted = s.id === 'collect-timeline' ? states.findIndex(state => state.id === 'not_run') : -1;
      if (omitted >= 0) states.splice(omitted, 1);
      const since = s.id === 'network-timeline' ? seconds(phone?.collect?.since) : NaN, day = data.rows?.day;
      const sinceStart = Number.isFinite(since) && day?.spans?.[0]?.[1] == null && seconds(day.from) < since && since < seconds(day.to)
        && Math.abs((day.spans[1]?.[0] ?? NaN) - since) <= 60 ? since : null;
      const pendingLabel = pcOffline() ? ARCHIVED_PENDING : s.id === 'collect-timeline' ? '等下一轮采' : USAGE_LABELS.pending;
      const rows = Object.fromEntries(Object.entries(data.rows).map(([key, row]) => [key, { ...row, recorded_to: Number.isFinite(recordedTo(row)) ? iso(recordedTo(row)) : null, spans: markSpans(row, states.length, states.length + 1, since, omitted, s.id === 'collect-timeline' ? recordedTo(data.rows?.runs) : NaN) }]));
      const hasUnrecorded = key => rows[key]?.spans.some(([, state]) => state === states.length);
      const unrecordedLabel = usage ? unrecordedDevices(hasUnrecorded('phone'), hasUnrecorded('computer')) : s.id === 'network-timeline' ? '手机没记录到' : '电脑没记录到';
      return { ...data, sinceStart, rows, states: [...states, { id: 'unrecorded', label: unrecordedLabel, hue: 'stone' }, { id: 'pending', label: pendingLabel, hue: 'teal', pattern: 'hatch' }] };
    }
    if (!s?.points?.length) return null;
    const states = Object.entries(s.states || {}).map(([id, label]) => ({ id, label, hue: V.stateHues[id] || 'teal' }));
    return { states, rows: { day: { from: s.from || chartPack(s.group)?.from, to: s.to || chartPack(s.group)?.to, spans: s.points.map(([t, v]) => [t, v == null ? null : states.findIndex(x => x.id === v)]) } } };
  }
  function stateTotals(data) {
    return Object.fromEntries(Object.entries(data?.rows || {}).map(([key, row]) => {
      const totals = new Array(data.states.length).fill(0), from = Date.parse(row.from) / 1000, to = Date.parse(row.to) / 1000;
      row.spans.forEach(([t, s], i) => { if (s != null) totals[s] += Math.max(0, Math.min(row.spans[i + 1]?.[0] ?? to, to) - Math.max(t, from)); });
      return [key, totals];
    }));
  }
  function powerNote(row, state, value, from, to) {
    const sleep = state === 'sleep', spans = sleep ? row.sleep_log?.sleep_spans : row.off_spans;
    const coverage = sleep ? row.sleep_log : row.off_coverage;
    const ranges = (coverage?.spans || []).filter(([a, b]) => a < to && b > from).sort(([a], [b]) => a - b);
    const unpaired = sleep && !(value > 0) && [coverage?.sleep_points, coverage?.wake_points]
      .some(points => points?.some(t => t >= from && t <= to));
    const unknown = '有进入睡眠或唤醒的记录，时长无法确定';
    if (!ranges.length) return unpaired ? unknown : `${sleep ? '睡眠' : '关机'}记录没传回来`;
    let end = Math.max(ranges[0][0], from), gaps = 0, missing = 0;
    for (const [a, b] of ranges) {
      if (a - end >= 0.001) { gaps++; missing += a - end; }
      end = Math.max(end, Math.min(b, to));
    }
    const at = U.cutoffStamp(iso(end)), gap = gaps ? `有 ${gaps} 段没记录（合计 ${V.dur(missing)}）` : '';
    if (value > 0 || unpaired) return [unpaired && unknown, `记录只到 ${at}`, gap].filter(Boolean).join(' · ');
    if (gap) return gap;
    return ranges[0][0] < from + 0.001 && Array.isArray(spans)
      ? `记录到 ${at}，这之前${sleep ? '没睡眠过' : '没关过机'}` : `记录只到 ${at}`;
  }
  function powerLegendHtml(note, amount = '') {
    const text = amount ? `${amount} · ${note}` : note;
    return `<span class="phone-power-note">${text.split(/(?<=[，·])|(?=（合计)/).map(part => `<span>${esc(part).replace(/·$/, '<span class="phone-power-dot">·</span>')}</span>`).join('<wbr>')}</span>`;
  }
  function alignPowerDots(host) {
    for (const dot of host.querySelectorAll('.phone-power-dot')) {
      const part = dot.parentElement, next = part.nextElementSibling?.nextElementSibling;
      dot.style.visibility = next && next.offsetTop > part.offsetTop ? 'hidden' : '';
    }
  }
  function timelineLabels(host, data, key) {
    host.querySelectorAll('.phone-start, .phone-computer-gap, .phone-gap').forEach(node => node.remove());
    if (!data) return;
    const rows = Array.from(host.querySelectorAll('.vz-tl__row'), el => el.dataset.row).filter(k => data.rows[k]?.spans?.length), totals = stateTotals(data);
    for (const li of host.querySelectorAll('.vz-legend__item')) {
      const state = data.states.findIndex(s => s.id === li.dataset.state), values = rows.map(k => data.states.reduce((n, s, i) => n + (s.label === data.states[state]?.label ? totals[k][i] || 0 : 0), 0));
      // 关机（两台）、睡眠（只有电脑）即使没有色带也保留图例，按日志覆盖区分缺记录和没发生。
      const always = key === 'usage' && ['shutdown', 'sleep'].includes(li.dataset.state);
      const fixedNetwork = key === 'network' && ['wifi', 'sim1', 'sim2', 'unrecorded'].includes(li.dataset.state);
      const visible = key === 'network' ? fixedNetwork : values.some(v => v > 0) || always;
      li.style.display = visible ? '' : 'none';
      if (marked(data.states[state]?.label)) li.querySelector('.vz-legend__name b').textContent = '';
      li.querySelectorAll('.vz-legend__vals > span').forEach((cell, i) => {
        const value = values[i], label = rows.length > 1 && cell.querySelector('small')?.textContent;
        if (/没记录|没读到|缺口|下一轮|还没收到/.test(data.states[state]?.label || '')) cell.className = 'row__sub';
        const power = always && (li.dataset.state === 'shutdown' || rows[i] === 'computer');
        // 上网图例固定四项里没用到的写“0 分钟”，字号字重跟用到的一样、灰色；当天有没记录的时段也照写（NETLEGEND1128、M1268）
        const zero = fixedNetwork && !(value > 0);
        cell.style.display = value > 0 || power || zero ? '' : 'none';
        cell.classList.toggle('is-zero', zero);
        if (power) {
          const row = data.rows[rows[i]], text = powerNote(row, li.dataset.state, value, seconds(row.from), seconds(row.to));
          cell.innerHTML = `${label ? `<small>${esc(label)}</small> ` : ''}${powerLegendHtml(text, value > 0 ? V.dur(value) : '')}`;
        } else if (value > 0 || zero) {
          cell.innerHTML = !fixedNetwork && cell.classList.contains('row__sub') ? `${rows.length > 1 && label ? `<small>${esc(label)}</small> ` : ''}${V.dur(value)}` : rows.length === 1 ? value >= 360000 ? `<b>${Math.round(value / 3600)}</b><small>小时</small>` : V.durHtml(value ?? 0)
            : `${label ? `<small>${esc(label)}</small> ` : ''}${value >= 360000 ? `${Math.round(value / 3600)} 小时` : V.dur(value)}`; }
      });
    }
    if (key === 'network') {
      const legend = host.querySelector('.vz-legend');
      if (legend?.querySelector('.vz-legend__item')) {
        if (!legend.firstElementChild.matches('.phone-net-period')) legend.insertAdjacentHTML('afterbegin', '<li class="phone-net-period"></li>');
        legend.firstElementChild.textContent = shownRanges.network === '7d' ? '近 7 天合计' : '近 24 小时合计';
      }
    }
    if (key === 'usage') alignPowerDots(host);
    if (key === 'network' && data.sinceStart != null) {
      const row = data.rows.day, from = seconds(row.from), to = seconds(row.to), plot = host.querySelector('[data-row="day"] .vz-tl__plot');
      plot?.insertAdjacentHTML('beforeend', `<span class="phone-start" style="left:${((data.sinceStart - from) / (to - from) * 100).toFixed(2)}%">${esc(stamp(iso(data.sinceStart)))} 起才有记录</span>`);
    }
    if (key === 'collect') {
      const link = host.querySelector('[data-row="link"] .vz-tl__plot');
      if (data.linkStart != null) link?.insertAdjacentHTML('beforeend', `<span class="phone-start">${esc(stamp(iso(data.linkStart)))} 起才有记录</span>`);
      const bottom = [...host.querySelectorAll('.vz-tl__row')].at(-1), axis = bottom?.querySelector('.vz-tl__axis');
      bottom?.classList.add('phone-axis-last');
      if (axis && data.display) { const [from, to] = data.display; axis.innerHTML = Array.from({ length: 7 }, (_, i) =>
        `<span class="vz-tl__tick${i === 0 ? ' is-start' : i === 6 ? ' is-now' : ''}" style="${i === 6 ? 'right:0' : `left:${i / 6 * 100}%`}">${U.date(iso(from + (to - from) * i / 6))}</span>`).join(''); }
    }
    if (key === 'usage') for (const [key, row] of Object.entries(data.rows)) {
      const el = host.querySelector(`[data-row="${CSS.escape(key)}"]`), plot = el?.querySelector('.vz-tl__plot'); if (!plot) continue;
      const from = seconds(row.from), to = seconds(row.to);
      if (key === 'computer' && to > from && !totals[key].some((n, i) => n > 0 && !['unrecorded', 'pending'].includes(data.states[i]?.id))) {
        const has = id => data.states.some((state, i) => state.id === id && totals[key][i] > 0);
        const gap = !has('pending') ? '电脑这段没有使用记录'
          : has('unrecorded') ? row.gap || `电脑较早的这段没有使用记录，较新的${pcOffline() ? ARCHIVED_PENDING : '等下一轮传上来'}` : `电脑这段${pcOffline() ? ARCHIVED_PENDING : '等下一轮传上来'}`;
        el.insertAdjacentHTML('afterend', `<p class="phone-computer-gap use-note">${esc(stamp(row.from))} 至 ${esc(stamp(row.to))} ${fh(gap, '缺失原因')}${pcOffline() ? `。${missing}` : ''}</p>`);
        continue;
      }
      for (const [i, [at, state]] of row.spans.entries()) if (data.states[state]?.id === 'unrecorded') {
        const width = (Math.min(row.spans[i + 1]?.[0] ?? to, to) - Math.max(at, from)) / (to - from) * 100;
        if (width <= 8) continue;
        plot.insertAdjacentHTML('beforeend', `<span class="phone-gap" style="left:${Math.max(0, (at - from) / (to - from) * 100)}%;width:${width}%">这段没记录</span>`);
        // 这段比字窄就不往带子上硬塞：指着或点这段看提示，图例里有合计（M1546）。宽度变了会重排一遍。
        const label = plot.lastElementChild;
        if (label.scrollWidth > label.clientWidth + 1) label.remove();
      }
    }
  }
  // 旧榜没有覆盖标记。只对照同一版、同一截止时刻且名称和用时都能唯一对应的应用。
  function withCoverage(apps, table) {
    if (!Array.isArray(table?.items) || Date.parse(table.usage_to) !== Date.parse(apps.source_at ?? apps.at)) return apps.items;
    return apps.items.map(a => {
      if (!needsCoverage(a)) return a;
      const matches = table.items.filter(row => row.name === a.name && row.usage_seconds === a.seconds);
      return matches.length === 1 && matches[0].usage_coverage_complete === false ? { ...a, usage_coverage_complete: false } : a;
    });
  }
  const needsCoverage = a => typeof a?.name === 'string' && Number.isFinite(a.seconds) && !Object.hasOwn(a, 'usage_coverage_complete');
  function paintRank(host, graph, items, field, unit) {
    const rows = items == null ? null : [...items].sort((a, b) => (b[field] ?? -Infinity) - (a[field] ?? -Infinity));
    const nameField = a => viewer !== 'owner' && a.visibility === 'owner' ? a : a.name;
    graph.set(rows?.map((a, i) => ({ key: String(i), name: nameField(a) ?? '应用', value: a[field], unit,
      text: a[field] == null ? unread() : lowerText(a, field, unit === 'B' ? bytes(a[field]) : V.dur(a[field])), sub: a.opens == null ? '' : `打开 ${sp(a.opens)} 次` })) ?? null);
    const max = Math.max(0, ...(rows || []).map(a => a[field] ?? 0));
    for (const li of host.querySelectorAll('li[data-key]')) {
      const a = rows?.[Number(li.dataset.key)]; if (!a) continue;
      const name = nameField(a), label = name === a || marked(name) ? U.fieldHtml(name, { name: '应用名', kind: viewer, marker: true }) : listName(a, unit === 'B');
      const coverage = field === 'seconds' && shownRanges.usage === '7d' && a.usage_coverage_complete === false ? '<small>用时只记到一部分</small>'
        : isPartial(a, field) && Number.isFinite(a.covered_s) ? `<small>记录覆盖 ${esc(V.dur(a.covered_s))}</small>` : '';
      U.html(li.querySelector('.vz-rank__name'), label + coverage + (a.opens == null ? '' : `<small>打开 ${formattedHtml(a.opens, lowerText(a, 'opens', `${sp(a.opens)} 次`), '打开次数')}</small>`), false);
      const bar = li.querySelector('.vz-rank__bar > i'); if (bar) { bar.style.setProperty('--v', max > 0 ? a[field] / max : 0); bar.hidden = a[field] == null; }
    }
  }
  function usageSlices(items, kind) {
    if (items == null) return items;
    const positive = items.filter(item => Number.isFinite(item.value) && item.value > 0);
    const limit = positive.reduce((sum, item) => sum + item.value, 0) * .03;
    const other = item => item.id === 'other' || ['其他', '其他应用'].includes(item.label);
    const grouped = item => other(item) || item.value < limit;
    const small = positive.filter(grouped);
    if (!small.length) return items;
    const hidden = item => item?.hidden || item?.hidden_block || item?.visibility === 'pending' || item?.rewrite === 'pending'
      || kind !== 'owner' && (item?.visibility === 'owner' || item?.public === 'owner');
    const names = new Set(small.flatMap(item => {
      if (hidden(item) || item.id === 'undisclosed-category') return [];
      const members = other(item) ? (Array.isArray(item.members) ? item.members : []) : [item];
      return members.filter(member => !hidden(member)).map(member => member?.label ?? member?.name ?? member)
        .filter(label => !hidden(label)).map(label => U.fieldText(label, kind).trim()).filter(label => label && !marked(label));
    }));
    const tooltip = [...names].join('、');
    return [...items.filter(item => !other(item) && !small.includes(item)), {
      id: 'other', label: '其他', hue: 'stone', tooltip,
      value: small.reduce((sum, item) => sum + item.value, 0),
      q: small.some(item => isPartial(item, 'value')) ? 'partial' : 'ok',
    }];
  }
  function paintShare(host, graph, items, unit = 's') {
    graph.set(items?.map(item => {
      const known = V.categoryNames?.[item.id] || ({ video: '视频' })[item.id], label = item.label || known || item.name || item.title || item.text || item.id;
      const hue = item.hue || V.categoryHues?.[item.id] || (known || unit === 'B' ? undefined : ['teal', 'violet', 'pink', 'apricot'][Array.from(item.id).reduce((n, c) => (n + c.codePointAt(0)) % 4, 0)]);
      return { ...item, label: marked(label) ? '' : label, hue };
    }) ?? null); host._qualityItems = items || [];
    const tip = unit === 's' && items?.find(item => item.id === 'other')?.tooltip;
    if (tip) {
      host.querySelector('.vz-share__row[data-id="other"]')?.setAttribute('title', tip);
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = tip; host.querySelector('.vz-share__arcs [data-id="other"]')?.append(title);
    }
    markBelow(host, nameMark(unit === 'B' ? '存储分类' : '手机应用分类', items?.map(item => item.label)));
    const qualify = () => {
      const data = host._qualityItems;
      for (const row of host.querySelectorAll('.vz-share__row')) {
        const item = data.find(x => x.id === row.dataset.id), value = row.querySelector('.vz-share__v');
        if (item && value) { const text = lowerText(item, 'value', unit === 'B' ? bytes(item.value) : V.dur(item.value)); if (value.textContent !== text) value.textContent = text; }
      }
      const focused = [...host.querySelectorAll('.vz-share__row')].filter(row => !row.classList.contains('is-dim'));
      const lower = focused.length === 1 ? isPartial(data.find(x => x.id === focused[0].dataset.id), 'value') : data.some(x => isPartial(x, 'value'));
      const em = host.querySelector('.vz-share__mid em'); if (em && lower && !em.querySelector('[data-lower]')) em.insertAdjacentHTML('afterbegin', '<small data-lower>至少 </small>');
      if (em && !lower) em.querySelector('[data-lower]')?.remove();
    };
    if (!host._qualityObserver && items?.some(x => x.q === 'partial')) { host._qualityObserver = new MutationObserver(qualify); host._qualityObserver.observe(host, { childList: true, characterData: true, subtree: true }); }
    qualify();
  }
  // 近 7 天逐日状态：后台 usage-days 的 daily_states（每天每台各状态多少秒，今天只到已过的时间）；名字和颜色换成和近 24 小时同一套
  function usageDays(s) {
    const d = s?.daily_states;
    if (!d || !Array.isArray(d.days)) return null;
    const unrecorded = unrecordedDevices(d.days.some(day => day.phone?.unrecorded > 0), d.days.some(day => day.computer?.unrecorded > 0));
    const states = (d.states || []).map((st, i) => ({ ...st, i, label: st.id === 'unrecorded' ? unrecorded : (st.id === 'pending' && pcOffline() ? ARCHIVED_PENDING : USAGE_LABELS[st.id]) || st.label, hue: USAGE_HUES[st.id] || ['teal', 'violet', 'pink', 'apricot'][i % 4], pattern: st.id === 'pending' ? 'hatch' : undefined }))
      .sort((a, b) => usageRank(a.id) - usageRank(b.id) || a.i - b.i);
    return { states, days: d.days, power: { phone: s.phone_power, computer: s.computer_power } };
  }
  // 近 7 天每天两根叠起来的柱（本人 11-24 21:54 选 B）：手机一根、电脑一根，按状态从下往上叠；图例写 7 天合计，
  // 点图例只亮那一种、别的淡下去（和横带一样）；指着哪天，旁边写那天两台各状态多久。
  function dayStack(host) {
    const NS = 'http://www.w3.org/2000/svg', LEFT = 58, TOP = 10, DAY = 86400, lanes = [['phone', '手机'], ['computer', '电脑']];
    const id = `pd${Math.random().toString(36).slice(2, 8)}`;
    host.classList.add('phone-days');
    host.innerHTML = '<div class="phone-days__plot"><svg aria-hidden="true"></svg><div class="chart__axis" aria-hidden="true"></div><p class="vz-wait">' + U.waitCell() + '</p><span class="vz-tip phone-days__tip" hidden></span></div><div class="phone-days__x"></div><ul class="vz-legend"></ul><p class="use-note phone-days__note" hidden></p>';
    const plot = host.querySelector('.phone-days__plot'), svg = plot.querySelector('svg'), axis = plot.querySelector('.chart__axis'), wait = plot.querySelector('.vz-wait'), tip = plot.querySelector('.vz-tip');
    const xs = host.querySelector('.phone-days__x'), legend = host.querySelector('.vz-legend'), note = host.querySelector('.phone-days__note');
    let data = null, W = 0, hover = null, pinned = null, hovered = null, muted = null;
    const focus = () => hovered ?? pinned;
    const hex = h => V.hues[h] || h;
    const mix = (c, k) => { const n = parseInt(hex(c).slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return `rgb(${Math.round(r + (255 - r) * k)} ${Math.round(g + (255 - g) * k)} ${Math.round(b + (255 - b) * k)})`; };
    const chip = st => st.pattern === 'hatch' ? `<i class="vz-chip vz-chip--hatch" style="--c:${hex(st.hue)}"></i>` : `<i class="vz-chip" style="--c:${hex(st.hue)}"></i>`;
    const fill = st => st.pattern === 'hatch' ? `url(#${id}-hatch)` : st.hue === 'stone' ? 'rgb(201 197 187 / .62)' : `url(#${id}-${st.id})`;
    const total = (st, lane) => data.days.reduce((n, day) => n + (Number(day[lane]?.[st.id]) || 0), 0);
    const hasLane = (st, lane) => data.days.some(day => day[lane] && Object.hasOwn(day[lane], st.id));
    const sum = n => n >= 36000 ? `${Math.round(n / 3600)} 小时` : V.dur(n);
    const partialDay = day => day.elapsed_s < DAY - 1;
    const dayStart = day => Date.parse(`${day.date}T00:00:00+08:00`) / 1000;
    const isToday = day => day?.date === bjDay(Date.now());
    const clock = day => U.time(iso(dayStart(day) + day.elapsed_s));
    const isPower = (st, lane) => st.id === 'shutdown' || st.id === 'sleep' && lane === 'computer';
    function legendHtml() {
      return data.states.map(st => {
        const cells = lanes.filter(([lane]) => hasLane(st, lane)).map(([lane, name]) => {
          const n = total(st, lane);
          return n > 0 ? `<span${/没记录|下一轮/.test(st.label) ? ' class="row__sub"' : ''}><small>${name}</small> ${esc(sum(n))}</span>` : '';
        }).join('');
        if (!cells && !lanes.some(([lane]) => isPower(st, lane) && hasLane(st, lane))) return '';
        const f = focus();
        return `<li class="vz-legend__item${pinned === st.id ? ' is-picked' : ''}${f != null && f !== st.id ? ' is-dim' : ''}" data-state="${esc(st.id)}" tabindex="0" role="button" aria-pressed="${pinned === st.id}">
          <span class="vz-legend__name" title="${esc(st.label)}">${chip(st)}<b>${esc(st.label)}</b></span>${cells ? `<span class="vz-legend__vals">${cells}</span>` : ''}</li>`;
      }).join('');
    }
    function draw() {
      svg.replaceChildren(); axis.innerHTML = '';
      if (!data?.days.length || !W) return;
      const H = plot.clientHeight, base = H - 1, n = data.days.length, band = (W - LEFT) / n, f = focus();
      const y = v => base - Math.min(v, DAY) / DAY * (base - TOP);
      const bw = Math.max(8, Math.min(band * .27, 30)), gap = Math.max(3, Math.min(band * .06, 6));
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      let defs = `<pattern id="${id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><rect width="6" height="6" fill="${hex('teal')}" fill-opacity=".14"/><line x1="1" y1="0" x2="1" y2="6" stroke="${hex('teal')}" stroke-opacity=".62" stroke-width="1.6"/></pattern>`;
      for (const st of data.states) if (st.pattern !== 'hatch' && st.hue !== 'stone') defs += `<linearGradient id="${id}-${esc(st.id)}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(st.hue, .2)}"/><stop offset=".55" stop-color="${hex(st.hue)}"/><stop offset="1" stop-color="${hex(st.hue)}"/></linearGradient>`;
      let grid = '', ys = '', body = '';
      for (let h = 0; h <= 24; h += 6) {
        const yy = Math.round(y(h * 3600)) + .5;
        grid += `<line x1="${LEFT}" x2="${W}" y1="${yy}" y2="${yy}"${h ? '' : ' class="is-base"'}/>`;
        ys += `<span class="chart__y" style="top:${yy}px;width:${LEFT - 12}px">${h ? `${h} 小时` : '0'}</span>`;
      }
      data.days.forEach((day, i) => {
        const cx = LEFT + band * i + band / 2;
        lanes.forEach(([lane], j) => {
          const vals = day[lane]; if (!vals) return;
          const x = j ? cx + gap / 2 : cx - gap / 2 - bw;
          let acc = 0, segs = '';
          for (const st of data.states) {
            const v = Number(vals[st.id]) || 0; if (!(v > 0)) continue;
            const y0 = y(acc), y1 = y(acc + v); acc += v;
            const picked = f === st.id, dim = f != null && !picked;
            segs += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(2)}" width="${bw.toFixed(1)}" height="${Math.max(y0 - y1, 0).toFixed(2)}" fill="${fill(st)}"${dim ? ' opacity=".12"' : ''}/>`;
            if (picked) segs += `<rect x="${(x + .75).toFixed(1)}" y="${(y1 + .75).toFixed(2)}" width="${Math.max(bw - 1.5, .5).toFixed(1)}" height="${Math.max(y0 - y1 - 1.5, .5).toFixed(2)}" fill="none" stroke="rgba(28,36,48,.88)" stroke-width="1.5"/>`;
          }
          if (!segs) return;
          const top = y(acc), clip = `${id}-c${i}-${j}`;
          defs += `<clipPath id="${clip}"><rect x="${x.toFixed(1)}" y="${top.toFixed(2)}" width="${bw.toFixed(1)}" height="${(base - top).toFixed(2)}" rx="${Math.min(6, bw / 2)}"/></clipPath>`;
          body += `<g clip-path="url(#${clip})">${segs}</g>`;
        });
      });
      const hl = hover == null ? '' : `<rect class="phone-days__hl" x="${(LEFT + band * hover + 2).toFixed(1)}" y="${TOP - 6}" width="${(band - 4).toFixed(1)}" height="${base - TOP + 6}" rx="8"/>`;
      svg.innerHTML = `<defs>${defs}</defs><g class="chart__grid">${grid}</g>${hl}<g>${body}</g>`;
      axis.innerHTML = ys;
      xs.style.paddingLeft = `${LEFT}px`; xs.style.setProperty('--bw', `${bw}px`); xs.style.setProperty('--gap', `${gap}px`);
      xs.innerHTML = data.days.map((day, i) => {
        const date = V.md(dayStart(day));
        return `<span class="phone-days__lab${i === hover ? ' is-on' : ''}"><span class="phone-days__lanes"${i ? ' style="visibility:hidden"' : ''}>${lanes.map(([, name]) => `<small>${name}</small>`).join('')}</span>${esc(date)}${partialDay(day) && isToday(day) ? '<small>今天</small>' : ''}</span>`;
      }).join('');
    }
    function point(i, redraw = false) {
      if (i === hover && !redraw) return;
      hover = i; draw();
      if (i == null || !data) { tip.hidden = true; return; }
      const day = data.days[i], t = dayStart(day);
      const date = V.md(t);
      // 一种状态一行、两台上下分开：提示窄，放在这一天两根柱的旁边，不挡住它们
      const lines = lanes.filter(([lane]) => day[lane]).map(([lane, name]) => {
        const parts = data.states.filter(st => Number(day[lane][st.id]) > 0).map(st => `<span>${chip(st)}${esc(st.label)}<em>${esc(V.dur(Number(day[lane][st.id])))}</em></span>`);
        return `<small>${name}</small>${parts.join('') || '<span>没有记录</span>'}`;
      });
      tip.innerHTML = `<b>${esc(date)} ${esc(V.weekday(t))}${partialDay(day) ? `（${isToday(day) ? '今天，' : ''}到 ${clock(day)}）` : ''}</b>${lines.join('')}`;
      tip.hidden = false;
      const band = (W - LEFT) / data.days.length, bw = Math.max(8, Math.min(band * .27, 30)), cx = LEFT + band * i + band / 2, w = tip.offsetWidth;
      const right = cx + bw + 14, left = cx - bw - 14 - w;
      tip.style.left = `${right + w <= W ? right : left >= 0 ? left : Math.max(0, W - w)}px`;
      tip.style.top = `${TOP}px`;
    }
    U.pointing(plot, e => {
      if (!data?.days.length) return;
      const r = plot.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, band = (W - LEFT) / data.days.length;
      const i = Math.floor((x - LEFT) / band);
      point(i >= 0 && i < data.days.length ? i : null);
    }, () => point(null));
    const paintLegend = () => U.html(legend, data ? legendHtml() : '', false);
    const show = () => { draw(); paintLegend(); };
    const itemOf = e => e.target.closest?.('.vz-legend__item');
    function toggle(li) { const s = li.dataset.state; pinned = pinned === s ? null : s; hovered = null; muted = pinned ? null : s; show(); legend.querySelector(`[data-state="${CSS.escape(s)}"]`)?.focus({ preventScroll: true }); }
    legend.addEventListener('pointerover', e => { const s = itemOf(e)?.dataset.state ?? null; if (s !== muted) { muted = null; if (s !== hovered) { hovered = s; show(); } } });
    legend.addEventListener('pointerleave', () => { muted = null; if (hovered != null) { hovered = null; show(); } });
    legend.addEventListener('click', e => { const li = itemOf(e); if (li) toggle(li); });
    legend.addEventListener('keydown', e => { const li = (e.key === 'Enter' || e.key === ' ') && itemOf(e); if (li) { e.preventDefault(); toggle(li); } });
    let resizeFrame = 0;
    new ResizeObserver(() => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        const w = Math.round(plot.clientWidth);
        if (w !== W) { W = w; draw(); }
      });
    }).observe(plot);
    function paintNote() {
      const last = data?.days.at(-1);
      let cutoff = '';
      if (last && partialDay(last)) {
        const date = V.md(dayStart(last)), time = clock(last);
        const label = isToday(last) ? `今天（${date}）` : date;
        cutoff = `${label}的图只画到 ${time}。`;
      }
      const coverage = last ? data.states.flatMap(st => lanes.flatMap(([lane, name]) => {
        if (!isPower(st, lane) || !hasLane(st, lane)) return [];
        return [`${name}${st.label}：${powerNote(data.power[lane] || {}, st.id, total(st, lane), dayStart(data.days[0]), dayStart(last) + last.elapsed_s)}`];
      })) : [];
      note.hidden = !data; note.textContent = last ? [`图例是这 ${data.days.length} 天的合计。`, cutoff, ...coverage].filter(Boolean).join('\n') : '';
    }
    U.onBeijingDayChange(() => {
      point(hover, true);
      paintNote();
    });
    return {
      set(payload, unavailable) {
        data = payload && payload.days.length && (!pcOffline() || payload.days.some(day => lanes.some(([lane]) => day[lane]))) ? payload : null;
        const text = data ? '' : unavailable;
        U.html(wait, text ? U.waitText(text, { name: '手机和电脑逐日使用', block: true }) : ''); wait.hidden = !text; plot.classList.toggle('is-empty', !!text);
        if (data && !data.states.some(st => st.id === pinned)) pinned = null;
        W = Math.round(plot.clientWidth); hover = null; tip.hidden = true; show();
        if (!data) xs.innerHTML = '';
        paintNote();
        if (data) { plot.classList.remove('is-in'); void plot.offsetWidth; plot.classList.add('is-in'); }
      },
    };
  }
  function chartHost(el, title) { const h = document.createElement('div'); h.className = 'phone-chart'; h.innerHTML = `<h3 class="use-two__k">${fh(title, '图表', 'title')}</h3><div></div>`; el.append(h); return h.lastElementChild; }
  const rangeName = (span, inline = false) => span === '7d' ? '近 7 天' : inline ? ' 24 小时' : '24 小时';
  const rangeFailed = state => state?.readFailed || ['none', 'gone'].includes(state?.phase);
  function paintRange(key, nav = $(`grp-${key}`)?.querySelector('.phone-range')) {
    if (!nav) return;
    const shown = chartPack(key) && shownRanges[key], target = ranges[key] || '24h';
    for (const b of nav.querySelectorAll('[data-range]')) b.setAttribute('aria-pressed', String(b.dataset.range === (shown || target)));
    const state = chartStates[key], switching = shown && shown !== target;
    const status = nav.querySelector('[role="status"]');
    status.innerHTML = !switching ? '' : rangeFailed(state)
      ? U.waitMissingHtml(state.offline || pcOffline() ? null : state.nextAt,
        `${rangeName(target)}没读到，图里仍是${rangeName(shown, true)}`, true)
      : U.waitLine(U.waitWord, rangeName(target));
  }
  function rangeBar(el, key, label) {
    const nav = document.createElement('div'); nav.className = 'phone-range';
    nav.innerHTML = `<span>${label}</span><span class="fog__note" role="status"></span><span class="seg" role="group" aria-label="${label}"><button type="button" data-needs-pc data-range="24h" aria-pressed="true">24 小时</button><button type="button" data-needs-pc data-range="7d" aria-pressed="false">近 7 天</button></span>`;
    el.append(nav); paintRange(key, nav);
    nav.addEventListener('click', e => {
      const b = e.target.closest('[data-range]'), state = chartStates[key];
      if (!b || pcOffline() || (ranges[key] || '24h') === b.dataset.range && !rangeFailed(state)) return;
      ranges[key] = b.dataset.range;
      watchCharts([key]);
    });
  }
  function buildChapter(el, group) {
    const key = group.key, setters = [], text = document.createElement('div');
    const tl = (id, title, rows) => {
      if (key !== 'collect') rangeBar(el, key, key === 'usage' ? '手机和电脑的使用记录' : '上网记录');
      const host = chartHost(el, title), n = document.createElement('p');
      let graph = V.timeline(host, { rows }), rowShape = JSON.stringify(rows), data = null;
      const updateGraph = s => {
        const dataRows = s?.timeline?.rows, keys = [...new Set([...rows.map(r => r.key), ...Object.keys(dataRows || {})])];
        const nextRows = keys.map(key => ({ key, label: (s?.id === 'collect-timeline' && key === 'runs' && dataRows?.runs?.label) || rows.find(r => r.key === key)?.label || dataRows?.[key]?.label || dataRows?.[key]?.name || dataRows?.[key]?.title || dataRows?.[key]?.text || key })), shape = JSON.stringify(nextRows);
        if (shape !== rowShape) { graph?.destroy?.(); host.replaceChildren(); graph = V.timeline(host, { rows: nextRows }); rowShape = shape; }
      };
      n.className = 'use-note'; host.after(n);
      // 两条带子各记到几点：最后一次记到之后的那一小段在图上是“等下一轮记录”，不是缺数据。
      const cut = ['usage-timeline', 'collect-timeline', 'network-timeline'].includes(id) ? document.createElement('p') : null;
      if (cut) { cut.className = key === 'network' ? 'use-note phone-net-note' : 'use-note'; cut.hidden = true; n.after(cut); }
      const dayHost = id === 'usage-timeline' ? chartHost(el, '近 7 天 · 每天手机和电脑各是什么状态') : null;
      const days = dayHost && dayStack(dayHost);
      const decorate = () => timelineLabels(host, data, key);
      new ResizeObserver(() => requestAnimationFrame(decorate)).observe(host);
      setters.push(() => {
        const s = series(key, id), restricted = chartPrivate(s), daily = days && shownRanges[key] === '7d';
        host.hidden = !!daily; host.parentElement.hidden = !!daily;
        const dayS = series(key, 'usage-days');
        if (dayHost) {
          dayHost.parentElement.hidden = !daily;
          if (daily) { const payload = chartPrivate(dayS) ? null : usageDays(dayS); days.set(payload, chartMessage(key, '手机和电脑逐日使用', dayS, payload?.days)); }
        }
        if (!restricted) updateGraph(s);
        const raw = s?.timeline?.rows, visible = raw && Object.fromEntries(Object.entries(raw).filter(([, row]) => !chartPrivate(row)));
        data = restricted ? null : timeline(raw ? { ...s, timeline: { ...s.timeline, rows: visible } } : s);
        if (key === 'collect') {
          const link = data?.rows.link, style = host.querySelector('[data-row="link"]')?.style;
          const [from, to] = data?.display || [], width = to - from;
          if (style) for (const [prop, gap] of [['--phone-link-start', seconds(link?.from) - from], ['--phone-link-end-gap', to - seconds(link?.to)]]) {
            if (width > 0 && link?.spans.length) style.setProperty(prop, `${gap / width * 100}%`);
            else style.removeProperty(prop);
          }
        }
        graph.set(data); decorate();
        for (const r of host.querySelectorAll('[data-row]')) {
          const row = data?.rows?.[r.dataset.row], label = r.querySelector('.vz-tl__label')?.firstChild?.textContent || title;
          chartWait(r, key, key === 'usage' && label !== title ? `${label}使用记录` : key === 'network' ? '手机上网记录' : label, restricted ? s : raw?.[r.dataset.row] ?? s, row?.spans);
        }
        if (cut) { const text = timelineNote(id, data); cut.hidden = !text || !!daily; U.html(cut, esc(text)); }
        U.html(host.previousElementSibling, fh(title, '图表', 'title'));
        const mark = nameMark(key === 'collect' ? '手机采集记录' : key === 'network' ? '手机上网记录' : '手机和电脑使用记录', [s, ...(s?.timeline?.states?.map(state => state.label) || [])]);
        n.hidden = !mark; U.html(n, mark);
      });
    };
    if (key === 'usage') {
      tl('usage-timeline', '近 24 小时 · 手机和电脑', [{ key: 'phone', label: '手机' }, { key: 'computer', label: '电脑' }]);
      const row = document.createElement('div'); row.className = 'use-two'; el.append(row);
      const idle = document.createElement('p'); idle.className = 'use-note'; idle.hidden = true; el.append(idle);
      const shareOptions = { center: '已归类应用用时' }, shareHost = chartHost(row, '用在哪类应用'), share = V.share(shareHost, shareOptions), rankHost = chartHost(row, '哪个应用用得最久'), rank = V.rank(rankHost, { show: Infinity, keepNameOnlyRows: true, more: n => `展开（还有 ${n} 条）` });
      let usageItems, shareSource, shareWidth, shareFrame = 0;
      const paintUsageShare = () => {
        const folded = usageSlices(usageItems, viewer), legend = shareHost.querySelector('.vz-share__list');
        shareHost.style.minHeight = ''; legend.style.alignSelf = '';
        if (folded !== usageItems) {
          paintShare(shareHost, share, usageItems);
          const height = shareHost.getBoundingClientRect().height;
          // 只有分类图和排行并排时才按收起前的高度占位；窄窗口两块上下排，占位只会在圆环下面留一大块空白（M502）
          if (height && getComputedStyle(row).gridTemplateColumns.split(' ').length > 1) { shareHost.style.minHeight = `${height}px`; legend.style.alignSelf = 'start'; }
        }
        paintShare(shareHost, share, folded);
        chartWait(shareHost, key, '应用分类用量', shareSource, usageItems);
      };
      new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (!width || width === shareWidth) return;
        shareWidth = width;
        if (shareFrame) return;
        shareFrame = requestAnimationFrame(() => {
          shareFrame = 0;
          if (shareHost.isConnected === false) return;
          paintUsageShare();
        });
      }).observe(shareHost);
      const heatHost = chartHost(el, '几点在用 · 近 14 天'), heat = V.heatmap(heatHost, { max: 60, what: '用了', missingText: '这一小时没记全', today: true, ramp: 'hue', hue: 'pink' });
      let checkedApps, rankItems;
      setters.push(() => {
        const apps = series(key, 'usage-apps'), categories = series(key, 'usage-categories');
        const categoryData = chartPrivate(categories) ? null : categories, appData = chartPrivate(apps) ? null : apps, appItems = appData?.items;
        const period = usagePeriod(categoryData, appData), rankPeriod = usagePeriod(appData, categoryData);
        shareSource = categories; usageItems = categoryData?.items;
        const previous = (items, day) => items?.length && day && day !== '今天' && day.trim() !== bjDay(Date.now()) && day.trim() !== showDay(Date.now());
        const quiet = shownRanges[key] === '7d' || previous(usageItems, period) || previous(appItems, rankPeriod) ? '' : idleToday();
        const values = categoryData?.basis ? usageItems?.map(item => item.value).filter(Number.isFinite) : null;
        shareOptions.center = `${period}${categoryData?.center_label || '已归类应用用时'}`;
        shareOptions.centerValue = values?.length ? values.reduce((total, value) => total + value, 0) : undefined;
        U.html(shareHost.previousElementSibling, `${period}用在哪类应用`); U.html(rankHost.previousElementSibling, `${rankPeriod}哪个应用用得最久`);
        row.hidden = !!quiet; idle.hidden = !quiet; U.html(idle, esc(quiet)); row.classList.toggle('is-compact', usageItems?.filter(x => x.value > 0).length === 1 && (appItems?.length || 0) < 2);
        paintUsageShare();
        if (document.fonts?.status === 'loading') document.fonts.ready.then(() => { if (shareHost.isConnected) paintUsageShare(); });
        const hours = series(key, 'usage-hours'), heatmap = chartPrivate(hours) ? null : hours?.heatmap;
        if (checkedApps !== apps || !appItems) {
          checkedApps = apps;
          rankItems = appItems;
          if (shownRanges[key] === '7d' && appItems?.some(needsCoverage)) {
            window.Live.get('phone/apps', null).then(s => {
              if (apps !== series(key, 'usage-apps') || s.viewer?.kind !== viewer || s.publicPaused || denied(s.meta) || shownRanges[key] !== '7d') return;
              rankItems = withCoverage(apps, s.data);
              paintRank(rankHost, rank, rankItems, 'seconds', 's');
            }).catch(() => {});
          }
        }
        paintRank(rankHost, rank, rankItems, 'seconds', 's'); chartWait(rankHost, key, '应用用时排行', apps, appItems);
        heat.set(heatmap ? { ...heatmap, to: hours.source_at ?? chartPack(key).to } : null); chartWait(heatHost, key, '分小时的使用', hours, heatmap?.days);
      });
    } else if (key === 'network') {
      tl('network-timeline', '几点在用哪张网', [{ key: 'day', label: '上网' }]);
      const traffic = document.createElement('div'), days = document.createElement('div'); el.append(text, traffic, days);
      let charts = null;
      setters.push(() => {
        U.html(days, canReadDays() && !denied(trafficRead?.meta) && !['gone', 'paused'].includes(trafficPhase) &&
          window.PhoneDraw10?.days(trafficDays?.viewer === viewer ? trafficDays.data : null, viewer,
            trafficPhase === 'none' || trafficRead?.readFailed ? pendingRead(trafficRead) : U.waitWord, trafficOpen) || '');
        const state = phone?.network?.traffic?.state, available = ['ok', 'stale', 'partial'].includes(state);
        if (!available) {
          if (charts) traffic.after(days);
          U.html(traffic, paragraph(!done || state === 'computing' ? U.waitWord : pendingRead(phoneRead, phone?.network?.traffic?.gap)));
          charts = null; return;
        }
        if (!charts) {
          traffic.replaceChildren();
          const dailyHost = chartHost(traffic, '近 30 天每天流量');
          dailyHost.classList.add('phone-traffic-bars');
          dailyHost.after(days);
          const dailySeries = [
            { id: 'sim1', label: 'SIM1', hue: SIM1_HUE }, { id: 'sim2', label: 'SIM2', hue: 'violet' }, { id: 'wifi', label: 'Wi-Fi', hue: 'blue' },
          ];
          const daily = V.bars(dailyHost, { stack: true, unit: 'B', series: dailySeries, get missingText() { return trafficMissing(); } });
          const vals = dailyHost.querySelector('.chart__vals'), dailyNote = document.createElement('p');
          dailyNote.className = 'use-note phone-traffic-note';
          dailyHost.append(dailyNote);
          new MutationObserver(() => {
            const notes = [...vals.querySelectorAll('.chart__val:not(.vz-bars__when)')].flatMap(cell => {
              const label = cell.querySelector('.chart__label')?.textContent;
              return label ? [cell.querySelector('b[style]')?.textContent, ...[...cell.querySelectorAll('small')].map(part => `${label} ${part.textContent}`)] : [cell.textContent];
            });
            dailyNote.textContent = [...new Set(notes.filter(Boolean))].join(' · ');
          }).observe(vals, { childList: true, subtree: true, characterData: true });
          const meta = document.createElement('div'); traffic.append(meta);
          const appsHost = chartHost(traffic, '本月手机流量排行'), apps = V.rank(appsHost, { unit: 'B', show: Infinity, keepNameOnlyRows: true, more: n => `展开（还有 ${n} 条）` });
          const monthly = document.createElement('p'); monthly.className = 'use-note'; appsHost.before(monthly);
          charts = { daily, dailyHost, apps, appsHost, meta, monthly };
        }
        const ranking = series(key, 'network-traffic-apps');
        const daily = trafficBars(series(key, 'network-traffic'));
        const plot = daily ? { ...daily, labels: daily.labels.map((l, i) => {
          const d = l.text.match(/^(?:\d{4}-)?(\d{2})-(\d{2})$/);
          return d ? { ...l, title: l.title || l.text, text: d[2], sub: l.sub || (i === 0 || d[2] === '01' ? `${Number(d[1])} 月` : '') } : l;
        }) } : null;
        charts.daily.set(plot);
        const wait = charts.dailyHost.querySelector('.vz-wait:not([hidden])');
        if (wait?.textContent === U.waitWord) wait.innerHTML = U.waitCell(U.waitWord);
        paintRank(charts.appsHost, charts.apps, ranking?.items, 'bytes', 'B');
        const limits = phone.network.traffic.limits?.map(trafficLimit).join('') || '';
        U.html(charts.meta, limits);
        U.html(charts.monthly, `系统调试（含无线调试）本月 Wi-Fi ${readHtml('traffic_debug_wifi_month', '系统调试流量')} · TailSocks 本月手机流量 ${readHtml('traffic_tailsocks_mobile_month', 'TailSocks 流量')}`);
      });
    }
    else if (key === 'collect') tl('collect-timeline', '近 30 天', ['link', 'usage', 'location', 'packages', 'runs'].map((k, i) => ({ key: k, label: ['电脑连手机', '使用记录', '定位', '装机清单', '采集执行情况'][i] })));
    else if (key === 'battery') {
      rangeBar(el, key, '电量和温度走势');
      const stack = document.createElement('div'); stack.className = 'phone-battery-overlay'; el.append(stack);
      const host = chartHost(stack, '淡色底是在充电 · 左轴电量，右轴温度'), chart = C.create(host, { size: 'hero', lines: [{ id: 'battery', label: '电量', hue: 'violet' }], floor: 0, ceil: 100, showStartDate: true, sync,
        onRead([sample], pointing) {
          if (Number.isFinite(sample?.at)) host.querySelector('.chart__val b')?.append(` · ${pointing == null ? '曲线最后一点 ' : ''}${readingStamp(iso(sample.at))}`);
        } });
      const tempHost = chartHost(stack, '淡色底是在充电 · 左轴电量，右轴温度'); tempHost.parentElement.classList.add('phone-temp');
      const temp = C.create(tempHost, { size: 'hero', lines: [{ id: 'battery_temp', label: '电池温度', hue: 'pink' }], floor: 'auto', unit: '℃', sync,
        onRead(values) { const cell = tempHost.querySelector('.chart__val b'); if (cell) cell.textContent = temperature(values[0]?.value); } });
      const missing = document.createElement('p'); missing.className = 'use-note'; stack.after(missing);
      const bands = document.createElement('div'); bands.className = 'phone-charge'; host.querySelector('.chart__plot').prepend(bands);
      setters.push(() => { const p = chartPack(key), battery = series(key, 'battery'), heat = series(key, 'battery_temp');
        for (const [graph, s, label] of [[chart, battery, '电量走势'], [temp, heat, '电池温度走势']]) {
          if (Array.isArray(s?.points) && s.points.length && !chartPrivate(s)) graph.set({ ...p, series: [s] });
          else graph.wait(chartMessage(key, label, s, s?.points));
        }
        const first = battery?.stats !== undefined ? battery.stats?.firstAt : battery?.points?.find(([, v]) => v != null)?.[0];
        const from = p?.from && Date.parse(p.from) / 1000;
        const late = first - from >= 60;
        missing.hidden = !late; U.html(missing, late ? `${stamp(p.from)}–${stamp(new Date(first * 1000).toISOString())} 没记录` : '');
        const r = timeline(series(key, 'battery-charging')), row = r?.rows?.day, len = row && Date.parse(row.to) / 1000 - Date.parse(row.from) / 1000;
        U.html(bands, len > 0 ? row.spans.map(([t, state], i) => state != null && r.states[state]?.id === 'charging' ? `<i style="left:${Math.max(0, (t - Date.parse(row.from) / 1000) / len * 100)}%;width:${Math.max(0, ((row.spans[i + 1]?.[0] ?? Date.parse(row.to) / 1000) - t) / len * 100)}%"></i>` : '').join('') : ''); });
    } else if (key === 'storage') {
      const host = chartHost(el, '存储用在哪'), graph = V.share(host, { center: '已用', unit: 'B' });
      setters.push(() => { const s = series(key, 'storage-share'); host.parentElement.hidden = !s?.items; paintShare(host, graph, storageItems(s), 'B'); });
    }
    const unsaved = document.createElement('p'); unsaved.className = 'use-note'; unsaved.hidden = true; el.prepend(unsaved); if (key !== 'network') el.append(text);
    return { set() {
      for (const child of el.querySelectorAll(':scope > [data-pc-hidden]')) { child.hidden = false; child.removeAttribute('data-pc-hidden'); }
      setters.forEach(f => f()); U.html(text, details(key));
      const pack = chartPack(key), state = chartStates[key], at = pack?.to ?? pack?.at;
      const empty = pcOffline() && chartDone.has(key) && setters.length > 0 && !pack?.series?.length && !state?.publicPaused;
      const old = pack?.series?.length && (pcOffline() || state?.warming || state?.meta?.failingSince || state?.phase === 'none' || shownRanges[key] !== (ranges[key] || '24h')) && Number.isFinite(Date.parse(at));
      unsaved.textContent = empty ? missing : old ? `上次图表画到 ${stamp(at)}` : '';
      unsaved.hidden = !unsaved.textContent;
      if (empty) for (const child of el.children) if (child !== text && child !== unsaved && !child.classList.contains('phone-range') && !child.hidden) { child.setAttribute('data-pc-hidden', ''); child.hidden = true; }
    } };
  }
  const shortList = function (list, row, unit = '条', listItems = false, show = 5) {
    const rows = U.mergePrivateRows(list, { value: item => item.name ?? item.text ?? item, kind: viewer }), top = rows.slice(0, show), rest = rows.slice(show);
    const render = (item, i) => item.private_count ? `${listItems ? '<li class="row">' : '<p class="use-note">'}${U.privateSummary(item.private_count, { unit })}${listItems ? '</li>' : '</p>'}` : row(item, i);
    const remaining = rest.reduce((n, item) => n + (item.private_count || 1), 0);
    const label = `展开（还有 ${remaining} ${unit}）`;
    const summary = listItems
      ? `<summary class="more live-disclosure"><span class="disclosure-closed">${label}</span><span class="disclosure-open">收起</span> <span class="more__chev" aria-hidden="true">›</span></summary>`
      : `<summary class="more">${label}</summary>`;
    return top.map(render).join('') + (rest.length ? `${listItems ? '<li class="phone-gap-more">' : ''}<details data-fold-count="${rest.length}">${summary}${listItems ? '<ul class="rows">' : ''}${rest.map((item, i) => render(item, i + show)).join('')}${listItems ? '</ul>' : ''}</details>${listItems ? '</li>' : ''}` : '');
  };
  function collectionChain(d) {
    return [['手机采集器', d?.collector], ['电脑汇总', d?.export], ['理解库导入', d?.preferences_import]].map(([label, step]) => {
      if (step?.hidden || viewer !== 'owner' && (step?.visibility === 'owner' || step?.public === 'owner')) return detail(label, step);
      const state = step?.status ?? step?.state, text = ({ online: '在采集', running: label === '电脑汇总' ? '正在汇总' : '正在执行', ok: label === '电脑汇总' ? '汇总成功' : '导入成功', success: '导入成功', succeeded: '导入成功', failed: '失败', error: '失败', offline: '没在采集' })[state];
      const archived = pcOffline();
      const records = !archived && step?.waiting_for === 'receipt' && step.phone_run_at && step.received_run_at
        ? [['手机采集到', step.phone_run_at], ['电脑收到的执行记录截至', step.received_run_at]] : [['记录于', step?.at]];
      const times = [...records, ['最近尝试', step?.attempted_at], ['采用的收件', step?.received], ['最近成功', step?.last_ok_at], ['下次汇总', !archived && step?.next_at]].filter(([, value]) => value);
      const lastState = step?.text || text;
      const shown = label === '手机采集器' ? roundText(step) : archived ? typeof lastState === 'string' ? `最后一次记录：${lastState}` : lastState || missing
        : step?.text || (label === '电脑汇总' && !text ? step?.last_ok_at ? '上次汇总成功' : step ? '汇总回执未写状态' : '等待电脑汇总回执' : '');
      const timeout = label === '理解库导入' && U.fieldText(step?.error, viewer) === 'TimeoutExpired';
      const error = step?.error && fh(step.error, `${label}原因`);
      const why = timeout ? `<details class="phone-reading-note"><summary>原始报错</summary><code>${error}</code></details>`
        : error ? `<small class="phone-reading-note">${error}</small>` : '';
      return `<div><dt>${fh(label, '采集步骤', 'label')}</dt><dd>${U.status(step, { small: true }).lamp}${fh(timeout ? '超时没导完' : shown || text || unread(), label)}${why}${times.map(([name, value]) => `<small class="phone-reading-note">${fh(name, '时间说明')} <span class="live-unit">${stampHtml(value)}</span></small>`).join('')}</dd></div>`;
    }).join('');
  }
  function details(key) {
    if (key === 'network') return networkDetails();
    if (key === 'usage' && idleToday()) return '';
    const notes = groupMetrics(key).filter(m => m.note && !(key === 'usage' && m.lower_bound) && !noNetworkCoverage(m.id)), all = Object.keys(names).flatMap(groupMetrics);
    const body = detailBody(key) + (notes.length ? `<dl class="phone-details">${notes.map(m =>
      `<div><dt>${fh(metricLabel(m, key), names[key], 'label')}</dt><dd>${readHtml(m.id, metricLabel(m, key))}${all.find(x => x.note === m.note) === m ? `<small class="phone-reading-note">${fh(m.note && typeof m.note === 'object' ? m.note : humanText(datedReadingText(m, m.note)), `${metricLabel(m, key)}说明`)}</small>` : ''}</dd></div>`).join('')}</dl>` : '');
    return key === 'usage' ? `<div class="phone-unlock">${body}</div>` : body;
  }
  const networkPrivate = m => viewer === 'public' && (marked(m) ? m : marked(m?.value) ? m.value : null);
  const networkRow = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  const networkValue = (label, m, value, format, lower = false) => {
    const hidden = networkPrivate(m);
    if (hidden) return fh(hidden, label);
    if (typeof value !== 'number') return fh(value, label);
    const text = format(value);
    return (value > 0 && lower && isPartial(m, 'value') && !text.startsWith('不到') ? '<small>至少</small> ' : '') + esc(text);
  };
  const networkMinutes = seconds => seconds > 0 && seconds < 30 ? '不到 1 分钟' : `${Math.round(seconds / 60)} 分钟`;
  function networkDetails() {
    const walked = metric('sim_seconds'), coverage = !networkPrivate(walked) && walked?.coverage;
    const observed = coverage?.observed_s, until = readingStamp(coverage?.to), incomplete = isPartial(walked, 'value');
    const dates = networkTotals.map(networkDay), common = dates[0] && dates[0] === dates[1] && dates[0] !== '上次';
    const title = common ? `${dates[0]} 0 点起` : '分网统计';
    const todayNote = common && [until && `到 ${until}`, incomplete && observed > 0 && `只算记到的 ${networkMinutes(observed)}`].filter(Boolean).join(' · ');
    const todayRows = networkTotals.map((id, i) => {
      const label = [!common && dates[i], i === 0 ? '走 SIM 卡' : '切网'].filter(Boolean).join(' ');
      return networkRow(label, networkValue(label, metric(id), val(id) ?? reading(id), i === 0 ? networkMinutes : n => `${n} 次`, true));
    }).join('');
    const defaultMetric = metric('default_data_sim'), defaultValue = networkPrivate(defaultMetric);
    const defaultSim = !defaultValue && /^sim[12]\b/i.exec(sp(val('default_data_sim')))?.[0].toLowerCase();
    const simRows = ['sim1', 'sim2'].map(id => {
      const label = id.toUpperCase();
      return networkRow(label, networkValue(label, metric(id), readValue(id), String) + (defaultSim === id ? ' · 默认数据卡' : ''));
    }).join('') + (defaultValue ? networkRow('默认数据卡', fh(defaultValue, '默认数据卡')) : '');
    const traffic = phone?.network?.traffic;
    const project = trafficProject?.viewer === viewer && trafficProject.data?.sections?.flatMap(s => s.metrics || []);
    // 两个读口独立刷新，项目合计只补同一份流量记录，缺合计时保留分卡读数。
    const sampleAt = Date.parse(traffic?.at);
    const data = id => metric(id) || (project || []).find(m => m.id === id
      && Date.parse(m.source_at ?? m.at) === sampleAt && (m.value != null || networkPrivate(m)));
    const hiddenTraffic = networkPrivate(traffic), trafficAt = !hiddenTraffic && readingStamp(traffic?.at);
    const old = traffic?.state === 'stale' || trafficAt && traffic?.stale_after != null
      && (Date.parse(phoneVisitorAt) || Date.now()) - Date.parse(traffic.at) > traffic.stale_after * 1000;
    const trafficNote = [trafficAt && `截至 ${trafficAt}`, old && '旧读数'].filter(Boolean).join(' · ');
    const monthAt = traffic?.at, monthDay = Number.isFinite(Date.parse(monthAt)) ? bjDay(monthAt) : '';
    const month = monthDay ? `${monthDay.slice(0, 4) === bjDay(Date.now()).slice(0, 4) ? '' : monthDay.slice(0, 4) + ' 年 '}${Number(monthDay.slice(5, 7))} 月` : '本月';
    const today = readingDay('traffic_today_mobile', pcOffline(), data('traffic_today_mobile'));
    const trafficFields = [
      ['traffic_today_mobile', `${today}移动流量`],
      ...(data('traffic_month_mobile') ? [['traffic_month_mobile', `${month}移动流量`]]
        : [['traffic_month_sim1', `${month} SIM1`], ['traffic_month_sim2', `${month} SIM2`]]),
      ['traffic_month_wifi', `${month} Wi-Fi 流量`],
    ];
    const trafficRows = trafficFields.map(([id, label]) => {
      const m = data(id), value = metric(id) ? val(id) : m?.value;
      return networkRow(label, networkValue(label, m, value ?? (metric(id) ? reading(id) : unread()), bytes, true));
    }).join('');
    const heading = (title, note = '') => `<h3>${title}${note ? ` <small>${esc(note)}</small>` : ''}</h3>`;
    const hasTraffic = !hiddenTraffic && ['ok', 'stale', 'partial'].includes(traffic?.state);
    return `<div class="phone-net-summary"><div>${heading(title, todayNote)}<dl>${todayRows}</dl>
      ${heading('SIM 卡')}<dl>${simRows}</dl></div>
      <div>${heading('流量', trafficNote)}${hasTraffic ? `<dl>${trafficRows}</dl>
        ${traffic.state === 'stale' && traffic.reason ? `<p class="phone-net-note">${fh(traffic.reason, '流量更新原因')}</p>` : ''}
        ${traffic.note || traffic.state === 'partial' ? '<p class="phone-net-note">流量只算手机里还留着的记录，所以写“至少”。</p>' : ''}`
      : paragraph(hiddenTraffic || (!done || traffic?.state === 'computing' ? U.waitWord : pendingRead(phoneRead, traffic?.gap)))}</div></div>`;
  }
  function phoneAutomatic(id, previous) {
    const row = phone?.automatic_results?.[id], result = window.Live.automaticResult?.(row);
    if (!result) return '';
    if (id === '33') {
      const value = result.state === 'ok' && row.detail ? row.detail.replace(/^远程保活\s*/, '')
        : result.state === 'error' && result.at ? `${result.at} 起断开` : result.text;
      return `<span class="dev-pill"><b>远程保活</b>${esc(value)}</span>`;
    }
    if (id === '34') {
      const received = result.state === 'ok' && result.at ? `同步正常 · 上次 ${result.at} 收到电脑` : '';
      const written = window.Live.automaticTime(row.written_at || (result.state === 'missing' ? row.at : null));
      const extra = received || row.detail || (result.state === 'missing' && written ? `手机 ${written} 写了新的一份，电脑还没收到` : result.inline);
      const tone = result.state === 'ok' || result.state === 'recovered' ? 'ok' : result.state === 'error' ? 'red' : result.state === 'missing' ? 'amber' : 'gray';
      const detailText = [received && previous?.text && fh(previous.text, '短信备份写入'), esc(extra)].filter(Boolean).join(' · ');
      return `<p class="phone-status-pill" data-tone="${tone}"><i class="phone-status-pill__dot" aria-hidden="true"></i><b>短信备份到电脑</b><span>${detailText}</span></p>`;
    }
    return `<div><dt>采集保活（定时叫醒采集）</dt><dd>${esc(result.text)}${result.detail ? `<small class="phone-reading-note">${esc(result.detail)}</small>` : ''}</dd></div>`;
  }
  function batteryAlertDetail(policy) {
    if (!policy) return '';
    const thresholds = policy.thresholds.map(level => `${level}%`).join('、');
    const reset = [
      policy.reset_on_charge === true ? '充上电' : '',
      policy.reset_above != null ? `回到 ${policy.reset_above}% 以上` : '',
    ].filter(Boolean).join('或');
    const clauses = [`降到 ${thresholds} 时各提醒一次，`, `弹在 ${policy.notification_center}的“${policy.notification_app}”一组${reset ? '；' : '。'}`];
    if (reset) clauses.push(`${reset}后重新算。`);
    return `<div class="phone-battery-alert"><dt>低电量提醒</dt><dd>${clauses.map(text => `<span>${esc(text)}</span>`).join('<wbr>')}</dd></div>`;
  }
  function packageGap(g) {
    const text = typeof g.text === 'string' && !marked(g.text) ? g.text : '';
    const stoppedNote = text.match(/^(?:(\d\d-\d\d \d\d:\d\d:\d\d) 那次)?读软件清单被手机系统停了，(.+?)(?:，后来又读成了)?[。]?$/);
    const reason = stoppedNote?.[2] ?? text.match(/^系统中断了这轮装机清单；(.+?)(?:；后轮已完成)?$/)?.[1];
    const stopNote = reason?.match(/^手机系统(?:在 (\d{2}-\d{2} \d{2}:\d{2}:\d{2}) )?记为/);
    const detail = stopNote ? reason.slice(stopNote[0].length) : reason ?? g.text;
    const roundTime = at => Number.isFinite(Date.parse(at)) ? `${stamp(at)}:${String(new Date(at).getUTCSeconds()).padStart(2, '0')}` : '';
    const started = roundTime(g.from), stopped = roundTime(g.stopped_at) || stoppedNote?.[1] || stopNote?.[1];
    const recoveredBy = roundTime(g.recovered_by), nextRun = roundTime(g.recovery_started_at) || roundTime(g.to);
    const recovery = g.recovered === true
      ? recoveredBy ? `到 ${recoveredBy} 已补齐` : nextRun ? `${nextRun} 那轮补齐` : '已补齐，时间没记下'
      : g.recovered === false ? '还没补齐' : '没记是否补齐';
    return {
      main: detail === '设备状态，未说明具体原因'
        ? 'Android 因设备状态中断了装机清单采集，没说明具体是哪种状态'
        : '装机清单被系统停掉' + (detail ? ` · ${fh(detail, '停采原因')}` : ''),
      times: fh([
        started ? `${started} 开始的这轮` : '这轮开始时间没记下',
        stopped ? `${stopped} 停采` : '停采时间没记下',
        recovery,
      ].join(' · '), '装机清单停采与补齐'),
    };
  }
  function runsCutoff(m) {
    const at = readingStamp(m?.coverage?.to ?? m?.source_at ?? m?.at);
    return at && !marked(m) && (atLeast(m) || m.q === 'stale' || at !== readingStamp(phone?.received?.phone_upto)) ? ` · 截至 ${at}` : '';
  }
  function detailBody(key) {
    const d = phone?.[key];
    // 今天没用过时拿起、放下没有意义（凌晨重启也会记成一次），不画；解锁后最先打开是空表时连标题一起不画，不留空块
    if (key === 'usage') return idleToday() ? '' : `<dl class="phone-details">
      ${detail('第一次拿起', d?.first_pickup ? stampValue(d.first_pickup) : null)}
      ${detail('最后一次放下', d?.last_putdown ? stampValue(d.last_putdown) : d && !pcOffline() ? '等待放下手机的记录' : null)}</dl>
      ${Array.isArray(d?.first_after_unlock) && !d.first_after_unlock.length ? '' : `<section><h3 class="use-two__k">解锁后最先打开</h3>${markNote('解锁后应用', d?.first_after_unlock?.map(a => a.name ?? a))}
      ${d?.first_after_unlock == null ? paragraph(null) : shortList(d.first_after_unlock, a =>
        `<p class="use-note">${listName(a)}${a.count == null ? pcOffline() ? '' : ` · ${U.collectionText('次数', a)}` : ` · ${formattedHtml(a.count, lowerText(a, 'count', `${sp(a.count)} 次`), '打开次数')}`}</p>`)}</section>`}`;
    if (key === 'collect') {
      const gaps = d?.gaps == null ? `<li>${paragraph(null)}</li>` : shortList([...d.gaps].sort((a, b) => Date.parse(b.from) - Date.parse(a.from)), (g, i) => {
        const interrupted = g.kind === 'packages_interrupted' ? packageGap(g) : null;
        const main = interrupted?.main ?? fh(pcOffline() && waitingGap(g) ? ARCHIVED_PENDING : g.text, '手机空档');
        const times = interrupted?.times ?? (stampHtml(g.from) + (g.to && stamp(g.to) !== stamp(g.from) ? `–${stampHtml(g.to)}` : g.to ? ' · 不到 1 分钟' : ''));
        return `<li class="row">
        <div class="row__text">${interrupted || g.text !== phone?.why ? `<p class="row__main">${main}</p>` : ''}
          <p class="row__sub">${times}</p></div>
        <span class="row__acts">${U.actions({ id: `phone-gap-${i}`, text: g.text }, [{ kind: 'copy', label: '问情况',
          text: `帮我看看手机：${sp(g.text)}，${stamp(g.from)}，卡在哪。` }])}</span></li>`;
      }, '条', true, 5) || `<li>${paragraph('这段时间没有空档')}</li>`;
      const sms = phoneAutomatic('34', d?.helpers?.find(h => h.name === '短信备份'));
      const helpers = shortList(d?.helpers?.filter(h => h.name && !['MacroDroid', 'TailSocks'].includes(h.name) && !(sms && h.name === '短信备份')) || [], h => {
        const tone = h.state === 'online' ? 'ok' : h.state === 'offline' ? 'amber' : 'gray';
        return `<p class="phone-status-pill" data-tone="${tone}"><i class="phone-status-pill__dot" aria-hidden="true"></i><b>${fh(h.name, '辅助应用', 'label')}</b><span>${fh(h.text ?? (h.state === 'online' ? '后台在跑' : h.state === 'offline' ? '没在跑' : unread()), '辅助应用状态')}</span></p>`;
      });
      const m = metric('runs24h'), n = val('runs24h');
      const runs = marked(d?.runs24h) ? d.runs24h : marked(m) ? m : n ?? d?.runs24h;
      const runText = typeof runs === 'number' ? `跑了 ${n != null ? reading('runs24h') + runsCutoff(m) : lowerText(d, 'runs24h', runs) + ' 次'}`
        : runs ?? U.collectionText('运行次数', d, null, 'runs24h');
      return `${window.PhoneDraw10?.diagnosis(d?.diagnosis, viewer, { archived: pcOffline(), recentlyRan: roundOnTime(), visitorAt: phoneVisitorAt, read: phoneRead }) || ''}${d?.since ? '' : paragraph(d?.text)}
        <dl class="phone-details phone-collection-chain">${collectionChain(d)}${phoneAutomatic('32')}</dl>
        <h3 class="use-two__k">最近的空档</h3><ul class="rows">${gaps}</ul>
        <p class="use-note">${nightText('night_gap', '“昨夜 22–8 点缺口”算的是昨晚 22 点到今早 8 点')}：超过 35 分钟没有新定位的部分，加上使用记录事后也没补上的时段；手机系统推迟、后来补齐了的不算缺。还没核完，或较长时段的使用、执行、定位记录读不到时，那一格留空并写原因，不当成 0。</p>
        ${pcOffline() && runs == null ? '' : `<p class="use-note">个人采集 ${fh(d?.app_version ?? unread(), '采集版本')} · 近 24 小时${fh(runText, '采集次数')}</p>`}${helpers || sms ? `<div class="phone-status-pills">${helpers}${sms}</div>` : ''}
        <p class="phone-links">${d?.task_id ? `<a href="${esc(route(`/live/task/?id=${encodeURIComponent(d.task_id)}#run-results`))}">${U.withChevron('计划任务里每一轮的记录')}</a>` : ''}
          <a href="${route('/live/notifications/')}">通知发送回执 ›</a>
          ${d?.project_href ? `<a href="${esc(route(d.project_href))}">手机日记本 ›</a>` : ''}</p>`;
    }
    if (key === 'battery') return `<dl class="phone-details">
      ${d?.last_full ? detail(d.last_full_basis === 'first_sample' ? '本轮首次采到满电' : '最近读到满电', stampValue(d.last_full)) : ''}
      ${['battery_cycles', 'battery_health'].filter(id => val(id) != null).map(id =>
        detail(id === 'battery_cycles' ? '循环次数' : '电池健康', readValue(id))).join('')}
      ${batteryAlertDetail(d?.alert_policy)}</dl>`;
    if (key === 'storage') return `<dl class="phone-details">
      <div><dt>内存</dt><dd>${[!pcOffline() || val('memory_used') != null ? `已用 ${readHtml('memory_used', '内存已用')}` : '', !pcOffline() || val('memory_total') != null ? `共 ${readHtml('memory_total', '内存总量')}` : ''].filter(Boolean).join(' · ')}${memoryMeter()}</dd></div></dl>
      ${d?.growth_text ? paragraph(d.growth_text) : ''}
      <p class="phone-links"><a href="${route('/live/backup/?id=personal_media')}">手机照片备份到哪天 ›</a></p>`;
    const s = d?.system;
    // 更新看近 7 天；新装、卸载很少，看近 90 天（本人 11-24 00:39）。近 90 天的覆盖不全写清从哪天起有，旧后台没有 changes90 写“待补读数”（M642）。
    const changeRows = rows => shortList([...rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
      a => `<p class="use-note">${stampHtml(a.at)} · ${listName(a)}</p>`, '条');
    const updated = Array.isArray(d?.changes7) ? d.changes7.filter(a => a.kind === 'updated') : null;
    // 只有近 90 天的起点真的早于最早一条记录，才写哪几天没记录；记录全了、或者后台没给起点判断不了，就不写（本人 11-25 16:30，M911）
    const c90 = d?.changes90, items90 = Array.isArray(c90?.items) && c90.q !== 'unknown' ? c90.items : null;
    const start90 = Date.parse(c90?.window?.from), first90 = Date.parse(c90?.coverage?.from);
    const partial90 = !!items90 && Number.isFinite(start90) && Number.isFinite(first90) && first90 - start90 >= 86400000;
    const from90 = partial90 ? U.date(c90.coverage.from) : '';
    const recent = (kind, word) => {
      // 回包到了却缺这一项写“待补读数”；回包还没到交给 paragraph 写加载中或断线说法（读取状态四种说法，M1258）
      if (!items90) return paragraph(done ? pendingRead(phoneRead, c90?.gap) : U.waitWord);
      const rows = items90.filter(a => a.kind === kind);
      return rows.length ? changeRows(rows) : paragraph(partial90 ? `这段记录里没有${word}` : `近 90 天没有${word}`);
    };
    const section = (title, body) => `<section><h3 class="use-two__k">${title}</h3>${body}</section>`;
    const coverage = partial90 ? paragraph(`装卸记录从 ${from90} 起才有，近 90 天里 ${U.date(c90.window.from)} 到 ${from90} 没有记录`) : '';
    const week = metric('changes7_count');
    const updates = updated?.length ? paragraph(`这里列出 ${updated.length} 条更新记录，同一个应用更新多次，${d.text ? '上面只算一个应用' : '每次都记一条'}。`) + changeRows(updated) : !updated || val('changes7_count') == null
      ? paragraph(done ? pendingRead(phoneRead, week?.gap) : U.waitWord)
      : paragraph(atLeast(week) ? '近 7 天已有的记录里没有更新' : '近 7 天没有更新');
    const changes = coverage + section('更新 · 近 7 天', updates)
      + `<div class="phone-changes__side">${section('新装 · 近 90 天', recent('added', '新装'))}${section('卸载 · 近 90 天', recent('removed', '卸载'))}</div>`;
    return `<h3 class="use-two__k">应用装卸和更新</h3>${markNote('应用变化名称', [...(d?.changes7 || []), ...(items90 || [])].map(a => a.name ?? a))}<div class="phone-changes">${changes}</div>
      <dl class="phone-details">${[['model', '型号'], ['android', 'Android'], ['build', '系统版本']]
        .map(([k, label]) => detail(label, s?.[k])).join('')}${detail('开机多久', s?.uptime_s && typeof s.uptime_s === 'object' ? s.uptime_s : V.dur(s?.uptime_s))}
        ${s?.last_boot ? detail('上次重启', stampValue(s.last_boot)) : ''}</dl>
      <p class="phone-links"><a href="${route('/live/phone/apps/')}">全部${val('apps_count') == null ? '' : ` ${readHtml('apps_count', '应用数量')} 个`}应用 ›</a></p>`;
  }
  // 内存那行下面一条用量条，样子照电脑页的比例条（M643）。
  function memoryMeter() {
    const used = val('memory_used'), total = val('memory_total');
    if (typeof used !== 'number' || typeof total !== 'number' || !(total > 0)) return '';
    const share = Math.max(0, Math.min(1, used / total));
    return `<span class="phone-meter" role="img" aria-label="内存已用 ${Math.round(share * 100)}%"><i style="--v:${share.toFixed(3)}"></i></span>`;
  }
  // 首屏底下的型号和规格，样子照电脑页台式机那一块（M643）。规格从机器上低频取（data.device），回包里有哪项才显示哪项，带截至哪天。
  const screenText = v => !v || typeof v !== 'object' ? '' : v.visibility || v.hidden ? fh(v, '屏幕') : [Number.isFinite(v.width_px) && Number.isFinite(v.height_px) ? `${v.width_px}×${v.height_px}` : '', Number.isFinite(v.refresh_hz) ? `${v.refresh_hz} Hz` : ''].filter(Boolean).join(' · ');
  function specHtml(s, dev) {
    const ram = dev?.ram_nominal_gb, rom = dev?.storage_nominal_gb;
    const rows = [
      ['型号', [dev?.market_name && fh(dev.market_name, '手机型号'), s?.model && fh(s.model, '手机型号')].filter(Boolean).join(' · ')],
      ['SoC', dev?.soc ? fh(dev.soc, 'SoC') : ''],
      ['规格', ram != null || rom != null ? `${[ram != null && `${fh(ram, '运行内存')} GB 运行内存`, rom != null && `${fh(rom, '存储')} GB 存储`].filter(Boolean).join(' + ')}<small>标称</small>` : ''],
      ['电池', Number.isFinite(dev?.battery_mah) ? `${Math.round(dev.battery_mah).toLocaleString('en-US')} mAh` : dev?.battery_mah ? fh(dev.battery_mah, '电池容量') : ''],
      ['屏幕', screenText(dev?.screen)],
      ['系统', [dev?.os_version && fh(dev.os_version, '系统'), s?.android != null && !/android/i.test(typeof dev?.os_version === 'string' ? dev.os_version : '') && `Android ${fh(s.android, 'Android 版本')}`, s?.build && fh(s.build, '系统版本')].filter(Boolean).join(' · ')],
      ['补丁', s?.patch ? fh(s.patch, '安全补丁') : ''],
    ].filter(([, html]) => html);
    const at = Number.isFinite(Date.parse(dev?.source_at)) && (dev.market_name || dev.soc || ram != null || rom != null || dev.os_version || dev.battery_mah || dev.screen) ? `<p class="phone-spec__at">规格截至 ${esc(U.date(dev.source_at))}</p>` : '';
    return rows.length ? `<dl class="phone-spec">${rows.map(([label, html]) => `<div><dt>${label}</dt><dd>${html}</dd></div>`).join('')}</dl>${at}` : '';
  }
  function compareText(text) {
    const match = typeof text === 'string' && /^(今天|\d{4}-\d\d-\d\d\s+)截至\s+(\d\d:\d\d)[，,]\s*(.*)$/.exec(text);
    if (match) {
      const usage = phone?.usage, at = U.archiveStamp((pcOffline() ? usage?.archive_status?.at : null) ?? usage?.comparison?.current_to);
      const reference = at || (match[1] !== '今天' ? `${U.date(match[1].trim())} ${match[2]}` : !pcOffline() ? match[2] : '');
      return reference ? `按 ${reference} 对比，${match[3]}` : `同期对比时刻：${missing}`;
    }
    if (typeof text !== 'string' || !/^(?:今天亮屏)?比近\s*7\s*天平均[多少]\s*\d+(?:\.\d+)?\s*分钟[。.]?$/.test(text.trim())) return text;
    const on = metric('screen_on');
    const at = [phone?.usage?.comparison?.current_to, on?.coverage?.to, on?.source_at, on?.at_precision === 'date' ? null : on?.at]
      .find(t => typeof t === 'string' && /[T ]\d{2}:\d{2}/.test(t) && Number.isFinite(seconds(t)));
    return at ? `当天亮屏时间统计到 ${stamp(at)}，此前 7 天的同期均值还不能计算` : '';
  }
  function packageCoverage(week) {
    const chart = series('collect', 'collect-timeline'), timeline = !chartPrivate(chart) && chart?.timeline, row = timeline?.rows?.packages;
    const end = seconds(phone?.apps?.changes90?.window?.to || phone?.at || week.checked_at || row?.to), start = end - 7 * 86400;
    const dates = new Set();
    const add = (a, b) => {
      const left = Math.max(start, a), right = Math.min(end, b);
      if (!(left < right)) return;
      for (let day = Math.floor((left + 28800) / 86400); day * 86400 - 28800 < right; day++) dates.add(day);
    };
    const first = seconds(phone?.apps?.changes90?.coverage?.from);
    if (first > start && first <= end) add(start, first);
    for (const g of phone?.collect?.gaps || [])
      if (!chartPrivate(g) && g.source === 'packages' && g.kind === 'data_gap' && !g.recovered && !waitingGap(g)) add(seconds(g.from), seconds(g.to));
    row?.spans?.forEach(([at, state], i, spans) => {
      if (timeline.states?.[state]?.id === 'gap') add(at, spans[i + 1]?.[0] ?? seconds(row.to));
    });
    const days = [...dates].sort((a, b) => a - b).map(day => U.date(iso(day * 86400)));
    return days.length ? `装机清单在 ${days.join('、')} 有时段缺记录，变化只算已记录的部分` :
      '装机清单没记全，现有记录没标出缺哪几天';
  }
  function line(key) {
    const r = phone?.received;
    if (key === 'usage' && shownRanges.usage === '7d') {
      const usage = series('usage', 'usage-days'), days = !chartPrivate(usage) && usage?.daily_states?.days || [];
      const gaps = days.filter(d => d.phone?.unrecorded > 0 || d.phone?.pending > 0);
      if (!gaps.length) return '';
      const observed = days.reduce((s, d) => s + d.elapsed_s - (d.phone?.unrecorded || 0) - (d.phone?.pending || 0), 0);
      return `手机用时在 ${gaps.map(d => showDay(d.date)).join('、')} 没记全${Number.isFinite(observed) ? '，记录覆盖 ' + V.dur(observed) : ''}`;
    }
    if (key === 'usage') return compareText(phone?.usage?.compare_text) || '';
    if (key === 'network') return val('net_kind') == null && !pcOffline() ? unread() : '';
    if (key === 'collect') {
      const gaps = phone?.collect?.gaps?.filter(g => g.kind === 'data_gap' && !g.recovered && !waitingGap(g)) || [];
      const gap = gaps[0] || r?.gap;
      const reason = typeof gap?.text === 'string' ? gap.text.trim() : '';
      const unknown = '数据有缺口，原因没查到', seeGaps = '有数据缺口，见最近的空档';
      if (gaps.length > 1) return reason && reason !== unknown && gaps.every(g => g.text === gap.text)
        ? `${reason}，见最近的空档` : seeGaps;
      if (reason === unknown && Number.isFinite(seconds(gap.from)) && seconds(gap.to) > seconds(gap.from))
        return `${stamp(gap.from)} 至 ${stamp(gap.to)} 这段时间缺少记录，原因还不知道`;
      if (gap) return reason || seeGaps;
      return r?.complete30 == null ? pcOffline() ? '' : '近 30 天 · ' + unread() : r.complete30 ? '近 30 天数据收全了' : phone?.collect?.since ? `线路从 ${U.date(phone.collect.since)} 起才有记录` : '近 30 天数据有缺';
    }
    if (key === 'battery') {
      const charging = val('charging'), at = readingStamp(chargingAt());
      if (charging == null) return pcOffline() ? '' : '充电状态 · ' + unread();
      return [charging ? '在充电' : '没充电', at && `状态 ${at} 读到`].filter(Boolean).join(' · ');
    }
    if (key === 'storage') return [!pcOffline() || val('storage_free') != null ? `还剩 ${reading('storage_free')}` : '', !pcOffline() || val('storage_total') != null ? `共 ${reading('storage_total')}` : ''].filter(Boolean).join(' · ');
    const text = phone?.apps?.text, week = metric('changes7_count');
    if (!atLeast(week)) return text || '';
    const total = Number.isFinite(val('changes7_count')) ? reading('changes7_count') : '';
    return [text, total, packageCoverage(week)].filter(Boolean).join(' · ');
  }
  const figures = { usage: [['screen_on', '亮屏'], ['longest_screen_on', '最长连续亮屏'], ['opens', '打开应用'], ['unlocks', '解锁']], network: [['sim_seconds', '走 SIM 卡'], ['network_switches', '切网'], ['sim1', 'SIM1'], ['sim2', 'SIM2']], collect: [['last_received', '最近收到'], ['night_gap', '昨夜 22–8 点缺口'], ['longest_not_run', '最长多久没采集'], ['runs24h', '近 24 小时采集了几次']], battery: [['battery', '现在'], ['battery_temp', '电池温度'], ['charges_today', '今天充电'], ['full_duration', '充满能用'], ['max_temp', '今天最高']], storage: [['storage_used', '存储已用'], ['storage_week_growth', '这周涨'], ['storage_days_to_full', '照这样约几天满'], ['memory_used', '内存已用']], apps: [['apps_count', '已装'], ['changes7_count', '近 7 天变化'], ['uptime', '开机'], ['security_patch', '安全补丁']] };
  function weekScreen() {
    const usage = series('usage', 'usage-days'), days = usage?.daily_states?.days;
    if (chartPrivate(usage) || days?.length !== 7) return null;
    const measured = days.filter(d => Number.isFinite(d.phone?.on));
    if (!measured.length) return null;
    const incomplete = measured.length !== days.length || measured.some(d => d.phone.unrecorded > 0 || d.phone.pending > 0);
    return { key: 'screen_on_7d', label: incomplete ? '近 7 天已记录亮屏' : '近 7 天亮屏',
      value: measured.reduce((total, d) => total + d.phone.on, 0), unit: 's' };
  }
  function groupMetrics(key) {
    const ids = new Set((figures[key] || []).map(([id]) => id));
    const extras = { battery: ['battery_temp', 'charging'], storage: ['storage_free', 'storage_total', 'memory_total'], network: ['net_kind', 'carrier', 'default_data_sim'] };
    (extras[key] || []).forEach(id => ids.add(id));
    return (phone?.metrics || []).filter(m => ids.has(m.id) || key === 'network' && m.id.startsWith('traffic_'));
  }
  function partialSignals(key) {
    const p = chartPack(key), stats = phone?.[key];
    return [groupMetrics(key), stats, phone?.blocks?.[key], p, p?.series,
      stats?.first_after_unlock, stats?.traffic, stats?.traffic?.limits, ...(p?.series || []).map(s => s.items)].flat(2).filter(o => o?.q === 'partial');
  }
  function phoneReadingTime(at) {
    return typeof at === 'string' && Number.isFinite(Date.parse(at)) ? U.time(at) : '';
  }
  const chargingAt = () => metric('charging')?.source_at ?? metric('charging')?.at;
  const readingStamp = at => phoneReadingTime(at) && (isTodayDay(at) ? U.time(at) : stamp(at));
  function networkHistory(reading) {
    const at = reading?.source_at ?? reading?.at;
    // 与采集端同样按三个刷新周期判旧；断连时即使最后一笔刚到也不称为现在。
    const limit = reading?.stale_after ?? reading?.refresh_seconds * 3;
    const old = pcOffline() || phone?.state === 'offline' || phone?.presence?.state === 'offline'
      || U.isStale(reading) || U.isStale(phone?.blocks?.network)
      || limit > 0 && Date.now() - Date.parse(at) > limit * 1000;
    if (!old) return '';
    return [readingStamp(at), '最后记录'].filter(Boolean).join(' ');
  }
  function paintNetworkHead(card) {
    const network = metric('net_kind'), kind = networkPrivate(network) || val('net_kind');
    if (!kind || phone?.state === 'unknown' && !pcOffline() || card.classList.contains('grp--private')) return;
    const nameId = kind === 'wifi' ? 'ssid' : 'carrier', name = networkPrivate(metric(nameId)) || val(nameId);
    const connection = kind === 'none' ? '没网' : kind === 'wifi' ? 'Wi-Fi' : typeof kind === 'string' ? esc(kind.toUpperCase()) : fh(kind, '上网');
    const vpnReading = metric('vpn_active'), hiddenVpn = networkPrivate(vpnReading), vpn = val('vpn_active');
    const vpnText = kind === 'none' || typeof kind !== 'string' ? '' : hiddenVpn ? fh(hiddenVpn, 'VPN')
      : typeof vpn === 'boolean' ? vpn ? '<b class="phone-vpn-on">开着</b>' : '没开' : '';
    const history = networkHistory(network);
    const prefix = history ? history + '：' : kind === 'none' ? '现在' : '现在走 ';
    const text = `${prefix}${connection}${typeof kind === 'string' && kind !== 'none' && name ? ' ' + fh(name, kind === 'wifi' ? 'Wi-Fi 名' : '运营商') : ''}${vpnText ? ` · <span class="phone-vpn">VPN ${vpnText}</span>` : ''}`;
    U.html(card.querySelector('.grp__said'), text, false);
    const at = !history && readingStamp(network?.source_at ?? network?.at);
    card.querySelector('.grp__cutoff').textContent = at ? `截至 ${at}` : '';
  }
  function receivedTimes(received) {
    const status = readingStamp(received?.phone_upto), last = readingStamp(received?.last_at);
    return [status && `采集器状态 ${status}`, last && `电脑最近收件 ${last}`].filter(Boolean).join(' · ');
  }
  function lastOnlineNote(d, disconnected) {
    if (!disconnected && (['online', 'warming'].includes(d?.state) ||
      d?.state === 'partial' && (d.link?.since || d.lamp_q === 'ok' && d.last_online === d.at))) return '';
    const time = phoneReadingTime(d?.last_online);
    // last_online 是电脑上次用调试连接连上手机的时刻：手机整台离线时照旧叫“上次确认在线”，并写明是两条路都找不到；
    // 只有调试连接断时手机可能还在线，改叫“电脑最后连上手机”，不让人以为手机不在线（主持 11-26 定）
    if (d?.presence?.state === 'offline') return ['电脑的调试连接和 Tailscale 都找不到手机', time && `上次确认在线 ${shortDate(d.last_online)} ${time}`].filter(Boolean).join(' · ');
    if (d?.state === 'offline') return time ? `电脑最后连上手机 ${shortDate(d.last_online)} ${time}` : '';
    return time ? `上次确认在线 ${shortDate(d.last_online)} ${time}` : '';
  }
  function showReceivedTimes(card, text) {
    let note = card.querySelector('[data-phone-received-times]');
    if (!text) { note?.remove(); return; }
    if (!note) {
      note = document.createElement('span');
      note.dataset.phoneReceivedTimes = '';
      note.className = 'row__sub';
      card.querySelector('.grp__title').append(note);
    }
    note.textContent = text;
  }
  function missingReadingNames(metrics, missingReadings) {
    const chinese = /[\u3400-\u9fff]/;
    const names = Object.fromEntries((metrics || []).filter(m => chinese.test(sp(m.label)) && !marked(m.label)).map(m => [m.id, m.label]));
    if (Array.isArray(missingReadings)) names.readings = missingReadings.map(id => names[id] || (chinese.test(id) ? id : '')).filter(Boolean).join('、');
    return names;
  }
  function distinctNotes(...shown) {
    const parts = value => typeof value === 'string' ? value.split(/\s*·\s*/).map(s => s.trim()).filter(Boolean) : [];
    const seen = shown.flatMap(parts);
    return value => parts(value).filter(text => {
      if (seen.some(s => s === text || U.sameCutoffNote(s, text))) return false;
      seen.push(text); return true;
    }).join(' · ');
  }
  // 卡头悬停提示：只写行里看得见的几句，不重复，中间用“ · ”隔开（上面去掉“上网和流量 · ”这类前缀以后再写，免得提示里还是旧字）。
  function lineTip(card) {
    const line = card.querySelector('.grp__line');
    if (!line) return;
    const seen = new Set(), visible = n => n.nodeType !== 1 || getComputedStyle(n).display !== 'none';
    const parts = [...line.childNodes].filter(visible).flatMap(n => n.nodeType === 1 && n.matches('.grp__status') ? [...n.childNodes].filter(visible) : [n])
      .flatMap(n => n.textContent.split(/\s*·\s*/)).map(t => t.trim()).filter(t => t && !seen.has(t) && seen.add(t));
    if (parts.length) line.title = parts.join(' · '); else line.removeAttribute('title');
  }
  function tidyGroupStatus(card, key) {
    const said = card.querySelector('.grp__said'), status = card.querySelector('.grp__status'), cutoff = card.querySelector('.grp__cutoff');
    const unique = distinctNotes(said.textContent, cutoff.textContent);
    const cleaned = status.cloneNode(true);
    const bare = [...cleaned.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
    for (const node of bare) node.data = unique(node.data);
    status.toggleAttribute('data-leading-note', bare.some(node => node.data));
    for (const block of cleaned.querySelectorAll(':scope > [data-block]')) {
      const text = unique(block.textContent.replace(`${names[key]} · `, ''));
      if (text) U.html(block, fh(text, names[key]));
      else block.remove();
    }
    if (key === 'battery' && status.hasAttribute('data-leading-note')) cleaned.querySelector(':scope > [data-block]')?.prepend(' · ');
    U.html(status, key === 'battery' ? cleaned.innerHTML.replace(/电池读数(?=[^<>]*(?:<|$))/g, '<span class="phone-battery-word">电池读数</span>') : cleaned.innerHTML, false);
  }
  function refresh() {
    const received = receivedTimes(phone?.received);
    const keys = [...new Set([...Object.keys(names), ...(phone?.groups || []).map(g => g.key || g.id).filter(Boolean)])];
    board.set(keys.map((key, i) => {
      const given = phone?.groups?.find(g => (g.key || g.id) === key);
      const day = key === 'usage' && (shownRanges.usage === '7d' ? '近 7 天' : usageDay());
      const name = day ? day + '怎么用的' : names[key] || [given?.label, given?.name, given?.title, given?.text].find(value => value && (typeof value !== 'string' || value.trim())) || key;
      if (!Object.hasOwn(names, key)) {
        const color = Array.from(key).reduce((n, c) => (n + c.codePointAt(0)) % palettes.length, 0);
        return {
          ...given, key, name, pic: groupPics.apps, palette: palettes[color], line: given?.why || given?.reason || '',
          figures: given?.figures || (phone?.metrics || []).filter(m => m.group === key).map(m => ({
            key: m.id, label: m.label || m.name || m.title || m.id, text: reading(m.id),
          })),
        };
      }
      const raw = phone?.blocks?.[key], group = given;
      const ranged = ['usage', 'network', 'battery'].includes(key) && !chartPrivate(group) && !chartPrivate(raw);
      const history = ranged && chartPack(key)?.series?.some(s => !chartPrivate(s) && (s.daily_states?.days?.length ||
        s.items?.length || s.points?.some(([, v]) => Number.isFinite(v)) || Object.values(s.timeline?.rows || {}).some(r => !chartPrivate(r) && r?.spans?.length)));
      // 当天概要与图表分别读取。当天缺记录也保留已有的历史，以及原来切到七天的入口。
      const available = !chartsBlocked() && (history || ranged && !pcOffline() && chartDone.has(key) && !denied(chartStates[key]?.meta) && !chartStates[key]?.publicPaused);
      if (!available && done && phone?.state === 'unknown' && !pcOffline()) return { key, name, pic: groupPics[key], palette: palettes[i], ...given, line: pendingRead(phoneRead, given?.why), empty: true, figures: [] };
      const headerNote = text => ['collect', 'apps'].includes(key) && typeof text === 'string'
        ? text.split(' · ').filter(part => !/^(?:记录未覆盖完整统计时段，只统计已观察部分|近 24 小时有时段缺执行回执，只统计已经收到的次数)[。.]?$/.test(part.trim())).join(' · ') : text;
      const g = key === 'collect' ? collectionMeta(group) : group;
      const sourceBlock = key === 'collect' ? collectionMeta(raw) : raw;
      const block = sourceBlock && { ...sourceBlock, reason: sp(sourceBlock.reason), summary: sp(g?.reason) }, b = V.blockState(block, pcOffline());
      const missingNames = g?.partial?.length ? { ...missingReadingNames(phone?.metrics, g.missing_readings), ...g.missingNames } : g?.missingNames;
      const compact = key === 'battery' || key === 'storage', status = compact && g ? U.status(g, { missingNames }).note || '' : '';
      const inStatus = value => { const html = value && status && U.fieldHtml(value, { name: '状态说明' }); return html && status.includes(html); };
      const reason = inStatus(g?.reason) ? '' : headerNote(g?.reason);
      const limited = key === 'usage' && shownRanges.usage !== '7d' && groupMetrics(key).find(m => !chartPrivate(m) && m.lower_bound && m.note);
      const scope = limited && datedReadingText(limited, limited.note);
      const summary = !reason && scope || line(key);
      // 卡头已单独标出充电状态的采时；同一笔电池读数的截至不再重复写。
      if (key === 'battery' && b?.text && val('charging') != null && seconds(chargingAt()) === seconds(block.source_at ?? block.at)) {
        const cutoff = `截至 ${stamp(chargingAt())}`;
        b.text = b.text.split(' · ').filter(text => text !== cutoff).join(' · ');
      }
      if (compact && b?.text && g) {
        const cutoff = U.olderNote?.(block.at, block) || '', at = block.source_at ?? block.at, statusAt = g.source_at ?? g.at;
        const sameCutoff = cutoff && seconds(at) === seconds(statusAt) && [status, sp(g.why)].some(text =>
          text.includes(cutoff) || /最后读到|上一次读到|最近一次记录于|截至|采样/.test(text) && text.includes(cutoff.split(' ').at(-1)));
        if (sameCutoff && b.text.startsWith(cutoff)) b.text = b.text.slice(cutoff.length).replace(/^ · /, '');
        if (block.reason && inStatus(raw.reason) && b.text.endsWith(block.reason)) b.text = b.text.slice(0, -block.reason.length).replace(/ · $/, '');
      }
      const source = key === 'network' && ['ok', 'stale', 'partial'].includes(phone?.network?.traffic?.state)
        ? [['traffic_today_mobile', `${readingDay('traffic_today_mobile')}手机流量`], ...(metric('traffic_month_mobile') ? [['traffic_month_mobile', '本月手机流量']] : [['traffic_month_sim1', '本月 SIM1'], ['traffic_month_sim2', '本月 SIM2']]), ['traffic_month_wifi', '本月 Wi-Fi']] : figures[key];
      const weekly = key === 'usage' && shownRanges.usage === '7d' && weekScreen();
      const figs = source.filter(([id]) => (id !== 'last_received' || !received) && (!pcOffline() || id === 'screen_on' && weekly || val(id) != null || metric(id)?.accumulating || id === 'last_received' && phone?.received?.last_at) && (!['charges_today', 'full_duration', 'max_temp', 'storage_week_growth', 'storage_days_to_full'].includes(id) || val(id) != null || metric(id)?.accumulating)).map(([id, label]) => {
        const m = metric(id), n = val(id);
        if (key === 'usage' && shownRanges.usage === '7d') {
          if (id === 'screen_on' && weekly) return weekly;
          label = readingDay(id, pcOffline(), m, '') + label;
        }
        if (id === 'night_gap') label = nightText(id, label);
        if (key === 'battery' && n != null) label = datedReadingText(m, label);
        if (networkTotals.includes(id)) label = [networkDay(id), label].filter(Boolean).join(' ');
        const covered = m?.coverage?.observed_s ?? m?.covered_s;
        if (n != null && atLeast(m) && Number.isFinite(covered)) label += ` · 记录覆盖 ${V.dur(covered)}`;
        if (id === 'runs24h' && typeof n === 'number') label += runsCutoff(m);
        const value = typeof n === 'number' && m?.unit && m.unit !== '℃' && !isPartial(m, 'value') && !(m.unit === 'B' && Math.abs(n) < 1024 && n !== 0) ? { value: n, unit: m.unit } : { text: reading(id) };
        if (id === 'apps_count' && n != null) value.text = lowerText(m, 'value', `${sp(n)} 个应用`);
        if (id === 'last_received') value.text = phone?.received?.last_at ? U.cutoffStamp(phone.received.last_at) : unread();
        const gap = /没有记录|还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|没读全|没记录|未记录|数据缺口|暂时读不到/.test(value.text || '') ? value.text : '';
        if (gap) { delete value.value; delete value.unit; value.text = ''; }
        const timed = id === 'battery' && n != null && batteryAt();
        return { gap, key: id, label: timed ? `电量 · ${timed}` : pcOffline() && label === '现在' ? '电量' : label, ...value };
      });
      const partial = partialSignals(key);
      const display = summary && (key === 'usage' && typeof summary === 'string' ? summary : humanText(summary));
      const statusShowsReason = U.status(g).tone !== 'none';
      const lineText = phone?.state === 'unknown' ? unread() : [display, !statusShowsReason && g?.why && humanText(g.why)].filter(text => text && (key !== 'collect' || text !== names[key])).join(' · ');
      const unique = distinctNotes(lineText, statusShowsReason && sp(g?.why), statusShowsReason && sp(g?.stale_text));
      // 断线时块里的“最近一次记录于”已照读数时刻带上日期（M1629），跟状态那句后台原句字面不再相同；两边是同一次读数（时刻相同）就只留状态那句，不写两遍
      const sameTime = seconds(block?.source_at ?? block?.window?.to ?? block?.to ?? block?.at) === seconds(g?.source_at ?? g?.at);
      const sameReading = sameTime && [g?.why, g?.stale_text].some(U.isCutoffNote) &&
        (pcOffline() && statusShowsReason && U.isCutoffNote(b?.text) || key === 'usage' && (U.isCutoffNote(b?.text) || /^上次记录\s+\d/.test(b?.text || '')));
      const networkHead = key === 'network' && (val('net_kind') != null || networkPrivate(metric('net_kind')));
      const blockText = networkHead ? '' : sameReading ? key === 'usage' ? unique(b?.reason) : '' : unique(headerNote(sourceBlock !== raw && b?.reason ? b.reason : b?.text));
      const gaps = networkHead ? [] : [scope, ...partial.map(o => headerNote(datedReadingText(o, o.gap)))].filter(text => text && !inStatus(text)).map(text => unique(humanText(text))).filter(Boolean);
      if (history && shownRanges[key] === '7d' && (b?.empty || phone?.state === 'unknown' ||
          key === 'network' && networkTotals.some(noNetworkCoverage) || key === 'usage' && metric('screen_on')?.coverage?.observed_s === 0)) {
        gaps.unshift('今天缺少记录，图表显示近 7 天已记录的部分');
      }
      return { ...g, key, name, pic: groupPics[key], palette: palettes[i], missingNames, reason: compact && typeof reason === 'string' && reason && !marked(reason) ? [...new Set([lineText, humanText(reason)].filter(Boolean))].join(' · ') : reason,
        // 还没滑近的图没有发起读取，不能让直达链接等着它回包。
        readName: done && !b?.wait ? chartNames[key] : readingNames[key],
        readStartedAt: chartStarts[key] ?? null, line: lineText, wait: !done || b?.wait && !history || !chartDone.has(key),
        empty: partial.length || available ? false : b?.empty, blocks: [...(blockText ? [{ key: names[key], ...b, text: blockText }] : []), ...gaps.map(text => ({ key: names[key], state: 'partial', text }))], figures: figs, build: buildChapter };
    }));
    for (const card of board.cards()) {
      card.id = `grp-${card.dataset.key}`;
      if (card.dataset.key === 'collect') showReceivedTimes(card, received);
      U.blockNote(card, chartStates[card.dataset.key]);
      if (card.dataset.key === 'network') paintNetworkHead(card);
      for (const node of card.querySelectorAll('.grp__said')) node.classList.toggle('row__sub', /这块还没算好/.test(node.textContent));
      tidyGroupStatus(card, card.dataset.key);
      if (card.dataset.key === 'usage' && !card.querySelector('.grp__extra:not([hidden])') && !card.querySelector('.grp__line').textContent.trim()) {
        U.html(card.querySelector('.grp__said'), U.waitText(chartDone.has('usage') ? pendingRead(chartStates.usage) : U.waitWord, { name: '使用记录', block: true }));
      }
      const said = card.querySelector('.grp__said');
      if (Object.hasOwn(names, card.dataset.key) && !watches[card.dataset.key] && !pcOffline() && (!said.textContent.trim() || U.isWait(said.textContent))) U.html(said, U.waitCell(U.waitWord, names[card.dataset.key]), false);
      lineTip(card);
      for (const fig of card.querySelectorAll('.grp__fig')) { fig.toggleAttribute('data-lower', isPartial(metric(fig.dataset.key), 'value')); fig.toggleAttribute('data-accumulating', metric(fig.dataset.key)?.value === null && !!metric(fig.dataset.key)?.accumulating); }
    }
  }
  const board = V.board($('board'), { key: 'phone', sync, onCount(c) {
    const warns = phone?.why ? [] : (phone?.groups || []).filter(g => ['red', 'yellow'].includes(g.level) && g.reason && phone?.state !== 'offline' && phone?.blocks?.[g.key]?.state !== 'stale' && !phone?.collect?.gaps?.some(gap => gap.text === g.reason));
    U.html(part('warns'), warns.map(g => `<li>${g.key ? `<a href="#grp-${g.key}" data-goto="${g.key}">${fh(g.reason, names[g.key], 'label')}</a>${marked(g.reason) ? ' · ' + fh(g.reason, names[g.key]) : ''}` : fh(g.reason, '手机状态')}</li>`).join(''));
    part('warns').hidden = !warns.length;
  } });
  const tags = [['battery', '电量', 'battery', [61.5, 43], [76, 42]], ['network', '上网卡', 'sim2', [62, 15], [76, 16]], ['storage', '存储剩', 'storage_free', [60, 69], [76, 70]], ['battery', '电池温度', 'battery_temp', [59.5, 68], [48, 85]], ['usage', '解锁', 'unlocks', [55, 42], [46, 27]]];
  function datedHeaderNote(value, at) {
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(at))) return value;
    return value.replace(/((?:最近一次记录于|数据截[止至])\s*)(\d{1,2}:\d{2})(?!\d)/g,
      (text, lead, time) => U.time(at) === time ? `${lead.trimEnd()} ${showDay(at)} ${time}` : text);
  }
  function collectionLag(d) {
    if (pcOffline() || !['online', 'partial'].includes(d?.state) || ['offline', 'unknown'].includes(d.presence?.state) ||
      (d.connection ? d.connection.state !== 'online' : d.state === 'partial' && !d.link?.route)) return '';
    const on = metric('screen_on'), apps = metric('changes7_count');
    // 应用最后变化的时间不代表清单最后核对时间。
    const readings = [
      ['usage', '使用记录', on, on?.coverage?.to || d.usage_at || on?.at],
      ['packages', '装机清单', apps, apps?.checked_at || metric('apps_count')?.at],
    ];
    const checked = seconds(d.connection?.at || d.at || phoneVisitorAt);
    const late = readings.flatMap(([source, name, row, at]) => {
      const limit = row?.stale_after || pendingSeconds() || row?.refresh_seconds * 2;
      const gap = d.collect?.gaps?.find(g => g.source === source && g.kind === 'data_gap' && !g.recovered &&
        !marked(g) && (at ? seconds(g.from) === seconds(at) : seconds(g.to) >= checked));
      const cutoff = at || gap?.from;
      const stamp = !marked(row) && !gap?.waiting_for && limit > 0 && checked - seconds(cutoff) > limit && readingStamp(cutoff);
      return stamp ? [`${name}停在 ${stamp}`] : [];
    });
    return late.length ? `手机已连接，统计有缺口（${late.join('，')}）` : '';
  }
  function phoneStatusNote(d, dated) {
    // 手机连不上（电脑是好的）：大字写了从几点起，下面写了最后连上的时刻，不再一组组列哪些读数没刷新（M1841）
    if (d?.state === 'offline' && !pcOffline()) return [d.attention_count > 0 && `${esc(d.attention_count)} 项要处理`, d.ai_fixing_count > 0 && U.nowrap(`AI 在修 ${d.ai_fixing_count} 件`)].filter(Boolean).join(' · ');
    const missingNames = d?.partial?.length ? missingReadingNames(d.metrics, d.missing_readings) : {};
    const gray = (d?.groups || []).filter(g => ['gray', 'off'].includes(g.level)).map(g => {
      const name = names[g.key] || g.label || g.name;
      const reason = g.why || U.staleText(g), block = d?.blocks?.[g.key];
      const shown = dated ? datedHeaderNote(reason, g.source_at ?? g.at ?? block?.source_at ?? block?.at) : reason;
      return name && (reason && !sp(d?.why).startsWith(sp(reason))
        ? fh(name, '读数') + '：' + fh(shown, '状态说明') : fh(name, '读数') + (reason ? '读数未刷新' : '读不准'));
    }).filter(Boolean);
    const identified = gray.length > 0 && gray.length === d?.gray_count;
    const original = d?.why ? fh(d.why, '状态说明') : '';
    const why = dated && d?.why ? fh(datedHeaderNote(d.why, d.source_at ?? d.at), '状态说明') : original;
    let note = U.status(identified ? { ...d, gray_count: 0 } : d, { missingNames, showZeroFixing: false }).note;
    if (original && original !== why) note = note.replace(original, () => why);
    return [esc(collectionLag(d)), identified && gray.join(' · '), why && !note.includes(why) && why, note].filter(Boolean).join(' · ');
  }
  function phoneHeroStatus() {
    if (!phone) return U.status(phone);
    const level = U.phoneLampLevel(phone, pcOffline());
    return U.status(level != null ? { ...phone, level } : phone);
  }
  function render() {
    hero.classList.toggle('phone-unread', done && phone?.state === 'unknown' && !pcOffline());
    const heading = headText(phone), headingGap = /没有记录|还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|没读全|没记录|暂时读不到/.test(heading);
    const headingAt = /电量\s*\d{1,3}\s*%/.test(heading) && batteryAt();
    // 标题、连接条、卡片辉光与图表回调共用 phoneHeroStatus()，避免旧绿灯残留或被图表回调覆盖。
    const heroStatus = phoneHeroStatus();
    // 大字里的“至少”用小字，跟下面各组大数里的“至少”一个样子，并跟后面的数连在一起折行；只换大字那一段（灯后、后半句和截止说明之前）的第一处（M1634）
    U.html(part('head'), (heroStatus.lamp + U.head(headingGap || marked(heading) ? '手机' : [heading, headingAt].filter(Boolean).join(' · '), { lamp: false }))
      .replace(/^((?:(?!<span class="head__(?:tail|cutoff|marker)").)*?)至少 (<span class="live-unit">[^<]*<\/span>)?/s, '$1<span class="head__keep"><small class="head__lower">至少</small> $2</span>'));
    const screen = metric('screen_on'), usage = phone?.blocks?.usage, usageHasCutoff = U.isStale(usage) &&
      (U.isReadingCutoff(usage.stale_text || usage.reason) || Number.isFinite(Date.parse(usage.source_at ?? usage.at)));
    let old = pcOffline() ? phone?.state === 'unknown' ? missing : '' : phone?.state === 'offline' ? [U.staleText({ ...phone, stale: true }, phone.received?.last_at), phone.offline?.cause].filter(Boolean).join(' · ')
      : !idleToday() && !usageHasCutoff ? U.staleText({ ...screen, stale: U.isStale(screen) || U.isStale(phone),
        summary: phone?.why || phone?.groups?.find(g => g.key === 'usage')?.reason }, screen?.source_at ?? screen?.at) : '';
    if (old && [phone?.why, ...(phone?.groups || []).filter(g => ['red', 'yellow'].includes(g.level)).map(g => g.reason)].some(text => sp(text).includes(sp(old)))) old = '';
    const usageGap = val('screen_on') == null ? metric('screen_on')?.gap || phone?.blocks?.usage?.reason || phone?.reason : '';
    // 后台给了 presence、两条路的证据都不够（unknown），调试连接也不是确实断了：大字照旧放真采到的读数，
    // “手机连接正在核对”放在小字最前面，不让上次读数的说明把它挤掉（主持 11-26 01:56 定）
    const unclear = phone?.state !== 'offline' && phone?.presence?.state === 'unknown' && !heading.includes('连接状态');
    const noteHtml = value => U.fieldHtml(value, { name: '手机状态', place: 'body', kind: viewer });
    const lastOnline = lastOnlineNote(phone, pcOffline());
    const dated = pcOffline() || !!lastOnline || [phone?.why, ...(phone?.groups || []).map(g => g.why)]
      .some(text => /(?:最近一次记录于|数据截[止至])\s*(?:\d{4}-)?\d{1,2}-\d{2}\s+\d{1,2}:\d{2}/.test(sp(text)));
    const noteText = [...new Set([phoneStatusNote(phone, dated), unclear && '手机连接正在核对',
      noteHtml(dated ? datedHeaderNote(old || usageGap, phone?.state === 'offline' && old ? phone?.received?.last_at : screen?.source_at ?? screen?.at) : old || usageGap),
      headingGap && noteHtml(heading), nameMark('手机读数', phone?.metrics?.flatMap(m => [m.label, m.value]))].filter(Boolean))].join(' · ');
    const notes = [noteText, esc(lastOnline)].filter(Boolean).join('<br>').replace(/<[^>]+>|[^<]+/g, segment => segment.startsWith('<') ? segment : segment
      .replace(/(?:(?:\d{4}-)?\d{1,2}-\d{2}[ \t]+)?\d{1,2}:\d{2}(?::\d{2})?(?!\d)/g, '<span class="phone-keep">$&</span>')
      .replace(/[ \t]+(?=[，。；])/g, ''));
    part('note').hidden = !notes; U.html(part('note'), notes);
    const helpers = phone?.collect?.helpers || [], routeName = !linkOff && ['online', 'partial'].includes(phone?.state) && { lan: '家里 Wi-Fi', tailscale: 'Tailscale', bluetooth: '蓝牙' }[phone?.link?.route];
    const connected = phone?.state === 'online' || phone?.state === 'partial' && !lastOnline;
    // 电脑连接状态跟页顶一致，即使手机读数来自上次。
    const collector = { name: '个人采集', ...phone?.collect?.collector };
    collector.text = roundText(collector);
    // 采集和辅助应用后台说没在跑（state offline，冻结算 frozen）时，前面点一颗琥珀小灯，跟全站有毛病的标签同一个画法；在跑的照旧不点。断线看随站数据时字写的是当时的记录，不点（M1635）
    const flagged = h => !pcOffline() && h?.level == null && ['offline', 'frozen'].includes(h?.state) ? { ...h, level: 'yellow' } : h;
    const heroLevel = U.phoneLampLevel(phone, pcOffline());
    const linkLevel = linkOff || heroLevel === 'gray' || !connected ? 'gray' : heroLevel === 'green' || (!phone?.link?.level || phone.link.level === 'gray') ? 'green' : phone?.link?.level;
    U.html(part('devs'), [{ ...phone?.link, level: linkLevel, name: ({ computer: '电脑', phone: '手机' })[phone?.link?.device || phone?.link?.id || 'computer'] || phone?.link?.label || phone?.link?.name || phone?.link?.title || phone?.link?.text || phone?.link?.device || phone?.link?.id, state: phone?.state, text: linkOff || `${connected ? '连着' : phone?.state === 'offline' ? '连不上' : unread()}${routeName ? ` · 经 ${routeName}` : ''}` }, flagged(collector), ...helpers.filter(h => ['MacroDroid', 'TailSocks'].includes(h.name)).map(flagged)].map(h => `<span class="dev-pill">${U.status(h, { small: true }).lamp}<b>${fh(h.name, '辅助应用', 'label')}</b><span>${keepNo(fh(helperText(h), '设备状态'))}</span></span>`).join('') + phoneAutomatic('33'));
    const s = phone?.apps?.system;
    U.html(part('system'), specHtml(s, phone?.device));   // 规格只摆取到过的项，不写“未读到”（本人 11-24 01:40）
    U.html(part('lines'), tags.map(t => `<line x1="${t[3][0]}" y1="${t[3][1]}" x2="${t[4][0]}" y2="${t[4][1]}"/>`).join(''), false);
    U.html(part('tags'), tags.map(([key, label, id, pt, pos]) => {
      // 断连跨日时，缺数原因和最后记录已在卡头；长句放进插画会压住上网卡。
      const value = id === 'unlocks' && phone?.state === 'offline' && val(id) == null ? '未收到新记录'
        : id === 'sim2' ? (sp(val('net_kind')).startsWith('sim') ? netText() : reading('default_data_sim')) : topReading(id);
      if (marked(value) || !value && pcOffline()) return '';
      const text = /还在采集|开始记/.test(value) || label && value.startsWith(label) ? value : label ? `${label} ${value}` : value;   // 名称和读数之间留空：“解锁 31 次”“电量 11%”“解锁 至少 77 次”，在线、断线一样（M1634、v28 复看 05-4）
      const timed = id === 'sim2' ? networkHistory(metric(sp(val('net_kind')).startsWith('sim') ? 'net_kind' : 'default_data_sim'))
        : id === 'battery' && val(id) != null && batteryAt();
      return `<i class="mach__pt" style="left:${pt[0]}%;top:${pt[1]}%"></i><a class="mach__tag" href="#grp-${key}" data-goto="${key}" style="left:${pos[0]}%;top:${pos[1]}%">${fh(text, label || '手机读数', 'button')}${timed ? `<small>${esc(timed)}</small>` : ''}</a>`;
    }).join(''));
    if (done && phone?.state === 'unknown' && !pcOffline()) for (const key of ['devs', 'system', 'tags', 'lines']) U.html(part(key), '');
    const odd = phone?.state === 'online' ? (phone?.odd || []).filter(o => !/解锁/.test(o.text)) : [];
    $('odd').hidden = !odd.length; U.html($('odd'), odd.map(o => `<span class="odd-pill">${fh(compareText(o.text), '手机变化')}${note(o) ? ` · ${note(o)}` : ''}</span>`).join(''));
    refresh(); Light.tone(hero, heroStatus.tone);
  }
  for (const a of document.querySelectorAll('.stage a[href^="/live/"]')) a.href = route(a.getAttribute('href'));
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  hero.addEventListener('click', e => { const a = e.target.closest('[data-goto]'); if (a) { e.preventDefault(); board.open(a.dataset.goto, true); $(`grp-${a.dataset.goto}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  const bar = U.topbar({ ask: () => phone ? `帮我看看手机：${headText(phone)}；${line('collect')}；${sp(phone.reason || '')}。请说明现在的情况。` : '' });
  Light.add(hero); const read = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(2), name: '手机' });
  let lit = false;
  function lightUp() { if (!lit) { lit = true; Light.lightUp([hero, ...board.cards()]); } }
  refresh();
  // 直达的组跟首屏一起读，滚动和手动让开仍交给共用脚本。
  const groupHash = () => {
    const key = location.hash.slice(5);
    if (!location.hash.startsWith('#grp-') || !Object.hasOwn(names, key)) return;
    board.open(key, true);
    watchBlock(key);
  };
  function clearDays() {
    trafficDaysWatch?.stop(); trafficDaysWatch = trafficDays = trafficRead = trafficPhase = null; trafficOpen = false;
  }
  function watchTraffic() { if (trafficStarted) return; trafficStarted = true; window.Live.watch('projects/phone-collector', null, { link({ data, meta, publicPaused }) {
    const blocked = !!(publicPaused || denied(meta) && meta?.source !== 'fallback');
    if (trafficProject?.data === data && trafficProject?.viewer === meta.viewer?.kind && trafficProject?.denied === blocked) return;
    trafficProject = { data, viewer: meta.viewer?.kind, denied: blocked };
    if (!canReadDays()) clearDays();
    if (phone) refresh();
  } }); }
  $('board').addEventListener('toggle', e => {
    if (e.target.id !== 'phone-traffic-days' || !e.target.isConnected) return;
    trafficOpen = e.target.open;
    if (!trafficOpen || !canReadDays() || trafficDaysWatch) return;
    trafficDaysWatch = window.Live.watch('projects/phone-collector/records', { section: 'traffic_days30' }, {
      phase(s) {
        const rows = s.viewer?.kind === viewer && !s.publicPaused && !denied(s.meta) && s.data;
        const update = !rows || rows !== trafficDays?.data || s.phase !== trafficPhase;
        trafficPhase = s.phase; trafficRead = s;
        trafficDays = rows ? { data: rows, viewer } : null;
        if (phone && update) refresh();
      },
    });
  }, true);
  // 先订手机读数，断连时的截止时间和保留的旧数都以它为准。
  window.Live.watch('phone', null, { phase(s) { phoneRead = s; if (s.data == null) read.set(s); },
    data(d, meta) {
      const first = !done;
      phoneVisitorAt = meta.visitorAt; phoneRead = meta;
      if (viewer !== meta.viewer?.kind || !d || denied(meta) || chartPrivate(d.network?.traffic)) clearDays();
      if (viewer !== meta.viewer?.kind && trafficProject?.viewer === viewer) trafficProject = null;
      phone = U.withoutSnapshotCutoff(d, meta.at); viewer = meta.viewer?.kind || 'public'; done = true; render(); read.done(); lightUp();
      if (first) for (const key of Object.keys(names)) U.near($(`grp-${key}`), () => watchBlock(key), false, 1000);
    },
    link(s) {
      phoneRead = s;
      syncPhoneCharts();
      bar?.set(s); Light.offline(s.offline);

      const next = s.conn?.stage === 'off' ? '关机了' : s.offline ? '连不上' : '';
      if (linkOff !== next) { linkOff = next; if (phone) render(); }
      if (s.data == null && ['none', 'gone'].includes(s.phase)) {
        done = true; phone = { state: 'unknown' }; render(); read.done(); lightUp();
      }
      U.blockNote(hero.querySelector('.card__body'), s);
    },
  });
  function redrawCharts(pack) {
    board.data({ ...pack, series: [...packs.values()].filter(p => p.viewer === viewer).flatMap(p => p.series) });
    refresh();
  }
  function showReadyChart(key) {
    const state = chartStates[key], ready = state?.ready;
    if (!ready || chartsBlocked() || ready.pack.viewer !== viewer) return;
    delete state.ready;
    shownRanges[key] = ready.span;
    chartDone.add(key); packs.set(key, ready.pack);
    redrawCharts(ready.pack); paintRange(key);
    if (phone) Light.tone(hero, phoneHeroStatus().tone);
  }
  function syncPhoneCharts() {
    if (chartsBlocked()) {
      packs.clear();
      for (const key of Object.keys(shownRanges)) { delete shownRanges[key]; paintRange(key); }
      board.data({ series: [] });
    } else {
      for (const key of Object.keys(chartStates)) showReadyChart(key);
    }
  }
  function watchCharts(keys = Object.keys(names)) {
    for (const key of keys) {
    const current = generations[key] = (generations[key] || 0) + 1, span = ranges[key] || '24h';
    watches[key]?.stop();
    chartStarts[key] = Date.now();
    chartStates[key] = { phase: 'idle' };
    paintRange(key);
    if (!packs.has(key)) board.groupPhase(key, { phase: 'idle', startedAt: chartStarts[key] });
    const width = () => {
      const card = $(`grp-${key}`), chapter = card?.querySelector('.grp__chapter'), plot = V.chartWidth(chapter);
      if (plot || !chapter) return plot;
      // 雾里还未显示图，先按实际内容宽度扣去双轴给右边刻度留的空间。
      const css = getComputedStyle(chapter), battery = chapter.querySelector('.phone-battery-overlay');
      return chapter.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - (battery ? parseFloat(getComputedStyle(battery).paddingRight) : 0);
    };
    // watchChart 只在 data 回调中还原实测点。等同次 link 确认权限，主读数晚到时保留这份已还原的图。
    let received;
    const callbacks = {
      data(d, meta) {
        if (current !== generations[key]) return;
        received = null;
        if (!d || denied(meta)) return;
        const p = meta.source === 'fixture' && d.ranges ? d.ranges[span] : d;
        if (!p || p.q === 'warming') return;
        received = { span, pack: { ...p, viewer: meta.viewer?.kind || 'public', series: (p.series || []).filter(s => s.group === key) } };
      },
      phase(s) {
        if (current !== generations[key]) return;
        const revoked = s.publicPaused || denied(s.meta) || s.phase === 'paused';
        if (revoked) received = null;
        if (!revoked && s.data != null) return;
        chartStates[key] = s;
        if (!packs.has(key)) board.groupPhase(key, s);
        if (revoked || rangeFailed(s)) {
          chartDone.add(key);
          if (revoked || !chartPack(key) || s.meta?.viewer?.kind && s.meta.viewer.kind !== viewer) {
            delete shownRanges[key]; packs.delete(key);
          }
          redrawCharts(); paintRange(key);
        }
      },
      link(s) {
        if (current !== generations[key]) return;
        const ready = s.data && !s.publicPaused && !denied(s.meta) && (received || chartStates[key]?.ready);
        received = null;
        chartStates[key] = ready ? { ...s, ready } : s;
        showReadyChart(key);
        paintRange(key); U.blockNote($(`grp-${key}`), s);
      },
    };
    watches[key] = V.watchChart('phone/charts', key, span, width, callbacks);
    }
  }
  function watchBlock(key) {
    if (!watches[key]) watchCharts([key]);
    if (key === 'network') watchTraffic();
  }
  groupHash();
  U.onBeijingDayChange(() => { if (phone) render(); });
  window.addEventListener('hashchange', groupHash);
  for (const key of Object.keys(names)) U.near($(`grp-${key}`), () => watchBlock(key), key !== 'usage', 1000);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
