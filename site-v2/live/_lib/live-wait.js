// 实况等数、再读、读不到的共用样子：小格细条 waitCell、整块一行 waitLine、状态句 waitText、翻页按钮 waitBusy、首屏占位 paintWaits。
// 实况各页由 live-ui.js 接过去用；授权与状态页（/computer-access/）不载 live-ui.js，直接用这里。样式在 live-wait.css。
(() => {
  'use strict';
  const plain = s => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // 实况页上照 live-ui.js 的转义（对象字段先取字）；别的页按普通转义。
  const esc = s => window.LiveUI?.esc ? window.LiveUI.esc(s) : plain(s);
  const WAIT_DELAY = 2500, WAIT_SLOW = 10000, WAIT_LONG = 60000;
  // 读失败后下一次几点读，全站一个说法：100 秒以内倒数“N 秒后再读”，再远写“HH:MM 再读”（北京时间）。
  const WAIT_FAR = 100;
  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const againSay = at => { const left = waitLeft(at); return !left ? '' : left > WAIT_FAR ? clock.format(new Date(Date.parse(at))) + ' 再读' : left + ' 秒后再读'; };
  const waitTrack = '<span class="wait__track" aria-hidden="true"><i></i></span>';
  const waitLamp = '<span class="wait__lamp" aria-hidden="true"></span>';
  // 等数的两个说法只在这里写：实况客户端和各页拿它们当“还在读”“这次没读到、会再读”的记号，画到页上一律换成下面的共用样子。
  const waitWord = '加载中', againWord = '正在重试';
  const smallWaitWords = /^(?:加载中|正在重试)[…。]*$/;
  const isWait = text => typeof text === 'string' && smallWaitWords.test(text.trim());
  const isAgain = text => isWait(text) && text.trim().startsWith(againWord);
  // 一句话结尾带等数记号的（“项目变化正在重试”“等你的事 · 加载中”“上次记录于 09:12，正在重试”）：前半照写，记号换成细条。
  const tailWait = /^([\s\S]*?\S)\s*(?:[·，,：:]\s*)?(加载中|正在重试)[…。]*$/;
  // 等数的细条、整块一行各自按秒走字：读失败数“N 秒后再读”，整块等过 10 秒写“还在读，已等 N 秒”。同一块重画时接着原来的时刻算。
  // 页签在后台时暂停走字、回前台时把已等起点往后挪这段隐藏时长（绝对目标时刻 data-wait-at 不动）。
  const waitBorn = new Map();
  let waitTimer = 0, idleTimer = 0, idleRoots = null;
  const stopTimer = id => { if (id && typeof clearTimeout === 'function') clearTimeout(id); };
  const isHidden = () => typeof document !== 'undefined' && !!document?.hidden;
  let hiddenSince = isHidden() ? Date.now() : 0;
  function revealIdle() {
    idleTimer = 0;
    const roots = idleRoots; idleRoots = null;
    if (!roots) return;
    for (const r of roots) for (const el of r.querySelectorAll('[data-wait] > .wait[data-mode="idle"]')) el.dataset.mode = 'read';
  }
  function scheduleIdleReveal(delay) {
    if (idleTimer || !idleRoots || isHidden()) return;
    idleTimer = setTimeout(revealIdle, Math.max(0, delay));
  }
  function syncHidden() {
    const now = Date.now();
    if (isHidden()) {
      if (!hiddenSince) hiddenSince = now;
      stopTimer(waitTimer); waitTimer = 0;
      stopTimer(idleTimer); idleTimer = 0;
      return true;
    }
    if (!hiddenSince) return false;
    const delta = Math.max(0, now - hiddenSince);
    hiddenSince = 0;
    if (delta) {
      for (const entry of waitBorn.values()) {
        entry.born = Math.min(now, entry.born + delta);
        entry.seen = Math.min(now, entry.seen + delta);
      }
      if (typeof document?.querySelectorAll === 'function') {
        for (const line of document.querySelectorAll('.wait[data-wait-born]')) {
          const b = +line.dataset.waitBorn;
          if (Number.isFinite(b)) line.dataset.waitBorn = String(Math.min(now, b + delta));
        }
      }
    }
    return false;
  }
  const waitClock = () => syncHidden() ? hiddenSince : Date.now();
  const bornOf = key => {
    const now = waitClock(), was = waitBorn.get(key);
    const entry = was && now - was.seen < 4000 ? was : { born: now };
    entry.seen = now;
    waitBorn.set(key, entry);
    return entry.born;
  };
  function lineSay(name, retry, left, age) {
    if (document.body?.matches('.page--live')) {
      const reading = name || '实况数据';
      if (left) return reading + (age >= WAIT_LONG ? '读了 ' + waited(age) + '还没读到' : '这次没读到');
      if (retry) return reading + '没读到，正在再读';
      return age >= WAIT_SLOW ? reading + '还在读，已等 ' + waited(age) : '正在读' + reading;
    }
    const lead = name ? name + '：' : '';
    if (left) return lead + (age >= WAIT_LONG ? '读了 ' + waited(age) + '还没读到' : '这次没读到');
    if (retry) return '正在再读' + name;
    return age >= WAIT_SLOW ? lead + '还在读，已等 ' + waited(age) : '正在读' + name;
  }
  function tickWaits() {
    stopTimer(waitTimer); waitTimer = 0;
    if (syncHidden() || typeof document?.querySelectorAll !== 'function') return;
    let delay = Infinity;
    for (const node of document.querySelectorAll('[data-wait-at]')) {
      if (node.closest?.('.is-leaving')) continue;
      const at = node.dataset.waitAt, left = waitLeft(at);
      if (!left) { node.remove(); continue; }
      const text = (node.dataset.waitLead || '') + againSay(at);
      if (node.textContent !== text) node.textContent = text;
      delay = Math.min(delay, waitTick(at));
    }
    for (const line of document.querySelectorAll('.wait[data-wait-born]')) {
      if (line.closest?.('.is-leaving')) continue;
      const key = line.dataset.waitKey, entry = key && waitBorn.get(key) || { born: +line.dataset.waitBorn };
      if (key) { entry.seen = Date.now(); waitBorn.set(key, entry); }
      const left = !!line.querySelector('[data-wait-at]'), retry = line.dataset.retry === '1', age = Math.max(0, Date.now() - entry.born);
      const mode = left ? age >= WAIT_LONG ? 'long' : 'retry' : retry ? 'again'
        : !key && age < WAIT_DELAY ? 'idle' : age >= WAIT_SLOW ? 'slow' : 'read';
      if ((!key || line.dataset.mode !== 'idle') && line.dataset.mode !== mode) line.dataset.mode = mode;
      const say = line.querySelector(':scope > .wait__say'), text = lineSay(line.dataset.waitName || '', retry, left, age);
      if (say && say.textContent !== text) say.textContent = text;
      delay = Math.min(delay, mode === 'idle' ? Math.max(1, WAIT_DELAY - age) : 1000);
    }
    if (Number.isFinite(delay) && !isHidden()) waitTimer = setTimeout(tickWaits, delay);
  }
  const startWaits = delay => { if (syncHidden()) return; if (!waitTimer) waitTimer = setTimeout(tickWaits, delay); };
  typeof document !== 'undefined' && document?.addEventListener?.('visibilitychange', () => {
    if (syncHidden()) return;
    scheduleIdleReveal(WAIT_DELAY);
    tickWaits();
  });
  function waitLeftHtml(nextAt) {
    const left = waitLeft(nextAt);
    if (!left) return '';
    startWaits(waitTick(nextAt));
    return '<span class="wait__left" data-wait-at="' + esc(new Date(Date.parse(nextAt)).toISOString()) + '">' + esc(againSay(nextAt)) + '</span>';
  }
  // 页面拼成纯文字的状态句里要带“几秒后再读”时，先放一个记号 againMark(下一次时刻, 前缀)，画到页上（LiveUI.html）时由 paintAgainMarks 换成会走字的那一段；
  // 落在属性里的记号换成当下的字。到点那一段连同前缀一起撤掉，不留半截“ · ”。
  const MARK = '\u2063', MARK_AT = '\u2064', marks = /\u2063([^\u2063\u2064]*)\u2064([^\u2063]*)\u2063/g;
  const againMark = (at, lead = '') => waitLeft(at) ? MARK + lead + MARK_AT + new Date(Date.parse(at)).toISOString() + MARK : '';
  const hasAgainMark = s => typeof s === 'string' && s.includes(MARK);
  // 确认不存在或无权查看的项目不会随下一次轮询补出读数。
  const confirmedAbsent = text => /^(?:不适用|没有记录|没记录|没有历史记录|历史未采集|无记录|访客看不到|未安装|未运行|未启用|已停用|未分类|无安装日期记录|暂无版本记录|本轮未触发挪窗|0\s*次)[。.]?$|(?:仅本人可见|可信设备可见)[。.]?$/.test(text);
  // 只有暂时读不到的值才跟随下一轮请求倒计时，晚来的轮询补不回采样前的历史。
  const retryable = (text, failed) => !confirmedAbsent(text) && !/(?:尚未采集|未登记|暂未统计|没有记录|没记录)[。.]?$|开始记|缺口|未覆盖|没有?前台帧|无前台帧|相隔.*天|(?:历史|当时|过去|那天|这段|当天|此前|以前|旧记录).*(?:缺|没记|未记|没采|未采|没有记录|没留下)/.test(text)
    && (failed || /没(?:有)?读到|读取失败|没取到|读不到|待补读数|重试|超时|连不上/.test(text));
  const missingSay = (reason, failed) => {
    const text = typeof reason === 'string' ? reason : reason && typeof reason === 'object'
      ? window.LiveUI?.fieldText(reason, window.Live?.viewerKind?.()) : '';
    if (document.body?.matches('.page--live')) return text?.trim() || (failed ? '这项读数这次没读到' : '这项读数没读到');
    return text?.trim() || (failed ? '这次没读到' : '待补读数');
  };
  function waitMissing(at, reason, failed, html = false) {
    const text = missingSay(reason, failed);
    const retry = !retryable(text, failed) ? '' : html ? againHtml(at, ' · ') : againMark(at, ' · ');
    return (html ? esc(text) : text) + retry;
  }
  const waitMissingHtml = (at, reason, failed) => waitMissing(at, reason, failed, true);
  function againHtml(at, lead = '') {
    if (!waitLeft(at)) return '';
    startWaits(waitTick(at));
    return '<span class="wait__again" data-wait-at="' + esc(at) + '" data-wait-lead="' + esc(lead) + '">' + esc(lead + againSay(at)) + '</span>';
  }
  function paintAgainMarks(root) {
    for (const el of root.querySelectorAll('*')) for (const a of el.attributes) if (a.value.includes(MARK)) a.value = plainMarks(a.value);
    const found = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue.includes(MARK)) found.push(n);
    for (const n of found) {
      // split 带两组括号：字、前缀、时刻、字……
      const t = document.createElement('template'), parts = n.nodeValue.split(marks);
      t.innerHTML = parts.map((part, i) => i % 3 === 0 ? esc(part) : i % 3 === 2 ? againHtml(part, parts[i - 1]) : '').join('');
      n.replaceWith(t.content);
    }
    return found.length > 0;
  }
  // 还没进 DOM 的一段 HTML：标签外的记号换成会走字的那一段，标签里（属性）的换成当下的字。
  const plainMarks = s => s.replace(marks, (_, lead, at) => waitLeft(at) ? lead + againSay(at) : '');
  const againMarksHtml = html => html.split(/(<[^>]*>)/).map((part, i) => i % 2 ? plainMarks(part) : part.replace(marks, (_, lead, at) => againHtml(at, lead))).join('');
  // 小格、列表里的一格、图表、单个数字：只放一条细条；读失败、有已安排的下一次时写“N 秒后再读”。
  function waitCell(text = waitWord, name = '', named = false, nextAt = null) {
    if (!smallWaitWords.test(text)) return esc(text);
    const retry = text.startsWith(againWord);
    const subject = name === '正在读' ? '' : name;
    const label = document.body?.matches('.page--live') ? lineSay(subject, retry, retry && waitLeft(nextAt), 0) : name + (retry ? '等下一次读' : '正在读');
    return '<span class="wait wait--cell" data-mode="' + (retry ? 'again' : 'read') + '" role="status" aria-label="' +
      esc(label) + '">' + (named ? esc(name) + ' ' : '') + waitTrack + (retry ? waitLeftHtml(nextAt) : '') + '</span>';
  }
  // 整块、列表区、卡片正文在等：灯、一句话和细条。跟宽卡 reading() 同一套说法：等过 10 秒写已等多久，读失败写几秒后再读，久了写读了多久。
  function waitLine(text = waitWord, name = '', nextAt = null, startedAt) {
    const now = waitClock();
    const retry = isAgain(text), left = retry && waitLeft(nextAt), key = startedAt == null ? name || '·' : '';
    const born = startedAt != null ? (hiddenSince ? Math.min(now, startedAt) : startedAt) : bornOf(key), age = Math.max(0, now - born);
    const mode = left ? age >= WAIT_LONG ? 'long' : 'retry' : retry ? 'again'
      : !key && age < WAIT_DELAY ? 'idle' : age >= WAIT_SLOW ? 'slow' : 'read';
    startWaits(mode === 'idle' ? Math.min(1000, WAIT_DELAY - age) : 1000);
    return '<span class="wait wait--mini wait--line" data-mode="' + mode + '" data-wait-born="' + born + '" data-wait-key="' + esc(key) + '" data-wait-name="' + esc(name) +
      '" data-retry="' + (retry ? 1 : 0) + '" role="status">' + waitLamp + '<span class="wait__say">' + esc(lineSay(name, retry, left, age)) + '</span>' +
      waitTrack + (left ? waitLeftHtml(nextAt) : '') + '</span>';
  }
  // 页面算出的状态句：整句是记号就画细条，句尾带记号的前半照写；别的字照 field（默认转义）原样。
  // block 为真时（整块、列表区、卡片正文）画成 waitLine，句子前半当这一块的名字。
  function waitText(text, { name = '', nextAt = null, field = s => esc(s), block = false } = {}) {
    if (typeof text !== 'string') return field(text);
    if (hasAgainMark(text)) return againMarksHtml(field(text));
    if (isWait(text)) return block ? waitLine(text.trim(), name, nextAt) : waitCell(text.trim(), name, false, nextAt);
    const tail = tailWait.exec(text.trim());
    if (!tail || tail[1].length > 60) return field(text);
    const named = !name && tail[1].length <= 16 && !/[，。；\d]/.test(tail[1]);
    if (block) return named ? waitLine(tail[2], tail[1], nextAt) : field(tail[1]) + ' ' + waitLine(tail[2], name, nextAt);
    return field(tail[1]) + ' ' + waitCell(tail[2], name || tail[1], false, nextAt);
  }
  // 翻页、展开、点开才取的按钮：取的时候按钮里放“正在读”和细条，取完照原来的字。
  const busyHtml = () => waitCell(waitWord, '正在读', true);
  function waitBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      if (button.dataset.waitBusy == null) button.dataset.waitBusy = label ?? button.innerHTML;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.innerHTML = busyHtml();
      button._html = undefined;
      return;
    }
    const was = button.dataset.waitBusy;
    delete button.dataset.waitBusy;
    button.removeAttribute('aria-busy');
    button.disabled = false;
    if (label != null) button.innerHTML = label; else if (was != null) button.innerHTML = was;
    button._html = undefined;
  }
  // 页面自己重画过按钮的，就不算还在取。
  function isBusy(button) {
    if (button?.dataset.waitBusy == null) return false;
    if (button.querySelector(':scope > .wait')) return true;
    delete button.dataset.waitBusy;
    button.removeAttribute('aria-busy');
    button.disabled = false;
    return false;
  }
  // 静态 HTML 里先占位的地方写 <span data-wait></span>（整块写 data-wait="line"），打开页面时画成共用样子，前 2.5 秒先不显。
  function paintWaits(root = document) {
    const idle = performance.now() < WAIT_DELAY;
    let painted = false;
    for (const el of root.querySelectorAll('[data-wait]:empty')) {
      el.innerHTML = el.dataset.wait === 'line' ? waitLine(waitWord, el.dataset.waitName || '') : waitCell(waitWord, el.dataset.waitName || '');
      if (idle) el.firstElementChild.dataset.mode = 'idle';
      painted = true;
    }
    if (idle && painted) {
      (idleRoots ||= new Set()).add(root);
      scheduleIdleReveal(WAIT_DELAY - performance.now());
    }
  }
  const waitLeft = at => Math.max(0, Math.ceil((Date.parse(at || '') - Date.now()) / 1000)) || 0;
  // 页眉和卡片按同一次读取时刻的秒界跳字。
  const waitTick = at => (Math.max(0, Date.parse(at || '') - Date.now()) % 1000 || 0) + 24;
  const waited = ms => {
    const sec = Math.floor(ms / 1000), min = Math.floor(sec / 60), rest = sec % 60;
    return !min ? sec + ' 秒' : min + (rest ? ' 分 ' + rest + ' 秒' : ' 分钟');
  };
  // 页面经 html() 画的片段：句尾带等数记号的，当场换成共用细条；整句只是记号的（bare 为真时）也换。按钮、隐藏字和已经是细条的不动。
  // 整块、列表区、卡片正文的那句（父元素只有这一句）画成整块一行，别处画成细条。
  const waitBlocks = '.row--empty .row__sub,.row--flat > .row__sub,.au-empty,.pj-note,.tp-placeholder,.aw-load,.use-note,.tp-empty,.tp-note,.dk-empty,.ph-empty,.vz-rank__none,.hero__note,.l1-unreadable-note,.lb-empty,.grp__said';
  function paintWaitWords(root, bare = false) {
    const found = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!/加载中|正在重试/.test(n.nodeValue) || !(tailWait.test(n.nodeValue.trim()) || bare && isWait(n.nodeValue))) continue;
      if (n.parentElement?.closest('button,script,style,textarea,option,.wait,[aria-hidden="true"]' + (bare ? ',.fog__hold' : ''))) continue;
      found.push(n);
    }
    for (const n of found) {
      const t = document.createElement('template');
      const holder = n.parentElement, block = !!holder?.matches(waitBlocks) && holder.textContent.trim() === n.nodeValue.trim();
      t.innerHTML = (/^\s/.test(n.nodeValue) ? ' ' : '') + waitText(n.nodeValue, { block }) + (/\s$/.test(n.nodeValue) ? ' ' : '');
      n.replaceWith(t.content);
    }
    return found.length > 0;
  }

  // 兜底：页面别处直接写到页上的“加载中／正在重试”（textContent、没走 LiveUI.html 的 innerHTML、整句只是记号的），落到页上后统一换成共用样子。
  // 在观察回调里换（晚于写字的那段代码），页面紧接着按原字判断的代码照旧看得到原字；换上去的细条里不再有这两个词，不会来回触发。
  function watchWaitWords() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    paintWaitWords(document.body, true);
    new MutationObserver(records => {
      const roots = new Set();
      for (const r of records) {
        const el = r.type === 'characterData' ? r.target.parentElement : r.target;
        if (el?.isConnected && /加载中|正在重试/.test(el.textContent)) roots.add(el);
      }
      for (const el of roots) if (el.isConnected && ![...roots].some(o => o !== el && o.contains(el))) paintWaitWords(el, true);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  const startLive = () => { if (document.body?.matches?.('.page--live')) { paintWaits(); watchWaitWords(); } };
  if (document.body) startLive();
  else if (document.readyState === 'loading') document.addEventListener?.('DOMContentLoaded', startLive, { once: true });
  window.LiveWait = { againSay, againMark, hasAgainMark, againHtml, againMarksHtml, paintAgainMarks, waitMissing, waitMissingHtml, busyHtml, WAIT_DELAY, WAIT_SLOW, WAIT_LONG, waitTrack, waitLamp, waitWord, againWord, smallWaitWords, isWait, isAgain, tailWait, waitCell, waitLine, lineSay, waitText, waitBusy, isBusy, paintWaits, waitLeft, waitTick, waited, paintWaitWords };
})();
