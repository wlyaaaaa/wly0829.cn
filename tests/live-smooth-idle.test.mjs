import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const page = readFileSync(new URL('../site-v2/live/smooth/page.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../site-v2/live/smooth/index.html', import.meta.url), 'utf8');

function slice(from, to) {
  const a = page.indexOf(from), b = page.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `missing slice: ${from} .. ${to}`);
  return page.slice(a, b);
}

function mountIdleHelpers(initial = {}) {
  const fmtDate = iso => {
    const d = new Date(Date.parse(iso) + 8 * 3600 * 1000);
    return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  };
  const fmtTime = iso => {
    const d = new Date(Date.parse(iso) + 8 * 3600 * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };
  const U = {
    offline: () => false,
    sp: s => String(s ?? ''),
    programName: s => String(s ?? ''),
    you: () => '你',
    date: fmtDate,
    time: fmtTime,
    restoredHeaderPosition: () => false,
  };
  const code = `
    const finite = Number.isFinite;
    const measured = s => s?.points?.some(([, v]) => finite(v));
    const seconds = at => typeof at === 'number' ? at : Date.parse(at) / 1000;
    const iso = at => new Date(at * 1000).toISOString();
    const cutoff = at => {
      if (!finite(seconds(at))) return '';
      const stamp = iso(seconds(at));
      return U.time(stamp);
    };
    const hours = total => total < 60 ? \`\${Math.floor(total)} 秒\` :
      [total >= 3600 && \`\${Math.floor(total / 3600)} 小时\`, \`\${Math.floor(total / 60) % 60} 分\`].filter(Boolean).join(' ');
    const playedTitle = h => h?.game_name ? \`《\${U.sp(h.game_name)}》\` : '';
    const foregroundGap = () => '当时开着哪个程序、你在不在用，都没记到';
    const gapWords = text => text.replaceAll(/前台程序和用机记录都没采到|当时开着哪个程序、(?:你|本人)在不在用，都没记到/g, foregroundGap);
    const activeSpans = g => g?.active_spans ?? [[seconds(g?.start), seconds(g?.end)]];
    const sessionKey = row => JSON.stringify([row.game_name, row.start ?? row.end]);
    function durationText(span) {
      if (span < 1) return '不到 1 秒';
      const total = Math.round(span), rest = total % 60;
      return hours(total).replace(/ 分$/, ' 分钟') + (total >= 60 && rest ? \` \${rest} 秒\` : '');
    }
    const chips = [
      { key: 'fps', label: '帧率', unit: 'FPS', lines: [{ id: 'current' }, { id: 'average' }, { id: 'low' }] },
      { key: 'frametime', label: '每分钟最慢单帧', unit: 'ms', lines: [{ id: 'frametime' }] },
      { key: 'jitter', label: '帧时抖动', unit: 'ms', lines: [{ id: 'jitter' }] },
    ];
    const frameIds = new Set(['current', 'average', 'low', 'frametime', 'jitter']);
    const V = { blockData: d => d };
    ${slice('const wallpaper =', 'const method =')}
    ${slice('function uncoveredGapInfo()', 'const gapReasons =')}
    ${slice('function frametimePoints(', 'const fpsLines =')}
    let sessions = [];
    const gameStatus = () => data?.game_status || {};
    const history = () => gameStatus().history;
    ({
      setState(next) {
        data = next.data ?? null;
        dayPack = next.dayPack ?? null;
        week = next.week ?? null;
        sessions = next.sessions ?? [];
      },
      isDesktopOverlay,
      gameHistoryGap,
      idleGapSubtitle,
      filterOverlaySeries,
      analyzeWindowFrames,
      weekFrames,
    })
  `;
  const api = vm.runInNewContext(code, {
    U,
    window: { Live: { viewerKind: () => 'owner', clock: () => Date.now() } },
  });
  api.setState(initial);
  return api;
}

test('SMOOTH-IDLE-31: gameHistoryGap preserves 没打游戏 when unknown > 0 and deduplicates card subtitle', () => {
  const api = mountIdleHelpers();
  const t0 = Date.parse('2026-12-30T20:05:00Z') / 1000;
  const data = {
    summary: {
      game_recording_basis: 'foreground_or_usage',
      game_uncovered_spans: [[t0, t0 + 935]],
      game_uncovered_seconds: 935,
      game_uncovered_reason: '当时开着哪个程序、你在不在用，都没记到',
      game_unrecognized_seconds: 2,
    },
    game_status: { history: { played: null } },
  };
  api.setState({ data });

  const heroGap = api.gameHistoryGap(data.game_status.history, false);
  assert.match(heroGap, /^近 24 小时有记录的时间里没打游戏（另有不到 1 分钟认不出）/);
  assert.match(heroGap, /还有一段时间（04:05–04:20，15 分钟）当时开着哪个程序、你在不在用，都没记到/);

  const cardGap = api.idleGapSubtitle();
  assert.doesNotMatch(cardGap, /没打游戏/);
  assert.match(cardGap, /^另有 04:05–04:20（15 分钟）当时开着哪个程序、你在不在用，都没记到；不到 1 分钟认不出是不是游戏$/);

  data.summary.game_unrecognized_seconds = 0;
  assert.equal(api.idleGapSubtitle(), '另有 04:05–04:20（15 分钟）当时开着哪个程序、你在不在用，都没记到');

  data.summary.game_uncovered_spans = [];
  assert.equal(api.idleGapSubtitle(), '');
});

test('SMOOTH-IDLE-31: 24h and 7d symmetrically collapse desktop overlay noise and show latest game button', () => {
  const api = mountIdleHelpers();
  const to = Date.parse('2026-12-31T06:05:00+08:00') / 1000;
  const from24h = to - 86400;
  const from7d = to - 7 * 86400;
  const oldSession = {
    game_name: 'Frostpunk 2',
    start: from7d - 36000,
    end: from7d - 32000,
    seconds: 4000,
    session_id: 'old-1',
  };
  const overlaySources = [
    { start: from24h + 3600, end: from24h + 3621, process_name: 'quickclipboard.exe', fps: 14 },
    { start: from24h + 7200, end: from24h + 7202, process_name: 'pixpin.exe', fps: 22 },
    { start: from24h + 7300, end: from24h + 7305, process_name: 'clickshow.exe', fps: 7 },
    { start: from24h + 7400, end: from24h + 7401, process_name: 'dwm.exe', fps: 125 },
    { start: from24h + 7500, end: from24h + 7504, process_name: 'weixin.exe', fps: 24 },
    { start: from24h + 7600, end: from24h + 7625, process_name: 'baidunetdiskunite.exe', fps: 21 },
    { start: from24h + 7700, end: from24h + 7703, process_name: 'skydive.exe', fps: 80 },
    { start: from24h + 8000, end: from24h + 8600, process_name: 'wallpaper64.exe', fps: 120 },
  ];
  const rawSeries24h = [
    { id: 'current', points: [[from24h + 3600, 14], [from24h + 7200, 22], [from24h + 7400, 125]] },
    { id: 'frametime', points: [[from24h + 3600, 46]] },
  ];
  const filtered24h = api.filterOverlaySeries(
    rawSeries24h,
    overlaySources,
    { from: new Date(from24h * 1000).toISOString(), to: new Date(to * 1000).toISOString() },
    60,
    []
  );
  assert.equal(filtered24h.every(s => s.points.every(([, v]) => v === null)), true);

  const data = {
    fps: {
      from: new Date(from24h * 1000).toISOString(),
      to: new Date(to * 1000).toISOString(),
      state: 'ok',
      sources: overlaySources,
      sources_window: { from: new Date(from24h * 1000).toISOString(), to: new Date(to * 1000).toISOString() },
    },
    game_status: {
      foreground: { process_name: 'Antigravity.exe', classification: 'non_game', active: true },
      history: { played: null, latest_session: oldSession, sessions: [oldSession] },
    },
  };
  const weekPack = api.weekFrames({
    fps: {
      from: new Date(from7d * 1000).toISOString(),
      to: new Date(to * 1000).toISOString(),
      bucket_seconds: 300,
      state: 'ok',
      sources: overlaySources,
      sources_window: { from: new Date(from24h * 1000).toISOString(), to: new Date(to * 1000).toISOString() },
      series: [
        { id: 'current', points: [[from7d + 3600, 1.9], [from7d + 3900, 128], [from7d + 4200, 1.8]] },
        { id: 'average', points: [[from7d + 3600, 59], [from7d + 3900, 102], [from7d + 4200, 162]] },
        { id: 'low', points: [[from7d + 3600, 0.7], [from7d + 3900, 1.9], [from7d + 4200, 26]] },
      ],
    },
  });

  api.setState({
    data,
    dayPack: { from: data.fps.from, to: data.fps.to, series: filtered24h },
    week: { loaded: true, pack: weekPack },
    sessions: [oldSession],
  });

  const res24 = api.analyzeWindowFrames(false);
  assert.equal(res24.idle, true);
  assert.equal(res24.title, '近 24 小时没打游戏，不画帧率曲线');
  assert.equal(res24.buttonLabel, '看最近一场游戏：《Frostpunk 2》');

  const res7d = api.analyzeWindowFrames(true);
  assert.equal(res7d.idle, true);
  assert.equal(res7d.title, '近 7 天没打游戏，不画帧率曲线');
  assert.equal(res7d.buttonLabel, '看最近一场游戏：《Frostpunk 2》');

  // Without historical sessions, omit the jump button.
  data.game_status.history.latest_session = null;
  api.setState({ data, dayPack: { from: data.fps.from, to: data.fps.to, series: [] }, week: { loaded: true, pack: weekPack }, sessions: [] });
  assert.equal(api.analyzeWindowFrames(false).buttonLabel, '');
  assert.equal(api.analyzeWindowFrames(true).buttonLabel, '');
});

test('SMOOTH-IDLE-31: brief game open (<2m in 24h / <5m in 7d) stays compact with honest copy; real play and 3DMark expand', () => {
  const api = mountIdleHelpers();
  const to = Date.parse('2026-12-31T06:05:00+08:00') / 1000;
  const from24h = to - 86400;
  const from7d = to - 7 * 86400;

  // Case A: 35-second brief game open in 24h
  const briefSession = {
    game_name: 'Cyberpunk 2077',
    start: to - 1800,
    end: to - 1765,
    seconds: 35,
    session_id: 'brief-1',
  };
  const briefData = {
    fps: {
      from: new Date(from24h * 1000).toISOString(),
      to: new Date(to * 1000).toISOString(),
      state: 'ok',
      sources: [{ start: briefSession.start, end: briefSession.end, process_name: 'Cyberpunk2077.exe', game_name: 'Cyberpunk 2077', fps: 95 }],
      sources_window: { from: new Date(from24h * 1000).toISOString(), to: new Date(to * 1000).toISOString() },
    },
    game_status: {
      foreground: { process_name: 'Antigravity.exe', classification: 'non_game', active: true },
      history: { played: true, game_name: 'Cyberpunk 2077', seconds: 35, latest_session: briefSession, sessions: [briefSession] },
    },
  };
  const briefBucket = Math.floor(briefSession.start / 60) * 60;
  api.setState({
    data: briefData,
    dayPack: {
      from: briefData.fps.from,
      to: briefData.fps.to,
      series: [{ id: 'average', points: [[briefBucket, 95]] }],
    },
    week: {
      loaded: true,
      pack: {
        from: new Date(from7d * 1000).toISOString(),
        to: new Date(to * 1000).toISOString(),
        bucket_seconds: 300,
        fps_block: { state: 'ok' },
        series: [{ id: 'average', points: [[Math.floor(briefSession.start / 300) * 300, 95]] }],
      },
    },
    sessions: [briefSession],
  });
  const brief24 = api.analyzeWindowFrames(false);
  assert.equal(brief24.idle, true);
  assert.equal(brief24.title, '近 24 小时仅短暂打开过《Cyberpunk 2077》（共 35 秒），点数太少不展开全天帧率图');
  assert.equal(brief24.buttonLabel, '看最近一场游戏：《Cyberpunk 2077》');

  const brief7d = api.analyzeWindowFrames(true);
  assert.equal(brief7d.idle, true);
  assert.equal(brief7d.title, '近 7 天仅短暂打开过《Cyberpunk 2077》（共 35 秒），点数太少不展开近 7 天帧率图');

  // Case B: 3-minute game -> expands 24h (>= 2m & >= 2 buckets), stays compact in 7d (< 5m)
  const shortSession = {
    game_name: 'Frostpunk 2',
    start: to - 3600,
    end: to - 3420,
    seconds: 180,
    session_id: 'short-3m',
  };
  const s0 = Math.floor(shortSession.start / 60) * 60;
  api.setState({
    data: {
      ...briefData,
      fps: {
        ...briefData.fps,
        sources: [{ start: shortSession.start, end: shortSession.end, process_name: 'Frostpunk2.exe', game_name: 'Frostpunk 2', fps: 112 }],
      },
      game_status: {
        foreground: { process_name: 'Antigravity.exe', classification: 'non_game', active: true },
        history: { played: true, game_name: 'Frostpunk 2', seconds: 180, latest_session: shortSession, sessions: [shortSession] },
      },
    },
    dayPack: {
      from: briefData.fps.from,
      to: briefData.fps.to,
      series: [{ id: 'average', points: [[s0, 110], [s0 + 60, 112], [s0 + 120, 115]] }],
    },
    week: {
      loaded: true,
      pack: {
        from: new Date(from7d * 1000).toISOString(),
        to: new Date(to * 1000).toISOString(),
        bucket_seconds: 300,
        fps_block: { state: 'ok' },
        series: [{ id: 'average', points: [[Math.floor(shortSession.start / 300) * 300, 112]] }],
      },
    },
    sessions: [shortSession],
  });
  assert.equal(api.analyzeWindowFrames(false).idle, false);
  const short7d = api.analyzeWindowFrames(true);
  assert.equal(short7d.idle, true);
  assert.match(short7d.title, /近 7 天仅短暂打开过《Frostpunk 2》（共 3 分钟）/);

  // Case C: 10-minute sustained 3DMark benchmark (non-game) expands both 24h and 7d
  const benchStart = to - 7200;
  const benchEnd = benchStart + 600;
  const b0 = Math.floor(benchStart / 60) * 60;
  const b7 = Math.floor((from7d + 86400) / 300) * 300;
  api.setState({
    data: {
      fps: {
        from: new Date(from24h * 1000).toISOString(),
        to: new Date(to * 1000).toISOString(),
        state: 'ok',
        sources: [{ start: benchStart, end: benchEnd, process_name: '3DMarkTimeSpy.exe', fps: 145 }],
        sources_window: { from: new Date(from24h * 1000).toISOString(), to: new Date(to * 1000).toISOString() },
      },
      game_status: {
        foreground: { process_name: 'Antigravity.exe', classification: 'non_game', active: true },
        history: { played: false, sessions: [] },
      },
    },
    dayPack: {
      from: briefData.fps.from,
      to: briefData.fps.to,
      series: [{ id: 'average', points: Array.from({ length: 10 }, (_, i) => [b0 + i * 60, 145]) }],
    },
    week: {
      loaded: true,
      pack: {
        from: new Date(from7d * 1000).toISOString(),
        to: new Date(to * 1000).toISOString(),
        bucket_seconds: 300,
        fps_block: { state: 'ok' },
        series: [
          { id: 'current', points: [[b7, 142], [b7 + 300, 144]] },
          { id: 'average', points: [[b7, 145], [b7 + 300, 146]] },
          { id: 'low', points: [[b7, 118], [b7 + 300, 120]] },
        ],
      },
    },
    sessions: [],
  });
  assert.equal(api.analyzeWindowFrames(false).idle, false);
  assert.equal(api.analyzeWindowFrames(true).idle, false);

  // Sanity check CSS hooks exist
  assert.match(html, /\.smooth-idle-card\s*\{/);
  assert.match(html, /--idle-inset-right/);
});
