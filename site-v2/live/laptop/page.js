(() => {
  'use strict';
  const U = window.LiveUI, $ = id => document.getElementById(id);
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  const page = $('laptop');
  page.querySelector('[data-metric="remote"] dt').style.whiteSpace = 'nowrap';
  let audience = 'public', headline = U.waitWord, readState;
  const bar = U.topbar({ ask: () => `请看实况笔记本页：${headline}。请说明目前的情况。` });
  const unavailable = reason => readState?.offline ? U.offlineCardText() : readState?.laptopOffline ? '没有留存读数' : U.waitMissing(readState?.nextAt, reason, readState?.readFailed);
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const field = (value, name) => U.fieldHtml(value ?? unavailable(), { name, kind: audience });
  const measure = (value, name, format) => field(finite(value) ? format(value) : typeof value === 'object' ? value : null, name);
  const amount = (value, unit, digits = 1) => `${Number(value.toFixed(digits))} ${unit}`;
  const gb = (bytes, digits = 1) => amount(bytes / 2 ** 30, 'GB', digits);  // 按 1024 进位
  const processMemory = bytes => bytes > 0 && bytes < .01 * 2 ** 30 ? '小于 0.01 GB' : gb(bytes, 2);
  const pct = value => `${Number(value.toFixed(2))}%`;
  const cpuName = value => typeof value === 'string' ? value.replace(/\s+(?:w\/|with|@)\s+.*$/i, '').trim() : value;
  const osName = value => typeof value === 'string' ? value.replace(/^Microsoft\s+/, '').replace(/\s+\d+\.\d+(?:\.\d+)+$/, '') : value;
  const elapsed = mins => {
    const days = Math.floor(mins / 1440), rest = mins % 1440;
    return days ? `${days} 天${rest ? ' ' + U.minutes(rest) : ''}` : U.minutes(rest);
  };
  const at = value => Number.isFinite(Date.parse(value)) ? value : null;
  const time = value => U.cutoffStamp(value);
  const status = (value, good) => `<span${good ? ' class="laptop-good"' : ''}>${U.esc(value)}</span>`;
  const truth = (value, yes, no, name, green = false) => typeof value === 'boolean'
    ? status(value ? yes : no, green && value) : field(value, name);
  const read = (name, value, detail = '') => U.html(page.querySelector(`[data-metric="${name}"] dd`),
    `<strong>${keep(value)}</strong>${detail ? `<small>${keep(detail)}</small>` : ''}`);
  const remoteToggle = $('laptop-remote-toggle'), remotePanel = $('laptop-remote');
  const remoteWords = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  // 窄格里只在词与词之间换行（M1226、M1525）：时刻、数和单位、带连字符的英文词连在一起；四个字以内的一串汉字整串连着，更长的按词连着。
  const keepUnit = /(\d{1,2}:\d{2}|\d+(?:[.,]\d+)*\s?(?:[GMKT]?B(?:\/s)?|%|小时|分钟|秒|天|个)(?![A-Za-z])|[A-Za-z]+(?:-[A-Za-z]+)+)/;
  const keepSpan = text => `<span class="laptop-keep">${text}</span>`;
  const keepRun = run => {
    if (run.length <= 4 || !remoteWords) return keepSpan(run);
    const parts = [];
    for (const { segment } of remoteWords.segment(run)) {
      if (segment.length === 1 && parts.length && parts[parts.length - 1].length < 4) parts[parts.length - 1] += segment; else parts.push(segment);
    }
    return parts.map(part => part.length > 1 ? keepSpan(part) : part).join('');
  };
  const keepText = text => text.split(keepUnit).map((part, i) => i % 2 ? keepSpan(part) : part.replace(/[\u3400-\u9fff]+/g, keepRun)).join('');
  const keep = html => String(html ?? '').replace(/<[^>]*>|[^<]+/g, token => token.startsWith('<') ? token : keepText(token));
  // 页头三行（M1226）：数和单位之间、分隔点前面换成不折行的空格，宽窗样子不变；窄窗只在词之间折（样式里的 keep-all）
  const tie = html => String(html ?? '').replace(/<[^>]*>|[^<]+/g, token => token.startsWith('<') ? token : token.replace(/(\d)\s+(?=(?:[GMKT]?B|小时|分钟|秒|天|%)(?![A-Za-z]))/g, '$1\u00a0').replaceAll(' · ', '\u00a0· '));
  const wrapBackupDetail = (note, clientName) => note.split(/(?<=[、，；])/).map(clause => {
    const name = clientName && clause.startsWith(clientName) ? clientName : '';
    const rest = clause.slice(name.length);
    const words = remoteWords ? remoteWords.segment(rest) : [{ segment: rest }];
    const content = Array.from(words, ({ segment, isWordLike }, index) =>
      (index && isWordLike ? '<wbr>' : '') + U.esc(segment)).join('');
    return `<span class="laptop-remote-clause">${name ? keepSpan(U.esc(name)) : ''}${content}</span>`;
  }).join('<wbr>');
  function toggleRemote(open) {
    remotePanel.hidden = !open;
    remoteToggle.setAttribute('aria-expanded', String(open));
    remoteToggle.firstChild.nodeValue = open ? '收起' : '查看各入口';
  }
  remoteToggle.addEventListener('click', () => toggleRemote(remotePanel.hidden));
  const probeReason = row => row?.connectivity?.reason_code;
  function backupRemote(results) {
    const read = window.Live.automaticResult;
    const tools = [['27', 'SSH'], ['28', 'ToDesk'], ['41', 'GameViewer'], ['29', 'Clash Verge'], ['31', '备用出海客户端']]
      .map(([id, name]) => ({ id, name, row: results?.[id], reading: read(results?.[id]) }));
    if (!tools.some(item => item.reading)) return null;
    const linked = tools.filter(({ reading }) => reading && ['ok', 'error', 'recovered'].includes(reading.state));
    const stamp = ({ row }) => Date.parse(row.recovered_at || row.at) || 0;
    const ranked = [...linked].sort((a, b) => stamp(b) - stamp(a));
    const latest = ranked.find(item => item.reading.state === 'error') || ranked[0];
    const skipped = tools.filter(({ row }) => probeReason(row) === 'probe_not_scheduled');
    const noInventory = tools.some(({ row }) => probeReason(row) === 'inventory_unavailable');
    const current = linked.length && linked.length + skipped.length === tools.length ? latest.reading : { state: 'missing',
      text: noInventory ? '没取到服务清单' : skipped.length === tools.length ? '未安排连通测试' : '没回应' };
    const detail = tools.map(({ id, name, row, reading }) => {
      if (id === '31' && row?.detail) return row.detail;
      if (reading?.state === 'ok' || reading?.state === 'recovered') {
        const at = window.Live.automaticTime(row.recovered_at) || reading.at;
        return `${name} ${at ? `上次 ${at} ` : ''}连上了`;
      }
      if (reading?.state === 'error') return `${name} ${reading.at ? `${reading.at} 起` : ''}连不上`;
      return row?.detail || `${name} 没查到`;
    }).join('、');
    return { ...current, detail: detail + (skipped.length ? '。服务状态只说明程序开没开，未测试能否连上'
      : linked.length || noInventory ? '' : '；能不能连上都没回应') };
  }
  function remoteResults(results) {
    const channel = results?.['10'], read = window.Live.automaticResult;
    const pausedAt = channel?.detail === '暂停中' && window.Live.automaticTime(channel.at);
    const external = channel?.detail === '暂停中' ? { state: 'missing', text: pausedAt ? `暂停中 · ${pausedAt} 起` : '暂停中' } : read(channel, { failure: '不通' });
    const clip = results?.['25'], clipboard = read(clip, { failure: '断开' });
    const reported = clip?.at_kind === 'report';
    if (reported && clipboard) clipboard.text = clipboard.at ? `上次 ${window.Live.stamp(clip.at)} · 没连上` : '没连上';
    const html = [['笔记本外网通道', external], ['两机剪贴板同步', clipboard], ['备用远程和代理', backupRemote(results)]].map(([name, r]) => {
      if (!r) return '';
      const isClipboard = name === '两机剪贴板同步';
      const reportedClip = isClipboard && reported;
      const note = isClipboard && r.state === 'missing' ? clip.detail || r.detail : r.detail;
      const detail = name === '备用远程和代理' ? wrapBackupDetail(note, results?.['31']?.detail?.split(/\s/, 1)[0])
        : U.esc(note).replace(/\d{2}-\d{2} \d{2}:\d{2}|(?:开机|登录时)?(?:自动)?启动|(?:备用出海)?客户端|能不能|不能|没回应/g, word => `<span class="laptop-keep">${word}</span>`);
      const text = `<i data-state="${r.state}"></i>${U.esc(r.text)}`;
      const status = (reportedClip || ['ok', 'missing', 'waiting'].includes(r.state))
        ? `<span class="laptop-keep"${reportedClip && clipboard.at ? ' data-clipboard-report' : ''}>${text}</span>` : text;
      return `<tr><th scope="row">${name}</th><td>${status}</td><td>${detail}</td></tr>`;
    }).join('');
    remoteToggle.hidden = !html;
    if (!html) toggleRemote(false);
    U.html($('laptop-remote-rows'), html, false);
  }
  function keyboardLight(row) {
    const r = window.Live.automaticResult?.(row);
    if (!r) return null;
    const last = window.Live.automaticTime?.(row.last_ok_at) || r.at;
    const text = r.state === 'missing'
      ? (row.detail || (last ? `这次开机没回报 · 上一次记录 ${last}` : r.inline))
      : r.inline;
    const cls = r.state === 'error' ? 'laptop-alert' : ['ok', 'recovered'].includes(r.state) ? 'laptop-ok' : '';
    return { state: r.state, cls, text };
  }
  const drive = value => String(value ?? '').replace(/[\\/]+$/, '').toUpperCase();
  const version = value => /^E(\d+)$/i.exec(typeof value === 'string' ? value : '')?.[1];
  const hidden = value => value?.hidden || value?.visibility === 'owner' || value?.public === 'owner';
  const programs = new Map([
    ['pwsh', ['PowerShell 7', 'terminal']], ['powershell', ['Windows PowerShell', 'terminal']],
    ['wmiprvse', ['Windows 管理服务（WMI）', 'cpu']], ['memory compression', ['Windows 内存压缩', 'memory']],
    ['todesk', ['ToDesk', 'remote']], ['tailscale', ['Tailscale', 'network']], ['tailscaled', ['Tailscale', 'network']],
    ['chrome', ['Chrome', 'browser']], ['msedge', ['Microsoft Edge', 'browser']], ['firefox', ['Firefox', 'browser']],
    ['msedgewebview2', ['Edge 网页组件', 'browser']], ['audiodg', ['Windows 音频服务', 'apps']],
    ['codex', ['Codex', 'terminal']], ['claude', ['Claude', 'apps']], ['msmpeng', ['Windows 安全中心', 'shield']],
    ['dwm', ['Windows 桌面窗口管理器', 'remote']], ['svchost', ['Windows 服务主机', 'cpu']],
    ['explorer', ['Windows 文件资源管理器', 'apps']], ['system', ['Windows 系统', 'cpu']],
    ['csrss', ['Windows 客户端/服务器运行时', 'cpu']], ['tailscale-ipn', ['Tailscale 托盘程序', 'network']],
  ]);

  // 正在跑的程序先露 5 个（/computer 回包里笔记本那 5 个）。后台给了同一次采样的整份进程榜（computer/processes?group=laptop，L1）时，
  // 表下“再看 10 个”每点一次多摆 10 个；下一批提前取，新采样补到已展开的条数再一起换。
  // 后台没有这个读口（现役）或第一批就取不到时，照旧只列 5 个，不出按钮。
  const PROC_FIRST = 5, PROC_STEP = 10;
  const proc = { at: null, rows: null, prev: null, prevAt: null, next: null, total: null, shown: PROC_FIRST, busy: false, failed: null, gen: 0, x: null };
  const procSort = $('laptop-apps-title').querySelector('small'), procTitle = procSort.previousSibling;
  const procButton = document.createElement('button');
  procButton.type = 'button'; procButton.className = 'more'; procButton.hidden = true; procButton.style.marginTop = '10px';
  $('laptop-apps').closest('table').after(procButton);
  function procSample(x, sampled, oldAt, now) {
    proc.x = x; proc.oldAt = oldAt; proc.now = now;
    const at = sampled ? x?.cpu_sample_at : null, scope = `${audience}:${readState.meta?.source}`;
    if (at === proc.at && scope === proc.scope) return;
    // 展开的旧榜在新榜补齐前仍可见，保留它自己的采样时刻。
    if (!proc.prev) proc.prevAt = proc.at;
    proc.prev = scope === proc.scope ? proc.prev || proc.rows : null; proc.scope = scope;
    proc.gen += 1; proc.at = at; proc.rows = null; proc.next = null; proc.total = null; proc.failed = null;
    if (at) procFill();
  }
  async function procFill() {
    while (proc.at && !proc.busy && !proc.failed && (proc.rows == null || proc.rows.length < proc.shown + PROC_STEP && proc.next)) {
      const gen = proc.gen, first = proc.rows == null;
      proc.busy = true;
      let s = null;
      try {
        s = await window.Live.get('computer/processes', first ? { group: 'laptop', limit: String(Math.min(200, proc.shown + PROC_STEP)) }
          : { group: 'laptop', limit: String(PROC_STEP), cursor: proc.next });
      } catch { s = null; }
      proc.busy = false;
      if (gen !== proc.gen) continue;
      const d = s?.data;
      if (!Array.isArray(d?.items) || s.meta?.readFailed || Date.parse(d.source_at) !== Date.parse(proc.at) || s.meta?.viewer?.kind !== audience) { proc.failed = first ? 'first' : 'page'; break; }
      proc.rows = first ? d.items : [...proc.rows, ...d.items];
      proc.next = d.items.length && d.next !== proc.next ? d.next : null;
      proc.total = Number.isFinite(d.total) ? d.total : proc.rows.length;
      if (!proc.next || proc.rows.length >= proc.shown) proc.prev = null;
    }
    drawProc();
  }
  function drawProc() {
    const rows = proc.prev || proc.rows, open = proc.shown > PROC_FIRST && rows;
    const stamp = open && proc.prev && proc.x ? time(proc.prevAt) : proc.oldAt;
    const title = stamp ? '当时在跑的程序 ' : '正在跑的程序 ';
    if (procTitle.nodeValue !== title) procTitle.nodeValue = title;
    U.html(procSort, stamp ? `（${keepSpan(stamp)} · 按 CPU 占用）` : '（按 CPU 占用）');
    if (open && proc.x) U.html($('laptop-apps'), processes(rows, !!(proc.prev ? proc.prevAt : proc.at), proc.shown));
    const total = proc.rows ? proc.total : null, left = total == null ? 0 : total - proc.shown;
    const waiting = proc.rows && proc.rows.length < Math.min(total, proc.shown);
    procButton.hidden = !(proc.failed === 'page' || left > 0 || waiting);
    procButton.disabled = !!waiting && !proc.failed;
    if (waiting && !proc.failed) procButton.setAttribute('aria-busy', 'true'); else procButton.removeAttribute('aria-busy');
    U.html(procButton, proc.failed === 'page' ? '再取下一批 <span class="more__chev">›</span>' : waiting ? U.busyHtml()
      : left > PROC_STEP ? `再看 ${PROC_STEP} 个（还有 ${left} 个） <span class="more__chev">›</span>` : `再看剩下 ${left} 个 <span class="more__chev">›</span>`);
  }
  procButton.addEventListener('click', () => {
    if (procButton.disabled) return;
    if (proc.failed === 'page') proc.failed = null; else proc.shown += PROC_STEP;
    drawProc(); procFill();
  });

  function processes(rows, sampled, count = PROC_FIRST) {
    if (!Array.isArray(rows)) return `<tr><td colspan="3">${field(rows, '进程占用')}</td></tr>`;
    if (!rows.length) return '<tr><td colspan="3">这次没有正在跑的程序</td></tr>';
    return [...rows].sort((a, b) => (b.cpu_pct ?? -1) - (a.cpu_pct ?? -1)).slice(0, count).map(row => {
      const name = row.process_name;
      if (audience === 'public' && (hidden(row) || hidden(name))) {
        return `<tr><td colspan="3">${field({ visibility: 'owner', hidden_what: '进程名称与占用' }, '进程')}</td></tr>`;
      }
      const [label, icon] = programs.get(typeof name === 'string' ? name.toLowerCase().replace(/\.exe$/, '') : '') || [name, 'apps'];
      const original = label !== name ? ` title="${U.esc(name)}"` : '';
      const brand = window.LiveBrands?.img(label, { cls: 'laptop-brand-icon', size: 22 })
        || window.LiveBrands?.img(name, { cls: 'laptop-brand-icon', size: 22 });
      const iconHtml = brand || `<svg class="laptop-icon" aria-hidden="true"><use href="#li-${icon}"/></svg>`;
      return `<tr><td><span class="laptop-program"${original}>${iconHtml}<span>${keep(field(label, '程序名'))}</span></span></td><td>${keep(measure(sampled ? row.cpu_pct : null, 'CPU', pct))}</td><td>${keep(measure(row.memory_bytes, '内存', processMemory))}</td></tr>`;
    }).join('');
  }

  function render(x, state = {}) {
    const refClock = state.meta?.visitorAt ?? window.Live?.clock?.() ?? state.now;
    const now = U.laptopClock(refClock);
    x = U.laptopConnection(x, now);
    readState = { ...state, laptopOffline: x?.state === 'offline' };
    const updating = !state.offline && (state.warming || state.conn?.stage === 'retrying');
    const pending = !x && !state.offline && !state.readFailed && (updating || !state.phase || ['idle', 'wait', 'slow'].includes(state.phase));
    const last = time(x?.at);
    // 三页用同一份笔记本连接回执；库存那组（at、read_error）只说下面读数是几点的，电量和 MCP 各看自己的时间（M253、M319）。
    const fresh = (stamp, limit, current = now) => !!at(stamp) && !(finite(limit) && (current - Date.parse(stamp)) / 1000 > limit);
    const seen = at(x?.observed_at);
    const checked = x?.state === 'online';
    const laptopOff = x?.state === 'offline', disconnected = state.offline || laptopOff;
    const unconfirmed = !checked && !pending && !laptopOff;
    const readingsOld = !!last && (!!x.read_error || !fresh(x.at, x.stale_after));
    const note = x?.read_error_reason ?? x?.missing_reason ?? (typeof x?.read_error === 'string' ? x.read_error : null);
    page.dataset.deviceState = checked ? 'online' : pending ? 'loading' : laptopOff ? 'offline' : 'unknown';
    // 缺这一轮连接回执时与电脑页共用同一状态文案和时钟基准，不说“笔记本连不上”。
    headline = checked ? '在线' : pending ? U.waitWord : laptopOff ? '笔记本连不上'
      : x ? (U.laptopUnavailableText(x, now) || '笔记本连接正在核对') : unavailable(note);
    // 笔记本确认离线时：写从几点起连不上（后台 offline_since，M918）；observed_at 这时是确认离线那次探测，
    // 不能当“最后确认在线”，改用 last_online，不然会出现“自 22:10 起连不上 · 最后确认在线 22:40”打架
    const offSince = laptopOff ? U.laptopOfflineSince(x.offline_since, now) : '';
    const confirmed = time(checked ? seen : x?.last_online);
    const confirmation = checked ? '最近确认' : '<span class="laptop-state-unit">最后确认在线</span>';
    const stamp = (offSince ? ` · 自 ${U.esc(offSince)} 起` : '') + (confirmed ? ` · ${confirmation} ${U.esc(confirmed)}` : disconnected && !last ? ' · 没有留存读数' : '');
    const readings = last && (unconfirmed || (readingsOld || updating) && last !== confirmed) ? ` · ${last} 的数` : '';
    // 怎么判在不在线（M928，数照后台回包里这台笔记本的 refresh_seconds、stale_after，不写死）：
    // 笔记本状态未确认时只写上次的结果和时刻，远程连接确认离线才写“连不上”。
    const every = finite(x?.refresh_seconds) && x.refresh_seconds > 0 ? x.refresh_seconds : null, expire = finite(x?.stale_after) && x.stale_after > 0 ? x.stale_after : null;
    const span = s => s % 60 ? `${s} 秒` : `${s / 60} 分钟`;
    const keepWords = text => text.replace(/(?:这次)?没确认连上|(?:\d{2}-\d{2} )?\d{2}:\d{2} 时的|\d+ (?:分钟|秒)|连不上|离线|超过|确认/g, '<span class="laptop-state-unit">$&</span>');
    const rule = !unconfirmed && every && expire ? ` <span tabindex="0" title="每 ${span(every)}确认一次在线，超过 ${span(expire)}没确认就保留上次结果，确认离线才写“连不上”">ⓘ</span>` : '';
    // 在线时“●”单独一格，后面整段折行后跟“在线”两个字对齐（不回到圆点底下）
    const rest = `${stamp}${U.esc(readings)}${note ? ` · ${field(note, '读取原因')}` : ''}${rule}`;
    $('laptop-state').classList.toggle('laptop-state--dot', checked);
    U.html($('laptop-state'), tie(checked ? `<span class="laptop-good" aria-hidden="true">●</span><span>${status('在线', true)}${rest}</span>`
      : `${keepWords(status(headline, false))}${rest}`));
    const missing = pending ? U.waitWord : unavailable(note);
    const display = (value, name) => value == null && pending ? missing : field(value, name);
    const capacity = (value, name, format) => finite(value) ? field(`${name} ${format(value)}`, name) : display(value, name);
    const missingMetric = name => `<span class="laptop-missing">${display(null, name)}</span>`;
    const metric = (value, name, format) => value == null
      ? missingMetric(name) : measure(value, name, format);
    const { battery, memory } = x || {};
    const disk = x?.system_drive && Array.isArray(x.disks) && x.disks.find(d => drive(d.name) === drive(x.system_drive));
    const diskFree = finite(disk?.total) && finite(disk?.used) && disk.total >= disk.used ? disk.total - disk.used : null;
    const memoryRatio = finite(memory?.used) && finite(memory?.total) && memory.total > 0 ? 100 * memory.used / memory.total : null;
    const uptime = checked || last ? (Date.parse(x?.at) - Date.parse(x?.boot_at)) / 60000 : NaN;
    const sampled = !!at(x?.cpu_sample_at);
    U.html($('laptop-hardware'), tie([display(cpuName(x?.cpu_model), 'CPU 型号'), capacity(memory?.total, '系统识别内存', gb),
      capacity(x?.disk_capacity_bytes, '硬盘', gb)].join(' · ')));
    U.html($('laptop-system'), tie(`${display(osName(x?.os), '系统版本')} · ${Number.isFinite(uptime) && uptime >= 0 ? `已开机 ${U.esc(elapsed(Math.floor(uptime)))}` : display(null, '开机时长')}`));
    const batteryAt = time(battery?.at), batteryOld = !checked || battery?.q === 'stale' || battery?.stale === true || !fresh(battery?.at, battery?.stale_after);
    read('battery', metric(battery?.percent, '电量', pct), pending ? '' : [truth(battery?.charging, '已接电源', '未接电源', '供电状态'),
      batteryAt && U.esc(`${batteryAt}${batteryOld ? ' 的数' : ''}`)].filter(Boolean).join(' · '));
    // 在线探测和库存可以先更新，CPU 和进程榜仍是前一次采样。
    const cpuOldAt = sampled && (!checked || state.offline || state.meta?.source === 'fallback' ||
      readingsOld || x.q === 'stale' || x.stale === true || !fresh(x.cpu_sample_at, x.stale_after))
      ? time(x.cpu_sample_at) : '';
    read('cpu', metric(sampled ? x.cpu_pct : null, 'CPU 占用', pct), cpuOldAt && finite(x.cpu_pct) ? `${cpuOldAt} 的数` : '');
    read('memory', metric(memoryRatio, '内存占用', pct), memory ? `已用 ${metric(memory.used, '内存用量', gb)} / ${metric(memory.total, '总内存', gb)}` : '');
    read('disk', metric(diskFree, '系统盘余量', gb), x?.system_drive ? `系统盘 ${field(x.system_drive, '系统盘')}` : '');
    // 联网方式和 Tailscale 都是笔记本自报的，主机探测的 observed_at 不能给它们续时。
    const networkAt = last && Date.parse(x.at) <= now ? last : '';
    const networkOld = !checked || state.offline || state.meta?.source === 'fallback' ||
      !networkAt || readingsOld || x.q === 'stale' || x.stale === true;
    const tailscale = networkOld && typeof x?.tailscale_online === 'boolean'
      ? networkAt ? `上次${x.tailscale_online ? '在线' : '离线'} ${U.esc(networkAt)}` : '当前未确认'
      : truth(x?.tailscale_online, '在线', '离线', '状态', true);
    read('network', x?.network_type == null ? missingMetric('联网方式')
      : (networkOld ? '上次 ' : '') + display({ wifi: 'Wi-Fi', ethernet: '有线' }[x.network_type] ?? x.network_type, '联网方式'),
      pending ? '' : `Tailscale ${tailscale}`);
    // 远程连接看 data.remote 里副机 MCP 自己那一行（state、at、authenticated_at），写法和电脑页一样
    const remote = state.data?.remote || [];
    const mcp = remote.find(row => row.role === 'primary' && row.id === 'secondary-mcp') ||
      remote.find(row => row.id === 'secondary-mcp' && !row.role);
    const mcpAt = time(mcp?.state === 'online' && mcp.authenticated_at || mcp?.at);
    const mcpOld = ['online', 'offline'].includes(mcp?.state) && (unconfirmed || state.meta?.source === 'fallback' ||
      mcp.q === 'stale' || mcp.stale === true || mcp.stale_after > 0 && !fresh(mcp.at, mcp.stale_after, now));
    // 缺读提示仍用远程连接的大字。末词比 900 宽下的格子内宽略长，给它借 4px 右留白。
    const mcpUnread = `MCP · ${U.esc(unavailable())}`;
    const results = { ...state.data?.automatic_results };
    for (const row of x?.remote || []) {
      if (row.role !== 'standby') continue;
      const key = Object.keys(results).find(id => results[id]?.id === row.id);
      if (key) results[key] = { ...results[key], ...row };
    }
    const missingEntries = ['10', '25', '27', '28', '29', '31', '41'].filter(id =>
      results[id]?.state === 'missing' && results[id].detail !== '暂停中' &&
      !['probe_not_scheduled', 'inventory_unavailable'].includes(probeReason(results[id]))).length;
    const missingNote = missingEntries ? `<span class="laptop-remote-count">另有 ${missingEntries} 个远程入口没回应</span>` : '';
    const probe = mcpAt && `${mcpAt} ${mcp.state === 'unknown' ? '探测' : mcpOld && !unconfirmed ? '最后测得' : '测得'}`;
    const online = mcp?.authenticated_at ? '通' : '入口通';
    const oldCount = mcpOld && mcp.state === 'online' && missingEntries ? `上次另有 ${missingEntries} 个远程入口没回应` : '';
    const oldResult = mcp?.state === 'offline' ? '连不上' : mcp?.authenticated_at ? '能连' : '入口通';
    read('remote', pending ? missing : !mcp ? mcpUnread : mcpOld ? `MCP 上次${oldResult}`
      : mcp.state === 'online' ? `MCP ${status(online, true)}${missingNote}`
      : mcp.state === 'offline' ? 'MCP 连不上' : 'MCP 这次没探出通不通',
      U.esc([probe, oldCount, mcpOld && !unconfirmed && '现在未确认'].filter(Boolean).join(' · ')));
    remoteResults(results);
    procSample(pending ? null : x, sampled, cpuOldAt, now);
    if (pending || !x || proc.shown <= PROC_FIRST || !(proc.prev || proc.rows)) U.html($('laptop-apps'), pending ? '<tr><td colspan="3">' + U.waitCell() + '</td></tr>' : processes(x?.processes, sampled));
    drawProc();

    const notes = [], add = (text, cls = '', attrs = '') => notes.push(`<li${cls ? ` class="${cls}"` : ''}${attrs}>${text}</li>`);
    const laptopRule = version(x?.rule_version), desktopRule = version(x?.desktop_rule_version);
    if (laptopRule && desktopRule && Number(laptopRule) < Number(desktopRule)) {
      // 写着规则版本号的这一句点了去规则页（本人 11-24 13:00），整句一个链接、带箭头
      add(`<a class="row__title" href="/rules/">规则版本 ${field(x.rule_version, '笔记本规则版本')}，台式机是 ${field(x.desktop_rule_version, '台式机规则版本')}，落后了 <span class="more__chev">›</span></a>`, 'laptop-alert');
    }
    if (x?.reboot_pending === true) add('Windows 更新等重启', 'laptop-alert');
    if (!pending && (!laptopRule || !desktopRule)) add('两台电脑的规则版本还不能比较');
    if (!pending && x?.reboot_pending == null) add('Windows 更新的重启状态待核对');
    const kb = keyboardLight(results?.['30']);
    if (kb?.state === 'error') add(`<span>笔记本键盘灯 · ${keep(U.esc(kb.text))}</span>`, kb.cls, ' data-automatic-result="30"');
    if (!notes.length) add(pending ? U.waitWord : '没有要注意的');
    if (kb && kb.state !== 'error') add(`<span>笔记本键盘灯 · ${keep(U.esc(kb.text))}</span>`, kb.cls, ' data-automatic-result="30"');
    U.html($('laptop-notes'), notes.join(''));
  }

  render(null);
  window.Live.watch('computer', null, {
    link(state) {
      audience = state.viewer?.kind || 'public';
      const laptop = state.data?.devices?.find(device => device.id === 'secondary_laptop');
      render(laptop, state);
      bar?.set(state);
    },
    phase(state) { if (!state.data && state.phase === 'slow') render(null, state); },
  });
})();
