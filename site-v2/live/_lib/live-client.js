// 实况正文只在打开的页面里留一份，按设备、受众和筛选分开。
(() => {
  'use strict';
  // 正式站（wly0829.cn 和 www）连正式接口；本机、局域网预览和扫描走自己的 /__live/ 代理
  const site = /(^|\.)wly0829\.cn$/i.test(location.hostname);
  const base = site ? 'https://live.wly0829.cn/computer-access/live/v1/' : '/__live/';
  const ownerBase = site ? 'https://mcp.wly0829.cn/computer-access/live/v1/' : base;
  const PAIR_URL = site ? 'https://mcp.wly0829.cn/computer-access/api/cockpit-device/pair' : '/__computer/cockpit-device/pair';
  const fixture = new URLSearchParams(location.search).get('fixture');
  // “看公开版”只管实况页（/live/ 下面）；根首页、授权与状态、连接电脑等没有访客版，本人设备上始终按本人读（本人 11-22 09:29，M518）。
  const livePage = /^\/live(?:\/|$)/.test(location.pathname);
  let publicView = livePage && (() => {
    if (window.LiveView) return window.LiveView.isPublic();
    try { return window.sessionStorage?.getItem('wly-live-view') === 'public'; }
    catch { return false; } // 浏览器禁用会话存储时没有已保存的选择。
  })();
  const lanPort = Number(globalThis.document?.querySelector?.('meta[name="wly-lan-live-port"]')?.content);
  const lanBase = !site && location.protocol === 'http:' && location.port === '8829' &&
    Number.isInteger(lanPort) && lanPort >= 1024 && lanPort <= 65535 && lanPort !== 8829
    ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '';
  function readRequest(path, token) {
    const lan = Boolean(lanBase && !token && !publicView && path.split('?')[0] !== 'access');
    const headers = lan ? {} : opened.headers(token);
    const direct = headers['X-Cockpit-Device'] || path.split('?')[0] === ACCESS;
    return { lan, url: (lan ? lanBase : direct ? ownerBase : base) + path, headers,
      credentials: lan || site ? 'omit' : 'same-origin' };
  }
  // 受众与设备标记照旧；此前保存的正文开页即清。
  const prefix = () => 'wly-live-v2:' + (fixture === null ? 'net' : 'fixture:' + fixture) + ':' + (publicView ? 'public:' : '');
  const oldBrowserCopy = /^wly-live-v2:(?:net|fixture:.*?):(?:public:)?(?:none|[a-f0-9]+):(?:owner|public):/;
  const visitorPolicy = 'policy-11'; // 与后端导出和云端接口的访客规则代号一致。
  const liveHome = /^\/live(?:\/(?:index\.html)?)?$/.test(location.pathname);
  const liveRoute = location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
  const fallbackPanels = liveHome || /^\/live\/computer(?:\/(?:index\.html)?)?$/.test(location.pathname);
  const loadingBanner = fallbackPanels || /^\/live\/storage(?:\/(?:index\.html)?)?$/.test(location.pathname);
  const offlinePage = /^\/(?:live|computer-access)(?:\/|$)/.test(location.pathname);
  const backupPages = offlinePage && fixture === null;
  const validAudience = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const visibilityRevision = row => [row?.visibility_revision, row?.data?.visibility_revision].find(validAudience) || null;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith('wly-live-v1:') || oldBrowserCopy.test(key)) localStorage.removeItem(key);
    }
  } catch { /* 浏览器可能禁用存储。 */ }
  // 演示：?fixture&slow=3000 让示意数晚 3 秒到（看加载中）；slow=12000 看“这块要多读一会儿”。真数不认这个开关。
  const demoSlow = fixture === null ? 0 : Math.max(0, Number(new URLSearchParams(location.search).get('slow')) || 0);
  // 示意数只给预览看样子：站内 /live/ 链接都带上示意参数，点进点出都还是示意数（页眉“实况”等不归页面拼的链接也补上）。
  // 第一层那套示意数（本人 ?fixture、访客 ?fixture=public）的项目名册单薄，名册换成 47 个项目那套；从那套回到别的页再换回来。
  // 真数网址不带 fixture，这段不起作用。
  function fixtureFor(path, linked, current) {
    const sets = { '': 'review1-projects', public: 'review1-projects-public' };
    const back = { 'review1-projects': '', 'review1-projects-public': 'public' };
    if (linked !== null && linked !== current) return null;   // 链接自己指定了别的示意数，照它
    const projectPage = path === '/live/projects/' || path === '/live/project/';
    const want = path === '/live/projects/' && current in sets ? sets[current] : !projectPage && current in back ? back[current] : current;
    return want === linked ? null : want;
  }
  if (fixture !== null && typeof MutationObserver === 'function' && typeof document === 'object') {
    const carry = (a) => {
      const raw = a.getAttribute('href');
      if (!raw || !raw.startsWith('/live/')) return;
      const url = new URL(raw, location.origin), want = fixtureFor(url.pathname, url.searchParams.get('fixture'), fixture);
      if (want === null) return;
      url.searchParams.set('fixture', want);
      a.setAttribute('href', url.pathname + url.search.replace(/([?&]fixture)=(?=&|$)/, '$1') + url.hash);
    };
    const sweep = (node) => { if (node.matches?.('a[href]')) carry(node); node.querySelectorAll?.('a[href^="/live/"]').forEach(carry); };
    new MutationObserver((list) => { for (const m of list) if (m.type === 'attributes') carry(m.target); else m.addedNodes.forEach(sweep); })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
    sweep(document);
  }
  const entries = new Map();
  const ACCESS = 'access';
  let readSequence = 0;
  // RF142：只把可枚举的页卡名写到请求上，与资源缓存键和筛选参数分开。
  const navigationType = (() => { try { return performance.getEntriesByType('navigation')[0]?.type; } catch { return null; } })();
  const opened = (() => {
    const pages = ('home agents agents/opening apps automation automation/category automation/how automation/run automation/work ' +
      'backup backups chat chats computer environment issue item items laptop ledger notifications phone phone/apps power ' +
      'project projects records security smooth startup storage task tasks traffic usage').split(' ');
    const pageOf = path => {
      const match = /^\/live(?:\/(.*))?$/.exec(path || '');
      const name = match?.[1]?.replace(/(?:^|\/)index\.html$/, '').replace(/\/$/, '') || 'home';
      return match && pages.includes(name) ? name : '';
    };
    const page = pageOf(location.pathname);
    const homeCards = 'needs chats ledger computer phone tasks backups projects'.split(' ');
    const links = {
      computer: 'storage traffic power smooth apps usage security environment',
      phone: 'phone/apps notifications backups', items: 'item', chats: 'chat', ledger: 'issue',
      tasks: 'task automation', automation: 'task tasks', projects: 'project records', project: 'records', backups: 'backup'
    };
    const dossier = { '#lead-more': 'summary', '#questions-more': 'questions', '#events-more': 'events', '#raw-more': 'raw' };
    const folds = {
      home: { ...Object.fromEntries(homeCards.map(name => [`#${name} details`, name])),
        '[data-part="more-changes"]': ['projects', /^projects\/changes$/] },
      chats: { '[data-detail]': ['detail', /^chats\//], '.chat-think': 'thinking', 'details.row__sub': 'helpers', 'details.row__text,.lb-card__more': 'recent' },
      items: { '[data-detail]': ['detail', /^items\//], '[data-text-toggle],details.brief': 'summary' },
      item: dossier, issue: dossier, ledger: { '#working-more': 'working', '#waiting-more': 'waiting' },
      chat: { '#helpers-more': 'helpers', '#log-more': 'log' }, task: { '#runs-more': 'runs', 'details.brief': 'summary' },
      backup: { '#files-more': ['files', /^backups\/[^/]+\/files$/], '.backup-path': 'locations' },
      backups: { '#more': 'sets', '.backup-note': 'restore' },
      computer: { '#stability-more,.stability-panel details': ['stability', /^computer\/stability$/], '.display-recovery': 'display-recovery' },
      storage: { '#volumes-more': 'volumes', '#ssd-more': 'ssd', '#categories-more,.storage-cleanup': 'categories', '#database-details': 'database' },
      projects: { '#active-more': 'active', '#frozen-more': 'frozen', '#changes-more': 'changes' },
      project: { '[data-part="detail"]': 'detail', '.pj-sec [data-p="more"],.pj-all': ['section', /^projects\/[^/]+\/records$/],
        '.pj-notes': 'notes', '.pj-rh-events': 'version-history' },
      records: { '#archive-records': ['archives', /^projects\/[^/]+\/records$/] },
      notifications: { '.delivery-associations': 'associations', '[data-batch-fold]': 'batches', '.delivery-message': 'message', '[data-delivery-process]': 'process' },
      environment: { '.env-path,.env-details:not(.env-normal > .env-details)': el => el.closest('.grp')?.dataset.key === 'runtime' ? 'runtime' : 'startup' },
      phone: { 'details': 'details' },
      apps: { 'details': 'details' }, security: { '.vz-audit__head,.security-audit-group details': 'audit' }
    };
    let current, pageSent = navigationType === 'reload' || !!window.LiveView?.switched;
    const summaries = new WeakMap();
    const cardPrefix = 'card/' + page + '/';
    const cardKey = name => cardPrefix + name;
    const isCard = key => typeof key === 'string' && key.startsWith(cardPrefix) && /^[a-z0-9_-]+$/.test(key.slice(cardPrefix.length));
    const add = (url, key) => url + (url.includes('?') ? '&' : '?') + 'opened=' + key;
    const visible = () => !document.hidden && !document.prerendering;
    const headers = token => {
      if (window.LiveView) return window.LiveView.headers(token);
      if (publicView) return site ? {} : { 'X-Wly-View': 'public' };
      return token ? { 'X-Cockpit-Device': token } : {};
    };
    async function send(key) {
      if (!page || fixture !== null || !visible() || publicPaused) return;
      const requestHeaders = headers(device());
      if (!requestHeaders['X-Cockpit-Device']) return;
      try {
        await fetch(add(ownerBase + 'home', key), { cache: 'no-store', credentials: site ? 'omit' : 'same-origin',
          headers: requestHeaders, keepalive: true, signal: AbortSignal.timeout(15000) });
      } catch { /* 计数随一次打开发送，失败不重试。 */ }
    }
    function linkKey(link) {
      const target = new URL(link.href, location.href);
      if (target.origin !== location.origin || target.searchParams.has('fixture') || link.matches('.back,[data-back],[download]')) return;
      const to = pageOf(target.pathname);
      if (to === page && isCard(link.dataset.liveOpened)) return link.dataset.liveOpened;
      if (!to || to === page) return;
      if (page === 'home') {
        const name = link.closest('.card')?.id;
        return homeCards.includes(name) ? cardKey(name) : undefined;
      }
      if (links[page]?.split(' ').includes(to)) return cardKey(to.split('/').at(-1));
    }
    function click(e) {
      if (!e.isTrusted || !e.target.closest || e.defaultPrevented || e.altKey || !visible()) return;
      const target = e.target, link = target.closest('a[href]');
      if (link) { const key = linkKey(link); if (key) send(key); return; }
      if (e.type === 'auxclick') return;
      const control = target.closest('summary,button,[role="button"],input,select,textarea,[contenteditable],[role="link"]');
      if (!control) { if (!window.getSelection?.()?.toString().trim()) homeLink(target.closest('.card')); return; }
      const detail = control.matches('summary') ? control.parentElement : null;
      const el = detail || control;
      if (detail && (detail.tagName !== 'DETAILS' || detail.open)) return;
      if (!detail && control.getAttribute('aria-expanded') !== 'false') return;
      for (const [selector, value] of Object.entries(folds[page] || {})) {
        if (!el.matches(selector)) continue;
        const [name, resource] = Array.isArray(value) ? value : [typeof value === 'function' ? value(el) : value];
        const key = cardKey(name);
        if (detail) summaries.set(detail, { key, event: e });
        else {
          const action = current = { event: e, resource, key };
          setTimeout(() => {
            if (current === action) current = null;
            if (!action.sent && control.getAttribute('aria-expanded') === 'true') send(key);
          }, 0);
        }
        return;
      }
    }
    function homeLink(card) {
      if (page !== 'home' || !homeCards.includes(card?.id)) return;
      const link = card.querySelector('.head__link');
      const key = link && linkKey(link);
      if (key) send(key);
    }
    if (page && fixture === null) {
      document.addEventListener('click', click, true);
      document.addEventListener('auxclick', e => { if (e.button === 1) click(e); }, true);
      if (page === 'home') document.addEventListener('keydown', e => {
        if (e.isTrusted && e.key === 'Enter' && e.target.matches?.('.card')) homeLink(e.target);
      }, true);
      document.addEventListener('toggle', e => {
        const action = summaries.get(e.target);
        summaries.delete(e.target);
        if (action && !action.event.defaultPrevented && e.target.open) send(action.key);
      }, true);
    }
    window.addEventListener?.('pageshow', event => {
      if (!event.persisted || !livePage) return;
      // 别页已经切版时，后退可能直接恢复旧文档。沿用切版入口，普通返回只补到期的读数。
      let view;
      try { view = window.sessionStorage?.getItem('wly-live-view'); } catch { /* 没有可核对的选择。 */ }
      if ((view === 'owner' || view === 'public') && (view === 'public') !== publicView) return reloadPage();
      if (document.documentElement.classList.contains('live-recheck')) return reloadPage();
      if (pageSent) send('page/' + page);
      if (weeklyListener) {
        weeklyDue = document.hidden;
        if (!weeklyDue) releaseId();
      }
      refresh('resume');
    });
    return {
      headers,
      card(key) { if (isCard(key)) return send(key); },
      attach(url, e, isInitial, requestHeaders, card) {
        if (!page || fixture !== null || !visible() || !requestHeaders['X-Cockpit-Device']) return url;
        if (isCard(card)) return add(url, card);
        if (current?.event.eventPhase && !current.sent && current.resource?.test(e.resource)) {
          current.sent = true;
          return add(url, current.key);
        }
        if (isInitial && !pageSent) {
          pageSent = true;
          // 开场读口不接受查询参数，沿用卡片单独报数的请求。
          if (e.resource === 'agents/startup') send('page/' + page);
          else return add(url, 'page/' + page);
        }
        return url;
      }
    };
  })();
  const currentEntries = () => [...entries.values()].filter(e => e.token === device());
  const connectionEntries = () => currentEntries().filter(e => !e.stopped);
  const publicPauseText = '实况暂时不公开';
  let publicPaused = false, publicationVersion = 0, pausedEntry;
  const directOrigin = e => Boolean(opened.headers(e.token)['X-Cockpit-Device'] || e.path === ACCESS);
  let connectionSequence = 0, confirmedHostOff = null, offReadSequence = 0, hostOffProbe = null, hostOffProbeAt = 0;
  function observedConnection(e, link, liveRead = false) {
    if (hostOffline(link) || link?.state === 'offline' && isMain(e)) window.showRestart?.clear();
    if (hostOffline(link)) {
      confirmedHostOff = link = { ...link, state: 'offline', offSince: stampOf(link.offSince) || confirmedHostOff?.offSince || null };
      offReadSequence = readSequence;
    } else if (confirmedHostOff && isMain(e) && e.readId > offReadSequence &&
        (liveRead && link.state === 'online' || offlinePage && (link.state === 'online' || !directOrigin(e)))) {
      confirmedHostOff = null;
      hostOffProbeAt = 0;
    }
    e.receivedAt = ++connectionSequence;
    e.link = e.validatedLink = link;
  }
  const FRESH_WAIT_MS = 10000, MISSES_TO_DISCONNECT = 3, RETRY_MS = 10000;
  // 一笔读数最多等 28 秒：公网转发层等家里电脑最多 22 秒，读不全再取云端备用包最多 5 秒，整笔落在 28 秒内。
  // 还在传的正文不提前掐断。首份正文或手点重读停住时可串行换一次，两次共用这 28 秒。
  // 一笔等多久和下一笔何时读分开算，刷新间隔见 pollEvery。
  const READ_WAIT_MS = 28000;
  // 主数据的请求到第 15 秒还没回，记一次读不到（不掐断、不重发）；32、51 秒那两刻在 28 秒掐断后已撤掉，不会再记。
  // 一次不够判“连不上”，仍按连续三次读不到判；请求一回来照常清零，所以 22 秒内回来的正常读数不会被判断线。
  const QUIET_MISS_MS = [15000, 32000, 51000];
  const SECTION_WAIT_MS = 20000, RECONNECTING = '连不上，正在重连';
  const sectionWaiting = e => e.sectionUnavailable && ['home', 'tasks'].includes(e.resource);
  const sectionDeadline = e => e.failSince + SECTION_WAIT_MS;
  // 连上那一刻：整页所有块马上重取；网站出了新版就整页重新载入，回到原来看的位置（本人 07:52“连上我看公网还不是新的页面”）。
  const RELOAD_Y = 'wly-live-reload-y';
  let loadedRelease = null, restoreY = (() => { try { const y = sessionStorage.getItem(RELOAD_Y); sessionStorage.removeItem(RELOAD_Y); return y == null ? null : Number(y); } catch { return null; } })();
  let currentRelease = window.LiveView?.switched?.release;
  let weeklyListener, weeklyKey, weeklyDue, checkingRelease;
  function releaseId() {
    if (weeklyListener && checkingRelease) return checkingRelease;
    const request = fetch('/release-identity.json' + '?at=' + Date.now(), { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) })
      .then(r => r.ok ? r.json() : null).then(j => {
        if (checkingRelease === request && j?.release_id) {
          weeklyKey = j.weekly_new_key;
          weeklyListener?.(weeklyKey);
        }
        return j?.release_id || null;
      }).catch(() => null).finally(() => { if (checkingRelease === request) checkingRelease = null; });
    return checkingRelease = request;
  }
  function reloadPage() {
    if (window.LiveUI?.rememberHeaderPosition) window.LiveUI.rememberHeaderPosition();
    else try { sessionStorage.setItem(RELOAD_Y, String(Math.round(globalThis.scrollY || 0))); } catch { /* 由浏览器恢复位置 */ }
    location.reload();
  }
  function reconnected() {
    later(() => refresh('reconnect'), 0);
    Promise.all([loadedRelease, releaseId()]).then(([was, now]) => { if (was && now && was !== now) reloadPage(); });
  }
  let mainResource = null;
  // 翻页只管它自己那一处：读不到不算整页连不上，也不当本页主数据（M553）
  const paged = e => new URLSearchParams(e.query).has('cursor') || e.resource.startsWith('chats/') && new URLSearchParams(e.query).has('before');
  const GENERATION = 'X-Live-Visitor-Content-Generation';
  const ORIGIN_SYNC = 'X-Live-Origin-Sync';
  const liveInstance = response => /^(?:W\/)?"live-([a-f0-9]{16})-/.exec(response.headers.get('ETag'))?.[1];
  function firstPage(e) {
    const query = new URLSearchParams(e.query);
    if (!query.has('cursor')) return null;
    query.delete('cursor');
    return entries.get(e.identity + ':' + e.resource + (query.size ? '?' + query : ''));
  }
  function firstPageGeneration(e) {
    return firstPage(e)?.visitorGeneration;
  }
  const generationExpired = (response, body) => response.status === 409 && body?.error === 'live_visitor_generation_expired';
  const screenGroup = liveRoute === '';
  const pageQuery = new URLSearchParams(location.search);
  const timeProject = 'projects/timeaudit', week = timeProject + '/records?section=days';
  const timePair = liveRoute === '/live/project' ? pageQuery.get('id') === 'timeaudit'
    : liveRoute === '/live/records' && (pageQuery.get('project') || pageQuery.get('id')) === 'timeaudit' &&
      pageQuery.get('section') === 'days' && !pageQuery.has('cursor');
  const activeProjects = 'projects?state=active';
  const pairedGroup = timePair && liveRoute === '/live/records';
  const tableGroup = liveRoute === '/live/projects' ? 'projects' : ['/live/automation/category', '/live/automation/how'].includes(liveRoute) ? 'automation' : null;
  const smoothKey = liveRoute === '/live/smooth' && 'computer/smooth';
  const standaloneGroup = smoothKey ? 'smooth' : liveRoute === '/live/agents' ? 'agents' : tableGroup;
  const detailGroup = standaloneGroup || (liveRoute === '/live/security' ? 'security'
    : timePair || liveRoute === '/live/project' && pageQuery.get('id') === 'pcconfig' ? 'blackbox' : null);
  const directGroup = screenGroup ? 'screen' : detailGroup || /^\/live\/(items|chats)$/.exec(liveRoute)?.[1];
  const itemKeys = ['items', 'items/closed', 'reports'], chatKeys = ['chats', 'chats?window=72h'];
  // 新组可附带其余时段或名单。旧组仍能独立交付主表，缺的读口另核普通目录。
  const projectExtraKeys = new Set(['projects?state=frozen', 'projects/changes']);
  const extraKeys = new Set(tableGroup === 'projects' ? projectExtraKeys
    : detailGroup === 'security' ? ['computer/security?range=24h', 'computer/security?range=7d'] : []);
  const groupKeys = new Set(screenGroup ? ['screen']
    : smoothKey ? [smoothKey] : tableGroup === 'projects' ? [activeProjects, ...extraKeys] : standaloneGroup ? [standaloneGroup]
    : detailGroup === 'security' ? ['computer/security', ...extraKeys]
    : detailGroup === 'blackbox' ? ['projects/pcconfig', timeProject, week]
    : directGroup === 'items' ? itemKeys : chatKeys);
  const groupTag = '"visitor-group-';
  const restartGroup = { name: 'restart', keys: new Set(['computer/restart']) };
  const mainGroup = { name: directGroup, keys: groupKeys };
  const boardSummary = 'automation?view=summary';
  const boardGroup = liveRoute === '/live/automation' && { name: 'automation', keys: new Set([boardSummary,
    'automation/runs?scope=board&status=running', 'automation/runs?scope=board&status=finished']) };
  const boardRoute = e => boardGroup && boardGroup.keys.has(e.path);
  const sessionDetail = e => e.resource === 'computer/smooth' && new URLSearchParams(e.query).has('session');
  const smoothWeekKey = smoothKey && 'computer/smooth?range=7d';
  const smoothWeekGroup = smoothKey && { name: 'smooth7d', keys: new Set([smoothWeekKey]) };
  // 两个时段可能同时刷新，各自只共用本组在途的状态和正文。
  const readingGroup = e => boardRoute(e) ? boardGroup : e.path === smoothWeekKey ? smoothWeekGroup : mainGroup;
  let groupSeen = false, groupRetryAt = 0;
  function groupRoute(e) {
    if (!directGroup || performance.now() < groupRetryAt) return false;
    if (extraKeys.has(e.path)) return mainGroup.available?.has(e.path) || false;
    if (screenGroup) return e.path === 'screen';
    if (detailGroup === 'blackbox') return timePair ? e.path === timeProject || e.path === week : e.path === 'projects/pcconfig';
    return readingGroup(e).keys.has(e.path) || !detailGroup &&
      (e.path === 'home?view=header' || directGroup === 'chats' && e.path === 'home');
  }
  const visitorHost = location.hostname === 'wly0829.cn' || location.hostname === 'www.wly0829.cn';
  const connectAuth = liveRoute === '/mcp' || liveRoute === '/computer-access';
  const edgeLimited = status => status === 429 && (livePage || screenGroup || connectAuth) && visitorHost && fixture === null;
  const transient4xx = status => status === 408 || edgeLimited(status);
  const LIMIT_RETRY_MS = 60000;
  // 边缘限流页可能没有跨域头。保留浏览器报告的 0，只复用 429 的重试间隔。
  const newEdgeState = () => ({ misses: 0, until: 0 });
  let edgeState = newEdgeState();
  const limitDelay = e => e.opaqueLimit ? Math.max(0, edgeState.until - Date.now()) : LIMIT_RETRY_MS;
  const limitedRead = (e, status = e.status) => edgeLimited(status) || status === 0 && e.opaqueLimit && edgeState.until > Date.now();
  const backingOff = e => limitedRead(e) && e.failure?.retryAt > Date.now() && e.token === device();
  const rateLimited = () => edgeState.until > Date.now() || connectionEntries().some(e => e.listeners.size && (backingOff(e) || e.itemRetry?.limitedUntil > Date.now()));
  function resumeOwner() {
    if (!device()) return;
    if (!publicView && !rateLimited() && !backupAllowed() && !fallbackFile && !previousAt && !previousParts()) return;
    // 切回或手动恢复本人直连时，清掉限流倒数、旧公开备用、访客正文和陈旧预览，由调用方立即直连。
    publicView = false;
    edgeState = newEdgeState();
    resetFallback();
    clearPrevious();
    for (const e of currentEntries()) {
      e.etag = e.visitorGeneration = null;
      if (e.viewer?.kind !== 'owner' && (e.data !== null || e.publicFallback)) forgetData(e);
      if (e.pending || e.itemRetry) resetReadStatus(e);
      else if (backingOff(e)) clearFailure(e);
      e.opaqueLimit = false;
    }
  }
  const limitText = '实况访问已达上限';
  // 配对设备切到公开版时仍按设备隔开本页记录，但读口本身是匿名的。
  const directVisitor = e => fixture === null && visitorHost &&
    !e.variantBase && !opened.headers(e.token)['X-Cockpit-Device'] && !pairing && !publicPaused;
  const directQA = globalThis.navigator?.webdriver && window.__visitorDirectQA;
  const directOverride = typeof directQA?.enabled === 'boolean' ? directQA.enabled : null;
  const directDir = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/visitor-content/index.json';
  const directMeta = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/fallback.json';
  const HOST_WATCH_URL = 'https://wly-host-watch.password-factor-service.workers.dev/';
  const directAge = (row, path) => row?.max_age_seconds?.[path] === 3600 &&
    !['home', 'home?view=header', 'pages/home-v1'].includes(path) ? 3_600_000 : 1_800_000;
  function routeTimestamp(value) {
    if (typeof value !== 'string' ||
        !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
    const time = Date.parse(value), day = value.slice(0, 10);
    // Date.parse 会把二月三十日归到三月。
    return Number.isFinite(time) && new Date(day).toISOString().startsWith(day) ? time : NaN;
  }
  function routePublication(row, path, now, published = Date.parse(row.published_at ?? row.at)) {
    const routeAt = Object.hasOwn(row.route_at || {}, path) ? routeTimestamp(row.route_at[path]) : published;
    return published <= now && routeAt <= now ? Math.min(published, routeAt) : NaN;
  }
  const groupAge = name => name === 'restart' ? 120_000 :
    ['security', 'smooth', 'smooth7d', 'backups', 'projects', 'blackbox'].includes(name) ? 3_600_000 : 1_800_000;
  const directHedge = 2_800, directBudget = 4_200;
  function currentChatReading(data, now) {
    const chats = data?.chats;
    const read = Date.parse(chats?.source_at ?? chats?.root_counts?.at ?? chats?.board?.as_of ?? chats?.at);
    return now - read < 15 * 60_000;
  }
  let directFirst, cachedDirectory = null, directSwitch = directOverride, directRetryAt = 0;
  const directEnabled = () => directOverride !== false && Date.now() >= directRetryAt;
  const visitorHardware = e => e.path === HARDWARE && fallbackPanels && directVisitor(e);
  // entry 已经按键排序。只认与公开目录完全相同的分组和数字游标。
  function isRecordVariant(e) {
    const section = /^(?:cursor=\d{1,9}&)?section=(\w+)$/.exec(e.query)?.[1];
    return e.resource === 'projects/phone-collector/records' && section === 'traffic_days30' ||
      e.resource === 'projects/pcconfig/records' && ['software', 'runtimes', 'startup', 'software_changes', 'software_versions',
        'startup_summary', 'startup_own', 'startup_windows', 'startup_other', 'startup_changes'].includes(section);
  }
  const excerptDay = e => e.resource === 'automation/runs' && /^category=excerpt&(?:cursor=\d{1,9}&)?date=\d{4}-\d\d-\d\d$/.test(e.query);
  const isProjectDetail = e => /^projects\/[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(e.resource) && !['projects/changes', 'projects/artifacts'].includes(e.resource) && !e.query;
  const isProjectArtifacts = e => /^projects\/[a-zA-Z][a-zA-Z0-9_.-]{0,79}\/artifacts$/.test(e.resource) && (!e.query || /^cursor=\d{1,9}$/.test(e.query));
  const isProjectRecordFirst = e => /^projects\/[a-zA-Z][a-zA-Z0-9_.-]{0,79}\/records$/.test(e.resource) && /^section=[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(e.query);
  const isProjectChangesFirst = e => e.resource === 'projects/changes' && /^project=[a-zA-Z][a-zA-Z0-9_.-]{0,79}(?:&range=(?:30d|all))?$/.test(e.query);
  const isProjectDirect = e => isProjectDetail(e) || isProjectArtifacts(e) || isProjectRecordFirst(e) || isProjectChangesFirst(e);
  const onlineOnly = e => e.resource === 'agents/startup' || e.resource.startsWith('automation/types/') ||
    /^projects\/(?!(?:changes|artifacts)$)/.test(e.resource) && !isRecordVariant(e) && !isProjectDetail(e) && !isProjectArtifacts(e) && !isProjectRecordFirst(e) ||
    new URLSearchParams(e.query).has('project') && !isProjectChangesFirst(e) ||
    new URLSearchParams(e.query).has('date') && !excerptDay(e);
  function canReadDirect(e, card, replace, generation) {
    // 续页只直读和首批同代的正文。
    const continuation = generation && (isRecordVariant(e) || excerptDay(e) || isProjectArtifacts(e) ||
      liveRoute === '/live/tasks' && /^tasks\?cursor=\d+&scope=scheduled$/.test(e.path));
    return livePage && directVisitor(e) && !offline() && directEnabled() && !card && !replace &&
      !groupRoute(e) && !sessionDetail(e) && (!paged(e) || continuation) && !itemDetail(e) && e.resource !== ACCESS && (e.resource !== HARDWARE || visitorHardware(e)) &&
      !/^(?:chats\/|tasks\/|ledger\/|reports\/|automation\/runs\/|computer\/(?:usage|responsiveness|displays\/recovery)$|backups\/recovery-kit\/verification$)/.test(e.resource) &&
      !onlineOnly(e) && !new URLSearchParams(e.query).has('record');
  }
  // 只补传输已断的读请求。原来的取消和截止时间仍有效；HTTP 错误交给各读口处理。
  const disconnectedRead = (error, signal) => (livePage || screenGroup || connectAuth) && fixture === null && error?.name === 'TypeError' &&
    !signal.aborted && !document.hidden && globalThis.navigator?.onLine !== false && !publicPaused;
  async function edgeRead(e, url, init, receive) {
    if (!visitorHost || fixture !== null || !url.startsWith(base) || init.headers?.['X-Cockpit-Device'])
      return receive(await fetch(url, init));
    const state = edgeState, id = e.readId, { signal } = init;
    // 只挡匿名边缘请求。直读、核对撤回和本人直连照常，晚到的旧请求不能重新开启冷却。
    if (state.probe) await state.probe;
    if (signal.aborted || e.readId !== id || e.stopped) throw signal.reason || Error('obsolete');
    e.opaqueLimit = state.until > Date.now();
    if (e.opaqueLimit) throw Error('edge-cooldown');
    try {
      const response = await fetch(url, init);
      if (response.status === 0) throw new TypeError('network');
      if (response.status === 429 && state.until <= Date.now()) state.until = Date.now() + LIMIT_RETRY_MS;
      // 只收到 200 响应头不能证明传输成功，正文也可能中途断开。
      const packet = receive(response);
      if (response.status === 200) await packet;
      state.misses = 0;
      return packet;
    } catch (error) {
      const cancelled = signal.aborted && signal.reason?.name !== 'TimeoutError';
      if (cancelled || state !== edgeState || e.readId !== id || e.stopped || globalThis.navigator?.onLine === false ||
          !['TypeError', 'AbortError', 'TimeoutError'].includes(error?.name)) throw error;
      if (state.until <= Date.now() && ++state.misses >= 2) {
        state.probe ||= readDirectJson(directMeta, AbortSignal.timeout(directBudget), 'metadata')
          .then(() => {
            if (state.misses >= 2 && globalThis.navigator?.onLine !== false) {
              state.until = Date.now() + LIMIT_RETRY_MS;
              state.misses = 0;
            }
          }, () => {}).finally(() => { state.probe = null; });
        // 本笔已到截止时间就按时交回，下一笔发出前再等同一次探测。
        if (!signal.aborted) await state.probe;
      }
      if (state === edgeState && e.readId === id) e.opaqueLimit = state.until > Date.now();
      throw error;
    }
  }
  async function directJson(url, signal, reason, clocked = url === directDir) {
    try { return await readDirectJson(url, signal, reason, clocked); }
    catch (error) {
      if (!disconnectedRead(error, signal)) throw error;
      return readDirectJson(url, signal, reason, clocked);
    }
  }
  async function readDirectJson(url, signal, reason, clocked) {
    const sent = performance.now();
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal });
    if (response.status !== 200) throw Object.assign(Error(reason), { status: response.status });
    let clock;
    if (clocked) {
      const received = performance.now(), raw = response.headers.get('Date'), date = Date.parse(raw);
      if (!Number.isFinite(date) || new Date(date).toUTCString() !== raw ||
          !/(?:^|,\s*)no-store(?:,|$)/i.test(response.headers.get('Cache-Control') || '') ||
          Number(response.headers.get('Age') || 0) !== 0 ||
          Date.parse(response.headers.get('Last-Modified')) > date) throw Error('directory-date');
      clock = { lower: date - received, upper: date + 1_000 - sent, raw };
    }
    return { value: await response.json(), clock };
  }
  async function directDirectory(signal) {
    try {
      const directory = await directJson(directDir, signal, 'directory');
      cachedDirectory = { directory, at: performance.now() };
      if (liveHome) homePackListed = !!directory.value?.generations?.[0]?.routes?.['pages/home-v1'];
      if (directOverride === null) {
        directSwitch = directory.value?.direct_read === true;
        directRetryAt = directSwitch ? 0 : Date.now() + LIMIT_RETRY_MS;
      }
      return directory;
    } catch (error) {
      if (directOverride === null && directSwitch !== true) directRetryAt = Date.now() + LIMIT_RETRY_MS;
      throw error;
    }
  }
  function directOnline(packet, last = false) {
    const proof = packet?.publication;
    if (packet?.v !== 1 || packet.metadata_only !== true || !last && (packet.host_off_basis || packet.host_off_at) ||
        !Number.isInteger(packet.seq) || !stampOf(packet.at) || proof?.policy !== visitorPolicy ||
        !validAudience(proof.audience) || !validAudience(proof.rules)) throw Error('online-rules');
    if (!last) return proof;
    const offSince = packet.host_off_basis === 'windows_poweroff' && typeof packet.host_off_at === 'string'
      ? stampOf(packet.host_off_at) : null;
    return { ...proof, off: packet.host_off_at, hostOff: Boolean(offSince), offSince };
  }
  function directListed(index, proof, path, time, last = false) {
    if (index?.v !== 1 || index.policy !== visitorPolicy || index.rules !== proof.rules ||
        !Array.isArray(index.generations)) throw Error('public-rules');
    const row = index.generations[0];
    const file = Object.hasOwn(row?.routes || {}, path) ? row.routes[path] : null;
    if (!/^[a-f0-9]{32}$/.test(row?.id || '') || !validAudience(file)) throw Error('route-not-listed');
    const now = performance.now(), lower = time.lower + now, upper = time.upper + now;
    const published = routePublication(row, path, lower);
    if (!(Date.parse(row.at) <= lower && Number.isFinite(published) &&
        (last ? index.offline_generation === row.id : upper - published < directAge(row, path)))) throw Error('publication-time');
    return { id: row.id, at: row.at, file, published };
  }
  async function readDirect(e, signal, allowed, generation) {
    const first = await (directFirst ||= directDirectory(AbortSignal.timeout(directBudget))
      .finally(() => { directFirst = null; }));
    if (directSwitch === false) throw Error('direct-disabled');
    signal.throwIfAborted();
    const row = first.value?.generations?.[0];
    if (generation && row?.id !== generation) throw Error('directory-changed');
    // 上海旧目录只带电脑总览。核准该路后只取它的硬件行，沿用每行实际采时。
    const useComputer = visitorHardware(e) && !Object.hasOwn(row?.routes || {}, HARDWARE);
    const path = useComputer ? 'computer' : e.path;
    if (!Object.hasOwn(row?.routes || {}, path)) throw Error('route-not-listed');
    // 在线目录已过期就直接回源。仍在有效期内的读口照旧在正文前后核准。
    const upper = first.clock.upper + performance.now();
    if (!(upper - routePublication(row, path, upper) < directAge(row, path)))
      throw Error('publication-time');
    // 共用同一份起始目录的读口也共用它后面的首次在线核对。
    const before = await (first.proof ||= directJson(directMeta, AbortSignal.timeout(directBudget), 'metadata')
      .then(packet => directOnline(packet.value)));
    signal.throwIfAborted();
    const packet = await readDirectListed(useComputer ? { path, etag: e.etag } : e, first, before, signal, allowed);
    if (useComputer && packet.body) {
      const { metrics, at, home_cpu } = packet.body.data;
      if (!Array.isArray(metrics)) throw Error('hardware-missing');
      packet.body = { ...packet.body, data: { metrics, at, home_cpu } };
    }
    return packet;
  }
  let confirming;
  function confirmBatch() {
    // 只合并已经取完的正文。发出核对请求前即封批，后到的正文另查。
    return confirming ||= new Promise(resolve => setTimeout(resolve, 16)).then(async () => {
      confirming = null;
      const signal = AbortSignal.timeout(directBudget);
      const after = directOnline((await directJson(directMeta, signal, 'metadata')).value);
      return { after, last: await directDirectory(signal) };
    });
  }
  async function confirmDirect(first, before, signal, backup = false) {
    const verified = backup ? null : await confirmBatch();
    const after = verified ? verified.after : directOnline((await directJson(directMeta, signal, 'metadata')).value, true);
    // 元数据已明确收紧时立即撤下，不让随后的目录断连掩盖撤回。
    if (after.audience !== before.audience || after.rules !== before.rules || backup && (after.off !== before.off || after.hostOff !== before.hostOff)) throw Error('publication-changed');
    const last = verified ? verified.last : await directJson(directDir, signal, 'directory');
    const time = { lower: Math.max(first.clock.lower, last.clock.lower), upper: Math.min(first.clock.upper, last.clock.upper) };
    if (time.lower >= time.upper) throw Error('directory-date-changed');
    if (!backup && directOverride !== true && (directSwitch === false || last.value?.direct_read !== true)) throw Error('direct-disabled');
    return { last, time, after };
  }
  function directPacket(last, selected, etag, unchanged, body) {
    return { response: new Response(null, { status: unchanged ? 304 : 200, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      Date: last.clock.raw, ETag: etag, 'X-Live-Source': 'visitor-content', [GENERATION]: selected.id,
      'X-Live-Visitor-Content-At': selected.at,
    } }), body };
  }
  async function readDirectListed(e, first, before, signal, allowed) {
    if (directOverride !== true && first.value?.direct_read !== true) throw Error('direct-disabled');
    const selected = directListed(first.value, before, e.path, first.clock);
    const etag = '"visitor-' + selected.id + '-' + selected.file + '"';
    const unchanged = e.etag?.replace(/^W\//, '') === etag;
    let body = null;
    if (!unchanged) {
      const url = new URL('generations/' + selected.id + '/' + selected.file + '.json.gz', directDir);
      // 首页和电脑页的两处订阅可指向同一个文件，只下载一次。
      const shared = e.path === 'computer' && fallbackPanels;
      const read = () => directJson(url.href, shared ? AbortSignal.timeout(directBudget) : signal, 'body');
      body = (await (shared ? first.computer ||= read() : read())).value;
      if (!publicReading(body) || body.link?.state !== 'online') throw Error('visitor-body');
    }
    const { last, time, after } = await confirmDirect(first, before, signal);
    const confirmed = directListed(last.value, after, e.path, time);
    if (confirmed.id !== selected.id || confirmed.at !== selected.at || confirmed.file !== selected.file ||
        confirmed.published < selected.published) throw Error('directory-changed');
    signal.throwIfAborted();
    if (!allowed()) throw Error('connection-changed');
    return { ...directPacket(last, selected, etag, unchanged, body), detailRules: after.rules, detailAudience: after.audience };
  }
  const groupUrl = (group, file) => new URL(`groups/v1/${group.name}${file}.json`, directDir).href;
  function clearChangedGroup(rules, group = mainGroup) {
    for (const held of currentEntries()) {
      const priorRules = held.publicFallback?.rules || held.detailRules;
      if (!priorRules || priorRules === rules || readingGroup(held) !== group) continue;
      forgetData(held);
      if (tableGroup || smoothKey || group === boardGroup) Object.assign(held, { status: 503, withdrawn: true, publicationRevoked: true });
      emit(held);
    }
  }
  const screenDay = screenGroup && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
  async function groupState(signal, screenHistory = false, group = mainGroup) {
    const started = performance.now();
    try {
      const row = await directJson(groupUrl(group, '.state'), signal, 'group-state', true);
      const { value, clock } = row;
      if (value?.v !== 1 || value.group !== group.name) throw Error('group-state');
      const hostOff = value.state === 'host_off' && value.host_off_basis === 'windows_poweroff' &&
        typeof value.host_off_at === 'string' && Date.parse(value.host_off_at) <= clock.upper + performance.now();
      const offSince = hostOff ? stampOf(value.host_off_at) : null;
      if (screenHistory === 'last') {
        if (value.state !== 'ready' && !hostOff || !validAudience(value.rules) ||
            !/^[a-f0-9]{32}$/.test(value.generation || '') || value.offline_generation !== value.generation)
          throw Object.assign(Error('group-closed'), offSince ? { hostOff: true, offSince } : {});
        return { ...row, hostOff: Boolean(offSince), offSince };
      }
      if (screenHistory) {
        if (value.state !== 'ready' && !hostOff) throw Error('group-closed');
        const generationOk = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
        const elapsed = performance.now(), now = clock.upper + elapsed, today = screenDay.format(now);
        // 服务器时间只精确到秒；跨北京零点的区间不能证明当天没有记录。
        if (screenDay.format(clock.lower + elapsed) !== today) throw Error('group-state');
        // 关机标记可以只有内层规则；没有指针也可能是关机前来不及核准。
        if (!hostOff && (!validAudience(value.rules) || !generationOk(value.generation))) throw Error('group-state');
        if (!Object.hasOwn(value, 'last_today')) {
          if (hostOff) throw Object.assign(Error('group-state'), offSince ? { hostOff: true, offSince } : {});
          return { ...row, emptyToday: true };
        }
        const reading = value.last_today;
        const stamp = Date.parse(reading?.at);
        if (!generationOk(reading?.generation) || !validAudience(reading.rules) ||
            Object.hasOwn(value, 'rules') && value.rules !== reading.rules ||
            typeof reading.at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(reading.at) ||
            !(stamp <= now) || reading.day !== screenDay.format(stamp) ||
            stampOf(reading.at.slice(0, 10))?.slice(0, 10) !== reading.at.slice(0, 10))
          throw Object.assign(Error('group-state'), offSince ? { hostOff: true, offSince } : {});
        if (reading.day !== today) return { ...row, emptyToday: true, hostOff: Boolean(offSince), offSince };
        return { ...row, reading, hostOff: Boolean(offSince), offSince };
      }
      if (hostOff) {
        groupSeen = true;
        const headers = { 'X-Live-Source': 'oss', Date: clock.raw };
        if (screenGroup) Object.assign(headers, { 'X-Live-Connection': 'host-off', 'X-Live-Offline-Since': value.host_off_at });
        throw Object.assign(Error('group-host-off'), { hostOff: { body: value,
          response: new Response(null, { status: 503, headers }) } });
      }
      if (value.state !== 'ready') throw Error('group-closed');
      if ((detailGroup || group === boardGroup) && validAudience(value.rules)) clearChangedGroup(value.rules, group);
      if (!validAudience(value.rules) || !/^[a-f0-9]{32}$/.test(value.generation || '') ||
          !Number.isFinite(value.valid_until) || value.valid_until * 1000 <= clock.upper + performance.now() ||
          value.valid_until * 1000 - groupAge(group.name) <= Date.parse(confirmedHostOff?.offSince))
        throw Error('group-lease');
      groupSeen = true;
      return row;
    } catch (error) {
      // The same 404 is returned while a new public copy is being prepared.
      // Count from request start and leave one tick for the next scheduled refresh.
      if (!screenHistory && !timePair && !standaloneGroup && !groupSeen && (error.status === 404 || error.message === 'group-closed'))
        groupRetryAt = started + (DEFAULT_POLL_SECONDS - TICK_SECONDS) * 1000;
      throw error;
    }
  }
  const startGroup = (signal, group = mainGroup) => group.start ||= groupState(signal, false, group).finally(() => { group.start = null; });
  function completeScreen(packet, now) {
    const cells = packet.data.cells;
    return Array.isArray(cells) && ['ai', 'need', 'maintenance', 'computer'].every(id => {
      const cell = cells.find(row => row?.id === id);
      const at = Date.parse(cell?.source_at ?? cell?.at);
      if (!Number.isFinite(at) || ['warming', 'unknown'].includes(cell.q)) return false;
      // AI 和维护的正数下限也是可显示的读数，页面照原口径写“以上”；下限是 0 仍视为缺数。
      const partial = cell.q === 'partial' || cell.q === 'stale' && cell.gap === '只显示有记录的部分';
      if (partial && (!(id === 'ai' || id === 'maintenance') || !(cell.n > 0))) return false;
      if (id === 'computer') return cell.on === true && Number.isFinite(cell.cpu_c) && Number.isFinite(cell.uptime);
      return Number.isInteger(cell.n) && (id !== 'maintenance' || screenDay.format(at) === screenDay.format(now));
    });
  }
  const projectMetric = (d, id) => d.sections?.flatMap(s => s.metrics || []).find(m => m.id === id);
  function completeDetail(routes, table = tableGroup) {
    if (table === 'projects') {
      const roster = routes[activeProjects]?.data;
      return !!roster && Object.keys(routes).every(path => path === activeProjects || projectExtraKeys.has(path)) &&
        Array.isArray(roster.items) && roster.items.length === roster.total && !roster.next;
    }
    if (table === 'agents' || !table && detailGroup === 'agents') {
      return Object.keys(routes).length === 1 && routes.agents?.data?.schema === 'pcconfig.live-agents.v1';
    }
    if (table) {
      const data = routes[table].data;
      return Object.keys(routes).length === 1 && Array.isArray(data.categories);
    }
    if (smoothKey && Object.hasOwn(routes, smoothWeekKey)) {
      const data = routes[smoothWeekKey].data;
      return Object.keys(routes).length === 1 && ['fps', 'frametime', 'jitter'].some(key => Object.hasOwn(data.blocks || data, key));
    }
    if (smoothKey) {
      const { blocks } = routes[smoothKey].data;
      return Object.keys(routes).length === 1 && Object.hasOwn(blocks || {}, 'fps') && Object.hasOwn(blocks, 'stutters');
    }
    if (detailGroup === 'security') {
      const d = routes['computer/security'].data;
      return d.audit_pages && ['impersonation', 'short_lived', 'silent'].every(key => {
        const page = d.audit_pages[key], block = d.blocks?.['audits.' + key];
        if (!page) return !d.audit_totals?.[key]?.truncated && !block?.truncated;
        return Array.isArray(page.rows) && page.rows.length === page.total && !page.next && !page.truncated &&
          page.source_at && page.source_at === block?.at;
      });
    }
    const project = routes[timeProject].data, at = projectMetric(project, 'blackbox')?.at, days = routes[week].data;
    return at && at === projectMetric(routes['projects/pcconfig'].data, 'blackbox_retained_span')?.at &&
      days.at && days.at === projectMetric(project, 'days')?.at && Array.isArray(days.items) && !days.next;
  }
  function completeBoard(value) {
    const whole = value.routes?.automation;
    if (Object.keys(value.routes || {}).length !== 1 || !publicReading(whole) || whole.viewer.device !== 'none' ||
        whole.link?.state !== 'online' || !Array.isArray(whole.data.categories) || whole.data.at !== whole.at ||
        whole.data.audience && whole.data.audience !== 'public' ||
        Object.keys(value.board || {}).length !== boardGroup.keys.size) return false;
    for (const key of boardGroup.keys) {
      const packet = value.board[key], data = packet?.data;
      if (packet?.viewer?.device !== 'none' || packet.at !== whole.at || packet.seq !== whole.seq ||
          data.at !== whole.at || sourceTime(data) !== whole.at || data.audience && data.audience !== 'public' ||
          ![undefined, null, 'ok', 'empty'].includes(data.q) || data.stale ||
          (Array.isArray(data.partial) ? data.partial.length : data.partial)) return false;
      if (key === boardSummary ? !Array.isArray(data.categories)
          : !Array.isArray(data.items) || data.items.length !== data.total || data.next !== null) return false;
    }
    return true;
  }
  async function groupObject(signal, screenHistory = false, fetchPacket, group = mainGroup, inspect) {
    const first = await (screenHistory ? groupState(signal, screenHistory, group) : startGroup(signal, group));
    if (first.emptyToday) return first;
    const { generation: id, rules } = first.reading || first.value, etag = groupTag + id + '-' + rules + '"';
    // Only the rendered route data is kept between polls. An unchanged lease needs no body.
    if (!screenHistory && group !== restartGroup && currentEntries().filter(e => group.keys.has(e.path) && e.pending && !e.stopped)
      .every(e => e.data !== null && e.etag === etag)) return { last: first, version: { id, etag } };
    inspect?.(id, rules);
    const url = groupUrl(group, '-' + id);
    // 游戏页的长正文按首开和手动刷新停传规则重读，状态和正文共用本轮截止时间。
    const packet = smoothKey && fetchPacket && await fetchPacket(url, signal, null, null, null, true);
    if (packet && packet.response.status !== 200) throw Error('group-body');
    const previous = screenHistory === 'last' && (group.previous?.(id, rules) || fallbackFile?.groups?.get(group)?.value);
    const value = previous?.generation === id && previous.rules === rules ? previous
      : packet ? packet.body : (await directJson(url, signal, 'group-body')).value;
    const routes = group === boardGroup ? value?.board : value?.routes;
    if (value?.v !== 1 || value.state !== 'ready' || value.group !== group.name ||
        value.generation !== id || value.rules !== rules || !stampOf(value.prepared_at) ||
        ![...group.keys].every(key => !Object.hasOwn(routes || {}, key) ? extraKeys.has(key) :
          publicReading(routes[key]) && routes[key].link?.state === 'online' && (!detailGroup || routes[key].viewer.device === 'none')) ||
        (group === boardGroup ? !completeBoard(value) : detailGroup && !completeDetail(routes))) throw Error('group-body');
    const last = await groupState(signal, screenHistory, group);
    const confirmed = last.reading || last.value;
    if (last.emptyToday || confirmed.generation !== id || confirmed.rules !== rules || last.value.state !== first.value.state ||
        first.reading && confirmed.at !== first.reading.at) throw Error('group-changed');
    if (screenGroup && (routes.screen.viewer.device !== 'none' ||
        !screenHistory && !completeScreen(routes.screen, last.clock.upper + performance.now()))) throw Error('screen-incomplete');
    if (group === mainGroup && extraKeys.size) group.available = new Set(Object.keys(routes));
    const revision = visibilityRevision(value);
    if (directGroup === 'chats' && revision)
      for (const route of Object.values(routes)) route.visibility_revision = visibilityRevision(route) || revision;
    return { last, version: { id, etag, at: value.prepared_at }, routes, value };
  }
  let restartMissingUntil = 0;
  function restartListed(value) {
    if (value?.direct_read !== true) return false;
    const row = value?.generations?.[0];
    const stateRoute = `groups/v1/${restartGroup.name}.state.json`;
    if (Object.hasOwn(row?.routes || {}, 'computer/restart') ||
        Object.hasOwn(row?.routes || {}, stateRoute)) return true;
    let explicitBag = false;
    for (const bag of [value?.groups, value?.direct_groups, row?.groups]) {
      if (bag == null) continue;
      explicitBag = true;
      if (Array.isArray(bag) ? bag.includes('restart')
        : typeof bag === 'object' && Object.hasOwn(bag, 'restart') && bag.restart) return true;
    }
    return !explicitBag;
  }
  async function restartReading() {
    if (!visitorHost || !fallbackPanels || publicPaused || offline() || fixture !== null || directOverride === false || Date.now() < restartMissingUntil) return null;
    const version = publicationVersion;
    const signal = AbortSignal.timeout(directBudget);
    const dir = cachedDirectory && performance.now() - cachedDirectory.at < 25_000
      ? cachedDirectory.directory
      : await (directFirst ||= directDirectory(signal).finally(() => { directFirst = null; })).catch(() => null);
    if (version !== publicationVersion || publicPaused || offline() || !restartListed(dir?.value)) return null;
    let loaded;
    try {
      loaded = await groupObject(signal, false, null, restartGroup);
    } catch (error) {
      if (error?.status === 404) restartMissingUntil = Date.now() + 60_000;
      throw error;
    }
    const { last, routes, value } = loaded;
    const packet = routes['computer/restart'];
    if (version !== publicationVersion || publicPaused || offline() || packet.viewer.device !== 'none' || !Number.isFinite(value.valid_until)) return null;
    const until = Math.min(last.value.valid_until, value.valid_until) * 1000;
    return { impact: packet.data.interrupt, until };
  }
  async function screenHistory() {
    if (!screenGroup || !visitorHost || fixture !== null || publicPaused || directOverride === false) return null;
    const version = publicationVersion;
    const markHostOff = offSince => {
      if (!offSince || version !== publicationVersion || publicPaused) return;
      const screen = connectionEntries().find(row => row.path === 'screen');
      if (!screen || !(offline() || screen.failure || screen.failSince)) return;
      if (confirmedHostOff?.offSince === offSince) return;
      freshArrived(screen); screen.missCount = 0;
      observedConnection(screen, { state: 'offline', basis: 'windows_poweroff', reason: 'host-off', offSince });
      settle(screen);
      emit(screen);
    };
    try {
      const result = await groupObject(AbortSignal.timeout(directBudget), true);
      if (version !== publicationVersion || publicPaused) return null;
      const info = result.last || result;
      if (info.hostOff && info.offSince) markHostOff(info.offSince);
      if (result.emptyToday) return { cells: [], emptyToday: true };
      const { at, data: { cells } } = result.routes.screen;
      const ids = ['ai', 'need', 'maintenance', 'computer'];
      if (at !== result.last.reading.at || !Array.isArray(cells) || cells.length !== ids.length ||
          !ids.every((id, i) => cells[i]?.id === id)) return null;
      return { cells };
    } catch (error) {
      if (error?.hostOff && error?.offSince) markHostOff(error.offSince);
      return null;
    }
  }
  function sharedGroupRoute(state, path) {
    const [id, file, at, publishedAt] = Array.isArray(state.value.shared?.[path]) ? state.value.shared[path] : [];
    // 共享引用的第四项已经按该路的原获准时刻取早，组状态续期不能给它续期。
    const now = performance.now(), lower = state.clock.lower + now;
    const published = routePublication(state.value, path, lower, routeTimestamp(publishedAt));
    if (!/^[a-f0-9]{32}$/.test(id || '') || !validAudience(file) || !stampOf(at) ||
        !(Date.parse(at) <= lower &&
          state.clock.upper + now - published < directAge(state.value, path))) throw Error('group-shared');
    return { id, at, file, published };
  }
  async function readGroupShared(e, signal, allowed) {
    const first = await startGroup(signal), selected = sharedGroupRoute(first, e.path);
    const etag = '"visitor-' + selected.id + '-' + selected.file + '-' + first.value.rules + '"';
    const unchanged = e.data !== null && e.etag?.replace(/^W\//, '') === etag;
    if (!allowed()) throw Error('connection-changed');
    if (unchanged) {
      return directPacket(first, selected, etag, true, null);
    }
    const url = new URL('generations/' + selected.id + '/' + selected.file + '.json.gz', directDir);
    const body = (await directJson(url.href, signal, 'group-shared-body')).value;
    if (!publicReading(body) || body.link?.state !== 'online') throw Error('visitor-body');
    const last = await groupState(signal), confirmed = sharedGroupRoute(last, e.path);
    if (!allowed() || last.value.rules !== first.value.rules ||
        confirmed.id !== selected.id || confirmed.file !== selected.file || confirmed.at !== selected.at ||
        confirmed.published < selected.published) throw Error('group-shared-changed');
    return directPacket(last, selected, etag, false, body);
  }
  // 分组未就绪时在线读同批摘要和明细。旧回包带目录代号时沿用，换代则整对重读一次。
  async function originalWeek(fetchPacket, signal) {
    for (let attempt = 0; ; attempt++) {
      const project = await fetchPacket(base + timeProject, signal, null, null);
      if (project.response.status !== 200) return { failed: project };
      const generation = project.response.headers.get(GENERATION);
      const days = await fetchPacket(base + week, signal, generation, null);
      if (!attempt && generation && generationExpired(days.response, days.body)) continue;
      if (days.response.status !== 200) return { failed: days };
      if (!publicReading(project.body) || !publicReading(days.body) ||
          generation !== days.response.headers.get(GENERATION) ||
          !generation && project.body.seq !== days.body.seq) throw Error('week-changed');
      const at = projectMetric(project.body.data, 'days')?.at;
      if (at && days.body.data.at && at !== days.body.data.at) throw Error('week-changed');
      return { original: { [timeProject]: project, [week]: days } };
    }
  }
  // 再开同页不保存访客正文。只记原采时，重开遇到滞后的访客版本时，按另一路核准。
  function sampleClock(path, at) {
    if (fixture !== null || !visitorHost || device() || !((directGroup === 'items' && path === 'items') ||
        (timePair && path === week) || liveRoute === '/live/records' && path.includes('/records?section=') ||
        liveRoute === '/live/automation' && path === 'automation?view=summary' ||
        liveRoute === '/live/projects' && [activeProjects, 'home', 'home?view=header'].includes(path))) return;
    const key = prefix() + 'sample:' + path;
    try {
      if (at === null) return localStorage.removeItem(key);
      if (at) return localStorage.setItem(key, at);
      const prior = Date.parse(localStorage.getItem(key));
      if (Date.now() - prior < lifetime) return prior;
      localStorage.removeItem(key);
    } catch { /* 存储不可用仍按页内采时判断。 */ }
  }
  // 根首页也单独载入本脚本。旧 Safari 的组合信号在整份正文读完后解除监听。
  function joinSignals(signals) {
    if (AbortSignal.any) return { signal: AbortSignal.any(signals) };
    const controller = new AbortController();
    const abort = event => controller.abort(event.target.reason);
    for (const signal of signals) {
      if (signal.aborted) { controller.abort(signal.reason); break; }
      signal.addEventListener('abort', abort, { once: true });
    }
    return { signal: controller.signal, release: () => {
      for (const signal of signals) signal.removeEventListener('abort', abort);
    } };
  }
  async function withSignals(signals, read) {
    const joined = joinSignals(signals);
    try { return await read(joined.signal); }
    finally { joined.release?.(); }
  }
  const withGroupSignal = (signal, read) => withSignals([signal, AbortSignal.timeout(directBudget)], read);
  async function readGroup(e, allowed, fetchPacket, readSignal) {
    const load = signal => readGroupPacket(e, allowed, fetchPacket, readSignal, signal);
    return smoothKey ? load(readSignal) : withGroupSignal(readSignal, load);
  }
  async function readGroupPacket(e, allowed, fetchPacket, readSignal, signal) {
    const group = readingGroup(e);
    if (!group.keys.has(e.path)) return readGroupShared(e, signal, allowed);
    // 明细页的两处订阅也共用一次重读，包括只催读其中一项的场合。
    if (pairedGroup && !group.pending) queueMicrotask(() => {
      const other = currentEntries().find(row => row !== e && row.listeners.size && groupKeys.has(row.path));
      if (other && !other.pending && allowed()) read(other);
    });
    const { last, version, routes, original, failed, slowGroup } = await (group.pending ||= groupObject(signal, false, fetchPacket, group)
      .then(result => {
        group.ready = true;
        const key = timePair ? week : 'items';
        const row = result.routes?.[key];
        const target = currentEntries().find(entry => entry.path === key);
        const header = directGroup === 'items' && currentEntries().find(entry => entry.resource === 'home' &&
          entry.listeners.size && entry.viewer.kind === 'public' && !entry.awaitingPairing && !entry.withdrawn && !entry.manualReading);
        const prior = Math.max(!target?.data && sampleClock(key) || 0, Date.parse(sourceTime(header?.data?.needs)) || 0);
        if (row && target && target.manualRead !== target.readId && !takesPriority(row.data, target.data) &&
            Date.parse(sourceTime(row.data)) < prior) {
          if (timePair) return originalWeek(fetchPacket, readSignal);
          return { ...result, slowGroup: key };
        }
        return result;
      }, error => {
        group.ready = false;
        if (!allowed() || error.hostOff) throw error;
        const missing = error.status === 404 && error.message === 'group-state';
        if (standaloneGroup && (missing || error.message === 'group-closed'))
          return { failed: { response: new Response(null, { status: 503 }), body: { error: 'live_publication_revoked' } } };
        if (detailGroup && missing) clearChangedGroup();
        if (timePair) return originalWeek(fetchPacket, readSignal);
        throw error;
      })
      .finally(() => { group.pending = null; }));
    if (!allowed()) throw Error('connection-changed');
    if (slowGroup === e.path) return fetchPacket(base + e.path, readSignal, null, null);
    if (failed) {
      if (failed.response.status === 202) return { response: failed.response, body: { ...failed.body, data: null } };
      return failed;
    }
    if (timePair && liveRoute === '/live/project') {
      const project = original?.[timeProject].body || routes?.[timeProject];
      if (project) project.data.visitorDays = (original?.[week].body || routes[week]).data;
    }
    // 同一页不能让摘要先换了，明细却因为是旧数被单独挡下。
    const pairOlder = pairedGroup && currentEntries().some(held => {
      if (!held.listeners.size || !currentReading(held).data || !groupKeys.has(held.path)) return false;
      const packet = original?.[held.path], next = packet?.body || routes?.[held.path];
      const instance = version?.id || packet && (packet.response.headers.get(GENERATION) || liveInstance(packet.response));
      return next && (earlierReading(held, next) || Date.parse(next.at) < Date.parse(held.at) || (!instance || instance === held.instance) && next.seq < held.seq);
    });
    if (original) return { ...original[e.path], pairOlder };
    if (routes && extraKeys.has(e.path) && !Object.hasOwn(routes, e.path)) return readDirect(e, signal, allowed);
    const unchanged = e.data !== null && e.etag === version.etag;
    if (!unchanged && !routes) return readGroup(e, allowed, fetchPacket, readSignal);
    const packet = directPacket(last, { ...version, at: unchanged ? e.visitorAt : version.at }, version.etag,
      unchanged, unchanged ? null : routes[e.path]);
    Object.assign(packet, { detailRules: last.value.rules, pairOlder });
    return packet;
  }
  const boardUnavailable = () => ({ response: new Response(null, { status: 503 }), body: { error: 'live_source_unavailable' } });
  // 首屏先订摘要、再订两表。只合并这一轮正在看的三份，切到按日或老服务时仍用原来的查询。
  async function readBoard(e, readSignal) {
    if (!boardGroup.pending) {
      const reads = new Map();
      boardGroup.reads = reads;
      boardGroup.pending = Promise.resolve().then(async () => {
        const rows = currentEntries().filter(row => boardRoute(row) && row.listeners.size && directVisitor(row));
        if (rows.length !== boardGroup.keys.size) return;
        for (const row of rows) if (!row.pending) read(row);
        const current = () => rows.every(row => !row.stopped && row.readId === reads.get(row) &&
          row.requestVersion === publicationVersion && row.token === device() && directVisitor(row));
        if (!current()) return;
        let result;
        try { result = await withGroupSignal(readSignal, signal => groupObject(signal, false, null, boardGroup)); }
        catch (error) {
          if (current() && (error.message === 'group-closed' || error.message === 'group-state' && error.status === 404))
            clearChangedGroup(null, boardGroup);
          return error.hostOff;
        }
        if (!current()) return;
        const { routes, version } = result;
        // 重连只确认在线组未变时，仍须与断线期间真正显示的那份比较。
        if (!routes && !rows.some(row => row.publicFallback)) return result;
        // 有一项比正在看的还早就不交半组。撤回或改了可见范围仍按新许可处理。
        const incoming = row => routes?.[row.path] || row;
        let older = false;
        for (const row of rows) {
          const packet = incoming(row), backup = row.publicFallback;
          const held = backup ? { ...row, ...backup } : currentReading(row);
          if (held.data && (earlierReading(held, packet) || Date.parse(packet.at) < Date.parse(held.at) ||
              row.instance === version.id && packet.seq < currentReading(row).seq)) older = true;
          if (row.path === boardSummary && !row.awaitingPairing && !held.data && Date.parse(packet.at) < sampleClock(row.path) &&
              !restricted(packet.data) && !packet.data.hidden) return;
        }
        const priority = older && rows.some(row => row.publicFallback && row.publicFallback.rules !== result.last.value.rules ||
          takesPriority(incoming(row).data, row.publicFallback?.data || row.data));
        if (older && !priority) {
          // 留着画面上的公开稿，下一轮重取正文。304 只能证明原来的在线版本没变。
          for (const row of rows) if (row.publicFallback) row.etag = null;
          return boardUnavailable();
        }
        return { ...result, priority };
      }).finally(() => { boardGroup.pending = boardGroup.reads = null; });
    }
    boardGroup.reads.set(e, e.readId);
    const result = await boardGroup.pending;
    if (!result?.version) return result;
    const { last, version, routes } = result;
    const unchanged = !routes;
    const packet = directPacket(last, { ...version, at: unchanged ? e.visitorAt : version.at }, version.etag,
      unchanged, routes?.[e.path]);
    return { ...packet, detailRules: last.value.rules, priority: result.priority };
  }
  function usableOriginal(packet, generation) {
    if (!packet) return false;
    const { response, body } = packet;
    // 回电脑取得的另一批接不上名册，不能抢在仍在核准的同批续页之前。
    return (!generation || response.headers.get(GENERATION) === generation) &&
      (response.status === 304 || response.status === 200 && publicReading(body)) ||
      response.headers.get('X-Live-Connection') === 'host-off' || response.headers.get('X-Live-Source') === 'oss' ||
      ['live_public_paused', 'live_publication_revoked'].includes(body?.error);
  }
  async function preferDirect(e, original, allowed, generation, readSignal) {
    const started = performance.now(), cancelDirect = new AbortController(), cancelOriginal = new AbortController();
    const directSignals = [cancelDirect.signal, readSignal, AbortSignal.timeout(directBudget)];
    let startOriginal, timer, reason, directError;
    const fallback = new Promise((resolve, reject) => {
      startOriginal = why => {
        if (reason) return;
        reason = why;
        clearTimeout(timer);
        original(cancelOriginal.signal).then(async packet => {
          // 目录还在路上时，边缘的限流页不能抢先取消上海直读。
          const waitForDirect = directSwitch === true || edgeLimited(packet?.response.status);
          resolve(usableOriginal(packet, generation) || !waitForDirect ? { packet } : await direct || { packet });
        }, async error => { const result = await direct; if (result) resolve(result); else reject(error); });
      };
      if (!visitorHardware(e)) timer = setTimeout(() => startOriginal('direct-slow'), directHedge);
    });
    const direct = withSignals(directSignals, signal => readDirect(e, signal, allowed, generation)).then(packet => ({ packet, direct: true }), error => {
      directError = error?.message || 'direct-read';
      startOriginal(directError);
      return null;
    });
    try {
      const result = await Promise.race([direct.then(value => value || fallback), fallback]);
      if (result.direct) cancelOriginal.abort();
      if (directQA?.trace) {
        const headers = result.packet?.response.headers, received = performance.now();
        directQA.trace.push({ route: e.path, path: result.direct ? 'direct' : 'original',
          reason, directError, status: result.packet?.response.status, generation: headers?.get(GENERATION), etag: headers?.get('ETag'),
          at: result.packet?.body?.at, preparedAt: headers?.get('X-Live-Visitor-Content-At'), received, ms: received - started });
      }
      return result.packet;
    } finally {
      clearTimeout(timer);
      cancelDirect.abort();
    }
  }
  const homePackKeys = new Set(['home', 'home?view=header', 'computer', 'items', 'ledger', 'tasks?scope=scheduled']);
  const unfilteredHome = site && liveHome && fixture === null && !pageQuery.has('project');
  const homePackPage = unfilteredHome && !pageQuery.has('item');
  let homePackStarted = false, homePackPending = null, homePackListed = false;
  const publicReading = row => row?.v === 1 && row.viewer?.kind === 'public' && row.viewer.device !== 'invalid' &&
    Number.isInteger(row.seq) && stampOf(row.at) && !row.error && row.q !== 'warming' && row.data != null;
  function firstHomePart(e) {
    if (!homePackPage || directSwitch !== false || !homePackListed || !homePackKeys.has(e.path) || e.answered || e.token || pairing || publicPaused || offline()) return null;
    try { if (localStorage.getItem('wly-cockpit-device') !== null) return null; }
    catch { return null; }
    if (!homePackStarted) {
      homePackStarted = true;
      // Only requests already in flight share this result. Refreshes and later reads use the original routes.
      homePackPending = edgeRead(e, base + 'pages/home-v1',
        { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(4800) }, async response => {
          if (response.status !== 200 || response.headers.get('X-Live-Source') !== 'visitor-content' ||
              !/^[a-f0-9]{32}$/.test(response.headers.get(GENERATION) || '') ||
              !stampOf(response.headers.get('X-Live-Visitor-Content-At'))) return null;
          const packet = await response.json();
          if (!publicReading(packet) || packet.data.page !== 'home' || !packet.data.resources) return null;
          for (const key of ['home', 'home?view=header']) {
            const part = packet.data.resources[key];
            if (part) part.visibility_revision = visibilityRevision(part) || visibilityRevision(packet);
          }
          const headers = new Headers(response.headers);
          headers.delete('ETag'); // The combined object's tag does not identify any individual route.
          return { response: new Response(null, { headers }), resources: packet.data.resources };
        }).catch(() => null).finally(() => { homePackPending = null; });
    }
    return homePackPending?.then(pack => {
      const body = pack && Object.hasOwn(pack.resources, e.path) ? pack.resources[e.path] : null;
      if (!publicReading(body)) return null;
      return { response: pack.response, body };
    });
  }
  const isMain = e => !paged(e) && (!mainResource || e.resource === mainResource) &&
    e.path !== smoothWeekKey && !sessionDetail(e) &&
    !(e.resource === 'computer/security' && new URLSearchParams(e.query).has('audit')) &&
    !(liveHome && e.resource === 'home' && new URLSearchParams(e.query).get('view') === 'header');
  // 页面点开才取的那几批（展开的明细、翻页、项目变化）没读到时，等本页主数据下一次读到新的（这一读是在那批失败之后发出的），
  // 或者这一批自己原有的重读先读到了，就交回页面用同一批次再取一次（M982）。不另起计时、不另订：跟着原有的读数走；一直读不到就一直等。
  let mainBack = [];
  function mainConfirmed(e) {
    if (!mainBack.length) return;
    const ok = w => w.entry === e || w.after < e.readId && (isMain(e) || firstPage(w.entry) === e);
    const ready = mainBack.filter(ok);
    mainBack = mainBack.filter(w => !ok(w));
    ready.forEach(w => w.resolve());
  }
  const freshArrived = e => { clearTimeout(e.freshWait); e.freshWait = 0; };
  const awaitFresh = e => { if (!e.freshWait && !paged(e)) e.freshWait = later(() => { e.freshWait = 0; staleAfterWait(e); }, FRESH_WAIT_MS); };
  // 实况短时刷新慢时保留已有读数和时刻；本页主数据连续三次失败，而且这期间别的读口也没拿到新的，
  // 才算连不上（本人 R12；根首页副屏和实况各页同一条，M734、M741）。浏览器断网、心跳停、电脑关机照旧马上算。
  function staleAfterWait(e) {
    if (publicPaused || e.stopped || e.token !== device()) return;
    if (isMain(e) && (e.missCount >= MISSES_TO_DISCONNECT || !offlinePage && e.data === null)) {
      observedConnection(e, { state: 'offline', basis: e.missStatus ? 'response' : 'browser', reason: e.missReason || 'unreachable' });
    } else if (isMain(e)) {
      if (offlinePage && currentReading(e).data === null) return;
      // 主数据 10 秒没到、这一页已经读到并画出来了：不算连不上、不清（本人版访客版一样），标上是几点的数，重读照常（M587、M588）。
      // 连不上只认浏览器断网、心跳停了、电脑关机这几种明确信号，或上面那条连续三次读不到；后台明确撤回照旧立刻清。
      e.lagging = true;
      if (Number.isFinite(Date.parse(e.at))) {
        if (!offlinePage) e.fallbackNote = `这是 ${shortStamp(e.at)} 的数，这次刷新慢了，正在重读。`;
        else if (!e.missStatus || e.missReason === 'unreachable') e.fallbackNote = recordedNote(e);
      }
    } else {
      const waiting = offlinePage && e.pending && !e.error;
      if (waiting && currentReading(e).data === null) return;
      if (!waiting && !e.error) e.error = '正在重试';
      if (e.data !== null && Number.isFinite(Date.parse(e.at))) e.fallbackNote ||= recordedNote(e);
    }
    settle(e);
    emit(e);
  }
  // 外探明确关机时整页立刻知道；除此之外，主口答过就只看主口（M587、M588）。
  const latestConnection = () => {
    if (confirmedHostOff) return confirmedHostOff;
    const answered = connectionEntries().filter(e => e.receivedAt != null && !hostOffline(e.validatedLink)), main = answered.filter(isMain);
    return (main.length ? main : answered).sort((a, b) => b.receivedAt - a.receivedAt)[0]?.validatedLink;
  };
  const offline = () => !publicPaused && (latestConnection()?.state === 'offline' || !!fallbackFile?.last && !fallbackFile.wait);
  // 实况和授权只认边缘确认的 Windows 关机或两路外探；根首页的副屏仍沿用自己的读法。
  const hostOffline = link => link?.reason === 'host-off';
  const HOST_OFF_CARD_TEXT = '电脑已关机，开机后可看。';
  const hostOff = () => !publicPaused && hostOffline(latestConnection());
  const backupAllowed = () => backupPages && offline() && !!fallbackFile?.last;
  const fallbackLoading = () => fallbackPanels && backupAllowed() && (Boolean(lastReading) || (fallbackFile?.homeGroupsPending || 0) > 0);
  const offlineLoading = () => backupPages && offline() && !!lastReading && !fallbackFile;
  const offlineCardText = (otherwise = '这块暂时没读到，正在重连。') => offlineLoading() ? '加载中'
    : hostOff() && (!otherwise || /正在重连|连上后补上|没存下来/.test(otherwise)) ? HOST_OFF_CARD_TEXT : otherwise;
  const stampOf = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const heartbeatStopped = link => link?.basis === 'heartbeat' && link.heartbeat === 'stopped';
  const connectionTitle = off => off ? '电脑关机了' : waitingForChatList() ? '正在重读本人名单' : '连不上电脑，正在重连';
  function linkReason(link) {
    if (offlinePage) return connectionTitle(hostOffline(link));
    const seen = link?.basis === 'heartbeat' && (link.seen || link.since);
    return hostOffline(link) || heartbeatStopped(link) ? (Number.isFinite(Date.parse(seen)) ? `电脑自 ${shortStamp(seen)} 起连不上` : '电脑不在线')
      : link?.reason === 'rate-limit' ? limitText
      : link?.reason === 'service' ? '实况服务暂不可用'
      : link?.reason === 'owner-read' ? '本人实况正在重试'
      : link?.basis === 'browser' ? (globalThis.navigator?.onLine === false ? '当前设备未连接网络' : '连不上实况服务') : '连不上电脑';
  }
  const latestStamp = stamps => stamps.filter(at => Number.isFinite(Date.parse(at))).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) || null;
  const dataAt = e => e.data === null ? null : e.resource === 'screen' && offline()
    ? latestStamp((e.lastCells || []).filter(cell => cell.id !== 'computer' || !hostOffline(latestConnection())).map(cell => cell.source_at)) : e.at;
  const sourceTime = row => row && (Object.hasOwn(row, 'source_at') ? row.source_at : row.at);
  const missedReading = row => row == null || row.read_error === true || row.refresh_error === true ||
    !!row.query_error || ['warming', 'error', 'unavailable'].includes(row.q);
  const metricTime = row => row?.last_success_at ?? row?.sampled_at ?? sourceTime(row);
  const detailReadPath = /^(?:items\/(?!closed(?:\?|$))[^/?]+|ledger\/[^/?]+|tasks\/[^/?]+|automation\/runs\/[^/?]+\/[^/?]+)(?:\?|$)/;
  // 日档的卡顿次数取分类统计窗口，前台活动和整机曲线另有采时。旧版留在本机的 sampleAt 取过前台时刻。
  const smoothDay = path => smoothKey && path === smoothKey;
  // 整张表只存一份，换到另一类或另一套备份时，按本次网址重取对应行的采时。
  const selectedRow = resource => tableGroup === 'automation' && resource === 'automation' ||
    liveRoute === '/live/backup' && resource === 'backups';
  function savedTime(row) {
    const resource = row.resource || row.path.split('?')[0];
    if (selectedRow(resource)) return readingAt({ ...row, resource });
    return smoothDay(row.path) && stampOf(row.data?.stutters?.classified_window?.to) || row.sampleAt;
  }
  function readingAt({ resource, path, data: d, source, at, warming }, fresh = false) {
    if (!d || d.q === 'warming') return null;
    const stamp = (row, time = sourceTime(row), precision = row?.at_precision) => precision === 'date' || /^\d{4}-\d\d-\d\d$/.test(time) ||
      fresh && (missedReading(row) || row.stale || row.state === 'stale' || ['stale', 'unknown'].includes(row.q)) ? null : stampOf(time);
    // 单件的正文时刻属于事项或轮次，页眉和连接横幅都用详情回包时刻。
    if (detailReadPath.test(resource)) return at && !warming && Object.keys(d).length ? stamp(d, at, null) : null;
    if (resource === 'home' && !liveHome) {
      if (liveRoute === '/live/items') return stamp(d.needs);
      if (liveRoute === '/live/chats') return stamp(d.chats, d.chats?.board?.as_of || sourceTime(d.chats));
      if (liveRoute === '/live/projects') return stamp(d.projects);
    }
    if (resource === 'computer/storage') {
      const volumes = (d.volumes || []).filter(row => row.state !== 'offline' && row.free != null && row.total != null);
      return latestStamp(volumes.map(row => stamp(row, row.read_at || sourceTime(row))));
    }
    if (resource === 'computer/hardware') {
      const cpu = d.metrics?.find(row => row.id === 'cpu' && Number.isFinite(row.value));
      return stamp(cpu, metricTime(cpu));
    }
    if (resource === 'computer' && liveRoute === '/live/laptop') {
      const laptop = d.devices?.find(row => row.id === 'secondary_laptop');
      return stamp(laptop, laptop?.source_at || laptop?.observed_at || laptop?.at || laptop?.last_online);
    }
    if (resource === 'computer/apps' && d.blocks?.top) return stamp(d.blocks.top);
    if (resource === 'computer/power' && d.summary) return stamp(d.summary);
    if (smoothDay(path) && (d.stutters?.classified_window || d.stutters?.classified_read_error))
      return fresh && d.stutters.classified_read_error ? null : stampOf(d.stutters.classified_window?.to);
    if (resource === 'computer/smooth' && d.summary) return stamp(d.summary, d.summary.activity_at || sourceTime(d.summary));
    if (resource === 'computer/usage') return stamp(d.blocks?.states || d, d.blocks?.states?.window?.to || d.window?.to || sourceTime(d));
    // 这个专用入口的外层 at 来自已完成的开场文件采样，跟整站发布和回包时间无关。
    if (resource === 'agents/startup') return stamp(d, sourceTime(d) || at);
    if (resource === 'backups' && liveRoute === '/live/backup') {
      const id = new URLSearchParams(location.search).get('id'), set = d.sets?.find(row => row.id === id);
      if (!set) return null;
      const copies = ['local', 'g', 'h', 'drive', 'photos'].map(key => set[key]).filter(Boolean);
      const checked = copy => copy.checked_at || copy.confirmed_at || copy.last_success_at || copy.content_at;
      return copies.some(copy => stampOf(checked(copy))) ? latestStamp(copies.map(copy => stamp(copy, checked(copy)))) : stamp(set);
    }
    if (resource === 'phone') {
      const numbers = (d.metrics || []).filter(row => Number.isFinite(row.value));
      const main = numbers.find(row => row.id === 'screen_on') || numbers[0];
      return stamp(main, metricTime(main));
    }
    if (resource === 'chats') return stamp(d, d.board?.as_of || sourceTime(d));
    if (resource.startsWith('chats/')) return stamp(d, d.last_activity_at || d.messages?.at?.(-1)?.at || sourceTime(d));
    if (resource === 'automation' && ['/live/automation/category', '/live/automation/how'].includes(liveRoute)) {
      const type = new URLSearchParams(location.search).get('type');
      const category = d.categories?.find(row => row.id === type);
      return liveRoute.endsWith('/how') ? stamp(category?.how_to) : stamp(category?.last_result);
    }
    if (resource.startsWith('automation/runs/')) return stamp(d, d.last_activity_at || d.finished_at || d.started_at);
    if ((resource.startsWith('items/') && resource !== 'items/closed') || resource.startsWith('ledger/')) {
      const item = d.item || d;
      return stamp(item, item.source_at || item.recorded_at || item.changed || item.born);
    }
    if (resource === 'tasks') return stamp(d, d.runtime_at || d.roster_at || sourceTime(d));
    if (resource.startsWith('tasks/')) return stamp(d, d.last?.end || d.last?.start || sourceTime(d));
    if (resource === 'computer/traffic') return stamp(d, d.window?.to || d.to || sourceTime(d));
    if (resource === 'home') return stamp(d, source === 'fallback' ? sourceTime(d) || at : latestStamp([sourceTime(d), at]));
    return stamp(d, sourceTime(d) || (!Object.hasOwn(d, 'source_at') && (d.observed_at || d.window?.to))
      || (source === 'fixture' && d.as_of));
  }
  // 批次、回包和卡片的时刻可能不同。只比较同一读口、同一筛选实际展示的采样。
  // 日档、七天分别整份交接。首包核准的续段位置只适用于这一批，不能逐块掺入上一次的点。
  const smoothRange = path => smoothKey && (path === smoothKey || path === smoothWeekKey);
  function earlierSmooth(path, held, next) {
    if (!held || !next) return false;
    const earlier = (a, b) => Date.parse(a) < Date.parse(b);
    // 通用页会把这些块逐个留在新包里。卡顿页的摘要、时段和图要同批。
    const older = (a, b) => Object.keys(a || {}).some(key =>
      earlier(a[key]?.at, b?.[key]?.at) || earlier(a[key]?.source_at, b?.[key]?.source_at));
    if (older(next, held) || older(next.blocks, held.blocks)) return true;
    if (path === smoothWeekKey) return ['fps', 'frametime', 'jitter'].some(key => {
      const a = next[key] || next.blocks?.[key], b = held[key] || held.blocks?.[key];
      return earlier(a?.window?.to, b?.window?.to) || earlier(a?.at, b?.at);
    });
    return earlier(next.summary?.activity_at, held.summary?.activity_at) ||
      earlier(next.game_status?.history?.at, held.game_status?.history?.at) ||
      earlier(next.stutters?.classified_window?.to, held.stutters?.classified_window?.to);
  }
  const earlierReading = (held, next) =>
    // 首页回包时刻包括实时叠加项，不能用它掩盖迟到的旧正文。
    held.resource === 'home' && Date.parse(sourceTime(next.data)) < Date.parse(sourceTime(held.data)) ||
    smoothRange(held.path) && earlierSmooth(held.path, held.data, next.data) ||
    Date.parse(readingAt({ ...held, data: next.data, at: next.at, warming: false })) < Date.parse(savedTime(held) || readingAt(held));
  function olderPacket(held, next) {
    // 本机留的整表可能是别的分类写入的。只有选中行也没更新时，才让旧回包时刻挡住本轮。
    if (selectedRow(held.resource) && Object.hasOwn(held, 'sampleAt')) {
      const incoming = readingAt({ ...held, data: next?.data, at: next?.at, warming: false });
      if (incoming) return Date.parse(incoming) < Date.parse(savedTime(held));
    }
    return Date.parse(next?.at) < Date.parse(held.at) || livePage && earlierReading(held, next);
  }
  const restricted = row => row?.withdrawn || row?.restricted || row?.visibility === 'owner' || row?.public === 'owner' ||
    row?.content_locked || window.LiveUI?.visitorWholeHidden?.(row);
  // 修订号是不可排序的公开范围指纹。首页、名单和续页共用，业务采时和请求完成顺序都不能决定公开范围。
  const chatPage = liveHome || liveRoute === '/live/chats' || liveRoute === '/live/chat';
  const chatResource = e => chatPage && (e.resource === 'home' || /^chats(?:\/|$)/.test(e.resource));
  const retired = new Set();
  let visibility, visibilityRead = 0;
  function retainHomeCards(file) {
    const home = file.resources.home;
    if (home?.data) file.homeRest = { ...home, data: { ...home.data, chats: { withdrawn: true, items: [] } } };
  }
  function acceptVisibility(packet, id, source, authoritative = false) {
    const next = visibilityRevision(packet);
    if (!next) return visibility == null && packet.visibility_revision == null && packet.data?.visibility_revision == null;
    // 首次并行读同一版时，较早发出的页眉和名单仍可入场。换过版后拦住换版前的请求。
    if (id < visibilityRead && (next !== visibility || retired.size)) return false;
    // 公开稿改回原样会复用指纹。只有换版后新发的电脑直读能确认恢复，备用档不能。
    if (retired.has(next)) {
      if (!authoritative || id <= visibilityRead) return false;
      retired.delete(next);
    }
    packet.data.visibility_revision = next;
    if (packet.data.chats && typeof packet.data.chats === 'object') packet.data.chats.visibility_revision = next;
    // 同轮后发的缓存命中可能先到。只在建立或切换修订时记下请求序号。
    if (next === visibility) return true;
    visibilityRead = Math.max(id, visibilityRead);
    const previous = visibility;
    visibility = next;
    const affected = currentEntries().filter(row => chatResource(row) && row.viewer.kind === 'public');
    if (!previous && !affected.some(row => row.data || row.publicFallback)) return true;
    if (previous) retired.add(previous);
    // 首页十张卡只有对话跟这次修订。独立组仍各自按原许可到期或撤回。
    if (!liveHome) resetFallback();
    else if (fallbackFile) {
      retainHomeCards(fallbackFile);
      for (const path of Object.keys(fallbackFile.resources)) if (/^(?:home(?:\?view=header)?|chats(?:[/?].*)?)$/.test(path)) {
        delete fallbackFile.resources[path];
        fallbackFile.selected?.delete(path);
      }
      if (fallbackFile.homeGroups) delete fallbackFile.homeGroups.chats;
    }
    for (const row of affected) {
      const home = liveHome && row.resource === 'home';
      if (home) {
        for (const held of [row, row.publicFallback]) if (held?.data) {
          held.data = { ...held.data, chats: { withdrawn: true, items: [] } };
        }
        row.etag = null;
      } else forgetData(row);
      if (row === source) continue;
      // 清掉同一游标的条件请求和正在等的旧回包。新首批回来后由页面按原深度重取。
      row.readId = 0; row.pending = null;
      clearFailure(row); end(row);
      if (row.listeners.size) later(() => {
        if (!row.stopped && !row.pending && (!row.data || home && row.data.chats?.withdrawn) && row.listeners.size && !publicPaused) read(row);
      }, 0);
    }
    window.Live.chatVisibilityChanged?.();
    return true;
  }
  function takesPriority(row, prior) {
    if (!row || typeof row !== 'object') return false;
    if (validAudience(row.visibility_revision) && row.visibility_revision !== prior?.visibility_revision ||
        row.withdrawn || restricted(row) && !restricted(prior) || row.hidden && !prior?.hidden ||
        Object.entries(row.visitor_labels || {}).some(([key, label]) => label && label !== prior?.visitor_labels?.[key])) return true;
    if (Array.isArray(row)) {
      const byId = new Map(Array.isArray(prior) ? prior.map(item => [item?.id, item]) : []);
      if (byId.size) {
        const ids = new Set(row.map(item => item?.id));
        for (const id of byId.keys()) if (id != null && !ids.has(id)) return true;
      }
      return row.some((item, i) => takesPriority(item, item?.id == null ? prior?.[i] : byId.get(item.id)));
    }
    return Object.keys(row).some(key => takesPriority(row[key], prior?.[key]));
  }
  const olderBlock = (next, prior) => Date.parse(sourceTime(next)) < Date.parse(sourceTime(prior)) && !takesPriority(next, prior);
  // 新的整包也可能夹着较早的独立采样。只对仍在本次名单里的同一块沿用，不补回已删的块或已撤的任务。
  function keepNewerBlocks(next, prior) {
    const retain = (rows, old) => {
      if (!rows || !old) return;
      for (const key of Object.keys(rows)) if (rows[key]?.at || rows[key]?.source_at) {
        if (olderBlock(rows[key], old[key])) rows[key] = old[key];
      }
    };
    retain(next, prior);
    retain(next.blocks, prior.blocks);
    if (Array.isArray(next.categories) && Array.isArray(prior.categories)) {
      const byId = new Map(prior.categories.map(row => [row.id, row]));
      for (const row of next.categories) {
        const old = byId.get(row.id);
        if (old && !restricted(row) && olderBlock(row.last_result, old.last_result)) row.last_result = old.last_result;
      }
    }
  }
  // 这些页的名单或读数可以比页眉先到。普通页由画正文的订阅直接提供时刻。
  const sharedPageReading = ['/live/items', '/live/chats', '/live/projects', '/live/records', '/live/traffic'].includes(liveRoute);
  // 只认当前屏的第一批清单，不用另一组、翻页、变化记录或页眉猜身份。
  const listPage = liveRoute === '/live/items' || liveRoute === '/live/projects';
  const currentList = e => listPage && e.listeners.size && (liveRoute === '/live/items' ? e.resource === 'items' && !paged(e)
      : e.path === (new URLSearchParams(location.search).get('state') === 'frozen' ? 'projects?state=frozen' : activeProjects));
  const pairedList = e => currentList(e) && !publicView && e.token && e.token !== rejectedToken &&
    !e.withdrawn && !e.publicationRevoked && e.viewer.device !== 'invalid';
  const ownerList = e => pairedList(e) && e.answeredViewer === 'owner' && e.viewer.kind === 'owner' &&
    e.validatedLink?.state === 'online' && !missedReading(e.data) && !e.data.withdrawn && Array.isArray(e.data.items);
  const listBeforeHeader = (main, active) => listPage && main?.resource === 'home' && !main.data && !main.answeredViewer &&
    !main.withdrawn && !main.publicationRevoked && !publicPaused && !offline() && active.find(ownerList);
  function latestList(main, list) {
    return !list.manualReading && !main.manualReading && !restricted(list.data) &&
      Date.parse(readingAt(main)) > Date.parse(readingAt(list)) ? main : list;
  }
  function pageReadingEntry(main, active, useBackup = false) {
    if (!main || !sharedPageReading) return main;
    const watched = active.filter(e => e.listeners.size && !paged(e));
    const seen = (useBackup ? watched.map(visibleEntry) : watched).filter(e => e.data && e.viewer.kind === main.viewer.kind);
    if (liveRoute === '/live/items') {
      const items = seen.find(e => e.resource === 'items' && Array.isArray(e.data.items));
      if (items && readingAt(items)) return latestList(main, items);
    }
    if (liveRoute === '/live/chats') {
      const list = seen.find(e => e.resource === 'chats' && !e.query);
      const full = seen.find(e => e.resource === 'home' && !e.query);
      const header = main.data?.chats, fields = window.LiveUI?.chatFields;
      const reading = active.find(e => e.resource === 'chats' && !e.query && e.listeners.size);
      if (reading?.withdrawn || reading?.publicationRevoked) return null;
      const board = list?.data.board, other = full?.data.chats?.board;
      const selected = fields?.latestBoard(board, other, header?.board);
      // 只有摘要、专页名单还没到，先不写摘要时刻（M1968）。
      if (!board?.columns && reading && !reading.failure && !offline() && !fields?.hasChatList(selected)) return null;
      if (selected) return selected === board ? list : selected === other ? full : main;
      if (!board?.columns && !header?.board?.columns && Array.isArray(header?.active) &&
          Date.parse(readingAt(main)) > (Date.parse(list && readingAt(list)) || 0)) return main;
      if (list && readingAt(list) && (board?.columns || !main.data?.chats?.board?.columns)) return list;
    }
    if (liveRoute === '/live/projects') {
      const state = new URLSearchParams(location.search).get('state') === 'frozen' ? 'frozen' : 'active';
      const roster = seen.find(e => e.resource === 'projects' && e.query === 'state=' + state);
      if (roster && readingAt(roster)) return state === 'active' ? latestList(main, roster) : roster;
    }
    if (liveRoute === '/live/records') {
      const section = new URLSearchParams(location.search).get('section') || 'results';
      if (!['results', 'archives'].includes(section))
        return seen.find(e => e.resource.endsWith('/records') && new URLSearchParams(e.query).get('section') === section);
    }
    return main;
  }
  const shownUpTo = () => {
    const home = liveHome && backupAllowed();
    return latestStamp(connectionEntries().filter(e => !home || isMain(e)).map(visibleEntry)
      .map(e => (home || e.source === 'fallback') && readingAt(e) || dataAt(e)));
  };
  function bannerDataAt(e) {
    const at = dataAt(e);
    if (e.resource === ACCESS) {
      const observed = ['personal_data', 'unrestricted', 'windows'].map(key => e.data?.[key]?.observed_at_unix)
        .filter(value => Number.isFinite(value) && value > 0).map(value => new Date(value * 1000).toJSON());
      return latestStamp([at, ...observed]);
    }
    if (e.resource === 'computer/storage' && Array.isArray(e.data?.cleanup?.runs)) {
      // 盘量和清理回执各自采集。横幅取页上实际展示的较新时刻，不把预定的下次清理当成读数。
      const runs = e.data.cleanup.runs.map(run => run?.result === 'running' ? run.started_at : run?.finished_at);
      return latestStamp([at, ...runs]);
    }
    return at;
  }
  let connectionOffline = false, offlineSince = 0, pageAt = null, pageOffSince = null, pageUsingBackup = false;
  const returning = navigationType === 'back_forward';
  const fromLive = document.referrer?.startsWith(location.origin + '/live/');
  const returningHome = liveHome && (returning || !!fromLive);
  let timer, fallbackFile;
  let clockOffset = 0, viewerToken = '', viewerKind = 'public', rejectedToken = '';
  const clock = () => new Date(Date.now() + clockOffset).toISOString();
  const time = (() => {
    const formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    return at => formatter.format(new Date(at));
  })();
  const dateFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const stamp = (at, full) => {
    const d = dateFormat.format(new Date(at));
    const showYear = full ?? (d.slice(0, 4) !== dateFormat.format(new Date(typeof clock === 'function' ? clock() : Date.now())).slice(0, 4));
    return (showYear ? d : d.slice(5)) + ' ' + time(at);
  };
  const shortStamp = at => {
    const d = dateFormat.format(new Date(at)), today = dateFormat.format(new Date(clock()));
    return d === today ? time(at) : stamp(at, d.slice(0, 4) !== today.slice(0, 4));
  };
  const detailReadTime = (path, at, backup) => at && backup ? stamp(at, true) : at && detailReadPath.test(path) ? shortStamp(at) : '';
  const keepReadingTime = text => text.replace(/\b(?:\d{4}-)?\d{2}-\d{2} \d{2}:\d{2}\b/g, value => value.replace(/-/g, '\u2011').replace(' ', '\u00a0'));
  const automaticTime = at => Number.isFinite(Date.parse(at)) ? keepReadingTime(shortStamp(at)) : '';
  function automaticResult(row, { ok = '正常', failure = '出错' } = {}) {
    if (!row || !['ok', 'error', 'missing', 'recovered'].includes(row.state)) return null;
    const at = automaticTime(row.at), recovered = automaticTime(row.recovered_at);
    const until = Date.parse(row.recovery_until);
    const currentRecovery = at && recovered && (Number.isFinite(until) ? Date.now() + clockOffset < until
      : !at.includes('\u00a0') && !recovered.includes('\u00a0'));
    const state = row.state === 'missing' && row.waiting === true ? 'waiting'
      : row.state === 'recovered' && !currentRecovery ? 'ok' : row.state;
    const last = recovered || at, reason = typeof row.detail === 'string' ? keepReadingTime(row.detail.trim())
      .replace(/两分钟里没能调到前台|chatgpt_foreground_not_verified|前台验证超时/g, '两分钟内没确认调到前台') : '';
    const detail = state === 'error' ? (reason === failure ? '' : reason || '程序没记下原因') : state === 'missing' ? reason || '一条结果都没记下'
      : state === 'waiting' ? '刚开始记结果' : '';
    const next = automaticTime(row.next_at);
    let recoveryCount = 0, firstFailure = '', recovering = false;
    if (state === 'recovered' && Array.isArray(row.recovery_events) && row.recovery_events.length > 1) {
      for (const event of row.recovery_events) {
        const when = automaticTime(event?.at);
        if (!when) continue;
        if (['读数循环恢复', '取数程序重新回应'].includes(event.text)) recovering = false;
        // 暂停或重启失败是同一轮接回的结果。此前已恢复，才算新一次异常。
        else if (event.text === '请求重启' || !recovering && ['暂停接回', '重启失败'].includes(event.text)) {
          firstFailure ||= when;
          recovering = true;
          recoveryCount++;
        }
      }
    }
    const failureLine = recoveryCount > 1 ? `从 ${firstFailure} 起出错 ${recoveryCount} 次` : `${firstFailure || at} 出错一次`;
    const text = {
      ok: last ? `上次 ${last} · ${ok}` : ok,
      error: at ? `${at} 起${failure}` : failure,
      missing: '没回报',
      waiting: next ? `等 ${next} 那一轮` : '等下一轮',
      recovered: `${failureLine}${reason ? `（${reason}）` : ''}，${recovered} 好了`,
    }[state];
    return { state, at, text, detail, recoveryCount, inline: detail ? `${text} · ${detail}` : text };
  }
  // 这一份从几点起读不到（换成后台钟）；只有这个窗口里先读到过、之后才读不到的才算（M982，同 M918 首访不写“自几点起”）
  const failingStamp = e => e.failSince && e.freshAt && e.freshAt < e.failSince ? new Date(e.failSince + clockOffset).toISOString() : null;
  function noteReadFailure(e) {
    e.failSince ||= Date.now();
  }
  const waitingForChatList = () => fallbackFile?.waitingChats && backupAllowed() && latestConnection()?.state === 'online';
  const chatListAvailable = row => {
    const cols = row?.board?.columns;
    if (!cols) return Array.isArray(row?.active);
    return Object.values(cols).some(col => col?.items?.length) ||
      cols.working?.total === 0 && cols.waiting?.total === 0 && window.LiveUI?.chatFields?.hasChatList(row.board);
  };
  function noteReadSuccess(e, body) {
    delete e.sectionRead; delete e.sectionMissing;
    if (!body && e.publicFallback?.section) delete e.publicFallback;
    e.freshAt = Date.now(); e.failSince = 0;
    // 别的读口成功只打断当时的连续失败，不解除主口已确认的断线。
    for (const main of entries.values()) {
      if (main.missCount && main !== e && main.token === e.token && !main.stopped && isMain(main)) main.missCount = 0;
    }
    clearTimeout(e.sectionTimer); e.sectionTimer = null;
    if (backupPages && isMain(e)) {
      // 对话页的页头也算主读。只回了本人件数时，继续显示原先核准的公开稿，名单到了再整页交接。
      if (liveRoute === '/live/chats' && !publicView && e.token && (lastReading || backupAllowed() && fallbackFile?.resources?.chats)) {
        const viewer = body?.viewer ?? e.viewer, chats = (body ? body.data : e.data)?.chats;
        const list = connectionEntries().map(currentReading).find(item => item.path === 'chats' && item.listeners.size);
        // 首页全文只有在两栏齐全时才能接手，和对话页选进来的条件一致。
        const ready = chatListAvailable(chats) && (e.path !== 'home' || window.LiveUI?.chatFields?.hasChatList(chats.board) &&
          ![body?.data ?? e.data, chats, chats.board].some(missedReading));
        if (viewer.kind === 'owner' && viewer.device !== 'invalid' && (lastReading || chatListAvailable(fallbackFile.resources.chats.data)) &&
            !chats?.withdrawn && !chats?.board?.withdrawn &&
            list && !list.withdrawn && !list.publicationRevoked && !chatListAvailable(list.data) && !ready) {
          if (fallbackFile) fallbackFile.waitingChats = true;
          return;
        }
      }
      if (lastReading || fallbackFile?.last) resetFallback();
    }
  }
  const recordedNote = e => `这是 ${shortStamp(e.at)} 的数。`;
  function markOld(e) {
    if ((offlinePage || !e.fallbackNote) && e.data !== null && e.source !== 'fallback' && stampOf(e.at)) {
      e.fallbackNote = `上次 ${shortStamp(e.at)} 的数。`;
    }
  }
  const itemDetail = e => e.resource.startsWith('items/') && e.resource !== 'items/closed';
  const itemPage = e => liveRoute === '/live/item' && itemDetail(e);
  const missingItem = (e, status, data) => itemPage(e) &&
    (status === 404 || status === 200 && data && !Object.keys(data).length);
  // 只给显示层的一份上次读数。请求、重试、读完时刻都只看这次网络回包。
  // 只留读数页。事项、操作回执、对话名单与正文、运行详情都不落盘。
  const previousMain = ({
    '/live': 'home', '/live/computer': 'computer', '/live/storage': 'computer/storage',
    '/live/agents': 'agents', '/live/agents/opening': 'agents/startup',
    '/live/automation': 'automation', '/live/automation/category': 'automation', '/live/automation/how': 'automation',
    '/live/laptop': 'computer', '/live/traffic': 'computer/traffic', '/live/usage': 'computer/usage',
    '/live/power': 'computer/power', '/live/security': 'computer/security', '/live/apps': 'computer/apps',
    '/live/phone': 'phone', '/live/phone/apps': 'phone/apps', '/live/smooth': 'computer/smooth',
    '/live/backups': 'backups', '/live/backup': 'backups', '/live/projects': 'projects',
    '/live/tasks': 'tasks', '/live/environment': 'software', '/live/startup': 'startup_summary'
  })[liveRoute];
  const previousPage = fixture === null && previousMain && !publicView;
  const previousChannel = fixture === null && 'BroadcastChannel' in window ? new BroadcastChannel('wly-live-readings') : null;
  const previousRows = new Map();
  let previousStore, previousAt, previousViewer, lastHiddenRead = 0, previousEpoch = 0;
  function localReadings() {
    return previousStore ||= new Promise(resolve => {
      const open = indexedDB.open('wly-live-readings', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('pages').createIndex('expires', 'expires');
      open.onerror = () => resolve(null);
      open.onsuccess = () => resolve(open.result);
    }).catch(() => null);
  }
  const recordKey = e => {
    const query = new URLSearchParams(e.query);
    if (query.has('cursor') || query.has('q') || query.has('audit')) return;
    if (!fallbackPanels) {
      if (e.resource === 'projects/pcconfig/records') return query.get('section') === previousMain ? previousMain : undefined;
      if (e.resource === 'projects' && query.get('state') === 'frozen') return 'frozen';
      if (e.resource === 'tasks' && query.get('scope') !== 'scheduled') return;
      if (e.resource === 'computer/smooth' && (sessionDetail(e) || query.get('range') === '7d' || liveRoute === '/live/power')) return;
      if (e.resource === previousMain) return previousMain;
      return;
    }
    if (liveHome) {
      if (overview(e)) return 'home';
      if (e.resource === 'ai-messages') return 'ai-messages';
      if (e.resource === 'tasks' && new URLSearchParams(e.query).get('scope') === 'scheduled') return 'tasks';
    } else if (e.resource === 'computer/charts') return 'chart:' + new URLSearchParams(e.query).get('group');
    else if (['computer', 'computer/exits', 'computer/stability', 'computer/responsiveness',
      'computer/displays/recovery', 'projects/sunshine-remote-streaming'].includes(e.resource)) return e.resource;
  };
  const lifetime = 7 * 86400000, previousMaxAge = 86400000;
  const pick = (obj, keys) => Object.fromEntries(keys.filter(key => obj?.[key] != null).map(key => [key, obj[key]]));
  function homeReadings(data) {
    const d = pick(data, ['at', 'source_at', 'q', 'published', 'network', 'automation', 'tasks', 'backups', 'projects',
      'agents', 'computer', 'phone', 'refresh_seconds', 'stale_after']);
    d.needs = { q: 'warming', items: [] };
    d.ledger = pick(data.ledger, ['at', 'q', 'open', 'oldest_days', 'due_today', 'opened_7d', 'closed_7d',
      'days_7', 'avg_close_days_7', 'average_days_to_close', 'window', 'opened_href', 'closed_href']);
    const chat = data.chats;
    d.chats = pick(chat, ['at', 'source_at', 'q', 'running', 'done72', 'window', 'running_sample']);
    if (chat?.board?.columns) {
      const board = d.chats.board = pick(chat.board, ['as_of', 'quota_exhausted']);
      board.columns = Object.fromEntries(Object.entries(chat.board.columns).filter(([name]) => name !== 'waiting').map(([name, column]) =>
        [name, pick(column, ['total', 'q'])]));
    }
    return d;
  }
  function displayCopy(key, raw) {
    let data = key === 'home' ? homeReadings(raw) : raw;
    if (key.startsWith('chart:') || key === 'ai-messages') return data;
    if (key === 'automation') {
      // 只展示汇总、排期、计数和已结束的结果，不留正在办的轮次或开关。
      const summary = pick(data, ['at', 'source_at', 'q', 'dispatch', 'usage', 'ai_usage', 'totals', 'stats', 'window', 'updated_at', 'types', 'native_schedules', 'scheduled']);
      summary.categories = (data.categories || []).map(c => {
        const { setting, state, running, pending, switches, actions, waiting_for, current, runs, ...row } = c;
        return { ...row, state: pick(state, ['next_at']) };
      });
      data = summary;
    }
    return JSON.parse(JSON.stringify(data, (k, v) => {
      if (k === 'messages' && Number.isInteger(v)) return v;
      // 工时里的 conversation 是普通对话分钟数和统计，不含对话文字。
      if (k === 'conversation' && (typeof v === 'number' || v && typeof v === 'object' && 'actual_minutes' in v)) return v;
      if (key === 'automation' && /^(recent_runs|run_state|active_run|current_run|running_runs|pending|waiting_for|work_items|chat|chat_id|chat_href|chat_url|chat_summary)$/.test(k)) return;
      if (/^(needs|needs_count|waiting_count|item_actions?|receipts?|actions?|switches|setting|settings|controls|toggle|enabled|can_toggle|intent|handling|issue_summary|recovery_reviews|focus|conversation|chat_title|chat_body|chat_text|chats_list|messages|prompts?|replies|transcript)$/.test(k)) return;
      if (k === 'interrupt') return pick(v, ['q', 'at', 'chats', 'tasks', 'text']);
      if (k === 'href' && typeof v === 'string' && /^\/live\/(item|chat)\//.test(v)) return;
      return v;
    }));
  }
  function setPreviousAt(at) {
    if (at === previousAt) return;
    previousAt = at;
    document.documentElement.classList.toggle('live-previous', !!at);
    window.dispatchEvent(new Event('live-previous'));
  }
  // 主读数一到就换页眉的时刻，仍在显示旧稿的副卡继续共用本轮的等待计时。
  const previousParts = () => !!previousViewer && !previousAt &&
    connectionEntries().some(e => e.listeners.size && e.previous && !e.data);
  function dropPrevious() {
    previousEpoch++;
    openingCheck = null;
    previousViewer = null;
    tickerText = '';
    previousRows.clear();
    if (previousAt) setPreviousAt(null);
    else if (connectionEntries().some(e => e.previous)) window.dispatchEvent(new Event('live-previous'));
    for (const item of entries.values()) if (item.previous) {
      delete item.previous;
      emit(item);
    }
  }
  const sizeKey = 'wly-live-last-layout';
  function rememberLayout() {
    if (!liveHome || !previousViewer || previousAt || viewerKind !== 'owner' || window.LiveView?.isPublic?.()) return;
    const sizes = {};
    for (const card of document.querySelectorAll('.board .card[id], #stage > .live-conn')) {
      if (card.offsetHeight) sizes[card.id || 'notice'] = card.offsetHeight;
    }
    if (sizes.chats && sizes.computer) try {
      localStorage.setItem(sizeKey, JSON.stringify({ sizes, width: innerWidth, at: Date.now() }));
    } catch {}
  }
  function restoreLayout() {
    if (!liveHome) return;
    let layout;
    try { layout = JSON.parse(localStorage.getItem(sizeKey)); } catch { return; }
    if (!layout || Math.abs(innerWidth - layout.width) > 60 || Date.now() - layout.at > lifetime) return;
    for (const card of document.querySelectorAll('.board .card[id], #stage > .live-conn')) {
      const height = layout.sizes[card.id || 'notice'];
      if (height) card.style.setProperty('--previous-height', height + 'px');
      else card.style.removeProperty('--previous-height');
    }
  }
  function clearPrevious() {
    try { localStorage.removeItem(sizeKey); } catch {}
    dropPrevious();
    previousChannel?.postMessage('clear');
    localReadings().then(db => db?.transaction('pages', 'readwrite').objectStore('pages').clear()).catch(() => {});
  }
  if (previousChannel) previousChannel.onmessage = dropPrevious;
  function attachPrevious(e) {
    if (!previousViewer || !previousAt || e.data || e.withdrawn || e.publicationRevoked || e.token !== device()) return;
    const key = recordKey(e);
    if (key?.startsWith('chart:')) {
      const epoch = previousEpoch;
      previousDb.then(db => {
        if (!db || epoch !== previousEpoch) return;
        const read = db.transaction('pages').objectStore('pages').get(liveRoute + ':' + key);
        read.onsuccess = () => {
          const row = read.result;
          const rowAt = Date.parse(savedTime(row) || row?.at);
          if (!row || row.identity !== e.identity || !(Number.isFinite(rowAt) && Date.now() - rowAt < previousMaxAge) ||
              new URLSearchParams(e.query).get('range') !== new URLSearchParams(row.query).get('range') ||
              epoch !== previousEpoch || !previousAt || document.hidden || e.token !== device() ||
              !e.listeners.size || e.data || e.withdrawn || e.publicationRevoked) return;
          e.previous = row;
          emit(e);
        };
      });
      return;
    }
    const row = previousRows.get(key);
    const rowAt = Date.parse(savedTime(row) || row?.at);
    if (row && row.identity === e.identity && row.path === e.path && Number.isFinite(rowAt) && Date.now() - rowAt < previousMaxAge) e.previous = row;
  }
  let openingCheck;
  const previousDb = previousPage && device() && localReadings();
  const previousOpen = previousDb && previousDb.then(db => new Promise(resolve => {
    if (!db) return resolve();
    const epoch = previousEpoch, prefix = liveRoute + ':';
    const pages = db.transaction('pages').objectStore('pages');
    // 先查本页有没有存过。用本来就会取的页眉或硬件读数确认配对，与读正文、加载后续脚本并行。
    const key = pages.getKey(prefix + previousMain);
    key.onsuccess = () => {
      // 卡顿页只存日档，索引没有这份就可以直接取齐，不等空的正文查询。
      if (smoothKey && !key.result) return resolve();
      if (!key.result || epoch !== previousEpoch || previousViewer || pairing || document.hidden ||
          !device() || publicPaused || window.LiveView?.isPublic?.() || liveHome && pageQuery.has('project')) return;
      const check = liveRoute === '/live/computer' || smoothKey ? entry('computer/hardware') : entry('home', { view: 'header' });
      if (check.requestedAt != null) return;
      openingCheck = check;
      read(check);
    };
    // 电脑曲线单独按本页的可见分组读取，首屏不用先解开整页的逐点数据。
    const start = liveRoute === '/live/computer' ? prefix + 'computer' : prefix;
    const readRows = pages.getAll(IDBKeyRange.bound(start, prefix + '\uffff'));
    readRows.onsuccess = () => {
      if (epoch === previousEpoch) for (const row of readRows.result) {
        const rowAt = Date.parse(savedTime(row) || row.at);
        if (row.page === liveRoute && Number.isFinite(rowAt) && Date.now() - rowAt < previousMaxAge) previousRows.set(row.key, row);
      }
      resolve();
    };
    readRows.onerror = () => resolve();
    // 过期清理排在只读事务后，不占本次显示的时间。
    const cleanup = db.transaction('pages', 'readwrite').objectStore('pages');
    const expired = cleanup.index('expires').openKeyCursor(IDBKeyRange.upperBound(Date.now()));
    expired.onsuccess = () => {
      const cursor = expired.result;
      if (cursor) { cleanup.delete(cursor.primaryKey); cursor.continue(); }
    };
  })).catch(() => {});
  function usePrevious(e, viewer, local = false) {
    if (!previousOpen || !e.token || e.readId <= lastHiddenRead || document.hidden || viewer?.kind !== 'owner' ||
        viewer.device !== 'ok' || previousViewer || rateLimited() || window.LiveView?.isPublic?.()) return;
    const epoch = previousEpoch;
    previousOpen.then(() => {
      if (previousViewer || epoch !== previousEpoch || document.hidden || e.readId <= lastHiddenRead ||
          e.token !== device() || offline() || publicPaused || rateLimited() || window.LiveView?.isPublic?.()) return;
      if (local) {
        const last = storedViewer(e.identity), age = Date.now() - last?.confirmedAt;
        if (pairing || last?.kind !== 'owner' || last.device !== 'ok' || !(age >= 0 && age < 86400000)) return;
      } else if (viewerKind !== 'owner') return;
      const main = connectionEntries().find(item => item.listeners.size && recordKey(item) === previousMain);
      if (!main || main.withdrawn || main.publicationRevoked || main.failure || main.answered || main.status >= 400) return;
      if (!local) previousViewer = viewer;
      const saved = previousRows.get(previousMain);
      const savedAt = Date.parse(savedTime(saved) || saved?.at);
      if (!saved || saved.identity !== e.identity || saved.path !== main.path ||
          !(Number.isFinite(savedAt) && Date.now() - savedAt < previousMaxAge)) return;
      if (local) previousViewer = viewer;
      if (main.data && !main.warming) return;
      restoreLayout();
      setPreviousAt(readingAt(main) || savedTime(saved) || readingAt({ ...main, ...saved }) || saved.at);
      for (const item of connectionEntries()) if (item.listeners.size) attachPrevious(item);
      if (!connectionEntries().some(item => item.previous)) return setPreviousAt(null);
      for (const item of connectionEntries()) if (item.previous && item.listeners.size) emit(item);
    });
  }
  // 快讯来自后续分批到达的运行列表。只留上次滚动的文字，重新显示时仍走转义。
  let tickerText = '';
  function rememberTicker(rows) {
    if (!previousDb || !rows.length || liveRoute !== '/live/automation' || previousAt) return;
    const e = connectionEntries().find(item => item.resource === 'automation' && item.listeners.size);
    if (!e?.data || e.viewer?.kind !== 'owner') return;
    const text = document.createElement('template');
    const news = rows.map(({ at, actor, html, tone, href }) => {
      text.innerHTML = html;
      return { at, actor, tone, href, text: text.content.textContent };
    });
    const signature = JSON.stringify(news);
    if (signature === tickerText) return;
    tickerText = signature;
    keepReading(e, e.viewer);
  }
  function keepReading(e, viewer) {
    if (!e.listeners.size || !e.token || viewer?.kind !== 'owner' || viewer.device !== 'ok' || e.readId <= lastHiddenRead ||
        window.LiveView?.isPublic?.() || !e.data || e.data.withdrawn || e.warming || e.withdrawn) return;
    const key = recordKey(e);
    if (!key) return;
    if (key !== previousMain) previousRows.delete(key);
    const part = e.previous && !previousAt;
    delete e.previous;
    if (previousAt && key === previousMain) setPreviousAt(null);
    else if (part && !previousParts()) window.dispatchEvent(new Event('live-previous'));
    if (!previousDb || !Date.parse(e.at) || Date.now() - Date.parse(e.at) >= lifetime) return;
    const epoch = previousEpoch;
    const row = { page: liveRoute, key, path: e.path, query: e.query, at: e.at, expires: Date.parse(e.at) + Math.min(lifetime, 86400000),
      identity: e.identity, sampleAt: readingAt(e), data: displayCopy(key, e.data) };
    if (key === 'automation' && tickerText) row.data.priorNews = JSON.parse(tickerText);
    previousDb.then(db => {
      if (epoch === previousEpoch && db && e.token === device()) db.transaction('pages', 'readwrite').objectStore('pages').put(row, liveRoute + ':' + key);
    }).catch(() => {});
  }
  if (fixture === null && (publicView || livePage && !device())) clearPrevious();
  function coverPrevious() {
    rememberLayout();
    lastHiddenRead = readSequence;
    openingCheck = null;
    if (!previousAt && !previousParts()) return;
    document.documentElement.classList.add('live-recheck');
    dropPrevious();
  }
  window.addEventListener?.('pagehide', coverPrevious);
  function storedViewer(identity, value) {
    const key = prefix() + 'viewer:' + identity;
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      // 仅标记这台设备的只读副本可否先画。实际身份和操作权限仍只认本轮回应。
      const confirmedAt = value.kind === 'owner' && value.device === 'ok' ? Date.now() : undefined;
      localStorage.setItem(key, JSON.stringify({ ...value, confirmedAt }));
    } catch { /* 浏览器禁止存储时，本次读取仍可用。 */ }
    return null;
  }
  function device() {
    try {
      const token = localStorage.getItem('wly-cockpit-device');
      return /^[A-Za-z0-9_-]{43}$/.test(token || '') ? token : '';
    } catch { return ''; }
  }
  // 配对先于任何资源建档，避免第一读沿用新设备的访客身份。
  async function pair() {
    const match = /^#pair=([A-Za-z0-9_-]{43})$/.exec(location.hash);
    const invalid = '配对链接无效或已过期，请让 AI 重新发一个';
    // 网络断了、等超时、电脑回的话看不懂：电脑那头办没办成不知道，照实说还没确认（M981）
    const unsure = '配对结果还没确认，这条链接可能还能用，稍后再点一次';
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    if (!match) return invalid;
    let response, body;
    try {
      response = await fetch(PAIR_URL, { method: 'POST', credentials: 'omit', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: match[1] }),
        signal: AbortSignal.timeout(12000) });
      body = await response.json().catch(() => null);
    } catch { return unsure; }
    if (response.ok && body?.status === 'pass' && /^[A-Za-z0-9_-]{43}$/.test(body.token || '')) {
      clearPrevious();
      try { localStorage.setItem('wly-cockpit-device', body.token); } catch {}
      if (device() === body.token) return '这台设备已设为本人设备，私人事项会直接显示';
      // 电脑已经同意、链接也用掉了，是这个浏览器存不下（无痕窗口、禁了网站存储这类）
      return '电脑同意了，但这个浏览器存不下配对（可能是无痕窗口或禁了网站存储），换个正常窗口再让 AI 发一个链接';
    }
    if ([403, 429].includes(response.status) && body?.error === 'public_request_rate_limited') return '点得太快了，电脑没处理这次配对，这条链接还能用，稍后再点';
    if ([403, 429].includes(response.status) && body?.error === 'public_origin_not_allowed') return '电脑没处理这次配对，请从实况重新打开这条链接';
    // 兑换时个人资料没解锁、无限制授权也没开（403），或读不到授权状态（503）：电脑没用掉这条链接，照实说
    const refused = {
      cockpit_pair_authorization_required: '要先在电脑上解锁个人资料或开着无限制授权，才能把这台加成可信设备；这条链接还能用',
      cockpit_pair_authorization_unavailable: '请稍后重试核对授权状态，这条链接还能用',
      cockpit_pair_invalid: invalid,
    }[!response.ok && body?.error];
    return refused || unsure;
  }
  const paired = location.hash?.startsWith('#pair=') ? pair() : null;
  let pairing = paired;
  paired?.then(() => { pairing = null; });
  const visitMetrics = new Set('visitors pageviews daily top_pages devices cohorts dwell speed crawlers'.split(' '));
  const oldVisits = (m, section) => m?.external_visits !== true && (visitMetrics.has(m?.id) || (section === 'more-data' && m?.visibility === 'owner' && m.mode === 'static'));
  function projectReadings(e, data) {
    const roster = e.resource === 'home' ? data?.projects : e.resource === 'projects' ? data : null;
    if (e.viewer?.kind !== 'owner') for (const row of roster?.items || []) {
      if (row.id === 'work-delivery-copilot' && row.headline?.id === 'usage') row.headline = null;
    }
    if (fixture !== null || data == null) return data;
    const siteProject = 'projects/wly0829.cn', gap = '这份记录无法区分站外来访';
    // 缺站外标记时分两种说：这次没读到（后台没给数、给了 gap，如“这次没读到站外来访统计”）照后台写；旧记录有数却分不出站外，才写上面那句
    const why = m => m?.value == null && m?.count == null && typeof m?.gap === 'string' && m.gap && !/^(?:没有记录|最近一次记录于)/.test(m.gap) ? m.gap : gap;
    if (e.resource === siteProject) for (const section of data.sections || []) for (const m of section.metrics || []) {
      if (oldVisits(m, section.id)) { const text = why(m); Object.assign(m, { value: null, count: null, at: null, scope: null, text, gap: text, q: 'unknown' }); }
    }
    if (e.resource === [siteProject, 'records'].join('/') && visitMetrics.has(new URLSearchParams(e.query).get('section')) && data.external_visits !== true) {
      return { items: null, total: null, next: null, q: 'unknown', gap: data.items == null && typeof data.gap === 'string' && data.gap ? data.gap : gap };
    }
    for (const row of roster?.items || []) if (row.id === 'wly0829.cn' && oldVisits(row.headline)) row.headline = null;
    return data;
  }
  const overview = e => e.resource === 'home' && !new URLSearchParams(e.query).has('view');
  function entry(resource, query) {
    const params = new URLSearchParams(query || {});
    if (query && typeof query === 'object' && !(query instanceof URLSearchParams)) {
      for (const key of Object.keys(query)) if (query[key] == null) params.delete(key);
    }
    const token = device();
    // 说明页不用工作清单。换设备时按实际请求身份重选，访客组只收整表路径。
    if (liveRoute === '/live/automation/how' && resource === 'automation' && fixture === null &&
        (!params.size || params.toString() === 'view=summary')) {
      if (opened.headers(token)['X-Cockpit-Device']) params.set('view', 'summary');
      else params.delete('view');
    }
    params.sort();
    const path = resource.replace(/^\/+/, '') + (params.size ? '?' + params : '');
    // 用完整钥匙的128位指纹区分设备，受众标记不用复制钥匙。
    const identity = token ? [...token].reduce((hash, char) => BigInt.asUintN(128,
      (hash ^ BigInt(char.charCodeAt(0))) * 0x1000000000000000000013bn),
    0x6c62272e07bb014262b821756295c58dn).toString(16) : 'none';
    const id = identity + ':' + path;
    if (entries.has(id)) return entries.get(id);
    const viewer = storedViewer(identity) || { kind: 'public', device: token ? 'unavailable' : 'none' };
    const e = { path, resource: resource.replace(/^\/+/, ''), query: params.toString(), token, identity, viewer,
      data: null, at: null, seq: -1, rev: null, now: null, etag: null, instance: null, status: 0,
      source: fixture === null ? 'net' : 'fixture', link: { state: 'unknown', basis: 'browser' },
      validatedLink: { state: 'unknown', basis: 'browser' }, warming: false,
      error: '', listeners: new Set(), pending: null };
    entries.set(id, e);
    return e;
  }
  // —— 什么时候算“在读”：加载中的样子只看这里给的 phase ——
  // 只管第一次、手上还没有可展示数据的那一读：
  //   idle 刚开始读，2.5 秒内只留卡框；wait 过了 2.5 秒还在读；slow 过了 10 秒还在读；
  //   接口回 202（正在准备）也算还在读，隔 2、4、8…秒（最多 15 秒）再问一次。
  //   ready 有数（电脑不在线时存下的旧数也算）；none 读完了、这块就是没有数；gone 连不上、这块又没存下来。
  // 定时重读、手动重读、换回前台再读，都不出加载样子。
  // 页面要跟着变，watch 时给 phase 回调：每次 link 之后都会调；2.5 秒、10 秒到点时只调 phase（没接的页面不受打扰）。
  const WAIT_MS = 2500, SLOW_MS = FRESH_WAIT_MS;
  const later = (fn, ms) => { const t = setTimeout(fn, ms); t?.unref?.(); return t; };
  // 已经在等待的详情、续页各自只保留这一次等待，隐藏多久都不在后台反复发。
  function whenVisible() {
    return new Promise(resolve => document.addEventListener('visibilitychange', resolve, { once: true }));
  }
  function begin(e) {
    if (e.reading || e.answered || currentReading(e).data !== null || !e.listeners.size) return;
    const r = e.reading = { shown: false, slow: false, tries: 0, retry: null };
    r.timers = [later(() => { r.shown = true; if (e.reading === r) emit(e, true); }, WAIT_MS),
      later(() => { r.slow = true; if (e.reading === r) emit(e, true); }, SLOW_MS)];
  }
  function end(e) {
    if (!e.reading) return;
    e.reading.timers.forEach(clearTimeout);
    clearTimeout(e.reading.retry);
    e.reading = null;
  }
  // 一次读完以后：202 还在准备就接着等、过一会儿再问；别的都算这一读有了结果
  function settle(e, waitingOnData = false) {
    if (waitingOnData && e.listeners.size) {
      // 有旧数时照首开节奏补读，保留原采时，不重放首开的加载动画。
      const r = e.reading ||= { timers: [], tries: 0 };
      const wait = Math.min(15000, 2000 * 2 ** r.tries++);
      r.retryAt = Date.now() + wait;
      r.retry = later(() => { if (canPoll() && e.reading === r && e.token === device()) read(e); }, wait);
      return;
    }
    e.answered = true;
    end(e);
  }
  function phase(e) {
    if (publicPaused) return 'paused';
    if (e.data !== null) return 'ready';
    if (offline()) return offlineLoading() ? 'wait' : 'gone';
    if (sectionWaiting(e)) return Date.now() < sectionDeadline(e) ? 'wait' : 'none';
    if (e.reading) return e.reading.slow ? 'slow' : e.reading.shown ? 'wait' : 'idle';
    return e.answered ? 'none' : 'idle';
  }
  function snapshot(e, link = e.link) {
    const disconnected = offline();
    const remoteText = link?.basis !== 'browser' && link?.text;
    let text = remoteText || e.error || '';
    const at = e.source === 'fallback' && readingAt(e) || dataAt(e), resourceAt = !publicPaused && Number.isFinite(Date.parse(at)) ? at : null;
    const pageAt = disconnected ? shownUpTo() : null, upTo = disconnected ? resourceAt || pageAt : null;
    const off = !publicPaused && hostOffline(link), silent = !publicPaused && !off && heartbeatStopped(link);
    const reason = disconnected ? linkReason(link) : '';
    const conn = connInfo();
    const line = at => offlinePage ? conn.say : at ? `${reason} · 下面是 ${shortStamp(at)} 的数据。`
      : !liveRoute ? `${reason}，还没读到数` : `${reason} · 这页暂时没读到，正在重连。`;
    if (disconnected) text = line(upTo);
    if (publicPaused) text = publicPauseText;
    const stage = phase(e);
    const section = !publicPaused && !disconnected && sectionWaiting(e);
    const sectionLoading = section && Date.now() < sectionDeadline(e);
    if (section && e.data === null) text = sectionLoading ? '加载中' : RECONNECTING;
    else if (!text && e.data === null) text = stage === 'none' && !e.warming ? '正在重试' : '加载中';
    const say = publicPaused ? publicPauseText : stage === 'gone' ? offlineCardText() : section && !sectionLoading ? RECONNECTING : '';
    const now = publicPaused ? null : disconnected ? resourceAt || upTo : e.now;
    const viewer = publicPaused ? { kind: 'public', device: 'none' } : e.viewer;
    const pairNotice = !publicPaused && e.previewOwner && viewer.kind === 'public' && viewer.device === 'invalid'
      ? '这台设备的配对已失效，正在显示公开版。重新配对后可查看本人实况。' : '';
    // 两个时刻分开给（M982）：failingSince 是这一份从几点起读不到（这个窗口里读到过它、之后才读不到才有；没见过读得到的不给），
    // shownAt／meta.at 是手上最后一份是几点的
    const failingSince = !publicPaused && !(offlinePage && disconnected) && failingStamp(e);
    const nextAt = publicPaused ? null : nextReadAt(e), readFailed = !publicPaused && !!e.failure;
    return { meta: { nextAt, readFailed, at: publicPaused ? null : e.at, seq: e.seq, rev: e.rev, viewer, addressKind: e.addressKind, dataRead: e.dataRead, failingSince,
      source: e.source, status: publicPaused ? 503 : e.status, withdrawn: !!e.withdrawn,
      ...(!publicPaused && e.status === 400 && e.invalidCursor && { error: 'live_invalid_cursor' }),
      manualReading: e.manualReading, ...(!publicPaused && !disconnected && e.visitorAt && { visitorAt: e.visitorAt }),
      sectionUnavailable: section, sectionLoading,
      publicationRevoked: !publicPaused && e.status === 503 && !!e.publicationRevoked }, link, viewer, now,
      shownAt: resourceAt, readingAt: !publicPaused ? readingAt(e) : null, readingPath: e.path, failingSince, cutoffAt: upTo,
      publicPaused, offline: disconnected, warming: !publicPaused && e.warming,
      text, reason, hostOff: off, silent, pageAt,
      pageAtText: pageAt ? (backupAllowed() ? stamp(pageAt, true) : shortStamp(pageAt)) : '',
      pageText: disconnected ? line(pageAt) : pairNotice, pairNotice, phase: stage, say, conn,
      nextAt, readFailed };
  }
  const HOME_CARD_SOURCES = { computer: 'computer', needs: 'items', ledger: 'ledger', tasks: 'tasks' };
  const homeCardNames = viewerKind => ({
    computer: '电脑', needs: viewerKind === 'public' ? '等本人的事' : '等你的事', ledger: 'AI 账本',
    tasks: '计划任务', chats: 'AI 对话', agents: '智能体', automation: '自动任务', phone: '手机', backups: '备份', projects: '项目'
  });
  function homePartialInfo(e) {
    if (!liveHome || !e || !overview(e) || !e.data || typeof e.data !== 'object' ||
        e.source !== 'net' || e.withdrawn || e.publicationRevoked || publicPaused || offline() ||
        e.warming || e.failure) return null;
    const d = e.data, viewer = e.viewer?.kind, names = homeCardNames(viewer);
    const hidden = row => row?.withdrawn || viewer === 'public' && window.LiveUI?.visitorWholeHidden?.(row);
    if (hidden(d)) return null;
    const keys = Object.keys(names), presentKeys = keys.filter(key => Object.hasOwn(d, key));
    const explicitPartial = d.q === 'partial';
    const hasMissingKey = key => {
      const row = d[key];
      return !hidden(row) && (missedReading(row) || !!row?.retained_at || key === 'tasks' && missedReading(row?.card));
    };
    if (!explicitPartial && presentKeys.length < 6 && !presentKeys.some(hasMissingKey)) return null;
    const active = connectionEntries().map(currentReading);
    const earlyEntry = path => active.find(row => row.resource === path && row.listeners.size && row.viewer?.kind === viewer);
    const excluded = row => row && (row.withdrawn || row.publicationRevoked || [403, 410].includes(row.status) || hidden(row.data));
    const earlyReady = (key, row) => {
      if (!row || excluded(row) || row.data == null || row.warming || row.failure || row.status < 200 || row.status >= 400 ||
          missedReading(row.data) || row.data.retained_at) return false;
      return key !== 'tasks' || !missedReading(row.data.card) ||
        Object.hasOwn(row.data, 'readable_total') && Object.hasOwn(row.data, 'unreadable_total');
    };
    const checkKeys = explicitPartial || presentKeys.length >= 6 ? keys : presentKeys;
    const cards = [];
    for (const key of checkKeys) {
      const row = d[key], early = earlyEntry(HOME_CARD_SOURCES[key]);
      if (hidden(row) || excluded(early)) continue;
      const rowReady = row != null && !missedReading(row) && !row.retained_at && (key !== 'tasks' || !missedReading(row.card));
      if (!rowReady && !earlyReady(key, early)) cards.push(names[key]);
    }
    if (!cards.length && !explicitPartial) return null;
    return { cards, partial: explicitPartial };
  }
  const PARTIAL_RETRY_DELAYS = [5000, 10000];
  function clearPartialRetry(e) {
    if (!e?.partialRetry) return;
    clearTimeout(e.partialRetry.timer);
    e.partialRetry = null;
  }
  function schedulePartialRetry(e) {
    if (publicPaused || e.stopped || !e.listeners.size || !homePartialInfo(e)) {
      clearPartialRetry(e);
      return;
    }
    const r = e.partialRetry ||= { tries: 0, retryAt: 0, timer: null };
    clearTimeout(r.timer);
    const delay = PARTIAL_RETRY_DELAYS[Math.min(r.tries, PARTIAL_RETRY_DELAYS.length - 1)];
    r.tries++;
    r.retryAt = Date.now() + delay;
    r.timer = later(() => {
      if (canPoll() && e.token === device() && e.partialRetry === r && !e.stopped && !publicPaused && e.listeners.size) read(e);
    }, delay);
  }
  // 这一份下次几点再读（M1568：首页 AI 对话卡写“HH:MM 再读”）：读失败等已安排的重试，还在准备等既有的退避，其余按到期轮询；
  // 只把已有的安排报出来，不另排时间；已经过了的（正在读）不报
  function nextReadAt(e) {
    const at = e.failure?.retryAt ?? e.reading?.retryAt ?? e.partialRetry?.retryAt ??
      (e.listeners.size && e.requestedAt ? e.requestedAt + pollEvery(e) * 1000 : null);
    return at > Date.now() ? new Date(at).toISOString() : null;
  }
  function connInfo() {
    if (publicPaused) return { stage: 'paused' };
    const active = connectionEntries().map(currentReading);
    const main = active.find(e => isMain(e) && e.listeners.size) || active.find(isMain);
    const visibleMain = main && visibleEntry(main);
    const limited = edgeLimited(main?.status) && globalThis.navigator?.onLine !== false && !heartbeatStopped(latestConnection())
      ? limitText + (main.failure ? '，稍后自动重试' : '，请稍后再试') : '';
    const smoothMissing = smoothKey && main?.path === smoothKey && main.failure && !main.withdrawn &&
      !main.publicationRevoked && globalThis.navigator?.onLine !== false && !heartbeatStopped(latestConnection())
      ? (main.token ? '本人版' : '') + '卡顿和游戏帧率没读到，会自动重试' : '';
    const compactHome = liveHome && !!visibleMain && visibleMain.data === null && !fallbackLoading();
    if (offlinePage && offline()) {
      const link = latestConnection();
      const off = hostOffline(link);
      // 断连、关机时先写主数自己的时刻；存下来的数没带自己时刻的，写这份数据存下来的时刻。
      const reading = e => livePage && readingAt(e) || dataAt(e);
      const usingBackup = backupAllowed();
      const ownerBackup = livePage && usingBackup && !publicView && device() && device() !== rejectedToken;
      const recovery = ownerBackup ? ' · 本人数据只在电脑上，连上后自动恢复本人版' : '';
      // 名单也可能提供主数。换到公开备用正文时，从同时换过去的名单选时刻（M918）。
      const selected = pageReadingEntry(visibleMain, active, livePage && usingBackup);
      const detail = detailReadPath.test(selected?.resource);
      const at = selected && (detail ? readingAt(selected) : livePage && (readingAt(selected) || usingBackup && dataAt(selected)) || bannerDataAt(selected));
      const shownAt = at || (!detail && !liveHome && latestStamp(active.filter(e => e.listeners.size && !['home', HARDWARE, 'ai-messages'].includes(e.resource)).map(e => reading(visibleEntry(e))))) || null;
      const displayTime = value => usingBackup ? stamp(value, true) : shortStamp(value);
      const offTime = livePage && off && stampOf(link.offSince) ? ` · ${displayTime(link.offSince)} 起离线` : '';
      if (liveHome && usingBackup && !visibleMain?.data && !pageQuery.has('project')) {
        // 页面收过整包后可能已退订独立卡。只交本次核准的公开正文，不借卡片的时刻给首页。
        const homeCards = {}, rows = currentEntries(), groups = fallbackFile.homeGroups || {};
        const paths = new Set([...rows.filter(homeCard).map(row => row.path), ...Object.keys(groups),
          ...(fallbackBlock('phone') ? ['phone'] : [])]);
        for (const path of paths) {
          const item = rows.find(row => row.path === path);
          const block = fallbackBlock(path)?.block || groups[path]?.routes[path];
          if (path === 'chats' && visibilityRevision(block) !== visibility) continue;
          if (!block || item?.withdrawn || item?.publicationRevoked || missedReading(block.data) || restricted(block.data)) continue;
          const { data, viewer } = block, at = stampOf(block.at);
          const meta = { at, viewer, source: 'fallback', addressKind: publicView ? 'public' : (item || main).viewer.kind };
          homeCards[path] = { data, viewer, meta, offline: true, shownAt: at, now: at,
            readingAt: readingAt({ resource: path.split('?')[0], data, at }) };
        }
        if (Object.keys(homeCards).length) return { stage: off ? 'off' : 'lost', homePartial: true, homeCards,
          say: (!off && limited || connectionTitle(off)) + offTime + ' · 部分卡片显示公开备用数据' + recovery, emptyHome: false, bannerAt: null };
      }
      const missing = !visibleMain?.data && !offlineLoading();
      const checked = missing && main && !main.withdrawn && (usingBackup || off);
      const noCopy = livePage ? checked && '，暂无可用的缓存' : missing && '，这页的数据没存下来';
      const suffix = shownAt ? `${off ? '，' : ' · '}这是 ${displayTime(shownAt)} 的${fallbackFile?.last && fallbackFile.last !== 'missing' ? '公开备用' : ''}数据` : noCopy || '';
      const title = !off && (limited || smoothMissing) || (livePage && !shownAt && checked && !off ? '连不上实况服务' : connectionTitle(off));
      return { stage: off ? 'off' : 'lost', say: title + offTime + suffix + recovery, emptyHome: compactHome, bannerAt: shownAt,
        ...(main?.resource === 'automation' && { mainShownAt: at }) };
    }
    if (limited) {
      const shownAt = readingAt(visibleMain);
      return { stage: 'retrying', say: limited + (shownAt ? ` · 上次 ${shortStamp(shownAt)} 的数据` : ''), shownAt, readMissing: true };
    }
    if (smoothMissing && !visibleMain.data) return { stage: 'retrying', say: smoothMissing, readMissing: true };
    if (compactHome && main.publicationRevoked) {
      return { stage: 'online', emptyHome: true, homeSummary: true, homePublication: true,
        say: '首页大部分读数正在更新访客版，稍后自动补上。' };
    }
    if (compactHome && main.sectionUnavailable) {
      const early = active.filter(e => e.listeners.size && ['computer', 'items', 'ledger', 'tasks'].includes(e.resource));
      const shownAt = latestStamp(early.map(e => readingAt(e)));
      return { stage: 'online', homePartial: true, shownAt, primaryAt: shownAt,
        primaryPath: shownAt && early.find(e => readingAt(e) === shownAt)?.path };
    }
    if (main?.resource === 'tasks' && visibleMain?.data === null && sectionWaiting(main) && Date.now() >= sectionDeadline(main)) {
      return { stage: 'retrying', say: RECONNECTING, badge: '连不上' };
    }
    if (loadingBanner && (!main || visibleMain.data === null && (!main.answered || main.lagging))) {
      return { stage: 'loading', emptyHome: compactHome, say: '加载中' };
    }
    const selected = listBeforeHeader(main, active) || pageReadingEntry(visibleMain, active, true), shownAt = selected && readingAt(selected);
    const shownAtText = detailReadTime(selected?.resource, shownAt, selected?.source === 'fallback');
    const primary = sharedPageReading ? { primaryAt: shownAt, primaryPath: selected?.path, primaryPending: selected === null } : {};
    const homeIncomplete = homePartialInfo(visibleMain);
    return main?.lagging && !(offlinePage && dataAt(main)) ? { stage: 'retrying', say: visibleMain.source === 'fallback' && visibleMain.data && visibleMain.fallbackNote || '加载中', shownAt, ...primary }
      : { stage: 'online', shownAt, shownAtText, ...primary, ...(homeIncomplete ? { homeIncomplete } : {}), connected: !!(main?.freshAt && main.data !== null && main.validatedLink?.state === 'online') };
  }
  function present(e) {
    e = visibleEntry(e);
    const disconnected = offline(), detail = itemDetail(e);
    const observed = latestConnection();
    // 主口已解除关机判断时，旁路还没重读，不能把上轮的关机标记再交给页面。
    const local = hostOffline(e.link) && !confirmedHostOff ? { state: 'unknown', basis: 'browser' } : e.link;
    const link = disconnected ? (observed?.state === 'offline' ? observed : { ...local, state: 'offline', basis: 'browser' }) : local;
    const state = snapshot(e, link);
    const note = publicPaused ? '' : e.fallbackNote || '';
    const say = state.offline && state.phase === 'gone' && detail
      ? (state.hostOff ? HOST_OFF_CARD_TEXT : '这一条现在看不了') : state.say;
    const data = e.source === 'fallback' ? projectReadings(e, e.data)
      // lastCells 只保留过往有数的格；本轮准备中、读不全的格也交给首页判定。
      : !backupPages && state.offline && e.resource === 'screen' && e.data
        ? { ...e.data, cells: e.lastCells || [], observedCells: e.data.cells } : e.data;
    return { ...state, say, data: publicPaused ? null : data, fallbackNote: note,
      meta: { ...state.meta, fallbackNote: note } };
  }
  // 正文现在是哪一版：暂停公开、公开备用正文一律是公开版；手上有数照这份数的受众；没数时只认这一份自己回包说的，还没回过就是还不知道
  const viewSection = liveRoute === '/live/environment' ? 'software' : liveRoute === '/live/startup' ? 'startup_summary' : null;
  const shownVersion = (e, state) => state.publicPaused || state.meta.source === 'fallback' ? 'public'
    : state.data !== null ? (state.meta.viewer?.kind === 'owner' ? 'owner' : 'public')
    : e.answeredViewer ? (e.answeredViewer === 'owner' ? 'owner' : 'public') : null;
  const exitList = e => directGroup === 'items' && e.path === 'items/closed';
  function emit(e, onlyPhase = false, confirmed = false, homeChats) {
    const usingBackup = !!backupAllowed();
    const state = present(e);
    // 配对设备首开也可能先看到整组公开备用。页眉先接通时，退出记录还没收到自己的首份正文。
    if (usingBackup && exitList(e) && e.token && e.token === device()) {
      const last = fallbackFile.groups?.get(mainGroup)?.last;
      const until = last?.value.valid_until * 1000 - last?.clock.upper;
      const previous = e.publicFallback?.until;
      e.publicFallback = last?.value.state === 'ready' && until > performance.now() && !Array.isArray(e.data?.items) && !restricted(e.data) &&
        !state.meta.withdrawn && !state.meta.publicationRevoked && state.meta.source === 'fallback' && state.viewer.kind === 'public' && Array.isArray(state.data?.items) && !restricted(state.data)
        ? { data: state.data, at: state.meta.at, rev: state.meta.rev, seq: state.meta.seq, viewer: state.viewer, until, rules: last.value.rules } : null;
      if (e.publicFallback && previous !== until) later(() => {
        if (e.publicFallback?.until === until && e.listeners.size && e.token === device() && !backupAllowed()) {
          delete e.publicFallback;
          emit(e);
        }
      }, Math.ceil(until - performance.now()));
    }
    if (livePage && !itemDetail(e) && e.token === device() && (usingBackup && !e.token ||
        fallbackFile?.directoryMissing && state.meta.source === 'fallback' && !e.awaitingPairing)) {
      if (state.meta.withdrawn && !e.withdrawn && e.data) forgetData(e);
      if (!e.token) e.publicFallback = state.data && !state.meta.withdrawn && !state.publicPaused
        ? { data: state.data, at: state.meta.at, rev: state.meta.rev, seq: state.meta.seq,
          addressKind: state.meta.addressKind, rules: fallbackRules(e), audience: fallbackFile.proof?.audience } : null;
    }
    const entryFailed = state.readFailed || e.status >= 400 || state.phase === 'none' || state.meta.sectionUnavailable;
    const mainFailed = recordKey(e) === previousMain && entryFailed;
    if ((state.offline || state.publicPaused || state.meta.withdrawn || state.meta.publicationRevoked || mainFailed) && (previousAt || previousParts())) dropPrevious();
    const expiredPrevious = Number.isFinite(e.previous?.expires) && Date.now() >= e.previous.expires;
    if (e.previous && (entryFailed || expiredPrevious)) {
      const hadPart = !previousAt;
      delete e.previous;
      if (hadPart && !previousParts() && typeof Event === 'function') window.dispatchEvent?.(new Event('live-previous'));
    }
    // 只替换交给画面的副本，订阅仍然在等首份网络数据。
    if (previousViewer && e.previous && !state.data && !state.offline && !state.publicPaused && !entryFailed) {
      const { data, at } = e.previous;
      const sample = savedTime(e.previous) || readingAt({ ...e, ...e.previous, warming: false });
      Object.assign(state, { data, viewer: previousViewer, shownAt: sample || at, readingAt: sample, now: at });
      Object.assign(state.meta, { source: 'previous', at, viewer: previousViewer, rev: 'previous', status: 0 });
    }
    if (homeChats && !e.awaitingPairing && !state.offline && !state.publicPaused && state.meta.source === 'net') state.homeChats = homeChats;
    // 只有本次真正收到正文或确认未变，才通知页面补读；连接状态改变也会触发 emit。
    if (confirmed && e.listeners.size) state.refreshParts = [];
    // 已重连就按原时机补读，不必等名单接手。
    const disconnected = e.token === device() ? state.offline && !waitingForChatList() : connectionOffline;
    if (!connectionOffline && disconnected) offlineSince = Date.now();
    // 首开暂借公开备用后，主读口明确拒绝就按原规则处理，不把撤掉备用算成重连。
    const refused = pageUsingBackup && e.previewRead === e.readId && e.status >= 400;
    if (connectionOffline && !disconnected && !publicPaused && !refused) reconnected();
    const offSince = confirmedHostOff && (confirmedHostOff.offSince || true);
    const cutoff = shownUpTo();
    const changed = connectionOffline !== disconnected || state.offline && pageAt !== cutoff || pageOffSince !== offSince ||
      livePage && pageUsingBackup !== usingBackup;
    connectionOffline = disconnected; pageAt = cutoff; pageOffSince = offSince;
    pageUsingBackup = usingBackup;
    document.documentElement?.classList?.toggle('live-offline', offline());
    window.LiveLight?.offline(offline());
    window.LiveUI?.connection?.(state);
    // 右上角写正文现在是哪一版（本人 12-03 02:25，M1619）：只认本页主数据这一份，旁路读口回得再晚也不改
    const chatList = liveRoute === '/live/chats';
    if ((chatList ? e.path === 'chats' : isMain(e)) && e.listeners.size && e.token === device() &&
        (!viewSection || new URLSearchParams(e.query).get('section') === viewSection)) {
      const list = listPage && listBeforeHeader(currentReading(e), connectionEntries().map(currentReading));
      if (list) state.viewer = list.viewer; // 顶栏跟已显示的本人名单，不改页眉读口的回执或权限。
      const waiting = e.awaitingPairing && !list && !previousAt && !state.data && !state.publicPaused && !state.meta.withdrawn && !state.meta.publicationRevoked;
      const kind = waiting ? null : list || previousAt ? 'owner' : shownVersion(currentReading(e), state);
      // 版本未定也可能已经断线或结束了这次读取，按钮文字与转圈分别按实际状态决定。
      const done = !!list || state.meta.withdrawn || ['ready', 'none', 'gone', 'paused'].includes(state.phase);
      // 对话页可从三份数据选名单，由页面在画出后定版。没名单时仍用这个读口的结果。
      if (chatList) state.listView = { kind, done };
      else window.LiveView?.shown?.(kind, done, !list && state.meta.source === 'fallback');
    }
    for (const listener of e.listeners) {
      if (onlyPhase) { listener.callbacks.phase?.(state); continue; }
      const version = state.data === null ? null : `${state.meta.viewer.kind}:${state.meta.rev}:${state.meta.source}:${state.meta.addressKind || ''}:${state.meta.visitorAt || ''}:${state.data.visibility_revision || ''}`;
      if (listener.version !== version && (state.data !== null || listener.version !== undefined)) {
        listener.version = version;
        listener.callbacks.data?.(state.data, state.meta);
      }
      listener.callbacks.link?.(state);
      listener.callbacks.phase?.(state);
    }
    if (changed) for (const other of currentEntries()) if (other !== e && other.listeners.size) emit(other);
    if (!changed && !usingBackup && currentList(e) && !publicView && e.token &&
        (confirmed || e.withdrawn || e.publicationRevoked || e.viewer.device === 'invalid')) {
      const header = connectionEntries().find(item => isMain(item) && item.listeners.size && item.resource === 'home');
      if (header && (header.awaitingPairing || !header.data && !header.answeredViewer)) emit(header);
    }
    if (restoreY != null && isMain(e) && currentReading(e).data !== null) {
      const y = restoreY; restoreY = null;
      requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(0, y)));
    }
    return state;
  }
  function rememberScreen(e, cells = e.data?.cells, at = e.at) {
    if (e.resource !== 'screen') return;
    const previous = new Map((e.lastCells || []).map(cell => [cell.id, cell]));
    for (const cell of cells || []) {
      const sampled = cell.source_at ?? cell.at ?? at;
      const known = cell.id === 'computer' ? Number.isFinite(cell.cpu_c) || Number.isFinite(cell.uptime)
        : Number.isInteger(cell.n) && !['unknown', 'warming'].includes(cell.q);
      if (known && Date.parse(sampled) >= (Date.parse(previous.get(cell.id)?.source_at) || 0)) previous.set(cell.id, { ...cell, source_at: sampled });
    }
    e.lastCells = [...previous.values()];
  }
  const ownerOnlyText = '这部分只对本人开放';
  function notifyRetry(e, waiting, exhausted = false, nextAt) {
    if (e.itemRetry) e.itemRetry.waiting = waiting;
    for (const { callbacks } of e.listeners) callbacks.retrying?.(waiting, exhausted, nextAt);
  }
  function resetReadStatus(e, inFlight = false) {
    if (!inFlight) {
      Object.assign(e, { readId: 0, pending: null, requestedAt: null });
      freshArrived(e); end(e);
      // 详情已取消，先结束它的补读提示，页面才会接收本次失效或换设备的结果。
      const retry = e.itemRetry;
      e.itemRetry = null;
      retry?.wake?.();
      if (retry?.waiting) notifyRetry(e, false);
    }
    Object.assign(e, { answered: false,
      status: 0, error: '', warming: false, lagging: false, sectionUnavailable: false,
      failSince: 0, freshAt: null, missCount: 0, missStatus: 0, missReason: null,
      retryExhausted: false, manualReading: false, lastCells: null });
    clearFailure(e);
    clearPartialRetry(e);
    clearTimeout(e.sectionTimer); e.sectionTimer = null;
  }
  function forgetData(e) {
    clearPartialRetry(e);
    delete e.sectionRead; delete e.sectionMissing;
    if (e.awaitingPairing) e.awaitingPairing = {};
    sampleClock(e.path, null);
    delete e.publicFallback;
    Object.assign(e, { data: null, at: null, seq: -1, rev: null, etag: null, dataRead: null, lastCells: null,
      fallbackNote: '', publicationRevoked: false, visitorAt: null, visitorGeneration: null, detailRules: null, detailAudience: null,
      descriptionHash: null, confirmedGroup: null });
  }
  function audience(e, viewer) {
    if (!viewer) return;
    // 设备失效只撤本人份。同批请求仍能带回公开正文，不作整页停公开处理。
    if (viewer.device === 'invalid' && e.token) rejectedToken = e.token;
    if (viewer.kind === 'owner' && rejectedToken === e.token) rejectedToken = '';
    if (viewer.device === 'invalid' || e.token && viewer.kind === 'public' && !publicView) clearPrevious();
    window.LiveView?.owner(viewer);
    const ownerConfirmed = viewer.kind === 'owner' && (viewerToken !== e.token || viewerKind !== 'owner');
    viewerToken = e.token; viewerKind = viewer.kind;
    storedViewer(e.identity, viewer);
    if (viewer.kind !== (e.awaitingPairing?.viewer || e.viewer).kind) {
      const first = !e.answeredViewer && e.warming && viewer.kind === 'owner' && e.publicFallback;
      forgetData(e);
      if (first?.until) e.publicFallback = first;
    }
    if (viewer.device === 'invalid' || e.status === 404) delete e.awaitingPairing;
    e.viewer = viewer;
    // 这一份自己回包说的受众；右上角的版本只认它，别的读口代填的、上次存下的都不算（M1619）
    e.answeredViewer = viewer.kind;
    if (ownerConfirmed && liveHome) {
      // 首页主包未答时，独立读口也能证实这是本人版。
      const main = currentEntries().find(other => other !== e && overview(other) && other.listeners.size &&
        other.data === null && other.viewer.kind === 'public' && other.viewer.device !== 'invalid');
      if (main) { main.viewer = viewer; emit(main); }
    }
    if (viewer.device === 'invalid') {
      // 明确失效后，同设备其它资源也不能继续展示本人内容。
      for (const other of entries.values()) {
        if (other === e || other.identity !== e.identity) continue;
        const detail = itemDetail(other);
        const inFlight = !detail && !other.stopped && other.pending && other.receiving === other.readId;
        if (inFlight) other.publicOnly = other.readId;
        if (other.viewer.kind === 'owner' || other.awaitingPairing || other.viewer.device === 'unavailable') {
          other.viewer = viewer; other.answeredViewer = viewer.kind;
          delete other.awaitingPairing;
          // 已撤下的读口没有本人正文可清，保留原回执和原本安排的补读。
          if (!detail && other.withdrawn) { emit(other); continue; }
          forgetData(other); resetReadStatus(other, inFlight);
          if (detail) { other.status = 403; other.error = ownerOnlyText; settle(other); }
          else if (inFlight) begin(other);
          else if (other.listeners.size && !document.hidden && !publicPaused) read(other);
          emit(other);
        }
      }
    }
  }
  function failed(e, status, body, via, offSince) {
    e.status = status; e.warming = false;
    clearPartialRetry(e);
    e.invalidCursor = status === 400 && body?.error === 'live_invalid_cursor' && paged(e);
    if (e.invalidCursor) { forgetData(e); settle(e); }
    e.publicationRevoked = status === 503 && body?.error === 'live_publication_revoked';
    if (fallbackFile?.homeGroups && (e.publicationRevoked || [401, 403, 410].includes(status) ||
        status === 404 && body?.error === 'live_missing')) delete fallbackFile.homeGroups[e.path];
    // 这些失败有源站回话，只影响对应读口，不算电脑持续断线。
    // 408 超时或公开入口的 429 不能证明电脑已应答，也不能撤掉已核准的备用。
    const reachable = !transient4xx(status) && (status >= 400 && status < 500 ||
      /^(live_((source|variant|detail)_unavailable|publication_revoked)|agent_hooks_source_unavailable|agents_startup_unavailable)$/.test(body?.error || ''));
    // 从几点起读不到：这一串失败里第一次的时刻，读到新的就清（M982）；撤回、无权照旧不记
    if (![401, 403, 410].includes(status) && !(status === 404 && body?.error === 'live_missing')) noteReadFailure(e);
    if (livePage && reachable && isMain(e) && !e.publicationRevoked) {
      if (lastReading || fallbackFile?.last) resetFallback();
    }
    if (status === 401 || status === 403 || status === 410 || status === 404 && body?.error === 'live_missing') {
      e.withdrawn = true;
      forgetData(e);
      e.source = fixture === null ? 'net' : 'fixture';
    }
    if (e.withdrawn && liveHome && homeCard(e)) for (const row of connectionEntries())
      if (row.resource === 'home' && row.listeners.size && (backupAllowed() || row.publicFallback?.section)) emit(row);
    if (status === 401 || status === 403) {
      audience(e, { kind: 'public', device: 'invalid' });
    }
    e.error = [401, 403].includes(status) ? ownerOnlyText : e.publicationRevoked ? '这块正在更新访客版，稍后自动补上。'
      : edgeLimited(status) ? limitText : [404, 408, 410, 503].includes(status) ? '正在重试' : body?.text || '';
    const shutdownBasis = body?.host_off_basis;
    const mark = status >= 500 && ['windows_poweroff', 'external_dual_probe'].includes(shutdownBasis) &&
      typeof body.host_off_at === 'string' ? stampOf(body.host_off_at) : null;
    const link = transient4xx(status) || offlinePage && hostOffline(body?.link) ? null : body?.link;
    // 明确关机连翻页读口也可证实，普通翻页失败仍只管自己这一块。
    const off = offlinePage ? !!mark : via === 'host-off' || hostOffline(link);
    if (!reachable && cloudPage(e) && (off || isMain(e) || pairedChats(e) && e.path === 'chats' || backupAllowed() && directoryExtra(e) && !fallbackBlock(e.path)) && !e.withdrawn) readLast(e);
    else if (!reachable && !off && !e.withdrawn && !edgeLimited(status) && status !== 500 && status !== 503 && isMain(e) &&
      (connectAuth || directOrigin(e) && !cloudPage(e)) &&
      (!connectAuth || e.path === ACCESS || directOrigin(e))) probeHostOff(e);
    if ((paged(e) || sessionDetail(e)) && !off) { markOld(e); return; }
    const reason = via || (edgeLimited(status) ? 'rate-limit' : body?.error === 'owner_read_failed' ? 'owner-read' :
      body?.error === 'preview_upstream_not_listening' || [500, 503].includes(status) && !body?.error?.startsWith('snapshot_') ? 'service' : 'unreachable');
    // 后台还通，但个别来源或查询变体失败，沿用原重读并保留已有数据。
    const pending = status === 503 && /^live_(source|variant|detail)_unavailable$/.test(body?.error || '');
    e.sectionUnavailable = pending;
    if (pending && body.viewer?.device === 'invalid') audience(e, { kind: 'public', device: 'invalid' });
    else if (pending && !off) {
      if (body.viewer?.kind === 'public' && e.viewer.kind === 'owner') audience(e, body.viewer);
      readSection(e);
    }
    const remaining = sectionWaiting(e) && sectionDeadline(e) - Date.now();
    if (remaining > 0 && !e.sectionTimer) e.sectionTimer = later(() => {
      e.sectionTimer = null;
      if (sectionWaiting(e) && e.listeners.size) emit(e);
    }, remaining);
    if (reachable) e.lagging = pending && isMain(e);
    if (pending) settle(e);
    // 副屏首次跨域请求被拦时浏览器看不到 429，连补读也失败就立即查当天读数。
    const unavailable = connectAuth && transient4xx(status) || screenGroup && visitorHost && fixture === null &&
      e.path === 'screen' && (transient4xx(status) || status === 0 && !e.data);
    if (!link && !reachable && !off && !confirmedHostOff && !heartbeatStopped(e.validatedLink) && !unavailable) {
      e.missReason = reason; e.missStatus = status;
      e.missCount = (e.missCount || 0) + 1;
      if (globalThis.navigator?.onLine !== false) {
        markOld(e);
        if (isMain(e)) e.lagging = true;
        awaitFresh(e); return;
      }
      freshArrived(e); // 浏览器断网时立刻挂；10 秒的等待从重新联网后那一读算起
    } else { freshArrived(e); e.missCount = 0; }
    markOld(e);
    observedConnection(e, off ? { ...link, state: 'offline', basis: livePage ? shutdownBasis : link?.basis || 'response', reason: 'host-off', offSince: mark || offSince || link?.offSince }
      : link || (reachable
      ? { state: 'online', basis: 'response', since: e.link?.since || clock() }
      : heartbeatStopped(e.validatedLink) ? e.validatedLink
      : { state: 'offline', basis: status ? 'response' : 'browser', reason }));
  }
  // 主数据的请求还在路上、到了 QUIET_MISS_MS 那几刻还没回：照原来掐断时那样记一次读不到，不重发、不算这次读失败
  function quietMiss(e) {
    if (publicPaused || e.stopped || e.token !== device() || !isMain(e)) return;
    if (confirmedHostOff || heartbeatStopped(e.validatedLink) || globalThis.navigator?.onLine === false) return;
    noteReadFailure(e);
    e.missReason = 'unreachable'; e.missStatus = 0;
    e.missCount = (e.missCount || 0) + 1;
    markOld(e);
    e.lagging = true;
    awaitFresh(e);
    emit(e);
  }
  function clearFailure(e) {
    clearTimeout(e.failure?.retry);
    e.failure = null;
  }
  function stopPolling() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  const ACTIVITY_POLL_SECONDS = 30, DEFAULT_POLL_SECONDS = 60, SLOW_POLL_SECONDS = 300, TICK_SECONDS = 5, HARDWARE = 'computer/hardware';
  const GROUP_POLL_SECONDS = {
    items: ACTIVITY_POLL_SECONDS,
    chats: ACTIVITY_POLL_SECONDS,
    agents: DEFAULT_POLL_SECONDS,
    automation: DEFAULT_POLL_SECONDS,
    backups: DEFAULT_POLL_SECONDS,
    projects: DEFAULT_POLL_SECONDS,
    security: DEFAULT_POLL_SECONDS,
    blackbox: DEFAULT_POLL_SECONDS,
  };
  const pollSeconds = e => e.path === 'screen' || e.path === 'chats' || /^chats\/[^/?]+$/.test(e.path)
    ? ACTIVITY_POLL_SECONDS : DEFAULT_POLL_SECONDS;
  // 外层指定网页读数间隔。访客分组按各组真实后端节奏兼顾撤回响应（30s/60s）轮询；慢速或定时采集放宽到 300 秒上限，避免每分钟空刷。
  function pollEvery(e) {
    if (e.path === ACCESS) return TICK_SECONDS;
    if (visitorHardware(e)) return ACTIVITY_POLL_SECONDS;
    if (e.path === HARDWARE) return TICK_SECONDS;
    if (!screenGroup && !smoothKey && (mainGroup.ready || boardRoute(e)) && e.etag?.startsWith(groupTag)) {
      const groupName = readingGroup(e)?.name;
      return GROUP_POLL_SECONDS[groupName] ?? DEFAULT_POLL_SECONDS;
    }
    const mode = e.refresh_mode ?? e.data?.refresh_mode;
    const outerSeconds = e.refresh_seconds > 0 ? e.refresh_seconds : 0;
    const dataSeconds = e.data?.refresh_seconds > 0 ? e.data.refresh_seconds : 0;
    const slow = mode === 'scheduled' || outerSeconds >= 600 || dataSeconds >= 600;
    if (outerSeconds > 0) return slow ? Math.min(outerSeconds, SLOW_POLL_SECONDS) : outerSeconds;
    const cap = slow ? SLOW_POLL_SECONDS : pollSeconds(e);
    // 访客整代里的实时样本随整代发布，不为同一份存储容量每 5 秒重读一次。
    if (!(dataSeconds > 0) || e.visitorAt && dataSeconds < ACTIVITY_POLL_SECONDS) return cap;
    return Math.min(dataSeconds, cap);
  }
  function pollDue(e, resume) {
    if (itemDetail(e) && e.status === 403 && e.viewer.device === 'invalid') return false;
    if (e.requestedAt == null || e.requestVersion !== publicationVersion) return true;
    const retryAt = e.failure?.retryAt ?? e.reading?.retryAt ?? e.partialRetry?.retryAt;
    if (retryAt != null) return Date.now() >= retryAt;
    if (e.path === ACCESS && e.listeners.size && !resume) return true;
    return Date.now() - e.requestedAt >= pollEvery(e) * 1000 - (resume ? 0 : 1000);
  }
  const healthy = e => !e.failure && e.validatedLink?.state !== 'offline';
  // 跨域预检被拦时只有网络错误。连续失败且已经看到了公开备用，才放慢这条原路。
  const opaqueOutage = e => visitorHost && livePage && e.status === 0 && e.failure?.tries >= 2 &&
    backupAllowed() && !!fallbackFile.resources[e.path];
  // 分屏和嵌入页都可能一直可见，仅按这张页面的交互时间休眠。
  let lastActivity = Date.now();
  const idlePage = () => Date.now() - lastActivity >= 15 * 60_000;
  const canPoll = () => !document.hidden && !idlePage();
  function wakePolling() {
    const resume = idlePage();
    lastActivity = Date.now();
    if (resume) startPolling();
    return resume;
  }
  const interact = () => { if (wakePolling() && !publicPaused) refresh('resume'); };
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart'])
    document.addEventListener(event, interact, { capture: true, passive: true });
  function startPolling() {
    if (!timer && !publicPaused && !idlePage() && currentEntries().some(e => e.listeners.size)) {
      // 每 5 秒看一眼哪些到期；读不到、连不上的另有补读，整分钟再看一次。页面藏起来时不取。
      let ticks = 0;
      timer = setInterval(() => {
        if (idlePage()) return stopPolling();
        ticks++;
        if (!document.hidden) {
          // 限流只放慢边缘请求。公开备用的撤回、换批仍及时向上海核对。
          if (cloudPage()) {
            const limited = connectionEntries().find(e => e.listeners.size && isMain(e) && (limitedRead(e) || opaqueOutage(e)));
            if (limited && !limited.withdrawn && !limited.publicationRevoked) readLast(limited);
          }
          if (backupAllowed()) {
            if (livePage && !pageUsingBackup) {
              const main = connectionEntries().find(e => isMain(e) && e.listeners.size);
              if (main) emit(main);
            }
          }
          refresh(ticks % (DEFAULT_POLL_SECONDS / TICK_SECONDS) ? 'due' : true);
        }
      }, TICK_SECONDS * 1000);
    }
  }
  function pausePublication(e) {
    if (publicPaused) return present(e);
    publicPaused = true;
    window.showRestart?.clear();
    pausedEntry = e;
    publicationVersion++;
    viewerKind = 'public';
    stopPolling();
    resetFallback();
    confirmedHostOff = null;
    const all = currentEntries();
    for (const item of all) {
      forgetData(item);
      clearFailure(item);
      end(item);
      Object.assign(item, { status: 503, warming: false, error: '', answered: true, now: null, receivedAt: null, failSince: 0, source: 'net',
        link: { state: 'unknown', basis: 'browser' }, validatedLink: null });
    }
    window.LiveUI?.publicPause?.(true, publicPauseText);
    for (const item of all) if (item.listeners.size) emit(item);
    return present(e);
  }
  function fallbackPathsFor(e) {
    const paths = new Set([e.path]);
    if (e.variantBase) paths.add(e.variantBase);
    if (e.path === 'automation' || e.path === boardSummary) {
      paths.add('automation');
      paths.add(boardSummary);
    }
    const prefix = e.resource + '?';
    for (const path of Object.keys(fallbackFile?.resources || {})) {
      if (paths.has(path) || !path.startsWith(prefix)) continue;
      const query = path.slice(prefix.length);
      if (paged({ resource: e.resource, query }) && firstPage({ identity: e.identity, resource: e.resource, query }) === e) paths.add(path);
    }
    return paths;
  }
  function purgeFallbackRoute(e, paths = fallbackPathsFor(e)) {
    const file = fallbackFile;
    if (!file) return;
    file.removed ||= new Set();
    for (const path of paths) {
      file.removed.add(path);
      if (file.resources) delete file.resources[path];
      file.selected?.delete(path);
      file.records?.delete(path);
      if (file.homeGroups) delete file.homeGroups[path];
      if (file.groups) {
        for (const group of file.groups.values()) {
          if (group?.routes && Object.hasOwn(group.routes, path)) delete group.routes[path];
          if (group?.value?.routes && Object.hasOwn(group.value.routes, path)) delete group.value.routes[path];
          if (group?.value?.board && Object.hasOwn(group.value.board, path)) delete group.value.board[path];
        }
      }
    }
  }
  // 一样资源回“公开判定更新中”（live_publication_revoked）：只空这一块、写明为什么，
  // 别的块照常显示、照常读，不清整页（M970；主控按工程卡“访客口径”定：只放宽不收紧，藏太多才是毛病）。
  function revokePublication(e, body) {
    const sharedChat = chatResource(e) && !liveHome;
    const paths = fallbackPathsFor(e);
    const otherFallback = Object.keys(fallbackFile?.resources || {}).some(path => !paths.has(path)) ||
      Object.keys(fallbackFile?.homeGroups || {}).some(path => !paths.has(path));
    const separate = !sharedChat && (liveHome && homeCard(e) && (lastReading || fallbackFile?.selected || fallbackFile?.homeGroups) ||
      !liveHome && otherFallback);
    if (separate) {
      purgeFallbackRoute(e, paths);
      if (directGroup === 'items' && e.path === 'items') {
        for (const row of currentEntries()) if (itemDetail(row) && row.viewer.kind === 'public') {
          forgetData(row);
          if (row.listeners.size) emit(row);
        }
      }
    } else if (!fallbackFile?.directoryMissing || isMain(e)) resetFallback();
    forgetData(e);
    clearFailure(e);
    e.withdrawn = true;
    e.source = 'net';
    failed(e, 503, body);
    settle(e);
  }
  function retryFailure(e, notListening = false, immediate = false) {
    if (publicPaused || paged(e) || sessionDetail(e)) return;
    const f = e.failure ||= { tries: 0 };
    clearTimeout(f.retry);
    // 短时断流已在同一次读取里补过一次。仍失败再退避，隐藏时停。
    const delays = notListening ? [2000, 2000, 2000, 2000, 6000] : [2000, 4000];
    const delay = limitedRead(e) ? limitDelay(e) : visitorHardware(e) || opaqueOutage(e) ? 30000
      : immediate ? 0 : f.tries < delays.length ? delays[f.tries] : RETRY_MS;
    f.tries++;
    f.retryAt = Date.now() + delay;
    f.retry = later(() => { if (canPoll() && e.token === device() && e.failure === f) read(e); }, delay);
    if (backupPages && offline()) emit(e);
  }
  // 只在原站实况页断连后读上海。直连电脑的详情、授权页和副屏仍按原约定处理。
  const cloudPage = e => livePage && visitorHost && fixture === null &&
    (liveRoute !== '/live/records' || timePair || !!e && isRecordVariant(e) &&
      e.resource === ['projects', pageQuery.get('project') || pageQuery.get('id'), 'records'].join('/')) &&
    !(e && !directGroup && (e.resource.startsWith('projects/') || new URLSearchParams(e.query).has('date')) && onlineOnly(e)) &&
    !(pageQuery.has('project') && ['home', 'items', 'tasks', 'ledger'].includes(mainResource || e?.resource)) &&
    (directGroup || (e ? isRecordVariant(e) || liveRoute === '/live/project' && isProjectDirect(e) : ['/live/environment', '/live/startup', '/live/project'].includes(liveRoute)) ||
      !/^(?:(?:items|tasks|chats|reports|ledger)\/|automation\/(?!runs$|types\/)|projects\/(?!(?:changes|artifacts)$)|agents\/startup$|computer\/(?:hardware|usage|responsiveness|displays\/recovery)$|backups\/recovery-kit\/verification$)/.test(liveRoute === '/live/project' && e ? e.resource : mainResource || e?.resource));
  const cloudReadFailed = error => error.status >= 500 || [408, 429].includes(error.status) ||
    ['TypeError', 'TimeoutError', 'AbortError'].includes(error.name);
  // 主机仍应答，按这一项的路径独立核末份。不给全页置断线，也不把公开数写进本人的条件请求。
  async function readSection(e) {
    const group = readingGroup(e), grouped = boardRoute(e) || directGroup &&
      (group.keys.has(e.path) && (!extraKeys.has(e.path) || group.available?.has(e.path)) || tableGroup === 'automation' && e.path === boardSummary);
    if (e.sectionRead || !cloudPage(e) || itemDetail(e) || detailReadPath.test(e.path) ||
        [ACCESS, HARDWARE].includes(e.path) || directGroup && !grouped && !directoryExtra(e)) return;
    const allowed = () => e.sectionUnavailable && !e.stopped && e.listeners.size && !publicPaused &&
      !e.withdrawn && !e.publicationRevoked && !e.awaitingPairing && e.token === device() &&
      e.viewer.device !== 'invalid' && !(e.token && e.token === rejectedToken) && !keepPairedList(e) &&
      !(e.data && e.viewer.kind === 'owner') && !backupAllowed();
    if (!allowed()) return;
    const signal = AbortSignal.timeout(15000), check = e.sectionRead = {}, issued = e.readId;
    const current = () => e.sectionRead === check && allowed();
    function discard() {
      if (!current()) return;
      forgetData(e); e.sectionMissing = true; emit(e);
    }
    function inspect(id, rules, audience, file) {
      const held = e.publicFallback;
      if (current() && held?.section && (held.rules !== rules || held.section !== id ||
          held.file !== file || audience && held.audience !== audience)) {
        forgetData(e); e.sectionRead = check; e.sectionMissing = true; emit(e);
      }
    }
    try {
      const file = grouped ? await groupObject(signal, 'last', null, group, inspect)
        : await lastPublic(signal, (row, rules, audience) =>
          inspect(row.id, rules, audience, row.routes?.[e.path]), null, e);
      if (!current()) return;
      const path = tableGroup === 'automation' && e.path === boardSummary ? 'automation' : e.path;
      const packet = (file.routes || file.resources)[path], data = packet?.data;
      if (!packet || packet.viewer.device != null && packet.viewer.device !== 'none' || missedReading(data) || restricted(data) || data.hidden ||
          data.audience && data.audience !== 'public' || chatResource(e) && (restricted(data.board) ||
          visibility && visibilityRevision(packet) !== visibility || !acceptVisibility(packet, issued, e))) return discard();
      const section = grouped ? file.value.generation : file.last;
      e.sectionMissing = false;
      e.publicFallback = { section, rules: (file.proof || file.value).rules, file: file.selected?.get(path)?.file,
        audience: file.proof?.audience, data: data.next == null ? data : { ...data, next: null },
        viewer: packet.viewer, seq: packet.seq, at: stampOf(packet.at),
        rev: `fallback-release-${section}:${packet.seq}` };
      for (const page of currentEntries()) if (firstPage(page) === e) {
        forgetData(page); resetReadStatus(page); if (page.listeners.size) emit(page);
      }
      emit(e);
    } catch { discard(); }
    finally { if (e.sectionRead === check) delete e.sectionRead; }
  }
  const directoryPage = e => !paged(e) || isRecordVariant(e) || excerptDay(e);
  const directoryExtra = e => (!readingGroup(e).keys.has(e.path) || extraKeys.has(e.path)) &&
    ![ACCESS, HARDWARE, 'home'].includes(e.resource) && !onlineOnly(e) && !sessionDetail(e) &&
    !detailReadPath.test(e.path) && !e.withdrawn && !e.publicationRevoked && directoryPage(e);
  async function lastPublic(signal, restrict, apply, only) {
    const active = only ? [only] : connectionEntries().filter(e => (e.listeners.size || e.pending) && directoryPage(e) &&
      (directGroup || !onlineOnly(e) && cloudPage(e)) && !e.withdrawn && !e.publicationRevoked && !itemDetail(e));
    const primaryGroup = directGroup ? mainGroup : boardGroup;
    if (primaryGroup && !only) {
      const requested = [primaryGroup], groups = new Map(), resources = Object.create(null);
      if (smoothWeekKey && active.some(e => e.path === smoothWeekKey)) requested.push(smoothWeekGroup);
      let groupHostOff = null;
      const ids = await Promise.all(requested.map(async group => {
        const result = await groupObject(signal, 'last', null, group).catch(error => {
          if (error?.hostOff && error.offSince) groupHostOff ||= error.offSince;
          if (group === primaryGroup && !boardGroup && !active.some(directoryExtra)) throw error;
          if (cloudReadFailed(error)) return fallbackFile?.groups?.get(group);
        });
        if (!result) return '';
        const { routes, version, value } = result;
        groups.set(group, result);
        for (const path of group.keys) if (Object.hasOwn(routes, path)) resources[path] = routes[path];
        if (group === boardGroup && value?.routes?.automation) resources.automation = value.routes.automation;
        return version.etag;
      }));
      if (boardGroup && !groups.size) {
        const dir = await lastDirectory(signal, restrict, apply, active, only).catch(error => {
          if (groupHostOff) throw Object.assign(error, { hostOff: true, offSince: groupHostOff });
          throw error;
        });
        return dir && groupHostOff && !dir.proof?.hostOff ? { ...dir, hostOff: true, offSince: groupHostOff }
          : dir || (groupHostOff ? { last: 'missing', resources: {}, hostOff: true, offSince: groupHostOff } : dir);
      }
      if (timePair && liveRoute === '/live/project' && resources[timeProject]) resources[timeProject].data.visitorDays = resources[week].data;
      if (tableGroup === 'automation' && resources.automation) resources[boardSummary] = resources.automation;
      const file = { last: ids.join(':') || 'missing', resources, groups, ...(groupHostOff && { hostOff: true, offSince: groupHostOff }) };
      const missing = active.filter(e => directoryExtra(e) && !resources[e.path]);
      if (!missing.length) return file;
      if (!fallbackFile && groups.size && !apply(file, true)) return file;
      const extra = await lastDirectory(signal, restrict, apply, missing).catch(error => {
        // 暂时连不上目录时只沿用仍在原许可里的明细，不覆盖本轮从分组取到的读数。
        const old = fallbackFile;
        if (!cloudReadFailed(error) || !old?.selected) return;
        const selected = new Map([...old.selected].filter(([path]) => missing.some(e => e.path === path)));
        if (selected.size) return { selected, proof: old.proof, last: selected.values().next().value.id,
          resources: Object.fromEntries([...selected.keys()].map(path => [path, old.resources[path]])) };
      });
      if (!extra || [...groups.values()].some(g => g.value.rules !== extra.proof.rules)) return file;
      return { ...extra, groups, resources: { ...resources, ...extra.resources }, last: file.last + ':' + extra.last };
    }
    return lastDirectory(signal, restrict, apply, active, only);
  }
  async function lastDirectory(signal, restrict, apply, active, only) {
    const first = await directJson(directDir, signal, 'initial-directory'), index = first.value, row = index?.generations?.[0];
    if (!row?.id || index.offline_generation !== row.id || index.v !== 1 || index.policy !== visitorPolicy) throw Error('public-rules');
    restrict(row, index.rules);
    const paths = new Set(active.map(e => e.path)), resources = Object.create(null);
    if (!liveHome && !fallbackFile && !only && ![...paths].some(path => Object.hasOwn(row.routes || {}, path))) return null;
    const before = directOnline((await directJson(directMeta, signal, 'metadata')).value, true);
    restrict(row, before.rules, before.audience);
    // 环境和自启动断连时只展开手上的行。仅为已订阅的首段并行核准同一代的续页。
    const records = new Set(active.filter(e => isRecordVariant(e) && !paged(e) && validAudience(row.routes?.[e.path])).map(e => e.path));
    if (records.size) for (const path of Object.keys(row.routes)) {
      const head = path.replace(/\?cursor=\d{1,9}&section=/, '?section=');
      if (head !== path && records.has(head)) paths.add(path);
    }
    const reserve = new Set();
    if (liveHome && !only) {
      paths.add('computer'); paths.add('computer/traffic');
      if (!validAudience(row.routes?.home)) paths.add('phone');
      else reserve.add('phone');
      for (const item of currentEntries().filter(homeCard)) {
        if (item.withdrawn || item.publicationRevoked) paths.delete(item.path);
        else if (!validAudience(row.routes?.home)) paths.add(item.path);
        else if (!paths.has(item.path) && item.stopped) reserve.add(item.path);
      }
    }
    const selected = new Map();
    for (const path of [...paths, ...reserve]) {
      if (!Object.hasOwn(row.routes || {}, path) || liveHome && !validAudience(row.routes[path])) continue;
      selected.set(path, directListed(index, before, path, first.clock, true));
    }
    let ready;
    async function load([path, { id, file }]) {
      try {
        const cached = fallbackFile?.selected?.get(path)?.id === id && fallbackFile.selected.get(path).file === file && fallbackFile.resources[path];
        const url = new URL('generations/' + id + '/' + file + '.json.gz', directDir);
        const body = cached || (await directJson(url.href, signal, 'visitor-body')).value;
        if (!publicReading(body) || body.link?.state !== 'online') throw Error('visitor-body');
        resources[path] = body;
        if (path === 'home' || path === 'phone' || homeCard({ path }) || records.has(path)) ready();
      } catch (error) { if (!liveHome && !directGroup && !boardGroup && !/\/records\?/.test(path)) throw error; }
    }
    async function confirm() {
      // 只核对发出末检之前已到的正文。单路撤回不能在后半批复现。
      const approved = new Map(), parts = Object.create(null), arrived = Object.keys(resources);
      const { last, time, after } = await confirmDirect(first, before, signal, true);
      const currentRow = last.value?.generations?.[0];
      if (last.value?.offline_generation !== row.id || currentRow?.id !== row.id) throw Error('directory-changed');
      for (const [path, item] of selected) {
        if ((liveHome || directGroup || boardGroup || /\/records\?/.test(path)) && currentRow.routes?.[path] !== item.file) { selected.delete(path); continue; }
        if (!arrived.includes(path)) continue;
        const current = directListed(last.value, after, path, time, true);
        if (current.at !== item.at || current.file !== item.file || current.published < item.published) throw Error('directory-changed');
        approved.set(path, item);
        parts[path] = resources[path];
      }
      return { last: row.id, resources: parts, selected: approved, proof: after,
        noHome: liveHome && index.rules === after.rules && last.value.rules === after.rules &&
          currentRow.routes && !Object.hasOwn(currentRow.routes, 'home') && !Object.hasOwn(currentRow.routes, 'home?view=header'),
        listedItems: Object.hasOwn(row.routes || {}, 'items') };
    }
    // 一次最多补取一组退订过的独立卡。与在途慢卡共用原时限，已核准的先交。
    let batch = [...selected].filter(([path]) => paths.has(path)), outstanding;
    for (;;) {
      let done = false, timer;
      const firstBody = new Promise(resolve => ready = resolve);
      const jobs = batch.map(load);
      const homeJob = jobs[batch.findIndex(([path]) => path === 'home')];
      if (outstanding) jobs.push(outstanding);
      const all = Promise.all(jobs).then(() => done = true);
      // 首页两路都没列出时，不能让一张慢卡挡住其它组的核验。
      const missingHome = unfilteredHome && batch.length && !selected.has('home') && !selected.has('home?view=header');
      if (!only && (liveHome && (jobs.length > 1 || missingHome) || records.size && jobs.length > 1)) {
        if (missingHome) ready();
        await Promise.race([all, Promise.all([firstBody, new Promise(resolve => timer = setTimeout(resolve, directHedge))])]);
        clearTimeout(timer);
      } else await all;
      outstanding = done ? null : all;
      const file = await confirm();
      batch = [];
      // 首页本身仅仅慢时，已核的卡先显示，等首页结果明确再决定是否补读。
      const waitHome = reserve.size && selected.has('home') && !file.resources.home && !done;
      if (waitHome) {
        if (!apply(file, true)) return file;
        await homeJob;
        if (publicPaused || signal.aborted || !lastReading) return file;
        if (resources.home && !done && !apply(await confirm(), true)) return file;
      }
      if (reserve.size && (!selected.has('home') || !resources.home)) {
        batch = [...selected].filter(([path]) => reserve.has(path) && (path === 'phone'
          ? !currentEntries().some(item => item.path === 'phone' && (item.withdrawn || item.publicationRevoked))
          : currentEntries().some(item => item.path === path && !item.withdrawn && !item.publicationRevoked)));
        reserve.clear();
      }
      if (!outstanding && !batch.length || !waitHome && !apply(file, true)) return file;
    }
  }
  let lastReading;
  // 对话页先订页头，但云端备用组里只有名单和统计。首页的一栏没到，已读到的本人名单仍照原规则判断断连。
  function keepLiveReadings(keepMain = false) {
    if (!keepMain && (liveRoute !== '/live/chats' || publicView || publicPaused || !fallbackFile.resources.chats ||
        fallbackFile.groups?.get(mainGroup)?.last.value.state === 'host_off' ||
        globalThis.navigator?.onLine === false || latestConnection()?.state === 'offline')) return false;
    const active = connectionEntries().map(currentReading);
    if (!keepMain) {
      const list = active.find(item => item.path === 'chats' && item.listeners.size);
      if (!list || list.answeredViewer === 'public' || list.viewer.device === 'invalid' || list.withdrawn || list.publicationRevoked) return false;
      const ownerRead = item => item?.answeredViewer === 'owner' && item.viewer.kind === 'owner' && item.viewer.device !== 'invalid' &&
        !item.withdrawn && !item.publicationRevoked && item.validatedLink?.state === 'online' && !missedReading(item.data);
      const fields = window.LiveUI?.chatFields, board = list.data?.board;
      const hasList = ownerRead(list) && (board?.columns
        ? fields?.hasChatList(board) || Object.values(board.columns).some(col => col?.items?.length)
        : Array.isArray(list.data.active));
      if (!hasList) {
        // 专口还没答时，只认页面已经画出的那份本人全文，页眉计数和旧回包都不算。
        const full = active.find(item => item.path === 'home' && item.listeners.size), chats = full?.data?.chats;
        if (!ownerRead(full) || full.source !== 'net' || full.warming || !chats || chats !== fields?.shownHome ||
            missedReading(chats) || missedReading(chats.board) || !fields.hasChatList(chats.board)) return false;
        // 部分采集时，空列的总数可能还没确认。两栏都没行时只保留明确的两个零。
        const { working, waiting } = chats.board.columns;
        if (!working.items.length && !waiting.items.length && (working.total !== 0 || waiting.total !== 0)) return false;
      }
    }
    return active.every(item => !item.data || item.viewer.kind === 'owner' || fallbackFile.resources[item.path]);
  }
  function listedDetail(e, file) {
    const d = e.data, list = file?.resources?.items?.data;
    if (!d?.id || !d.changed || d.closed || d.withdrawn || e.path !== 'items/' + encodeURIComponent(d.id) ||
        e.viewer.kind !== 'public' || e.viewer.device === 'invalid' || e.withdrawn || e.publicationRevoked ||
        !Array.isArray(list?.items) || list.withdrawn || window.LiveUI?.visitorWholeHidden?.(list)) return;
    return list.items.find(row => row.id === d.id && row.changed === d.changed && row.detail === true &&
      !row.withdrawn && row.visibility === d.visibility && row.visibility !== 'pending' &&
      !window.LiveUI?.privateField?.(row) && !window.LiveUI?.visitorWholeHidden?.(row));
  }
  // 页眉、展开的单件和另查目录的读数各自核准。读到主清单后仍按连续三次失败判断断连。
  function keepListReads(file) {
    if (liveRoute !== '/live/items' && liveRoute !== '/live/projects' && liveRoute !== '/live/chats' ||
        file?.groups?.get(mainGroup)?.last.value.state !== 'ready' ||
        globalThis.navigator?.onLine === false || latestConnection()?.state === 'offline') return false;
    const active = connectionEntries().filter(row => row.listeners.size).map(currentReading);
    const list = active.find(row => !row.withdrawn && !row.publicationRevoked && row.validatedLink?.state === 'online' &&
      !missedReading(row.data) && !row.data.withdrawn && (row.path === 'chats'
        ? row.viewer.kind === 'public' && !row.data.board?.withdrawn &&
          (window.LiveUI?.chatFields?.hasChatList(row.data.board) || Array.isArray(row.data.active))
        : (row.path === 'items' || row.path === activeProjects || row.path === 'projects?state=frozen') && Array.isArray(row.data.items)));
    if (!list) return false;
    return active.every(row => {
      if (!row.data) return true;
      if (row.viewer.kind !== list.viewer.kind || row.viewer.device === 'invalid') return false;
      if (row.viewer.kind === 'public' && groupKeys.has(row.path)) {
        const approved = file.resources[row.path]?.data, group = file.groups.get(mainGroup);
        if (!approved || approved.withdrawn || approved.board?.withdrawn || window.LiveUI?.visitorWholeHidden?.(approved) ||
            row.detailRules && row.detailRules !== group.last.value.rules ||
            row.etag?.startsWith(groupTag) && row.etag !== group.version.etag) return false;
      }
      if (list.viewer.kind === 'owner' || !itemDetail(row)) return true;
      const grant = listedDetail(row, file);
      return grant && (!grant.detail_text_sha256 || grant.detail_text_sha256 === row.descriptionHash);
    });
  }
  // 配对账本的首段、续页和单件共用身份。临时失败只重读，不能让公开备用接管已核过的本人清单。
  const pairedLedger = e => ['/live/ledger', '/live/issue'].includes(liveRoute) && !publicView && e.token && e.token !== rejectedToken;
  const pairedChats = e => liveRoute === '/live/chats' && !publicView &&
    (e.token ? e.token !== rejectedToken : viewerKind === 'owner' && viewerToken === e.token);
  // 总目录缺失只认当前设备、同一身份的独立在线读数。各卡各算期限，不拿待办给别的卡续期。
  const homeCard = row => ['items', 'ledger', 'computer', 'tasks?scope=scheduled'].includes(row.path);
  function homeLiveFor(row) {
    // 来源暂缺或本次正在准备，只沿用原答复和原采时。其它失败、未核准和撤回仍收起。
    const pending = row.status === 503 && row.sectionUnavailable || row.status === 202 && row.warming && row.failSince;
    if (!homeCard(row) && !['home?view=header', 'computer/hardware'].includes(row.path)) return 0;
    if (!row.freshAt || row.source !== 'net' || row.visitorAt !== false || row.publicFallback || row.awaitingPairing ||
        row.token !== viewerToken || row.answeredViewer !== viewerKind || row.viewer.kind !== viewerKind ||
        row.viewer.device === 'invalid' || row.validatedLink?.state !== 'online' || row.withdrawn || row.publicationRevoked ||
        !pending && (row.warming || row.failSince || ![200, 304].includes(row.status)) ||
        missedReading(row.data) || restricted(row.data) || row.data.stale || ['stale', 'old', 'unknown'].includes(row.data.q) ||
        ['stale', 'old'].includes(row.data.state) || row.path === 'items' && !Array.isArray(row.data.items)) return 0;
    const stamp = sourceTime(row.data);
    const age = Date.parse(clock()) - Date.parse(stamp === undefined ? row.at : stamp);
    const limit = Math.min(row.resource === 'computer/hardware' ? 15 : 600, row.data.stale_after ?? Infinity, row.stale_after ?? Infinity) * 1000;
    return age >= 0 ? limit - age : 0;
  }
  function keepHomeReads(e, file) {
    if (!file.directoryMissing || e?.path !== 'home' || e.withdrawn || e.publicationRevoked || e.awaitingPairing ||
        latestConnection()?.state === 'offline' || publicPaused || globalThis.navigator?.onLine === false || e.token !== viewerToken ||
        e.viewer.kind !== viewerKind || e.viewer.device === 'invalid' || e.token && e.token === rejectedToken) return false;
    const active = connectionEntries().filter(row => row.listeners.size).map(row => [row, homeLiveFor(row)]);
    clearTimeout(file.expiry);
    if (!active.some(([row, ms]) => homeCard(row) && ms > 0)) return false;
    // 总目录没有核准上次的整包，只撤整包。仍在订阅的独立卡按自己的答复继续显示。
    if (e.data || e.publicFallback) forgetData(e);
    file.expiry = later(() => {
      if (fallbackFile !== file || e.stopped || e.token !== device()) return;
      file.wait = keepHomeReads(e, file);
      for (const item of connectionEntries()) if (item.listeners.size) emit(item);
    }, Math.min(...active.map(([, ms]) => ms).filter(ms => ms > 0)));
    return true;
  }
  // 配对本身不是读数。首开仍无正文时才用公开稿，云端核对期间本人名单可能已经回来。
  function keepPairedList(e) {
    if (pairedLedger(e)) return e.path !== 'ledger' || currentReading(e).data != null;
    if (!pairedChats(e)) return false;
    if (!e.token || !isMain(e) && e.path !== 'chats') return true;
    // 主读口仍未复联时，先到但尚未显示的本人名单不能挡住当前公开稿的撤回核对。
    if (backupAllowed()) return false;
    return connectionEntries().filter(row => row.listeners.size).map(currentReading).some(row => {
      if (row.path === 'chats') return row.withdrawn || row.publicationRevoked ||
        row.viewer.kind === 'owner' && chatListAvailable(row.data);
      const chats = row.data?.chats;
      return row.resource === 'home' && row.viewer.kind === 'owner' && chats &&
        (chats === window.LiveUI?.chatFields?.shownHome || chatListAvailable(chats) && window.LiveUI?.chatFields?.hasChatList(chats.board));
    });
  }
  // 独立卡只认本组前后两次许可，不借共享页、不替首页或另一组作证。各自交付，不等慢组。
  function homeGroupReadings(signal, cards, issued, token, file, pending) {
    const groups = { items: itemKeys, chats: chatKeys, automation: ['automation'], backups: ['backups'], projects: [activeProjects], agents: ['agents'] };
    pending.count = 0;
    file.homeGroupsPending = 0;
    for (const [name, keys] of Object.entries(groups)) {
      const path = keys[0];
      if (name === 'items' && file.listedItems) { delete cards[path]; continue; }
      const current = () => fallbackFile?.homeGroups === cards && device() === token && !publicPaused && backupAllowed() &&
        !currentEntries().some(row => (row.path === path || row.path === 'home') && (row.withdrawn || row.publicationRevoked));
      if (!current()) { delete cards[path]; continue; }
      const notify = () => {
        for (const row of connectionEntries()) if (row.path === 'home' && row.listeners.size) emit(row);
      };
      const discard = () => {
        if (cards[path] && current()) { delete cards[path]; notify(); }
      };
      // 原稿在本次核对期间继续显示。同代同规则复用已核正文，换代先撤旧稿再等新正文。
      const previous = (id, rules) => {
        const held = cards[path];
        if (held?.generation === id && held.rules === rules) return held;
        discard();
      };
      pending.count++;
      file.homeGroupsPending = pending.count;
      groupObject(signal, 'last', null, { name, keys: new Set(keys), previous }).then(({ routes, value }) => {
        const proof = fallbackFile?.proof || file.proof;
        if (!current() || proof && value.rules !== proof.rules ||
            !keys.every(key => routes[key].viewer.device === 'none') ||
            ['automation', 'projects', 'agents'].includes(name) && !completeDetail(routes, name)) return;
        const packet = routes[path], data = packet.data;
        if (missedReading(data) || restricted(data) || data.audience && data.audience !== 'public') return;
        if (name === 'chats') {
          const revision = visibilityRevision(value);
          if (!revision || restricted(data.board) ||
              !keys.every(key => visibilityRevision(routes[key]) === revision) ||
              !acceptVisibility(packet, issued) || !current()) return;
        }
        if (name === 'projects') projectReadings({ resource: name, viewer: packet.viewer }, data);
        if (cards[path] === value) return;
        cards[path] = value;
        notify();
      }, error => { if (!cloudReadFailed(error)) discard(); })
      .finally(() => {
        if (pending.count > 0) pending.count--;
        if (fallbackFile?.homeGroups === cards) {
          fallbackFile.homeGroupsPending = pending.count;
          if (pending.count === 0) notify();
        }
      });
    }
  }
  async function probeExternalHostWatch() {
    try {
      const response = await fetch(HOST_WATCH_URL, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(Math.min(2500, directBudget)),
      });
      if (!response.ok) return null;
      const value = await response.json(), now = Date.now();
      const checked = Date.parse(value?.checked_at), off = Date.parse(value?.host_off_at);
      if (value?.state === 'online' && value.diagnosis !== 'host_offline' && value.host_off_at == null &&
          Number.isFinite(checked) && checked <= now + 60_000 && now - checked <= 10 * 60_000) return false;
      if (value?.state !== 'offline' || !Number.isFinite(checked) || !Number.isFinite(off) ||
          checked > now + 60_000 || now - checked > 10 * 60_000 || checked < off) return null;
      if (value.diagnosis === undefined ? checked - off < 20 * 60_000 : value.diagnosis !== 'host_offline') return null;
      return new Date(off).toISOString();
    } catch { return null; }
  }
  function probeHostOff(e, skipMeta = false) {
    if (hostOffProbe || !visitorHost || fixture !== null || publicPaused ||
        document.hidden || globalThis.navigator?.onLine === false) return;
    if (confirmedHostOff && Date.now() - hostOffProbeAt < 30000) return;
    const version = publicationVersion, token = e.token;
    const stillValid = () => version === publicationVersion && !publicPaused && !e.stopped &&
      e.token === device() && e.token === token && (offline() || e.failure || e.failSince);
    const request = hostOffProbe = (async () => {
      let metaChecked = skipMeta, info = null;
      if (!skipMeta) {
        try {
          const packet = await directJson(directMeta, AbortSignal.timeout(directBudget), 'metadata');
          info = directOnline(packet.value, true);
          metaChecked = true;
        } catch { /* fallback.json 不可读时继续查外探 */ }
      }
      if (!stillValid()) return;
      if (info?.hostOff && info.offSince) {
        hostOffProbeAt = Date.now();
        if (confirmedHostOff?.offSince === info.offSince && confirmedHostOff?.basis === 'windows_poweroff') return;
        freshArrived(e); e.missCount = 0;
        observedConnection(e, { state: 'offline', basis: 'windows_poweroff', reason: 'host-off', offSince: info.offSince });
        settle(e);
        emit(e);
        return;
      }
      let cleared = false;
      if (metaChecked && confirmedHostOff?.basis === 'windows_poweroff') {
        confirmedHostOff = null;
        hostOffProbeAt = 0;
        cleared = true;
      }
      if (document.hidden || globalThis.navigator?.onLine === false) {
        if (cleared) emit(e);
        return;
      }
      const externalOff = await probeExternalHostWatch();
      if (!stillValid()) return;
      if (typeof externalOff === 'string') {
        hostOffProbeAt = Date.now();
        if (confirmedHostOff?.offSince === externalOff && confirmedHostOff?.basis === 'external_dual_probe') {
          if (cleared) emit(e);
          return;
        }
        freshArrived(e); e.missCount = 0;
        observedConnection(e, { state: 'offline', basis: 'external_dual_probe', reason: 'host-off', offSince: externalOff });
        settle(e);
        emit(e);
      } else if (externalOff === false && confirmedHostOff?.basis === 'external_dual_probe') {
        confirmedHostOff = null;
        hostOffProbeAt = 0;
        emit(e);
      } else {
        if (confirmedHostOff || metaChecked) hostOffProbeAt = Date.now();
        if (cleared) emit(e);
      }
    })().catch(() => {}).finally(() => { if (hostOffProbe === request) hostOffProbe = null; });
  }
  function readLast(e, preview = false) {
    if (lastReading || publicPaused || document.hidden || keepPairedList(e)) return;
    const issued = chatPage ? ++readSequence : 0;
    const signal = AbortSignal.timeout(15000);
    let homeGroups, homeGroupsPending;
    const request = lastReading = lastPublic(signal, (row, rules, audience) => {
      // 先从旧稿撤掉已不准看的读数。别路读不到时保留其余原稿，新稿核齐后再整份换。
      const old = fallbackFile;
      if (!old?.selected) return;
      const same = old.proof.rules === rules && (!audience || old.proof.audience === audience);
      const selected = new Map([...old.selected].filter(([path, part]) => same && (directGroup || boardGroup
        ? part.id === row.id && row.routes?.[path] === part.file : liveHome
        ? old.last === row.id && part.at === row.at && row.routes?.[path] === part.file : validAudience(row.routes?.[path]))));
      if (selected.size !== old.selected.size || old.homeGroups && !same || old.homeRest && (!same || old.last !== row.id)) apply({ ...old, selected, homeRest: null, homeGroups: null, noHome: false,
        resources: Object.fromEntries(Object.entries(old.resources).filter(([path]) => selected.has(path) || old.groups && !old.selected.has(path))) }, true);
    }, apply).catch(error => cloudReadFailed(error) ? null : { last: 'missing', resources: {},
      directoryMissing: liveHome && error.status === 404 && error.message === 'initial-directory',
      hostOff: Boolean(error?.hostOff), offSince: error?.offSince || null });
    request.then(apply);
    function apply(file, interim = false) {
      if (request !== lastReading) return;
      if (!interim) lastReading = null;
      if (e.stopped || e.token !== device() || publicPaused || e.withdrawn || keepPairedList(e)) return;
      // 先前已读到主数时仍按原有三次失败判定；首次进来没有正文才先给公开稿。
      // 最新清单已经不准读时，绝不能把底下的旧正文重新显示出来。
      const previewOnly = preview && !offline() && !e.failure && !e.failSince && e.previewRead === e.readId;
      if (!file) {
        if (!previewOnly && directOrigin(e) && !edgeLimited(e.status) && e.status !== 500 && e.status !== 503) probeHostOff(e);
        // 云端也没连上，保留已核准的内容。没有缓存时结束等待。
        if (!fallbackFile && offline()) for (const item of connectionEntries()) if (item.listeners.size) emit(item);
        return;
      }
      const missingFile = !file.last || file.last === 'missing';
      if (previewOnly && missingFile) return;
      const groupOff = file.groups && [...file.groups.values()].find(g => g?.last?.hostOff && g.last.offSince)?.last.offSince;
      const offSince = file.proof?.hostOff && file.proof.offSince || groupOff || file.hostOff && file.offSince || null;
      if (!previewOnly && offSince) {
        if (!confirmedHostOff || confirmedHostOff.offSince !== offSince) {
          freshArrived(e); e.missCount = 0;
          observedConnection(e, { state: 'offline', basis: 'windows_poweroff', reason: 'host-off', offSince });
          settle(e);
        }
      } else if (!previewOnly) {
        if (confirmedHostOff?.basis === 'windows_poweroff' && directOrigin(e) && file.proof && !file.proof.hostOff) {
          confirmedHostOff = null;
          hostOffProbeAt = 0;
        }
        if (directOrigin(e) && !edgeLimited(e.status) && e.status !== 500 && e.status !== 503) {
          probeHostOff(e, Boolean(file.proof));
        }
      }
      if (chatPage) {
        // 先核齐整包，避免只采纳第一项就淘汰仍有效的修订，或让后一项切回旧稿。
        const parts = Object.entries(file.resources || {}).filter(([path]) =>
          path === 'home' || path === 'home?view=header' || /^chats(?:[/?]|$)/.test(path)).map(([, part]) => part);
        if (parts.some(part => !part?.data || typeof part.data !== 'object') ||
            new Set(parts.map(visibilityRevision)).size > 1 || !parts.every(part => acceptVisibility(part, issued))) {
          if (!liveHome) return;
          // 对话范围没核准时，整组撤下；独立核准的卡不属于这组。
          retainHomeCards(file);
          for (const [path, part] of Object.entries(file.resources)) if (parts.includes(part)) {
            delete file.resources[path]; file.selected.delete(path);
          }
        }
      }
      const keep = !offline() && currentReading(e).data != null;
      const keepList = !offline() && (keepListReads(file) || keepHomeReads(e, file));
      // 同一资源的另一时段或分组第一次失败，不代表已读的主表也断了。首开主表失败照旧用核准的备用。
      const keepSection = !offline() && file.selected && (viewSection || liveRoute === '/live/traffic') &&
        globalThis.navigator?.onLine !== false && connectionEntries().some(main => main !== e && !main.awaitingPairing && main.listeners.size &&
          main.resource === e.resource && (viewSection ? new URLSearchParams(main.query).get('section') === viewSection
            : main.path === 'computer/traffic?days=1') && main.validatedLink?.state === 'online' &&
          !main.withdrawn && !main.publicationRevoked && main.viewer.device !== 'invalid' && !missedReading(main.data) &&
          !main.data.withdrawn && file.resources[main.path] && !file.resources[main.path].data.withdrawn);
      if (directGroup === 'items') for (const item of currentEntries()) {
        if (item.publicFallback?.until && (item.publicFallback.rules !== file.groups?.get(mainGroup)?.last.value.rules ||
            !file.resources?.[item.path] || restricted(file.resources[item.path].data))) delete item.publicFallback;
        if (!itemDetail(item) || !item.data || item.viewer.kind !== 'public') continue;
        const row = listedDetail(item, file);
        if (!row || row.detail_text_sha256 && row.detail_text_sha256 !== item.descriptionHash ||
            !row.detail_text_sha256 && listedDetail(item, fallbackFile)?.detail_text_sha256) forgetData(item);
      }
      const prior = fallbackFile, removed = new Set(prior?.removed);
      for (const path of Object.keys(fallbackFile?.resources || {})) if (!Object.hasOwn(file.resources, path)) removed.add(path);
      clearTimeout(fallbackFile?.expiry);
      fallbackFile = file?.last ? file : { last: 'missing', resources: {} };
      fallbackFile.removed = removed;
      fallbackFile.records = new Map();
      for (const item of connectionEntries()) {
        const head = fallbackFile.resources[item.path];
        if (head && isRecordVariant(item) && !paged(item))
          fallbackFile.records.set(item.path, recordList(fallbackFile, item.path, head));
      }
      fallbackFile.wait = keepList || keepLiveReadings(keepSection || keep && !!fallbackFile.resources[e.path]);
      if (unfilteredHome && backupAllowed() && (fallbackFile.directoryMissing || fallbackFile.noHome)) {
        if (homeGroups) {
          fallbackFile.homeGroups = homeGroups;
          fallbackFile.homeGroupsPending = homeGroupsPending?.count || 0;
        } else {
          const same = prior?.proof?.rules === fallbackFile.proof?.rules && prior?.proof?.audience === fallbackFile.proof?.audience;
          homeGroups = fallbackFile.homeGroups = same ? { ...prior?.homeGroups } : {};
          homeGroupsPending = { count: 0 };
          homeGroupReadings(signal, homeGroups, issued, e.token, fallbackFile, homeGroupsPending);
        }
      }
      for (const item of connectionEntries()) if (item.listeners.size) emit(item);
      return request === lastReading;
    }
  }
  function resetFallback() {
    clearTimeout(fallbackFile?.expiry);
    lastReading = null;
    fallbackFile = null;
  }
  // 原始分页用于下次逐项复核。只向画面交付首段沿 next 能走到的连续记录，撤掉任一页即截断。
  function recordList(file, path, head) {
    if (!Array.isArray(head.data?.items) || head.data.next == null) return head;
    const items = [...head.data.items], visited = new Set();
    let next = head.data.next;
    while (/^\d{1,9}$/.test(next) && !visited.has(String(next))) {
      visited.add(String(next));
      const page = file.resources[path.replace('?', '?cursor=' + next + '&')];
      if (!Array.isArray(page?.data?.items) || page.seq !== head.seq || page.at !== head.at || restricted(page.data)) break;
      items.push(...page.data.items);
      next = page.data.next;
    }
    return { ...head, data: { ...head.data, items, next } };
  }
  function fallbackBlock(path) {
    const resources = fallbackFile?.resources;
    const block = fallbackFile?.records?.get(path) || resources && Object.hasOwn(resources, path) && resources[path];
    return block ? { block, at: stampOf(block.at) } : null;
  }
  function fallbackResource(path) {
    if (currentEntries().some(row => row.path === path && (row.withdrawn || row.publicationRevoked))) return;
    if (backupAllowed()) return fallbackBlock(path)?.block.data ?? null;
  }
  const fallbackRules = e => fallbackFile?.groups?.get(readingGroup(e))?.last.value.rules || fallbackFile?.proof?.rules;
  // 换过设备，旧正文只作同一配对条件请求的依据。不让等待、断线、重试把它当成本轮已有的读数。
  function suspendReading(e) {
    if (!e.awaitingPairing) {
      const { data, at, seq, rev, dataRead, viewer, answeredViewer, addressKind } = e;
      e.awaitingPairing = e.token && !publicView && e.etag && data != null && answeredViewer === 'owner' && viewer.kind === 'owner'
        ? { data, at, seq, rev, dataRead, viewer, answeredViewer, addressKind } : {};
    }
    if (e.awaitingPairing.data == null) e.etag = null;
    Object.assign(e, currentReading(e));
  }
  function currentReading(e) {
    if (!e.awaitingPairing) return e;
    return { ...e, data: null, at: null, seq: -1, rev: null, dataRead: null, now: null, visitorAt: null,
      addressKind: null, fallbackNote: '', freshAt: null, answeredViewer: null,
      viewer: { kind: 'public', device: e.viewer.device === 'invalid' ? 'invalid' : e.token ? 'unavailable' : 'none' } };
  }
  function visibleEntry(e) {
    const item = visibleReading(e);
    if (!liveHome || item.resource !== 'home' || item.source !== 'fallback' || !item.data) return item;
    // 独立接口明确撤回时，同一张卡不能从首页合包或页头补回来。
    const blocked = currentEntries().filter(row => homeCard(row) && (row.withdrawn || row.publicationRevoked))
      .map(row => row.resource === 'items' ? 'needs' : row.resource);
    if (!blocked.length) return item;
    const data = { ...item.data };
    for (const key of blocked) delete data[key];
    return { ...item, data, rev: item.rev + ':' + blocked.join(',') };
  }
  function visibleReading(e) {
    e = currentReading(e);
    if (e.awaitingPairing && e.token !== device()) return e;
    if (e.withdrawn || e.publicationRevoked) return e;
    if (!backupAllowed()) {
      if (e.sectionMissing) return { ...e, data: null, withdrawn: true };
      const held = e.publicFallback;
      if (held?.section) {
        if (publicPaused || e.awaitingPairing || e.token !== device() || keepPairedList(e) ||
            e.viewer.device === 'invalid' || e.token && e.token === rejectedToken) return e;
        const shown = { ...e, ...held, source: 'fallback', visitorAt: null, sectionUnavailable: false };
        return { ...shown, fallbackNote: `这是 ${stamp(readingAt(shown) || held.at, true)} 的公开备用数据` };
      }
      if (pairedChats(e)) return e;
    }
    const missing = fallbackFile?.directoryMissing && fallbackFile.wait && (e.data || e.publicFallback) && !(homeLiveFor(e) > 0);
    if (!backupAllowed() && !missing) {
      // 总览先接通时，详情仍显示上次核准的公开稿，直到本路交接。不要改写在线正文或条件请求的依据。
      const held = e.publicFallback;
      const waiting = held && held.until > performance.now() && !Array.isArray(e.data?.items) && e.token === device() &&
        e.token !== rejectedToken && !e.awaitingPairing;
      return held && (waiting || !e.token && e.viewer.kind === 'public') && e.viewer.device !== 'invalid' && !publicPaused
        ? { ...e, ...held, source: 'fallback', visitorAt: null, fallbackNote: exitList(e)
          ? `这是 ${stamp(held.at, true)} 的公开备用数据` : '' } : e;
    }
    if (directGroup === 'items' && itemDetail(e)) {
      const row = listedDetail(e, fallbackFile), group = fallbackFile.groups?.get(mainGroup);
      // 独立读口刚确认的公开说明，或末份清单逐条核准的同一串文字。选项、历史和本人稿均不随之带入。
      const confirmed = group?.last.value.state === 'ready' && e.confirmedGroup === fallbackFile.last &&
        e.freshAt >= offlineSince && !e.failSince && e.validatedLink?.state === 'online' &&
        !confirmedHostOff && !heartbeatStopped(latestConnection()) && globalThis.navigator?.onLine !== false;
      if (row && group && e.descriptionHash && (row.detail_text_sha256
          ? row.detail_text_sha256 === e.descriptionHash : confirmed)) {
        return { ...e, data: { detail_text: e.data.detail_text, detail: false }, source: 'fallback',
          fallbackNote: '', visitorAt: null, rev: 'description-' + e.descriptionHash };
      }
    }
    const rest = liveHome && e.path === 'home' && fallbackFile?.homeRest;
    const saved = !itemDetail(e) && (fallbackBlock(e.path) || rest && { block: rest, at: stampOf(rest.at) });
    if (!livePage && !hostOffline(latestConnection()) && e.data !== null && (!saved || Date.parse(e.at) >= Date.parse(saved.at))) return e;
    if (!saved) {
      // 把云端撤下的整组或单路交给各卡已有的撤回处理，不能从卡内留数重新画回来。
      const removed = fallbackFile?.last === 'missing' || fallbackFile?.removed?.has(e.path) ||
        fallbackFile?.last && e.data && e.viewer.kind === 'public' && !paged(e) && !(directGroup === 'items' && itemDetail(e));
      return { ...e, data: null, at: null, fallbackNote: '', ...(fallbackFile?.last && { source: 'fallback',
        viewer: { kind: 'public', device: 'none' }, ...(liveHome && { addressKind: !publicView ? e.viewer.kind : 'public' }) }), ...(removed && { status: 503, withdrawn: true, publicationRevoked: true }) };
    }
    const { block, at } = saved, file = fallbackFile;
    // 断连也可能取到更早的另一份访客成品。仍在公开的同一读口沿用较新的数，断连状态照常显示。
    if (livePage && !e.token && e.viewer.kind === 'public' && block.viewer?.kind === 'public' &&
        !e.publicationRevoked && !e.withdrawn) {
      const previous = e.publicFallback;
      const prior = previous ? { ...e, ...previous } : e;
      const rules = previous?.rules || e.detailRules;
      // 手点也只用本次在线答复换数。断连拿到同一公开范围的旧备用，仍留最后可用的读数。
      const audience = previous ? previous.audience : e.detailAudience;
      const comparable = !rest && audience === file.proof?.audience &&
        (rules ? rules === fallbackRules(e) : !e.manualReading && e.manualRead !== e.readId);
      if (prior.data && comparable && earlierReading(prior, block) &&
          !takesPriority(block.data, prior.data)) {
        return { ...prior, source: 'fallback', visitorAt: null, fallbackNote: '' };
      }
    }
    // 备用正文始终按访客权限展示。称呼沿用已确认的版面身份。
    const length = file.records?.has(e.path) ? ':' + block.data?.items?.length : '';
    return { ...e, data: block.data, at, seq: block.seq, rev: `fallback-release-${file.last}:${block.seq}${length}`,
      source: 'fallback', viewer: block.viewer, addressKind: livePage && !publicView ? e.viewer.kind : 'public', fallbackNote: '', visitorAt: null };
  }
  function variantBase(path) {
    if (path === 'automation?view=summary') return 'automation';
    if (path === 'chats?limit=20&window=30d') return 'chats?window=30d';
  }
  // 一次开页只盯首屏正文。两张列表的首页摘要、归档和翻页都不占这次机会。
  let openingAvailable = !publicView && fixture === null &&
    !(liveRoute === '/live/projects' && new URLSearchParams(location.search).get('state') === 'frozen');
  const openingTarget = e => liveRoute === '/live/projects' ? e.path === 'projects?state=active'
    : liveRoute === '/live/items' ? e.resource === 'items' && !paged(e)
    : liveRoute === '/live/project' ? isMain(e) && /^projects\/[^/]+$/.test(e.resource)
    : liveRoute === '/live/backup' ? e.path === 'backups'
    : liveRoute === '/live/agents' && e.path === 'agents';
  function read(e, isInitial = false, card, replace = false, readOptions) {
    if (firstPage(e)?.publicFallback?.section) return Promise.resolve(emit(e));
    const originSync = Boolean(readOptions?.originSync);
    if (originSync) replace = true;
    const bounded = [...e.listeners].some(({ callbacks }) => callbacks.retrying);
    const openingWeek = e.path === smoothWeekKey && directOverride !== false && directVisitor(e);
    // 页眉先订阅，项目和事项的本人清单仍是首屏正文。补读不再占用首轮 5 秒的加发机会。
    const openingList = !replace && !isMain(e) && pairedList(e) && openingTarget(e);
    const openingScreen = !replace && screenGroup && e.path === 'screen';
    // 首开先到的公开备用不算主读的首份正文。连续未响应也会记成断连，和设备断网、电脑关机分开。
    let receivedHead = false;
    const waitingForPrimary = () => {
      if (replace || bounded || !(isMain(e) || openingList) ||
          (publicView || !e.token) && e.previewRead !== e.readId || e.token && e.token === rejectedToken ||
          e.viewer.device === 'invalid' || document.hidden || globalThis.navigator?.onLine === false) return false;
      const link = latestConnection();
      if (heartbeatStopped(e.validatedLink) || link?.state === 'offline' && !(link.basis === 'browser' && link.reason === 'unreachable')) return false;
      // 分组备用可能只有本页名单，没有单独订阅的首页摘要。
      if (fallbackFile?.groups) return fallbackFile.groups.get(mainGroup)?.last.value.state === 'ready' &&
        (e.resource === 'home' || Object.hasOwn(fallbackFile.resources, e.path));
      // 先查云端时缺这一份，主读仍要按原时机补读。已确认关机照旧。
      return (receivedHead && e.previewRead === e.readId || fallbackFile?.selected?.has(e.path)) && !fallbackFile?.proof?.hostOff;
    };
    const firstBody = () => (livePage || openingScreen) && fixture === null && (!bounded || itemPage(e)) && !card && e.listeners.size &&
      (openingList || openingWeek || isMain(e) || liveRoute === '/live/computer' && e.resource === 'computer/charts' && !paged(e)) &&
      e.data === null && !e.freshAt && !e.withdrawn && !e.publicationRevoked && !publicPaused && (!backupAllowed() || waitingForChatList() || waitingForPrimary());
    if (replace === 'online') {
      // 联网时接手原定补读。藏页期间过了两分钟，先让原轮退出，再由这次联网重开一轮。
      if (bounded && e.pending && e.requestVersion === publicationVersion) {
        e.itemRetry?.wake?.();
        if (Date.now() >= e.retryDeadline) {
          const id = e.readId;
          return e.pending.then(state => e.readId === id && e.retryExhausted && e.token === device() &&
            !e.stopped && !publicPaused && !document.hidden ? read(e, false, undefined, true) : state);
        }
      }
      replace = !!e.retryExhausted;
    }
    // 页眉手点重读（'manual'）：这一块已有一笔在路上、还没读失败、整页也没判连不上，就等它回来用它的结果，
    // 不擦标签另发一笔（M1944）。路上那笔已失败、要重连、版本已换时照旧另发；授权写完、换代后要新读的调用方传 true，照旧另发。
    if (replace === 'manual' && (edgeState.misses || edgeState.until)) edgeState = newEdgeState();
    const manual = replace === 'manual' && livePage && fixture === null && e.resource !== ACCESS;
    // 首屏自动再读时 failure 还记着上一笔失败，手点应等眼下在传的这一笔。
    if (replace === 'manual') replace = !(e.pending && e.requestVersion === publicationVersion && (!e.failure || firstBody()) && (!offline() || waitingForChatList()));
    if ((!replace || bounded) && e.pending && e.requestVersion === publicationVersion) {
      if (manual) e.manualRead = e.readId;
      return e.pending;
    }
    if (bounded && e.retryExhausted && !replace && !(isInitial && paged(e))) return Promise.resolve(present(e));
    let itemRetry = bounded && itemPage(e) ? {} : null;
    if (itemRetry) e.itemRetry = itemRetry;
    const retryOrSettle = (notListening, immediate) => bounded || readOptions?.single && !e.listeners.size ? settle(e) : retryFailure(e, notListening, immediate);
    if (replace) {
      e.opaqueLimit = false;
      clearFailure(e); clearPartialRetry(e); freshArrived(e); e.etag = null;
      e.missCount = 0;
    }
    const version = e.requestVersion = publicationVersion;
    const id = e.receiving = e.readId = ++readSequence;
    if (manual) e.manualRead = id;
    const obsolete = () => id !== e.readId || version !== publicationVersion || e.token !== device();
    const discarded = () => ({ ...snapshot(currentReading(e)), data: null, discarded: true });
    // 手点、回前台或常规轮询先发了，就由这一笔接手，旧倒数不再触发。
    if (e.reading?.retry) { clearTimeout(e.reading.retry); e.reading.retryAt = null; }
    if (e.partialRetry?.timer) { clearTimeout(e.partialRetry.timer); e.partialRetry.timer = null; e.partialRetry.retryAt = null; }
    const coldMain = isInitial && !replace && !bounded && !card && e.requestedAt == null && e.resource !== ACCESS && isMain(e) && cloudPage(e);
    const first = openingAvailable && isInitial && !replace && !card && !bounded && e.requestedAt == null
      && e.listeners.size && openingTarget(e);
    if (first) openingAvailable = false;
    begin(e); awaitFresh(e);
    e.requestedAt = Date.now();
    const request = (async () => {
      let response, body, detailRules, detailAudience, pairOlder, boardPriority, directLan = false, retriedGeneration = false, receivedReadingAt = null;
      const retryDone = state => retriedGeneration && (state.data == null || state.meta.status < 200 || state.meta.status >= 400)
        ? { ...state, data: null, meta: { ...state.meta, generationRetryFailed: true } } : state;
      let transportAt;
      const longFailure = error => transportAt != null && Date.now() - transportAt >= FRESH_WAIT_MS &&
        ['TypeError', 'TimeoutError', 'AbortError'].includes(error?.name) && (isMain(e) || openingWeek || openingList) && firstBody() &&
        (!(openingList || openingScreen) || globalThis.navigator?.onLine !== false && !confirmedHostOff &&
          !heartbeatStopped(latestConnection()) && e.viewer.device !== 'invalid' && (!e.token || e.token !== rejectedToken));
      if (demoSlow) await new Promise(resolve => later(resolve, demoSlow));
      let backupTimer;
      try {
        const target = fixture === null ? readRequest(e.variantBase || e.path, e.token) : {
          url: '/live/_fixtures/' + (fixture ? encodeURIComponent(fixture) + '/' : '') + e.resource + '.json',
          headers: {}, credentials: 'same-origin'
        };
        directLan = Boolean(target.lan);
        // 上海七天组仍用原键，只有回源需要指定整机视图。
        if (fixture === null && e.path === smoothWeekKey) target.url += '&view=machine';
        const url = opened.attach(target.url, e, isInitial, target.headers, card);
        const syncOrigin = originSync && fixture === null && site && !target.headers['X-Cockpit-Device'];
        const generation = !syncOrigin && fixture === null && !target.headers['X-Cockpit-Device'] && firstPageGeneration(e);
        let doubled = false, manualRetried = false, reconnected = false;
        const canRetryManual = () => !manualRetried && e.listeners.size && !e.withdrawn && !e.publicationRevoked && !publicPaused && (!backupAllowed() || waitingForChatList());
        const fetchPacket = async (requestUrl, signal, pinned, etag = e.etag, onHeaders, groupFile = false) => {
          try { return await receivePacket(requestUrl, signal, pinned, etag, onHeaders, groupFile); }
          catch (error) {
            if (!disconnectedRead(error, signal) || e.opaqueLimit || reconnected || doubled || manualRetried ||
                e.failure || obsolete() || e.stopped || e.withdrawn || e.publicationRevoked || confirmedHostOff ||
                heartbeatStopped(latestConnection()) || e.token && e.token === rejectedToken) throw error;
            // 先串行重连，别让第一次断流就把本人页换成公开稿。补读不重复登记打开，也不再加发。
            clearTimeout(backupTimer);
            reconnected = true;
            onHeaders?.();
            return receivePacket(requestUrl === url ? target.url : requestUrl, signal, pinned, etag, null, groupFile);
          }
        };
        const sameTag = (tag, etag) => tag && etag && tag.replace(/^W\//, '') === etag.replace(/^W\//, '');
        const receivePacket = async (requestUrl, signal, pinned, etag, onHeaders, groupFile) => {
          // 同一份卡顿数据共用首包的起点，续包和停传补读都不重置本轮等待。
          if (!doubled && !groupFile) transportAt = firstBody() ? Date.now() : null;
          const idle = !bounded && !openingList && !openingScreen && (manual ? canRetryManual() : transportAt != null && !e.restartedBody)
            && typeof TransformStream === 'function' && new AbortController();
          const options = groupFile ? { credentials: 'omit', redirect: 'error' } : { credentials: target.credentials,
            headers: { ...target.headers, ...(syncOrigin ? { [ORIGIN_SYNC]: '1' } : {}), ...(pinned ? { [GENERATION]: pinned } : {}), ...(etag ? { 'If-None-Match': etag } : {}) } };
          if (previousDb && viewerKind !== 'owner' && (e.path === 'home?view=header' || e.path === 'computer/hardware')) options.priority = 'high';
          // 首开整页还空着、主读口正文没收齐，先查原有公开备用。本人直连收到 200 头即取消，避免流式传输中闪现公开备用。
          clearTimeout(backupTimer);
          if (coldMain && !groupFile && !doubled && !reconnected && !e.restartedBody && requestUrl === url) {
            backupTimer = later(() => {
              if (signal.aborted || obsolete() || e.stopped || document.hidden || !firstBody() || lastReading || fallbackFile ||
                  receivedHead && target.headers['X-Cockpit-Device'] ||
                  e.viewer.device === 'invalid' || e.token && e.token === rejectedToken || previousAt || previousParts() ||
                  connectionEntries().some(row => row.listeners.size && (row.data || row.publicFallback))) return;
              e.previewRead = id;
              readLast(e, true);
            }, 5000);
          }
          const combined = idle && joinSignals([signal, idle.signal]);
          const receive = async response => {
            if (response.status === 200) {
              receivedHead = true;
              if (target.headers['X-Cockpit-Device']) clearTimeout(backupTimer);
            } else clearTimeout(backupTimer);
            onHeaders?.();
            if (obsolete() || publicPaused && response.headers.get('X-Live-Source') === 'oss') return { response, body: null };
            if (response.status === 304 && e.awaitingPairing) {
              // 只有本次发出去的条件仍对应原件，304 才能恢复它。依据已变就沿用本轮截止时间取正文。
              const tag = response.headers.get('ETag');
              if (!etag || e.etag !== etag || e.awaitingPairing.data == null ||
                  tag && !sameTag(tag, etag)) {
                forgetData(e);
                if (!etag) throw Error('missing-conditional-body');
                return receivePacket(requestUrl === url ? target.url : requestUrl, signal, pinned, null, null, groupFile);
              }
            }
            const liveBody = response.status === 200 && response.headers.get('X-Live-Source') !== 'oss';
            if (!liveBody && !doubled) transportAt = null;
            if (idle && liveBody && response.body) {
              // 收完整份才交给页面。停住的那笔中止后从原地址重读，不重复计打开，两次沿用同一截止时间。
              let timer;
              const progress = () => { clearTimeout(timer); timer = later(() => { if (!document.hidden) idle.abort(); }, 5000); };
              progress();
              try {
                const stream = response.body.pipeThrough(new TransformStream({
                  transform(chunk, sink) { progress(); sink.enqueue(chunk); }
                }));
                return { response, body: await new Response(stream).json() };
              } catch (error) {
                if (doubled || !idle.signal.aborted || signal.aborted || obsolete() || e.stopped || document.hidden ||
                    !(manual ? canRetryManual() : firstBody())) throw error;
                if (manual) manualRetried = true;
                else e.restartedBody = true;
                return fetchPacket(requestUrl === url ? target.url : requestUrl, signal, pinned, etag, null, groupFile);
              } finally { clearTimeout(timer); }
            }
            const body = [204, 205, 304].includes(response.status) ||
              edgeLimited(response.status) && /^text\/html\b/i.test(response.headers.get('Content-Type')) ? null
              : await response.json().catch(error => { if (response.ok) throw error; return null; });
            return { response, body };
          };
          try {
            return await edgeRead(e, requestUrl, { cache: 'no-store', ...options, signal: combined ? combined.signal : signal }, receive);
          } finally { combined?.release?.(); }
        };
        // 首次只读等不到头时补一笔，仍共用原截止时间。先收到有效正文就收手，撤回或身份失效立即照常处理。
        const openingPacket = signal => new Promise((resolve, reject) => {
          const cancel = new AbortController(), joined = joinSignals([signal, cancel.signal]);
          let pending = 0;
          const readOne = async address => {
            pending++;
            let result, error;
            try { result = await fetchPacket(address, joined.signal, generation, e.etag, () => clearTimeout(timer)); }
            catch (failure) { error = failure; }
            clearTimeout(timer);
            if (cancel.signal.aborted) return;
            const { response: r, body: b } = result || {};
            const stop = [401, 403, 404, 410].includes(r?.status) || b?.viewer?.device === 'invalid'
              || ['live_public_paused', 'live_publication_revoked'].includes(b?.error);
            const usable = r?.status === 200 && r.headers.get('X-Live-Source') !== 'oss' && b?.viewer?.kind === 'owner'
              && !missedReading(b.data) && b.q !== 'warming' && b.seq >= e.seq && !b.error;
            if (--pending && !stop && !usable) return;
            cancel.abort(); joined.release?.();
            if (error) reject(error); else resolve(result);
          };
          const timer = later(() => {
            if (obsolete() || e.stopped || document.hidden || publicPaused || backupAllowed() || e.data != null
                || e.withdrawn || e.publicationRevoked || signal.aborted || !e.listeners.size) return;
            doubled = true;
            readOne(target.url); // 只读，不带首笔的打开计数。
          }, 5000);
          readOne(url);
        });
        const normalPacket = async (requestUrl, signal) => {
          let { response, body } = first && target.headers['X-Cockpit-Device']
            ? await openingPacket(signal) : await fetchPacket(requestUrl, signal, generation);
          // 整代已撤：原游标只再读一次，让边缘用当前一代或回电脑。
          if (!obsolete() && generation && generationExpired(response, body)) {
            retriedGeneration = true;
            ({ response, body } = await fetchPacket(requestUrl, signal, null));
          }
          return { response, body };
        };
        const fetchOnce = async (requestUrl, readSignal) => {
          const allowed = () => !obsolete() && !e.stopped && directVisitor(e);
          if (!originSync && !target.headers['X-Cockpit-Device'] && groupRoute(e) && allowed() && directOverride !== false) {
            if (smoothKey && firstBody()) transportAt = Date.now();
            const packet = await readGroup(e, allowed, fetchPacket, readSignal).catch(error => {
              if (smoothKey && !error.hostOff) throw error;
              return allowed() ? error.hostOff : null;
            });
            if (packet) { ({ response, body, detailRules, pairOlder } = packet); return; }
            if (timePair) throw Error('week-read');
            if (standaloneGroup) throw Error(standaloneGroup + '-read');
            if (obsolete() || e.stopped) throw Error('obsolete');
          }
          ({ response, body } = await normalPacket(requestUrl, readSignal));
        };
        // 同一笔读取只接收仍有效的答复。迟到的本人版或未变答复补取一次，
        // 补取的结果也交回原读口判定成功、撤下或重试，不另起一轮。
        const obsoleteBody = () => {
          if (id !== e.publicOnly) return false;
          if (response.status !== 304) return response.ok && body?.viewer?.kind !== 'public';
          // 同批另一读口再次报告失效，不影响本口已确认且标签相同的公开正文。
          return !e.data || e.answeredViewer !== 'public' || !sameTag(response.headers.get('ETag'), e.etag);
        };
        let replaced = false;
        const replaceBody = async (signal, deadline = Infinity) => {
          if (obsolete() || e.stopped) return;
          if (replaced) throw Error('missing-public-body');
          replaced = true;
          if (document.hidden) {
            freshArrived(e); end(e);
            await whenVisible();
            if (obsolete() || e.stopped) return;
            // 回前台才开始算本次传输的超时；限时补读的总截止时间不变。
            e.requestedAt = Date.now();
            if (e.requestedAt >= deadline) throw Error('retry-expired');
            signal = AbortSignal.timeout(Math.min(READ_WAIT_MS, deadline - e.requestedAt));
            begin(e); awaitFresh(e);
          }
          ({ response, body } = await fetchPacket(target.url, signal, null, null));
          if (obsoleteBody()) throw Error('missing-public-body');
        };
        if (bounded) {
          const deadline = e.retryDeadline = Date.now() + 120000;
          let error;
          e.retryExhausted = false;
          for (let delay = 5000; ; delay *= 2) {
            error = null;
            const requestUrl = delay === 5000 ? url : target.url;
            e.requestedAt = Date.now();
            const signal = AbortSignal.timeout(Math.min(READ_WAIT_MS, Math.max(1, deadline - e.requestedAt)));
            try {
              await fetchOnce(requestUrl, signal);
              if (obsoleteBody()) await replaceBody(signal, deadline);
            } catch (failure) {
              error = failure; response = body = null;
            }
            if (obsolete() || e.stopped) return discarded();
            const transient = error || transient4xx(response.status) ||
              response.status >= 500 || response.headers.get('X-Live-Source') === 'oss';
            const hostOffReply = !error && (
              response.headers.get('X-Live-Connection') === 'host-off' ||
              response.status >= 500 && ['windows_poweroff', 'external_dual_probe'].includes(body?.host_off_basis) && !!stampOf(body?.host_off_at)
            );
            if (!transient || hostOffReply || retriedGeneration || publicPaused || ['live_publication_revoked', 'live_public_paused'].includes(body?.error)) break;
            if (Date.now() >= deadline) { e.retryExhausted = true; break; }
            // 这一笔已经失败。手点只等到这里，自动重读沿用本轮截止时间。
            if (itemRetry?.finish) {
              itemRetry.finish({ meta: { status: error ? 0 : response.status }, readFailed: true });
              itemRetry.finish = itemRetry.result = null;
            }
            const limited = limitedRead(e, response?.status ?? 0);
            if (limited && !itemRetry) e.itemRetry = itemRetry = {}; // 手点刷新也能提前结束限流等待。
            const immediate = !limited && itemRetry && longFailure(error);
            const due = Date.now() + (limited ? limitDelay(e) : immediate ? 0 : delay);
            if (itemRetry) itemRetry.limitedUntil = limited ? due : 0;
            if (!immediate) notifyRetry(e, true, false, itemRetry && due < deadline ? new Date(due).toISOString() : null);
            await new Promise(resolve => {
              const timer = later(resolve, Math.max(0, Math.min(due, deadline) - Date.now()));
              if (itemRetry) itemRetry.wake = () => { clearTimeout(timer); resolve(); };
            });
            if (itemRetry) itemRetry.wake = null;
            if (document.hidden) await whenVisible();
            if (obsolete() || e.stopped || publicPaused) return discarded();
            if (Date.now() >= deadline) { e.retryExhausted = true; break; }
            if (itemRetry) notifyRetry(e, true);
            if (!publicView && e.token && !target.headers['X-Cockpit-Device']) Object.assign(target, readRequest(e.path, e.token));
          }
          notifyRetry(e, false, e.retryExhausted);
          if (error) throw error;
        } else {
          // 一次读取只起一个总计时器，分组、同批两份、原路和兼容重读共用。
          const readSignal = AbortSignal.timeout(Math.max(1, e.requestedAt + READ_WAIT_MS - Date.now()));
          const quiet = QUIET_MISS_MS.map(ms => later(() => { if (!obsolete()) quietMiss(e); }, ms));
          try {
            const bundled = isInitial && !replace && !originSync && !target.headers['X-Cockpit-Device'] && firstHomePart(e);
            const tryBoard = !originSync && boardRoute(e) && !card && directOverride !== false && directVisitor(e) && e.listeners.size;
            const board = tryBoard && await readBoard(e, readSignal);
            if (tryBoard && (obsolete() || e.stopped)) return discarded();
            if (board) ({ response, body, detailRules, priority: boardPriority } = board);
            else if (!target.headers['X-Cockpit-Device'] && canReadDirect(e, card, manual || replace || originSync, generation)) {
              const original = async cancel => {
                const part = await (bundled || isInitial && !replace && firstHomePart(e));
                if (obsolete() || e.stopped) return null;
                if (part && !publicPaused && !offline()) return part;
                return withSignals([cancel, readSignal], signal => normalPacket(url, signal));
              };
              const packet = await preferDirect(e, original, () => !obsolete() && !e.stopped && !publicPaused && !offline() &&
                (!generation || !retriedGeneration && firstPageGeneration(e) === generation), generation, readSignal);
              if (!packet) return discarded();
              ({ response, body, detailRules, detailAudience } = packet);
            } else {
              const part = bundled && await bundled;
              if (bundled && (obsolete() || e.stopped)) return discarded();
              if (part && !publicPaused && !offline()) ({ response, body } = part);
              else await fetchOnce(url, readSignal);
            }
            const legacy = !e.variantBase && variantBase(e.path);
            if (!obsolete() && fixture === null && legacy && [400, 404, 405, 422, 501].includes(response.status) &&
                !['live_publication_revoked', 'live_public_paused'].includes(body?.error)) {
              e.etag = null;
              e.variantBase = legacy;
              await fetchOnce(readRequest(legacy, e.token).url, readSignal);
            }
            // 普通目录可能仍是前几分钟的数。手点也要真读，但这份旧答复不能把刚核过的整批倒拨。
            if (tryBoard && !board && e.detailRules && currentReading(e).data && response.status === 200 && publicReading(body) &&
                body.viewer.device === e.viewer.device && (earlierReading(e, body) || Date.parse(body.at) < Date.parse(e.at)) &&
                !takesPriority(body.data, e.data)) ({ response, body } = boardUnavailable());
            // 读到上次打开之前的版本，先找现有目录核同一读口。撤下、收紧和身份切换照常交付。
            const lagging = () => !originSync && response.status === 200 && publicReading(body) && !e.data &&
              (tryBoard && !board || !manual && e.manualRead !== id) &&
              Date.parse(readingAt({ ...e, data: body.data, at: body.at })) < sampleClock(e.path) &&
              !(chatResource(e) && (visibilityRevision(body) ?? visibility) !== visibility) &&
              !restricted(body.data) && !body.data.hidden && !offline() && directVisitor(e);
            // 重开总览只记了采时，没有上次正文。常见的改写标记本身不能证明刚收紧了范围。
            if (lagging() && (boardRoute(e) || !takesPriority(body.data))) {
              if (!groupRoute(e) && !onlineOnly(e)) {
                const latest = (await directDirectory(readSignal)).value?.generations?.[0];
                if (!obsolete() && latest?.routes?.[e.path] && /^[a-f0-9]{32}$/.test(latest.id))
                  ({ response, body } = await fetchPacket(base + e.path, readSignal, latest.id, null));
              }
              if (lagging() && boardRoute(e)) ({ response, body } = boardUnavailable());
              else if (lagging() && !takesPriority(body.data)) throw Error('previous-publication');
            }
          } finally {
            clearTimeout(backupTimer);
            quiet.forEach(clearTimeout);
          }
          if (obsoleteBody()) await replaceBody(readSignal);
        }
        if (obsolete() || publicPaused && response.headers.get('X-Live-Source') === 'oss') return discarded();
      } catch (error) {
        if (obsolete() || publicPaused || e.stopped) return discarded();
        e.receiving = null;
        let notListening = false;
        if (directLan && e.resource === 'home') {
          const probe = await fetch(ownerBase + 'access', { cache: 'no-store', credentials: 'omit',
            signal: AbortSignal.timeout(3000) }).catch(() => null);
          if (probe?.status === 502) notListening =
            (await probe.json().catch(() => null))?.error === 'preview_upstream_not_listening';
        }
        if (obsolete() || publicPaused || e.stopped) return discarded();
        failed(e, 0, null, notListening ? 'service' : undefined);
        await retryOrSettle(notListening, !notListening && longFailure(error));
        if (obsolete()) return discarded();
        return retryDone(emit(e));
      } finally {
        clearTimeout(backupTimer);
      }
      if (obsolete()) return discarded();
      e.receiving = null;
      const source = response.headers.get('X-Live-Source'), oss = source === 'oss';
      const visitor = source === 'visitor-content' && (response.status === 200 || response.status === 304);
      const visitorAt = visitor && stampOf(response.headers.get('X-Live-Visitor-Content-At'));
      const visitorGeneration = visitor && response.headers.get(GENERATION);
      // Only a legacy directory generation can pin a continuation to that directory.
      const pagingGeneration = response.headers.get('ETag')?.startsWith(groupTag) ? null : visitorGeneration;
      const description = directGroup === 'items' && itemDetail(e);
      let descriptionHash;
      if (description && !oss && response.status === 200 && body?.viewer?.kind === 'public' && body.viewer.device !== 'invalid' &&
          typeof body.data?.detail_text === 'string' && body.data.detail_text && globalThis.crypto?.subtle) {
        const bytes = new TextEncoder().encode(body.data.detail_text);
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        if (obsolete() || e.stopped) return discarded();
        descriptionHash = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
      }
      if (!oss && body?.error === 'live_public_paused') return pausePublication(e);
      if (!oss && response.status === 503 && body?.error === 'live_publication_revoked') {
        revokePublication(e, body);
        const revoked = publicationVersion;
        if (!e.stopped && (!readOptions?.single || e.listeners.size)) await retryFailure(e);
        return id === e.readId && revoked === publicationVersion && e.token === device() ? emit(e) : discarded();
      }
      if (!site && body?.viewer) e.previewOwner = directLan && body.viewer.kind === 'owner' || response.headers.get('X-Wly-Preview-View') === 'owner';
      // 退订后仍遵守停公开和设备失效；该订阅本身不再读数、重试或参与整页离线判断。
      if (e.stopped && ![401, 403].includes(response.status) && body?.error !== 'live_missing') return present(e);
      if (publicPaused) {
        if (oss || response.status !== 200 || !body || body.error) return present(e);
        publicPaused = false;
        pausedEntry = null;
        startPolling();
        // 恢复公开只靠普通口确认。摘要与明细仍要一起重读，不能先把探测的那一份画出来。
        if ((timePair && groupRoute(e) || boardRoute(e)) && directVisitor(e) && directOverride !== false) return { probeOnly: true };
      }
      const responseNow = !oss && !(screenGroup && visitor) && Number.isFinite(Date.parse(body?.now)) ? body.now : response.headers.get('Date');
      if (Number.isFinite(Date.parse(responseNow))) e.now = new Date(responseNow).toISOString();
      const clockAt = visitor ? Date.parse(response.headers.get('Date')) : Date.parse(responseNow);
      if (Number.isFinite(clockAt)) clockOffset = clockAt - Date.now();
      const reportedVia = !visitor && response.headers.get('X-Live-Connection');
      const via = offlinePage && reportedVia === 'host-off' ? 'unreachable' : reportedVia;
      const offSince = via === 'host-off' ? response.headers.get('X-Live-Offline-Since') : null;
      const publicChat = response.ok && body?.viewer?.kind === 'public' && body.viewer.device !== 'invalid' && body.data && chatResource(e);
      const cachedChat = publicChat && (oss || source === 'visitor-content' || response.headers.get('ETag')?.startsWith(groupTag));
      if (cachedChat && !originSync && !pairedChats(e) && id > visibilityRead && retired.has(visibilityRevision(body))) {
        return read(e, false, card, true, { ...readOptions, originSync: true });
      }
      if (oss || (visitor && pairedLedger(e) || pairedChats(e) && (visitor || body?.viewer?.kind === 'public')) &&
          body?.viewer?.device !== 'invalid' && response.ok) {
        const marker = offlinePage && body ? { host_off_basis: body.host_off_basis, host_off_at: body.host_off_at } : null;
        failed(e, 503, marker, via || 'unreachable', offSince);
        await retryOrSettle();
        if (obsolete()) return discarded();
        if (e.data !== null || offline()) settle(e);
        return retryDone(emit(e));
      }
      if (publicChat && !acceptVisibility(body, id, e, !cachedChat && response.status === 200 && fixture === null)) {
        settle(e);
        if (e.listeners.size && !originSync) retryFailure(e);
        return discarded();
      }
      e.status = response.status; e.error = ''; e.publicationRevoked = false; e.sectionUnavailable = false;
      let waitingOnData = false, homeChats;
      if (response.status === 304) {
        if (e.awaitingPairing) {
          Object.assign(e, e.awaitingPairing);
          delete e.awaitingPairing;
          viewerToken = e.token; viewerKind = e.viewer.kind;
          rememberScreen(e);
        }
        if (description && e.etag && e.descriptionHash && e.viewer.kind === 'public' &&
            (!response.headers.has('ETag') || response.headers.get('ETag') === e.etag))
          e.confirmedGroup = backupAllowed() && fallbackFile?.last;
        e.warming = false;
        clearFailure(e); freshArrived(e); noteReadSuccess(e); e.missCount = 0; e.fallbackNote = ''; e.lagging = false;
        observedConnection(e, via === 'host-off' ? { state: 'offline', basis: 'response', reason: via, offSince }
          : !visitor && e.validatedLink?.basis === 'heartbeat' && !hostOffline(e.validatedLink) ? e.validatedLink : { state: 'online', basis: 'response' }, e.data !== null);
        if (e.publicFallback) e.etag = null;
        if (e.previous || previousAt && recordKey(e) === previousMain) {
          delete e.previous;
          if (previousAt && recordKey(e) === previousMain) setPreviousAt(null);
        }
        e.visitorAt = visitorAt; e.visitorGeneration = pagingGeneration;
        e.source = fixture === null ? 'net' : 'fixture';
      } else if (response.ok) {
        freshArrived(e); e.missCount = 0;
        const priorRules = e.publicFallback?.rules || e.detailRules;
        if (directGroup === 'items' && e.resource === 'items/closed' && !paged(e) && (e.publicFallback || e.data) &&
            body && !Array.isArray(body.data?.items) && !(detailRules && priorRules && detailRules !== priorRules) &&
            !restricted(body.data) && !takesPriority(body.data, e.publicFallback?.data || e.data)) body = { ...body, q: 'warming', data: null };
        e.warming = response.status === 202 || body?.q === 'warming';
        waitingOnData = e.warming && (body?.data == null || !!e.awaitingPairing && response.status === 202);
        if (waitingOnData) noteReadFailure(e);
        else noteReadSuccess(e, body);
        e.lagging = waitingOnData && currentReading(e).data !== null && isMain(e);
        if (!loadedRelease && fixture === null && isMain(e)) {
          // 复用的是公共模板。沿用首份主读数后的核版，已换版就按重连的方式取新页。
          loadedRelease = releaseId().then(now => {
            if (now && currentRelease && now !== currentRelease) reloadPage();
            currentRelease = now || currentRelease;
            return currentRelease;
          });
        }
        let renewed = false;
        // 公网回来的是弱标签 W/"live-…"；弱标签也要认出后台实例，否则后台重载后旧标签页停在旧数上
        const instance = visitorGeneration || liveInstance(response);
        const viewer = body?.viewer;
        const sameViewer = viewer && viewer.kind === e.viewer.kind && viewer.device === e.viewer.device && viewer.device !== 'invalid';
        audience(e, viewer);
        // 同一块会轮着读到电脑现给的和访客成品，后台重载后序号也从头来：来处换了就比时刻，更旧的一份不换掉页面上这份。
        const screenSource = screenGroup && e.path === 'screen' && !e.token && (visitor || e.visitorAt);
        // 副屏换读口时由页面按各格的原采样时刻换数。
        const syncLive = originSync && !visitor;
        const switched = instance && instance !== e.instance || screenSource && visitor !== Boolean(e.visitorAt) || syncLive;
        const requested = manual || e.manualRead === id;
        const backup = !requested && !syncLive && sameViewer && !e.token && viewer.kind === 'public' && e.publicFallback;
        const current = currentReading(e);
        const held = backup ? { ...current, ...backup } : current.data ? current
          : livePage && e.previous && { ...e, ...e.previous, warming: false };
        const comparable = (sameViewer || !current.data && e.previous && viewer?.kind === 'owner') && !requested && !syncLive && !e.withdrawn && held && body?.data &&
          !(detailAudience && (backup?.audience || e.detailAudience) && detailAudience !== (backup?.audience || e.detailAudience)) &&
          !(detailRules && (backup?.rules || e.detailRules) && detailRules !== (backup?.rules || e.detailRules));
        const backward = pairOlder || held && body && ((!switched && body.seq < current.seq) ||
          !screenSource && olderPacket(held, body));
        const directOwner = !visitor && !oss && !backup && viewer?.kind === 'owner' && viewer.device !== 'invalid' &&
          response.status === 200 && !body?.error && !e.warming;
        const older = livePage ? !directOwner && comparable && backward && !boardPriority && !takesPriority(body.data, held.data)
          : !directOwner && (backward || !switched && !(body?.seq >= current.seq));
        const reportedLink = visitor ? null : body?.link;
        const link = offlinePage && hostOffline(reportedLink) ? { ...reportedLink, reason: 'unreachable' }
          : reportedLink || { state: 'online', basis: 'response' };
        const hostOff = via === 'host-off' || hostOffline(link) ||
          (!offlinePage && e.resource === 'screen' && body?.data?.cells?.some(cell => cell.id === 'computer' && cell.on === false));
        observedConnection(e, hostOff ? { ...link, state: 'offline', reason: 'host-off', offSince: offSince || link.offSince }
          : heartbeatStopped(link) ? { ...link, state: 'offline' } : link, response.status === 200 && body?.data != null);
        if (fixture === null && itemDetail(e) && e.link.state === 'offline' && e.viewer.device !== 'invalid') {
          await retryFailure(e);
          if (obsolete()) return discarded();
          settle(e);
          return emit(e);
        }
        clearFailure(e);
        if (older && backup) e.etag = null;
        else if (body?.data != null && !waitingOnData) delete e.publicFallback;
        if (itemDetail(e) && e.viewer.device === 'invalid') {
          forgetData(e);
          e.status = 403; e.error = ownerOnlyText;
        } else if (body?.data != null && (e.path !== ACCESS || response.status === 200) && !older &&
                   (!e.awaitingPairing || response.status === 200 && viewer && !body.error)) {
          if (comparable && livePage && !backward && !smoothRange(e.path) && !restricted(body.data)) keepNewerBlocks(body.data, held.data);
          e.manualReading = requested;
          if (viewer?.kind === 'public') sampleClock(e.path, restricted(body.data) ? null : readingAt({ ...e, data: body.data, at: body.at }));
          e.data = projectReadings(e, body.data); e.seq = body.seq; e.rev = body.rev; e.at = body.at; renewed = true;
          if (e.path === ACCESS) e.dataRead = id;
          if (description) {
            e.descriptionHash = descriptionHash;
            e.confirmedGroup = descriptionHash && backupAllowed() && fallbackFile?.last;
          }
          e.withdrawn = e.publicationRevoked = false;
          e.instance = instance;
          e.detailRules = detailRules; e.detailAudience = detailAudience;
          e.visitorAt = visitorAt; e.visitorGeneration = pagingGeneration;
          e.stale_after = body.stale_after; e.refresh_seconds = body.refresh_seconds; e.refresh_mode = body.refresh_mode;
          if (response.status === 200) {
            if (e.awaitingPairing) delete e.awaitingPairing;
            receivedReadingAt = readingAt(e, true);
          }
        } else if (older && !pairOlder && liveHome && overview(e) && sameViewer && !e.withdrawn &&
                   response.status === 200 && !body.error && !e.warming && !hostOff && body.seq > e.seq &&
                   Date.parse(body.at) < Date.parse(e.at) && body.data?.chats) {
          // 只交首页核对这一张卡，不改整份正文、版本、采时或条件请求标签。
          homeChats = { data: body.data.chats, at: body.at, seq: body.seq, visitorAt, current: currentChatReading(body.data, clockAt) };
        }
        e.fallbackNote = '';
        e.source = fixture === null ? 'net' : 'fixture';
        if (waitingOnData) markOld(e, true);
        else if (body && !older && !e.awaitingPairing && (e.path !== ACCESS || e.dataRead === id)) e.etag = e.status === 403 ? null : response.headers.get('ETag');
        if (renewed) rememberScreen(e);
        if (renewed && (e.previous || previousAt && recordKey(e) === previousMain)) {
          const part = e.previous && !previousAt;
          delete e.previous;
          if (previousAt && recordKey(e) === previousMain) setPreviousAt(null);
          else if (part && !previousParts() && typeof Event === 'function') window.dispatchEvent?.(new Event('live-previous'));
        }
        if (renewed && !visitor && !hostOff && response.status === 200) {
          keepReading(e, viewer);
          usePrevious(e, viewer);
        }
        if (renewed && fallbackFile?.directoryMissing && (fallbackFile.wait || homeCard(e)))
          fallbackFile.wait = keepHomeReads(connectionEntries().find(isMain), fallbackFile);
        // 页眉先失败、清单后成功，也按清单先到时的同一套规则判断。已判断连仍由主读口恢复。
        if (renewed && fallbackFile?.last && !fallbackFile.wait && ownerList(e) && keepListReads(fallbackFile)) fallbackFile.wait = true;
        // 备用先到时，真名单随后读到也能接回。已确认的断连仍由主读口恢复。
        if (renewed && liveRoute === '/live/chats' && e.path === 'chats' && fallbackFile?.last && !fallbackFile.wait) {
          if (waitingForChatList() && (e.viewer.kind === 'public' || e.data?.withdrawn || e.data?.board?.withdrawn)) {
            // 名单口实际给的是公开版，不能让先前收到的本人页头和统计混进来。
            if (e.viewer.kind === 'public') for (const item of connectionEntries()) {
              if (item.viewer.kind === 'owner') forgetData(item);
            }
            resetFallback();
          } else if (pairedChats(e) && e.viewer.kind === 'owner' && e.validatedLink?.state === 'online' &&
              latestConnection()?.state !== 'offline' && !e.warming && chatListAvailable(e.data)) {
            // 电脑已回在线名单，旧备用组上的关机标记不再决定接手。
            resetFallback();
          } else fallbackFile.wait = keepLiveReadings();
        }
      } else {
        if (bounded && response.status === 404 && itemDetail(e)) {
          if (body?.viewer) audience(e, body.viewer);
          forgetData(e);
        }
        failed(e, response.status, retriedGeneration && generationExpired(response, body) ? null : body, via, offSince);
        if (![401, 403, 404, 410].includes(response.status)) {
          const notListening = !site && fixture === null && e.resource === 'home' &&
            /^\/live(?:\/(?:index\.html)?)?$/.test(location.pathname) &&
            response.status === 502 && body?.error === 'preview_upstream_not_listening';
          await retryOrSettle(notListening);
          if (obsolete()) return discarded();
          const shown = emit(e);
          return retryDone({ ...shown, meta: { ...shown.meta, error: body?.error } });
        }
        clearFailure(e);
      }
      settle(e, waitingOnData);
      if (response.status === 304 || response.ok) {
        if (overview(e)) schedulePartialRetry(e);
        else if (liveHome) {
          const homeMain = connectionEntries().find(row => overview(row) && row.partialRetry);
          if (homeMain && !homePartialInfo(homeMain)) {
            clearPartialRetry(homeMain);
            if (homeMain.listeners.size) emit(homeMain);
          }
        }
      }
      const shown = emit(e, false, response.status === 304 || response.status === 200 && body?.data != null, homeChats);
      if (response.status === 304 || response.ok) mainConfirmed(e);
      // 首页丢弃倒退的回包后仍有旧正文，不能用旧正文替本次重读报成功。
      return retryDone({ ...shown, receivedReadingAt, emptyReading: response.ok && (body?.data == null || liveHome && shown.data !== body.data) });
    })().finally(() => {
      if (e.previewRead === id) delete e.previewRead;
      if (e.pending === request) e.pending = null;
      if (itemRetry && e.itemRetry === itemRetry) e.itemRetry = null;
    });
    return e.pending = request;
  }
  function missedBlocks(reads, result) {
    const failed = s => ![403, 410].includes(s.meta.status) && !s.meta.withdrawn &&
      (s.emptyReading || s.readFailed || s.warming || s.meta.status < 200 || s.meta.status >= 400 || missedReading(s.data) ||
        smoothDay(s.readingPath) && s.data?.stutters?.classified_read_error);
    const home = liveHome && reads.find(([e]) => overview(e));
    if (home) {
      const [, s] = home;
      const hidden = row => row?.withdrawn || s.viewer?.kind === 'public' && window.LiveUI?.visitorWholeHidden?.(row);
      const excluded = r => r && (r.meta.withdrawn || r.meta.publicationRevoked || [403, 410].includes(r.meta.status) || hidden(r.data));
      if (excluded(s)) { result.homeWithdrawn = true; return 0; }
      const sources = { computer: 'computer', needs: 'items', ledger: 'ledger', tasks: 'tasks' };
      const names = { computer: '电脑', needs: s.viewer?.kind === 'public' ? '等本人的事' : '等你的事', ledger: 'AI 账本',
        tasks: '计划任务', chats: 'AI 对话', agents: '智能体', automation: '自动任务', phone: '手机', backups: '备份', projects: '项目' };
      const same = reads.filter(([, r]) => r.viewer?.kind === s.viewer?.kind);
      const source = path => same.find(([e]) => e.resource === path)?.[1];
      const missed = r => r && !excluded(r) && (failed(r) || r.data.retained_at);
      const cards = [];
      for (const [key, name] of Object.entries(names)) {
        const row = s.data?.[key], early = source(sources[key]);
        if (hidden(row) || excluded(early)) continue;
        if (key === 'chats' && s.homeChats && (hidden(s.homeChats.data) || s.refreshParts?.some(p => p.changed))) continue;
        const main = !missed(s) && !missedReading(row) && !row.retained_at && (key !== 'tasks' || !missedReading(row.card));
        const alt = early && !missed(early) && (key !== 'tasks' || !missedReading(early.data.card) ||
          Object.hasOwn(early.data, 'readable_total') && Object.hasOwn(early.data, 'unreadable_total'));
        if (!main && !alt) cards.push(name);
        else if (key === 'computer' && missed(source(HARDWARE)) &&
            !['cpu', 'cpu-temp', 'memory', 'memory-total', 'memory-available'].every(id => (main ? row : early.data).metrics?.some(
              m => m.id === id && Number.isFinite(m.value) && !missedReading(m) && !m.stale && m.q !== 'stale' &&
                !['stale', 'unavailable'].includes(m.state)))) cards.push('电脑硬件');
        else if (key === 'needs' && same.some(([e, r]) => itemDetail(e) && missed(r))) cards.push('事项详情');
      }
      const all = cards.length === Object.keys(names).length && same.every(([, r]) => missed(r));
      const kept = all && (s.readFailed || s.emptyReading) &&
        Object.keys(names).some(key => !hidden(s.data?.[key]) && !missedReading(s.data?.[key]));
      if (cards.length) result.homeMiss = { cards, all, kept };
      return cards.length;
    }
    let missing = 0;
    const failedRoutes = new Set();
    for (const [e, s] of reads) {
      if (failed(s)) {
        const query = new URLSearchParams(e.query);
        query.delete('cursor'); query.delete('before');
        failedRoutes.add(e.resource + '?' + query);
        continue;
      }
      const d = s.data;
      if (['computer', 'phone'].includes(e.resource)) missing += (d?.groups || []).filter(missedReading).length;
      if (e.resource === 'computer/storage') missing += [d?.cleanup, d?.database, d?.ssd_writers]
        .filter(row => row && missedReading(row)).length + Number((d?.volumes || []).some(missedReading));
    }
    return missing + failedRoutes.size;
  }
  let refreshOnShow = 'resume';
  async function refresh(onlyDue, fresh = false, path) {
    if (fresh === 'manual') wakePolling();
    if (fresh === 'manual' || fresh === true && path !== ACCESS) edgeState = newEdgeState();
    if (pairing) return pairing.then(() => refresh(onlyDue, fresh, path));
    const resume = onlyDue === 'resume', polling = onlyDue === true || onlyDue === 'due';
    const online = onlyDue === 'online' || onlyDue === 'reconnect';
    if (polling && idlePage() || publicPaused && (polling || onlyDue === 'reconnect')) return { ok: false, at: null };
    // 写完后的快读、断网和恢复联网在后台合成一次，回前台再取。授权写后的指定读口照旧。
    if (document.hidden && !path && fresh !== 'manual') {
      if (online) refreshOnShow = 'online';
      else if (!polling && !resume && refreshOnShow !== 'online') refreshOnShow = false;
      return { ok: false, at: null };
    }
    if (!path && !publicPaused) window.showRestart?.refresh(fresh === 'manual');
    // 手动重读只更新订阅中的资源，旧请求的迟到回包和非订阅资源的旧断线不参与本轮；豁免同身份在途翻页请求。
    if (fresh && !path) for (const e of entries.values()) {
      if (e.listeners.size || e.pending && paged(e) && e.token === device()) continue;
      Object.assign(e, { stopped: true, readId: 0, pending: null, receivedAt: null });
      clearFailure(e); freshArrived(e); end(e);
    }
    const active = [...entries.values()].filter(e => !e.stopped
      && (fresh || !backingOff(e))
      && (!path || e.path === path && e.listeners.size)
      && (onlyDue !== 'due' || healthy(e) || e.token !== device())
      && (e.listeners.size || e.receivedAt != null && e.validatedLink?.state === 'offline')).map(e => {
      if (e.token === device()) return e;
      if (lastReading || fallbackFile?.last) resetFallback();
      const next = entry(e.resource, e.query);
      viewerKind = 'public'; viewerToken = '';
      e.stopped = true; e.readId = 0;
      forgetData(e); clearFailure(e); freshArrived(e); end(e);
      entries.delete(e.identity + ':' + e.path);
      if (e.listeners.size) next.stopped = false;
      for (const listener of e.listeners) { listener.entry = next; next.listeners.add(listener); }
      e.listeners.clear();
      emit(next);
      return next;
    });
    const replace = online ? 'online' : fresh;
    if (resume && fallbackFile?.last && active.some(isMain)) readLast(active.find(isMain));
    // 独立读口报暂停，恢复时仍向它确认，不向电脑另取已分组的正文。
    const probe = publicPaused && ((tableGroup || smoothKey) && !device() && !readingGroup(pausedEntry).keys.has(pausedEntry.path)
      ? entry(pausedEntry.resource, pausedEntry.query) : active[0] || !path && entry(pausedEntry.resource, pausedEntry.query));
    const states = probe ? [await read(probe, false, undefined, replace)] : [];
    if (publicPaused) return { ok: false, at: null };
    const due = (polling || resume) && !probe ? active.filter(e => pollDue(e, resume))
      : onlyDue === 'reconnect' ? active.filter(e => !e.freshAt || e.freshAt < offlineSince || e.failure)
      : active;
    const probed = probe && !states[0]?.probeOnly;
    if (!probed) states.length = 0;
    const requested = probed ? due.filter(e => e !== probe) : due;
    states.push(...await Promise.all(requested.map(e => {
      const request = read(e, e.requestedAt == null, undefined, replace);
      const retry = e.itemRetry;
      if (fresh !== 'manual' || !retry) return request;
      // 倒数中就提前这一笔；已经发出时直接等它。成功或终止沿用整轮的真实结果。
      retry.wake?.();
      return retry.result ||= Promise.race([request, new Promise(resolve => { retry.finish = resolve; })]);
    })));
    if (probe && !publicPaused) window.LiveUI?.publicPause?.(false, publicPauseText);
    const result = {
      ok: states.every(s => s.meta.status >= 200 && s.meta.status < 400),
      at: states.map(s => s.shownAt).filter(Boolean).sort().at(-1) || null
    };
    if (fresh === 'manual') {
      const attempts = (probed ? [probe, ...requested] : requested).map((e, i) => [e, states[i]]);
      const reads = attempts.filter(([e]) => e.listeners.size && !e.stopped);
      // 单件详情确认缺失就停止自动重读，这次手点仍须报缺。
      result.missed = missedBlocks(reads, result) + attempts.filter(([e, s]) => e.stopped && missingItem(e, s.meta.status, s.data)).length;
      // 只带回这次主读触发的分表结果，稍后轮询另有自己的那一份。
      result.parts = reads.flatMap(([, s]) => s.refreshParts || []);
      result.readings = reads.filter(([, s]) => s.receivedReadingAt)
        .map(([e, s]) => ({ path: e.path, at: s.receivedReadingAt }));
    }
    return result;
  }
  const refreshPath = (path, fresh = false) => refresh(false, fresh, path);
  function reconnectMain() {
    wakePolling();
    const active = connectionEntries(), main = active.find(e => isMain(e) && e.listeners.size);
    if (listPage && main?.resource === 'home' && !main.withdrawn && !main.publicationRevoked &&
        !confirmedHostOff && !heartbeatStopped(latestConnection()) && globalThis.navigator?.onLine !== false) {
      const list = active.find(pairedList);
      if (list) return Promise.all([refreshPath(main.path, true), refreshPath(list.path, 'manual')]).then(([result]) => result);
    }
    return main ? refreshPath(main.path, true) : refresh(false, true);
  }
  function watch(resource, query, callbacks) {
    if (pairing) {
      let subscription, stopped = false;
      pairing.then(() => { if (!stopped) subscription = watch(resource, query, callbacks); });
      return { stop() { stopped = true; subscription?.stop(); } };
    }
    const e = entry(resource, query), listener = { callbacks, version: undefined, entry: e };
    // 重新订阅时别再交付旧空对象，否则详情页会立即退订、丢掉即将返回的新正文。
    if (e.stopped && missingItem(e, e.status, e.data)) {
      forgetData(e);
      e.withdrawn = false; // 上次的 404 不应掩盖本次重读失败。
    }
    mainResource ||= resource;
    e.stopped = false;
    e.listeners.add(listener);
    // 临近视口的分组可能在上一批核准途中才订阅。等那一批交付后合并补读，不等原路超时。
    if (backupAllowed() && cloudPage(e) && directoryExtra(e) && !fallbackBlock(e.path)) Promise.resolve(lastReading).then(() => {
      if (!e.stopped && e.token === device() && backupAllowed() && directoryExtra(e) && !fallbackBlock(e.path)) readLast(e);
    });
    // 网页其余脚本还没到时，轻读口可能已答。主订阅就位后再把这笔确认交给旧数。
    if (openingCheck?.data && !previousViewer && recordKey(e) === previousMain) usePrevious(openingCheck, openingCheck.viewer);
    if (!document.hidden && !publicPaused && !(e === openingCheck && e.data)) read(e, true);
    if (e === openingCheck) openingCheck = null;
    if (previousOpen && !previousViewer && recordKey(e) === previousMain) usePrevious(e, e.viewer, true);
    attachPrevious(e);
    if (publicPaused || e.data !== null || e.previous || backupAllowed() && fallbackBlock(e.path)) emit(e);
    startPolling();
    return { stop() {
      const e = listener.entry;
      if (!e.listeners.delete(listener) || e.listeners.size) return;
      e.stopped = true;
      if (e.previous && !previousAt && !previousParts()) window.dispatchEvent(new Event('live-previous'));
      end(e);
      clearFailure(e);
      clearPartialRetry(e);
      if (![...entries.values()].some(item => item.listeners.size)) stopPolling();
      if (connectionOffline !== offline()) emit(e);
    } };
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return coverPrevious();
    wakePolling();
    // 页签回来时，让第一笔新发的轻读口重新确认。藏页前在路上的那笔不能叫出存下的数。
    if (document.documentElement.classList.contains('live-recheck')) return reloadPage();
    if (weeklyDue) { weeklyDue = false; releaseId(); }
    if (previousDb && !previousViewer && device()) {
      const check = connectionEntries().find(e => e.path === 'computer/hardware' || e.path === 'home?view=header');
      if (check && check.readId <= lastHiddenRead) read(check, false, undefined, true);
    }
    const catchUp = refreshOnShow;
    refreshOnShow = 'resume';
    if (mainResource === ACCESS && !currentEntries().some(backingOff))
      return refreshPath(ACCESS, !currentEntries().some(e => e.path === ACCESS && e.pending));
    return refresh(catchUp);
  });
  window.addEventListener?.('online', () => refresh('online'));
  window.addEventListener?.('storage', event => {
    if (event.key !== 'wly-cockpit-device' && event.key !== null) return;
    const token = device();
    // 后台不发请求。先撤下实际换掉的订阅，哪怕回前台时又换回原配对，也需重新确认。
    const changed = [...entries.values()].filter(e => e.token !== token);
    if (changed.some(e => e.listeners.size)) lastReading = null; // 留下已核准的公开备用，换配对前在途的回包作废。
    if (viewerToken !== token) { viewerKind = 'public'; viewerToken = ''; }
    for (const e of changed) {
      // 保留条件请求所需的版本，加载和失败从新一轮起算。真实断线仍等本轮回话确认恢复。
      if (e.withdrawn || e.publicationRevoked || e.viewer.device === 'invalid') forgetData(e);
      suspendReading(e);
      resetReadStatus(e);
      e.withdrawn = e.publicationRevoked = false;
      delete e.publicFallback;
      if (e.link?.state !== 'offline') e.link = { state: 'unknown', basis: 'browser' };
    }
    clearPrevious();
    if (document.hidden) {
      if (changed.some(e => e.listeners.size && isMain(e))) window.LiveView?.shown?.(null, false);
      for (const e of changed) if (e.listeners.size) emit(e);
    }
    refresh('resume');
  });
  function get(resource, query, card, fresh = false, partAt, options) {
    if (pairing) return pairing.then(() => get(resource, query, card, fresh, partAt, options));
    const e = entry(resource, query);
    if (backupAllowed() && paged(e) && isRecordVariant(e) && cloudPage(e)) return Promise.resolve(present(e));
    if (firstPage(e)?.publicFallback?.section) return Promise.resolve(present(e));
    if (publicPaused || backupAllowed() && (pairedChats(e) || pairedLedger(e)) &&
        (paged(e) || /^(?:chats|ledger)\//.test(e.resource))) return Promise.resolve(present(e));
    // 续页只复用与指定首批配套的正文和条件标签。未接入清单的另一批也不能拿来拦截同批回包。
    const basis = e.awaitingPairing || e;
    if (partAt && basis.data != null && basis.at !== partAt) forgetData(e);
    e.stopped = false;
    if (e.pending) opened.card(card);
    // 返回同一份页面时，已经在这份页面内存里的明细可先画；新建页面没有这份内存。
    const originSync = Boolean(options?.originSync);
    if (!options?.single && !fresh && !originSync && returning && e.data !== null && (fixture !== null || e.viewer.kind === 'owner')) { read(e, true, card); return Promise.resolve(present(e)); }
    // 没读到、又不是撤回或无权的：带上 again，本页主数据确认接通后它会完成，页面拿同一批次再取一次（M982）。
    // 手上留着上一次的数、这一次没读到（比如项目换代后重读改动记录失败）也算没读到，不然要等下一次换代才重读
    const settled = state => {
      const fresh = state.data != null && state.meta?.status >= 200 && state.meta.status < 400;
      if (options?.single || fresh || publicPaused || e.withdrawn || e.listeners.size || state.meta?.generationRetryFailed || [400, 401, 403, 404, 410].includes(state.meta?.status)) return state;
      return { ...state, again: new Promise(resolve => mainBack.push({ after: readSequence, entry: e, resolve })) };
    };
    if (!paged(e)) return read(e, true, card, fresh || originSync, options).then(settled);
    // 这一批没读到（连不上或服务出错）：隔 2 秒、5 秒自己再取，还不行才交回页面在那一处写“这一批没读到”（M553）
    return (async () => {
      // 本人归档换版可能重用相同游标，不能合并到上一版仍在路上的续页。
      const archive = fresh && e.resource === 'chats' && new URLSearchParams(e.query).get('state') === 'archived';
      let state = await read(e, true, card, originSync || archive, options);
      for (const wait of [2000, 5000]) {
        if (state.data != null && state.meta?.status >= 200 && state.meta.status < 400 || state.meta?.publicationRevoked ||
            state.discarded || e.retryExhausted || state.meta?.generationRetryFailed ||
            state.meta?.status >= 400 && state.meta.status < 500 && !transient4xx(state.meta.status) || e.stopped) break;
        const attempt = e.readId;
        options?.onPageRetry?.(state);
        const limited = limitedRead(e, state.meta?.status);
        await new Promise(resolve => later(resolve, limited ? limitDelay(e) : wait));
        if (document.hidden) await whenVisible();
        if ((limited || options?.onPageRetry || chatResource(e)) && e.readId !== attempt) break;
        if (publicPaused || e.stopped || e.token !== device()) break;
        state = await read(e, true, card, originSync, options);
      }
      return settled(state);
    })();
  }
  function afterReady(ready, callbacks) {
    // 请求和静态资源一起起跑。画面准备好时只交付每种通知的最新状态。
    let queued = new Map();
    ready.then(() => {
      const latest = queued;
      queued = null;
      for (const [name, args] of latest) callbacks[name](...args);
    });
    return Object.fromEntries(Object.entries(callbacks).map(([name, callback]) => [name, (...args) => {
      if (!queued) return callback(...args);
      queued.delete(name);
      queued.set(name, args);
    }]));
  }
  const antigravityOpenMessages = {
    antigravity_conversation_missing: ['Antigravity 找不到这段对话，请刷新实况。', 'Antigravity 还没有索引这段对话的项目，请稍后重试。'],
    antigravity_conversation_ambiguous: ['Antigravity 有同名对话，无法确认原对话。请在应用里选择。'],
    antigravity_open_busy: ['台式机正在打开另一段 Antigravity 对话，请稍后重试。'],
    antigravity_open_unavailable: [
      '台式机暂时无法打开 Antigravity 对话，请稍后重试。', '无法打开 Antigravity 对话，请在应用内搜索标题。',
      '台式机上的 Antigravity 桌面暂时不可用，请登录电脑后重试。', 'Antigravity 的“搜索会话”入口无法使用，请在应用里按 Ctrl+K 搜索。',
      'Antigravity 搜索里没有唯一对应的结果。请在应用里核对标题和项目。', 'Antigravity 没有确认已切到原对话，请在台式机上核对。',
    ],
  };
  async function open(itemId, target, href) {
    // 本机产物和事项共用打开接口；别名及其相对路径原样交回电脑。
    if (href && typeof href === 'object') ({ item_id: itemId, target } = href);
    if (typeof href === 'string' && /^(file:|[a-z]:[\\/]|\\\\)/i.test(href)) {
      let path = href;
      if (/^file:/i.test(href)) {
        try {
          path = decodeURIComponent(href.replace(/^file:\/\/\/(?=[a-z]:)/i, '').replace(/^file:\/\//i, '//'));
          path = path.replace(/\//g, '\\');
        } catch { /* 地址含无效转义时仍能复制原地址。 */ }
      }
      return { ok: false, text: '这是电脑上的文件', path };
    }
    if (fixture !== null) return { ok: false, text: '示意按钮；没有在电脑上打开' };
    const token = device();
    if (viewerKind !== 'owner') return { ok: false, text: '仅本人设备可以打开' };
    if (!token || token !== viewerToken) return { ok: false, text: site ? '请先连接电脑，再打开这项内容' : '本机预览不能打开电脑上的文件，请从正式实况打开' };
    if (!itemId || !target) return { ok: false, text: '没有可打开的目标，请重读后再试' };
    const antigravity = target === 'conversation' && /^antigravity:/i.test(itemId);
    const unconfirmed = { ok: false, text: '电脑还没确认打开结果，请先在电脑上核对' };
    try {
      const url = site ? 'https://mcp.wly0829.cn/computer-access/api/cockpit/open' : '/__computer/cockpit/open';
      const response = await fetch(url, { method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'X-Cockpit-Device': token },
        body: JSON.stringify({ item_id: itemId, target }), signal: AbortSignal.timeout(antigravity ? 18000 : 12000) });
      const body = await response.json().catch(() => null);
      if (response.status === 403) {
        viewerKind = 'public';
        const detail = body?.error === 'cockpit_owner_required'
          && currentEntries().find(e => e.token === token && e.resource === `items/${encodeURIComponent(itemId)}`);
        if (detail) {
          failed(detail, 403, body); clearFailure(detail); settle(detail); emit(detail);
        }
      }
      const antigravityError = typeof body?.error === 'string' && body.error.startsWith('antigravity_');
      const fixed = response.status === 503 && target === 'conversation' && antigravityError && antigravityOpenMessages[body.error];
      if (body?.completion_unknown === true || response.ok && body?.status !== 'pass' ||
          response.status >= 500 && !fixed && !(response.status === 503 && body?.error === 'cockpit_desktop_unavailable')) return unconfirmed;
      const text = fixed ? fixed.find(message => message === body.message?.replaceAll?.('主驾驶', '台式机')) || fixed[0]
        : !antigravity && !antigravityError && ![404, 503].includes(response.status) && typeof body?.message === 'string' && /[一-鿿]/.test(body.message) ? body.message : '';
      return { ok: response.ok, text: text || (response.ok ? '已在电脑上打开'
        : response.status === 403 ? '设备已失效，没打开，请重新连接电脑'
        : response.status === 404 ? '目标已不存在，没打开，请重读后再试'
        : response.status === 429 ? '点得太快了，没打开，稍后再试' : '电脑没打开，稍后再试') };
    } catch { return unconfirmed; }
  }
  const waitingForOwnerCheck = () => previousAt && (viewerKind !== 'owner' || viewerToken !== device());
  document.addEventListener('click', event => {
    if (waitingForOwnerCheck() && event.target.closest?.('[data-setting],.au-switch,.au-pausebtn,[data-owner-action]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  async function automationSetting(data) {
    await pairing;
    const token = publicView ? '' : device();
    const denied = { status: 'error', error: 'cockpit_owner_required' };
    if (waitingForOwnerCheck() && data?.operation !== 'access') return denied;
    if (fixture !== null || !token) {
      window.TrustModal?.show();
      return denied;
    }
    const url = site ? 'https://mcp.wly0829.cn/computer-access/api/cockpit/automation-settings' : '/__computer/cockpit/automation-settings';
    try {
      const response = await fetch(url, { method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'X-Cockpit-Device': token },
        body: JSON.stringify(data), signal: AbortSignal.timeout(12000) });
      const reply = await response.json();
      if (response.status === 403 && reply?.error === denied.error) {
        window.LiveView?.owner?.({ kind: 'public', device: 'invalid' });
        window.TrustModal?.show();
      }
      return response.status < 500 && reply?.status ? reply : { status: 'unknown' };
    } catch { return { status: 'unknown' }; }
  }
  const ownerWrites = new Map();
  // 提交编号也记在本机（30 分钟）：点完马上刷新、离开再回来，回到页面按同一次操作接着查；回过的结果一并记下，多选时先回来的几件不用再问（M945）
  const KEPT_WRITES = 'wly-live-owner-writes', KEEP_WRITES_MS = 1800000;
  function keptWrites() {
    try { const all = JSON.parse(localStorage.getItem(KEPT_WRITES) || '{}'), now = Date.now(); for (const [key, v] of Object.entries(all)) if (!(now - v?.at < KEEP_WRITES_MS)) delete all[key]; return all; }
    catch { return {}; }
  }
  function keepWrite(key, value) { try { const all = keptWrites(); all[key] = value; localStorage.setItem(KEPT_WRITES, JSON.stringify(all)); } catch { /* 存不下就只靠本页 */ } }
  async function sendOwnerAction(token, data, batch = false) {
    const base = site ? 'https://mcp.wly0829.cn/computer-access/api/cockpit/actions' : '/__computer/cockpit/actions';
    const url = batch ? `${base}/batch` : base;
    try {
      const response = await fetch(url, { method: 'POST', cache: 'no-store', credentials: site ? 'omit' : 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(site ? { 'X-Cockpit-Device': token } : opened.headers(token)) },
        // 后台忙时一笔要一分多钟才回（11-23 本人点的两笔 76、88 秒）：等足两分钟，别 15 秒就放弃再排一笔
        body: JSON.stringify(data), signal: AbortSignal.timeout(120000) });
      const result = await response.json();
      if (response.status === 403 && result?.error === 'cockpit_owner_required') {
        viewerKind = 'public';
        window.LiveView?.owner({ kind: 'public', device: 'invalid' });
      }
      if (response.status === 202 && data.action === 'reopen') return { ...result, status: 'waiting_undo' };
      if (response.status < 500 && result?.status) return result;
    } catch { /* 原请求可能已经写入，须按同一提交编号核对。 */ }
    return null;
  }
  // 只读查回执（后台 21be7a5c 起，主持 11-26 01:31）：按原提交编号查这台设备的那一笔，只查不写。
  // 查到回那张回执；同设备没有这笔回 { status: 'missing' }；没设备（403）、编号无效（400）、查询本身失败回 null，按还没确认算
  async function lookUpOwnerAction(token, idempotencyKey) {
    const url = (site ? 'https://mcp.wly0829.cn/computer-access/api/cockpit/actions/receipt' : '/__computer/cockpit/actions/receipt') + '?idempotency_key=' + encodeURIComponent(idempotencyKey);
    try {
      const response = await fetch(url, { method: 'GET', cache: 'no-store', credentials: site ? 'omit' : 'same-origin',
        headers: site ? { 'X-Cockpit-Device': token } : opened.headers(token), signal: AbortSignal.timeout(30000) });
      const result = await response.json().catch(() => null);
      if (response.status === 404 && result?.error === 'cockpit_action_missing') return { status: 'missing', error: 'cockpit_action_missing' };
      if (response.ok && result?.status) return result;
    } catch { /* 查不了就算还没确认 */ }
    return null;
  }
  // 回到页面接着查：按原提交编号只读查回这一笔，不发写请求。没有这笔先隔 5 秒再查一次（刚刷新时原请求可能还在路上）再下结论；
  // 后台已收下、还在写的，照办理回查的节奏接着查（前一分钟每 3 秒，之后每 15 秒，最多两分半）；查到结果记下，下回不再查
  const writeHasResult = result => result && !['waiting_undo', 'missing', 'unknown'].includes(result.status);
  const writeKey = (token, item, action) => JSON.stringify([token, item.id, item.item_version, action]);
  const unknownWrite = () => ({ status: 'unknown', message: '还没确认办理结果，稍后刷新可以看最新状态。' });
  function newOwnerWrite(item, action) {
    const idempotency_key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const data = { item_id: item.id, item_version: item.item_version, action, direct: true, idempotency_key };
    if (action === 'snooze') data.until = 'tomorrow_10';
    return { data, at: Date.now(), request: null };
  }
  async function checkKeptWrite(token, kept, accepted = null, onAccepted) {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), id = kept.data.idempotency_key;
    let result = accepted || await lookUpOwnerAction(token, id);
    if (result?.status === 'missing' && device() === token) { await wait(5000); result = await lookUpOwnerAction(token, id); }
    if (result?.status === 'waiting_undo') onAccepted?.();
    const started = Date.now();
    while (result?.status === 'waiting_undo' && device() === token && Date.now() - started < 150000) {
      await wait(Date.now() - started < 60000 ? 3000 : 15000);
      const read = await lookUpOwnerAction(token, id);
      if (read && read.status !== 'missing') result = read;
    }
    return result || unknownWrite();
  }
  // 浏览器自己断网时马上重读一次，立刻挂“连不上”（联网时的重读在上面 online 那一行）。
  globalThis.addEventListener?.('offline', () => { if (!publicPaused) refresh(false); });
  // 硬件小包（computer/hardware）并进页面已有的同名读数行：只在比原来新时换，缺数不盖、不补零；换了返回 true（M519）
  function mergeHardware(rows, metrics) {
    let changed = false;
    for (const m of Array.isArray(metrics) ? metrics : []) {
      const row = Array.isArray(rows) ? rows.find(r => r?.id === m?.id) : null, at = Date.parse(m?.at);
      if (!row || m.value == null || !Number.isFinite(at) || at <= (Date.parse(row.source_at ?? row.at) || 0)) continue;
      Object.assign(row, { value: m.value, at: m.at, q: 'ok', state: 'ok', refresh_seconds: m.refresh_seconds, stale_after: m.stale_after });
      if ('source_at' in row) row.source_at = m.at;
      if ('read_error' in row) row.read_error = false;
      if ('cached' in row) row.cached = false;
      for (const field of ['gap', 'stale', 'stale_text', 'refresh_error']) delete row[field];
      changed = true;
    }
    return changed;
  }
  // 页面上调 Live.refresh(false, true) 的只有页眉重读按钮；重连按钮和授权写完走内部的 true。
  const manualRefresh = (onlyDue, fresh = false, path) => refresh(onlyDue, fresh === true ? 'manual' : fresh, path);
  window.Live = { olderBlock, takesPriority, rememberTicker, previousAt: () => previousAt, previousParts, clearPrevious, release: () => currentRelease, reload: reloadPage, watch, refresh: manualRefresh, open, paired, offline, hostOff, offlineCardText, offlineLoading, fallbackResource, fallbackLoading, readRequest, automationSetting, upTo: shownUpTo, stamp, automaticResult, automaticTime, returningHome, clock, viewerKind: () => viewerKind,
    get, rateLimited, resumeOwner, refreshPath, reconnectMain, detailReadTime, readSequence: () => readSequence, afterReady, markOpened: opened.card, mergeHardware, readWait: READ_WAIT_MS,
    navigationAudience() {
      const main = connectionEntries().find(e => isMain(e) && e.listeners.size);
      const viewer = main && currentReading(main).viewer;
      return main && [main.identity, viewer.kind, viewer.device].join(':');
    },
    watchWeekly(listener) {
      if (fixture !== null) return;
      // 离开前的核版不能盖过返回后的一次。切换身份仍走原来的新文档。
      if (!weeklyListener) window.addEventListener('pagehide', () => { checkingRelease = null; });
      weeklyListener = listener;
      return weeklyKey;
    },
    readProjectRosterTogether: () => false,
    screenHistory, restartReading,
    copy(item, intent = 'ask') {
      if (intent === 'stop' && /^task-/.test(item.id)) {
        const name = String(item.name || item.title || '自动任务').replace(/\s+/g, ' ').slice(0, 90);
        return `请看实况任务 ${item.id}（${name}）：请说明怎么停、停了会影响什么，先不要停止。`;
      }
      const text = String(item.text || item.title || item.name || '').replace(/\s+/g, ' ').slice(0, 90).replace(/[。！？；]+$/, '');
      if (intent === 'done' && item.kind === 'choose') {
        const card = item.owner_source_id ? '事项原编号 ' + item.owner_source_id : '实况事项 ' + item.id;
        return card + (text ? '（' + text + '）' : '') + '。我的回答：____。请处理后按编号关卡，要我做什么直接问我。';
      }
      if (item.owner_source_id && ['done', 'decline', 'ask'].includes(intent)) {
        const heading = '事项原编号 ' + item.owner_source_id + (text ? '（' + text + '）' : '') + '。';
        // 问情况就是复制给 AI（本人 11-22 16:04）：带原编号，AI 能按编号查、按编号关
        if (intent === 'ask') return heading + '请说明这件事现在的情况；我已经办完的，请核实后按编号关卡；要我做什么直接问我。';
        if (intent === 'done') return heading + '我已办完，请核实后按编号关卡，要我做什么直接问我。';
        if (item.decline_followup) return heading + '这一项我不办了。后续请处理：' + item.decline_followup;
      }
      const ending = { ask: '请说明现在的情况。', done: '我已办完，请核实。',
        decline: '这次不办。', later: '稍后再办。' }[intent] || '请说明现在的情况。';
      return '请看实况 ' + item.id + '：' + (text ? text + '，' : '') + ending;
    },
    canOwnerAct(item) {
      const token = device();
      const rows = currentEntries().filter(row => row.listeners.size &&
        (itemKeys.includes(row.path) || liveHome && row.path === 'home' && (row.publicFallback?.data || row.data)?.needs));
      return (site || Boolean(lanBase)) && fixture === null && !publicView && !offline() &&
        viewerKind === 'owner' && !!token && token === viewerToken &&
        !rows.some(row => {
          if (!row.publicFallback?.section) return false;
          const data = row.publicFallback.data, list = row.path === 'home' ? data.needs : data;
          const items = list.items?.length ? list.items : list.waiting;
          return item && items?.some(it => it.id === item.id) || !rows.some(other => other.data && other.viewer.kind === 'owner');
        });
    },
    async applyOwnerItems(items, action, followReceipt = false, resume = false, onAccepted) {
      const saved = [], receipts = {};
      let pending = 0, unconfirmed = 0, message = '没有确认保存，请重读这件事。', error = '';
      for (const item of items) {
        const result = await window.Live.ownerAction(item, action, followReceipt, resume, onAccepted);
        receipts[item.id] = result;   // 后台回执原样带回（下去的时刻、几点再提醒），页面照它写
        if (result.status === 'applied') saved.push(item.id);
        else if (result.status === 'waiting_undo') pending++;
        else if (result.status === 'unknown') { unconfirmed++; message = result.message; }
        else if (result.error === 'cockpit_owner_required') { message = '不是可信设备'; error = result.error; }
        else { if (result.message) message = result.message; error = result.error || ''; }
      }
      return { saved, pending, unconfirmed, message, error, receipts };
    },
    async ownerBatch(plan, resume, onAccepted) {
      if (plan.some(({ item }) => !window.Live.canOwnerAct(item))) return Object.fromEntries(plan.map(({ item }) =>
        [item.id, { status: 'error', error: 'cockpit_owner_required', message: '不是可信设备' }]));
      const token = device(), kept = keptWrites(), actions = [];
      const writes = plan.map(({ item, action }) => {
        const key = writeKey(token, item, action);
        let write = kept[key];
        const send = !resume && (!write || write.result || write.missing);
        if (send) {
          write = write?.missing ? { data: write.data, at: Date.now() } : newOwnerWrite(item, action);
          actions.push(write.data);
          keepWrite(key, write);
        }
        return { id: item.id, action, key, send, write };
      });
      const response = actions.length ? await sendOwnerAction(token, { actions }, true) : null;
      const replies = new Map(Array.isArray(response?.results) ? response.results.map(result => [result.item_id, result]) : []);
      return Object.fromEntries(await Promise.all(writes.map(async ({ id, action, key, send, write }) => {
        if (!write) return [id, unknownWrite()];
        let result = send ? replies.get(id) || (response?.status === 'error' ? response : null) : write.result;
        if (+result?.http_status === 202) result = { ...result, status: 'waiting_undo' };
        if (send && action === 'reopen' && result?.status === 'applied') result = null;
        if (!result?.status || result.status === 'unknown' || result.status === 'waiting_undo') {
          result = await checkKeptWrite(token, write, result?.status === 'waiting_undo' ? result : null, onAccepted);
        }
        if (writeHasResult(result) || result.status === 'missing') {
          keepWrite(key, { data: write.data, at: write.at, ...(result.status === 'missing' ? { missing: true } : { result }) });
        }
        return [id, result];
      })));
    },
    async ownerAction(item, action, followReceipt = false, resume = false, onAccepted) {
      if (!window.Live.canOwnerAct(item)) return { status: 'error', error: 'cockpit_owner_required', message: '不是可信设备' };
      const token = device();
      const key = writeKey(token, item, action);
      let write = ownerWrites.get(key);
      // 刷新、返回或继续等同一次操作，只查原编号。即使该请求仍留在本页也不重发。
      if (resume) {
        const kept = keptWrites()[key] || write;
        if (!kept?.data) return unknownWrite();
        if (kept.result) return kept.result;
        const result = await checkKeptWrite(token, kept, null, onAccepted);
        if (writeHasResult(result)) { ownerWrites.delete(key); keepWrite(key, { data: kept.data, at: kept.at, result }); }
        return result;
      }
      if (!write) {
        const kept = keptWrites()[key];
        // 本人在页面上再点一次同一件：接着用刷新、离开前那一次的编号，后台按编号认出是同一笔，不会写两次
        if (kept?.data && !kept.result) ownerWrites.set(key, write = { data: kept.data, at: kept.at, request: null });
      }
      if (!write) {
        write = newOwnerWrite(item, action);
        ownerWrites.set(key, write);
        keepWrite(key, write);
      }
      write.request ||= (async () => {
        let result = await sendOwnerAction(token, write.data);
        if (action === 'reopen' && result?.status === 'applied') result = null;
        // 留在当前页等，也和刷新后一样只读查同一张回执。
        if (followReceipt && (!result || result.status === 'waiting_undo')) {
          result = await checkKeptWrite(token, write, result, onAccepted);
        } else if (!result && device() === token && window.Live.canOwnerAct()) {
          result = await sendOwnerAction(token, write.data);
        }
        write.request = null;
        if (writeHasResult(result)) { ownerWrites.delete(key); keepWrite(key, { data: write.data, at: write.at, result }); }
        return result || (followReceipt ? unknownWrite() : { status: 'unknown', message: '还没确认结果，再点一次可继续核对。' });
      })();
      return write.request;
    }
  };
})();
