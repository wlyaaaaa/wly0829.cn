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
    return missing(source, (U.isWait(text) || window.LiveWait.tailWait.test(text) || /还没读到|尚未采集/.test(text)) ? meta?.gap : text);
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
  const resources = { software: 'software', runtime: 'runtimes', startup: 'startup' }, observed = {};
  const softwareSettled = () => ['none', 'gone', 'ready'].includes(phases.software);
  const recordResource = (key, cursor) => params.has('fixture') ? `projects/pcconfig/records-${resources[key]}${cursor ? '-2' : ''}` : 'projects/pcconfig/records';
  const names = { software: '软件版本', runtime: '命令环境', startup: '开机启动' };
  const pictures = { software: '/live/img/grp-long.webp', runtime: '/live/img/grp-machine.webp', startup: '/live/img/tasks.webp' };
  const comparisonGap = r => r.unknown_text === '上次查到的版本没有记录';
  const comparisonLabel = rows => rows.every(comparisonGap) ? '比不了新旧（缺上次版本号）' : '比不了新旧';
  const relations = { equal: '版本相同', behind: '装的版本落后', ahead: '装的版本更新', channel_mismatch: '渠道不同，不能直接比较', unknown: '比不了新旧' };
  const cultures = { 'zh-CN': '简体中文', 'zh-TW': '繁体中文', 'zh-HK': '繁体中文（香港）', 'en-US': '英语（美国）', 'en-GB': '英语（英国）', 'ja-JP': '日语' };
  const sources = { registry_run: '注册表启动项', startup_folder: '启动文件夹', user_startup_folder: '启动文件夹', common_startup_folder: '公共启动文件夹', msi_or_portable: 'MSI 安装或便携版', windows_builtin: 'Windows 自带' };
  const referenceTime = key => offline() ? clocks[key] || window.Live.upTo?.() || observed[key] || data[key]?.at || null : new Date().toISOString();
  const date = (at, key = 'software') => at ? `${U.date(at) === U.date(referenceTime(key) || at) ? '' : U.date(at) + ' '}${U.time(at)}` : U.collectionText();
  const validAt = at => typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : null;
  const checkedAt = key => {
    const d = data[key];
    const sampled = key === 'software' ? (d?.at_kind === 'sampled' ? d.at : null)
      : Object.hasOwn(d || {}, 'source_at') ? null : d?.at ?? observed[key];
    return [d?.checked_at, d?.source_at, sampled].find(validAt);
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
  const indicator = (row, level) => U.status({
    ...row, level: level && (!row.level || ['green', 'ok'].includes(row.level)) ? level : row.level,
  }, { small: true }).lamp;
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
  const commandRows = r => [['powershell_core', 'PowerShell 7'], ['windows_powershell', '系统自带的 Windows PowerShell']].filter(([key]) => r[key]).map(([key, name]) => {
    const p = r[key], risks = fields.filter(k => Number(p[k]) === 20127).length;
    const normal = fields.every(k => Number(p[k]) === 65001);
    const text = key === 'windows_powershell' && Number(p.pipeline_output_code_page) === 20127
      ? '系统自带的 Windows PowerShell 往外部程序传中文会乱码（它默认不用 UTF-8）'
      : `${name}${Number(p.pipeline_output_code_page) === 20127 ? ' 管道里中文可能乱码' : risks ? ' 里有中文可能乱码的编码设置' : normal ? ' 里中文正常' : ' 的中文编码需按明细查看'}`;
    return { lamp: indicator(p, risks ? 'yellow' : normal ? 'green' : null), text };
  });
  const hero = $('hero'), heroRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(2), name: '软件与环境' });
  const bar = U.topbar({ ask: () => '帮我看看软件与环境，哪些版本落后、中文编码有什么不同。' });
  L.add(hero);
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => { if (params.has('fixture') && !new URL(a.href).searchParams.has('fixture')) a.href += (a.href.includes('?') ? '&' : '?') + 'fixture=' + encodeURIComponent(params.get('fixture')); });
  const hosts = {}, boards = {};
  let linkedSection;
  function addBoard(key) {
    const host = document.createElement('section');
    host.id = resources[key] || `environment-${key}`;
    host.dataset.section = key; hosts[key] = host; $('board').append(host);
    boards[key] = V.board(host, { key: `environment-${key}`, collapsible: Object.hasOwn(resources, key) });
  }
  function readingRows() {
    const ghost = hosts.software.querySelector('.grp__ghost .fog__chart');
    if (ghost && !ghost.querySelector('.fog__row')) ghost.innerHTML = U.ghost.rows(4);
  }
  const envFolds = new Map();
  const foldAttrs = key => ` data-env-fold="${esc(key)}"${envFolds.get(key) ? ' open' : ''}`;
  const rememberFold = detail => envFolds.set(detail.dataset.envFold, detail.open && !detail.hasAttribute('data-fold-flat'));
  const details = () => [...$('board').querySelectorAll('details[data-env-fold]')].filter(d => !d.closest('.grp--private,.is-unread'));
  // 软件版本表按“要不要你管”分组（本人 11-26 选 ENV1 的 A，照图 ENV-1）：要你点头才更新的、会自动更新但还没更新上的、已是最新的。
  // 按需更新与旧版的 owner_approval 口径相同。停用项单列，不参与版本比较。
  // 已是最新那组：多就先露一部分、点“再看”展开，少就全露（本人补的：默认收起不好，前提是多，现在少不代表以后少）。
  const you = () => softwareViewer === 'owner' ? '你' : '本人';
  const LATEST_FIRST = 5, LATEST_STEP = 10;
  let latestShown = LATEST_FIRST;
  const isBehind = r => compared(r) && r.relation === 'behind', isLatest = r => compared(r) && ['equal', 'ahead'].includes(r.relation);
  const ownerManaged = r => ['owner_managed', 'owner_approval'].includes(r.update_mode);
  const hasMode = rows => rows.some(r => !isUninstalled(r) && (ownerManaged(r) || ['automatic', 'disabled'].includes(r.update_mode)));
  function versionGroups(rows) {
    const behind = rows.filter(isBehind), other = rows.filter(uncomparable);
    return [
      { key: 'approval', name: `要${you()}点头才更新`, rows: behind.filter(ownerManaged) },
      { key: 'auto', name: '会自动更新，还没更新上', rows: behind.filter(r => r.update_mode === 'automatic') },
      { key: 'behind', name: '版本落后', rows: behind.filter(r => !ownerManaged(r) && r.update_mode !== 'automatic') },
      { key: 'other', name: comparisonLabel(other), rows: other },
      { key: 'latest', name: '已是最新', rows: rows.filter(isLatest) },
      { key: 'uninstalled', name: '这台电脑没装', rows: rows.filter(isUninstalled) },
      { key: 'disabled', name: '已停用', rows: rows.filter(isDisabled) },
    ].filter(g => g.rows.length);
  }
  function updateWay(r, { seconds, next, dailyRow, retry }) {
    if (isUninstalled(r)) return '—';
    if (isDisabled(r)) return '已停用';
    if (ownerManaged(r)) return `${you()}说一声，AI 来更新`;
    // 还落后的自动项顺带写下次几号再试（放这列，“现在”那列就能一行写完上次的结果）
    if (r.update_mode === 'automatic') {
      if (r === dailyRow) return `每天 ${maintenanceTime} 自动`;
      const w = retry ? '日' : Number(seconds) === 604800 && weekday(next);
      return `${w ? `每周${w}自动` : '自动更新'}${isBehind(r) && validAt(next) ? `，下次${retry ? '重试' : ''} ${U.date(next)}` : ''}`;
    }
    return fieldFallback('', r, 'update_mode');
  }
  // “现在”：落后的自动项写上次自动更新的结果和原因（后台 last_update）
  function nowState(r) {
    if (isDisabled(r)) return { level: null, text: '已停用' };
    if (isUninstalled(r)) return { level: null, text: '这台电脑没装' };
    if (isLatest(r)) return { level: 'green', text: r.relation === 'ahead' ? '已是最新（比上次查到的还新）' : '已是最新' };
    if (!compared(r)) {
      const reason = comparisonGap(r) ? '上次没记下版本号' : r.unknown_text;
      return { level: null, text: [relations[r.relation] || r.state_text || relations.unknown, reason].filter(Boolean).map(sp).join(' · ') };
    }
    if (r.update_mode !== 'automatic') return { level: 'yellow', text: '落后' };
    const u = r.last_update || {}, when = validAt(u.at) ? `${U.date(u.at)} ` : '';
    if (u.status === 'updated') return { level: 'yellow', text: `仍落后，${when || '上次'}更新过` };
    const what = u.status === 'unknown' || !u.status ? '还没有自动更新的记录' : `${when}${({ deferred: '被推迟：', failed: '没更新成功：' })[u.status] || ''}${sp(u.reason || '')}`;
    return { level: 'yellow', text: what };
  }
  const hasTarget = r => !inactive(r) && !noVersion(r.target_version);
  const targetDay = r => hasTarget(r) && validAt(r.target_observed_at)
    ? dayKey(Date.parse(r.target_observed_at)) : '';
  function targetNote(rows) {
    const days = new Set(rows.filter(hasTarget).map(targetDay));
    if (!days.size || days.size === 1 && days.has('')) return '';
    if (days.size > 1) return days.has('') ? '部分官网版本缺核对日期' : '官网版本分日核对，日期见下表';
    return `官网版本核对日 ${[...days][0].slice(5)}`;
  }
  function versionRow(r, timing) {
    const now = nowState(r), way = updateWay(r, timing), checked = targetDay(r);
    const wayText = esc(way).replace(/^(?:每天 \d\d:\d\d 自动|每周[日一二三四五六]自动|(?:你|本人)说一声，)|AI 来更新/g, '<span class="env-nw">$&</span>');
    // 按维护周期核对，没查到就写没查到（原因在“现在”那列），不写几秒后再读（M1841）
    const unread = (key, label) => offline() || !r.unknown_text ? fieldFallback(label, r, key) : `${label}没查到`;
    const current = r.installed === false ? '这台电脑没装' : esc(sp(noVersion(r.current_version) ? unread('current_version', '装的版本') : r.current_version));
    const target = inactive(r) && noVersion(r.target_version) ? '—' : esc(sp(noVersion(r.target_version) ? unread('target_version', '最新版本') : r.target_version));
    const versionCell = text => r.component_id === 'git' ? text.replace(/\b\d+(?:\.[\da-z]+)+\b/gi, word => word.match(/[^.]+\.?/g).map(unit).join('<wbr>')) : text;
    return `<tr><td title="${value(r.name || r.component_id)}">${value(r.name || r.component_id, 'software', '软件名', r)}</td><td title="${current}">${versionCell(current)}</td><td title="${target}">${versionCell(target)}${checked ? `<br><small>${checked.slice(5)} 核对</small>` : ''}</td><td>${wayText}</td><td title="${esc(now.text)}">${now.text.split('，').map((s, i, all) => `<span class="env-nw">${i || !now.level ? '' : indicator({}, now.level)}${keepWords(esc(s), /仍落后|更新过/g)}${i < all.length - 1 ? '，' : ''}</span>`).join('')}</td></tr>`;
  }
  function versionTable(rows) {
    const timing = softwareTiming(data.software, rows);
    const body = versionGroups(rows).map(g => {
      const list = g.key === 'latest' && g.rows.length > LATEST_FIRST + 1 ? g.rows.slice(0, latestShown) : g.rows, left = g.rows.length - list.length;
      const more = left > 0 ? `<tr class="env-more-row"><td colspan="5"><button type="button" class="more" data-latest-more>${left > LATEST_STEP ? `再看 ${LATEST_STEP} 个（还有 ${left} 个）` : `再看剩下 ${left} 个`} ›</button></td></tr>` : '';
      return `<tbody class="env-group" data-group="${g.key}"><tr class="env-group__head"><th colspan="5" scope="rowgroup"><span>${esc(g.name)}</span>${g.key === 'behind' ? '' : ` · ${count(g.rows.length, '个', data.software)}`}</th></tr>${list.map(r => versionRow(r, timing)).join('')}${more}</tbody>`;
    }).join('');
    return `<table class="env-table env-table--versions"><thead><tr><th>软件</th><th>装的版本</th><th>最新版本</th><th>怎么更新</th><th>现在</th></tr></thead>${body}</table>`;
  }
  function limitedRows(rows, render, key) {
    return render(rows.slice(0, 5)) + (rows.length > 5 ? `<details class="env-details" data-fold-count="${rows.length - 5}"${foldAttrs(key)}><summary><span class="disclosure-closed">展开（还有 ${rows.length - 5} 条）</span><span class="disclosure-open">收起</span></summary>${render(rows.slice(5))}</details>` : '');
  }
  const DAILY_STEP = 6, DAY = 86400000;
  let daily = null, dailyShown = DAILY_STEP;
  const dayKey = at => new Date(at + 8 * 3600000).toISOString().slice(0, 10);
  function dailyChange(change, d) {
    const now = Date.parse(referenceTime('software') || new Date().toISOString());
    const recent = at => Number.isFinite(at) && now - at < 7 * DAY;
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
  function dailyBlock() {
    const d = daily?.data, items = d?.items, kind = daily?.viewer;
    const title = n => `<p class="env-sub"><b>日用软件</b>${n ? ` · ${esc(n)}` : ''}</p>`;
    if (!Array.isArray(items) || (!items.length && d.q !== 'ok')) return daily || links.daily?.readFailed ? esc(missing('daily', d?.gap)) : U.waitCell(U.waitWord);
    if (!items.length) return `${title('')}<p class="env-note">这一轮没有日用软件条目</p>`;
    const groups = { compared: [], other: [] };
    const field = (v, name) => U.fieldHtml(v, { name, kind });
    for (const row of items.slice(0, dailyShown)) {
      const name = field(row.name, '软件').replace(/<[^>]+>|桌面版/g, part => part.startsWith('<') ? part : unit(part));
      const version = row.version ? unit(esc(sp(row.version))) : row.installed === false ? '这台电脑没装' : esc(missing('daily', row.version_gap));
      const change = row.installed_or_updated_on ? dailyChange({ at: row.installed_or_updated_on }, d)
        : Object.hasOwn(row, 'last_change') ? dailyChange(row.last_change, d) : null;
      const history = change ? esc(change.text) : row.date_gap ? '安装或升级日期未登记' : esc(missing('daily'));
      const gap = row.official_comparison_gap;
      const comparison = { ...row.official_comparison, installed: row.installed, current_version: row.version };
      const comparable = !gap && !noVersion(comparison.target_version) && compared(comparison);
      const [month, day] = validAt(comparison.checked_at) ? U.date(comparison.checked_at).split('-').map(Number) : [];
      const result = comparable ? `${isLatest(comparison) ? keepWords(nowState(comparison).text, /已是最新/g) : unit(relations.behind)} · ${unit(`官网最新版 ${field(comparison.target_version, '官网最新版')}`)}${month ? `<br>核对于 ${month} 月 ${day} 日` : ''}`
        : gap ? field(gap, '不能比较的原因') : '比不了';
      groups[comparable ? 'compared' : 'other'].push(`<li class="env-app"><b>${name}</b><span>${version}</span>${row.installed === false ? '' : `<span class="env-app__change${change?.recent ? ' is-recent' : ''}">${history}</span>`}<span>${result}</span></li>`);
    }
    const group = (label, cards) => cards.length ? `<p class="env-note">${label}</p><ul class="env-apps" aria-label="${label}">${cards.join('')}</ul>` : '';
    const cutoff = validAt(d.observed_at) || validAt(d.at);
    const left = items.length - dailyShown;
    return `${title(`${items.length} 个`)}<p class="env-note">固定常用的、不常用但要紧的，再按最近 30 天实际用过的已登记程序补到 10 个左右；同一个软件、同一个下载渠道才比新旧。跟按周维护的工具清单是两份。</p>${cutoff ? `<p class="env-note">截止 ${esc(date(cutoff))}</p>` : ''}${group('已与官网比较', groups.compared)}${group('比不了新旧', groups.other)}${left > 0 ? `<button type="button" class="more" data-daily-more>还有 ${left} 个 ›</button>` : ''}`;
  }
  function software(el) {
    el.innerHTML = '<p class="env-note"></p><p class="env-note env-table-note" hidden>这里记现在的版本、最近一次换版本和官网比对结果</p><div class="env-versions"></div><div data-software-more></div><div class="env-daily" id="daily-software"></div>';
    U.near(el.querySelector('.env-daily'), watchDaily);
    el.addEventListener('click', e => {
      if (e.target.closest('[data-latest-more]')) { latestShown += LATEST_STEP; if (e.isTrusted) window.Live.markOpened(softwareCard); repaint(); }
      if (e.target.closest('[data-daily-more]')) { dailyShown += DAILY_STEP; repaint(); }
    });
    return { set() {
      const d = data.software, rows = list(d);
      const note = el.querySelector('.env-note'), versions = el.querySelector('.env-versions');
      note.hidden = !!rows;
      if (!rows) U.html(note, !d && !['none', 'gone'].includes(phases.software) && !links.software?.readFailed ? U.waitLine(U.waitWord, names.software) : esc(missing('software', d?.gap)));
      el.querySelector('.env-table-note').hidden = !rows?.length;
      U.html(versions, !rows ? '' : rows.length ? versionTable(rows) : '<p class="env-note">这一轮没有软件条目</p>');
      U.html(el.querySelector('.env-daily'), dailyBlock());
    } };
  }

  function ubuntuReading() {
    const result = data.runtime?.automatic_results?.['36'], r = window.Live.automaticResult?.(result);
    if (!r || !['error', 'recovered'].includes(r.state)) return '';
    const text = r.state === 'error' && result.detail ? [r.at, r.detail].filter(Boolean).join(' ') : r.inline;
    return `<li>${U.status({ level: 'yellow' }, { small: true }).lamp}<span>Ubuntu 运行环境：${esc(text)}</span></li>`;
  }
  function command(el) {
    const runtimeValue = v => (s => s === '命令环境' + U.waitWord ? U.waitWord : s)(value(v, 'runtime'));
    return { set() {
      const r = runtime(data.runtime);
      if (!r) { U.html(el, `<p class="env-note">${!data.runtime && !['none', 'gone'].includes(phases.runtime) && !links.runtime?.readFailed ? (started.runtime ? U.waitLine(U.waitWord, names.runtime) : U.waitCell()) : esc(missing('runtime', data.runtime?.gap))}</p>`); return; }
      const w = r.windows;
      U.html(el, `<p class="env-note">${window.ComputerStat.gap(data.runtime, 'risk') || window.ComputerStat.gap(data.runtime, 'shells') ? ` · ${esc(window.ComputerStat.gap(data.runtime, 'risk') || window.ComputerStat.gap(data.runtime, 'shells'))}` : ''}</p><ul class="env-differences">${commandRows(r).map(x => `<li>${x.lamp}<span>${keepWords(esc(x.text), /UTF-8）/g)}</span></li>`).join('')}${ubuntuReading()}</ul><details class="env-details"${foldAttrs('runtime-details')}><summary>版本、来源和编码明细</summary><p class="env-note">Windows 语言 ${cultures[w?.culture] ? esc(cultures[w.culture]) : value(w?.culture, 'runtime')} · ANSI 代码页 ${value(w?.ansi_code_page, 'runtime')} · OEM 代码页 ${value(w?.oem_code_page, 'runtime')}</p><div class="env-runtime">${[['powershell_core', 'PowerShell 7'], ['windows_powershell', 'Windows PowerShell']].map(([key, name]) => {
        const p = r[key];
        const origin = value(sources[p?.install_source] || p?.install_source || (p && key === 'windows_powershell' ? 'Windows 自带' : null), 'runtime');
        return `<section><p>${name} ${value(p?.version, 'runtime', 'PowerShell 版本')}</p><dl><dt>来源</dt><dd>${origin}</dd>${[['输入编码', encoding(p?.console_input_code_page)], ['输出编码', encoding(p?.console_output_code_page)], ['管道编码', encoding(p?.pipeline_output_code_page)], ['.NET 默认编码', encoding(p?.dotnet_default_code_page)]].map(([label, v]) => `<dt>${label}</dt><dd>${runtimeValue(v)}</dd>`).join('')}</dl></section>`;
      }).join('')}</div></details>`);
    } };
  }
  function source(r) {
    if (sources[r.source_location]) return sources[r.source_location];
    if (r.source === 'registry_run') return String(r.source_location || '').startsWith('HKCU') ? '当前用户的注册表启动项' : String(r.source_location || '').startsWith('HKLM') ? '整台电脑的注册表启动项' : '注册表启动项';
    if (r.source === 'startup_folder') return String(r.source_location || '').includes('Users') ? '当前用户启动文件夹' : '启动文件夹';
    return sources[r.source] || r.source;
  }
  function startupRows(rows) {
    return `<ul class="env-startup">${rows.map(r => `<li><span class="env-program">${value(r.name, 'startup')}${r.automatic ? `<small class="env-note">${esc(r.automatic)}</small>` : ''}</span><span title="${value(r.source_location, 'startup')}">${value(source(r), 'startup')}</span><span>${esc(r.state_text || ({ enabled: '启用', disabled: '停用', true: '启用', false: '停用' })[r.enabled] || fieldFallback('启停状态', r))}</span><details class="env-path"${foldAttrs('startup-path-' + JSON.stringify([r.id ?? r.name, r.source, r.source_location]))}><summary>来源位置</summary><span class="env-path-text">${value(sources[r.source_location] || r.source_location, 'startup')}</span></details></li>`).join('')}</ul>`;
  }
  function startupResult(row, prior = '') {
    const r = window.Live.automaticResult(row);
    if (!r) return '';
    const last = window.Live.automaticTime(row.last_ok_at) || r.at;
    if (r.state === 'missing' && last) return [`这次开机没回报 · 上一次记录 ${last}`, prior].filter(Boolean).join('；');
    if (r.state === 'missing' && prior) return prior;
    if (r.state === 'error') return [`${r.at ? `${r.at} ` : ''}开机时没起来 · ${r.detail}`, prior].filter(Boolean).join('；');
    return [r.inline, prior].filter(Boolean).join('；');
  }
  function startupGroups(rows, results) {
    const groups = new Map(), labels = { enabled: '启用', disabled: '停用', unknown: '只登记、没回报结果' };
    const chat = results?.['39'], drive = results?.['40'];
    const driveRows = drive ? rows.filter(row => /^GoogleDriveFS(?:\.exe)?$/i.test(row.name)) : [];
    const registered = [['笔记本键盘灯', results?.['30'], []], ['Google Drive', drive, driveRows]].filter(([, r]) => r)
      .map(([name, r, origins]) => `<li><span class="env-program">${name}</span><span>${esc(startupResult(r, r.state === 'missing' ? r.detail : r.registration))}</span><span></span>${origins.length ? `<details class="env-path"${foldAttrs('startup-drive-paths')}><summary>来源位置</summary><span class="env-path-text">${origins.map(row => value(row.source_location, 'startup')).join('<br>')}</span></details>` : ''}</li>`).join('');
    rows = rows.filter(row => !driveRows.includes(row)).map(row => chat && /^ChatGPT 开机前台(?:\.lnk)?$/.test(row.name)
      ? { ...row, automatic: startupResult(chat, chat.state === 'ok' && chat.detail || '名字是旧的，实际是 Codex') } : row);
    for (const r of rows) { const state = r.enabled ?? r.state, key = state === true || state === 'enabled' ? 'enabled' : state === false || state === 'disabled' ? 'disabled' : state || 'unknown'; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(r); }
    if (registered && !groups.has('unknown')) groups.set('unknown', []);
    return [...groups].sort(([a], [b]) => Number(b === 'unknown') - Number(a === 'unknown')).map(([key, items]) => {
      const ordered = items.sort((a, b) => Number(!!b.automatic) - Number(!!a.automatic));
      return `<p class="env-note">${esc(labels[key] || items[0].state_label || items[0].state_name || key)}${key === 'unknown' ? '' : ` · ${items.length} 项`}</p>${key === 'unknown' && registered ? `<ul class="env-startup">${registered}</ul>` : ''}${limitedRows(ordered, startupRows, `startup-${key}`)}`;
    }).join('');
  }
  function startup(el) {
    return { set() {
      const d = data.startup;
      if (!d && !phases.startup) { U.html(el, U.waitCell(U.waitWord)); return; }
      if (!d?.items) { U.html(el, `<p class="env-note">${esc(missing('startup', d?.gap))}</p>`); return; }
      const gap = window.ComputerStat.gap(d, 'total');
      U.html(el, `<p class="env-note">${gap ? `${esc(gap)} · ` : ''}这里列出注册表和启动文件夹里的启动项。<a href="/live/tasks/">查看计划任务 ›</a></p><details class="env-details"${foldAttrs('startup-details')}><summary>查看开机启动明细</summary>${startupGroups(d.items, d.automatic_results)}</details>`);
    } };
  }
  const chapters = { software, runtime: command, startup };
  const loading = new Set();
  const softwareCard = 'card/environment/software';
  $('board').addEventListener('toggle', e => {
    if (e.target.matches('details[data-env-fold]')) rememberFold(e.target);
  }, true);
  function moreRecords(el, key) {
    if (loading.has(key)) return;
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
        if (s.data) data[key] = { ...current, ...s.data, items: [...current.items, ...(s.data.items || [])] };
        else btn.textContent = "重试下一页 ›";
      } finally { loading.delete(key); btn.disabled = false; if (U.isBusy(btn)) U.waitBusy(btn, false, U.esc(label)); }
      if (data[key] !== current) repaint();
      if (key !== 'software' && data[key]?.next && el.querySelector('.env-details')?.open && !btn.isConnected) el.querySelector('[data-more-records]')?.click();
    });
  }
  function group(key) {
    const d = data[key], waiting = !d && !['none', 'gone'].includes(phases[key]), rows = list(d), r = runtime(d);
    let line = waiting && !links[key]?.readFailed ? U.waitWord : missing(key, d?.gap);
    let figures = key === 'software' ? [{ key: 'total', label: '软件', unit: '个' }, { key: 'behind', label: '版本落后', unit: '个' }] : key === 'runtime' ? [{ key: 'risk', label: '可能乱码', unit: '处' }, { key: 'shells', label: '命令环境', unit: '套' }] : [{ key: 'enabled', label: '启用', unit: '项' }, { key: 'disabled', label: '停用', unit: '项' }];
    if (key === 'software' && rows) {
      const { seconds, next, retry } = softwareTiming(d, rows);
      const legacyDaily = rows.filter(r => Number(r.current_refresh_seconds) === 86400);
      const installed = validAt(d.current_observed_at) || legacyDaily.map(r => r.current_observed_at).filter(validAt)
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
      const inventory = installed && `装机登记${Number(d.refresh_seconds) === 86400 || legacyDaily.length ? '每天刷新，' : ''}最近 ${stamp(installed)}`;
      const catchUp = !Object.hasOwn(d, 'target_start_when_available') || d.target_start_when_available === true
        ? '，没开机就开机后补查' : '';
      line = [snapshot(checkedAt(key), key), schedule(seconds, next, { catchUp, retry }), inventory].filter(Boolean).join(' · ');
      figures = [];
    }
    if (key === 'runtime' && r) {
      // 命令环境的回包按日刷新，PowerShell 实测周期单独由条目给出。
      line = [snapshot(checkedAt(key), key), schedule(d.refresh_interval_seconds ?? rowInterval(rows) ?? d.refresh_seconds, d.next_run_at)].filter(Boolean).join(' · ');
      figures = [];
    }
    if (key === 'startup' && rows) {
      const enabled = rows.filter(r => r.enabled === 'enabled' || r.enabled === true).length, disabled = rows.filter(r => r.enabled === 'disabled' || r.enabled === false).length;
      const checked = checkedAt(key), miss = unfinished(d, checked), seconds = d.refresh_interval_seconds ?? d.refresh_seconds;
      const round = miss ? [miss.tried ? `${stamp(miss.tried)} 这一轮没查完` : '最近这一轮没查完', checked && `列的是 ${stamp(checked)} 那一轮`, schedule(seconds, null), miss.next && `下次\u00a0${miss.next}`]
        : [snapshot(checked, key), schedule(seconds, d.next_run_at)];
      line = [...round, d.total != null && count(d.total, '项', d), ['yellow', 'red'].includes(d.level) ? sp(d.why || d.reason) : ''].filter(Boolean).join(' · ');
      figures = [{ ...figures[0], text: count(enabled, '项', d, 'enabled') }, { ...figures[1], text: count(disabled, '项', d, 'disabled') }];
    }
    if (!d && !waiting) figures = [];
    return { ...d, key, name: names[key], pic: pictures[key], wait: waiting, readStartedAt: started[key] ?? null, level: d?.level, reason: '', line: sp(line), palette: ['apricot', 'pink'], figures, build: el => { const chapter = chapters[key](el); return { set() { chapter.set(); moreRecords(el, key); } }; } };
  }
  // 开机启动的全部明细在自启动页：块标题后面带 ›，点了去那页（ENVBOOTLINK1126）。点标题以外的卡头照旧展开收起。
  const startupHref = '/live/startup/' + (params.has('fixture') ? `?fixture=${encodeURIComponent(params.get('fixture'))}` : '');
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
      const card = boards[g.key].cards()[0], failed = !offline() && !g.wait && !g.adaptive && !Array.isArray(data[g.key]?.items);
      if (g.key === 'software') wrapCardLine(card, /官网最新版|没开机|开机后|补查|下次|装机登记|每天刷新|最近/g, data.software?.task_id);
      if (g.key === 'startup') { wrapCardLine(card, /[^\s·][^·]* · (?:至少 )?\d[\d,.]* 项/g); linkTitle(card); }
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
    if (!$('board').matches(':hover,:focus-within')) groups.sort((a, b) => (Number(!!a.adaptive) - Number(!!b.adaptive)) || ((({ red: 0, yellow: 1, blue: 2, gray: 3, none: 4, green: 5, ok: 5 })[a.level] ?? 4) - (({ red: 0, yellow: 1, blue: 2, gray: 3, none: 4, green: 5, ok: 5 })[b.level] ?? 4))).forEach(g => $('board').append(hosts[g.key]));
    const rows = list(data.software);
    const settled = softwareSettled();
    hero.classList.toggle('is-unread', !offline() && !rows && settled);
    // 页头和表共用分组，旧回包无法判断要谁更新时仍显示软件总数和落后数。
    if (rows) {
      const d = data.software, modeKnown = hasMode(rows);
      const n = Object.fromEntries(versionGroups(rows).map(g => [g.key, count(g.rows.length, '个', d)]));
      const unknownComparison = n.other && comparisonLabel(rows.filter(uncomparable));
      const behind = n.other && !n.behind && !n.latest ? unknownComparison : `${n.behind ?? count(0, '个', d, 'behind')}版本落后`;
      const headline = modeKnown
        ? (n.approval ? `${n.approval}要${you()}点头才更新` : `没有要${you()}点头才更新的软件`)
        : `${count(d.total ?? rows.length, '个', d)}软件 · ${behind}`;
      $('note').textContent = [n.auto && `${n.approval ? '另有 ' : ''}${n.auto}会自动更新，还没更新上`, modeKnown && n.behind && behind, n.latest && `${n.latest}已是最新`, n.other && `${n.other}${unknownComparison}`, n.uninstalled && `${n.uninstalled}软件这台电脑没装`, n.disabled && `${n.disabled}已停用`, targetNote(rows)].filter(Boolean).join(' · ');
      $('note').hidden = !$('note').textContent;
      U.html($('head'), status.lamp + U.head(headline, { lamp: false })); heroRead.done();
    } else {
      $('note').textContent = ''; $('note').hidden = true;
      if (settled) { U.html($('head'), status.lamp + U.head('软件与环境', { lamp: false })); heroRead.done(); }
    }
    if (!lit && Object.keys(data).length) { lit = true; L.lightUp([hero, ...Object.values(boards).flatMap(b => b.cards())]); }
  }
  // 两版同一套：访客也照本人版看各卡自己的截止说明，不再另写一行“公开数据读于 …”把它们换掉（同一接口原时刻照给）
  function updateNotes() {
    for (const [key, s] of Object.entries(links)) {
      const state = { fallbackNote: s.fallbackNote, meta: { fallbackNote: s.meta?.fallbackNote } };
      if (key === 'software') U.blockNote(hero.querySelector('.card__body'), state);
      // links 里还有日用软件（daily）这类不是独立卡的读口，没有自己的 board，跳过。
      boards[key]?.cards().forEach(el => U.blockNote(el, state));
    }
  }
  function repaint() { details().forEach(rememberFold); paint(); updateNotes(); }
  repaint();
  window.EnvironmentDraw10?.mount();
  window.addEventListener('hashchange', () => { linkedSection = null; repaint(); });
  readingRows();
  const watchSection = (key, resource) => {
    if (started[key]) return;
    started[key] = Date.now();
    const refresh = U.refreshList(cursor => window.Live.get(recordResource(key, cursor), { section: resource, cursor }), (d, meta) => {
      if (key === 'software') softwareViewer = meta?.viewer?.kind || 'public';
      links[key] = { ...links[key], nextAt: meta?.nextAt, readFailed: meta?.readFailed };
      data[key] = d; clocks[key] = d && validAt(meta?.at); if (d) boards[key].data({ series: [] }); repaint();
    }, () => data[key]);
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
      if (key === 'software' && !wasSettled && softwareSettled()) for (const k of ['runtime', 'startup']) U.near(hosts[k], () => watchSection(k, resources[k]));
    },
    data: refresh,
    link(s) { const changed = links[key]?.nextAt !== s.nextAt || links[key]?.readFailed !== s.readFailed; links[key] = s; if (key === 'software') { bar?.set(s); L.offline(s.offline); repaint(); } else if (s.offline || changed) repaint(); else updateNotes(); },
  }); };
  for (const [key, resource] of Object.entries(resources)) {
    if (key === 'software') watchSection(key, resource);
    else U.near(hosts[key], () => watchSection(key, resource), true);
  }
  function watchDaily() { window.Live.watch(params.has('fixture') ? 'projects/pcconfig/records-software_versions' : 'projects/pcconfig/records', { section: 'software_versions' }, {
    data(d, meta) {
      links.daily = { ...links.daily, nextAt: meta?.nextAt, readFailed: meta?.readFailed };
      if (!Array.isArray(d?.items) && daily?.data?.items) return;
      daily = { data: d, viewer: meta?.viewer?.kind };
      repaint();
    },
    link(s) { if (links.daily?.nextAt !== s.nextAt || links.daily?.readFailed !== s.readFailed) { links.daily = s; repaint(); } },
  }); }
  window.Live.watch('projects/pcconfig', null, { data(d) {
    // 后端 03:45：正式接入时这三组还在 registry 分组下、没有单独的 environment 分组，两种形状都给 data.environment，先读它
    header = d?.environment || d?.sections?.find(s => s.id === 'environment') || null;
    const metrics = d?.sections?.flatMap(s => s.metrics || []) || [];
    for (const [key, section] of Object.entries(resources)) observed[key] = metrics.find(m => m.id === section || m.section === section)?.at;
    repaint();
  } });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
