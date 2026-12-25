import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function section(file, start, end, name, env = {}) {
  const js = readFileSync(new URL('../site-v2/live/' + file, import.meta.url), 'utf8');
  const a = js.indexOf(start), b = js.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return vm.runInNewContext(js.slice(a, b) + '\n' + name, env);
}

test('emerald wallpaper buttons and links restore exactly one preview per image and one bubble card', () => {
  const row = (url, link = false) => {
    const classes = new Set();
    return {
      classList: { contains: s => classes.has(s), add: (...c) => c.forEach(x => classes.add(x)) },
      querySelector(s) {
        if (s === '.pp-wallpaper') return this.thumb;
        if (link) return s === '.acts a' ? { pathname: url } : null;
        return s.includes('data-artifact-image') ? { dataset: { artifactImage: url } } : null;
      },
      insertAdjacentHTML(_, html) { this.thumb = (this.thumb || '') + html; }
    };
  };
  const rows = [row('/a/emerald-elf-1440x3200.png?raw=1'), row('/verdant-rain-4k.png'), row('/other.png')];
  let bubbles = '';
  const list = { querySelectorAll: () => rows, classList: { toggle() {} },
    querySelector: () => bubbles, insertAdjacentHTML: (_, html) => bubbles += html };
  const board = { querySelector: s => s.includes('.rows') ? list : null };
  const paint = section('project/personal-projects.js', 'const desktopThumb', 'const columns =', 'wallpaperRows', { observeImages() {} });
  paint(board); paint(board);
  assert.equal(bubbles.match(/泡泡屏保 · 画面/g).length, 1);
  assert.equal(rows[0].thumb.match(/mobile-thumb/g).length, 1);
  assert.match(rows[1].thumb, /desktop-thumb/);
  assert.equal(rows[2].thumb, undefined);
  rows[1] = row('/verdant-rain-4k.png', true);
  paint(board);
  assert.match(rows[1].thumb, /desktop-thumb/);
});

test('phone network history uses the reading time even when the PC is online', () => {
  const phone = { state: 'offline' }, reading = { at: '2026-01-01T19:11:00+08:00', refresh_seconds: 60 };
  const history = section('phone/page.js', 'function networkHistory', 'function paintNetworkHead', 'networkHistory',
    { phone, pcOffline: () => false, U: { isStale: m => m?.q === 'stale' }, readingStamp: t => t?.slice(11, 16),
      Date: { parse: Date.parse, now: () => Date.parse('2026-01-01T23:11:00+08:00') } });
  assert.equal(history(reading), '19:11 最后记录');
  phone.state = 'online';
  assert.match(history(reading), /最后记录/);
  reading.at = '2026-01-01T23:10:00+08:00';
  assert.equal(history(reading), '');
  assert.match(history({ ...reading, q: 'stale' }), /最后记录/);
});

test('midnight counts follow the finished list; separate jobs keep their own date', () => {
  const rows = [{ id: 'translator', finished_runs: 8 }, { id: 'excerpt', finished_runs: 149 }];
  const labels = section('batch-home.js', 'function homeRoundLabels', 'function homeAutomation', 'homeRoundLabels',
    { R: { timed: t => Number.isFinite(Date.parse(t)) }, dayStart: t => t.slice(0, 10),
      U: { date: t => t.slice(5, 10) }, URLSearchParams });
  const now = '2026-12-24T00:02:00+08:00', old = '2026-12-23T23:59:00+08:00';
  const zero = labels({ finished: 0, runs: [] }, rows, now, old);
  assert.equal(zero(rows[0]), '');
  assert.equal(zero(rows[1]), '12-23 另计 149 轮');
  const one = labels({ finished: 1, runs: [{ at: now, href: '/live/automation/?type=translator&run=1' }] }, rows, now, old);
  assert.equal(one(rows[0]), '1 轮');
});

test('backup explanation can already cover both drives', () => {
  const both = 'G 盘有新版，H 盘仍是旧版。冷备正在运行，等这轮同步结果。';
  const cells = { g: { state: 'complete', label: '齐了' }, h: { state: 'gap', label: both } };
  const qualify = section('backups/page.js', 'function qualify', 'const disclose', 'qualify', {
    names: { g: 'G 盘', h: 'H 盘' },
    BAD: ['stale', 'gap', 'mostly', 'partial', 'failed'],
    cellOf: (_, k) => cells[k],
    hMedia: () => false,
    hSkipped: () => false,
    D: { backupFailureReason: () => '' },
    stamp: () => '',
    copyNotChecked: '这次没核对成',
    emptyWord: () => false,
    U: { fieldText: String, fieldHtml: String },
    viewer: 'public',
    protection: () => 'gap',
    retiredG: () => false,
    hasBackupProblem: () => true,
    esc: String,
  });
  const group = { members: [{}] };
  assert.equal(qualify(group, { id: 'x' }, {}).reason, both);
  cells.h.label = '有缺';
  assert.equal(qualify(group, { id: 'x' }, {}).reason, 'H 盘有缺');
});

test('closed items add a unit only to a number, including zero', () => {
  const quantity = section('l1.js', 'function needsQuantity', 'function waitingCount', 'needsQuantity',
    { quantity: (d, key) => d.q === 'warming' ? '加载中' : d[key] ?? '正在读' });
  const summary = d => quantity('近 7 天下去的', d, 'closed7', '条');
  assert.equal(quantity('要你知道', {}, 'know', '件'), '要你知道：正在读');
  assert.equal(summary({ q: 'warming', closed7: 0 }), '近 7 天下去的：加载中');
  assert.equal(summary({}), '近 7 天下去的：正在读');
  assert.equal(summary({ closed7: 0 }), '近 7 天下去的 0 条');
});
