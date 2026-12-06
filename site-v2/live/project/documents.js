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
    if (!Number.isFinite(scan)) return open + dates.replace('<p class="cutoff">数据截至 ', '<p class="cutoff">归档扫描到 ') + close;
    const scanText = visitClock.format(scan);
    const text = !Number.isFinite(latest) ? `归档扫描到 ${scanText}`
      : Math.floor(scan / 60000) === Math.floor(latest / 60000) ? `最新一笔和归档扫描的时间都是 ${scanText}`
      : `最新一笔 ${visitClock.format(latest)} · 归档扫描到 ${scanText}`;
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
  return state?.data != null && state.meta.source === 'net' && state.viewer.kind === 'owner' && !window.LiveView?.isPublic();
}

export function mount(project, anchor, state, slot = false) {
  let frame, size, route, list, current, waiting, timer, note, loadedAt, absent = false;
  function clear() {
    clearTimeout(timer);
    waiting?.abort();
    size?.disconnect();
    frame?.remove();
    note?.remove();
    frame = size = route = list = current = waiting = note = loadedAt = timer = null;
  }
  function showNote(html) {
    if (!note) { note = document.createElement('p'); note.className = 'row__sub'; note.style.margin = '16px 0'; anchor.before(note); }
    note.innerHTML = html;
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
    if (waiting) { const request = waiting; waiting = null; request.abort(); }
    if (document.hidden) return;
    if (frame) showNote(loadedNote());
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
        size = new ResizeObserver(() => { if (frame?.contentDocument === doc) frame.style.height = doc.body.offsetHeight + 'px'; });
        size.observe(doc.body);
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
          if (form.hasAttribute('data-document-back') && list) return void read(list);
          const target = connection();
          if (!target) return clear();
          const url = address(action, target);
          for (const [name, value] of fields) url.searchParams.set(name, value);
          void read(url.pathname.slice(target.base.length) + url.search);
        });
        doc.addEventListener('change', ({ target }) => {
          if (target.form?.hasAttribute('data-document-autosubmit') && !target.hasAttribute('data-document-manual')) {
            target.form.requestSubmit();
          }
        });
      });
      anchor.before(frame);
    }
    current = url;
    loadedAt = new Date();
    if (project === 'wly0829.cn') html = html.replace(/(<dt>这段时间逐个记下<\/dt><dd>)(<b>[\d,]+<\/b> 个浏览器<\/dd>)/, '$1打开过页面的 $2');
    frame.srcdoc = policy + ownerTag(html.replace(/^\s*<!doctype html>/i, ''));
  }

  async function read(url) {
    if (!active()) return update();
    const target = connection();
    if (!target) return clear();
    waiting?.abort();
    const request = waiting = new AbortController();
    clearTimeout(timer); timer = null;
    if (slot && !absent && !frame) showNote(window.ProjectAdditions.readingHtml());
    try {
      const fetchDoc = async raw => {
        const headers = target.token ? { 'X-Cockpit-Device': target.token } : {};
        const result = await fetch(address(raw, target), {
          method: 'GET', headers, cache: 'no-store', credentials: 'omit',
          redirect: 'error', referrerPolicy: 'no-referrer',
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(window.Live.readWait)])
        });
        if (!result.ok && result.status !== 400) throw Object.assign(new Error('Document unavailable'), { status: result.status });
        return result.json();
      };
      if (!url) {
        const { url: found } = await fetchDoc(prefix + '?' + new URLSearchParams({ project }));
        if (request !== waiting || !active()) return;
        address(found, target);
        if (found !== route) current = list = null;
        route = found;
        if (frame?.contentDocument?.querySelector('details[open],input:focus,textarea:focus,select:focus')) return;
        url = current || route;
      }
      const { html, scan_through_at, latest_visit_at } = await fetchDoc(url);
      if (request === waiting && active() && target.token === connection()?.token) {
        if (typeof html !== 'string') throw new Error('Invalid document');
        note?.remove(); note = null; absent = false;
        show(project === 'wly0829.cn' ? visitCutoff(html, scan_through_at, latest_visit_at) : html, url);
      }
    } catch (error) {
      if (request === waiting && frame && active() && target.token === connection()?.token &&
          (error?.status >= 500 || !error?.status && error?.name !== 'AbortError')) {
        showNote(loadedNote());
        waiting = null;
        timer = setTimeout(() => read(url), 60000);
      } else if (request === waiting) {
        clear();
        // 后台说这个项目没有这份文档：收起，之后重读也不再留位。
        absent = error?.status === 404;
        if (error?.status !== 404 && error?.name !== 'AbortError' && active()) {
          const { readingHtml, retryStatus } = window.ProjectAdditions;
          showNote(readingHtml(retryStatus(new Date(Date.now() + 60000).toISOString())));
          timer = setTimeout(read, 60000);
        }
      }
    } finally {
      if (request === waiting) {
        waiting = null;
        if (active() && route) timer = setTimeout(read, 60000);
      }
    }
  }
  function update() {
    if (!shown()) clear();
    else if (!active()) pause();
    else if (!waiting && !timer) void read();
  }
  document.addEventListener('visibilitychange', update);
  addEventListener('pagehide', clear);
  addEventListener('pageshow', update);
  addEventListener('offline', update);
  addEventListener('online', update);
  addEventListener('storage', (event) => {
    if (event.key === 'wly-cockpit-device') clear();
  });
  update();
  return update;
}
