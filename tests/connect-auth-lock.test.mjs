import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { dailyLimits, durationMinutes, grantResultNeedsQuery, reductionFailureResult } from '../app/computer-access-model.js';

const source = await readFile(new URL('../site-v2/first-layer/connect-auth/demo/auth.js', import.meta.url), 'utf8');
function setup(owner = false) {
  const calls = [], messages = [], receipts = [], failures = [];
  const context = vm.createContext({
    local: false, busy: false, pending: null, disconnected: false, fresh: () => true,
    state: owner ? { state_version: 'v1', personal_data: { state: 'unlocked' } } : { personal_data: { state: 'private' } },
    meta: { viewer: { kind: owner ? 'owner' : 'public' } }, fields: { pd: 'personal_data', ur: 'unrestricted' }, kinds: { pd: 'personal-data', ur: 'unrestricted' },
    lockIds: {}, deals: { pd: { sync() {} }, ur: { sync() {} } }, base: '', actionSequence: 0, clock: () => 123,
    cooldownUntil: 0, cooldownRead: null, openKey: null,
    requestId: () => `request-${calls.length}`, localStorage: { getItem: () => owner ? 'device' : null },
    refreshAccess() {}, window: { TrustModal: { show() { throw Error('unexpected modal'); } } },
    remember(value) { context.pending = value; }, render() {}, setOpen() {},
    message: text => messages.push(text), receipt(value) { receipts.push(value); context.pending = null; },
    begin() {}, waiting() {}, failed: (_key, text) => failures.push(text),
    recovery: { start() {} }, errorMessages: {}, untilText: String,
    reductionFailureResult: error => ({ state: 'failed', error: error.data.error }),
    apiRequest: async (_base, path, options) => {
      if (path === '/requests/cooldown') return { cooldown_until_unix: context.sourceCooldown || 0 };
      calls.push({ path, ...JSON.parse(JSON.stringify(options)) });
      if (context.failure) throw { data: { error: context.failure } };
      if (context.required) { context.required = false; throw { data: { error: 'public_totp_required' } }; }
      return context.response || { status: 'pass', state: 'succeeded', action: 'personal-data', personal_data: { state: 'locked' } }; },
  });
  vm.runInContext(source.slice(source.indexOf('  const lockMessages'), source.indexOf('  function message')), context);
  vm.runInContext(source.slice(source.indexOf('  function openLock'), source.indexOf('  const recovery =')), context);
  return { context, calls, messages, receipts, failures };
}

function remoteSetup(owner) {
  const result = setup(owner), { context: c, calls, messages } = result;
  const stored = new Map(), celebrated = [];
  Object.assign(c, {
    durationMinutes, reductionFailureResult, grantResultNeedsQuery, needsQuery: grantResultNeedsQuery,
    errorMessages: dailyLimits, remoteNames: { uu: '网易 UU', todesk: 'ToDesk' },
    lastGood: { owner: {}, public: {} }, remoteChoice: null, remoteBusyTarget: null, shown: null,
    rememberReading() {}, cancelling: false, recheckLater() {}, celebrate: keys => celebrated.push(...keys),
    toast: (ok, text) => messages.push({ ok, text }), storageKey: 'pending',
    sessionStorage: { setItem: (k, v) => stored.set(k, JSON.parse(v)), removeItem: k => stored.delete(k) },
    apiRequest: async (_, path, options = {}) => {
      calls.push({ path, ...JSON.parse(JSON.stringify(options)) });
      if (c.error) throw c.error;
      return c.response;
    },
  });
  c.state.policy = { actions: { remote_control: true } };
  c.state.remote_control = { targets: { uu: { state: 'stopped' }, todesk: { state: 'running' } } };
  for (const [start, end] of [['function remember(', 'function receipt('], ['async function query(', 'function canRetryPending('],
    ['function validRemote(', 'function pointRemote('], ['async function sendRemote(', 'const offlineNote =']])
    vm.runInContext(source.slice(source.indexOf('  ' + start), source.indexOf('  ' + end)), c);
  return { ...result, stored, celebrated };
}

test('remote fallback keeps each original reading separate by target and viewer and never enables start', () => {
  const { context: c } = remoteSetup(true);
  c.targets = ['uu', 'todesk'];
  vm.runInContext(source.slice(source.indexOf('  const noReading ='), source.indexOf('  const fresh =')), c);
  c.state.remote_control.observed_at_unix = 123;
  c.rememberReading(c.state, 'owner');
  c.state.remote_control = { observed_at_unix: 124, targets: { uu: { state: 'running' }, todesk: { state: 'unknown' } } };
  c.rememberReading(c.state, 'owner');
  assert.equal(c.remoteRow('todesk').data.observed_at_unix, 123);
  assert.equal(c.remoteReady('todesk'), false);
  assert.equal(c.remoteReady('uu'), true);
  delete c.state.remote_control;
  assert.equal(c.remoteRow('uu').data.observed_at_unix, 124);
  assert.equal(c.remoteReady('uu'), false);
  c.meta.viewer.kind = 'public';
  assert.equal(c.remoteRow('uu').data, undefined);
});

test('remote start and extension require a code and 0.5–72 hours on either device', async () => {
  for (const owner of [true, false]) {
    const { context: c, calls } = remoteSetup(owner);
    const choice = { target: 'uu', stop: false }, totp = '0'.repeat(6);
    await c.sendRemote(choice, '2');
    for (const h of ['0.49', '72.01', '']) await c.sendRemote(choice, h, totp);
    c.fresh = () => false; await c.sendRemote(choice, '2', totp);
    c.fresh = () => true; c.state.policy.actions.remote_control = false; await c.sendRemote(choice, '2', totp);
    assert.equal(calls.length, 0);
    c.state.policy.actions.remote_control = true;
    for (const [target, duration_hours] of [['uu', 0.5], ['todesk', 72]]) {
      const request_id = c.requestId();
      c.response = { status: 'pass', state: 'succeeded', action: 'remote-control-start', request_id, target };
      await c.sendRemote({ target, stop: false }, String(duration_hours), totp);
      assert.deepEqual(calls.at(-1), { path: '/remote-control/start', method: 'POST', timeout: 35000, body: { request_id, target, duration_hours, totp } });
      assert.equal(c.pending, null);
    }
  }
});

test('remote stop omits time and paired code; an uncertain receipt only queries the original request', async () => {
  for (const owner of [true, false]) {
    const { context: c, calls, stored, messages, celebrated } = remoteSetup(owner);
    const target = 'todesk', choice = { target, stop: true }, request_id = c.requestId(), action = 'remote-control-stop';
    const totp = '0'.repeat(6);
    c.error = new Error('timeout');
    await c.sendRemote(choice);
    if (!owner) { assert.equal(calls.length, 0); await c.sendRemote(choice, '', totp); }
    assert.deepEqual(calls[0].body, { request_id, target, ...(!owner && { totp }) });
    assert.equal(calls[0].path, '/remote-control/stop');
    assert.equal(calls[0].timeout, 35000);
    assert.deepEqual(stored.get('pending'), { request_id, action, state: 'pending', target });
    c.error = null;
    c.response = { status: 'pass', state: 'verifying', request_id, action: 'remote-control' };
    await c.query(); assert.equal(messages.length, 0); assert.equal(stored.size, 1);
    c.response = { status: 'pass', state: 'succeeded', request_id, action, target: 'uu' };
    await c.query(); assert.equal(messages.length, 0);
    c.response.target = target;
    await c.query(); assert.equal(stored.size, 0); assert.equal(messages[0].ok, true);
    assert.deepEqual(celebrated, ['remote']);
    assert.deepEqual(calls.slice(1), Array(3).fill({ path: '/requests/' + request_id }));
  }
});

test('remote 429 uses the server explanation and deadline, without polling or resending', async () => {
  for (const error of [...Object.keys(dailyLimits), 'public_totp_anonymous_paused']) {
    const { context: c, failures, stored } = remoteSetup(false);
    c.error = { httpStatus: 429, data: { error, message: '稍后再试', cooldown_until_unix: 456 } };
    await c.sendRemote({ target: 'uu', stop: false }, '2', '0'.repeat(6));
    assert.equal(stored.size, 0); assert.equal(c.cooldownUntil, 456);
    assert.deepEqual(failures, ['稍后再试']);
  }
});

test('public lock uses the existing code flow, omits absent version, and retries required with the same ID', async () => {
  const { context: c, calls, messages } = setup();
  c.fresh = () => false;
  await c.lock('pd');
  assert.equal(calls.length, 0);
  assert.equal(messages[0], '输动态码确认是本人');
  c.state.state_version = 'public-must-not-send';
  await c.lock('pd', '123456');
  assert.deepEqual(calls[0].body, { request_id: 'request-0', totp: '123456' });
  assert.equal(calls[0].path, '/locks/personal-data');
  const fallback = setup(true); fallback.context.required = true;
  await fallback.context.lock('ur');
  await fallback.context.lock('ur', '654321');
  assert.equal(fallback.calls[0].body.request_id, fallback.calls[1].body.request_id);
  assert.equal(fallback.calls[1].body.totp, '654321');
});

test('HTTP 200 blocked receipts show the failure notice and use a new ID for the next code', async () => {
  for (const [error, text] of Object.entries({ totp_verification_failed: '码不对，这次没办成，请再输一次', public_totp_code_already_used: '码用过了，请等下一个再输', public_totp_format_invalid: '请填完整的六位码', public_totp_not_ready: '验证器暂时用不了。', public_totp_cooldown: '456000 再试' })) {
    const { context: c, calls, failures, receipts } = setup();
    c.response = { status: 'blocked', state: 'failed', error, cooldown_until_unix: error === 'public_totp_cooldown' ? 456 : 0 };
    await c.lock('pd');
    await c.lock('pd', '000000');
    assert.equal(failures.at(-1), text);
    assert.equal(c.pending, null);
    assert.equal(receipts.length, 0);
    assert.equal(c.state.personal_data.state, 'private');
    c.response = null;
    await c.lock('pd', '123456');
    assert.notEqual(calls[0].body.request_id, calls[1].body.request_id);
    assert.equal(receipts[0].state, 'succeeded');
  }
});

test('paired device must enter a code to lock personal data, and sends no state version with it', async () => {
  const { context: c, calls, messages, receipts } = setup(true);
  await c.lock('pd');
  assert.equal(calls.length, 0);
  assert.equal(messages[0], '输动态码确认是本人');
  await c.lock('pd', '012345');
  assert.deepEqual(calls[0].body, { request_id: 'request-0', totp: '012345' });
  assert.equal(calls[0].device, 'device');
  assert.equal(receipts[0].state, 'succeeded');
});

test('paired device still ends unrestricted access directly without a code', async () => {
  const { context: c, calls, receipts } = setup(true);
  c.response = { status: 'pass', state: 'succeeded', action: 'unrestricted', unrestricted: { state: 'inactive' } };
  await c.lock('ur');
  assert.deepEqual(calls[0].body, { request_id: 'request-0', state_version: 'v1' });
  assert.equal(calls[0].device, 'device');
  assert.equal(receipts[0].state, 'succeeded');
  c.failure = 'public_state_changed';
  await c.lock('ur');
  assert.equal(calls.length, 3);   // 旧状态被拒：重读一次、换新编号再办一次
  assert.notEqual(calls[1].body.request_id, calls[2].body.request_id);
  assert.equal(receipts[1].error, 'public_state_changed');
  assert.equal(receipts[1].state, 'failed');
});

test('the authorization form only uses its separately read source deadline', async () => {
  const { context: c, messages } = setup();
  c.state.policy = { factor: { cooldown_until_unix: 99999 } };
  c.openKey = 'pd';
  c.sourceCooldown = 456;
  c.refreshCooldown();
  await c.cooldownRead;
  assert.equal(c.cooldownUntil, 456);
  assert.equal(messages.at(-1), '456000 再试');
  c.sourceCooldown = 0;
  c.refreshCooldown();
  await c.cooldownRead;
  assert.equal(c.cooldownUntil, 0);
});

test('public lock receipt records that it locked, without a browser-clock time',()=>{
 const lockedAt={},fixed=Date.UTC(2026,10,16,19,11),c={lockedAt,BJ:8*3600e3,pad:n=>String(n).padStart(2,'0'),Date:class extends Date{static now(){return fixed}},state:{personal_data:{state:'private'}},fields:{pd:'personal_data'},openKey:'pd',pending:null,setOpen(){},message(){},remember(){},waiting(){},settle(){},successText:()=>['',''],toast(){},celebrate(){},keysOf:()=>[],grantResultNeedsQuery:()=>false,cooldownText:()=>'',unsure:''};
 vm.runInNewContext(source.slice(source.indexOf('  function receipt('),source.indexOf('  async function query('))+';this.receive=receipt;',c);
 const receipt={action:'personal-data',state:'succeeded'};
 c.receive(receipt); assert.equal(lockedAt.pd, undefined);
 c.receive(receipt,true); assert.equal(lockedAt.pd,true);
});

test('备用远控展开、换槽、换动作与收起都使用当前槽的原按钮', () => {
  const { context: c, calls } = remoteSetup(false);
  const element = () => ({
    dataset: {}, children: [], classList: { add() {}, toggle() {}, remove() {} }, style: { setProperty() {} },
    getBoundingClientRect: () => ({ left: 0 }), setAttribute(name, value) { this[name] = value; }, addEventListener() {},
    replaceChildren() { this.children = []; }, append(child) { this.children.push(child); },
    contains(node) { return this.children.includes(node); }, focus() { c.document.activeElement = c.focus = this; },
  });
  const slots = {}, targets = ['uu', 'todesk'], buttons = t => slots[t].actions.children;
  for (const t of targets) {
    const slot = slots[t] = element();
    slot.actions = element();
    slot.querySelector = s => s.includes('-acts') ? slot.actions : s.includes('data-remote-action')
      ? buttons(t).find(b => s.includes(b.dataset.remoteAction)) : element();
  }
  const go = element(), input = element(), root = element(), bar = element();
  bar.id = 'standby-deal';
  root.querySelector = s => s === '.go__btn' ? go : input;
  const standby = element();
  standby.querySelector = s => s.includes('remote-open')
    ? targets.flatMap(buttons).find(b => b.dataset.remoteOpen) : element();
  Object.assign(c, { standby, standbySlots: slots, targets, remoteBar: bar, bar: element(),
    cells: { pd: element(), ur: element(), win: element() }, observation: () => '', refreshCooldown() {},
    remoteStopArmed: null, document: { createElement: element, addEventListener(_, fn) { c.key = fn; } } });
  for (const k of ['pd', 'ur', 'win', 'remote']) c.deals[k] = { root: k === 'remote' ? root : element(), reset() {} };
  vm.runInContext(source.slice(source.indexOf('  function setOpen('), source.indexOf('  async function sendRemote(')), c);
  vm.runInContext(source.split('\n').find(line => line.includes("e.key === 'Escape'")), c);
  c.render = c.renderRemote;
  c.render();
  const names = t => buttons(t).map(b => b.textContent);
  const open = (t, i, label) => {
    buttons(t)[i].onclick();
    assert.equal(buttons(t)[i].textContent, '收起');
    assert.equal(buttons(t)[i]['aria-expanded'], 'true');
    assert.equal(buttons(t)[i]['aria-controls'], bar.id);
    assert.equal(buttons(t)[i]['aria-label'], `收起 ${c.remoteNames[t]} ${label}面板`);
    assert.equal(go.textContent, label);
    assert.equal(c.focus, input);
  };
  assert.deepEqual(names('uu'), ['开启']);
  assert.deepEqual(names('todesk'), ['延长', '停用']);
  open('uu', 0, '开启');
  open('todesk', 0, '延长');
  assert.deepEqual(names('uu'), ['开启']);
  open('todesk', 1, '停用');
  assert.deepEqual(names('todesk'), ['延长', '收起']);
  c.key({ key: 'Escape' });
  assert.equal(c.focus, buttons('todesk')[1]);
  assert.equal(c.focus['aria-label'], '停用 ToDesk');
  assert.equal(c.focus['aria-expanded'], 'false');
  open('uu', 0, '开启');
  buttons('uu')[0].onclick();
  assert.equal(c.focus, buttons('uu')[0]);
  assert.equal(c.focus.textContent, '开启');
  c.render();
  assert.equal(c.focus, buttons('uu')[0]);
  c.meta.viewer.kind = 'owner';
  Object.assign(c, { remoteStopBack: {}, remoteStopTimer: 0, LOCK_SLIDE: 420, LOCK_CONFIRM: 4000,
    clearTimeout() {}, setTimeout(fn) { c.expire = fn; } });
  c.render();
  const stop = () => buttons('todesk')[1];
  const checkInline = label => {
    assert.equal(stop()['aria-label'], label);
    assert.equal(stop()['aria-expanded'], undefined);
    assert.equal(stop()['aria-controls'], undefined);
  };
  checkInline('停用 ToDesk');
  open('uu', 0, '开启');
  stop().onclick();
  assert.equal(c.remoteChoice, null);
  checkInline('确认停用 ToDesk');
  c.expire();
  checkInline('停用 ToDesk');
  assert.deepEqual(calls, []);
});
