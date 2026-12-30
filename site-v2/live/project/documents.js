const namespace = '__documents';
const prefix = `/${namespace}/`;
const policy = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">`;
// M684（本人 11-24 定稿）：来访人栏目整块只给本人看，访客看不到。栏目标题旁后台写的“仅你可见”小牌，换成全站同一个“访客看不到”紫色小签（样子同实况的 .live-mark--rewritten）。
const VISITOR_TAG = '<span class="tag" style="border-radius:999px;padding:1px 8px;background:#eee7f7;color:#7757a5;font-size:13px;line-height:20px;font-weight:400">访客看不到</span>';
const ownerTag = html => html.replace(/(<h1>[^<]*)<span class="tag">仅你可见<\/span>(<\/h1>)/, `$1${VISITOR_TAG}$2`);
const visitClock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function visitCutoff(html, scanAt, latestAt) {
  const scan = Date.parse(scanAt), latest = Date.parse(latestAt);
  const cutoff = /<p class="cutoff">[^<]*<\/p>/;
  return html.replace(/(<div class="list-dates">)([\s\S]*?)(<\/div>)/, (_, open, dates, close) => {
    if (!Number.isFinite(scan)) return open + dates.replace('<p class="cutoff">数据截至 ', '<p class="cutoff">归档整理到 ') + close;
    const scanText = visitClock.format(scan);
    const text = !Number.isFinite(latest) ? `归档整理到 ${scanText}`
      : Math.floor(scan / 60000) === Math.floor(latest / 60000) ? `最新一笔 ${scanText} · 归档已跟上`
      : `最新一笔 ${visitClock.format(latest)} · 归档整理到 ${scanText}`;
    const note = `<p class="cutoff">${text}</p>`;
    return open + (cutoff.test(dates) ? dates.replace(cutoff, note) : dates + note) + close;
  });
}

// 项目文档（PCConfig owner_documents）有两个读口：家里网站走局域网读口；
// 公网 wly0829.cn 只给已配对设备，走 mcp.wly0829.cn/computer-access（只读 GET/HEAD）。没配对的不探。
function connection() {
  const port = Number(document.querySelector('meta[name="wly-lan-live-port"]')?.content);
  if (location.protocol === 'http:' && Number.isInteger(port) && port >= 1024 && port <= 65535 &&
      port !== Number(location.port)) return { origin: `http://${location.hostname}:${port}`, base: '', token: '' };
  if (location.protocol !== 'https:' || !['wly0829.cn', 'www.wly0829.cn'].includes(location.hostname)) return null;
  let token = '';
  try { token = localStorage.getItem('wly-cockpit-device') || ''; } catch { /* 存储关闭时按没配对算。 */ }
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? { origin: 'https://mcp.wly0829.cn', base: '/computer-access', token } : null;
}

// 项目正文确认是本人版（不是主动看的公开版、不是断连后的随站公开正文）：来访人卡留着位置（M1621）。
// 项目摘要还在暖机、刚好连不上、页面在后台，都只影响什么时候去读，不把卡整块收起。
// slot：有专门卡位的文档在等数时留细条；别的项目页读到了才放。
function owner(state) {
  return state?.data != null && state.meta.source === 'net' && state.viewer.kind === 'owner' &&
    !state.meta.withdrawn && !state.meta.publicationRevoked && state.viewer.device !== 'invalid' && !window.LiveView?.isPublic();
}

// 同一份列表或明细原地补数。来访人按详情地址、第几次来访按序号认，前面插入一行不借用原来的行。
function refresh(frame, source, editing, switching) {
  const doc = frame.contentDocument, next = new DOMParser().parseFromString(source, 'text/html');
  const selection = doc.getSelection();
  const selected = !switching && selection && !selection.isCollapsed ? selection.getRangeAt(0).commonAncestorContainer : null;
  const rect = frame.getBoundingClientRect();
  const mark = doc.querySelector('tbody tr:hover, article:hover') ||
    (rect.top < 0 && doc.elementFromPoint(frame.clientWidth / 2, 95 - rect.top)?.closest('tr, article, footer, form'));
  const position = () => rect.bottom < 0 ? frame.getBoundingClientRect().bottom :
    mark?.isConnected ? frame.getBoundingClientRect().top + mark.getBoundingClientRect().top : null;
  const top = position();
  const key = (node, i) => node.localName === 'tr' ? node.querySelector('form')?.getAttribute('action') || i :
    node.localName === 'article' ? node.querySelector('h2')?.firstChild?.data || i : node.localName === 'option' ? node.value : i;
  let complete = true;
  function patch(el, fresh) {
    if (el.isEqualNode(fresh)) return;
    if (el === selected || editing && el.hasAttribute?.('data-document-autosubmit')) { complete = false; return; }
    if (el.nodeType !== Node.ELEMENT_NODE) { el.data = fresh.data; return; }
    for (const a of [...el.attributes]) if (a.name !== 'open' && !fresh.hasAttribute(a.name)) el.removeAttribute(a.name);
    for (const a of fresh.attributes) if (el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value);
    const old = new Map([...el.childNodes].map((node, i) => [key(node, i), node]));
    const children = [...fresh.childNodes];
    if (!switching && el.matches('tbody,.timeline')) {
      // 正在操作或圈选的那一行离开本页时，下一轮再换，别把焦点交给另一位访客。
      const ids = new Set(children.map(key));
      for (const [id, row] of old) {
        if (!ids.has(id) && (row.contains(selected) || row.contains(doc.activeElement))) { complete = false; return; }
      }
    }
    let at = el.firstChild;
    for (const [i, child] of children.entries()) {
      const id = key(child, i), was = old.get(id);
      if (was?.nodeName !== child.nodeName) { el.insertBefore(child, at); continue; }
      old.delete(id);
      if (was !== at) (el.moveBefore || el.insertBefore).call(el, was, at);
      patch(was, child);
      at = was.nextSibling;
    }
    for (const node of old.values()) node.remove();
  }
  patch(doc.body, next.body);
  patch(doc.querySelector('style'), next.querySelector('style'));
  frame.style.height = doc.body.offsetHeight + 'px';
  const after = position();
  if (top != null && after != null && top !== after) window.scrollBy({ top: after - top, behavior: 'instant' });
  return complete;
}

export function mount(project, anchor, state, slot = false) {
  let frame, size, route, list, current, waiting, timer, note, loadedAt, absent = false;
  let rendered, editing, requested, due = 0;
  let failures = 0, manual;
  function schedule(url, failed = false) {
    const delay = failed && slot ? [2000, 4000][failures++] ?? 10000 : 60000;
    due = Date.now() + delay;
    timer = setTimeout(() => read(url), delay);
    if (failed && !frame) {
      const { readingHtml, retryStatus } = window.ProjectAdditions;
      showNote(readingHtml(retryStatus(new Date(due).toISOString())));
    }
  }
  function clear() {
    clearTimeout(timer);
    due = 0;
    failures = 0; manual = null;
    waiting?.abort();
    size?.disconnect();
    frame?.remove();
    note?.remove();
    frame = size = route = list = current = waiting = note = loadedAt = timer = null;
    rendered = editing = requested = null;
  }
  function showNote(html, sub = '') {
    if (!note) {
      note = document.createElement('p');
      note.className = frame ? 'site-document-status' : 'row__sub';
      (frame || anchor).before(note);
    }
    // 等数部件自带 status，只有纯文字提示需要外层播报。
    if (frame && !sub) note.setAttribute('role', 'status');
    else note.removeAttribute('role');
    if (sub) html += `<span class="site-document-status__sub">${sub}</span>`;
    note.innerHTML = frame ? `<span>${html}</span>` : html;
  }
  function select(url) {
    requested = url;
    frame.setAttribute('aria-busy', 'true');
    void read(url);
  }
  function cancelSelection() {
    requested = null;
    editing = false;
    frame.contentDocument.querySelector('[data-document-autosubmit]')?.reset();
    frame.removeAttribute('aria-busy');
  }
  const loadedNote = () => {
    const time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return window.LiveUI.esc(`页面载入于 ${time.format(loadedAt)}`);
  };
  const shown = () => owner(state());
  const active = () => shown() && !state().offline && !document.hidden && navigator.onLine;
  // 本人版还在、这会儿读不了（连不上电脑、断网、页面在后台）：停下读，留着上次读到的；回来后接着读
  function pause() {
    clearTimeout(timer); timer = null;
    if (state().offline || !navigator.onLine) due = 0;
    if (waiting) { const request = waiting; waiting = null; request.abort(); }
    if (document.hidden) return;
    if (frame) showNote(requested ? '连上后再读所选记录，表中仍是上次的结果' : loadedNote());
    else if (slot && !absent || note) showNote(window.ProjectAdditions.readingHtml(window.LiveUI.againWord));
  }

  function address(raw, target) {
    if (typeof raw !== 'string' || !raw.startsWith(prefix)) throw new Error('Invalid document address');
    const url = new URL(target.base + raw, target.origin);
    if (url.origin !== target.origin || !url.pathname.startsWith(target.base + prefix) || url.hash) {
      throw new Error('Invalid document address');
    }
    url.searchParams.set('view', 'owner');
    return url;
  }

  function show(html, url) {
    if (!frame) {
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-same-origin allow-forms');
      frame.referrerPolicy = 'no-referrer';
      frame.style.cssText = 'display:block;width:100%;border:0;margin:16px 0';
      frame.addEventListener('load', () => {
        const doc = frame?.contentDocument;
        if (!doc?.body || doc.URL !== 'about:srcdoc') return;
        if (doc.body.hasAttribute('data-document-list')) list = current;
        frame.title = doc.title || '项目文档';
        size?.disconnect();
        let heightFrame = 0;
        size = new ResizeObserver(() => {
          if (heightFrame) return;
          heightFrame = requestAnimationFrame(() => {
            heightFrame = 0;
            if (frame?.contentDocument === doc && doc.body) frame.style.height = doc.body.offsetHeight + 'px';
          });
        });
        size.observe(doc.body);
        doc.addEventListener('input', () => { editing = true; });
        // 文档区只读（M805：来访人备注功能废除，本人 11-24 21:57）：表单只用来筛选、翻页和返回，一律按 GET 重读，不写回后台
        doc.addEventListener('submit', event => {
          event.preventDefault();
          const form = event.target, button = event.submitter;
          const start = form.querySelector('[data-document-through]');
          const end = start && form.elements.namedItem(start.dataset.documentThrough);
          if (end?.value && start.value > end.value) {
            start.setCustomValidity(start.dataset.documentMessage);
            start.reportValidity();
            start.setCustomValidity('');
            return;
          }
          const action = button?.getAttribute('formaction') || form.getAttribute('action');
          const fields = new FormData(form, button);
          if (form.hasAttribute('data-document-autosubmit')) editing = false;
          if (form.hasAttribute('data-document-back') && list) return select(list);
          const target = connection();
          if (!target) return clear();
          const url = address(action, target);
          for (const [name, value] of fields) url.searchParams.set(name, value);
          select(url.pathname.slice(target.base.length) + url.search);
        });
        doc.addEventListener('change', ({ target }) => {
          if (target.form?.hasAttribute('data-document-autosubmit') && !target.hasAttribute('data-document-manual')) {
            target.form.requestSubmit();
          }
        });
      });
      anchor.before(frame);
    }
    loadedAt = new Date();
    if (project === 'wly0829.cn') html = html.replace(/(<dt>这段时间逐个记下<\/dt><dd>)(<b>[\d,]+<\/b> 个浏览器<\/dd>)/, '$1打开过页面的 $2');
    const source = policy + ownerTag(html.replace(/^\s*<!doctype html>/i, ''));
    const doc = frame.contentDocument;
    if (doc?.URL === 'about:srcdoc' && current?.split('?')[0] === url.split('?')[0]) {
      if (doc.body.hasAttribute('data-document-list')) list = url;
      if (source !== rendered) rendered = refresh(frame, source, editing, requested) ? source : null;
      if (requested && !editing) doc.querySelector('[data-document-autosubmit]')?.reset();
      // 手填后 value 不再跟着默认属性变。回包途中又开始编辑时保留新草稿。
      if (!editing) for (const date of doc.querySelectorAll('input[type="date"]')) {
        const value = date.getAttribute('value');
        if (date.value !== value) date.value = value;
      }
    } else {
      editing = false;
      frame.srcdoc = rendered = source;
    }
    current = url;
  }

  async function read(url) {
    if (!active()) return update();
    const target = connection();
    if (!target) return clear();
    waiting?.abort();
    const request = waiting = new AbortController();
    request.report = { missed: true };
    const valid = () => request === waiting && active() && target.token === connection()?.token;
    clearTimeout(timer); timer = null; due = 0;
    if (requested) showNote(window.ProjectAdditions.readingLine(window.LiveUI.waitWord, '所选来访记录'), '表中仍是上次的结果');
    if (slot && !absent && !frame) showNote(window.ProjectAdditions.readingHtml());
    try {
      let reconnected = false;
      const fetchDoc = async raw => {
        const deadline = !AbortSignal.any && window.LiveView.deadline(request.signal, window.Live.readWait);
        const signal = deadline.signal || AbortSignal.any([request.signal, AbortSignal.timeout(window.Live.readWait)]);
        const headers = target.token ? { 'X-Cockpit-Device': target.token } : {};
        const endpoint = address(raw, target);
        const get = async () => {
          const result = await fetch(endpoint, { headers, cache: 'no-store', credentials: 'omit',
            redirect: 'error', referrerPolicy: 'no-referrer', signal });
          if (!result.ok && (requested || result.status !== 400)) throw Object.assign(new Error('Document unavailable'), { status: result.status });
          return result.json();
        };
        try { return await get(); }
        catch (error) {
          // 文档不走 Live.get。首次断流沿用原地址、配对和截止时间串行补一笔。
          if (!slot || failures || reconnected || error?.name !== 'TypeError' || signal.aborted || !valid()) throw error;
          reconnected = true;
          return await get();
        } finally { deadline.release?.(); }
      };
      if (!url) {
        const { url: found } = await fetchDoc(prefix + '?' + new URLSearchParams({ project }));
        if (!valid()) return;
        address(found, target);
        if (found !== route) {
          current = list = null;
          if (requested) cancelSelection();
        }
        route = found;
        url = requested || current || route;
      }
      const { html, scan_through_at, latest_visit_at } = await fetchDoc(url);
      if (valid()) {
        if (typeof html !== 'string') throw new Error('Invalid document');
        const before = rendered;
        show(project === 'wly0829.cn' ? visitCutoff(html, scan_through_at, latest_visit_at) : html, url);
        frame.removeAttribute('aria-busy');
        note?.remove(); note = null; absent = false;
        Object.assign(request.report, { missed: false, changed: rendered !== before });
        failures = 0;
        requested = null;
      }
    } catch (error) {
      const denied = [401, 403, 404].includes(error?.status);
      if (valid() && requested && !denied && error?.name !== 'AbortError') {
        // 回到表中实际展示的条件。下次静默轮询也只刷新这一页。
        cancelSelection();
        showNote('这次切换没读到，仍显示上次的结果。可再试一次。 ' + loadedNote());
      } else if (valid() && (frame || slot) &&
          ([408, 429].includes(error?.status) || error?.status >= 500 || !error?.status && error?.name !== 'AbortError')) {
        if (frame) showNote(loadedNote());
        waiting = null;
        schedule(url, true);
      } else if (request === waiting) {
        const retry = !denied && valid() && error?.name !== 'AbortError';
        if (denied) request.report.missed = false;
        clear();
        // 后台说这个项目没有这份文档：收起，之后重读也不再留位。
        absent = error?.status === 404;
        if (retry) schedule(null, true);
      }
    } finally {
      if (request === waiting) {
        waiting = null;
        if (!shown() || target.token !== connection()?.token) clear();
        else if (active() && route) schedule();
      }
    }
  }
  function update() {
    if (!shown()) clear();
    else if (!active()) pause();
    else if (!waiting && !timer) {
      const left = due - Date.now();
      if (left > 0) timer = setTimeout(read, left);
      else void read();
    }
  }
  document.addEventListener('visibilitychange', update);
  addEventListener('pagehide', clear);
  addEventListener('pageshow', update);
  addEventListener('offline', update);
  addEventListener('online', update);
  addEventListener('storage', (event) => {
    if (event.key === 'wly-cockpit-device' || event.key === null) clear();
  });
  // 跟主读数同时取，已在读就等原笔。主包即便是 304，也在本次停转时合计这份结果。
  if (slot) document.querySelector('.live-at')?.addEventListener('click', event => {
    if (!active() || event.currentTarget.hasAttribute('aria-busy')) return;
    failures = 0;
    if (!waiting) void read(requested || current || route);
    manual = waiting?.report;
  }, true);
  update();
  return () => {
    update();
    const parts = state().refreshParts;
    if (manual && parts) { parts.push(manual); manual = null; }
  };
}
