(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, V = window.LiveViz, $ = id => document.getElementById(id), { esc, sp } = U;
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  const params = new URLSearchParams(location.search), data = {}, phases = {}, clocks = {}, links = {}, started = {};
  let header = null, softwareViewer = 'public';
  const offline = () => !!U.offline?.();
  const missing = (key, reason = '') => offline() ? U.offlineCardText() : U.waitMissing(links[key]?.nextAt, reason, links[key]?.readFailed);
  const fieldFallback = (label, meta, key, source = 'software') => {
    const text = U.collectionText(label, meta, null, key);
    if (/(?:不适用|未登记)$/.test(text)) return text;
    return missing(source, (U.isWait(text) || window.LiveWait.tailWait.test(text) || /还没读到$/.test(text)) ? meta?.gap : text);
  };
  const unit = html => `<span class="live-unit">${html}</span>`;
  const keepWords = (html, words) => html.replace(words, unit);
  function wrapCardLine(card, words, taskId) {
    // 牌面组件先把纯文字写入，保留其余标记和淡入，只包首个文字节点里的词。
    const node = card?.querySelector('.grp__said')?.firstChild;
    if (node?.nodeType !== Node.TEXT_NODE) return;
    const plain = esc(node.textContent);
    const wrapped = taskId ? plain.split(' · ').map(piece => piece.startsWith('官网最新版') && piece.includes('查一次')
      ? `<a href="/live/task/?id=${encodeURIComponent(taskId)}#run-results">${U.withChevron(keepWords(piece, words), true)}</a>` : keepWords(piece, words)).join(' · ')
      : keepWords(plain, words);
    if (wrapped === plain) return;
    const template = document.createElement('template');
    template.innerHTML = wrapped;
    node.replaceWith(template.content);
  }
  const resources = { software: 'software', runtime: 'runtimes', startup: 'startup_summary' }, sectionIds = { software: 'software', runtime: 'runtimes', startup: 'startup' }, observed = {};
  const softwareSettled = () => ['none', 'gone', 'ready'].includes(phases.software);
  const recordResource = (key, cursor) => params.has('fixture') ? `projects/pcconfig/records-${resources[key]}${cursor ? '-2' : ''}` : 'projects/pcconfig/records';
  const names = { software: '软件版本', runtime: '命令环境', startup: '开机自启动' };
  const comparisonGap = r => r.unknown_text === '上次查到的版本没有记录';
  const relations = { equal: '版本相同', behind: '装的版本落后', ahead: '装的版本更新', channel_mismatch: '渠道不同，不能直接比较', unknown: '比不了新旧' };
  const cultures = { 'zh-CN': '简体中文', 'zh-TW': '繁体中文', 'zh-HK': '繁体中文（香港）', 'en-US': '英语（美国）', 'en-GB': '英语（英国）', 'ja-JP': '日语' };
  const sources = { msi_or_portable: 'MSI 安装或便携版', windows_builtin: 'Windows 自带' };
  const startupSummary = d => Array.isArray(d?.items) ? d.items[0] || null : null;
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const referenceTime = key => offline() ? clocks[key] || window.Live.upTo?.() || observed[key] || data[key]?.at || null : new Date().toISOString();
  const date = (at, key = 'software') => at ? `${U.date(at) === U.date(referenceTime(key) || at) ? '' : U.date(at) + ' '}${U.time(at)}` : U.collectionText();
  const validAt = at => typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : null;
  const checkedAt = key => {
    const d = data[key];
    const sampled = key === 'software' ? (d?.at_kind === 'sampled' ? d.at : null)
      : Object.hasOwn(d || {}, 'source_at') ? null : d?.at ?? observed[key];
    return [key === 'startup' ? startupSummary(d)?.checked_at : null, d?.checked_at, d?.source_at, sampled].find(validAt);
  };
  const plain = (v, key, label = names[key] || '', meta = data[key]) => v == null || v === '' ? fieldFallback(label, meta, undefined, key) : typeof v === 'object' ? sp(v) : String(v);
  const value = (v, key, label, meta) => esc(sp(plain(v, key, label, meta)));
  const list = d => d?.items, runtime = d => d?.items && Object.assign({ windows: d.items[0]?.windows }, Object.fromEntries(d.items.map(r => [r.runtime_id || r.name, r])));
  // 两边版本都没读到、或比较结果不是“相同／落后／更新”的，算没法比，不算进“0 个落后”（M436）。
  const noVersion = v => v == null || v === '';
  const isUninstalled = r => r.installed === false;
  const isDisabled = r => !isUninstalled(r) && (r.update_mode === 'disabled' || r.relation === 'disabled');
  const inactive = r => isDisabled(r) || isUninstalled(r);
  const compared = r => !inactive(r) && ['equal', 'behind', 'ahead'].includes(r.relation) && !(noVersion(r.current_version) && noVersion(r.target_version));
  const uncomparable = r => !inactive(r) && !compared(r);
  const count = (n, unit, meta, key = 'total') => window.ComputerStat.text(n, unit, meta, key);
  // 保留可换行的说明文字，把日期和钟点连在一起。
  const stamp = at => [U.date(at).replace('-', '\u2011'), U.time(at)].filter(Boolean).join('\u00a0');
  function snapshot(at, key) {
    if (!at) return '';
    const days = Math.max(0, Math.floor((Date.parse(offline() ? referenceTime(key) || at : new Date().toISOString()) - Date.parse(at)) / 86400000));
    const when = key === 'software' ? `上次全表核对 ${stamp(at)}` : `${U.isStale(data[key]) ? '上次 ' : ''}${stamp(at)} 查的`;
    return when + (days > 7 ? `（${days} 天前）` : '');
  }
  const weekday = at => validAt(at) ? '日一二三四五六'[new Date(Date.parse(at) + 8 * 3600000).getUTCDay()] : '';
  const rowInterval = rows => {
    const seconds = Number(rows?.[0]?.refresh_interval_seconds);
    return Number.isFinite(seconds) && seconds > 0 && rows.every(r => Number(r.refresh_interval_seconds) === seconds) ? seconds : null;
  };
  function schedule(seconds, next, software) {
    const s = Number(seconds), w = weekday(next);
    let period = '';
    if (s === 604800) period = software?.retry ? `每周日 ${maintenanceTime}` : w ? `每周${w} ${U.time(next)}`.trimEnd() : '每周';
    else if (s === 86400) period = '每天';
    else if (s > 0 && Number.isFinite(s)) period = s % 86400 === 0 ? `每 ${s / 86400} 天` : `每 ${Math.round(s / 3600)} 小时`;
    const check = software ? `官网最新版${period}查一次全表${software.catchUp}` : `${period}查一次`;
    const upcoming = !software ? '下次' : software.retry ? '周检下次重试' : '下次全表核对';
    return [period && check, w && `${upcoming}\u00a0${stamp(next)}`].filter(Boolean).join(' · ');
  }
  // 开机启动每天零点后盘查一次。这一轮没跑完时后台照旧给上一轮、在 scope 里写“本轮盘查未完成”：写清几点没跑完、列的是哪一轮、下次几点（M993）。
  // 下次几点先用后台给的 next_run_at；没给就照“每天零点后查一次”算到试的那天的第二天零点后。
  function unfinished(d, checked) {
    if (![d?.scope, d?.text].some(t => typeof t === 'string' && t.includes('本轮盘查未完成'))) return null;
    // 这一轮开始查的时刻（attempted_at）不晚于上次查完的时刻，就是这一轮已经查完了，不算没查完
    if (validAt(d.attempted_at) && validAt(checked) && Date.parse(d.attempted_at) <= Date.parse(checked)) return null;
    const tried = validAt(d.attempted_at) || null;
    const next = validAt(d.next_run_at) ? stamp(d.next_run_at) : tried ? `${U.date(Date.parse(tried) + 86400000).replace('-', '\u2011')}\u00a0零点后` : '';
    return { tried, next };
  }
  const maintenanceTime = '23:30';
  const dailyCLI = r => r.component_id === 'antigravity-cli' && Number(r.refresh_interval_seconds) === 86400;
  const softwareTiming = (d, rows) => {
    if (d?.target_schedule_enabled === false) return {};
    const seconds = Object.hasOwn(d, 'target_refresh_interval_seconds') ? d.target_refresh_interval_seconds : rowInterval(rows);
    const next = Object.hasOwn(d, 'target_next_run_at') ? validAt(d.target_next_run_at) : rows.find(r => validAt(r.target_next_run_at))?.target_next_run_at;
    // 每日维护启用时，周检的重试仍由表头给出，不能拿重试时刻推算每周排期。
    const dailyRow = rows.find(dailyCLI);
    const retry = dailyRow && Number(seconds) === 604800 && next && U.time(next) !== maintenanceTime;
    return { seconds, next, dailyRow, retry };
  };
  function encoding(cp) { return cp == null ? null : Number(cp) === 65001 ? 'UTF-8 · 65001' : Number(cp) === 936 ? 'GBK · 936' : Number(cp) === 20127 ? 'ASCII · 20127' : String(cp); }
  const fields = ['console_input_code_page', 'console_output_code_page', 'pipeline_output_code_page', 'dotnet_default_code_page'];
  const shells = [['powershell_core', 'PowerShell 7'], ['windows_powershell', 'Windows PowerShell']];
  function commandRows(r) {
    return shells.filter(([key]) => r[key]).map(([key, name]) => {
      const p = r[key], risks = fields.some(k => Number(p[k]) === 20127);
      const normal = fields.every(k => Number(p[k]) === 65001);
      const label = normal ? 'UTF-8 正常' : risks ? '可能乱码' : '查看编码明细';
      const note = Number(p.pipeline_output_code_page) === 20127 ? '往外部程序传中文时可能乱码'
        : risks ? '部分编码设置不支持中文' : normal ? '输入、输出和管道均使用 UTF-8' : '各项编码见下方明细';
      return `<li class="env-shell${normal ? ' is-normal' : ''}"><span class="env-terminal" aria-hidden="true">›_</span>
        <div><b>${name}</b><div class="env-shell__version">${value(p.version, 'runtime', 'PowerShell 版本')} <span>${label}</span></div></div>
        <small>${note}</small></li>`;
    }).join('');
  }
  const hero = $('hero'), heroRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(2), name: '软件与环境' });
  const bar = U.topbar({ ask: () => '帮我看看软件与环境，哪些版本落后、中文编码有什么不同。' });
  const project = hero.querySelector('.live-system-project');
  if (project) hero.querySelector('.hero__links').append(project);
  L.add(hero);
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => { if (params.has('fixture') && !new URL(a.href).searchParams.has('fixture')) a.href += (a.href.includes('?') ? '&' : '?') + 'fixture=' + encodeURIComponent(params.get('fixture')); });
  const hosts = {}, boards = {};
  let linkedSection;
  function addBoard(key) {
    const host = document.createElement('section');
    host.id = sectionIds[key] || `environment-${key}`;
    host.dataset.section = key; hosts[key] = host;
    if (key === 'software') $('board').prepend(host); else $('board').append(host);
    boards[key] = V.board(host, { key: `environment-${key}`, collapsible: key !== 'startup' && Object.hasOwn(resources, key) });
  }
  function readingRows() {
    const ghost = hosts.software.querySelector('.grp__ghost .fog__chart');
    if (ghost && !ghost.querySelector('.fog__row')) ghost.innerHTML = U.ghost.rows(4);
  }
  const envFolds = new Map();
  const foldAttrs = key => ` data-env-fold="${esc(key)}"${envFolds.get(key) ? ' open' : ''}`;
  const rememberFold = detail => envFolds.set(detail.dataset.envFold, detail.open && !detail.hasAttribute('data-fold-flat'));
  const details = () => [...$('board').querySelectorAll('details[data-env-fold]')].filter(d => !d.closest('.grp--private,.is-unread'));
  const you = () => softwareViewer === 'owner' ? '你' : '本人';
  const softwareField = (v, name) => U.fieldHtml(v, { name, kind: softwareViewer });
  const LATEST_FIRST = 5, LATEST_STEP = 10;
  let latestShown = LATEST_FIRST;
  const isBehind = r => compared(r) && r.relation === 'behind', isLatest = r => compared(r) && ['equal', 'ahead'].includes(r.relation);
  const ownerManaged = r => ['owner_managed', 'owner_approval'].includes(r.update_mode);
  const decisions = {
    approved_pending: 'AI 已审定', approved_updated: '已更新', reboot_window_pending: '待重启窗',
    deferred: '暂缓', apply_failed: '安装异常待查', declined: '不升级', notified: '已提醒',
  };
  const policies = { default_approve: '默认同意', security_or_compat: '仅安全或兼容性更新', manual_only: '仅手动确认', disabled: '已停用' };
  const mechanisms = {
    junction_hotswap: '联接热切 · 免重启', idle_auto: '空闲自动装 · 不杀 AI',
    reboot_window: '重启窗口安装', manual_only: '手动更新', disabled: '已停用',
  };
  const stalled = r => Number(r.review_decision?.stalled_hours) >= 72;
  // 只在还没有审批记录时按更新方式推断。审批过的暂缓项不再催本人。
  function versionGroups(rows) {
    const focus = [], auto = [], rest = [];
    for (const r of rows) {
      const review = r.review_decision, oldBehind = !review && !inactive(r) && r.relation === 'behind';
      if (stalled(r) || ['reboot_window_pending', 'apply_failed', 'notified'].includes(review?.status) || oldBehind && ownerManaged(r)) focus.push(r);
      else if (review?.status === 'approved_pending' || oldBehind && r.update_mode === 'automatic') auto.push(r);
      else rest.push(r);
    }
    const order = r => isLatest(r) ? 0 : inactive(r) ? 2 : 1;
    rest.sort((a, b) => order(a) - order(b));
    return { focus, auto, rest };
  }
  function proportion(parts, label) {
    if (!parts.some(n => n > 0)) return '';
    return `<span class="env-ratio" role="img" aria-label="${esc(label)}">${parts.map((n, i) =>
      n > 0 ? `<i class="part-${i}" style="flex:${n}"></i>` : '').join('')}</span>`;
  }
  function heroSummary(rows) {
    const { focus } = versionGroups(rows), d = data.software;
    const partial = d.next || window.ComputerStat.partial(d, 'items') || d.total > rows.length;
    const reboot = focus.length && focus.every(r => r.review_decision?.status === 'reboot_window_pending' && !stalled(r));
    const known = rows.every(r => r.review_decision || r.relation !== 'behind' || ownerManaged(r) || r.update_mode === 'automatic' || r.review_policy === 'manual_only');
    const headline = `${partial ? '已读到 ' : ''}${focus.length} 项${reboot ? '待重启窗' : `需${you()}处理`}`;
    const apps = daily?.data?.items, loaded = Array.isArray(apps) && (apps.length || daily.data.q === 'ok');
    const other = rows.length - focus.length;
    const scope = `${rows.length} 核心受管` + (loaded ? ` · ${apps.length} 日用观察` : '');
    const desc = (partial || daily?.data?.next ? '已读到 ' : '') + scope;
    const bar = proportion([focus.length, rows.length - focus.length, loaded ? apps.length : 0],
      `${focus.length} 项需关注，${rows.length - focus.length} 项其余受管软件` + (loaded ? `，${apps.length} 项日用观察` : ''));
    const gaps = rows.filter(uncomparable).length;
    $('note').textContent = !known ? `${rows.filter(isBehind).length} 项版本落后，部分软件未标明更新方式` : gaps ? `${gaps} 项比不了新旧，详见受管软件`
      : other ? `${focus.length ? '其余 ' : ''}${other} 项受管软件无需处理${loaded ? '，日用软件仅提醒' : ''}` : '';
    $('note').hidden = !$('note').textContent;
    U.html($('monitor'), `${bar}<span>${esc(desc)}</span>`); $('monitor').hidden = false;
    U.html($('head'), U.head(headline, { lamp: false }));
  }
  function guardSummary(guard, rows) {
    if (!guard) return '';
    const parts = [], alerts = [];
    for (const [key, label, items] of [['stalled_over_72h', '72h 卡死', guard.stalled_items], ['unexpected_startup', '异常自启', guard.unexpected_startup_items]]) {
      if (!Number.isInteger(guard[key]) || guard[key] < 0) continue;
      parts.push(`<span>${label} <b${guard[key] ? ' class="has-alert"' : ''}>${guard[key]}</b></span>`);
      if (!guard[key]) continue;
      const missingCount = guard[key] - (items?.length || 0);
      if (missingCount > 0) alerts.push(`<span>另有 ${missingCount} 项${label}，本次未提供明细</span>`);
      for (const item of items || []) {
        const row = rows.find(r => r.component_id && r.component_id === (item?.component_id || item));
        const name = item?.name || row?.name || item?.component_id || item;
        const why = item?.reason || item?.summary || item?.why || row?.review_decision?.reason;
        alerts.push(`<span>${label} · ${softwareField(name, '软件')}${why ? ' · ' + softwareField(why, '原因') : ''}</span>`);
      }
    }
    if (!parts.length) return '';
    return `<button type="button" class="env-guard" aria-expanded="false" aria-controls="env-checks${alerts.length ? ' env-alerts' : ''}" title="守护和版本核对明细">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 6v6q1 6 9 10 8-4 9-10V6Z"/></svg>${parts.join(' · ')}</button>`
      + (alerts.length ? `<span id="env-alerts">${alerts.join('')}</span>` : '');
  }
  function lockSummary(locks) {
    if (!locks || !Number.isInteger(locks.total) || locks.total <= 0 || !Array.isArray(locks.items) || !locks.items.length) return '';
    const ok = Number.isInteger(locks.ok) ? locks.ok : 0;
    const alert = Number.isInteger(locks.alert) ? locks.alert : 0;
    const unknown = Number.isInteger(locks.unknown) ? locks.unknown : 0;
    const label = alert > 0
      ? `版本锁保护 <b class="has-alert">${alert} 项异常</b>`
      : unknown > 0
        ? `版本锁保护 <b>${ok}</b>/${locks.total} 已核`
        : `版本锁保护 <b>${ok}</b> 项正常`;
    const rows = locks.items.map(item => {
      const st = item.status === 'ok' ? '正常' : item.status === 'alert' ? '需检查' : '未核实';
      const cls = item.status === 'ok' ? 'is-ok' : item.status === 'alert' ? 'is-alert' : 'is-unknown';
      const ver = item.version ? ' ' + softwareField(item.version, '版本') : '';
      const note = item.note ? ' · ' + softwareField(item.note, '说明') : '';
      return `<span class="env-lock-item"><i class="env-lock-dot ${cls}" aria-hidden="true"></i>${softwareField(item.name || item.id, '软件')}${ver}（${st}${note}）</span>`;
    });
    return `<button type="button" class="env-locks${alert > 0 ? ' is-alert' : ''}" aria-expanded="false" aria-controls="env-lock-list" title="防误升版本锁保护明细">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5.5v5.8c0 5 3.4 9.5 8 10.7 4.6-1.2 8-5.7 8-10.7V5.5Z"/><path d="m9 12 2 2 4-4"/></svg><span>${label}</span></button>`
      + `<span id="env-lock-list">${rows.join('')}</span>`;
  }
  function updateWay(r, { seconds, next, retry }) {
    if (isUninstalled(r)) return '—';
    if (isDisabled(r)) return '已停用';
    if (dailyCLI(r) && r.update_mode === 'automatic') return `每天 ${maintenanceTime} 自动`;
    if (mechanisms[r.update_mechanism]) return mechanisms[r.update_mechanism];
    if (r.review_decision?.status === 'approved_pending') return '后台自动跟进';
    if (ownerManaged(r)) return `${you()}说一声，AI 来更新`;
    // 还落后的自动项顺带写下次几号再试（放这列，“现在”那列就能一行写完上次的结果）
    if (r.update_mode === 'automatic') {
      const w = retry ? '日' : Number(seconds) === 604800 && weekday(next);
      return `${w ? `每周${w}自动` : '自动更新'}${isBehind(r) && validAt(next) ? `，下次${retry ? '重试' : ''} ${U.date(next)}` : ''}`;
    }
    return fieldFallback('', r, 'update_mode');
  }
  // 落后的自动项保留上次更新的结果和原因。受限文字和审批结果一样走共用标记。
  function nowState(r) {
    if (isDisabled(r)) return '已停用';
    if (isUninstalled(r)) return '这台电脑没装';
    if (isLatest(r)) return r.relation === 'ahead' ? '已是最新（比上次查到的还新）' : '已是最新';
    if (!compared(r)) {
      const reason = comparisonGap(r) ? '上次没记下版本号' : r.unknown_text;
      return [relations[r.relation] || r.state_text || relations.unknown, reason].filter(Boolean).map(v => softwareField(v, '版本比较')).join(' · ');
    }
    if (r.update_mode !== 'automatic') return '落后';
    const u = r.last_update || {}, when = validAt(u.at) ? `${U.date(u.at)} ` : '';
    if (u.status === 'updated') return `仍落后，${when || '上次'}更新过`;
    if (u.status === 'unknown' || !u.status) return '还没有自动更新的记录';
    const result = ({ deferred: '已推迟', failed: '没更新成功' })[u.status];
    return when + [result, u.reason && softwareField(u.reason, '上次更新结果')].filter(Boolean).join(' · ');
  }
  const hasTarget = r => !inactive(r) && !noVersion(r.target_version);
  const targetDay = r => hasTarget(r) && validAt(r.target_observed_at)
    ? dayKey(Date.parse(r.target_observed_at)) : '';
  function targetNote(rows) {
    const days = new Set(rows.filter(hasTarget).map(targetDay));
    if (!days.size || days.size === 1 && days.has('')) return '';
    if (days.size > 1) return days.has('') ? '部分官网版本缺核对日期' : '官网版本分日核对';
    return `官网版本核对日 ${[...days][0].slice(5)}`;
  }
  function versionRow(r, timing, tier) {
    const review = r.review_decision, way = updateWay(r, timing), checked = targetDay(r);
    const name = softwareField(r.name || r.component_id, '软件名');
    const version = (v, label) => noVersion(v) ? (inactive(r) ? '—' : `${label}没查到`) : softwareField(v, label);
    const current = isUninstalled(r) ? '未装' : version(r.current_version, '装的版本');
    const target = version(r.target_version ?? review?.target_version, '最新版本');
    const versions = `<span class="env-version">${current}${target !== '—' && (tier !== 'rest' || !isLatest(r)) && (r.relation !== 'equal' || current !== target) ? ` <span>→</span> ${target}` : ''}</span>`;
    const checkedText = checked ? `${checked.slice(5)} 核对` : '';
    const state = nowState(r), decision = decisions[review?.status];
    const summary = review?.summary ? softwareField(review.summary, '审核摘要') : '';
    const reason = review?.reason ? softwareField(review.reason, '审核原因') : '';
    const reviewedAt = validAt(review?.reviewed_at) && `${stamp(review.reviewed_at)} 审核`;
    const wait = stalled(r) && `已停滞 ${Math.floor(review.stalled_hours)} 小时`;
    const extra = [review?.urgent && '紧急', wait, summary, decision, reason].filter(Boolean);
    const join = parts => [...new Set(parts.filter(Boolean))].join(' · ');
    const detail = [
      `官网最新版 ${target}`, checkedText, !review || !isBehind(r) ? state : relations.behind,
      policies[r.review_policy], !inactive(r) && esc(way), ...extra, reviewedAt,
      validAt(r.current_observed_at) && `${stamp(r.current_observed_at)} 登记`,
      review?.target_version && review.target_version !== r.target_version && `审核版本 ${softwareField(review.target_version, '审核版本')}`,
      review && r.last_update?.reason && softwareField(r.last_update.reason, '上次更新结果'),
    ];
    const foldKey = `version-${r.component_id || r.name}`;
    const open = `<details class="env-item env-item--${tier}" data-key="${esc(foldKey)}"${foldAttrs(foldKey)}>`;
    const end = `</summary><div class="env-item__detail">${join(detail)}</div></details>`;
    if (tier === 'rest') {
      const label = decision || (r.relation === 'ahead' && isLatest(r) ? '比官网新' : state);
      const note = join([label, !inactive(r) && esc(way), checkedText]);
      return `${open}<summary><i class="env-dot${isLatest(r) ? ' is-current' : ''}"></i><b>${name}</b>${versions}<span class="env-method">${note}</span>${end}`;
    }
    // 短签只取明确的审核状态、紧急程度和安装方式，完整说明留在展开区。
    const method = dailyCLI(r) ? way : mechanisms[r.update_mechanism]?.split(' · ')[0];
    const marker = tier === 'focus' ? join([decision || '待确认升级', wait || (review?.urgent && '紧急更新')])
      : review ? join([method, review.urgent ? '优先安装' : '已批准待装'])
      : dailyCLI(r) || mechanisms[r.update_mechanism] ? way : '自动更新';
    return `${open}<summary><span class="env-product"><b>${name}</b> ${versions}</span><span class="env-decision">${esc(marker)}</span>${end}`;
  }
  function versionTable(rows) {
    const timing = softwareTiming(data.software, rows);
    const { focus, auto, rest } = versionGroups(rows);
    const render = (list, tier) => list.length ? `<div class="env-stack env-stack--${tier}">${list.map(r => versionRow(r, timing, tier)).join('')}</div>` : '';
    const left = rest.length - latestShown;
    const more = left > 0 ? `<button type="button" class="more" data-latest-more>${left > LATEST_STEP ? `再看 ${LATEST_STEP} 项（还有 ${left} 项）` : `再看剩下 ${left} 项`} ›</button>` : '';
    return render(focus, 'focus') + render(auto, 'auto') + render(rest.slice(0, latestShown), 'rest') + more;
  }
  const DAILY_STEP = 10, DAY = 86400000;
  const refillNotes = {};
  let daily = null, dailyShown = DAILY_STEP;
  const dayKey = at => new Date(at + 8 * 3600000).toISOString().slice(0, 10);
  function dailyChange(change, d) {
    const now = Date.parse(referenceTime('software') || new Date().toISOString());
    const recent = at => Number.isFinite(at) && now >= at && now - at < 7 * DAY;
    const date = Date.parse(`${change?.at}T00:00:00+08:00`);
    if (Number.isFinite(date)) return { text: `${U.date(date)} 起用这版`, recent: recent(date) };
    if (validAt(change?.after) && validAt(change?.by)) {
      const from = Date.parse(change.after), by = Date.parse(change.by);
      const a = U.date(from), b = U.date(by);
      return { text: a === b ? `${a} 换成这版` : `${a} 到 ${b} 之间换成这版`, recent: recent(by) };
    }
    const start = Date.parse(d.started_at), seen = Date.parse(d.observed_at);
    const days = Number.isFinite(start) && Number.isFinite(seen) ? Math.min(7, Math.round((Date.parse(dayKey(seen)) - Date.parse(dayKey(start))) / DAY)) : 0;
    return days > 0 ? { text: `近 ${days} 天没换过`, recent: false } : null;
  }
  // 图标与正文一起加载。只对明文名称识别，受限名称不通过图标透出。
  function appIcon(name) {
    const icon = (body, color = 'currentColor') => `<svg viewBox="0 0 32 32" fill="${color}" aria-hidden="true">${body}</svg>`;
    const repeat = (n, shape) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${i * 360 / n} 16 16)">${shape}</g>`).join('');
    if (typeof name !== 'string') return '';
    if (/Chrome/i.test(name)) return icon('<circle cx="16" cy="16" r="15" fill="#e84b3e"/><path d="M3 8.5 12 24l-1 6A15 15 0 0 1 3 8.5" fill="#32a661"/><path d="M16 8.5h13A15 15 0 0 1 11 30Z" fill="#f7c344"/><path d="M3 8.5 10.5 21H16l-5 9Z" fill="#32a661"/><circle cx="16" cy="16" r="7.5" fill="#4285ed" stroke="white" stroke-width="1.5"/>');
    if (/Claude/i.test(name)) return icon(repeat(12, '<path d="M15 17 13 2 16 1 17 16Z"/>'), '#d5734b');
    if (/Codex/i.test(name)) return icon(repeat(6, '<path d="M16 10 9 14v8a7 7 0 0 0 13 3" fill="none" stroke="#191b1b" stroke-width="2.1" stroke-linejoin="round"/>'));
    if (/Antigravity/i.test(name)) return icon('<path d="M1 27 12 6Q16-1 20 6L31 27Q28 30 25 27L16 14 7 27Q4 30 1 27" fill="#558aa1"/><path d="M12 6Q16-1 20 6L31 27 23 21Z" fill="#cf875f"/><path d="M10 23 16 14 23 22 16 20Z" fill="#415c8e"/>');
    if (/Clash/i.test(name)) return icon('<path d="M3 27 6 5l6 6h8l6-6 3 22Q16 31 3 27"/><path d="m10 17 4 2m4 0 4-2" stroke="white" stroke-width="1.8"/>', '#2f4569');
    if (/Docker/i.test(name)) return icon('<path d="M1 16h21q3 0 3-2l-1-5q4 1 4 5l4 1-4 3h-2Q22 28 12 28 2 28 1 16"/><path stroke="#288cef" stroke-width="4" stroke-dasharray="4 1" d="M3 13h19M8 8h10m-5-5h4"/>', '#288cef');
    if (/Tailscale/i.test(name)) return icon(Array.from({length: 9}, (_, i) => `<circle cx="${6 + i % 3 * 10}" cy="${6 + Math.floor(i / 3) * 10}" r="3.6" opacity="${[3,4,5,7].includes(i) ? 1 : .23}"/>`).join(''));
    if (/NVIDIA/i.test(name)) return icon('<path d="M12 5h19v22H12Z"/><path d="M12 9Q6 10 1 16q4 6 11 7v-3q-4-1-7-4l7-5Zm0 5-3 2 3 2Z"/><path fill="white" d="M12 9q9-2 16 7-7 9-16 7v-3q7 2 12-4-6-6-12-5Zm0 5q4-2 8 2l-4 2-4-2Z"/>', '#72b53a');
    if (/TrafficMonitor/i.test(name)) return icon('<path d="M3 29V16h5v13zm7 0V9h5v20zm7 0V13h5v16zm7 0V3h5v26Z"/>', '#63a893');
    if (/PixPin/i.test(name)) return icon('<path d="M8 3v21h21M3 8h21v21" stroke="#3085ec" stroke-width="3.5" stroke-linejoin="round" fill="none"/>');
    return `<span aria-hidden="true">${esc(Array.from(name.trim())[0] || '·')}</span>`;
  }
  function dailyBlock() {
    if (daily?.withdrawn) return '<p class="env-note">日用软件清单已不可用</p>';
    const d = daily?.data, items = d?.items, kind = daily?.viewer;
    if (!Array.isArray(items) || (!items.length && d.q !== 'ok')) return daily || links.daily?.readFailed ? esc(missing('daily', d?.gap)) : U.waitCell(U.waitWord);
    const field = (v, name) => U.fieldHtml(v, { name, kind });
    const tiles = items.slice(0, dailyShown).map((row, i) => {
      const versions = row.installed_versions;
      const version = kind === 'public' && U.privateField(row) ? field(row, '装的版本') : row.installed === false ? '未装'
        : Array.isArray(versions) && versions.length > 1 ? '同名安装：' + versions.map(item =>
          field(kind === 'public' && U.privateField(item) ? item : item.version || '版本未知', '装的版本')).join('、')
        : row.version ? field(row.version, '装的版本')
        : row.version_gap ? field(row.version_gap, '版本说明') : esc(missing('daily'));
      const change = row.installed_or_updated_on ? dailyChange({ at: row.installed_or_updated_on }, d)
        : Object.hasOwn(row, 'last_change') ? dailyChange(row.last_change, d) : null;
      const history = change ? esc(change.text) : row.date_gap ? field(row.date_gap, '日期说明') : row.installed === false ? '' : links.daily?.readFailed || row.read_error || row.q === 'unknown' ? esc(missing('daily', row.gap || '这次未能读取安装日期'))
          : U.isStale(row) ? '安装记录已过期' : '无安装日期记录';
      const gap = row.official_comparison_gap;
      const comparison = { ...row.official_comparison, installed: row.installed, current_version: row.version };
      const comparable = !gap && !noVersion(comparison.target_version) && compared(comparison);
      const day = validAt(comparison.checked_at) ? `${U.date(comparison.checked_at)} 核对` : '';
      const result = comparable ? ({ equal: '与官网相同', ahead: '比官网新', behind: '有新版' })[comparison.relation] : '比不了新旧';
      const target = comparable ? `官网最新版 ${field(comparison.target_version, '官网最新版')}` : gap ? field(gap, '不能比较的原因') : comparison.relation === 'channel_mismatch' ? relations.channel_mismatch : '比不了';
      const icon = appIcon(row.name);
      const devices = row.devices && typeof row.devices === 'object' ? row.devices : null;
      const peerCompact = [], peerDetail = [];
      for (const [devKey, devLabel] of [['secondary_laptop', '笔记本'], ['phone', '手机']]) {
        const dev = devices?.[devKey];
        if (!dev || typeof dev !== 'object') continue;
        if (dev.installed === true && dev.version) {
          const devVer = field(dev.version, `${devLabel}版本`);
          const devDay = validAt(dev.last_success_at || dev.at) ? `（${U.date(dev.last_success_at || dev.at)} 核对）` : '';
          peerCompact.push(`<span class="env-peer">${devLabel} ${devVer}</span>`);
          peerDetail.push(`${devLabel} ${devVer}${devDay}`);
        } else if (dev.installed === false) {
          peerDetail.push(`${devLabel} 未装`);
        }
      }
      const peersHtml = peerCompact.length ? `<div class="env-app__peers">${peerCompact.join('<span class="env-peer-sep" aria-hidden="true"> · </span>')}</div>` : '';
      return `<li class="env-app"><details${foldAttrs('daily-' + (row.component_id || (typeof row.name === 'string' ? row.name : i)))}>
        <summary>${icon ? `<span class="env-icon">${icon}</span>` : ''}<span class="env-app__text"><b>${field(row.name, '软件')}</b>
          <span>${version}${change?.recent ? `<i class="env-dot is-current" aria-label="近七天更新"></i>` : ''}</span></span>
          ${peersHtml}
          <small>${result}${comparable && comparison.relation === 'behind' ? ' ' + field(comparison.target_version, '官网最新版') : ''}${day ? ' · ' + unit(day) : ''}</small></summary>
        <div class="env-item__detail">${[...peerDetail, target, history].filter(Boolean).join(' · ')}</div></details></li>`;
    });
    const cutoff = validAt(d.observed_at) || validAt(d.at);
    const left = items.length - dailyShown;
    return `<div class="env-daily__head"><h2 class="env-heading">日用与基础设施 · ${items.length}</h2>
      <span class="env-badge">仅提醒 · 不自动升级</span></div>
      ${tiles.length ? `<ul class="env-apps">${tiles.join('')}</ul>` : '<p class="env-note">这一轮没有日用软件条目</p>'}
      ${left > 0 ? `<button type="button" class="more" data-daily-more>再看 ${Math.min(left, DAILY_STEP)} 项 ›</button>` : ''}
      <div class="env-daily__foot"><p class="env-note">固定常用和重要软件，按近 30 天使用记录补充。只比较同一下载渠道，点开看官网版本、多端明细和安装或升级日。${cutoff ? `　截至 ${esc(date(cutoff))}` : ''}</p><span class="env-uniget-hint">其余常规软件在双机 UniGetUI 一键查新与更新</span></div>`;
  }
  function software(el) {
    el.innerHTML = '<p class="env-note"></p><div class="env-versions"></div><div data-software-more></div>';
    el.addEventListener('click', e => {
      if (e.target.closest('[data-latest-more]')) { latestShown += LATEST_STEP; if (e.isTrusted) window.Live.markOpened(softwareCard); repaint(); }
    });
    return { set() {
      const d = data.software, rows = list(d);
      const note = el.querySelector('.env-note'), versions = el.querySelector('.env-versions');
      note.hidden = !!rows;
      if (!rows) U.html(note, !d && !['none', 'gone'].includes(phases.software) && !links.software?.readFailed ? U.waitLine(U.waitWord, names.software) : esc(missing('software', d?.gap)));
      U.html(versions, !rows ? '' : rows.length ? versionTable(rows) : '<p class="env-note">这一轮没有软件条目</p>');
    } };
  }

  function ubuntuReading() {
    const result = data.runtime?.automatic_results?.['36'], r = window.Live.automaticResult?.(result);
    if (!r || !['error', 'recovered'].includes(r.state)) return '';
    const text = r.state === 'error' && result.detail ? [r.at, r.detail].filter(Boolean).join(' ') : r.inline;
    return `<li class="env-ubuntu">${U.status({ level: 'yellow' }, { small: true }).lamp}<span>Ubuntu 运行环境：${esc(text)}</span></li>`;
  }
  function command(el) {
    const runtimeValue = v => (s => s === '命令环境' + U.waitWord ? U.waitWord : s)(value(v, 'runtime'));
    return { set() {
      const r = runtime(data.runtime);
      if (!r) { U.html(el, `<p class="env-note">${!data.runtime && !['none', 'gone'].includes(phases.runtime) && !links.runtime?.readFailed ? (started.runtime ? U.waitLine(U.waitWord, names.runtime) : U.waitCell()) : esc(missing('runtime', data.runtime?.gap))}</p>`); return; }
      const w = r.windows;
      const gap = window.ComputerStat.gap(data.runtime, 'risk') || window.ComputerStat.gap(data.runtime, 'shells');
      U.html(el, `${gap ? `<p class="env-note">${esc(gap)}</p>` : ''}<ul class="env-differences">${commandRows(r)}${ubuntuReading()}</ul><details class="env-details"${foldAttrs('runtime-details')}><summary>版本、来源和编码明细</summary><p class="env-note">Windows 语言 ${cultures[w?.culture] ? esc(cultures[w.culture]) : value(w?.culture, 'runtime')} · ANSI 代码页 ${value(w?.ansi_code_page, 'runtime')} · OEM 代码页 ${value(w?.oem_code_page, 'runtime')}</p><div class="env-runtime">${shells.map(([key, name]) => {
        const p = r[key];
        const origin = value(sources[p?.install_source] || p?.install_source || (p && key === 'windows_powershell' ? 'Windows 自带' : null), 'runtime');
        return `<section><p>${name} ${value(p?.version, 'runtime', 'PowerShell 版本')}</p><dl><dt>来源</dt><dd>${origin}</dd>${[['输入编码', encoding(p?.console_input_code_page)], ['输出编码', encoding(p?.console_output_code_page)], ['管道编码', encoding(p?.pipeline_output_code_page)], ['.NET 默认编码', encoding(p?.dotnet_default_code_page)]].map(([label, v]) => `<dt>${label}</dt><dd>${runtimeValue(v)}</dd>`).join('')}</dl></section>`;
      }).join('')}</div></details>`);
    } };
  }
  // 开机自启动的全部明细在自启动页：本页只做同口径 359 项摘要跳转卡（ENVSTARTUP25 = A）。
  const startupHref = '/live/startup/' + (params.has('fixture') ? `?fixture=${encodeURIComponent(params.get('fixture'))}` : '');
  function startupCounts(d, s) {
    const observedN = num(s.observed) ? s.observed : 0;
    const disabledN = num(s.disabled) ? s.disabled : 0;
    const notRunN = num(s.not_run) ? s.not_run : 0;
    const unconfirmedN = num(s.unconfirmed) ? s.unconfirmed : num(s.enabled_unconfirmed) ? s.enabled_unconfirmed : 0;
    const pendingN = notRunN + unconfirmedN;
    const failedN = num(s.failed) ? s.failed : 0;
    const hasPending = num(s.not_run) || num(s.unconfirmed) || num(s.enabled_unconfirmed);
    const items = [
      num(s.observed) && { text: `本次起来了 ${count(observedN, '项', d, 'observed')}`, cls: '' },
      num(s.disabled) && { text: `停用 ${count(disabledN, '项', d, 'disabled')}`, cls: '' },
      hasPending && { text: `没启/没确认 ${count(pendingN, '项', d, 'unconfirmed')}`, cls: '' },
      failedN > 0 && { text: `报错 ${count(failedN, '项', d, 'failed')}`, cls: 'env-boot__failed' },
    ].filter(Boolean);
    const aria = items.map(x => x.text).join('，');
    const html = items.map(x => `<span class="live-unit${x.cls ? ` ${x.cls}` : ''}">${esc(x.text)}</span>`).join(' · ');
    return { parts: [observedN, disabledN, pendingN, failedN], html, aria };
  }
  function startupFooterLine(d, s) {
    if (!s) {
      const fallback = missing('startup', d?.gap);
      return offline() ? fallback : `${fallback} · 每天零点后查一次`;
    }
    const checked = checkedAt('startup'), miss = unfinished(d, checked);
    const round = miss
      ? [miss.tried ? `${stamp(miss.tried)} 这一轮没查完` : '最近这一轮没查完', checked && `列的是 ${stamp(checked)} 那一轮`, '每天零点后查一次', miss.next && `下次\u00a0${miss.next}`]
      : [checked ? `${U.isStale(d) ? '上次 ' : ''}${stamp(checked)} 查完` : '', '每天零点后查一次', validAt(d?.next_run_at) && `下次\u00a0${stamp(d.next_run_at)}`];
    const extraGap = !miss ? (window.ComputerStat.gap(d, 'total') || (typeof d?.gap === 'string' && !d.gap.includes('本轮盘查未完成') ? d.gap : '')) : '';
    const warn = ['yellow', 'red'].includes(d?.level) ? sp(d.why || d.reason) : '';
    return [...round, extraGap, warn].filter(Boolean).join(' · ');
  }
  function startup(el) {
    return { set() {
      const d = data.startup, s = startupSummary(d);
      const waiting = !offline() && !d && !['none', 'gone'].includes(phases.startup) && !links.startup?.readFailed;
      const meta = waiting ? U.waitCell(U.waitWord) : esc(sp(startupFooterLine(d, s)));
      U.html(el, `<div class="env-boot-foot"><span class="env-boot-meta">${meta}</span><a class="env-boot-cta" href="${esc(startupHref)}">前往自启动页<span class="more__chev" aria-hidden="true">›</span></a></div>`);
    } };
  }
  const chapters = { software, runtime: command, startup };
  const loading = new Set();
  const softwareCard = 'card/environment/software';
  $('board').addEventListener('toggle', e => {
    if (e.target.matches('details[data-env-fold]')) rememberFold(e.target);
  }, true);
  function moreRecords(el, key) {
    if (key === 'startup' || loading.has(key)) return;
    el.querySelector('[data-more-records]')?.remove();
    if (!data[key]?.next) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'more'; btn.dataset.moreRecords = key; btn.dataset.needsPc = '';
    const left = data[key].total == null ? null : data[key].total - data[key].items.length;
    btn.textContent = left > 0 ? `还有 ${count(left, '个', data[key])} ›` : `继续看${names[key]} ›`; (el.querySelector('[data-software-more]') || el).append(btn);
    btn.addEventListener('click', async event => {
      if (offline() || loading.has(key)) return;
      const current = data[key], label = btn.textContent;
      loading.add(key); U.waitBusy(btn, true);
      try { const s = await window.Live.get(recordResource(key, current.next), { section: resources[key], cursor: current.next }, key === 'software' && event.isTrusted ? softwareCard : undefined);
        if (data[key] !== current) return;
        if (Array.isArray(s?.data?.items) && !s.readFailed && !(s.meta?.status >= 400) && s.data.next !== current.next) {
          data[key] = { ...current, ...s.data, items: [...current.items, ...s.data.items] };
        } else { U.waitBusy(btn, false, '重试下一页 ›'); return; }
      } finally { loading.delete(key); btn.disabled = false; if (U.isBusy(btn)) U.waitBusy(btn, false, U.esc(label)); }
      if (data[key] !== current) repaint();
      if (key !== 'software' && data[key]?.next && el.querySelector('.env-details')?.open && !btn.isConnected) el.querySelector('[data-more-records]')?.click();
    });
  }
  function group(key) {
    const d = data[key], waiting = !offline() && !d && !['none', 'gone'].includes(phases[key]), rows = list(d), r = runtime(d);
    let line = waiting && !links[key]?.readFailed ? U.waitWord : missing(key, d?.gap);
    let name = names[key], summary = '';
    if (key === 'software') name = '核心受管软件';
    if (key === 'software' && rows) {
      const { seconds, next, retry } = softwareTiming(d, rows);
      const legacyDaily = rows.filter(r => Number(r.current_refresh_seconds) === 86400);
      const installed = validAt(d.current_observed_at) || legacyDaily.map(r => r.current_observed_at).filter(validAt)
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
      const inventory = installed && `装机登记${Number(d.refresh_seconds) === 86400 || legacyDaily.length ? '每天刷新，' : ''}最近 ${stamp(installed)}`;
      const catchUp = !Object.hasOwn(d, 'target_start_when_available') || d.target_start_when_available === true
        ? '，没开机就开机后补查' : '';
      name += ` · ${count(d.total ?? rows.length, '', d)}`;
      line = [snapshot(checkedAt(key), key), schedule(seconds, next, { catchUp, retry }), inventory, targetNote(rows)].filter(Boolean).join(' · ');
      summary = guardSummary(d.guard_summary, rows) + lockSummary(d.version_locks);
    }
    if (key === 'runtime' && r) {
      // 命令环境的回包按日刷新，PowerShell 实测周期单独由条目给出。
      line = [snapshot(checkedAt(key), key), schedule(d.refresh_interval_seconds ?? rowInterval(rows) ?? d.refresh_seconds, d.next_run_at)].filter(Boolean).join(' · ');
      name += ` · ${count(d.total ?? rows.length, '套', d)}`;
    }
    if (key === 'startup') {
      const s = startupSummary(d);
      if (s) {
        const total = num(s.total) ? `<span class="env-boot-total">${esc(count(s.total, '项', d))}</span>` : '';
        const { parts, html, aria } = startupCounts(d, s);
        summary = `${total}<span class="env-boot">${proportion(parts, aria)}<span class="env-boot__counts">${html}</span></span>`;
      }
      line = '';
    }
    return { ...d, key, name, summary, wait: waiting, readStartedAt: started[key] ?? null, level: d?.level, reason: '', line: sp(line), figures: [], build: el => { const chapter = chapters[key](el); return { set() { chapter.set(); moreRecords(el, key); } }; } };
  }
  function linkTitle(card) {
    const name = card?.querySelector('.grp__name'), text = name?.textContent.trim();
    if (!text || name.querySelector('a')) return;
    name.innerHTML = `<a class="head__link env-title-link" href="${esc(startupHref)}">${esc(text)}<span class="head__tail">›</span></a>`;
  }
  let lit = false;
  function paint() {
    const groups = window.LiveAdaptive?.groups(header, Object.keys(resources).map(group)) || Object.keys(resources).map(group);
    for (const key of Object.keys(boards)) if (!groups.some(g => g.key === key)) { hosts[key].remove(); delete hosts[key]; delete boards[key]; }
    for (const g of groups) {
      if (!boards[g.key]) addBoard(g.key);
      boards[g.key].set([g]);
      if (g.adaptive) boards[g.key].data(g);
      const card = boards[g.key].cards()[0], failed = g.key !== 'startup' && !offline() && !g.wait && !g.adaptive && !Array.isArray(data[g.key]?.items);
      if (card && !g.adaptive) {
        const title = card.querySelector('.grp__title');
        let slot = title.querySelector('.env-summary');
        if (!slot) {
          slot = document.createElement('span'); slot.className = 'env-summary';
          title.querySelector('.grp__name').after(slot);
        }
        U.html(slot, g.summary || '');
      }
      if (g.key === 'software' && card) {
        card.querySelector('.grp__said').id = 'env-checks';
        wrapCardLine(card, /官网最新版|没开机|开机后|补查|下次|装机登记|每天刷新|最近/g, data.software?.task_id);
      }
      if (g.key === 'startup') linkTitle(card);
      card?.classList.toggle('is-unread', failed);
      let say = card?.querySelector('[data-unread]');
      if (failed && !say) { say = document.createElement('p'); say.dataset.unread = ''; say.className = 'env-note'; card.querySelector('.card__body').append(say); }
      if (say) { say.hidden = !failed; U.html(say, failed ? esc(missing(g.key, data[g.key]?.gap)) : ''); }
      if (linkedSection !== location.hash && location.hash === `#${hosts[g.key].id}`) {
        linkedSection = location.hash;
        boards[g.key].open(g.key, true);
        requestAnimationFrame(() => hosts[g.key]?.scrollIntoView());
      }
    }
    const status = U.status(header);
    L.tone(hero, status.tone);
    U.html($('attention'), status.note); $('attention').hidden = !status.note;
    readingRows();
    U.html($('daily-software'), dailyBlock());
    const rows = list(data.software);
    const settled = softwareSettled();
    hero.classList.toggle('is-unread', !offline() && !rows && settled);
    if (rows) {
      heroSummary(rows);
      heroRead.done();
    } else {
      $('monitor').hidden = true;
      if (daily?.withdrawn) U.html($('monitor'), '');
      $('note').textContent = ''; $('note').hidden = true;
      if (settled) { U.html($('head'), status.lamp + U.head('软件与环境', { lamp: false })); heroRead.done(); }
    }
    if (!lit && Object.keys(data).length) { lit = true; L.lightUp([hero, ...Object.values(boards).flatMap(b => b.cards())]); }
  }
  // 两版同一套：访客也照本人版看各卡自己的截止说明，不再另写一行“公开数据读于 …”把它们换掉（同一接口原时刻照给）
  function updateNotes() {
    for (const [key, s] of Object.entries(links)) {
      const state = { fallbackNote: refillNotes[key] || s.fallbackNote, meta: { fallbackNote: s.meta?.fallbackNote } };
      if (key === 'software') U.blockNote(hero.querySelector('.card__body'), state);
      if (key === 'daily') U.blockNote($('daily-software'), state);
      boards[key]?.cards().forEach(el => U.blockNote(el, state));
    }
  }
  function repaint() { details().forEach(rememberFold); paint(); updateNotes(); }
  repaint();
  $('board').addEventListener('click', e => {
    const toggle = e.target.closest('.env-guard, .env-locks');
    if (toggle) toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  $('daily-software').addEventListener('click', e => {
    if (e.target.closest('[data-daily-more]')) { dailyShown += DAILY_STEP; repaint(); }
  });
  window.addEventListener('hashchange', () => { linkedSection = null; repaint(); });
  readingRows();
  const watchSection = (key, resource) => {
    if (started[key]) return;
    started[key] = Date.now();
    const refresh = U.refreshList(cursor => window.Live.get(recordResource(key, cursor), { section: resource, cursor }, undefined, true), (d, meta) => {
      if (key === 'software') softwareViewer = meta?.viewer?.kind || 'public';
      links[key] = { ...links[key], nextAt: meta?.nextAt, readFailed: meta?.readFailed };
      data[key] = d; clocks[key] = d && validAt(meta?.at); if (d) boards[key].data({ series: [] }); repaint();
    }, () => data[key], undefined, undefined, text => { refillNotes[key] = text; updateNotes(); });
    window.Live.watch(recordResource(key), { section: resource }, {
    phase(s) {
      const wasSettled = softwareSettled();
      links[key] = s;
      phases[key] = s.phase; boards[key].phase({ ...s, startedAt: started[key] }); readingRows();
      if (!s.data && key === 'software') heroRead.set(s);
      // 软件读完仍没有名单，就用原来的页名，不等后面的卡。
      const sectionEmpty = !s.data && ['none', 'gone'].includes(s.phase);
      const headerReady = !list(data.software) && !wasSettled && softwareSettled();
      if (sectionEmpty || headerReady) repaint();
      if (key === 'software' && !started.lower && softwareSettled()) {
        started.lower = Date.now();
        window.EnvironmentDraw10?.mount();
        U.near($('daily-software'), watchDaily, false, 1000);
        for (const k of ['runtime', 'startup']) U.near(hosts[k], () => watchSection(k, resources[k]), false, 1000);
      }
    },
    data: refresh,
    link(s) { const changed = links[key]?.nextAt !== s.nextAt || links[key]?.readFailed !== s.readFailed; links[key] = s; if (key === 'software') { bar?.set(s); L.offline(s.offline); repaint(); } else if (s.offline || changed) repaint(); else updateNotes(); },
  }); };
  watchSection('software', resources.software);
  function clearDaily() {
    if (daily?.withdrawn) return;
    daily = { withdrawn: true };
    dailyShown = DAILY_STEP;
    repaint();
  }
  function watchDaily() { window.Live.watch(params.has('fixture') ? 'projects/pcconfig/records-software_versions' : 'projects/pcconfig/records', { section: 'software_versions' }, {
    data(d, meta) {
      links.daily = { ...links.daily, nextAt: meta?.nextAt, readFailed: meta?.readFailed };
      if (meta?.withdrawn || meta?.publicationRevoked) return clearDaily();
      if (!Array.isArray(d?.items) && daily?.data?.items && daily.viewer === meta?.viewer?.kind) return;
      daily = { data: d, viewer: meta?.viewer?.kind };
      repaint();
    },
    link(s) {
      const prior = links.daily;
      links.daily = s;
      if (s.meta?.withdrawn || s.meta?.publicationRevoked || s.publicPaused) return clearDaily();
      if (prior?.nextAt !== s.nextAt || prior?.readFailed !== s.readFailed) repaint();
    },
  }); }
  window.Live.watch('projects/pcconfig', null, { data(d) {
    // 后端 03:45：正式接入时这三组还在 registry 分组下、没有单独的 environment 分组，两种形状都给 data.environment，先读它
    header = d?.environment || d?.sections?.find(s => s.id === 'environment') || null;
    const metrics = d?.sections?.flatMap(s => s.metrics || []) || [];
    for (const [key, section] of Object.entries(resources)) {
      observed[key] = metrics.find(m => m.id === section || m.section === section || (key === 'startup' && (m.id === 'startup' || m.id === 'startup_boot' || m.section === 'startup')))?.at;
    }
    repaint();
  } });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
