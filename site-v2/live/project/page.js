// 实况第二层：一个项目（/live/project/?id=…）。47 个项目共用这一套排版，每个项目自己的底色（layout.js 分色）。
// 页头：名字＋日用/偶用/冻结＋（项目介绍、问情况）；一行“最近改动 ｜ 一句话说明”，最近改动写了什么、近 7 天影响改动、有多大收在“详情 ›”。
// 页头下一条关键数字：代表数、近 7 天影响改动、名下任务/技能、AI 手上、等你的、最近产物、有多大；能点的点进下一页。
// 下面两栏卡片：项目自己声明的一段一张卡（同一段的数、逐项清单那几行、图合在一张里），另有最近产物（#artifacts）、技能使用、更多数据；
// 卡右上角“看全部 ›”（去逐项明细或原地展开）；两栏按卡的高度摆齐；没有的块不出卡。
// 每个读数只露读数和一句解释，口径、截止时刻这些合进卡底的“说明”收起来。
// 数只从 Live 来：projects/<id>、projects/<id>/artifacts；缺数标待补，不能当作 0。
(async () => {
  'use strict';
  const titleText = (value, fallback) => {
    const reading = U.fieldText(value, projectViewer);
    // 先认结构标记，再认占位字（“〈哪一样〉仅本人可见”，和旧的两种写法）。
    const hidden = value?.hidden || value?.hidden_block || projectViewer === 'public' && (value?.visibility === 'owner' || value?.public === 'owner');
    return hidden || /(?:仅本人可见|可信设备可见|正在换说法)$/.test(reading) ? fallback : reading;
  };
  const marker = (v, kind, name = '内容') => v && (v.hidden || v.visibility || v.public || v.rewrite) ? window.LiveUI.fieldHtml({ text: kind === 'owner' ? '' : undefined, hidden: kind !== 'owner' && (v.hidden || v.visibility === 'owner' || v.public === 'owner'), visibility: v.visibility, public: v.public, rewrite: v.rewrite, hidden_what: v.hidden_what }, { name, kind }) : '';
  const isStale = data => data?.stale === true || data?.q === 'stale' || data?.state === 'stale';
  function staleText(data, at, now = Date.now()) {
    return cutoffDates(window.LiveUI.staleText(data, at || data?.at, now));
  }
  function showRefreshCutoff(el, state, format = stamp) {
    const data = state.data, shown = data?.source_at ?? state.shownAt ?? data?.at ?? state.meta?.at;
    const cutoff = data && state.fallbackNote && Number.isFinite(Date.parse(shown)) && !staleText(data, shown)
      ? `数据截至 ${format(shown, data.at_precision)}` : '';
    U.blockNote(el, { fallbackNote: cutoff });
  }
  const U = window.LiveUI;
  const Light = window.LiveLight;
  const { esc, sp } = U;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const artifactResource = `projects/${encodeURIComponent(id)}/artifacts`;
  const opensWithArtifacts = id === 'localocr' || id === 'chineseasr';
  // 先发原来的首读。专用脚本到了再交正文，正文确认项目后再交成品。
  function startReading(resource) {
    let callbacks, release;
    const ready = new Promise(resolve => { release = resolve; });
    const subscription = window.Live.watch(resource, null, window.Live.afterReady(ready, {
      data: (data, meta) => callbacks.data(data, meta),
      link: state => callbacks.link(state),
    }));
    return { subscription, show(handlers) { callbacks = handlers; release(); } };
  }
  const openingProject = id && startReading(`projects/${encodeURIComponent(id)}`);
  let openingArtifacts = opensWithArtifacts && startReading(artifactResource);
  if (openingArtifacts) openingArtifacts.read = window.Live.get(artifactResource);
  window.LiveProjectLook.load(); // 提前取共用封面表，专用脚本可以在这份缓存上补自己的封面。
  const covers = fetch('/live/project/cover-links.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  // 完整的资源字面量由发布器换成各自带指纹的 OSS 地址。未知项目只画通用卡。
  function projectAssets(id) {
    const pair = (js, css) => ({ js: [js], css: css ? [css] : [] });
    const equipment = pair('/live/project/equipment.js', '/live/project/equipment.css');
    const precise = pair('/live/project/precise-projects.js', '/live/project/precise-projects.css');
    const personal = pair('/live/project/personal-projects.js', '/live/project/personal-projects.css');
    const backup = pair('/live/project/backup-and-launcher.js', '/live/project/backup-and-launcher.css');
    const key = projectLookKey(id);
    if (['29235cca', '24291b7f'].includes(key)) return {
      js: [...backup.js, '/live/project/frost.js'], css: [...backup.css, '/live/project/frost.css']
    };
    if (key === 'baeb8045') return pair('/live/project/memory-materials.js', '/live/project/memory-materials.css');
    const pages = {
      pcconfig: pair('/live/project/pcconfig.js', '/live/project/pcconfig.css'),
      agents: pair('/live/project/agents.js', '/live/project/agents.css'),
      'pc-panel-hub': pair('/live/project/pc-panel-hub.js', '/live/project/pc-panel-hub.css'),
      'video-scaffold': pair('/live/project/film-project.js', '/live/project/film-project.css'),
      'public-project-private-backup': pair('/live/project/companion.js', '/live/project/companion.css'),
      'work-delivery-copilot': pair('/live/project/copilot.js', '/live/project/copilot.css'),
      'personal-media': pair('/live/project/media.js', '/live/project/media.css'),
      'personal-finance': pair('/live/project/finance.js', '/live/project/finance.css'),
      'daily-preferences': pair('/live/project/manual.js', '/live/project/manual.css'),
      timeaudit: pair('/live/project/timeaudit.js', '/live/project/timeaudit.css'),
      'phone-collector': pair('/live/project/phone.js', '/live/project/phone.css'),
      'personal-health': pair('/live/project/health.js', '/live/project/health.css'),
      'personal-materials': pair('/live/project/materials.js', '/live/project/materials.css'),
      'personal-formal-documents': pair('/live/project/formal-docs.js', '/live/project/formal-docs.css'),
      'career-development': pair('/live/project/career.js', '/live/project/career.css'),
      wechatdirect: pair('/live/project/wechat.js', '/live/project/wechat.css'),
      'wly0829.cn': pair('/live/project/site-readings.js'), // 脚本自带样式入口
      'devconfig-backup': backup, 'codex-memory': backup, 'ai-cli-profile-manager': backup,
      'steam-millennium-config-backup': personal, 'emerald-veil': personal, wlyaaaaa: personal, 'typora-theme-pack': personal,
      passwordcenter: precise, key: precise, 'vault-tool': precise,
      chineseasr: equipment, localocr: equipment, proxyclean: equipment, 'sunshine-remote-streaming': equipment,
    };
    return Object.hasOwn(pages, id) ? pages[id] : null;
  }
  const plugin = projectAssets(id);
  if (plugin) {
    const styles = plugin.css.map(href => new Promise(resolve => {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
      link.onload = link.onerror = resolve;
      document.head.append(link);
    }));
    await Promise.all([...styles, ...plugin.js.map(script => import(script).catch(error => console.warn(error.message)))]);
  }
  const previews = JSON.parse($('project-preview')?.textContent || '{}').images;
  const interfaceProjects = new Set(['passwordcenter', 'proxyclean', 'pcconfig', 'pc-panel-hub', 'video-scaffold', 'localocr', 'ai-cli-profile-manager', 'wly0829.cn', 'agents', 'chineseasr']);
  let interfaceLoad;
  // 个别项目自己的几块（账房先生：finance.js）：adapt 改这一页的数据，strip 加关键数字第一格，board 加卡
  const reserved = Object.hasOwn(Object.prototype, id) || id === 'frozenArchive';
  if (!reserved) window.ProjectPages?.frozenArchive?.register(id);
  const custom = !reserved && window.ProjectPages?.[id] || null;
  const artifactVersion = id === 'agents' && /^E\d+$/.test(params.get('artifact') || '') && params.get('artifact');
  function projectLookKey(id) {
    let hash = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(id || '')) hash = Math.imul(hash ^ byte, 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, '0');
  }
  function applyProjectLook(hero, id, looks) {
    const key = projectLookKey(id), look = looks[key] || (typeof window === 'object' ? window.LiveProjectLook?.of(id, looks) : null);
    hero.dataset.frozen = String(look?.frozen === true);
    hero.dataset.pic = custom?.pictureSide || (look?.layout === 'left' ? 'left' : 'right');
    hero.toggleAttribute('data-wide', look?.layout === 'wide');
    if (look) { hero.dataset.look = key; hero.style.setProperty('--pj-glow-a', look.glow[0]); hero.style.setProperty('--pj-glow-b', look.glow[1]); }
    else { delete hero.dataset.look; hero.style.removeProperty('--pj-glow-a'); hero.style.removeProperty('--pj-glow-b'); }
    hero.toggleAttribute('data-full-art', !!look?.hero);
    for (const img of hero.querySelectorAll('.card__pic img, .card__tint')) {
      if (look?.hero && img.classList.contains('card__tint')) img.removeAttribute('src');
      else img.src = look?.hero || look?.img || '/live/img/projects.webp';
    }
  }
  // 这一页的底色：这个项目自己的两色（共用小件 LiveProjectLook：looks.json 的 glow，没登记的按项目固定分）；冻结的项目颜色收一点
  function paintTone(lookMap) {
    const look = window.LiveProjectLook?.of(id, lookMap || {});
    if (!look) return;
    window.LiveProjectLook.paint(document.documentElement, look);
    if (look.frozen) document.body.classList.add('pj-frozen');
    requestAnimationFrame(() => document.body.classList.add('pj-toned'));
  }
  // 站内地址带上 ?fixture（锚点留在最后）
  const route = (href) => {
    if (!params.has('fixture') || !href.startsWith('/live/')) return href;
    const [path, hash = ''] = href.split('#');
    return `${path}${path.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}${hash ? `#${hash}` : ''}`;
  };
  const enc = encodeURIComponent;
  const { missing, setMainRead, readingHtml, readingLine, readingStatus: missingText, retryStatus } = window.ProjectAdditions;
  const missingMetric = (m = {}) => !U.offline?.() && m.q === 'warming' ? U.waitWord : !U.offline?.() && m.read_error && m.refresh_seconds > 0 && m.nextAt ? U.againWord : missing(U.fieldText(m.unknown_text || m.gap, projectViewer), m.nextAt ? { nextAt: m.nextAt, readFailed: !!m.read_error } : undefined);
  const metricMissingHtml = (m, text = missingMetric(m)) => readingHtml(text === U.againWord ? retryStatus(m.nextAt) : text);
  function projectStatus(row, options) {
    if (['gray', 'off'].includes(row.level) && !row.why && !row.stale_text) {
      const at = row.read_error ? row.last_success_at || row.source_at : row.source_at || row.at;
      const cutoff = at && staleText({ ...row, stale: true }, at);
      if (row.read_error || !cutoff) {
        const why = U.isReadingCutoff(row.text) ? row.text : cutoff || missingMetric(row);
        const status = U.status({ ...row, why }, options);
        if (why === U.waitWord || why === U.againWord) status.note = status.note.replace(why, metricMissingHtml(row, why));
        return status;
      }
    }
    return U.status(row, options);
  }
  // Live 用同一个 live_missing 回应无该项目和访客不可发现的项目。
  const projectNotFound = meta => meta?.viewer?.kind === 'public' && meta.status === 404 && meta.withdrawn;
  function missingProject(state) {
    if (projectNotFound(state?.meta)) return '没有找到这个项目。';
    if (state?.meta?.viewer?.kind === 'public' && state.meta.status === 403) return { visibility: 'owner', hidden_what: '此项目的实况' };
    return missingText(state);
  }

  const hero = $('pj-hero');
  let coverLinks, applyLook;
  // 画和链接各自补到当前项目，不能拖住已到的读数，也不为找不到的项目套上专用外观。
  window.LiveProjectLook.load().then(lookMap => {
    applyLook = () => {
      applyProjectLook(hero, id, lookMap);
      paintTone(lookMap);
      applyLook = null;
    };
    if (proj) applyLook();
  });
  covers.then(links => {
    coverLinks = links;
    if (proj && !first) renderHeroActs(proj);
  });
  // 页头的几块在卡里；关键数字那一条在卡下面
  const part = (name) => hero.querySelector(`[data-part="${name}"]`) || document.querySelector(`[data-part="${name}"]`);
  U.fold(part('detail'), part('factsbox'));
  const notices = $('notices'), emptyHero = document.createElement('p'); emptyHero.className = 'pj-note'; emptyHero.hidden = true; hero.before(emptyHero);
  const main = $('pj-main'), side = $('pj-side'), board = $('pj-board');
  Light.add(hero);

  const back = document.querySelector('[data-back]');
  const from = new URL(document.referrer || '/', location.href);
  const fromList = from.origin === location.origin && /^\/live\/projects\/(?:index\.html)?$/.test(from.pathname);
  back.href = fromList ? from.pathname + from.search + from.hash : route(back.getAttribute('href'));
  back.addEventListener('click', U.restoreBack);

  // —— 数怎么写 ——
  const num = (n) => (typeof n === 'number' ? n.toLocaleString('zh-CN', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 1 }) : sp(String(n)));
  // 有多大：一万以上写“万”（154 万字、9.7 万行），以下照写（3,200 字）
  function big(n, unit) {
    if (n == null) return '';
    if (n < 1e4 || custom?.exactSize) return `${num(n)} ${unit}`;
    const v = n / 1e4;
    return `${num(v >= 100 ? Math.round(v) : +v.toFixed(1))} 万${unit}`;
  }
  function dateOnly(at, now = Date.now()) {
    if (!/^\d{4}-\d\d-\d\d$/.test(at || '')) return '';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    const days = (Date.parse(today) - Date.parse(at)) / 86400000;
    return days === 0 ? '今天' : days === 1 ? '昨天' : days > 0 ? `${days} 天前` : `${-days} 天后`;
  }
  const historyYear = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' });
  function stamp(at, precision) {
    if (!at) return '';
    const year = historyYear.format(Date.now());
    if (precision === 'date') at = at.slice(0, 10);
    if (/^\d{4}-\d\d-\d\d$/.test(at)) return at.startsWith(`${year}-`) ? at.slice(5) : at;
    const fields = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(at) ? at : `${at}+08:00`)).map(p => [p.type, p.value]));
    return `${fields.year === year ? '' : fields.year + '-'}${fields.month}-${fields.day} ${fields.hour}:${fields.minute}`;
  }
  const shortDate = stamp;
  // 照本人定的写法写成“11月26日 13:30”（只给了日期的只写日期）
  const dayStamp = (at, precision) => stamp(at, precision).replace(/^(?:(\d{4})-)?(\d\d)-(\d\d)/, (_, y, m, d) => `${y ? `${y}年` : ''}${+m}月${+d}日`);
  const cutoffDates = text => text.replace(/(数据截[止至]|记录截至)(\s+)(?:(\d{4})-)?(\d\d)-(\d\d)/g,
    (_, label, space, year, month, day) => `${label.replace('截止', '截至')}${space}${year ? `${year}年` : ''}${+month}月${+day}日`);
  const historyStamp = dayStamp;
  const isStamp = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d(?:T|$)/.test(v);
  // 读数句子里夹着的机器时刻（2026-11-17T15:47:23.82+08:00）按北京时间写成“11-17 15:47”
  const isoText = t => typeof t === 'string' ? t.replace(/\b\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?/g, x => { const at = /(?:Z|[+-]\d\d:\d\d)$/.test(x) ? x : `${x}+08:00`; return Number.isFinite(Date.parse(at)) ? stamp(x) : x; }) : t;
  const metricText = v => sp(sp(v).replace(/\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?/g, stamp).replaceAll('登记', '记录'));
  // 后台有几项口径只给了一个内部代号（我的说明书“说明”点开那几句），换成人话
  const SCOPE_WORDS = { 现行主题卡: '只算现在在用的认识，退役的旧认识不算', 现有记录: '按库里现在留着的记录算' };
  const metricNote = v => metricText(typeof v === 'string' && Object.hasOwn(SCOPE_WORDS, v.trim()) ? SCOPE_WORDS[v.trim()] : v);
  // 公开版：名字能公开的那一行留在原位，数的位置写“仅本人可见”；名字本身就露私事的，后端不给这一行、只给个数（段的 hidden），
  // 段尾统一显示“另有 N 项仅本人可见”。只放宽，不在前端再藏别的。
  const lower = (m, key) => (m?.lower_bound === true || m?.at_least === true || m?.isPartial === true || m?.value?.lower_bound === true || m?.value?.at_least === true || m?.value?.isPartial === true) || m?.q === 'partial' && (!Array.isArray(m.partial) || m.partial.includes(key));
  const isPrivate = (m) => m.private === true || ((m.public === 'owner' || m.visibility === 'owner') && m.value == null && (m.text == null || /(?:仅本人可见|可信设备可见)$/.test(m.text)));
  const hideZero = (m) => m.hide_zero && !isPrivate(m) && !lower(m, m.count != null ? 'count' : 'value') && (m.value === 0 || m.count === 0);
  const hasValue = m => !!cardReading(m) || !!window.ProjectAdditions?.structuredMetric(m, stamp, projectViewer) || m.count != null || isPrivate(m) || m.rewrite === 'pending' || m.text != null || (m.value && typeof m.value === 'object' ? m.value.hidden || m.value.rewrite === 'pending' || m.value.text != null || m.value.count != null || m.value.value != null : m.value != null);
  const restricted = v => v?.hidden || v?.hidden_block || v?.visibility === 'pending' || v?.rewrite === 'pending' || projectViewer === 'public' && (v?.visibility === 'owner' || v?.public === 'owner');
  const hookEvents = { UserPromptSubmit: '发消息后', SessionStart: '新开对话时', PreToolUse: '工具运行前', PostToolUse: '工具运行后' };
  const agentsTimed = m => id === 'agents' && ['hook_prompt', 'hook_session', 'hook_tools', 'hook_errors', 'quotes_recent'].includes(m.id);
  // 原话存档：滚动窗口的终点是最后一条原话存进来的时刻，过了几个钟头再叫“近 24 小时”不对；写成“到 X 为止的 24 小时”（M769）
  function quotesWindow(m, source) {
    const end = m.window_as_of || m.source_at || m.at, d1 = source?.[1], d7 = source?.[7];
    if (!end || !Number.isFinite(Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(end) ? end : `${end}+08:00`)) || !Number.isFinite(d1) && !Number.isFinite(d7)) return '';
    return `到 ${stamp(end)} 为止：${[Number.isFinite(d1) && `24 小时 ${num(d1)} 条`, Number.isFinite(d7) && `7 天 ${num(d7)} 条`].filter(Boolean).join('，')}`;
  }
  function cardReading(m) {
    if (!agentsTimed(m)) return null;
    const source = m.value && typeof m.value === 'object' ? m.value : m;
    if (restricted(m) || restricted(source)) return restricted(m) ? m : source;
    const raw = source.text ?? m.text;
    const dated = typeof raw === 'string' && /^截至/.test(raw), quote = dated ? raw : m.window_text ?? raw;
    const text = m.id === 'quotes_recent'
      ? quotesWindow(m, source) || (typeof quote === 'string' ? quote.replace(/\d{4,}(?=\s*条)/g, n => num(+n)) : quote ?? [7, 1].filter(n => Number.isFinite(source[n])).map(n => `近 ${n === 7 ? '7 天' : '24 小时'} ${num(source[n])} 条`).join(' · '))
      : dated ? raw
      : m.summary_zh ?? source.summary_zh ?? (typeof raw === 'string' ? raw.replace(/\b(UserPromptSubmit|SessionStart|PreToolUse|PostToolUse)\b/g, word => hookEvents[word]) : raw);
    return text && typeof text === 'object' ? text : text ? { ...source, value: undefined, text } : null;
  }
  // 一个数：大号的数和小号的单位分开；接口给了现成的文字（“一般 0.4 秒、慢时 2.1 秒”）就照写
  function rawValue(m) {
    // 项目页访客版照 VT1 保留 ••••，原位紫签写明哪项读数仅本人可见。
    if (isPrivate(m) && projectViewer === 'public') return { html: `<span class="pj-dots">••••</span>${U.hiddenReadingTag(m.hidden_what || m.value?.hidden_what || U.fieldText(m.label, projectViewer) || '这项读数', projectViewer)}`, plain: '••••', long: false };
    if (isPrivate(m)) return { html: `<span class="pj-none">${marker({ visibility: 'owner' }, projectViewer, m.hidden_what || '这项读数')}</span>`, plain: '', long: false };
    if (id === 'daily-preferences' && m.id === 'cards-notice' && !restricted(m) &&
        (m.text ?? m.value) === '逐项认识可展开查看') {
      return rawValue({ ...m, value: null, text: '点各类右侧的「明细」进入对应页面' });
    }
    const special = window.ProjectAdditions?.lowerBoundValue(m) || window.ProjectAdditions?.timestampObject(m, stamp) || window.ProjectAdditions?.structuredMetric(m, stamp, projectViewer)
      || window.ProjectAdditions?.rulesLengthReading?.(m);
    if (special) return { html: `<span class="pj-text">${keepWords(esc(special))}</span>`, plain: special, long: true };
    if (m.rewrite === 'pending' && m.count == null && m.value == null && m.text == null || m.value?.hidden || m.value?.rewrite === 'pending' && m.value.count == null && !m.value.text) { const text = metricText(m.value && typeof m.value === 'object' ? m.value : m); return { html: `<span class="pj-text">${U.fieldHtml(m.value && typeof m.value === 'object' ? m.value : m, { name: '项目读数', kind: projectViewer })}</span>`, plain: text, long: true }; }
    const reading = cardReading(m);
    if (reading) return { html: `<span class="pj-text">${keepWords(U.fieldHtml(reading, { name: '项目读数', kind: projectViewer }))}</span>`, plain: U.fieldText(reading, projectViewer), long: true };
    // 读数本身是个时刻（“画面更新于”这类）：用后端给的那句（“07-28 05:51”），没给就按北京时间写，不露机器格式
    if (isStamp(m.value) && (m.text != null || Number.isFinite(Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(m.value) || m.value.length === 10 ? m.value : `${m.value}+08:00`)))) return rawValue({ ...m, value: null, text: m.text ?? stamp(m.value) });
    if (m.text != null || m.value?.text != null || isStamp(m.value)) { const text = isoText(metricText(m.text ?? m.value?.text ?? m.value)); return { html: `<span class="${U.isMissingText(text) ? 'pj-none' : 'pj-text'}">${keepWords(isoText(U.fieldHtml(m.value && typeof m.value === 'object' ? m.value : m, { name: '项目读数', kind: projectViewer })))}</span>`, plain: text, long: [...text].length > 12 }; }
    if (m.count != null) {
      const n = num(m.count), unit = m.section ? window.ProjectAdditions.metricCountUnit(m, m.count) : '项';
      return { html: `<b>${esc(n)}</b><small>${esc(unit)}</small>`, plain: `${n} ${unit}`, long: false };
    }
    if (m.value && typeof m.value === 'object') {
      const scalar = m.value.text ?? m.value.count ?? m.value.value;
      if (typeof scalar === 'number' || typeof scalar === 'string') return rawValue({ ...m, value: scalar, text: null });
      const source = { ...m, ...m.value }, missing = missingMetric(source); return { html: `<span class="pj-none">${metricMissingHtml(source, missing)}</span>`, plain: missing === '待补读数' ? missing : '', long: false };
    }
    if (m.value == null) return { html: `<span class="pj-none">${metricMissingHtml(m)}</span>`, plain: '', long: false };
    if (['bytes', 'B', '字节'].includes(m.unit)) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB'], power = m.value ? Math.min(4, Math.max(0, Math.floor(Math.log2(Math.abs(m.value)) / 10))) : 3;
      const n = num(m.value / 1024 ** power), unit = units[power];
      return { html: `<b>${esc(n)}</b><small>${unit}</small>`, plain: `${n} ${unit}`, long: false };
    }
    const seconds = ['ms', '毫秒'].includes(m.unit) && Math.abs(m.value) >= 1000;
    const n = num(seconds ? m.value / 1000 : m.value), u = seconds ? '秒' : m.unit || '';
    return { html: `<b>${esc(n)}</b>${u ? `<small${u === '%' ? ' class="is-tight"' : ''}>${esc(u)}</small>` : ''}`, plain: `${n}${u && u !== '%' ? ' ' : ''}${u}`, long: false };
  }
  function value(m) {
    const v = rawValue(m), field = m.count != null ? 'count' : 'value';
    if (!isPrivate(m) && lower(m, field) && (typeof m[field] === 'number' || m.lower_bound || m.value?.lower_bound) && !v.plain.startsWith('至少') && !v.plain.startsWith('不到')) {
      v.html = `<small class="pj-atleast">至少</small>${v.html}`; v.plain = `至少 ${v.plain}`;
    }
    return v;
  }
  // 数下面的小字：旧读数统一写截止，静态数带测量日期。
  // mark 是仅本人可见、换了说法这类标记；lead 是“一句解释”（接口的 note）；all 是全部小字（卡里只露 lead，其余收进“说明”）。
  function subPieces(m) {
    const note = m.note && metricNote(m.note), html = v => U.fieldHtml(v, { name: '读数说明', kind: projectViewer });
    const windowAt = agentsTimed(m) && !restricted(m) && !restricted(m.value) && (m.window_as_of || m.source_at || m.at);
    // 原话存档的读数里已经写了“到 X 为止”，没旧就不再补一句“数据截至 X”
    const windowed = m.id === 'quotes_recent' && windowAt && !isStale(m) && !!quotesWindow(m, m.value && typeof m.value === 'object' ? m.value : m);
    const windowDate = windowAt && stamp(windowAt), lead = /此后未更新/.test(note || '') ? note
      : windowDate && !windowed ? `数据截至 ${windowDate}${isStale(m) ? '，此后未更新' : ''}` : note;
    const gap = m.value?.gap || m.gap;
    const pieces = [m.checked_at && `最近检查成功 ${stamp(m.checked_at)}`, typeof m.scope === 'string' && metricNote(m.scope), note, id === 'agents' && m.id === 'release' && m.at && `${stamp(m.at)} 生效`, gap && (!windowDate || !metricNote(gap).includes(windowDate)) && gap, !windowAt && staleText(m, m.at), !windowAt && m.mode === 'static' && !isStale(m) && !U.offline?.() && m.at && `${shortDate(m.at)} 取的`];
    // 后台在这一项上标了 visitor_labels（整项 '$' 或读数字段）的，本人版在读数下面挂“访客看不到／对外换了说法”，访客版只挂后一种（M930）
    const labeled = U.visitorLabel(m, ['$', 'text', 'value'], m.hidden_what || '这项读数', projectViewer);
    return { mark: (!isPrivate(m) && marker(m, projectViewer, m.hidden_what || '这项读数')) || labeled || '', lead: lead ? U.labeledHtml(m, 'note', '这项读数的说明', projectViewer, html(lead)) : '', all: [...new Set(pieces.filter(Boolean).map(piece => {
      const key = piece === note ? 'note' : piece === gap ? 'gap' : m.scope && piece === metricNote(m.scope) ? 'scope' : '';
      return key ? U.labeledHtml(m, key, key === 'gap' ? '读数缺失的原因' : '这项读数的说明', projectViewer, html(piece)) : html(piece);
    }))] };
  }
  function sub(m) {
    const p = subPieces(m);
    return [p.mark, ...p.all].filter(Boolean).join(' · ');
  }
  const subText = text => {
    const pieces = String(text).split(/(<button\b[^>]*>[\s\S]*?<\/button>|<span\b[^>]*>[^<]*<\/span>)/g);
    return `<span class="pj-note-piece">${pieces.map((part, i) => i % 2 ? part : part.replaceAll(' · ', ' </span><span class="pj-note-piece">· ').replace(/\d+(?:[.,]\d+)*[ \t]*(?:[GMKT]?B(?:\/s)?|kWh|ms|FPS|GHz|MHz|W|%|℃|°C|小时|分钟|秒|分|天|个月|年|个|件|项|次|份|台|条)(?:前|后)?[。，、；：）]?/g, '<span class="pj-unit">$&</span>')).join('')}</span>`;
  };
  const attention = it => ['waiting', 'pending'].includes(it.state) || ['waiting', 'pending', '在等'].includes(it.state_text);
  const recordKey = it => it.id || it.name || it.label || it.text;
  const records = (section, attention = false) => route(`/live/records/?project=${enc(id)}&section=${enc(section)}${attention ? '&attention=1' : ''}`);
  function recordSection(field) {
    const section = typeof field === 'string' ? field : field?.value;
    return typeof section === 'string' && U.fieldText(field, projectViewer) === section ? section : '';
  }
  // 规则版本号（E 加数字）点了去规则页（本人 11-24 13:00）：AI 百工谱的现役版本、上一版两个读数，和下面“规则版本”卡里的逐版号
  const RULES = '/rules/';
  const ruleVersion = v => typeof v === 'string' && /^E\d+$/.test(v);
  const ruleLink = html => `<a class="row__title" href="${RULES}">${html}</a>`;
  function metricHref(m) {
    if (m.href) return route(m.href);
    if (id === 'agents' && ['release', 'previous_release'].includes(m.id) && ruleVersion(m.value ?? m.text)) return RULES;
    const section = recordSection(m.section);
    if (['waiting', 'pending'].includes(m.id) || /等待|待核对/.test(m.label || '')) {
      const lists = [...new Set((proj?.sections || []).flatMap(s => (s.metrics || []).filter(x => x.expandable).map(x => recordSection(x.section))).filter(Boolean))];
      const target = section || (!m.section && lists.length === 1 ? lists[0] : '');
      if (target) return records(target, true);
    }
    return m.expandable && section ? records(section) : '';
  }

  // —— 一段的几种行 ——
  // 卡里一个读数只露读数和一句解释（note）；口径、截止、取数日期放进 extra，由 fill 合进这一张卡的“说明”
  const plain = html => String(html).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  function lineOf(m, v, arrow = '') {
    const p = subPieces(m), desktop = id === 'pcconfig' && m.id === 'remote' ? window.ProjectAdditions?.desktopNote(m, projectViewer, lower) : '';
    // “这件事最后一次发生”的那一句（LiveProjectMoments）：一张卡里几项同一句时写在卡底一次（moment_shared），否则跟在这一项下面
    const moment = m.moment && !m.moment_shared ? U.fieldHtml(m.moment, { name: '读数说明', kind: projectViewer }) : '';
    // 同处标一次：读数本身已挂了“对外换了说法／访客看不到”签，下面那句不再挂第二个
    const line = [!(v && /\blive-mark\b/.test(v.html)) && p.mark, desktop && esc(desktop), p.lead].filter(Boolean).join(' · ');
    return { line, moment, desktop, cadence: window.ProjectAdditions?.metricCadence(m, id, arrow) || arrow, extra: p.all.filter(x => x !== p.lead), labelText: metricText(m.label || '') };
  }
  // 后台在读数名上标了 visitor_labels.label 的（访客看到的名字换过说法，或看不到），名字旁挂现有的小签；名字能点时挂在链接外面
  const labelTag = m => U.visitorLabel(m, 'label', '这一项的名称', projectViewer);
  // 箭头前加不断行的连接符：读数名一长，“›”不单独掉到下一行，跟最后一个词一起走（Chrome 允许“›”和前面的汉字断开）
  const metricArrow = '&#8288;<span class="more__chev">›</span>';
  // 数字格：读数在上（大）、名字在下，一格一个数；字长的占一整行，最多两行，点一下看全
  function figRow(m) {
    const v = value(m), href = metricHref(m), { line, moment, extra, labelText, cadence } = lineOf(m, v, href ? '&nbsp;' + metricArrow : '');
    const tag = labelTag(m), label = `<span class="pj-fig__k" title="${esc(metricText(m.label))}">${keepWords(U.fieldHtml(m.label, { name: '读数', place: 'label' }))}${href ? '' : tag}${cadence}</span>`;
    return {
      key: m.id, extra, labelText,
      cls: `pj-fig${v.long ? ' pj-fig--wide' : ''}${isStale(m) ? ' is-stale' : ''}`,
      html: `${href ? `<a class="pj-fig__link" href="${esc(href)}">${label}</a>${tag}` : label}${href ? `<a class="pj-fig__link pj-fig__v" title="${esc(v.plain)}" href="${esc(href)}">${v.html}</a>` : `<span class="pj-fig__v" title="${esc(v.plain)}"${v.long ? ' data-clamp' : ''}>${v.html}</span>`}${line ? `<small class="pj-fig__sub" title="${esc(plain(line))}">${keepWords(subText(line))}</small>` : ''}${moment ? `<small class="pj-fig__sub pj-moment">${moment}</small>` : ''}`,
    };
  }
  // 两列小表（“更多数据”）：名字左、数右，一项一行；名字下一句解释
  function kvRow(m) {
    const v = value(m), href = metricHref(m), { line, moment, extra, labelText, cadence } = lineOf(m, v, href ? '&nbsp;' + metricArrow : '');
    const label = keepWords(U.fieldHtml(m.label, { name: '读数', place: 'label' })) + cadence, tag = labelTag(m);
    return {
      key: m.id, extra, labelText,
      cls: `pj-kv__row${v.long || v.plain.length > 9 ? ' pj-kv__row--wide' : ''}${isStale(m) ? ' is-stale' : ''}`,
      html: `<span class="pj-kv__k">${href ? `<a href="${esc(href)}">${label}</a>` : label}${tag}${line ? `<small class="pj-kv__sub" title="${esc(plain(line))}">${keepWords(subText(line))}</small>` : ''}${moment ? `<small class="pj-kv__sub pj-moment">${moment}</small>` : ''}</span>${href ? `<a class="pj-fig__link pj-kv__v" title="${esc(v.plain)}" href="${esc(href)}">${v.html}</a>` : `<span class="pj-kv__v" title="${esc(v.plain)}"${v.long || v.plain.length > 9 ? ' data-clamp' : ''}>${v.html}</span>`}`,
    };
  }
  // 状态文字沿用原说法，灯只照后端 level 画。
  const STATE = { ready: '好了', done: '好了', waiting: '在等', pending: '在等', partial: '只读到一部分', stale: '是旧的', failed: '没成' };
  function itemRow(it, index, viewer) {
    if (it.private_count) return { key: it.key, cls: 'row row--flat', html: U.privateSummary(it.private_count) };
    const status = projectStatus(it, { small: true });
    if (it.title && ('statements' in it || 'detail' in it || 'correction_text' in it)) {
      const text = s => U.fieldHtml(s);
      const statements = (it.statements || []).map(s => `<p class="knowledge-prose">${U.labeledHtml(s, ['$', 'text'], '这条记录的依据', projectViewer, text(s.text))}<small>${[s.at && stamp(s.at), s.until && `至 ${stamp(s.until)}`, s.state_text, s.role].filter(Boolean).map(text).join(' · ')}</small></p>`).join('');
      const period = [it.evidence_from, it.evidence_until].filter(Boolean).map(stamp).join(' 至 ');
      const detail = `${it.detail ? `<p class="knowledge-prose">${U.labeledHtml(it, 'detail', '这项记录的详细说明', projectViewer, text(it.detail))}</p>` : ''}${statements}${period ? `<p>证据时段：${period}</p>` : ''}${it.tags?.length ? `<p>${it.tags.map(text).join(' · ')}</p>` : ''}`;
      const buttons = it.correction_text ? U.actions(it, [{ kind: 'copy', label: '这条不对', text: it.correction_text }]) : '';
      return { key: it.id || `record-${index}`, cls: 'row row--flat pj-item', html: `${status.lamp || '<span></span>'}<div class="row__text"><p class="row__main"><span class="row__title">${U.labeledHtml(it, ['$', 'title'], '这项记录的标题', projectViewer, text(it.title))}</span></p>${it.text || marker(it, projectViewer, it.hidden_what || '这项资料') ? `<p class="row__sub">${[it.text ? U.labeledHtml(it, 'text', '这项记录的正文', projectViewer, text(it.text)) : '', marker(it, projectViewer, it.hidden_what || '这项资料')].filter(Boolean).join(' · ')}</p>` : ''}${detail ? `<details><summary class="live-disclosure"><span class="disclosure-closed">展开</span><span class="disclosure-open">收起</span><span class="disclosure-chev">›</span></summary>${detail}</details>` : ''}${buttons}</div><span class="pj-at">${stamp(it.at)}</span>` };
    }
    const stateText = sp(it.state_text);
    const finished = ['ready', 'done'].includes(it.state) && /^(?:状态(?:不明|未知)|未记录状态|未知)[。！]?$/.test(stateText);
    const said = finished ? STATE[it.state] : sp(STATE[it.state_text] || it.state_text || STATE[it.state] || '未记录状态');
    const detail = [status.note, marker(it, projectViewer, it.hidden_what || '这项资料'), it.text && (it.title || it.name || it.label) && U.labeledHtml(it, 'text', '条目说明', projectViewer, U.fieldHtml(it.text, { name: '条目说明', kind: projectViewer })), it.version != null && `版本 ${U.fieldHtml(it.version, { name: '版本', kind: projectViewer })}`, it.bytes != null && esc(U.gb.scaled(it.bytes))].filter(Boolean).join(' · ');
    return {
      key: it.id || `record-${index}`,
      group: STATE[it.state] || it.state || '',
      cls: `row row--flat pj-item${attention(it) ? ' is-attention' : ''}`,
      html: `${status.lamp || '<span></span>'}<div class="row__text"><p class="row__main"><span class="row__title">${U.labeledHtml(it, ['$', it.name ? 'name' : it.label ? 'label' : it.title ? 'title' : 'text'], '这项记录的名称', projectViewer, U.fieldHtml(it.name || it.label || it.title || it.text || ''))}</span>${said ? `<span class="row__meta">${U.fieldHtml(said)}</span>` : ''}</p>${detail ? `<p class="row__sub">${detail}</p>` : ''}</div><span class="pj-at">${esc(stamp(it.file_at || it.at))}</span>`,
    };
  }
  function pcActions(item, list) {
    return U.actions(item, list).replace(/<(button|a)([^>]*data-(?:act|open)="(\d+)"[^>]*)>/g, (tag, name, attrs, index) => {
      const a = list[index], href = a?.href;
      return a?.kind === 'open' && (typeof href !== 'string' || /^(?:file:|[a-z]:[\\/]|\\\\)|grafana/i.test(href) || /在电脑|打开对话|打开汇报|Grafana/.test(a.label || '')) ? `<${name} data-needs-pc${attrs}>` : tag;
    });
  }
  function artifactRow(it, index, sharedAt = false) {
    const date = historyStamp(it.at, it.at_precision);
    const item = { ...it, id: `${id}-artifact-${index}-${it.at || ''}` };
    // 整件藏起来（content_locked 或整件标了不公开）才锁整行；只藏了标题的，说明和打开链接照常给，标题处写清藏的是名称。
    if (projectViewer === 'public' && (it.content_locked || restricted(it) || it.title === '一样私事成品')) {
      return { key: item.id, cls: 'row row--flat pj-item', html: `<span></span><div class="row__text"><p class="row__main"><span class="row__title">${U.visitorPrivateTag('成品名称仅本人可见', projectViewer)}</span></p></div><span class="pj-at">${esc(date)}</span>` };
    }
    if (it.title === '一样私事成品') {
      const title = [it.title, date.split(' ')[0]].filter(Boolean).join(' · ');
      return { key: item.id, cls: 'row row--flat pj-item', html: `<span></span><div class="row__text"><p class="row__main"><span class="row__title">${esc(title)}</span></p></div>` };
    }
    const publicTitle = projectViewer === 'public' ? it.public_title : null, field = publicTitle ?? it.title ?? it.name ?? '产物';
    const publicRule = id === 'agents' && it.kind === 'rules' && projectViewer === 'public';
    const prefix = `${sp(proj?.name)} · `, trim = title => typeof title === 'string' && title.startsWith(prefix) ? title.slice(prefix.length) : title;
    const text = value => U.fieldHtml(typeof value === 'string' ? metricText(value) : value, { name: '产物标题', kind: projectViewer });
    const title = trim(field), titleVisible = publicTitle != null || U.fieldText({ ...it, value: undefined, text: field }, projectViewer) === U.fieldText(field, projectViewer);
    const canShorten = id === 'agents' && titleVisible && typeof title === 'string';
    const legacy = canShorten && /。；/.test(title) && /^(E\d+)\s*[｜|：:]\s*([^。！？\n]+[。！？])/.exec(title);
    const brief = canShorten && !(publicRule && publicTitle != null) ? trim(it.display_title) || null : null;
    const version = publicRule ? publicRuleVersion(it) : canShorten && /^(E\d+)\s*[｜|：:]/.exec(title)?.[1];
    const display = typeof brief === 'string' && brief && version && !/^E\d+\b/.test(brief) ? `${version}｜${brief}` : brief ?? (legacy ? `${legacy[1]}｜${legacy[2]}` : title);
    const titleCandidates = (publicRule && publicTitle != null) || custom?.artifactTitles ? [field] : [it.recent_title, it.title];
    const nameHidden = projectViewer === 'public' && titleCandidates.some(v => restricted(v) || /(?:仅本人可见|可信设备可见)$/.test(sp(v)));
    const rulesVersion = it.kind === 'rules' && version;
    const caption = publicRule && publicTitle != null ? title : rulesVersion ? `${rulesVersion} 规则更新` : it.recent_title || (canShorten ? title : '已登记的成品');
    const shortTitle = custom?.artifactFileIcon || custom?.artifactCompactRow;
    const projectName = sp(proj?.name);
    const repeatsProject = projectName && typeof caption === 'string' && sp(caption).startsWith(projectName);
    const compactTitle = custom?.artifactTitles ? title : shortTitle ? trim(caption) : caption;
    const titleText = value => window.ProjectAdditions.artifactName(value, projectViewer, text);
    const name = nameHidden ? U.visitorPrivateTag('成品名称仅本人可见', projectViewer) : titleVisible
      ? (typeof custom?.artifactTitle === 'function' && custom.artifactTitle(it, field, titleText)) || (custom?.artifactTitles ? titleText(compactTitle) : [!canShorten && !shortTitle && !repeatsProject && proj?.name && text(proj.name), titleText(compactTitle)].filter(Boolean).join(' · '))
      : '';
    // M684：本人版成品名称旁按后台 visitor_labels.title 挂签；后台还没标、但访客版另有名字（public_title 和本人版的名字不一样）的，就是成品改了名字，挂第二种签。
    const ownerTitle = custom?.artifactTitles ? it.title : it.recent_title || it.title;
    const renamed = projectViewer === 'owner' && typeof it.public_title === 'string' && it.public_title.trim() && it.public_title.trim() !== U.fieldText(ownerTitle, projectViewer).trim();
    // 整条只给本人的成品（visibility: 'owner'，或后台标了整块 hidden）：本人版名称后挂“访客看不到”，点开写访客版看不到这份成品的标题和内容
    // 只在最外面挂一个（LOOKS1126 ②）：这个项目整个访客看不到时，页头已挂“访客看不到”，成品各行一个签都不再挂；
    // 只是这份成品整条看不到时，签挂在名称旁，“在电脑上打开”旁不再重复挂
    const quiet = projectViewer === 'owner' && U.visitorWholeHidden(proj, '$');
    const whole = projectViewer === 'owner' && U.visitorWholeHidden(it, ['$']);
    const wholeTag = whole && !quiet ? U.visitorHiddenMark(it, '这份成品', projectViewer, { keys: ['$'] }) : '';
    const nameTag = !name || quiet || nameHidden ? '' : wholeTag || U.visitorLabel(it, ['$', 'title', 'recent_title'], '这份成品的名称', projectViewer, '名称') || (renamed ? U.visitorRewrittenTag('这份成品的名称', '', projectViewer, '名称对外改写') : '');
    // 没写说明就不写这一行（原来的兜底句“这项成品已有登记，内容说明待补充。”两版读着都像没写）
    const explanation = publicRule && it.public_detail != null ? it.public_detail : titleVisible && !custom?.artifactTitles ? it.recent_detail || '' : '';
    const explanationText = U.fieldText(explanation, projectViewer).trim();
    const allChanges = canShorten && Array.isArray(it.changes) && it.changes.length ? it.changes : display !== title ? [typeof title === 'string' ? title.replace(/([。！？])\s*；/g, '$1') : title] : [];
    const changes = explanationText ? allChanges.filter(change => U.fieldText(change, projectViewer).trim() !== explanationText) : allChanges;
    const changeItems = changes.map(change => `<p class="row__sub">${keepWords(text(change), false, true)}</p>`).join('');
    const details = artifactVersion ? changeItems : changes.length ? `<details><summary class="live-disclosure">查看改动${Number.isFinite(it.change_count) ? `（${num(changes.length)} 条）` : ''}</summary>${changeItems}</details>` : '';
    const webLink = artifact => artifact.web_open || (typeof artifact.open === 'string' ? { href: artifact.open, label: '打开成品' } : null);
    const publicLink = webLink(it);
    const opening = U.artifactOpenNote(it, projectViewer);
    const versionUrl = rulesVersion && route(`/live/project/?id=agents&artifact=${rulesVersion}#artifacts`);
    const webOpen = versionUrl && typeof publicLink?.href === 'string' && route(publicLink.href) === versionUrl ? null : publicLink;
    const target = (projectViewer === 'owner' || !artifactVersion && !opening.hidden) && U.artifactAction({ ...it, web_open: webOpen }, projectViewer,
      href => route(previews?.[href] || href));
    const openTag = quiet || whole ? '' : U.artifactOpenTag(it, projectViewer, opening);
    const image = typeof target?.href === 'string' && /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(target.href.split(/[?#]/, 1)[0]);
    const imageLabel = image && titleVisible && !nameHidden ? U.fieldText(caption, projectViewer) : '';
    const imageAction = image ? `<button type="button" class="btn btn--sm" aria-haspopup="dialog" data-artifact-image="${esc(target.href)}" data-image-label="${esc(imageLabel)}" data-mo-press>${esc(target.label)}</button>` : '';
    const action = target ? projectViewer === 'public' && typeof target.href === 'string'
      ? (imageAction || `<a class="btn btn--sm" href="${esc(target.href)}"${/^https?:/i.test(target.href) ? ' target="_blank" rel="noopener"' : ''} data-mo-press>${esc(target.label)}</a>`) + openTag
      : (imageAction || pcActions(item, [target])) + (custom?.artifactTitles && !opening.hidden ? '' : openTag) : '';
    const noteLine = !artifactVersion && opening.line ? `<p class="row__sub">${esc(opening.line)}</p>` : '';
    const canOpen = projectViewer === 'owner' && target && (typeof target.href === 'string' || !!target.href?.target && !!target.href?.item_id);
    const note = canOpen ? '' : marker(it, projectViewer, it.hidden_what || '产物文件');
    const solution = canShorten && typeof it.solves === 'string' ? it.summary_zh || it.solves : it.solves;
    const distinctSolution = ![explanation, ...changes].some(value =>
      U.fieldText(value, projectViewer).trim() === U.fieldText(solution, projectViewer).trim());
    const knownSolution = solution && distinctSolution && !/^(?:没有|未)记录(?:解决)?(?:[。.]|$)/.test(sp(solution));
    const solves = knownSolution ? `<p class="row__sub">解决：${keepWords(U.fieldHtml(solution, { name: '解决', kind: projectViewer }), false, true)}</p>` : '';
    if (custom?.artifactCompactRow) return { key: item.id, cls: 'row row--flat pj-item b2-artifact-inline',
      html: `<span class="row__title" title="${esc(explanation ? U.fieldText(explanation, projectViewer) : '')}">${keepWords(name, false, true)}${nameTag}</span><span class="pj-at">${esc(date)}</span>${noteLine}${action ? `<div class="acts">${action}</div>` : ''}` };
    if (custom?.artifactTitles) {
      const isAudio = id === 'chineseasr';
      const audio = isAudio && titleVisible && !nameHidden && typeof compactTitle === 'string' && /^(.*) · (本地|云端) · (.+)$/.exec(compactTitle);
      const cells = [
        isAudio ? '' : custom.headingIcon('file'),
        `<span class="pj-at">${esc(dayStamp(it.at, it.at_precision))}</span>`,
        isAudio ? `<span class="eq-artifact-route">${audio?.[2] || ''}</span><span class="eq-artifact-length">${audio ? esc(audio[3]) : ''}</span>` : '',
        `<div class="row__title">${keepWords(audio ? titleText(audio[1].replace(/[（(]\s*([（(](?:手机号|电话号|手机号码|电话号码)[）)])\s*[）)]/g, '$1')) : isAudio && typeof name === 'string' ? name.replace(/[（(]\s*([（(](?:手机号|电话号|手机号码|电话号码)[）)])\s*[）)]/g, '$1') : name, false, true)}${noteLine}</div>`,
        `<span class="eq-artifact-tag">${nameTag}</span><div class="acts">${action}</div>`,
      ];
      return { key: item.id, cls: 'row row--flat pj-item eq-artifact', html: cells.join('') };
    }
    return {
      key: item.id,
      cls: 'row row--flat pj-item',
      html: `${custom?.artifactThumb?.(it) || `<span>${custom?.artifactFileIcon ? custom.headingIcon('file') : ''}</span>`}<div class="row__text"><p class="row__main"><span class="row__title">${keepWords(name, false, true)}</span>${nameTag}</p><p class="row__sub">${keepWords([explanation ? U.labeledHtml(it, publicRule && it.public_detail != null ? 'public_detail' : 'recent_detail', '这份成品的说明', projectViewer, U.fieldHtml(explanation, { name: '产物说明', kind: projectViewer })) : '', note].filter(Boolean).join(' · '), false, true)}</p>${solves}${details}${noteLine}${action ? `<div class="acts">${action}</div>` : ''}</div><span class="pj-at">${sharedAt ? '' : esc(date)}</span>`,
    };
  }

  function extraArtifactRows(kind) {
    const rows = (arts?.items || []).filter(it => it.kind !== kind).sort((a, b) => artifactAt(b) - artifactAt(a));
    return rows.map((it, i) => {
      const row = artifactRow(it, i);
      return `<li class="${row.cls}">${row.html}</li>`;
    }).join('');
  }

  // —— 一段的骨架：搭一次，以后只换里面变了的 ——
  // 头一行：段名（加粗）+ 这一段回答你什么（浅）；下面行；多的收成“还有 N 项 ›”往下长开；有逐项明细的给一条去第三层的路；
  // 最后是这一段的小字和“另有 N 项仅本人可见”
  const LIST = { figs: 'pj-figs', kv: 'pj-kv', rows: 'rows list' };
  const SHOW = { figs: 8, kv: 5, rows: 5 };
  // 分批展开（R147）：先露 SHOW 那几条，点“展开（还有 N 条）”一次多露一批，露到底变“收起”；一批多少按排版定
  const BATCH = { figs: 8, kv: 10, rows: 10 };
  // reveal：这一块每组已多露了几条（组名 → 条数），重画时照着露；more(key)：这一组读完了、后面还能接着读（更早的改动、更多产物），这时不写“收起”，由那颗按钮接着读
  // label(left, open)：项目自己定的展开按钮写法（手机日记本的最近改动写“全部 N 条”），没给照“展开（还有 N 条）”
  function groupedRows(rows, preview = SHOW.rows, reveal = new Map(), more = null, label = null, externalControls = false) {
    const groups = new Map();
    for (const row of rows) { const key = row.group || ''; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); }
    const list = items => `<ul class="rows list">${items.map(r => `<li class="${r.cls}" data-key="${esc(r.key)}">${r.html}</li>`).join('')}</ul>`;
    return [...groups].map(([key, items]) => {
      const extra = Math.max(0, items.length - preview), asked = Math.min(extra, reveal.get(key) || 0);
      // 只剩一条就直接摆出来，不让人为一条点“展开”（M1190）；自己没点过展开的，也不出“收起”
      const open = extra - asked === 1 ? extra : asked, left = extra - open;
      const step = !externalControls && (left || asked) && !(!left && more?.(key)) ? `<button class="more pj-step" type="button" data-step="${esc(key)}"${left ? '' : ' data-open'}>${left ? label?.(left, open) || `展开（还有 ${num(left)} 条）` : '收起'} <span class="more__chev">›</span></button>` : '';
      return { key: `group:${key}`, cls: 'pj-list-group', html: `${key ? `<p class="part">${U.fieldHtml(STATE[key] || key)}</p>` : ''}${list(items.slice(0, preview + open))}${step}` };
    });
  }
  // 点了分组底下那颗“展开（还有 N 条）／收起”：只重画这一块，不重摆两栏（免得卡片在眼前换栏）
  function stepGroup(b, key, close) {
    b.reveal ??= new Map();
    b.reveal.set(key, close ? 0 : (b.reveal.get(key) || 0) + (b.step || BATCH.rows));
    drawGroups(b);
  }
  function drawGroups(b) {
    if (!b.groupSrc?.length) return;
    U.list(b.main, groupedRows(b.groupSrc, b.groupPreview, b.reveal, b.groupMore, b.stepLabel, b.changes), { animate: false });
    syncPage(b);
  }
  // 最近改动、最近产物：已读到的露完了，才出“更早的改动／再看”接着读
  // 窄屏折行不拆词、不留单字行（本人看图 11-28）：分词后只在两字以上的词前面插可断点（<wbr>），单字跟着前一个词走（分词常把“动效”“读数”切成两个单字），副词、介词、否定这类单字跟后一个词走（“真干活”不断成“真／干活”），
  // 书名号和短引号里、“这”“每”这类字后面不断；最后一个断点后不足三个字、并上前一段也不超过五个字就不断（并完太长，窄格里会被硬拆）；“ · ”后面、数字和后面的单位、月和日之间换成不断行空格，折行时圆点跟着下一段走、日期不拆。在拼好的 HTML 上做、不改 DOM，实况刷新时照原样比对，不闪。
  // look.css 让这几块只在这些点、空格和标点后折行，一段比一整行还长才从中间断（不横向溢出）
  const wordCut = typeof Intl === 'object' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  if (wordCut) document.documentElement.classList.add('pj-words');
  // 分词把助词粘进来的“词”（的话、好的、你的、再把）不算词，前面不断
  // 单字的副词、介词、否定词：分词常把它单切出来（真|干活、还|没读|到），它属于后面的词
  const lead = s => /^[真很太最更都也还就才再又只先刚正越别不没未在把被给对向从往跟和与比让新旧]$/.test(s.segment);
  // 中文标点后面打头的单字（“、换对话”的“换”）前面没有词可跟，也跟后面的词走；数字后面的量词（3 条）照旧跟数字
  const orphan = (t, s) => [...s.segment].length === 1 && /[\u3400-\u9fff]/.test(s.segment) && !/^[的了着过地得吗呢吧啊]$/.test(s.segment) && /[，。、；：！？（）《》“”「」…—]$/.test(t.slice(0, s.index));
  const hanzi = /[\u3400-\u9fff]/, wordy = s => s.isWordLike && [...s.segment].length > 1 && !/^[的了着过地得]|[的了把着地得]$/.test(s.segment);
  // “11-28 05:11”“2026-08-25”这类日期时刻整个不断开（连字符后面本来能断，窄格里会断成“11-/28”）
  // 连着写的串（路径、色号、SKILL.md、site-v2/live 这类带“/ . - _ : #”的英文串）包成一块：放得下整串挪到下一行，比一整行还长才在里面断；
  // 紧跟的“，”“。”和前面的“（”一起包进去，标点不单独落到行首。只认带字母或色号的，纯数字（3.5、1,234）照旧
  const connected = run => /^#[0-9A-Fa-f]{3,8}$/.test(run) || /[A-Za-z]/.test(run) && /[\/\\._:#@+=-]/.test(run);
  // 数字带单位（7天、3 份、38357 行、53.1 KB）和中文日期时刻（11月25日 01:31）整块不拆：只包一层不折行的字，前后照常折
  const glueDates = t => t.replace(/((?<![\d-])(?:\d{4}-)?\d{1,2}-\d{1,2}(?: \d{1,2}:\d{2})?(?![\d-]))|((?<![&#\w.])(?:\d{4}年)?\d{1,2}月\d{1,2}日(?:(?: |&nbsp;)\d{1,2}:\d{2})?|(?<![&#\w.])\d[\d,.]*(?: |&nbsp;)?(?:分钟|小时|万字|万行|万条|万|亿|KB|MB|GB|TB|%|[天条份行次个字项件种套张页位台秒周年月号岁元块篇首段轮批代句幅处格类样]))|[（「『“《]?(?<![&\w#\\\/.-])(#[0-9A-Fa-f]{3,8}\b|[A-Za-z0-9][\w.~@#%+=:\\\/-]*[A-Za-z0-9\/#%])[，。；：、！？）」』”》]{0,2}/g,
    (m, date, unit, run) => date ? `<span class="pj-no-split">${m}</span>` : unit ? `<span class="pj-nb">${m}</span>` : connected(run) ? `<span class="pj-run">${m}</span>` : m);
  // “一”打头的（资料一改、菜单一点）跟前面的词连着；“有没有”“是不是”这类正反问不拆；数字加量词后面（三种版式、两个文件）不断
  const glued = (t, at, next) => /^一/.test(next) || /^[没不]/.test(next) && t[at - 1] === next[1] ||/[\d零〇一二两三四五六七八九十百千万几多每这那哪某](?:\s|&nbsp;)?[个种份条次件张项篇页位台套首段类款样]$/.test(t.slice(0, at));
  function keepWords(html, timeline = false, punctuation = false) {
    if (!html) return html;
    // 先把再读记号变成倒数，否则下面的日期和长串排版会把记号里的时刻拆到几个标签里。
    if (window.LiveWait.hasAgainMark(html)) html = window.LiveWait.againMarksHtml(html);
    return String(html).split(/(<[^>]*>)/).map((t, i) => {
      if (i % 2 || !t) return t;
      t = t.replaceAll(' · ', ' ·&nbsp;').replace(/(?<![\w.])(\d[\d,.]*) (?=[\u3400-\u9fff])|([年月]) (?=\d)/g, '$1$2&nbsp;');
      const finish = part => {
        const formatted = glueDates(part);
        return punctuation ? formatted.replace(/([\u3400-\u9fff])([，。！？、；：]+)(?![^<]*>)/g, '<span class="pj-nb">$1$2</span>') : formatted;
      };
      if (!wordCut || !/[\u3400-\u9fff]{2}/.test(t)) return finish(t);
      const segs = [...wordCut.segment(t)], cuts = [];
      const intact = [...t.matchAll(/《[^》]{1,16}》|“[^”]{1,10}”|「[^」]{1,10}」/g)];
      // 分词会把改动说明里的“普通程序”切成两词，时间线里按一个词折行。
      if (timeline) intact.push(...t.matchAll(/普通程序/g));
      const open = at => !intact.some(m => at > m.index && at < m.index + m[0].length), stuck = s => /^[这那每各该此]$/.test(s.segment) || /^[\d零〇一二两三四五六七八九十百千万亿几]+$/.test(s.segment);
      segs.forEach((s, j) => { const next = segs[j + 1], prev = segs[j - 1];
        // 单字的副词、介词、否定词（真干活、很快、都用、把它、不改、新模型）跟后面的词走：断在它前面，它和后面的词之间不断
        if (lead(s) && prev && next && hanzi.test(next.segment[0]) && hanzi.test(prev.segment.at(-1)) && !lead(prev) && !(prev && orphan(t, prev)) && !stuck(prev) && !glued(t, s.index, s.segment) && open(s.index)) cuts.push(s.index);
        if (next && wordy(next) && hanzi.test(s.segment.at(-1)) && !lead(s) && !orphan(t, s) && !stuck(s) && !glued(t, next.index, next.segment) && hanzi.test(next.segment[0]) && open(next.index)) cuts.push(next.index); });
      const count = from => t.slice(from).replace(/&\w+;|[^\u3400-\u9fffA-Za-z0-9]/g, '').length, last = cuts.at(-1);
      const before = last && Math.max(cuts.at(-2) ?? 0, ...[...t.slice(0, last).matchAll(/[\s，。、；：！？）》”]/g)].map(m => m.index + 1));
      if (last && count(last) < 3 && count(before) <= 5) cuts.pop();
      let out = '', from = 0;
      for (const at of cuts) { out += t.slice(from, at) + '<wbr>'; from = at; }
      return finish(out + t.slice(from));
    }).join('');
  }
  function syncPage(b) {
    if (!b.changes && !b.artifacts) return;
    const revealed = b.reveal?.get('') || 0;
    const left = Math.max(0, (b.groupSrc?.length || 0) - (b.groupPreview || 0) - revealed);
    b.page.hidden = !b.hasNext || left > 1 || b.changes && changeRange !== shownChangeRange;
    if (b.changes) {
      b.more.hidden = left <= 1;
      b.close.hidden = !revealed;
      b.foot.hidden = b.more.hidden && b.close.hidden;
      b.more.setAttribute('aria-expanded', String(!!revealed));
      b.main.classList.toggle('is-expanded', !!revealed);
      const total = changeLog?.total, remaining = Number.isFinite(total) ? Math.max(0, total - changeShown(b)) : left;
      const expand = `展开（还有 ${num(remaining)} 条）`;
      U.html(b.more, `${b.stepLabel?.(remaining, revealed) || expand} <span class="more__chev">›</span>`, false);
      if (!b.page.disabled) U.html(b.page, `${remaining && Number.isFinite(total) ? expand : '更早的改动'} <span class="more__chev">›</span>`, false);
      changeCounts(b);
      requestAnimationFrame(() => fitChanges(b));
    }
  }
  function fitChanges(b) {
    if (!b?.changes || !b.main.isConnected) return;
    const list = b.main;
    list.style.maxHeight = '';
    const room = list.clientHeight, scrollable = list.classList.contains('is-expanded') && room > 0 && list.scrollHeight > room;
    b.scrollHint.hidden = !scrollable;
    if (!scrollable) { list.removeAttribute('tabindex'); return; }
    list.tabIndex = 0;
    const top = list.getBoundingClientRect().top + list.clientTop - list.scrollTop;
    const full = [...list.querySelectorAll('.pj-item')].map(row => Math.ceil(row.getBoundingClientRect().bottom - top)).filter(end => end <= room).at(-1);
    if (full) list.style.maxHeight = `${full}px`;
  }
  // 卡里收着的读数（数字格、两列小表）：同样一批一批露
  function drawRest(b, animate) {
    const all = b.restRows || [], unread = b.unread || [], open = (b.restShown || 0) > 0;
    if (open && all.length - Math.min(all.length, b.restShown) === 1) b.restShown = all.length;   // 只剩一条一起露（M1190）
    const n = Math.min(all.length, b.restShown || 0), left = all.length - n;
    U.list(b.rest, [...all.slice(0, n), ...(open && !left ? unread : [])], { animate });
    b.box.classList.toggle('is-open', open); b.box.inert = !open; b.box.setAttribute('aria-hidden', String(!open));
    b.more.setAttribute('aria-expanded', String(open && !left));
    const closed = [left && `展开（还有 ${num(left)} 条）`, !left && !open && !U.offline?.() && unread.length && esc(missing('其余项目待补读数'))].filter(Boolean).join(' · ');
    U.html(b.more, `${closed || '收起'} <span class="more__chev">›</span>`);
  }
  const blocks = new Map();
  function block(key, kind) {
    let b = blocks.get(key);
    if (b && b.kind === kind) return b;
    b?.el.remove();
    const el = document.createElement('div');
    el.className = `pj-sec pj-sec--${kind}`;
    el.id = key;
    // 头一行段名和一句话；reading 是逐项清单那类读数的一句读数；最后是收起来的“说明”和整张卡都一样的截止时刻
    el.innerHTML = `<p class="pj-part" data-p="head"></p><p class="pj-reading" data-p="reading" hidden></p><p class="pj-note" data-p="cutoff" hidden></p>
      <ul class="${LIST[kind]}" data-p="main"></ul>
      <div class="fold" data-p="box"><div><ul class="${LIST[kind]}" data-p="rest"></ul></div></div>
      <div class="pj-foot" data-p="foot" hidden><button class="more" type="button" data-p="more" hidden></button><a class="more more--link" data-p="link" hidden></a>${key === 'changes' ? '<button class="more pj-change-close" type="button" data-p="close" hidden>收起 <span class="more__chev">›</span></button><small class="pj-scroll-hint" data-p="scrollHint" hidden>滚动看更多 ↓</small>' : ''}</div>
      <p class="pj-note" data-p="note" hidden></p>
      <p class="pj-hidden" data-p="hidden" hidden></p>
      <button class="more" type="button" data-needs-pc data-p="page" hidden>再看 ›</button>
      <div class="pj-tail"><details class="pj-notes" data-fold-anchor><summary class="live-disclosure"><span class="disclosure-closed">说明</span><span class="disclosure-open">收起说明</span><span class="disclosure-chev">›</span></summary><p class="pj-note" data-p="explain" hidden></p></details><span class="pj-cut" data-p="cut" hidden></span></div>`;
    b = { key, kind, el, ...Object.fromEntries([...el.querySelectorAll('[data-p]')].map((n) => [n.dataset.p, n])) };
    b.box.inert = true; b.box.setAttribute('aria-hidden', 'true');
    b.more.setAttribute('aria-expanded', 'false');
    b.more.addEventListener('click', () => {
      if (b.changes) { stepGroup(b, '', false); return; }
      const all = b.restRows?.length || 0, shown = Math.min(all, b.restShown || 0);
      const next = shown < all ? shown + (BATCH[b.kind] || BATCH.rows) : !all && !b.restShown ? 1 : 0;
      // 收起：先记下这颗按钮在屏幕上的位置，收完把它放回原处，不跳（M1191）
      const go = () => { b.restShown = next; drawRest(b, true); };
      if (!next && b.restShown) U.anchorFold(b.more, go, () => b.more, b.el); else go();
    });
    b.close?.addEventListener('click', () => U.anchorFold(b.close, () => { b.main.scrollTop = 0; stepGroup(b, '', true); }, () => b.more, b.el));
    b.page.addEventListener('click', () => b.changes ? loadChanges(b) : loadArtifacts(b));
    blocks.set(key, b);
    return b;
  }
  function drawRecordCutoff(b) {
    const cutoff = staleText({ q: 'stale', note: b.metric?.note, about: b.metric?.about }, b.recordStaleAt), text = cutoff === staleText(proj, at) || cutoff === staleText(b.metric, b.metric?.at) ? '' : cutoff;
    b.cutoff.hidden = !text; U.html(b.cutoff, esc(text));
  }
  // 清单式读数只提供直达逐项明细，正文统一在明细页读取。
  function arrayBlock(m) {
    const b = block(`records-${m.section || m.id}`, 'rows');
    b.el.classList.add('pj-sec--array'); b.array = true; b.metric = m;
    // 签已挂在类名后（ownerTag），收起的“说明”里不再挂第二个
    const href = m.section ? records(m.section) : '', { line, extra } = lineOf({ ...m, moment_shared: true, visitor_labels: { text: m.visitor_labels?.text, value: m.visitor_labels?.value } });
    const name = U.fieldHtml(m.label, { name: '逐项明细名称', place: 'label', kind: projectViewer });
    const count = m.count == null ? '' : `${lower(m, 'count') ? '至少 ' : ''}${num(m.count)} 条`;
    const at = m.at && stamp(m.at, m.at_precision);
    // 时刻是“这件事最后一次发生”的（11-15 真机验收、最后整理于 11-21……）写那一句，不写“截至”
    // 同一张卡的卡底已经是这一句时，卡里这一行不再重复（cardTail 里收起）
    const meta = [count, !m.moment && at && `截至 ${at}`].filter(Boolean).join(' · '); b.moment = m.moment || '';
    const linkLabel = U.fieldText(m.label, projectViewer) + '明细';
    // 说明书各类（资料速查 group-4 除外）：后台给访客的明细只有一句“这里是 N 条……所以不予展示”（两条以内的只给每条标题，cockpit_projects 里 group 那段）。
    // 本人版在类名后挂“访客看不到”；访客版在卡上照定稿卡第 3 种写法写清几条、哪一类。后台在这一项上标了 visitor_labels 的照后台。
    const knowledgeHidden = id === 'daily-preferences' && /^group-[0-5]$/.test(m.section || '') && m.section !== 'group-4';
    const ownerTag = U.visitorLabel(m, ['$', 'label'], '这一类记录的名称', projectViewer)
      || (knowledgeHidden ? U.visitorHiddenTag(`这一类的认识原文，只看到${m.count > 2 ? '一句说明' : '每条的标题'}`, '', projectViewer) : '');
    U.html(b.head, `<b>${name}${ownerTag ? ` ${ownerTag}` : ''}</b>${meta || b.moment ? `<span class="pj-record-meta">${esc(meta)}${b.moment ? `<span class="pj-record-moment">${meta ? ' · ' : ''}${esc(b.moment)}</span>` : ''}</span>` : ''}${href ? `<a class="more pj-record-link" href="${esc(href)}" aria-label="${esc(linkLabel)}">明细 <span class="more__chev">›</span></a>` : ''}`);
    const hidden = m.value?.hidden_block || m.hidden_block || (isPrivate(m) ? m.value?.hidden_what || m.hidden_what : '');
    const knowledgeLine = projectViewer === 'public' && knowledgeHidden && !hidden
      ? esc(`这里是${m.count == null ? '' : ` ${num(m.count)} 条`}关于${U.fieldText(m.label, projectViewer)}的认识，本人版能看到全部，所以不予展示`) : '';
    const notice = knowledgeLine || (projectViewer !== 'public' || !hidden ? '' : U.visibilityNote({ visibility: 'owner', hidden_block: hidden }, 'public', U.fieldText(m.label)));
    b.reading.hidden = !notice;
    U.html(b.reading, notice);
    b.main.hidden = b.foot.hidden = b.more.hidden = b.link.hidden = b.note.hidden = b.cut.hidden = true;
    const about = [line && subText(line), ...extra].filter(Boolean).join('<br>');
    b.explain.hidden = !about; U.html(b.explain, about);
    return b;
  }
  function fill(b, { section, label, about, rows, unread = [], total, recordGroup, link, note, explain = [], hidden, hiddenText, hiddenWhat, empty, emptyHtml, headOnly = false, limit, moment = '' }, animate) {
    if (b.main) b.main.hidden = headOnly;
    b.headOnly = headOnly;
    b.head.hidden = !label && !about;
    const headingIcon = custom?.headingIcon?.(b.key) || '';
    if (headingIcon) b.head.classList.add('eq-heading');
    U.html(b.head, `${label ? `<b>${headingIcon}${U.labeledHtml(section, ['$', 'label'], '这组项目资料的标题', projectViewer, U.fieldHtml(label, { name: '项目资料', place: 'label' }))}</b>` : ''}${about ? `<span${headingIcon ? ' class="pj-part__about"' : ''}>${keepWords(U.labeledHtml(section, section?.about ? 'about' : section?.scope ? 'scope' : 'note', '这组项目资料的说明', projectViewer, U.fieldHtml(about, {name:'项目资料说明', kind:projectViewer})))}</span>` : ''}`);
    const rowCount = rows.length;
    if (b.kind === 'rows') {
      b.groupSrc = rows; b.groupPreview = b.changes ? b.preview : b.artifacts ? custom?.artifactPreview ?? (id === 'work-delivery-copilot' ? 6 : SHOW.rows) : SHOW.rows;
      b.groupMore = (b.changes || b.artifacts) ? () => !!b.hasNext : null; b.reveal ??= new Map();
      if (rows.length) rows = groupedRows(rows, b.groupPreview, b.reveal, b.groupMore, b.stepLabel, b.changes);
    }
    const fit = limit ?? (b.kind === 'rows' ? rows.length : b.kind === 'figs' && rows.length - SHOW.figs <= 2 ? rows.length : SHOW[b.kind]);
    const show = rows.length - fit === 1 ? rows.length : fit;   // 收起的只剩一条就不收（M1190）
    const shown = rows.length ? rows.slice(0, show) : unread.length || (hidden && !hiddenText) ? [] : [{ key: 'none', cls: b.kind === 'rows' ? 'row row--flat row--empty' : 'pj-empty', html: `${b.kind === 'rows' ? '<span></span>' : ''}<p class="row__sub">${emptyHtml || U.fieldHtml(metricText(hiddenText || empty))}</p>` }];
    if (b.artifacts && rows.length) clearArtifactEmpty(b);
    U.list(b.main, shown, { animate });
    b.restRows = rows.slice(show); b.unread = unread;
    drawRest(b, animate);
    const rest = Math.max(0, rows.length - show);
    b.more.hidden = !rest && !unread.length;
    b.link.hidden = !link;
    if (link) { b.link.href = link.href; U.html(b.link, `${esc(link.text)} <span class="more__chev">›</span>`); }
    b.foot.hidden = !rest && !unread.length && !link;
    const unit = window.ProjectAdditions.recordCountUnit(proj, recordGroup, total);
    const notes = [total != null && total > rowCount && `一共 ${num(total)} ${unit}，这里是最近的 ${rowCount} ${unit}`, note && metricText(note)].filter(Boolean);
    b.note.hidden = !notes.length;
    U.html(b.note, notes.map(esc).join('<br>'));
    const hiddenLine = hiddenText ? (rows.length ? metricText(hiddenText) : '') : hidden ? projectViewer === 'public' ? U.hiddenMore?.(hidden, '个', hiddenWhat || (b.artifacts ? '产物文件' : '条目')) || '' : `另有 ${num(hidden)} 个仅你可见` : '';
    b.hidden.hidden = !hiddenLine;
    U.html(b.hidden, U.fieldHtml(hiddenLine, { name: '项目内容', kind: projectViewer }));
    // 收起来的说明：这一段的口径＋各项除一句解释以外的小字；所有项都一样的截止时刻露在卡底
    const told = explainLines(rows, explain);
    if (b.explain) { b.explain.hidden = !told.lines.length; U.html(b.explain, told.lines.join('<br>')); }
    const cut = [told.cut, moment && U.fieldHtml(moment, { name: '读数说明', kind: projectViewer })].filter(Boolean).join(' · ');
    if (b.cut) { b.cut.hidden = !cut; U.html(b.cut, cut); }
    // 卡右上角“看全部 ›”用：去逐项明细的路，或者原地展开剩下的
    b.allHref = link?.href || ''; b.allFold = rest > 0 || unread.length > 0;
  }
  function clearArtifactEmpty(b) { for (const host of [b.main, b.rest]) host.querySelectorAll('.row--empty').forEach(row => row.remove()); }
  // 同一段里重复的小字只写一次；各项自己的小字前面带上它的名字
  function explainLines(rows, explain = []) {
    const per = rows.map(r => [...new Set(r.extra || [])]), seen = new Map();
    for (const list of per) for (const x of list) seen.set(x, (seen.get(x) || 0) + 1);
    const withExtra = per.filter(list => list.length).length, time = x => /^(?:数据截[止至] |.*取的$)/.test(String(x).replace(/<[^>]+>/g, ''));
    const cut = withExtra ? [...seen].find(([x, n]) => time(x) && n === withExtra)?.[0] || '' : '';
    const common = [...seen].filter(([x, n]) => n > 1 && x !== cut).map(([x]) => x);
    const own = rows.flatMap((r, i) => per[i].filter(x => seen.get(x) === 1 && x !== cut).map(x => `${r.labelText && rows.length > 1 ? `${esc(r.labelText)}：` : ''}${x}`));
    return { lines: [...new Set([...explain.filter(Boolean), ...common, ...own])], cut };
  }
  // 按给的顺序：卡片和块的摆放在下面“摆卡片”那一节
  // —— 下面两栏 ——
  const isMore = (s) => s.id === 'more-data' || s.label === '更多数据';
  let proj = null, at = null, arts = null, artsState = null, artifactSample = null, projectViewer = 'public';
  let changeLog, changeHead, changeView, changeRead = 0, changeEpoch = 0, changeRefill = 0;
  let activity, activityWatch, activityScope, activityRetryAt, audience = 0, changeIssue = '', correctionsWatch;
  const historyRanges = [['7d', '近 7 天'], ['30d', '近 30 天'], ['all', '全部']];
  const defaultChangeRange = custom?.changes?.range || (custom?.ownsChanges ? 'all' : '7d');
  let changeRange = defaultChangeRange, shownChangeRange = defaultChangeRange, artifactRange = '7d', localChanges = null;
  let openingChanges, openingActivity;
  let autoChanges = true, autoArtifacts = true;
  function historyRange(b, range, select) {
    if (!b.range) {
      b.range = document.createElement('span'); b.range.className = 'tp-seg pj-history-range';
      b.range.setAttribute('role', 'group'); b.range.setAttribute('aria-label', '看哪一段');
      for (const [value, label] of historyRanges) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.dataset.range = value; btn.textContent = label;
        btn.onclick = () => { if (value !== b.range.dataset.active) select(value); };
        b.range.append(btn);
      }
    }
    b.range.dataset.active = range;
    for (const btn of b.range.children) btn.setAttribute('aria-pressed', String(btn.dataset.range === range));
    b.head.hidden = false; b.head.append(b.range);
  }
  function artifactStart(range = artifactRange) {
    if (artifactVersion || range === 'all') return -Infinity;
    return Date.now() - parseInt(range, 10) * 86400000;
  }
  // 和跨项目成品清单一样，只有日期的记录按北京当天零点比较。
  const artifactTime = at => Date.parse(at?.length === 10 ? at + 'T00:00:00+08:00' : at);
  const artifactAt = it => artifactTime(it.at) || -Infinity;
  function defaultArtifactRange(items) {
    const latest = items.reduce((newest, item) => Math.max(newest, artifactAt(item)), -Infinity);
    return historyRanges.find(([range]) => latest >= artifactStart(range))[0];
  }
  const additions = {};
  const additionWatches = [];
  let additionsAudience;
  function readSoftware(save, watch) {
    return watch('projects/pcconfig/records', { section: 'software_versions' }, {
      data(d, meta) { if (!sameViewer(meta)) return;
        if (d?.q === 'warming') return;
        if (meta?.publicationRevoked || !Array.isArray(d?.items) || d.read_error || d.q === 'unknown') {
          if (meta?.publicationRevoked) delete additions.software;
          else if (d?.items?.length && Array.isArray(d.items)) additions.software = d;
          return save('softwareRead', { phase: 'none', meta });
        }
        delete additions.softwareRead;
        save('software', d);
      },
      link(state) {
        if (!sameViewer(state.meta) || !(['none', 'gone'].includes(state.phase) || state.readFailed || state.meta?.status >= 400)) return;
        const old = additions.softwareRead;
        if (old && old.offline === state.offline && old.meta?.status === state.meta?.status) return;
        save('softwareRead', { ...state, phase: 'none' });
      },
    });
  }
  function softwareUnavailable(state) {
    const b = graphBlock('software-versions', '');
    b.group = b.key;
    U.html(b.viz, `<p class="pj-note">${readingHtml(missingText(state))}</p>`, false);
    return b;
  }
  function readWeekly(save, viewerEpoch) {
    // 构建时写入的是本页那版的绝对地址。沿用原站点，只替换同一路径的公开对象键。
    const bundled = '/live/project/weekly-new.json';
    const path = /releases\/[a-f0-9]{64}\/live\/project\/weekly-new\.json$/;
    const loading = new Map();
    let shown, latest;
    function update(key, force = false) {
      if (viewerEpoch !== audience) return;
      const url = typeof key === 'string' && key.match(path)?.index === 0 ? bundled.replace(path, key) : shown || bundled;
      if (!force && url === latest?.url) return latest.read;
      const current = latest = { url };
      if (!force && url === shown) return;
      const init = force ? { signal: AbortSignal.timeout(15000), cache: 'no-cache' } : { signal: AbortSignal.timeout(15000) };
      if (force || !loading.has(url)) loading.set(url, fetch(url, init)
        .then(r => r.ok ? r.json() : null).catch(() => null).finally(() => loading.delete(url)));
      return current.read = loading.get(url).then(data => {
        if (latest !== current || viewerEpoch !== audience) return;
        latest = null;
        if (Array.isArray(data?.items)) {
          shown = url;
          save('weekly', data);
        } else if (!shown) {
          if (url !== bundled) return update();
          save('weekly', null);
        }
      });
    }
    const onPageShow = event => {
      if (event?.persisted && viewerEpoch === audience) update(undefined, true);
    };
    window.addEventListener?.('pageshow', onPageShow);
    additionWatches.push({ stop: () => window.removeEventListener?.('pageshow', onPageShow) });
    return update(window.Live.watchWeekly?.(update));
  }
  function readAdditions(reads, watch) {
    if (additionsAudience === audience) return;
    const viewerEpoch = additionsAudience = audience;
    const save = (key, data) => {
      if (viewerEpoch !== audience) return;
      additions[key] = data;
      if (key === 'weekly' && proj && !first && blocks.has('weekly-new') && custom?.weeklyCard)
        return U.anchor(() => custom.weeklyCard(blocks.get('weekly-new'), data, stamp));
      if (proj && !first) renderBoard(false);
    };
    if (id === 'agents') reads.push(readWeekly(save, viewerEpoch));
    // 自己画卡的项目不用通用批次进度；电脑户口本仍用电脑的远程连接读数。
    if (id === 'pcconfig' || !(custom?.ownsSections || custom?.ownsBoard)) {
      additionWatches.push(watch('computer', null, { data(d, meta) {
        if (!sameViewer(meta)) return;
        if (id === 'wly0829.cn') save('external', d?.external);
        if (id === 'pcconfig') additions.computer = d;
        save('batches', d?.batch_progress);
      } }));
    }
    if (id === 'pcconfig') {
      additionWatches.push(readSoftware(save, watch));
      additionWatches.push(watch('projects/pcconfig/records', { section: 'software' }, {
        data(d, meta) { if (sameViewer(meta)) save('managedSoftware', d?.items); },
      }));
      for (const resource of ['phone', 'backups']) additionWatches.push(watch(resource, null, {
        data(d, meta) { if (sameViewer(meta)) save(resource, d); },
      }));
    }
    for (const resource of custom?.reads || []) additionWatches.push(watch(resource, null, {
      data(d, meta) { if (sameViewer(meta)) save(resource, d); },
    }));
  }
  const sameViewer = meta => (meta?.viewer?.kind || 'public') === projectViewer;
  const getChanges = (cursor, range = changeRange) => window.Live.get('projects/changes', { project: id, cursor, ...(range === '7d' ? {} : { range }) }).catch(() => null);
  const changeSource = page => page.source_at || page.at;
  function projectChanges(data) {
    if (!Array.isArray(data?.items)) return null;
    const names = new Set([id, U.fieldText(proj?.name, projectViewer)]);
    const items = data.items.filter(it => it && (!it.project || names.has(U.fieldText(it.project, projectViewer))));
    return items.length === data.items.length ? data : { items };
  }
  function uniqueChanges(rows) {
    const seen = new Set();
    return rows.filter(it => {
      if (!it.id) return true;
      if (seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    });
  }
  function changePacket(result) {
    const page = sameViewer(result?.meta) ? projectChanges(result?.data) : null;
    return page && { ...page, at: page.at || result.meta?.at };
  }
  function extendChanges(log, page) {
    if (!page?.items.length || !changeSource(log) || changeSource(log) !== changeSource(page) || page.next === log.next) return null;
    if (Number.isFinite(log.total) && Number.isFinite(page.total) && log.total !== page.total) return null;
    const items = uniqueChanges([...log.items, ...page.items]);
    if (items.length !== log.items.length + page.items.length) return null;
    return { ...log, items, next: page.next, total: page.total ?? log.total };
  }
  function publishChanges(issue = '') {
    changeIssue = issue;
    const cutoff = (changeIssue || isStale(changeLog) || U.offline?.()) && (changeLog?.source_at || changeLog?.at);
    const view = JSON.stringify([changeRange, shownChangeRange, changeLog?.items, changeLog?.total, changeLog?.shown, changeLog?.next, changeIssue, cutoff]);
    if (view !== changeView) { changeView = view; if (!first) U.anchor(() => renderBoard(true)); }
  }
  async function retryPage(read, current, waiting) {
    let result = await read();
    while (current() && result?.again) {
      waiting?.(result);
      await result.again;
      if (!current()) return null;
      result = await read();
    }
    return current() ? result : null;
  }
  async function readChanges(range = changeRange) {
    const read = ++changeRead;
    const opening = range === defaultChangeRange && openingChanges;
    openingChanges = null;
    let result = opening ? await opening : null;
    if (read !== changeRead) return;
    if (!result || !sameViewer(result.meta)) result = await getChanges(undefined, range);
    if (read !== changeRead) return;
    // 本页主数据重新接通后重试，不等项目快照换代。
    result?.again?.then(() => { if (read === changeRead) readChanges(range); });
    const first = range === '7d' || result?.data?.range === range ? changePacket(result) : null;
    const packet = first || result?.data, hint = packet?.gap || packet?.stale_text || packet?.note || packet?.text;
    const missing = result?.meta?.status >= 400 || !first || !first.items.length && (['unknown', 'missing', 'partial', 'stale'].includes(first.q) || /(?:没(?:有)?|未)读|读[不]到|缺测|读取失败|暂不可用|上次记录|最近一次记录/.test(U.fieldText(hint, projectViewer)));
    if (result?.warming && changeLog) { publishChanges(true); return; }
    if (missing && (changeLog || !first?.items.length)) { changeRefill = 0; publishChanges(hint || missingText(result)); return; }
    if (autoChanges && !missing && !first.items.length && !first.next && !first.total && range !== 'all')
      return readChanges(range === '7d' ? '30d' : 'all');
    if (!missing) autoChanges = false;
    const head = JSON.stringify([range, changeSource(first), first.items, first.total, first.next]);
    if (head === changeHead) {
      changeRefill = 0;
      changeLog = { ...first, items: changeLog.items, next: changeLog.next };
    } else {
      // 位置游标只在同一份名单里有效，重读达到原范围后一次换掉整份。
      let replacement = { ...first, items: uniqueChanges(first.items) };
      const loaded = shownChangeRange === range ? changeLog?.items.length ?? 0 : 0;
      changeEpoch++;
      changeRefill = read;
      try {
        while (replacement.next && replacement.items.length < loaded) {
          const current = () => read === changeRead;
          const next = await retryPage(() => getChanges(replacement.next), current, state => publishChanges(retryStatus(state.nextAt)));
          if (!current()) return;
          replacement = next?.meta?.status < 400 && extendChanges(replacement, changePacket(next));
          if (!replacement) { publishChanges(missingText(next)); return; }
        }
        changeLog = replacement; changeHead = head;
      } finally { if (changeRefill === read) changeRefill = 0; }
    }
    changeRange = shownChangeRange = range;
    publishChanges(missing ? hint || missingText(result) : '');
  }
  function observeActivity(scope) {
    const query = { state: scope };
    let listener, latest;
    const show = (data, meta) => {
      if (listener) listener(data, meta);
      else latest = [data, meta];
    };
    const readingMeta = ({ meta, nextAt, warming, offline, readFailed }) => ({ ...meta, nextAt, warming, offline, readFailed });
    const subscription = window.Live.watch('projects', query, { data: show, link(state) {
      if (state.warming || state.offline || state.readFailed || state.meta?.status >= 400) {
        show(null, readingMeta(state));
      }
      // 重新确认未变时客户端只发连接回调，也要撤下旧读数的提示。
      else if (activity?.old && state.refreshParts && state.data) show(state.data, state.meta);
    } });
    // get 复用订阅的首笔读数，首屏仍等它返回或走原来的揭页时间。
    const read = window.Live.get('projects', query).then(state => show(state.data, readingMeta(state)));
    return { scope, subscription, read, listen(callback) {
      listener = callback;
      if (latest) listener(...latest);
      latest = null;
    } };
  }
  function readSide(d, reads, watch) {
    if (id === 'agents' && !custom?.ownsSections && !correctionsWatch) correctionsWatch = watch('chats', null, { data(d, meta) {
      if (sameViewer(meta) && d?.stats?.owner_corrections) { additions.corrections = d.stats.owner_corrections; if (!first) renderBoard(false); }
    } });
    reads.push(readChanges());
    const scope = d.phase === 'archived' || d.state === 'frozen' ? 'frozen' : 'active';
    if (activityWatch && activityScope === scope) return;
    activityWatch?.stop();
    activityScope = scope;
    const opening = openingActivity;
    openingActivity = null;
    if (opening && opening.scope !== scope) opening.subscription.stop();
    const reading = opening?.scope === scope ? opening : observeActivity(scope);
    const subscription = activityWatch = reading.subscription;
    const show = (data, meta) => {
      if (activityWatch !== subscription || !sameViewer(meta)) return;
      if (Array.isArray(data?.unpushed?.items)) {
        const local = data.unpushed, row = local.items.find(x => x.id === id);
        const reading = row && { ...row, at: local.at };
        if (JSON.stringify(localChanges) !== JSON.stringify(reading)) { localChanges = reading; if (!first) renderBoard(false); }
      }
      const a = data?.activity, table = Array.isArray(a?.days) && Array.isArray(a.items);
      const row = table && a.items.find(x => x.id === id);
      const warming = meta?.warming || meta?.status === 202 || a?.q === 'warming' || data?.q === 'warming';
      const old = warming || meta?.offline || meta?.readFailed || meta?.status >= 400 || meta?.source === 'fallback' || isStale(data) || isStale(a);
      // 只有完整名册才能确认项目已退出。缺表、缺列和准备中都不能抹掉原来的曲线。
      const absent = table && !row && !old && ![a, data].some(x => x.partial === true || ['unknown', 'partial'].includes(x.q));
      const withdrawn = meta?.withdrawn || meta?.publicationRevoked || [401, 403, 410].includes(meta?.status);
      let next = warming ? undefined : false;
      if (withdrawn || absent) next = null;
      else if (Array.isArray(row?.commits)) next = {
        days: a.days, commits: row.commits, q: row.q, partial: row.partial, at: a.at || data.at || meta?.at,
        old: old || isStale(row),
      };
      if ((next === false || next === undefined) && activity) {
        if (!activity.old) { activity = { ...activity, old: true }; if (!first) renderStrip(proj); }
        return;
      }
      const retryAt = next === false ? meta?.nextAt : undefined;
      if (JSON.stringify(activity) === JSON.stringify(next) && retryAt === activityRetryAt) return;
      activityRetryAt = retryAt;
      activity = next; if (!first) renderStrip(proj);
    };
    reading.listen(show);
    reads.push(reading.read);
  }
  function changeRow(it, index) {
    const locked = restricted(it) || restricted(it.text);
    const title = U.changeHtml(projectChange(it), projectViewer);
    const count = Number.isFinite(it.count) && (it.count > 1 || locked) ? `<span class="row__meta">${esc(num(it.count))} 次提交</span>` : '';
    return { key: it.id || `change-${index}`, cls: 'row row--flat pj-item', html: `<span></span><div class="row__text"><p class="row__main"><span class="pj-tl-at">${esc(historyStamp(it.at, it.at_precision))}</span><span class="pj-tl-copy"><span class="row__title">${title.trim() ? keepWords(title, true) : '<span class="pj-none">本次只有内部改动，无对外说明</span>'}</span>${count}</span></p></div><span></span>` };
  }
  // 整项目的可见范围已写在标题旁，保留单条变化自己的改写标记。
  function projectChange(row) {
    return projectViewer === 'owner' && row?.visibility === 'owner' && proj?.visibility === 'owner'
      ? { ...row, visibility: undefined } : row;
  }
  async function loadChanges(b) {
    const cursor = changeLog?.next, epoch = changeEpoch, range = changeRange;
    if (!cursor || changeRefill || range !== shownChangeRange) return;
    if (b) { b.page.disabled = true; U.html(b.page, U.busyHtml(), false); }
    try {
      const current = () => range === changeRange && epoch === changeEpoch && cursor === changeLog?.next && !changeRefill;
      const result = await retryPage(() => getChanges(cursor, range), current, state => publishChanges(retryStatus(state.nextAt)));
      if (!current()) return;
      const page = result?.meta?.status < 400 && changePacket(result);
      if (!page?.items?.length) {
        publishChanges(missingText(result));
        return;
      }
      const extended = extendChanges(changeLog, page);
      if (!extended) { await readChanges(); return; }
      // 接着读到的一页：露出新来的头一批（这颗按钮只在已读到的都露完时才出）
      if (b) {
        b.reveal ??= new Map();
        b.reveal.set('', Math.max(0, changeLog.items.length - (b.groupPreview || 0)) + (b.step || BATCH.rows));
      }
      changeLog = extended; publishChanges();
      return extended;
    } finally { if (b) { b.page.disabled = false; syncPage(b); } }
  }
  function changeShown(b) {
    const { loaded, preview } = b;
    const asked = Math.min(loaded, preview + (b.reveal?.get('') || 0)), shown = loaded - asked === 1 ? loaded : asked;
    return shown;
  }
  function changeCounts(b) {
    const { loaded } = b, total = changeLog?.total, shown = changeShown(b);
    const previousRange = shownChangeRange !== changeRange && changeLog && historyRanges.find(([range]) => range === shownChangeRange)?.[1];
    const count = [previousRange, ...(loaded && !custom?.changes?.step ? [shown !== total && `最近 ${num(shown)} 条`, Number.isFinite(total) && `共 ${num(total)} 条`] : [])].filter(Boolean).join(' · ');
    const status = changeIssue === true ? !changeLog && U.waitWord : changeIssue || (!changeLog && U.waitWord);
    const cutoff = changeLog?.source_at || changeLog?.at;
    const scope = changeLog && '只列归这个项目的改动，含配套库的相关提交；同一天说法相同的并成一条；快照、机器人和合并提交不列。';
    const impact = proj?.changes7;
    const different = changeRange === '7d' && shownChangeRange === changeRange && Number.isFinite(total) && Number.isFinite(impact) && total !== impact;
    const difference = different && (custom?.changeDifference || '页头“主仓近 7 天影响改动”数的是写了“变化：”说明的提交，所以两个数不一样。');
    if (custom?.compactChangeNotes) {
      const summary = [esc(previousRange || ''), Number.isFinite(total) && `共 ${num(total)} 条`, cutoff && U.nowrap(`截至 ${historyStamp(cutoff)}`)].filter(Boolean);
      b.note.hidden = !summary.length && !status;
      U.html(b.note, [summary.join(' · '), status && readingHtml(status, v => U.fieldHtml(v, { name: '改动记录', kind: projectViewer }))].filter(Boolean).join('<br>'), false);
      b.explain.hidden = !scope && !difference;
      U.html(b.explain, [scope, difference].filter(Boolean).map(esc).join('<br>'), false);
      return;
    }
    b.note.hidden = !count && !status && !cutoff && !scope;
    const summary = [esc(count), cutoff && U.nowrap(`数据截至 ${historyStamp(cutoff)}`)].filter(Boolean).join(' · ');
    U.html(b.note, [summary, scope, difference, status && readingHtml(status, v => U.fieldHtml(v, { name: '改动记录', kind: projectViewer }))].filter(Boolean).join('<br>'), false);
  }
  const artifactCutoff = () => arts?.checked_at || arts?.source_at || arts?.at ||
    (custom?.artifactCount && arts && artifactSample?.data === arts && artifactSample.meta.at);
  function showArtifactCutoff(b) {
    if (!b || !artsState) return;
    if (!artifactVersion && artifactCutoff()) return U.blockNote(b.el, { fallbackNote: '' });
    const state = b.pageWaiting ? { ...artsState, data: arts, fallbackNote: true } : artsState;
    showRefreshCutoff(b.el, state, historyStamp);
  }
  function artifactPage(b, items, size) {
    if (!b.artifactPager) {
      const pager = b.artifactPager = document.createElement('nav');
      pager.className = 'pj-artifact-pages';
      pager.setAttribute('aria-label', '产物分页');
      b.page.after(pager);
      pager.onclick = e => {
        const button = e.target.closest('[data-artifact-step]');
        if (!button || button.disabled) return;
        b.artifactPage += Number(button.dataset.artifactStep);
        renderBoard(false);
      };
    }
    const count = Math.max(1, Math.ceil(items.length / size));
    const index = b.artifactPage = Math.min(b.artifactPage || 0, count - 1);
    b.artifactPager.hidden = !items.length;
    U.html(b.artifactPager, `<button type="button" class="more" data-artifact-step="-1"${index === 0 ? ' disabled title="已是第一页，不能再往前翻"' : ''}>‹ 上一页</button>
      <span aria-live="polite">${index + 1} / ${count}</span>
      <button type="button" class="more" data-artifact-step="1"${index + 1 === count ? ' disabled title="已到末页，不能再往后翻"' : ''}>下一页 ›</button>`, false);
    return items.slice(index * size, (index + 1) * size);
  }
  const countFromArtifacts = id === 'agents' || id === 'wly0829.cn' || !!custom?.artifactCount;
  function showArtifacts(data) {
    const update = () => {
      const changedTotal = countFromArtifacts && arts?.total !== data.total;
      arts = data;
      if (!first) {
        renderBoard(true);
        if (changedTotal && proj) renderStrip(proj);
      }
    };
    if (arts && !first) U.anchor(update); else update();
    if (!first) jump();
  }
  function acceptArtifactSample(data, meta, recover = true) {
    if (!sameViewer(meta) || !Array.isArray(data?.items) || artifactSample?.meta.at === meta.at) return;
    artifactSample = { data, meta };
    const loading = prefetchArtifacts(artifactSample, recover);
    if (!arts || !data.next) showArtifacts(data);
    return loading;
  }
  function prefetchArtifacts(sample = artifactSample, recover = true) {
    if (!sample?.data.next) return;
    const current = () => sample === artifactSample;
    let changed = false;
    // 游标从首包算起。访客直读和电脑回包也必须是同一份成品。
    return sample.loading ??= U.refillList(sample, () => Infinity, async cursor => {
      const result = await window.Live.get(artifactResource + (params.has('fixture') ? `-${enc(cursor)}` : ''), { cursor });
      if (result?.meta?.at === sample.meta.at) return result;
      changed ||= !!result?.meta?.at;
      return null;
    }, current).then(async data => {
      if (!current()) return;
      if (data) {
        sample.data = data;
        showArtifacts(data);
      } else if (changed && recover) {
        const latest = await window.Live.get(artifactResource, { refresh: '1' }, undefined, true);
        if (current() && latest?.meta?.at) return acceptArtifactSample(latest.data, latest.meta, false);
      }
    }).finally(() => {
      sample.loading = null;
      if (current() && arts?.next && !first && !artifactVersion && custom?.artifactPageSize) renderBoard(false);
    });
  }
  async function loadArtifacts(b) {
    if (!arts?.next) return;
    const generation = audience, range = artifactRange, label = b.page.innerHTML, before = b.groupSrc?.length || 0;
    const sample = artifactSample;
    b.page.disabled = true; U.html(b.page, U.busyHtml(), false);
    try {
      b.pageWaiting = true; showArtifactCutoff(b);
      await prefetchArtifacts();
      if (sample !== artifactSample && arts?.next) await prefetchArtifacts();
      if (generation !== audience || range !== artifactRange) return;
      if (!arts?.next && !artifactVersion && !b.artifactPager) {
        b.reveal ??= new Map();
        b.reveal.set('', Math.max(0, before - (b.groupPreview || 0) + (b.step || BATCH.rows)));
        renderBoard(true);
      } else if (arts?.next) {
        const readAt = arts.source_at || arts.at, status = missingText(artsState);
        if (artifactVersion) b.versionFailed = status;
        b.note.hidden = false; U.html(b.note, [readingHtml(status), readAt && `数据截至 ${esc(dayStamp(readAt))}`].filter(Boolean).join(' · '));
      }
    } finally { b.pageWaiting = false; showArtifactCutoff(b); b.page.disabled = false; U.html(b.page, label, false); }
  }
  // 从规则页按版本跳进来（?artifact=E…）：这一版不在已读到的几页里，就接着往后读，读到这一版或读完为止（R55）
  const publicRuleVersion = it => [it.public_title, it.title, it.recent_title]
    .map(value => /^(E\d+)\s*(?:[｜|：:]|规则更新)/.exec(U.fieldText(value, 'public'))?.[1]).find(Boolean);
  const versionHit = it => it.kind === 'rules' && (projectViewer === 'public' ? publicRuleVersion(it)
    : typeof it.title === 'string' && /^(E\d+)\s*｜/.exec(it.title)?.[1]) === artifactVersion;
  async function readVersion(b) {
    if (b.versionRead) return;
    b.versionRead = true;
    try {
      while (artifactVersion && arts?.next && !arts.items?.some(versionHit)) {
        const cursor = arts.next;
        await loadArtifacts(b);
        if (arts?.next === cursor) { b.versionFailed ||= missingText(artsState); renderBoard(false); break; }
      }
    } finally { b.versionRead = false; }
  }
  function graphBlock(key, label) {
    const b = block(key, 'figs'); b.el.classList.add('pj-sec--chart');
    U.html(b.head, `<b>${custom?.headingIcon?.(key) || ''}${keepWords(esc(label))}</b>`); b.main.hidden = true;
    if (!b.viz) { b.viz = document.createElement('div'); b.viz.className = 'pj-viz'; b.cutoff.after(b.viz); }
    drawRecordCutoff(b); return b;
  }
  // 热门页榜：先读第一页、先露 5 行，往下一批一批露，露完了再读下一页（R147）；每天的柱子图仍读全再画
  const PAGE_NAMES = { '/': '首页', '/live/': '实况', '/skills/': '技能', '/projects/': '项目', '/rules/': '规则' };
  function pageRankRow(r) {
    const V = window.LiveProjectViz, partial = V.lower(r, 'opens');
    return { key: r.page, name: r.title || r.name || PAGE_NAMES[r.page] || r.page, value: r.opens, text: r.opens == null ? missingMetric(r) : partial ? `至少 ${r.opens} 次` : undefined, nextAt: r.nextAt, sub: partial ? V.gap(r) : r.note, hue: 'blue' };
  }
  async function loadGraph(b, m) {
    b.metric = m;
    const sameAudience = b.chartRequest?.viewerEpoch === audience;
    const sourceAt = sameAudience ? b.chartRequest.sourceAt : null;
    if (!sameAudience) { delete b.viz._paged; U.html(b.viz, ''); b.recordStaleAt = null; drawRecordCutoff(b); }
    const request = b.chartRequest = { viewerEpoch: audience, sourceAt };
    const current = () => request.viewerEpoch === audience && b.chartRequest === request;
    const cutoff = at => { b.recordStaleAt = at; drawRecordCutoff(b); };
    const paged = m.id === 'top_pages' && window.ProjectSiteReadings?.pagedRank;
    const read = cursor => window.Live.get(`projects/${enc(id)}/records${params.has('fixture') ? `-${enc(m.section)}` : ''}`, { section: m.section, cursor });
    const seen = new Set(), rows = [];
    let cursor = null, result, staleAt = null;
    do {
      result = await retryPage(() => read(cursor), current, () => cutoff(request.sourceAt));
      if (!current()) return;
      const next = result?.data?.next;
      if (!sameViewer(result?.meta) || !Array.isArray(result?.data?.items) || result.readFailed ||
          result.meta?.status >= 400 || !paged && next && (next === cursor || seen.has(next))) {
        b.chartLoaded = false;
        if (request.sourceAt && (!result?.meta || sameViewer(result.meta))) cutoff(request.sourceAt);
        else b.viz.innerHTML = `<p class="pj-note">${readingHtml(missingText(result))}</p>`;
        balance(); return;
      }
      if (isStale(result.data)) staleAt ||= result.data.at || result.meta.at;
      if (cursor) seen.add(cursor);
      rows.push(...result.data.items); cursor = next;
    } while (cursor && !paged);
    request.sourceAt = result.data.source_at || result.data.at || result.meta?.at;
    cutoff(staleAt);
    const after = next => next ? async retrying => {
      const page = await retryPage(() => read(next), current, () => { cutoff(staleAt || request.sourceAt); retrying?.(); });
      if (!(page?.meta?.status < 400 && Array.isArray(page.data?.items) && sameViewer(page.meta))) return null;
      cutoff(staleAt);
      return { rows: page.data.items.map(pageRankRow), load: after(page.data.next) };
    } : null;
    if (paged) window.ProjectSiteReadings.pagedRank(b.viz, { rows: rows.map(pageRankRow), total: result.data.total, load: after(cursor), rank: { unit: '次', empty: '这段时间没有打开记录' } });
    else window.LiveProjectViz.chart(b.viz, m.id, rows);
    const { line, extra } = lineOf(m);
    b.note.hidden = !line; U.html(b.note, line ? subText(line) : '');
    b.explain.hidden = !extra.length; U.html(b.explain, extra.join('<br>'));
    balance();
  }
  // —— 摆卡片 ——
  // 同一个 group 的块合进一张卡；左边（项目自己的段）、右边（最近产物、技能使用等）交替排先后，“更多数据”和安静的小字排最后；
  // 再按卡的实际高度，一张一张放进更矮的那一栏（layout.js 的 split）。旧摆法还够齐就不挪，免得刷新时卡片换栏。
  const cards = new Map();
  let laidOut = [];
  function cardOf(key) {
    let c = cards.get(key);
    if (c) return c;
    const el = document.createElement('section');
    el.className = 'pj-card glass';
    el.dataset.card = key;
    const link = document.createElement('a'), btn = document.createElement('button');
    link.className = 'pj-all'; link.hidden = true;
    btn.className = 'pj-all'; btn.type = 'button'; btn.hidden = true; btn.setAttribute('aria-expanded', 'false');
    el.append(link, btn);
    c = { key, el, link, btn, col: null, toggle: null };
    btn.addEventListener('click', () => c.toggle?.());
    cards.set(key, c);
    return c;
  }
  // 卡右上角“看全部 ›”：先看卡里第一块（不算逐项清单那几行）——有逐项明细去明细，有收着的原地展开；
  // 整张卡只有一行逐项清单时去那一行的明细
  const synced = new WeakSet();
  function setAll(c, list) {
    const content = list.filter(b => !b.headOnly && !b.quiet), rows = content.filter(b => !b.array);
    let pick = null;
    // 右上角“看全部 ›”只用来去逐项明细；原地展开的改成卡里一批一批露（R147），右上角不再一下全摊开
    for (const b of rows) {
      if (b.allHref) { pick = { href: b.allHref, b }; break; }
      if (b.allFold && !b.more.hidden || b.main?.querySelector?.('.pj-step, details') || b.allDetails?.isConnected) break;
    }
    if (!pick && !rows.length && content.length === 1 && content[0].allHref) pick = { href: content[0].allHref, b: content[0] };
    // 右上角接管了的那个“展开”不再在卡底重复露一次
    c.el.querySelectorAll('.pj-led').forEach(n => n.classList.remove('pj-led'));
    c.link.hidden = !pick?.href; c.btn.hidden = !(pick?.fold || pick?.details); c.toggle = null;
    if (pick?.href) {
      c.link.href = pick.href; U.html(c.link, '看全部 <span class="more__chev">›</span>');
      if (pick.b.link.getAttribute('href') === pick.href) { pick.b.link.hidden = true; pick.b.foot.hidden = pick.b.more.hidden; }
      return;
    }
    const target = pick?.fold || pick?.details;
    if (!target) return;
    target.classList.add('pj-led');
    const open = () => pick.fold ? pick.fold.getAttribute('aria-expanded') === 'true' : pick.details.open;
    const sync = () => { c.btn.setAttribute('aria-expanded', String(open())); U.html(c.btn, `${open() ? '收起' : '看全部'} <span class="more__chev">›</span>`); if (pick.b.changes) changeCounts(pick.b); };
    c.toggle = () => { if (pick.fold) pick.fold.click(); else pick.details.open = !pick.details.open; sync(); };
    if (!synced.has(target)) { synced.add(target); target.addEventListener(pick.fold ? 'click' : 'toggle', () => requestAnimationFrame(() => cards.forEach(card => card.sync?.()))); }
    c.sync = sync; sync();
  }
  // 一张卡只有一个“说明”：卡里各块收着的说明合在卡底（逐项清单那几行、小标题的前面带上名字）；各块一样的截止时刻只写一次
  function cardTail(c, list) {
    if (!c.tail) {
      c.tail = document.createElement('div'); c.tail.className = 'pj-tail pj-card__tail';
      c.tail.innerHTML = '<details class="pj-notes"><summary class="live-disclosure"><span class="disclosure-closed">说明</span><span class="disclosure-open">收起说明</span><span class="disclosure-chev">›</span></summary><div class="pj-note"></div></details><span class="pj-cut"></span>';
    }
    if (c.el.lastElementChild !== c.tail) c.el.append(c.tail);
    const name = b => b.array ? metricText(b.metric?.label || '') : b === list[0] || b.head?.hidden ? '' : b.head?.querySelector('b')?.textContent || '';
    const cuts = [...new Set(list.map(b => b.cut && !b.cut.hidden ? b.cut.textContent.trim() : '').filter(Boolean))];
    const parts = list.filter(b => b.explain && !b.explain.hidden && b.explain.innerHTML.trim()).map(b => { const n = name(b); return `${n ? `<b>${esc(n)}</b>：` : ''}${b.explain.innerHTML}`; });
    if (cuts.length > 1) parts.push(...cuts.map(esc));
    const box = c.tail.querySelector('.pj-note'), html = keepWords(parts.join('<br>'));
    if (box.innerHTML !== html) box.innerHTML = html;
    c.tail.querySelector('.pj-notes').hidden = !parts.length;
    const cut = c.tail.querySelector('.pj-cut'); cut.hidden = cuts.length !== 1;
    const link = list.find(b => b.tailLink)?.tailLink;
    const currentLink = c.tail.querySelector('.pj-tail-link');
    if (link && !currentLink) cut.insertAdjacentHTML('beforebegin', `<span class="pj-tail-link">${link}</span>`);
    else if (!link) currentLink?.remove();
    U.html(cut, cuts.length === 1 ? esc(cuts[0]) + (list.find(b => b.cutBadges)?.cutBadges || '') : '', false);
    const links = list.find(b => b.footerLinks)?.footerLinks;
    if (links && !c.footerLinks) {
      c.footerLinks = document.createElement('div');
      c.footerLinks.className = 'pj-tail-links';
      cut.before(c.footerLinks);
    }
    if (c.footerLinks) { c.footerLinks.hidden = !links; U.html(c.footerLinks, links || '', false); }
    c.tail.hidden = !parts.length && cuts.length !== 1 && !link && !links;
    for (const b of list) { const said = b.array && b.moment && b.head?.querySelector('.pj-record-moment'); if (said) said.hidden = cuts.length === 1 && cuts[0] === b.moment; }
  }
  function groupsOf(list) {
    const out = new Map();
    for (const b of list) { const key = b.group || b.key; if (!out.has(key)) out.set(key, { key, blocks: [], quiet: true }); const g = out.get(key); g.blocks.push(b); g.quiet &&= !!b.quiet; }
    return [...out.values()];
  }
  function inOrder(host, els) { els.forEach((el, i) => { if (host.children[i] !== el) host.insertBefore(el, host.children[i] || null); }); }
  function fitGridRows(host) {
    const cards = [...host.children], rows = new Map();
    for (const card of cards) card.style.gridColumn = '';
    const columns = getComputedStyle(host).gridTemplateColumns.split(' ').length;
    if (columns < 2) return;
    const right = host.getBoundingClientRect().right;
    for (const card of cards) {
      const row = rows.get(card.offsetTop) || [];
      row.push(card); rows.set(card.offsetTop, row);
    }
    for (const row of rows.values()) {
      const last = row.at(-1);
      if (last.getBoundingClientRect().right >= right - 2) continue;
      const used = row.slice(0, -1).reduce((n, card) => n + (Number(/span (\d+)/.exec(getComputedStyle(card).gridColumn)?.[1]) || 1), 0);
      last.style.gridColumn = `span ${columns - used}`;
    }
  }
  function arrange(left, right) {
    const late = g => g.key === 'more-data' || g.quiet, L = groupsOf(left), R = groupsOf(right).filter(g => !L.some(l => l.key === g.key));
    const l = L.filter(g => !late(g)), r = R.filter(g => !late(g)), seq = [];
    for (let i = 0; i < Math.max(l.length, r.length); i++) { if (l[i]) seq.push(l[i]); if (r[i]) seq.push(r[i]); }
    seq.push(...[...L, ...R].filter(late).sort((a, b) => a.quiet - b.quiet));
    for (const g of seq) {
      const c = g.card = cardOf(g.key);
      c.el.classList.toggle('pj-card--quiet', g.quiet); c.el.classList.toggle('glass', !g.quiet);
      g.blocks.forEach((b, i) => { const at = c.el.children[i + 2]; if (at !== b.el) c.el.insertBefore(b.el, at || null); });
      for (const el of [...c.el.querySelectorAll(':scope > .pj-sec')]) if (!g.blocks.some(b => b.el === el)) { el.remove(); if (el.id) blocks.delete(el.id); }
      setAll(c, g.blocks); cardTail(c, g.blocks);
    }
    for (const [key, c] of cards) if (!seq.some(g => g.key === key)) { for (const el of [...c.el.children].slice(2)) if (el.id) blocks.delete(el.id); c.el.remove(); cards.delete(key); }
    const shown = seq.filter(g => !g.quiet).length;
    board.hidden = !seq.length;
    laidOut = seq.filter(g => g.key !== 'project-history' || custom?.historyInGrid);
    board.classList.toggle('is-single', laidOut.length < 2);
    document.body.classList.toggle('pj-sparse', !!proj && shown <= 1);
    // 先放进原来那一栏（新卡放左栏），两栏一样宽，量出来的高度就是摆好以后的高度
    for (const g of seq) { const host = g.key === 'project-history' && !custom?.historyInGrid ? board : g.card.col === 1 && laidOut.length > 1 ? side : main; if (g.card.el.parentNode !== host) host.append(g.card.el); }
    balance();
    return seq;
  }
  function balance() {
    const seq = laidOut;
    if (!seq.length) return;
    for (const g of seq) cardTail(g.card, g.blocks);
    if (custom?.grid) {
      const rank = key => custom.grid.includes(key) ? custom.grid.indexOf(key) : custom.grid.length;
      const ordered = [...seq].sort((a, b) => rank(a.key) - rank(b.key));
      inOrder(main, ordered.map(g => g.card.el));
      ordered.forEach(g => g.card.col = 0);
      if (!custom.fixedGrid) fitGridRows(main);
      return;
    }
    if (seq.length < 2) { inOrder(main, seq.map(g => g.card.el)); seq.forEach(g => g.card.col = 0); return; }
    // 摆齐的算法在 layout.js；那个文件没取到时卡片留在原来那一栏，不让整页出错
    const PL = window.ProjectLayout;
    if (!PL) return;
    // 按卡里有几段、几行、几格、几张图估分量来摆，不按像素高度：两版的字长短不一样（访客版换了说法、挂的签不同），按高度摆会一版一个样，
    // 同一张卡两版要放在同一栏同一处（本人定的两版前后端一套）。收着没露的行不算
    const shown = (el, sel) => [...el.querySelectorAll(sel)].filter(n => !n.closest('[hidden], .fold:not(.is-open)')).length;
    const weight = el => 3 + shown(el, '.pj-part') + 1.4 * shown(el, '.row:not(.row--empty)') + 1.6 * shown(el, '.pj-fig') + shown(el, '.pj-kv__row')
      + 2 * shown(el, '.knowledge-prose') + 6 * shown(el, '.pj-viz:not(:empty), .fin-chart') + shown(el, '.pj-note, .pj-hidden');
    const weights = seq.map(g => weight(g.card.el));
    // 项目自己定了哪张卡放哪一栏的（说明书照本人定的图：左栏大卡＋最近改动，右栏最近改过的 5 张＋材料和依据），照它摆
    const fixed = custom?.columns?.(seq.map(g => g.key));
    // 最近改动钉在左栏、最近产物钉在右栏：两版卡片高度不一样，不钉会一版改动在左、一版产物在左（本人定的两版前后端一套）
    const pins = seq.map(g => g.blocks.some(b => b.changes) ? 0 : g.blocks.some(b => b.artifacts) ? 1 : undefined);
    let cols = Array.isArray(fixed) && fixed.length === seq.length ? fixed : PL.split(weights, 0, pins);
    // 钉完以后全落在左栏、右半边空着的（账房只有“钱现在有多少”和“最近改动”两张），最近改动不钉，放到右栏并排
    if (cols !== fixed && cols.every(c => c === 0)) cols = PL.split(weights, 0, pins.map(p => p === 0 ? undefined : p));
    inOrder(main, seq.filter((_, i) => cols[i] === 0).map(g => g.card.el));
    inOrder(side, seq.filter((_, i) => cols[i] === 1).map(g => g.card.el));
    seq.forEach((g, i) => g.card.col = cols[i]);
  }

  // 规则仓“更多数据”里 11-15 那次一次性摸底（fd03_*，“11-15 检查时……”）不会再更新，智能体页都有，不摆
  const surveyRow = m => id === 'agents' && (/^fd03_/.test(m.id) || /^11-15 检查时/.test(String(m.label || '')));
  // 一段一张卡：同一段的数、逐项清单那几行、图都带同一个 group，摆的时候合进一张卡
  let visitorAt;
  function renderBoard(animate, openingReadings) {
    if (custom?.ownsBoard) { arrange(custom.board(proj, projectViewer, graphBlock, board, { arts, artsState, changeLog, changeIssue, loadChanges, pcActions, route, visitorAt }), []); U.land(); return; }
    const left = [], right = [], V = window.LiveProjectViz;
    const allMetrics = (proj?.sections || []).flatMap(s => s.metrics || []), skillUsage = id === 'agents' ? V.skillData(allMetrics) : null;
    // 项目主包还没回来时，由页头显示请求状态。
    if (proj) {
      if (custom?.board) {
        const graph = id === 'pcconfig' ? (key, title) => graphBlock(key === 'artifacts' ? 'pc-artifacts-legacy' : key, title) : graphBlock;
        left.push(...custom.board(proj, projectViewer, graph, board, { additions, records, route, stamp, skillGuides, pcActions, historyRange, artifactAt, artifactStart, defaultArtifactRange, visitorAt, openingReadings,
          arts, extraArtifactRows, dayStamp, changeLog, changeIssue, changeRow, loadMoreChanges: () => loadChanges(), block, fill, kvRow, metricHref, value, animate }).filter(b => b.key !== 'pc-artifacts-legacy'));
      }
      for (const card of custom?.ownsSections ? [] : window.ProjectAdditions?.cards(id, proj, projectViewer, additions, stamp) || []) { const b = graphBlock(card.key, card.title); b.group = card.key; window.ProjectAdditions.render(card, b, (el, h, ...rest) => U.html(el, keepWords(h), ...rest), window.LiveViz.bars); left.push(b); }
      if (id === 'pcconfig' && !custom?.ownsSections && additions.softwareRead) left.push(softwareUnavailable(additions.softwareRead));
      const headId = typeof proj.headline === 'string' ? proj.headline : proj.headline?.id;
      for (const s of custom?.ownsSections ? [] : proj.sections || []) {
        const into = isMore(s) ? right : left;
        // 规则仓的“后台提醒程序”整块在智能体页的钩子表里，这里只留一行链过去
        if (id === 'agents' && s.id === 'hooks') {
          const b = graphBlock(s.id, ''); b.group = s.id;
          U.html(b.head, `<a class="pj-moved-head" href="/live/agents/#hooks">${keepWords('后台提醒程序跑多久、有没有出错，都在智能体页的钩子表')}&nbsp;<span class="more__chev">›</span></a>`);
          U.html(b.viz, ''); into.push(b);
          continue;
        }
        const readings = id === 'wly0829.cn' ? window.ProjectSiteReadings : null;
        if (readings && s.id === 'site-visitors') {
          const b = graphBlock(s.id, s.label || '网站有谁来看');
          readings.visitors(b.viz, s, projectViewer, stamp);
          into.push(b);
          continue;
        }
        if (readings && s.id === 'site_update_todo') {
          const b = block(s.id, 'kv'), rows = readings.todoRows(s, kvRow, stamp);
          fill(b, { section: s, label: s.label || '下次更新网站要补什么', rows, limit: rows.length, empty: '没有记录' }, animate);
          into.push(b);
          continue;
        }
        const sectionNote = id === 'daily-preferences' && s.id === 'understanding' && typeof s.note === 'string'
          ? s.note.replace('资料速查只给标题，金额、测量值和秘密不进入页面。', '资料速查明细会显示已记录的数值和单位。')
          : s.note;
        const repeatedNote = sectionNote && s.metrics?.some(m => m.note === sectionNote || m.scope === sectionNote) ? sectionNote : '';
        const shared = ['scope', 'note', 'gap'].map(key => { const text = s.metrics?.[0]?.[key]; return typeof text === 'string' && text && s.metrics.every(m => m[key] === text) ? text : ''; });
        const descriptions = [s.about, s.scope || (s.id === 'growth' ? s.metrics?.find(m => m.scope)?.scope : ''), repeatedNote, ...shared].filter(Boolean);
        // 卡头只露一句（这一段回答你什么），段的口径、共同的说明收进卡底“说明”
        const [about = '', ...told] = [...new Set(descriptions.map(metricNote).filter(Boolean))];
        // 后台在这一段的说明上标了 visitor_labels.note 的，说明后面挂现有的小签
        const noteText = sectionNote && metricNote(sectionNote), noteTag = noteText ? U.visitorLabel(s, 'note', '这一段的说明', projectViewer) : '';
        const explain = [...told, !repeatedNote && noteText].filter(Boolean).map(text => U.fieldHtml(text, { name: '这一段的说明', kind: projectViewer, tag: !(text === noteText && noteTag) }) + (text === noteText ? noteTag : ''));
        // 代表数已经在页头那一条里，卡里不再写一遍
        const duplicate = m => (headId != null && m.id === headId && !!headline(proj)) || (id === 'agents' && s.id === 'skills' && s.metrics.length === 1 && m.value === proj.counts?.skills);
        const intro = readings && s.id === 'scale' ? s.metrics?.find(m => m.id === 'missing_intros') : null;
        const visible = (s.metrics || []).filter(m => m !== intro && m.label && !duplicate(m) && !hideZero(m) && !(skillUsage && V.skills.includes(m.id)) && !surveyRow(m)).map(m => ({ ...m, scope: descriptions.includes(m.scope) ? null : m.scope, note: descriptions.includes(m.note) ? null : m.note, gap: descriptions.includes(m.gap) ? null : m.gap }));
        if (s.metrics?.length && !intro && !visible.length && !s.items && !s.hidden && !s.rule_history && !(s.id === 'skills' && skillUsage)) continue;
        const arrays = visible.filter(m => m.expandable && m.section);
        const metrics = visible.filter(m => !arrays.includes(m) && (!U.offline?.() || hasValue(m)));
        const hasMetrics = metrics.length || !!intro;
        let headed = false;
        if (hasMetrics || (U.offline?.() && s.metrics?.length && !arrays.length && !s.items) || (!s.metrics?.length && !s.items && !arrays.length && !s.rule_history && !(s.id === 'skills' && skillUsage))) {
          const kind = isMore(s) ? 'kv' : 'figs';
          const b = block(s.id, kind), missing = !intro && !metrics.some(hasValue) && !s.hidden && !s.hidden_text;
          b.group = s.id; b.quiet = false;
          if (missing) { if (!arrays.length && !s.items) { fill(b, { label: '', rows: [], emptyHtml: readingHtml(window.ProjectAdditions.missing(U.fieldText(s.gap || s.text, projectViewer))) }, animate); b.quiet = true; into.push(b); } } else {
          // 卡里“最后一次发生”那一句有一句占了这张卡一半以上（至少两项），就只在卡底写一次；别的句子和不够一半的跟在各项下面，免得卡底一句被当成整张卡的
          const said = new Map(); for (const m of metrics) if (m.moment) said.set(m.moment, (said.get(m.moment) || 0) + 1);
          const [common = '', times = 0] = [...said].sort((a, b) => b[1] - a[1])[0] || [], moment = times > 1 && times * 2 > metrics.length ? common : '';
          const rows = metrics.map(m => moment && m.moment === moment ? { ...m, moment_shared: true } : m).map(kind === 'kv' ? kvRow : figRow);
          if (intro) rows.splice(Math.min(rows.length, SHOW.figs - 1), 0, readings.introRow(intro, metricHref(intro)));
          fill(b, { section: s, label: s.label || '', about, explain, rows, note: '', hidden: s.items ? 0 : s.hidden, hiddenWhat: s.hidden_what, hiddenText: s.items ? '' : s.hidden_text, empty: window.ProjectAdditions.missing(U.fieldText(s.text || s.gap, projectViewer)), moment }, animate);
          into.push(b); headed = true; }
        }
        // 这一段只有逐项清单或图：卡头单独一块，写段名和那一句
        if (!headed && s.label && !s.items && (arrays.length || s.rule_history)) {
          const b = block(s.id, 'figs'); b.group = s.id; b.quiet = false;
          fill(b, { section: s, label: s.label, about, explain, rows: [], empty: '', headOnly: true }, animate);
          into.push(b);
        }
        for (const metric of arrays) {
          const m = { ...metric, section: recordSection(metric.section) };
          if (m.section && id === 'wly0829.cn' && ['daily', 'top_pages'].includes(m.id)) {
            const b = graphBlock(m.id, m.label); b.group = m.id === 'top_pages' ? m.id : s.id; (m.id === 'top_pages' ? right : into).push(b);
            U.html(b.head, `<b>${esc(m.label)}${window.ProjectAdditions?.metricCadence(m, id) || ''}</b>`);
            if (!b.chartLoaded || b.chartAt !== m.at || b.chartRequest?.viewerEpoch !== audience) { b.chartLoaded = true; b.chartAt = m.at; loadGraph(b, m); }
          } else { const b = arrayBlock(m); b.group = s.id; into.push(b); }
        }
        // 规则版本自己一张卡：卡头一句“从几时开始记”，下面版本时间线和近两周的小柱子
        if (s.rule_history) {
          const r = s.rule_history, gap = ruleHistoryGap(r), b = graphBlock('rule-history', '规则版本'); b.group = 'rule-history';
          U.html(b.head, `<b>规则版本</b>${gap ? `<span>${U.fieldHtml(gap, { name: '规则历史', kind: projectViewer })}</span>` : ''}`);
          ruleHistory(b.viz, r); b.allDetails = b.viz.querySelector('.pj-rh-events'); into.unshift(b);
        }
        if (s.items) {
          // 逐项清单：前几行在这里，全部的逐项明细在第三层（卡右上角“看全部 ›”）
          const b = block(hasMetrics ? `${s.id}-items` : s.id, 'rows'); b.group = s.id;
          fill(b, { section: s, label: hasMetrics ? '' : s.label || '', about: hasMetrics ? '' : about, explain: hasMetrics ? [] : explain, rows: U.mergePrivateRows(U.order(s.items.filter(it => it.title || it.name || it.label || it.text), attention, `project:${b.key}`, recordKey), { value: it => it.title || it.name || it.label || it.text || it, kind: projectViewer }).map(itemRow), total: s.total, recordGroup: s.id, link: { href: records(s.id), text: '逐项明细' }, note: '', hidden: s.hidden, hiddenWhat: s.hidden_what, hiddenText: s.hidden_text, empty: s.text || '没有条目' }, animate);
          into.push(b);
        }
      }
      const artifactsTarget = location.hash === '#artifacts';
      // 有专用成品区的项目仍用自己的卡；其余类别可以在卡内接通用成品行。
      if ((id === 'pcconfig' || !custom?.noArtifacts) && (artifactsTarget || proj.artifacts || arts)) {
        const b = block('artifacts', 'rows');
        b.el.classList.add('pj-sec--flat'); b.artifacts = true; b.group = custom?.artifactGroup || 'artifacts';
        const pageSize = !artifactVersion && custom?.artifactPageSize;
        // 默认仍逐批展开。项目自己指定每页大小时，用前后页。
        b.step = 5;
        const missingArts = !Array.isArray(arts?.items) && !(arts?.hidden || proj.artifacts?.hidden);
        const complete = Array.isArray(arts?.items) && !arts.next && !arts.hidden && !proj.artifacts?.hidden && (!arts.q || ['ok', 'stale'].includes(arts.q));
        if (autoArtifacts && !artifactVersion && (complete || arts?.items?.length)) {
          artifactRange = defaultArtifactRange(arts.items);
          autoArtifacts = false;
        }
        const start = artifactStart();
        const loadedItems = (arts?.items || []).filter(it => artifactVersion ? versionHit(it) : artifactAt(it) >= start);
        if (!artifactVersion) loadedItems.sort((a, b) => artifactAt(b) - artifactAt(a));
        const reportedTotal = artifactRange === 'all' ? arts?.total : arts?.[artifactRange === '7d' ? 'count_7d' : 'count_30d'];
        // 后一批也可能有更近的成品。取齐才能定下每页卡片的位置。
        const pagingPending = pageSize && !!arts?.next;
        const pagingLoading = pagingPending && !!artifactSample?.loading;
        b.hasNext = !artifactVersion && (pageSize ? pagingPending && !pagingLoading
          : !!arts?.next && (!Number.isFinite(reportedTotal) || loadedItems.length < reportedTotal));
        const items = pageSize ? artifactPage(b, pagingPending ? [] : loadedItems, pageSize) : loadedItems;
        const versionMore = !!artifactVersion && !items.length && !!arts?.next && !b.versionFailed;
        const sharedAt = items.length > 1 && items[0].at && items.every(it => it.at === items[0].at && it.at_precision === items[0].at_precision);
        const cutoff = artifactCutoff();
        const cutoffTime = artifactTime(cutoff);
        const beyondCutoff = !loadedItems.length && cutoffTime < start;
        const artStatus = !artsState && proj.artifacts ? U.waitWord : missingText(artsState);
        const recentEmpty = beyondCutoff ? missing(U.fieldText(arts?.gap, projectViewer), artsState) : '这段时间没有新成品';
        const empty = pagingPending ? pagingLoading ? U.waitWord : retryStatus(artsState?.nextAt)
          : arts?.hidden || proj.artifacts?.hidden ? '' : missingArts ? artStatus : versionMore ? U.waitWord
          : artifactVersion ? b.versionFailed || '这版没有改动记录' : artifactRange === 'all' ? '还没有产物' : recentEmpty;
        const emptyHtml = beyondCutoff && empty === recentEmpty ? esc(empty) : empty && readingHtml(empty, v => U.fieldHtml(metricText(v)));
        let label = artifactVersion ? `${artifactVersion} 规则改动` : (custom?.artifactLabel ?? (typeof custom?.artifactTitle === 'string' ? custom.artifactTitle : '成品'));
        const total = beyondCutoff && artifactRange !== 'all' ? null : reportedTotal ??
          (Array.isArray(arts?.items) && !arts.next && (projectViewer === 'public' || complete) ? loadedItems.length : null);
        const rangeLabel = artifactRange === 'all' ? '' : historyRanges.find(([range]) => range === artifactRange)[1];
        if (custom?.artifactCount) {
          if (Number.isFinite(total)) label += ` ${lower(arts, 'total') ? '至少 ' : ''}${num(total)} 份`;
          b.stepLabel = left => `再看 ${num(Math.min(left, b.step))} 份`;
        }
        const scope = artifactRange !== 'all' ? '' : custom?.artifactTitles
          ? [...new Set(['只列近 30 天的成品，最多 500 份', U.fieldText(arts?.text, projectViewer)]
            .map(text => text.trim().replace(/。+$/, '')))].filter(Boolean).join(' · ')
          : !arts?.next ? arts?.text : '';
        const note = artifactVersion ? arts?.text : custom?.artifactTitles ? [
          Number.isFinite(total) && `${rangeLabel}共 ${num(total)} 份`,
          scope,
          cutoff && `数据截至 ${dayStamp(cutoff)}`, custom.artifactNote || (!scope && arts?.text),
        ].filter(Boolean).join(' · ') : custom?.artifactCompactRow ? scope : '';
        if (pageSize) b.preview = pageSize;
        fill(b, { label, about: sharedAt ? (custom?.artifactTitles ? stamp : historyStamp)(items[0].at, items[0].at_precision) : '', rows: items.map((it, i) => artifactRow(it, i + (b.artifactPage || 0) * (pageSize || 0), sharedAt)), note, hidden: !artifactVersion && projectViewer === 'public' ? arts?.hidden || proj.artifacts?.hidden : 0, hiddenWhat: arts?.hidden_what || proj.artifacts?.hidden_what, empty, emptyHtml, headOnly: !pagingPending && b.hasNext && !loadedItems.length && !beyondCutoff }, animate);
        if (!artifactVersion && !custom?.artifactCompactRow && !custom?.artifactTitles) {
          const summary = [!custom?.artifactCount && Number.isFinite(total) && `${rangeLabel}共 ${num(total)} 份`,
            cutoff && `<span class="pj-nb">数据截至 ${esc(historyStamp(cutoff, arts?.checked_at ? undefined : arts?.at_precision))}</span>`, arts?.text && esc(metricText(arts.text))].filter(Boolean).join(' · ');
          b.note.hidden = !summary;
          U.html(b.note, summary, false);
        }
        if (custom?.artifactFooter) {
          b.el.classList.add('b2-artifact-footer');
          b.head.hidden = false;
          U.html(b.head, custom.artifactFooter(proj, { records, route }), false);
        }
        if (custom?.artifactExplain) {
          b.explain.hidden = false;
          U.html(b.explain, custom.artifactExplain, false);
        }
        if (artifactVersion) {
          b.el.classList.add('ab-version-artifact');
          b.head.insertAdjacentHTML('beforeend', `<a class="ab-link ab-return" href="${esc(route('/live/project/?id=agents#artifacts'))}">‹ 返回成品</a>`);
        } else if (!custom?.compactArtifacts) historyRange(b, artifactRange, range => U.anchor(() => { autoArtifacts = false; artifactRange = range; b.reveal.clear(); b.artifactPage = 0; renderBoard(false); }));
        syncPage(b);
        if (versionMore) readVersion(b);
        showArtifactCutoff(b);
        if (custom?.artifactGroup || custom?.compactArtifacts) left.push(b);
        else right.unshift(b);
      }
      const mine = changeLog?.items || [];
      if (!custom?.ownsChanges && (changeLog || changeIssue || proj.changed)) {
        const b = block('changes', 'rows'); b.group = 'changes'; b.changes = true; b.el.classList.add('pj-sec--flat', 'pj-sec--timeline');
        // 一批 10 条往下露；已读到的露完了才出“更早的改动”接着读
        b.step = BATCH.rows; b.hasNext = !!changeLog?.next;
        b.loaded = changeLog?.loaded === mine.length ? changeLog.loaded : mine.length;
        // 项目自己定先露几条、展开按钮怎么写的（手机日记本：3 条、“全部 N 条”），照它
        const preview = custom?.changes?.shown ?? changeLog?.shown;
        b.preview = Math.min(b.loaded, Number.isInteger(preview) && preview >= 0 ? preview : SHOW.rows);
        b.stepLabel = custom?.changes?.step ? (left, open) => custom.changes.step(left, open, changeLog?.total ?? b.loaded) : null;
        fill(b, { label: custom?.changeLabel || '全部变化', rows: mine.map(changeRow), headOnly: !changeLog && !mine.length, empty: '没有记录', explain: custom?.changes?.note ? [esc(custom.changes.note)] : [] }, animate);
        historyRange(b, changeRange, range => {
          autoChanges = false; changeRange = range; b.reveal.clear(); b.main.scrollTop = 0;
          publishChanges(true); readChanges();
        });
        const changed = !changeLog && proj.changed?.at ? projectChange(proj.changed) : null;
        const hasText = changed?.text && !/^这次改动没有说明记录[。]?$/.test(U.fieldText(changed.text, projectViewer));
        b.reading.hidden = !changed;
        U.html(b.reading, changed ? `${U.nowrap(`项目最近改动 ${historyStamp(changed.at, changed.at_precision)}`)}${hasText ? ` · ${U.changeHtml(changed, projectViewer)}` : ''}` : '');
        syncPage(b);
        right.push(b);
      }
      const local = localChanges;
      if (local?.commits > 0 || local?.files > 0) {
        const b = block('unpushed', 'rows');
        if (custom?.unpushedGroup) b.group = custom.unpushedGroup;
        const commits = local.commits > 0 && `${num(local.commits)} 个提交没推送`;
        const files = local.files > 0 && `${num(local.files)} 个文件改了还没提交${local.commits === 0 ? '，提交都已推送' : ''}`;
        const said = [commits, files, local.note && U.fieldText(local.note, projectViewer)].filter(Boolean).join(' · ');
        fill(b, { label: '本地还没推的改动', rows: [{ key: 'local', cls: 'row row--flat', html: `<span></span><p class="row__sub">${esc(said)}</p>` }] }, animate);
        b.note.hidden = !local.at;
        U.html(b.note, local.at ? U.nowrap(`数据截至 ${historyStamp(local.at)}`) : '', false);
        if (custom?.unpushedGroup) left.push(b); else right.push(b);
      }
      // 整段都不对外的
      const hidden = Math.max(0, (proj.hidden || 0) - (proj.sections || []).reduce((n, s) => n + (s.hidden || 0), 0));
      const changeHidden = proj.changes?.hidden || {}, hiddenNotes = [hidden && U.hiddenMore?.(hidden, '个', proj.hidden_what || '条目'), changeHidden.project_repositories && U.hiddenMore?.(changeHidden.project_repositories, '个', '项目'), changeHidden.project_changes && U.hiddenMore?.(changeHidden.project_changes, '条', '项目变化')].filter(Boolean);
      if (projectViewer === 'owner' && hiddenNotes.length) {
        const b = block('pj-hidden', 'figs');
        fill(b, { label: '', rows: [], empty: hiddenNotes.join(' · ') }, animate);
        b.el.classList.add('pj-sec--quiet'); b.group = 'pj-hidden'; b.quiet = true;
        left.push(b);
      }
    }
    if (proj) custom?.orderSections?.(left, right);
    const history = id === 'career-development' || custom?.ownsChanges || custom?.separateHistory ? [] : ['changes', ...(custom?.historyInGrid ? [] : ['unpushed']), ...(custom?.artifactTitles ? [] : ['artifacts'])]
      .map(key => blocks.get(key))
      .filter(b => b && (b.key !== 'artifacts' || b.artifacts) && (left.includes(b) || right.includes(b)));
    for (const b of history) b.group = 'project-history';
    arrange(left.filter(b => !history.includes(b)), right.filter(b => !history.includes(b)).concat(history));
    const gallery = custom?.interfaceCard && blocks.get(custom.interfaceCard)?.viz;
    if (gallery && !interfaceLoad) {
      interfaceLoad = import('/live/project/interface.js')
        .then(module => module.mountInterface(id, gallery, keepWords, { embedded: true, note: custom.interfaceNote, pageSize: custom.interfacePageSize, foldRest: custom.interfaceFoldRest, foldLabel: custom.interfaceFoldLabel }))
        .catch(() => { interfaceLoad = null; });
    }
    // 首次跳到分段后，晚到的项目数据可能把卡片移到另一栏。
    if (deepLink && deepLink.y === scrollY) {
      const target = document.getElementById(deepLink.id);
      const heading = target?.querySelector('.pj-part') || target;
      const top = heading?.getBoundingClientRect().top;
      const barBottom = Math.max(0, document.getElementById('topbar')?.getBoundingClientRect().bottom || 0);
      if (top < barBottom || top > innerHeight - 40) {
        deepLink = null;
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
    U.land();
  }

  // 规则版本：逐版时间线（现役的那一颗绿）＋近两周发布、退回的小柱子；完整说明收在“看全部”里
  function ruleHistoryGap(history) {
    const from = history.events_observed_from || history.observed_from;
    return from && history.history_gap ? `${stamp(from)} 开始观察，之前的发布、退回流水不完整` : history.history_gap;
  }
  function ruleHistory(host, history) {
    const signature = JSON.stringify([history, !!U.offline?.(), projectViewer]);
    if (host.dataset.history === signature) return;
    host.dataset.history = signature;
    const left = host.querySelector('.pj-tl')?.scrollLeft;
    const text = v => U.fieldHtml(v, { name: '规则历史', kind: projectViewer });
    const kept = (history.events || []).filter(e => /^E\d+$/.test(e.version));
    const events = kept.map(e => {
      const when = e.at ? `${stamp(e.at)} 生效` : '生效时间 · 待补读数';
      return text([e.version, { published: '发布', rolled_back: '退回' }[e.kind], when, e.observed_at && `观察于 ${stamp(e.observed_at)}`, e.created_at && `目录创建于 ${stamp(e.created_at)}`, e.time_gap].filter(Boolean).join(' · ')).replace(/^E\d+(?= · |$)/, ruleLink);
    });
    const historyGap = ruleHistoryGap(history);
    const gaps = [historyGap, ...(history.weekly || []).filter(w => !w.complete).map(w => `${w.week} 这一周未观察完整：已观察到发布 ${w.observed_published == null ? '待补读数' : `${w.observed_published} 次`}、退回 ${w.observed_rolled_back == null ? '待补读数' : `${w.observed_rolled_back} 次`}`)].filter(Boolean);
    const line = ruleTimeline(kept, history.current_version, text);
    const two = window.ProjectLayout?.twoWeeks(history) || [], max = Math.max(1, ...two.flatMap(w => [w.published, w.rolled_back].filter(Number.isFinite)));
    const bar = (w, key, cls) => Number.isFinite(w[key]) ? `<span class="pj-wk__bar ${cls}" style="--h:${(w[key] / max * 100).toFixed(1)}%"><b>${w.partial && w[key] > 0 ? '至少 ' : ''}${w[key]}</b><i></i></span>` : `<span class="pj-wk__bar ${cls}" style="--h:0%"><b>—</b><i></i></span>`;
    const week = w => `<div class="pj-wk__bars">${w.published == null && w.rolled_back == null ? '<span class="pj-wk__nil">无记录</span>' : bar(w, 'published', 'is-pub') + bar(w, 'rolled_back', 'is-back')}</div>`;
    // 近两周合计：两周都读到才写合计；有一周没观察完整写“至少”
    const total = key => { const got = two.map(w => w[key]).filter(Number.isFinite); return got.length ? `${two.some(w => w.partial && w[key] > 0) ? '至少 ' : ''}${got.reduce((a, b) => a + b, 0)} 次` : '没有记录'; };
    // 两周都没有任何记录：不画两个空框
    const chart = !two.some(w => w.published != null || w.rolled_back != null) ? '' : `<div class="pj-wk"><p class="pj-wk__cap"><span class="pj-wk__sum">近两周：发布 ${total('published')}、退回 ${total('rolled_back')}</span><span class="pj-wk__legend"><span><i class="is-pub"></i>发布</span><span><i class="is-back"></i>退回</span></span></p><div class="pj-wk__plot">${two.map(week).join('')}</div><div class="pj-wk__x">${two.map(w => `<span>${text(w.label)}</span>`).join('')}</div></div>`;
    // 逐版记录和更早没记录的缘由收在“逐版记录”里；打开先列 10 条，一次多露 10 条，露到底“收起”（R147）
    U.html(host, `${line || chart ? `<div class="pj-rh pj-rh--narrow">${line}${chart}</div>` : ''}${events.length || gaps.length ? `<details class="pj-rh-events"><summary class="live-disclosure"><span class="disclosure-closed">逐版记录（${events.length} 条）</span><span class="disclosure-open">收起逐版记录</span><span class="disclosure-chev">›</span></summary><div class="pj-rh-list"></div>${gaps.length ? `<p class="pj-note">${keepWords(gaps.map(text).join(' · '))}</p>` : ''}</details>` : ''}`);
    // 最新的在上，和上面的逐版时间线、“最近改动”一样新的在前；先露最近 10 个版本，再往更早的露（主持 11-26 10:3x 定）
    host._ruleEvents = [...events].reverse();
    const opened = host.querySelector('.pj-rh-events');
    if (opened && !opened._stepBound) { opened._stepBound = true; opened.addEventListener('toggle', () => { if (!opened.open) { host._ruleShown = 0; drawRuleEvents(host); } }); }
    drawRuleEvents(host);
    const axis = host.querySelector('.pj-tl');
    if (axis && !axis._whole) {
      // 对齐到整格：离右边框最近的那一颗的右边对上右边框（r6 拍到过整条轴偏了约 18 像素，右端时间被裁、左端露出上一颗的残字）
      axis._snap = () => {
        const edge = axis.getBoundingClientRect().right, off = [...axis.children].map(li => li.getBoundingClientRect().right - edge).reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a, Infinity);
        if (Number.isFinite(off) && Math.abs(off) > 1) axis.scrollLeft += off;
      };
      axis._whole = new ResizeObserver(() => {
        if (axis._snapFrame) return;
        axis._snapFrame = requestAnimationFrame(() => {
          axis._snapFrame = 0;
          if (axis.isConnected) axis._snap();
        });
      });
      axis._whole.observe(axis);
    }
    if (axis && left < 0) { axis.scrollLeft = left; axis._snap?.(); }
    else if (axis && !axis.firstElementChild?.matches('.is-now')) requestAnimationFrame(() => {
      const current = axis.querySelector('.is-now');
      if (current && axis.isConnected && axis.scrollLeft === 0) { axis.scrollLeft = current.getBoundingClientRect().right - axis.getBoundingClientRect().right; axis._snap?.(); }
    });
  }

  const RULE_STEP = 10;
  function drawRuleEvents(host) {
    const box = host.querySelector('.pj-rh-list');
    if (!box) return;
    const all = host._ruleEvents || [], asked = Math.min(all.length, Math.max(RULE_STEP, host._ruleShown || 0));
    const n = all.length - asked === 1 ? all.length : asked, left = all.length - n;   // 只剩一条一起露（M1190）
    box.innerHTML = all.slice(0, n).map(e => `<p>${keepWords(e)}</p>`).join('') + (all.length > RULE_STEP ? `<button class="more pj-rh-step" type="button"${left ? '' : ' data-open'}>${left ? `展开（还有 ${num(left)} 条）` : '收起'} <span class="more__chev">›</span></button>` : '');
  }
  function ruleTimeline(kept, current, text) {
    const index = kept.findLastIndex(e => e.version === current);
    const dot = (e, i) => `<li${i === index ? ' aria-current="true"' : ''} class="${i === index ? 'is-now' : e.kind === 'rolled_back' ? 'is-back' : ''}"><i></i><b>${ruleLink(text(e.version))}</b><small>${text([e.kind === 'rolled_back' && '退回', e.at ? stamp(e.at) : '时刻未留'].filter(Boolean).join(' · '))}</small>${e.time_gap ? `<small>${text(e.time_gap)}</small>` : ''}</li>`;
    return (index < 0 && current ? `<p class="pj-note">现役 ${ruleVersion(current) ? ruleLink(text(current)) : text(current)}</p>` : '') + (kept.length ? `<ol class="pj-tl" style="--rule-count:${kept.length}" tabindex="0" aria-label="逐版生效时间，北京时间">${kept.map(dot).reverse().join('')}</ol>` : '');
  }

  // —— 页头 ——
  function headline(d) {
    const h = d.headline;
    if (!h) return '';
    if (typeof h === 'object') {
      const reading = U.fieldText(h.text, projectViewer);
      return [reading && `${lower(h, 'value') && !reading.includes('至少') && !reading.startsWith('不到') ? '至少 ' : ''}${metricText(reading)}`, id === 'agents' && h.id === 'release' && h.at && `${stamp(h.at)} 生效`].filter(Boolean).join(' · ');
    }
    const m = (d.sections || []).flatMap((s) => s.metrics || []).find((x) => x.id === h);
    if (!m || !m.label || isPrivate(m) || hideZero(m)) return '';
    const v = value(m).plain;
    return v ? `${sp(m.label || '')} ${v}${id === 'agents' && m.id === 'release' && m.at ? ` · ${stamp(m.at)} 生效` : ''}` : '';
  }
  // 页头下那一条里点得过去的几格：名下任务、技能、AI 手上、等你的、最近产物；有才摆，0 不摆入口。格子的 title 是一整句（“名下自动任务 7 个”）
  const skillGuides = d => d.skills_href ? new Set(new URL(d.skills_href, location.href).searchParams.getAll('skill').filter(Boolean)).size : 0;
  function links(d, notes) {
    const c = d.counts || {};
    const out = [];
    const partial = key => c.q === 'partial' && lower(c, key);
    const cell = (label, n, unit, href, title, atLeast) => `<${href ? `a href="${esc(href)}"` : 'div'} class="pj-cell" title="${esc(title)}"><span class="pj-cell__k">${esc(label)}${href ? metricArrow : ''}</span><span class="pj-cell__v">${atLeast ? '<small class="pj-atleast">至少</small>' : ''}<b>${esc(n)}</b><small>${unit}</small></span></${href ? 'a' : 'div'}>`;
    const go = (n, label, unit, href, key) => { if (n || (n === 0 && partial(key))) out.push(cell(label, n, unit, href ? route(href) : '', `${label} ${partial(key) ? '至少 ' : ''}${n} ${unit}`, partial(key))); };
    go(c.tasks, '名下计划任务', '项', d.tasks_href || `/live/tasks/?project=${enc(d.id)}`, 'tasks');
    const supply = d.id === 'agents';
    const skillsHref = d.skills_href || ((d.sections || []).some(s => s.id === 'skills') ? '#skills' : '');
    const visible = skillGuides(d);
    if (visible && (supply || visible !== c.skills || partial('skills'))) {
      const label = Number.isFinite(c.skills)
        ? `${supply ? '提供' : '名下'} ${partial('skills') ? '至少 ' : ''}${c.skills} 个技能` : '技能讲解';
      const title = esc(`${label}，可看 ${visible} 篇讲解`);
      out.push(`<a href="${esc(route(skillsHref))}" class="pj-cell" title="${title}" aria-label="${title}"><span class="pj-cell__k">${esc(label)}${metricArrow}</span><span class="pj-cell__v"><small class="pj-atleast">可看</small><b>${visible}</b><small>篇讲解</small></span></a>`);
    } else go(c.skills, supply ? '提供' : '名下技能', supply ? '个技能' : '个', skillsHref, 'skills');
    go(c.ai, 'AI 手上', '件', d.ai_href || `/live/ledger/?project=${enc(d.id)}`, 'ai');
    go(c.need, `等${projectViewer === 'public' ? '本人的' : '你的'}`, '件', c.need > 0 ? `/live/items/?project=${enc(d.id)}` : (d.need_href || `/live/?project=${enc(d.id)}#needs`), 'need');
    const artifactLabel = custom?.artifactLabel || '成品';
    const listedTotal = countFromArtifacts && Number.isFinite(arts?.total);
    const artifactCount = listedTotal ? arts.total : d.artifacts?.count;
    const artifactPartial = listedTotal ? lower(arts, 'total') : lower(d.artifacts, 'count');
    if (artifactCount || artifactCount === 0 && artifactPartial) out.push(cell(artifactLabel, artifactCount, '份', '#artifacts',
      `${artifactLabel} ${artifactPartial ? '至少 ' : ''}${artifactCount} 份`, artifactPartial));
    if (c.q === 'partial' && c.gap) (notes || out).push(`<small class="pj-strip-note pj-count-gap">${esc(c.gap)}</small>`);
    // 冻结的项目不再采名下任务、技能，不写“还在采集”
    const missing = ['tasks', 'skills'].filter(k => k in c && c[k] == null);
    if (!notes && missing.length && !U.offline?.() && d.phase !== 'archived' && d.state !== 'frozen') out.push(`<small class="pj-strip-note pj-links-note">${esc(window.ProjectAdditions.missing(missing.length === 2 ? '名下任务、技能待补读数' : `名下${missing[0] === 'tasks' ? '任务' : '技能'}待补读数`))}</small>`);
    return out.join('');
  }
  // 那一条里不点的几格：代表数、近 7 天影响改动；有多大放在最后
  function heroCells(d) {
    // 读数是一整句话（超过 12 个字）的那一格占两格宽、照正文字号写，不当大号粗体数字。
    const sentence = text => [...String(text || '')].length > 12;
    const cell = (label, v, { sub = '', title = '', href = '', kind = '', wide = false, arrow = href ? metricArrow : '' } = {}) => `<${href ? `a href="${esc(href)}"` : 'div'} class="pj-cell${wide ? ' pj-cell--wide' : ''}"${title ? ` title="${esc(title)}"` : ''}><span class="pj-cell__k">${label}${arrow}</span><span class="pj-cell__v${kind ? ` is-${kind}` : ''}">${v}</span>${sub ? `<small class="pj-cell__sub" title="${esc(plain(sub))}">${sub}</small>` : ''}</${href ? 'a' : 'div'}>`;
    const head = [], tail = [], h = d.headline;
    const readingLabel = label => {
      const text = U.fieldHtml(label, { name: '读数', place: 'label' });
      return id === 'wly0829.cn' ? text.replace('（按浏览器算）', '<span class="live-unit">（按浏览器算）</span>') : text;
    };
    const metricId = typeof h === 'string' ? h : h?.id;
    const m = metricId && (d.sections || []).flatMap(s => s.metrics || []).find(x => x.id === metricId);
    const remote = m?.value ?? h?.value;
    const short = m && !restricted(m) && !restricted(remote) && !m.private && custom?.headline?.(m);
    if (short) {
      const { cadence } = lineOf(m);
      head.push(cell(readingLabel(short.label) + cadence, `<b>${esc(num(short.value))}</b><small>${esc(short.unit)}</small>`, { sub: esc(short.sub || '') }));
    } else if (id === 'pcconfig' && metricId === 'remote' && !restricted(h) && !restricted(h?.text) && !restricted(m) && !restricted(remote) && !m?.private && Number.isFinite(remote?.total)) {
      const words = metricText(remote.text || m?.text || h?.text || '');
      const total = lower(m, 'value') || lower(remote, 'total') ? '<small class="pj-atleast">至少</small>' : '';
      const { cadence, desktop } = m ? lineOf(m) : {};
      head.push(cell(readingLabel(m?.label || 'AI 远程用电脑') + (cadence || ''), `${total}<b>${esc(num(remote.total))}</b><small>次</small>`, { wide: true, href: m && metricHref(m), sub: esc([words, desktop].filter(Boolean).join(' · ')) }));
    } else if (h && typeof h === 'object' && h.text) {
      const { cadence, desktop } = m ? lineOf(m) : {};
      const words = headline({ ...d, headline: { ...h, at: null } });
      head.push(cell(m?.label ? readingLabel(m.label) + (cadence || '') : '现在', esc(words), { kind: 'text', wide: sentence(words), sub: id === 'agents' && h.id === 'release' && h.at ? esc(`${stamp(h.at)} 生效`) : esc(desktop || ''),
        href: id === 'agents' && h.id === 'release' && ruleVersion(h.value ?? h.text) ? RULES : '' }));
    } else if (typeof h === 'string' && headline(d)) {
      const film = id === 'video-scaffold' && m.id === 'films';
      const href = metricHref(m), v = value(m), arrow = href ? metricArrow : '';
      const { line: said, moment, cadence } = lineOf(m, v, film ? '' : arrow);
      const filmDate = film && moment && (m.at || m.source_at);
      const line = [said, film && cadence, filmDate ? esc(`${dayStamp(filmDate).split(' ')[0]}后没变过`) : moment].filter(Boolean).join(' · ');
      // 读数是一句字、超过 11 个字的（“10-04（52 天前）”，项目页卡 is-long 也从 11 个字起）：和整句读数一样占两格、一行写全，不截成“10-04（5…”
      const words = v.long || /class="pj-text"/.test(v.html) && [...v.plain].length > 11;
      const wrap = id === 'pc-panel-hub' && m.id === 'updated';
      head.push(cell(readingLabel(m.label) + (film ? arrow : cadence), v.html, { kind: film ? 'film' : words ? 'text' : wrap ? 'wrap' : '', wide: film || (v.long ? sentence(v.plain) : words), title: `${metricText(m.label)} ${v.plain}`, href, arrow: '', sub: id === 'agents' && m.id === 'release' && m.at ? esc(`${stamp(m.at)} 生效`) : line }));
    }
    if (d.changes7 != null) {
      const cutoff = d.changes7_stale && d.changes7_at && esc(`上次记录截至 ${dayStamp(d.changes7_at)}`);
      head.push(cell('主仓近 7 天影响改动', `<b>${esc(num(d.changes7))}</b><small>次</small>`, { title: `主仓近 7 天影响改动 ${num(d.changes7)} 次`, sub: cutoff || '' }));
    }
    const trend = custom?.readingCards && Array.isArray(d.activity?.commits) ? { ...d.activity, old: isStale(d) || isStale(d.activity) } : activity;
    const spark = label => commitsCell(cell, trend, label);
    if (!custom?.readingCards) head.push(spark());
    const size = d.size, bigCell = (n, unit) => { const t = big(n, unit), hit = /^([\d.,]+)\s*(.*)$/.exec(t); return hit ? `<b>${esc(hit[1])}</b><small>${esc(hit[2])}</small>` : esc(t); };
    const structuredSize = [size?.docs_chars, size?.code_chars, size?.code_lines].some(Number.isFinite);
    if (size?.text && (!structuredSize || restricted(size))) tail.push(cell('有多大', esc(size.text), { kind: 'text' }));
    else {
      if (size?.docs_chars != null) {
        const comparison = id === 'wly0829.cn' && projectViewer === 'owner' && Number.isFinite(size.public_docs_chars)
          ? `含私有来源 · 公开 ${big(size.public_docs_chars, '字')}` : '';
        tail.push(cell('文档', bigCell(size.docs_chars, '字'), { sub: esc(comparison),
          title: [`文档 ${big(size.docs_chars, '字')}`, comparison, comparison && size.public_docs_at && `公开字数截至 ${dayStamp(size.public_docs_at)}`].filter(Boolean).join(' · ') }));
      }
      // 代码：量了字数的，字数写成大数、行数用小字放在下面（本人 11-28 05:31「先写代码XX字，下面再有代码XX行」）；还没量字数的照旧只写行数，不留空格子
      const codeChars = Number.isFinite(size?.code_chars);
      if (codeChars || size?.code_lines != null) {
        const least = key => lower(size, key) ? '至少 ' : '', lines = size.code_lines != null ? `${least('code_lines')}${big(size.code_lines, '行')}` : '';
        const value = codeChars ? `${least('code_chars') ? '<small class="pj-atleast">至少</small>' : ''}${bigCell(size.code_chars, '字')}` : bigCell(size.code_lines, '行');
        tail.push(cell('代码', value, { title: `代码 ${codeChars ? [`${least('code_chars')}${big(size.code_chars, '字')}`, lines].filter(Boolean).join('、') : lines}`, sub: codeChars && lines ? `代码 ${esc(lines)}` : '' }));
      }
    }
    // 最后一格“规模 截止”：文档字数、代码行数是哪天量的（写成“11月26日 13:30”），数旧了再挂“旧了”（本人 11-28 SP1）
    // 写实际量出来的时刻（size.at）；夜里核对的时刻（source_at）只在没有 size.at 时顶上
    const sizeAt = size && (size.at || size.source_at), sizeDay = sizeAt && dayStamp(sizeAt), old = isStale(size);
    // 日期下面小字写排期（M1610）：后台给的 daily_at（北京时间“03:00”）和 next_run_at；写“开始量”，因为夜检常要几点之后才量完。两个都没给的照旧不写
    // 两半各自不断开，格子窄了只在逗号后折行；小字不撑宽格子（look.css 规模格那条）
    const daily = /^\d\d:\d\d$/.test(size?.daily_at || '') ? size.daily_at : '', next = Number.isFinite(Date.parse(size?.next_run_at)) ? dayStamp(size.next_run_at) : '';
    const halves = [daily && `每天 ${daily} 开始量`, next && `下次 ${next}${daily ? '' : ' 开始量'}`].filter(Boolean), plan = halves.join('，');
    // “旧了”签挂在格名“规模 截止”旁边（设计图在右上角），不压在日期下面
    if (sizeDay && (size.text || size.docs_chars != null || size.code_lines != null || Number.isFinite(size.code_chars))) tail.push(cell(old ? '规模数据截至<span class="pj-old">旧了</span>' : '规模数据截至', sizeDay.split(' ').map(t => `<span class="pj-no-split">${esc(t)}</span>`).join(' '),
      { kind: 'scale', sub: [daily && `<span class="pj-no-split">每天 ${esc(daily)} 开始量${next ? '，' : ''}</span>`, next && `<span class="pj-no-split">下次</span> <span class="pj-no-split">${esc(next)}</span>${daily ? '' : ' <span class="pj-no-split">开始量</span>'}`].filter(Boolean).join(''), title: `文档、代码的数据截至 ${sizeDay}${old ? '，旧了' : ''}${plan ? `；${plan}` : ''}` }));
    return { head, tail, spark, trend };
  }
  // 主仓近 30 天提交：总数＋一条小折线（后端 projects 的 activity，按天，缺少计数的日子不画，总数写“至少”）
  function commitsCell(cell, a, label = '主仓近 30 天提交') {
    const note = text => `<small class="pj-strip-note">${text}</small>`;
    if (a === undefined) return note(readingHtml());
    if (a === false) return custom?.quietCommitRetry && projectViewer === 'public' ? '' : note(readingHtml(retryStatus(activityRetryAt)));
    if (!a) return id === 'agents' ? note(esc(missing())) : '';
    if (!a.commits.length) return '';
    const vals = a.commits.map(n => (typeof n === 'number' && Number.isFinite(n) ? n : null));
    const known = vals.filter(n => n != null), total = known.reduce((s, n) => s + n, 0);
    if (!known.length) return id === 'pcconfig' && projectViewer === 'public' ? '' : note('待补读数');
    const cutoff = a.old && a.at ? note(`数据截至 ${esc(dayStamp(a.at))}`) : '';
    if (!total && (proj?.phase === 'archived' || proj?.state === 'frozen')) return '';
    const unknown = known.length < vals.length || a.partial === true || a.q === 'partial';
    const W = 120, H = 22, C = window.LiveChart, sc = C.limits([known]);
    const max = Math.max(1, sc.max), top = sc.upper ? 11 : 4;
    const x = i => i * W / Math.max(1, vals.length - 1);
    const y = n => H - 2 - Math.min(1, n / max) * (H - 2 - top);
    const trace = C.discrete(vals, x, y, { min: 0, max }, { color: 'var(--pj-spark)' });
    const line = `<path class="pj-spark__line" d="${trace.line}"/>` +
      trace.dots.map(([x,y]) => `<circle r="1.6" cx="${x}" cy="${y}"/>`).join('') +
      C.extremes(trace.marks, 0, W, top, H-2, n => num(n) + ' 次') +
      vals.map((v,i) => v == null ? '' : `<rect x="${x(i-.5)}" width="${x(1)}" height="${H}" fill="transparent"><title>${esc(a.days?.[i] || '')} ${esc(num(v))} 次</title></rect>`).join('');
    const from = a.days?.[0], to = a.days?.at?.(-1);
    const svg = `<svg class="pj-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" preserveAspectRatio="none">${line}</svg>`;
    const title = `主仓近 30 天提交 ${unknown ? '至少 ' : ''}${num(total)} 次${from && to ? `（${shortDate(from)}～${shortDate(to)}）` : ''}`;
    // 小折线放得下就在数字右边，格子太窄才折到数字下面（look.css 的 .pj-cell--spark）
    return cell(label, `${unknown ? '<small class="pj-atleast">至少</small>' : ''}<b>${esc(num(total))}</b><small>次</small>`, { title })
      .replace(/(<span class="pj-cell__v[^"]*">[\s\S]*<\/span>)<\/div>$/, `<span class="pj-cell__row">$1${svg}</span></div>`).replace('class="pj-cell"', 'class="pj-cell pj-cell--spark"') + cutoff;
  }
  // 一排最多 10 格、每格至少 106 像素（同 look.css），窄到一排放不下两格也排两列（不一格占一整行）；一排放不下时按排数均分，不让最后一格单独占一排、右边空一大片
  function fitStrip() {
    if (custom?.readingCards) return;
    const strip = part('links'), n = +strip.dataset.units || 0, css = getComputedStyle(strip);
    const min = parseFloat(css.getPropertyValue('--pj-cell-min'));
    const room = Math.min(10, Math.max(2, Math.floor((strip.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) / min)));
    strip.style.setProperty('--pj-cells', String(n <= room ? Math.max(n, 4) : Math.ceil(n / Math.ceil(n / room))));
    // 折成几排、最后一排还空着格位：最后一格往右占满（各页自己改了列数的也照实际排出来的量）
    const cells = strip.querySelectorAll(':scope > .pj-cell'), last = cells[cells.length - 1];
    if (!last) return;
    last.style.gridColumnEnd = '';
    if (css.display === 'flex') { cells.forEach(c => c.querySelector('.pj-cell__k')?.style.removeProperty('min-height')); return; }
    const track = parseFloat(getComputedStyle(strip).gridTemplateColumns), box = last.getBoundingClientRect();
    const rest = track > 0 ? Math.round((strip.getBoundingClientRect().right - parseFloat(css.paddingRight) - box.right) / track) : 0;
    if (rest > 0 && last.offsetTop > cells[0].offsetTop) last.style.gridColumnEnd = `span ${Math.round(box.width / track) + rest}`;
    // 同一排有格的名字折成两行：这一排的名字都按最高的留高，数字落在同一条水平线上
    const names = [...cells].map(c => c.querySelector(':scope > .pj-cell__k')), tallest = new Map();
    names.forEach(k => k && (k.style.minHeight = ''));
    names.forEach((k, i) => k && tallest.set(cells[i].offsetTop, Math.max(tallest.get(cells[i].offsetTop) || 0, k.offsetHeight)));
    names.forEach((k, i) => { const h = k && tallest.get(cells[i].offsetTop); if (h > k.offsetHeight) k.style.minHeight = `${h}px`; });
  }
  function renderStrip(d) {
    const strip = part('links'), { head, tail, spark, trend } = heroCells(d);
    if (custom?.readingCards) return custom.readingCards(d, { hero, strip, links, spark, tail, activity: trend, graphBlock, dayStamp: historyStamp, value, lower, projectViewer });
    const html = (custom?.strip?.(d, projectViewer) || '') + head.join('') + links(d) + tail.join('');
    const n = (html.match(/class="pj-cell[ "]/g) || []).length + (html.match(/class="pj-cell pj-cell--wide"/g) || []).length;
    strip.hidden = !html; strip.dataset.units = n;
    U.html(strip, keepWords(html.replace(/数据截止(?=\s+\d)/g, '数据截至'))); fitStrip();
    if (interfaceProjects.has(id) && !custom?.interfaceCard && !custom?.ownsInterface && !interfaceLoad) {
      const anchor = custom?.interfaceAnchor?.();
      interfaceLoad = import('/live/project/interface.js').then(module => module.mountInterface(id, anchor || strip, keepWords, { framed: !anchor, note: custom?.interfaceNote, headingIcon: custom?.headingIcon?.('interface') }))
        .catch(() => { interfaceLoad = null; });
    }
  }
  // 名字旁边：项目介绍（外链）、问情况
  function projectItemReferences(action) {
    const ids = (action?.item_ids || []).filter(id => typeof id === 'string' && id.length);
    return ids.length ? `相关事项编号：${ids.join('、')}。` : '';
  }
  function namedProject(raw) {
    if (raw.name) return raw;
    const key = raw.label ? 'label' : raw.title ? 'title' : 'id';
    const kind = U.visitorFieldKind(raw, ['name', key]);
    const result = { ...raw, name: raw[key] || id };
    if (kind) result.visitor_labels = { ...raw.visitor_labels, name: kind };
    return result;
  }
  function heroActs(d) {
    const out = [];
    const secret = projectViewer === 'public' && (/^project-[0-9a-f]{32}$/.test(d.id) || U.guideNameMasked(d, 'name'));
    const coverSlug = !secret && coverLinks && Object.keys(coverLinks).find(slug => coverLinks[slug] === id);
    if (coverSlug) out.push(U.projectGuideLink(coverSlug, titleText(d.name, ''), true));
    for (const l of d.links || []) if (l.href && !((secret || coverSlug) && /^项目介绍(?:\s*↗)?$/.test(sp(l.label)))) out.push(`<a class="more more--link" href="${esc(route(l.href))}">${esc(sp(l.label))} <span class="more__chev">↗</span></a>`);
    const item = askItem(d);
    const act = (d.actions || []).filter(a => a.kind === 'copy' || a.href).map(a => {
      const refs = a.kind === 'copy' && a.intent === 'project' && projectItemReferences(a);
      return refs ? { ...a, text: (a.text ?? window.Live.copy(item, a.intent)) + refs } : a;
    });
    if (act.length) out.push(`<span class="pj-acts">${pcActions(item, act)}</span>`);
    return out.join('');
  }
  function askItem(d) {
    const c = d.counts || {};
    return { id: d.id, text: [d.name, c.need && `等你 ${c.need} 件`, c.ai && `AI 手上 ${c.ai} 件`].filter(Boolean).join(' · ') };
  }
  function renderHeroActs(d) {
    const acts = heroActs(d); part('acts').hidden = !acts; U.html(part('acts'), acts);
  }
  function renderHero(d) {
    hero.hidden = false; emptyHero.hidden = true;
    // 两版都标项目主包的时刻；整页旧读数已有截至说明时只写一次。
    const partial = d.q === 'partial' && !isStale(d) && !U.offline?.();
    const status = projectStatus(d, { cutoffShown: partial ? U.isCutoffNote : undefined });
    Light.tone(hero, d);
    document.body?.classList.toggle('pj-frozen', d.phase === 'archived' || d.state === 'frozen' || hero.dataset.frozen === 'true');
    // 名字＋日用／偶用／冻结小标签（分档字段缺失时写后端说明）
    const phase = { daily: '日用', occasional: '偶用', archived: '冻结' }[d.phase];
    const tag = phase ? `<span class="tag pj-phase" data-phase="${esc(d.phase)}">${phase}</span>` : d.phase_gap ? `<span class="pj-phase-gap">${U.fieldHtml(d.phase_gap, { name: '分档', kind: projectViewer })}</span>` : '';
    const anonymous = projectViewer === 'public' && /^project-[0-9a-f]{32}$/.test(d.id);
    const heading = titleText(d.name || (anonymous ? '项目名称仅本人可见' : d.id), anonymous ? '项目名称仅本人可见' : '项目');
    // M767：本人版里访客看不到的项目（后台标 visitor_labels.name=hidden），标题旁挂“访客看不到”
    const privateTitle = U.visitorPrivateText(heading, projectViewer);
    const visitorTag = privateTitle ? '' : U.projectNameTag(d, projectViewer);
    U.html(part('head'), status.lamp + (privateTitle || U.head(heading, { lamp: false })) + tag + (visitorTag ? `<span class="head__rewrite">${visitorTag}</span>` : ''));
    document.title = `${heading} · 实况`;
    renderHeroActs(d);
    // 一行：最近改动 ｜ 一句话说明（没有说明时用后端那句，例如冻结项目的“已冻结，保留已有资料”）
    // 冻结项目后台没给“有多大”时，用同一页“仓库”卡里同一次取的文档字数、代码行数，不在一页上一处说没有记录、一处给数
    const repo = !d.size && (d.sections || []).find(sec => sec?.id === 'repository')?.metrics || [], metric = key => repo.find(m => m?.id === key && Number.isFinite(m.value));
    const repoSize = (metric('docs_chars') || metric('code_lines')) && { docs_chars: metric('docs_chars')?.value, code_lines: metric('code_lines')?.value, at: (metric('docs_chars') || metric('code_lines')).at };
    const ch = projectChange(d.changed), size = d.size || repoSize, stale = staleText(d, d.at || at), say = d.about || d.note;
    const note = cutoffDates(status.note);
    const sourceAt = d.source_at ?? d.at;
    const cutoff = !stale && !/数据截[至止]|最后读到/.test(note) &&
      Number.isFinite(Date.parse(sourceAt)) && `数据截至 ${dayStamp(sourceAt, d.at_precision)}`;
    const line = [ch?.at && `<span class="pj-when">项目最近改动：${esc(dayStamp(ch.at))}</span>`, say && `<span class="pj-about">${keepWords(U.labeledHtml(d, d.about ? 'about' : 'note', '项目说明', projectViewer, U.fieldHtml(say, { name: '项目说明', kind: projectViewer })))}</span>`, (stale || cutoff) && `<small class="pj-stale">${esc(stale || cutoff)}</small>`, note && `<small class="pj-stale">${note}</small>`].filter(Boolean).join('');
    part('about').hidden = !line; U.html(part('about'), line);
    // 详情补充提交内容、计数说明及缺口，已有读数留在读数条。
    // 提交时刻页头那行已写，这里只写这次改了什么
    const changed = !ch ? U.offline?.() ? '' : `<span class="pj-none">${esc(window.ProjectAdditions.missing())}</span>` : ch.text && !/^这次改动没有说明记录[。]?$/.test(U.fieldText(ch.text, projectViewer)) ? `<span>${U.changeHtml(ch, projectViewer)}</span>` : '';
    // 一行字里同一字号，代码先写字数、再写行数；没量字数的只写行数
    const codeText = !size ? '' : Number.isFinite(size.code_chars) ? `代码 ${[big(size.code_chars, '字'), big(size.code_lines, '行')].filter(Boolean).join('、')}` : size.code_lines != null ? `代码 ${big(size.code_lines, '行')}` : '';
    const sizeText = size && (size.text || [size.docs_chars != null && `文档 ${big(size.docs_chars, '字')}`, codeText].filter(Boolean).join(' · '));
    const sized = !size ? U.offline?.() ? '' : `<span class="pj-none">${esc(window.ProjectAdditions.missing())}</span>`
      : `${esc(sizeText || window.ProjectAdditions.missing())}${size.at ? `<small>${esc(U.offline?.() || isStale(size) ? staleText(size, size.at) : size.moment || `${shortDate(size.at)} 取的`)}</small>` : ''}`;
    part('facts').hidden = false;
    // 最近改动时间可能沿用上次记录，近 7 天次数只认主仓统计。次数已在读数条，这里只写口径和缺口。
    const changes = [d.changes7 == null ? window.ProjectAdditions.missing(U.fieldText(d.changes7_gap, projectViewer) || '近 7 天影响改动次数没读到') : null, d.changes7_missing_note > 0 && `另有 ${num(d.changes7_missing_note)} 次提交没有填写变化说明`, !d.changes7_stale && d.changes7_at && `数据截至 ${dayStamp(d.changes7_at)}`, d.changes7 != null && d.changes7_gap].filter(v => v !== false && v != null && v !== '').map(v => U.fieldHtml(v, { name: '近 7 天影响改动数', kind: projectViewer })).map((h, i) => /^数据截至 /.test(h) ? `${i ? ' ' : ''}<span class="pj-no-split">${i ? '· ' : ''}${h}</span>` : `${i ? ' · ' : ''}${h}`).join('');
    const impactNote = !window.ProjectAdditions?.personalDetail(id) && Number.isFinite(d.changes7) && Number.isFinite(d.changes7_missing_note)
      ? '<small class="pj-impact-note">只算主仓库中写明了改了什么的提交，项目最近改动还包括配套库的相关提交</small>' : '';
    // 读数条已画出文档、代码和“规模 截止”的，这里整行不再画；读数条没有的（冻结项目借“仓库”卡的数）照画
    const sizeInStrip = !!d.size && (d.size.text || d.size.docs_chars != null || d.size.code_lines != null || Number.isFinite(d.size.code_chars));
    // “还缺”一格照后台逐项列的写（“缺少：A、B”去掉打头的“缺少：”，不和格名重复）
    const missing = typeof d.gap === 'string' ? d.gap.replace(/^缺少[：:]\s*/, '') : d.gap;
    const gap = U.fieldText(missing, projectViewer).trim();
    const extra = [d.about && d.note && ['说明', d.note], gap && d.gap !== d.stale_text && !/数据截止/.test(gap) && !/^只显示有记录的部分[。.]?$/.test(gap) && ['还缺', missing]].filter(Boolean).map(([k, v]) => `<div class="kv__row"><span></span><dt>${k}</dt><dd>${U.fieldHtml(v, { name: '项目说明', kind: projectViewer })}</dd></div>`).join('');
    U.html(part('facts'), keepWords(`${changed ? `<div class="kv__row"><span></span><dt>这次改了什么</dt><dd>${changed}</dd></div>` : ''}${impactNote || changes ? `<div class="kv__row"><span></span><dt>改动统计说明</dt><dd>${changes && `<span>${changes}</span>`}${impactNote}</dd></div>` : ''}${sized && !sizeInStrip ? `<div class="kv__row"><span></span><dt>有多大</dt><dd>${sized}</dd></div>` : ''}${extra}`));
    part('detail').hidden = !part('facts').childElementCount;
    renderStrip(d);
    let cover = $('pj-cover');
    if (d.cover && !cover) { cover = document.createElement('img'); cover.id = 'pj-cover'; cover.className = 'pj-cover'; cover.alt = `${d.name || d.id}预览`; (part('links') || hero).after(cover); }
    if (cover) { cover.hidden = !d.cover; if (d.cover && cover.getAttribute('src') !== d.cover) cover.src = d.cover; }
  }
  function renderEmptyHero(text) {
    hero.hidden = true; emptyHero.hidden = false; U.html(emptyHero, readingLine(text, '项目'));
    $('pj-cover')?.remove();
    U.html(part('head'), readingHtml(text, v => typeof v === 'object' ? U.fieldHtml(v) : U.head(v, { lamp: false })));
    part('about').hidden = true;
    part('facts').hidden = true;
    part('links').hidden = true;
    part('acts').hidden = true;
    part('detail').hidden = true;
  }

  // —— 页眉〔问情况〕：一句就够，不堆废话 ——
  function ask() {
    if (!proj) return '';
    const c = proj.counts || {};
    const bits = [c.need && `等你 ${c.need} 件`, c.ai && `AI 手上 ${c.ai} 件`, c.tasks && `名下计划任务 ${c.tasks} 项`].filter(Boolean);
    const refs = projectItemReferences(proj.actions?.find(a => a.kind === 'copy' && a.intent === 'project'));
    return `请看实况项目「${proj.name || proj.id}」${at ? `（${U.time(at)} 的数）` : ''}${bits.length ? `：${bits.join('，')}` : ''}。请说明现在的情况。${refs}`;
  }
  const bar = U.topbar({ ask });

  // —— 项目首批读数和卡片齐了再入场；之后沿用原有的读数更新、灯与光 ——
  let lit = false;
  function lightUp() {
    if (lit) return;
    lit = true;
    Light.lightUp([hero, main, side, notices]);
  }

  let first = true, jumped = false, disconnected = false;
  let deepLink = null, linkInterrupted = false;
  if (location.hash) for (const type of ['wheel', 'pointerdown', 'keydown']) {
    addEventListener(type, () => { linkInterrupted = true; deepLink = null; }, { once: true, capture: true, passive: true });
  }
  // 地址带 #artifacts、#某一段：数第一次到了滚过去（全站换页时页面先藏着，等露出来再滚，不然滚不动）
  function jump() {
    if (jumped || linkInterrupted || !location.hash) return;
    let name;
    try { name = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const el = document.getElementById(name);
    if (!el) return;
    jumped = true;
    const t0 = performance.now();
    const go = () => {
      if (linkInterrupted) return;
      if (document.documentElement.classList.contains('mo-hide') && performance.now() - t0 < 2000) { requestAnimationFrame(go); return; }
      const barBottom = document.getElementById('topbar')?.getBoundingClientRect().bottom || 0;
      const rect = el.getBoundingClientRect();
      if (rect.top < barBottom || rect.bottom > innerHeight) el.scrollIntoView({ block: 'start', behavior: 'instant' });
      deepLink = { id: name, y: scrollY };
    };
    requestAnimationFrame(go);
  }

  // 规则版本卡“逐版记录”底下的“展开（还有 N 条）／收起”
  board.addEventListener('click', (e) => {
    const btn = e.target.closest?.('.pj-rh-step'), host = btn?.closest('.pj-viz');
    if (!host) return;
    if (btn.hasAttribute('data-open')) {
      // 收起：“逐版记录”那个开关落在刚才按钮的位置，不滚到块头（M1191）
      const details = btn.closest('details');
      U.anchorFold(btn, () => { details.open = false; }, () => details.querySelector(':scope > summary'), details);
    } else { host._ruleShown = Math.max(RULE_STEP, host._ruleShown || 0) + RULE_STEP; drawRuleEvents(host); }
  });
  // 分组底下的“展开（还有 N 条）／收起”
  board.addEventListener('click', (e) => {
    const btn = e.target.closest?.('.pj-step'), b = btn && blocks.get(btn.closest('.pj-sec')?.id);
    if (!b) return;
    const close = btn.hasAttribute('data-open'), sec = b.el, key = btn.dataset.step;
    // 收起：重画出来的同一颗按钮放回刚才的位置，接着往下看，不跳到块头（M1191）
    if (close) U.anchorFold(btn, () => stepGroup(b, key, true), () => [...sec.querySelectorAll('.pj-step')].find(x => x.dataset.step === key), sec);
    else stepGroup(b, key, false);
  });
  board.addEventListener('click', e => {
    const button = e.target.closest?.('[data-artifact-image]');
    if (button) import('/live/project/interface.js').then(m => m.openArtifactImage(button)).catch(() => U.flash(button, '没打开，请重试'));
  });
  // 卡里两行收着的长读数：点一下看全，再点收回（是链接、按钮的不管）
  document.addEventListener('click', (e) => { const v = e.target.closest?.('.pj-card [data-clamp]'); if (v && !e.target.closest('a,button')) v.classList.toggle('is-full'); });
  // 字体到了、窗口变了，卡的高度会变：重新摆齐两栏
  function fitPage() { fitStrip(); fitChanges(blocks.get('changes')); balance(); }
  document.fonts?.ready?.then(fitPage);
  let resized; window.addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(fitPage, 200); });
  // 读数条自己变宽变窄（例如各页窄屏样式在数据到后才套上）也重排格子，不只等窗口改大小
  let stripWidth = 0, stripFrame = 0; const stripBox = part('links');
  if (stripBox && window.ResizeObserver) new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!w || w === stripWidth) return;
    stripWidth = w;
    if (stripFrame) return;
    stripFrame = requestAnimationFrame(() => {
      stripFrame = 0;
      if (stripBox.isConnected === false) return;
      fitStrip();
    });
  }).observe(stripBox);

  if (!id) {
    renderEmptyHero('地址里没有说是哪个项目');
    renderBoard(false);
    bar?.set({ meta: {}, shownAt: null });
    requestAnimationFrame(lightUp);
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
    return;
  }

  const confirmedOpeningRead = meta => meta?.viewer?.kind === projectViewer &&
    [200, 304].includes(meta.status) && meta.source !== 'fallback' && !meta.readFailed && !meta.withdrawn;
  let revealWithArtifacts, openingMainMeta;
  function revealCompleteArtifacts() {
    const latest = projectLink?.meta;
    // 同一正文的重读状态也会变，得等最新的两份读数都有效。
    if (!revealWithArtifacts || !confirmedOpeningRead(latest) || projectLink.data?.id !== id ||
        latest.rev !== openingMainMeta.rev || latest.at !== openingMainMeta.at || latest.source !== openingMainMeta.source ||
        latest.addressKind !== openingMainMeta.addressKind || latest.visitorAt !== openingMainMeta.visitorAt ||
        !confirmedOpeningRead(artsState?.meta) || artsState.data !== arts) return;
    if (arts?.items?.length && arts.items.length === arts.total && !arts.next && !arts.hidden &&
        !arts.read_error && !isStale(arts) && (!arts.q || arts.q === 'ok')) revealWithArtifacts();
  }
  const artifactCallbacks = {
    data: acceptArtifactSample,
    link(state) {
      artsState = state;
      if (first) return revealCompleteArtifacts();
      if (!arts) renderBoard(false);
      showArtifactCutoff(blocks.get('artifacts'));
    },
  };
  let artsWatch = null, projectLink, documents;
  let opening = [], openingReadings, revealTimer;
  const loading = setTimeout(() => {
    if (first && emptyHero.hidden && !document.documentElement.classList.contains('live-public-paused')) {
      renderEmptyHero(U.waitWord);
    }
  }, 400);  // 数据慢时先给读数留位。
  openingProject.show({
    data(raw, meta) {
      setMainRead(meta);
      revealWithArtifacts = null;
      const viewer = meta.viewer?.kind || 'public';
      if (viewer !== projectViewer || !raw) {
        custom?.clear?.();
        audience++; changeRead++; changeEpoch++; changeRefill = 0;
        changeLog = changeHead = changeView = activity = activityRetryAt = undefined; changeIssue = '';
        localChanges = null;
        changeRange = shownChangeRange = defaultChangeRange; artifactRange = '7d';
        autoChanges = autoArtifacts = true;
        for (const subscription of additionWatches.splice(0)) subscription.stop();
        activityWatch?.stop(); activityWatch = null;
        correctionsWatch?.stop(); correctionsWatch = null; Object.keys(additions).forEach(key => delete additions[key]);
        artsWatch?.stop(); artsWatch = arts = artsState = artifactSample = null;
        opening = [];
        openingReadings = null;
        if (!raw && custom?.interfaceCard) interfaceLoad = null;
      }
      projectViewer = viewer;
      if (raw) applyLook?.();
      visitorAt = meta.visitorAt;
      if (raw && custom?.readingCards && !raw.at) raw = { ...raw, at: meta.at };
      if (raw && custom?.adapt) raw = custom.adapt(raw, meta);
      if (raw) raw = namedProject(raw);
      // M1002：“AI 记着的认识 95 项”读着像 AI 只记得这么多；这个数是说明书里整理成主题卡的认识张数（各类明细加起来），照实说。数照回包。
      if (raw && id === 'daily-preferences' && Array.isArray(raw.sections)) raw = { ...raw, sections: raw.sections.map(s => !Array.isArray(s?.metrics) ? s : { ...s, metrics: s.metrics.map(m => m?.id !== 'cognitions' || m.label !== 'AI 记着的认识' ? m
        : { ...m, label: '整理成主题卡的认识', unit: '张', scope: '一张主题卡是 AI 对本人某一方面的整理，下面按类列出；整理时用到的原始资料和本人原话另算，见“根据什么”“材料攒了多少”。' }) }) };
      // 识字放大镜：公开页不说“合成”（公开页措辞照 M1178，主持 11-28 09:52 按第 12 版看图定）。“正式版本合成质量案例”写成“正式版本质量案例”，两版一样；
      // 读数名来自 LocalOCR 的 docs/live.contract.json，那边改了以后这句可删
      if (raw && id === 'localocr' && Array.isArray(raw.sections)) raw = { ...raw, sections: raw.sections.map(s => !Array.isArray(s?.metrics) ? s : { ...s, metrics: s.metrics.map(m => typeof m?.label === 'string' && m.label.includes('正式版本合成质量案例') ? { ...m, label: m.label.replace('正式版本合成质量案例', '正式版本质量案例') } : m) }) };
      // 时刻是“这件事最后一次发生”的读数：不按多久算旧标旧，换成照这件事意思写的一句（M769 C 类）
      if (raw) raw = window.LiveProjectMoments?.settle(id, raw) ?? raw;
      // 原话存档读数写成“到 X 为止：24 小时 N 条，7 天 N 条”，读数名也不再叫“近”
      if (raw && id === 'agents' && Array.isArray(raw.sections)) raw = { ...raw, sections: raw.sections.map(s => Array.isArray(s?.metrics) ? { ...s, metrics: s.metrics.map(m => m?.id === 'quotes_recent' && typeof m.label === 'string' && quotesWindow(m, m.value && typeof m.value === 'object' ? m.value : m) ? { ...m, label: m.label.replace(/^近\s*7\s*天存下（含近\s*24\s*小时）$/, '7 天存下（含 24 小时）') } : m) } : s) };
      proj = raw;
      at = meta.at;
      const reads = first ? opening : [];
      const watch = (resource, query, callbacks) => {
        const subscription = window.Live.watch(resource, query, callbacks);
        // get 复用订阅已发出的首个请求，等待状态回调把首批数据收齐。
        if (first) reads.push(window.Live.get(resource, query));
        return subscription;
      };
      if (!first) draw(true);
      if (raw) { readSide(raw, reads, watch); readAdditions(reads, watch); }
      else { openingActivity?.subscription.stop(); openingActivity = null; }
      if (raw?.artifacts && !artsWatch && (id === 'pcconfig' || !custom?.noArtifacts || custom?.readsArtifacts)) {
        if (openingArtifacts) {
          artsWatch = openingArtifacts.subscription;
          if (first) reads.push(openingArtifacts.read);
          openingArtifacts.show(artifactCallbacks);
          openingArtifacts = null;
        } else artsWatch = watch(artifactResource, null, artifactCallbacks);
      }
      if (openingArtifacts) {
        openingArtifacts.subscription.stop();
        openingArtifacts = null;
      }
      if (first) {
        if (raw) openingReadings ??= custom?.startReadings?.();
        const reveal = () => {
          if (!first || proj !== raw) return;
          clearTimeout(loading);
          clearTimeout(revealTimer);
          revealWithArtifacts = null;
          first = false;
          opening = [];
          const readings = openingReadings;
          openingReadings = null;
          draw(false, readings);
        };
        // 辅助读数慢时先让项目能看，随后收取迟到的读数。
        clearTimeout(revealTimer);
        revealTimer = setTimeout(reveal, 2500);
        Promise.allSettled(reads).then(reveal);
        // 整份清单和项目主包都确认后即可揭页，历史和活跃读数仍由原回调补上。
        openingMainMeta = meta;
        revealWithArtifacts = opensWithArtifacts && raw?.id === id && raw.artifacts && !raw.artifacts.hidden &&
          !isStale(raw) && !raw.read_error ? reveal : null;
      }
      function draw(animate, readings) {
        const render = () => {
          if (raw) renderHero(raw); else renderEmptyHero(missingProject({ meta }));
          main.hidden = side.hidden = false;
          renderBoard(animate, readings);
          if (!animate) for (const el of [part('facts'), part('links')]) U.swapped(el);
        };
        if (animate) U.anchor(render); else render();
        if (raw) jump();
        requestAnimationFrame(lightUp);
      }
    },
    link(state) {
      setMainRead(state);
      projectLink = state;
      if (state.refreshParts && state.data && !state.offline && !state.warming)
        blocks.get('visits')?.siteVisits?.retryMissing(state.viewer.kind, state.refreshParts);
      if (typeof documents === 'function') documents();
      // 只有个人网站的来访人卡有本人文档。暖机时不等项目摘要齐了才装（M1621）。
      else if (custom?.documentsAnchor && !documents && state.data && state.meta.source === 'net' && state.viewer.kind === 'owner' &&
          !window.LiveView?.isPublic()) {
        documents = import('/live/project/documents.js').then(module => {
          documents = module.mount(id, custom.documentsAnchor(), () => projectLink, true);
        }).catch(() => { documents = null; });
      }
      const notFound = projectNotFound(state.meta);
      bar?.set(notFound ? { ...state, text: '刷新' } : state);
      if (disconnected !== state.offline) { disconnected = state.offline; if (proj && !first) { renderHero(proj); renderBoard(false); } }
      Light.offline(state.offline);
      if (!proj && (state.readFailed && !state.warming || ['none', 'gone'].includes(state.phase))) {
        clearTimeout(loading);
        if (!notFound) applyLook?.();
        renderEmptyHero(missingProject(state));
      }
      showRefreshCutoff(hero.querySelector('.card__body'), state);
      if (first) revealCompleteArtifacts();
    },
  });

  if (id === 'phone-collector' || id === 'personal-finance') {
    // 这两页目前都还在用。首开的独立读数一起取，收到主包后再按实际分类接入名册。
    openingChanges = getChanges(undefined, defaultChangeRange);
    openingActivity = observeActivity('active');
    custom?.startDiary?.();
  }
  if (!openingActivity && window.Live.readProjectRosterTogether?.()) openingActivity = observeActivity('active');
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
