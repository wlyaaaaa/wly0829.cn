(() => {
  'use strict';
  const V = window.LiveViz, C = window.LiveChart, U = window.LiveUI, S = window.LiveStat;
  const host = document.getElementById('board');
  const sync = C.sync(), board = V.board(host, { key: 'smooth', sync, quiet: true });
  const initialHash = location.hash;
  const linkedAt = Number(/^#stutter-at=(\d{13})$/.exec(initialHash)?.[1]) / 1000;
  let boardPending = (initialHash === '#board' || Number.isFinite(linkedAt)) && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward';
  for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    addEventListener(event, () => { boardPending = false; }, { passive: true });
  }
  const hero = document.getElementById('hero'), part = name => hero.querySelector(`[data-part="${name}"]`);
  const line = (id, label, hue) => ({ id, label, hue });
  const chips = [
    { key: 'fps', label: '帧率', unit: 'FPS', lines: [line('current', '单帧折算均值', '#02b8d4'), line('average', '平均帧率', '#00A650'), line('low', '最低 1%', '#ee941e')] },
    { key: 'frametime', label: '单帧耗时', unit: 'ms', lines: [line('frametime', '单帧耗时', '#258ff4')] },
    { key: 'jitter', label: '帧时抖动', unit: 'ms', lines: [line('jitter', '帧时抖动', '#8a37ef')] },
  ];
  const frameIds = new Set(chips.flatMap(chip => chip.lines.map(l => l.id)));
  const picture = '/live/img/head-smooth.webp', appPicture = '/live/img/head-apps.webp';
  const finite = Number.isFinite, measured = s => s?.points?.some(([, v]) => finite(v));
  const svgTag = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const seconds = at => typeof at === 'number' ? at : Date.parse(at) / 1000;
  const iso = at => new Date(at * 1000).toISOString();
  const cutoff = at => {
    if (!finite(seconds(at))) return '';
    const stamp = iso(seconds(at));
    return `${U.date(stamp) === U.date(Date.now()) ? '' : `${U.date(stamp)} `}${U.time(stamp)}`;
  };
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  let hardwareRead;
  const currentMissing = reason => U.waitMissing(hardwareRead?.nextAt, reason, hardwareRead?.readFailed);
  const keepTerms = html => html.replace(/“在打游戏”|“在玩”|在不在玩|不在玩|卡没卡|在打游戏|打游戏|不知道|最慢一帧|没响应|微信|关机|\d+(?:\.\d+)?[ \t]*毫秒/g, '<span class="smooth-term">$&</span>');
  // 首屏几句只在逗号处换行：每个分句不拆开，逗号跟着前一句。
  const clauses = text => text.split('，').map((part, i, all) =>
    `<span class="smooth-clause">${keepTerms(U.nowrap(part))}${i < all.length - 1 ? '，' : ''}</span>`).join('');
  const missingProgram = '帧源未记录';
  const hours = total => total < 60 ? `${Math.floor(total)} 秒` :
    [total >= 3600 && `${Math.floor(total / 3600)} 小时`, `${Math.floor(total / 60) % 60} 分`].filter(Boolean).join(' ');
  const wallpaper = /^wallpaper(?:32|64)(?:\.exe)?$/i;
  const wallpaperSettings = /^wallpaperui(?:\.exe)?$/i;
  const wallpaperName = name => wallpaper.test(name || '') ? '动态壁纸' :
    wallpaperSettings.test(name || '') ? '壁纸设置窗口' : '';
  const frameSource = name => wallpaperName(name) || U.programName(name);
  const program = name => {
    const label = wallpaperName(name);
    return label ? `${label}（Wallpaper Engine）` : U.programName(name);
  };
  const modeName = label => U.sp(label).replace(/全屏\s*[/／]\s*无边框全屏|无边框全屏|全屏/g, '最大化窗口').replace(/普通窗口形态/g, '普通窗口');
  const block = name => data?.blocks?.[name] || data?.[name];
  const CLOSE_AFTER = 30 * 60, GAME_FRESH_FOR = 15;
  const FRAME_MINUTE_SECONDS = 60;
  const PAGE_REFRESH_MINUTES = 5; // computer/smooth 外层调度为 300 秒，data.refresh_seconds 是数据源的采样批次。
  let data = null, dayPack, framePack, week = null, hardwareStatus = null;

  const method = () => data?.stutters?.method || {};
  const classifiedWindow = () => data?.stutters?.classified_window;
  function readingLine(key, available, prefix = '', empty = '') {
    const b = block(key), end = b?.window?.to || b?.to || b?.at;
    const flag = b?.read_error || ['stale', 'unavailable'].includes(b?.state) || b?.q === 'stale';
    const last = cutoff(b?.recorded_at || b?.source_at || (available ? end : null));
    if (last && (flag || !available || seconds(window.Live.clock()) - seconds(end) >= CLOSE_AFTER)) return `这块最后记录于 ${last}`;
    return available ? join(prefix, cutoff(end) && `截至 ${cutoff(end)}`) : empty;
  }

  function gameStatus() {
    if (U.offline?.()) return {};
    const smooth = data?.game_status, pack = hardwareStatus || smooth || {};
    const histories = [smooth?.history, pack.history].filter(h => finite(seconds(h?.at)));
    const history = histories.sort((a, b) => seconds(b.at) - seconds(a.at))[0] || smooth?.history || pack.history;
    const now = seconds(window.Live.clock());
    const fresh = row => row && Math.abs(now - seconds(row.at)) < GAME_FRESH_FOR;
    return { ...pack, history, foreground: fresh(pack.foreground) ? pack.foreground : null,
      frame: fresh(pack.frame) ? pack.frame : null };
  }
  const history = () => gameStatus().history;
  const playedTitle = h => h?.game_name ? `《${U.sp(h.game_name)}》` : '';
  function gameHistory(h) {
    if (h?.played !== true) return '';
    const title = playedTitle(h) || (h.games?.length > 1 ? `${h.games.length} 款游戏` : '游戏');
    return `近 24 小时玩过${title}` +
      (h.seconds > 0 ? `，${h.complete ? '共' : '已记录'} ${hours(h.seconds)}` : '');
  }
  function gameHistoryGap(h) {
    const summary = data?.summary;
    const spans = summary?.game_uncovered_spans, uncovered = summary?.game_uncovered_seconds, unknown = summary?.game_unrecognized_seconds;
    const lead = h?.played == null && finite(unknown) ? (unknown > 0
      ? `近 24 小时有 ${unknown < 60 ? '不到 1' : Math.floor(unknown / 60)} 分钟认不出是不是游戏`
      : '近 24 小时有记录的时间里没打游戏') : '';
    if (summary?.game_recording_basis !== 'foreground_or_usage' || !Array.isArray(spans) || !spans.length || !finite(uncovered)) return lead;
    const longest = spans.reduce((best, span) => span[1] - span[0] > best[1] - best[0] ? span : best);
    const gap = longest[1] - longest[0], duration = value => hours(value).replace(/ 分$/, ' 分钟');
    const start = iso(longest[0]), end = iso(longest[1]);
    const range = gap >= 600 ? `${cutoff(start)}–${U.date(start) === U.date(end) ? U.time(end) : cutoff(end)}，` : '';
    const single = spans.length === 1, length = duration(gap);
    const count = single ? '一段' : ` ${spans.length} 段`;
    const detail = single ? `${range}${length}`
      : `合计 ${duration(uncovered)}，${range ? '最长一段' : '最长'} ${range}${length}`;
    return `${lead ? `${lead}，另有` : '近 24 小时有'}${count}时间（${detail}）${summary.game_uncovered_reason || '没采到'}`;
  }
  const gapReasons = new Map(Object.entries({
    foreground_recording_missing: '前台程序和用机记录都没采到',
    foreground_identity_unconfirmed: '有用机记录但无法确认是不是游戏',
    foreground_evidence_discontinuous: '前台记录不连续',
    foreground_recording_pending: '前台记录正在写入',
    rtss_frame_timing_unavailable: '帧率工具（RTSS）没有这段的长帧时刻',
    legacy_frame_timing_unavailable: '旧记录没留长帧时刻',
    frame_coverage_missing: '缺连续帧记录',
    game_count_boundary_unconfirmed: '缺开始前的帧记录，无法确认卡顿起点',
    probe_not_committed: '缺少成功检测记录',
    window_scan_failed: '窗口检测失败',
    probe_expired: '检测超出了采样时段',
    process_identity_unconfirmed: '找到无响应窗口但无法确认是当时的同一进程',
    probe_read_failed: '读取检测记录失败',
  }));
  function gapReading(label, gaps) {
    const { start, end, reason } = gaps.reduce((longest, row) =>
      row.end - row.start > longest.end - longest.start ? row : longest);
    const when = range({ start: iso(start), end: iso(end) });
    const why = gapReasons.get(reason);
    return `${label}有 ${gaps.length} 段计数不全（${gaps.length > 1 ? '最长一段 ' : ''}${when}${why ? '，' + why : ''}）`;
  }
  // 按分类窗算一次。硬件每次报来前台程序时，不再遍历两路历史缺段。
  let countInfo;
  function classifyCounts(summary) {
    const values = eventCounts(summary), readings = {}, gaps = [];
    const window = classifiedWindow(), sampledAt = seconds(summary?.program_sampled_at);
    let full = true;
    for (const { id, label } of eventKinds) {
      const missing = summary?.[`${id}_event_gaps`], value = values[id];
      const complete = summary?.[`${id}_complete`] === true && (missing === undefined || Array.isArray(missing) && !missing.length);
      const sampled = id === 'hang' && Array.isArray(missing) && seconds(window?.from) <= sampledAt && sampledAt <= seconds(window?.to);
      full &&= complete && finite(value);
      if (finite(value) && (value > 0 || complete || sampled)) readings[id] = `${complete ? ' ' : '已记录 '}${value} 次`;
      if (Array.isArray(missing) && missing.length) gaps.push(gapReading(label, missing));
      else if (summary?.[`${id}_complete`] === false) gaps.push(label + '计数不全');
    }
    const total = full && finite(summary.classified_total) ? summary.classified_total : null;
    return { values, readings, gaps, total };
  }
  function renderHero() {
    if (!data) return;
    const status = gameStatus(), fg = status.foreground, h = status.history;
    const { values: counts, readings, gaps, total } = countInfo;
    const playing = fg?.classification === 'game' && fg.active === true;
    const unknown = fg?.classification === 'unknown', name = U.sp(playedTitle(fg) || program(fg?.process_name));
    const stopped = readings.hang && '程序无响应' + readings.hang;
    const played = gameHistory(h), noGame = h?.played === false;
    const game = readings.game && !(counts.game === 0 && (noGame || unknown)) && '游戏画面卡' + readings.game;
    const currentFPS = playing && status.frame && finite(status.game_fps) && status.game_fps > 0;
    const scope = U.offline?.() || !data.game_status && !hardwareStatus ? '' : !fg ? `当前游戏状态：${currentMissing()}` : playing
      ? `正在玩${name || '游戏'} · ${currentFPS ? `最近一帧折算 ${Math.round(status.game_fps)} FPS` : `当前帧率：${currentMissing()}`}`
      : unknown ? `${name ? `现在前台是 ${name}，` : ''}认不出是不是游戏` : played ? '现在没在打游戏' : noGame ? '近 24 小时没打游戏' : '';
    const only = total > 0 && !(game && stopped) && (stopped && counts.hang === total ? '程序无响应'
      : game && counts.game === total ? '游戏画面卡' : '');
    const breakdown = only ? `记到的都是${only}` : [game, stopped].filter(Boolean).join('，');
    // 标题后半句已说“认不出是不是游戏”“近 24 小时没打游戏”的，这里不再说一遍。
    const unknownSaid = scope.includes('认不出是不是游戏'), noGameSaid = scope === '近 24 小时没打游戏';
    const notMeasured = !playing && unknown ? (unknownSaid ? '这会儿不量游戏画面卡' : '认不出是游戏的程序，不量游戏画面卡')
      : !playing && noGame ? (noGameSaid ? '不量游戏画面卡' : `${fg ? '没打游戏' : '近 24 小时没打游戏'}，不量游戏画面卡`) : '';
    const frameWarn = playing && !currentFPS;
    const detail = [played, breakdown, notMeasured, ...gaps].filter(Boolean).join('，');
    const warnings = [];
    const powerGap = U.sp(data.cpu_power_gap?.text);
    if (powerGap) warnings.push('近 24 小时功耗记录：' + powerGap);
    if (!fg && (data.game_status || hardwareStatus) && !U.offline?.()) warnings.push('电脑记录工具这会儿没报上前台是哪个程序');
    if (frameWarn) warnings.push('当前没有这款游戏的帧率，无法判断这会儿画面卡不卡');
    const end = cutoff(classifiedWindow()?.to);
    const footer = join(end && `数据截至 ${end}`, `每 ${PAGE_REFRESH_MINUTES} 分钟自动更新`);
    const head = total === null ? '卡顿和游戏帧率' : `近 24 小时记到 ${total} 次卡顿`;
    const lamp = part('head').querySelector('.lamp')?.outerHTML || '';
    const historyGap = !U.offline?.() && gameHistoryGap(h);
    const heading = keepTerms(U.head(join(head, scope, historyGap), { lamp: false }));
    U.html(part('head'), `${lamp}<span class="smooth-headline" style="display:flex;flex-wrap:wrap">${heading}</span><span class="head__cutoff">${U.esc(footer)}</span>`);
    if (!historyGap) part('head').querySelector('.head__tail')?.style.setProperty('white-space', 'nowrap');
    part('count').hidden = !detail;
    U.html(part('count'), detail && `<span>${clauses(detail)}</span>`);
    part('note').hidden = !warnings.length;
    U.html(part('note'), warnings.map(text => `<span>${clauses(text)}</span>`).join(''));
  }

  function eventCounts(summary) {
    return { game: summary?.game_events, hang: summary?.program_hangs };
  }
  function stutterLevel(d) {
    const counts = d ? Object.keys(countInfo.readings).map(id => countInfo.values[id]) : [];
    if (U.offline?.() || !counts.length) return 'gray';
    return counts.reduce((sum, value) => sum + value, 0) >= 24 ? 'yellow' : 'ok';
  }
  const eventKinds = [
    { id: 'game', label: '游戏画面卡', hue: 'pink', color: '#e2639f' },
    { id: 'hang', label: '程序无响应', hue: '#f49839', color: '#f49839' },
  ];
  function eventTitle(e) {
    if (e.kind === 'hang') {
      const count = Number.isInteger(e.samples) && e.samples > 1 ? e.samples : null;
      const seen = count ? `${count} 次检测均无响应` :
        seconds(e.last_observed) > e.start ? '首末两次均无响应' : '检测到无响应';
      return join(program(e.process_name) || '程序', seen);
    }
    const severe = method().severe_min_ms;
    const grade = finite(severe) && e.max_frame_ms >= severe ? '画面严重卡' : '画面卡';
    return join(grade, finite(e.max_frame_ms) && `最慢一帧 ${Math.round(e.max_frame_ms)} 毫秒`);
  }
  function stutterChapter(el) {
    el.innerHTML = keepTerms('<div class="stutter-layout"><div data-x="moments"></div><div data-x="graphs"><div data-x="band"><p class="grp-split__k">卡顿发生在哪一段</p><div data-x="timeline"></div><ul class="smooth-legend"></ul></div><div data-x="daily"></div></div><footer class="stat-gap">同一进程连续无响应算一次 · 没打游戏时不量画面卡</footer></div>');
    const host = which => el.querySelector(`[data-x="${which}"]`);
    const listHost = host('moments'), timelineHost = host('timeline'), dailyHost = host('daily'), legends = el.querySelector('.smooth-legend');
    const tl = V.timeline(timelineHost, { rows: [{ key: 'day', label: '卡顿' }], interactiveObservedOnly: true, actualEnd: true });
    const plot = timelineHost.querySelector('.vz-tl__plot');
    let list = [], picked = null;
    function mark() {
      plot.querySelectorAll('[data-event]').forEach(marker => { marker.style.opacity = picked == null || marker.dataset.event === picked ? '1' : '.45'; });
      const hit = list.find(e => e.key === picked);
      const at = hit?.start ?? (finite(linkedAt) ? linkedAt : null);
      sync.mark(at, hit ? eventTitle(hit) : '');
      // 从电脑页跳进来后再选另一条，分钟读数随标线走。取消选择回到原时刻。
      if (finite(linkedAt) && markedAt !== at) {
        markedAt = at;
        const line = document.querySelector('[data-key="fps"] .grp__line');
        U.html(line.querySelector('.grp__said'), U.nowrap(frameLine()), false);
        line.title = [...line.children].map(child => child.textContent).filter(Boolean).join(' · ');
      }
    }
    const batch = 5;
    let limit = 2 * batch;
    const moments = V.moments(listHost, { show: batch, empty: '近 24 小时没有卡顿',
      more: () => toggle.getAttribute('aria-expanded') === 'true' ? '收起明细' : `展开明细 · 共 ${list.length} 条`,
      onPick(key) { picked = key; mark(); } });
    const toggle = listHost.querySelector('.more'), more = document.createElement('button');
    more.className = 'more smooth-more-moments'; more.type = 'button';
    listHost.querySelector('.fold > div').append(more);
    function paintMoments() {
      const rows = list.slice(0, limit);
      moments.set(rows.map(e => ({ key: e.key, day: U.date(iso(e.start)),
        time: clockAt(e.start), title: eventTitle(e), hue: eventKinds.find(k => k.id === e.kind).hue })));
      listHost.querySelectorAll('.vz-moment__t').forEach((cell, i) => {
        const e = rows[i], last = seconds(e.last_observed);
        cell.querySelector('time')?.remove();
        if (e.kind !== 'hang' || !(last > e.start)) return;
        const end = document.createElement('time'), day = U.date(iso(last));
        end.dateTime = iso(last);
        end.setAttribute('aria-label', '末次 ' + stamp(last));
        if (day !== U.date(iso(e.start))) end.innerHTML = `<small>${day}</small><br>`;
        end.append(clockAt(last));
        cell.append(end);
      });
      listHost.querySelectorAll('.vz-moment__text b').forEach(b => {
        if (b.firstElementChild) return;
        const [title, frame] = b.textContent.split(/ · (?=[^·]+$)/);
        const sub = frame ? `<span class="smooth-moment-frame">${U.nowrap(frame)}</span>` : '';
        const heading = keepTerms(U.nowrap(title)).replace(/([A-Za-z0-9])\.(?=[A-Za-z])/g, '$1.<wbr>');
        b.innerHTML = heading + sub;
      });
      more.hidden = limit >= list.length;
      if (!more.hidden) more.textContent = `再展开 ${Math.min(batch, list.length - limit)} 条`;
    }
    toggle.addEventListener('click', () => {
      if (toggle.getAttribute('aria-expanded') === 'false') limit = 2 * batch;
      paintMoments();
    });
    more.addEventListener('click', () => { limit += batch; paintMoments(); });
    const daily = V.bars(dailyHost, { title: '近 7 天每天的卡顿记录', unit: '次', stack: true, series: eventKinds });
    return { set() {
      const st = data?.stutters, bounds = classifiedWindow();
      const days = (st?.classified_daily || []).slice(-7);
      const hasDays = days.some(d => Object.values(eventCounts(d)).some(finite));
      const from = seconds(bounds?.from), to = seconds(bounds?.to);
      list = (st?.classified_events || []).map((e, i) => ({ ...e, start: seconds(e.start),
        key: e.id == null ? JSON.stringify([e.kind, e.start, e.process_name, i]) : String(e.id) }))
        .filter(e => eventKinds.some(k => k.id === e.kind) && finite(e.start))
        .sort((a, b) => b.start - a.start);
      const seen = list.length > 0 || Array.isArray(st?.classified_events) && countInfo.total === 0;
      const band = seen && to > from;
      if (picked && !list.some(e => e.key === picked)) picked = null;
      paintMoments();
      listHost.hidden = !seen;
      host('graphs').hidden = !band && !hasDays;
      host('band').hidden = !band;
      el.querySelector('footer').hidden = !seen;
      tl.set(band ? { states: [{ id: 'clear', label: '卡顿', hue: 'stone' }], rows: { day: { ...bounds, spans: [[from, null]] } } } : null);
      plot.querySelectorAll('[data-event]').forEach(marker => marker.remove());
      if (band) for (const e of list.filter(e => e.start >= from && e.start < to)) {
        const marker = document.createElement('i'); marker.dataset.event = e.key;
        marker.style.cssText = `position:absolute;inset:0 auto 0 ${(e.start - from) / (to - from) * 100}%;width:3px;background:${eventKinds.find(k => k.id === e.kind).color};border-radius:3px;pointer-events:none`;
        plot.append(marker);
      }
      const noGame = history()?.played === false;
      U.html(legends, eventKinds.map(({ id, label, color }) => {
        const absent = id === 'game' && noGame && !(countInfo.values.game > 0);
        const reading = absent ? '：没打游戏' : countInfo.readings[id];
        if (!reading) return '';
        return `<li style="--swatch:${absent ? '#aaa9a5' : color}">${label}${reading}</li>`;
      }).join(''));
      dailyHost.hidden = !hasDays;
      if (hasDays) daily.set({ labels: days.map(d => ({ text: d.day.slice(5), title: d.day })),
        values: Object.fromEntries(eventKinds.map(({ id }) => [id, days.map(d => eventCounts(d)[id])])),
        quality: Object.fromEntries(eventKinds.map(({ id }) => [id, days.map(d => d[`${id}_complete`] === false ? 'partial' : '')])) });
      mark();
    } };
  }

  function alignForeground(pack, frame) {
    const day = pack?.rows?.day, from = seconds(frame.from), to = seconds(frame.to);
    if (!day?.spans?.length || !(to > from)) return pack;
    const dayEnd = seconds(day.to);
    const spans = dayEnd < to ? [...day.spans.filter(([t]) => t < dayEnd), [dayEnd, null]] : day.spans;
    return { ...pack, rows: { day: { ...day, label: '前台程序', from: frame.from, to: frame.to, spans } } };
  }
  function frameLabelRail(plot) {
    const rail = document.createElement('div'); rail.className = 'smooth-frame-sources'; plot.append(rail);
    rail.innerHTML = '<div></div><span class="smooth-frame-point" hidden></span>';
    const stack = rail.firstElementChild, point = rail.lastElementChild;
    let sources = [];
    const label = ({ name, fps }) => join(name || missingProgram, finite(fps) && `${Math.round(fps)} 帧`);
    sync.add({ surface: rail, mark() {}, point(at) {
      const source = at == null ? null : sources.find(s => s.start <= at && at < s.end);
      point.hidden = !source;
      point.toggleAttribute('data-game', Boolean(source?.game));
      if (source) U.html(point, U.nowrap(label(source)), false);
    } });
    function draw() {
      const width = rail.clientWidth, from = seconds(framePack.from), span = seconds(framePack.to) - from;
      if (!(width > 0 && span > 0)) return;
      const labels = [];
      for (const source of sources) {
        const previous = labels.at(-1);
        if (previous?.name === source.name && previous.game === source.game && (source.start - previous.end) * width / span < 3) {
          previous.end = Math.max(previous.end, source.end);
          if (Math.round(previous.fps) !== Math.round(source.fps)) previous.fps = null;
        } else labels.push({ ...source });
      }
      const visible = labels.filter(s => s.game || (s.end - s.start) * width / span > 20);
      U.html(stack, visible.map(s => `<span${s.game ? ' data-game' : ''}>${U.nowrap(label(s))}</span>`).join(''), false);
      const occupied = [];
      const inset = 3, toX = time => (time - from) * width / span;
      const items = [...stack.children].map((item, i) => {
        item.hidden = false;
        const source = visible[i];
        const start = Math.max(inset, toX(source.start)), end = Math.min(width - inset, toX(source.end));
        return { item, game: source.game, start, end, atRight: end >= width - 16 };
      });
      for (const row of items) row.size = row.item.getBoundingClientRect().width;
      items.sort((a, b) => Number(b.atRight) - Number(a.atRight) || Number(b.game) - Number(a.game) ||
        (b.end - b.start) - (a.end - a.start));
      for (const { item, game, start, end, atRight, size } of items) {
        const target = atRight ? end - size : (start + end - size) / 2;
        const min = atRight ? target : game ? Math.max(inset, start - size / 2 - 16) : start;
        const max = atRight ? target : game ? Math.min(width - inset - size, end - size / 2 + 16) : end - size;
        const left = min > max || atRight && size > end - start ? undefined :
          [target, ...occupied.flatMap(([a, b]) => [a - size, b])].map(x => Math.max(min, Math.min(max, x)))
            .filter(x => occupied.every(([a, b]) => x + size <= a + .01 || x >= b - .01))
            .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
        item.hidden = left === undefined;
        if (left !== undefined) { item.style.left = `${left}px`; occupied.push([left, left + size]); }
      }
    }
    new ResizeObserver(draw).observe(plot);
    const svg = plot.querySelector('.chart__svg');
    function labelGaps() {
      // 整机图保留灰块和原来的指读，图下短名也能直接点开查看时段。
      for (const label of plot.parentElement.querySelectorAll('.chart__gap text, .chart__gap-note')) {
        if (label.style.position === 'absolute' || label.firstElementChild) continue;
        const text = label.textContent, at = text.lastIndexOf('：') + 1, part = text.slice(at);
        const name = part.startsWith('关机 ') ? '关机' : part.endsWith(' 没记录') ? '没记录' : '';
        if (!name) continue;
        const short = text.slice(0, at) + name;
        if (label.matches('text')) label.textContent = short;
        else {
          const range = part.replace(name, '').trim();
          label.innerHTML = `<button type="button" class="smooth-gap" aria-label="${U.esc(text)}">${U.esc(short)}<span> ${U.esc(range)}</span></button>`;
        }
      }
      if (week) return;
      const from = seconds(framePack.from), span = seconds(framePack.to) - from;
      const railWidth = rail.clientWidth;
      for (const gap of svg.querySelectorAll('.chart__gap:not(:has(text))')) {
        const rect = gap.firstElementChild;
        const width = Number(rect.getAttribute('width'));
        if (width < 28) continue;
        const x = Number(rect.getAttribute('x')) + width / 2;
        const y = Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2 + 3;
        const at = from + (x - 58) * span / railWidth;
        const within = spans => Array.isArray(spans) && spans.some(([start, end]) => start <= at && at < end);
        const isSleep = within(framePack.sleep_spans), isOff = within(framePack.confirmed_off_spans);
        const caption = svgTag('text');
        const font = width >= 32 ? 9 : 8;
        for (const [key, val] of Object.entries({ x, y, 'text-anchor': 'middle', 'font-size': font, fill: '#6b6a64' })) caption.setAttribute(key, val);
        caption.textContent = isSleep ? '睡眠' : isOff ? '关机' : '没记录';
        gap.append(caption);
      }
      const area = svg.querySelector('.chart__area[fill$="-current)"]');
      if (!area || area.hasAttribute('data-joined')) return;
      const gradient = svg.querySelector('linearGradient[id$="-current"]');
      const bounds = svg.querySelector('clipPath rect');
      if (gradient && bounds) {
        const top = Number(bounds.getAttribute('y'));
        gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
        gradient.setAttribute('y1', top);
        gradient.setAttribute('y2', top + Number(bounds.getAttribute('height')));
      }
      area.setAttribute('data-joined', '');
    }
    labelGaps();
    new MutationObserver(labelGaps).observe(svg, { childList: true });
    document.fonts.ready.then(draw);
    return active => {
      const fps = data?.fps, from = seconds(framePack.from), to = seconds(framePack.to);
      const raw = fps?.sources?.length ? fps.sources : active ? [{ start: from, end: to }] : [];
      const after = seconds(fps?.sources_window?.from), until = seconds(fps?.sources_window?.to);
      const games = sessions.filter(g => seconds(g.end) > from && seconds(g.start) < to)
        .flatMap(g => activeSpans(g).map(([start, end]) => ({ start, end, game_name: g.game_name, label: U.sp(g.game_name) })));
      sources = raw.flatMap(s => {
        const start = Math.max(from, finite(after) ? after : from, seconds(s.start));
        const end = Math.min(to, finite(until) ? until : to, seconds(s.end));
        if (!(end > start)) return [];
        const process = U.sp(frameSource(s.process_name));
        const gameName = s.game_name || games.find(g => g.start <= start && g.end >= end && g.label === process)?.game_name;
        const name = playedTitle({ game_name: gameName }) || process;
        return [{ start, end, name, game: Boolean(gameName), fps: s.fps }];
      }).sort((a, b) => a.start - b.start);
      point.hidden = true;
      draw();
    };
  }
  function foregroundPaint(plot) {
    const layer = document.createElement('div');
    layer.className = 'smooth-foreground-spans'; layer.setAttribute('aria-hidden', 'true'); plot.prepend(layer);
    let day, colors;
    function draw() {
      const from = seconds(day?.from), to = seconds(day?.to), range = to - from;
      if (!(range > 0 && plot.clientWidth)) { U.html(layer, '', false); return; }
      const pieces = [], pixel = range / plot.clientWidth;
      for (const [i, [at, state]] of day.spans.entries()) {
        const a = Math.max(from, at), b = Math.min(to, day.spans[i + 1]?.[0] ?? to);
        if (!(b > a)) continue;
        const fill = colors[state] ? (b - a < 2 * pixel ? '#eae7ec' : colors[state]) : '';
        const prev = pieces.at(-1);
        if (prev?.fill === fill && prev.b === a) prev.b = b;
        else pieces.push({ a, b, fill });
      }
      U.html(layer, pieces.map(({ a, b, fill }) => {
        const width = (b - a) / range * 100;
        return `<i${fill ? '' : ' data-unknown'} style="left:${(a - from) / range * 100}%;width:${width}%;--fill:${fill}"></i>`;
      }).join(''), false);
    }
    new ResizeObserver(draw).observe(plot);
    return (row, paints) => { day = row; colors = paints; draw(); };
  }
  function sparkCurve(coords) {
    const slopes = coords.slice(1).map(([x, y], i) => (y - coords[i][1]) / (x - coords[i][0]));
    const tangent = i => {
      const before = slopes[i - 1], after = slopes[i];
      return before * after > 0 ? Math.sign(before) * Math.min(Math.abs(before), Math.abs(after)) : 0;
    };
    return coords.map(([x, y], i) => {
      if (!i) return `M${x},${y}${coords.length === 1 ? 'h.01' : ''}`;
      const [px, py] = coords[i - 1], dx = (x - px) / 3;
      return `C${px + dx},${py + dx * tangent(i - 1)} ${x - dx},${y - dx * tangent(i)} ${x},${y}`;
    }).join('');
  }
  function shapeSparks(card) {
    for (const key of ['frametime', 'jitter']) {
      const svg = card.querySelector(`.vz-chip-cell[data-key="${key}"] .chart__svg`);
      if (!svg) continue;
      const draw = () => {
        const line = svg.querySelector('.chart__line'), width = Number(svg.getAttribute('width'));
        if (!line || line.querySelector('.smooth-spark') || !(width > 0)) return;
        const current = framePack.series.find(s => s.id === key);
        const points = current?.points || [], values = points.map(([, v]) => v).filter(finite).sort((a, b) => a - b);
        const from = seconds(current?.from), span = seconds(current?.to) - from;
        const cap = values[Math.ceil(values.length * .95) - 1], floor = values[0];
        if (!(span > 0 && finite(cap))) return;
        const top = 4, bottom = Number(svg.getAttribute('height')) - 4;
        const toX = t => Math.min(width - 3, Math.max(3, (t - from) / span * width));
        const toY = v => bottom - (v - floor) / (cap - floor || 1) * (bottom - top) * .8;
        const peakSpacing = Math.max(16, width / 10);
        const runs = [], peaks = [], path = svgTag('path'), spark = svgTag('g');
        let run, peak;
        for (const [t, value] of points) {
          if (!finite(value) || t < from || t > from + span) { run = null; continue; }
          if (!run || t - run.at(-1)[0] > (current.chart_window?.bucket_seconds ?? framePack.bucket_seconds) * 1.5) { run = []; runs.push(run); }
          run.push([t, value]);
          if (value <= cap) continue;
          const x = toX(t);
          if (!peak || x - peak.last >= peakSpacing) { peak = { x, value, last: x }; peaks.push(peak); }
          if (value > peak.value) { peak.x = x; peak.value = value; }
          peak.last = x;
        }
        const d = runs.map(run => sparkCurve(C.buckets(run.filter(([, value]) => value <= cap), toX, 6)
          .map(([time, value]) => [toX(time), toY(value)]))).join('');
        spark.setAttribute('class', 'smooth-spark');
        path.setAttribute('class', 'chart__stroke'); path.setAttribute('d', d); spark.append(path);
        for (const { x } of peaks) {
          const dot = svgTag('circle');
          dot.setAttribute('cx', x); dot.setAttribute('cy', top + 2.8); dot.setAttribute('r', 2.2);
          spark.append(dot);
        }
        line.append(spark);
      };
      if (!svg.hasAttribute('data-smooth-spark')) {
        svg.setAttribute('data-smooth-spark', '');
        // 小图压缩尖峰，读数、同步指读和切换到大图都继续使用原值。
        new MutationObserver(draw).observe(svg, { childList: true });
      }
      draw();
    }
  }
  function weekFrames(raw) {
    const d = V.blockData(raw, U.offline?.()), missing = [];
    const series = chips.flatMap(({ key, label }) => {
      const block = d?.[key], { from, to } = block?.window || block || {};
      const start = seconds(from);
      if (seconds(to) - start !== 7 * 86400 || !block.series?.length) {
        missing.push(label);
        return [];
      }
      return (block.series || []).filter(s => frameIds.has(s.id) && measured(s)).map(s => {
        // 只裁第一格在图上的位置，指读保留原起点。
        const points = s.points.slice();
        if (points[0][0] < start) points[0] = [start, points[0][1]];
        const step = s.points[1][0] - s.points[0][0];
        return { ...s, from, to, points, read_points: { points: s.points }, state: block.state, chart_window: { from, to, bucket_seconds: step } };
      });
    });
    const gap = raw && missing.length ? `这份读数缺少近 7 天的${missing.join('、')}` : '';
    return { from: series[0]?.from, to: series[0]?.to, series, exact_buckets: true, gap,
      confirmed_off_spans: d?.confirmed_off_spans, sleep_spans: d?.sleep_spans };
  }
  function frameOptions() {
    const peak = Math.max(...framePack.series.filter(s => s.unit === 'FPS').map(s => C.sum(s)?.max ?? 0));
    return chips.filter(c => !data && !week || c.lines.some(l => framePack.series.some(s => s.id === l.id)))
      .map(c => c.key === 'fps' && peak > 0 ? { ...c, ceil: Math.ceil(peak / 20) * 20 } : c);
  }
  let preparedWeek;
  function watchWeek() {
    const current = { pack: weekFrames(null), message: U.waitWord, failed: false };
    current.watch = window.Live.watch('computer/smooth', { range: '7d' }, {
      data(d) {
        current.pack = weekFrames(d);
        current.message = d ? current.pack.gap || '这七天没有帧率记录' : U.waitWord;
        if (week === current) current.refresh();
      },
      phase(state) {
        const failed = state.readFailed || state.phase === 'none';
        if (!current.pack.series.length) {
          current.message = state.say || (failed ? U.againWord : state.data ? current.message : U.waitWord);
          current.nextAt = state.nextAt;
          if (week === current) U.html(current.note, U.waitText(current.message, { block: true, nextAt: state.nextAt }), false);
        }
        else if (failed !== current.failed) { current.failed = failed; if (week === current) current.refresh(); }
      },
    });
    return current;
  }
  function foregroundChapter(el) {
    el.innerHTML = '<div class="frame-sync"><p class="grp-split__k">前台程序随时间变化</p><div></div></div>';
    const wrap = el.querySelector('.frame-sync'), host = wrap.lastElementChild, card = el.closest('.grp');
    card.querySelector('.grp__name').insertAdjacentHTML('afterend',
      '<span class="frame-range" role="group" aria-label="整台电脑的时间范围"><button type="button" data-range="24h" aria-pressed="true">近 24 小时</button>' +
      '<button type="button" data-range="7d" aria-pressed="false" disabled>近 7 天</button></span><span class="frame-step" hidden></span>');
    const picker = card.querySelector('.frame-range'), step = card.querySelector('.frame-step');
    const note = document.createElement('p'), dates = document.createElement('div');
    note.className = 'frame-note'; note.setAttribute('role', 'status'); el.append(note);
    dates.className = 'session-ticks'; card.querySelector('.grp__hero .chart__plot').append(dates);
    let group;
    function refreshFrames() {
      framePack = week?.pack ?? dayPack;
      group.chips = frameOptions();
      board.data(framePack, false);
      board.open('fps', true); // 只重画这个已展开的组，游戏筛选和选择保留在原处。
    }
    picker.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.ariaPressed === 'true' || !group) return;
      sync.at(null);
      const old = week;
      week = null;
      old?.watch.stop();
      if (button.dataset.range === '7d') {
        week = preparedWeek ?? watchWeek();
        preparedWeek = null;
        week.refresh = refreshFrames;
        week.note = note;
      }
      refreshFrames();
    });
    const tl = V.timeline(host, { rows: [{ key: 'day', label: '前台程序' }], actualEnd: true });
    const plot = host.querySelector('.vz-tl__plot'), cursor = document.createElement('i');
    const paintForeground = foregroundPaint(plot);
    cursor.className = 'smooth-sync-cursor'; cursor.hidden = true; plot.append(cursor);
    let from, to, drawLabels;
    sync.add({ surface: plot, mark() {}, point(at) {
      cursor.hidden = at == null || !(to > from && at >= from && at <= to);
      if (!cursor.hidden) cursor.style.left = `${(at - from) / (to - from) * 100}%`;
    } });
    U.pointing(plot, event => {
      const clientX = event.clientX;
      sync.fromPointer(() => {
        const box = plot.getBoundingClientRect();
        return box.width && to > from ? from + (clientX - box.left) / box.width * (to - from) : null;
      });
    }, () => sync.at(null));
    return { set(g) {
      group = g;
      card.toggleAttribute('data-week', !!week);
      picker.lastElementChild.disabled = !data;
      for (const button of picker.children) button.ariaPressed = String(button.dataset.range === (week ? '7d' : '24h'));
      step.hidden = note.hidden = dates.hidden = !week;
      const measuredSeries = framePack.series?.filter(measured) || [];
      const pack = !week && data?.foreground;
      const fg = gameStatus().foreground;
      const gameNames = [...new Set([fg?.classification === 'game' && fg.game_name, ...sessions.map(g => g.game_name)].filter(Boolean))];
      const palette = ['#a8d5f1', '#efb9dd', '#d4baf0', '#f7d0aa'];
      const hues = new Set(pack?.states?.map(s => s.hue));
      const states = pack?.states?.map((s, i) => ({ ...s,
        label: program(U.fieldText(s.display_label ?? s.label)) || s.label,
        hue: hues.size > 1 && s.hue || ['blue', 'pink', 'violet', 'apricot', 'teal'][i % 5],
      }));
      wrap.hidden = !pack?.rows?.day?.spans?.length;
      const aligned = alignForeground({ ...pack, states }, framePack);
      from = seconds(aligned.rows?.day?.from); to = seconds(aligned.rows?.day?.to);
      if (!wrap.hidden) tl.set(aligned);
      paintForeground(aligned.rows?.day, (states || []).map(({ label }, i) => {
        const name = U.sp(label);
        if (/未知|未分类|没记下|未记录/.test(name)) return '';
        return gameNames.some(game => name.endsWith(U.sp(game))) ? '#00A650' : palette[i % palette.length];
      }));
      card.classList.toggle('fps-empty', Boolean(data || week) && !measuredSeries.length);
      card.classList.toggle('fps-single', g.chips.length <= 1);
      el.hidden = !week && wrap.hidden && !measuredSeries.length;
      const chart = card.querySelector('.grp__hero');
      const active = measuredSeries.find(s => s.id === chart.querySelector('[data-line]')?.dataset.line) || measuredSeries[0];
      const mainPlot = chart.querySelector('.chart__plot');
      if (week) {
        const start = seconds(active?.from), end = seconds(active?.to);
        const stale = active && (week.failed || active.state === 'stale' || seconds(window.Live.clock()) - end >= CLOSE_AFTER);
        const interval = active?.chart_window.bucket_seconds;
        step.textContent = join(interval && (interval === 3600 ? '每小时一格' : `每 ${interval / 60} 分钟一格`), stale && `最后记录于 ${cutoff(end)}`, week.failed && U.againWord);
        U.html(dates, active ? Array.from({ length: 8 }, (_, i) =>
          `<span style="left:${100 * i / 7}%">${C.date(iso(start + i * 86400))}</span>`).join('') : '', false);
        U.html(note, active ? join('斜线时段没有记录', framePack.gap) : U.waitText(week.message, { block: true, nextAt: week.nextAt }), false);
      } else if (mainPlot) { drawLabels ??= frameLabelRail(mainPlot); drawLabels(active); markSession(mainPlot); }
      shapeSparks(card);
      renderFpsContext(card.querySelector('.grp__say'));
    } };
  }

  const metrics = (row, fields) => fields.filter(([k]) => finite(row[k])).map(([k, label, unit]) => `${label} ${V.fmt(row[k], unit)}`).join(' · ');
  function addAppPicture(el) {
    const card = el.closest('.grp'), glass = card.querySelector('.card__glass');
    card.dataset.pic = 'right';
    // 插画在靠近视口时和原来的画卡一起载入，首屏无需为下面两块先取图。
    glass.insertAdjacentHTML('beforebegin', `<img class="card__tint" src="${appPicture}" alt="" loading="lazy" aria-hidden="true">`);
    glass.insertAdjacentHTML('afterbegin', `<span class="card__pic" aria-hidden="true"><img src="${appPicture}" alt="" loading="lazy"></span>`);
  }
  function appsChapter(el) {
    addAppPicture(el);
    el.innerHTML = '<div class="grp-split"><section><p class="grp-split__k" data-mode-title></p><div data-x="modes"></div></section><section><p class="grp-split__k">各程序的流畅度 · 帧算在真正画它的程序头上</p><div data-x="apps"></div><p class="grp-split__k smooth-rank-note"></p></section></div>';
    const modesHost = el.querySelector('[data-x="modes"]'), appsHost = el.querySelector('[data-x="apps"]');
    const rank = host => V.rank(host, { show: Infinity, trailing: r =>
      `<span class="smooth-rank-icon${r.icon ? '' : ' is-window'}" aria-hidden="true">${U.esc(r.icon || '')}</span>` });
    const modes = rank(modesHost), apps = rank(appsHost);
    const fields = [['fps', '平均帧率', 'FPS'], ['low', '低谷帧率', 'FPS'], ['stutter_pct', '卡顿帧占比', '%']];
    function appLabel(label) {
      const named = U.sp(label), icon = /^([\p{Extended_Pictographic}\p{Regional_Indicator}]\uFE0F?)\s+/u.exec(named);
      return { name: icon ? named.slice(icon[0].length) : named, icon: icon?.[1] === '⚙️' ? '' : icon?.[1] };
    }
    function row(r, key, label, hue, readings, icon) {
      return S.row({ key, name: label, icon, sub: readings, value: r.seconds, text: finite(r.seconds) ? V.fmt(r.seconds, '秒') : '', hue }, r, 'seconds');
    }
    return { set() {
      const shapes = data?.modes, sources = data?.fps?.apps || [];
      modesHost.parentElement.hidden = !shapes?.length;
      modes.set(shapes?.map((r, i) => {
        const { name, icon } = appLabel(modeName(r.mode));
        return row(r, `mode:${i}`, name, 'violet', metrics(r, [...fields, ['severe_pct', '严重卡顿帧占比', '%']]), icon);
      }) ?? null);
      el.querySelector('[data-mode-title]').textContent = '最大化窗口和普通窗口的差别';
      const hasFrames = dayPack.series.some(measured);
      const icons = new Map((data?.apps || []).flatMap(app => {
        const { name, icon } = appLabel(app.app);
        const matched = U.sp(program(app.display_label || name)).toLowerCase();
        return icon && matched ? [[matched, icon]] : [];
      }));
      const ranked = sources.map((r, i) => {
        const name = r.process_name ? program(r.process_name) : missingProgram;
        const shown = appLabel(r.process_name && !wallpaperName(r.process_name) && r.display_label || name);
        const icon = shown.icon || icons.get(U.sp(name).toLowerCase()) || (wallpaper.test(r.process_name || '') ? '🖼️' : '');
        return row(r, `source:${i}`, shown.name, 'stone', metrics(r, [...fields, ['stutter_events', '卡顿', '次']]), icon);
      });
      if (sources.every(r => r.process_name)) {
        const unknown = (data?.fps?.sources || []).reduce((total, s) => {
          const duration = seconds(s.end) - seconds(s.start);
          return total + (!s.process_name && finite(duration) && duration > 0 ? duration : 0);
        }, 0);
        if (unknown > 0) ranked.push(row({ seconds: unknown }, 'source:unknown', missingProgram, 'stone', ''));
      }
      appsHost.parentElement.hidden = !ranked.length && !hasFrames;
      if (ranked.length) apps.set(ranked.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)));
      else if (hasFrames) apps.wait(missingProgram);
      appsHost.nextElementSibling.textContent = sources.length ? join(block('apps')?.basis,
        data?.labels?.fps_table_low && (/^低谷帧率/.test(data.labels.fps_table_low) ? data.labels.fps_table_low : `低谷帧率：${data.labels.fps_table_low}`)) : '';
      for (const small of el.querySelectorAll('.vz-rank__name small')) {
        if (!small.querySelector('.smooth-metric')) U.html(small, small.textContent.split(' · ').map(text =>
          `<span class="smooth-metric">${U.esc(text)}</span>`).join(' '), false);
      }
    } };
  }

  function methodChapter(el) {
    addAppPicture(el);
    el.closest('.grp').id = 'how-measured';
    el.innerHTML = keepTerms(`<dl class="smooth-method">
      <div><dt>帧率怎么量</dt><dd><p>显卡统计工具 RTSS 记录程序相邻两次提交帧的时间间隔。RTSS 没有帧数据时，改用 PresentMon 读取 Windows 的显示记录。同一秒里，程序提交了几帧、游戏实际渲染了几帧、更新了几次模拟状态、屏幕显示了几张不同的画面，数字都可能不同。游戏自己报告的帧率也可能不同，不能一律把读数除以二。</p><ul>
      <li>页顶的“最近一帧折算”只用最近 15 秒内前台游戏同一进程的最后一个帧间隔算出。它表示一直按这个间隔出帧时每秒能有多少帧，不能当作一秒内的实际提交帧数。</li>
      <li>整机图标出每段帧记录来自哪个程序，动态壁纸也会有曲线。“单帧折算均值”先把每个采样点的帧间隔折算成帧率，再取平均。近 24 小时图每分钟取一个均值。绿色区间标出所选游戏在前台的时间，区间里的其他程序也可能出帧。</li>
      <li>同一款游戏离开前台后，1 小时内回来就接着算同一场。旧记录可能仍分段列出。时长只加在前台的时间，不算中途离开。只统计能确认来自这款前台游戏的帧。“本场实测时段平均”用本场实测帧数除以测到的秒数，重叠的时间不重复算。单场和累计图用每次采样的最后一个帧间隔折算瞬时帧率。折算峰值不代表一秒内记到了这么多帧。约 1 秒平均用这一次测到的帧数除以实际秒数。单场图里的“秒末一帧”指这次采样的最后一个帧间隔。指到卡顿组时标出这组的起止和组里最慢的一帧，不表示最慢帧就在所指的那一秒。移开后恢复本场已测到的最慢一组。横轴只缩短中途离开的时间，指到灰纹可查缺哪项。耗时和抖动图的刻度不等距，能同时看清平时的波动和突然变慢的画面。</li>
      <li>只有瞬时帧率时，显示合格瞬时读数的平均值，曲线也只用这些读数。超出统计范围的读数不计。瞬时读数只反映一次帧间隔，不代表整段游戏。</li>
      <li>整机图的“平均帧率”用一段时间内记录到的帧数除以秒数。它和“单帧折算均值”的算法不同，不能用两条线的差值判断是否流畅。看帧间隔变化可以对照单帧耗时和帧时抖动。</li>
      <li>最低 1%：整机图里是最慢那 1% 的帧率，每分钟取最低的。游戏图上每一点用最近最多 1024 帧算，和约 1 秒平均看的时段不同，数值有时会比它高。单场上方的汇总用这场实际记下的逐帧耗时，按最慢 1% 的分界算帧率。<span data-method="low-since"></span></li>
      <li>单帧耗时指记录中相邻两帧的时间间隔，整机日图每分钟取最长的间隔。</li>
      <li>帧时抖动看相邻两个帧间隔相差多久，整机日图每分钟取最大的差值。</li>
      <li>整机日图里，即使这一分钟的单帧折算均值是 120 FPS，也可能有两帧相隔 40 毫秒。</li></ul></dd></div>
      <div><dt>卡顿怎么量</dt><dd><ul><li data-method="game"></li><li>选中一段游戏时，只用能判断卡顿发生在哪一格的片段，时间可能比最低 1% 测得短。没记全时只说看到几组，补齐后有些组可能连成一组，也可能多出新的卡顿。</li><li data-method="hang"></li><li>平时（不在游戏里）很短的顿一下记不到，现在没有能直接拿来数的读数。</li><li>近 24 小时里，游戏画面和程序无响应两项都测全才报总次数，包括 0 次。没测全时分开列出已记录的次数和缺测时段。有多段缺测时，标出最长一段。检测晚了按实际检测时刻记，跳过的时段不补算。</li></ul></dd></div>
      <div><dt>怎么算“在打游戏”</dt><dd data-method="playing"></dd></div>
      <div><dt>多久更新</dt><dd data-method="period"></dd></div>
      <div><dt>什么时候不记</dt><dd><ul><li>关机和睡眠时都不记。关机和开机记录能配成一对，时间轴上这段就写“关机”。蓝屏时，要有同一次的故障和重启记录，才把故障到重启这段算作关机。只有重启时刻，前面的空白仍写“没记录”。<span data-method="sleep">睡眠时段没读到，空白处写“没记录”</span>。</li><li>锁屏、关屏、睡眠，或游戏切到后台的时段不算卡顿；认定是游戏的窗口在前台时，键鼠和手柄暂时没动也照算。</li></ul></dd></div></dl>`);
    return { set() {
      const { game_min_ms: micro, severe_min_ms: severe,
        game_window_seconds: gameSample, hang_sample_seconds: hangSample, hardware_sample_seconds: hardwareSample } = method();
      const pronoun = U.you(window.Live.viewerKind());
      const change = (name, text) => U.html(el.querySelector(`[data-method="${name}"]`), keepTerms(U.nowrap(text)), false);
      const levels = [finite(micro) && `两帧相隔 ${micro} 毫秒或更久算卡（每秒 60 帧时平均间隔约 17 毫秒）`,
        finite(severe) && `超过 ${severe} 毫秒算严重卡`].filter(Boolean).join('，');
      change('game', `游戏画面卡：只在打游戏时量。${levels ? levels + '。' : ''}${finite(gameSample) ? `按逐帧记录里的时间分格，每格 ${gameSample} 秒，` : ''}挨着的几格合成一次；逐帧记录和游戏归属都连着才给确切次数，分不清长帧落在哪一格时只给看到的部分并标出缺口。没打游戏时，曲线多半来自动态壁纸，壁纸顿一下不影响${pronoun}在用的程序，所以不算。`);
      change('hang', `电脑记录工具${finite(hangSample) ? `约每 ${hangSample} 秒` : '定期'}检查可见窗口，记下 Windows 判为无响应的时刻。同一进程连续无响应算一次，同名的不同进程分开算。明细列出首次和末次检测时刻，只有一次就只列一个时刻。实际持续了多久没有测量。`);
      change('playing', `认定是游戏的窗口在前台，才算在玩；键鼠和手柄暂时没动也照算，锁屏、关屏、睡眠或切到后台就不算。动态壁纸、微信、浏览器不算；Steam 这类启动器本身不算，但认得出由它打开、在同一个文件夹里真正出画面的游戏程序。来回切换窗口时，“在玩”会跟着断断续续，这是正常的。`);
      const sampling = [finite(hardwareSample) && `后台每 ${hardwareSample} 秒记一次硬件读数`,
        finite(hangSample) && `约每 ${hangSample} 秒看一次有没有程序无响应`].filter(Boolean).join('，');
      change('sleep', Array.isArray(data?.sleep_spans) ? '睡眠和唤醒记录能配成一对，这段就写“睡眠”' : '睡眠时段没读到，空白处写“没记录”');
      const since = lowFpsSince();
      if (since !== undefined) change('low-since', since
        ? `整段游戏的最低 1% 从 ${since} 起算。`
        : '还没有测出整段游戏的最低 1%，从首次测到的那天起算。');
      change('period', `${sampling ? sampling + '。' : ''}网页每 ${PAGE_REFRESH_MINUTES} 分钟自动读取一次。游戏记录在后台服务启动时和每小时 05 分、35 分更新，算完前显示上次的结果，刷新网页不会提前重算。哪一块超过 ${CLOSE_AFTER / 60} 分钟没取到新数，那一块会写“最后记录于几点”。`);
    } };
  }

  // 分段统计最低 1% 的起算日，按北京时间；null 表示还没有一段记到，undefined 表示没有这个字段。
  function lowFpsSince() {
    const holder = [history(), data?.game_status?.history, data].find(h => h && 'low_fps_since' in h);
    if (!holder) return undefined;
    const raw = holder.low_fps_since;
    const m = typeof raw === 'string' && /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    return m ? `${m[2]}-${m[3]}` : null;
  }
  // 整机图含所有出帧程序。所选时段只用本页同一份记录中的成绩和点，不从整机分钟线推算。
  let sessions = [], selected, chosenKey, showSession, totals = [], totalName, paintList;
  const sessionKey = row => JSON.stringify([row.game_name, row.start ?? row.end]);
  // 切版只用指纹比对新名单，不把上版游戏名、场次正文或搜索框原文交给下一版。
  let carry = U.restoredHeaderPosition() && window.history.state?.smoothChoice;
  const tag = text => text && [...text].reduce((h, c) => BigInt.asUintN(64,
    (h ^ BigInt(c.codePointAt(0))) * 0x100000001b3n), 0xcbf29ce484222325n).toString(16);
  function unique(values, id, key = v => v) {
    const hits = id && [...values].filter(v => tag(key(v)) === id);
    return hits?.length === 1 ? hits[0] : '';
  }
  const clockAt = at => U.time(iso(at)) + ':' + String(Math.floor(at % 60)).padStart(2, '0');
  const stamp = at => `${C.date(iso(at))} ${clockAt(at)}`;
  function range(row) {
    const a = seconds(row.start), b = seconds(row.end);
    return finite(a) ? `${stamp(a)}–${C.date(row.start) === C.date(row.end) ? clockAt(b) : stamp(b)}` : `结束于 ${stamp(b)}`;
  }
  function durationText(span) {
    if (span < 1) return '不到 1 秒';
    const total = Math.round(span), rest = total % 60;
    return hours(total).replace(/ 分$/, ' 分钟') + (total >= 60 && rest ? ` ${rest} 秒` : '');
  }
  const activeSpans = g => g?.active_spans ?? [[seconds(g?.start), seconds(g?.end)]];
  const inFront = (g, at) => activeSpans(g).some(([start, end]) => start <= at && at < end);
  function lengthText(row) {
    const span = row.seconds ?? activeSpans(row).reduce((total, [a, b]) => total + b - a, 0);
    return span > 0 ? durationText(span) : '起点没记全';
  }
  function gameTotals(h) {
    const end = seconds(h?.at), start = end - 30 * 86400, games = new Map();
    if (!finite(end) || !Array.isArray(h.sessions)) return [];
    // 前台时段裁进同一份历史的 30 天窗口。时长去重，场次归属仍按原记录。
    for (const g of sessions) {
      const spans = activeSpans(g).map(([a, b]) => [Math.max(start, a), Math.min(end, b)]).filter(([a, b]) => b > a);
      if (!spans.length || !g.game_name) continue;
      if (!games.has(g.game_name)) games.set(g.game_name, { game_name: g.game_name, active_spans: [], until: end });
      const group = games.get(g.game_name);
      group.active_spans.push(...spans.map(([a,b]) => [a,b,g]));
    }
    for (const group of games.values()) {
      const merged = [];
      for (const [a,b,g] of group.active_spans.sort((x,y) => x[0] - y[0])) {
        const left = Math.max(a, merged.at(-1)?.[1] ?? a);
        if (b > left) merged.push([left,b,g]);
      }
      group.active_spans = merged;
      group.rounds = [...new Set(merged.map(row => row[2]))];
      group.seconds = merged.reduce((v, [a, b]) => v + (b - a), 0);
      group.start = merged[0][0]; group.end = merged.at(-1)[1];
      group.incomplete = !(seconds(h.sessions_from) <= start) || h.archive_state !== 'ok' || h.coverage?.uncovered_seconds > 0 || h.coverage?.unrecognized_seconds > 0;
    }
    return [...games.values()].sort((x, y) => y.seconds - x.seconds);
  }
  function totalGame(group) {
    if (!group) return;
    group.frame_points ??= group.rounds.flatMap(g => g.frame_points || []).sort((a,b) => a[0] - b[0]);
    group.game_event_spans ??= group.rounds.flatMap(g => g.game_event_spans || []).filter(([a,b]) => a >= group.start && b <= group.end);
    return group;
  }
  function loadSessions(h) {
    sessions = (h?.sessions ?? [h?.latest_session, h?.previous_session]).filter(g => finite(seconds(g?.end)));
    totals = gameTotals(h);
    if (carry?.total && data) totalName = unique(totals, carry.total, g => g.game_name)?.game_name;
    if (data && carry?.session) {
      const hit = unique(sessions, carry.session, sessionKey);
      chosenKey = hit && sessionKey(hit);
    }
    selected = (chosenKey && sessions.find(g => sessionKey(g) === chosenKey)) ||
      (!totalName && finite(linkedAt) && sessions.find(g => inFront(g, linkedAt))) ||
      totalGame(totals.find(g => g.game_name === totalName) || totals[0]) || sessions[0];
  }
  function markSession(plot) {
    let rail = plot.querySelector('.session-window');
    const from = seconds(framePack.from), to = seconds(framePack.to);
    const spans = activeSpans(selected).map(([a, b]) => [Math.max(from, a), Math.min(to, b)]).filter(([a, b]) => b > a);
    if (!spans.length) { rail?.remove(); return; }
    if (!rail) {
      rail = document.createElement('div'); rail.className = 'session-window';
      plot.append(rail);
    }
    const pct = t => (t - from) * 100 / (to - from);
    rail.innerHTML = spans.map(([a, b]) => `<i style="left:${pct(a)}%;width:${pct(b) - pct(a)}%"></i>`).join('') + '<span></span>';
    const [a, b] = spans.reduce((best, pair) => pair[1] - pair[0] > best[1] - best[0] ? pair : best);
    rail.style.setProperty('--middle', pct((a + b) / 2) + '%');
    rail.lastChild.textContent = `${selected.rounds ? '前台时段' : clockAt(seconds(selected.start)) + '–' + clockAt(seconds(selected.end))}  ${U.sp(selected.game_name)}`;
  }
  const reasonText = {
    no_frame_samples: '这段时间没有可用的游戏帧率样本', session_start_unknown: '起点没记全',
    raw_frame_times_unavailable: '没有逐帧记录', frame_histogram_coverage_gap: '逐帧记录有缺口',
    frame_history_read_failed: '这段的逐帧记录读取失败', frame_coverage_gap: '没记全，算不出总次数',
  };
  // 一次游戏的三张图只压缩离开前台的空隙。刻度、画点和指读共用这一份分段坐标。
  function sessionAxis(g) {
    const breaks = [['关机', data?.confirmed_off_spans], ['睡眠', data?.sleep_spans], ['蓝屏停机', data?.crash_spans]]
      .flatMap(([label, list]) => (list || []).map(([a, b]) => ({ a, b, label }))).sort((x, y) => x.a - y.a);
    const parts = [], raw = g.frame_points;
    let index = 0, last, total = 0, space = 0;
    function leave(a, b, label = '不在前台') {
      if (!(b > a)) return;
      const width = label !== '不在前台' ? 58 : b - a > 120 ? 14 : b - a > 30 ? 9 : 5;
      parts.push({ a, b, label, width });
      space += width;
    }
    for (const [a, b, round] of activeSpans(g)) {
      const step = (round || g).frame_step_seconds || 1;
      if (!g.rounds) for (const stop of breaks) if (stop.a < a && stop.b > last) {
        leave(last, Math.min(stop.a, a));
        leave(Math.max(last, stop.a), Math.min(a, stop.b), stop.label);
        last = Math.min(a, stop.b);
      }
      if (!g.rounds || round !== parts.at(-1)?.round) leave(last, a);
      const rows = [];
      while (raw[index]?.[0] < a) index++;
      if (raw[index]?.[0] !== a) rows.push([a]);
      while (raw[index]?.[0] < b) {
        const row = raw[index++];
        rows.push(row);
        if (Math.min(raw[index]?.[0] ?? b, b) - row[0] > 1.5 * step) rows.push([row[0] + step]);
      }
      parts.push({ a, b, rows, round, elapsed: total });
      total += b - a;
      last = b;
    }
    const ratio = Math.min(.32, space / 1060);
    let x = 0;
    for (const s of parts) {
      s.left = x;
      x += s.rows ? (1 - ratio) * (s.b - s.a) / total : ratio * s.width / space;
      s.right = x;
      s.position = t => s.left + (s.right - s.left) * (t - s.a) / (s.b - s.a);
    }
    return parts;
  }
  function gameCharts(root) {
    const longAxis = () => Math.round(game.seconds) >= 3600;
    const two = n => String(n).padStart(2, '0');
    function elapsed(t) {
      const sec = Math.round(t), min = Math.floor(sec/60);
      return (longAxis() ? Math.floor(min/60) + ':' + two(min%60) : min) + ':' + two(sec%60);
    }
    const names = ['', '单帧折算', '约 1 秒平均', '最低 1%', '单帧耗时', '帧时抖动'];
    const lowWindow = '（最近最多 1024 帧）';
    const hues = ['', '#009cb6', '#00a650', '#e28218', '#287fee', '#8651df'];
    root.innerHTML = '<div></div><button type="button"></button><button type="button"></button>';
    const boxes = [...root.children], tip = document.createElement('span');
    tip.className = 'chart__tip'; tip.hidden = true;
    const text = (x, y, t, size = 12, anchor = 'start', color = '#617269', weight = 500) =>
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${color}">${U.esc(String(t))}</text>`;
    const stroke = (d, color, width = 1) => `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`;
    const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    const dot = (x, y, i) => `<circle cx="${x}" cy="${y}" r="4" fill="${hues[i]}"/>`;
    const legend = (x, y, i, size = 14) =>
      `<radialGradient id="frame-key-${i}" cx=".34" cy=".3" r=".7"><stop stop-color="white"/><stop offset=".7" stop-color="${hues[i]}"/></radialGradient>
      <circle cx="${x + 4}" cy="${y - 5}" r="4.6" style="filter:drop-shadow(0 0 3px ${hues[i]}90)" fill="url(#frame-key-${i})"/>` +
      text(x + 15, y, names[i], size, 'start', '#52645a', 600);
    const reading = (i, x, y, size = 15, anchor = 'start') =>
      `<g data-reading="${i}">${text(x, y, '', size, anchor, '#162f23', 650)}</g>`;
    const num = v => v > 0 && v < .01 ? '<0.01' : +v.toFixed(2);
    let parts, peak, slow, last, max, game, packet, focus, main = 1;
    function draw(box, kind) {
      const big = box === boxes[0], fps = kind === 1, H = big ? game.rounds ? 413 : 378 : 166;
      const W = box.clientWidth - (big ? 0 : 28), L = big ? 52 : 38, R = W - (big ? 10 : 5);
      const X = p => +(L + p * (R - L)).toFixed(2), label = fps ? '帧率' : names[kind];
      const hatch = `url(#session-gap-${kind})`;
      let svg = `<defs><pattern id="session-gap-${kind}" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="#e6e9e8"/>${stroke('M0 6L6 0', '#b7bfbf', 1.2)}</pattern></defs>`;
      const ys = [], narrow = W < 268;
      let cursor = '', marks = '';
      if (fps && !big) {
        const size = W < 160 ? 11 : 12;
        svg += legend(0, 16, 1, size) + reading(1, R, 16, size, 'end');
        svg += legend(0, 75, 2, size) + reading(2, R, 75, size, 'end');
        svg += legend(0, 91, 3, size) + reading(3, R, 91, size, 'end');
        svg += text(narrow ? 9 : 61, narrow ? 104 : 91, lowWindow, 11);
      }
      if (!fps) {
        if (big) {
          svg += legend(1, 20, kind, 15) + text(92, 20, '非等距刻度', 12) + reading(kind, R, 20, 18, 'end');
        } else {
          svg += legend(1, 13, kind, W < 175 ? 12 : 14) + text(R, 13, '非等距刻度', 11, 'end');
          svg += reading(kind, 1, 41, W < 175 ? 19 : 23);
        }
      }
      const lanes = fps ? (big ? [[1, 41, 125], [2, 188, 338]] : [[1, 25, 57], [2, narrow ? 113 : 101, 139]]) :
        [[kind, !big ? 55 : game.rounds ? 43 : 66, big ? 338 : 139]];
      for (const [i, top, bottom] of lanes) {
        const ids = i === 2 ? [2, 3] : [i], h = bottom - top;
        const high = Math.max(1, ...ids.map(j => max[j])), step = 10 ** Math.floor(Math.log10(high));
        const ceiling = fps ? Math.ceil(high / step) * step : Math.ceil(high / step * 2) * step / 2;
        const ratio = v => fps ? v / ceiling : Math.log1p(v) / Math.log1p(ceiling);
        const Y = v => +(bottom - ratio(v) * h).toFixed(2);
        cursor += `<line y1="${top - 3}" y2="${bottom}"/>`;
        for (const j of ids) {
          ys[j] = Y;
          cursor += `<circle data-point="${j}" style="--c:${hues[j]}" r="${big ? 4.5 : 3}"/>`;
        }
        const unit = step / (ceiling < step * 4 ? 5 : 2), stride = Math.floor(ceiling / unit / 4) * unit;
        const ticks = fps ? (i === 2 && big ? Array.from({ length: Math.floor(ceiling / stride) + 1 }, (_, j) => +(stride * j).toFixed(2)) : [0, ceiling / 2, ceiling])
          : big ? [0, 1, 3, 10, 30, 100, 300, 1000, 3000, ceiling] : [0, 3, 30, 300, ceiling];
        let prev = Infinity;
        for (const v of ticks) {
          if (v > ceiling || prev - Y(v) < 14 || (v !== ceiling && Y(v) - top < 14)) continue;
          prev = Y(v);
          svg += stroke(`M${L} ${prev}H${R}`, v ? '#dbe3de' : '#b7c4bc', .8) + text(L - 9, prev + 4, v, big ? 12.5 : 11, 'end');
        }
        if (big && game.rounds && slow) for (const s of parts) if (s.rows && s.a < slow[1] && s.b > slow[0]) {
          const x = X(s.position(Math.max(s.a,slow[0])));
          svg += rect(x, top, X(s.position(Math.min(s.b,slow[1]))) - x, h, '#00a6501c');
        }
        if (fps && big) {
          const first = i === 1, y = first ? 20 : W < 920 ? 151 : 167, mark = first ? peak : game.rounds && slow;
          const compact = !first && W < 552, size = compact ? 12 : 14;
          svg += `<g class="game-last"><rect x="2" y="${y - 15}" width="38" height="20" rx="6" fill="#edf3f0"/>
            ${text(21, y, '末次', 12, 'middle', '#445d50', 600)}</g>`;
          svg += legend(L, y, i, size) + reading(i, L + (first ? 84 : compact ? 82 : 99), y, compact ? 12 : 16);
          if (!first) {
            svg += legend(L + (compact ? 165 : 198), y, 3, size) + reading(3, L + (compact ? 330 : 395), y, compact ? 12 : 16);
            svg += text(L + (compact ? 224 : 269), y, lowWindow, compact ? 11 : 12);
          }
          const s = mark && parts.find(s => s.rows && s.a <= mark[0] && mark[0] < s.b);
          if (s) {
            const x = X(s.position(mark[0])), color = first ? '#00788f' : '#007442';
            const t = first ? `${game.rounds ? '' : clockAt(mark[0])}  折算峰值 ${mark[1] < 1 ? num(mark[1]) : Math.round(mark[1])} FPS` :
              `${game.rounds ? '第 ' + (game.rounds.indexOf(s.round) + 1) + ' 场' : clockAt(mark[0])+'–'+clockAt(mark[1])}  最慢一帧 ${num(mark[2])} 毫秒`;
            const pad = game.rounds ? (first ? 168 : 210) : first ? 224 : 293, edge = L + (first ? 200 : 490), near = x < edge || x > R - pad;
            const ty = near && edge + pad > R ? y + (first ? 16 : 20) : y, stem = near ? top - 3 : y - 4;
            const flip = near && x > edge + pad, tx = flip ? x - 18 : near ? R : x + 21;
            const jump = !first && game.rounds?.find(g => g.game_event_spans?.includes(mark));
            marks += `<g data-mark="${i}"${jump ? ` data-round="${sessions.indexOf(jump)}" style="cursor:pointer"` : ''}>`;
            marks += stroke(`M${x} ${first ? Y(mark[1]) : top}V${flip ? y - 4 : stem}` + (flip ? 'h-12' : ''), color);
            if (!near) marks += stroke(`M${x} ${stem}h15`, color) + dot(x, stem, i);
            if (first) marks += `<circle cx="${x}" cy="${Y(mark[1])}" r="4" fill="white" stroke="${hues[i]}" stroke-width="2"/>`;
            else marks += rect(x, top, X(s.position(Math.min(mark[1], s.b))) - x, h, 'transparent');
            marks += text(tx, ty, t, 14, near ? 'end' : 'start', color, 620) + '</g>';
          }
        }
        const cuts = ids.map(() => []);
        for (const s of parts) {
          const x = X(s.left), w = X(s.right) - x, mid = x + w / 2;
          if (!s.rows) {
            if (game.rounds) { svg += stroke(`M${mid - 2} ${bottom+3}l3 -7m1 7l3 -7`, '#87988a', 1); continue; }
            const off = s.label !== '不在前台';
            svg += rect(x, top, w, h, off ? '#dbe2e0' : '#f3f5f2');
            if (!off) svg += stroke(`M${mid - 2} ${bottom + 3}l3 -7` + (w > 6 ? 'm1 7l3 -7' : ''), '#819088', 1.1);
            if (off && w >= 21) svg += text(mid, top + h / 2 + 4, s.label, Math.min(12, w / s.label.length), 'middle', '#52665c', 620);
            continue;
          }
          const runs = ids.map(() => '');
          for (const [k, row] of s.rows.entries()) {
            const xx = X(s.position(row[0])), until = s.rows[k + 1]?.[0] ?? s.b;
            let hits = 0;
            ids.forEach((j, n) => {
              if (finite(row[j])) {
                const p = `${xx} ${Y(row[j])}`;
                if (j === 1) cuts[n].push('M' + p + 'h.01');
                else runs[n] += (runs[n] ? 'L' : 'M') + p;
                hits++;
              }
              if ((!finite(row[j]) || k === s.rows.length - 1) && runs[n]) {
                cuts[n].push(runs[n] + (runs[n].includes('L') ? '' : 'h.01'));
                runs[n] = '';
              }
            });
            if (hits < ids.length) {
              const width = X(s.position(until)) - xx;
              if (!game.rounds || width > 2) svg += rect(xx, top, width, hits ? 7 : h, hatch);
              if (!hits && width > 45) svg += text(xx + width / 2, top + h / 2 + 4, '没记录', 12, 'middle');
            }
          }
        }
        ids.forEach((j, n) => { svg += stroke(cuts[n].join(''), hues[j], j === 1 ? 2.65 : big ? 1.65 : 1.2); });
      }
      const base = big ? 338 : 139;
      let before = -Infinity;
      if (game.rounds) {
        const y = big ? 387 : 160, step = [5,10,15,30,60,120,180,300,600,900,1800,3600,7200,14400,43200,86400].find(n => n*(R-L)/game.seconds > 75) || 172800;
        if (big) svg += text((L+R)/2,409,`累计游玩时间（${longAxis() ? '时：分：秒' : '分：秒'}）`,12.5,'middle','#43574b',600);
        const bands = new Map();
        for (const s of parts) if (s.rows) {
          if (!bands.has(s.round)) bands.set(s.round, { left: X(s.left), start: s.elapsed });
          Object.assign(bands.get(s.round), { right: X(s.right), end: s.elapsed + s.b - s.a });
        }
        for (const [round,{left,right,start,end}] of bands) {
          const w = right-left, j = game.rounds.indexOf(round)+1;
          if (big) {
            svg += `<g data-round="${sessions.indexOf(round)}" role="button" tabindex="0" aria-label="看第 ${j} 场"><rect x="${left}" y="343" width="${w}" height="24" rx="6" fill="${j%2 ? '#dbf3e5' : '#bbe8ce'}"/>`;
            const duration = durationText(end-start).replace('分钟','分');
            const label = w > (longAxis() ? 200 : 155) ? `第 ${j} 场　${duration}` : w > (longAxis() ? 118 : 94) ? `第 ${j} 场 ${elapsed(end-start)}` :
              w > (longAxis() ? 102 : 76) ? `第${j}场 ${elapsed(end-start)}` : w > 56 ? `第${j}场` : j;
            if (w > 24) svg += text((left+right)/2-4,360,label,w < 94 ? 12 : 13,'middle','#006d3d',640) +
              stroke(`M${right-12} 350l4 5 -4 5`,'#00783d',1.6);
            svg += '</g>';
          }
          if (left-before > 52 && R-left > 60) { svg += text(left,y,elapsed(start),12,left === L ? 'start' : 'middle'); before = left; }
          for (let t = Math.ceil(start/step)*step; t < end; t += step) {
            const x = left+w*(t-start)/(end-start);
            if (x-before > 55 && right-x > 52) { svg += text(x,y,elapsed(t),12,'middle'); before = x; }
          }
        }
      } else for (const s of parts) if (s.rows) {
        if (s.left && s.b - s.a < 10) continue;
        const n = Math.max(1, Math.min(Math.floor(s.b - s.a), Math.floor((X(s.right) - X(s.left)) / (big ? 155 : 85))));
        for (let k = 0; k < n; k++) {
          const t = s.a + (s.b - s.a) * k / n, x = X(s.position(t));
          if (x - before < (big ? 74 : 43) || (x > L && R - x < (big ? 88 : 60))) continue;
          svg += text(x, base + 23, big ? clockAt(t) : clockAt(t).slice(0, 5), big ? 12.5 : 11, x === L ? 'start' : 'middle');
          before = x + (x === L ? 22 : 0);
        }
      }
      const end = clockAt(parts.at(-1).b);
      if (game.rounds) svg += text(R, big ? 387 : 160, elapsed(game.seconds), 12, 'end');
      else svg += text(R, base + 23, big ? end : end.slice(0, 5), big ? 12.5 : 11, 'end');
      box.innerHTML = `<svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="${!(game.rounds && big)}">${svg}${marks}<g class="game-band"></g><g class="chart__cursor">${cursor}</g></svg>`;
      if (big) box.append(tip);
      box.setAttribute('aria-label', big ? label : '查看' + label);
      const fields = [...box.querySelectorAll('[data-reading]')].map(g => {
        const i = +g.dataset.reading, value = g.firstChild;
        return { i, value, dot: box.querySelector(`[data-point="${i}"]`), y: ys[i] };
      });
      box.scale = { L, R, W, X, kind, fields, guide: box.querySelector('.chart__cursor'),
        band: box.querySelector('.game-band'), lanes, big };
      if (big) box.scale.ticks = [...box.querySelectorAll(`svg > text[y="${game.rounds ? 387 : base + 23}"]`)]
        .map(node => ({ node, bounds: node.getBBox() }));
      // 触摸锁定属于本次画出的图，不能让上一场的点按收起下一场的第一次指读。
      U.pointing(box.firstChild, e => point(box, e), () => read(null));
    }
    // 按指读所在的实测拍选组。组界用原起止，跨出前台的部分不能涂到压缩的空隙上。
    function highlight(scale, group, whole) {
      if (scale.group === group && scale.whole === whole) return;
      scale.group = group; scale.whole = whole;
      const { X, R, W, big, kind, lanes, band } = scale;
      if (!group) { band.replaceChildren(); return; }
      const [from, to, ms] = group;
      let area = '';
      for (const s of parts) if (s.rows && s.a < to && s.b > from) {
        const x = X(s.position(Math.max(from, s.a))), right = X(s.position(Math.min(to, s.b)));
        for (const [, top, end] of lanes) {
          area += rect(x, top, right - x, end - top, '#00a65020');
          area += stroke(`M${x} ${end}V${top}H${right}V${end}`, '#00854299', big ? 1.2 : .8);
          if (big) area += stroke(`M${x} ${top}H${right}`, '#00a650', 3);
        }
      }
      if (big && area) {
        const y = kind === 1 ? W < 920 ? 173 : 162 : 44, x = R - 350;
        area += `<g class="game-peak"${whole ? ' data-mark="2"' : ''} transform="translate(${x} ${y})">
          <rect width="350" height="25" y="-12.5" rx="12.5" fill="#edfbf3" stroke="#00a65038"/>
          ${text(12, 5, clockAt(from)+'–'+clockAt(to), 14, 'start', '#12653c', 600)}
          ${text(150, 5, whole ? '已测最慢一帧' : '这组最慢一帧', 13, 'start', '#305743', 550)}
          ${text(308, 5, num(ms), 16, 'end', '#006d38', 700)}${text(340, 5, '毫秒', 12, 'end', '#35624c', 550)}</g>`;
      }
      band.innerHTML = area;
    }
    const header = root.previousElementSibling, now = header.lastChild;
    const readings = now.querySelectorAll('time, b, strong');
    function read(hit) {
      root.classList.toggle('is-pointing', !!hit);
      header.classList.toggle('at-point', !!hit && !game.rounds);
      if (hit && !game.rounds) {
        readings[0].textContent = clockAt(hit.start);
        for (let i = 1; i <= 4; i++) {
          const v = hit.row?.[i + 1], ok = finite(v);
          readings[i].textContent = ok ? num(v) + (i > 2 ? ' ms' : '') : '没记录';
          if (i <= 2) readings[i].nextSibling.hidden = !ok;
        }
      }
      focus = hit;
      tip.hidden = !hit;
      for (const box of boxes) {
        if (!box.firstChild) continue;
        const { X, W, fields, guide } = box.scale;
        if (!game.rounds) highlight(box.scale, hit ? hit.group : slow, !hit || hit.whole);
        guide.classList.toggle('is-on', !!hit);
        if (hit) {
          const x = X(hit.x);
          guide.setAttribute('transform', `translate(${x} 0)`);
          if (box === boxes[0]) {
            tip.style.cssText = `--x:${x}px;--room:${W - x - 2}px`;
            tip.textContent = hit.label;
            const width = tip.offsetWidth, left = Math.max(2, Math.min(W - width - 2, x - width / 2));
            for (const { node, bounds } of box.scale.ticks)
              node.style.visibility = bounds.x < left + width + 4 && bounds.x + bounds.width > left - 4 ? 'hidden' : '';
          }
        } else if (box === boxes[0]) for (const { node } of box.scale.ticks) node.style.visibility = '';
        for (const { i, value, dot, y } of fields) {
          const v = (hit ? hit.row : last)?.[i], ok = finite(v), tag = hit ? '当时' : '末次';
          const next = !ok ? '没记录' : i < 4 ? `${num(v)} FPS` : `${tag} ${num(v)} ms`;
          if (box !== boxes[0] && i > 3 && ok) {
            const n = num(v);
            if (!value.childElementCount || value.textContent !== next)
              value.innerHTML = `<tspan class="game-unit">${tag}</tspan> ${U.esc(String(n))} <tspan class="game-unit">ms</tspan>`;
          } else if (value.textContent !== next) value.textContent = next;
          dot.style.display = hit && ok ? '' : 'none';
          if (ok) dot.setAttribute('cy', y(v));
          if (i === 2 && hit && ok) {
            const overlap = finite(hit.row[3]) && Math.abs(y(v) - y(hit.row[3])) < 5;
            dot.setAttribute('r', (box === boxes[0] ? 4.5 : 3) + (overlap ? 2.5 : 0));
          }
        }
      }
    }
    let paintedWidth = 0;
    function paint() {
      paintedWidth = root.clientWidth;
      if (root.hidden || !paintedWidth || !game) return;
      [main, ...[1, 4, 5].filter(i => i !== main)].forEach((kind, i) => draw(boxes[i], kind));
      read(focus);
    }
    function position(box, e) {
      const { L, R } = box.scale, m = box.firstChild.getScreenCTM();
      return ((e.clientX - m.e) / m.a - L) / (R - L);
    }
    // 横拖只指读。松手产生的点击要在小图切换和整卡的场次跳转之前截住。
    let press;
    root.addEventListener('pointerdown', e => {
      press = e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    });
    root.addEventListener('pointermove', e => {
      if (press?.id === e.pointerId && (e.buttons & 1)) {
        press.dragged ||= Math.hypot(e.clientX - press.x, e.clientY - press.y) * (window.visualViewport?.scale || 1) > 6;
      }
    });
    root.addEventListener('pointercancel', () => { press = null; });
    root.addEventListener('click', e => {
      if (e.detail && press?.dragged) { e.preventDefault(); e.stopPropagation(); }
      press = null;
    }, true);
    boxes.forEach((box, index) => {
      box.onclick = e => {
        if (index) { main = box.scale.kind; paint(); return; }
        if (!game?.rounds || e.target.closest('[data-round]')) return;
        const target = document.elementFromPoint(e.clientX, e.clientY), button = target?.closest('[data-round]');
        if (button) { choose(sessions[+button.dataset.round]); return; }
        const x = position(box, e), hit = target?.closest('[data-mark="1"]')
          ? parts.find(p => p.rows && p.a <= peak[0] && peak[0] < p.b) : parts.find(p => p.left <= x && x < p.right);
        if (hit?.round) choose(hit.round);
      };
    });
    function point(box, e) {
      const target = e.pointerType === 'mouse' ? e.target : document.elementFromPoint(e.clientX, e.clientY);
      const mark = (!target?.matches('rect') || target.closest('.game-peak')) && target?.closest('[data-mark]')?.dataset.mark;
      const at = mark === '1' ? peak[0] : mark === '2' ? slow[0] : null;
      const x = Math.max(0, Math.min(1, position(box, e)));
      const { X } = box.scale, px = X(x);
      const s = at == null ? parts.find(s => px < X(s.right)) || parts.at(-1) : parts.find(s => s.rows && s.a <= at && at < s.b);
      // 与路径共用同一横坐标精度，窄图也按格子的左边界读，不向相邻格找有数的点。
      let left = 0, right = s.rows?.length || 0;
      while (left < right) {
        const mid = (left + right) >>> 1, t = s.rows[mid][0];
        if (at == null ? X(s.position(t)) <= px : t <= at) left = mid + 1;
        else right = mid;
      }
      // 最慢一组的起点只记到整秒。指组名读该秒的实测拍，不拿上一秒末尾的样本代替。
      let row = s.rows?.[left - 1];
      if (mark === '2') row = s.rows.find(p => p.length > 1 && p[0] >= at && p[0] < Math.min(at + 1, slow[1]));
      const measured = row?.slice(1).some(finite);
      const start = row?.[0] ?? at ?? s.a, end = mark === '2' ? Math.min(at + 1, slow[1]) : s.rows?.[left]?.[0] ?? s.b;
      const when = game.rounds && s.round && `第 ${game.rounds.indexOf(s.round)+1} 场 · 累计 ${elapsed(s.elapsed + start - s.a)}`;
      const label = measured ? join(when, game.rounds ? stamp(start) : clockAt(start)) :
        join(when, s.label || '没记录', `${clockAt(start)}–${clockAt(end)}`,
          end - start < 1 ? '不到 1 秒' : `约 ${Math.round(end - start)} 秒`);
      const group = !game.rounds && s.rows && game.game_event_spans?.find(([a,b,ms]) => a <= start && start < b && finite(ms));
      read({ row, start, group, whole: mark === '2', x: measured || at != null ? s.position(start) : x, label });
    }
    // 初次绘制、换场都会改变图高，只有宽度变了才需要重新排五条曲线。
    new ResizeObserver(() => { if (root.clientWidth !== paintedWidth) paint(); }).observe(root);
    return (g, worst) => {
      if (g === game && packet === data) return;
      packet = data;
      if (game?.rounds && !g?.rounds) main = 1;
      game = g; focus = null;
      root.hidden = !game;
      if (!game) {
        header.classList.remove('at-point');
        parts = []; tip.textContent = '';
        boxes.forEach(box => box.replaceChildren());
        return;
      }
      parts = sessionAxis(g); slow = worst; peak = null;
      last = []; max = names.map(() => 0);
      for (const s of parts) for (const row of s.rows || []) {
        if (row.length > 1) last = row; // 整张图用同一条末次样本，不拿上一次测到的数补空格。
        for (let i = 1; i <= 5; i++) if (finite(row[i])) {
          if (i === 1 && (!peak || row[i] > peak[1])) peak = row;
          max[i] = Math.max(max[i], row[i]);
        }
      }
      paint();
    };
  }
  function sessionChapter(el) {
    const card = el.closest('.grp'), title = card.querySelector('.grp__title');
    function navigate(event) {
      const btn = event.target.closest('[data-round],[data-total]');
      if (btn) choose(btn.hasAttribute('data-round') ? sessions[+btn.dataset.round] : totalGame(totals[+btn.dataset.total]));
    }
    card.addEventListener('click', navigate);
    card.addEventListener('keydown', event => {
      if (event.target.matches('g[data-round]') && ['Enter',' '].includes(event.key)) { event.preventDefault(); navigate(event); }
    });
    title.insertAdjacentHTML('beforeend', '<span class="session-title"></span>');
    el.innerHTML = `<div class="score-header"><div class="session-scores"></div>
      <div class="session-scores score-now"><div><time></time><span>约 1 秒平均</span><b></b><small>FPS</small></div>
      <div><span>最低 1%</span><b></b><small>FPS</small><em>最近最多 1024 帧</em></div>
      <div><span>秒末一帧</span><strong></strong><span>帧时抖动</span><strong></strong></div><aside><span></span><span></span></aside></div></div><div class="game-plots" hidden></div><div class="session-plot"></div><p class="stat-gap"></p>`;
    const header = el.firstChild, scores = header.firstChild, now = header.lastChild;
    const showFrames = gameCharts(el.querySelector('.game-plots'));
    const stage = el.querySelector('.session-plot'), note = el.lastElementChild;
    el.insertAdjacentHTML('beforeend', '<aside class="play-rank"></aside><div class="play-total"></div>');
    const ranking = el.querySelector('.play-rank'), summary = el.lastChild;
    function updateTotal(g) {
      const span = t => stamp(t).slice(0,-3), secs = Math.round(g.seconds);
      const rows = totals.map((game,i) => `<button type="button" data-total="${i}" aria-pressed="${g === game}">
        <b>${U.esc(U.sp(game.game_name))}</b><span>${lengthText(game)}<small>${game.rounds.length} 场</small></span>
        <i><i style="width:${100*game.seconds/totals[0].seconds}%"></i></i></button>`).join('');
      U.html(ranking, `<div><strong>近 30 天的游戏</strong><small>${span(g.until - 30*86400)} 至 ${span(g.until)}</small></div>
        <div>${rows}</div><small>${g.incomplete ? '记录不全，只算已记录的前台时间。' : '只累计游戏在前台的时间。'}</small>`, false);
      const value = secs >= 3600 ? `<b>${Math.floor(secs/3600)}</b> 小时 <b>${Math.floor(secs/60)%60}</b> 分 ${secs%60} 秒` :
        `${secs >= 60 ? '<b>'+Math.floor(secs/60)+'</b> 分 ' : ''}<b>${String(secs%60).padStart(2,'0')}</b> 秒`;
      U.html(summary, `<strong>${U.esc(U.sp(g.game_name))}</strong><small>${g.rounds.length} 场${g.frame_points?.length ? '　·　点图下的场次看详情' : ''}</small><span><small>累计</small>${secs ? value : '不到 1 秒'}</span>`, false);
    }
    const chart = C.create(stage, { lines: [line('session', '帧率', '#00A650')], size: 'hero', head: false, unit: 'FPS', intervalStarts: true,
      onRead([row], at) {
        if (!selected || !row || at == null) return;
        const tip = stage.querySelector('.chart__tip');
        tip.textContent = join(clockAt(row.at ?? at), !inFront(selected, at) ? '没有这款游戏的前台记录' : finite(row.value) ? row.text : '没有有效样本');
        tip.style.translate = at > seconds(selected.start) + (seconds(selected.end) - seconds(selected.start)) * .8 ? 'calc(-100% + 24px) 0' : '';
      } });
    const ticks = document.createElement('div'); ticks.className = 'session-ticks'; stage.append(ticks);
    showSession = () => {
      const g = selected;
      card.hidden = !g;
      card.classList.toggle('is-total', !!g?.rounds);
      if (g?.rounds) updateTotal(g);
      else { U.html(ranking, '', false); U.html(summary, '', false); }
      if (!g) { showFrames(null); return; }
      const a = seconds(g.start), b = seconds(g.end);
      const five = b > a && !!g.frame_points?.length && activeSpans(g).length > 0;
      const slow = g.game_event_spans?.reduce((best, row) => finite(row[2]) && (!best || row[2] > best[2]) ? row : best, null);
      const worst = slow && `已测最慢一帧 ${+slow[2].toFixed(2)} 毫秒，${clockAt(slow[0])}–${clockAt(slow[1])}`;
      showFrames(five ? g : null, slow);
      let points = five ? null : g.fps_points;
      // 旧记录没有五项分时时，保留原单线。前台结束就断开，回到前台后从第一笔实际读数接起。
      if (g.active_spans && points?.length) {
        const ends = g.active_spans.slice(0, -1).map(([, end]) => [end, null]);
        points = points.filter(([t, v]) => !finite(v) || inFront(g, t)).concat(ends).sort((x, y) => x[0] - y[0]);
        if (points[0][0] > a) points.unshift([a, null]);
      }
      stage.hidden = !(b > a && measured({ points }));
      const frames = g.fps_source === 'frames';
      const step = five ? join(g.active_spans?.length > 1 && '斜杠处压缩了离开的时间', '灰纹处没记录', '点小图切换') : !stage.hidden && join(!frames && finite(g.bucket_seconds) && `帧率每 ${g.bucket_seconds} 秒一格`,
        points.some(([,v]) => !finite(v)) && (g.active_spans?.length > 1 ? '斜线处未在前台或没有帧率记录' : '斜线处没有可用的游戏帧率样本'));
      const index = totals.findIndex(t => t.game_name === g.game_name), j = totals[index]?.rounds.indexOf(g) ?? -1;
      title.querySelector('.grp__name').textContent = j >= 0 ? `第 ${j + 1} 场` : '选中的时段';
      const picker = totals.length ? `<button type="button" data-total="${Math.max(0,index)}">‹ 回到累计图</button>` : '';
      U.html(title.lastChild, g.rounds ? '' : `<b>${U.esc(U.sp(g.game_name) || '游戏')}</b><span>${range(g)}</span><span>${b > a ? '实际在前台 ' : ''}${lengthText(g)}</span>${step ? `<small>${step}</small>` : ''}${picker}`, false);
      if (g.rounds) {
        header.hidden = true;
        note.hidden = five;
        note.textContent = five ? '' : '这些场次没有五项分时记录，在下方游戏历史里可查看单场已有数据';
        return;
      }
      const score = (label, v, unit, reason, detail) => `<div><span>${label}</span>${finite(v) ? C.html(v, unit) :
        `<em>${reasonText[reason] || '这段没有这项记录'}</em>`}${detail ? `<em>${detail}</em>` : ''}</div>`;
      const sessionScore = (label, key, unit) => {
        const full = g[key], part = g[`${key}_measured`], covered = g[`${key}_covered_seconds`];
        const reason = g[`${key}_reason`], whole = finite(full);
        const time = finite(covered) && covered > 0 ? durationText(covered) : '';
        // 观测期内没新增帧，与有画面且没观察到卡顿分开。
        if (g.frame_count === 0 || (time && !whole && part === null)) {
          const why = key === 'low_fps' ? '算不出最低 1%' : '无法判断卡顿';
          const measured = time ? `测了 ${time}，` : '';
          return `<div><span>${label}</span><em>${U.nowrap(`${measured}没测到新帧，${why}`)}</em></div>`;
        }
        if (!time || (!whole && !finite(part))) {
          if (!whole && key === 'game_events' && reason === 'frame_coverage_gap' && 'game_events_covered_seconds' in g) {
            return `<div><span>${label}</span><em>没有可判断的片段</em></div>`;
          }
          return score(label, full, unit, reason, key === 'game_events' && worst);
        }
        let result = C.value(full, unit), note = `实测片段合计 ${time}`;
        if (!whole && key === 'low_fps') {
          result = part === 0 ? '0 FPS' : part < 1 ? '不到 1 FPS' : `约 ${C.value(part, unit)}`;
        } else if (!whole) {
          result = part === 0 ? '已测片段没观察到卡顿' : `已观察到 ${part} 组`;
          note = `可判断的片段${covered < 1 ? '' : '共 '}${time}，整段总数未知`;
        }
        if (key === 'game_events' && worst) note += '。' + worst;
        return `<div><span>${label}</span><strong>${result}</strong><em>${U.nowrap(note)}</em></div>`;
      };
      const average = frames ? '本场实测时段平均' : !finite(g.avg_fps) ? '平均帧率' :
        g.sample_count === 1 ? '瞬时帧率' : '瞬时帧率平均';
      const detail = frames ? `测到 ${durationText(g.covered_seconds)}` : g.sample_count === 1 ? '只测到 1 个点' :
        g.sample_count > 0 ? `${g.sample_count.toLocaleString('zh-CN')} 个样本` : '';
      const sharedGap = ![g.avg_fps, g.low_fps, g.game_events, g.low_fps_measured, g.game_events_measured].some(finite) && g.fps_reason === g.low_fps_reason &&
        g.fps_reason === g.game_events_reason && reasonText[g.fps_reason];
      header.hidden = Boolean(sharedGap);
      now.hidden = !five;
      // 切场时只淡换，不把滚动数字途中的旧成绩抄到指读栏。
      U.html(scores, score(average, g.avg_fps, 'FPS', g.fps_reason, detail) +
        sessionScore('最低 1%', 'low_fps', 'FPS') + sessionScore('卡顿', 'game_events', '次'), 'opacity');
      if (five) {
        const parts = [...scores.children].map((cell, i) => [...cell.children]
          .filter(n => !(i === 1 && n.matches('strong + em')))
          .map(n => n.textContent.split('。已测最慢')[0]).join(' '));
        now.lastChild.firstChild.textContent = '本场　' + parts.join('　 · 　').replace('本场实测时段平均', '实测平均');
        const span = sec => finite(sec) && sec > 0 ? '（' + durationText(sec).replace('分钟', '分').replaceAll(' ', '') + '）' : '';
        if (frames && finite(g.avg_fps)) parts[0] = '实测 ' + C.value(g.avg_fps, 'FPS') + span(g.covered_seconds);
        if (!finite(g.game_events) && finite(g.game_events_measured) && g.game_events_covered_seconds > 0 && g.frame_count !== 0)
          parts[2] = '已见卡顿 ' + g.game_events_measured + ' 组' + span(g.game_events_covered_seconds);
        now.lastChild.lastChild.textContent = '本场 ' + parts.join(' · ');
      }
      note.hidden = five || !stage.hidden;
      if (five) return;
      if (stage.hidden) {
        note.textContent = sharedGap ? `${sharedGap}，没有曲线，平均帧率、最低 1% 和卡顿次数也算不出` : '这份记录没有这一段的分时帧率';
        return;
      }
      // 一个实测点代表它所在的整格；只给确实缺测的格子铺斜线，孤点前后不凭线的长短推断。
      const gaps = [];
      points.forEach(([at, value], i) => {
        if (finite(value)) return;
        const end = points[i + 1]?.[0] ?? b;
        if (gaps.at(-1)?.[1] === at) gaps.at(-1)[1] = end;
        else gaps.push([at, end]);
      });
      chart.set({ from: g.start, to: g.end, missing_intervals: gaps,
        series: [{ id: 'session', unit: 'FPS', points }] });
      const n = Math.min(6, Math.max(1, Math.floor((b - a) / g.bucket_seconds)));
      U.html(ticks, Array.from({ length: n + 1 }, (_, i) => `<span style="left:${100 * i / n}%">${clockAt(a + (b - a) * i / n)}</span>`).join(''), false);
    };
    return { set: showSession };
  }
  function choose(g) {
    selected = g;
    chosenKey = g.rounds ? null : sessionKey(g);
    totalName = g.rounds ? g.game_name : null;
    const plot = host.querySelector('[data-key="fps"] .grp__hero .chart__plot');
    if (plot) markSession(plot);
    showSession();
    paintList?.();
    host.querySelector('[data-key="session"]').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function historyChapter(el) {
    el.innerHTML = `<div class="session-filter" role="search" aria-label="筛选游戏时段">
      <label><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" placeholder="搜游戏名" aria-label="搜游戏名"></label>
      <label><input type="checkbox"><span></span></label>
      <button type="button">清除筛选</button></div>
      <div class="session-list"></div><div class="fold"><div><div class="session-list"></div><button type="button" class="more"></button></div></div><button type="button" class="more"></button>`;
    const filter = el.firstElementChild, [search, fps] = filter.querySelectorAll('input');
    const [first, rest] = el.querySelectorAll('.session-list'), [more, toggle] = el.querySelectorAll('.more');
    const names = () => new Set(sessions.map(g => U.sp(g.game_name)).filter(Boolean));
    document.addEventListener('click', event => {
      if (!event.target.closest?.('#wly-preview-view.is-switching')) return;
      const smoothChoice = !data ? carry : { week: !!week, fps: fps.checked, total: selected?.rounds && tag(selected.game_name),
        game: names().has(search.value) && tag(search.value), session: selected && chosenKey === sessionKey(selected) &&
          (sessions.filter(g => sessionKey(g) === chosenKey).length === 1 ? tag(chosenKey) : 'ambiguous') };
      window.history.replaceState({ ...window.history.state, smoothChoice }, '');
    });
    const initial = 3, batch = 8, step = 30;
    const normalize = name => name.toLowerCase().replace(/\s+/g, '');
    let limit = initial + batch, entries = [];
    U.fold(toggle, rest.closest('.fold'), null, true);
    function row({ g, i, hasFps }) {
      const a = seconds(g.start), when = finite(a) ? stamp(a) : '结束于 ' + stamp(seconds(g.end));
      const active = g === selected;
      return `<button type="button" data-session="${i}" aria-pressed="${active}"><span>${when}</span><b>${U.esc(U.sp(g.game_name) || '游戏')}</b>
        <span>前台 ${lengthText(g)}${hasFps ? '<em>有帧率</em>' : ''}</span><strong>${active ? '正在看' : '看这次 ›'}</strong></button>`;
    }
    function paint() {
      const query = normalize(search.value);
      const matches = entries.filter(e => e.name.includes(query));
      const measured = matches.filter(e => e.hasFps);
      filter.querySelector('span').textContent = `只看有帧率的 ${measured.length} 条`;
      const rows = fps.checked ? measured : matches;
      const empty = entries.length ? '没有符合筛选条件的游戏时段' :
        Array.isArray(data?.game_status?.history?.sessions) ? '没查到可回看的游戏时段' : '这份记录里没有游戏时段明细';
      U.html(first, rows.slice(0, initial).map(row).join('') || `<span class="stat-gap">${empty}</span>`, false);
      U.html(rest, rows.slice(initial, limit).map(row).join(''), false);
      toggle.hidden = rows.length <= initial;
      toggle.textContent = toggle.ariaExpanded === 'true' ? '收起' : `展开更早的 ${Math.min(batch, Math.max(0, rows.length - initial))} 条`;
      more.hidden = rows.length <= limit;
      more.textContent = `再看 ${Math.min(step, Math.max(0, rows.length - limit))} 条`;
    }
    function set() {
      entries = sessions.map((g, i) => ({
        g, i, name: normalize(U.sp(g.game_name)),
        hasFps: finite(g.avg_fps) || g.frame_points?.some(row => row.slice(1, 4).some(finite)) || measured({ points: g.fps_points }),
      }));
      filter.hidden = !entries.length;
      if (carry && data) {
        fps.checked = carry.fps;
        search.value = unique(names(), carry.game);
        const missed = [carry.session && !chosenKey && '时段', carry.total && !totalName && '累计游戏', carry.game && !search.value && '游戏名'].filter(Boolean);
        if (missed.length) filter.insertAdjacentHTML('beforebegin', `<p role="status" class="stat-gap" data-choice-reset>切换前后的记录里找不到唯一对应的${missed.join('、')}，已改用默认选择。</p>`);
      }
      paint();
    }
    function clearNotice() { el.querySelector('[data-choice-reset]')?.remove(); }
    function refilter() { clearNotice(); limit = initial + batch; paint(); }
    filter.addEventListener('input', refilter);
    filter.querySelector('button').addEventListener('click', () => {
      search.value = '';
      fps.checked = false;
      refilter();
    });
    toggle.addEventListener('click', () => { limit = initial + batch; paint(); });
    more.addEventListener('click', () => { limit += step; paint(); });
    el.addEventListener('click', event => {
      const btn = event.target.closest('[data-session]');
      if (!btn) return;
      clearNotice();
      choose(sessions[Number(btn.dataset.session)]);
    });
    paintList = paint;
    return { set };
  }
  function fpsContext() {
    const { history: h, frame } = gameStatus();
    const sources = data?.fps?.sources || [];
    const wallpaperOnly = sources.length && sources.every(s => wallpaper.test(s.process_name || ''));
    const label = wallpaperOnly && !wallpaperSettings.test(frame?.process_name || '') ? '图上是动态壁纸，不算打游戏'
      : frame?.process_name && `现在出帧的是 ${program(frame.process_name)}`;
    return join(h?.played === false && '近 24 小时没打游戏', gameHistoryGap(h), label);
  }
  function renderFpsContext(el) {
    if (el) U.html(el, week ? '' : keepTerms(U.nowrap(fpsContext())), false);
  }
  let markedAt = linkedAt;
  function linkedReading(linkedAt) {
    if (!finite(linkedAt) || !data) return '';
    const within = (start, end) => seconds(start) <= linkedAt && linkedAt < seconds(end);
    const covers = spans => Array.isArray(spans) && spans.some(([start, end]) => within(start, end));
    const fps = data.fps, state = block('fps'), observed = fps?.sources_window;
    const from = seconds(fps?.from ?? data.window?.from), to = seconds(fps?.to ?? data.window?.to);
    const covered = from <= linkedAt && linkedAt <= to;
    const sourceGap = within(observed?.from, observed?.to) && Array.isArray(fps.sources) && !fps.sources.some(s => within(s.start, s.end));
    const minute = Math.floor(linkedAt / FRAME_MINUTE_SECONDS) * FRAME_MINUTE_SECONDS;
    const value = covered && !sourceGap && fps?.series?.find(s => s.id === 'current')?.points?.find(([at]) => at === minute)?.[1];
    const time = `${cutoff(linkedAt)}:${String(Math.floor(linkedAt % FRAME_MINUTE_SECONDS)).padStart(2, '0')}`;
    const reading = covers(dayPack.sleep_spans) ? '睡眠' : covers(dayPack.confirmed_off_spans) ? '关机' :
      finite(value) ? `这一分钟单帧折算均值 ${C.value(value, 'FPS')}` : !covered && finite(from) && finite(to) ? '这份帧率数据不覆盖这个时刻' :
      sourceGap || covered && value == null && state?.state === 'ok' ? '这时没有帧率记录' :
      U.offline?.() ? U.offlineCardText() : !state || ['warming', 'computing'].includes(state.state) ? `帧率${U.waitWord}` :
        U.waitMissing(state.nextAt, state.gap || state.reason || '这分钟的帧率没读到', Boolean(state.read_error || state.error));
    return join(`卡顿时刻 ${time}`, reading);
  }
  function frameLine() {
    const sourceAt = seconds(data?.fps?.sources_at);
    const frameSeries = dayPack.series.filter(s => s.unit === 'FPS');
    const latest = Math.max(...frameSeries.map(s => s.points.findLast(([, value]) => finite(value))?.[0] ?? -Infinity));
    const exactFrame = sourceAt >= latest && sourceAt < latest + FRAME_MINUTE_SECONDS;
    const lastTime = cutoff(exactFrame ? sourceAt : latest);
    const fpsCutoff = readingLine('fps', dayPack.series.length > 0);
    return join(linkedReading(markedAt), fpsCutoff, lastTime && !fpsCutoff.endsWith(` ${lastTime}`) && `${exactFrame ? '最后一帧于' : '帧率读到'} ${lastTime}`,
      !frameSeries.length && (U.fieldText(block('fps')?.gap || block('fps')?.reason) || '这份整机记录没有帧率曲线'));
  }
  function groups() {
    const grafana = data?.grafana?.href;
    const use = key => ({ sourceNotes: false, grafana, wait: data ? false : undefined,
      level: key === 'stutters' ? stutterLevel(data) : 'none' });
    const end = cutoff(classifiedWindow()?.to);
    const stutterLine = end && `近 24 小时 · ${data.stutters.classified_read_error ? '这块最后统计到' : '截至'} ${end}`;
    const h = data?.game_status?.history, since = seconds(h?.sessions_from), until = seconds(h?.at);
    const span = join(Array.isArray(h?.sessions) && finite(since) && `从 ${stamp(since)} 起`,
      finite(until) && `已查到 ${stamp(until)}`);
    const first = data?.apps?.[0], front = first && U.sp(program(first.display_label ?? first.app));
    return [
      { ...use('stutters'), key: 'stutters', name: '卡顿明细', pic: picture, palette: ['pink', 'violet'], build: stutterChapter,
        line: stutterLine },
      { ...use('fps'), key: 'fps', name: '整台电脑', pic: picture, palette: ['teal', 'pink'], chips: frameOptions(), hero: 'fps', build: foregroundChapter,
        line: frameLine(), say: () => ' ' },
      { ...use(), key: 'session', name: '选中的时段', pic: picture, build: sessionChapter, grafana: null },
      { ...use(), key: 'games', name: '以前玩过的游戏', pic: picture, build: historyChapter, grafana: null,
        line: join(span, sessions.length > 0 && `${sessions.length} 条游戏记录`,
          h?.archive_state === 'budget' ? '这次时间不够，没来得及查更早的记录' :
            h?.archive_state === 'failed' && '这次查询更早的记录时出错了',
          '后台服务启动时和每小时 05 分、35 分更新，刷新网页不会提前重算') },
      { ...use('apps'), key: 'apps', name: '各程序与窗口形态', palette: ['violet', 'pink'], build: appsChapter,
        line: join(front && `前台最久的是 ${front}`, readingLine('apps', Boolean(first)).replace('截至 ', '前台统计截至 ')) },
      { ...use(), key: 'method', name: '这页怎么量的', palette: ['violet', 'pink'], build: methodChapter, wait: false },
    ].map(g => ({ ...g, line: data ? g.line : '' }));
  }
  const detailBoard = {
    ...board,
    blocks(d, _map, offline) {
      board.blocks(d, { stutters: [], fps: [], session: [], games: [], apps: [], method: [] }, offline);
    },
    // 取到正文时，render 先交曲线再用 board.set 画完各组。只在清空正文时由详情页收尾。
    data(pack) { if (!data) board.data(pack); },
  };
  function sparseFrameMinutes(spans) {
    const result = new Set(), half = FRAME_MINUTE_SECONDS / 2;
    for (const [i, span] of spans.entries()) {
      const start = seconds(span.start), finish = seconds(span.end);
      const minute = Math.floor(start / FRAME_MINUTE_SECONDS) * FRAME_MINUTE_SECONDS;
      const end = minute + FRAME_MINUTE_SECONDS;
      if (start - seconds(spans[i - 1]?.end) >= half && finish > start && finish - start < half &&
          finish <= end && !(seconds(spans[i + 1]?.start) < end)) result.add(minute);
    }
    return result;
  }
  function plotFrameSeries(series, sparse) {
    if (series.unit !== 'FPS') return series;
    // 短暂恢复的零星出帧单独画点，包括 0；原时刻和指读都保留。
    const ends = series.points.filter(([t, v], i, points) => {
      const next = points[i + 1];
      return sparse.has(t) && finite(v) && (!finite(next?.[1]) || next[0] - t > FRAME_MINUTE_SECONDS);
    });
    return { ...series, break_before: ends.map(([t]) => t) };
  }
  LiveDetail.mount({ resource: 'computer/smooth', board: detailBoard, merge: () => framePack,
    statusData: d => ({ level: stutterLevel(d) }),
    statusNotes: false,
    extraLinks: '<a class="more more--link" href="#how-measured">怎么量的 <span class="more__chev">↓</span></a>',
    render(d, { publicationRevoked }) {
      data = d;
      countInfo = classifyCounts(d?.summary);
      loadSessions(publicationRevoked ? null : d?.game_status?.history ?? history());
      // 访客的日档单独撤下，不撤掉已选中的独立七天图。
      if (!d && week && !(publicationRevoked && window.Live.viewerKind() === 'public')) { week.watch.stop(); week = null; }
      dayPack = LiveDetail.merge(d, ['fps', 'frametime', 'jitter']);
      dayPack.bucket_seconds = FRAME_MINUTE_SECONDS;
      dayPack.exact_buckets = true;
      dayPack.confirmed_off_spans = d?.confirmed_off_spans;
      dayPack.sleep_spans = d?.sleep_spans;
      const bounds = [d?.fps, d?.frametime, d?.jitter].find(p => p?.series?.some(measured));
      if (bounds) { dayPack.from = bounds.from; dayPack.to = bounds.to; }
      const sparse = sparseFrameMinutes(data?.fps?.sources || []);
      dayPack.series = dayPack.series.filter(s => frameIds.has(s.id) && measured(s))
        .map(s => ({ ...plotFrameSeries(s, sparse), from: dayPack.from, to: dayPack.to }));
      framePack = week?.pack ?? dayPack;
      if (d) board.data(framePack, false);
      const { game_min_ms: micro, severe_min_ms: severe } = method();
      const game = [finite(micro) && `游戏里一帧 ${micro} 毫秒以上算卡`, finite(severe) && `${severe} 毫秒以上算严重`].filter(Boolean).join('，');
      const thresholds = join(game, d?.stutters && '程序无响应按 Windows 记录计次，没测持续时间');
      document.getElementById('smooth-thresholds').textContent = thresholds ? join('近 24 小时', thresholds) : '';
      renderHero();
      board.set(groups());
      if (d && carry) {
        const seven = carry.week === true;
        carry = null;
        window.history.replaceState({ ...window.history.state, smoothChoice: null }, '');
        if (seven) host.querySelector('[data-range="7d"]').click();
      }
      // 首批读数会改变明细上方的高度，画完后再对齐链接落点。
      if (d && boardPending) requestAnimationFrame(() => {
        if (!boardPending || location.hash !== initialHash) return;
        boardPending = false;
        (finite(linkedAt) ? host.querySelector('[data-key="fps"]') : host)?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
    } });
  // 切版时先让主读口登记。七天可以先到，等新名单恢复选择时才把同一个订阅接到图上。
  if (carry?.week === true) preparedWeek = watchWeek();
  window.Live.watch('computer/hardware', null, { data(d, meta) {
    hardwareRead = meta;
    hardwareStatus = d?.game_status || null;
    renderHero();
    renderFpsContext(document.querySelector('[data-key="fps"] .grp__say'));
  } });
})();
