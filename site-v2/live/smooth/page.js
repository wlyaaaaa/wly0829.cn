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
    { key: 'fps', label: '帧率', unit: 'FPS', lines: [line('current', '帧率', '#009cb6'), { ...line('average', '平均帧率', '#00A650'), primary: true }, line('low', '最低 1%', '#ee941e')] },
    { key: 'frametime', label: '每分钟最慢单帧', unit: 'ms', lines: [line('frametime', '每分钟最慢单帧', '#258ff4')] },
    { key: 'jitter', label: '帧时抖动', unit: 'ms', lines: [line('jitter', '帧时抖动', '#8a37ef')] },
  ];
  const frameIds = new Set(chips.flatMap(chip => chip.lines.map(l => l.id)));
  const picture = '/live/img/head-smooth.webp', appPicture = '/live/img/head-apps.webp';
  const finite = Number.isFinite, measured = s => s?.points?.some(([, v]) => finite(v));
  const seconds = at => typeof at === 'number' ? at : Date.parse(at) / 1000;
  const iso = at => new Date(at * 1000).toISOString();
  const cutoff = at => {
    if (!finite(seconds(at))) return '';
    const stamp = iso(seconds(at));
    return `${U.date(stamp) === U.date(Date.now()) ? '' : `${U.date(stamp)} `}${U.time(stamp)}`;
  };
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  let hardwareRead, expireGame;
  const keepTerms = html => html.replace(/“在打游戏”|“在玩”|在不在玩|不在玩|卡没卡|在打游戏|打游戏|不知道|最慢一帧|没响应|微信|关机|\d+(?:\.\d+)?[ \t]*毫秒/g, '<span class="smooth-term">$&</span>');
  // 首屏几句只在逗号处换行：每个分句不拆开，逗号跟着前一句。
  const clauses = text => text.split('，').map((part, i, all) =>
    `<span class="smooth-clause">${keepTerms(U.nowrap(part))}${i < all.length - 1 ? '，' : ''}</span>`).join('');
  const missingProgram = '帧源未记录';
  const rateSeries = s => s.id === 'current' || s.id === 'average';
  const hours = total => total < 60 ? `${Math.floor(total)} 秒` :
    [total >= 3600 && `${Math.floor(total / 3600)} 小时`, `${Math.floor(total / 60) % 60} 分`].filter(Boolean).join(' ');
  const wallpaper = /^wallpaper(?:32|64)(?:\.exe)?$/i;
  const wallpaperSettings = /^wallpaperui(?:\.exe)?$/i;
  const desktopOverlay = /^(?:wallpaper(?:32|64|ui|service(?:32|64))|(?:web|edge)wallpaper64|quickclipboard|clickshow|pixpin|snipaste|dwm|explorer|applicationframehost|shellexperiencehost|startmenuexperiencehost|searchhost|textinputhost|lockapp|weixin|wechat(?:appex)?|qq|baidunetdisk(?:unite)?|skydive|chrome|msedge(?:webview2)?|firefox|brave|opera|vivaldi|steam(?:webhelper)?|discord|codex|antigravity|code|potplayermini(?:64)?|vlc|everything|listary|utools|rtss(?:hooksloader(?:32|64))?|nvidia\s*overlay)(?:\.exe)?$/i;
  const isDesktopOverlay = name => Boolean(name) && desktopOverlay.test(String(name).replace(/.*[/\\]/, '').trim());
  const IDLE_MIN_SECONDS_24H = 120;
  const IDLE_MIN_SECONDS_7D = 300;
  const IDLE_MIN_BUCKETS = 2;
  const TRANSIENT_SOURCE_MAX_SECONDS = 3;
  const SUSTAINED_3D_RUN_MIN_SECONDS = 30;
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
  let data = null, dayPack, framePack, week = null, hardwareStatus = null, syncFpsIdle = null, jumpHighlightTimer;

  const method = () => data?.stutters?.method || {};
  const classifiedWindow = () => data?.stutters?.classified_window;
  function stutterCutoff() {
    const at = classifiedWindow()?.to, end = cutoff(at);
    if (data?.stutters?.classified_read_error) return end ? `卡顿统计失败，保留上次 ${end} 的读数` : '卡顿统计失败';
    if (!end) return '';
    return seconds(window.Live.clock()) - seconds(at) >= CLOSE_AFTER ? `卡顿最后统计到 ${end}` : `卡顿统计截至 ${end}`;
  }
  function readingLine(key, available, prefix = '', empty = '') {
    const b = block(key), end = b?.window?.to || b?.to || b?.at;
    const flag = b?.read_error || ['stale', 'unavailable'].includes(b?.state) || b?.q === 'stale';
    const last = cutoff(b?.recorded_at || b?.source_at || (available ? end : null));
    if (last && (flag || !available || seconds(window.Live.clock()) - seconds(end) >= CLOSE_AFTER)) return `这块最后记录于 ${last}`;
    return available ? join(prefix, cutoff(end) && `截至 ${cutoff(end)}`) : empty;
  }

  function gameStatus() {
    if (U.offline?.()) return {};
    const smooth = data?.game_status, packets = [hardwareStatus, smooth].filter(Boolean);
    const history = packets.map(p => p.history).filter(Boolean)
      .sort((a, b) => (seconds(b.at) || 0) - (seconds(a.at) || 0))[0];
    // 按实际采样而非请求完成时间选整份。新一次切换前台还在核对时，不能退回另一份的旧游戏。
    const source = p => Math.max(seconds(p.foreground?.at) || 0, seconds(p.frame?.at) || 0);
    const latest = packets.sort((a, b) => source(b) - source(a)
      || (seconds(b.at) || 0) - (seconds(a.at) || 0) || (seconds(b.frame?.at) || 0) - (seconds(a.frame?.at) || 0))[0] || {};
    const pack = packets.find(p => !source(p) && ['pending', 'non_game', 'unavailable', 'stale'].includes(p.fps_state)
      && seconds(p.at) > seconds(latest.at)) || latest;
    const now = seconds(window.Live.clock());
    const fresh = row => row && now >= seconds(row.at) && now - seconds(row.at) < GAME_FRESH_FOR;
    const foreground = fresh(pack.foreground) ? pack.foreground : null, frame = fresh(pack.frame) ? pack.frame : null;
    const stale = pack.foreground && !foreground || pack.fps_state === 'ok' && !frame;
    return { ...pack, history, foreground, frame, ...(stale && { fps_state: 'stale',
      fps_gap: '前台或帧率记录已超过 15 秒，等下一次采样' }) };
  }
  const history = () => gameStatus().history;
  const playedTitle = h => h?.game_name ? `《${U.sp(h.game_name)}》` : '';
  function gameHistory(h) {
    if (h?.played !== true) return '';
    const title = playedTitle(h) || (h.games?.length > 1 ? `${h.games.length} 款游戏` : '游戏');
    return `近 24 小时玩过${title}` +
      (h.seconds > 0 ? `，${h.complete ? '共' : '已记录'} ${hours(h.seconds)}` : '');
  }
  const foregroundGap = () => `当时开着哪个程序、${U.you(window.Live.viewerKind())}在不在用，都没记到`;
  const gapWords = text => text.replaceAll(/前台程序和用机记录都没采到|当时开着哪个程序、(?:你|本人)在不在用，都没记到/g, foregroundGap);
  function uncoveredGapInfo() {
    const summary = data?.summary;
    const spans = summary?.game_uncovered_spans, uncovered = summary?.game_uncovered_seconds;
    if (summary?.game_recording_basis !== 'foreground_or_usage' || !Array.isArray(spans) || !spans.length || !finite(uncovered)) return null;
    const longest = spans.reduce((best, span) => span[1] - span[0] > best[1] - best[0] ? span : best);
    const gap = longest[1] - longest[0], duration = value => hours(value).replace(/ 分$/, ' 分钟');
    const start = iso(longest[0]), end = iso(longest[1]);
    const clockRange = gap >= 600 ? `${cutoff(start)}–${U.date(start) === U.date(end) ? U.time(end) : cutoff(end)}` : '';
    const range = clockRange ? `${clockRange}，` : '';
    const single = spans.length === 1, length = duration(gap);
    const count = single ? '一段' : ` ${spans.length} 段`;
    const detail = single ? `${range}${length}`
      : `合计 ${duration(uncovered)}，${range ? '最长一段' : '最长'} ${range}${length}`;
    const shortDetail = single ? (clockRange ? `${clockRange}（${length}）` : length)
      : `${spans.length} 段（合计 ${duration(uncovered)}，${range ? '最长一段' : '最长'} ${range}${length}）`;
    const reason = gapWords(summary.game_uncovered_reason || '没采到');
    return { count, detail, shortDetail, reason };
  }
  const unknownDurationLabel = unknown => unknown < 60 ? '不到 1 分钟' : `${Math.floor(unknown / 60)} 分钟`;
  function gameHistoryGap(h, playing) {
    const unknown = data?.summary?.game_unrecognized_seconds;
    const hasUnknown = h?.played == null && finite(unknown) && unknown > 0;
    const lead = h?.played == null && finite(unknown)
      ? (playing
          ? (hasUnknown ? `近 24 小时有${unknownDurationLabel(unknown)}认不出是不是游戏` : '')
          : hasUnknown
            ? `近 24 小时有记录的时间里没打游戏（另有${unknownDurationLabel(unknown)}认不出）`
            : '近 24 小时有记录的时间里没打游戏')
      : '';
    const gapInfo = uncoveredGapInfo();
    if (!gapInfo) return lead;
    const prefix = !lead ? '近 24 小时有' : hasUnknown ? `${lead}，还有` : `${lead}，另有`;
    return `${prefix}${gapInfo.count}时间（${gapInfo.detail}）${gapInfo.reason}`;
  }
  function idleGapSubtitle() {
    if (week || !data) return '';
    const h = history(), unknown = data?.summary?.game_unrecognized_seconds;
    const hasUnknown = h?.played == null && finite(unknown) && unknown > 0;
    const gapInfo = uncoveredGapInfo();
    const parts = [];
    if (gapInfo) parts.push(`${gapInfo.shortDetail}${gapInfo.reason}`);
    if (hasUnknown) parts.push(`${unknownDurationLabel(unknown)}认不出是不是游戏`);
    return parts.length ? `另有 ${parts.join('；')}` : '';
  }
  const gapReasons = new Map(Object.entries({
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
    const why = reason === 'foreground_recording_missing'
      ? foregroundGap() : gapReasons.get(reason);
    return `${label}有 ${gaps.length} 段计数不全（${gaps.length > 1 ? '最长一段 ' : ''}${when}${why ? '，' + why : ''}）`;
  }
  // 按分类窗算一次。硬件每次报来前台程序时，不再遍历两路历史缺段。
  let countInfo;
  function classifyCounts(summary) {
    const values = eventCounts(summary), readings = {}, gaps = [];
    const span = classifiedWindow(), sampledAt = seconds(summary?.program_sampled_at);
    const notes = Array.isArray(summary?.count_notes) ? summary.count_notes.join('').trim() : null;
    let full = true;
    for (const { id, label } of eventKinds) {
      const missing = summary?.[`${id}_event_gaps`] ?? summary?.[`${id}_gaps`], value = values[id];
      const complete = summary?.[`${id}_complete`] === true && (missing === undefined || Array.isArray(missing) && !missing.length);
      const sampled = id === 'hang' && Array.isArray(missing) && seconds(span?.from) <= sampledAt && sampledAt <= seconds(span?.to);
      full &&= complete && finite(value);
      if (finite(value) && (value > 0 || complete || sampled)) readings[id] = `${complete ? ' ' : '已记录 '}${value} 次`;
      // 新版说明只解释游戏画面。程序无响应另按本项的完整标记和缺段判断。
      if (id === 'game' && notes) continue;
      const hasGaps = Array.isArray(missing) && missing.length > 0;
      if (notes === null && hasGaps) gaps.push(gapReading(label, missing));
      else if (hasGaps || summary?.[`${id}_complete`] === false) gaps.push(label + '计数不全');
    }
    const total = full && finite(summary.classified_total) ? summary.classified_total : null;
    const missingFrames = summary?.coverage?.without_frame_seconds;
    if (missingFrames > 0) gaps.push(`电脑显示在用的时间里，有 ${hours(missingFrames)}没采到可统计的前台帧`);
    if (readings.game || missingFrames > 0) gaps.push('游戏画面卡只统计有前台帧的时段');
    if (notes) gaps.push(gapWords(notes));
    return { values, readings, gaps, total };
  }
  function renderHero() {
    clearTimeout(expireGame);
    if (!data) return;
    const status = gameStatus(), fg = status.foreground, h = status.history;
    const expires = Math.min(...[fg, status.frame].filter(Boolean).map(row => seconds(row.at) + GAME_FRESH_FOR));
    if (finite(expires)) expireGame = setTimeout(refreshGame, Math.max(1, Math.ceil((expires - seconds(window.Live.clock())) * 1000)));
    const { values: counts, readings, gaps, total } = countInfo;
    const playing = fg?.classification === 'game' && fg.active === true;
    const unknown = fg?.classification === 'unknown', name = U.sp(playedTitle(fg) || program(fg?.process_name));
    const stopped = readings.hang && '程序无响应' + readings.hang;
    const played = gameHistory(h), noGame = h?.played === false;
    const game = readings.game && !(counts.game === 0 && noGame) && '游戏画面卡' + readings.game;
    const currentFPS = playing && status.frame && status.fps_state === 'ok' && finite(status.game_fps);
    const gap = status.fps_gap || (!fg ? '还没有这次的前台程序记录' :
      !status.fps_state && status.frame ? '这份旧记录没有同一段的实际帧数' : '没有连续的游戏帧数，算不出帧率');
    const why = status.fps_state === 'pending' ? gap : U.waitMissing(hardwareRead?.nextAt, gap);
    const scope = U.offline?.() || !data.game_status && !hardwareStatus ? '' :
      status.fps_state === 'non_game' ? (noGame ? '近 24 小时没打游戏' : '现在没在打游戏') :
      status.fps_state === 'pending' && !playing ? why :
      !fg ? why : playing ? join(`正在玩${name || '游戏'}`, currentFPS
        ? `帧率 ${C.value(status.game_fps, 'FPS')}（${clockAt(seconds(status.frame.at))}）` : why)
      : unknown ? `${name ? `现在前台是 ${name}，` : ''}认不出是不是游戏` : played ? '现在没在打游戏' : noGame ? '近 24 小时没打游戏' : '';
    const only = total > 0 && !(game && stopped) && (stopped && counts.hang === total ? '程序无响应'
      : game && counts.game === total ? '游戏画面卡' : '');
    const breakdown = only ? `记到的都是${only}` : [game, stopped].filter(Boolean).join('，');
    // 标题后半句已说“认不出是不是游戏”“近 24 小时没打游戏”的，这里不再说一遍。
    const unknownSaid = scope.includes('认不出是不是游戏'), noGameSaid = scope === '近 24 小时没打游戏';
    const notMeasured = !playing && unknown ? (unknownSaid ? '这会儿不量游戏画面卡' : '认不出是游戏的程序，不量游戏画面卡')
      : !playing && noGame ? (noGameSaid ? '不量游戏画面卡' : `${fg ? '没打游戏' : '近 24 小时没打游戏'}，不量游戏画面卡`) : '';
    const detail = [played, breakdown, notMeasured, ...gaps].filter(Boolean).join('，');
    const end = stutterCutoff(), games = cutoff(h?.at);
    const footer = join(end, games && games !== cutoff(classifiedWindow()?.to) && `游戏记录截至 ${games}`,
      `每 ${PAGE_REFRESH_MINUTES} 分钟读取历史`, currentFPS && (window.Live.viewerKind() === 'owner' ? '帧率每 5 秒刷新' : '帧率按公开更新节奏同步'));
    const head = total === null ? '卡顿和游戏帧率' : `近 24 小时记到 ${total} 次卡顿`;
    const lamp = part('head').querySelector('.lamp')?.outerHTML || '';
    const historyGap = !U.offline?.() && gameHistoryGap(h, playing);
    const heading = keepTerms(U.head(join(head, scope, historyGap), { lamp: false }));
    U.html(part('head'), `${lamp}<span class="smooth-headline" style="display:flex;flex-wrap:wrap">${heading}</span><span class="head__cutoff">${U.esc(footer)}</span>`, false);
    part('count').hidden = !detail;
    U.html(part('count'), detail && `<span>${clauses(detail)}</span>`);
    part('note').hidden = true;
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
    el.innerHTML = keepTerms('<div class="stutter-layout"><div data-x="moments"></div><div data-x="graphs"><div data-x="band"><p class="grp-split__k">卡顿发生在哪一段</p><div data-x="timeline"></div><ul class="smooth-legend"></ul></div><div data-x="daily"></div></div><footer class="stat-gap">同一进程连续无响应算一次 · 画面卡只算游戏在前台且有帧记录的时段</footer></div>');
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
    const moments = V.moments(listHost, { show: batch, empty: '近 24 小时有记录的时段没记到卡顿',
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
    const daily = V.bars(dailyHost, { title: '近 7 天每天的卡顿记录', unit: '次', stack: true, gapHeight: 7, series: eventKinds });
    const dailyKey = document.createElement('ul');
    dailyKey.className = 'smooth-legend';
    dailyKey.innerHTML = eventKinds.map(k => `<li style="--swatch:${k.color}">${k.label}</li>`).join('') +
      '<li class="smooth-hatch">底部斜纹表示有分项没记录</li>';
    dailyHost.after(dailyKey);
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
      dailyKey.hidden = dailyHost.hidden = !hasDays;
      if (hasDays) {
        const values = {}, quality = {}, notes = {};
        for (const { id } of eventKinds) {
          values[id] = days.map(d => eventCounts(d)[id]);
          quality[id] = days.map(d => d[`${id}_complete`] === false ? 'partial' : '');
          notes[id] = values[id].map((v, i) => v === 0 && quality[id][i] === 'partial' ? '（仅部分时段）' : '');
        }
        const bjYear = new Date((Date.parse(window.Live?.clock?.() || '') || Date.now()) + 8 * 3600000).toISOString().slice(0, 4);
        const crossYear = days.some(d => typeof d.day === 'string' && d.day.slice(0, 4) !== bjYear);
        daily.set({ labels: days.map((d, i) => ({
          text: d.day.slice(5),
          sub: crossYear && (i === 0 || d.day.slice(0, 4) !== days[i - 1].day.slice(0, 4)) ? d.day.slice(0, 4) : '',
          title: d.day,
        })), values, quality, notes });
      }
      mark();
    } };
  }

  function awayStateLabel(state) {
    if (!state) return '';
    const id = String(state.id ?? '').trim();
    const label = String(state.display_label ?? state.label ?? '').trim();
    if (id === 'away' || id === 'idle' || id === '键鼠静止' || label === '键鼠静止') return '键鼠静止';
    if (id === 'sleep' || id === '睡眠' || label === '睡眠' || label === '绝对睡眠') return '睡眠';
    if (label === '屏幕关闭或锁定') return '屏幕关闭或锁定';
    if (id === 'screen-off' || id === '屏幕关闭' || /^屏幕关闭/.test(label)) return '屏幕关闭';
    if (id === '屏幕锁定' || label === '屏幕锁定') return '屏幕锁定';
    return '';
  }
  function subtractIntervals(intervals, blocks) {
    if (!intervals.length || !blocks?.length) return intervals;
    let out = intervals;
    for (const span of blocks) {
      const ga = seconds(span?.[0]), gb = seconds(span?.[1]);
      if (!(gb > ga)) continue;
      const next = [];
      for (const [a, b, tag] of out) {
        if (b <= ga || a >= gb) { next.push([a, b, tag]); continue; }
        if (a < ga) next.push([a, ga, tag]);
        if (gb < b) next.push([gb, b, tag]);
      }
      out = next;
    }
    return out;
  }
  function alignForeground(pack, frame, usage, unrecordedSpans) {
    const day = pack?.rows?.day;
    const fromIso = frame?.from ?? day?.from, toIso = frame?.to ?? day?.to;
    const from = seconds(fromIso), to = seconds(toIso);
    if (!day?.spans?.length || !(to > from)) return pack;
    const dayEnd = seconds(day.to);
    const baseSpans = dayEnd < to ? [...day.spans.filter(([t]) => t < dayEnd), [dayEnd, null]] : day.spans;
    const fgIntervals = [];
    if (baseSpans[0][0] > from) fgIntervals.push([from, Math.min(to, baseSpans[0][0]), null]);
    for (let i = 0; i < baseSpans.length; i++) {
      const a = Math.max(from, baseSpans[i][0]);
      const b = Math.min(to, baseSpans[i + 1]?.[0] ?? to);
      if (b > a) fgIntervals.push([a, b, baseSpans[i][1]]);
    }
    const usageDay = usage?.rows?.day;
    let awayIntervals = [];
    if (usageDay?.spans?.length) {
      const uFrom = finite(seconds(usageDay.from)) ? seconds(usageDay.from) : from;
      const uTo = finite(seconds(usageDay.to)) ? seconds(usageDay.to) : to;
      for (let i = 0; i < usageDay.spans.length; i++) {
        const [t, idx] = usageDay.spans[i];
        if (idx == null) continue;
        const name = awayStateLabel(usage.states?.[idx]);
        if (!name) continue;
        const a = Math.max(from, uFrom, t);
        const b = Math.min(to, uTo, usageDay.spans[i + 1]?.[0] ?? uTo);
        if (b > a) awayIntervals.push([a, b, name]);
      }
      awayIntervals = subtractIntervals(awayIntervals, unrecordedSpans).sort((x, y) => x[0] - y[0]);
    }
    if (!awayIntervals.length) {
      return { ...pack, rows: { day: { ...day, label: '前台程序', from: fromIso, to: toIso, spans: baseSpans } } };
    }
    const states = [...(pack.states || [])];
    const awayIndex = new Map();
    const indexForAway = name => {
      if (!awayIndex.has(name)) {
        awayIndex.set(name, states.length);
        states.push({ id: `__away:${name}`, label: `${name}，不计前台`, hue: 'stone', away: true });
      }
      return awayIndex.get(name);
    };
    const merged = [];
    const pushSpan = (a, b, s) => {
      if (!(b > a)) return;
      const prev = merged.at(-1);
      if (prev && prev[2] === s && prev[1] === a) prev[1] = b;
      else merged.push([a, b, s]);
    };
    for (const [a, b, state] of fgIntervals) {
      if (state != null) { pushSpan(a, b, state); continue; }
      let cur = a;
      for (const [wa, wb, name] of awayIntervals) {
        if (wb <= cur) continue;
        if (wa >= b) break;
        if (wa > cur) pushSpan(cur, wa, null);
        const end = Math.min(b, wb);
        pushSpan(Math.max(cur, wa), end, indexForAway(name));
        cur = end;
      }
      if (cur < b) pushSpan(cur, b, null);
    }
    const spans = merged.map(([a, , s]) => [a, s]);
    return { ...pack, states, rows: { day: { ...day, label: '前台程序', from: fromIso, to: toIso, spans } } };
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
      const visible = labels.filter(s => !s.wallpaper && (s.game || (s.end - s.start) * width / span > 20));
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
    let resizeFrame = 0;
    new ResizeObserver(() => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; draw(); });
    }).observe(plot);
    const svg = plot.querySelector('.chart__svg');
    function alignFrameGradient() {
      const bounds = svg.querySelector('clipPath rect');
      if (!bounds) return;
      const top = Number(bounds.getAttribute('y'));
      const bottom = top + Number(bounds.getAttribute('height'));
      for (const area of svg.querySelectorAll('.chart__area:not([data-joined])')) {
        const match = /^url\(#(.+)\)$/.exec(area.getAttribute('fill') || '');
        const gradient = match && svg.querySelector(`linearGradient[id="${CSS.escape(match[1])}"]`);
        if (gradient) {
          gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
          gradient.setAttribute('y1', top);
          gradient.setAttribute('y2', bottom);
        }
        area.setAttribute('data-joined', '');
      }
    }
    alignFrameGradient();
    new MutationObserver(alignFrameGradient).observe(svg, { childList: true });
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
        const isWallpaper = Boolean(wallpaperName(s.process_name) || /^(?:动态壁纸|壁纸设置窗口)(?:（Wallpaper Engine）)?$/.test(process));
        const baseName = String(s.process_name || '').replace(/.*[/\\]/, '').trim();
        const isRailOverlay = /^(?:quickclipboard|clickshow|pixpin|snipaste|dwm|weixin|wechat(?:appex)?|baidunetdisk(?:unite)?|skydive|rtss(?:hooksloader(?:32|64))?)(?:\.exe)?$/i.test(baseName);
        if (!gameName && !isWallpaper && (isRailOverlay || end - start <= 3)) return [];
        return [{ start, end, name, game: Boolean(gameName), wallpaper: isWallpaper, fps: s.fps }];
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
        const paint = state == null ? '' : colors[state];
        const kind = paint === 'away' ? 'away' : paint ? 'app' : 'unknown';
        const fill = kind === 'app' ? (b - a < 2 * pixel ? '#e6e3dd' : paint) : '';
        const prev = pieces.at(-1);
        if (prev?.kind === kind && prev.fill === fill && prev.b === a) prev.b = b;
        else pieces.push({ a, b, kind, fill });
      }
      U.html(layer, pieces.map(({ a, b, kind, fill }) => {
        const width = (b - a) / range * 100;
        const attr = kind === 'away' ? ' data-away' : kind === 'unknown' ? ' data-unknown' : '';
        return `<i${attr} style="left:${(a - from) / range * 100}%;width:${width}%;${fill ? `--fill:${fill}` : ''}"></i>`;
      }).join(''), false);
    }
    let resizeFrame = 0;
    new ResizeObserver(() => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; draw(); });
    }).observe(plot);
    return (row, paints) => { day = row; colors = paints; draw(); };
  }
  // 整段省略的空格和显式 null 一样断线；只需标出缺段的起点。
  function frametimePoints(points, step) {
    const result = [];
    for (const point of points) {
      const last = result.at(-1);
      if (step > 0 && finite(last?.[1]) && point[0] - last[0] > step) result.push([last[0] + step, null]);
      result.push(point);
    }
    return result;
  }
  function weekFrames(raw) {
    const d = V.blockData(raw, U.offline?.()), missing = [];
    const windowBlock = d?.fps || d?.frametime || d?.jitter;
    const winFrom = windowBlock?.window?.from || windowBlock?.from || d?.window?.from;
    const winTo = windowBlock?.window?.to || windowBlock?.to || d?.window?.to;
    const series = chips.flatMap(({ key, label }) => {
      const block = d?.[key], { from, to } = block?.window || block || {};
      const start = seconds(from);
      if (seconds(to) - start !== 7 * 86400 || !block.series?.length) {
        missing.push(label);
        return [];
      }
      return (block.series || []).filter(s => frameIds.has(s.id) && measured(s)).map(s => {
        // 只裁第一格在图上的位置，指读保留原起点。
        const step = s.bucket_seconds || block.bucket_seconds || block.window?.bucket_seconds || (s.points[1] && s.points[1][0] - s.points[0][0]);
        const points = s.id === 'frametime' ? frametimePoints(s.points, step) : s.points.slice();
        if (points[0][0] < start) points[0] = [start, points[0][1]];
        return { ...s, from, to, points, read_points: { points: s.points }, state: block.state, chart_window: { from, to, bucket_seconds: step } };
      });
    });
    const gap = raw && missing.length ? `这份读数缺少近 7 天的${missing.join('、')}` : '';
    return { from: series[0]?.from || winFrom, to: series[0]?.to || winTo, series, framePlot: true, exact_buckets: true, gap,
      bucket_seconds: d?.fps?.bucket_seconds || series[0]?.chart_window?.bucket_seconds || 300,
      sources: d?.fps?.sources, sources_window: d?.fps?.sources_window,
      fps_block: d?.blocks?.fps || d?.fps,
      frame_idle_spans: d?.jitter?.idle_spans, frame_unmeasured_spans: d?.jitter?.unmeasured_spans,
      pre_login_spans: d?.pre_login_spans, confirmed_off_spans: d?.confirmed_off_spans, sleep_spans: d?.sleep_spans };
  }
  function mergeIntervals(intervals, maxGap = 0) {
    const valid = intervals.filter(([a, b]) => finite(a) && finite(b) && b > a).sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const [a, b] of valid) {
      const prev = out.at(-1);
      if (prev && a <= prev[1] + maxGap) prev[1] = Math.max(prev[1], b);
      else out.push([a, b]);
    }
    return out;
  }
  function intervalSeconds(intervals) {
    return intervals.reduce((sum, [a, b]) => sum + (b - a), 0);
  }
  function isTransientNonGameSource(s) {
    if (!s || s.game_name) return false;
    if (isDesktopOverlay(s.process_name)) return true;
    const dur = seconds(s.end) - seconds(s.start);
    return finite(dur) && dur <= TRANSIENT_SOURCE_MAX_SECONDS;
  }
  function filterOverlaySeries(series, sources, sourcesWindow, step, gameIntervals) {
    if (!Array.isArray(sources) || !sources.length) return series;
    const srcFrom = seconds(sourcesWindow?.from), srcTo = seconds(sourcesWindow?.to);
    if (!(finite(srcFrom) && finite(srcTo) && srcTo > srcFrom)) return series;
    const parsedSources = sources.map(s => ({
      start: seconds(s.start), end: seconds(s.end),
      game: Boolean(s.game_name),
      noise: isTransientNonGameSource(s),
    })).filter(s => finite(s.start) && finite(s.end) && s.end > s.start);
    const hasGameOverlap = (t, tEnd) => gameIntervals.some(([a, b]) => a < tEnd && b > t);
    const bucketIsNoiseOnly = t => {
      const tEnd = t + step;
      if (tEnd <= srcFrom || t >= srcTo) return false;
      if (hasGameOverlap(t, tEnd)) return false;
      const hits = parsedSources.filter(s => s.start < tEnd && s.end > t);
      if (!hits.length) return false;
      return hits.every(s => !s.game && s.noise);
    };
    return series.map(s => {
      let changed = false;
      const points = s.points.map(p => {
        if (!finite(p[1]) || !bucketIsNoiseOnly(p[0])) return p;
        changed = true;
        return [p[0], null];
      });
      return changed ? { ...s, points } : s;
    });
  }
  function latestGameSession() {
    if (!sessions.length) return null;
    const latest = history()?.latest_session;
    const matched = latest && !latest.withdrawn && sessions.find(g => sessionKey(g) === sessionKey(latest));
    if (matched) return matched;
    return sessions.reduce((best, g) => (!best || seconds(g.end) > seconds(best.end)) ? g : best, null);
  }
  function applyWeekOverlayFilter(pack) {
    if (!pack?.series?.length || !pack.sources?.length) return pack;
    const winFrom = seconds(pack.from), winTo = seconds(pack.to);
    if (!(finite(winFrom) && finite(winTo) && winTo > winFrom)) return pack;
    const gameSpans = mergeIntervals([
      ...sessions.flatMap(g => activeSpans(g)),
      ...pack.sources.filter(s => s?.game_name).map(s => [seconds(s.start), seconds(s.end)]),
    ].map(([a, b]) => [Math.max(winFrom, a), Math.min(winTo, b)]));
    const step = pack.bucket_seconds || pack.series[0]?.chart_window?.bucket_seconds || 300;
    const filtered = filterOverlaySeries(pack.series, pack.sources, pack.sources_window, step, gameSpans).filter(measured);
    return { ...pack, series: filtered };
  }
  function analyzeWindowFrames(isWeek) {
    const pack = isWeek ? week?.pack : dayPack;
    const fpsBlock = isWeek ? pack?.fps_block : block('fps');
    const unavailable = !data || U.offline?.() || (isWeek && !week?.loaded) ||
      fpsBlock?.read_error || fpsBlock?.error || fpsBlock?.state === 'unavailable';
    if (unavailable) return { idle: false, unavailable: true };

    const winFrom = seconds(pack?.from ?? (!isWeek ? (data?.fps?.from ?? data?.window?.from) : null));
    const winTo = seconds(pack?.to ?? (!isWeek ? (data?.fps?.to ?? data?.window?.to) : null));
    if (!(finite(winFrom) && finite(winTo) && winTo > winFrom)) {
      return { idle: false, unavailable: true };
    }

    const status = gameStatus(), fg = status.foreground, h = status.history;
    const playingNow = fg?.classification === 'game' && fg.active === true;
    const playingName = playingNow ? (playedTitle(fg) || (fg?.process_name ? `《${U.sp(program(fg.process_name))}》` : '')) : '';

    const gameSpans = [], windowSessions = [], windowGameNames = [];
    const addName = name => { if (name && !windowGameNames.includes(name)) windowGameNames.push(name); };

    for (const g of sessions) {
      let overlapped = false;
      for (const [rawA, rawB] of activeSpans(g)) {
        if (finite(rawA) && finite(rawB)) {
          const a = Math.max(winFrom, rawA), b = Math.min(winTo, rawB);
          if (b > a) { gameSpans.push([a, b]); overlapped = true; }
        } else if (finite(rawB) && rawB > winFrom && rawB <= winTo) {
          overlapped = true;
        }
      }
      if (overlapped) {
        windowSessions.push(g);
        addName(g.game_name);
      }
    }

    const sources = (isWeek ? pack?.sources : data?.fps?.sources) || [];
    const srcWin = isWeek ? pack?.sources_window : data?.fps?.sources_window;
    const srcFrom = seconds(srcWin?.from), srcTo = seconds(srcWin?.to);
    const hasSrcWindow = finite(srcFrom) && finite(srcTo) && srcTo > srcFrom;

    for (const s of sources) {
      if (!s?.game_name) continue;
      const a = Math.max(winFrom, seconds(s.start)), b = Math.min(winTo, seconds(s.end));
      if (finite(a) && finite(b) && b > a) {
        gameSpans.push([a, b]);
        addName(s.game_name);
      }
    }

    const mergedGameSpans = mergeIntervals(gameSpans);
    let gameSeconds = intervalSeconds(mergedGameSpans);
    if (!isWeek && h?.played === true) {
      if (finite(h.seconds) && h.seconds > gameSeconds) gameSeconds = h.seconds;
      addName(h.game_name);
      for (const g of h.games || []) addName(typeof g === 'string' ? g : g?.game_name || g?.name);
    }
    if (playingNow) addName(fg.game_name);

    const playedInWindow = playingNow || (!isWeek && h?.played === true) || windowSessions.length > 0 || gameSeconds > 0;
    const latestInWindow = windowSessions.reduce((best, g) => (!best || seconds(g.end) > seconds(best.end)) ? g : best, null);

    const nonDesktopByProc = new Map();
    for (const s of sources) {
      if (!s || s.game_name || isDesktopOverlay(s.process_name)) continue;
      const a = Math.max(winFrom, seconds(s.start)), b = Math.min(winTo, seconds(s.end));
      if (!(finite(a) && finite(b) && b > a)) continue;
      const key = String(s.process_name || '__unknown__').toLowerCase();
      if (!nonDesktopByProc.has(key)) nonDesktopByProc.set(key, []);
      nonDesktopByProc.get(key).push([a, b]);
    }
    const sustained3DSpans = [];
    for (const spans of nonDesktopByProc.values()) {
      for (const [a, b] of mergeIntervals(spans, 15)) {
        if (b - a >= SUSTAINED_3D_RUN_MIN_SECONDS) sustained3DSpans.push([a, b]);
      }
    }
    let sustained3DSeconds = intervalSeconds(mergeIntervals(sustained3DSpans));

    const step = pack?.bucket_seconds || pack?.series?.[0]?.chart_window?.bucket_seconds || (isWeek ? 300 : FRAME_MINUTE_SECONDS);
    const byTime = new Map();
    for (const s of pack?.series || []) {
      for (const [t, v] of s.points || []) {
        if (!finite(t) || !finite(v) || t < winFrom - step || t > winTo) continue;
        let row = byTime.get(t);
        if (!row) byTime.set(t, row = {});
        row[s.id] = v;
      }
    }
    const hasAvgSeries = (pack?.series || []).some(s => s.id === 'average');
    const steadyOutside = [];
    for (const [t, row] of [...byTime.entries()].sort((a, b) => a[0] - b[0])) {
      if (hasSrcWindow && t + step > srcFrom && t < srcTo) continue;
      const avg = row.average, cur = row.current, low = row.low;
      const steady = (hasAvgSeries ? (finite(avg) && avg >= 15) : (finite(cur) && cur >= 15)) &&
        (!finite(cur) || cur >= 10) && (!finite(low) || low >= 8);
      if (steady) steadyOutside.push(t);
    }
    const minSteadyRun = isWeek ? 2 : 3;
    const steadyRunTimestamps = new Set();
    let run = [];
    const flushRun = () => {
      if (run.length >= minSteadyRun) {
        sustained3DSeconds += run.length * step;
        for (const t of run) steadyRunTimestamps.add(t);
      }
      run = [];
    };
    for (const t of steadyOutside) {
      if (run.length && t - run.at(-1) <= step) run.push(t);
      else { flushRun(); run = [t]; }
    }
    flushRun();

    let validBuckets = 0;
    for (const [t, row] of byTime.entries()) {
      const hasRatePoint = finite(row.current) || finite(row.average) || finite(row.low) || finite(row.frametime) || finite(row.jitter);
      if (!hasRatePoint) continue;
      const inGame = mergedGameSpans.some(([a, b]) => a < t + step && b > t);
      const in3DSource = sustained3DSpans.some(([a, b]) => a < t + step && b > t);
      const in3DRun = steadyRunTimestamps.has(t);
      if (inGame || in3DSource || in3DRun) validBuckets++;
    }
    if (!validBuckets && !isWeek && h?.played === true && !hasSrcWindow) {
      validBuckets = byTime.size;
    }

    const minSeconds = isWeek ? IDLE_MIN_SECONDS_7D : IDLE_MIN_SECONDS_24H;
    const hasEnoughDuration = gameSeconds >= minSeconds || sustained3DSeconds >= minSeconds;
    const hasMeasured = (pack?.series || []).some(measured);
    const shouldExpand = hasMeasured && hasEnoughDuration && validBuckets >= IDLE_MIN_BUCKETS;

    if (shouldExpand) {
      return { idle: false, unavailable: false, playedInWindow, gameSeconds, sustained3DSeconds, validBuckets };
    }

    const periodLabel = isWeek ? '近 7 天' : '近 24 小时';
    const chartLabel = isWeek ? '近 7 天帧率图' : '全天帧率图';
    const minMinutes = Math.round(minSeconds / 60);
    const gameLabel = windowGameNames.length > 1
      ? `《${U.sp(windowGameNames[0])}》等 ${windowGameNames.length} 款游戏`
      : windowGameNames.length === 1 ? `《${U.sp(windowGameNames[0])}》` : '游戏';
    const durNote = gameSeconds > 0 ? `（共 ${durationText(gameSeconds)}）` : '';

    let title, sub;
    if (playingNow) {
      const activeName = playingName || gameLabel;
      title = isWeek
        ? `正在玩${activeName}，近 7 天累计不足 ${minMinutes} 分钟暂不展开${chartLabel}`
        : `正在玩${activeName}，采样不足 ${minMinutes} 分钟暂不展开${chartLabel}`;
      sub = `已过滤动态壁纸和桌面小浮窗；累计满 ${minMinutes} 分钟有效采样后会自动展开实时帧率与单帧耗时曲线。`;
    } else if (playedInWindow) {
      if (gameSeconds < minSeconds) {
        title = `${periodLabel}仅短暂打开过${gameLabel}${durNote}，点数太少不展开${chartLabel}`;
        sub = isWeek
          ? `近 7 天曲线需至少 ${minMinutes} 分钟有效游戏采样才展开；下方场次记录仍如实保留这次打开记录。`
          : `整天曲线需至少 ${minMinutes} 分钟有效游戏采样才展开；上方「卡顿明细」和下方场次记录仍如实保留这次打开记录。`;
      } else {
        title = `${periodLabel}玩过${gameLabel}${durNote}，有效帧率点数太少不展开${chartLabel}`;
        sub = '已过滤动态壁纸和桌面小浮窗；可点右侧按钮直接看下方单场记录。';
      }
    } else {
      title = `${periodLabel}没打游戏，不画帧率曲线`;
      sub = '已过滤动态壁纸和桌面小浮窗；打开游戏后会自动展开实时帧率与单帧耗时曲线。';
    }

    const targetSession = latestInWindow || latestGameSession();
    const buttonLabel = targetSession
      ? `看最近一场游戏${playedTitle(targetSession) ? `：${playedTitle(targetSession)}` : ''}`
      : '';

    return {
      idle: true, unavailable: false, playedInWindow, playingNow,
      gameSeconds, sustained3DSeconds, validBuckets,
      title, sub, targetSession, buttonLabel,
    };
  }
  const fpsLines = pack => chips[0].lines.filter(l => pack.series.some(s => s.id === l.id));
  function frameOptions() {
    // 大图只剩一条线时不另列线名，小图按曲线顺序显示数值。
    const lines = fpsLines(framePack), absent = lines.length && lines[0].id !== 'current';
    const label = absent ? lines.map(l => l.id === 'average' ? '平均' : l.label).join('/') + '·帧率未测' : '帧率';
    const title = absent ? join('帧率未测', lines.length === 1 && lines[0].label) : '帧率';
    const peak = C.limits(framePack.series.filter(s => s.unit === 'FPS').map(s => s.points.map(p => p[1]).filter(finite)), { framePlot: true });
    return chips.filter(c => !data && !week || c.lines.some(l => framePack.series.some(s => s.id === l.id)))
      .map(c => c.key !== 'fps' ? c : { ...c, label, title,
        ...(!peak.upper && peak.max > 0 && { ceil: Math.ceil(peak.max / 20) * 20 }) });
  }
  let preparedWeek;
  function watchWeek() {
    const current = { pack: weekFrames(null), loaded: false, message: U.waitWord, failed: false };
    current.watch = window.Live.watch('computer/smooth', { range: '7d' }, {
      data(d) {
        current.loaded = Boolean(d);
        current.pack = weekFrames(d);
        current.message = d ? current.pack.gap || '这七天没有帧率记录' : U.waitWord;
        if (week === current) current.refresh();
      },
      phase(state) {
        const failed = state.readFailed || state.phase === 'none';
        if (!current.pack.series.length && !current.loaded) {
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
    el.innerHTML =
      '<p class="smooth-idle-gap" hidden></p>' +
      '<div class="smooth-idle-card" hidden>' +
        '<div class="smooth-idle-card__main">' +
          '<span class="smooth-idle-card__dot" aria-hidden="true"></span>' +
          '<div class="smooth-idle-card__text">' +
            '<p class="smooth-idle-card__title"></p>' +
            '<p class="smooth-idle-card__sub"></p>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="smooth-idle-card__btn" hidden></button>' +
      '</div>' +
      '<div class="frame-sync"><p class="grp-split__k">前台程序随时间变化</p><div></div></div>';
    const idleGap = el.querySelector('.smooth-idle-gap');
    const idleCard = el.querySelector('.smooth-idle-card');
    const idleTitle = idleCard.querySelector('.smooth-idle-card__title');
    const idleSub = idleCard.querySelector('.smooth-idle-card__sub');
    const idleBtn = idleCard.querySelector('.smooth-idle-card__btn');
    const wrap = el.querySelector('.frame-sync'), host = wrap.lastElementChild, card = el.closest('.grp');
    card.querySelector('.grp__name').insertAdjacentHTML('afterend',
      '<span class="frame-range" role="group" aria-label="整台电脑的时间范围"><button type="button" data-range="24h" aria-pressed="true">近 24 小时</button>' +
      '<button type="button" data-range="7d" aria-pressed="false" disabled title="需要先读到当天的帧率数据">近 7 天</button></span><span class="frame-step" hidden></span>');
    const picker = card.querySelector('.frame-range'), step = card.querySelector('.frame-step');
    const note = document.createElement('p'), dates = document.createElement('div');
    note.className = 'frame-note'; note.setAttribute('role', 'status'); wrap.before(note);
    dates.className = 'session-ticks'; card.querySelector('.grp__hero .chart__plot').append(dates);
    let group, idleTargetSession = null;
    idleBtn.addEventListener('click', () => {
      if (idleTargetSession) jumpToLatestSession(idleTargetSession);
    });
    function paintIdleCard() {
      const info = analyzeWindowFrames(Boolean(week));
      card.classList.toggle('fps-idle', Boolean(info.idle));
      idleCard.hidden = !info.idle;
      const gapText = info.idle ? idleGapSubtitle() : '';
      idleGap.hidden = !gapText;
      if (gapText) U.html(idleGap, keepTerms(U.nowrap(gapText)), false);
      if (info.idle) {
        U.html(idleTitle, keepTerms(U.nowrap(info.title)), false);
        U.html(idleSub, U.nowrap(info.sub), false);
        idleTargetSession = info.targetSession || null;
        idleBtn.hidden = !idleTargetSession;
        if (idleTargetSession) {
          U.html(idleBtn, `${U.esc(info.buttonLabel)} <span class="smooth-idle-card__arrow" aria-hidden="true">↓</span>`, false);
        }
      } else {
        idleTargetSession = null;
        idleBtn.hidden = true;
      }
      return info;
    }
    function refreshFrames() {
      framePack = week ? applyWeekOverlayFilter(week.pack) : dayPack;
      group.chips = frameOptions();
      board.data(framePack, false);
      board.open('fps', true); // 只重画这个已展开的组，游戏筛选和选择保留在原处。
    }
    syncFpsIdle = () => {
      const wasIdle = card.classList.contains('fps-idle');
      const info = paintIdleCard();
      if (wasIdle !== Boolean(info.idle) && group) refreshFrames();
    };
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
    wrap.insertAdjacentHTML('beforebegin', '<ul class="smooth-legend"><li class="smooth-rail">细灰底轨表示短缺段</li><li class="smooth-gap-block">淡灰块表示较长缺段</li></ul>');
    const fpsLegend = el.querySelector('.smooth-legend');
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
      picker.lastElementChild.title = data ? '' : '需要先读到当天的帧率数据';
      for (const button of picker.children) button.ariaPressed = String(button.dataset.range === (week ? '7d' : '24h'));
      const info = paintIdleCard();
      const measuredSeries = framePack.series?.filter(measured) || [];
      const empty24h = !week && !info.idle && Boolean(data) && !measuredSeries.length;
      step.hidden = !week;
      dates.hidden = !week || info.idle;
      note.hidden = info.idle || (!week && !empty24h);
      if (fpsLegend) fpsLegend.hidden = info.idle || !measuredSeries.length;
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
      const unrecordedSpans = [
        ...(data?.off_spans || []),
        ...(data?.confirmed_off_spans || []),
        ...(data?.pre_login_spans || []),
      ];
      const aligned = alignForeground({ ...pack, states }, framePack, data?.usage ?? framePack?.usage, unrecordedSpans);
      from = seconds(aligned.rows?.day?.from); to = seconds(aligned.rows?.day?.to);
      if (!wrap.hidden) tl.set(aligned);
      paintForeground(aligned.rows?.day, (aligned.states || []).map((st, i) => {
        if (st.away) return 'away';
        const name = U.sp(st.label);
        if (/未知|未分类|没记下|未记录/.test(name)) return '';
        return gameNames.some(game => name.endsWith(U.sp(game))) ? '#00A650' : palette[i % palette.length];
      }));
      card.classList.toggle('fps-empty', !info.idle && Boolean(data || week) && !measuredSeries.length);
      card.classList.toggle('fps-single', g.chips.length <= 1);
      const chip = card.querySelector('.vz-chip-cell[data-key="fps"] .vz-chip-cell__k');
      const fps = g.chips.find(c => c.key === 'fps');
      if (chip && fps) chip.title = chip.textContent = fps.label;
      if (empty24h) {
        const fpsBlock = block('fps');
        const fpsGap = U.fieldText(fpsBlock?.gap || fpsBlock?.reason);
        const noGame = history()?.played === false && !fpsBlock?.read_error && !fpsBlock?.error && fpsBlock?.state !== 'unavailable';
        U.html(note, U.esc(fpsGap || (noGame ? '近 24 小时未打游戏，无有效前台帧率样本' : '近 24 小时无有效前台帧率样本')), false);
      }
      el.hidden = !week && wrap.hidden && !measuredSeries.length && !empty24h && !info.idle;
      const chart = card.querySelector('.grp__hero');
      const active = measuredSeries.find(s => s.id === chart.querySelector('[data-line]')?.dataset.line) || measuredSeries[0];
      const mainPlot = chart.querySelector('.chart__plot');
      if (week) {
        const start = seconds(active?.from ?? framePack.from), end = seconds(active?.to ?? framePack.to);
        const stale = Boolean(week.loaded) && (week.failed || active?.state === 'stale' || framePack.fps_block?.state === 'stale' || (finite(end) && seconds(window.Live.clock()) - end >= CLOSE_AFTER));
        const interval = active?.chart_window?.bucket_seconds;
        if (info.idle) {
          step.textContent = join(
            stale ? (finite(end) && `最后记录于 ${cutoff(end)}`) : (finite(end) && `截至 ${cutoff(end)}`),
            week.failed && U.againWord
          );
          step.hidden = !step.textContent;
          U.html(dates, '', false);
        } else {
          step.textContent = join(interval && (interval === 3600 ? '每小时一格' : `每 ${interval / 60} 分钟一格`), stale && `最后记录于 ${cutoff(end)}`, week.failed && U.againWord);
          U.html(dates, active ? Array.from({ length: 8 }, (_, i) =>
            `<span style="left:${100 * i / 7}%">${C.date(iso(start + i * 86400))}</span>`).join('') : '', false);
          U.html(note, active ? join('细灰底轨表示短缺段，淡灰块表示较长缺段，指向图中可看说明', framePack.gap) : U.waitText(week.message, { block: true, nextAt: week.nextAt }), false);
        }
      } else if (mainPlot && !info.idle) { drawLabels ??= frameLabelRail(mainPlot); drawLabels(active); markSession(mainPlot); }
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
      `<span class="smooth-rank-icon${r.brand && window.LiveBrands?.slug(r.brand) ? ' smooth-rank-icon--brand' : r.icon ? '' : ' is-window'}" aria-hidden="true">${(r.brand && window.LiveBrands?.img(r.brand, { cls: 'smooth-brand-logo', size: 22 })) || U.lineIcon(r.icon)}</span>` });
    const modes = rank(modesHost), apps = rank(appsHost);
    const fields = [['fps', '平均帧率', 'FPS'], ['low', '低谷帧率', 'FPS'], ['stutter_pct', '卡顿帧占比', '%']];
    function appLabel(label) {
      const named = U.sp(label), icon = /^([\p{Extended_Pictographic}\p{Regional_Indicator}]\uFE0F?)\s+/u.exec(named);
      return { name: icon ? named.slice(icon[0].length) : named, icon: icon && !icon[1].startsWith('⚙') ? 'screen' : '' };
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
        const icon = wallpaper.test(r.process_name || '') ? 'picture' : shown.icon || icons.get(U.sp(name).toLowerCase());
        const brand = (window.LiveBrands?.slug(shown.name) && shown.name) || (r.process_name && window.LiveBrands?.slug(r.process_name) && r.process_name) || '';
        return { ...row(r, `source:${i}`, shown.name, 'stone', metrics(r, [...fields, ['stutter_events', '卡顿', '次']]), icon), brand };
      });
      if (sources.every(r => r.process_name)) {
        const unknown = (data?.fps?.sources || []).reduce((total, s) => {
          const duration = seconds(s.end) - seconds(s.start);
          return total + (!s.process_name && finite(duration) && duration > 0 ? duration : 0);
        }, 0);
        if (unknown > 0) ranked.push(row({ seconds: unknown }, 'source:unknown', missingProgram, 'stone', ''));
      }
      const fps = block('fps');
      const missed = data && (!Array.isArray(data.fps?.apps) || data.stutters?.classified_read_error ||
        fps?.read_error || fps?.error || fps?.state === 'unavailable');
      appsHost.parentElement.hidden = !ranked.length && !hasFrames && !missed;
      if (ranked.length) apps.set(ranked.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)));
      else if (missed) apps.wait('各程序的帧率没读到');
      else if (hasFrames) apps.wait(dayPack.series.some(rateSeries) && !data.fps.sources?.some(s => s.process_name)
        ? missingProgram : '这段时间没有可按程序统计的帧率');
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
      <div><dt>帧率怎么量</dt><dd><p>帧率（FPS）表示每秒送出多少帧。用游戏最近约一秒实际送出的帧数除以这段时间的秒数，已经送出的插帧也算。优先用 RTSS 的累计帧数，读不到时用 PresentMon 记录的交帧时刻。游戏自己渲染了多少帧、屏幕每秒刷新几次，和这里的帧率可能不同。</p><ul>
      <li>页顶只显示前台游戏的帧率，括号里是采样结束时间。切换程序、计数重置或采样断开时重新计数。前台或帧率记录满 15 秒就不再当作当前读数。没出新帧可以是 0，没测到就留出缺口。</li>
      <li>整机图近 24 小时每分钟一格，近 7 天的间隔标在图上。帧率取这段最后一次有效读数，平均帧率用这段的总帧数除以实测秒数。动态壁纸等程序也会出帧，绿色区间只标出所选游戏在前台的时间。</li>
      <li>同一款游戏离开前台后，1 小时内回来就接着算同一场。旧记录可能仍分段列出。时长只加在前台的时间。游戏图上方看帧率，下方看分段平均和最低 1%。分段、整场和多场的平均都用实测总帧数除以对应的实测总秒数，重叠的时间只算一次。只有瞬时样本的旧记录单列估算，不算进实测平均。</li>
      <li>左右滑动可对照同一时刻的读数。横轴缩短了离开前台的时间，灰纹表示缺记录。点太密时，用细线直连每格的中位数，浅色带表示常见范围。边缘的小三角标出超出刻度的实测值。指上去看当时的读数和这格的最低、最高值。</li>
      <li>最低 1% 看最慢的 1% 帧。整机图取每格的最低读数。游戏图用最近最多 1024 帧算，和分段平均看的时段不同。单场汇总用这场实际记下的逐帧耗时，按最慢 1% 的分界算帧率。<span data-method="low-since"></span></li>
      <li>整机图的「每分钟最慢单帧」看这一分钟里相邻两帧最长隔了多久。已滤掉动态壁纸暂停、恢复造成的假尖峰。待机或只有壁纸在动时，这条线留白，不补零，也不跨空白连线。</li>
      <li>游戏图的「单帧耗时」取采样时的最后一帧。指到卡顿时标出这组的起止和最慢一帧，移开后恢复本场已测到的最慢一组。最慢一帧不一定就在指到的那一秒。</li>
      <li>帧时抖动看相邻两个帧间隔相差多久。整机日图每分钟取最大的抖动。即使平均有 120 FPS，也可能有两帧相隔 40 毫秒。</li></ul></dd></div>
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
      change('period', `${sampling ? sampling + '。' : ''}${window.Live.viewerKind() === 'owner' ? '网页每 5 秒读取前台和帧率' : '网页按公开更新节奏同步前台和帧率'}，每 ${PAGE_REFRESH_MINUTES} 分钟读取历史。游戏记录在后台服务启动时和每小时 05 分、35 分更新，算完前显示上次的结果，刷新网页不会提前重算。哪一块超过 ${CLOSE_AFTER / 60} 分钟没取到新数，那一块会写“最后记录于几点”。`);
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
    if (!group || 'avg_fps' in group) return group;
    // 只累加同一窗口内有计数和时长的批次，跨过 30 天边界不能用整场成绩顶上。
    let frames = 0, covered = 0;
    for (const g of group.rounds) {
      if (g.frame_stats_version !== 2 || g.fps_source !== 'frames') continue;
      const clipped = seconds(g.start) < group.until - 30 * 86400;
      const count = clipped ? g.frame_count_30d : g.frame_count, duration = clipped ? g.covered_seconds_30d : g.covered_seconds;
      if (!finite(count) || !(duration > 0)) continue;
      frames += count; covered += duration;
    }
    group.covered_seconds = covered;
    group.avg_fps = covered ? frames / covered : null;
    return group;
  }
  const lowOf = g => g.low_fps ?? (g.low_fps_covered_seconds > 0 ? g.low_fps_measured : null);
  const slowest = g => g.game_event_spans?.reduce((best, row) =>
    finite(row[2]) && (!best || row[2] > best[2]) ? row : best, null);
  const hasRate = g => finite(g.avg_fps) || g.frame_points?.some(row => row.slice(1, 4).some(finite)) || measured({ points: g.fps_points });
  const recent = group => group?.rounds.findLast(g => hasRate(g) && g.frame_stats_version === 2 && (g.session_id || g.frame_points?.length)) ||
    group?.rounds.findLast(hasRate) || group?.rounds.at(-1);
  // 补录逐帧记录时，场次起止和均帧覆盖时长都可能不变。按同一份记录复用曲线。
  const curves = new Map();
  let curveViewer;
  const curveVersion = (g, viewer = window.Live.viewerKind()) =>
    g?.session_id ? JSON.stringify([viewer, g.session_id, sessionKey(g), g.end ?? null, g.covered_seconds ?? null, g.frame_stats_version ?? null, g.frame_evidence ?? null]) : '';
  const hasCurve = g => g?.frame_points?.length || g?.fps_points?.length;
  const unopened = g => g.session_id && !curves.get(g.session_id)?.row && !hasCurve(g);
  const curveOf = g => curves.get(g?.session_id)?.row || g;
  function normalizeCurve(g) {
    if (!g.frame_points?.length) return g;
    if (g.frame_stats_version === 2) {
      // 历史折线只留连续空档的第一拍。每拍有各自的缺数原因时，指读仍逐拍给出。
      if (!g.fps_gaps?.length) return g;
      const times = new Set(g.frame_points.map(p => p[0]));
      const missing = g.fps_gaps.filter(([t]) => !times.has(t)).map(([t]) => [t, null, null, null, null, null]);
      return missing.length ? { ...g, frame_points: g.frame_points.concat(missing).sort((a,b) => a[0]-b[0]) } : g;
    }
    // 旧版的同秒帧率可能来自浮窗，单帧耗时也可能是倒算值。只保留可区分的其他列。
    let i = 0;
    const segments = g.fps_source === 'frames' ? g.fps_points || [] : [];
    const frame_points = g.frame_points.map(([at, , , low, , jitter]) => {
      while (segments[i + 1]?.[0] <= at) i++;
      const avg = segments[i]?.[0] <= at && at - segments[i][0] < g.bucket_seconds ? segments[i][1] : null;
      return [at, null, avg, low, null, jitter];
    });
    return { ...g, frame_points, legacy: true };
  }
  async function readCurve(g, recheck = true) {
    const id = g.session_id;
    const held = curves.get(id), version = curveVersion(g);
    if (!id || hasCurve(g) || held?.version === version && !held.error && recheck) return;
    const pending = { version, row: held?.row, note: '正在读取这场游戏的逐秒曲线…' };
    curves.set(id, pending);
    const result = await window.Live.get('computer/smooth', { session: id }, null, true).catch(() => null);
    if (curves.get(id) !== pending) return;
    const row = result?.data?.game_status?.history?.sessions?.[0];
    const same = row?.session_id === id && sessionKey(row) === sessionKey(g) && !result.readFailed &&
      !result.publicPaused && !(result.meta?.status >= 400) && !result.meta?.withdrawn && !result.meta?.publicationRevoked &&
      (!result.meta?.viewer || result.meta.viewer.kind === window.Live.viewerKind());
    // 同一起点的场次还可能继续增长。只重取一次，名单若已更新，原请求由上面的 pending 检查作废。
    if (same && !row.withdrawn && curveVersion(row) !== pending.version && recheck && curveVersion(g) === pending.version) {
      return readCurve(g, false);
    }
    if (result?.publicPaused || result?.meta?.withdrawn || result?.meta?.publicationRevoked ||
        [401, 403, 404, 410].includes(result?.meta?.status) || row?.withdrawn ||
        result?.meta?.viewer && result.meta.viewer.kind !== curveViewer) delete pending.row;
    if (same && !row.withdrawn && curveVersion(row) === pending.version && (!pending.row || hasCurve(row))) {
      // 回包只填这一场。选场、排序和月汇总始终用同一批名单，迟到的详情不能重选游戏。
      pending.row = normalizeCurve({ ...g, ...row });
      paintList?.();
    } else {
      pending.error = true;
      pending.note = same ? '曲线和这场游戏的统计时段还没对上，再点一次这场游戏即可重试。' :
        result?.meta?.status === 404 ? '这场游戏已不在当前记录里，请重新选择场次。' :
        result?.offline ? '电脑离线，连上后再点这场游戏看曲线。' : '这场游戏的曲线暂时没读到，再点一次这场游戏即可重试。';
    }
    if (selected?.session_id === id) showSession?.();
  }
  function loadSessions(h) {
    const viewer = window.Live.viewerKind();
    const rawSessions = (h?.sessions ?? [h?.latest_session, h?.previous_session]).filter(g => !g?.withdrawn && finite(seconds(g?.end)));
    if (!h || curveViewer !== viewer) {
      curves.clear();
      curveViewer = h ? viewer : null;
    } else {
      const current = new Map(rawSessions.map(g => [g.session_id, g]));
      for (const [id, entry] of curves) {
        const g = current.get(id);
        // 同一场补录或延长时继续画已读曲线，切版、撤回、换场立即失效。
        if (!g || g.withdrawn || entry.row && sessionKey(entry.row) !== sessionKey(g)) curves.delete(id);
        else if (entry.version !== curveVersion(g, viewer)) {
          if (entry.row) curves.set(id, { row: entry.row });
          else curves.delete(id);
        }
      }
    }
    sessions = rawSessions.map(normalizeCurve);
    for (const g of sessions) if (g.session_id && !g.withdrawn && hasCurve(g))
      curves.set(g.session_id, { row: g, version: curveVersion(g, viewer) });
    totals = gameTotals(h);
    if (carry?.total && data) totalName = unique(totals, carry.total, g => g.game_name)?.game_name;
    if (data && carry?.session) {
      const hit = unique(sessions, carry.session, sessionKey);
      chosenKey = hit && sessionKey(hit);
    }
    selected = (chosenKey && sessions.find(g => sessionKey(g) === chosenKey)) ||
      (!totalName && finite(linkedAt) && sessions.find(g => inFront(g, linkedAt))) ||
      recent(totals.find(g => g.game_name === totalName) || totals[0]) || sessions[0];
    if (data && selected) readCurve(selected);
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
    rail.lastChild.textContent = `${finite(seconds(selected.start)) ? clockAt(seconds(selected.start)) + '–' + clockAt(seconds(selected.end)) : '前台时段'}  ${U.sp(selected.game_name)}`;
  }
  const reasonText = {
    no_frame_samples: '这段时间没有可用的游戏帧率样本', session_start_unknown: '起点没记全',
    raw_frame_times_unavailable: '没有逐帧记录', frame_histogram_coverage_gap: '逐帧记录有缺口',
    frame_history_read_failed: '这段的逐帧记录读取失败', frame_coverage_gap: '没记全，算不出总次数',
  };
  // 一次游戏的三张图只压缩离开前台的空隙。刻度、曲线和指读共用这一份分段坐标。
  function sessionAxis(g, gaps) {
    const breaks = [['关机', data?.confirmed_off_spans], ['睡眠', data?.sleep_spans], ['蓝屏停机', data?.crash_spans]]
      .flatMap(([label, list]) => (list || []).map(([a, b]) => ({ a, b, label }))).sort((x, y) => x.a - y.a);
    const parts = [], raw = g.frame_points;
    let index = 0, last, total = 0, stops = 0, cuts = 0;
    function leave(a, b, label = '不在前台') {
      if (!(b > a)) return;
      const off = label !== '不在前台', cut = !off && b - a > 120;
      parts.push({ a, b, label, off, cut });
      if (off) stops++;
      if (cut) cuts++;
    }
    for (const [a, b] of activeSpans(g)) {
      const step = g.frame_step_seconds || 1;
      for (const stop of breaks) if (stop.a < a && stop.b > last) {
        leave(last, Math.min(stop.a, a));
        leave(Math.max(last, stop.a), Math.min(a, stop.b), stop.label);
        last = Math.min(a, stop.b);
      }
      leave(last, a);
      const rows = [];
      while (raw[index]?.[0] < a) index++;
      if (raw[index]?.[0] !== a) rows.push([a]);
      while (raw[index]?.[0] < b) {
        const row = raw[index++];
        const next = Math.min(raw[index]?.[0] ?? b, b);
        // 全空分隔行和本地补的空档共用边界。有原因的缺拍只说明这一拍。
        if (!row.some((v, j) => j && finite(v))) {
          rows.push([row[0]]);
          if (gaps.has(row[0]) && row[0] + step < next) rows.push([row[0] + step]);
        } else {
          rows.push(row);
          if (next - row[0] > 2.5) rows.push([row[0] + step]);
        }
      }
      parts.push({ a, b, rows });
      total += b - a;
      last = b;
    }
    // 短切只断线，长切合计最多占 3%。停机另留灰块，不能被频繁切出挤掉。
    const stopWidth = Math.min(58 / 1060, .32 / Math.max(1, stops));
    const cutWidth = Math.min(1.5 / 1060, .03 / Math.max(1, cuts));
    const ratio = stops * stopWidth + cuts * cutWidth;
    let x = 0;
    for (const s of parts) {
      s.left = x;
      x += s.rows ? (1 - ratio) * (s.b - s.a) / total : s.off ? stopWidth : s.cut ? cutWidth : 0;
      s.right = x;
      s.position = t => s.left + (s.right - s.left) * (t - s.a) / (s.b - s.a);
    }
    return parts;
  }
  function gameCharts(root) {
    const awayTime = seconds => {
      const minutes = Math.round(seconds / 60);
      return seconds < 3600 ? minutes + '分' : Math.floor(minutes / 60) + '时' + (minutes % 60 ? minutes % 60 + '分' : '');
    };
    const names = ['', '帧率', '分段平均', '最低 1%', '单帧耗时', '帧时抖动'];
    const lowWindow = '（最近最多 1024 帧）';
    const hues = ['', '#00A650', '#287fee', '#e28218', '#287fee', '#8651df'];
    root.innerHTML = '<div></div><button type="button"></button><button type="button"></button>';
    const boxes = [...root.children], tip = document.createElement('span');
    tip.className = 'chart__tip'; tip.hidden = true;
    const text = (x, y, t, size = 12, anchor = 'start', color = '#617269', weight = 500) =>
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${color}">${U.esc(String(t))}</text>`;
    const stroke = (d, color, width = 1, cap = 'round') => `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="${cap}" fill="none"/>`;
    const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    const legend = (x, y, i, size = 14) =>
      `<radialGradient id="frame-key-${i}" cx=".34" cy=".3" r=".7"><stop stop-color="white"/><stop offset=".7" stop-color="${hues[i]}"/></radialGradient>
      <circle cx="${x + 4}" cy="${y - 5}" r="4.6" style="filter:drop-shadow(0 0 3px ${hues[i]}90)" fill="url(#frame-key-${i})"/>` +
      text(x + 15, y, names[i], size, 'start', '#52645a', 600);
    const reading = (i, x, y, size = 15, anchor = 'start') =>
      `<g data-reading="${i}">${text(x, y, '', size, anchor, '#162f23', 650)}</g>`;
    const num = v => v > 0 && v < .01 ? '<0.01' : +v.toFixed(2);
    let parts, peak, slow, typical, scales, game, packet, focus, gaps, main = 1;
    function draw(box, kind) {
      const big = box === boxes[0], fps = kind === 1, H = big ? 378 : 166;
      const L = fps ? (big ? 48 : 32) : (big ? 68 : 53), right = big ? 10 : 5;
      const W = Math.max(L + right + 1, box.clientWidth - (big ? 0 : 28)), R = W - right;
      const X = p => +(L + p * (R - L)).toFixed(2), label = names[kind];
      const hatch = `url(#session-gap-${kind})`;
      let svg = `<defs><pattern id="session-gap-${kind}" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="#e6e9e8"/>${stroke('M0 6L6 0', '#b7bfbf', 1.2)}</pattern></defs>`;
      const ys = [], bins = names.map(() => []);
      let namedGap = false;
      let cursor = '', marks = '';
      if (fps && !big) {
        const size = W < 180 ? 11 : 12;
        svg += legend(0, 13, 1, size) + reading(1, R, 13, size, 'end');
        svg += legend(0, 75, 2, size) + reading(2, R, 75, size, 'end');
        svg += legend(0, 93, 3, size) + reading(3, R, 93, size, 'end');
      }
      if (!fps) {
        if (big) {
          svg += legend(1, 20, kind, 15) + reading(kind, R, 20, 18, 'end');
        } else {
          svg += legend(1, 13, kind, W < 175 ? 12 : 14);
          svg += reading(kind, 1, 38, W < 195 ? 14 : 16);
        }
      }
      const cuts = parts.filter(s => s.cut).map(s => ({ s, x: X((s.left + s.right) / 2), duration: s.b - s.a }));
      const wrap = !fps || W < (cuts.length ? 700 : 530);
      const keyY = wrap ? 40 : 19, capY = keyY + (fps ? 21 : 50);
      if (big) {
        const right = wrap ? R : R - 174;
        const keyX = right - 105;
        svg += rect(keyX, keyY - 11, 13, 13, hatch) + text(keyX + 20, keyY, '斜纹 前台未录到');
        if (cuts.length) {
          svg += `<path d="M${keyX - 172} ${keyY - 11}v14" stroke="#85938b" stroke-width="2" stroke-dasharray="3 2"/>` +
            text(keyX - 162, keyY, '细虚线 切出桌面（已略）');
          // 同一行放不下时优先写较长的一次。其余虚线仍可逐条指读。
          const placed = [];
          for (const { s, x, duration } of [...cuts].sort((a,b) => b.duration - a.duration)) {
            const label = '切出 ' + awayTime(duration), width = label.length * 9 + 20;
            const left = Math.max(2, Math.min(x - width / 2, W - width - 2));
            if (placed.some(([a,b]) => left < b + 6 && left + width > a - 6)) continue;
            placed.push([left, left + width]);
            svg += `<g data-cut="${s.a}"><rect x="${left}" y="${capY - 10}" width="${width}" height="20" rx="10" fill="#f7f8f7" stroke="#c7ceca"/>` +
              text(left + width / 2, capY + 4, label, 12, 'middle', '#526159', 600) + '</g>';
          }
        }
      }
      const startY = cuts.length ? capY + 14 : keyY + (fps ? 16 : 44);
      const lanes = fps ? (big ? [[1, startY, 132], [2, 201, 338]] : [[1, 30, 54], [2, 110, 139]]) :
        [[kind, !big ? 55 : startY, big ? 338 : 139]];
      for (const { x } of cuts) {
        const d = lanes.map(([,top,end]) => `M${x} ${top}V${end}`).join('');
        svg += `<path d="${d}" stroke="#b8c3bd" stroke-width="1" stroke-dasharray="3 3"/>`;
      }
      for (const [i, top, bottom] of lanes) {
        const ids = i === 2 ? [2, 3] : [i], h = bottom - top;
        const sc = scales[i], ceiling = sc.max, plotTop = sc.upper ? top + (i === 1 ? 5 : big ? 23 : 6) : top;
        const Y = v => +(bottom - Math.min(1, v / ceiling) * (bottom - plotTop)).toFixed(2);
        cursor += `<line y1="${plotTop - 3}" y2="${bottom}"/>`;
        for (const j of ids) {
          ys[j] = Y;
          cursor += `<circle data-point="${j}" style="--c:${hues[j]}" r="${big ? 4.5 : 3}"/>`;
        }
        const divisions = h > 130 ? [4, 3, 5, 2] : h > 52 ? [2, 3, 5] : [];
        const count = divisions.find(n => ceiling % n === 0) || 1;
        const ticks = Array.from({ length: count + 1 }, (_, j) => ceiling * j / count);
        let prev = Infinity;
        for (const v of ticks) {
          if (v > ceiling || prev - Y(v) < 14 || (v !== ceiling && Y(v) - top < 14)) continue;
          prev = Y(v);
          svg += stroke(`M${L} ${prev}H${R}`, v ? '#dbe3de' : '#b7c4bc', .8) + text(L - 9, prev + 4, fps ? v : v + ' ms', big ? 12.5 : 11, 'end');
        }
        if (fps && big) {
          const compact = W < 560;
          if (i === 2) {
            const y = W < 980 ? 159 : 166, size = compact ? 12 : 14;
            svg += legend(2, y, 2, size) + reading(2, compact ? 72 : 88, y, size);
            svg += legend(compact ? 190 : 250, y, 3, size) + reading(3, compact ? 258 : 329, y, size);
            if (W >= 640) svg += text(468, y, lowWindow, 12);
          } else {
            svg += legend(2, 19, 1, 15) + reading(1, 62, 19, 15);
            const s = peak && parts.find(p => p.rows && p.a <= peak[0] && peak[0] < p.b);
            if (s) {
              const x = X(s.position(peak[0])), color = '#007442';
              const label = clockAt(peak[0]) + '  峰值 ' + C.value(peak[1], 'FPS');
              marks += `<g data-mark="1">` + text(R, 19, label, compact ? 12 : 14, 'end', color, 620) +
                `<circle cx="${x}" cy="${Y(peak[1])}" r="4" fill="white" stroke="${hues[i]}" stroke-width="2"/></g>`;
            }
          }
        }
        const peaks = [];
        let bands = '', lines = '';
        for (const s of parts) {
          const x = X(s.left), w = X(s.right) - x, mid = x + w / 2;
          if (!s.rows) {
            if (!s.off) continue;
            svg += rect(x, top, w, h, '#dbe2e0');
            if (w >= 21) svg += text(mid, top + h / 2 + 4, s.label, Math.min(12, w / s.label.length), 'middle', '#52665c', 620);
            continue;
          }
          const toX = t => X(s.position(t));
          // 灰纹覆盖该图全部缺数的采样格。只缺一项时仅断开那条线，另一项照实画。
          let gapStart, gapHeight;
          for (let k = 0; k <= s.rows.length; k++) {
            const row = s.rows[k];
            const height = row && !ids.some(j => finite(row[j])) ? h : 0;
            if (height === gapHeight) continue;
            const xx = row ? toX(cellStart(s.rows, k)) : X(s.right);
            if (gapHeight) {
              const width = xx - gapStart;
              if (width > 0) svg += rect(gapStart, top, width, gapHeight, hatch);
              if (gapHeight === h && width > 48 && !namedGap) {
                svg += text(gapStart + width / 2, top + h / 2 + 4, '没记录', 12, 'middle');
                namedGap = true;
              }
            }
            gapStart = xx; gapHeight = height;
          }
          for (const j of ids) {
            const runs = [];
            let run;
            for (const row of s.rows) {
              if (!finite(row[j])) { run = null; continue; }
              if (!run) runs.push(run = []);
              run.push([row[0], row[j]]);
            }
            const color = hues[j];
            const t = C.trace(runs, toX, Y, sc, { color, bins: bins[j], marks: peaks, framePlot: true, px: big ? 2 : 4 });
            if (t.band) bands += `<path d="${t.band}" fill="${color}" opacity=".16"/>`;
            if (t.line) lines += stroke(t.line, color, j === 1 ? (big ? 2.6 : 1.7) : big ? 1.65 : 1.25, 'butt');
            if (t.dots.length) lines += stroke(C.dotPath(t.dots), color, big ? 4 : 3.5);
          }
        }
        const format = fps ? v => num(v) + ' FPS' : v => '峰值 ' + num(v) + ' ms';
        svg += bands + lines;
        marks += '<g class="game-extreme" pointer-events="none">' + C.extremes(peaks, L, R, plotTop, bottom,
          i === 1 || h < 55 || !big ? null : format, fps ? (i === 1 ? 2 : 3) : big ? 5 : 3) + '</g>';
      }
      const base = big ? 338 : 139;
      {
        let before = -Infinity;
        const secondsVisible = big || parts.at(-1).b - parts[0].a < 180;
        const format = at => secondsVisible ? clockAt(at) : clockAt(at).slice(0,5);
        const spacing = big ? 120 : secondsVisible ? 72 : 56;
        const duration = parts.reduce((n, s) => n + (s.rows ? s.b - s.a : 0), 0);
        const step = [1,2,5,10,15,20,30,60,120,180,300,600,900,1800,3600,7200,14400,43200,86400]
          .find(n => n * (R-L) >= duration * spacing) || 172800;
        const end = format(parts.at(-1).b);
        let shown = '';
        for (const s of parts) if (s.rows) {
          const tick = t => {
            const x = X(s.position(t)), label = format(t);
            if (x-before < spacing * .8 || R-x < spacing || label === shown || label === end) return;
            svg += text(x, base + 23, label, big ? 12.5 : 11, x === L ? 'start' : 'middle');
            before = x; shown = label;
          };
          if (s.left === 0) tick(s.a);
          for (let t = Math.ceil(s.a / step) * step; t < s.b; t += step) tick(t);
        }
        svg += text(R, base + 23, end, big ? 12.5 : 11, 'end');
      }
      box.innerHTML = `<svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${svg}${marks}<g class="game-band"></g><g class="chart__cursor">${cursor}</g></svg>`;
      if (big) box.append(tip);
      // 极值在边缘时，把字和白底一起移到最慢一组的标线外，三角仍指向原始点。
      const extreme = box.querySelector('.game-extreme text');
      if (extreme && slow) {
        const span = parts.find(s => s.rows && s.a <= slow[0] && slow[0] < s.b);
        if (span) {
          const { x, width } = extreme.getBBox();
          const a = X(span.position(slow[0])), b = X(span.position(Math.min(slow[1], span.b)));
          if (x < b + 6 && x + width > a - 6) {
            const next = extreme.getAttribute('text-anchor') === 'end' ? a - width - 7 : b + 7;
            if (next >= L && next + width <= R) for (const el of extreme.parentNode.querySelectorAll('rect,text'))
              el.setAttribute('transform', `translate(${next - x} 0)`);
          }
        }
      }
      box.setAttribute('aria-label', big ? label : '查看' + label);
      const fields = [...box.querySelectorAll('[data-reading]')].map(g => {
        const i = +g.dataset.reading, value = g.firstChild;
        return { i, value, dot: box.querySelector(`[data-point="${i}"]`), y: ys[i] };
      });
      box.scale = { L, R, W, X, kind, cuts, bins, fields, guide: box.querySelector('.chart__cursor'),
        band: box.querySelector('.game-band'), lanes, big };
      if (big) box.scale.ticks = [...box.querySelectorAll(`svg > text[y="${base + 23}"]`)]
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
        for (const [i, start, end] of lanes) {
          // 极值字单独占顶部一行，换指读组时绿线也只画到绘图区上沿。
          const top = big && i !== 1 && scales[i].upper ? start + 23 : start;
          area += rect(x, top, right - x, end - top, '#00a65020');
          area += stroke(`M${x} ${end}V${top}H${right}V${end}`, '#00854299', big ? 1.2 : .8);
          if (big) area += stroke(`M${x} ${top}H${right}`, '#00a650', 3);
        }
      }
      if (big && area) {
        const y = kind === 1 ? W < 980 ? 182 : 162 : 63, x = R - 350;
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
      header.classList.toggle('at-point', !!hit);
      if (hit) {
        readings[0].textContent = clockAt(hit.start);
        for (let i = 1; i <= 5; i++) {
          const v = hit.row?.[i], ok = finite(v);
          readings[i].textContent = ok ? i === 1 ? Math.round(v) : num(v) + (i > 3 ? ' ms' : '') : '没记录';
          if (i <= 3) readings[i].nextSibling.hidden = !ok;
        }
      }
      focus = hit;
      tip.hidden = !hit;
      for (const box of boxes) {
        if (!box.firstChild) continue;
        const { X, W, fields, guide } = box.scale;
        highlight(box.scale, hit ? hit.group : slow, !hit || hit.whole);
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
          const v = hit?.row?.[i], ok = finite(v);
          const next = !hit ? typical[i] : !ok ? '没记录' : i === 1 ? C.value(v, 'FPS') :
            i < 4 ? `${num(v)} FPS` : `当时 ${num(v)} ms`;
          if (value.textContent !== next) {
            value.textContent = next;
            // 小图缩到窄列时，长读数只在换图或换场时量宽；滑动指读不反复触发布局。
            value.removeAttribute('textLength');
            if (!hit && !box.scale.big) {
              const width = i <= 3 ? W - (i === 1 ? 55 : 75) : W - 2;
              if (value.getComputedTextLength() > width) {
                value.setAttribute('lengthAdjust', 'spacingAndGlyphs');
                value.setAttribute('textLength', width);
              }
            }
          }
          dot.style.display = ok ? '' : 'none';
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
    // 横拖只指读，松手产生的点击不切换小图。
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
    for (const box of boxes.slice(1)) box.onclick = () => { main = box.scale.kind; paint(); };
    // 相邻实测点各占到中点，显式补出的空档从真实边界开始。斜纹和指读共用边界。
    function cellStart(rows, i) {
      const prev = rows[i-1], row = rows[i];
      return prev?.length > 1 && row.length > 1 ? (prev[0] + row[0]) / 2 : row[0];
    }
    const timedSample = row => row?.length > 1 || gaps.has(row?.[0]);
    function point(box, e) {
      const target = e.pointerType === 'mouse' ? e.target : document.elementFromPoint(e.clientX, e.clientY);
      const mark = (!target?.matches('rect') || target.closest('.game-peak')) && target?.closest('[data-mark]')?.dataset.mark;
      const at = mark === '1' ? peak[0] : mark === '2' ? slow[0] : null;
      const x = Math.max(0, Math.min(1, position(box, e)));
      const { X, cuts } = box.scale, px = X(x);
      let s = at == null ? parts.find(s => px < X(s.right)) || parts.at(-1) : parts.find(s => s.rows && s.a <= at && at < s.b);
      if (at == null) {
        const tag = target?.closest('[data-cut]')?.dataset.cut;
        if (tag) s = cuts.find(c => c.s.a === +tag).s;
        else if (s.rows) {
          let distance = Math.min(e.pointerType === 'touch' ? 4 : 2, (X(s.right) - X(s.left)) / 4);
          for (const cut of cuts) if (Math.abs(cut.x - px) <= distance) {
            distance = Math.abs(cut.x - px);
            s = cut.s;
          }
        }
      }
      // 缺数格照样选中，不向相邻格借读数。
      let left = 0, right = s.rows?.length || 0;
      while (left < right) {
        const mid = (left + right) >>> 1, t = s.rows[mid][0];
        if (at == null ? X(s.position(cellStart(s.rows, mid))) <= px : t <= at) left = mid + 1;
        else right = mid;
      }
      // 最慢一组的起点只记到整秒。指组名读该秒的实测拍，不拿上一秒末尾的样本代替。
      let row = s.rows?.[left - 1];
      if (mark === '2') row = s.rows.find(p => p[0] >= at && p[0] < Math.min(at + 1, slow[1]) && timedSample(p));
      const timed = timedSample(row);
      const start = row?.[0] ?? at ?? s.a, end = mark === '2' ? Math.min(at + 1, slow[1]) : s.rows?.[left]?.[0] ?? s.b;
      const label = timed ? join(clockAt(start), !finite(row[1]) && !gaps.has(start) && '帧率没记录') :
        join(s.label || '没记录', `${clockAt(start)}–${clockAt(end)}`,
          s.cut ? '约 ' + awayTime(end - start) : end - start < 1 ? '不到 1 秒' : `约 ${Math.round(end - start)} 秒`);
      const group = s.rows && game.game_event_spans?.find(([a,b,ms]) => a <= start && start < b && finite(ms));
      const py = (e.clientY - box.firstChild.getScreenCTM().f) / box.firstChild.getScreenCTM().d;
      const lane = box.scale.lanes.find(([, , bottom]) => py <= bottom)?.[0] ?? box.scale.lanes.at(-1)[0];
      const ranges = [];
      if (row?.[1] === 0 && row.slice(3).every(v => !finite(v)))
        ranges.push('没送出新帧，算不出最低 1%、耗时和抖动');
      else if (!finite(row?.[1]) && gaps.has(start)) ranges.push('帧率缺数，' + gaps.get(start));
      else if (finite(row?.[1]) && row.slice(3).some(v => !finite(v))) ranges.push('这次缺少完整的帧间隔记录');
      for (const j of lane === 2 ? [2,3] : [lane]) {
        const range = finite(row?.[j]) && C.rangeAt(box.scale.bins[j], start);
        if (range && range[0] !== range[1]) ranges.push(`${names[j]} ${range.map(j === 1 ? Math.round : num).join('–')} ${j > 3 ? 'ms' : 'FPS'}`);
      }
      read({ row, start, group, whole: mark === '2', x: s.cut ? (s.left + s.right) / 2 : timed || at != null ? s.position(start) : x, label: join(label, ...ranges) });
    }
    // 初次绘制、换场都会改变图高，只有宽度变了才需要重新排五条曲线。
    let paintFrame = 0;
    new ResizeObserver(() => {
      if (root.clientWidth === paintedWidth || paintFrame) return;
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0;
        if (root.isConnected === false || root.clientWidth === paintedWidth) return;
        paint();
      });
    }).observe(root);
    return (g, worst) => {
      if (g === game && packet === data) return;
      packet = data;
      game = g; focus = null;
      root.hidden = !game;
      if (!game) {
        header.classList.remove('at-point');
        parts = []; tip.textContent = '';
        boxes.forEach(box => box.replaceChildren());
        return;
      }
      gaps = new Map(g.fps_gaps || []);
      parts = sessionAxis(g, gaps); slow = worst; peak = null;
      const values = names.map(() => []);
      // 帧率两图共用每一拍里有数的最高值。某场只测到最低 1% 时，也按实际时长计入。
      const fps = [];
      for (const s of parts) for (const row of s.rows || []) {
        const level = Math.max(row[1] ?? -1, row[2] ?? -1, row[3] ?? -1);
        if (level >= 0) fps.push(level);
        for (let i = 1; i <= 5; i++) if (finite(row[i])) {
          if (i === 1 && (!peak || row[i] > peak[1])) peak = row;
          values[i].push(row[i]);
        }
      }
      function scale(values) {
        const range = values.length < 50 ? { max: Math.max(1, ...values) } : C.limits([values], { framePlot: true });
        const high = Math.max(1, range.max), step = Math.max(1, 10 ** Math.floor(Math.log10(high)) / 2);
        const max = Math.ceil(high / step) * step;
        return { min: 0, max, upper: range.upper && values.some(v => v > max) };
      }
      const frames = scale(fps);
      scales = [null, frames, frames, null, scale(values[4]), scale(values[5])];
      // 帧率的实测均值用计数口径；其余曲线只汇总各自有效样本，不能用退出时的一拍代替。
      typical = values.map((samples, i) => {
        if (!samples.length) return '没记录';
        if (i === 1 && !g.legacy && g.fps_source === 'frames' && finite(g.avg_fps))
          return '本场实测均 ' + C.value(g.avg_fps, 'FPS');
        if (i === 3 && finite(lowOf(g))) return (finite(g.low_fps) ? '本场 ' : '实测片段 ') + C.value(lowOf(g), 'FPS');
        const mean = samples.reduce((a,b) => a+b, 0) / samples.length;
        if (i < 4) return '样本均 ' + C.value(mean, 'FPS');
        const max = samples.reduce((a,b) => Math.max(a,b));
        return `均 ${num(mean)} ms（峰值 ${num(max)} ms）`;
      });
      paint();
    };
  }
  function sessionChapter(el) {
    const card = el.closest('.grp'), title = card.querySelector('.grp__title');
    title.insertAdjacentHTML('beforeend', '<span class="session-title"></span>');
    el.innerHTML = `<div class="score-header"><div class="session-scores"></div>
      <div class="session-scores score-now"><div><time></time><span>帧率</span><b></b><small>FPS</small></div>
      <div><span>分段平均</span><b></b><small>FPS</small></div>
      <div><span>最低 1%</span><b></b><small>FPS</small></div>
      <div><span>单帧耗时</span><strong></strong><span>帧时抖动</span><strong></strong></div><aside><span></span><span></span></aside></div></div><div class="game-plots" hidden></div><div class="session-plot"></div><p class="stat-gap"></p>`;
    const header = el.firstChild, scores = header.firstChild, now = header.lastChild;
    const showFrames = gameCharts(el.querySelector('.game-plots'));
    const stage = el.querySelector('.session-plot'), note = el.lastElementChild;
    el.insertAdjacentHTML('afterbegin', `<aside class="play-rank"></aside><div class="play-total"></div>
      <div class="round-picker" hidden>
        <button type="button" popovertarget="round-menu" class="round-current"></button>
        <button type="button" data-move="-1">‹ 上一场</button><button type="button" data-move="1">下一场 ›</button>
        <button type="button" popovertarget="round-menu" class="round-all"></button>
        <div popover id="round-menu" class="round-menu">
          <div><button type="button" data-sort="time" aria-pressed="true">按时间</button><button type="button" data-sort="slow" aria-pressed="false">按最卡</button></div>
          <div class="round-list"></div><footer></footer>
        </div>
      </div>`);
    const ranking = el.querySelector('.play-rank'), summary = el.querySelector('.play-total');
    const picker = el.querySelector('.round-picker'), trigger = picker.firstElementChild;
    const menu = picker.querySelector('.round-menu'), list = menu.querySelector('.round-list');
    let rounds = [], sort = 'time';
    const when = g => finite(seconds(g.start)) ? stamp(seconds(g.start)).slice(0, -3) : '结束于 ' + stamp(seconds(g.end)).slice(0,-3);
    const averageText = g => !finite(g.avg_fps) ? '未测帧率' :
      (g.fps_source === 'frames' ? '均 ' : '估算均 ') + C.value(g.avg_fps, 'FPS');
    const brief = g => lengthText(g).replaceAll(' ', '').replace('分钟', '分');
    function renderList() {
      const rows = rounds.map((g,i) => ({ g, i, low: lowOf(g), slow: slowest(curveOf(g)) })).reverse();
      if (sort === 'slow') rows.sort((a,b) => (a.low ?? Infinity) - (b.low ?? Infinity) ||
        (b.slow?.[2] ?? -1) - (a.slow?.[2] ?? -1));
      U.html(list, rows.map(({g,i,low,slow}) => {
        const detail = join(finite(low) ? (finite(g.low_fps) ? '最低 1% ' : '实测片段最低 1% ') + C.value(low, 'FPS') : '缺最低 1%',
          slow && `最慢一帧 ${+slow[2].toFixed(2)} ms`);
        return `<button type="button" data-round="${i}" aria-pressed="${g === selected}" tabindex="${g === selected ? 0 : -1}">
          <b>第 ${i + 1} 场</b><span>${when(g)} · ${brief(g)} · ${averageText(g)}<small>${detail}</small></span></button>`;
      }).join(''), false);
      menu.lastElementChild.textContent = `共 ${rows.length} 场，支持滚动查看`;
    }
    function placeMenu() {
      if (!menu.matches(':popover-open')) return;
      const r = trigger.getBoundingClientRect();
      menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 16) + 'px';
      menu.style.top = Math.max(8, Math.min(innerHeight - menu.offsetHeight - 8,
        r.bottom + menu.offsetHeight + 12 <= innerHeight ? r.bottom + 5 : r.top - menu.offsetHeight - 5)) + 'px';
    }
    function focusRow(button) {
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest' });
    }
    menu.addEventListener('beforetoggle', e => { if (e.newState === 'open') renderList(); });
    menu.addEventListener('toggle', e => {
      const open = e.newState === 'open';
      if (open) {
        placeMenu();
        focusRow(list.querySelector('[aria-pressed="true"]'));
        addEventListener('resize', placeMenu);
      } else removeEventListener('resize', placeMenu);
    });
    picker.addEventListener('keydown', e => {
      if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
      e.preventDefault();
      if (!menu.matches(':popover-open')) { trigger.click(); return; }
      const row = e.target.closest('[data-round]');
      focusRow(e.key === 'Home' ? list.firstElementChild : e.key === 'End' ? list.lastElementChild :
        !row ? list.querySelector('[aria-pressed="true"]') : e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling);
    });
    card.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const {total, move, round, sort: by} = btn.dataset;
      if (by) {
        sort = by;
        for (const tab of menu.querySelectorAll('[data-sort]')) tab.ariaPressed = String(tab === btn);
        renderList();
        list.scrollTop = 0;
      } else if (total != null) choose(recent(totals[+total]), true);
      else if (move) choose(rounds[rounds.indexOf(selected) + Number(move)]);
      else if (round != null) {
        menu.hidePopover();
        choose(rounds[+round]);
        trigger.focus({ preventScroll: true });
      }
    });
    function updateTotal(g) {
      const span = t => stamp(t).slice(0,-3), secs = Math.round(g.seconds);
      const rows = totals.map((game,i) => `<button type="button" data-total="${i}" aria-pressed="${g === game}">
        <b>${U.esc(U.sp(game.game_name))}</b><span>${lengthText(game)}<small>${game.rounds.length} 场</small></span>
        <i><i style="width:${100*game.seconds/totals[0].seconds}%"></i></i></button>`).join('');
      U.html(ranking, `<div><strong>近 30 天的游戏</strong><small>${span(g.until - 30*86400)} 至 ${span(g.until)}</small></div>
        <div>${rows}</div><small>${g.incomplete ? '记录不全，只算已记录的前台时间。' : '只累计游戏在前台的时间。'}</small>`, false);
      const value = secs >= 3600 ? `<b>${Math.floor(secs/3600)}</b> 小时 <b>${Math.floor(secs/60)%60}</b> 分 ${secs%60} 秒` :
        `${secs >= 60 ? '<b>'+Math.floor(secs/60)+'</b> 分 ' : ''}<b>${String(secs%60).padStart(2,'0')}</b> 秒`;
      const avg = finite(g.avg_fps) ? `30 天实测均 ${C.value(g.avg_fps, 'FPS')}` : '没有可合计的实测帧数和时长';
      // 分位数不能跨场平均。只有一整场时，该场的完整分位数才适用于整个窗口。
      const only = g.rounds.length === 1 && seconds(selected.start) >= g.until - 30*86400;
      const low = only && finite(selected.low_fps) && '最低 1% ' + C.value(selected.low_fps, 'FPS');
      U.html(summary, `<strong>${U.esc(U.sp(g.game_name))}</strong><small>${join(g.rounds.length + ' 场', avg, low)}${g.covered_seconds ? '<small>测到 ' + durationText(g.covered_seconds) + '</small>' : ''}</small><span><small>累计</small>${secs ? value : '不到 1 秒'}</span>`, false);
      rounds = g.rounds;
      const j = rounds.indexOf(selected);
      trigger.textContent = `当前查看：第 ${j+1} 场 · ${when(selected)}（${brief(selected)} · ${averageText(selected)}）`;
      trigger.title = range(selected);
      const prevBtn = picker.querySelector('[data-move="-1"]'), nextBtn = picker.querySelector('[data-move="1"]');
      prevBtn.disabled = j === 0;
      prevBtn.title = prevBtn.disabled ? '已是第一场，没有更早的场次' : '';
      if (prevBtn.disabled) prevBtn.setAttribute('aria-description', prevBtn.title);
      else prevBtn.removeAttribute('aria-description');
      nextBtn.disabled = j === rounds.length - 1;
      nextBtn.title = nextBtn.disabled ? '已是最后一场，没有更新的场次' : '';
      if (nextBtn.disabled) nextBtn.setAttribute('aria-description', nextBtn.title);
      else nextBtn.removeAttribute('aria-description');
      picker.querySelector('.round-all').textContent = `☷  展开全部 ${rounds.length} 场列表`;
      if (menu.matches(':popover-open')) renderList();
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
      const g = curveOf(selected);
      card.hidden = !g;
      const group = g && totals.find(t => t.rounds.includes(selected));
      card.classList.toggle('is-total', !!group);
      picker.hidden = !group;
      if (group) updateTotal(totalGame(group));
      else {
        if (menu.matches(':popover-open')) menu.hidePopover();
        rounds = [];
        U.html(list, '', false);
        U.html(ranking, '', false);
        U.html(summary, '', false);
      }
      if (!g) { showFrames(null); return; }
      const a = seconds(g.start), b = seconds(g.end);
      const five = b > a && !!g.frame_points?.length && activeSpans(g).length > 0;
      const slow = slowest(g);
      const worst = slow && `已测最慢一帧 ${+slow[2].toFixed(2)} 毫秒，${clockAt(slow[0])}–${clockAt(slow[1])}`;
      showFrames(five ? g : null, slow);
      note.classList.toggle('curve-wait', !!unopened(g));
      let points = five ? null : g.fps_points;
      // 旧记录没有五项分时时，保留原单线。前台结束就断开，回到前台后从第一笔实际读数接起。
      if (g.active_spans && points?.length) {
        const ends = g.active_spans.slice(0, -1).map(([, end]) => [end, null]);
        points = points.filter(([t, v]) => !finite(v) || inFront(g, t)).concat(ends).sort((x, y) => x[0] - y[0]);
        if (points[0][0] > a) points.unshift([a, null]);
      }
      stage.hidden = !(b > a && measured({ points }));
      const frames = g.fps_source === 'frames';
      const step = five ? '点小图切换' : !stage.hidden && join(!frames && finite(g.bucket_seconds) && `帧率每 ${g.bucket_seconds} 秒一格`,
        points.some(([,v]) => !finite(v)) && (g.active_spans?.length > 1 ? '斜线处未在前台或没有帧率记录' : '斜线处没有可用的游戏帧率样本'));
      title.querySelector('.grp__name').textContent = group ? '近 30 天的游戏' : '选中的时段';
      const pickerBack = totals.length ? '<button type="button" data-total="0">‹ 近 30 天的游戏</button>' : '';
      U.html(title.lastChild, group ? '' : `<b>${U.esc(U.sp(g.game_name) || '游戏')}</b><span>${range(g)}</span><span>${b > a ? '实际在前台 ' : ''}${lengthText(g)}</span>${step ? `<small>${step}</small>` : ''}${pickerBack}`, false);
      const score = (label, v, unit, reason, detail) => `<div><span>${label}</span>${finite(v) ? C.html(v, unit) :
        `<em>${reasonText[reason] || '这段没有这项记录'}</em>`}${detail ? `<em>${detail}</em>` : ''}</div>`;
      // 跨进前台的逐帧记录能确认卡顿，即使计入均帧的整批记录里没有新帧。
      const noNewFrames = key => {
        const full = g[key], part = g[`${key}_measured`], covered = g[`${key}_covered_seconds`] > 0;
        if (full > 0 || covered && part > 0) return false;
        // 最低 1% 能证明有逐帧样本。卡顿次数仍只认卡顿这一项给的数。
        if (key === 'game_events' && lowOf(g) > 0) return false;
        // 只有跨界批次时可能覆盖整场，却没有一帧能归给这场游戏。
        return g.frame_count === 0 || covered && part === null && (!finite(full) || g.frame_count == null);
      };
      const sessionScore = (label, key, unit) => {
        const full = g[key], part = g[`${key}_measured`], covered = g[`${key}_covered_seconds`];
        const reason = g[`${key}_reason`], whole = finite(full);
        const time = finite(covered) && covered > 0 ? durationText(covered) : '';
        // 观测期内没新增帧，与有画面且没观察到卡顿分开。
        if (noNewFrames(key)) {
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
      const average = frames ? g.legacy ? '旧记录平均帧率' : '本场实测时段平均' : !finite(g.avg_fps) ? '平均帧率' :
        g.sample_count === 1 ? '瞬时估算' : '瞬时样本均值（估算）';
      const detail = frames ? `测到 ${durationText(g.covered_seconds)}` : g.sample_count === 1 ? '只测到 1 个点' :
        g.sample_count > 0 ? `${g.sample_count.toLocaleString('zh-CN')} 个样本` : '';
      const sharedGap = ![g.avg_fps, g.low_fps, g.game_events, g.low_fps_measured, g.game_events_measured].some(finite) && g.fps_reason === g.low_fps_reason &&
        g.fps_reason === g.game_events_reason && reasonText[g.fps_reason];
      header.hidden = Boolean(sharedGap);
      now.hidden = !five;
      // 切场时只淡换，不把滚动数字途中的旧成绩抄到指读栏。
      U.html(scores, score(average, g.avg_fps, 'FPS', g.fps_reason, detail) +
        sessionScore('最低 1%', 'low_fps', 'FPS') + sessionScore('卡顿', 'game_events', '次'), false);
      if (five) {
        const parts = [...scores.children].map((cell, i) => [...cell.children]
          .filter(n => !(i === 1 && n.matches('strong + em')))
          .map(n => n.textContent.split('。已测最慢')[0]).join(' '));
        now.lastChild.firstChild.textContent = '本场　' + parts.join('　 · 　').replace('本场实测时段平均', '实测平均');
        const span = sec => finite(sec) && sec > 0 ? '（' + durationText(sec).replace('分钟', '分').replaceAll(' ', '') + '）' : '';
        if (frames && finite(g.avg_fps)) parts[0] = '实测 ' + C.value(g.avg_fps, 'FPS') + span(g.covered_seconds);
        if (!finite(g.game_events) && finite(g.game_events_measured) && g.game_events_covered_seconds > 0 && !noNewFrames('game_events'))
          parts[2] = '已见卡顿 ' + g.game_events_measured + ' 组' + span(g.game_events_covered_seconds);
        now.lastChild.lastChild.textContent = '本场 ' + parts.join(' · ');
      }
      note.hidden = five || !stage.hidden;
      const pending = curves.get(g.session_id);
      if (pending?.row && (pending.error || pending.row !== selected && curveVersion(g) !== curveVersion(selected))) {
        note.hidden = false;
        note.textContent = `曲线截至 ${clockAt(b)}。${pending.error ? pending.note : '正在补读这场的新记录。'}`;
        if (five) return;
      }
      if (five) {
        note.hidden = false;
        const basis = '最慢一帧从逐帧记录里找，单帧耗时图只取每秒有效采样的最后一帧，图中峰值超出纵轴时用三角标出。';
        note.textContent = g.legacy ? '旧记录无法核对逐秒帧率和单帧耗时，这两项留空。'
          : (!frames && finite(g.avg_fps) ? '只有瞬时样本，不能用来算整场实测平均。' : '') + basis;
        return;
      }
      if (stage.hidden) {
        if (unopened(g)) {
          note.textContent = curves.get(g.session_id)?.note || '正在读取这场游戏的逐秒曲线…';
          return;
        }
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
      chart.set({ framePlot: true, from: g.start, to: g.end, missing_intervals: gaps,
        series: [{ id: 'session', unit: 'FPS', points }] });
      const n = Math.min(6, Math.max(1, Math.floor((b - a) / g.bucket_seconds)));
      U.html(ticks, Array.from({ length: n + 1 }, (_, i) => `<span style="left:${100 * i / n}%">${clockAt(a + (b - a) * i / n)}</span>`).join(''), false);
    };
    return { set: showSession };
  }
  function choose(g, byGame = false, scroll = false) {
    selected = g;
    readCurve(g);
    chosenKey = byGame ? null : sessionKey(g);
    totalName = g.game_name;
    const plot = host.querySelector('[data-key="fps"] .grp__hero .chart__plot');
    if (plot && !week) markSession(plot);
    showSession();
    paintList?.();
    if (scroll) host.querySelector('[data-key="session"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function jumpToLatestSession(target) {
    if (!target) return;
    choose(target, false, false);
    const targetCard = host.querySelector('[data-key="session"]');
    if (!targetCard) return;
    targetCard.scrollIntoView({ block: 'start', behavior: 'smooth' });
    targetCard.classList.remove('is-jump-highlight');
    void targetCard.offsetWidth;
    targetCard.classList.add('is-jump-highlight');
    clearTimeout(jumpHighlightTimer);
    jumpHighlightTimer = setTimeout(() => targetCard.classList.remove('is-jump-highlight'), 2200);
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
      const smoothChoice = !data ? carry : { week: !!week, fps: fps.checked, total: !chosenKey && tag(totalName),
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
      const active = g === selected && (!unopened(g) || curves.has(g.session_id));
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
        hasFps: hasRate(curveOf(g)),
      }));
      filter.hidden = !entries.length;
      if (carry && data) {
        fps.checked = carry.fps;
        search.value = unique(names(), carry.game);
        const missed = [carry.session && !chosenKey && '时段', carry.total && !totalName && '近 30 天的游戏', carry.game && !search.value && '游戏名'].filter(Boolean);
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
      choose(sessions[Number(btn.dataset.session)], false, true);
    });
    paintList = set;
    return { set };
  }
  function fpsContext() {
    const { history: h, frame, foreground } = gameStatus();
    const sources = data?.fps?.sources || [];
    const wallpaperOnly = sources.length && sources.every(s => wallpaper.test(s.process_name || ''));
    const label = wallpaperOnly && !wallpaperSettings.test(frame?.process_name || '') ? '图上是动态壁纸，不算打游戏'
      : frame?.process_name && !isDesktopOverlay(frame.process_name) && `现在出帧的是 ${program(frame.process_name)}`;
    const playing = foreground?.classification === 'game' && foreground.active === true;
    return join(!playing && h?.played === false && '近 24 小时没打游戏', gameHistoryGap(h, playing), label);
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
      finite(value) ? `这一分钟末次帧率 ${C.value(value, 'FPS')}` : !covered && finite(from) && finite(to) ? '这份帧率数据不覆盖这个时刻' :
      covered && covers(dayPack.pre_login_spans) ? '还没登录' :
      covered && covers(dayPack.frame_idle_spans) ? '没检测到程序在出画面' :
      covered && covers(dayPack.frame_unmeasured_spans) ? '设备在采集，未测到帧率' :
      covered && state?.state === 'ok' && !state.read_error && !state.error ?
        (sourceGap ? '这时没有可用的末次帧率' : '这分钟没测到末次帧率') :
      U.offline?.() ? U.offlineCardText() : !state || ['warming', 'computing'].includes(state.state) ? `帧率${U.waitWord}` :
        U.waitMissing(state.nextAt, state.gap || state.reason || '这分钟的帧率没读到', Boolean(state.read_error || state.error));
    return join(`卡顿时刻 ${time}`, reading);
  }
  function frameLine() {
    const idle24h = Boolean(data && analyzeWindowFrames(false).idle);
    const sourceAt = seconds(data?.fps?.sources_at);
    const frame = fpsLines(dayPack)[0];
    const latest = dayPack.series.find(s => s.id === frame?.id)?.points.findLast(([, v]) => finite(v))?.[0];
    const exactFrame = frame?.id === 'current' && sourceAt >= latest && sourceAt < latest + FRAME_MINUTE_SECONDS;
    const lastTime = cutoff(exactFrame ? sourceAt : latest);
    const label = exactFrame ? '最后一帧于' : frame?.id === 'low' ? '最低 1% 读到' : frame && `${frame.label}读到`;
    const fpsCutoff = readingLine('fps', idle24h || dayPack.series.length > 0);
    if (idle24h) return join(linkedReading(markedAt), fpsCutoff);
    const fpsBlock = block('fps');
    const noGameEmpty = !frame && history()?.played === false && !fpsBlock?.read_error && !fpsBlock?.error && fpsBlock?.state !== 'unavailable';
    return join(linkedReading(markedAt), fpsCutoff, lastTime && !fpsCutoff.endsWith(` ${lastTime}`) && `${label} ${lastTime}`,
      !frame && !noGameEmpty && (U.fieldText(fpsBlock?.gap || fpsBlock?.reason) || '这份整机记录没有帧率曲线'));
  }
  function groups() {
    const grafana = V.grafanaGroup(data?.grafana);
    const use = key => ({ sourceNotes: false, grafana, wait: data ? false : undefined,
      level: key === 'stutters' ? stutterLevel(data) : 'none' });
    const end = stutterCutoff();
    const stutterLine = end && `近 24 小时 · ${end}`;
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
    if (series.id === 'frametime') return { ...series, points: frametimePoints(series.points, FRAME_MINUTE_SECONDS) };
    if (series.unit !== 'FPS') return series;
    // 短暂恢复的零星出帧单独画点，包括 0；非游戏桌面偶发单分钟 0 暂停夹在正帧率间也断成独立点，游戏内 0 FPS 冻结照常相连。
    const gameSources = (data?.fps?.sources || []).filter(s => s.game_name)
      .map(s => [seconds(s.start), seconds(s.end)]);
    const isGameAt = t => sessions.some(g => inFront(g, t)) || gameSources.some(([a, b]) => a <= t && t < b);
    const breaks = [];
    for (let i = 0; i < series.points.length; i++) {
      const [t, v] = series.points[i];
      if (!finite(v)) continue;
      const prev = series.points[i - 1], next = series.points[i + 1];
      if (sparse.has(t) && (!finite(next?.[1]) || next[0] - t > FRAME_MINUTE_SECONDS)) breaks.push(t);
      if (v === 0 && !isGameAt(t) &&
          finite(prev?.[1]) && prev[1] > 0 && t - prev[0] <= FRAME_MINUTE_SECONDS &&
          finite(next?.[1]) && next[1] > 0 && next[0] - t <= FRAME_MINUTE_SECONDS) {
        breaks.push(t, next[0]);
      }
    }
    return { ...series, break_before: [...new Set(breaks)] };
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
      dayPack.framePlot = true;
      dayPack.frame_idle_spans = d?.jitter?.idle_spans;
      dayPack.frame_unmeasured_spans = d?.jitter?.unmeasured_spans;
      dayPack.exact_buckets = true;
      dayPack.confirmed_off_spans = d?.confirmed_off_spans;
      dayPack.sleep_spans = d?.sleep_spans;
      dayPack.usage = d?.usage;
      const bounds = [d?.fps, d?.frametime, d?.jitter].find(p => p?.series?.some(measured)) || d?.fps || d?.frametime || d?.jitter;
      if (bounds) { dayPack.from = bounds.from ?? bounds.window?.from; dayPack.to = bounds.to ?? bounds.window?.to; }
      const dayWinFrom = seconds(dayPack.from ?? d?.fps?.from ?? d?.window?.from);
      const dayWinTo = seconds(dayPack.to ?? d?.fps?.to ?? d?.window?.to);
      const dayGameSpans = finite(dayWinFrom) && finite(dayWinTo) && dayWinTo > dayWinFrom ? mergeIntervals([
        ...sessions.flatMap(g => activeSpans(g)),
        ...(d?.fps?.sources || []).filter(s => s?.game_name).map(s => [seconds(s.start), seconds(s.end)]),
      ].map(([a, b]) => [Math.max(dayWinFrom, a), Math.min(dayWinTo, b)])) : [];
      const sparse = sparseFrameMinutes(data?.fps?.sources || []);
      dayPack.series = filterOverlaySeries(
        dayPack.series.filter(s => frameIds.has(s.id) && measured(s)),
        d?.fps?.sources, d?.fps?.sources_window, FRAME_MINUTE_SECONDS, dayGameSpans
      ).filter(measured).map(s => ({ ...plotFrameSeries(s, sparse), from: dayPack.from, to: dayPack.to }));
      framePack = week ? applyWeekOverlayFilter(week.pack) : dayPack;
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
  function refreshGame() {
    renderHero();
    renderFpsContext(document.querySelector('[data-key="fps"] .grp__say'));
    syncFpsIdle?.();
  }
  window.Live.watch('computer/hardware', null, { data(d, meta) {
    hardwareRead = meta;
    hardwareStatus = d?.game_status || null;
    refreshGame();
  } });
})();
