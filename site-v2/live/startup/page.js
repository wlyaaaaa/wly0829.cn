(() => {
  'use strict';
  // 自启动页（本人 11-26 02:12 选的图 BOOT2）：页顶总数和这次开机、最要紧的几项、其余三组点开分批看、变化记录。
  // 数都读 projects/pcconfig/records 的 startup_* 几段；本人版和访客版同一个页面、同一套读口。
  const U = window.LiveUI, L = window.LiveLight, $ = id => document.getElementById(id), { esc, sp } = U;
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  const params = new URLSearchParams(location.search), RESOURCE = 'projects/pcconfig/records';
  const sections = { summary: 'startup_summary', own: 'startup_own', windows: 'startup_windows', other: 'startup_other', changes: 'startup_changes' };
  const recordResource = (key, cursor) => params.has('fixture') ? `${RESOURCE}-${sections[key]}${cursor ? '-2' : ''}` : RESOURCE;
  const data = {}, phases = {}, links = {}, loading = new Set();
  const heads = {}, staged = {};
  const queued = new Set();
  let viewer = 'public';
  const offline = () => !!U.offline?.();
  const GROUPS = [['own', '我们管的'], ['windows', 'Windows 自带'], ['other', '其他软件']];
  const SOURCES = { scheduled_task: '计划任务', registry_run: '注册表', registry_run_once: '注册表（只跑一次）', startup_folder: '启动文件夹',
    packaged_app: '应用自己的开机设置', service: '服务', driver: '驱动' };
  const TRIGGERS = { boot: '登录前启动', logon: '登录后启动', boot_logon: '登录前后都启动' };
  // 长的来源名折行时只在这里折（“应用自己的 / 开机设置”），不把“置”一个字甩到下一行
  const SOURCE_BREAK = { packaged_app: ['应用自己的', '开机设置'], registry_run_once: ['注册表', '（只跑一次）'] };
  // 读取状态只用四种说法（加载中、正在重试、待补读数、有上次的数照常显示并标几点），见 ../project/AGENTS.md「不许做」
  const WAIT = U.waitWord;
  const missing = (key = 'summary', reason = '') => offline() ? U.offlineCardText() : U.waitMissing(links[key]?.nextAt, reason, links[key]?.readFailed);
  const SETTINGS = { enabled: '启用', disabled: '停用', mixed: '部分启用' };
  // 后台按哪种证据认的“这次起来了”：任务被开机或登录触发、服务在跑、驱动已载入、开机后见到进程（只说明开机后跑过）
  const EVIDENCE = { task_trigger: '起来了', shell_login: '起来了', service: '服务在跑', service_process: '服务在跑',
    service_stopped: '跑过，已停', task_run: '开机后跑过', driver: '驱动已载入', process: '见到在跑' };
  const CHANGES = { added: '新加', removed: '删掉', enabled: '启用', disabled: '停用' };
  const FIRST_CHANGES = 10;
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const valid = at => typeof at === 'string' && Number.isFinite(Date.parse(at));
  const stamp = at => valid(at) ? `${U.date(at)} ${U.time(at)}` : '';
  const summary = () => Array.isArray(data.summary?.items) ? data.summary.items[0] || null : null;
  const sourcesOf = r => Array.isArray(r?.sources) && r.sources.length ? r.sources : [{ source: r?.source, trigger: r?.trigger, enabled: r?.enabled, launch_text: r?.launch_text, launch_at: r?.launch_at }];
  const enabledAny = r => r.enabled === 'enabled' || sourcesOf(r).some(s => s.enabled === 'enabled');
  const failed = r => r.launch_state === 'failed' || r.attention === true;
  const unconfirmed = r => !failed(r) && r.launch_state !== 'not_run' && r.launch_state !== 'observed' && enabledAny(r);
  const rank = r => failed(r) ? 0 : unconfirmed(r) || r.launch_state === 'not_run' ? 1 : 2;
  // 名字照后台分组列表的排法（不分大小写、按字符），和下面三组的顺序一致
  const nameKey = r => sp(r.name || r.raw_name || '').toLowerCase();
  const byName = (a, b) => rank(a) - rank(b) || (nameKey(a) < nameKey(b) ? -1 : nameKey(a) > nameKey(b) ? 1 : 0);

  // —— 一行：软件、从哪自启、设了自启、这次开机 ——
  // 不许拆开的一小段（“登录前后都启动”“（启用）”、时刻、“起来了”这类）：窄了折行只在这些段之间折，不甩一个字到下一行
  const keep = text => `<span class="su-keep">${esc(text)}</span>`;
  const codexSources = { startup_folder: '启动文件夹快捷方式', packaged_app: '应用自带启动项', service: '沙盒服务' };
  function from(r) {
    const list = sourcesOf(r), mixed = new Set(list.map(s => s.enabled)).size > 1, seen = new Set();
    const codex = isCodexRow(r);
    return list.map(s => {
      const role = codex && (s.source !== 'service' || /^CodexSandboxService$/i.test(s.raw_name)) && codexSources[s.source];
      const label = role || SOURCES[s.source] || sp(s.source || ''), when = TRIGGERS[s.trigger] || '', state = mixed && SETTINGS[s.enabled] ? `（${SETTINGS[s.enabled]}）` : '';
      const labelHtml = !role && SOURCE_BREAK[s.source] ? SOURCE_BREAK[s.source].map(keep).join('') : esc(label);
      const raw = codex && s.raw_name || '';
      const text = U.dottedParts([label && labelHtml, when && keep(when)]) + (state ? keep(state) : '');
      return { key: `${label}|${when}|${state}|${raw}`, html: raw ? `<span title="${esc(raw)}">${text}</span>` : text };
    }).filter(p => p.html && !seen.has(p.key) && seen.add(p.key)).map(p => p.html);
  }
  // 长英文名只在词间折：一长串没有空格的（LibreHardwareMonitor、com.vivo.pcsuite）在大小写交界和点号、下划线后面留可折的地方；
  // 带连字符的短词（V-Cache）整个不拆
  const nameHtml = text => esc(text).replace(/[A-Za-z0-9._-]+/g, w => w.length >= 12 ? w.replace(/[a-z](?=[A-Z])|[._-](?=[A-Za-z0-9])/g, '$&<wbr>')
    : /\w-\w/.test(w) ? `<span class="su-keep">${w}</span>` : w);
  function now(r, bootAt) {
    const list = sourcesOf(r);
    const clock = at => valid(at) ? (valid(bootAt) && U.date(at) !== U.date(bootAt) ? stamp(at) : U.time(at)) : '';
    const said = list.map(s => s.launch_text).filter(Boolean);
    if (failed(r)) {
      const bad = list.find(s => s.enabled !== 'disabled' && (r.launch_evidence ? s.launch_evidence === r.launch_evidence : ['task_started_error', 'task_error'].includes(s.launch_evidence)));
      const evidence = r.launch_evidence || bad?.launch_evidence;
      const word = evidence === 'task_started_error' ? '已启动，随后报错' : evidence === 'task_error' ? '启动失败' : '报错';
      return { tone: 'red', cls: 'bad', clock: clock(r.launch_at || bad?.launch_at), word, title: said.join('；') || r.launch_text };
    }
    if (r.launch_state === 'observed') {
      const proof = list.find(s => valid(s.launch_at) && s.launch_at === r.launch_at)
        || list.find(s => s.launch_evidence) || list.find(s => s.launch_text && !/未取得/.test(s.launch_text));
      const evidence = r.launch_evidence || proof?.launch_evidence;
      const word = EVIDENCE[evidence] || '开机后跑过';
      const past = evidence === 'service_stopped' || word === '开机后跑过';
      const foreground = r.foreground_result_id || isCodexRow(r);
      return { tone: past ? '' : 'green', cls: past ? 'none' : 'ok', clock: clock(r.launch_at), word: foreground && word === '起来了' ? '进程已启动' : word,
        title: [...new Set([r.launch_text || '', ...said].filter(Boolean))].join('；') };
    }
    if (r.launch_state === 'not_run') return { tone: '', cls: 'none', clock: '', word: '这次没启动', title: said.join('；') };
    if (r.enabled !== 'disabled' || enabledAny(r)) return { tone: 'amber', cls: 'wait', clock: '', word: '这次没确认', title: said.join('；') || '这次开机没找到它启动过的证据' };
    return { tone: '', cls: 'none', clock: '', word: '—', title: '设成停用，这次不该自己启动' };
  }
  const rowNames = r => [r?.name, r?.raw_name, ...sourcesOf(r).flatMap(s => [s?.name, s?.raw_name])].filter(v => typeof v === 'string');
  const isChatGptForeground = r => rowNames(r).some(n => /^ChatGPT 开机前台(?:\.lnk)?$/.test(n));
  const isCodexRow = r => String(r.foreground_result_id) === '39' || isChatGptForeground(r) || rowNames(r).some(n => /^OpenAI\.Codex!App$/i.test(n));
  const isDriveRow = r => rowNames(r).some(n => /^GoogleDriveFS(?:\.exe)?$/i.test(n) || /^Google Drive$/i.test(n));
  function automaticResultText(row, prior = '') {
    const r = window.Live.automaticResult?.(row);
    if (!r) return '';
    const last = window.Live.automaticTime?.(row.last_ok_at) || r.at;
    if (r.state === 'missing' && last) return prior && prior.includes('这次开机没回报') ? prior : [`这次开机没回报 · 上一次记录 ${last}`, prior].filter(Boolean).join('；');
    if (r.state === 'missing' && prior) return prior;
    if (r.state === 'error') {
      return [r.detail ? [r.at, r.detail].filter(Boolean).join(' ') : r.text, prior].filter(Boolean).join('；');
    }
    return [r.inline, prior].filter(Boolean).join('；');
  }
  function pickAutomaticTargets() {
    const s = summary();
    const all = [
      ...(Array.isArray(s?.important?.own) ? s.important.own : []),
      ...(Array.isArray(s?.important?.common) ? s.important.common : []),
      ...(Array.isArray(data.own?.items) ? data.own.items : []),
      ...(Array.isArray(data.other?.items) ? data.other.items : []),
    ];
    return {
      codex: all.find(r => String(r.foreground_result_id) === '39') || all.find(isChatGptForeground) || all.find(isCodexRow) || null,
      drive: all.find(isDriveRow) || null,
    };
  }
  function automaticResultFor(id, key) {
    return data.summary?.automatic_results?.[id]
      || (key && data[key]?.automatic_results?.[id])
      || data.own?.automatic_results?.[id]
      || data.other?.automatic_results?.[id]
      || null;
  }
  function formatAutomatic(id, entry) {
    if (!entry) return '';
    if (id === '39') {
      const detail = (entry.detail || '').split('；').filter(t => t.trim() !== '名字是旧的，实际是 Codex').join('；');
      return automaticResultText({ ...entry, detail }, entry.state === 'missing' ? detail : '');
    }
    if (id === '40') {
      return automaticResultText(entry, entry.state === 'missing' ? entry.detail : entry.registration);
    }
    return '';
  }
  function automaticNote(r, key, targets) {
    if (!targets) return '';
    if (targets.codex === r) {
      const id = String(r.foreground_result_id || '39'), entry = automaticResultFor(id, key), note = formatAutomatic(id, entry);
      const earlier = Date.parse(entry?.recovered_at || entry?.at) < Date.parse(summary()?.boot_at);
      return note ? (earlier ? '窗口前台记录（本次开机前）：' : '窗口调到前台：') + note : '';
    }
    if (targets.drive === r) return formatAutomatic('40', automaticResultFor('40', key));
    return '';
  }
  function unmatchedAutomaticHtml(targets) {
    const rows = [
      ['39', 'Codex（ChatGPT 开机前台）', !targets.codex],
      ['40', 'Google Drive', !targets.drive],
    ].map(([id, label, unmatched]) => {
      if (!unmatched) return '';
      const entry = automaticResultFor(id);
      const text = formatAutomatic(id, entry);
      if (!text) return '';
      const prefix = entry.state === 'missing' ? '只登记、没回报结果 — ' : '';
      const tone = entry.state === 'error' ? 'red' : entry.state === 'ok' || entry.state === 'recovered' ? 'ok' : 'gray';
      return `<p class="su-say su-auto-fallback" data-automatic-fallback="${id}" data-tone="${tone}"><b>${esc(label)}</b> · ${prefix}${esc(sp(text))}</p>`;
    }).filter(Boolean);
    return rows.length ? `<div class="su-auto-fallbacks">${rows.join('')}</div>` : '';
  }
  function row(r, bootAt, withNow = true, key = 'summary', targets = null) {
    const codex = isCodexRow(r);
    const n = now(r, bootAt), raw = codex ? '' : [...new Set(sourcesOf(r).map(s => s.raw_name).filter(Boolean))].join('\n');
    const setting = r.enabled === 'mixed' && !enabledAny(r) ? 'unknown' : r.enabled;
    const set = SETTINGS[setting] || (setting !== 'unknown' && sp(r.state_text || '')) || missing(key), parts = from(r);
    const note = automaticNote(r, key, targets);
    const name = codex && /^ChatGPT 开机前台(?:\.lnk)?$/.test(r.name || r.raw_name) ? 'Codex' : r.name || r.raw_name || '没有名字';
    return `<div class="su-row"><span class="su-name"${raw ? ` title="${esc(raw)}"` : ''}>${nameHtml(sp(name))}${note ? `<small class="su-auto">${esc(sp(note))}</small>` : ''}</span>` +
      // 几个来源各成一段，折行时整段换到下一行
      `<span class="su-from">${parts.length ? parts.map((t, i) => `<span class="su-part">${t}${!codex && i < parts.length - 1 ? '、' : ''}</span>`).join(codex ? '<br>' : '') : esc(missing(key))}</span><span class="su-set${r.enabled === 'disabled' ? ' su-set--off' : ''}">${esc(set)}</span>` +
      (withNow ? `<span class="su-now su-now--${n.cls}"${n.title ? ` title="${esc(n.title)}"` : ''}>${n.tone ? `<span class="lamp lamp--sm" data-tone="${n.tone}" aria-hidden="true"></span>` : ''}<span class="su-now__t">${n.clock ? keep(n.clock) + ' ' : ''}${n.word.split(/(?<=，)/).map(keep).join('<wbr>')}</span></span>` : '') + '</div>';
  }
  // “这次开机”那一列几种说法是什么意思（本人要页面上讲清机制，M928）：后台按哪种证据认的照实写
  const LEGEND = '<p class="su-say su-legend">“这次开机”那一列：“起来了”是开机或登录时真把它拉起来了；“开机后跑过”只说明有运行记录，“跑过，已停”表示服务运行过，盘查时已停止。“见到在跑”“服务在跑”“驱动已载入”是盘查时看到的状态；“这次没启动”是系统确认没跑，“这次没确认”是证据不足；“报错”包括两种：“启动失败”是没能启动，“已启动，随后报错”是启动后运行出了错。</p>';
  const cols = '<div class="su-cols" aria-hidden="true"><span>软件</span><span>从哪自启</span><span>设了自启</span><span>这次开机</span></div>';
  // “这次没确认”的名单：这一列全是同一句，上面那行已经说了这次开机没见它启动，所以不摆这一列
  const UNC_COLS = '<div class="su-cols" aria-hidden="true"><span>软件</span><span>从哪自启</span><span>设了自启</span></div>';
  const say = text => `<p class="su-say">${esc(text)}</p>`;
  // 按钮里的字整句包一层再放进去：按钮是弹性排版，字直接放在里面时，数和单位被包成不折行的小块以后两边的空格会被吃掉（“再看4 项›”）
  const CHEV = '<span class="more__chev" aria-hidden="true">›</span>';
  const pill = (text, chev = true) => `<span>${esc(text)}</span>${chev ? CHEV : ''}`;

  // —— 读数没到：照全站的写法（在读起雾、连不上写没存下来）；回包到了却没有这几段时写“待补读数” ——
  const reads = {
    hero: U.reading($('hero').querySelector('.card__body'), { ghost: U.ghost.card(2), name: '自启动' }),
    // 三张卡的标题一直露着（data-keep），连不上时雾里不再重复写名字
    important: U.reading($('important-body'), { ghost: U.ghost.rows(3) }),
    groups: U.reading($('groups-body'), { ghost: U.ghost.rows(2) }),
  };
  const readsOf = key => key === 'summary' ? [reads.hero, reads.important, reads.groups] : key === 'changes' ? [reads.changes] : [];

  // —— 页顶大卡 ——
  // 这一轮盘查没跑完（后台在 scope 里写“本轮盘查未完成”，接着显示上一轮）：写清几点试过没跑完、列的是哪一轮的、下次几点，不把上一轮当成今天的。
  // 下次几点先用后台给的 next_run_at；没给就照“每天零点后查一次”算到试的那天的第二天零点后。
  function unfinished(d, checked) {
    if (![d?.scope, d?.text].some(t => typeof t === 'string' && t.includes('本轮盘查未完成'))) return null;
    // 这一轮开始查的时刻（attempted_at）不晚于上次查完的时刻，就是这一轮已经查完了，不算没查完
    if (valid(d.attempted_at) && valid(checked) && Date.parse(d.attempted_at) <= Date.parse(checked)) return null;
    const tried = valid(d.attempted_at) ? d.attempted_at : null;
    const next = valid(d.next_run_at) ? stamp(d.next_run_at) : tried ? `${U.date(Date.parse(tried) + 86400000)} 零点后` : '';
    return { tried, next };
  }
  function paintHero(s) {
    if (!s) {
      const gone = offline() && phases.summary === 'gone';
      if (phases.summary === 'none' || gone) {
        U.html($('head'), '<span class="head__lead">开机自启动</span>');
        U.html($('checked'), esc(gone ? U.offlineCardText() : `${missing()} · 每天零点后查一次`)); $('checked').hidden = false; $('figs').hidden = true;
      }
      return;
    }
    U.html($('head'), `<span class="head__lead">${num(s.total) ? `${s.total} 项开机自启动` : '开机自启动'}</span>${valid(s.boot_at) ? `<span class="head__tail">这次开机 ${esc(stamp(s.boot_at))}</span>` : ''}`);
    const age = valid(s.checked_at) ? (Date.now() - Date.parse(s.checked_at)) / 86400000 : 0;
    const miss = unfinished(data.summary, s.checked_at);
    const done = valid(s.checked_at) ? `${miss ? '列的是' : '上次'} ${esc(stamp(s.checked_at))} ${miss ? '那一轮' : '查完'}${age > 1.5 ? `<span class="su-old">（${Math.floor(age)} 天没查了）</span>` : ''}` : esc(missing());
    // 每段不拆开；段和段之间的点号画在空当里（样式），折行处那个点落在行首前面、看不见，行尾也不挂点
    U.html($('checked'), ['每天零点后查一次', miss && `<span class="su-old">${miss.tried ? `${esc(stamp(miss.tried))} 这一轮没查完` : '最近这一轮没查完'}</span>`, done,
      miss?.next && `下次 ${esc(miss.next)}`, '当天开机会当场补查'].filter(Boolean).map(x => `<span class="su-seg">${x}</span>`).join(''));
    $('checked').dataset.tone = miss || age > 1.5 ? 'amber' : valid(s.checked_at) ? 'ok' : 'gray';
    $('checked').hidden = false;
    const fig = (key, label, v) => `<div data-fig="${key}"><dt>${label}</dt><dd>${num(v) ? `<b>${key === 'unconfirmed' && s.not_run > 0 ? s.not_run + ' / ' : ''}${v}</b><small>项</small>` : `<small>${esc(missing())}</small>`}</dd></div>`;
    // 两类报错合计一格、红字，只在后台给的 failed 大于 0 时出；确认没启动的项和还没确认的项分开写
    U.html($('figs'), fig('observed', '开机后跑过', s.observed) + fig('disabled', '停用', s.disabled) + fig('unconfirmed', s.not_run > 0 ? '没启动 / 没确认' : '这次没确认', num(s.unconfirmed) ? s.unconfirmed : s.enabled_unconfirmed)
      + (num(s.failed) && s.failed > 0 ? fig('failed', '报错', s.failed) : ''));
    $('figs').hidden = false;
  }

  // —— 最要紧的：我们管的 + 本人常用的（本人版写“你”）；默认只露几条（后台建议几条就几条，没给就 5 条），有毛病的一定露出来 ——
  let importantOpen = false;
  function paintImportant(s) {
    const box = $('important-box');
    if (!s) {
      $('important-title').textContent = '最要紧的';
      if (phases.summary === 'none') U.html(box, say(missing()));
      else if (offline() && phases.summary === 'gone') U.html(box, '');
      return;
    }
    const imp = s.important && typeof s.important === 'object' ? s.important : null;
    if (!imp) { $('important-title').textContent = '最要紧的'; U.html(box, say(missing())); return; }
    const bands = [['own', '我们管的'], ['common', `${U.you(viewer)}常用的`]].map(([key, label]) => ({ key, label, rows: (Array.isArray(imp[key]) ? imp[key] : []).slice().sort(byName) })).filter(b => b.rows.length);
    const total = bands.reduce((n, b) => n + b.rows.length, 0);
    const targets = pickAutomaticTargets();
    const fallbacks = unmatchedAutomaticHtml(targets);
    $('important-title').textContent = `最要紧的 ${total} 项`;
    if (!total) { U.html(box, say('还没有标成要紧的自启动。') + fallbacks); return; }
    const budget = Number.isInteger(s.important_default_count) && s.important_default_count > 0 ? s.important_default_count : 5;
    const shown = bands.map(b => b.rows.filter(r => rank(r) < 2).length);
    let left = budget - shown.reduce((a, b) => a + b, 0);
    while (left > 0 && bands.some((b, i) => shown[i] < b.rows.length)) bands.forEach((b, i) => { if (left > 0 && shown[i] < b.rows.length) { shown[i]++; left--; } });
    const hidden = total - shown.reduce((a, b) => a + b, 0);
    // “常用的”按后台用量榜挑；榜比这轮盘查旧一天半以上时，写明是按几号的用量算的“近 7 天”
    const usageOld = valid(s.usage_at) && (!valid(s.checked_at) || Date.parse(s.checked_at) - Date.parse(s.usage_at) > 1.5 * 86400000);
    const counts = [imp.own?.length ? `我们管的 ${imp.own.length} 件` : '', imp.common?.length ? `${U.you(viewer)}近 7 天常用的 ${imp.common.length} 个${usageOld ? `（按 ${stamp(s.usage_at)} 的用量）` : ''}` : ''].filter(Boolean).join(' + ');
    const open = importantOpen && hidden > 0;
    const fold = rows => rows.length ? `<div class="fold${open ? ' is-open' : ''}" data-more aria-hidden="${!open}"${open ? '' : ' inert'}><div>${rows.map(r => row(r, s.boot_at, true, 'summary', targets)).join('')}</div></div>` : '';
    U.html(box, `<p class="su-sub">${esc(counts)} · 没起来或有毛病的排前面，其余按名字。</p>${cols}` +
      bands.map((b, i) => `<div class="su-band"><b>${b.label}</b> · ${b.rows.length}</div>${b.rows.slice(0, shown[i]).map(r => row(r, s.boot_at, true, 'summary', targets)).join('')}${fold(b.rows.slice(shown[i]))}`).join('') +
      (hidden ? `<div class="su-foot"><button class="more su-pill" type="button" data-toggle aria-expanded="${open}">${open ? pill('收起') : pill(`再看 ${hidden} 项`)}</button></div>` : '') + fallbacks + LEGEND);
  }
  $('important-box').addEventListener('click', e => {
    const btn = e.target.closest('[data-toggle]');
    if (!btn) return;
    importantOpen = btn.getAttribute('aria-expanded') !== 'true';
    for (const f of $('important-box').querySelectorAll('[data-more]')) { f.classList.toggle('is-open', importantOpen); f.inert = !importantOpen; f.setAttribute('aria-hidden', String(!importantOpen)); }
    btn.setAttribute('aria-expanded', String(importantOpen));
    btn.innerHTML = importantOpen ? pill('收起') : pill(`再看 ${$('important-box').querySelectorAll('[data-more] .su-row').length} 项`);
  });

  // —— 其余三组：默认各露 5 项，底下“再看 25 项（还有 M 项）”通常每次再露 25 项，末尾不到 5 项时并入前一批（本人 11-26 选 SHIP7 A；全站长列表默认露一部分、逐段打开）。
  // 设了启用、这次开机没见它启动的（“这次没确认”）不一行行列：每组在表上方只留一行“另有 N 项……点开看名单”，点开才列，名单里不再摆“这次开机”那一列（本人选 SHIP8 A）。
  // 后台每页给 25 条，按“报错、这次没确认、其余按名字”排；手里的不够露就用回包的 next 往下取。
  const GROUP_FIRST = 5, GROUP_STEP = 25, GROUP_TAIL = 4;
  const groupEls = {}, groupShown = {}, uncOpen = {}, groupFailed = {};
  const groupInfo = key => (Array.isArray(summary()?.groups) ? summary().groups : []).find(g => g.id === key) || null;
  // 这次没确认的一共几项：后台汇总给的数为准；没给就数手里的（取到底以后就是全部）
  const uncTotal = key => { const g = groupInfo(key), d = data[key]; return num(g?.enabled_unconfirmed) ? g.enabled_unconfirmed : Array.isArray(d?.items) ? d.items.filter(unconfirmed).length : 0; };
  function groupEl(key, label) {
    if (groupEls[key]) return groupEls[key];
    const el = document.createElement('div');
    el.className = 'su-group is-open'; el.dataset.group = key;
    el.innerHTML = `<div class="su-bar su-bar--static"><b>${esc(label)}</b><span class="su-bar__n"></span><span class="su-bar__state"></span></div><div class="su-list" id="group-${key}"></div>`;
    groupShown[key] ??= GROUP_FIRST;
    return groupEls[key] = el;
  }
  function paintGroups(s) {
    const box = $('groups-box');
    if (!s) {
      $('groups-title').textContent = '其余 · 按来源分组';
      if (phases.summary === 'none') U.html(box, say(missing()));
      else if (offline() && phases.summary === 'gone') U.html(box, '');
      return;
    }
    const groups = Array.isArray(s.groups) ? s.groups : null;
    if (!groups) { $('groups-title').textContent = '其余 · 按来源分组'; U.html(box, say(missing())); return; }
    const rest = groups.reduce((n, g) => n + (num(g.total) ? g.total : 0), 0);
    $('groups-title').textContent = `其余 ${rest} 项 · 按来源分组`;
    let wrap = box.querySelector(':scope > .su-groups');
    if (!wrap) { box.innerHTML = `<p class="su-sub"></p><div class="su-groups"></div>`; box._html = undefined; wrap = box.querySelector('.su-groups'); }
    box.querySelector('.su-sub').textContent = `每组先露 ${GROUP_FIRST} 项，点“再看”分批展开。`;
    for (const [key, label] of GROUPS) {
      const g = groups.find(x => x.id === key);
      if (!g) { groupEls[key]?.remove(); continue; }
      const el = groupEl(key, label);
      if (el.parentElement !== wrap) wrap.append(el);
      el.querySelector('.su-bar__n').textContent = num(g.total) ? ` · ${g.total} 项` : '';
      const state = num(g.attention) && g.attention > 0 ? `<span class="su-bad">${g.attention} 项报错</span>`
        : g.enabled_unconfirmed === 0 ? '没有报错' : '';
      U.html(el.querySelector('.su-bar__state'), state, false);
      paintList(key);
      readNear(key, el);
    }
  }
  function paintList(key) {
    const el = groupEls[key];
    if (!el) return;
    const list = el.querySelector('.su-list'), d = data[key], s = summary();
    if (!Array.isArray(d?.items)) {
      const phase = phases[key];
      U.html(list, d || phase === 'none' || offline() ? say(missing(key))
        : phase === 'wait' || phase === 'slow' ? U.waitCell(WAIT) : '');
      return;
    }
    const vis = d.items.filter(r => !unconfirmed(r)), unc = d.items.filter(unconfirmed), uncN = Math.max(uncTotal(key), unc.length);
    const total = num(d.total) ? d.total : d.items.length, visTotal = Math.max(vis.length, total - uncN);
    const shown = Math.min(groupShown[key], vis.length), left = Math.max(0, visTotal - shown), busy = loading.has(key);
    const batch = left <= GROUP_STEP + GROUP_TAIL ? left : GROUP_STEP;
    const waiting = busy && vis.length < groupShown[key], retry = groupFailed[key] && vis.length < groupShown[key];
    const fetchNext = !!d.next && vis.length < (retry ? groupShown[key] : shown + batch);
    const more = left ? `<button class="more su-pill" type="button" data-group-more="${key}" value="${retry ? 0 : batch}"${fetchNext ? ' data-needs-pc' : ''}${waiting ? ' disabled aria-busy="true"' : ''}>${waiting ? U.busyHtml()
      : pill(retry ? '重试下一批' : batch < left ? `再看 ${batch} 项（还有 ${left} 项）` : `再看剩下 ${left} 项`)}</button>` : '';
    const less = groupShown[key] > GROUP_FIRST ? `<button class="more su-pill" type="button" data-group-less="${key}">${pill('收起')}</button>` : '';
    const foot = more || less ? `<div class="su-foot">${more}${less}</div>` : '';
    const targets = pickAutomaticTargets();
    const open = !!uncOpen[key], uncWait = open && unc.length < uncN && !!d.next;
    const uncList = open ? `<div class="su-unc__list">${unc.length ? UNC_COLS + unc.map(r => row(r, s?.boot_at, false, key, targets)).join('') : ''}${uncWait && groupFailed[key] ? say(`${U.waitMissing(null, '', true)}，点上面那行重试。`) : ''}</div>` : '';
    const uncLine = uncN ? `<div class="su-foot su-unc"><button class="more" type="button" data-unc="${key}" aria-expanded="${open}"><span class="su-unc__say">另有 ${uncN} 项设了启用，这次开机是否启动还没确认</span>${uncWait && busy ? U.busyHtml() : ''}<span class="su-pill">${open ? '收起名单' : '点开看名单'}${CHEV}</span></button></div>${uncList}` : '';
    // “另有 N 项”那一行放在这组的表上方，点开的名单也在表上方
    U.html(list, uncLine + (vis.length ? cols + vis.slice(0, shown).map(r => row(r, s?.boot_at, true, key, targets)).join('') : uncN || d.next ? '' : say('这一组没有自启动。')) + foot);
    list.querySelector('[data-unc]')?.setAttribute('aria-expanded', String(open));
    U.blockNote(list, links[key]);
  }
  function repaintAutomaticGroups(key) {
    if (key === 'changes') { paintChanges(); return; }
    paintList(key);
    if (key === 'own' || key === 'other') {
      paintImportant(summary());
      const sibling = key === 'own' ? 'other' : 'own';
      if (groupEls[sibling]) paintList(sibling);
    }
  }
  // 点击从当前游标接着取；同一版本刷新先补齐要露的行，再把新一轮一起画上去。
  const audience = meta => `${meta?.viewer?.kind}:${meta?.source}:${meta?.addressKind || ''}`;
  async function fill(key) {
    const read = heads[key], refresh = staged[key] === read, changes = key === 'changes';
    let current = refresh ? read?.packet : data[key];
    if (!read || !Array.isArray(current?.items) || loading.has(key) || groupFailed[key] || offline()) return;
    const short = d => {
      if (!d.next) return false;
      if (changes) return d.items.length < changesShown;
      const unc = d.items.filter(unconfirmed).length;
      return d.items.length - unc < groupShown[key] || uncOpen[key] && unc < uncTotal(key);
    };
    const redraw = (syncAutomatic = false) => changes ? paintChanges() : (syncAutomatic ? repaintAutomaticGroups(key) : paintList(key));
    while (short(current)) {
      loading.add(key); redraw(false);
      const { next } = current;
      const s = await window.Live.get(recordResource(key, next), { section: sections[key], cursor: next }).catch(() => null);
      loading.delete(key);
      if (heads[key] !== read) { redraw(true); return fill(key); }
      if (!Array.isArray(s?.data?.items) || s.data.next === next || s.meta?.readFailed) {
        groupFailed[key] = true;
        break;
      }
      current = { ...current, ...s.data, items: [...current.items, ...s.data.items] };
      if (!refresh) data[key] = current;
    }
    if (refresh && !groupFailed[key]) { data[key] = current; delete staged[key]; }
    redraw(true);
  }
  $('groups-box').addEventListener('click', e => {
    const more = e.target.closest('[data-group-more]'), unc = e.target.closest('[data-unc]'), less = e.target.closest('[data-group-less]');
    const key = more?.dataset.groupMore || unc?.dataset.unc || less?.dataset.groupLess;
    if (!key || more?.disabled) return;
    if (less) {
      const group = groupEls[key];
      groupShown[key] = GROUP_FIRST;
      paintList(key);
      group.querySelector('[data-group-more]')?.focus({ preventScroll: true });
      if (group.getBoundingClientRect().top < 85) group.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (more) groupShown[key] += Number(more.value);
    if (unc && !groupFailed[key]) uncOpen[key] = !uncOpen[key];
    delete groupFailed[key];
    paintList(key); fill(key);
  });

  // —— 变化记录：先摆最近 10 条，每点一次多看 25 条，手里的看完了用 next 接着取；第一次比较没有变化时照实写 ——
  let changesShown = FIRST_CHANGES;
  function paintChanges() {
    const box = $('changes-box'), d = data.changes, s = summary();
    const started = s?.history_started_at, items = Array.isArray(d?.items) ? d.items : null;
    if (!items) {
      if (d || phases.changes === 'none') U.html(box, say(missing('changes')));
      else if (offline() && phases.changes === 'gone') U.html(box, '');
      return;
    }
    const start = valid(started) ? `<div class="su-change"><time>${esc(stamp(started))}</time><span class="su-tag" data-kind="start">开始记</span><span>${num(s.history_initial_count) ? `当时共 ${s.history_initial_count} 项` : '第一次查，记下当时的样子'}</span></div>` : '';
    const shown = items.slice(0, changesShown), total = num(d.total) ? d.total : items.length, left = Math.max(0, total - shown.length);
    const rows = shown.map(c => `<div class="su-change"><time>${esc(stamp(c.at))}</time><span class="su-tag" data-kind="${esc(c.kind)}">${esc(CHANGES[c.kind] || sp(c.state_text || '变了'))}</span><span>${esc(sp(c.name || '没有名字'))}${SOURCES[c.source] ? `<small>${esc(SOURCES[c.source])}</small>` : ''}</span></div>`).join('');
    const pending = items.length < changesShown, busy = pending && loading.has('changes');
    const more = left ? `<div class="su-foot"><button class="more su-pill" type="button" data-more-changes${busy ? ' disabled aria-busy="true"' : ''}>${busy ? U.busyHtml() : pill(pending && groupFailed.changes ? '重试下一页' : left > 25 ? `再看 25 条（还有 ${left} 条）` : `再看剩下 ${left} 条`)}</button></div>` : '';
    const sub = `<p class="su-sub">${valid(started) ? `从 ${esc(stamp(started))} 起记 · ` : ''}只记新加、删掉、启用、停用，时刻是发现的时候。</p>`;
    U.html(box, sub + (items.length ? `<div class="su-changes">${rows}${left ? '' : start}</div>${more}`
      : `<div class="su-changes">${start}</div>${say(valid(started) ? '开始记以后还没发现变化。' : d.total === 0 && !d.next && d.q !== 'unknown' ? '没有变化记录。' : missing('changes'))}`));
  }
  $('changes-box').addEventListener('click', e => {
    if (!e.target.closest('[data-more-changes]')) return;
    if (!groupFailed.changes || data.changes.items.length >= changesShown) changesShown += 25;
    delete groupFailed.changes;
    paintChanges(); fill('changes');
  });

  // —— 整页 ——
  const hero = $('hero'), cards = [...document.querySelectorAll('.su-card')];
  const bar = U.topbar({ ask: () => '帮我看看电脑的开机自启动：哪些这次没起来、哪些这次没确认、最近有什么变化。' });
  L.add(hero); cards.forEach(c => L.add(c, { defer: true }));
  let lit = false;
  function paint() {
    const s = summary();
    paintHero(s); paintImportant(s); paintGroups(s); paintChanges();
    if (s) [reads.hero, reads.important, reads.groups].forEach(r => r.done());
    if (Array.isArray(data.changes?.items)) reads.changes?.done();
    for (const [el, key] of [[hero.querySelector('.card__body'), 'summary'], [$('important-body'), 'summary'], [$('groups-body'), 'summary'], [$('changes-body'), 'changes']]) U.blockNote(el, links[key]);
    if (!lit && Object.keys(data).length) { lit = true; L.lightUp([hero, ...cards]); }
  }
  paint();
  function readNear(key, el) {
    if (queued.has(key)) return;
    queued.add(key);
    U.near(el, () => {
      if (key === 'changes') reads.changes = U.reading($('changes-body'), { ghost: U.ghost.rows(2) });
      watch(key);
    }, false, 1000);
  }
  const watch = key => window.Live.watch(recordResource(key), { section: sections[key] }, {
    phase(s) {
      phases[key] = s.phase;
      links[key] = s;
      if (s.data) return;
      for (const r of readsOf(key)) { if (s.phase === 'none') r.done(false); else r.set(s); }
      if (['none', 'gone'].includes(s.phase)) paint();
      else if (groupEls[key]) paintList(key);
    },
    data(d, meta) {
      if (meta?.viewer?.kind) viewer = meta.viewer.kind;
      links[key] = { ...links[key], nextAt: meta?.nextAt, readFailed: meta?.readFailed };
      const packet = d && typeof d === 'object' ? d : undefined;
      if (key !== 'summary') {
        const sameAudience = audience(heads[key]?.meta) === audience(meta);
        heads[key] = { packet, meta };
        if (sameAudience && Array.isArray(data[key]?.items) && Array.isArray(packet?.items) && !offline()) staged[key] = heads[key];
        else { delete staged[key]; data[key] = packet; }
        delete groupFailed[key];
      } else data[key] = packet;
      paint();
      if (key === 'summary') { for (const [k] of GROUPS) if (groupEls[k]) fill(k); }
      else fill(key);
    },
    link(s) {
      links[key] = s;
      if (key === 'summary') {
        bar?.set(s); L.offline(s.offline);
        U.list($('notices'), s.offline ? [{ key: 'offline', cls: 'notice glass', html: `<span class="lamp" aria-hidden="true"></span><span>${esc(sp(s.text))}</span>` }] : []);
        paint();
      } else if (s.offline) paint();
      else if (key === 'changes') { paintChanges(); fill(key); U.blockNote($('changes-body'), s); }
      else { repaintAutomaticGroups(key); fill(key); }
    },
  });
  watch('summary');
  readNear('changes', $('changes'));
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
