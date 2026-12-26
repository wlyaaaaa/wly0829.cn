import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import vm from 'node:vm';

const src = readFileSync(new URL('../site-v2/live/agents/hours.js', import.meta.url), 'utf8');
function load(search = '') {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), bj = at => new Date(Date.parse(at) + 8 * 3600000);
  const LiveTape = { HOSTS: [{ id: 'claude', name: 'Claude', color: '#e8913f' }, { id: 'codex', name: 'Codex', color: '#16a6c4' }, { id: 'antigravity', name: 'Antigravity', color: '#7a63e8' }],
    known: v => typeof v === 'number' && Number.isFinite(v), day: at => bj(at).toISOString().slice(5, 10), clock: at => bj(at).toISOString().slice(11, 16),
    when: at => LiveTape.clock(at),
    int: n => String(Math.round(n)), dec: n => String(Math.round(n * 10) / 10), niceMax: v => v <= 1 ? 1 : v <= 2 ? 2 : v <= 2.5 ? 2.5 : v <= 5 ? 5 : 10, count() {} };
  const window = { LiveTape, LiveUI: { esc, waitMissing: () => '没读到' }, LiveWait: { againMarksHtml: h => h } };
  vm.runInContext(src, vm.createContext({ window, document: { addEventListener() {}, getElementById: () => null }, location: { search }, URLSearchParams, Date, Math, Number, String, Array, Object, Set }));
  return window.AgentsHours;
}
const slot = (c, s, a, u = 0, m = 0, r = 0) => ({ conversation: c, subagent: s, automatic: a, unclassified: u, missing: m, in_progress: r });
const mk = (t, c, s, a, r = 0, m = 0) => ({ actual_minutes: t, in_progress: r, missing_timing: m, by_activity: { conversation: { actual_minutes: c }, subagent: { actual_minutes: s }, automatic: { actual_minutes: a } } });
const sample = () => ({ work_stats: { today: { activity: { periods: {
  all: { as_of: '2026-12-12T00:53:00+08:00', window_start: '2026-11-16T00:00:00+08:00', earliest_record_at: '2026-11-16T19:49:00+08:00', hosts: { claude: mk(null, null, 6.6, 0), codex: mk(120, 60, 60, 0), antigravity: mk(0, 0, 0, 0) }, total: mk(126.6, 60, 66.6, 0) },
  today: { date: '2026-12-12', as_of: '2026-12-12T14:25:00+08:00', window_start: '2026-12-12T00:00:00+08:00', hosts: { claude: mk(null, null, null, null), codex: mk(157.41, 87.61, 59.75, 10.06, 2, 1), antigravity: mk(17.91, 8.02, 9.89, null) }, total: mk(175.32, 95.63, 69.64, 10.06, 2, 1),
    hourly: { hours: 24, current_hour: 14, host_coverage: { claude: 'missing', codex: 'partial', antigravity: 'ok' }, hosts: { claude: Array(24).fill(null),
      codex: Array.from({ length: 24 }, (_, i) => i > 14 ? null : i === 7 ? slot(12, 0, 0, null, 1, 0) : i === 14 ? slot(30, 18, 0, null, 0, 2) : slot(0, 0, null, null)),
      antigravity: Array.from({ length: 24 }, (_, i) => i > 14 ? null : i === 0 ? slot(8.02, 9.89, 0, 0) : slot(0, 0, 0, 0)) } } },
  yesterday: { date: '2026-12-11', as_of: '2026-12-12T00:00:00+08:00', window_start: '2026-12-11T00:00:00+08:00', hosts: { claude: mk(0, 0, 0, 0), codex: mk(60, 60, 0, 0), antigravity: mk(0, 0, 0, 0) }, total: mk(60, 60, 0, 0),
    hourly: { hours: 24, current_hour: null, host_coverage: { claude: 'ok', codex: 'ok', antigravity: 'ok' },
      hosts: { claude: Array.from({ length: 24 }, () => slot(0, 0, 0, 0)), codex: Array.from({ length: 24 }, (_, i) => i === 23 ? slot(60, 0, 0, 0) : slot(0, 0, 0, 0)), antigravity: Array.from({ length: 24 }, () => slot(0, 0, 0, 0)) } } },
} } } } });

test('没分出类区分分项已对齐、确实缺来源和缺起止时刻', () => {
  const data = sample(), all = data.work_stats.today.activity.periods.all;
  all.history_through = '2026-12-01';
  all.hosts.claude = { ...mk(6, 0, 0, 0), unclassified_minutes: 6 };
  all.hosts.codex.unclassified_minutes = null;
  all.hosts.antigravity.unclassified_minutes = 0;
  const row = () => load().html(data, 'public').match(/没分出类<\/th>(.*?)<\/tr>/)[1];
  assert.match(row(), /0\.1<\/td><td class="">0<\/td><td class="">0<\/td>/);
  all.source_gaps = [{ source: '历史工时' }];
  assert.doesNotMatch(row(), /没读到/);
  all.hosts.codex = mk(null, null, null, null);
  assert.match(row(), /没读到/);
  all.hosts.codex.unclassified_missing_timing = 1;
  assert.match(row(), /1 段起止时间没记全/);
});

test('默认全部且保留已证 0 与部分已知分项；今天/昨天图2、单家筛选与旧回包降级准确', () => {
  const all = load().html(sample(), 'public');
  assert.match(all, /data-hperiod="all" aria-pressed="true"/); assert.match(all, /Antigravity 0 小时/);
  assert.match(all, /<td[^>]*>0\.1<\/td><td[^>]*>1\.0<\/td><td[^>]*>0<\/td>/); assert.match(all, /<td[^>]*>0<\/td><td[^>]*>0<\/td><td[^>]*>0<\/td><td class="is-all">0<\/td>/);
  const td = load('?hours=today').html(sample(), 'public'), one = load('?hours=today').html(sample(), 'public', { only: 'antigravity' });
  assert.match(td, /data-hperiod="today" aria-pressed="true".*ag-h24-now[^>]*><span>截至 14:25<\/span>/s);
  assert.match(td, /has-gap[^>]*data-h24="7".*is-current" data-h24="14".*ag-h24-peak.*is-future" data-h24="15"/s);
  assert.match(td, /is-partial has-part" data-h24="2"/);
  assert.match(td, /<td[^>]*>0\.1<\/td>[\s\S]*?<td[^>]*>0\.2<\/td>[\s\S]*?<td[^>]*><span class="tp-fog">没记录<\/span><\/td>/);
  assert.equal((td.match(/data-h24="/g) || []).length, 24);
  assert.match(td, /ag-h24-legend.*data-pick="claude".*data-pick="codex".*data-pick="antigravity"/s);
  assert.match(one, /data-h24="0".*?ag-h24-bar[^>]*><i [^>]*data-kind="conversation"[^>]*><\/i><i [^>]*data-kind="subagent"/s);
  assert.doesNotMatch(one, /ag-h24-legend[^<]*<button/);
  const yd = load('?hours=yesterday').html(sample(), 'public');
  assert.match(yd, /昨日 12-11 · 00:00–24:00[\s\S]*is-zero" data-h24="0"/); assert.doesNotMatch(yd, /ag-h24-now|今天未到时段/);
  const old = sample(); delete old.work_stats.today.activity.periods.today.hourly; delete old.work_stats.today.activity.periods.yesterday;
  assert.match(load('?hours=today').html(old, 'public'), /还没收到逐小时明细.*今天汇总/); assert.match(load('?hours=yesterday').html(old, 'public'), /昨天的工时这一轮后台还没送来/);
  const p0 = sample(); p0.work_stats.today.activity.periods.today.hourly.hosts.codex[0] = slot(0, 0, 0, null); p0.work_stats.today.activity.periods.today.hourly.hosts.codex[1] = null;
  const cx = load('?hours=today').html(p0, 'public', { only: 'codex' }); assert.match(cx, /is-zero" data-h24="0"[\s\S]*is-missing has-gap" data-h24="1"/);
  assert.match(cx, /今天 Codex .*?Codex\s*的工时只记到一部分/s);
  assert.match(td, /Claude\s*的分时记录没读到.*Codex\s*的工时只记到一部分.*07:00–08:00/s);
});
