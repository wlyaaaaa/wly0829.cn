// 真状态由共享读层提供；写操作复用原授权模型及 Cookie 会话。
(async () => {
  // 从进页开始计等待时间。共享脚本仍在下载时先在原位显示细条，失败后按原计划重试（M983）。
  const MODEL = '/app/computer-access-model.js';
  const waitUntil = window.LiveWait?.WAIT_DELAY ?? 2500;
  let model = null, tries = 0;
  await new Promise(resolve => {
    let fetching = false, note = null, retry = 0, retryAt;
    const slots = document.querySelectorAll('.cell__name + .cell__state, .standby__meta');
    const waiting = setTimeout(() => {
      const W = window.LiveWait;
      for (const el of slots) {
        if (W) el.innerHTML = W.waitCell(W.waitWord, el.matches('.standby__meta') ? '备用远控' : '授权状态');
        else el.textContent = '正在读…';
      }
    }, waitUntil - performance.now());
    const retryUrl = src => tries ? `${src}?retry=${tries}` : src;
    const hasClient = () => typeof window.Live?.watch === 'function';
    const loadClient = () => new Promise(done => {
      const script = document.createElement('script');
      script.src = retryUrl('/live/_lib/live-client.js');
      script.onload = script.onerror = () => {
        if (!hasClient()) script.remove();
        done();
      };
      document.head.append(script);
    });
    async function fetchShared(first) {
      if (fetching || (document.hidden && first !== true)) return;
      fetching = true;
      const [module] = await Promise.allSettled([
        model || import(retryUrl(MODEL)),
        hasClient() || loadClient(),
      ]);
      clearTimeout(waiting);
      model = module.value;
      if (!model || !hasClient()) {
        for (const el of slots) el.textContent = el.matches('.standby__meta') ? '' : '\u00a0';
        tries++; fetching = false;
        if (!retry) { retryAt = new Date(Date.now() + 60000).toISOString(); retry = setInterval(() => { retryAt = new Date(Date.now() + 60000).toISOString(); fetchShared(); }, 60000); }
        if (!note) { note = document.createElement('p'); document.getElementById('stage').prepend(note); document.body.classList.add('is-ready'); }
        const W = window.LiveWait; if (W) note.innerHTML = W.waitLine(W.againWord, '授权状态', retryAt); else note.textContent = '授权页面加载失败，请重新加载。';
        return;
      }
      clearInterval(retry); removeEventListener('online', fetchShared); document.removeEventListener('visibilitychange', fetchShared);
      note?.remove(); resolve();
    }
    addEventListener('online', fetchShared); document.addEventListener('visibilitychange', fetchShared);
    fetchShared(true);
  });
  const { HOST_ORIGIN, apiRequest, createGrantAttempt, createGrantRecovery, grantResultNeedsQuery, canRestartUnsubmittedGrant, isAccessOrigin,
    durationMinutes, remainingMinutes, reductionFailureResult, successfulGrantSnapshot, successfulReductionSnapshot } = model;
  const local = !isAccessOrigin(location.origin, window.top === window);
  const base = location.origin === HOST_ORIGIN ? '' : HOST_ORIGIN;
  const fields = { pd: 'personal_data', ur: 'unrestricted', win: 'windows' };
  const remoteNames = { uu: '网易 UU', todesk: 'ToDesk' };
  const targets = Object.keys(remoteNames);
  const standby = document.querySelector('.standby'), remoteBar = document.getElementById('dealbar').cloneNode(true);
  remoteBar.id = 'standby-deal'; remoteBar.classList.add('standby-deal'); standby.after(remoteBar);
  const standbySlots = Object.fromEntries([...standby.querySelectorAll('.standby__slot')].map(el => [el.dataset.target, el]));
  let remoteChoice = null, remoteBusyTarget = null;
  let remoteStopArmed = null, remoteStopTimer = 0;
  const remoteStopBack = { uu: 0, todesk: 0 };
  const kinds = { pd: 'personal-data', ur: 'unrestricted', win: 'windows' };
  const cells = Object.fromEntries([...document.querySelectorAll('.cell')].map(e => [e.dataset.key, e]));
  const bar = document.getElementById('dealbar'), wrap = bar.querySelector('.dealbar__wrap');
  // 请求发出去以后，在那一块的“锁定／结束”后面摆一颗“取消请求”（本人 11-24：查看原请求没有意义，去掉；取消请求放锁定后面，请求后显示）
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button'; cancelButton.className = 'btn btn--cancel'; cancelButton.textContent = '取消请求'; cancelButton.dataset.moPress = '';
  const storageKey = 'site-v2-access-request';
  const lockIds = {}, lockedAt = {};
  let state = null, meta = {}, online = false, disconnected = false, openKey = null, busy = false, attempt = null, pending = null, winMessage = '', inlineAction = null;
  let cancelling = false;
  let actionSequence = 0, readAfter = 0, serverClock;
  let reading = true, showRead = performance.now() >= waitUntil, accessRead = null;
  let cooldownUntil = 0, cooldownRead = null;
  let notice = null, shown = null;   // 这一页最近一张成功／失败浮窗；刚办成、新读数还没跟上时先照回执显示的那几项
  // Windows 解锁：自己的冷却、卡片上那行“待确认”；锁屏和解锁共用 Windows 那一块输码框，winUnlock 记开着的是解锁
  let windowsUnlockCooldown = 0, windowsUnlockReceipt = '', winUnlock = false;
  if (!local) { try { pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {} }
  if (pending?.action === 'windows-unlock') windowsUnlockReceipt = '解锁结果待确认';
  // 锁屏结果还没出来：卡上状态照实留着，“锁屏结果还没确认”写在状态下面那行，直到查到结果
  if (pending?.action === 'windows') winMessage = '锁屏结果还没确认';
  const clock = () => (serverClock ? Date.parse(serverClock.at) + performance.now() - serverClock.received : Date.now()) / 1000;
  // 照定稿样板：到今天 18:30／到明天 10:04／到周一 10:04，按北京时间换日。
  const BJ = 8 * 3600e3;
  const dayOf = ms => Math.floor((ms + BJ) / 86400e3);
  const readingStamp = ms => window.Live.stamp(ms).slice(online && dayOf(ms) === dayOf(clock() * 1000) ? -5 : 0);
  const pad = n => String(n).padStart(2, '0');
  function untilText(ms, now = clock()) {
    const d = new Date(ms + BJ), diff = dayOf(ms) - dayOf(now * 1000);
    const day = diff <= 0 ? '今天' : diff === 1 ? '明天' : '周' + '日一二三四五六'[d.getUTCDay()];
    return `到${day} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  function observation(value, previous = false, stale = false) {
    const own = Number.isFinite(value?.observed_at_unix) && value.observed_at_unix > 0 ? value.observed_at_unix * 1000 : null;
    const freshRead = !stale && own && online && meta.source === 'net' && Math.abs(clock() - own / 1000) <= 120;
    const text = own ? window.Live.stamp(own) : '';
    const note = document.createElement('span');
    const reading = document.createElement('span');
    // 这一格没有自己的采样时刻就不写时间，不造“时间未知”（M1537；本人 11-29：读不到的不写“未知”）
    if (!own) return null;
    note.className = text && !freshRead ? 'cell__observation is-old' : 'cell__observation';
    reading.textContent = previous ? window.Live.automaticTime(new Date(own).toISOString())
      : freshRead ? readingStamp(own) + ' 读到' : `${text} 的状态`;
    note.append(reading);
    return note;
  }
  // 每格最近一次有效读数（真实状态加正数采样时刻），按本人版、访客版分开记，只在本页内存里。
  // 断线、整份为空、这一格是空的或 unknown 时照它显示，写明那次的原时刻；旧状态只用来显示，办理照旧看服务确认（M1537）
  const lastGood = { owner: {}, public: {} };
  const noReading = grant => !grant || typeof grant.state !== 'string' || grant.state === 'unknown';
  function rememberReading(value, kind) {
    const kept = lastGood[kind === 'owner' ? 'owner' : 'public'];
    const remote = value?.remote_control, observed_at_unix = remote?.observed_at_unix;
    for (const target of targets) {
      const item = remote?.targets?.[target];
      if (validRemote(item) && Number.isFinite(observed_at_unix) && observed_at_unix > 0 && !(kept[target]?.observed_at_unix > observed_at_unix))
        kept[target] = { ...item, observed_at_unix };
    }
    for (const [key, field] of Object.entries(fields)) {
      const grant = value?.[field];
      if (noReading(grant) || !(Number.isFinite(grant.observed_at_unix) && grant.observed_at_unix > 0)) continue;
      if (!(kept[key]?.observed_at_unix > grant.observed_at_unix)) kept[key] = grant;
    }
  }
  const fresh = key => {
    const at = state?.[key === 'remote' ? 'remote_control' : fields[key]]?.observed_at_unix ?? Date.parse(meta.at) / 1000;
    return online && meta.source === 'net' && (meta.status === 200 || meta.status === 304)
      && meta.dataRead > readAfter && Math.abs(clock() - at) <= 120;
  };
  const grantKeys = key => key === 'ur' ? ['pd', 'ur'] : [key];
  const ownerDeadlineGrant = () => state?.policy?.actions?.owner_deadline_grant === true;
  // Windows 那一格：读到状态后“锁屏”“解锁”两个按钮一直并排都在（本人 11-26 04:27：“能不能锁屏和解锁按钮同时显示呢”）。
  // 点了先看两分钟内的读数：不用办的（没锁点解锁、已锁点锁屏、没有登录会话、后台没开远程解锁）不开码格，卡上直接说一句（本人 04:34：“点解锁就提示一个东西就行了”）；
  // 锁着、读数旧了或读不准的照常开码格，由电脑那头按真状态办（电脑本来没锁时后台直接回已解锁，不提交密码；没有登录会话时不核码）
  const windowsIs = s => state?.windows?.state === s && Math.abs(clock() - state.windows.observed_at_unix) <= 120;
  const windowsReadAs = s => state?.policy?.actions?.unlock_windows === true && windowsIs(s);
  const noSessionText = '登录界面还没就绪，稍后再试';   // no_session 只说明 Windows 眼下给不出可用的控制台；登录界面起来、还没人签入时照样能解锁（后台 11-26 08:03）
  const windowsHints = {
    unlock: () => windowsIs('unlocked') ? '电脑现在没锁，不用解锁' : windowsIs('no_session') ? noSessionText : state?.policy?.actions?.unlock_windows !== true ? '远程解锁没开' : '',
    close: () => windowsIs('locked') ? '电脑已经锁着' : windowsIs('no_session') ? '电脑现在没有登录会话，不用锁屏' : '',
  };
  const canOfferWindowsUnlock = () => !windowsHints.unlock();
  let windowsHint = '';   // 卡上那句提示是点哪个按钮给的（unlock／close）；读数变了、那句不再成立就收掉，开码格、点别的也收掉
  function refreshAccess() {
    // Reads started before this action returned cannot enable another action.
    readAfter = window.Live.readSequence();
    return window.Live.refreshPath('access', true);
  }
  // 请求号：浏览器有 randomUUID 就用；局域网明文 HTTP 这类非安全环境没有它，用 getRandomValues 拼 UUIDv4（设版本位和变体位）
  function requestId() {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 0x0f | 0x40; b[8] = b[8] & 0x3f | 0x80;
    const h = Array.from(b, n => n.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  const entry = () => { if (state?.entry) window.open(state.entry, '_blank', 'noopener'); };
  const unsure = '结果还没确认，页面会自己再核对。';
  const grantPolicyErrors = {
    public_grant_page_outdated: '刷新页面后再试',
    public_grant_policy_unavailable: '稍后再试',
  };
  const errorMessages = {
    ...model.dailyLimits,
    ...grantPolicyErrors,
    totp_verification_failed: '码不对，这次没办成，请再输一次', invalid_totp: '码不对，这次没办成，请再输一次',
    public_totp_code_already_used: '码用过了，请等下一个再输',
    public_totp_format_invalid: '请填完整的六位码', public_factor_not_submitted: '验证码还没提交。请重新输入验证码，继续这次请求。',
    public_totp_cooldown: '要等一会儿，再试。', cooldown: '要等一会儿，再试。',
    public_totp_not_ready: '验证器暂时用不了。', factor_unavailable: '验证器暂时用不了。',
    public_request_expired: '超时了，请重新办。', expired: '超时了，请重新办。',
    public_state_changed: '状态变了，请重新办。', state_conflict: '状态变了，请重新办。', state_version_mismatch: '状态变了，请重新办。',
    public_access_busy: '电脑正在忙，稍后再试。', public_access_entry_failed: '这次没办成，请再试。',
    public_request_temporarily_busy: '电脑正在办理其他请求，请稍后再试。',
    public_request_rate_limited: '这条连接提交太频繁，请稍后再试。',
    public_request_source_capacity: '这条连接有待确认的请求或近期记录已满，请稍后再试。',
    public_origin_not_allowed: '请从授权与状态页重新进入。',
    public_request_not_found: '电脑查不到原请求。',
    public_request_csrf_invalid: '这次取消用的凭据已失效，请稍后再点一次。',
    public_request_invalid: '电脑没认出这次请求，请重新打开授权与状态页再试。',
    public_access_response_unknown: unsure, public_action_result_unknown: unsure,
    public_duration_total_exceeds_72_hours: '超过 72 小时了，请少填些。', duration_limit: '超过 72 小时了，请少填些。',
    cancelled: '这次已取消。', disabled: '这一步已停用。',
  };
  const lockMessages = {
    totp_verification_failed: '码不对，这次没办成，请再输一次', public_totp_code_already_used: '码用过了，请等下一个再输',
    public_totp_format_invalid: '请填完整的六位码', public_totp_cooldown: '要等一会儿，再试。',
    public_totp_not_ready: '验证器暂时用不了。', public_state_changed: '状态变了，请再按一次',
  };
  const cooldownText = (until = cooldownUntil) => until > clock() ? `${untilText(until * 1000)} 再试` : '';
  const dailyLimit = data => ['public_totp_device_daily_limit', 'public_totp_anonymous_daily_limit'].includes(data?.error)
    && (data.message || errorMessages[data.error]);
  const unlocking = () => openKey === 'win' && winUnlock;
  // 没配对的设备一分钟内合计输错 12 次：所有没配对的设备暂停输码，到 cooldown_until_unix 为止；配对过的设备不受影响（密码中心 public_totp_anonymous_paused）。
  // 大字写清是怎么回事，小字照回执带的说明显示，再写几点再试
  const PAUSED = 'public_totp_anonymous_paused', pausedHead = '陌生设备输错太多次，输码暂停了';
  errorMessages[PAUSED] = lockMessages[PAUSED] = `${pausedHead}，稍后再试；配对过的设备不受影响`;
  const pausedName = (data, until, label = '') => [data?.message || '配对过的设备不受影响，稍后再试', [label, cooldownText(until)].filter(Boolean).join(' · ')].filter(Boolean).join('\n');

  function refreshCooldown() {
    if (local || busy || disconnected || cooldownRead || unlocking()) return;
    const before = actionSequence;
    cooldownRead = apiRequest(base, '/requests/cooldown', { timeout: 4000 }).then(value => {
      if (actionSequence !== before || !Number.isFinite(value.cooldown_until_unix)) return;
      cooldownUntil = value.cooldown_until_unix;
      deals.remote?.sync();
      if (openKey && !unlocking()) {
        if (cooldownText()) message(cooldownText());
        deals[openKey].sync();
      }
    }).catch(() => {}).finally(() => { cooldownRead = null; });
  }
  function message(text) {
    if (pending?.action === 'windows') { winMessage = text; return; }
    const key = openKey || pending?.key;
    if (key && text) setOpen(key);
    const msg = deals[key]?.root.querySelector('.go__msg');
    if (msg) {
      const root = deals[key].root, locking = root.classList.contains('is-lock');
      // 锁定、结束：上面一行说怎么办，下面一行只放“几点再试”这类要一直看着的话；码不对这类结果走浮窗
      if (locking) { const hint = document.createElement('span'), note = document.createElement('span'); hint.className = 'lock-hint'; hint.textContent = `打开手机验证器，输入六位动态码后点${key === 'win' && winUnlock ? '解锁' : ({ pd: '锁定', ur: '结束', win: '锁屏' })[key]}`; note.className = 'lock-error'; note.textContent = text && text !== '输动态码确认是本人' ? text : ''; msg.replaceChildren(hint, note); }
      else msg.textContent = text;
      msg.classList.toggle('is-shown', locking || !!text);
    }
  }
  // 成功、失败共用浮窗。成功走完细线收起，失败留着，下一次办理时收掉。
  function toast(ok, head, name = '') {
    notice?.close();
    notice = window.SiteNotice?.() || null;
    notice?.set(ok ? 'ok' : 'fail', head, { name, hold: 7000 });
  }
  const grantNames = { pd: '个人资料', ur: '无限制授权' };
  const deadlineText = (key, expires) => `${grantNames[key]}${untilText(expires * 1000)}`;
  const keysOf = value => ['pd', 'ur'].filter(k => value?.[fields[k]] && value[fields[k]].state !== 'not_requested');
  // 两项一起办只办成一项（partial）：两项都有了结果就不用再查；还有一项没出结果的照旧查原号
  const openParts = value => keysOf(value).filter(k => ['unknown', 'pending', 'verifying'].includes(value[fields[k]].state));
  const needsQuery = value => value?.state === 'partial' && !value.action ? openParts(value).length > 0 : grantResultNeedsQuery(value);
  // 等结果：那一块的边框绕一圈绿光、码格里一道光流过，直到出结果
  function waiting(keys, on) {
    for (const k of Object.keys(cells)) cells[k].classList.toggle('is-waiting', on && keys.includes(k));
    for (const [t, slot] of Object.entries(standbySlots)) {
      slot.classList.toggle('is-waiting', on && keys.includes('remote') && (!remoteBusyTarget || remoteBusyTarget.target === t));
    }
    for (const k of Object.keys(deals)) {
      const root = deals[k].root, active = on && keys.includes(k);
      root.classList.toggle('is-waiting', active);
      if (active) { root.classList.remove('has-error'); root.querySelectorAll('.code input').forEach(b => { b.placeholder = '•'; }); }
    }
  }
  function begin(keys) { notice?.close(); notice = null; if (openKey) message(openKeyLocking() ? cooldownText() : ''); waiting(keys, true); }
  const openKeyLocking = () => !!openKey && deals[openKey].root.classList.contains('is-lock');
  function failed(key, head, name = '') {
    waiting([], false);
    toast(false, head, name);
    const root = (openKey === key || key === 'remote' && remoteChoice) && deals[key]?.root;
    if (!root) return;
    root.classList.add('has-error');
    const code = root.querySelector('.code'); code.classList.remove('is-wrong'); void code.offsetWidth; code.classList.add('is-wrong');
    code.querySelector('input')?.focus();   // 没办成要重输：码格已清空，光标回第一格
  }
  // 办成那一刻：灯荡开光波、卡片泛起绿光、时间翻到位（1 秒，一次）
  function celebrate(keys, remoteTarget = null) {
    for (const k of keys) {
      const cell = k === 'remote' ? (remoteTarget && standbySlots[remoteTarget]) || standby : cells[k];
      if (!cell) continue;
      cell.classList.remove('is-success'); void cell.offsetWidth; cell.classList.add('is-success');
      setTimeout(() => cell.classList.remove('is-success'), 1400);
    }
  }
  // 刚办成：照回执先把新状态画上，新读数跟上之前不退回旧的（本人 11-24：授权成功刷新很慢）
  function settle(value) {
    const next = value.action ? successfulReductionSnapshot(state, value, true) || lockedSnapshot(value) : successfulGrantSnapshot(state, value, true);
    if (!next) return;
    const keys = value.action ? [({ 'personal-data': 'pd', unrestricted: 'ur', windows: 'win', 'windows-unlock': 'win' })[value.action]] : keysOf(value);
    shown = { at: clock(), parts: Object.fromEntries(keys.map(k => [fields[k], next[fields[k]]])) };
    state = next;
  }
  function lockedSnapshot(value) {
    if (value.action === 'windows' || value.action === 'windows-unlock') return state?.windows ? { ...state, state_version: '', windows: { ...state.windows, state: value.action === 'windows' ? 'locked' : 'unlocked' } } : null;
    const key = ({ 'personal-data': 'pd', unrestricted: 'ur' })[value.action];
    if (!key || state?.[fields[key]]?.state === 'private') return null;
    return { ...state, state_version: '', [fields[key]]: { ...state?.[fields[key]], state: key === 'pd' ? 'locked' : 'inactive', expires_at_unix: 0 } };
  }
  function keepShown(value) {
    if (!shown || !value) return value;
    const left = Object.entries(shown.parts).filter(([k]) => !(value[k]?.observed_at_unix >= shown.at) && clock() - shown.at < 60);
    if (!left.length) { shown = null; return value; }
    return { ...value, ...Object.fromEntries(left) };
  }
  function successText(value, before) {
    if (value.action) return [({ 'personal-data': '个人资料已锁上', unrestricted: '无限制授权已结束', windows: 'Windows 已锁屏', 'windows-unlock': 'Windows 已解锁' })[value.action], ''];
    const keys = keysOf(value), until = k => untilText(value[fields[k]].expires_at_unix * 1000);
    const verb = k => remainingMinutes(before?.[fields[k]], clock()) > 0 ? '已延长' : k === 'pd' ? '已解锁' : '已开启';
    if (keys.length === 1 && Number.isFinite(value[fields[keys[0]]]?.expires_at_unix)) return [`${grantNames[keys[0]]}${verb(keys[0])} · ${until(keys[0])}`, ''];
    if (keys.length === 2 && keys.every(k => Number.isFinite(value[fields[k]]?.expires_at_unix))) return ['两项都办好了', keys.map(k => deadlineText(k, value[fields[k]].expires_at_unix)).join(' · ')];
    return ['办好了', ''];
  }
  function remember(value) {
    pending = value && needsQuery(value) ? { request_id: value.request_id, action: value.action, state: value.state, factor_submitted: value.factor_submitted, request_created: value.request_created, cancel_unconfirmed: value.cancel_unconfirmed, key: openKey || pending?.key || ({ 'personal-data': 'pd', unrestricted: 'ur' }[value.action]) } : null;
    if (pending && ['remote-control-start', 'remote-control-stop'].includes(value.action)) pending.target = value.target;
    // Store no factor, CSRF token or local authority; reload only queries this ID.
    if (pending) sessionStorage.setItem(storageKey, JSON.stringify(pending)); else sessionStorage.removeItem(storageKey);
  }
  function receipt(value, directWrite = false, windowsAtSubmit = null) {
    if (!value) return;
    if (value.action === 'windows-unlock') {
      // Windows 解锁：只有 succeeded 算解开；失败像别的动作一样弹失败浮窗、码格标红；结果没出来的在卡片上写“待确认”，页面自己查原号
      waiting([], false);
      if (Number.isFinite(value.cooldown_until_unix)) windowsUnlockCooldown = value.cooldown_until_unix;
      windowsUnlockReceipt = '';
      if (value.state === 'succeeded') {
        // 提交以后又来了更新的读数，就以读数为准，回执不盖掉它
        if (windowsAtSubmit && state?.windows === windowsAtSubmit) settle(value);
        setOpen(null); toast(true, successText(value)[0]);
      } else if (grantResultNeedsQuery(value)) { windowsUnlockReceipt = '解锁结果待确认'; if (openKey === 'win') setOpen(null); }
      else if (value.error === 'public_windows_console_unavailable') {
        // 电脑没有登录会话：再输码也解不了，收起码框；后台先查会话、没有就不核码，回执带 factor_consumed:false
        setOpen(null);
        toast(false, noSessionText, value.factor_consumed === false ? 'Windows 解锁 · 码没用掉' : 'Windows 解锁');
      } else {
        const wait = cooldownText(windowsUnlockCooldown);
        if (unlocking()) message(wait);
        if (dailyLimit(value)) failed('win', dailyLimit(value), wait);
        else if (value.error === PAUSED) failed('win', pausedHead, pausedName(value, windowsUnlockCooldown, 'Windows 解锁'));
        else failed('win', wait || lockMessages[value.error] || ({
          public_windows_unlock_disabled: '解锁入口已停用',
          public_windows_credential_unavailable: '电脑上保存的登录凭据不可用，这次没解锁',
        }[value.error]) || '这次没解锁', 'Windows 解锁');
      }
      remember(value);
      return;
    }
    if (Number.isFinite(value.cooldown_until_unix)) cooldownUntil = value.cooldown_until_unix;
    const lockedKey = ({ 'personal-data': 'pd', unrestricted: 'ur' })[value.action];
    // 没配对的设备看不到真状态，锁上／结束成功后卡上记一笔“已锁上／已结束”。电脑的回执不带办理时刻，就不写时刻，不拿浏览器时间补
    if (directWrite && value.state === 'succeeded' && lockedKey && state?.[fields[lockedKey]]?.state === 'private') lockedAt[lockedKey] = true;
    {
      waiting([], false);
      const windows = value.action === 'windows';
      const key = windows ? 'win' : openKey || pending?.key || (value.action === 'unrestricted' || value.personal_data?.state === 'not_requested' ? 'ur' : 'pd');
      const stateText = windows ? ({ public_windows_lock_disabled: '锁屏入口已停用', interactive_screen_lock_noninteractive: '没有可锁的桌面' }[value.error]) || (!errorMessages[value.error] && '这次没锁上')
        : { failed: '这次没办成，请再试。', expired: '超时了，请重新办。', partial: '有一项没办成，请看状态。' }[value.state];
      if (windows) winMessage = '';
      if (value.state === 'succeeded') {
        if (windows) windowsUnlockReceipt = '';
        const before = state; settle(value);
        const [head, name] = successText(value, before);
        setOpen(null); toast(true, head, name);
        if (!value.action) celebrate(keysOf(value));
      } else if (value.state === 'partial' && !value.action) {
        // 两项一起办只办成一项：办成的那项照回执画上新截止、卡片亮一下，浮窗逐项写哪项办成、哪项没成；
        // 另一项还没出结果的，只确认办成的那项，另一项写“结果还没确认”，接着查原号
        // 同一次请求会再查几次，“办成了”不分解锁还是延长（查第二次时卡上已是新截止），卡片只在截止头一回换上时亮一下
        const keys = keysOf(value), open = openParts(value);
        const ok = keys.filter(k => value[fields[k]].state === 'succeeded'), drawn = ok.filter(k => value[fields[k]].expires_at_unix > 0);
        if (drawn.length) {
          const next = { ...state, state_version: '' };
          for (const k of drawn) next[fields[k]] = { ...state?.[fields[k]], state: value[fields[k]].current_state || (k === 'pd' ? 'unlocked' : 'active'), expires_at_unix: value[fields[k]].expires_at_unix };
          const fresh = drawn.filter(k => state?.[fields[k]]?.expires_at_unix !== value[fields[k]].expires_at_unix);
          shown = { at: clock(), parts: Object.fromEntries(drawn.map(k => [fields[k], next[fields[k]]])) };
          state = next; celebrate(fresh);
        }
        const lines = keys.map(k => ok.includes(k) ? `${grantNames[k]}办成了${drawn.includes(k) ? ' · ' + untilText(value[fields[k]].expires_at_unix * 1000) : ''}`
          : open.includes(k) ? `${grantNames[k]}结果还没确认` : `${grantNames[k]}没办成`);
        if (open.length) message(`${lines.join('；')}，页面会自己再核对。`);
        else { setOpen(null); toast(false, '办成一项，请看各自状态', lines.join('；')); }
      } else if (value.state === 'cancelled' && value.request_created === false) {
        // 点取消时请求根本没建成（比如被电脑拒了）：不弹“已取消”的绿勾，照实说这次没发出去、为什么
        const why = errorMessages[value.reason || value.error]; message(''); toast(false, '那次请求没发出去，不用再取消', why ? '没发出的原因：' + why : '');
      } else if (value.state === 'cancelled' && !needsQuery(value)) { message(''); toast(true, '已取消这次请求'); }
      else if (needsQuery(value)) { if (windows) { winMessage = '锁屏结果还没确认'; if (openKey === 'win') setOpen(null); } else message(cooldownText() || errorMessages[value.error] || stateText || unsure); }
      else {
        if (!value.action && openKey !== key) setOpen(key, false);
        if (openKey === key) message(cooldownText());
        if (dailyLimit(value)) failed(key, dailyLimit(value), cooldownText());
        else if (value.error === PAUSED) failed(key, pausedHead, pausedName(value, cooldownUntil, windows ? 'Windows 锁屏' : ''));
        else failed(key, cooldownText() || errorMessages[value.error] || stateText || '这次没办成，请再试。', windows ? 'Windows 锁屏' : '');
      }
    }
    remember(value);
  }
  // 查原请求明确查不到（第一次提交没到电脑，或回执已过五分钟）：上次的结果确认不了。收起这次请求，重新给输码入口，再办用新请求号；页面自己不重办
  // 现在的状态里这一步已经用不着了（比如上次其实锁上了），就不再开码框，只请他看现在的状态
  function lost(old) {
    if (old.target) {
      remember(null); waiting([], false); setOpen(null);
      return toast(false, '上次的结果确认不了', '请核对' + remoteNames[old.target] + ' 的状态');
    }
    if (!old.action) {
      message(''); remember(null); waiting([], false);
      if (openKey === old.key) setOpen(null);
      return toast(false, '上次的结果确认不了', '请看现在的状态');
    }
    const key = ({ 'personal-data': 'pd', unrestricted: 'ur', windows: 'win', 'windows-unlock': 'win' })[old.action];
    const unlock = old.action === 'windows-unlock', needsCode = unlock || key === 'pd' || meta.viewer?.kind !== 'owner';
    const grant = state?.[fields[key]];
    const again = unlock ? canOfferWindowsUnlock() : key === 'win' ? !['locked', 'no_session'].includes(grant?.state) : remainingMinutes(grant, clock()) > 0 || grant?.state === 'private';
    remember(null); waiting([], false); winMessage = ''; windowsUnlockReceipt = '';
    if (old.cancel_unconfirmed) message('');
    toast(false, '上次的结果确认不了', !again ? '请看现在的状态' : needsCode ? '请输新码再办一次' : '请再按一次');
    if (unlock) {
      if (again) { setOpen('win', true, true); message(cooldownText(windowsUnlockCooldown) || '输动态码确认是本人'); }
      else windowsUnlockReceipt = '上次的结果确认不了';
    } else if (key && needsCode && again) openLock(key);
    else if (openKey === key) setOpen(null);   // 不再开码框时，收起刚才写着“结果还没确认”的那一栏
  }
  // 锁定、结束、锁屏、解锁、取消和授权办理的结果没出来：起头那几次查完以后，每 30 秒再查一次原号，直到出结果或查不到，
  // 不靠刷新或切回这个标签页（页面写着“会自己再核对”）。只查不重办
  let recheckTimer = 0;
  function recheckLater() { clearTimeout(recheckTimer); recheckTimer = setTimeout(() => { if (pending && !disconnected) query(); }, 30000); }
  const cancelWaiting = '已提交取消，还没等到结果';
  function cancelResult(value, submitted) {
    if (['cancelled', 'succeeded', 'partial'].includes(value?.state)) return receipt(value);
    const reason = value?.error || value?.code || value?.reason;
    if (reason ? !['public_access_response_unknown', 'public_access_unavailable', 'public_action_result_unknown'].includes(reason) : ['failed', 'expired'].includes(value?.state)) {
      message(''); toast(false, '没取消成', errorMessages[reason || value?.state] || '电脑拒绝了这次取消，请核对请求状态后再试。');
      if (reason === 'public_request_not_found') remember(null);
      else if (pending?.cancel_unconfirmed) remember({ ...pending, cancel_unconfirmed: false });
    } else {
      if (submitted && pending) remember({ ...pending, cancel_unconfirmed: true });
      message(submitted ? cancelWaiting : '取消请求还没发出，页面会继续查原请求。');
    }
  }
  async function query(cancel = false) {
    if (local) return entry();
    if (busy || cancelling || !pending) return;
    busy = true; if (cancel) actionSequence++; render();
    const old = pending;
    let cancelSubmitted = false;
    try {
      const path = '/requests/' + encodeURIComponent(old.request_id);
      let value = await apiRequest(base, path);
      if (pending !== old) return;   // 查的途中这次请求已经有了结果（比如“取消请求”先回了话），这次查到的不再算数
      if (!cancel && value.error === 'public_request_not_found') {
        if (!old.action && old.factor_submitted === false) { message('码还没提交，请重新办。'); remember(null); return; }
        return lost(old);
      }
      if (old.target) return remoteReceipt(value);
      if (cancel) {
        if (value.csrf_token && grantResultNeedsQuery(value)) {
          cancelSubmitted = true;
          value = await apiRequest(base, path + '/cancel', { method: 'POST', csrf: value.csrf_token, body: {} });
        }
        return cancelResult(value, cancelSubmitted);
      }
      if (old.cancel_unconfirmed && grantResultNeedsQuery(value)) { message(cancelWaiting); return; }
      const awaitingCode = !old.action && old.factor_submitted === false && value.state === 'pending';
      receipt({ ...value, action: old.action || value.action, request_created: true,
        factor_submitted: value.factor_submitted ?? old.factor_submitted,
        ...(awaitingCode && { error: 'public_factor_not_submitted' }) });
    } catch (error) {
      if (pending !== old) return;
      if (cancel) cancelResult(error?.data, cancelSubmitted);
      else if (old.cancel_unconfirmed && error?.data?.error === 'public_request_not_found') lost(old);
      else if (old.cancel_unconfirmed) message(cancelWaiting);
      else if (!pending?.action && canRestartUnsubmittedGrant(pending, null, error)) { message('码还没提交，请重新办。'); remember(null); }
      else if (error?.data?.error === 'public_request_not_found') lost(pending);
      else if (pending?.action === 'windows-unlock') windowsUnlockReceipt = '解锁结果待确认';
      else message(unsure);
    }
    finally { busy = false; if (cancel || !pending) refreshAccess(); render(); if (pending) recheckLater(); }
  }
  function canRetryPending(key) {
    return !!pending && !pending.action && !pending.cancel_unconfirmed && pending.key === key && pending.state === 'pending' && pending.request_created && pending.factor_submitted === false;
  }
  async function submit(key, hours, code) {
    if (local) return entry();
    const retry = canRetryPending(key);
    if (busy || cancelling || disconnected || (pending ? !retry : !fresh(key) || !state?.state_version)) return;
    const combined = key === 'ur';
    if (combined && !ownerDeadlineGrant()) return toast(false, grantPolicyErrors.public_grant_policy_unavailable);
    const id = retry ? pending.request_id : requestId(); busy = true; actionSequence++;
    begin(grantKeys(key));
    try {
      remember({ request_id: id, state: 'pending', request_created: retry, factor_submitted: false });
      attempt = createGrantAttempt({ requestId: id, existing: retry, body: { purpose: fields[key], combined,
        ...(combined && { grant_policy: 'owner-deadline' }), duration_hours: hours, state_version: state?.state_version, save_default: false },
        api: (p, o) => apiRequest(base, p, o), onCreated: value => {
          remember({ ...value, request_created: true, factor_submitted: false });
          const expires = value.summary?.expires_at_unix;
          if (combined && value.state === 'pending' && value.request_id === id && grantKeys(key).every(k => expires?.[fields[k]] > 0))
            message('预计 · ' + grantKeys(key).map(k => deadlineText(k, expires[fields[k]])).join(' · '));
        },
        onVerificationStarted: () => remember({ ...pending, state: 'verifying', factor_submitted: true }) });
      render(); receipt(await attempt.run(code));
    } catch (error) {
      const reason = error.data?.error || error.data?.code;
      if (Object.hasOwn(grantPolicyErrors, reason)) { remember(null); failed(key, grantPolicyErrors[reason]); return; }
      const text = errorMessages[error.data?.error];
      if (text && text !== unsure && !grantResultNeedsQuery(pending)) failed(key, text); else { waiting([], false); message(text || unsure); }
    }
    finally { attempt = null; busy = false; waiting([], false); refreshAccess(); render(); if (openKey) refreshCooldown(); if (pending) recovery.start(); }
  }
  function openLock(key, id = requestId()) {
    lockIds[key] = id; setOpen(key, true, false); message(cooldownText() || '输动态码确认是本人'); render(); refreshCooldown();
  }
  // 锁定、结束、锁屏：配对过的设备随时直接点（再点一下确认），不等“状态是最新的”；没配对的设备输动态码办。两种设备走同一个接口。
  // 锁定个人资料例外：配对和没配对的设备都要输码（本人定：关闭个人资料授权须验证码）。带码的不附状态版本，对当前状态办，免得旧版本白白用掉一个码。
  async function lock(key, code) {
    if (local) return entry();
    const owner = meta.viewer?.kind === 'owner';
    if (busy || pending || disconnected) return;
    if ((!owner || key === 'pd') && !code) return openLock(key);
    const action = kinds[key]; let id = code ? lockIds[key] : requestId(); busy = true; actionSequence++;
    begin([key]);
    try {
      for (let round = 0; ; round++) {
        remember({ request_id: id, action, state: 'pending' }); render();
        try {
          const value = await apiRequest(base, '/locks/' + action, { method: 'POST', body: { request_id: id, ...(owner && !code && state?.state_version ? { state_version: state.state_version } : {}), ...(code ? { totp: code } : {}) }, device: localStorage.getItem('wly-cockpit-device') });
          if (value.status === 'blocked') throw { data: value };
          receipt({ ...value, action }, true);
          break;
        } catch (error) {
          // 配对过的设备拿着旧状态点的：重读一次、用新状态再办一次
          if (!(owner && !code && round === 0 && error?.data?.error === 'public_state_changed')) throw error;
          remember(null); await refreshAccess(); id = requestId();
        }
      }
    } catch (error) {
      const data = error.data, reason = data?.error;
      if (reason === 'public_totp_required') { remember(null); waiting([], false); openLock(key, id); }
      else if (code && (reason?.startsWith('public_totp_') || reason === 'totp_verification_failed' || reason === 'public_state_changed')) {
        remember(null); lockIds[key] = requestId();
        if (Number.isFinite(data.cooldown_until_unix)) cooldownUntil = data.cooldown_until_unix;
        message(cooldownText());
        if (dailyLimit(data)) failed(key, dailyLimit(data), cooldownText());
        else if (reason === PAUSED) failed(key, pausedHead, pausedName(data, cooldownUntil, key === 'win' ? 'Windows 锁屏' : ''));
        else failed(key, cooldownText() || lockMessages[reason], key === 'win' ? 'Windows 锁屏' : '');
      } else {
        if (code) lockIds[key] = requestId();   // 这个号已经有了结果，再输码换新号
        receipt(reductionFailureResult(error, id, action)); if (reason === 'cockpit_owner_required') window.TrustModal?.show();
      }
    }
    finally { busy = false; waiting([], false); refreshAccess(); render(); if (openKey) refreshCooldown(); if (pending) recovery.start(); }
  }
  const recovery = createGrantRecovery(() => query(), { canQuery: () => !local && !!pending && !busy && !cancelling && !disconnected });
  // Windows 解锁：配对和没配对的设备都输六位码；正文只有请求号和码，不附状态版本
  async function unlockWindows(code) {
    if (local) return entry();
    if (busy || pending || disconnected || !canOfferWindowsUnlock() || windowsUnlockCooldown > clock() || !/^\d{6}$/.test(code)) return;
    const request_id = requestId(), action = 'windows-unlock', windowsAtSubmit = state.windows;
    busy = true; actionSequence++; windowsUnlockReceipt = '';
    begin(['win']);
    try {
      remember({ request_id, action, state: 'pending' }); render();
      const result = await apiRequest(base, '/unlocks/windows', { method: 'POST', body: { request_id, totp: code } });
      receipt({ ...result, action }, true, windowsAtSubmit);
    } catch (error) { receipt(reductionFailureResult(error, request_id, action)); }
    finally { busy = false; waiting([], false); refreshAccess(); render(); if (pending) recovery.start(); }
  }
  // Windows 锁屏（本人 11-28 01:21，M1153）：配对过的设备点“锁屏”，这颗原地滑开成“确认锁屏”，旁边照旧是“解锁”，始终两颗按钮；
  // 4 秒不点滑回“锁屏”，点“确认锁屏”才去锁（不用输码；没配对的设备照旧开码格输码）。按钮每次重画都是新的一颗，
  // 用 --slide-t（负的已过时间）让滑开、滑回和倒计时细线接着播，不从头再滑一遍。只管这一颗，结束授权那颗照旧另起一行确认。
  const LOCK_SLIDE = 420, LOCK_CONFIRM = 4000;
  let lockArmed = null, lockBack = 0, lockTimer = 0;
  function slideLock(b) {
    const armed = inlineAction?.key === 'win' && inlineAction.kind === 'close' ? inlineAction : null;
    if (lockArmed && !armed && Date.now() - lockArmed.at < LOCK_CONFIRM + LOCK_SLIDE) lockBack = Date.now();   // 刚才还开着才滑回；断线很久后按钮再出来不补滑
    lockArmed = armed;
    const since = Date.now() - (armed ? armed.at : lockBack);
    b.classList.add('btn--slide');
    b.style.setProperty('--slide-t', `${-since}ms`); b.style.setProperty('--confirm', `${LOCK_CONFIRM}ms`);
    if (armed || since < LOCK_SLIDE) {
      // 字包成一段：“确认”和“锁屏”在按钮里是同一行字（读屏、可见文字扫描都读成“确认锁屏”）；滑回播完就把“确认”拿掉
      const text = document.createElement('span'), more = document.createElement('span');
      more.className = 'btn__more'; more.textContent = '确认'; text.append(more, b.textContent); b.replaceChildren(text);
      if (!armed) { more.setAttribute('aria-hidden', 'true'); more.addEventListener('animationend', () => { more.remove(); b.classList.remove('is-disarming'); }, { once: true }); }
      b.classList.add(armed ? 'is-armed' : 'is-disarming');
    }
    b.onclick = () => {
      if (armed) { lockArmed = null; inlineAction = null; lock('win'); return; }
      if (windowsHints.close()) { setOpen(null); windowsHint = 'close'; render(); cells.win.querySelector('[data-kind="close"]')?.focus(); return; }
      setOpen(null);
      const now = inlineAction = { key: 'win', kind: 'close', label: '锁屏', at: Date.now() };
      clearTimeout(lockTimer); lockTimer = setTimeout(() => { if (inlineAction === now) { inlineAction = null; render(); } }, LOCK_CONFIRM);
      render(); cells.win.querySelector('[data-kind="close"]')?.focus();
    };
  }
  cancelButton.onclick = async () => {
    if (local) return entry();
    if (cancelling || pending?.cancel_unconfirmed) return;
    const current = attempt;
    if (current) {
      cancelling = true; render();
      try { cancelResult(await current.cancel(), current.cancelSubmitted); }
      catch (error) { cancelResult(error?.data, current.cancelSubmitted); }
      finally { cancelling = false; refreshAccess(); render(); if (pending) recovery.start(); }
    } else {
      await query(true);
      if (pending) recovery.start();
    }
  };
  const deals = {};
  for (const key of ['pd', 'ur', 'win']) {
    deals[key] = makeDeal(key, bar.querySelector('.dealbar__deals'));
  }
  deals.remote = makeDeal('remote', remoteBar.querySelector('.dealbar__deals'));
  function makeDeal(key, container, temporary = null) {
    const frag = document.getElementById('deal-tpl').content.cloneNode(true), root = frag.querySelector('.deal');
    root.dataset.key = key; container.append(frag);
    if (temporary) {
      root.classList.add('is-active');
      root.classList.toggle('is-lock', temporary.mode === 'once');
      root.querySelector('.go__btn').textContent = temporary.mode === 'once' ? '验证并批准' : '验证并开启';
    }
    const chips = [...root.querySelectorAll('.chip[data-h]')], own = root.querySelector('.chip--own input'), fill = root.querySelector('.chip--fill');
    const boxes = [...root.querySelectorAll('.code input')], go = root.querySelector('.go__btn');
    const ownChip = own.closest('.chip--own'); let hours = '', touched = false;
    if (key === 'remote') own.placeholder = '0.5–72';
    function pick(h) { hours = String(h); chips.forEach(c => c.setAttribute('aria-checked', String(c.dataset.h === hours))); own.value = chips.some(c => c.dataset.h === hours) ? '' : hours; ownChip.setAttribute('aria-checked', String(!!own.value)); }
    // 还能加多少：总上限（72 小时）减去所选项剩余的时长（以分钟计）。
    function room() {
      const p = state?.policy;
      if (!p || !Number.isFinite(p.maximum_minutes)) return null;
      return Math.max(0, p.maximum_minutes - (remainingMinutes(state[fields[key]], clock()) || 0));
    }
    const roomHours = m => Number((m / 60).toFixed(2));
    // 填的超过还能加的，直接收回到上限（本人 11-24）
    function clamp() {
      const m = room(), asked = parseFloat(hours);
      if (m === null || !(asked > roomHours(m)) || m < (state.policy.minimum_minutes || 30)) return;
      pick(roomHours(m));
    }
    chips.forEach(c => c.onclick = () => { touched = true; pick(c.dataset.h); sync(); });
    own.oninput = () => { touched = true; hours = own.value; chips.forEach(c => c.setAttribute('aria-checked', 'false')); ownChip.setAttribute('aria-checked', String(!!own.value)); sync(); };
    fill.onclick = () => { const m = room(); if (m === null) return; touched = true; pick(roomHours(m)); sync(); };
    const code = () => boxes.map(b => b.value).join('');
    function sync() {
      const p = state?.policy, retry = !temporary && canRetryPending(key);
      root.classList.toggle('is-retry', retry);
      go.classList.toggle('is-busy', busy && root.classList.contains('is-waiting'));
      if (key === 'remote') {
        const stop = remoteChoice?.stop, wait = cooldownText();
        go.disabled = !remoteChoice || busy || !!pending || disconnected || !!wait || !/^\d{6}$/.test(code())
          || !stop && (!remoteReady(remoteChoice.target) || durationMinutes(hours) === null);
        root.querySelector('.go__msg').textContent = wait || (stop ? '输 6 位动态码' : '输 6 位动态码 · 重启自动停');
        return;
      }
      // 可用不足的预设置灰；“补充到上限”和自己填的格子写明还能加几小时（本人 11-24：上限 72 小时）
      const m = room(), least = p?.minimum_minutes || 30;
      clamp();
      for (const c of chips) {
        const over = m !== null && durationMinutes(c.dataset.h) > m;
        c.disabled = over; c.title = over ? `超过还能加的 ${roomHours(m)} 小时` : '';
      }
      fill.disabled = m === null || m < least;
      fill.title = m === null ? '' : m < least ? '已经到 72 小时上限' : `补到 ${roomHours(m)} 小时（总共最多 72 小时）`;
      own.disabled = m !== null && m < least;
      own.setAttribute('aria-label', `自己填几小时，0.5 到 ${m === null ? 72 : roomHours(m)}`);
      const minutes = durationMinutes(hours);
      if (key === 'win' && winUnlock) { go.disabled = busy || !!pending || disconnected || !canOfferWindowsUnlock() || !/^\d{6}$/.test(code()) || windowsUnlockCooldown > clock(); return; }
      if (root.classList.contains('is-lock')) { go.disabled = busy || !!pending || disconnected || !/^\d{6}$/.test(code()) || cooldownUntil > clock(); return; }
      if (!temporary) go.textContent = retry ? '重新验证' : '验证';
      if (retry) { go.disabled = busy || disconnected || !/^\d{6}$/.test(code()) || cooldownUntil > clock(); return; }
      go.disabled = busy || !!pending || !fresh(key) || !/^\d{6}$/.test(code()) || minutes === null || !p?.factor?.available || cooldownUntil > clock() || minutes < p.minimum_minutes || minutes > m;
    }
    // 整段码（粘贴、手机键盘的剪贴板条、短信自动填、苹果的一次性码）：格子不限 1 位，整段进来再分到各格。
    // 够 6 位就从第 1 格填满（在哪一格粘都一样），不够 6 位从这一格往后填；光标停在最后填上的那格。
    // 全角数字照半角算，空格、横杠去掉；整段短信里有一串正好 6 位的数，就取那一串。
    const digitsOf = text => String(text || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\D/g, '');
    const codeOf = text => { const plain = String(text || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); return plain.match(/(?:^|\D)(\d{6})(?!\d)/)?.[1] || digitsOf(plain); };
    const spread = (i, digits) => {
      root.classList.remove('has-error'); boxes.forEach(b => { b.placeholder = ''; });
      const from = digits.length >= boxes.length ? 0 : i, part = digits.slice(0, boxes.length - from);
      [...part].forEach((n, j) => { boxes[from + j].value = n; });
      const last = boxes[from + part.length - 1]; last.focus(); last.setSelectionRange?.(1, 1); sync();
    };
    boxes.forEach((box, i) => {
      box.oninput = e => {
        // 一位一位手打：只留这次打的那一位；一次进来不止一位（没走粘贴事件、直接插进格子的整段）：照整段分到各格
        const typed = /^insert(Text|CompositionText)$/.test(e.inputType || '') ? digitsOf(e.data) : '';
        if (digitsOf(box.value).length > 1 && typed.length !== 1) return spread(i, codeOf(box.value));
        if (root.classList.contains('has-error')) { root.classList.remove('has-error'); boxes.forEach(b => { b.placeholder = ''; }); }
        box.value = typed || digitsOf(box.value).slice(-1); if (box.value) boxes[i + 1]?.focus(); sync();
      };
      box.onkeydown = e => { if (e.key === 'Backspace' && !box.value) boxes[i - 1]?.focus(); if (e.key === 'Enter' && !go.disabled) go.click(); };
      box.onpaste = e => { e.preventDefault(); const digits = codeOf(e.clipboardData?.getData('text')); if (digits) spread(i, digits); };
    });
    // 提交时把光标从码格里拿走：回车提交后格子里不留闪着的光标和黑框（本人 11-24 M800）
    go.onclick = () => {
      const typed = code(); boxes.forEach(b => { b.value = ''; });
      if (boxes.includes(document.activeElement)) document.activeElement.blur();
      if (key === 'remote') sendRemote(remoteChoice, hours, typed);
      else if (temporary) temporary.submit(typed, hours);
      else if (key === 'win' && winUnlock) unlockWindows(typed);
      else if (root.classList.contains('is-lock')) lock(key, typed);
      else submit(key, hours, typed);
    };
    return { root, sync, reset() {
        pick(2); boxes.forEach(b => { b.value = ''; b.placeholder = ''; }); root.classList.remove('has-error');
      }, defaults() { if (key !== 'remote' && !touched && Number.isFinite(state?.policy?.default_minutes)) pick(state.policy.default_minutes / 60); },
      clear() { if (!root.classList.contains('is-waiting') && !root.classList.contains('has-error')) boxes.forEach(b => { b.placeholder = ''; }); } };
  }
  // unlock：Windows 那一块开的是解锁（样子和锁屏一样只有码格，按钮写“解锁”）；不给就沿用现在开着的那种
  function setOpen(key, locking = deals[key]?.root.classList.contains('is-lock'), unlock = key === 'win' && unlocking()) {
    if (remoteChoice) {
      remoteChoice = null; remoteBar.classList.remove('is-open');
      deals.remote.root.classList.remove('is-active'); deals.remote.reset();
    }
    if (remoteStopArmed) {
      if (Date.now() - remoteStopArmed.at < LOCK_CONFIRM + LOCK_SLIDE) remoteStopBack[remoteStopArmed.target] = Date.now();
      remoteStopArmed = null; clearTimeout(remoteStopTimer);
    }
    inlineAction = null; windowsHint = '';
    unlock = key === 'win' && !!unlock;
    if (openKey === 'win' && (key !== 'win' || unlock !== winUnlock)) deals.win.root.querySelectorAll('.code input').forEach(box => { box.value = ''; });
    openKey = key; winUnlock = unlock; bar.classList.toggle('is-open', !!key);
    if (key) { deals[key].root.classList.toggle('is-lock', !!locking); deals[key].root.querySelector('.go__btn').classList.toggle('btn--ink', !locking); deals[key].root.querySelector('.go__btn').textContent = unlock ? '解锁' : locking ? ({ pd: '锁定', ur: '结束', win: '锁屏' })[key] : '验证'; }
    for (const k of ['pd', 'ur', 'win']) { cells[k].classList.toggle('is-open', key === k); deals[k].root.classList.toggle('is-active', key === k); }
    if (key) { const b = cells[key].querySelector(`[data-kind="${unlock ? 'unlock' : locking ? 'close' : 'open'}"]`); if (b) wrap.style.setProperty('--nx', (b.getBoundingClientRect().left + b.offsetWidth / 2 - wrap.getBoundingClientRect().left) + 'px'); }
  }
  function validRemote(item) {
    return item?.installed === false || ['running', 'stopped'].includes(item?.state);
  }
  function remoteRow(target) {
    const remote = state?.remote_control, item = remote?.targets?.[target], at = remote?.observed_at_unix;
    const kept = lastGood[meta.viewer?.kind === 'owner' ? 'owner' : 'public'][target];
    const current = validRemote(item) && !(kept?.observed_at_unix > at);
    const data = current ? { ...item, observed_at_unix: at } : kept;
    return { target, data, current, running: data?.installed !== false && data?.state === 'running' };
  }
  function remoteReady(target) {
    return remoteRow(target).current && fresh('remote');
  }
  function pointRemote() {
    const button = standby.querySelector('[data-remote-open="true"]');
    if (button) remoteBar.style.setProperty('--nx', (button.getBoundingClientRect().left + button.offsetWidth / 2 - remoteBar.getBoundingClientRect().left) + 'px');
  }
  function slideRemoteStop(button, choice) {
    const armed = remoteStopArmed?.target === choice.target ? remoteStopArmed : null;
    if (armed) button.setAttribute('aria-label', `确认停用 ${remoteNames[choice.target]}`);
    const since = Date.now() - (armed ? armed.at : remoteStopBack[choice.target] || 0);
    button.classList.add('btn--slide');
    button.style.setProperty('--slide-t', `${-since}ms`); button.style.setProperty('--confirm', `${LOCK_CONFIRM}ms`);
    if (armed || since < LOCK_SLIDE) {
      const text = document.createElement('span'), more = document.createElement('span');
      more.className = 'btn__more'; more.textContent = '确认'; text.append(more, button.textContent); button.replaceChildren(text);
      if (!armed) { more.setAttribute('aria-hidden', 'true'); more.addEventListener('animationend', () => { more.remove(); button.classList.remove('is-disarming'); }, { once: true }); }
      button.classList.add(armed ? 'is-armed' : 'is-disarming');
    }
    button.onclick = () => {
      if (armed) { remoteStopArmed = null; clearTimeout(remoteStopTimer); sendRemote(choice); return; }
      if (state?.policy?.actions?.remote_control !== true) { setOpen(null); render(); return toast(false, '备用远控开关未开启'); }
      setOpen(null);
      const now = remoteStopArmed = { target: choice.target, at: Date.now() };
      clearTimeout(remoteStopTimer);
      remoteStopTimer = setTimeout(() => {
        if (remoteStopArmed === now) { remoteStopBack[choice.target] = Date.now(); remoteStopArmed = null; render(); }
      }, LOCK_CONFIRM);
      render();
      standby.querySelector(`[data-remote-stop="${choice.target}"]`)?.focus();
    };
  }
  function closePanel() {
    const choice = remoteChoice;
    setOpen(null);
    render();
    if (choice) standbySlots[choice.target].querySelector(`[data-remote-action="${choice.label}"]`)?.focus({ preventScroll: true });
  }
  function chooseRemote(choice) {
    const { target, stop, label } = choice;
    const close = remoteChoice?.target === target && remoteChoice.stop === stop;
    if (close) return closePanel();
    if (!remoteChoice) setOpen(null);
    else if (remoteStopArmed) {
      if (Date.now() - remoteStopArmed.at < LOCK_CONFIRM + LOCK_SLIDE) remoteStopBack[remoteStopArmed.target] = Date.now();
      remoteStopArmed = null; clearTimeout(remoteStopTimer);
    }
    if (state?.policy?.actions?.remote_control !== true) { setOpen(null); render(); return toast(false, '备用远控开关未开启'); }
    if (local) return entry();
    if (stop && meta.viewer?.kind === 'owner') return sendRemote(choice);
    remoteChoice = choice;
    const form = deals.remote;
    form.reset(); form.root.classList.toggle('is-stop', stop); form.root.classList.add('is-active');
    form.root.querySelector('.go__btn').textContent = label;
    form.root.setAttribute('aria-label', label + ' ' + remoteNames[target]);
    remoteBar.classList.add('is-open'); render(); refreshCooldown();
    form.root.querySelector('.code input').focus({ preventScroll: true });
  }
  function renderRemote() {
    const metaLine = standby.querySelector('.standby__meta');
    const remote = state?.remote_control, enabled = state?.policy?.actions?.remote_control === true;
    const rows = targets.map(remoteRow);
    const running = rows.filter(row => row.running);
    // 只有两款来自同一次读数时才能合写总读取时刻，缺一款时各自在微槽内保留原时刻。
    const together = rows.every(row => row.data && row.data.installed !== false && row.current === rows[0].current
      && row.data.observed_at_unix === rows[0].data.observed_at_unix);
    if (remoteChoice && !busy) {
      const row = rows.find(r => r.target === remoteChoice.target);
      if (!enabled || row.data?.installed === false || row.running !== remoteChoice.running) setOpen(null);
    }
    if (remoteStopArmed && (!enabled || disconnected || !rows.find(r => r.target === remoteStopArmed.target)?.running)) {
      remoteStopArmed = null; clearTimeout(remoteStopTimer);
    }
    standby.classList.toggle('is-on', !!running.length);
    const wait = () => {
      const W = window.LiveWait, node = document.createElement('span');
      if (W && (disconnected || showRead)) {
        node.innerHTML = W.waitCell(disconnected || accessRead?.readFailed ? W.againWord : W.waitWord, '备用远控');
        if (!disconnected && !reading) node.insertAdjacentHTML('beforeend', W.waitMissingHtml(accessRead?.nextAt, remote?.gap, accessRead?.readFailed));
      }
      return node;
    };
    const hasData = rows.some(row => row.data);
    metaLine.replaceChildren();
    metaLine.dataset.wait = disconnected && !hasData ? 'offline' : '';
    if (!hasData) metaLine.append(wait());
    else if (together) {
      const seen = observation(rows[0].data, false, !rows[0].current);
      if (seen) metaLine.append(seen);
    } else if (pending?.target) metaLine.textContent = remoteNames[pending.target] + ' 待确认';
    else metaLine.textContent = '状态分项显示';
    for (const { target, data, current, running: active } of rows) {
      const slot = standbySlots[target];
      if (!slot) continue;
      const stateEl = slot.querySelector('.standby__slot-state'), actsEl = slot.querySelector('.standby__slot-acts');
      const missing = data?.installed === false;
      const at = current && !disconnected ? clock() : data?.observed_at_unix;
      const end = data?.expires_at_unix > 0 ? untilText(data.expires_at_unix * 1000, at) : '';
      slot.classList.toggle('is-on', active);
      const focused = document.activeElement;
      const restore = focused?.dataset?.remoteAction && actsEl.contains(focused) ? focused.dataset.remoteAction : null;
      stateEl.replaceChildren(); actsEl.replaceChildren();
      if (pending?.target === target) stateEl.textContent = '结果待确认';
      else if (missing) stateEl.textContent = '未安装';
      else if (active) stateEl.textContent = end || '运行中';
      else if (data) stateEl.textContent = '冷备';
      else if (hasData && (showRead || disconnected)) stateEl.append(wait());
      else stateEl.textContent = '\u00a0';
      if (data && !together) {
        const seen = observation(data, false, !current);
        if (seen) stateEl.append(' · ', seen);
      }
      for (const stop of active ? [false, true] : [false]) {
        const label = stop ? '停用' : active ? '延长' : '开启';
        const selected = remoteChoice?.target === target && remoteChoice.stop === stop && remoteChoice.label === label;
        const spinning = busy && remoteBusyTarget?.target === target && remoteBusyTarget.stop === stop && !remoteChoice;
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn'; button.dataset.moPress = '';
        button.dataset.remoteAction = label;
        button.textContent = selected ? '收起' : label;
        button.setAttribute('aria-label', selected ? `收起 ${remoteNames[target]} ${label}面板` : label + ' ' + remoteNames[target]);
        if (stop) button.dataset.remoteStop = target;
        button.classList.toggle('guest-action', meta.viewer?.kind === 'public' && !local && !remoteChoice);
        button.classList.toggle('is-busy', spinning);
        if (selected) button.dataset.remoteOpen = 'true';
        const why = disconnected ? offlineNote.lastElementChild.textContent : missing ? '未安装' : busy ? '正在办理'
          : pending ? '正在核对上次请求' : !state || enabled && !stop && (!current || !fresh('remote')) ? '请等状态更新后再办' : '';
        if (why) { button.disabled = true; button.title = button.dataset.disabledReason = why; }
        const choice = { target, stop, label, running: active };
        if (stop && meta.viewer?.kind === 'owner' && !local) slideRemoteStop(button, choice);
        else {
          if (!local && enabled) {
            button.setAttribute('aria-expanded', String(selected));
            button.setAttribute('aria-controls', remoteBar.id);
          }
          button.onclick = () => chooseRemote(choice);
        }
        actsEl.append(button);
        if (restore === label) button.focus({ preventScroll: true });
      }
    }
    if (remoteChoice) pointRemote();
  }
  async function sendRemote({ target, stop }, hours, totp) {
    if (local || busy || pending || disconnected || state?.policy?.actions?.remote_control !== true) return;
    if ((!stop || meta.viewer?.kind !== 'owner') && (!/^\d{6}$/.test(totp) || cooldownUntil > clock())) return;
    const item = state.remote_control?.targets?.[target];
    if (item?.installed === false || !stop && (!remoteReady(target) || durationMinutes(hours) === null)) return;
    const op = stop ? 'stop' : 'start', action = 'remote-control-' + op, request_id = requestId();
    const body = { request_id, target, ...(!stop && { duration_hours: Number(hours) }), ...(totp && { totp }) };
    busy = true; remoteBusyTarget = { target, stop }; actionSequence++; begin(['remote']);
    try {
      remember({ request_id, target, action, state: 'pending' }); render();
      let value;
      try { value = await apiRequest(base, `/remote-control/${op}`, { method: 'POST', body, timeout: 35000 }); }
      catch (error) {
        value = reductionFailureResult(error, request_id, action);
        if (error.httpStatus >= 400 && error.httpStatus < 500 && error.data?.error && !error.data.state) value.state = 'failed';
      }
      remoteReceipt(value);
    } finally {
      busy = false; remoteBusyTarget = null; waiting([], false); refreshAccess(); render(); if (pending) recovery.start();
    }
  }
  function remoteReceipt(value) {
    if (!pending) return;
    const { request_id, target, action } = pending;
    const inFlight = ['verifying', 'pending', 'unknown'].includes(value.state);
    if (value.request_id && value.request_id !== request_id || value.target && value.target !== target
      || value.action && value.action !== action && !(inFlight && value.action === 'remote-control')) return;
    waiting([], false);
    if (value.status === 'pass' && value.state === 'succeeded' && value.request_id === request_id && value.target === target && value.action === action) {
      const remote_control = value.remote_control;
      if (remote_control && state && !(state.remote_control?.observed_at_unix > remote_control.observed_at_unix)) {
        state = { ...state, remote_control }; rememberReading({ remote_control }, meta.viewer?.kind);
        shown = { at: clock(), parts: { ...(shown?.parts || {}), remote_control } };
      }
      const verb = action === 'remote-control-stop' ? '已停用' : remoteChoice?.running ? '已延长' : '已开启';
      remember(null); setOpen(null); celebrate(['remote'], target);
      const end = action === 'remote-control-start' && value.expires_at_unix > 0 ? ' · ' + untilText(value.expires_at_unix * 1000) : '';
      toast(true, remoteNames[target] + ' ' + verb + end);
    } else if (value.status === 'blocked' || ['failed', 'expired', 'cancelled'].includes(value.state)) {
      remember(null);
      if (Number.isFinite(value.cooldown_until_unix)) cooldownUntil = value.cooldown_until_unix;
      failed('remote', value.message || errorMessages[value.error] || '备用远控这次没办成', cooldownText());
    } else if (!inFlight) setOpen(null);
  }
  const offlineNote = document.querySelector('.auth-offline');
  const directoryFault = document.querySelector('[data-directory-fault]');
  const directoryError = document.querySelector('[data-directory-error]');
  function renderDirectoryFault() {
    const row = state?.automatic_results?.['35'];
    const owner = meta.viewer?.kind === 'owner';
    directoryFault.hidden = disconnected || row?.state !== 'error';
    const raw = !directoryFault.hidden && row.detail;
    directoryError.hidden = !raw;
    if (!raw) directoryError.open = false;
    directoryError.querySelector('code').replaceChildren(...(raw || '').split(/(?<=_)(?=\w)/).flatMap((part, index) =>
      index ? [document.createElement('wbr'), part] : [part]));
    if (directoryFault.hidden) { directoryFault.textContent = ''; return; }
    const at = window.Live.automaticTime(row.at);
    const kind = owner || at ? row.kind : undefined;
    const program = '看守个人资料的程序', recovery = ['它恢复后', '这一行自动消失'];
    let phrases;
    if (kind === 'stopped') {
      const beforeStop = state.personal_data?.observed_at_unix * 1000 <= Date.parse(row.at);
      const previous = [beforeStop ? '上面是它停之前' : '上面是上一次', '查到的状态；'];
      phrases = [program + ' ', ...(at ? [at + ' 起'] : []), '没在运行' + (owner ? '，' : '；'),
        ...(owner ? previous : []), ...recovery];
    } else if (kind === 'check') {
      phrases = [...(owner ? [] : [program + ' ']), at ? at + ' 那次' : '这次', '检查出错' + (owner ? '，' : ''),
        ...(owner ? ['上面是上一次', '查到的状态'] : [])];
    } else {
      phrases = ['看守个人资料的', '程序出了故障；', ...recovery];
    }
    directoryFault.style.letterSpacing = 'normal';
    directoryFault.style.marginInlineEnd = '-.5em';
    directoryFault.replaceChildren(...phrases.flatMap((text, index) => {
      const span = document.createElement('span');
      span.textContent = text;
      span.style.whiteSpace = 'nowrap';
      return index ? [document.createElement('wbr'), span] : [span];
    }));
  }
  function render() {
    const missingStatus = '请刷新以核对授权状态。';
    const staleStatus = '状态不是最新的，刷新后再试';
    const now = disconnected ? Date.parse(meta.at) / 1000 : clock();
    if (unlocking() && !busy && !canOfferWindowsUnlock()) setOpen(null);
    offlineNote.hidden = !disconnected;
    renderDirectoryFault();
    cancelButton.disabled = cancelling || !!pending?.cancel_unconfirmed || !!attempt?.cancelSubmitted || busy && !attempt;
    for (const [key, cell] of Object.entries(cells)) {
      const real = state?.[fields[key]], kept = noReading(real) ? lastGood[meta.viewer?.kind === 'owner' ? 'owner' : 'public'][key] : null;
      // 用上次的有效读数时，状态按那次采样的时刻算（“几点的状态：到今天几点”），不当成现在的
      const grant = kept || real, at = kept ? kept.observed_at_unix : now;
      const active = key === 'win' ? grant?.state === 'unlocked' : remainingMinutes(grant, at) > 0;
      const privateState = grant?.state === 'private';
      const guardFault = key === 'pd' && !directoryFault.hidden;
      const privateDisplay = privateState || guardFault && meta.viewer?.kind !== 'owner';
      cell.classList.toggle('is-on', active && !(guardFault && privateDisplay));
      cell.classList.toggle('is-private', privateDisplay);
      cell.classList.toggle('has-receipt', !disconnected && !!lockedAt[key]);
      const stateLine = cell.querySelector('.cell__state');
      const loading = reading && !disconnected && !state && !kept && !accessRead?.readFailed;
      // 等待提示只占状态行。断线由页顶说明，状态格保留上次有效读数或只留细条。
      const waiting = loading && showRead ? 'reading' : disconnected && noReading(grant) ? 'offline' : '';
      if (waiting) stateLine.dataset.wait = waiting; else delete stateLine.dataset.wait;
      const W = window.LiveWait;
      if (waiting && W) stateLine.innerHTML = W.waitCell(waiting === 'reading' ? W.waitWord : W.againWord, '授权状态');
      else if (!state && accessRead?.meta?.status === 403 && accessRead.viewer?.kind === 'public' && !kept) stateLine.textContent = '可信设备可见';
      else if (!loading && !disconnected && !privateDisplay && noReading(grant) && W)
        stateLine.innerHTML = W.waitMissingHtml(accessRead?.nextAt, real?.unknown_text || real?.gap, accessRead?.readFailed);
      else stateLine.textContent = loading ? '\u00a0' : disconnected && noReading(grant) ? '' : privateDisplay ? disconnected ? '可信设备可见' : ''
        : key === 'win' ? ({ locked: '已锁屏', unlocked: '没锁', no_session: '没有登录' }[grant?.state] || '待核对')
        : active ? untilText(grant.expires_at_unix * 1000, at) : noReading(grant) ? missingStatus : key === 'pd' ? '锁着' : '关着';
      if (privateDisplay && !disconnected) {
        const note = document.createElement('button'); note.type = 'button'; note.className = 'trust-note'; note.dataset.trustView = '';
        note.textContent = '可信设备可见'; stateLine.append(note);
      }
      const seen = !(guardFault && privateDisplay) && (state || kept) ? observation(grant, guardFault) : null;
      if (seen) stateLine.append(' · ', seen);
      let result = cell.querySelector('.cell__receipt');
      if (!result) { result = document.createElement('p'); result.className = 'cell__receipt'; result.setAttribute('aria-live', 'polite'); stateLine.after(result); }
      if (key === 'win' && windowsHint && !windowsHints[windowsHint]()) windowsHint = '';
      const winNote = key === 'win' && ((windowsHint && windowsHints[windowsHint]()) || winMessage || windowsUnlockReceipt || (windowsReadAs('no_session') ? noSessionText : ''));
      result.hidden = disconnected || !(key === 'win' ? winNote : lockedAt[key]); result.replaceChildren();
      if (!result.hidden && key === 'win') result.textContent = winNote;
      else if (!result.hidden) { const title = document.createElement('strong'); title.textContent = key === 'pd' ? '已锁上' : '已结束'; result.append(title); }
      const acts = cell.querySelector('.cell__acts'); acts.replaceChildren();
      cell.querySelector('.cell__inline')?.remove();
      const actions = loading || !disconnected && key === 'win' && ['windows', 'windows-unlock'].includes(pending?.action) ? [] : key === 'win' ? [['锁屏', 'close'], ['解锁', 'unlock']]
        : [[active ? '延长' : key === 'pd' ? '解锁' : '开启', 'open'], ...(active || privateState ? [[key === 'pd' ? '锁定' : '结束', 'close']] : [])];
      for (const [label, kind] of actions) {
        const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.dataset.kind = kind;
        b.classList.toggle('guest-action', meta.viewer?.kind === 'public' && !local);
        // 禁用时写明原因（悬停可见，扫描也认 data-disabled-reason）。锁定、结束随时能点，不等“状态是最新的”（本人 11-24）；
        // Windows 解锁也随时能点：读数旧了、读不准照样开码格，由电脑那头按真状态办
        const anytime = (kind === 'close' || kind === 'unlock') && !local;
        const why = disconnected ? offlineNote.lastElementChild.textContent : !state ? missingStatus : !anytime && !state.entry ? '正在检查办理入口' : local ? '' : busy ? '正在办上一步'
          : pending ? '还有一步在等确认' : !anytime && !privateState && (kept || !fresh(key) || kind !== 'unlock' && !state.state_version) ? staleStatus : '';
        b.disabled = !!why; if (why) { b.dataset.disabledReason = why; b.title = why; }
        const sampled = grant?.observed_at_unix;
        if (why === staleStatus && Number.isFinite(sampled) && sampled > 0 && Math.abs(now - sampled) > 120) {
          const note = document.createElement('span'); note.className = 'cell__stale-note';
          note.textContent = `${readingStamp(sampled * 1000)} 的状态，等更新后再办`;
          acts.append(note);
        }
        // 配对设备点锁定个人资料也开码格（要输码），只有结束授权、锁屏还是“再点一下确认”
        const inline = local || kind === 'close' && meta.viewer?.kind === 'owner' && !privateState && key !== 'pd';
        if (inline) b.setAttribute('aria-expanded', String(inlineAction?.key === key && inlineAction?.kind === kind));
        else if (kind === 'unlock') b.setAttribute('aria-expanded', String(unlocking()));
        else if (kind === 'open' && !privateState) b.setAttribute('aria-expanded', String(openKey === key && !deals[key].root.classList.contains('is-lock')));
        else if (kind === 'close') b.setAttribute('aria-expanded', String(openKey === key && deals[key].root.classList.contains('is-lock') && !unlocking()));
        b.onclick = () => {
          // Windows：读数说不用办（没锁点解锁、已锁点锁屏、没有登录会话、后台没开远程解锁），收起码格，卡上说一句
          if (key === 'win' && windowsHints[kind]?.()) { setOpen(null); windowsHint = kind; render(); cells.win.querySelector(`[data-kind="${kind}"]`)?.focus(); return; }
          if (inline) {
            const again = inlineAction?.key === key && inlineAction?.kind === kind;
            setOpen(null);
            inlineAction = again ? null : { key, kind, label };
            render();
            if (!again) cells[key].querySelector('.cell__inline :is(a,button)')?.focus();
          } else if (kind === 'unlock') {
            const again = unlocking();
            setOpen(again ? null : 'win', true, !again);
            if (!again) message(cooldownText(windowsUnlockCooldown) || '输动态码确认是本人');
            render();
            cells.win.querySelector('[data-kind="unlock"]')?.focus();
          } else if (privateState) {
            if (kind === 'close') lock(key);
            else window.TrustModal?.show();
          } else if (kind === 'open') {
            if (key === 'ur' && !ownerDeadlineGrant()) { setOpen(null); render(); return toast(false, grantPolicyErrors.public_grant_policy_unavailable); }
            setOpen(openKey === key ? null : key, false);
            render();
            if (openKey) refreshCooldown();
            cells[key].querySelector('[data-kind="open"]')?.focus();
          } else lock(key);
        };
        if (key === 'win' && kind === 'close' && inline && !local) slideLock(b);
        acts.append(b);
      }
      // 这一块的请求发出去、还没出结果时，“取消请求”跟在锁定／结束后面
      if (key !== 'win' && !disconnected && pending && !pending.action && pending.key === key && grantResultNeedsQuery(pending)) acts.append(cancelButton);
      if (inlineAction?.key === key && (local || key !== 'win') && !disconnected && !pending && actions.some(([, kind]) => kind === inlineAction.kind)) {
        const panel = document.createElement('p'); panel.className = 'cell__inline';
        if (local && inlineAction.kind === 'open') {
          const go = document.createElement('button'); go.type = 'button'; go.className = 'btn';
          go.textContent = `去授权页验证并${inlineAction.label}`; go.onclick = entry;
          panel.append(go);
        } else if (local) {
          const link = document.createElement('a');
          link.href = state.entry; link.target = '_blank'; link.rel = 'noopener';
          link.textContent = '限时通行证 ↗';
          panel.append(`在原授权入口完成${inlineAction.label}。`, link);
        } else {
          const confirm = document.createElement('button'); confirm.type = 'button'; confirm.className = 'btn';
          confirm.textContent = `确认${inlineAction.label}`;
          confirm.onclick = () => { inlineAction = null; lock(key); };
          panel.append(confirm);
        }
        acts.after(panel);
      }
    }
    renderRemote();
    for (const d of Object.values(deals)) { d.defaults(); d.sync(); d.clear(); }
    if (syncTemporary) syncTemporary();
  }
  window.addEventListener('focus', () => { if (openKey || remoteChoice) refreshCooldown(); if (!local && pending && !busy) recovery.start(); });
  window.addEventListener('resize', () => { if (openKey) setOpen(openKey); if (remoteChoice) pointRemote(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  // 聊天链接只定位这一件事。普通打开时由电脑列出待办，页面不保存申请、验证码或授权结果。
  function temporaryRequests() {
    const cards = new Map(), anchor = document.querySelector('.cells');
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
    const path = (...parts) => ['/temporary', ...parts].join('/');
    const owner = () => meta.viewer?.kind === 'owner' && window.Live.canOwnerAct();
    let target, enabled, version = 0, timer, hint, ticker, firstRead;
    // 与三卡同轮取数。配对标记只用于提前发起读取，正式确认本人设备后才使用回包。
    async function startRead() {
      const value = await apiRequest(base, target ? path(target) : path());
      return { ...value, receivedAt: performance.now() };
    }
    const waiting = row => ['pending', 'verifying'].includes(row.state) || row.state === 'approved' && row.mode === 'once';
    function reset(keepHint = false) {
      version++; clearTimeout(timer); clearInterval(ticker); ticker = null;
      for (const card of cards.values()) card.node.remove();
      cards.clear();
      if (!keepHint) { hint?.remove(); hint = null; }
    }
    function note(text) {
      if (!hint) {
        hint = document.createElement('p'); hint.className = 'temporary glass'; hint.role = 'status';
        anchor.before(hint);
      }
      if (hint.textContent !== text) hint.textContent = text;
    }
    function button(label, mode, click) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'temporary__choice'; b.textContent = label;
      b.dataset.mode = mode; b.dataset.moPress = ''; b.onclick = click;
      return b;
    }
    function draw(card, mode = '') {
      const { node } = card, height = node.offsetHeight;
      const filled = !!node.querySelector('h2').textContent;
      fill(card, mode);
      if (!filled) return;
      const next = node.offsetHeight;
      if (height !== next) node.animate([{height: height + 'px'}, {height: next + 'px'}],
        {duration: 440, easing: getComputedStyle(node).getPropertyValue('--ease').trim()});
      node.querySelector('.temporary__actions').animate(
        [{opacity: 0, translate: '0 -8px'}, {opacity: 1, translate: '0 0'}], {duration: 320, easing: 'ease-out'});
    }
    function fill(card, mode) {
      const { node, row } = card, id = row.request_id;
      const title = node.querySelector('h2'), detail = node.querySelector('p'), actions = node.querySelector('.temporary__actions');
      const global = row.mode === 'unrestricted', until = row.authorization_expires_at_unix;
      node.querySelector('[data-left]').hidden = row.state !== 'pending';
      card.form = null; actions.inert = false; actions.replaceChildren();
      title.textContent = row.action;
      detail.textContent = row.object;
      if (row.state === 'pending') {
        if (!mode) {
          const validity = document.createElement('small'); validity.textContent = '申请 30 分钟内有效';
          actions.append(button('只放行这件事', 'once', () => draw(card, 'once')),
            button('全局限时无限制授权', 'unrestricted', () => draw(card, 'unrestricted')),
            button('拒绝', 'reject', () => send(card, 'reject', {})), validity);
        } else {
          const once = mode === 'once';
          title.textContent = once ? '只放行这件事' : '为主机开启全局限时无限制授权';
          detail.textContent = row.action + ' · ' + row.object + '\n' + (once ? '输入六位动态码，只批准这一次。其他授权保持不变。'
            : '授权期间，已接入的其他 AI 和对话也能使用。个人资料同时解锁，副机核实后可沿用。');
          card.form = makeDeal('ur', actions, { mode, submit(totp, hours) {
            send(card, mode, once ? { totp } : { totp, duration_hours: hours, state_version: state?.state_version });
          } });
          card.form.defaults(); card.form.sync();
          actions.append(button('返回', 'back', () => draw(card)));
          card.form.root.querySelector('.code input').focus();
        }
        tick(card);
        return;
      }
      if (row.state === 'verifying') {
        actions.textContent = '电脑正在核对这次申请…';
        return;
      }
      const results = {
        approved: global ? ['这次申请已批准', '原定到' + window.Live.stamp(until * 1000) + '。当前状态见下方「无限制授权」。']
          : ['本次已批准', '只放行这件事。执行结果请看原对话。'],
        consumed: ['本次已批准', 'AI 已领取本次放行，执行结果请看原对话。'],
        rejected: ['已拒绝', '这次申请不会放行。其他授权保持不变。'],
        expired: ['申请已过期', '这次申请已失效。仍要办理时，请让 AI 重新发起。'],
        unknown: ['还没确认授权结果', '请先核对下方的授权状态，页面不会重复提交。'],
      };
      const result = results[row.state] || results.unknown;
      title.textContent = result[0]; detail.textContent = result[1];
      actions.append(button('收起', 'back', () => {
        node.remove(); cards.delete(id);
        if (!cards.size) { clearInterval(ticker); ticker = null; }
        if (target === id) { history.replaceState(history.state, '', location.pathname + location.search); sync(); }
      }));
    }
    function tick(card) {
      if (card.row.state !== 'pending') return;
      if (card.cooldown && clock() >= card.cooldown) { card.cooldown = 0; card.form?.sync(); }
      const seconds = Math.max(0, Math.ceil((card.deadline - Date.now()) / 1000));
      card.node.querySelector('time').textContent = Math.floor(seconds / 60) + ':' + pad(seconds % 60);
      card.node.querySelector('.temporary__actions').inert = card.sending || !seconds;
      if (!seconds && !card.checking) { card.checking = true; schedule(0); }
    }
    function update(row, now) {
      const id = row.request_id;
      if (!uuid.test(id) || target && target !== id) return;
      let card = cards.get(id);
      if (!card) {
        const node = document.getElementById('temporary-tpl').content.firstElementChild.cloneNode(true);
        node.querySelector('[data-origin]').textContent = [row.source, row.target, readingStamp(row.issued_at_unix * 1000) + ' 发起'].join('　·　');
        card = { node, sending: false }; cards.set(id, card); anchor.before(node);
        ticker ||= setInterval(() => { for (const item of cards.values()) tick(item); }, 1000);
      }
      const changed = card.row?.state !== row.state;
      if (changed) card.checking = false;
      card.row = row;
      card.deadline = Date.now() + (row.expires_at_unix - now) * 1000;
      if (changed) {
        draw(card);
        if (row.mode === 'unrestricted' || row.state === 'unknown') refreshAccess();
      } else tick(card);
    }
    function schedule(ms) {
      clearTimeout(timer);
      if (enabled && !document.hidden) timer = setTimeout(read, ms);
    }
    async function read() {
      if (!enabled || !owner() || document.hidden) return;
      const seq = ++version;
      try {
        const early = firstRead; firstRead = null;
        const value = await (early || startRead());
        if (seq !== version || !owner()) return;
        if (value.status !== 'pass' || (target && value.request_id !== target)) throw new Error();
        hint?.remove(); hint = null;
        const rows = target ? [value] : value.items;
        const now = value.server_time_unix + (performance.now() - value.receivedAt) / 1000;
        for (const row of rows) update(row, now);
        // 列表只含待办。另一台设备处理后，按原申请号查明结果。
        for (const [id, card] of cards) {
          if (!waiting(card.row) || rows.some(row => row.request_id === id)) continue;
          const result = await apiRequest(base, path(id));
          if (seq !== version || !owner()) return;
          if (result.status === 'pass' && result.request_id === id) update(result, result.server_time_unix);
        }
      } catch (error) {
        if (seq !== version) return;
        if (error.httpStatus === 403) {
          reset();
          if (target) note('请在已配对的本人设备上打开临时验证链接。');
          return;
        }
        if (target && error.httpStatus === 404) { reset(); note('找不到这次申请，请让 AI 重新发起。'); return; }
        if (target || cards.size) note('暂时连不上电脑，正在重新核对申请。');
      }
      if (seq !== version) return;
      const list = [...cards.values()];
      if (!target || list.some(card => waiting(card.row)))
        schedule(list.some(card => card.row.state === 'verifying') ? 1000 : list.some(card => waiting(card.row)) ? 5000 : 15000);
    }
    async function send(card, mode, body) {
      if (!owner() || card.sending || card.row.state !== 'pending' || Date.now() >= card.deadline) return;
      card.form?.sync();
      const id = card.row.request_id;
      if (mode === 'unrestricted' && (!fresh('ur') || !ownerDeadlineGrant() || !state?.state_version)) {
        toast(false, '请等授权状态更新后再试'); refreshAccess(); return;
      }
      clearTimeout(timer); version++; actionSequence++; notice?.close(); notice = null;
      card.sending = true; tick(card);
      card.form?.root.classList.add('is-waiting');
      try {
        const value = await apiRequest(base, path(id, mode), { method: 'POST', body });
        if (cards.get(id) !== card || !owner()) return;
        if (value.status !== 'pass' || value.request_id !== id) throw Object.assign(new Error(), { data: value });
        update(value, value.server_time_unix);
      } catch (error) {
        if (cards.get(id) !== card) return;
        if (error.httpStatus === 403) { reset(); note('请在已配对的本人设备上打开临时验证链接。'); return; }
        const data = error.data;
        if (data?.cooldown_until_unix) card.cooldown = cooldownUntil = data.cooldown_until_unix;
        toast(false, dailyLimit(data) || errorMessages[data?.error] || data?.message || unsure, cooldownText());
        const root = card.form?.root;
        if (root) {
          root.classList.add('has-error');
          const code = root.querySelector('.code'); code.classList.remove('is-wrong'); void code.offsetWidth; code.classList.add('is-wrong');
          root.closest('.temporary__actions').inert = false;
          code.querySelector('input').focus();
        }
        if (mode === 'unrestricted') refreshAccess();
      } finally {
        card.sending = false; card.form?.root.classList.remove('is-waiting'); card.form?.sync(); tick(card);
        if (cards.get(id) === card) schedule(card.row.state === 'verifying' ? 1000 : 0);
      }
    }
    function sync(force = false) {
      const prefix = '#temporary=', id = location.hash.startsWith(prefix) ? location.hash.slice(prefix.length) || '?' : '';
      const next = owner() && (!id || uuid.test(id));
      if (id !== target || next !== enabled || force) {
        const opening = target === undefined;
        if (force || id !== target) firstRead = null;
        reset(!force && id && id === target && next); target = id; enabled = next;
        if (enabled) read();
        else if (opening && reading && !document.hidden && (!id || uuid.test(id))) {
          try {
            if (localStorage.getItem('wly-cockpit-device')) {
              const request = firstRead = startRead();
              request.catch(() => { if (firstRead === request) firstRead = null; });
            }
          } catch { /* 无本地配对信息时等正常读数 */ }
        }
      }
      if (id && !enabled) note(!uuid.test(id) ? '临时验证链接不完整，请从原对话重新打开。'
        : disconnected ? (accessRead?.hostOff ? '电脑关机了，开机后再读取临时验证申请。' : '暂时连不上电脑，连上后再读取临时验证申请。')
        : reading ? '正在读取临时验证申请…' : '请在已配对的本人设备上打开临时验证链接。');
      for (const card of cards.values()) { card.form?.defaults(); card.form?.sync(); }
    }
    addEventListener('hashchange', () => sync(true));
    addEventListener('storage', e => { if (e.key === 'wly-cockpit-device' || e.key === null) sync(true); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(0); });
    return sync;
  }
  const syncTemporary = !local && temporaryRequests();
  function renderLink(s) {
    const wasDisconnected = disconnected;
    accessRead = s;
    meta = s.meta;
    window.CockpitViewer = s.viewer;
    disconnected = s.offline || s.hostOff;
    reading = ['idle', 'wait', 'slow'].includes(s.phase) || s.warming;
    online = !disconnected && s.link?.state === 'online';
    document.body.classList.toggle('has-live-reading', !!s.conn?.connected);
    document.body.classList.toggle('live-off', disconnected);
    if (s.meta.source === 'net' && (s.meta.status === 200 || s.meta.status === 304) && s.now !== serverClock?.at && Number.isFinite(Date.parse(s.now))) {
      serverClock = { at: s.now, received: performance.now() };
    }
    if (disconnected) {
      offlineNote.dataset.stage = s.conn.stage;
      offlineNote.firstElementChild.textContent = s.conn.say;
      offlineNote.lastElementChild.textContent = s.hostOff ? '电脑开机后才能用下面的按钮' : '连上电脑后才能用下面的按钮';
      setOpen(null);
    }
    render();
    if (wasDisconnected && !disconnected && !local && pending && !busy && !cancelling) recovery.start();
  }
  window.Live.watch('access', {}, { data(value, m) { rememberReading(value, m?.viewer?.kind); state = m.source === 'fallback' ? value : keepShown(value); if (pending?.action !== 'windows') winMessage = ''; }, link: renderLink });
  // 进场那一下绿点逐个亮起；之后状态变了灯立刻跟着变
  document.body.classList.add('auth-entering'); setTimeout(() => document.body.classList.remove('auth-entering'), 2600);
  render(); document.body.classList.add('is-ready');
  if (!showRead) setTimeout(() => { showRead = true; render(); }, waitUntil - performance.now());
  if (!local && pending) recovery.start();
})().catch(() => { document.body.classList.add('is-ready'); const p = document.createElement('p'); p.textContent = '授权页面加载失败，请重新加载。'; document.getElementById('stage').prepend(p); });
