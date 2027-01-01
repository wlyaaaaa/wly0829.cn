import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function loadComputerDraw10() {
  const ctx = {
    window: {
      Live: { clock: () => '2026-12-30T16:25:00+08:00' },
      LiveUI: {
        esc: s => String(s ?? ''),
        date: () => '12-30',
        time: iso => String(iso || '').slice(11, 16),
        archiveStamp: iso => (iso ? String(iso).slice(11, 16) : ''),
        offline: () => false,
        offlineCardText: () => '断线',
        isStale: () => false,
        sp: s => String(s ?? ''),
        you: v => (v === 'owner' ? '你' : '本人'),
        addressed: (s, v) => (v === 'owner' ? s : s.replaceAll('你', '本人')),
        nowrap: s => String(s ?? ''),
        waitMissing: (_n, msg) => msg || '待补',
        fieldHtml: v => String(v ?? ''),
        status: ({ level }) => ({ lamp: `<i data-lamp="${level}"></i>` }),
        visitorHiddenTag: (what, why, viewer, label = '访客看不到') =>
          viewer === 'owner' ? `<span class="tag" title="${label}">${label}</span>` : '',
      },
    },
    Date,
    Number,
    Math,
    Array,
    Object,
    String,
    RegExp,
  };
  vm.runInNewContext(read('site-v2/live/computer/draw10.js'), ctx);
  return ctx.window.ComputerDraw10;
}

test('Wave 8.2: public /live/computer/ shows full 账号和余额 card with masked balance_yuan only', () => {
  const D = loadComputerDraw10();
  const payload = {
    site_logins: {
      refresh_seconds: 604800,
      items: [
        { id: 'nowcoder', name: '牛客', status: 'authenticated', checked_at: '2026-12-28T00:30:00+08:00' },
        { id: 'boss', name: 'BOSS直聘', status: 'authenticated', checked_at: '2026-12-27T23:34:00+08:00' },
      ],
    },
    balances: {
      aliyun: {
        balance_yuan: null,
        balance_hidden: true,
        threshold_yuan: 10,
        low_balance: false,
        at: '2026-12-30T16:20:00+08:00',
        refresh_seconds: 600,
        stale_after: 600,
        q: 'ok',
        costs: { month_spend_yuan: 36.13, at: '2026-12-30T16:00:00+08:00', q: 'ok' },
      },
      deepseek: {
        balance_yuan: null,
        balance_hidden: true,
        threshold_yuan: 4,
        low_balance: false,
        at: '2026-12-30T16:20:00+08:00',
        refresh_seconds: 600,
        stale_after: 600,
        q: 'ok',
      },
    },
  };
  const pub = D.accounts(payload, 'public', '/live/items/#do', '缺失');
  assert.equal(pub.name, '账号和余额');
  assert.match(pub.line, /余额都够/);
  assert.match(pub.content, /牛客/);
  assert.match(pub.content, /BOSS直聘/);
  assert.match(pub.content, /阿里云/);
  assert.match(pub.content, /DeepSeek/);
  assert.match(pub.content, /余额够/);
  assert.match(pub.content, /本月花了 36\.13 元/);
  assert.match(pub.content, /余额每 10 分钟查一次/);
  assert.doesNotMatch(pub.content, /42\.98|13\.20|具体余额访客看不到/);

  const ownerPayload = structuredClone(payload);
  ownerPayload.balances.aliyun.balance_yuan = 42.98;
  ownerPayload.balances.aliyun.balance_hidden = false;
  ownerPayload.balances.aliyun.costs.days_remaining_rounded = 57;
  ownerPayload.balances.deepseek.balance_yuan = 13.2;
  ownerPayload.balances.deepseek.balance_hidden = false;
  const own = D.accounts(ownerPayload, 'owner', '/live/items/#do', '缺失');
  assert.equal(own.name, '账号和余额');
  assert.match(own.content, /剩 42\.98 元/);
  assert.match(own.content, /够用约 57 天/);
  assert.match(own.content, /剩 13\.20 元/);
  assert.match(own.content, /具体余额访客看不到/);
  assert.match(own.content, /平时不自动重登/);
  assert.match(own.content, /GitHub 客户端失效另行提醒/);
  assert.match(pub.content, /本人顺手登录后自动撤下/);

  // Stale login items must degrade to gray "上次：已登录" instead of staying bright green
  const stalePayload = structuredClone(payload);
  stalePayload.site_logins.stale_after = 691200;
  stalePayload.site_logins.q = 'stale';
  stalePayload.site_logins.items = [
    { id: 'nowcoder', name: '牛客', status: 'authenticated', checked_at: '2026-12-10T00:30:00+08:00', stale: true },
    { id: 'boss', name: 'BOSS直聘', status: 'authenticated', checked_at: '2026-12-10T00:31:00+08:00' },
  ];
  const staleOut = D.accounts(stalePayload, 'owner', '/live/items/#do', '缺失');
  assert.equal(staleOut.level, 'yellow');
  assert.match(staleOut.line, /2 个待重查/);
  assert.doesNotMatch(staleOut.line, /都登着/);
  assert.match(staleOut.content, /上次检查/);
  assert.match(staleOut.content, /data-level="gray"/);
  assert.match(staleOut.content, /上次：已登录/);
});

test('Wave 8.2: frontend un-hides security issue text, external readings, patrol receipt, and translator project name', () => {
  assert.doesNotMatch(read('site-v2/live/security/page.js'), /viewer\(\)\s*===\s*'owner'\s*&&\s*U\.sp\(d\?\.source_record_issue_text\)/);
  assert.doesNotMatch(read('site-v2/live/project/site-readings.js'), /viewer\s*===\s*'owner'\s*\?\s*externalReadings/);
  assert.doesNotMatch(read('site-v2/live/automation/runs.js'), /viewer\s*===\s*'owner'\s*\?\s*\{\s*checks:/);
  assert.doesNotMatch(read('site-v2/live/automation/run/run.js'), /function patrolReceipt\(receipt\)\s*\{\s*if\s*\(viewer\s*!==\s*'owner'\)/);
  assert.doesNotMatch(read('site-v2/live/automation/category/page.js'), /const project\s*=\s*viewer\s*===\s*'owner'/);
});

test('ComputerDraw10.official merges healthy providers into one clear pill and expands abnormal providers cleanly', () => {
  const D = loadComputerDraw10();
  const now = '2026-12-30T16:25:00+08:00';

  // 1. All healthy with identical timestamp -> single pill, single timestamp, clear subject
  const sameTime = D.official({
    external: {
      official_status: [
        { id: 'claude', name: 'Claude', state: 'none', at: '2026-12-30T16:20:00+08:00', stale_after: 1800 },
        { id: 'openai', name: 'OpenAI', state: 'none', at: '2026-12-30T16:20:00+08:00', stale_after: 1800 },
      ],
    },
  }, 'public', now);
  assert.match(sameTime, /data-state="ok"/);
  assert.match(sameTime, /厂商官方服务器正常（Claude、OpenAI 状态页）/);
  assert.equal((sameTime.match(/12-30 16:20/g) || []).length, 1);
  assert.doesNotMatch(sameTime, /截至/);

  // 2. All healthy with slightly different timestamps -> single pill with earliest "截至 ..."
  const diffTime = D.official({
    external: {
      official_status: [
        { id: 'claude', name: 'Claude', state: 'none', at: '2026-12-30T16:22:00+08:00', stale_after: 1800 },
        { id: 'openai', name: 'OpenAI', state: 'none', at: '2026-12-30T16:18:00+08:00', stale_after: 1800 },
      ],
    },
  }, 'public', now);
  assert.match(diffTime, /厂商官方服务器正常（Claude、OpenAI 状态页）/);
  assert.match(diffTime, /截至 12-30 16:18/);
  assert.doesNotMatch(diffTime, /16:22/);

  // 3. One provider abnormal with incident, other healthy -> abnormal expanded + original collapsible, healthy quiet line
  const oneBad = D.official({
    external: {
      official_status: [
        {
          id: 'claude',
          name: 'Claude',
          state: 'minor',
          at: '2026-12-30T16:20:00+08:00',
          stale_after: 1800,
          incidents: [
            {
              summary_zh: '部分 API 请求报错率升高',
              title: 'Elevated error rates on Claude API',
              announced_at: '2026-12-30T16:15:00+08:00',
            },
          ],
        },
        { id: 'openai', name: 'OpenAI', state: 'none', at: '2026-12-30T16:20:00+08:00', stale_after: 1800 },
      ],
    },
  }, 'public', now);
  assert.match(oneBad, /data-state="alert"/);
  assert.match(oneBad, /computer-official__alert" data-tone="amber"/);
  assert.match(oneBad, /Claude 官网状态页/);
  assert.match(oneBad, /部分服务异常/);
  assert.match(oneBad, /部分 API 请求报错率升高/);
  assert.match(oneBad, /<summary class="more">官方原文<\/summary>Elevated error rates on Claude API/);
  assert.match(oneBad, /computer-official__quiet/);
  assert.match(oneBad, /其余官方服务器正常（OpenAI 状态页）/);

  // 4. Refresh error on one provider -> expanded with failure reason, healthy remains quiet
  const failed = D.official({
    external: {
      official_status: [
        {
          id: 'claude',
          name: 'Claude',
          state: 'none',
          at: '2026-12-30T15:00:00+08:00',
          refresh_attempted_at: '2026-12-30T16:24:00+08:00',
          refresh_error: 'TLS timeout',
        },
        { id: 'openai', name: 'OpenAI', state: 'none', at: '2026-12-30T16:20:00+08:00', stale_after: 1800 },
      ],
    },
  }, 'public', now);
  assert.match(failed, /Claude 官网状态页/);
  assert.match(failed, /查询失败/);
  assert.match(failed, /连不上官方状态页/);
  assert.match(failed, /其余官方服务器正常（OpenAI 状态页）/);

  // 5. Stale provider without refresh_error -> expanded with gray tone and cutoff
  const stale = D.official({
    external: {
      official_status: [
        { id: 'claude', name: 'Claude', state: 'none', at: '2026-12-30T12:00:00+08:00', stale_after: 1800 },
      ],
    },
  }, 'public', now);
  assert.match(stale, /data-tone="gray"/);
  assert.match(stale, /上次：运行正常/);
  assert.match(stale, /computer-net-cutoff/);
});
