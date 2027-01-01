// 实况共用的小件：字和数怎么写、按钮（复制一句话／直接打开）、页眉右边“几点读到”和〔问情况〕、
// 列表按条目更新（新的落下、下去的淡出、变了的淡换）、收着的往下长开、“新”字、等数提示。第一、二、三层页都用这一份。
// 取数只走 window.Live（live-client.js）；这里不请求任何东西。
//
// 等数怎么接（什么时候算在读由 live-client.js 给 state.phase）：
//   const r = LiveUI.reading(card.querySelector('.card__body'), { ghost: LiveUI.ghost.card(2), name: '这个任务' });
//   Live.watch('tasks/x', null, { phase: (state) => { if (state.data == null) r.set(state); },
//     link(state) { if (state.data == null) { 读完没数（phase 是 none）时自己写“还没读到”; return; } 画真内容(state.data); r.done(); } });
//   一串行：LiveUI.reading(那一节, { ghost: LiveUI.ghost.rows(4) })；一组曲线的一格：{ ghost: LiveUI.ghost.chart() }；
//   一个数：LiveUI.reading(dd, { ghost: LiveUI.ghost.value(), inline: true })（数的位置先空着）。节里不靠数的小标题加 data-keep，在读时照样显示。
//   同一份数喂好几块时，“这块要多读一会儿”只让第一块说：其余的加 { slow: false }。
//   电脑不在线、这块又没存下来（phase 是 gone）时，r.set 自己把这块收成一句灰色、静止的话；有存下的旧数时 phase 是 ready，照常画。
(() => {
  'use strict';
  const root = document.documentElement;
  // 等数、再读、读不到的样子在 live-wait.js（授权与状态页也用它），这里照用。
  const { againSay, againMark, waitMissing, waitMissingHtml, hasAgainMark, paintAgainMarks, busyHtml, WAIT_DELAY, WAIT_SLOW, WAIT_LONG, waitTrack, waitLamp, waitWord, againWord, smallWaitWords, isWait, isAgain, tailWait, waitCell, waitLine, lineSay, waitText, waitBusy, isBusy, paintWaits, waitLeft, waitTick, paintWaitWords } = window.LiveWait;

  // 只改已经出页的字。原始数据、链接、按钮参数和表单值仍用来源的内容。
  const deviceNames = { 主: '台式机', 副: '笔记本' };
  const programNames = new Map(Object.entries({
    chrome: 'Google Chrome', 'chrome 浏览器': 'Google Chrome', '浏览器 (chrome)': 'Google Chrome',
    pixpin: 'PixPin', 'pixpin 截图工具': 'PixPin',
    weixin: '微信', wechat: '微信', '微信电脑版': '微信',
    claude: 'Claude 桌面端', 'claude desktop': 'Claude 桌面端',
    codex: 'Codex', chatgpt: 'ChatGPT', antigravity: 'Antigravity', 'antigravity-x64': 'Antigravity（x64）', sunshine: 'Sunshine', 'clash-verge': 'Clash Verge',
    msedge: 'Microsoft Edge', msedgewebview2: 'Microsoft Edge WebView2', svchost: 'Windows 服务主机', explorer: '文件资源管理器', taskmgr: '任务管理器',
    dwm: '桌面窗口管理器', werfault: 'Windows 错误报告', windowsterminal: 'Windows 终端',
    startmenuexperiencehost: 'Windows 开始菜单', shellexperiencehost: 'Windows 桌面界面宿主',
    applicationframehost: 'Windows 应用窗口宿主', searchhost: 'Windows 搜索', textinputhost: 'Windows 文本输入',
    python: 'Python', pythonw: 'Python（无控制台）', pwsh: 'PowerShell 7（命令行）', 'powershell 7': 'PowerShell 7（命令行）', powershell: 'Windows PowerShell（命令行）',
    wallpaperui: '动态壁纸组件',
  }));
  function programName(value) {
    if (typeof value !== 'string') return value;
    const name = value.trim().replace(/^(?:\d+\s*·\s*)?(?:⚙️\s*)?/u, '').replace(/\.exe$/i, '');
    return programNames.get(name.trim().toLowerCase()) ?? name;
  }
  const deviceWords = /(?<!坐在|坐)([主副])驾驶(?!座|位|席|员|乘客|车门|车窗|安全带)(?:\s*(?:台式电脑|台式机|笔记本电脑|笔记本|电脑))?|([主副])驾\s*(?:台式电脑|台式机|笔记本电脑|笔记本|电脑)|(?<![\p{L}\p{N}])([主副])驾(?=\s*(?:$|[：:、·/／|｜）】」]|CPU\b|GPU\b|MCP\b))/gu;
  const deviceLabel = text => text.replace(deviceWords, (_, long, short, label) => deviceNames[long || short || label]);
  const labelAttrs = ['title', 'alt', 'aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'label'];
  const rawText = 'script,style,template,textarea,[contenteditable]';
  function showDeviceAttr(el, attr) {
    const before = el.getAttribute(attr);
    if (before == null) return;
    const label = deviceLabel(before);
    if (label !== before) el.setAttribute(attr, label);
  }
  const wordUnits = 'span.live-unit,span.l1-unit,span.ag-keep,span.item-word,span.board-word,span.board-date';
  const wordText = node => node?.nodeType === Node.TEXT_NODE ? node :
    node?.matches?.(wordUnits) && !node.matches(rawText) &&
    node.childNodes.length === 1 && node.firstChild.nodeType === Node.TEXT_NODE ? node.firstChild : null;
  const wordPart = node => wordText(node) || node?.nodeName === 'WBR';
  function showDeviceWords(first) {
    let next = first, text = '';
    const parts = [];
    for (; wordPart(next); next = next.nextSibling) {
      const node = wordText(next);
      if (!node) continue;
      if (node !== next) for (const attr of labelAttrs) showDeviceAttr(next, attr);
      parts.push({ node, start: text.length, end: text.length + node.length });
      text += node.data;
    }
    // 分词的 span 和 wbr 原样留着，替换只写回命中的文字。
    for (const match of [...text.matchAll(deviceWords)].reverse()) {
      const start = match.index;
      const end = start + match[0].length;
      const option = first.parentElement?.closest('option:not([value])');
      if (option) option.value = option.value;
      for (const part of parts) {
        if (part.end <= start || part.start >= end) continue;
        const label = part.start <= start ? deviceNames[match[1] || match[2] || match[3]] : '';
        part.node.data = part.node.data.slice(0, Math.max(0, start - part.start)) + label + part.node.data.slice(end - part.start);
      }
    }
    return next;
  }
  function showDeviceNames(node, changed = false) {
    if (changed && node.parentElement?.closest(rawText)) return;
    if (changed && wordPart(node)) {
      if (wordText(node.parentElement) === node) node = node.parentElement;
      while (wordPart(node.previousSibling)) node = node.previousSibling;
      showDeviceWords(node);
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      for (const attr of labelAttrs) showDeviceAttr(node, attr);
      if (node.matches(rawText)) return;
    }
    for (let child = node.firstChild; child;) {
      if (wordPart(child)) child = showDeviceWords(child);
      else { showDeviceNames(child); child = child.nextSibling; }
    }
  }
  showDeviceNames(root);
  new MutationObserver(changes => {
    for (const change of changes) {
      if (!root.contains(change.target)) continue;
      if (change.type === 'attributes') showDeviceAttr(change.target, change.attributeName);
      else if (change.type === 'characterData') showDeviceNames(change.target, true);
      else for (const node of change.addedNodes) if (root.contains(node)) showDeviceNames(node, true);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: labelAttrs });

  const liveNavigation = window.navigation;
  // history.replaceState 会清掉这条记录上的导航状态；每次存完位置再记一遍本页是哪一版，返回链接才认得出上一页。
  function markLiveView() {
    const entry = liveNavigation?.currentEntry;
    if (entry) try { liveNavigation.updateCurrentEntry({ state: { ...entry.getState(), livePublicView: window.LiveView?.isPublic(), liveAudience: window.Live?.navigationAudience?.() } }); } catch { /* 记不上就照普通换页。 */ }
  }
  markLiveView();
  const plainClick = e => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  // ?self=1 / ?self=0 只是本人设备记一下“别算进访客”，不改页面内容；比对上一页是不是同一目的地时不算它（M633）。
  const pageSearch = href => { const u = new URL(href); u.searchParams.delete('self'); return u.search; };
  // 正文的返回链接只在上一条历史确实是同一目的地时恢复原页位置。
  function restoreBack(e, link = e.currentTarget) {
    if (e.defaultPrevented || !plainClick(e) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const index = liveNavigation?.currentEntry?.index;
    const entry = index > 0 ? liveNavigation.entries()[index - 1] : null;
    if (!entry?.url || entry.getState()?.livePublicView !== window.LiveView?.isPublic()) return;
    const previous = new URL(entry.url);
    // 回实况首页的链接带“#卡片”：上一条去掉 # 后面那段就是实况首页时直接后退，回到离开时的位置（M229、M598，各页一样）。
    const liveHome = link.pathname === '/live/';
    const ledger = /^\/live\/issue\/(?:index\.html)?$/.test(location.pathname) && link.pathname === '/live/ledger/' &&
      /^\/live\/ledger\/(?:index\.html)?$/.test(previous.pathname) && !pageSearch(link.href) && !link.hash;
    if (ledger && entry.getState()?.liveAudience !== window.Live?.navigationAudience?.()) return;
    if (previous.origin !== link.origin || !ledger && (previous.pathname !== link.pathname ||
        pageSearch(previous.href) !== pageSearch(link.href) || link.hash && !liveHome && previous.hash !== link.hash)) return;
    e.preventDefault();
    history.back();
  }
  // 没自己接上面这个的页（自动任务）点“返回总览”也一样回到点进来的那张卡；自己接了的页先处理，这里见已拦下就不动（M598）。
  document.addEventListener('click', e => {
    const link = e.target instanceof Element && e.target.closest('a[data-back][href]');
    if (link && link.pathname === '/live/') restoreBack(e, link);
  });

  // 页眉链接照地址回实况总览；已经在总览时回到页首。
  function liveHeaderBack() {
    if (!/^\/live(?:\/|$)/.test(location.pathname) || /^\/live\/usage(?:\/(?:index\.html)?)?$/.test(location.pathname)) return;
    const link = [...document.querySelectorAll('#topbar a[href]')]
      .find(a => new URL(a.href, location.href).pathname === '/live/');
    if (!link) return;
    link.style.touchAction = 'manipulation';
    link.addEventListener('click', e => {
      if (!plainClick(e) || link.pathname !== location.pathname || link.search !== location.search) return;
      e.preventDefault();
      if (location.hash) history.replaceState(history.state, '', link.href);
      window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    });
  }
  const offline = () => window.Live?.offline?.() || !!root.classList?.contains('live-offline');
  const offlineCardText = (otherwise = '这块没存下来，连上后补上。') => window.Live?.offlineCardText?.(otherwise) ?? otherwise;
  const speed = () => parseFloat(getComputedStyle(root).getPropertyValue('--mo-speed')) || 1;
  const cssVar = (name, fallback) => getComputedStyle(root).getPropertyValue(name).trim() || fallback;

  // —— 字 ——
  const esc = (s) => String(s && typeof s === 'object' ? fieldText(s) : typeof s === 'number' && !Number.isFinite(s) ? '' : s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const displayCutoff = text => text.replace(/数据截止(?=\s+\d)/g, '数据截至');
  const dottedParts = parts => {
    const visible = parts.filter(Boolean), dot = '<span class="live-parts__dot" aria-hidden="true">· </span>';
    return visible.length < 2 ? visible[0] || '' : '<span class="live-parts">' +
      visible.map((part, i) => '<span>' + (i ? dot : '') + part + '</span>').join(' ') + '</span>';
  };
  // 只包展示文字；各宽度都把读数、完整时长、日期和时刻连在一起。
  const nowrapWords = s => displayCutoff(esc(s)).replace(/AI[ \t]+在修[ \t]+\d+[ \t]+件|（(?:(?:记录到|截至|上次)\s*)?(?:(?:\d{4}-)?\d{1,2}-\d{2}\s+)?\d{1,2}:\d{2}(?::\d{2})?）|(?:还剩|共)\s*\d+(?:\.\d+)?\s*[GMKT]B|\d+[ \t]*(?:天|小时|分钟|秒|分)(?:[ \t]*\d+[ \t]*(?:天|小时|分钟|秒|分))+(?:前|后)?|\d{4}-\d{2}-\d{2}|\d{1,2}-\d{2}|\d{1,2}:\d{2}(?::\d{2})?|\d+×\d+|\d+(?:[.,]\d+)*[ \t]*(?:[GMKT]?B(?:\/s)?|kWh|ms|FPS|[GM]?Hz|W|%|℃|°C|小时|分钟|秒|分|天|个月|年|个|件|项|次|份|台|条|帧(?:\/秒)?)(?:前|后)?/g, '<span class="live-unit">$&</span>');
  // 汉字和数字、字母之间留一个空：后端给“2个在干”，页上写“2 个在干”
  const nowrap = s => hasAgainMark(s) ? s.split(/(\u2063[^\u2063]*\u2063)/).map((part, i) => i % 2 ? esc(part) : nowrapWords(part)).join('') : nowrapWords(s);
  const nowMs = () => {
    const c = window.Live?.clock?.();
    const t = typeof c === 'number' ? c : typeof c === 'string' ? Date.parse(c) : NaN;
    return Number.isFinite(t) ? t : Date.now();
  };
  const sp = (s) => String(s && typeof s === 'object' ? fieldText(s) : typeof s === 'number' && !Number.isFinite(s) ? '' : s ?? '')
    .replace(/数据截止 (\d{2}-\d{2}) (\d{2}:\d{2})/g, (s, d, t) => d === new Date(nowMs() + 8 * 3600000).toISOString().slice(5, 10) ? `数据截止 ${t}` : s)
    .replace(/([一-鿿])([0-9A-Za-z])/g, '$1 $2')
    .replace(/([0-9A-Za-z%℃])([一-鿿])/g, '$1 $2');

  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const fullDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const time = (at, precision = at?.at_precision) => { at = typeof at === 'object' && at && !(at instanceof Date) ? at.at : at; return at && precision !== 'date' && !/^\d{4}-\d\d-\d\d$/.test(at) ? clock.format(new Date(at)) : ''; };
  const date = (at) => {
    at = typeof at === 'object' && at && !(at instanceof Date) ? at.at : at;
    if (!at) return '';
    const d = fullDay.format(new Date(at));
    return d.slice(0, 4) === fullDay.format(new Date(nowMs())).slice(0, 4) ? d.slice(5) : d;
  };
  function onBeijingDayChange(update) {
    const dayMs = 86400000, local = () => Date.now() + 8 * 3600000;
    let day = Math.floor(local() / dayMs), timer;
    function check() {
      const at = local(), next = Math.floor(at / dayMs);
      clearTimeout(timer);
      timer = typeof setTimeout === 'function' ? setTimeout(check, (next + 1) * dayMs - at) : null;
      timer?.unref?.();
      if (day !== next) { day = next; update(); }
    }
    document.addEventListener?.('visibilitychange', () => { if (!document.hidden) check(); });
    window.addEventListener?.('pageshow', check);
    check();
  }
  // 大小、流量、网速：实况一律按 1024 进位（本人 11-22 07:00），写 B、KB、MB、GB、TB，网速传 unit 'B/s'
  function trafficBytes(n, unit = 'B', lower = false) {
    const magnitude = Math.abs(n), power = magnitude >= 2 ** 40 ? 4 : magnitude >= 2 ** 30 ? 3 : magnitude >= 2 ** 20 ? 2 : magnitude >= 1024 ? 1 : 0;
    const value = n / 1024 ** power, prefix = ['', 'K', 'M', 'G', 'T'][power];
    const digits = Math.abs(value) < 10 ? 2 : 1;
    const shown = lower && power ? Math.floor(value * 10 ** digits) / 10 ** digits : Number(value.toFixed(digits));
    return `${shown} ${prefix}${unit}`;
  }
  const separateTrafficNote = '这里只算量到的 Claude 桌面版和它自带程序的流量，这笔单独记，不加进代理流量总数。';
  function separateTraffic(row) {
    if (!row || row.name !== 'Claude' || ![row.upload, row.download].every(Number.isSafeInteger) || ![row.from, row.to].every(at => Number.isFinite(Date.parse(at)))) return null;
    const bytes = n => `至少 ${trafficBytes(n, 'B', true)}`;
    const stamp = at => `${date(at)} ${time(at)}`;
    const note = `计量从 ${stamp(row.from)} 到 ${stamp(row.to)} · ${row.note || separateTrafficNote}`;
    const upload = bytes(row.upload), download = bytes(row.download), total = bytes(row.upload + row.download);
    return { name: row.name, upload, download, total, note, summary: `上传 ${upload} · 下载 ${download} · 合计 ${total} · ${note}` };
  }
  function accumulatingText(a) {
    if (!a) return '';
    const tail = a.unit === '天' ? `攒满 ${a.need} 天才有数` : `攒够 ${a.need} 笔才有数`;
    const since = Date.parse(a.since);
    if (!Number.isFinite(since)) return tail;
    const start = date(since);
    return a.unit === '天' ? `从 ${start} 开始记，${date(since + a.need * 86400000)} ${tail}`
      : `从 ${start} ${time(since)} 开始记，${tail}`;
  }
  const missingReasons = {
    not_applicable: '不适用', not_recorded: '未登记', not_collected: '尚未采集',
    not_counted: '暂未统计', read_failed: '这次没读到', warming: '加载中',
    unknown: '还没有核实结果', stale: '没有新的读数',
  };
  const readingAt = data => Object.hasOwn(data || {}, 'source_at') ? data.source_at : data?.at;
  const cutoffPattern = /^(?:数据截[止至]|最近一次记录于|上一次读到是|最后读到)\s*((?:\d{4}-)?\d\d-\d\d(?:\s+\d\d:\d\d(?::\d\d)?)?|\d\d:\d\d(?::\d\d)?)[。.]?$/;
  const cutoffKey = text => typeof text === 'string' ? cutoffPattern.exec(text.trim())?.[1] : undefined;
  const isCutoffNote = text => !!cutoffKey(text);
  const isReadingCutoff = text => /^(?:数据截[止至]|最近一次记录于|最后读到|这次没读到[，, ]+(?:最近一次记录于|上一次读到是)|本次未刷新[，, ]+沿用)\s*\d/.test(sp(text));
  const sameCutoffNote = (a, b) => {
    const one = cutoffKey(a), two = cutoffKey(b);
    return !!one && !!two && sp(`数据截止 ${one}`) === sp(`数据截止 ${two}`);
  };
  const isMissingName = text => /^(?:没有标题|没有记录|没有名称|未命名|还没读到|暂未统计|这一项)$/.test(text.trim());
  const isMissingText = text => /^这次没读到|待补读数|没有记录|还在采集|开始记|还没读到|暂未统计|未登记|读取失败|不适用|没读全|还不准|加载中|正在重试/.test(text);
  // 备用稿用北京时间完整日期，开着跨日也能辨认。日期精度不补时分。
  function archiveStamp(value, precision) {
    if (typeof value !== 'string') return '';
    if (/^\d{4}-\d\d-\d\d$/.test(value)) return cutoffStamp(value, 'date');
    if (!/(?:Z|[+-]\d\d:\d\d)$/.test(value)) return '';
    return cutoffStamp(value, precision, window.Live?.clock?.() ?? Date.now());
  }
  function collectionText(label = '', meta = {}, value, key = 'value', archive = null) {
    const text = typeof value === 'object' ? fieldText(value) : typeof value === 'number' && !Number.isFinite(value) ? '' : String(value ?? '');
    if (text.trim()) return `${(meta?.lower_bound === true || meta?.q === 'partial' && (!Array.isArray(meta.partial) || meta.partial.includes(key))) && !/^(至少\s*|不到)/.test(text) ? '至少 ' : ''}${text}`;
    if (offline() && archive) {
      const at = archiveStamp(archive.at);
      return label + (at ? `最后一次读到是 ${at}` : '这份数据里没有这一项的读数');
    }
    const missing = typeof meta?.missing === 'string' ? meta.missing : meta?.missing?.[key];
    const codes = [missing?.reason_code, missing?.reason, missing?.text, missing, meta?.missing_reason, meta?.reason_code, meta?.reason, meta?.state, meta?.q];
    const code = meta?.applicable === false ? 'not_applicable' : codes.find(code => typeof code === 'string' && Object.hasOwn(missingReasons, code));
    const failed = code === 'read_failed' || !!meta?.read_error && (!code || code === 'unknown' || code === 'stale');
    const gap = [missing, missing?.gap, missing?.reason, meta?.gap, meta?.missing_reason, meta?.reason]
      .map(v => fieldText(v).trim()).find(v => v && !/^[\w.-]+$/.test(v));
    if (meta?.accumulating && !gap && !failed && (!code || code === 'unknown')) return accumulatingText(meta.accumulating);
    const reason = code === 'not_applicable' ? missingReasons[code] : gap || (failed ? missingReasons.read_failed :
      missingReasons[code] || (isStale(meta) ? missingReasons.stale : ''));
    if (reason) {
      const last = code !== 'not_applicable' && (missing?.last_success_at ?? (missing && Object.hasOwn(missing, 'source_at') ? missing.source_at
        : meta?.last_success_at ?? ((failed || code === 'stale' || isStale(meta)) && meta?.source_at)));
      const stamp = last && cutoffStamp(last);
      const prefix = !label || reason.startsWith(label) ? '' : gap && gap === reason ? label + '：' : label;
      return `${prefix}${stamp ? `上次记录于 ${stamp}，` : ''}${reason}`;
    }
    const since = meta?.since || meta?.from || meta?.coverage?.from, at = Date.parse(since && !/(?:Z|[+-]\d\d:\d\d)$/.test(since) ? `${since}${since.length === 10 ? 'T00:00:00' : ''}+08:00` : since);
    if (Number.isFinite(at)) {
      const start = new Date(at + 8 * 3600000).toISOString().slice(0, 10), year = new Date(nowMs() + 8 * 3600000).getUTCFullYear();
      return `从 ${start.startsWith(String(year)) ? start.slice(5) : start} 开始记`;
    }
    return `${label}${meta?.q || meta?.state || missing ? '这次没读到' : '加载中'}`;
  }
  const isStale = data => data?.stale === true || data?.q === 'stale' || data?.state === 'stale';
  function cutoffStamp(at, precision, now = window.Live?.clock?.() ?? Date.now(), full = offline()) {
    const parsed = typeof at === 'number' ? at : Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(at) ? at : `${at}${at?.length === 10 ? 'T00:00:00' : ''}+08:00`);
    if (!Number.isFinite(parsed)) return '';
    const beijing = n => new Date((typeof n === 'number' ? n : Date.parse(n)) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' '), stamp = beijing(parsed);
    const ref = beijing(now), crossYear = stamp.slice(0, 4) !== ref.slice(0, 4);
    if (full || crossYear) return precision === 'date' || at?.length === 10 ? stamp.slice(0, 10) : stamp;
    return precision === 'date' || at?.length === 10 ? stamp.slice(5, 10) : stamp.slice(0, 10) === ref.slice(0, 10) ? stamp.slice(11) : stamp.slice(5);
  }
  function staleText(data, at = data?.at, now = Date.now()) {
    if (Object.hasOwn(data || {}, 'source_at')) at = data.source_at;
    if ((!offline() && !isStale(data)) || !at || ['summary', 'reason', 'about', 'text', 'note', 'gap', 'why']
      .some(k => isReadingCutoff(data?.[k]) || /数据截止|最后读到/.test(data?.[k]?.text ?? data?.[k] ?? ''))) return '';
    const stamp = cutoffStamp(at, data?.at_precision, now);
    return stamp ? `数据截止 ${stamp}` : '';
  }
  function withoutSnapshotCutoff(data, snapshotAt) {
    if (!data || !snapshotAt) return data;
    const snapshot = Date.parse(snapshotAt), source = Date.parse(data.source_at);
    const separateBlock = Object.values(data.blocks || {}).some(block => {
      const measured = Date.parse(readingAt(block));
      return Number.isFinite(measured) && measured !== snapshot;
    });
    if (!Number.isFinite(snapshot) || source === snapshot || !Number.isFinite(source) && !separateBlock) return data;
    const notes = [false, true].map(full => `数据截止 ${cutoffStamp(snapshotAt, undefined, Date.now(), full)}`);
    const keys = ['stale_text', 'text', 'why'].filter(key => notes.some(note => sameCutoffNote(data[key], note)));
    return keys.length ? { ...data, ...Object.fromEntries(keys.map(key => [key, ''])) } : data;
  }
  const olderNote = (at, data) => staleText(data, at);
  function blockNote(el, state, format) {
    if (el?.matches?.('.grp')) el = el.querySelector('.grp__body');
    if (!el) return;
    let note = el.querySelector(':scope > .live-fallback-note');
    const text = state?.fallbackNote || state?.meta?.fallbackNote || '';
    if (!text) { note?.remove(); return; }
    if (!note) { note = document.createElement('p'); note.className = 'row__sub live-fallback-note'; el.append(note); }
    if (el.classList?.contains?.('grp__body')) note.style.margin = '0 26px 16px 64px';
    const next = !state?.offline && !state?.publicPaused && (state?.readFailed || state?.meta?.readFailed) &&
      (state.nextAt || state.meta?.nextAt);
    if (next && typeof text === 'string' && !text.includes('这次没读到')) {
      html(note, (format ? format(esc(text)) : esc(text)) + ' · ' + waitMissingHtml(next, '', true), false);
    } else if (format) html(note, format(esc(text)), false);
    else note.textContent = text;
  }

  // 多久以前：按后端给的 now 算，不按这台电脑的钟
  function ago(at, now) {
    if (!at) return '';
    if (offline()) return cutoffStamp(at);
    const end = now ? new Date(now).getTime() : Date.now();
    const elapsed = (end - Date.parse(at)) / 60000;
    const m = elapsed < 60 ? Math.round(elapsed) : Math.floor(elapsed);
    if (m < 1) return '刚刚';
    if (m < 60) return `${m} 分钟前`;
    if (m < 24 * 60) return `${Math.floor(m / 60)} 小时前`;
    if (m < 48 * 60) {
      const bjDay = n => new Date((typeof n === 'number' ? n : Date.parse(n)) + 8 * 3600000).toISOString().slice(0, 10);
      return bjDay(at) === bjDay(end - 86400000) ? `昨天 ${time(at)}` : cutoffStamp(at, undefined, end, false);
    }
    return cutoffStamp(at, 'date', end, false);
  }
  function minutes(n) {
    if (n == null) return '';
    // 调用处常传“秒数 / 60”的小数：先取整到分钟，页上不出现长小数
    const v = Math.round(Number(n));
    if (!Number.isFinite(v)) return '';
    if (v < 1 && n > 0) return '不到 1 分钟';
    if (v < 60) return `${v} 分钟`;
    const h = Math.floor(v / 60), r = v % 60;
    return r ? `${h} 小时 ${r} 分钟` : `${h} 小时`;
  }
  // 容量：底层是字节，按 2^30 换算，写 GB
  function gb(bytes) {
    if (bytes == null) return '';
    const v = bytes / 2 ** 30;
    if (v === 0) return '0 GB';
    if (v > 0 && v < .01) return '不到 0.01 GB';
    return `${Number(v.toFixed(Math.abs(v) >= 10 ? 1 : 2))} GB`;
  }
  gb.scaled = (bytes) => {
    if (!bytes) return gb(bytes);
    const power = Math.abs(bytes) >= 2 ** 30 ? 30 : Math.abs(bytes) >= 2 ** 20 ? 20 : 10;
    const value = bytes / 2 ** power;
    return `${Number(value.toFixed(Math.abs(value) >= 10 ? 1 : 2))} ${{ 30: 'GB', 20: 'MB', 10: 'KB' }[power]}`;
  };

  // 初读把有事的放前面；刷新保留旧条目的相对顺序，阅读中的行不换位。
  const orders = new Map();
  function order(items, attention, scope, key = x => x.id) {
    const previous = orders.get(scope), by = new Map(items.map(x => [key(x), x]));
    const fresh = items.filter(x => !previous?.includes(key(x)));
    const first = fresh.filter(attention), rest = fresh.filter(x => !attention(x));
    const rows = [...first, ...(previous || []).filter(id => by.has(id)).map(id => by.get(id)), ...rest];
    orders.set(scope, rows.map(key));
    return rows;
  }
  function chatActivity(c, now) {
    const helpers = Array.isArray(c.helpers) ? c.helpers : c.helpers?.active || [];
    const at = [c.at, ...helpers.map(h => h.at)].filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    if (offline()) return `${c.state === 'waiting' ? '最后提问' : '最后活动'} ${cutoffStamp(at)}`;
    const m = ((now ? Date.parse(now) : Date.now()) - Date.parse(at)) / 60000;
    return c.state === 'running' && !helpers.some(h => h.state === 'running') && !c.helpers?.running && m >= 30 ? `已经 ${m >= 60 ? `${Math.floor(m / 60)} 小时` : `${Math.floor(m)} 分钟`}没动静` : `${ago(at, now)}${c.state === 'waiting' ? '问的' : '在动'}`;
  }

  // 复用通知的落点：展开目标所在折叠，露出后滚过去并亮一下。
  let landed = false;
  // keepOnBack：退回来时筛出的几行照样亮着（位置由退回恢复，不再滚），目前只有备份总表用（M115）。
  function land({ keepOnBack = false } = {}) {
    if (landed) return;
    if (returned && !keepOnBack) { landed = true; return; }
    const p = new URLSearchParams(location.search), id = p.get('item');
    if (!id && !p.has('attention') && !p.has('source')) return;
    const kind = p.get('attention'), cls = p.has('source') ? `source-${p.get('source')}` : kind === '1' ? 'is-attention' : `attention-${kind}`;
    const targets = [...document.querySelectorAll('[data-key]')].filter(el => id ? el.dataset.key === id : el.classList.contains(cls));
    if (!targets.length) return;
    landed = true;
    if (returned) { targets.forEach(el => el.classList.add('notice-target')); return; }
    for (const el of targets) {
      for (let box = el.closest('.fold'); box; box = box.parentElement?.closest('.fold')) box._liveOpen?.();
    }
    const start = performance.now();
    const go = () => {
      if (root.classList.contains('mo-hide') && performance.now() - start < 2000) { requestAnimationFrame(go); return; }
      targets[0].scrollIntoView({ block: 'center', behavior: 'instant' });
      targets.forEach(el => el.classList.add('notice-target'));
    };
    requestAnimationFrame(go);
  }

  function issueHandling(handling, text) {
    const { state, work_id, work_kind, owner_item_id } = handling || {};
    const kind = window.Live?.viewerKind?.() ?? viewer;
    const states = { fixing: ['AI 在修', 'blue'], queued: ['排着', 'amber'], retry: ['程序再试', 'gray'], owner: [addressed('等你办', kind), 'amber'], none: ['没人管', 'amber'] };
    const [label, tone] = Object.hasOwn(states, state) ? states[state] : [];
    let href = state === 'owner' && owner_item_id ? `/live/?item=${encodeURIComponent(owner_item_id)}#needs` : '';
    if ((state === 'fixing' || state === 'queued') && work_id) {
      const id = encodeURIComponent(work_id);
      href = work_kind === 'automation' ? `/live/automation/?work=${id}` : work_kind === 'ledger' ? `/live/issue/?id=${id}` : '';
    }
    if (href && new URLSearchParams(location.search).has('fixture')) {
      const url = new URL(href, location.origin);
      url.searchParams.set('fixture', new URLSearchParams(location.search).get('fixture'));
      href = url.pathname + url.search + url.hash;
    }
    const lamp = tone ? `<span class="lamp lamp--sm" style="display:inline-block;vertical-align:.06em" data-tone="${tone}" aria-hidden="true"></span> ` : '';
    const provided = addressed(fieldText(text, kind), kind), words = label ? nowrap(provided.trim() ? provided : label) : '';
    const html = words ? `<span class="live-unit">${lamp}${href ? `<a href="${esc(href)}">${withChevron(words, true)}</a>` : words}</span>` : '';
    return { label, lamp, words, html };
  }

  // 后端定灯，前端只画；ok/amber/off 仅接安装切换前的旧数据，不从 state、缺数或时间另判颜色。
  function sameReadingReason(data, cover) {
    const at = Date.parse(readingAt(data));
    if (!cover || !Number.isFinite(at) || at !== Date.parse(readingAt(cover))) return false;
    const why = data.why;
    const legacyRow = typeof why === 'string' && /^这次没读到[，,]/.test(why) &&
      isCutoffNote(why.replace(/^这次没读到[，,]\s*/, ''));
    return ['stale', 'read_failed'].includes(data.gray_reason) && data.gray_reason === cover.gray_reason
      && (!why || why === cover.why || isCutoffNote(why))
      || legacyRow && /^最近一次记录于/.test(cover.why || cover.stale_text || '');
  }
  function status(data, { small = false, missingNames = {}, showZeroFixing = true, showHandling = true, cutoffShown, cover } = {}) {
    const tone = { green: 'green', yellow: 'amber', red: 'red', gray: 'gray', blue: 'blue', ok: 'green', amber: 'amber', off: 'gray' }[data?.level];
    if (!tone) return { tone: 'none', lamp: '', note: '' };
    const notes = [];
    if (tone === 'blue' && showHandling) {
      const who = (window.Live?.viewerKind?.() ?? viewer) === 'owner' ? '你' : '本人';
      notes.push(`有问题，AI 已接手在修，不用${who}动手`);
    }
    const keepDate = value => !data.read_error && data.gray_reason === 'stale' && typeof value === 'string'
      ? value.replace(/^这次没读到[，,]\s*(?:最近一次记录于|上一次读到是)(?=\s*\d)/, '数据截止') : value;
    const why = keepDate(data.why), at = readingAt(data), shared = sameReadingReason(data, cover);
    const measured = Date.parse(at), coveredCutoff = Number.isFinite(measured) && measured === Date.parse(readingAt(cover))
      && [cover?.why, cover?.text, cover?.stale_text].some(isReadingCutoff);
    const cutoff = keepDate(data.stale_text) || (tone === 'gray' && !data.read_error && staleText({ ...data, stale: true }));
    if (why && !shared && why !== data.text && !sameCutoffNote(why, cutoff) && !cutoffShown?.(why)) notes.push(fieldHtml(why, { name: '状态说明' }));
    const alert = data.alert_at;
    if (tone === 'red' && Number.isFinite(Date.parse(alert)) && !sp(why).includes('最后读到')) {
      notes.push(`告警读到 ${nowrap([date(alert) !== date(nowMs()) && date(alert), time(alert)].filter(Boolean).join(' '))}`);
    }
    if (tone === 'gray') {
      if (!why && !cutoff && !shared) notes.push(nowrap(collectionText('', { ...data, source_at: at })));
      const missing = [...new Set(data.partial || [])];
      const names = [], reasons = [];
      let count = 0;
      for (const key of missing) {
        const supplied = Object.hasOwn(missingNames, key) ? missingNames[key] : '';
        const name = (typeof supplied === 'string' ? supplied.trim() : supplied) || (/[\u3400-\u9fff]/.test(key) ? key : '');
        const reason = data.missing?.[key];
        const label = name ? fieldHtml(name, { name: '缺少读数' }) : '';
        const code = reason?.reason_code ?? reason?.reason ?? reason;
        const explanation = !privateField(reason) && !pendingField(reason) && Object.hasOwn(missingReasons, code) ? missingReasons[code]
          : reason && (typeof reason === 'object' || /[\u3400-\u9fff]/.test(reason)) ? fieldHtml(reason, { name: '缺数原因' }) : '';
        if (label && isWait(explanation)) names.push(label + (isAgain(explanation) ? '正在重新读取' : '正在读取'));
        else if (label) names.push(explanation ? `${label}（${explanation}）` : label);
        else if (explanation) reasons.push(explanation);
        else count++;
      }
      if (names.length) notes.push(`缺：${names.join('、')}`);
      notes.push(...reasons);
      if (count) notes.push(`${count} 项读数不完整`);
    }
    if (cutoff && !shared && !coveredCutoff && !cutoffShown?.(cutoff) && !isReadingCutoff(data.text) &&
        !(isReadingCutoff(why) && !isCutoffNote(why)) && !/最后读到/.test(why?.value ?? why?.text ?? why ?? '')) {
      notes.push(fieldHtml(cutoff, { name: '数据截止时刻' }));
    }
    if (data.attention_count > 0) notes.push(`${esc(data.attention_count)} 项要处理`);
    if (data.gray_count > 0) notes.push(`${esc(data.gray_count)} 项读数还不能确认`);
    if (data.ai_fixing_count != null && (showZeroFixing !== false || data.ai_fixing_count !== 0)) notes.push(nowrap(`AI 在修 ${data.ai_fixing_count} 件`));
    return {
      tone, lamp: `<span class="lamp${small ? ' lamp--sm' : ''}" data-tone="${tone}" aria-hidden="true"></span>`,
      note: [...new Set(notes)].join(' · '), attentionCount: data.attention_count, grayCount: data.gray_count, aiFixingCount: data.ai_fixing_count,
    };
  }

  // —— 第一行：灯 + 前半句大、后半句轻 ——
  function head(text, { lamp = true, href = '', tag = '', name = '' } = {}) {
    if (/^\/live\/(?:ledger|projects)\/(?:[?#]|$)/.test(href)) lamp = false;
    const raw = sp(text || collectionText());
    const parts = raw.split(/ · (?=(?:[^\u2063]*\u2063[^\u2063]*\u2063)*[^\u2063]*$)/);
    const first = parts[0], marked = !!text?.hidden_block || /^(?:[^<>]*：)?(?:可信设备可见|正在换说法|对外换了说法|换了说法)$/.test(first);
    const names = { chats: 'AI 对话', items: addressed('等你的事', window.Live?.viewerKind?.() ?? viewer), tasks: '计划任务', automation: '自动任务', ledger: 'AI 自动任务账本', projects: '项目', project: '项目', computer: '电脑', phone: '手机', backups: '备份' };
    const own = name || names[href.split('/')[2]] || (marked || isReadingCutoff(raw) ? document.title?.split(' · ')[0] : '') || '实况';
    const words = marked ? [sp(own), ...parts.slice(1)] : parts, cutoff = [...new Set(words.filter(isReadingCutoff))];
    const [firstWord, ...rest] = words.filter(s => !cutoff.includes(s));
    const lead = firstWord || own, tail = rest.join(' · ');
    const content = `<span class="${isMissingText(lead) ? 'row__sub' : 'head__lead'}">${nowrap(lead)}</span>${tail ? `<span class="head__tail">${nowrap(tail)}</span>` : ''}`;
    return `${lamp ? '<span class="lamp" aria-hidden="true"></span>' : ''}${href ? `<a class="head__link" href="${esc(href)}">${content}<span class="head__tail">›</span></a>` : content}${tag ? `<span class="tag tag--todo">${esc(tag)}</span>` : ''}${marked ? `<span class="head__marker">${fieldHtml(text && typeof text === 'object' ? text : first, { name: own, marker: true })}</span>` : ''}${cutoff.length ? `<span class="head__cutoff">${nowrap(cutoff.join(' · '))}</span>` : ''}`;
  }

  // —— 按钮：只有两种——复制一句带编号的话、能直接打开的直接打开 ——
  const actionKeys = new Map(), actionSets = new Map();
  let nextActionKey = 0;
  let viewer = 'public';
  const iconPaths = {
    screen: 'M3 4h18v13H3z M12 17v4 M8 21h8',
    person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4.5 21a7.5 7 0 0 1 15 0',
    globe: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M2 12h20 M12 2c-6 5-6 15 0 20c6-5 6-15 0-20',
    star: 'M12 2v20 M3 7l18 10 M3 17L21 7 M5 5l14 14 M5 19L19 5',
    chat: 'M21 11a9 8 0 0 1-11 8l-6 2 1-5a9 8 0 1 1 16-5z M8 10h8 M8 14h5',
    folder: 'M2 5h8l2 3h10v12H2z M2 10h20',
    terminal: 'M2 4h20v16H2z M6 9l3 3-3 3 M12 15h5',
    picture: 'M3 4h18v16H3z M3 17l5-5 4 4 4-5 5 6 M8 8h1',
  };
  const lineIcon = name => Object.hasOwn(iconPaths, name)
    ? `<svg aria-hidden="true" width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>` : '';
  const you = kind => kind === 'owner' ? '你' : '本人';
  const privateField = v => !!(v?.hidden_block || v?.hidden || v?.visibility === 'owner' || v?.public === 'owner');
  const pendingField = v => v?.visibility === 'pending' || v?.rewrite === 'pending';
  function explanationButton(type, label, subject, explanation, group = false, view = '') {
    const lock = type === 'owner' ? '<span class="live-mark__lock" aria-hidden="true"></span>' : '';
    return `<button type="button" class="trust-note live-mark live-mark--${type}${group ? ' live-mark--group' : ''}" title="${esc(label)} · 点开看说明" data-trust-context="${esc(subject)}" data-trust-explanation="${esc(explanation)}" aria-haspopup="dialog" data-trust-view${view ? `="${view}"` : ''}>${lock}<span class="live-mark__label">${esc(label)}</span></button>`;
  }
  // 新私事规则（本人 11-24 02:56）：访客版沿后台给定的隐藏范围，不画锁、不打码、不变灰。
  // 一大块的（hidden_block）原位写“这里是……，所以不予展示”；零散一处按原来的“〈哪一样〉仅本人可见”挂小签。
  const blockSentence = block => `这里是${String(block).replace(/^这里是|，?所以不予展示[。.]?$/g, '')}，所以不予展示`;
  function privacyLock(what, { name = '', block = '', tag = false } = {}) {
    if (block) return `<span class="live-mark live-mark--plain">${esc(blockSentence(block))}</span>`;
    const specific = name && /^这个项目的(?:内容|说明)$/.test(what || '') ? name : what;
    const subject = (specific || name || '这项内容').replace(/[，：:]$/, '');
    const label = /仅本人可见/.test(subject) ? subject : `${subject}仅本人可见`;
    return tag ? visitorPrivateTag(label, 'public') : `<span class="live-mark live-mark--plain">${esc(label)}</span>`;
  }
  function rewriteNote(name, kind) {
    // M930：两版同一个签“对外换了说法”（访客版原来写“换了说法”），点开的说明各按各的读者写。
    return visitorRewrittenTag(name || '这句话', '', kind);
  }
  function privateDownload(name) {
    return explanationButton('owner', '演示文件下载仅本人可见', '这份演示文件', `下载权限仅给本人。本人能在电脑上打开或保存${name || '这份演示文件'}。`);
  }
  function visibilityNote(item, kind = viewer, what, plain = false) {
    const label = item?.hidden_what || what || '';
    // 后台旧的“待改”占位：换说法的流程已经停了，和私事一样处理。
    if (privateField(item) || pendingField(item)) {
      // 本人版给完整版：不画锁，不写“仅本人可见”。
      if (kind === 'owner') return '';
      if (plain) return item.hidden_block ? blockSentence(item.hidden_block) : `${label || '这项原文'}仅本人可见`;
      return privacyLock(label.replace(/[，：:]$/, ''), { name: what, block: item.hidden_block, tag: kind === 'public' });
    }
    if (item?.visibility === 'rewritten' || item?.public === 'rewrite') {
      // 访客：只是把号码、私事句换成“仅本人可见”，不是换了说法，不再挂“换了说法”。
      if (kind !== 'owner' && [item.text, item.now, item.value, item.title].some(v => /仅本人可见/.test(fieldText(v, kind)))) return '';
      if (kind !== 'owner' && privateField(item.text)) return fieldHtml(item.text, { kind, name: what || '正文' });
      return rewriteNote(label, kind);
    }
    return '';
  }
  // M684：本人版两种标签，全站同一个样子（本人 11-24 定稿：两种一眼分得开）。
  // 改写在两版同一处标，局部差别直接说清改的是什么。整条不列只在本人版标最外面。
  // 第一种“访客看不到”（紫色）：访客那边这一处看不到原内容，只有中性占位。第二种“对外换了说法”（琥珀色）：访客看到的是换过的说法。
  // 后台在本人读口的显示对象上给可选 visitor_labels：键是同一对象里的字段名，'$' 表示整块；值只有 hidden / rewritten，隐藏优先，缺键不挂。
  // 正文对象里只换了词时，标记给在字段自己身上（如 reply.visitor_labels.text），这里一并读。
  function visitorFieldKind(item, keys = ['$']) {
    const found = [], labels = item && typeof item === 'object' && item.visitor_labels && typeof item.visitor_labels === 'object' ? item.visitor_labels : null;
    for (const key of [].concat(keys)) {
      if (typeof key !== 'string') continue;
      if (labels) found.push(labels[key]);
      const [parent, child] = key.split('.');
      if (child) found.push(labels?.[parent]?.[child], item?.[parent]?.visitor_labels?.[child]);
      const own = child ? item?.[parent]?.[child] : key !== '$' ? item?.[key] : null;
      if (own && typeof own === 'object' && own.visitor_labels && typeof own.visitor_labels === 'object') found.push(own.visitor_labels.$, own.visitor_labels.text, own.visitor_labels.value);
    }
    return found.includes('hidden') ? 'hidden' : found.includes('rewritten') ? 'rewritten' : '';
  }
  // 访客版整条藏掉的（visibility: 'owner'、整场锁、visitor_labels 标了整块或标题 hidden），原位挂“访客看不到”，点开写清藏了什么、为什么（M648）；
  // 只标了换说法的挂第二种签（rewrittenWhat 是换了说法的那一样）。后台给了 visitor_hidden_why 就把原因带上。
  function visitorHiddenMark(item, what = '这一条', kind = viewer, { keys = ['$', 'title'], rewrittenWhat = `${what}的标题` } = {}) {
    const whole = item?.visibility === 'owner' || item?.public === 'owner' || item?.content_locked === true || visitorFieldKind(item, '$') === 'hidden';
    const labeled = visitorFieldKind(item, keys);
    if (!whole && labeled !== 'hidden') return visitorLabel(item, keys, rewrittenWhat, kind);
    if (kind !== 'owner') return labeled === 'hidden' ? visitorPrivateTag(what + (whole ? '的标题和内容' : '的标题') + '仅本人可见', kind) : '';
    const reason = item.visitor_hidden_why, why = typeof reason === 'string' ? reason.trim() : String(reason?.[whole ? '$' : 'title'] || '');
    return explanationButton('rewritten', '访客看不到', what, `访客版看不到${what}的${whole ? '标题和内容' : '标题'}。${why ? `原因：${why.replace(/[。.]?$/, '。')}` : ''}`);
  }
  // 访客版整条都看不到的：页面据此不再在这一条的各块上重复挂签。
  const visitorWholeHidden = (item, keys = ['$', 'title']) => !!item && (item.visibility === 'owner' || item.public === 'owner' || item.content_locked === true || visitorFieldKind(item, keys) === 'hidden');
  // 本人版受限签贴在实际受限的地方，点开写清看不到什么、为什么。
  function visitorHiddenTag(what, why = '', kind = viewer, label = '访客看不到') {
    if (kind !== 'owner' || !what) return '';
    const reason = typeof why === 'string' && why.trim() ? `原因：${why.trim().replace(/[。.]?$/, '。')}` : '';
    return explanationButton('rewritten', label, what, `访客版看不到${what}。${reason}`);
  }
  function visitorRewrittenTag(what, why = '', kind = viewer, label = '对外换了说法') {
    if (!what) return '';
    const reason = typeof why === 'string' && why.trim() ? why.trim().replace(/[。.]?$/, '。') : '';
    if (kind !== 'owner') return explanationButton('reworded', label, what, `${what}对外换了说法，本人版是原文。${reason}`);
    return explanationButton('reworded', label, what, `访客版看到的${what}是换过的说法，本人这边是原文。${reason}`);
  }
  // 只在明确隐藏的字段旁用。本人看原值，访客保留能公开的说明和原来的圆点。
  function hiddenReadingTag(what, kind, why = '', ownerTitle = '访客看不到') {
    if (kind === 'owner') return visitorHiddenTag(what, why, kind, ownerTitle);
    const subject = fieldText(what, kind).replace(/仅本人可见$/, '') || '这项读数';
    return visitorPrivateTag(subject + '仅本人可见', kind, subject);
  }
  function projectNameTag(item, kind) {
    if (item?.visibility === 'owner' || item?.public === 'owner' || visitorFieldKind(item, '$') === 'hidden') {
      if (kind !== 'owner') return visitorLabel(item, '$', '这个项目', kind);
      if (item.release_id && item.release_id !== item.id)
        return explanationButton('rewritten', '访客只能看成品版', '开发版', '你看到的是开发版。访客只能看到已发布的发行版，两版的改动、成品和统计分开记录。');
      if (item.links?.some(link => link.id === 'edition' && link.label === '发行版' && link.href))
        return explanationButton('rewritten', '开发版仅本人可见', '开发版', '只有你能看这个项目的开发记录。');
      return visitorHiddenTag('这个项目', item.visitor_hidden_why, kind, '整项仅本人可见');
    }
    return visitorLabel(item, ['$', 'name'], '这个项目的名称', kind, '名称') || visitorRewrittenField(item, 'name', '这个项目的名称', kind);
  }
  function projectHeadline(item, kind) {
    const h = item.headline;
    if (item.id !== 'vault-tool' || !h || kind === 'public' && (privateField(h) || privateField(h.value))) return h;
    const file = h.value;
    if (h.id !== 'local_file' && file?.exists == null) return h;
    const image = file?.kind === 'image';
    const text = h.read_error || h.readFailed || h.q === 'unknown' || file?.error ? fieldText(h.gap, kind) || '本机文件检查未完成'
      : isStale(h) ? '本机文件检查结果已过期'
      : file?.exists === false || file === '不在' ? (image ? '未找到加密图片' : '未找到本机文件')
      : file?.exists && Number.isFinite(file.bytes) ? (image ? '加密图片在 · ' : '在 · ') + trafficBytes(file.bytes) : '';
    if (!text) return h;
    return { ...h, label: image ? '本机保险箱' : '本机独立文件', value: text, text, short_text: text };
  }
  function projectAmount(item, kind) {
    const h = item.headline;
    if (item.id !== 'personal-finance' || h?.id !== 'headline' || privateField(h) || pendingField(h)) return null;
    // 旧整月读数把遮金额标成了改写。仅认已记录、按两版明确给了金额或空金额的旧结构。
    const old = !h.hidden_what && h.q === 'ok' && (h.public === 'rewrite' || h.visibility === 'rewritten') &&
      (kind === 'owner' ? Number.isFinite(h.value?.amount) : h.value?.amount === null);
    if (!old && h.hidden_what !== '金额') return null;
    // 取同一笔账的月份，不能拿页面刷新或采集时刻推算。
    const month = /^((?:1[0-2]|0?[1-9])\s*月)/.exec(h.value?.label)?.[1];
    const label = kind === 'owner' ? (month ? month + '花销' : h.label) : '';
    const text = old && kind === 'public' ? (month || '') + '花销已记下' : h.value?.text || h.text;
    const why = '访客可以看到记账月份和记录状态，只有本人能在项目详情里看到具体金额。';
    return text ? { label, text, tag: hiddenReadingTag('金额', kind, why, '访客看不到金额') } : null;
  }
  function visitorPrivateTag(label, kind = viewer, subject = '这项内容', href, explanation = '') {
    if (kind !== 'public' || !label) return '';
    if (href) return `<a class="trust-note live-mark live-mark--rewritten" data-privacy-link href="${esc(href)}" title="看对话详情"><span class="live-mark__label">${esc(label)}</span></a>`;
    const what = label.replace(/仅本人可见$/, '') || subject || '这项内容';
    return explanationButton('rewritten', label, what, explanation || `访客版看不到${what}。本人版能看到原文。`, false, 'private');
  }
  // 只认单独出现的旧占位字，不从一句说明里摘词。
  const visitorPrivateText = (text, kind = viewer, subject) => kind === 'public' && typeof text === 'string' &&
    /^[^<>&。！？!?，,；;：:\r\n·]{0,42}仅本人可见$/.test(text.trim()) ? visitorPrivateTag(text.trim(), kind, subject) : '';
  // 按 visitor_labels 在原位挂两种签之一；keys 是这个位置显示的字段名（整块的位置带上 '$'）。
  function visitorLabel(item, keys, what, kind = viewer, scope) {
    const type = visitorFieldKind(item, keys);
    if (!type) return '';
    const key = [].concat(keys).find(k => visitorFieldKind(item, k) === type);
    const reason = type === 'hidden' ? 'visitor_hidden_why' : 'visitor_rewrite_why';
    const why = item?.[reason]?.[key] ?? item?.[key]?.[reason] ?? item?.[reason];
    if (type === 'hidden') return kind === 'owner'
      ? visitorHiddenTag(what, why, kind, scope && scope + '仅本人可见')
      : visitorPrivateTag((scope || what) + '仅本人可见', kind, what, '', '访客版看不到' + what + '。本人版能看到原文。');
    const label = scope && (kind === 'owner' ? scope + '对外改写' : scope + '已改写');
    return visitorRewrittenTag(what, why, kind, label);
  }
  // 只给正在显示的这一个字段补签。已有占位或旧格式自带签的正文不再重复标记。
  function labeledHtml(item, keys, what, kind, html) {
    if (!html || /<button\b[^>]*\bdata-trust-view\b/.test(html)) return html;
    return html + visitorLabel(item, keys, what, kind);
  }
  function changeMark(row, kind) {
    const what = '这条项目变化';
    if (privateField(row) || privateField(row.text)) return hiddenReadingTag(what, kind, row.visitor_hidden_why);
    return visitorLabel(row, ['$', 'text'], what, kind) || visitorRewrittenField(row, ['$', 'text'], what, kind);
  }
  function changeHtml(row, kind) {
    const value = privateField(row) || pendingField(row) ? row : row.text ?? row;
    const html = fieldHtml(value, { name: '这条项目变化', kind });
    return /<button\b[^>]*\bdata-trust-view\b/.test(html) ? html : html + changeMark(row, kind);
  }
  // open_note 也会写预览范围。旧记录可能只给“不予展示”这句，没有字段标记。
  function artifactOpenNote(item, kind) {
    const note = fieldText(item.open_note, kind).trim();
    const hidden = !!note && (visitorFieldKind(item, 'open') === 'hidden' || /(?:不予展示|正文仅本人可见)[。.]?$/.test(note));
    return { line: hidden && kind === 'owner' ? '' : note, hidden, note };
  }
  function artifactOpenTag(item, kind, info = artifactOpenNote(item, kind)) {
    if (info.hidden) return kind === 'owner'
      ? explanationButton('rewritten', '正文仅本人可见', '这份成品的正文', `访客能看到成品记录。打开链接的位置写着“${info.note}”。`) : '';
    return visitorLabel(item, 'open', '打开这份成品的链接', kind, '链接');
  }
  function visitorRewrittenField(item, keys, what, kind = viewer) {
    const type = visitorFieldKind(item, keys);
    if (type === 'hidden') return '';
    const rewritten = type === 'rewritten' || [].concat(keys).some(key => {
      const field = key === '$' ? item : item?.[key];
      return field?.visibility === 'rewritten' || field?.public === 'rewrite';
    });
    return rewritten ? visitorLabel(item, keys, what, kind) || visitorRewrittenTag(what, '', kind) : '';
  }
  // 新私事规则：访客侧不再画“另有 N 条仅本人可见”。
  const hiddenMore = () => '';
  // M1790：访客那边一大块不给（整份列表、整段正文、一大组记录），全站同一个样子：后面一张糊开的列表，中间一张卡写“这里是……”和“本人版能看到全部，所以不予展示”
  // （样子照本人 11-24 选的说明书明细页拼布被面 B，12-05 07:21 定为全站通用做法）。零散的一个标题、一个数用 visitorPrivateTag 挂原说法的小签；项目页的 •••• 照旧。
  // what 写“关于××的认识”“这场对话的计划、思考摘要和回复”这类；count 给了就写“这里是 N 条……”，后台没给条数就不写数；数要放中间的，what 里写 {n}（如“这次备份的{n}文件名”）。
  // art 是这页自己的底图名：样子在 live.css 的 .live-veil[data-veil="…"]，每页一张合它画风的图；没配图的照这页卡片本来的样子，不硬套别页的图。
  function visitorBlock(what, { count = null, unit = '条', note = '本人版能看到全部，所以不予展示', art = '' } = {}) {
    const n = Number.isFinite(count) && count > 0 ? ` ${count.toLocaleString('zh-CN')} ${unit}` : '';
    const body = what.includes('{n}') ? what.replace(/\s*\{n\}\s*/, n) : `${n ? `${n.trimStart()}` : ''}${what}`;
    return `<div class="live-veil"${art ? ` data-veil="${esc(art)}"` : ''} role="note"><span class="live-veil__ghost" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="live-veil__tag"><b>${esc(`这里是${n && !what.includes('{n}') ? ' ' : ''}${body}`)}</b><span>${esc(note)}</span></span></div>`;
  }
  function escapeNotes(text) {
    // 只让共用函数生成的固定结构通过，其余内容一律按文字显示。
    return String(text ?? '').split(/(<button type="button" class="trust-note live-mark live-mark--(?:owner(?: live-mark--group)?|rewritten|reworded)" title="[^"<>]*" data-trust-context="[^"<>]*" data-trust-explanation="[^"<>]*" aria-haspopup="dialog" data-trust-view(?:="private")?>(?:<span class="live-mark__lock" aria-hidden="true"><\/span>)?<span class="live-mark__label">[^<]*<\/span><\/button>)/g).map((part, index) => index % 2 ? part : esc(part)).join('');
  }
  function trustText(text, kind = viewer) {
    if (typeof text === 'number' && !Number.isFinite(text)) text = '';
    if (text && typeof text === 'object') {
      return fieldHtml(text, { kind });
    }
    return escapeNotes(text);
  }
  const hiddenBlockText = value => value?.hidden_block ? blockSentence(value.hidden_block) : '';
  // 等你的事字数兜底（M560，后台登卡另限字数）：字面的 \n 当换行，**、反引号、行首 # 这类记号不显示；超过 n 个字用“…”收住，oneLine 时换行压成空格
  function capText(value, n, oneLine = false) {
    const cut = s => { const t = [...s.replace(/\\n/g, '\n').replace(/\*\*|__|\x60/g, '').replace(/^#{1,6}\s+/gm, '').replace(oneLine ? /\s*\n\s*/g : /\n{3,}/g, oneLine ? ' ' : '\n\n').trim()]; return t.length > n ? t.slice(0, n).join('').trimEnd() + '…' : t.join(''); };
    return typeof value === 'string' ? cut(value) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, ['value', 'text', 'label'].includes(k) && typeof v === 'string' ? cut(v) : v])) : value;
  }
  // 事项来源的名字：内部编号和来源码（pcconfig-auto-source-…、owner-2026…、pending-…、owner-intake 这类）不给人看（本人 11-23 16:50；M603）。
  // “来源码 · 型号”这样拼起来的逐段看：认得的来源码换成人话，是项目编号的换成项目名，认不出的、夹着内部编号的那段不写。
  const ORIGIN_NAMES = { 'news-quickcheck': '资讯查询', 'owner-intake': '新消息登记', 'report-page': '汇报页' };
  const internalCode = s => /^[\w.-]+$/u.test(s) && (/[-_]/.test(s) || /^[a-z0-9.]+$/.test(s)) && !/^(?:low|medium|high|xhigh|ultra|max)$/.test(s) || /\b[a-z][a-z0-9]*(?:-[a-z0-9]+){2,}\b/.test(s);
  function itemOrigin(item, kind) {
    const o = item.origin || {}, publicView = kind === 'public', whole = privateField(o);
    const plain = v => capText(fieldText(v, kind), Infinity, true);
    const keys = ['$', 'title', 'label', 'text', 'name'];
    const subject = whole ? plain(o.hidden_what) || '事项来源' : '来源对话标题';
    const model = publicView && (whole || visitorFieldKind(o, 'model') === 'hidden') ? '' : fieldText(o.model, kind).trim();
    const label = plain(o.label), restricted = publicView && (whole || privateField(o.title) ||
      visitorFieldKind(o, keys) === 'hidden' || label.endsWith('仅本人可见'));
    const legacy = plain(o.text || o.name).split(' · ').map(s => s.trim()).filter(s => s && s !== model).map(s => Object.hasOwn(ORIGIN_NAMES, s) ? ORIGIN_NAMES[s]
      : s === item?.project && typeof item?.project_name === 'string' ? item.project_name : internalCode(s) ? '' : s).filter(Boolean).join(' · ');
    const name = restricted ? label.endsWith('仅本人可见') ? label : subject + '仅本人可见' : plain(o.title) || label || legacy;
    const title = model && name.endsWith(' · ' + model) ? name.slice(0, -model.length - 3) : name;
    const key = plain(o.title) ? 'title' : label ? 'label' : o.text ? 'text' : 'name';
    const mark = restricted || visitorWholeHidden(item, '$') ? '' : itemAmountTag(o, key, kind) + (visitorLabel(o, ['$', key], subject, kind, whole ? '来源' : '来源标题') || (whole ? visitorHiddenTag(subject, '', kind, '来源仅本人可见') : ''));
    const href = publicView && (whole || visitorFieldKind(o, ['$', 'href']) === 'hidden') ? '' : o.href;
    return { title: esc(title), model: model === title ? '' : esc(model), mark, href };
  }
  const itemOriginHtml = ({ title, model, mark }, link = s => s) =>
    [title && link(title) + (mark ? ' ' + mark : ''), model].filter(Boolean).join('&nbsp;· ');
  function fieldText(value, kind = viewer) {
    if (typeof value === 'number' && !Number.isFinite(value)) return '';
    if (value && typeof value === 'object') {
      const hidden = privateField(value) && (kind !== 'owner' || value.value == null && value.text == null);
      if (kind !== 'owner' && pendingField(value) && (value.visibility === 'pending' || hidden || ((value.value ?? '') === '' && (value.text ?? '') === ''))) return visibilityNote(value, kind, '', true);
      // 本人版：后台给了原字就给原字，没给的空着，不写“仅本人可见”。
      if (hidden) return kind === 'owner' ? '' : hiddenBlockText(value) || visibilityNote({ ...value, visibility: 'owner' }, 'public', value.hidden_what || '', true);
      const text = fieldText(value.value ?? value.text ?? value.label, kind);
      return value.lower_bound === true && text && !/^(至少\s*|不到)/.test(text) ? `至少 ${text}` : text;
    }
    return String(value ?? '');
  }
  function chatJoinedReply(value, kind = viewer, lineStarts = false) {
    if (pendingField(value) || kind === 'public' && privateField(value)) return value;
    if (value && typeof value === 'object') {
      const key = ['text', 'value'].find(k => value[k] != null && value[k] !== '');
      if (!key) return value;
      const text = chatJoinedReply(value[key], kind, lineStarts);
      return text === value[key] ? value : { ...value, [key]: text };
    }
    if (typeof value !== 'string') return value;
    // 详情保留换行和真实列表，只补掉旧回执在拼句时留下的符号。
    return value.replace(/(```|~~~)[\s\S]*?\1|^[ \t]*>[^\r\n]*|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|`[^`\n]*`|((?<=[。！？.!?])|(^[ \t]*))[-*+][ \t]+(?=[A-Za-z\u3400-\u9fff])/gm,
      (text, fence, mark, line, at, source) => mark == null || line != null && !lineStarts ? text : /[.!?]/.test(source[at - 1]) ? ' ' : '');
  }
  function chatPreviewSummary(value, chat, kind = viewer) {
    const restricted = field => pendingField(field) || kind === 'public' && privateField(field);
    if (chat?.state !== 'done' || restricted(chat) || restricted(value)) return value;
    if (value && typeof value === 'object') {
      const key = ['text', 'value'].find(k => value[k] != null && value[k] !== '');
      if (!key) return value;
      const text = chatPreviewSummary(value[key], chat, kind);
      return text === value[key] ? value : { ...value, [key]: text };
    }
    if (typeof value !== 'string') return value;
    value = chatJoinedReply(value, kind, true);
    if (value === '通。') {
      let title = chat.title;
      while (title && typeof title === 'object' && !restricted(title)) title = title.value ?? title.text ?? title.label;
      const object = typeof title === 'string' && /^(?:检查|核对)\s*(.+?)\s*连通状态$/.exec(title.trim())?.[1].trim();
      if (object) return sp(`${object}已连通。`);
    }
    return value.replace(/^(?:(已完成复核并写入正式回执[，,])\s*)?结论为\s+ignore\s*[（(]忽略[）)](?=\s*[。！？.!?]?\s*$)/,
      (_, receipt) => receipt ? receipt + '决定忽略此项' : '复核结论是忽略此项');
  }
  function chatStart(c) {
    return [[c.session_started_at, '对话开始'], [c.turn_started_at, '本轮开始'], [c.started_at, '记录起于'], [c.born, '记录起于']]
      .find(([at]) => typeof at === 'string' && Number.isFinite(Date.parse(at))) || [];
  }
  function chatWaitLabel(c, kind = viewer) {
    if (c?.state !== 'waiting' || kind === 'public' && (privateField(c) || pendingField(c))) return '';
    if (c.wait_kind === 'tool') return '在提问';
    return c.wait_kind === 'final' ? (kind === 'public' ? '等本人回答' : '等你回答') : '';
  }
  function chatProgressText(value, chat, kind = viewer) {
    if (pendingField(value)) return value;
    const text = fieldText(value, kind);
    if (chat?.state === 'failed') {
      const stamp = /^((?:(?:5 小时|周)额度|额度)用完 · 恢复时间 )(\d{1,2})月(\d{1,2})日(?= \d{1,2}:\d{2})/;
      const label = text.replace(stamp, (_, prefix, month, day) => prefix + month.padStart(2, '0') + '-' + day.padStart(2, '0'));
      return label === text ? value : typeof value === 'object' ? { ...value, text: label, value: label } : label;
    }
    const label = text === 'asking' ? chatWaitLabel(chat, kind) : '';
    if (!label || chat?.wait_kind !== 'tool') return value;
    return typeof value === 'object' ? { ...value, text: label, value: label } : label;
  }
  function chatShortName(c, kind = viewer, extra = []) {
    const restricted = value => value?.hidden || value?.hidden_block || pendingField(value) || kind === 'public' && privateField(value);
    if (!c || restricted(c)) return '';
    const visible = value => {
      for (let v = value; v && typeof v === 'object'; v = v.value ?? v.text ?? v.label) {
        if (restricted(v)) return '';
      }
      return fieldText(value, kind).trim();
    };
    const short = value => {
      const line = visible(value).split(/[\n。！？]/, 1)[0];
      return /^(?:已完成|做完了|正在处理|在干|等回答|没有标题|没有记录)(?:\s|$)|没有.*记录$|(?:仅本人可见|可信设备可见|正在换说法)$|^[-\w]+$/.test(line) ? '' : line;
    };
    const name = [c.doing, c.progress, c.latest_reply, c.text, c.project_name, ...extra].map(short).find(Boolean);
    if (name) return name;
    const model = c.model_text ?? c.model, label = short(model) || visible(model);
    const [at, scope] = chatStart(c), started = Date.parse(at), dayKey = ms => Math.floor((ms + 8 * 3600000) / 86400000);
    const stamp = Number.isFinite(started) ? [dayKey(started) !== dayKey(Date.now()) && date(at), time(at)].filter(Boolean).join(' ') || date(at) : '';
    const startedName = stamp && (scope === '对话开始' ? `${stamp} 开始的对话` : `${scope} ${stamp}`);
    return [label, startedName].filter(Boolean).join(' · ');
  }
  // 正文用默认 place；标题、按钮、格名传本块 name，标记另用默认 place 放在正文。
  function fieldHtml(value, { name = '', place = 'body', kind = viewer, marker = false, plain = false, tag = true } = {}) {
    const v = value && typeof value === 'object' ? value : {}, s = displayCutoff(fieldText(value, kind));
    if (!plain && kind === 'public' && place === 'body') {
      const old = /^(〔这句可信设备可见〕|文件名可信设备可见[。.]?)(.*)$/s.exec(s);
      if (old) return privacyLock(old[1].startsWith('文件名') ? '这批文件的具体名称' : name || '这段原文', { tag: tag && !old[2] }) + esc(old[2]);
    }
    if (kind === 'public') {
      // 旧的“待改”占位没有可给的原文，和私事一样显示。
      if (privateField(v) || pendingField(v) && (v.value == null && v.text == null || v.visibility === 'pending')) return place === 'body' ? privacyLock(fieldText(v.hidden_what) || name, { block: v.hidden_block, tag: tag && !plain })
        : esc(v.hidden_block ? blockSentence(v.hidden_block) : `${fieldText(v.hidden_what) || (place === 'title' ? '标题' : name || '这一项')}仅本人可见`);
      const old = typeof value === 'string' && /^(?:([^<>]*)：)?可信设备可见$/.exec(s);
      if (old) {
        const label = `${old[1] || name || '这一项'}仅本人可见`;
        return place === 'body' && tag && !plain ? visitorPrivateTag(label, kind) : esc(label);
      }
      if (place === 'body' && tag && !plain) {
        const hiddenTag = visitorPrivateText(s, kind, name);
        if (hiddenTag) return hiddenTag;
      }
      // M930：换了说法的正文，访客版同一处也挂“对外换了说法”；只把号码、私事句换成“仅本人可见”的照旧不挂（同 visibilityNote）
      if (place === 'body' && v.visibility === 'rewritten' && s && /仅本人可见/.test(s)) return esc(s);
    }
    const marked = marker || place !== 'body';
    const hidden = privateField(v);
    const type = pendingField(v) || marked && /^(?:[^<>]*：)?正在换说法$/.test(s) ? 'pending'
      : hidden ? 'owner'
      : marked && /^(?:[^<>]*：)?可信设备可见$/.test(s) ? 'owner'
      : v.visibility === 'rewritten' || v.public === 'rewrite' || marked && /^(?:对外)?换了说法$/.test(s) ? 'rewritten' : '';
    if (!type && !plain && tag && place === 'body' && v.visitor_labels) {
      const mark = visitorLabel(v, ['$', 'text', 'value'], name || fieldText(v.hidden_what) || '这条记录的正文', kind);
      if (mark) return esc(s) + mark;
    }
    if (!type) return !plain && place === 'body' && s.includes('data-trust-explanation=') ? escapeNotes(s)
      : esc(place === 'title' && isMissingName(s) ? name : s);
    if (kind === 'owner' && type !== 'rewritten') {
      // 本人版给完整版：有原字就照原字给，不画锁、不挂“仅你可见”；后台没给原字的空着。
      const shown = (v.value != null || v.text != null || typeof value === 'string') && !/^(?:[^<>]*：)?(?:正在换说法|可信设备可见|仅本人可见)$/.test(s) ? s : '';
      // M1790：后台标了只给本人的字段（visibility/public 为 owner、hidden、hidden_block），本人版原位自动挂“访客看不到”，全站一处管；页面自己已挂过签的传 tag: false
      const own = tag && !marker && hidden && shown && place === 'body' ? ` ${visitorHiddenTag(fieldText(v.hidden_what) || name || '这一项', v.visitor_hidden_why, kind)}` : '';
      return place === 'body' ? esc(shown) + own : esc(shown && !(place === 'title' && isMissingName(shown)) ? shown : name);
    }
    const visible = v.visibility !== 'pending' && (v.value != null || v.text != null) && (!hidden || kind === 'owner')
      && (type !== 'pending' || !/^(?:[^<>]*：)?正在换说法$/.test(s));
    if (place !== 'body') return esc(visible && (place !== 'title' || !isMissingName(s)) ? s : name);
    const what = fieldText(v.hidden_what) || (typeof value === 'string' && s.includes('：') ? s.slice(0, s.indexOf('：')) : ''), label = what || name;
    if (type === 'owner' && !visible) return privacyLock(what, { name, block: v.hidden_block, tag: kind === 'public' && tag && !plain });
    if (type === 'rewritten') return tag ? (visible ? esc(s) + ' ' : '') + rewriteNote(label, kind) : visible ? esc(s) : '';
    // 旧“待改”占位但原字照给的，只给字；没给字的写清藏的是哪一样。
    return visible ? esc(s) : privacyLock(what, { name, block: v.hidden_block, tag: kind === 'public' && tag && !plain });
  }
  // 新私事规则：访客侧不再画“另有 N 条仅本人可见”（后台也不再按条藏）。
  function privateSummary() { return ''; }
  function mergePrivateRows(rows) { return rows; }
  const INTENT = { done: '复制给 AI', decline: '不办了', later: '晚点提醒', ack: '我知道了', close_report: '关掉', reopen: '重新办' };
  const CONFIRM_ITEM = {
    decline: { action: 'dismiss', title: '这件不办了？', note: '马上从“等你的事”撤下，记进退出记录，手机不再提醒。', cancel: '再想想', confirm: '不办了', saved: '已关掉，记为你不办了', state: '你说不办了' },
    done: { title: '复制办理结果？', note: '把这段话贴给 AI。AI 核实后按编号关卡。', cancel: '取消', confirm: '复制给 AI' },
    decline_copy: { title: '复制给 AI 处理后续？', note: '把这段话贴给 AI，请它处理卡上写的后续。', cancel: '取消', confirm: '复制给 AI' },
    later: { action: 'snooze', title: '晚点再提醒？', note: '移到“你放着”，明天上午 10 点再提醒。', cancel: '取消', confirm: '明天再提醒', saved: '已放到你放着，明早 10:00 再提醒', state: '晚点再提醒' },
    ack: { action: 'ack', title: '确认已知？', note: '马上从“等你的事”撤下，并写入退出记录。', cancel: '取消', confirm: '我知道了', saved: '已记下：我知道了', state: '本人已知' },
    close_report: { action: 'dismiss', title: '关掉这份汇报？', note: '从“等你答的汇报”撤下，保留原链接和关闭记录。', cancel: '取消', confirm: '关掉', saved: '已关掉这份汇报', state: '汇报已关闭' },
    reopen: { action: 'reopen', title: '重新办这件事？', note: '重新放回“等你的事”，原来的了结记录照常保留。', cancel: '取消', confirm: '重新办', saved: '已重新办' },
  };
  const MANY_TITLE = { decline: '这 N 件都不办了？', done: '复制这 N 件的办理结果？', decline_copy: '复制这 N 件的后续给 AI？',
    later: '这 N 件都晚点再提醒？', ack: '这 N 件都确认已知？', close_report: '关掉这 N 份汇报？', reopen: '重新办这 N 件事？' };
  // 后台原原因留在回执和日志里。页面只给能读懂的办理提示。
  const FAILED_TEXT = {
    cockpit_action_not_allowed: '后台现在不让这张卡这样办，没保存上。卡先留着，可以点“问情况”交给 AI 处理。',
    cockpit_owner_required: '这台设备没配对，没保存上。',
    cockpit_owner_rate_limited: '这台设备请求太频繁，稍等再试。',
  };
  const ITEM_FAILURE_MESSAGES = new Map([
    ['这次提交编号不正确。', '这次提交的编号不对，刷新页面再点一次。'],
    ['事项版本格式不正确，请刷新。', '页面上这条不是最新的，刷新页面再点一次。'],
    ['这次提交编号已用过，请刷新后重试。', '这一下之前已经提交过，刷新看看是不是已经保存上了。'],
    ['事项已经变化，无法写回，请刷新。', '这条事项刚被改过，刷新看到最新的再操作。'],
    ['事项内容已经变化，操作没有保存，请刷新。', '这条事项刚被改过，刷新看到最新的再操作。'],
    ['这台设备已在写回期间撤销，本次修改已撤回。', '保存时这台设备的配对被取消了，这次修改没生效；重新配对后再点。'],
  ]);
  const ITEM_FAILURE_CODES = new Map([
    ['public_origin_not_allowed', '只能在 wly0829.cn 打开的页面里操作，到那里再点一次。'],
    ['public_request_invalid', '这次提交的内容不对，刷新页面再点一次。'],
    ['public_request_too_large', '这次提交的内容太多，少选几条再点。'],
  ]);
  const ITEM_RECEIPT_ACCEPTED = '已提交，等结果', ITEM_RECEIPT_UNKNOWN = '还没确认结果';
  const ITEM_RECEIPT_MISSING = '没查到这一次的记录，可能没送到；刷新看看事项变了没有，没变就再点一次。';
  function readableWriteReason(receipt) {
    const { error, message } = receipt || {};
    const text = typeof message === 'string' ? message.trim() : '';
    const translated = ITEM_FAILURE_MESSAGES.get(text) || ITEM_FAILURE_CODES.get(error);
    if (translated) return translated;
    if (/\p{Script=Han}/u.test(text) && !/\b\w+_\w+\b|\b[A-Z]{4,}\b|\b\w*(?:Error|Exception)\b|\bHTTP\s+\d+|提交编号|事项版本格式|写回|数据库|序列化|堆栈/u.test(text)) return text;
    return Object.hasOwn(FAILED_TEXT, error) ? '' : '后台没给能看懂的原因，刷新看看保存上没有。';
  }
  const itemWrites = new Set();
  function itemReopenAction(item) {
    // 本人版认后台给的 reopen 动作；访客版回包不带写入字段，只给 reopen_visible，照样摆这颗按钮，点了由共用拦截弹可信设备说明（M1463）
    if (!item.closed || !(item.owner_actions?.includes('reopen') || item.reopen_visible === true)) return null;
    const saved = savedWrites()[item.id];
    if (saved?.intent === 'reopen' && saved.version === item.item_version) return null;
    return { kind: 'direct', intent: 'reopen', label: INTENT.reopen };
  }
  function itemIntent(item, action) {
    if (!action || !['copy', 'direct'].includes(action.kind)) return '';
    if (action.intent === 'reopen') return itemReopenAction(item) ? 'reopen' : '';
    if (item.closed) return '';
    const key = action.intent === 'decline' && item.decline_followup ? 'decline_copy' : action.intent;
    return (item.owner_source_id || action.kind === 'direct' || item.item_version) && CONFIRM_ITEM[key] ? key : '';
  }
  const itemLabels = { ...INTENT, decline_copy: '不办了（复制后续）' };
  // 选择题的答案复制给 AI：写上原卡号、题号和题目，两张同名卡复制出来也分得开。
  function choiceText(item, title, question, option) {
    const line = value => String(fieldText(value, 'owner') ?? '').replace(/\s+/g, ' ').trim();
    const name = line(title).slice(0, 90).replace(/[。！？；]+$/, '');
    const ask = line(question?.text && typeof question.text === 'object' ? question.text : question).replace(/[。！？；?]+$/, '');
    const card = item?.owner_source_id ? `事项原编号 ${item.owner_source_id}` : `实况事项 ${item?.id}`;
    return `${card}${name ? `（${name}）` : ''}，题号 ${question?.id ?? '没有记录'}${ask ? `「${ask}」` : ''}，我选：${line(option).replace(/[。；]+$/, '')}。请按编号接着办，要我做什么直接问我。`;
  }

  // 一件一件写回，各记各的结果：没生效的写清是哪件、为什么；写回接口说“还没确认”的（unconfirmed）单算，不当失败。
  async function writeItems(live, items, action, followReceipt = false, resume = false, onAccepted) {
    const saved = [], failed = [], receipts = {};
    let pending = 0, unconfirmed = 0;
    // 每件各发一笔；后台慢、没回的，按同一提交编号接着查到真结果（定稿：异步的成功失败回执）。
    const requests = items.map(item => live.applyOwnerItems([item], action, followReceipt, resume, onAccepted));
    for (const [index, result] of (await Promise.all(requests)).entries()) {
      const item = items[index];
      Object.assign(receipts, result.receipts);
      if (result.saved?.length) saved.push(...result.saved);
      else if (result.pending) pending += result.pending;
      else if (result.unconfirmed) unconfirmed += result.unconfirmed;
      else failed.push({ item, name: fieldText(item.text || item.title, 'owner'), error: result.error || '', message: String(result.message || '没有确认保存，请重读这件事。') });
    }
    const failedText = failed.map(f => `「${f.name}」：${f.message.replace(/[。.]+$/, '')}`).join('；');
    const text = word => [`${word} ${saved.length} 件` + (pending ? `，正在写入 ${pending} 件` : '') + '。',
      unconfirmed && `还没确认 ${unconfirmed} 件，再点一次可继续核对。`,
      failed.length && `没生效 ${failed.length} 件：${failedText}。`].filter(Boolean).join('\n');
    return { saved, pending, unconfirmed, failed, receipts, text };
  }

  // 刚办成的卡：后台读数要过几分钟才跟上，这期间刷新页面也先不显示它（按卡的版本认，读数一变就照读数显示；最多 10 分钟）
  const SAVED_KEY = 'wly-live-saved-writes';
  let savedInPage = {};
  function savedWrites() {
    let all = savedInPage;
    try { all = { ...JSON.parse(localStorage.getItem(SAVED_KEY) || '{}'), ...savedInPage }; } catch {}
    const now = Date.now();
    for (const [id, v] of Object.entries(all)) if (!(now - v?.at < 600000)) delete all[id];
    return all;
  }
  function rememberSaved(rows, intent, receipts) {
    if (!rows.length) return;
    const all = savedWrites();
    for (const item of rows) {
      const { until, created_at } = receipts[item.id] || {};
      const saved = { version: item.item_version, kind: item.kind, intent, until, created_at, at: Date.now() };
      if (['ack', 'decline', 'close_report'].includes(intent)) {
        // 待办可能先撤下，退出记录稍后才到。只保留重摆这张退出卡所需的字段。
        const { id, kind, text, title, project, visibility, public: audience, visitor_labels, owner_item, item_id } = item;
        saved.exit = { id, kind, text, title, project, visibility, public: audience, visitor_labels, owner_item, item_id };
      }
      all[item.id] = saved;
    }
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(all)); savedInPage = {}; }
    catch { savedInPage = all; }
  }
  function savedWrite(item) {
    const hit = item && savedWrites()[item.id];
    return hit && hit.intent !== 'reopen' && !item.closed && hit.version === item.item_version && hit.kind === item.kind ? hit : null;
  }
  const savedItemClosures = () => Object.values(savedWrites()).filter(write => write.exit || write.ack);
  const justSaved = item => !!savedWrite(item);
  function savedReminder(item) {
    const hit = savedWrite(item);
    return hit?.intent === 'later' ? hit : null;
  }
  const confirmedItemState = item => CONFIRM_ITEM[savedWrite(item)?.intent]?.state || '';
  // 回执弹窗（定稿：异步的成功失败回执；本人 11-23 11:51 要弹窗告诉他保存成功还是失败）：先写“正在保存…”，后台真结果回来再换；失败的留着，能再点一次。
  // 用全站共用的通知浮窗（trust-modal.js 的 SiteNotice），列表还是 #item-action-receipts，等你的事页在它上面听 item-write。
  const itemTextUnits = html => html
    .replace(/<span class="live-unit">((?:\d{4}-)?\d{1,2}-\d{2})<\/span>( +)<span class="live-unit">(\d{1,2}:\d{2}(?::\d{2})?)<\/span>/g, '$1$2$3')
    .replace(/(<[^>]*>)|(?<![A-Za-z\d-])(?:\d{4}-)?\d{1,2}-\d{2}(?:[ \t]+\d{1,2}:\d{2}(?::\d{2})?)?(?![\d-])|\d{1,2}月\d{1,2}日(?:[ \t]+\d{1,2}:\d{2})?|网站登录卡|取代|关掉了|上午|本人选|核对|问情况|[\p{Script=Han}]{1,2}了(?![\p{Script=Han}])/gu,
      (value, tag) => tag || `<span class="live-unit">${value}</span>`);
  // 固定模板按受众取字，正文和引用走回包字段。
  const addressed = (text, kind = viewer) => kind === 'owner' ? text : text.replaceAll('你', '本人');
  const publicationNote = (name, meta) => meta?.publicationRevoked ? `${name}正在更新访客版，稍后自动补上。` : '';
  // 只标实际显示的那一行。句中少了金额不代表整件事隐藏，也不替代同句其它内容的改写签。
  function fieldSignal(item, key, signal) {
    const value = item?.[key], inner = value?.value != null ? 'value' : value?.text != null ? 'text' : 'label';
    return item?.[signal]?.[key] ?? value?.[signal]?.[inner];
  }
  function previewIncludes(item, key, kind, signal) {
    const raw = [...fieldText(item[key], kind)], start = fieldSignal(item, key, signal);
    return Number.isInteger(start) && start >= 0 && start < raw.length &&
      [...capText(raw.slice(0, start + 1).join(''), Infinity, true)].length <= 60;
  }
  function itemAmountTag(item, key, kind, clipped = false) {
    if (visitorWholeHidden(item, '$') || visitorFieldKind(item, key) === 'hidden') return '';
    if (![].concat(key).some(k => {
      if (fieldSignal(item, k, 'visitor_hidden_fields') !== '金额' || !fieldText(item[k], kind).trim()) return false;
      return !clipped || kind !== 'owner' || previewIncludes(item, k, kind, 'visitor_hidden_start');
    })) return '';
    return hiddenReadingTag('金额', kind, '这句话里的金额只有本人能看到。', '访客看不到金额');
  }
  function itemTitleMark(item, kind, fallback) {
    const key = item.text == null ? 'title' : 'text';
    if (visitorWholeHidden(item, '$')) return visitorHiddenMark(item, '这件事', kind);
    const mark = visitorLabel(item, ['$', key, 'title'], '这件事的标题', kind, '标题');
    const scoped = visitorFieldKind(item, ['now', 'detail_text']) || item.visitor_hidden_fields?.now || item.visitor_hidden_fields?.detail_text;
    return itemAmountTag(item, key, kind) + (mark || (scoped ? '' : fallback));
  }
  function itemExplanation(item, keys, html, kind, preview = false, kept = null) {
    if (!html?.trim() || !keys.length || visitorWholeHidden(item, '$') && !visitorFieldKind(item, keys)) return html;
    // 截短副行只认本版本实际露出的改写起点、本人金额起点或访客明确的金额占位。
    const full = preview && capText(fieldText(item.now, kind), Infinity, true);
    const clipped = preview && [...full].length > 60;
    const showRewrite = !clipped || visitorFieldKind(item, keys) === 'hidden' || previewIncludes(item, 'now', kind, 'visitor_rewrite_start');
    // 说明是带签的对象时，fieldHtml 已经替整段挂过改写签。
    if (!showRewrite && html.includes('live-mark--reworded')) html = itemTextUnits(fieldHtml(capText(item.now, 60, true), { kind, tag: false }));
    const mark = showRewrite && !html.includes('live-mark') && visitorLabel(item, keys, '这件事的说明', kind, '说明');
    const amount = !html.includes('data-trust-view="private"') && itemAmountTag(item, keys, kind, clipped);
    // 访客的位置按自己的公开串给。先定位真实遮盖的占位，再按出现次序对应已排版的文字，绕开标签。
    if (amount && kind === 'public') {
      const key = [].concat(keys).find(k => fieldSignal(item, k, 'visitor_hidden_fields') === '金额');
      const raw = fieldText(item[key], kind), starts = fieldSignal(item, key, 'visitor_hidden_start');
      const tokens = [...raw.matchAll(/（一个金额）/gu)];
      const covered = tokens.map(m => Array.isArray(starts) ? starts.includes([...raw.slice(0, m.index)].length) : tokens.length === 1)
        .filter((_, i) => !kept || kept[i]);
      const last = clipped ? [...full].slice(0, 60).join('').lastIndexOf('（') : -1;
      let index = 0, shown = 0;
      const inline = html.replace(/<[^>]*>|(?:金额)?[ \u00a0]*（(?:一个金额）|[一个金额]{0,4}(?=…$))/gu, part => {
        if (part.startsWith('<')) return part;
        if (!part.endsWith('）') && (last < 0 || !full.startsWith('（一个金额）', last))) return part;
        if (!covered[index++]) return part;
        return shown++ ? '<span class="live-mark live-mark--rewritten"><span class="live-mark__label">金额</span></span>' : amount;
      });
      if (shown) return [inline, mark].filter(Boolean).join(' ');
      // 无位置的旧包，多个占位全部露出才确认这段里有金额，不对字面占位下判断。
      if (Array.isArray(starts) || (clipped || kept) && index < tokens.length) return [html, mark].filter(Boolean).join(' ');
    }
    return [html, amount, mark].filter(Boolean).join(' ');
  }
  const itemTitleField = item => item.text && typeof item.text === 'object' ? { ...item, ...item.text } : item.text == null && item.title != null ? { ...item, text: item.title } : item;
  function itemReceipt(head = '正在保存…', detail = '') {
    const receipt = window.SiteNotice(head, detail, 'item-action-receipts');
    const format = () => {
      for (const text of receipt.note.querySelectorAll('.site-notice__head, .site-notice__name')) text.innerHTML = itemTextUnits(esc(text.textContent));
    };
    format();
    return { ...receipt, set(...args) { receipt.set(...args); format(); } };
  }
  function itemFeedback(message, { ok = /^(?:已|好)/.test(message), retry, retryLabel } = {}) {
    return itemReceipt(message).set(ok ? 'ok' : 'fail', message, { retry, retryLabel });
  }
  // 再点一次用页面上最新的那份（版本变了的卡，重读后按新版本提交）。
  const latestItem = item => [...actionSets.values()].reverse().find(it => it.id === item.id && it.item_version) || item;
  // 点了确认、还没回结果就刷新或离开：记下这次办的是哪几件（30 分钟），回到同一页按同一次操作接着查、照常弹回执；有了结果的就不再记（M945）
  const WRITING_KEY = 'wly-live-item-writing', WRITING_KEEP = 1800000;
  function writingItems() {
    try { const all = JSON.parse(localStorage.getItem(WRITING_KEY) || '{}'), now = Date.now(); for (const [id, v] of Object.entries(all)) if (!(now - v?.at < WRITING_KEEP)) delete all[id]; return all; }
    catch { return {}; }
  }
  function keepWriting(rows, entry) {
    try { const all = writingItems(); for (const item of rows) { if (entry) all[item.id] = { ...entry, row: item }; else delete all[item.id]; } localStorage.setItem(WRITING_KEY, JSON.stringify(all)); } catch { /* 存不下就只靠本页 */ }
  }
  const failedReceipts = new Map();
  // 回到页面只查原提交编号。混选的各个办法共用一次提交及一张回执。
  async function saveItems(plan, { trigger = null, complete = () => {}, resume = null, batch = false } = {}) {
    const live = window.Live, lane = document.getElementById('item-action-receipts'), started = resume?.at ?? Date.now();
    const rows = plan.map(p => p.item), writes = plan.filter(p => CONFIRM_ITEM[p.intent].action);
    const follow = plan.filter(p => !CONFIRM_ITEM[p.intent].action);
    const group = (entries, run) => {
      for (const intent of new Set(entries.map(p => p.intent))) run(intent, entries.filter(p => p.intent === intent).map(p => p.item));
    };
    const project = (intent, items, saved, receipts = {}) =>
      lane?.dispatchEvent(new CustomEvent('item-write', { detail: { items, saved, intent, at: started, receipts } }));
    const nameOf = item => fieldText(item.text || item.title, 'owner');
    const key = entries => JSON.stringify(entries.map(p => [p.item.id, p.intent]).sort());
    const busy = on => {
      if (!trigger) return;
      if (on) { trigger.dataset.busyLabel ??= trigger.textContent; trigger.textContent = '正在办…'; trigger.disabled = true; trigger.classList.add('is-busy'); return; }
      if (trigger.dataset.busyLabel != null) trigger.textContent = trigger.dataset.busyLabel;
      delete trigger.dataset.busyLabel; trigger.disabled = false; trigger.classList.remove('is-busy');
    };
    const attempt = started + '-' + Math.random().toString(36).slice(2, 8);
    rows.forEach(item => itemWrites.add(item.id));
    group(writes, (intent, items) => {
      if (!resume) keepWriting(items, { batch: attempt, at: started, intent, page: location.pathname, bundled: batch });
      project(intent, items, null);
    });
    busy(true);
    failedReceipts.get(key(plan))?.close();
    failedReceipts.delete(key(plan));
    const receipt = itemReceipt('正在保存…', rows.length > 1 ? rows.length + ' 件' : nameOf(rows[0]));
    const acceptedText = !batch && writes[0]?.intent === 'close_report' ? '已提交，正在关闭' : ITEM_RECEIPT_ACCEPTED;
    const onAccepted = () => receipt.set('busy', acceptedText);
    let refresh = false;
    try {
      const copying = follow.length ? copy(follow.map(({ item, intent }) => live.copy(item, intent === 'decline_copy' ? 'decline' : intent)).join('\n\n')) : null;
      const receipts = !writes.length ? {} : batch
        ? await live.ownerBatch(writes.map(p => ({ item: p.item, action: CONFIRM_ITEM[p.intent].action })), !!resume, onAccepted)
        : (await writeItems(live, writes.map(p => p.item), CONFIRM_ITEM[writes[0].intent].action, true, !!resume, onAccepted)).receipts;
      const applied = id => receipts[id]?.status === 'applied';
      refresh = writes.some(p => p.intent !== 'reopen' || applied(p.item.id));
      const waiting = id => ['waiting_undo', 'unknown'].includes(receipts[id]?.status);
      const saved = writes.filter(p => applied(p.item.id));
      const unsure = writes.filter(p => waiting(p.item.id));
      const failed = writes.filter(p => !applied(p.item.id) && !waiting(p.item.id));
      const copied = await copying;
      keepWriting([...saved, ...failed].map(p => p.item), null);
      group(writes, (intent, items) => {
        const done = items.filter(it => applied(it.id));
        rememberSaved(done, intent, receipts);
        project(intent, items, done.map(it => it.id), receipts);
      });
      complete([...saved, ...(copied ? follow : [])].map(p => p.item.id));
      const accepted = unsure.filter(p => receipts[p.item.id]?.status === 'waiting_undo').length;
      const failureText = ({ item }) => {
        const reply = receipts[item.id], reason = readableWriteReason(reply) || FAILED_TEXT[reply?.error];
        return reply?.status === 'missing' ? ITEM_RECEIPT_MISSING : reason || '请刷新后再试。';
      };
      const copyText = follow.length ? (copied ? '已复制，粘贴到 AI 对话发送' : '没复制成，请再点一次') : '';
      const left = [...failed, ...unsure, ...(!copied ? follow : [])];
      const savedText = ({ item, intent }) => {
        if (intent !== 'later') return CONFIRM_ITEM[intent].saved;
        const r = receipts[item.id], parts = r?.until ? date(r.until).split('-').map(Number) : null;
        const when = parts ? `${parts.length === 3 ? `${parts[0]}年` : ''}${parts.at(-2)}月${parts.at(-1)}日 ${time(r.until)}`
          : String(r?.message || '').match(/((?:\d{4}年)?\d{1,2}月\d{1,2}日 \d{1,2}:\d{2}) 再提醒/)?.[1];
        return '已放到你放着' + (when ? '，' + when + ' 再提醒' : '');
      };
      const reportSaved = saved.filter(p => p.intent === 'close_report').length;
      const count = (n, text) => n && text + ' ' + n + ' 件';
      const head = batch && writes.length ? [
        count(saved.length, writes.every(p => p.intent === 'reopen') ? '已重新办' : '保存上'), count(failed.length, '没保存上'),
        count(accepted, ITEM_RECEIPT_ACCEPTED), count(unsure.length - accepted, ITEM_RECEIPT_UNKNOWN),
      ].filter(Boolean).join('，') : saved.length ? savedText(saved[0]) : failed.length
        ? (receipts[failed[0].item.id]?.status === 'missing' ? ITEM_RECEIPT_MISSING : '没保存上：' + failureText(failed[0]))
        : unsure.length ? (accepted ? acceptedText : ITEM_RECEIPT_UNKNOWN) : copyText;
      const details = [
        ...(!batch && head !== copyText ? [nameOf(writes[0].item)] : []),
        ...(batch ? failed.map(p => '「' + nameOf(p.item) + '」：' + failureText(p)) : []),
        batch && reportSaved && '已关掉 ' + reportSaved + ' 份汇报',
        copyText !== head && copyText, copied && 'AI 处理后按编号关卡。',
      ].filter(Boolean).join('\n');
      const state = failed.length || (follow.length && !copied) ? 'fail' : unsure.length ? 'busy' : 'ok';
      receipt.set(state, head, { name: details,
        error: failed.map(p => receipts[p.item.id]?.error).filter(Boolean).join(','),
        retry: left.length ? () => saveItems(left.map(p => p.intent === 'reopen' ? p : { ...p, item: latestItem(p.item) }), { trigger, complete, batch }) : null });
      if (left.length) failedReceipts.set(key(left), receipt);
    } finally {
      rows.forEach(item => itemWrites.delete(item.id));
      busy(false);
    }
    if (refresh) void (live.refreshItemWrites ? live.refreshItemWrites(writes) : live.refresh());
  }
  // 回到同一页时恢复整次操作，包括不同办法。
  let resumeChecked = false;
  function resumeItemWrites() {
    if (resumeChecked || viewer !== 'owner' || !window.Live?.canOwnerAct?.()) return;
    resumeChecked = true;
    const batches = new Map();
    for (const entry of Object.values(writingItems())) {
      if (entry?.page !== location.pathname || !entry.row?.id || !CONFIRM_ITEM[entry.intent]?.action || itemWrites.has(entry.row.id)) continue;
      if (!batches.has(entry.batch)) batches.set(entry.batch, { at: entry.at, bundled: entry.bundled, plan: [] });
      batches.get(entry.batch).plan.push({ item: entry.row, intent: entry.intent });
    }
    for (const batch of batches.values()) void saveItems(batch.plan, { resume: batch, batch: batch.bundled });
  }

  function showItemDialog(dialog, trigger, apply) {
    const viewport = window.visualViewport;
    const size = () => {
      if (!viewport) return;
      const zoom = Math.max(1, 1 / viewport.scale);
      dialog.style.setProperty('--item-confirm-zoom', zoom);
      dialog.style.setProperty('--item-confirm-width', `${viewport.width / zoom}px`);
    };
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('[data-cancel]')) dialog.close();
    });
    dialog.addEventListener('close', () => {
      viewport?.removeEventListener('resize', size);
      dialog.remove();
      trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.querySelector('[data-apply]').addEventListener('click', () => { dialog.close(); void apply(); }, { once: true });
    size();
    viewport?.addEventListener('resize', size);
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('[autofocus]').focus({ preventScroll: true });
  }

  function confirmItems(trigger, items, intent, complete = () => {}) {
    // “不办了”一次选进普通卡和有后续的卡：同一个确认框分两组，普通卡按原编号撤下，有后续的复制给 AI。
    const follow = ['decline', 'decline_copy'].includes(intent) ? items.filter(item => item.decline_followup) : [];
    if (follow.length && follow.length === items.length) intent = 'decline_copy';
    const direct = intent === 'decline' && follow.length ? items.filter(item => !item.decline_followup) : null;
    const answering = intent === 'done' && items.some(item => item.kind === 'choose');
    const wording = CONFIRM_ITEM[intent], live = window.Live, writes = direct || items;
    if (!items.length || !wording || items.some(item => itemWrites.has(item.id)) || document.querySelector('.live-item-confirm[open]')) return;
    // M803：访客（含本人切到看公开版）点关掉类按钮、多选后的处理按钮，和同页别的按钮一样弹全站共用的可信设备说明框；本人设备一时办不了的仍走短浮窗
    if (!live?.canOwnerAct?.()) { if (viewer !== 'owner') window.TrustModal?.show(); else itemFeedback('不是可信设备'); return; }
    if (wording.action && writes.some(item => !item.item_version || !item.owner_actions?.includes(wording.action))) {
      itemFeedback('这件事刚刚有变化，请重读后再试。'); return;
    }
    // 本人版列全：选了几件就列几件。
    const names = (rows, id = '') => `<ul${id ? ` id="${id}"` : ''} class="live-item-confirm__name live-item-confirm__list">${rows.map(item => `<li>${esc(fieldText(item.text || item.title, 'owner'))}</li>`).join('')}</ul>`;
    const dialog = document.createElement('dialog');
    dialog.className = 'live-item-confirm';
    dialog.setAttribute('aria-labelledby', 'live-item-confirm-title');
    dialog.setAttribute('aria-describedby', 'live-item-confirm-name live-item-confirm-note');
    dialog.innerHTML = `<div class="live-item-confirm__card">
      <button type="button" data-cancel class="live-item-confirm__x" aria-label="关闭确认框">×</button>
      <h2 id="live-item-confirm-title">${esc(answering ? '复制给 AI？' : items.length > 1 ? MANY_TITLE[intent].replace('N', items.length) : wording.title)}</h2>
      ${direct ? `<div id="live-item-confirm-name"><p class="live-item-confirm__group">直接撤下（${direct.length} 件）</p>${names(direct)}<p class="live-item-confirm__group">有后续，复制给 AI（${follow.length} 件）</p>${names(follow)}</div>`
        : items.length === 1 ? `<p id="live-item-confirm-name" class="live-item-confirm__name">${esc(fieldText(items[0].text || items[0].title, 'owner'))}</p>`
        : names(items, 'live-item-confirm-name')}
      <p id="live-item-confirm-note">${esc(direct ? '直接撤下的马上从“等你的事”撤下，记进退出记录，手机不再提醒；有后续的复制成一段话，贴给 AI 处理卡上写的后续。' : answering ? '把这段话贴给 AI，填上你的回答或办理结果。AI 处理后按编号关卡。' : intent === 'decline' && items.every(item => item.kind === 'choose') ? '这次不管了；好了以后再坏，直接给你卡。' : wording.note)}</p>
      <div class="live-item-confirm__buttons">
        <button type="button" data-cancel autofocus>${esc(wording.cancel)}</button>
        <button type="button" data-apply>${esc(wording.confirm)}</button>
      </div></div>`;
    showItemDialog(dialog, trigger, () => saveItems(
      items.map(item => ({ item, intent: follow.includes(item) ? 'decline_copy' : intent })),
      { trigger, complete, batch: writes.length > 1 }));
  }
  // 等你的事页多选核对框（在那一页自己的代码里）要用的：哪件正在写、某种办法写回后台用哪个动作。只读，不改原来的路子
  const itemWriting = id => itemWrites.has(id), itemWriteAction = intent => CONFIRM_ITEM[intent]?.action;
  let receipts, receiptQueued = false;
  const receiptKey = () => 'wly-live-actions:' + (new URLSearchParams(location.search).get('fixture') ?? 'net');
  function actionReceipts() {
    if (!receipts) try { receipts = JSON.parse(localStorage.getItem(receiptKey()) || '{}'); } catch { receipts = {}; }
    return receipts;
  }
  function saveReceipts() { try { localStorage.setItem(receiptKey(), JSON.stringify(receipts)); } catch { /* 本次仍显示 */ } }
  function receiptText(entry, now = Date.now()) {
    const word = INTENT[entry?.intent];
    if (!word) return '';
    const at = offline() && window.Live?.upTo?.(); if (at) now = Date.parse(at);
    const copied = `${cutoffStamp(entry.at)} 已复制「${word}」`;
    return now - entry.at >= 2 * 3600000
      ? `${copied}，${at ? `截至 ${cutoffStamp(at)} 仍在清单里` : '这件事仍在清单里'}`
      : `${copied}，粘贴到 AI 对话发送`;
  }
  function refreshReceipts() {
    receiptQueued = false;
    if (viewer !== 'owner') {
      for (const note of document.querySelectorAll('.row__receipt')) note.remove();
      return;
    }
    for (const btn of document.querySelectorAll('[data-item]')) {
      const host = btn.closest('.row')?.querySelector('.row__text') || btn.closest('.card__body');
      if (!host) continue;
      let note = host.querySelector('.row__receipt');
      const entry = actionReceipts()[btn.dataset.item];
      if (!entry) { note?.remove(); continue; }
      if (!note) { note = document.createElement('p'); note.className = 'row__sub row__receipt'; host.append(note); }
      note.textContent = receiptText(entry);
    }
  }
  function queueReceipts() { if (!receiptQueued) { receiptQueued = true; queueMicrotask(refreshReceipts); } }
  function pruneReceipts(current) {
    const ids = new Set(current.map(it => it.id)), saved = actionReceipts();
    for (const id of Object.keys(saved)) if (!ids.has(id)) delete saved[id];
    saveReceipts(); queueReceipts();
  }
  window.setInterval?.(() => {
    refreshReceipts();
    const mounted = new Set([...document.querySelectorAll('[data-action-set]')].map(button => button.dataset.actionSet));
    for (const [signature, key] of actionKeys) {
      if (mounted.has(key)) continue;
      actionKeys.delete(signature);
      actionSets.delete(key);
    }
  }, 60000);
  function artifactAction(item, kind, route) {
    if (item.no_open === true || pendingField(item) || kind === 'public' && privateField(item)) return null;
    const web = item.web_open, local = item.open;
    if (!pendingField(web) && !(kind === 'public' && privateField(web)) &&
        typeof web?.href === 'string' && /^(?:\/(?![\/\\])|https?:\/\/)/.test(web.href))
      return { kind: 'open', label: web.label || '看这次记录', href: route(web.href) };
    if (kind === 'owner' && typeof local?.item_id === 'string' && local.item_id && typeof local.target === 'string' && local.target)
      return { kind: 'open', label: local.label || '在电脑上打开', href: local };
    // 两版同一套（本人禁令 11-24 14:16）：后台在访客回包里也给这个动作（不带私有路径），访客照样摆这颗按钮，点了由共用拦截弹可信设备说明框
    if (kind !== 'owner' && local && typeof local === 'object' && !Array.isArray(local)) return { kind: 'open', label: local.label || '在电脑上打开', href: local };
    return null;
  }

  function actions(item, list) {
    if (item.closed && actionReceipts()[item.id]) { delete receipts[item.id]; saveReceipts(); }
    queueReceipts();
    if (!list?.length) return '';
    // 同一条目可以在多处有不同的操作，按钮携带生成它的那一套。
    const signature = JSON.stringify([item.id, item.guard, item.text, item.title, item.name, list]);
    let key = actionKeys.get(signature);
    if (!key) {
      key = String(++nextActionKey);
      actionKeys.set(signature, key);
    }
    actionSets.set(key, { ...item, actions: list });
    const binding = `data-item="${esc(item.id)}" data-action-set="${key}"`;
    return list.map((a, i) => {
      const label = fieldHtml(a.label || a.href?.label || '问情况', { name: a.kind === 'open' ? '打开' : '问情况', place: 'button' }), pc = a.kind === 'open' || INTENT[a.intent] ? ' data-needs-pc' : '';
      // 每种按钮占固定的一列（问情况／关掉类／晚点提醒），哪行少一个也不挪位（本人 11-23 圈的对不齐）
      const slot = ` data-slot="${a.kind === 'open' ? 'go' : ['later', 'reopen'].includes(a.intent) ? a.intent : INTENT[a.intent] ? 'close' : a.intent === 'ask' || a.label === '问情况' ? 'ask' : 'go'}"`;
      if (a.kind === 'open' && typeof a.href === 'string' && a.href && !/^(file:|[a-z]:[\\/]|\\\\)/i.test(a.href)) {
        if (viewer !== 'owner' && (a.guard === 'owner' || item.guard === 'owner')) {
          return `<button class="btn btn--sm" type="button" ${binding} data-act="${i}" data-owner-action${slot} data-mo-press>${label} <span class="btn__go" aria-hidden="true">&#8599;</span></button>`;
        }
        return `<a class="btn btn--sm" href="${esc(a.href)}"${/^https:\/\//i.test(a.href) ? ' target="_blank" rel="noopener"' : ''} ${binding} data-open="${i}"${slot}${pc} data-mo-press>${label}</a>`;
      }
      const markup = itemIntent(item, a) ? ' aria-haspopup="dialog"' : INTENT[a.intent] ? ' data-receipt-intent' : '';
      return `<button class="btn btn--sm" type="button" ${binding} data-act="${i}"${markup}${slot}${pc} data-mo-press>${label}</button>`;
    }).join('');
  }

  // 某颗卡上按钮对应哪一件、哪个动作（等你的事页多选时，点勾上那一行的按钮只算选中办法，要先认出是哪种办法）
  function actionAt(btn) { const item = actionSets.get(btn?.dataset.actionSet); return item ? { item, action: item.actions[Number(btn.dataset.act)] } : null; }

  // 等你的事卡上：登记带的去处（例：“登录网站”和它的网址）排第一个，绿底白字带 ↗，一眼看得出能点、点了新开那个网址（M491）
  function goActions(item, list, formatLabel = label => label) {
    const open = a => a.kind === 'open' && typeof a.href === 'string' && /^https:\/\//i.test(a.href);
    return actions(item, [...list.filter(open), ...list.filter(a => !open(a))])
      .replace(/<a class="btn btn--sm"([^>]*target="_blank"[^>]*)>(.*?)<\/a>/g, (_, attrs, label) =>
        `<a class="btn btn--sm btn--go"${attrs}>${formatLabel(label)} <span class="btn__go" aria-hidden="true">↗</span></a>`);
  }

  function knowledgeCells(r, owner, split = false) {
    const seen = new Set();
    const kind = owner ? 'owner' : 'public';
    const text = (s, name) => {
      if (!owner && privateField(s) || pendingField(s) && !s.value && !s.text) {
        const key = fieldText(s, kind);
        if (seen.has(key)) return '';
        seen.add(key);
      }
      return fieldHtml(s ?? (offline() ? '这块没存下来，连上后补上。' : collectionText()), { name, kind });
    };
    const stamp = at => at ? `${date(at)} ${time(at)}` : offline() ? '' : collectionText();
    if (!owner && (r.visibility === 'owner' || r.public === 'owner')) return [visibilityNote(r, 'public', '这项记录的内容'), '', stamp(r.at)];
    const title = labeledHtml(r, ['$', 'title', 'name', 'label'], '这项记录的标题', kind, text(r.title || r.name || r.label, '这项记录的标题')), body = r.text ? text(r.text, '正文') : '';
    const statements = (r.statements || []).map(s => `<p class="knowledge-prose">${labeledHtml(s, ['$', 'text'], '这条记录的依据', kind, text(s.text))}<small>${[s.at && stamp(s.at), s.until && `至 ${stamp(s.until)}`, s.state_text, s.role].filter(Boolean).map(value => text(value, '依据说明')).join(' · ')}</small></p>`).join('');
    const period = [r.evidence_from, r.evidence_until].filter(Boolean).map(stamp).join(' 至 ');
    const detail = `${r.detail ? `<p class="knowledge-prose">${text(r.detail)}</p>` : ''}${statements}${period ? `<p>证据时段：${period}</p>` : ''}${r.tags?.length ? `<p>${r.tags.map(value => text(value, '标签')).join(' · ')}</p>` : ''}`;
    const buttons = r.correction_text ? actions(r, [{ kind: 'copy', label: '这条不对', text: r.correction_text }]) : '';
    const note = !owner && !privateField(r.text) && (r.visibility || r.public) ? visibilityNote(r, 'public', '正文') : '';
    const label = `${title}${note ? `<small>${note}</small>` : ''}`, summary = body ? `<p>${body}</p>` : '';
    if (split) return [label, summary, stamp(r.at), detail, buttons];
    return [label, `${summary}${detail ? `<details><summary class="live-disclosure"><span class="disclosure-closed">展开</span><span class="disclosure-open">收起</span><span class="disclosure-chev">›</span></summary>${detail}</details>` : ''}${buttons}`, stamp(r.at)];
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 局域网地址没有剪贴板权限，用老办法 */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }

  // 按完字换成“已复制”，1.5 秒后换回
  function flash(btn, text) {
    clearTimeout(btn._flash);
    btn.dataset.label ??= btn.textContent;
    btn.textContent = text;
    btn.classList.add('is-done');
    btn._flash = setTimeout(() => { btn.textContent = btn.dataset.label; btn.classList.remove('is-done'); }, 1500);
  }

  function guard(e) {
    if (viewer === 'owner') return false;
    e.preventDefault();
    window.TrustModal?.show();
    return true;
  }

  function needsPc(e) {
    const button = e.target.closest?.('[data-needs-pc]');
    if (!button || !offline() || e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    itemFeedback('电脑连不上，连上后再办');
  }
  window.addEventListener?.('click', needsPc, true);
  window.addEventListener?.('keydown', needsPc, true);

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action-set]');
    if (!btn) return;
    const item = actionSets.get(btn.dataset.actionSet);
    const a = item?.actions[Number(btn.dataset.open ?? btn.dataset.act)];
    if (!a) {
      e.preventDefault();
      flash(btn, '请重读后再试');
      return;
    }
    if (a.kind === 'open' && btn.dataset.open != null && /^(?:https?:\/\/|\/live\/)/i.test(a.href) && a.guard !== 'owner' && item.guard !== 'owner') return;
    if (btn.dataset.act == null) return;
    const intent = itemIntent(item, a);
    if (intent) { confirmItems(btn, [item], intent); return; }
    if (guard(e) || itemWrites.has(item.id)) return;
    if (a.kind === 'copy') {
      const copyItem = async event => {
        if (event && guard(event)) return;
        const ok = await copy(a.text ?? window.Live.copy(item, a.intent || 'ask'));
        itemFeedback(ok ? '已复制' : '没复制成', { retry: ok ? null : copyItem });
        if (ok && INTENT[a.intent]) { actionReceipts()[item.id] = { intent: a.intent, at: Date.now() }; saveReceipts(); refreshReceipts(); }
      };
      await copyItem();
    }
    if (a.kind === 'open') {
      const openItem = async () => {
        btn.disabled = true; btn.dataset.disabledReason = '正在打开';
        const receipt = itemReceipt('正在打开…');
        try {
          const r = await window.Live.open(item.id, a.target, a.href);
          const copyPath = async event => {
            if (guard(event)) return;
            const ok = await copy(r.path);
            itemFeedback(ok ? '已复制路径' : '没复制成', { retry: ok ? null : copyPath });
          };
          receipt.set(r.ok ? 'ok' : 'fail', r.text, { retry: r.ok ? null : r.path ? copyPath : openItem, retryLabel: r.path ? '复制路径' : undefined });
        } finally { btn.disabled = false; delete btn.dataset.disabledReason; }
      };
      await openItem();
    }
  });

  // 点进下一层：新页从被点的那一块长出来、退回时缩回去（全站 motion.js 的 data-mo-open，和首页按钮一套手感）。
  // 第一层的卡从玻璃长，列表里的一行从这一行长；回路、页眉、横着去别的第二层、同一页换参数照普通换页。
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.origin !== location.origin || !a.pathname.startsWith('/live/') || a.pathname === location.pathname) return;
    if (a.matches('[data-back]') || a.closest('.topbar, .l2-nav, .back')) return;
    const row = a.closest('.row, tbody tr'), card = !row && a.closest('.card--link');
    if (row) row.setAttribute('data-mo-open', '');
    else if (card) card.setAttribute('data-mo-open', '.card__glass');
  }, true);

  // 各层只保留一个页眉占位；导航和右侧操作都从这里生成。
  function header() {
    const bar = document.getElementById('topbar');
    if (!bar) return;
    const links = [['实况', '/live/'], ['原理', '/principles/'], ['规则', '/rules/'], ['技能', '/skills/'], ['项目', '/projects/'], ['手册', '/guides/']];
    if (bar.querySelector('.brand')) {
      const addresses = new Map([...links, ['连接电脑', '/mcp/'], ['授权与状态', '/computer-access/']]);
      bar.querySelectorAll('.pill').forEach(a => { if (addresses.has(a.textContent.trim())) a.href = addresses.get(a.textContent.trim()); });
      liveHeaderBack();
      return;
    }
    bar.innerHTML = `<div class="topbar__glass"></div><nav class="topbar__group" aria-label="主导航">${links.map(([name, href]) => `<a class="pill" href="${href}"${name === '实况' ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav><a class="brand" href="/" aria-label="Inside a Personal Agent，回首页"><span class="brand__lamp"></span><span class="brand__word">Inside a Personal Agent</span></a><div class="topbar__group topbar__group--right"><a class="pill" href="/mcp/">连接电脑</a><a class="pill" href="/computer-access/">授权与状态</a></div>`;
    liveHeaderBack();
  }
  header();

  // 只拿实况允许显示的原名对照讲解页，访客改写名不能反查。
  function guideNameMasked(item, key) {
    if (!item || typeof item !== 'object' || visitorFieldKind(item, ['$', key])) return true;
    if ([item, item[key]].some(v => v?.secret || v?.content_locked || v?.private === true ||
      privateField(v) || pendingField(v) || v?.visibility === 'rewritten' || v?.public === 'rewrite')) return true;
    const text = fieldText(item[key], 'public').trim();
    return /(?:仅本人可见|可信设备可见|正在换说法)$/.test(text) || /^(?:私密项目|私密技能|已隐去|已隐藏)$/.test(text);
  }
  function guideAlias(current, title) {
    const name = typeof current === 'string' && sp(current).trim().toLowerCase();
    const target = typeof title === 'string' && sp(title).trim().toLowerCase();
    return name && target && name !== target ? title.trim() : '';
  }
  function projectGuideLink(slug, name, detail = false) {
    const alias = guideAlias(name, window.ProjectGuideTitles?.[slug]);
    const label = detail ? '项目介绍' : '讲解';
    const cls = [detail && 'more more--link', alias && 'live-guide-alias'].filter(Boolean).join(' ');
    return `<a${cls ? ` class="${cls}"` : ''} href="/${esc(encodeURIComponent(slug))}/project.html">${label}${alias ? ' · ' + esc(alias) : ''} <span class="more__chev">↗</span></a>`;
  }

  function systemProjectLinks() {
    // 系统页归属和搜索摘要无关；pages.json 在组装时不随站发布。
    const project = {
      '/live/storage/': 'pcconfig', '/live/apps/': 'timeaudit', '/live/environment/': 'pcconfig',
      '/live/computer/': 'pcconfig', '/live/laptop/': 'pcconfig',
      '/live/security/': 'pcconfig', '/live/startup/': 'pcconfig',
      '/live/traffic/': 'pcconfig', '/live/notifications/': 'pcconfig',
      '/live/backups/': 'pcconfig', '/live/tasks/': 'pcconfig',
      '/live/smooth/': 'timeaudit', '/live/usage/': 'timeaudit', '/live/power/': 'timeaudit',
      '/live/phone/': 'phone-collector',
    }[location.pathname];
    if (!project) return;
    const title = document.querySelector('#hero .card__head, .laptop-hero h1, .lbp-title h1');
    if (!title) return;
    const name = { pcconfig: '电脑大本营', timeaudit: '电脑心电图', 'phone-collector': '手机日记本' }[project];
    const row = document.createElement('div');
    row.className = 'live-system-project';
    row.innerHTML = `属于${esc(name)} · <a href="/live/project/?id=${esc(encodeURIComponent(project))}">项目实况 <span class="more__chev">›</span></a>`;
    title.after(row);
    // 与项目详情的“项目介绍”共用封面登记：按项目 ID 反查讲解页的目录名。
    fetch('/live/project/cover-links.json').then(r => r.ok ? r.json() : {}).then(links => {
      const slug = Object.keys(links).find(slug => links[slug] === project);
      if (slug) row.insertAdjacentHTML('beforeend', ` · ${projectGuideLink(slug, name)}`);
    }).catch(() => {});
  }
  systemProjectLinks();

  // 沿用页顶离线提示的样式；不占条目编号，页面重读不会把配对结果收掉。
  window.Live?.paired?.then(text => {
    const notices = document.getElementById('notices');
    if (!notices) return;
    const note = document.createElement('li');
    note.className = 'notice glass'; note.setAttribute('role', 'status'); note.textContent = text;
    notices.prepend(note);
    setTimeout(() => note.remove(), 6500);
  });

  // 页顶那张卡（本人 11-23 选的 B，01:01 定了和页顶提醒合成一张）：和下面大卡同宽、同一个样子（玻璃、右边一整幅画），一件事一行，
  // 什么事都没有时整张不出现；出现时从 0 撑开、收起时合拢，下面的卡跟着滑，不跳。
  // 连接灯一直慢慢呼吸。画在样式表里，卡出现才下载。
  // 加载、连不上、关机的字由 live-client 给。关机灯变灰，重试照常在后台进行。
  // 连上后灯变绿、写“已连上”，右边的画照样在，约 2 秒后收走这一行；卡里没别的事就整张收起。
  // 页面原来的提醒列表（#notices）整个搬进这张卡，各条照旧由各页自己画、按钮和跳转不变；配对失效的说明也放成一行。
  // 页签在后台时暂停已等时长与走字，切回前台扣掉隐藏时长后再继续（绝对目标倒计时不动）。
  const perfNow = () => typeof performance === 'object' ? performance.now() : Date.now();
  const pageHidden = () => typeof document !== 'undefined' && !!document?.hidden;
  let hiddenAt = pageHidden() ? perfNow() : null, hiddenTotal = 0;
  const visibleHooks = new Set();
  function syncWaitHidden() {
    const now = perfNow();
    if (pageHidden()) {
      if (hiddenAt == null) hiddenAt = now;
      return true;
    }
    if (hiddenAt != null) {
      hiddenTotal += Math.max(0, now - hiddenAt);
      hiddenAt = null;
    }
    return false;
  }
  const waitNow = () => (syncWaitHidden() ? hiddenAt : perfNow()) - hiddenTotal;
  const CONN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M19.47 11.35A7.5 7.5 0 1 1 15.17 5.2"/><path d="M19.16 7.06 16.07 .66 12.27 8.82Z" fill="currentColor" stroke-width=".8"/></svg>';
  let connBack = 0, connNow = 'online', connPrimaryAt, connPrimaryPath, connWaitBorn, connWaitTick, connWaitRun, bannerRead, bannerName;
  typeof document !== 'undefined' && document?.addEventListener?.('visibilitychange', () => {
    const hidden = syncWaitHidden();
    if (hidden) {
      if (connWaitTick) { clearTimeout(connWaitTick); connWaitTick = 0; }
    } else if (connWaitRun) connWaitRun();
    for (const hook of visibleHooks) hook(hidden);
  });
  const pillHooks = new Set();   // 页眉读数按钮和连接条用同一份主读口状态
  const connStage = () => document.querySelector?.('body.page--live main.stage');
  const connFit = card => {
    const link = card.querySelector('.live-conn__row[data-key="link"]:is([data-stage="lost"],[data-stage="off"]) b');
    // 旧页仍可能在提醒列表里画同一句连接提示；只藏这句，保留不同的提醒和按钮。
    for (const notice of card.querySelectorAll('#notices > li')) {
      const text = notice.textContent.trim(), hidden = notice.dataset.duplicateConnection, action = notice.querySelector('a,button,details');
      if (text === link?.textContent && (!notice.hidden || hidden) && !action) {
        notice.hidden = true; notice.dataset.duplicateConnection = text;
      } else if (hidden && (text !== hidden || action)) {
        notice.hidden = false; delete notice.dataset.duplicateConnection;
      }
    }
    const was = card.hidden;
    card.hidden = !card.querySelector('.live-conn__row, #notices > li:not([hidden])');
    if (!was || card.hidden || card.classList.contains('is-closing')) return;
    card.style.height = '0px'; void card.offsetHeight; card.style.height = card.scrollHeight + 'px';
    setTimeout(() => { if (!card.classList.contains('is-closing')) card.style.height = ''; }, 520);
  };
  function connCard(stage) {
    let card = stage.querySelector(':scope > .live-conn');
    if (card) return card;
    card = document.createElement('section'); card.className = 'live-conn glass'; card.setAttribute('role', 'status'); card.hidden = true;
    card.innerHTML = '<span class="live-conn__tint" aria-hidden="true"></span><span class="live-conn__pic" aria-hidden="true"></span><div class="live-conn__rows"></div>';
    const notices = stage.querySelector(':scope > #notices');
    const after = stage.querySelector(':scope > .live-siblings') || stage.querySelector(':scope > [data-live-view-row], :scope > .back, :scope > nav:has(.back)');
    if (notices) notices.before(card); else if (after) after.after(card); else stage.prepend(card);
    if (notices) {
      card.append(notices);
      new MutationObserver(() => connFit(card)).observe(notices, { childList: true, subtree: true, characterData: true });
    }
    connFit(card);
    return card;
  }
  { const init = () => { const stage = connStage(); if (stage) connCard(stage); };
    if (document.readyState === 'loading') document.addEventListener?.('DOMContentLoaded', init, { once: true }); else init(); }
  function connection(state, primary = '') {
    const stage = connStage();
    if (!stage) return;
    const card = connCard(stage), rows = card.querySelector('.live-conn__rows');
    const row = (key) => {
      let el = rows.querySelector(`.live-conn__row[data-key="${key}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'live-conn__row'; el.dataset.key = key; rows.append(el); }
      return el;
    };
    const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
    const boxOf = el => !card.querySelector('#notices > li:not([hidden])') && rows.children.length === 1 ? card : el;
    const close = (el) => {
      const target = boxOf(el);
      target.style.height = target.offsetHeight + 'px'; void target.offsetHeight;
      target.classList.add('is-closing');
      setTimeout(() => {
        if (!el.classList.contains('is-back')) { target.classList.remove('is-closing'); target.style.height = ''; return; }
        el.remove(); card.classList.remove('is-closing'); card.style.height = ''; connFit(card);
      }, 520);
    };
    let link = rows.querySelector('.live-conn__row[data-key="link"]');
    const c = state.conn || { stage: 'online' };
    document.body.classList.toggle('has-live-reading', !!c.connected);
    const primaryAt = c.homePartial ? c.shownAt : c.primaryAt;
    if (c.stage !== connNow || primaryAt !== connPrimaryAt || c.primaryPath !== connPrimaryPath) {
      connNow = c.stage;
      connPrimaryAt = primaryAt;
      connPrimaryPath = c.primaryPath;
      for (const hook of pillHooks) hook(c);
    }
    clearTimeout(connWaitTick); connWaitTick = 0; connWaitRun = null;
    if (primary) { bannerRead = state; bannerName = primary === true ? '实况' : primary; }
    const pending = bannerRead && bannerRead.data == null && !bannerRead.publicPaused && !c.homePublication && !c.readMissing &&
      !bannerRead.meta?.publicationRevoked && !bannerRead.meta?.withdrawn &&
      !['lost', 'off', 'paused'].includes(c.stage) && (c.stage === 'loading' || c.stage === 'retrying' || bannerRead.readFailed);
    if (bannerRead?.data != null) connWaitBorn = undefined;
    if (pending || c.homePublication || ['loading', 'retrying', 'lost', 'off'].includes(c.stage)) {
      clearTimeout(connBack); connBack = 0;
      if (!link) {
        link = row('link');
        link.innerHTML = '<span class="live-conn__lamp" aria-hidden="true"></span><span class="live-conn__say"><b></b><span class="live-conn__at"></span></span>';
        rows.prepend(link);
      }
      for (const el of [card, link]) { el.classList.remove('is-closing'); el.style.height = ''; }
      link.classList.remove('is-back');
      link.dataset.stage = c.homePublication ? 'publication' : pending ? bannerRead.readFailed ? 'retrying' : 'loading' : c.stage;
      const say = link.querySelector('b');
      if (pending) {
        connWaitBorn ??= waitNow();
        link.classList.add('is-reading-live');
        if (!say.firstElementChild?.querySelector('.wait__tail')) say.innerHTML =
          '<span class="wait wait--ribbon">' + waitLamp + '<span class="wait__words"><span class="wait__say"></span><small class="wait__tail" hidden>不用刷新，读到了自动补上</small></span>' + waitTrack + '</span>';
        const wait = say.firstElementChild, bar = wait.querySelector('.wait__track > i');
        const tick = () => {
          clearTimeout(connWaitTick); connWaitTick = 0;
          if (link.isConnected === false || !link.classList.contains('is-reading-live')) { connWaitRun = null; return; }
          const age = Math.max(0, waitNow() - connWaitBorn), left = bannerRead.readFailed ? waitLeft(bannerRead.nextAt) : 0;
          const long = age >= WAIT_LONG && !!bannerRead.readFailed;
          wait.dataset.mode = left ? long ? 'long' : 'retry' : bannerRead.readFailed ? long ? 'long-again' : 'again' : 'read';
          const text = lineSay(bannerName, bannerRead.readFailed, left, age);
          put(wait.querySelector('.wait__say'), left ? text + ' · ' + againSay(bannerRead.nextAt) : text);
          wait.querySelector('.wait__tail').hidden = !long;
          if (left && bar.dataset.until !== bannerRead.nextAt) {
            bar.dataset.until = bannerRead.nextAt;
            bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth;
            bar.style.transition = 'width ' + (Date.parse(bannerRead.nextAt) - Date.now()) + 'ms linear'; bar.style.width = '100%';
          } else if (!left && bar.dataset.until) { delete bar.dataset.until; bar.removeAttribute('style'); }
          if (!pageHidden()) connWaitTick = setTimeout(tick, left ? waitTick(bannerRead.nextAt) : 1000);
        };
        connWaitRun = tick;
        tick();
      } else {
        link.classList.remove('is-reading-live');
        if (c.homePublication && say.dataset.rawSay !== c.say) {
          say.dataset.rawSay = c.say;
          say.innerHTML = esc(c.say).replace(/访客版|补上。/g, '<span class="live-unit">$&</span>');
        } else if (['lost', 'off'].includes(c.stage) && say.dataset.rawSay !== c.say) {
          say.dataset.rawSay = c.say;
          const raw = String(c.say || '').trim();
          const m = raw.match(/^(.*?)(?: · ([^，·]+?起离线))?(?:(?:，\s*|\s*·\s*)((?:这是 |部分卡片|暂无可用|这页的数据|本人数据)[\s\S]*))?$/);
          if (m && m[1]) {
            const [, head, since, rest] = m;
            const headHtml = '<span class="live-conn__head"><span class="live-conn__title">' + esc(head.trim()) + '</span>'
              + (since ? '<span class="live-conn__since">' + esc(since.trim()) + '</span>' : '') + '</span>';
            const subHtml = rest ? '<span class="live-conn__sub">' + esc(rest.trim()).replace(/这是 (?:(?:\d{4}-)?\d{1,2}-\d{1,2} )?\d{2}:\d{2} 的(?:公开备用)?数据(?= · |$)/, '<span class="live-conn__data">$&</span>') + '</span>' : '';
            say.innerHTML = headHtml + subHtml;
          } else {
            say.innerHTML = esc(raw).replace(/这是 (?:(?:\d{4}-)?\d{1,2}-\d{1,2} )?\d{2}:\d{2} 的(?:公开备用)?数据(?= · |$)/, '<span class="live-conn__data">$&</span>');
          }
        } else if (c.say === '加载中') {
          delete say.dataset.rawSay;
          link.classList.add('is-reading-live');
          if (!say.firstElementChild?.matches('.wait')) say.innerHTML =
            '<span class="wait wait--ribbon" data-mode="read">' + waitLamp + esc(lineSay(bannerName, false, false, 0)) + waitTrack + '</span>';
        } else if (!c.homePublication && !['lost', 'off'].includes(c.stage)) {
          delete say.dataset.rawSay;
          put(say, c.say);
        }
      }
      put(link.querySelector('.live-conn__at'), '');
    } else if (link?.dataset.stage === 'loading') {
      // 实况首页首次到数时由 l1.js 收（connection.leave），跟下面的卡一起平滑走；别的页照旧当场收。
      if (!connection.leave) link.remove();
      else if (!link.classList.contains('is-back')) {
        link.classList.add('is-back');
        connection.leave(boxOf(link), () => { if (link.classList.contains('is-back')) { link.remove(); connFit(card); } });
      }
    } else if (link && !link.classList.contains('is-back')) {
      const refreshed = ['retrying', 'publication'].includes(link.dataset.stage);
      link.classList.remove('is-reading-live');
      link.classList.add('is-back');
      link.dataset.stage = 'back';
      const upTo = c.shownAt;
      put(link.querySelector('b'), refreshed ? '已刷新' : '已连上');
      put(link.querySelector('.live-conn__at'), upTo ? ` · 数据已更新到 ${c.shownAtText || cutoffStamp(upTo)}` : '');
      connBack = setTimeout(() => { connBack = 0; if (link.isConnected && link.classList.contains('is-back')) close(link); }, 2000);
    }
    const pair = state.publicPaused ? '' : state.pairNotice || '';
    const pairRow = rows.querySelector('.live-conn__row[data-key="pair"]');
    if (pair) put(row('pair'), pair);
    else pairRow?.remove();
    connFit(card);
  }

  function publicPause(on, message) {
    const stage = document.querySelector('body.page--live main.stage');
    if (!stage) return;
    root.classList.toggle('live-public-paused', on);
    if (!on) {
      stage.querySelectorAll('.live-pause-text,.live-pause-fallback').forEach(el => el.remove());
      stage.querySelectorAll('[data-live-pause-frame]').forEach(el => el.removeAttribute('data-live-pause-frame'));
      stage.inert = false;
      return;
    }
    stage.inert = true;
    window.TrustModal?.hide();
    const selector = '.card,.grp,.book-group,.lb-card';
    const frames = [...stage.querySelectorAll(selector)].filter(el => el.getClientRects().length && !el.parentElement.closest(selector));
    if (!frames.length) {
      const frame = document.createElement('section');
      frame.className = 'card glass live-pause-fallback';
      stage.append(frame);
      frames.push(frame);
    }
    for (const frame of frames) {
      frame.setAttribute('data-live-pause-frame', '');
      const text = document.createElement('p');
      text.className = 'live-pause-text';
      text.textContent = message;
      frame.prepend(text);
    }
  }

  // —— 页眉右边：几点读到、〔问情况〕 ——
  // 上次就缺的格子仍在等这一轮，旧稿里的失败提示先让位给等数细条。
  let pendingFields;
  function showPendingFields() {
    const stage = document.querySelector('#stage, main.stage, #tp-root');
    if (!stage) return;
    if (!window.Live?.previousAt?.()) {
      pendingFields?.disconnect();
      pendingFields = null;
      for (const span of stage.querySelectorAll('[data-prior-gap]')) span.replaceWith(span.dataset.priorGap);
      return;
    }
    const gap = /(?:这次|暂时|还)?(?:没读到|未记录|还没收到数据|加载中|读不到)/;
    function mark(node) {
      if (node.nodeType !== Node.TEXT_NODE || !node.parentElement || !gap.test(node.data) ||
          node.parentElement.closest('[data-prior-gap],.wait,svg,script,style,.row--chat,#needs .row')) return;
      const span = document.createElement('span');
      span.dataset.priorGap = node.data;
      for (const field of node.data.split(/([，。；、·])/)) {
        if (!gap.test(field)) { span.append(field); continue; }
        const before = field.slice(0, field.search(gap));
        if (before) span.append(before, ' ');
        span.insertAdjacentHTML('beforeend', waitCell(waitWord));
      }
      node.replaceWith(span);
    }
    function scan(node) {
      if (node.nodeType === Node.TEXT_NODE) return mark(node);
      if (node.nodeType !== Node.ELEMENT_NODE || !gap.test(node.textContent)) return;
      const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walk.nextNode()) if (gap.test(walk.currentNode.data)) nodes.push(walk.currentNode);
      nodes.forEach(mark);
    }
    pendingFields = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') mark(record.target);
        else record.addedNodes.forEach(scan);
      }
    });
    scan(stage);
    pendingFields.observe(stage, { childList: true, subtree: true, characterData: true });
  }
  function topbar({ ask, readPrimary }) {
    const group = document.querySelector('.topbar__group--right');
    if (!group) return null;
    if (!group.querySelector('.live-at')) group.insertAdjacentHTML('afterbegin',
      '<button class="pill live-at" type="button" aria-live="polite" title="点一下重读"></button>' +
      '<button class="pill live-ask" type="button">问情况</button>');
    const at = group.querySelector('.live-at');
    const askBtn = group.querySelector('.live-ask');
    at.disabled = askBtn.disabled = false;
    const pageTitle = document.title || '实况';
    const pendingLabel = '正在读';
    let label = pendingLabel, readingLabel = '', busy = false, paused = false, disconnected = false, last = null, countdown;
    let readingAt = null, readingPath, result = '', resultLabel = '', resultTimer;
    let detail = '', baseTitle = '点一下重读';
    const clearResult = () => {
      if (detail) at.title = baseTitle;
      clearTimeout(resultTimer); result = resultLabel = detail = '';
    };
    function pendingText() {
      const emptyWait = !disconnected && !paused && !last?.data && /^(加载中|正在重试)$/.test(label);
      const left = (last?.readFailed || emptyWait) && !disconnected && !paused && last.meta?.source !== 'fixture' && waitLeft(last.nextAt);
      if (emptyWait && !left) return '';
      if (!left) return last?.readFailed && !readingLabel && !disconnected && !paused && label === pendingLabel ? '正在再读' : label;
      return againSay(last.nextAt);
    }
    function updatePending(fade = false) {
      clearTimeout(countdown);
      if (result && !busy) { show(resultLabel, false, result); return; }
      const text = pendingText();
      if (!busy) show(text, fade && text === label);
      if (/秒后再读$| 再读$/.test(text)) countdown = setTimeout(updatePending, waitTick(last.nextAt));
    }
    let previewTimer, previewLate = false;
    const show = (text, fade = true, result = '') => {
      const previousAt = window.Live?.previousAt?.();
      const partial = window.Live?.previousParts?.();
      const previewing = (previousAt || partial) && !busy && !paused && !disconnected && !result;
      at.classList.toggle('has-previous', !!previewing);
      if (!previousAt && !partial) {
        clearTimeout(previewTimer); previewTimer = null; previewLate = false;
      } else if (previewing) {
        previewTimer ??= setTimeout(() => { previewLate = true; updatePending(); }, 30000);
        if (previousAt) {
          const prevDay = new Date(Date.parse(previousAt) + 8 * 3600000).toISOString().slice(0, 10);
          const nowDay = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
          const stamp = prevDay === nowDay ? time(previousAt)
            : (prevDay.slice(0, 4) !== nowDay.slice(0, 4) ? prevDay : date(previousAt)) + ' ' + time(previousAt);
          text = Date.now() - Date.parse(previousAt) > 15 * 60000
            ? `缓存 ${stamp}${previewLate ? '' : ' · 补新中'}` : stamp + ' 读到';
        }
        if (previewLate) text = [text, previousAt ? '还没等到新数' : '部分读数还没更新'].filter(Boolean).join(' · ');
      }
      at.classList.toggle('is-pending-read', !result && !paused && text === pendingLabel);
      at.classList.toggle('has-refresh-result', !!result);
      if (result && detail) at.title = detail;
      const words = result ? [text, detail || result].filter(Boolean).join(' · ') : text;
      at.setAttribute('aria-label', words || at.title);
      const suffix = result ? `${text ? ' · ' : ''}<span class="live-refresh-result${result === '有新数' ? ' has-new-reading' : ''}">${esc(result)}</span>` : '';
      const message = esc(text);
      html(at, paused ? esc(text) : `<span class="live-refresh-icon" aria-hidden="true">${CONN_ICON}</span><span class="live-refresh-text">${message}${suffix}</span>`, fade);
    };
    window.addEventListener('live-previous', () => {
      updatePending();
      showPendingFields();
    });
    show(label, false);
    at.addEventListener('click', async () => {
      if (busy) return;
      clearResult();
      const before = Date.parse(readingAt), manual = !paused, audience = last?.viewer?.kind;
      const restoreDisclosures = rememberRefreshDisclosures();
      busy = true;
      at.setAttribute('aria-busy', 'true');
      const reconnect = manual && disconnected;
      if (reconnect && !homePath) {
        at.classList.add('is-reconnecting');
        show(readingLabel || '正在重连');
        if (readingLabel) at.setAttribute('aria-label', `正在重连，${readingLabel}`);
        try { await window.Live.reconnectMain(); }
        finally {
          restoreDisclosures();
          busy = false;
          at.classList.remove('is-reconnecting');
          at.removeAttribute('aria-busy');
          updatePending(true);
        }
        return;
      }
      let hint;
      if (manual && homePath) {
        show('', false);
        hint = document.createElement('span');
        hint.className = 'home-read';
        hint.textContent = reconnect ? '重连中' : '重读中';
        at.append(hint);
      }
      if (manual) at.setAttribute('aria-label', reconnect ? '正在重连' : '正在重读');
      at.querySelector('.live-refresh-text')?.classList.remove('is-swapped');
      at.classList.add('is-refreshing');
      const started = performance.now();
      const shrink = ms('--live-at-slide', '760ms') * speed(), turn = ms('--live-at-turn', '1100ms') * speed();
      let summary, finishedAt, finishedPath, finishedLabel;
      try {
        summary = await (reconnect ? window.Live.reconnectMain() : window.Live.refresh(false, true));
        finishedAt = readingAt;
        finishedPath = readingPath;
        finishedLabel = readingLabel;
      }
      finally {
        restoreDisclosures();
        const elapsed = performance.now() - started;
        const wait = shrink + Math.max(1, Math.ceil((elapsed - shrink) / turn)) * turn - elapsed;
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
        hint?.remove();
        busy = false;
        if (manual && homePath && (reconnect || disconnected || !summary) && !paused && !summary?.homeWithdrawn &&
            !last?.meta?.publicationRevoked && !last?.meta?.withdrawn) {
          resultLabel = disconnected ? label : readingLabel;
          result = disconnected || !summary?.ok || !finishedAt || last?.readFailed || last?.warming ? '这次没读到'
            : !Number.isFinite(before) || Date.parse(finishedAt) > before ? '有新数' : '数没变';
        } else if (manual && summary?.readings && !summary.homeWithdrawn && !paused && !disconnected && !last?.meta?.publicationRevoked &&
            (!readPrimary || readingAt) &&
            (!audience || audience === last?.viewer?.kind)) {
          const newer = (!Number.isFinite(before) || Date.parse(finishedAt) > before) &&
            summary.readings.some(r => r.at === finishedAt && r.path === finishedPath);
          // 按停转时的实际结果说，不为分表延长转圈。
          const parts = summary.parts || [];
          const missed = summary.missed + parts.filter(p => p.missed).length;
          result = missed ? `${missed} 块没读到` : newer || parts.some(p => p.changed) ? '有新数' : '数没变';
          if (summary.homeMiss) {
            const { cards, all, kept } = summary.homeMiss;
            const first = cards.length > 1 ? `${cards[0]}等 ${cards.length} 张卡` : cards[0];
            result = all ? (kept ? '这次没读到，保留上次内容' : '这次没读到')
              : first ? `${first}没读到` : '这次没读到';
            if (cards.length > 1) detail = cards.join('、') +
              (kept ? '这次没读到，保留上次内容' : '没读到');
          }
          resultLabel = finishedLabel;
        }
        if (result) resultTimer = setTimeout(() => { clearResult(); updatePending(); }, 5000);
        updatePending(); // 展开时只用按钮自己的淡入，让图标先让开。
        at.classList.remove('is-refreshing');
        at.removeAttribute('aria-busy');
      }
    });
    askBtn.addEventListener('click', async (e) => {
      if (guard(e)) return;
      const text = ask();
      if (text) flash(askBtn, (await copy(text)) ? '已复制' : '没复制成');
    });
    const api = {
      // 重连的结果只用主读口的状态，时刻取页面实际拿到的读数。
      set(state) {
        last = state;
        const nextViewer = state.viewer?.kind === 'public' ? 'public' : 'owner';
        if (viewer !== nextViewer) {
          readingAt = null;
          label = pendingLabel;
          clearResult();
          viewer = nextViewer;
          queueReceipts();
        }
        if (viewer === 'owner') queueMicrotask(resumeItemWrites);   // M945：回到页面接着查上回没回结果的办理
        root.dataset.liveViewer = viewer;
        if (paused && !state.publicPaused) {
          label = pendingLabel;
          at.removeAttribute('aria-label');
          if (document.title === '实况暂时不公开 · 实况') document.title = pageTitle;
        }
        paused = !!state.publicPaused;
        if (paused) {
          readingAt = null;
          clearResult();
          readingLabel = '';
          label = state.text;
          document.title = `${label} · 实况`;
          at.title = '点一下重读';
          updatePending(true);
          return;
        }
        const stage = state.conn?.stage;
        const wasDisconnected = disconnected;
        disconnected = stage ? stage === 'lost' || stage === 'off' : !!state.offline;
        if (disconnected && !wasDisconnected || state.meta?.publicationRevoked || state.meta?.withdrawn) clearResult();
        const incomplete = !disconnected && !paused && state.meta?.source !== 'fixture' &&
          !state.meta?.publicationRevoked && !state.meta?.withdrawn ? state.conn?.homeIncomplete : null;
        const incompleteCards = incomplete?.cards || [];
        const incompleteText = incomplete ? (incompleteCards.length ? `${incompleteCards.length} 张卡未齐` : '部分未齐') : '';
        const incompleteTitle = incomplete ? (incompleteCards.length ? `${incompleteCards.join('、')}暂未读齐 · 点一下重读` : '首页部分读数暂未齐 · 点一下重读') : '';
        const revoked = !disconnected && state.meta?.publicationRevoked;
        const homeSummary = revoked && state.conn?.homePublication;
        baseTitle = disconnected ? '点一下重连' : revoked && !homeSummary ? '这块正在更新访客版，稍后自动补上 · 点一下重读' : incompleteTitle || '点一下重读';
        if (!result) at.title = baseTitle;
        const primary = Object.hasOwn(state.conn || {}, 'primaryAt');
        // 对话页可能还在合并刷新，按已经画出的那份报时，撤回时也同步清空。
        const shown = readPrimary?.(nextViewer);
        if (shown && !shown.at) clearResult();
        const stamp = shown ? shown.at : primary ? state.conn.primaryAt : Object.hasOwn(state, 'readingAt') ? state.readingAt : state.shownAt;
        if (stamp) readingPath = shown ? shown.path : primary ? state.conn.primaryPath : state.readingPath;
        readingAt = stamp || (!shown && state.data && !state.meta?.withdrawn && !state.meta?.publicationRevoked ? readingAt : null);
        const atText = readingAt ? `${window.Live?.detailReadTime?.(readingPath, readingAt, disconnected || state.meta?.source === 'fallback') || cutoffStamp(readingAt)} 读到` : '';
        readingLabel = atText && state.atLabel ? `${state.atLabel} ${atText}` : atText;
        const readyLabel = readingLabel ? (incompleteText ? `${readingLabel} · ${incompleteText}` : readingLabel) : '';
        const retry = state.meta?.source !== 'fixture' && stage === 'retrying';
        label = stage === 'off' ? '关机了' : disconnected ? '连不上'
          : homeSummary ? pendingLabel : revoked ? '访客版更新中'
          : state.meta?.source === 'fixture' ? `示意数${atText ? ` · ${atText}` : ''}`
          : readyLabel || (retry || stage === 'loading' ? (state.conn?.badge === '连不上' ? state.conn.badge : pendingLabel)
            : state.conn?.homePartial ? '已连上' : state.phase === 'none' ? (state.meta?.status >= 400 && state.text || collectionText())
            : state.phase === 'ready' && !state.conn?.primaryPending ? '刷新' : pendingLabel);
        at.classList.toggle('is-retrying', retry || !!state.readFailed && !disconnected && state.meta?.source !== 'fixture');
        updatePending(true);
      },
    };
    pillHooks.add(c => { if (last && !paused) api.set({ ...last, conn: c }); });
    onBeijingDayChange(() => { if (last && !paused) api.set(last); });
    return api;
  }

  // —— 动 ——
  let chartMotionSpeed, chartPace;
  const chartSwaps = new WeakMap();
  function chartReadings(draw) {
    if (chartMotionSpeed !== undefined) return draw();
    // 和全站动效一样，开页取一次速度。读计算样式会让浏览器立刻结算刚改过的读数。
    chartMotionSpeed = chartPace ??= speed();
    try { return draw(); }
    finally { chartMotionSpeed = undefined; }
  }
  function swapped(el) {
    const current = chartSwaps.get(el);
    if (chartMotionSpeed !== undefined) {
      // 同 live-swap 的起止透明度和时长，用动画对象重播，不读 offsetWidth。
      el.classList.remove('is-swapped');
      if (current?.playState === 'running') return;
      chartSwaps.set(el, el.animate({ opacity: [.15, 1] }, { duration: 200 * chartMotionSpeed, easing: 'ease' }));
      return;
    }
    current?.cancel();
    el.classList.remove('is-swapped');
    void el.offsetWidth;
    el.classList.add('is-swapped');
  }
  // 数变了：只有一个数不一样、别的字都一样时，从旧数走到新数（600 毫秒，--mo-out），不淡换；
  // 钟点、日期、补零的数（04:09、11-15）不走，照旧淡换。
  const NUM = /-?\d+(?:\.\d+)?/g;
  function count(node, from, to) {
    if (/\d[:\-/]\d/.test(from + ' ' + to)) return false;
    const a = from.match(NUM), b = to.match(NUM);
    if (!a || !b || a.length !== b.length || from.replace(NUM, '#') !== to.replace(NUM, '#')) return false;
    const diff = a.map((v, i) => (v !== b[i] ? i : -1)).filter(i => i >= 0);
    if (diff.length !== 1) return false;
    const i = diff[0], v0 = parseFloat(a[i]), v1 = parseFloat(b[i]);
    if (!Number.isFinite(v0) || !Number.isFinite(v1) || /^-?0\d/.test(a[i]) || /^-?0\d/.test(b[i])) return false;
    const dec = Math.max((a[i].split('.')[1] || '').length, (b[i].split('.')[1] || '').length);
    const parts = to.split(NUM);
    const text = (v) => parts.map((p, k) => p + (k < b.length ? (k === i ? v.toFixed(dec) : b[k]) : '')).join('');
    const dur = 600 * (chartMotionSpeed ?? speed()), t0 = performance.now();
    const tick = now => {
      // requestAnimationFrame 同一帧的时标可能比本次调用 performance.now() 更早。
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      const next = p < 1 ? text(v0 + (v1 - v0) * e) : to;
      if (node.textContent !== next) node.textContent = next;
      if (p < 1) node._count = requestAnimationFrame(tick);
    };
    node._count = requestAnimationFrame(tick);
    return true;
  }
  // 读数位置只给等数文字换字号。有数的同格原样保留。
  const valueSlot = '.b2-stat > b,.b2-stored-total > strong,.b2-module-number,.b2-bar > b,' +
    '.grp__fv,.chart__val > b,.vz-reading__value,.vz-fig__v,.vz-chip-cell__v,.vz-rank__v,.vz-legend__big,.pj-fig__v,.pj-cell__v,.lbp-stat > b,' +
    '.kv__row > dd,.b6-big strong,.b6-metrics b,.b6-ledger-top strong,.tp-big,.tp-mid,.backup-summary :is(b,small),' +
    '.laptop-metrics strong,.task-stat dd,.automation-stats dd,.aw-stats dd,.aw-results dd,.fe-l3b-stats dd,' +
    '.hero__count,.lb-card__count,.pz-count,.ag-mbig b,.cl-big,.use-focus-total,.year-sum__v';
  const waitValueText = /待补读数|没读到|等待读数|这块没存下来|还在采集|^\s*(?:加载中|正在重试|\d+ 秒后再读|\d\d:\d\d 再读)\s*$/;
  function markWaitValues(root, host) {
    const values = [...root.querySelectorAll(valueSlot)].reverse();
    if (host.matches?.(valueSlot)) values.push(root);
    let changed = false;
    for (const value of values) {
      const label = value.textContent.trim();
      const lead = label.replace(/(?:\d+ 秒后再读|\d\d:\d\d 再读)$/, '');
      if (value.querySelector('.wait-value') || /^(?:(?:至少|约|上次)\s*)?[+−-]?\d/.test(lead)) continue;
      if (!waitValueText.test(label) && (!value.querySelector('.wait__again,.wait__left') || /\d/.test(lead))) continue;
      const status = document.createElement('span');
      status.className = 'wait-value';
      const plainRetry = /^(待补读数|[^·]{0,40}没读到)\s*(·\s*(?:\d+ 秒后再读|\d\d:\d\d 再读))$/.exec(label);
      if (plainRetry && !value.querySelector('.wait__again,.live-mark,a')) {
        const retry = document.createElement('span');
        retry.className = 'wait__again';
        retry.textContent = plainRetry[2];
        status.append(plainRetry[1] + ' ', retry);
      } else status.append(...value.childNodes);
      value.replaceChildren(status);
      changed = true;
    }
    return changed;
  }
  // 换内容：一样就不动；不一样就换掉并淡换（第一次画不淡换）。'opacity' 直接显示目标值，再淡换。
  function html(el, next, fade = true) {
    if (el._html === next) return false;
    const first = el._html === undefined;
    const template = document.createElement('template');
    template.innerHTML = next;
    let cellsChanged = false;
    // 实况各页（项目详情也算）经这里画的字：等数记号一律换成共用细条，句尾带记号的前半照写。
    if (typeof next === 'string' && /加载中|正在重试/.test(next) && document.body?.matches?.('.page--live')) {
      const narrow = el.matches?.('#laptop-state,#laptop-hardware,#laptop-system');
      const parts = narrow ? template.content.textContent.split('·').map(s => s.trim()) : [];
      if (narrow && parts.every(s => smallWaitWords.test(s))) {
        template.innerHTML = waitCell(parts.find(s => s.startsWith(againWord)) || parts[0], '笔记本读数');
        cellsChanged = true;
      } else if (paintWaitWords(template.content)) cellsChanged = true;
    }
    // 状态句里带着“几秒后再读”记号的（LiveWait.againMark），换成会走字的倒数。
    if (hasAgainMark(next) && paintAgainMarks(template.content)) cellsChanged = true;
    if ((cellsChanged || waitValueText.test(next) || /wait__(again|left)|加载中|正在重试/.test(next)) &&
        markWaitValues(template.content, el)) cellsChanged = true;
    function patch(parent, target) {
      const old = [...parent.childNodes].filter(n => !n.classList?.contains('row__detail') && !n.classList?.contains('row__receipt') && !n.classList?.contains('live-fallback-note'));
      const fresh = [...target.childNodes];
      fresh.forEach((n, i) => {
        const was = old[i];
        if (!was) { parent.append(n.cloneNode(true)); return; }
        if (was.nodeType !== n.nodeType || was.nodeName !== n.nodeName) { was.replaceWith(n.cloneNode(true)); return; }
        if (n.nodeType === Node.TEXT_NODE) {
          cancelAnimationFrame(was._count);
          if (was.textContent !== n.textContent) {
            const animate = fade && !first && !was.parentElement.closest('[data-steady]');
            const counted = animate && fade !== 'opacity' && count(was, was.textContent, n.textContent);
            if (!counted) { was.textContent = n.textContent; if (animate) swapped(was.parentElement); }
          }
        } else if (n.nodeType === Node.ELEMENT_NODE) {
          for (const a of [...was.attributes]) if (!n.hasAttribute(a.name) && a.name !== 'aria-expanded') was.removeAttribute(a.name);
          for (const a of n.attributes) if (a.name !== 'aria-expanded' && was.getAttribute(a.name) !== a.value) was.setAttribute(a.name, a.value + (a.name === 'class' && was.classList.contains('notice-target') ? ' notice-target' : ''));
          patch(was, n);
        }
      });
      old.slice(fresh.length).forEach(n => n.remove());
    }
    if (first) {
      el.innerHTML = cellsChanged ? template.innerHTML : next;
      showDeviceNames(el);
    } else {
      showDeviceNames(template.content);
      patch(el, template.content);
    }
    el._html = next;
    if (next.includes('data-fold-count=')) fitNativeFolds(el);
    return true;
  }

  const ms = (name, fallback) => {
    const v = cssVar(name, fallback);
    return parseFloat(v) * (/ms$/.test(v) ? 1 : 1000);
  };

  // 列表按条目编号更新：没变的不动；变了的原地淡换；新来的先撑开位置再落下淡入；下去的淡出、下面的合拢
  function list(ul, rows, { animate = true, format, keepRank = true } = {}) {
    if (offline()) {
      animate = false;
      if (ul.id === 'notices') rows = rows.filter(r => !/电脑(?:自 |不在线)|连不上(?:电脑|实况服务)|实况服务暂不可用|当前设备未连接网络|本人实况正在重试/.test(r.html));
    }
    const old = new Map();
    for (const li of ul.children) if (li.dataset.key && !li.classList.contains('notification-record')) old.set(li.dataset.key, li);
    const k = speed(), positions = new Map([...old.values()].map(li => [li, li.getBoundingClientRect().top]));
    // 默认保留正在读的条目的原顺位，严格按时间排的名单只保留原节点。
    if (keepRank) {
      rows = [...rows];
      [...old.values()].forEach((li, i) => {
        if (!li.matches('.is-expanded,:hover,:focus-within')) return;
        const at = rows.findIndex(r => r.key === li.dataset.key);
        if (at >= 0 && at !== i) rows.splice(Math.min(i, rows.length - 1), 0, rows.splice(at, 1)[0]);
      });
    }
    let prev = null;
    for (const r of rows) {
      const content = format ? format(r.html) : r.html;
      let li = old.get(r.key);
      if (li) {
        old.delete(r.key);
        li.className = r.cls + (li.classList.contains('is-expanded') ? ' is-expanded' : '') + (li.classList.contains('notice-target') ? ' notice-target' : '');
        html(li, content, animate);
      } else {
        li = document.createElement('li');
        li.className = r.cls;
        li.dataset.key = r.key;
        html(li, content, false);
        if (animate && r.enter !== false && ul.isConnected && ul.children.length) enter(li, k);
      }
      let at = prev ? prev.nextElementSibling : ul.firstElementChild;
      while (at && at.classList.contains('is-leaving')) at = at.nextElementSibling;
      if (at !== li) ul.insertBefore(li, at);
      prev = li;
    }
    if (animate) for (const [li, top] of positions) {
      if (old.has(li.dataset.key)) continue;
      const dy = top - li.getBoundingClientRect().top;
      if (dy) li.animate({ transform: [`translateY(${dy}px)`, 'translateY(0)'] }, { duration: Math.min(400, 220 + Math.abs(dy) / 4) * k, easing: cssVar('--mo-move', 'ease') });
    }
    for (const li of old.values()) {
      if (!animate || !ul.isConnected || !ul.getClientRects?.().length) { li.remove(); continue; }
      li.classList.add('is-leaving');
      delete li.dataset.key;
      leave(li, k);
    }
  }

  // 更新期间锁住眼前的那行；高度动画完成后也不会把它推走。
  // 页面自己要落到某处（从别页点“看等你的事”这类落点）时先 anchor.stop()，还在锁的旧行不再把页面拉回去。
  const readingViewport = () => `${window.innerWidth}/${window.devicePixelRatio}`;
  let anchorRun = 0;
  let foldRoom;
  function releaseFoldRoom() {
    const page = document.scrollingElement;
    if (page.scrollTop > Math.max(0, page.scrollHeight - page.clientHeight - foldRoom.offsetHeight)) return;
    foldRoom.remove(); foldRoom = null;
    window.removeEventListener('scroll', releaseFoldRoom);
  }
  function keepPageEnd(y) {
    const page = document.scrollingElement;
    const extra = Math.ceil(y + page.clientHeight - page.scrollHeight);
    if (extra <= 0) return;
    // 收起后文档可能太短，浏览器会把滚动位置夹到新页尾。只补这一段，往回滚就撤。
    if (!foldRoom) {
      foldRoom = document.createElement('div');
      foldRoom.setAttribute('aria-hidden', 'true');
      document.body.append(foldRoom);
      window.addEventListener('scroll', releaseFoldRoom, { passive: true });
    }
    foldRoom.style.height = `${foldRoom.offsetHeight + extra}px`;
  }
  function holdAnchor(element, top, folding = false) {
    const end = performance.now() + 1000 * speed(), run = anchorRun, viewport = readingViewport();
    const events = folding ? ['wheel', 'touchstart', 'pointerdown', 'keydown'] : ['wheel'];
    let cancelled = false;
    const stop = () => { for (const name of events) window.removeEventListener(name, stop, folding); cancelled = true; };
    for (const name of events) window.addEventListener(name, stop, { capture: folding, passive: true });
    function hold() {
      const el = element();
      if (cancelled || run !== anchorRun || viewport !== readingViewport() || !el?.isConnected || !el.getClientRects().length || performance.now() >= end) { stop(); return; }
      const dy = el.getBoundingClientRect().top - top;
      if (Math.abs(dy) > .5) {
        if (folding && dy > 0) keepPageEnd(scrollY + dy);
        window.scrollBy({ top: dy, behavior: folding ? 'instant' : 'auto' });
      }
      requestAnimationFrame(hold);
    }
    hold();
  }
  function anchor(update) {
    if (scrollY < 1 || restoring) { update(); return; }
    const rows = [...document.querySelectorAll('.rows > [data-key]')];
    const visible = rows.filter(el => { const r = el.getBoundingClientRect(); return r.top >= 95 && r.top < innerHeight - 30; });
    const el = visible.find(el => el.matches(':hover,:focus-within')) || visible.find(el => el.classList.contains('is-expanded')) || visible[0];
    const top = el?.getBoundingClientRect().top;
    update();
    if (el) holdAnchor(() => el, top);
  }
  anchor.stop = () => { anchorRun++; };

  // 先记屏幕位置，再收起。重画会换按钮时传查找函数；按钮消失时用本块的顶。
  function anchorFold(button, update, find = () => button, block = button.closest('section, article, li') || button.parentElement) {
    const top = button.getBoundingClientRect().top, blockTop = block?.getBoundingClientRect().top;
    const focused = document.activeElement === button;
    anchor.stop();
    const result = update();
    const again = find();
    if (again?.getClientRects().length) {
      if (focused && again !== button) again.focus({ preventScroll: true });
      holdAnchor(find, top, true);
    }
    else if (block?.getClientRects().length) holdAnchor(() => block, blockTop, true);
    return result;
  }
  const shouldFold = (count, height = Infinity, buttonHeight = 0) => count > 1 && height > buttonHeight * 1.5;
  function shouldFoldList(button, rest, count) {
    if (count <= 1) return false;
    const hidden = button.hidden;
    button.hidden = false;
    const fold = shouldFold(count, rest.offsetHeight || Infinity, button.offsetHeight);
    button.hidden = hidden;
    return fold;
  }
  const nativeFolds = new Set();
  let foldFrame;
  function fitNativeFolds(host) {
    for (const fold of host.querySelectorAll('details[data-fold-count]')) nativeFolds.add(fold);
    if (foldFrame || !nativeFolds.size) return;
    foldFrame = requestAnimationFrame(() => {
      foldFrame = 0;
      for (const fold of nativeFolds) {
        if (!fold.isConnected || !fold.getClientRects().length || fold.parentElement.closest('details:not([open]), .fold:not(.is-open)')) continue;
        const summary = fold.firstElementChild, flat = fold.hasAttribute('data-fold-flat'), wasOpen = fold.open;
        const count = Number(fold.dataset.foldCount);
        summary.hidden = false;
        const buttonHeight = summary.offsetHeight;
        fold.open = true;
        // 原生 details 的外盒可能仍是收起的高度，直接量内容行。
        const tail = [...fold.children].slice(1).map(el => el.getBoundingClientRect()).filter(rect => rect.height);
        const height = tail.length ? Math.max(...tail.map(r => r.bottom)) - Math.min(...tail.map(r => r.top)) : Infinity;
        const show = !shouldFold(count, height, buttonHeight);
        fold.toggleAttribute('data-fold-flat', show);
        fold.open = show || (!flat && wasOpen);
        summary.hidden = show;
      }
      nativeFolds.clear();
    });
  }
  window.addEventListener?.('resize', () => fitNativeFolds(document));
  document.addEventListener('toggle', e => { if (e.target.open) fitNativeFolds(e.target); }, true);
  document.addEventListener('click', e => {
    const summary = e.target.closest?.('details[open]:is([data-fold-count], [data-fold-anchor]) > summary');
    if (!summary || e.defaultPrevented || e.target.closest('a, button, input')) return;
    e.preventDefault();
    anchorFold(summary, () => { summary.parentElement.open = false; });
  });
  function enter(li, k) {
    requestAnimationFrame(() => {
      const h = li.offsetHeight;
      li.animate({ height: ['0px', `${h}px`], paddingTop: ['0px', getComputedStyle(li).paddingTop], paddingBottom: ['0px', getComputedStyle(li).paddingBottom] },
        { duration: 220 * k, easing: cssVar('--mo-move', 'ease') });
      li.animate({ opacity: [0, 0, 1], translate: ['0 -8px', '0 -8px', '0 0'], offset: [0, .27, 1] },
        { duration: (220 + 600) * k, easing: cssVar('--mo-out', 'ease') });
    });
  }
  function leave(li, k) {
    li.style.overflow = 'hidden';
    const fade = li.animate({ opacity: [1, 0] }, { duration: 180 * k, easing: cssVar('--mo-in', 'ease'), fill: 'forwards' });
    fade.finished.then(() => {
      const h = li.offsetHeight;
      li.animate({ height: [`${h}px`, '0px'], paddingTop: [getComputedStyle(li).paddingTop, '0px'], paddingBottom: [getComputedStyle(li).paddingBottom, '0px'] },
        { duration: 220 * k, easing: cssVar('--mo-move', 'ease'), fill: 'forwards' }).finished.then(() => li.remove()).catch(() => li.remove());
    }).catch(() => li.remove());
  }

  // 展开、翻更多都是阅读，默认向所有访客开放；复制和直接打开由 actions 自己拦。
  // load 只在第一次打开时调（二级的数点开才取）。
  const folds = new Map();
  const navigationType = window.performance?.getEntriesByType?.('navigation')[0]?.type;
  const savedPosition = window.history?.state?.liveUI;
  const headerReload = (navigationType === 'reload' || !!window.LiveView?.switched) && Date.now() - savedPosition?.headerReload < 20000;
  const returned = navigationType === 'back_forward' || headerReload ? savedPosition : null;
  const carriedDisclosures = new Set(headerReload ? returned.disclosures : []);
  const homePath = /^\/live(?:\/(?:index\.html)?)?$/.test(window.location?.pathname || '');
  let departingCard, restoring = false, reloadAt = 0, switched;
  let pendingPosition = headerReload ? returned : null;
  // 首页按卡片偏移恢复，避免浏览器稍后把位置覆写成离开时的绝对 Y。
  if (homePath || headerReload) history.scrollRestoration = 'manual';
  function homePosition() {
    const cards = [...document.querySelectorAll('.page--live .board .card[id]')];
    const barBottom = document.getElementById('topbar')?.getBoundingClientRect().bottom || 0;
    const visible = cards.map(card => ({ key: card.id, rect: card.getBoundingClientRect() }))
      .filter(({ rect }) => rect.bottom > barBottom && rect.top < (window.visualViewport?.height || innerHeight))
      .sort((a, b) => Math.max(a.rect.top, barBottom) - Math.max(b.rect.top, barBottom) || a.rect.left - b.rect.left);
    const hit = visible.find(card => card.key === departingCard?.id) || visible[0];
    return hit && { key: hit.key, top: hit.rect.top };
  }
  // 只随这条历史记录交接阅读状态，不携带正文或续页游标。
  let listPosition;
  function rememberList(capture) {
    listPosition = capture;
    window.addEventListener('pagehide', () => { clearTimeout(scrollSave); saveFolds(); });
    return navigationType === 'back_forward' ? returned?.list : null;
  }
  function saveFolds() {
    try { history.replaceState({ ...history.state, liveUI: {
      ...(listPosition && { list: listPosition() }),
      folds: Object.fromEntries([...folds].map(([key, btn]) => [key, btn.getAttribute('aria-expanded') === 'true'])),
      // 确认中再次切版，页面还短，不能把尚未还原的阅读位置改记为页首。
      ...(switched && pendingPosition
        ? { x: pendingPosition.x, y: pendingPosition.y, homeCard: pendingPosition.homeCard }
        : { x: scrollX, y: scrollY, ...(homePath ? { homeCard: homePosition() } : {}) }),
      ...(reloadAt ? { headerReload: reloadAt, switched, disclosures: [...captureOpenDisclosures(carriedDisclosures)], batchCounts: window.LiveRoute?.batchCounts?.() } : {}),
    } }, ''); } catch { /* 不让存时仍可展开阅读。 */ }
    markLiveView();
  }
  function rememberHeaderPosition(viewSwitch, waiting) {
    if (!waiting) pendingPosition = null;
    switched = viewSwitch; reloadAt = Date.now(); saveFolds();
  }
  const readButtons = '[data-clip-for],main button[type=button][aria-expanded]:not([aria-haspopup],[data-route-act],.fin-asof)';
  const readDisclosures = 'details,' + readButtons;
  const disclosureKey = el => el.id ? `#${el.id}` : el.dataset.clipFor ? `clip:${el.dataset.clipFor}`
    : el.dataset.lastResult ? `result:${el.dataset.lastResult}` : foldKey(el);
  const isOpen = el => el.open || el.getAttribute('aria-expanded') === 'true';
  function captureOpenDisclosures(previous) {
    const open = new Set(previous);
    for (const el of document.querySelectorAll(readDisclosures)) {
      if (!el.closest('[hidden], [inert]') && isOpen(el)) open.add(disclosureKey(el));
    }
    return open;
  }
  function rememberRefreshDisclosures() {
    const opened = captureOpenDisclosures();
    const touched = new Map();
    let click, key;
    function rememberClick(e) {
      if (!e.isTrusted) return;
      const el = e.target.closest?.('details > summary, ' + readButtons);
      if (!el) return;
      const detail = el.tagName === 'SUMMARY';
      if (detail && e.target.closest('a, button, input, select, textarea')) return;
      const control = detail ? el.parentElement : el;
      click = e;
      key = disclosureKey(control);
      touched.set(key, control);
    }
    function followClick(e) {
      if (e !== click || touched.get(key).isConnected) return;
      // 有的列表点开时就会重画按钮，接着记新按钮的状态。
      const replacement = [...document.querySelectorAll(readDisclosures)].find(el => disclosureKey(el) === key);
      if (replacement) touched.set(key, replacement);
    }
    document.addEventListener('click', rememberClick, true);
    window.addEventListener('click', followClick);
    return () => {
      document.removeEventListener('click', rememberClick, true);
      window.removeEventListener('click', followClick);
      // 旧按钮即使被重画替换，也保留了最后一次操作后的状态。
      const choices = new Map([...touched].map(([key, control]) => [key, isOpen(control)]));
      if (opened.size || choices.size) restoreOpenDisclosures(opened, undefined, document, choices);
    };
  }
  function restoreOpenDisclosures(wanted, applied, host = document, choices) {
    const controls = [...host.querySelectorAll(readDisclosures)];
    if (host.matches?.(readDisclosures)) controls.unshift(host);
    for (const el of controls) {
      if (applied?.has(el) || el.closest('[hidden], [inert]')) continue;
      const key = disclosureKey(el), open = choices?.get(key) ?? wanted.has(key);
      if (!open && (!choices?.has(key) || el.hasAttribute('data-fold-flat'))) continue;
      if (el.tagName === 'DETAILS') el.open = open;
      else if (el.hasAttribute('aria-expanded') && isOpen(el) !== open) el.click();
      if (!el.isConnected || isOpen(el) === open) applied?.add(el);
    }
  }
  if (carriedDisclosures.size) {
    // 暂未画出的展开项等数据回来再恢复。本人主动点过的项按这次的操作走。
    const applied = new WeakSet();
    const watch = new MutationObserver(changes => {
      for (const target of new Set(changes.map(change => change.target))) {
        if (target.isConnected) restoreOpenDisclosures(carriedDisclosures, applied, target);
      }
    });
    watch.observe(document.querySelector('main') || document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'inert', 'aria-expanded'] });
    document.addEventListener('click', e => {
      if (!e.isTrusted) return;
      const el = e.target.closest?.('details > summary, ' + readButtons);
      if (el) carriedDisclosures.delete(disclosureKey(el.tagName === 'SUMMARY' ? el.parentElement : el));
      if (!carriedDisclosures.size) watch.disconnect();
    }, true);
    restoreOpenDisclosures(carriedDisclosures, applied);
  }
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href]');
    if (homePath) departingCard = e.target.closest('.board .card[id]');
    if (link) saveFolds();
  }, true);
  const rememberZoom = (() => {
    const main = /^\/live(?:\/|$)/.test(location.pathname) && document.querySelector('main');
    if (!main) return;
    let viewport = readingViewport(), point, frame = 0;
    function remember() {
      if (frame || restoring || viewport !== readingViewport() || point?.y === scrollY) return;
      point = scrollY <= 2 ? { id: '', y: scrollY } : null;
      if (point) return;
      const line = Math.min(128, innerHeight / 3);
      let distance = Infinity;
      for (const block of main.querySelectorAll(':is(article,section,div,ul,ol,table,details,h2,h3)[id]:not(#notices,#item-action-receipts)')) {
        const { top, bottom, width, height } = block.getBoundingClientRect();
        const gap = Math.abs(top - line);
        if (!width || height < 24 || bottom <= 64 || top >= innerHeight || gap >= distance) continue;
        point = { id: block.id, top: top * devicePixelRatio, y: scrollY };
        distance = gap;
      }
    }
    function cancel() {
      if (!frame && viewport === readingViewport()) return;
      cancelAnimationFrame(frame); frame = 0; viewport = readingViewport(); point = null;
      requestAnimationFrame(remember);
    }
    window.addEventListener('resize', () => {
      const next = readingViewport();
      if (next === viewport) return; // 只改窗口高度，不动阅读位置。
      viewport = next;
      cancelAnimationFrame(frame); frame = 0;
      const at = point, run = anchorRun, hash = location.hash;
      if (!at || restoring) { requestAnimationFrame(remember); return; }
      // 先让各页的 resize 回调排好，再按同一块的屏幕位置补一次。
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => {
        frame = 0;
        if (viewport !== readingViewport()) return;
        const block = at.id ? document.getElementById(at.id) : null;
        const rect = block?.getBoundingClientRect();
        if (!restoring && run === anchorRun && hash === location.hash && (!at.id || rect?.height)) {
          const dy = at.id ? rect.top - at.top / devicePixelRatio : -scrollY;
          if (Math.abs(dy) > 1) { anchor.stop(); window.scrollBy({ top: dy, behavior: 'instant' }); }
          point = { id: at.id, top: (block?.getBoundingClientRect().top ?? 0) * devicePixelRatio, y: scrollY };
        } else { point = null; remember(); }
      }); });
    });
    for (const type of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown', 'hashchange']) {
      window.addEventListener(type, e => {
        if ((e.type === 'wheel' && e.ctrlKey) || (e.type === 'pointermove' && !e.buttons) || (e.type === 'keydown' && !/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| |Tab|Enter)$/.test(e.key))) return;
        if (pendingPosition && (e.type === 'wheel' || !e.target.closest?.('#wly-preview-view'))) pendingPosition = null;
        cancel();
      }, { capture: true, passive: true });
    }
    window.addEventListener('pageshow', remember);
    requestAnimationFrame(remember);
    return remember;
  })();
  let scrollSave;
  window.addEventListener?.('scroll', () => {
    clearTimeout(scrollSave); scrollSave = setTimeout(() => { saveFolds(); rememberZoom?.(); }, 120);
  }, { passive: true });
  if (homePath) window.addEventListener('pagehide', () => { clearTimeout(scrollSave); saveFolds(); departingCard = null; });
  window.addEventListener?.('pageshow', e => {
    // 账本补齐续页后按原行恢复，不能再用整页的旧高度把它推开。
    if (homePath || !returned || e.persisted || !headerReload && history.state?.ledger) return;
    const back = () => window.scrollTo({ left: returned.x, top: returned.y, behavior: 'instant' });
    back();
    if (typeof ResizeObserver !== 'function') return;
    // 正文是读到数据以后才一段段长出来的：页面每变一次高就再落回原处，停稳 1.5 秒、本人自己动了或过了 8 秒就放手，列表补页可等满一笔读数；
    // 这段时间里换数据不再按可见那一行顶住位置（anchor），免得两边互相拉。
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    let settle;
    const stop = () => { restoring = false; grow.disconnect(); clearTimeout(timer); clearTimeout(settle); inputs.forEach(type => window.removeEventListener(type, stop, true)); };
    const wait = () => {
      clearTimeout(settle);
      if (!headerReload && !returned.list || Math.abs(scrollY - returned.y) <= 1) settle = setTimeout(stop, 1500);
    };
    const grow = new ResizeObserver(() => { back(); wait(); });
    const timer = setTimeout(stop, returned.list ? window.Live.readWait || 28000 : 8000);
    restoring = true;
    inputs.forEach(type => window.addEventListener(type, stop, { capture: true, passive: true }));
    grow.observe(document.body);
    wait();
  });
  // 锚点通常在读数后才出现。等目标和它上方的布局稳定，再落一次，手动阅读时立即让开。
  if (!homePath && /^\/live\//.test(window.location?.pathname || '')) {
    let cancelFragment = () => {};
    const landFragment = () => {
      cancelFragment();
      let id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
      if (!id || id.startsWith('pair=')) return;
      // 一笔读数最多等 Live.readWait（28 秒）才回，没读到约 2 秒后再读一笔；落点窗口盖住这两笔再多留一点（约 70 秒），慢回来、重读才回来的块也能落上（M1341）。
      const input = new AbortController(), start = performance.now(), expires = start + 2 * (window.Live?.readWait || 28000) + 14000;
      // 冷开时浏览器也会尝试滚到片段。先把这一次留在页顶，免得落在加载中的占位上。
      const deferNative = document.createElement('style');
      deferNative.textContent = ':target { scroll-margin-top: 1000000px !important; }';
      document.head.append(deferNative);
      let timer, frame, lastTarget, lastTop, lastHeight, stableSince, landedTop;
      cancelFragment = () => { input.abort(); clearTimeout(timer); cancelAnimationFrame(frame); deferNative.remove(); };
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide'])
        window.addEventListener(event, cancelFragment, { capture: true, passive: true, signal: input.signal });
      function check(now) {
        const target = document.getElementById(id);
        if (target) {
          if (target.childElementCount === 1 && target.firstElementChild.matches('details:not([open])'))
            target.firstElementChild.open = true;
          for (let box = target; box && box !== document.body; box = box.parentElement) {
            if (box.matches('details:not([open])')) box.open = true;
            if (box.matches('.fold:not(.is-open)')) {
              if (box._liveOpen) box._liveOpen();
              else if (box.id) document.querySelector(`button[aria-controls="${CSS.escape(box.id)}"][aria-expanded="false"]:not([hidden])`)?.click();
            }
          }
          target.querySelector('.grp__head .grp__chev[aria-expanded="false"]:not([hidden])')?.click();
        }
        const rect = target?.getBoundingClientRect(), top = rect && rect.top + scrollY;
        const visible = rect?.height > 0 && getComputedStyle(target).visibility === 'visible';
        const visibleAndLoaded = visible && document.readyState !== 'loading' && document.fonts?.status !== 'loading' &&
          !root.classList.contains('mo-vt') && !target.closest('[aria-busy="true"]');
        if (!visibleAndLoaded || target !== lastTarget || Math.abs(top - lastTop) > 1 || Math.abs(rect.height - lastHeight) > 1)
          stableSince = now;
        const quiet = now - stableSince;
        // 手机分组直达后，上方滑近才读的图会撑高页面。读完前保留落点，偏移时不再等首轮稳定时间。
        const followGroup = landedTop != null && id.startsWith('grp-') && document.body.classList.contains('page--phone');
        const loadingAbove = visibleAndLoaded && quiet >= 900 && (followGroup || now - start < 15000) &&
          [...document.querySelectorAll(followGroup ? '.grp__chapter[aria-busy="true"]' : '[aria-busy="true"]')].some(el => {
            const r = el.getBoundingClientRect();
            return r.height > 0 && r.top < (followGroup ? rect.top : rect.bottom) && !el.closest('[inert]');
          });
        const ready = visibleAndLoaded && (followGroup || quiet >= 900 && !loadingAbove);
        if (ready && (landedTop == null || Math.abs(rect.top - landedTop) > 12)) {
          deferNative.remove();
          anchor.stop();
          target.scrollIntoView({ block: 'start', behavior: 'instant' });
          landedTop = target.getBoundingClientRect().top;
          stableSince = now;
        }
        const settling = landedTop != null && now - stableSince >= 2800;
        if (now >= expires || settling && !loadingAbove) {
          cancelFragment();
        } else {
          lastTarget = target; lastTop = top; lastHeight = rect?.height;
          timer = setTimeout(() => { frame = requestAnimationFrame(check); }, 90);
        }
      }
      frame = requestAnimationFrame(check);
    };
    window.addEventListener('hashchange', landFragment);
    if (!returned && navigationType !== 'back_forward') landFragment();
  }
  function foldKey(node) {
    let key = '';
    while (node) {
      const named = node.dataset?.original || node.dataset?.key;
      key = (node.id ? `#${node.id}` : named ? `${node.tagName}[${named}]` : `${node.tagName}:${[...node.parentElement?.children || []].indexOf(node)}`) + '/' + key;
      if (node.id) break;
      node = node.parentElement;
    }
    return key;
  }
  function fold(btn, box, load, keepPosition = false) {
    const key = foldKey(box);
    folds.set(key, btn);
    const set = async (open, read = true) => {
      btn.setAttribute('aria-expanded', String(open));
      box.inert = !open;
      box.setAttribute('aria-hidden', String(!open));
      box.classList.toggle('is-open', open);
      if (open && keepPosition) fitNativeFolds(box);
      if (open && read && load && !box._loaded) {
        box._loaded = (await load(box.firstElementChild)) !== false;
      }
    };
    const open = returned?.folds?.[key] === true;
    box._liveOpen = () => set(true);
    if (open) box.style.transition = 'none';
    set(open, false);
    if (open && load) Promise.resolve().then(() => set(true));
    if (open) requestAnimationFrame(() => requestAnimationFrame(() => box.style.removeProperty('transition')));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      const pending = !open && keepPosition ? anchorFold(btn, () => set(false)) : set(open);
      saveFolds();
      return pending;
    });
  }

  // 鼠标悬停照旧；触摸松手后保留读数，再点同一图或别处收起，横拖时跟着读。
  let pinnedPlot = null;
  document.addEventListener('pointerdown', e => { if (pinnedPlot && !pinnedPlot.plot.contains(e.target)) pinnedPlot.clear(); }, true);
  function pointing(plot, at, hide) {
    let pinned = false, touch = null;
    const clear = () => { pinned = false; touch = null; if (pinnedPlot?.plot === plot) pinnedPlot = null; hide(); };
    plot.style.touchAction = 'pan-y pinch-zoom';
    plot.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      const control = e.target.closest?.('.vz-chip-cell,button,a,input,select,textarea,summary,[role="button"]');
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY, was: pinned, moved: false, control };
      // 小图在按钮里面。轻点交给按钮，确认横拖后才让图接管。
      if (control) return;
      e.preventDefault();
      pinned = true; pinnedPlot = { plot, clear }; at(e); plot.setPointerCapture(e.pointerId);
    });
    plot.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { pinned = false; if (pinnedPlot?.plot === plot) pinnedPlot = null; at(e); }
      else if (touch?.id === e.pointerId) {
        const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
        const moved = Math.hypot(dx, dy) * (window.visualViewport?.scale || 1) > 6;
        if (touch.control && !touch.moved) {
          if (!moved || Math.abs(dx) <= Math.abs(dy)) return;
          pinned = true; pinnedPlot = { plot, clear }; plot.setPointerCapture(e.pointerId);
        }
        touch.moved ||= moved;
        at(e);
      }
    });
    plot.addEventListener('pointerup', e => {
      if (touch?.id !== e.pointerId) return;
      if (touch.control && !touch.moved) { touch = null; return; }
      const close = touch.was && !touch.moved;
      touch = null;
      if (close) clear(); else at(e);
    });
    plot.addEventListener('pointercancel', clear);
    plot.addEventListener('pointerleave', () => { if (!pinned) hide(); });
  }

  // —— “新”：这台浏览器上次看过之后才出现的 ——
  // 上次看到的时刻存在浏览器里；第一次来时，半小时内出现的算新。用假数据时不记，每次打开一样
  function seen(name, source) {
    const key = `wly-live-seen:${name}`;
    let since;
    try { since = localStorage.getItem(key); } catch { since = null; }
    return {
      isNew: (born, at) => !!born && Date.parse(born) > (since ? Date.parse(since) : Date.parse(at) - 30 * 60000),
      done(at) { if (source !== 'fixture' && at) try { localStorage.setItem(key, at); } catch { /* 不让存就算了 */ } },
    };
  }

  // —— 等数：标题留在原位，读数区域先留空、再显细条和等待状态 ——
  const pearl = (small) => `<span class="lamp lamp--pearl${small ? ' lamp--sm' : ''}" aria-hidden="true"></span>`;
  const blur = (text, cls = '') => `<span class="fog__text${cls ? ` ${cls}` : ''}">${esc(text)}</span>`;
  const FOG_LINES = ['正在读这一块最近的情况', '正在读这一块的数，读到了就在这里显出来', '正在读这一块现在怎样'];
  const ghost = {
    // 一张卡：第一行灯 + 一行大字，下面几行小字
    card: (lines = 2, name = '') => `<p class="card__head fog__head">${pearl()}${name ? `<span class="head__lead fog__name">${esc(name)}</span>` : blur('正在读这一块', 'head__lead')}<span class="fog__note">加载中</span></p>` +
      FOG_LINES.slice(0, lines).map((t) => `<p class="fog__line">${blur(t)}</p>`).join(''),
    // 一串行：每行前面一颗不呼吸的珍珠小点
    rows: (n = 4) => Array.from({ length: n }, (_, i) =>
      `<div class="fog__row">${pearl(true)}<p class="fog__line">${blur(i % 2 ? '正在读这一行' : '正在读这一行的时间')}<br>${blur(FOG_LINES[i % 3])}</p></div>`).join(''),
    // 一格曲线：横在曲线大概会在的高度上，一条糊开的珍珠色光带
    chart: () => '<span class="fog__chart"><i class="fog__band"></i></span>',
    // 一个数
    value: () => blur('正在读'),
  };
  // 默认首开只读视口内，滚动后提前一屏。传了距离就沿用该页的距离。返回值只撤销尚未开始的观察。
  function near(node, start, afterScroll = false, margin) {
    if (!node) return;
    if (typeof IntersectionObserver !== 'function') { start(); return; }
    let observer, extended = false, done = false;
    function cancel() {
      done = true;
      observer?.disconnect();
      window.removeEventListener('scroll', check);
    }
    function finish() {
      if (done) return;
      cancel();
      if (node.isConnected) start();
    }
    function check() {
      if (done || !scrollY) return;
      // 从卡片上方一下跳到下方时，前后两帧都不相交，浏览器不会报告经过。
      const box = node.getBoundingClientRect();
      if (!node.isConnected || box.height && box.top < innerHeight + (margin ?? innerHeight)) finish();
      else if (!extended) observe();
    }
    function observe() {
      observer?.disconnect();
      extended = scrollY > 0;
      observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting && e.intersectionRect.height > 0)) finish();
      }, { rootMargin: `0px 0px ${margin ?? (scrollY ? innerHeight : 0)}px 0px` });
      observer.observe(node);
    }
    window.addEventListener('scroll', check, { passive: true });
    if (scrollY) requestAnimationFrame(check);
    else if (!afterScroll) observe();
    return cancel;
  }
  let lampOffset = 0;
  // 详情首读已明确失败，交还正文区显示原因。订阅与页眉重读仍然有效。
  const detailFailure = s => !s.data && !s.publicPaused && !s.meta?.publicationRevoked && !s.meta?.withdrawn &&
    ([408, 429].includes(s.meta?.status) || s.meta?.status >= 500 || s.readFailed || s.meta?.readFailed || s.phase === 'retry');
  const reconnectDetail = '详情暂时没读到，正在自动重连。也可以点页顶的读数重试。';
  const retryingRead = state => (state?.phase === 'none' || state?.readFailed) && !state.publicPaused &&
    !state.meta?.publicationRevoked && !state.meta?.withdrawn &&
    (state.meta?.status === 0 && state.phase === 'none' && state.readFailed || [408, 429].includes(state.meta?.status) || state.meta?.status >= 500);
  function reading(el, { ghost: inner = ghost.card(), name = '', publicName = '', waitName, inline = false, startedAt,
    retry = !!name && (typeof inner === 'function' || inner.includes('fog__head')) } = {}) {
    const fog = document.createElement(inline ? 'span' : 'div');
    fog.className = 'fog';
    const card = el.closest('.card, .lb-card, .grp'), delay = -(++lampOffset % 11) * 307;
    let stage = '', shownName = '', state, born, timer, filled, seen = false;
    fog.style.setProperty('--wait-delay', delay + 'ms');
    const displayName = state => {
      if (!publicName) return name;
      if (window.LiveView?.isPublic?.()) return publicName;
      // 配过对、这个读口尚未答复时，跟页面原有的称呼一样先按本人写；明确失效或读到公开正文后照回包。
      const kind = state?.viewer?.device === 'unavailable' ? '' : state?.viewer?.kind || root.dataset.liveViewer;
      if (kind) return kind === 'public' ? publicName : name;
      try { return /^[A-Za-z0-9_-]{43}$/.test(localStorage.getItem('wly-cockpit-device') || '') ? name : publicName; }
      catch { return publicName; }
    };
    function onVisible(hidden) {
      if (hidden) { clearTimeout(timer); timer = 0; return; }
      if (!fog.isConnected || !el.dataset.read) { visibleHooks.delete(onVisible); return; }
      if (born != null) paint();
    }
    function stop() { clearTimeout(timer); timer = 0; visibleHooks.delete(onVisible); }
    function paint() {
      clearTimeout(timer); timer = 0;
      const wait = fog.querySelector('.wait');
      if (!wait || !fog.isConnected) { visibleHooks.delete(onVisible); return; }
      const age = Math.max(0, waitNow() - born), failed = stage === 'retry' || retryingRead(state);
      const left = failed ? waitLeft(state?.nextAt) : 0;
      const long = age >= WAIT_LONG && failed;
      const mode = age < WAIT_DELAY && !failed ? 'idle' : left ? long ? 'long' : 'retry'
        : failed ? long ? 'long-again' : 'again' : age >= WAIT_SLOW ? 'slow' : 'read';
      wait.dataset.mode = mode;
      wait.classList.toggle('wait--hush', !!state?.offline || offline());
      if (mode !== 'idle') seen = true;
      const say = wait.querySelector('.wait__say');
      if (say) {
        const title = (card || el.closest('.dossier-card'))?.querySelector('.lb-card__title,.grp__name,:scope > h2');
        const ownTitle = fog.querySelector(':scope > :is(.fog__head,.part)') || el.querySelector(':scope > [data-keep]') || title;
        const namePart = waitName?.() || shownName || ownTitle?.textContent.trim();
        const message = lineSay(namePart, failed, left, age);
        const text = left ? message + ' · ' + againSay(state.nextAt) : message;
        if (say.textContent !== text) say.textContent = text;
        wait.querySelector('.wait__tail').hidden = !long;
      }
      const bar = wait.querySelector('.wait__track > i');
      if (left && filled !== state.nextAt) {
        filled = state.nextAt;
        bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth;
        bar.style.transition = 'width ' + (Date.parse(filled) - Date.now()) + 'ms linear';
        bar.style.width = '100%';
      } else if (!left && filled) { filled = ''; bar.removeAttribute('style'); }
      visibleHooks.add(onVisible);
      if (!pageHidden()) timer = setTimeout(paint, mode === 'idle' ? Math.max(1, WAIT_DELAY - age) : left ? waitTick(state?.nextAt) : 1000);
    }
    function show(next, say, label = displayName(), template = inner) {
      if (next === 'gone') {
        const detail = /(?:^|[?&])id(?:=|&|$)/.test(typeof location === 'object' ? location.search : '');
        if (!detail && window.Live?.offlineLoading?.()) next = 'wait';
        else if (state?.hostOff || window.Live?.hostOff?.()) say = '电脑已关机，开机后可看。';
        else say = detail ? '电脑连不上，这一条现在看不了' : offlineCardText();
      }
      const held = startedAt === null && !state?.offline && !offline() && ['idle', 'wait', 'slow'].includes(next);
      if (held) next = 'idle';
      stage = next;
      const content = typeof template === 'function' ? template(label) : template;
      shownName = label || /class="fog__note[^"]*"[^>]*>\s*正在读([^<]+)/.exec(content)?.[1].trim() || '';
      if (!fog.isConnected) {
        const keep = [...el.children].filter(c => c.matches('[data-keep]')).at(-1);
        if (keep) keep.after(fog); else el.prepend(fog);
      }
      if (next === 'gone' || next === 'unavailable') {
        stop();
        fog.innerHTML = next === 'gone'
          ? (label ? '<p class="card__head fog__head"><span class="lamp" aria-hidden="true"></span><span class="head__lead fog__name">' + esc(label) + '</span></p>' : '') + '<p class="fog__say">' + esc(say) + '</p>'
          : '<p class="fog__say"><span class="lamp" aria-hidden="true"></span>' + (say || waitMissingHtml(state?.nextAt, '', state?.readFailed)) + '</p>';
        seen = true;
      } else {
        if (!fog.querySelector(held ? '.fog__stage' : '.wait') || held !== fog.held || template !== fog.template || label !== fog.label) {
          const quiet = inline || !content || content.includes('fog__chart') && !shownName || /^<span class="fog__text/.test(content) ||
            !!card?.querySelector('.fog .wait:not(.wait--quiet):not(.wait--mini)') && !fog.querySelector('.wait:not(.wait--quiet)');
          const hold = '<' + (inline ? 'span' : 'div') + ' class="fog__hold">' + content + '</' + (inline ? 'span' : 'div') + '>';
          const tag = inline ? 'span' : 'div';
          const indicator = held ? '' : '<span class="wait' + (quiet ? ' wait--quiet' : '') + '" role="status">' +
            (quiet ? '' : waitLamp + '<span class="wait__words"><span class="wait__say"></span><small class="wait__tail" hidden>不用刷新，读到了自动补上</small></span>') + waitTrack + '</span>';
          fog.innerHTML = '<' + tag + ' class="fog__stage">' + hold + indicator + '</' + tag + '>';
          const area = fog.firstElementChild, body = area.firstElementChild, head = body.querySelector('.fog__head > .head__lead');
          if (label && head) {
            head.textContent = label; head.classList.replace('fog__text', 'fog__name');
          }
          for (const title of [...body.children].filter(node => node.matches('.part,.fog__head:has(.fog__name)'))) {
            const kept = [...el.children].some(node => node.matches('[data-keep]:not([hidden])') && node.textContent.trim() === title.textContent.trim());
            if (!kept) { title.querySelector('.fog__note')?.remove(); area.before(title); }
            else title.remove();
          }
          fog.template = template;
          fog.label = label;
          fog.held = held;
          filled = '';
        }
        if (held) stop();
        else {
          born ??= waitNow() - (startedAt == null ? 0 : Math.max(0, Date.now() - startedAt));
          paint();
        }
      }
      el.dataset.read = next;
      if (held || next === 'gone' || next === 'unavailable') el.removeAttribute('aria-busy'); else el.setAttribute('aria-busy', 'true');
      const foggy = ['wait', 'slow', 'retry'].includes(next);
      card?.classList.toggle('is-fogged', foggy);
      card?.classList.toggle('is-slow', next === 'slow');
    }
    // 有真数才结束这一轮等候；失败时页面暂时清掉占位，回来仍从原来的时刻算。
    function done(animate = true) {
      const was = el.dataset.read;
      if (!was) return;
      const shown = seen && el.getClientRects().length > 0;
      stop();
      if (animate || stage !== 'retry' && !retryingRead(state)) born = undefined;
      seen = false;
      state = undefined;
      delete el.dataset.read;
      el.removeAttribute('aria-busy');
      fog.remove();
      stage = '';
      card?.classList.remove('is-fogged', 'is-slow');
      if (!animate) return;
      const cls = shown ? 'is-clearing' : 'is-swapped';
      // 只动刚显出来的内容；不靠数、一直清楚的小标题（data-keep）不跟着糊
      for (const node of el.children) {
        // 一直清楚的小标题（data-keep）不糊，只把刚换上的字淡入
        const how = node.matches('[data-keep]') ? 'is-swapped' : cls;
        node.classList.remove('is-swapped', 'is-clearing');
        void node.offsetWidth;
        node.classList.add(how);
        const off = (e) => { if (e.target !== node) return; node.classList.remove(how); node.removeEventListener('animationend', off); };
        node.addEventListener('animationend', off);
      }
      // 版面一次排成最终的样子，再在最终内容上变清；不边长高边变清（那样会露出被切掉一半的按钮）
    }
    show(offline() ? 'gone' : 'idle');
    return {
      // ready 等页面画好后调 done()。暂时失败且没数的卡可以保留原占位，只换提示字。
      set(incoming, template = inner) {
        if (incoming && 'startedAt' in incoming && incoming.startedAt !== startedAt) {
          startedAt = incoming.startedAt;
          born = undefined;
        }
        state = incoming;
        const next = state?.offline && state.data == null ? 'gone' : state?.phase || 'idle';
        if (next === 'ready') { born = undefined; stop(); return; }
        const label = displayName(state);
        const publication = !state?.publicPaused && state?.meta?.publicationRevoked;
        if (next === 'retry' || next !== 'gone' && (publication || retry && retryingRead(state))) {
          show('retry', next === 'retry' || state.meta?.sectionUnavailable ? state.say : '', label, template); return;
        }
        if (next === 'none') { show('unavailable', state.meta?.status === 403 ? privacyLock(label || '这部分内容') : state.meta?.sectionUnavailable ? esc(state.say) : '', label); return; }
        show(next, state.say, label, template);
      },
      done,
      get phase() { return el.dataset.read || 'ready'; },
    };
  }

  // 冷备盘本轮没接入时沿用上次核对结果，不能抹掉那一轮的真实失败。
  function coldCopyState(copy) {
    if (!copy) return 'unknown';
    if (copy.required === false || copy.applicable === false || copy.state === 'not_applicable') return 'none';
    const outcome = copy.outcome?.state;
    if (outcome === 'mostly_successful' || outcome === 'partial_success') return outcome;
    if (outcome === 'failed' || copy.state === 'failed' || copy.failed > 0) return 'failed';
    if (copy.error === 'receipt_unconfirmed') return 'unknown';
    if (copy.error) return 'failed';
    if (['missing', 'stale', 'partial', 'gap'].includes(copy.state)) return copy.state;
    if (copy.copy_evidence?.state === 'gap') return 'gap';
    if (copy.stale === true) return 'stale';
    const skipped = ['offline', 'locked'].includes(copy.h_media || copy.state) || Number.isFinite(Date.parse(copy.h_skipped_at));
    if (copy.copy_evidence?.state === 'unknown' || !skipped && (copy.state === 'unknown' || copy.q === 'unknown' || copy.read_error || copy.refresh_state === 'failed')) return 'unknown';
    if (copy.copy_evidence?.state === 'ready') return 'complete';
    const confirmed = Object.hasOwn(copy, 'confirmed_state') || Object.hasOwn(copy, 'confirmed_at')
      ? copy.confirmed_state === 'complete' && !!copy.confirmed_at : ['ready', 'complete', 'completed'].includes(copy.state);
    return confirmed ? 'complete' : 'unknown';
  }
  function backupSummary(d) {
    if (!d.protection) return '';
    const missing = offline() ? '这块没存下来，连上后补上。' : collectionText("副本情况");
    const labels = { complete: '齐了', gap: '有缺', local_copy_no_cloud: '有本地副本，云端还没有', single: '只有一份', unknown: missing };
    const states = { partial: '有缺', missing: '没有副本', waiting: '等稳定', failed: '没传成' };
    const places = [['local', '本机'], ['g', 'G 盘'], ['h', 'H 盘']];
    const notes = places.filter(([key]) => states[d[key]?.state]).map(([key, name]) => name + states[d[key].state]);
    for (const [key, name] of [['photos', '照片云']]) {
      if (d[key]?.waiting > 0) notes.push(`${name} ${d[key].waiting} 份在等`);
      if (d[key]?.failed > 0) notes.push(`${name} ${d[key].failed} 份没传成`);
    }
    return [labels[d.protection] || missing, ...notes].join('，');
  }

  // 电脑下面的各页：返回回电脑总览（各页 HTML 里写好），返回下面一排同层切换，这一页标出来（M016、M017）；自启动排在软件与环境后面（M934）
  (() => {
    const pages = [['/live/storage/', '存储'], ['/live/traffic/', '海外流量'], ['/live/power/', '功耗'], ['/live/smooth/', '卡顿和游戏帧率'], ['/live/apps/', '谁在占'], ['/live/usage/', '使用时间'], ['/live/security/', '安全'], ['/live/environment/', '软件与环境'], ['/live/startup/', '自启动'], ['/live/laptop/', '笔记本']];
    const back = document.querySelector?.('main a.back[href="/live/computer/"]');
    if (!back || !pages.some(([path]) => path === location.pathname)) return;
    const fixture = new URLSearchParams(location.search).get('fixture'), nav = document.createElement('nav');
    nav.className = 'l2-nav live-siblings'; nav.setAttribute('aria-label', '电脑下面的几页');
    nav.innerHTML = `<span class="l2-nav__groups">${pages.map(([path, label]) => path === location.pathname ? `<a aria-current="page">${label}</a>`
      : `<a href="${path}${fixture == null ? '' : `?fixture=${encodeURIComponent(fixture)}`}">${label}</a>`).join('')}</span>`;
    (back.closest('.laptop-trail') || back).after(nav);
  })();

  // 内存的总量、类型、频率、时序、同步：后台低频从机器上取（hardware.memory 或 memory.spec），值为 null 或没给的项不写，带截至哪天（M654）。
  function memorySpec(mem, at, total = false) {
    if (!mem || typeof mem !== 'object') return '';
    const raw = typeof mem.timings === 'string' ? mem.timings.trim() : '', timings = /^\d/.test(raw) ? `C${raw}` : raw;
    const speed = Number.isFinite(mem.freq_mts) ? mem.type ? `${sp(mem.type)}-${mem.freq_mts}` : `${mem.freq_mts} MT/s` : '';
    const sync = ({ synchronous: '同步', asynchronous: '异步' })[mem.sync] || '';
    const parts = [total && Number.isFinite(mem.total_gb) ? `${+mem.total_gb.toFixed(1)} GB` : '', speed, timings, sync].filter(Boolean);
    const when = mem.source_at ?? at;
    return parts.length ? [...parts, Number.isFinite(Date.parse(when)) ? `截至 ${date(when)}` : ''].filter(Boolean).join(' · ') : '';
  }
  // 笔记本连接有自己的回执和时效；整包生成时间、库存采时都不替代它。
  function laptopClock(now) {
    if (typeof now === 'number' && Number.isFinite(now)) return now;
    const parsed = Date.parse(now ?? window.Live?.clock?.());
    return Number.isFinite(parsed) ? parsed : Date.now();
  }
  function laptopConnection(row, visitorAt) {
    if (row?.id !== 'secondary_laptop') return row;
    if (!['online', 'offline'].includes(row.state)) {
      return row.level === 'green' ? { ...row, level: 'gray' } : row;
    }
    const now = laptopClock(visitorAt), observed = Date.parse(row.observed_at);
    const age = now - observed, limit = row.stale_after * 1000;
    if (row.availability === 'available' && age >= 0 && limit > 0 && age <= limit) {
      return row.state === 'offline' && row.level === 'green' ? { ...row, level: 'gray' } : row;
    }
    const expired = limit > 0 && age > limit ? new Date(observed + limit).toISOString() : null;
    return { ...row, state: 'unknown', availability: 'unavailable', level: 'gray',
      unavailable_since: row.unavailable_since || expired,
      last_online: row.last_online || (row.state === 'online' && age >= 0 ? row.observed_at : null) };
  }
  function laptopOfflineSince(since, now) {
    if (!since || !Number.isFinite(Date.parse(since))) return '';
    const ref = laptopClock(now);
    return `${date(since) !== date(ref) ? `${date(since)} ` : ''}${time(since)}`;
  }
  function laptopUnavailableText(row, now) {
    if (!row || (row.id && row.id !== 'secondary_laptop')) return '';
    if (row.availability !== 'unavailable' && row.state !== 'unknown') return '';
    const stamp = laptopOfflineSince(row.unavailable_since, now);
    return stamp ? `笔记本连接自 ${stamp} 起待核对` : '笔记本连接正在核对';
  }
  // 手机统一灯色判定：断连、过期、未确认连接、核心读数缺读一律判灰；保留全部真实红黄蓝告警；
  // 仅在确认在线且核心读数有效正常、只缺过去 24h 历史统计时保持绿灯（PHONE_PARTIAL24=A）。
  const badPhoneMetric = m => !m || m.value == null || m.stale === true || m.read_error === true || m.read_failed === true ||
    ['read_failed', 'missing', 'not_recorded', 'unavailable', 'error', 'failed'].includes(m.missing) ||
    ['stale', 'unknown', 'unavailable', 'error', 'failed', 'read_failed', 'computing'].includes(m.q) ||
    ['stale', 'unknown', 'unavailable', 'error', 'failed', 'read_failed', 'computing'].includes(m.state);
  function lowBatteryLevel(bat, chg) {
    if (badPhoneMetric(bat) || !Number.isFinite(bat.value) || badPhoneMetric(chg) || chg.value !== false) return null;
    return bat.value <= 10 ? 'red' : bat.value <= 20 ? 'yellow' : null;
  }
  function phoneLampLevel(d, isOffline = false) {
    if (!d) return null;
    const offlineState = isOffline || d.offline === true || d.presence?.state === 'offline' ||
      ['offline', 'disconnected'].includes(d.state);
    if (offlineState) return 'gray';
    if (['unknown', 'warming'].includes(d.state)) return d.level ? 'gray' : null;
    const staleOrFailed = d.stale === true || d.read_error === true || d.gray_reason === 'stale' ||
      ['stale', 'unknown', 'unavailable', 'error', 'failed', 'warming'].includes(d.q) ||
      ['stale', 'unknown', 'unavailable', 'error', 'failed'].includes(d.lamp_q);
    const connUnconfirmed = d.presence?.state === 'unknown' ||
      (d.connection?.state != null && d.connection.state !== 'online') ||
      ['unknown', 'stale', 'unavailable', 'error', 'failed'].includes(d.connection?.q);
    if (staleOrFailed || connUnconfirmed) return 'gray';
    const groups = Array.isArray(d.groups) ? d.groups : [];
    const nonCollectAlarm = groups.some(g => g.key !== 'collect' && ['yellow', 'red', 'amber'].includes(g.level));
    const coreGroupGray = groups.some(g => ['battery', 'storage'].includes(g.key) &&
      (['gray', 'off'].includes(g.level) || g.read_error === true || g.q === 'stale'));
    if (d.level === 'red' || d.level === 'blue') return d.level;
    const metrics = Array.isArray(d.metrics) ? d.metrics : [];
    const byId = id => metrics.find(m => m.id === id);
    const low = lowBatteryLevel(byId('battery'), byId('charging'));
    if (low === 'red' || metrics.some(m => m.id === 'battery' && !badPhoneMetric(m) && m.level === 'red')) return 'red';
    if (d.attention_count > 0 || nonCollectAlarm) return ['red', 'yellow', 'amber', 'blue'].includes(d.level) ? d.level : 'yellow';
    const CORE_KEY = /^(?:battery|charging|storage|storage_free|battery_temp|电量|充电|充电状态|存储|存储剩余|电池温度)$/i;
    const isCoreKey = v => CORE_KEY.test(String(typeof v === 'object' ? v?.id ?? v?.key ?? v?.name ?? '' : v ?? '').trim());
    const missingKeys = Array.isArray(d.missing) ? d.missing
      : (d.missing && typeof d.missing === 'object' ? Object.entries(d.missing).filter(([, v]) => v !== false).map(([k]) => k) : []);
    const partialKeys = Array.isArray(d.partial) ? d.partial : [];
    const unreadKeys = Array.isArray(d.missing_readings) ? d.missing_readings : [];
    const grayKeys = Array.isArray(d.gray_items) ? d.gray_items : [];
    const hasCoreGap = partialKeys.some(isCoreKey) || unreadKeys.some(isCoreKey) || grayKeys.some(isCoreKey) ||
      missingKeys.some(isCoreKey) || d.core_missing === true || d.core_complete === false;
    if (Array.isArray(d.metrics)) {
      const coreValid = (id, checkVal) => {
        const m = byId(id);
        return !badPhoneMetric(m) && checkVal(m.value) && !['yellow', 'red', 'amber'].includes(m.level);
      };
      const coreAlarm = ['battery', 'storage_free', 'battery_temp'].some(id => {
        const m = byId(id);
        return m && !badPhoneMetric(m) && ['yellow', 'red', 'amber'].includes(m.level);
      }) || low;
      if (coreAlarm) return ['red', 'yellow', 'amber'].includes(d.level) ? d.level : 'yellow';
      // 严格对齐后端四项核心读数（电量、充电状态、存储、电池温度；charging === false 属于有效布尔值）。
      const coreHealthy = !hasCoreGap && !coreGroupGray &&
        coreValid('battery', Number.isFinite) &&
        coreValid('charging', v => typeof v === 'boolean') &&
        coreValid('storage_free', Number.isFinite) &&
        coreValid('battery_temp', Number.isFinite);
      if (!coreHealthy) return 'gray';
      if (d.level === 'yellow' && !d.received?.gap && !groups.some(g => g.key === 'collect' && ['yellow', 'gray'].includes(g.level))) return 'yellow';
      return ['online', 'partial'].includes(d.state) ? 'green' : d.level || null;
    }
    if (['yellow', 'amber'].includes(d.level)) return d.level;
    if (hasCoreGap || coreGroupGray) return 'gray';
    const confirmedOnline = d.state === 'online' || (d.state === 'partial' && (d.connection?.state === 'online' || Boolean(d.link?.route || d.link?.since)));
    if (!confirmedOnline) return 'gray';
    if (d.level === 'green') return 'green';
    // 精简设备行没有完整 metrics：严格白名单——必须存在明确 24h 历史缺口证据，且 missing/partial/gray_items 中不含任何非历史项（如 readings、ssid 等）才转绿。
    if (d.level === 'gray') {
      const HISTORY_GAP_KEY = /^(?:collect|history|history_24h|received_gap|collect_gap|screen_on|unlocks|opens|longest_screen_on|traffic_today|traffic_today_mobile|sim_seconds|network_switches|runs24h|night_gap|longest_not_run|changes7_count|采集|历史|过去24小时|近24小时|24小时|亮屏|解锁|打开应用|流量|采集记录)$/i;
      const isHistoryKey = v => HISTORY_GAP_KEY.test(String(typeof v === 'object' ? v?.id ?? v?.key ?? v?.name ?? '' : v ?? '').trim());
      const allTags = [...partialKeys, ...unreadKeys, ...grayKeys, ...missingKeys];
      const noNonHistoryTags = allTags.every(isHistoryKey);
      const hasHistoryEvidence = Boolean(
        d.history_gap_only === true ||
        d.received?.gap ||
        (allTags.length > 0 && noNonHistoryTags) ||
        (groups.length > 0 && groups.some(g => g.key === 'collect' && ['gray', 'yellow', 'off'].includes(g.level)) &&
          groups.every(g => g.key === 'collect' || !['gray', 'off'].includes(g.level)))
      );
      return hasHistoryEvidence && noNonHistoryTags ? 'green' : 'gray';
    }
    return d.level ?? null;
  }
  const phoneOnlineHealthy = (d, isOffline = false) => phoneLampLevel(d, isOffline) === 'green';
  const linkWords = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  function withChevron(html, wrap = false) {
    const unit = words => `<span class="live-unit">${words} ›</span>`;
    if (!wrap) return unit(html);
    if (/<span class="live-unit">[^<>]*<\/span>$/.test(html)) return html.replace(/<\/span>$/, ' ›</span>');
    const run = html.match(/[\p{L}\p{N}]+[，。！？；：）】”’]*$/u)?.[0];
    if (!run) return `${html}&nbsp;›`;
    const last = linkWords ? [...linkWords.segment(run)].findLast(part => part.isWordLike)?.index ?? 0 : 0;
    const negated = run.search(/未启用[，。！？；：）】”’]*$/u);
    const tail = run.slice(negated < 0 ? last : Math.min(last, negated));
    return html.slice(0, -tail.length) + unit(tail);
  }
  const listAudience = meta => [meta?.viewer?.kind, meta?.source, meta?.addressKind].join(':');
  const listSample = ({ data, meta }) => data?.source_at || data?.at || meta?.at;
  // 以现有游标补齐新版。访客首页和续页可经不同渠道返回，仍须属于同一可见版本。
  async function refillList(first, depth, read, current, size = data => data.items.length, retry) {
    let d = first.data;
    const viewer = first.meta?.viewer?.kind;
    while (d.next && size(d) < depth()) {
      const cursor = d.next, fetchPage = () => Promise.resolve().then(() => read(cursor)).catch(() => null);
      let s = await fetchPage();
      // 只补仍在显示的这版。换首批、切受众后不再拿旧游标请求。
      while (retry && current() && s?.again) {
        retry();
        await s.again;
        if (!current()) return null;
        s = await fetchPage();
      }
      if (!current() || s?.readFailed || s?.meta?.readFailed || !(s?.meta?.status >= 200 && s.meta.status < 400) || !Array.isArray(s.data?.items) || s.data.next === cursor ||
          s.meta.viewer?.kind !== viewer || (viewer !== 'public' &&
            (listAudience(s.meta) !== listAudience(first.meta) || listSample(s) !== listSample(first) || s.meta.visitorAt !== first.meta?.visitorAt))) return null;
      d = { ...d, ...s.data, items: [...d.items, ...s.data.items] };
    }
    return current() ? d : null;
  }
  function refreshList(read, paint, held, size = d => d.items.length, current = () => true, onGap) {
    let latest, shown, gap = '';
    const note = text => { if (gap !== text) { gap = text; onGap?.(text); } };
    return (data, meta) => {
      const first = latest = { data, meta };
      const same = shown && listAudience(shown.meta) === listAudience(meta);
      const depth = () => same && Array.isArray(held()?.items) ? size(held()) : 0;
      const apply = d => { shown = first; paint(d, meta); note(''); };
      if (!Array.isArray(data?.items) || !data.next || size(data) >= depth()) return apply(data);
      if (same && shown.meta?.rev === meta?.rev && shown.meta?.visitorAt === meta?.visitorAt && listSample(shown) === listSample(first) &&
          JSON.stringify(shown.data) === JSON.stringify(data)) return apply(held());
      const valid = () => latest === first && current(meta);
      return refillList(first, depth, read, valid, size, () => note('后续记录这次没读到，暂时显示上次的列表，下次刷新时自动补读。'))
        .then(d => {
          if (d && valid()) apply(d);
          else if (latest === first) note('');
        });
    };
  }
  window.LiveUI = { guideNameMasked, guideAlias, projectGuideLink, artifactOpenNote,
    detailFailure, reconnectDetail, rememberList,
    lineIcon, markLiveView, listAudience, refillList, refreshList, issueHandling, memorySpec, laptopClock, laptopConnection, laptopOfflineSince, laptopUnavailableText, phoneLampLevel, lowBatteryLevel, phoneOnlineHealthy, justSaved, savedWrite, savedItemClosures, savedReminder, confirmedItemState, restoreBack, programName, itemOrigin, itemOriginHtml, collectionText, archiveStamp, cutoffStamp, accumulatingText, offline, offlineCardText, isReadingCutoff, sameReadingReason, isStale, staleText, olderNote, blockNote, isCutoffNote, sameCutoffNote, withoutSnapshotCutoff, isMissingText, hiddenMore, visitorBlock, visitorFieldKind, hiddenReadingTag, projectNameTag, artifactOpenTag, projectHeadline, projectAmount, visitorPrivateTag, visitorPrivateText, visitorRewrittenTag, visitorRewrittenField, visitorLabel, labeledHtml, changeMark, changeHtml, visitorWholeHidden, privateDownload, trustText, visibilityNote, visitorHiddenMark, visitorHiddenTag, blockSentence, fieldText, capText, you, chatJoinedReply, chatPreviewSummary, chatStart, chatWaitLabel, chatProgressText, chatShortName, fieldHtml, mergePrivateRows, privateSummary, itemIntent, itemReopenAction, itemLabels, itemTextUnits, addressed, publicationNote, itemAmountTag, itemTitleMark, itemExplanation, itemTitleField, privateField, itemReceipt, itemFeedback, choiceText, writeItems, showItemDialog, confirmItems, saveItems, itemWriting, itemWriteAction, actionAt, knowledgeCells, esc, sp, nowrap, displayCutoff, dottedParts, withChevron, time, date, onBeijingDayChange, ago, minutes, gb, status, head, actions, goActions, artifactAction, copy, flash, topbar, connection, rememberHeaderPosition, restoredHeaderPosition: () => headerReload, publicPause, html, list, fold, shouldFold, shouldFoldList, anchorFold, fitNativeFolds, pointing, seen, swapped, chartReadings, guard, anchor, reading, againSay, againMark, waitMissing, waitMissingHtml, busyHtml, waitCell, waitLine, waitText, waitBusy, isBusy, isWait, isAgain, waitWord, againWord, paintWaits, waitLeft, waitTick, ghost, order, land, chatActivity, receiptText, pruneReceipts, coldCopyState, backupSummary, trafficBytes, separateTraffic, separateTrafficNote, near };
})();
