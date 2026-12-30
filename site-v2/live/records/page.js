// 第三层：项目逐项明细。结果的几组口径分开摆，逐项清单按原接口翻页。
(() => {
  'use strict';
  const titleText = (value, fallback) => {
    const reading = U.fieldText(value, recordViewer);
    return /可信设备可见|正在换说法/.test(reading) ? fallback : reading;
  };
  const marker = (v, kind, name = '内容') => v && (v.hidden || v.visibility || v.public || v.rewrite) ? window.LiveUI.fieldHtml({ text: kind === 'owner' ? '' : undefined, hidden: kind !== 'owner' && (v.hidden || v.visibility === 'owner' || v.public === 'owner'), visibility: v.visibility, public: v.public, rewrite: v.rewrite, hidden_what: v.hidden_what }, { name, kind }) : '';
  const isStale = data => data?.stale === true || data?.q === 'stale' || data?.state === 'stale';
  function staleText(data, at, now = Date.now()) {
    return window.LiveUI.staleText(data, at || data?.at, now);
  }
  const U = window.LiveUI, L = window.LiveLight, { esc, sp } = U;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const id = params.get('project') || params.get('id'), section = params.get('section') || 'results';
  const companionFiles = id === 'public-project-private-backup' && ['website_files', 'wechat_files'].includes(section);
  const artifactRecordFields = { freeze_records: 'at', phone_batch: 'last_received_at', inventory_report: 'at', governance: null };
  const recordAt = id === 'pcconfig' && Object.hasOwn(artifactRecordFields, section) && params.get('record');
  const batchRows = id === 'pcconfig' && section === 'phone_batch';
  const phoneBatch = !!recordAt && batchRows;
  const hasZone = /(?:Z|[+-]\d\d:\d\d)$/;
  // 旧链接里的页码会随新批次移位。只给到日期的链接仍按原清单读取，不补造收件时刻。
  const exactBatch = phoneBatch && hasZone.test(recordAt);
  const archives = section === 'archives', knowledge = id === 'daily-preferences' && /^group-[0-5]$/.test(section);
  const archiveFold = archives ? document.createElement('div') : null;
  if (archiveFold) {
    archiveFold.className = 'fold';
    archiveFold.inert = true;
    archiveFold.setAttribute('aria-hidden', 'true');
    const records = $('record-section');
    records.before(archiveFold);
    archiveFold.append(records);
  }
  const wechatArchive = id === 'wechatdirect' && ['archive_records', 'owner_archives'].includes(section);
  if (wechatArchive) {
    $('record-note').classList.add('rec-archive-note');
    $('record-body').before($('record-note'));
  }
  const pageDwell = id === 'wly0829.cn' && section === 'dwell';
  const siteSpeed = id === 'wly0829.cn' && section === 'speed';
  const siteCrawlers = id === 'wly0829.cn' && section === 'crawlers';
  if (wechatArchive || siteCrawlers) $('record-body').classList.add('rec-compact');
  if (siteCrawlers) $('record-body').classList.add('rec-crawlers');
  if (pageDwell) $('record-body').classList.add('rec-dwell');
  // 只在最外面挂一个（LOOKS1126 ②）：本人版说明书这一类（资料速查除外）类名旁已挂“这一类的认识原文访客看不到”，
  // 下面各条正文、详细内容再标“访客看不到”的不再重复挂；“对外换了说法”照旧挂。类名本身被标了的，类名旁挂的是那个签，各条照旧挂
  const quietRows = () => knowledge && recordViewer === 'owner' && section !== 'group-4'
    && !U.visitorFieldKind(project?.sections?.flatMap(s => s.metrics || []).find(m => m.section === section), ['$', 'label']);
  const enc = encodeURIComponent;
  // 只有 403 表示不给公开；404/503 表示这块暂时取不到，不推断为私人内容。
  const locked = s => s.meta?.status === 403 && s.meta?.viewer?.kind === 'public';
  const batchReadBlocked = (meta, paused) => paused || meta?.status === 403 || meta?.withdrawn || meta?.publicationRevoked;
  const missingText = (s, what = '这些记录') => s.offline || s.phase === 'gone' || U.offline?.() ? (s.hostOff ? '电脑已关机，开机后可看。' : U.offlineCardText('这块没存下来，连上后补上。'))
    : s.publicPaused && s.text ? s.text : s.meta?.withdrawn ? '没有这份记录'
    : s.meta?.error === 'live_invalid_cursor' ? '下一页的链接已失效，请刷新后再试。'
    : U.waitMissing(s.nextAt, '', s.readFailed || s.meta?.status >= 400);
  const missingHtml = (s, what) => !s.offline && s.meta?.publicationRevoked ? U.waitLine(U.againWord, '项目逐项明细', s.nextAt)
    : locked(s) ? marker({ visibility: 'owner' }, 'public', titleText(what, '这些记录')) : U.fieldHtml(missingText(s, what), { name: '记录内容', kind: recordViewer });
  const skillUsageSection = id === 'agents' && ['skill_usage', 'skill_rows'].includes(section);
  const label = { results: '处理结果', archives: '档案检查', site_todo_missing_intros: '还没介绍页', ...(skillUsageSection ? { [section]: '技能使用' } : {}) };
  const governanceNames = { site_login_health: '常用网站登录检查' };
  const meaning = {
    completed: '流程已执行完', unsupported: '这类输入暂不能处理', failed: '这次没有执行成功',
    complete: '整段都有内容', partial: '只转到其中一部分', unknown: '暂时无法判断',
    sufficient: '已有可靠结论', low_confidence: '结果仍需复核',
    empty_observation: '这一轮没有读到文字', confidence_unavailable: '模型没说有多大把握',
    escalation_skipped_gpu_unavailable: '显卡这次用不了，没能继续检查',
    only_thumbnail_local: '本地保留的是缩略图', remote_not_requested: '还没有取回远端媒体',
    local_wxgf_conversion_unavailable: '缓存格式暂时解不开', image_not_stored_locally: '本地没有原图',
    current: '说话人信息齐了', legacy: '旧档案缺少说话人信息',
  };
  const iso = /\b\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?\b/g;
  function humanTime(at) {
    const yearPrefix = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 5);
    if (at.length === 10) return at.startsWith(yearPrefix) ? at.slice(5) : at;
    const d = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(at) ? at : `${at}+08:00`);
    if (!Number.isFinite(d.getTime())) return at;
    const out = new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
    return out.startsWith(yearPrefix) ? out.slice(5) : out;
  }
  const bytes = n => { const power = Math.abs(n) >= 2 ** 30 ? 30 : Math.abs(n) >= 2 ** 20 ? 20 : Math.abs(n) >= 1024 ? 10 : 0, value = n / 2 ** power; return `${Number(value.toFixed(Math.abs(value) < 10 ? 2 : 1))} ${{ 30: 'GB', 20: 'MB', 10: 'KB', 0: 'B' }[power]}`; };
  const format = s => String(s ?? '').replace(iso, humanTime).replaceAll('登记', '记录');
  const stamp = at => {
    const value = format(at || (U.offline?.() ? '' : '未记下时间'));
    return companionFiles ? value.replace(/^(?:(\d{4})-)?(\d\d)-(\d\d)/, (_, year, month, day) =>
      `${year ? year + '年' : ''}${+month}月${+day}日`) : value;
  };
  const text = s => s && typeof s === 'object' ? U.fieldHtml(s, { name: '记录内容', kind: recordViewer }) : U.fieldHtml(sp(format(s == null || U.offline?.() && s === '还没读到' ? U.offline?.() ? U.offlineCardText('这块没存下来，连上后补上。') : '记录里没有这一项' : s)), { name: '记录内容', kind: recordViewer });
  const count = (n, source, key, unit = '') => { const partial = source?.lower_bound === true || source?.at_least === true || source?.isPartial === true || source?.q === 'partial' && (!source.partial || source.partial.includes(key));
    return n == null ? U.collectionText('', source, null, key) : `${partial ? '至少 ' : ''}${Number(n).toLocaleString('zh-CN')}${unit}${partial && source.gap ? ` · ${source.gap}` : ''}`; };
  const rowName = (r) => r.label === '' ? '' : r.label && r.label !== r.id ? r.label : meaning[r.id] || '这一类结果';
  const attention = r => ['waiting', 'pending'].includes(r.state) || ['waiting', 'pending', '在等'].includes(r.state_text);
  const rowKey = Symbol('record');
  function recordKey(r) {
    if (r[rowKey]) return r[rowKey];
    if (r.id != null && r.id !== '') return String(r.id);
    if (r.component_id) return r.component_id;
    if (batchRows) return hasZone.test(r.last_received_at) ? r.last_received_at : null;
    if (id === 'pcconfig') {
      if (section === 'remote_tools') return r.tool;
      if (section === 'transport') return String(r.http_status ?? '');
      if (section === 'nightly_progress') return r.project_id || r.project;
      if (section === 'freeze_records' || section === 'inventory_report') return r.at;
    }
    return r.name || r.label || r.text;
  }
  function orderRecords(rows, keyOf) {
    // 同名或缺少标识的行仍须逐条列出，排序和账簿共用这一行的键，不改回包。
    const used = new Set();
    const keyed = rows.map((r, i) => {
      const original = keyOf(r);
      let key = typeof original === 'string' || typeof original === 'number' ? String(original) : '';
      if (!key || used.has(key)) {
        key = `record-${i}`;
        while (used.has(key)) key += '-';
      }
      used.add(key);
      return key === original ? r : { ...r, [rowKey]: key };
    });
    // 这两组按时间倒序给出，新增的一批仍排在最前。
    return batchRows || (id === 'pcconfig' && section === 'freeze_records') ? keyed
      : U.order(keyed, attention, `records:${section}`, keyOf);
  }
  const route = (path) => path + (params.has('fixture') ? `&fixture=${enc(params.get('fixture'))}` : '');
  const hero = $('hero'), body = hero.querySelector('.card__body');
  let project = null, next = null, items = [], recordWatch = null, archiveOpen = false, recordViewer = 'public', projectRestricted = false;
  let projectRead, recordReadState, refillNote = '';
  let phoneBatchAt = null;
  const packetGap = (s, d) => U.offline?.() ? U.offlineCardText() : U.waitMissing(s?.nextAt, d?.gap, d?.read_error || s?.readFailed);
  let sectionName = label[section] || '逐项明细', recordTotal = null, recordSource = null, groupPrivate = false;
  L.add(hero); L.tone(hero, 'none');
  // 这个项目自己的颜色和画（_lib/live-project-look.js，和项目页同一个）：页面底色、页头的画和光、账簿封皮随项目走；强调色不换
  const PL = window.LiveProjectLook;
  PL?.load().then(looks => {
    const look = PL.of(id, looks, id);
    PL.paint(document.body, look);
    // 两色里更有颜色的那一色当这页的主色（多数项目第一色是相近的暖米色，认不出是哪个项目）
    const chroma = hex => { const c = [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16)); return c.some(Number.isNaN) ? -1 : Math.max(...c) - Math.min(...c); };
    document.body.style.setProperty('--book-own', chroma(look.glow[1]) >= chroma(look.glow[0]) ? look.glow[1] : look.glow[0]);
    document.body.classList.add('book-look');
    hero.dataset.pic = look.layout === 'left' ? 'left' : 'right';
    hero.toggleAttribute('data-wide', look.layout === 'wide');
    for (const img of hero.querySelectorAll('.card__pic img, .card__tint')) { img.addEventListener('load', () => { img.hidden = false; }, { once: true }); img.src = look.img; }
  });
  // 明细摆成一本账簿（_lib/live-book.js）：技能用量那种带次数条和两张摘要卡；长文字的“认识”用一整页
  // 按字段摆的几张明细表（每列一个字段）：放在账簿建起来之前，账簿据此定摆一整页还是左右两页
  const dailyCounts = [
    ['date', '日期'], ['events', '使用事件数'], ['locations', '定位条数'],
    ['step_buckets', '计步时段数'], ['package_snapshots', '应用清单数'], ['through', '数据截至'],
  ];
  const businessFields = {
    'pcconfig/remote_tools': [['tool', '工具'], ['requests', '请求数'], ['state_text', '状态']],
    'pcconfig/transport': [['http_status', 'HTTP 状态码'], ['requests', '响应数'], ['state_text', '状态']],
    'pcconfig/nightly_progress': [['project', '项目'], ['phase', '检查阶段'], ['completed_count', '完成项数'], ['state_text', '结果']],
    'pcconfig/inventory_report': [['at', '盘点时刻'], ['categories', '分类数'], ['state_text', '结果']],
    // 第三项写 'time' 的是时刻，照别的时刻列写成“11-23 19:59”，不露原始时间串
    'agents/skill_coverage': [['host', 'AI'], ['last_skill', '最近一次用技能', 'time'], ['completed', '账本记到', 'time'], ['state_text', '状态']],
    'phone-collector/daily': dailyCounts,
    // 窄屏表头换行时保留完整的“次数”“未知”“中位数”和“时刻”。
    'wly0829.cn/dwell': [
      ['page', '页面'], ['observed_seconds', '停留秒数'], ['samples', '有时长的次\u2060数'],
      ['unknown_opens', '时长未\u2060知的次\u2060数'], ['median_seconds', '时长中\u2060位\u2060数（秒）'], ['last_report_at', '最后回传时\u2060刻'],
    ],
    'wly0829.cn/speed': [['group', '地点和运营商'], ['ttfb', '首字节'], ['dom', '页面就绪'], ['load', '加载完成']],
    'wly0829.cn/crawlers': [['ua', '爬虫'], ['requests', '请求数'], ['dates', '日期']],
  };
  // 后台多给的几列（原件书架未走完的位置、手机每天的计步和应用清单）：两版同一套，回包里有这一列就画，没有就不摆（本人禁令 11-24 14:16）
  const extraBusinessFields = {
    'personal-materials/refresh_partial': [
      ['label', '位置'], ['directory', '目录'], ['reason', '未走完的原因'], ['complete_at', '上次完整刷新'], ['attempted_at', '最后一次尝试'],
    ],
    'phone-collector/daily': [...dailyCounts, ['steps_recorded', '计步读数'], ['packages_changed', '应用清单变化']],
  };
  extraBusinessFields['phone-collector/daily_exact'] = extraBusinessFields['phone-collector/daily'];
  const skills = ['skill_rows', 'skill_rows_owner'].includes(section);
  const launcherResults = id === 'ai-cli-profile-manager' && section === 'results';
  const book = window.LiveBook.create($('record-body'), bookSetup());
  if (siteSpeed || pageDwell || wechatArchive) {
    const sheet = document.createElement('div');
    sheet.className = 'rec-book-sheet';
    book.pages.before(sheet);
    sheet.append(book.pages, book.el.caption);
  }
  const headRead = U.reading(body, { ghost: U.ghost.card(2), name: '项目逐项明细' });
  const hasSummary = archives || section === 'results';
  $('summary').hidden = !hasSummary;
  const summaryRead = hasSummary ? U.reading($('summary'), { ghost: U.ghost.rows(4), slow: false, name: '项目摘要' }) : null;
  const recordRead = U.reading(book.pages, { ghost: U.ghost.rows(6), slow: false, name: '项目逐项明细' });
  const bar = U.topbar({ ask: () => project ? `请看实况项目 ${project.id}（${sp(project.name)}）的${sectionName}，说明这些结果和仍有的缺口。` : '' });

  let projectStaleAt = null, recordsStaleAt = null;
  function updateCutoff() {
    const at = recordAt ? null : recordSource ? recordsStaleAt : projectStaleAt;
    // 项目的一句话介绍在项目页写过；明细页每页都重复它（“电脑的户口本和总接线…”）只会让人以为和这份明细有关，这里不再写。
    const description = at && !shownCutoff(staleText({ stale: true }, at)) ? esc(staleText({ stale: true }, at)) : '';
    $('say').hidden = !description; U.html($('say'), description);
  }
  // 页头第二行的“截至 …”换成“数据截止 …”的写法比一比：同一分钟就算已经说过（M746）
  function shownCutoff(text) {
    const el = $('record-at'), shown = !el.hidden && el.dateTime ? staleText({ stale: true }, el.dateTime) : '';
    return !!shown && U.sameCutoffNote(U.fieldText(text), shown);
  }
  const sourceTime = data => data?.source_at || data?.observed_at || data?.at;
  const itemTime = row => row?.file_at || row?.at || row?.observed_utc;
  const withTime = (data, meta) => data && (sourceTime(data) ? data : { ...data, at: meta?.at });
  function showRefreshNote(el, s) {
    const at = s.data && s.fallbackNote && (sourceTime(s.data) || s.shownAt);
    const note = !recordAt && at && !shownCutoff(staleText({ stale: true }, at)) && `数据截至 ${stamp(at)}`;
    U.blockNote(el, { fallbackNote: el === $('record-section') && refillNote || note || '' });
  }
  function knowledgeCells(r) {
    r = { ...r, text: uncite(r.text), detail: uncite(r.detail) };
    const kind = recordViewer === 'owner' ? 'owner' : 'public', parts = U.knowledgeCells(r, kind === 'owner', true);
    // 共用件把正文原样转义成一段字；这里认出那一段，换成排好版的 Markdown，其余（原话、证据时段、标签、按钮）不动。
    const typeset = (value, name, wrap, html) => {
      if (typeof value !== 'string' || typeof html !== 'string') return html;
      const plain = U.fieldHtml(value, { name, kind }), head = wrap(plain);
      return html.startsWith(head) ? `<div class="knowledge-md">${markdown(plain)}</div>${html.slice(head.length)}` : html;
    };
    if (MARKDOWN.test(r.text || '')) parts[1] = typeset(r.text, '正文', s => `<p>${s}</p>`, parts[1]);
    if (r.detail) parts[3] = typeset(r.detail, undefined, s => `<p class="knowledge-prose">${s}</p>`, parts[3]);
    // 正文里有“〔…省略〕”的：源头导出时就省掉了，后台给缺因（body_gap），紧跟正文写一句为什么
    if (typeof r.body_gap === 'string' && r.body_gap) parts[1] += `<p class="knowledge-prose" style="color:var(--muted, #8f8d86)">${esc(r.body_gap)}</p>`;
    // 后台在这一条的正文、详细内容上标了 visitor_labels 的，紧跟那一段挂签（正文已自带签时不重复）
    const quiet = key => (key === 'text' ? parts[1] : parts[3].split('</p>')[0]).includes('data-trust-view');
    const textTag = r.text && !quiet('text') ? U.visitorLabel(r, 'text', '这一条的正文', recordViewer) : '', detailTag = r.detail && !quiet('detail') ? U.visitorLabel(r, 'detail', '这一条的详细内容', recordViewer) : '';
    if (textTag) parts[1] += `<p class="knowledge-prose">${textTag}</p>`;
    if (detailTag) parts[3] = parts[3].replace(/^(<div class="knowledge-md">[\s\S]*?<\/div>|<p class="knowledge-prose">[\s\S]*?<\/p>)/, `$1<p class="knowledge-prose">${detailTag}</p>`);
    return parts;
  }
  // 说明书正文里给 AI 回查用的出处注脚：（明示 31）（52fbe706）（OR-444）（〔编号或数额省略〕、…）（某目录 下同前缀文件：…）这类，
  // 本人读不懂、也点不开（M363）。括号里只有出处的，整个括号去掉；括号里还有别的话的，只去掉出处那一段（“11/5，明示 612”→“11/5”）。
  // 正文里的“〔金额省略〕”这类是源头就省掉的字，不动，由缺因那句交代。
  const CITE_HEX = /(?=[0-9a-f]{0,7}[a-f])[0-9a-f]{8}/.source;
  const CITE_ID = `(?:#?\\d+|L\\d+|${CITE_HEX}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?(?:\\.json)?|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\\.json)?|OR-\\d+)`;
  const CITE_ONE = `(?:(?:明示|原话|记录|材料)\\s*)?\\x60?${CITE_ID}\\x60?`;
  const CITE_ONLY = new RegExp(`^(?:(?:(?:见|核|据)\\s*)?${CITE_ONE}(?:\\s*(?:、|—|–|-|和|及|与)\\s*${CITE_ONE})*\\s*(?:等)?|\\x60?(?:[A-Za-z]:\\\\[^\\s，；（）\\x60]*|〔本机位置省略〕)\\x60?\\s*下同前缀文件[：:]\\s*${CITE_HEX}(?:\\s*、\\s*${CITE_HEX})*)$`);
  const CITE_STRONG = /明示|原话|〔(?:编号或数额|本机位置)省略〕|OR-\d|\d{5}|(?=[0-9a-f]{0,7}[a-f])[0-9a-f]{8}/;
  const MANUAL_FIELD = /(?:addresses|aesthetic|decision|desktop|digital|entertainment|food|interaction|payment|personal|pet|plan|profile|shopping|travel)(?:\.[a-z][a-z0-9_]*)+/.source;
  const INTERNAL_FIELD = new RegExp('(?<![\\w@.])' + MANUAL_FIELD, 'g');
  const FIELD_CITATION = new RegExp('[（(](?:(?:明示|推定)\\s*\\d+\\s*[，,、]\\s*)?'+ MANUAL_FIELD +'[）)]', 'g');
  const QUOTE_CITATION = /原话存档(?:编号)?[：:\s]*[a-f0-9]{8,}(?:-[a-f0-9-]{4,})?(?:\s*[、，,]\s*[a-f0-9]{8,}(?:-[a-f0-9-]{4,})?)*/gi;
  const CITE_MINGSHI = /明示\s*\d+(?:\s*[、—–-]\s*\d+)*/.source;
  // 一段话末尾的“…、明示 12”“…与明示 12”（“参与”的“与”不算）、开头的“明示 12 及…”
  const CITE_TAIL = new RegExp(`(?:\\s*、|([^参\\s])\\s*(?:与|和|及))\\s*${CITE_MINGSHI}$`), CITE_HEAD = new RegExp(`^${CITE_MINGSHI}\\s*(?:及|和|与)\\s*`);
  function uncite(s) {
    if (typeof s !== 'string') return s;
    s = s.replace(/\x60/g, '').replace(FIELD_CITATION, '').replace(QUOTE_CITATION, '').replace(INTERNAL_FIELD, '相关认识')
      .replace(/[（(]\s*[）)]/g, '');
    if (!/明示|原话|OR-\d|\d{5}|[0-9a-f]{8}/.test(s)) return s;
    return s.replace(/ ?（([^（）\n]{1,240})）/g, (all, inner) => {
      const parts = inner.split(/([，；。,;]\s*)/), kept = [];
      for (let i = 0; i < parts.length; i += 2) {
        let seg = parts[i].replace(/^[\s、]+/, '').trim();
        if (!seg || CITE_ONLY.test(seg) && CITE_STRONG.test(seg)) continue;
        seg = seg.replace(CITE_TAIL, '$1').replace(CITE_HEAD, '').replace(/^[\s、]+/, '');
        if (seg) kept.push(seg, parts[i + 1] || '');
      }
      const out = kept.join('').replace(/[，；。,;\s]+$/, '');
      return !out ? '' : out === inner ? all : `${all.startsWith(' ') ? ' ' : ''}（${out}）`;
    });
  }
  // 说明书正文是后台给的 Markdown（标题、空行分段、列表、表格、**加粗**、`代码`、[字](地址)）：照样子排出来，不露井号、星号、反引号。
  // 进来的已是转义过的字，这里只认这几种记号、只生成这几种标签。
  const MARKDOWN = /(?:^|\n)\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\|)|\*\*|\x60|\[[^\]\n]+\]\(/;
  function markdown(html) {
    const inline = s => s.replace(/\x60([^\x60\n]+)\x60/g, '<code>$1</code>').replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]\n]+)\]\([^)\n]+\)/g, '$1');
    const out = [];
    let para = [], list = null, rows = null;
    const flush = () => {
      if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
      if (list) out.push(`<${list.tag}${list.start > 1 ? ` start="${list.start}"` : ''}>${list.items.map(item => `<li>${inline(item)}</li>`).join('')}</${list.tag}>`);
      if (rows?.length) out.push(`<table class="knowledge-table">${rows.map((cells, i) => `<tr>${cells.map(c => i === 0 && rows.head ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`);
      para = []; list = null; rows = null;
    };
    for (const raw of String(html).split('\n')) {
      const line = raw.trim();
      let m;
      if (!line || /^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) { flush(); continue; }
      if ((m = /^#{1,6}\s+(.+)$/.exec(line))) { flush(); out.push(`<h3 class="knowledge-h">${inline(m[1].replace(/\s+#+$/, ''))}</h3>`); continue; }
      if (/^\|.*\|$/.test(line)) {
        if (!rows) { flush(); rows = []; }
        if (/^\|[\s:|-]+\|$/.test(line)) rows.head = rows.length === 1;
        else rows.push(line.slice(1, -1).split('|').map(cell => cell.trim()));
        continue;
      }
      if ((m = /^(?:[-*+]|(\d+)[.)])\s+(.+)$/.exec(line))) {
        const tag = m[1] ? 'ol' : 'ul';
        if (!list || list.tag !== tag) { flush(); list = { tag, start: Number(m[1]) || 1, items: [] }; }
        list.items.push(m[2]); continue;
      }
      if (list && /^\s{2,}/.test(raw)) { list.items[list.items.length - 1] += ` ${line}`; continue; }
      if (list || rows) flush();
      para.push(line.replace(/^&gt;\s?/, ''));
    }
    flush();
    return out.join('');
  }
  function table(headers, rows, records) {
    let caption = '';
    if (rows.length > 1 && /时刻|时间/.test(headers.at(-1)) && rows.every(row => row.at(-1) === rows[0].at(-1))) {
      caption = `<caption>${text(headers.at(-1))} ${text(rows[0].at(-1))}</caption>`; headers = headers.slice(0, -1); rows = rows.map(row => row.slice(0, -1));
    }
    if (records) rows = rows.map((cells, i) => {
      const r = records[i];
      if (recordViewer === 'public' && (r.hidden || r.visibility === 'owner' || r.public === 'owner')) return [U.fieldHtml({ hidden: 1 }, { name: '记录内容' }), ...cells.slice(1).map(() => '')];
      return cells;
    });
    return `<table class="fe-l3b-table${headers.at(-1) === '数量' ? ' fe-l3b-count-table' : ''}${knowledge ? ' fe-l3b-knowledge-table' : ''}">${caption}<thead><tr>${headers.map((h) => `<th scope="col">${U.fieldHtml(h, { name: '记录', place: 'label' })}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => records?.[i]?.private_count ? `<tr><td colspan="${headers.length}">${U.privateSummary(records[i].private_count)}</td></tr>` : `<tr${records ? ` data-key="${esc(recordKey(records[i]) || `record-${i}`)}"${attention(records[i]) ? ' class="is-attention"' : ''}` : ''}>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function group(title, data, note) {
    const rows = data?.items;
    if (U.offline?.() && rows == null) return `<p class="rec-part">${text(title)}</p><p class="fe-l3b-note">${esc(U.offlineCardText('这块没存下来，连上后补上。'))}</p>`;
    return `<p class="rec-part">${text(title)}</p>${Array.isArray(rows) ? rows.length ? table(['原因或状态', '数量'], rows.map((r) => [
      `${U.labeledHtml(r, ['$', 'title', 'label', 'name'], '这项记录的名称', recordViewer, text(rowName(r)))}${marker(r, recordViewer, '这项记录的内容') ? `<small>${marker(r, recordViewer, '这项记录的内容')}</small>` : ''}`, text(count(r.count, r.q ? r : data, 'count')),
    ])) : '<p class="fe-l3b-note">这份范围内没有这一类记录</p>' : `<p class="fe-l3b-note">${esc(packetGap(projectRead, data))}</p>`}
      <p class="fe-l3b-note">${text([data?.note || note, U.olderNote?.(data?.at, { ...data, stale: true })].filter(Boolean).join(' · '))}${typeof data?.scope === 'string' && data.scope ? `<br>${text(data.scope)}` : ''}</p>`;
  }
  function summaries(d) {
    const resultsSummary = section === 'results' && ('quality_flags' in d || 'receipt_states' in d);
    $('summary').hidden = !archives && !resultsSummary;
    if ($('summary').hidden) {
      if (section === 'results') watchRecords();
      return;
    }
    let html = '';
    if (archives) {
      html = group('媒体缺口的原因', d.media_gap_reasons, '缩略图不足和不可用媒体口径不同，各项不相加。') +
        group('说话人信息齐不齐', d.sender_identity_versions, '缺少的信息以后核对时补上。');
      html += `<p class="rec-part">逐份档案</p><button class="more" id="archive-records" type="button" aria-controls="record-section" aria-expanded="${archiveOpen}"><span>${archiveOpen ? '收起' : '展开'}逐份档案</span> <span class="more__chev" aria-hidden="true">›</span></button>`;
    } else {
      if ('quality_flags' in d) html += group('为什么没有可靠结论', d.quality_flags, '同一份资料可能有多个原因，各项不能直接相加。');
      if ('receipt_states' in d) {
        const r = d.receipt_states;
        html += `<p class="rec-part">三组留存结果</p><p class="fe-l3b-note">${r?.total == null ? '回执总数：' + esc(packetGap(projectRead, r)) : `统计 ${text(count(r.total, r, 'total', ' 份回执'))}`} · 回执数，不是去重录音数，不是准确率。${U.olderNote?.(r?.at, { ...r, stale: true }) ? `<br>${text(U.olderNote(r.at, { ...r, stale: true }))}` : ''}${typeof r?.scope === 'string' && r.scope ? `<br>${text(r.scope)}` : ''}</p>`;
        for (const [key, name, note] of [['execution', '执行怎样', '跑结束了，不等于整段都转到了。'], ['coverage', '整段有没有覆盖', '覆盖完整，不等于内容有把握。'], ['quality', '质量有没有把握', '这是模型的质量结论。']]) {
          html += group(name, { items: r?.[key], q: r?.q, partial: r?.partial, gap: r?.gap }, note);
        }
      }
    }
    U.html($('summary'), html);
  }
  function drawHeader() {
    if (!project) {
      if (!skillUsageSection || !recordSource || projectRestricted) return;
      U.html($('head'), U.head('技能使用 · 项目逐项明细', { lamp: false }));
      $('rec').hidden = false;
      headRead.done();
      return;
    }
    const group = project.sections?.find(s => s.id === section || s.metrics?.some(m => m.section === section || m.id === section));
    const source = recordSource || group?.metrics?.find(m => m.section === section || m.id === section) || group || project;
    // 页头第二行已写“截至 …”时，状态说明里同一时刻的“数据截止 …”不再说第二遍（M746）
    const status = U.status({ ...source, level: source?.header_level ?? source?.level }, { cutoffShown: shownCutoff });
    const projectTitle = titleText(project.name || project.label, '项目') || '项目';
    U.html($('head'), status.lamp + U.head(`${sp(projectTitle)} · 逐项明细`, { lamp: false }));
    L.tone(hero, status.tone);
    const meta = [project.changed?.at && `最近变化 ${stamp(project.changed.at)}`].filter(Boolean);
    U.html($('meta'), meta.map(s => `<span>${text(s)}${project.changed?.text ? `：${U.fieldHtml(project.changed.text, { name: '最近变化', kind: recordViewer })}` : ''}</span>`).join('') + status.note); $('meta').hidden = !meta.length && !status.note;
  }
  const recordUnit = () => window.ProjectAdditions.recordCountUnit(project, section, recordSource?.total);
  function drawRecordTitle() {
    const unit = ` ${recordUnit()}`, total = count(recordTotal, recordSource, 'total', unit);
    const title = $('record-title');
    const showName = archives ? '逐份档案' : section === 'results' ? sectionName : '';
    const countLabel = uncertainEmpty(recordSource) ? '总数暂未核实'
      : recordTotal == null ? '' : `${total.startsWith('至少 ') ? '' : '共 '}${total}`;
    // 从别处点进某一次（诊断现场、手机传回这类 &record=）：写明只看这一条，并给回到全部的入口，不写“共 1 项”冒充全部。
    const allTotal = recordAt && !exactBatch && recordSource ? recordSource.total : null;
    const expired = recordReadState?.error === 'live_invalid_cursor';
    if (recordAt && (expired || recordSource && (exactBatch || allTotal > items.length || recordSource.next))) {
      const all = new URL(location.href); all.searchParams.delete('record'); all.searchParams.delete('cursor');
      const allLabel = allTotal > items.length ? `看全部 ${count(allTotal, recordSource, 'total', unit)} ›` : '看全部 ›';
      U.html(title, `${[showName && esc(showName), expired ? '定位链接已失效' : '只看这一条'].filter(Boolean).join(' · ')}<a class="book-hero__all" href="${esc(all.pathname + all.search)}">${esc(allLabel)}</a>`);
    } else title.textContent = [showName, countLabel].filter(Boolean).join(' · ');
    title.hidden = !title.textContent;
    drawRecordTime();
  }
  function drawRecordTime() {
    const metric = project?.sections?.flatMap(s => s.metrics || []).find(m => m.section === section);
    const sourceAt = recordSource ? sourceTime(recordSource) : section === 'results' ? metric?.at : null;
    let selectedAt = recordAt && items.length ? recordAt : null;
    if (phoneBatch) selectedAt = $('rec').hidden ? null : phoneBatchAt;
    const lastAt = items.map(itemTime).filter(at => Number.isFinite(Date.parse(at))).reduce((last, at) => !last || Date.parse(at) > Date.parse(last) ? at : last, null);
    const latest = !recordAt && lastAt && (!sourceAt || Date.parse(lastAt) > Date.parse(sourceAt));
    const at = recordAt ? selectedAt : latest ? lastAt : sourceAt;
    const cutoff = $('record-at');
    cutoff.hidden = !at;
    cutoff.textContent = at ? `${selectedAt ? '记录于' : latest ? '最新记录' : companionFiles ? '截止' : '截至'} ${stamp(at)}` : '';
    cutoff.dateTime = at || '';
    cutoff.parentElement.toggleAttribute('data-keep', phoneBatch && !!selectedAt);
  }
  function clearPhoneBatchTime() {
    phoneBatchAt = null;
    drawRecordTime();
  }
  function drawProject(d) {
    project = d;
    if (!d) return;
    $('rec').hidden = false;
    sectionName = d.sections?.flatMap((s) => s.metrics || []).find((m) => m.section === section)?.label ?? d.sections?.find((s) => s.id === section)?.label ?? label[section] ?? '逐项明细';
    // 页头第二行沿用接口给的分节名和明细总数。
    const sub = $('sub-name'), subText = ['results', 'archives'].includes(section) ? '' : sp(titleText(sectionName, ''));
    // 本人版：说明书这一类访客看不到原文（资料速查除外，后台只给访客一句说明或每条标题），类名后挂“访客看不到”
    const metric = knowledge && recordViewer === 'owner' ? d.sections?.flatMap(s => s.metrics || []).find(m => m.section === section) : null;
    const subTag = !knowledge || recordViewer !== 'owner' ? '' : U.visitorLabel(metric, ['$', 'label'], '这一类', recordViewer)
      || (section !== 'group-4' ? U.visitorHiddenTag(`这一类的认识原文，只看到${metric?.count > 2 ? '一句说明' : '每条的标题'}`, '', recordViewer) : '');
    if (sub) { U.html(sub, U.fieldHtml(subText, { name: '分节名', place: 'title' }) + (subText && subTag ? ` ${subTag}` : '')); sub.hidden = !subText; }
    drawRecordTitle();
    if (recordSource && (knowledge || confirmedZero(recordSource))) drawRecordNote(recordSource);
    document.title = [titleText(d.name, '项目') || '项目', titleText(sectionName, ''), '实况'].filter(Boolean).map(sp).join(' · ');
    drawHeader();
    updateCutoff();
    $('acts').hidden = !d.actions?.length;
    U.html($('acts'), U.actions(d, d.actions));
    $('back').textContent = titleText(d.name, '项目') || '项目';
    $('back').href = route(`/live/project/?id=${enc(id)}`);
    summaries(d);
    headRead.done(); summaryRead?.done();
    L.lightUp([hero]);
  }
  function uncertainEmpty(d) {
    return d?.total === 0 && !d.items?.length && d.coverage?.complete !== true &&
      (d.coverage?.complete === false || isStale(d) || d.q === 'partial' || d.q === 'unknown');
  }
  const confirmedZero = d => !recordAt && d.total === 0 && d.items?.length === 0 && d.next == null &&
    !d.hidden && !d.read_error && !d.lower_bound && !d.at_least && !d.isPartial && !uncertainEmpty(d);
  function drawRecords(d, append = false) {
    pageGap = '';
    if (!append) cursors.clear();
    if (!d) {
      items = []; next = null; recordTotal = recordSource = null; groupPrivate = false;
      phoneBatchAt = null;
      $('record-body').hidden = true;
      drawRecordTitle(); book.set([]); drawHeader();
      return;
    }
    const field = recordAt && artifactRecordFields[section];
    const received = (d.items || []).filter(r => !recordAt || (field ? r[field] : d.at) === recordAt);
    items = append ? [...items, ...received] : received;
    // 同批按原收件时刻更新，保留小数秒。旧数据只有日期时不能据此合并。
    if (batchRows) items = [...new Map(items.map((r, i) => [recordKey(r) || i, r])).values()];
    if (append) fillMiss = 0;
    next = recordAt && (field || d.at !== recordAt) ? null : d.next;
    recordTotal = recordAt && (field || d.at !== recordAt) ? items.length : d.total; recordSource = d;
    const privateRow = r => r?.visibility === 'owner' || r?.public === 'owner' || r?.hidden_block || r?.hidden;
    // 两版同一套：技能用量、说明书各组都照回包画；后台把整块标成只给本人的才收起（每条都是私事时也留各行，时间、状态照常，只藏字）。
    // M1000：说明书一类整块不给访客时，后台只给一行“这里是 N 条……所以不予展示”；不当成一项画进表，页头照定稿卡第 3 种写法写清几条、哪一类
    // M1790：后台现在常不给那一行，只给条数（items 空、total=N）或每条只剩标题；访客看不到原文的类都照 11-24 定稿图（拼布被面 B）整块写“这里是 N 条……”
    const knowledgeBlock = knowledge && recordViewer === 'public' && !append && (items.length === 1 && !recordKey({ ...items[0], text: null }) && !items[0].title && /^这里是.*所以不予展示/.test(sp(U.fieldText(items[0].text, recordViewer)))
      || !items.length && d.total > 0 || items.length > 0 && items.every(r => r.text == null && r.detail == null && !r.statements?.length));
    if (knowledgeBlock) recordTotal = knowledgeCount(items[0]) ?? (Number.isFinite(d.total) && d.total > 0 ? d.total : items.length || null);
    groupPrivate = recordViewer === 'public' && (privateRow(d) || knowledgeBlock);
    if (phoneBatch) phoneBatchAt = items.length && !groupPrivate && !projectRestricted && !batchReadBlocked(recordReadState) ? recordAt : null;
    drawRecordTitle(); drawHeader();
    $('record-body').hidden = groupPrivate || confirmedZero(d);
    if (groupPrivate) {
      book.set([]);
      drawRecordNote(d);
      recordRead.done();
      if (!append) fillAll();
      return;
    }
    const siteTodo = section.startsWith('site_todo_');
    const sorted = orderRecords(items, siteTodo ? siteTodoKey : recordKey);
    const ordered = knowledge ? sorted : U.mergePrivateRows(sorted, { value: r => r.name || r.label || r.text || r, kind: recordViewer });
    const hiddenOnly = !ordered.length && d.hidden > 0;
    // 后端本来就不给的字段，那一列不摆；给了但没数的格子照旧写原因或“还在采集”
    const has = (...keys) => items.some(r => r && typeof r === 'object' && keys.some(k => k in r && r[k] !== ''));
    const keep = knowledge ? [true, true, true] : skills ? [true, has('count'), has('last')] : [true, has(...STATE_KEYS, 'text', 'detail'), has(...TIME_KEYS) || wechatArchive && has('at_gap')];
    const extra = ['skill_usage', 'skill_rows', 'software_versions'].includes(section) ? projectRecordTable(d, ordered) : null;
    let { columns, rows } = extra || (siteTodo ? siteTodoTable(d, ordered) : measurementTable(d, ordered) || businessTable(d, ordered)) || {
      columns: book.columns.filter((_, i) => keep[i]),
      rows: ordered.map((r, i) => bookRow(r, d, i)).map(r => r.wide ? r : { ...r, cells: r.cells.filter((_, i) => keep[i]) }),
    };
    if (launcherResults && items.some(r => r && r.level != null && r.level !== '')) {
      const levels = new Map([['text', '只测回话'], ['tool', '只测工具'], ['tools', '只测工具'], ['all', '回话和工具'], ['agent', '实战']]);
      columns.splice(1, 0, { id: 'level', label: '测试级别' });
      rows.forEach((row, i) => {
        if (row.wide) return;
        const r = ordered[i], level = levels.get(r.level) || '未记录级别';
        row.cells.splice(1, 0, row.locked ? '' : U.labeledHtml(r, 'level', '测试级别', recordViewer, text(level)));
      });
    }
    let caption = '';
    // 每一行同一个时刻：时刻只在账簿底下写一次，不占一列
    const last = columns.length - 1;
    const checkTime = r => !r.at && /^(.+?\d\d:\d\d)\s*核对$/.exec(U.fieldText(r.at_gap, recordViewer))?.[1];
    const archiveCheck = wechatArchive && ordered.length === d.total && ordered.length && checkTime(ordered[0]);
    const archiveBatch = archiveCheck && ordered.every(r => checkTime(r) === archiveCheck);
    const timedRows = rows.filter(r => !r.wide && !r.locked);
    if (!skills && last > 0 && columns[last].id === 'at' && (archiveBatch || !wechatArchive && timedRows.length > 1 && timedRows.every(r => r.cells[last] === timedRows[0].cells[last]))) {
      caption = archiveBatch ? `${ordered.length} 份都在 ${esc(archiveCheck)} 核对（完成时间从这天起才有记录）` : `${text(columns[last].label)} ${timedRows[0].cells[last]}`;
      columns = columns.slice(0, last);
      rows = rows.map(r => r.wide ? r : { ...r, cells: r.cells.slice(0, last) });
    }
    const hidden = siteTodo && d.hidden > 0 ? `另有 ${text(count(d.hidden, d, 'hidden', ' 项不公开'))}` : '';
    const uncertain = uncertainEmpty(d);
    const complete = Array.isArray(d.items) && !d.read_error && !d.hidden && d.next == null && !isStale(d) &&
      (d.coverage?.complete === true || d.coverage?.complete !== false && d.q === 'ok');
    const emptyNote = recordAt ? (complete ? '这份清单里没有这次的记录' : '这次的记录没读到') : uncertain ? d.gap || '这组记录的范围暂未核实'
      : d.text || d.gap || (siteTodo ? '没有记录' : d.items ? '这一份范围内没有记录' : packetGap(recordReadState, d));
    const dash = (siteSpeed || pageDwell) && rows.some(r => r.cells?.includes('—'));
    book.set(rows, {
      columns, caption: caption || (dash ? '— 表示这一项还没有记录' : ''), hasNext: next != null,
      empty: uncertain ? text(emptyNote) : extra?.empty || (hiddenOnly ? hidden || U.hiddenMore?.(d.hidden, '项', d.hidden_what || '记录') || marker({ visibility: 'owner' }, recordViewer, '这些记录') : text(emptyNote)),
    });
    const canSortTime = new Set(timedRows.map(row => row.sort?.at).filter(Number.isFinite)).size > 1;
    const sort = book.el.sort;
    for (const option of sort?.options || []) {
      if (!option.value.startsWith('at-')) continue;
      option.hidden = option.disabled = !canSortTime;
      if (!canSortTime && option.selected) book.sortBy('given');
    }
    const archiveTime = wechatArchive && columns.some(c => c.id === 'at') && '完成时间从11月16日起才有记录';
    drawRecordNote(d, [archiveTime, extra?.note, !hiddenOnly && d.hidden && (hidden || U.hiddenMore?.(d.hidden, '项', d.hidden_what || '记录'))]);
    drawToc(ordered);
    recordRead.done();
    U.land();
    if (!append) fillAll();
  }
  // 说明书（认识）一次取全（两版同一套）：目录要列全这一组，点哪一项都能直接跳到全文（M421）。
  // 某一批没读到（慢、超时、服务还在准备、一时连不上）不就此停下：隔 2、4、8、15 秒，之后每 30 秒再取，直到列齐；
  // 目录头和账簿保留已收到的内容，写清还差几项。新的第一批到了就从头再取。
  const cursors = new Set();
  let fillRun = 0, fillOn = 0, fillMiss = 0, tocRows = [], pageGap = '';
  function fillAll() {
    const run = ++fillRun;
    fillMiss = 0;
    fillOn = 0;
    if (!knowledge || next == null || groupPrivate) return;
    fillOn = run;
    (async () => {
      while (run === fillRun && next != null) {
        const was = next;
        const retry = await loadNext();
        if (run !== fillRun) return;
        if (next !== was) continue;
        if (!retry) break;
        fillMiss++;
        drawToc(tocRows);
        drawRecordNote(recordSource, [missingRest()]);
        await new Promise(done => setTimeout(done, [2, 4, 8, 15][fillMiss - 1] * 1000 || 30000));
      }
      if (run === fillRun) fillOn = 0;
    })();
  }
  const restCount = () => Math.max(0, (Number.isFinite(recordTotal) ? recordTotal : 0) - items.filter(r => r && !r.private_count).length);
  const missingRest = () => `其余${restCount() ? ` ${restCount()} ${recordUnit()}` : '记录'}${U.waitWord}`;
  // 我的说明书一组（两版同一套）：全文照旧铺开，上面一个目录列全每一项，点名字跳到那一项的全文（M421，本人 11-22 14:04 选 B）
  function drawToc(ordered) {
    tocRows = ordered;
    let box = book.el.top.querySelector('.record-toc');
    if (!knowledge || ordered.length < 2) { box?.remove(); return; }
    if (!box) {
      box = document.createElement('nav'); box.className = 'record-toc'; box.setAttribute('aria-label', '这一组的目录'); book.el.top.append(box);
      box.addEventListener('click', e => {
        const link = e.target.closest('a[data-toc]');
        if (!link) return;
        e.preventDefault();
        const tr = book.reveal(link.dataset.toc);
        box.querySelectorAll('a[aria-current]').forEach(a => a.removeAttribute('aria-current')); link.setAttribute('aria-current', 'true');
        if (!tr) return;
        tr.scrollIntoView({ block: 'start', behavior: 'smooth' });
        tr.classList.remove('is-flash'); void tr.offsetWidth; tr.classList.add('is-flash');
      });
    }
    const plain = value => U.fieldText(value, recordViewer).trim();
    const rows = ordered.filter(r => r && !r.private_count).map((r, i) => {
      const key = String(recordKey(r) || `record-${i}`), name = plain(r.title || r.name || r.label || '') || `第 ${i + 1} 项`;
      const first = plain(uncite(r.text) || '').replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim().split(/(?<=[。！？])/)[0];
      const current = box.querySelector(`a[aria-current][data-toc="${CSS.escape(key)}"]`) ? ' aria-current="true"' : '';
      return `<li><a href="#" data-toc="${esc(key)}"${current}><span class="record-toc__n">${String(i + 1).padStart(2, '0')}</span><span class="record-toc__t"><b>${esc(name)}</b>${first ? `<small>${esc(first)}</small>` : ''}</span></a></li>`;
    });
    const total = Math.max(Number.isFinite(recordTotal) ? recordTotal : 0, rows.length);
    const unit = esc(recordUnit());
    U.html(box, `<p class="record-toc__head">这一组 ${total} ${unit}${!pageGap && rows.length < total ? `<small>${U.waitLine(U.waitWord, `其余 ${total - rows.length} ${unit}`)}</small>` : ''}</p><p class="record-toc__sub">点名字跳到那一项的全文；全文在下面，一个字不少</p><ol class="record-toc__list">${rows.join('')}</ol>`);
  }
  // 说明书一类有几条：先读项目回包里这一类的条数，没有再读后台那一句里的数
  function knowledgeCount(row) {
    const metric = project?.sections?.flatMap(s => s.metrics || []).find(m => m.section === section);
    if (Number.isFinite(metric?.count)) return metric.count;
    const n = /(\d[\d,]*)\s*条/.exec(sp(U.fieldText(row?.text, recordViewer)))?.[1];
    return n ? Number(n.replace(/,/g, '')) : null;
  }
  function drawRecordNote(d, extra = []) {
    if (groupPrivate && recordViewer === 'public') {
      const name = U.fieldText(sectionName) || '这一组', n = knowledge ? knowledgeCount(d.items?.[0]) ?? (Number.isFinite(recordTotal) ? recordTotal : null) : null;
      // M1000、M1790：一整组访客看不到时走全站同一个“整块不给”的样子（共用部件 visitorBlock）；说明书各类铺拼布被面（底图在 page.css 的 .live-veil[data-veil="quilt"]），别的项目照卡片本来的样子
      U.html($('record-note'), U.visitorBlock(knowledge ? `关于${name}的认识` : `关于${name}的记录`, { count: n, art: knowledge ? 'quilt' : '' }));
      return;
    }
    const note = d.note && text(d.note);
    if (confirmedZero(d)) {
      const cutoff = [d.text, d.gap, d.note].map(value => U.fieldText(value, recordViewer))
        .find(value => value.startsWith('最近一次记录于') && U.isCutoffNote(value));
      const at = cutoff ? '' : U.archiveStamp(sourceTime(d));
      U.html($('record-note'), text([`现在 0 ${recordUnit()}`, cutoff || (at && `最近一次记录于 ${at}`)].filter(Boolean).join(' · ')));
      return;
    }
    const reading = pageDwell && note ? note.replace('否则算未知。', '否则算<span class="live-unit">未知。</span>') : note;
    U.html($('record-note'), [reading, ...extra, pageGap].filter(Boolean).join(wechatArchive ? '<br>' : ' · '));
  }
  function projectRecordTable(data, ordered) {
    const A = window.ProjectAdditions;
    if (skillUsageSection && A?.hasSkillUsage(data)) return skillUsageTable(data, ordered, A);
    if (id !== 'pcconfig' || section !== 'software_versions' || !A?.hasDevices(ordered)) return null;
    const columns = [{ id: 'name', label: '软件' }, { id: 'host_version', label: '台式机' }, ...A.deviceColumns];
    const timed = ordered.some(r => TIME_KEYS.some(key => r[key]));
    if (timed) columns.push({ id: 'at', label: '时刻' });
    const rows = ordered.map((r, i) => {
      const row = bookRow(r, data, i);
      if (row.wide || row.locked) return row;
      const deviceCells = A.deviceColumns.map(({ id }) => A.deviceCell(r, id, humanTime, recordViewer) || text('版本待核对'));
      const cells = [row.cells[0], A.desktopVersion(r, recordViewer), ...deviceCells];
      if (timed) cells.push(row.cells[2]);
      return { ...row, cells };
    });
    return { columns, rows };
  }
  function observedSkillCount(value, unit = '') {
    return value == null ? '没确认到读取' : `至少 ${window.ProjectAdditions.recorded(value, unit)}`;
  }
  function skillUsageTable(data, ordered, A) {
    const columns = [
      { id: 'name', label: '技能名' }, { id: 'd7', label: '近 7 天' }, { id: 'd30', label: '近 30 天' },
      { id: 'claude', label: 'Claude 7／30天' }, { id: 'codex', label: 'Codex 7／30天' },
      { id: 'antigravity', label: 'Antigravity 7／30天' }, { id: 'last', label: '最近一次' },
    ];
    const rows = ordered.map((r, i) => {
      const row = bookRow(r, data, i), n = A.recorded;
      if (row.wide) return row;
      const pair = (a, b) => `<span class="rec-skill-pair"><span>${esc(a)} /</span><span>${esc(b)}</span></span>`;
      const cells = [row.nameCell ?? row.cells[0], n(r.d7), n(r.d30 ?? r.count), pair(n(r.claude_d7), n(r.claude_d30 ?? r.claude)), pair(n(r.codex_d7), n(r.codex_d30 ?? r.codex)),
        pair(observedSkillCount(r.antigravity_d7), observedSkillCount(r.antigravity_d30)), row.never ? `<span class="book-never">${text('没用过')}</span>` : text(r.last_at ? humanTime(r.last_at) : '未标最后使用时刻')];
      // 名字格只放名字；Claude、Codex 各自的累计和最近一次点开这一行看。摘要卡“用得最多”写近 30 天、“很久没用”写最近一次（这张表第 2、3 格不是这两样）
      return { ...row, cells, detail: row.skillMore || row.detail || '', pick: { count: cells[2], last: r.last ? text(stamp(r.last)) : cells[6] }, sort: { ...row.sort, at: Date.parse(r.last_at) } };
    });
    const note = data.unrecorded30?.length ? `近 30 天账本里没有记录：${data.unrecorded30.join('、')}` : '';
    return { columns, rows, note: text([recordViewer === 'public' && '这张表只列能公开的技能', note, 'Antigravity 只统计可确认的技能原文件读取次数。「没确认到读取」表示这段时间账本里没有可确认的读取。'].filter(Boolean).join(' · ')), empty: data.items == null ? U.againWord : '0 项' };
  }
  const siteTodoKey = r => r[rowKey] || r.id || JSON.stringify([r.kind, recordKey(r)]);
  function siteTodoTable(d, ordered) {
    const fields = [
      ['kind', '类别', r => text(r.kind)],
      ['at', '时刻', r => text(stamp(r.at))],
      ['age_days', '更新间隔', r => text(count(r.age_days, r, 'age_days', ' 天没更新'))],
    ].filter(([key]) => ordered.some(r => r[key] != null));
    const columns = [{ id: 'name', label: '名称' }, ...fields.map(([id, label]) => ({ id, label }))];
    const rows = ordered.map((r, i) => {
      const row = bookRow(r, d, i);
      return row.wide ? row : {
        ...row, key: siteTodoKey(r),
        cells: [row.cells[0], ...fields.map(([key, , draw]) => row.locked || r[key] == null ? '' : draw(r))],
      };
    });
    return { columns, rows };
  }
  function measurementTable(d, ordered) {
    if (!d.columns?.length || id !== 'wechatdirect' || section !== 'measurements') return null;
    const A = window.ProjectAdditions, columns = A?.measurementColumns(d);
    return columns?.length ? { columns: columns.map(c => ({ id: c.key, label: c.label })), rows: ordered.map((r, i) => ({ key: r.id || `measurement-${i}`, cells: columns.map(c => text(A.measurementCell(r, c.key, stamp))), sort: { at: recordTime(r), name: U.fieldText(r.text || '').toLowerCase() }, title: U.fieldText(r.text || ''), text: U.fieldText(r.text || '') })) } : null;
  }

  function businessTable(d, ordered) {
    const key = `${id}/${section}`;
    const spec = extraBusinessFields[key] || businessFields[key];
    if (!spec || !ordered.length) return null;
    const field = (row, name) => row[name] ?? row[`${name}_gap`];
    const [name, ...rest] = spec;
    const fields = rest.filter(([key]) => siteSpeed || ordered.some(r => field(r, key) != null));
    const columns = [name, ...fields].map(([id, label]) => ({ id, label }));
    const rows = ordered.map((r, i) => {
      const row = bookRow(r, d, i, r[name[0]]);
      if (row.wide) return row;
      const cells = fields.map(([key, label, kind]) => {
        if (row.locked) return '';
        let value = field(r, key);
        if (siteSpeed) {
          const ms = r[`${key}_ms`] ?? r[key]?.median, samples = r[`${key}_samples`] ?? r[key]?.samples;
          value = Number.isFinite(ms) && samples > 0 ? `${Math.round(ms).toLocaleString('zh-CN')} 毫秒（${samples} 个样本）` : '—';
        }
        if (key === 'dates' && value && !Array.isArray(value) && typeof value === 'object')
          value = Object.keys(value).sort().map(day => day.replace(/^\d{4}-(\d\d)-(\d\d)$/, (_, m, d) => `${+m}月${+d}日`)).join('、');
        if (Array.isArray(value)) value = value.join('、');
        if (pageDwell && key === 'observed_seconds' && r.samples === 0) value = '—';
        if (pageDwell && key.endsWith('_seconds') && Number.isFinite(value)) value = Number(value.toFixed(2));
        if (pageDwell && (value == null || value === '')) value = '—';
        if (typeof value === 'string' && (key.endsWith('_at') || key === 'through' || kind === 'time')) value = format(value);
        // 本人版：后台在这一行的 visitor_labels 里标了这一列的（如原件书架的目录访客拿不到），格子里挂签
        const tag = U.visitorLabel(r, key, `这一行的${label}`, recordViewer);
        return U.fieldHtml(value, { name: label, kind: recordViewer, tag: !tag }) + (tag ? ` ${tag}` : '');
      });
      return { ...row, cells: [row.cells[0], ...cells] };
    });
    return { columns, rows };
  }

  const STATE_KEYS = ['state', 'state_text', 'current_version', 'target_version', 'version', 'bytes'], TIME_KEYS = ['file_at', 'at', 'observed_utc', 'date', 'last_report_at'];
  function recordTime(r) {
    for (const key of TIME_KEYS) {
      const at = typeof r[key] === 'string' ? Date.parse(r[key]) : NaN;
      if (Number.isFinite(at)) return at;
    }
    return null;
  }
  // 一条记录 → 账簿里的一行：各格的字照旧（访客那份、隐私占位都走 fieldHtml），另给排序、搜索、画条用的值和展开后的说明
  function bookRow(r, d, i, businessName) {
    const key = String(recordKey(r) || `record-${i}`);
    if (r.private_count) return { key, wide: U.privateSummary(r.private_count) };
    const hidden = recordViewer === 'public' && (r.hidden || r.hidden_block || r.visibility === 'owner' || r.public === 'owner');
    const states = { ready: '好了', done: '好了', ok: '已核对', waiting: '在等', pending: '在等', partial: '只读到一部分', failed: '没成', unknown: U.collectionText('', r, null, 'state') };
    const plain = value => U.fieldText(value, recordViewer).trim();
    const candidate = [r.title, r.name, r.label, businessName, r.component_id, r.id].find(value => plain(value) && !/^(?:没有记录|未记录|未知)$/.test(plain(value)));
    const captured = section === 'freeze_records' && r.at ? `诊断现场 · ${U.date(r.at)} ${U.time(r.at)}` : '';
    const knownName = id === 'pcconfig' && section === 'governance' && Object.hasOwn(governanceNames, candidate) && governanceNames[candidate];
    const name = knownName || candidate || plain(r.text).split(/[。！？\n]/, 1)[0].slice(0, 48) || captured || `第 ${i + 1} 条 · 未标名称`;
    // M767：本人版里后台在这一行标了 visitor_labels（技能用量明细是 label、名册是 name）的，名字下挂签；访客版只挂其中的“对外换了说法”（M930），没标的不挂
    const mark = marker(r, recordViewer, '这项记录的内容') || U.visitorLabel(r, ['$', 'label', 'name', 'title'], skills ? '这个技能名' : '这一项的名称', recordViewer), small = mark ? `<small>${mark}</small>` : '';
    const pathParts = pageDwell && typeof r.page === 'string' && name === r.page && r.page.startsWith('/') && r.page.match(/\/?[^/]+\/?/g);
    const account = wechatArchive && recordViewer === 'owner' && plain(name) === '文件传输助手' && ({ primary: '（主号）', secondary: '（副号）' })[r.account];
    const label = pathParts ? `<span class="rec-page-path">${pathParts.map(part => `<span>${esc(part)}</span>`).join('<wbr>')}</span>` : `<span>${text(name)}${account || ''}</span>`;
    const gap = (k, fallback) => r[k] == null && r[`${k}_gap`] ? text(r[`${k}_gap`]) : fallback();
    const owns = keys => keys.some(k => k in r);
    const prose = [r.text, r.detail].filter((value, index, all) => plain(value) && plain(value) !== plain(name) && all.findIndex(v => plain(v) === plain(value)) === index);
    const knowledgeParts = knowledge ? knowledgeCells(r) : null;
    const proseLength = (knowledge ? [r.text, r.detail, ...(r.statements || []).map(s => s.text)] : prose).reduce((length, value) => length + plain(value).length, 0);
    const long = false;   // 两版同一套（本人禁令 11-24 14:16）：两版都给全文，不截成“…”
    const summary = prose.length ? long ? `<p>${esc(plain(prose[0]).slice(0, 90))}…</p>` : prose.map(value => `<p>${U.labeledHtml(r, value === r.text ? 'text' : 'detail', value === r.text ? '这条记录的正文' : '这条记录的详细说明', recordViewer, text(value))}</p>`).join('') : '';
    const detail = long ? (knowledge ? knowledgeParts[3] : prose.map(value => `<p>${U.labeledHtml(r, value === r.text ? 'text' : 'detail', value === r.text ? '这条记录的正文' : '这条记录的详细说明', recordViewer, text(value))}</p>`).join('')) : '';
    const state = states[r.state_text] || r.state_text || states[r.state] || r.state;
    const version = !hidden && id === 'pcconfig' && section === 'software_versions' && (r.version_gap || r.installed_versions?.length)
      ? window.ProjectAdditions.desktopVersion(r, recordViewer) : r.version == null ? '' : text(r.version);
    const cells = knowledge ? [knowledgeParts[0], [knowledgeParts[1], !long && knowledgeParts[3], knowledgeParts[4]].filter(Boolean).join(''), knowledgeParts[2]] : skills ? [
      `${label}${small}${U.actions(r, r.actions)}`,
      'count' in r ? gap('count', () => text(count(r.count, r.q ? r : d, 'count', ' 次'))) : '',
      'last' in r ? gap('last', () => text(stamp(r.last))) : '',
    ] : [
      `${label}${small}${U.actions(r, r.actions)}`,
      (owns(STATE_KEYS) ? `<span>${state ? text(state) : version || text(r.bytes == null ? '未记录状态' : '')}</span>${r.current_version != null || r.target_version != null ? `<small>${[r.current_version, r.target_version].filter(v => v != null).map(text).join(' → ')}</small>` : ''}${version && state ? `<small>版本 ${version}</small>` : ''}${r.bytes != null ? `<small>${esc(bytes(r.bytes))}</small>` : ''}` : '') + (hidden ? '' : summary),
      wechatArchive ? r.at || r.at_gap ? gap('at', () => stamp(r.at)) : '' : owns(TIME_KEYS) ? gap(TIME_KEYS.find(k => k in r), () => stamp(r.file_at || r.at || r.observed_utc || r.date || r.last_report_at)) : '',
    ];
    // 私事行只藏字：名称换成锁，状态、时刻这些后台给了的照常显示。
    if (hidden) return { key, locked: true, cells: knowledge ? cells : [U.fieldHtml({ hidden: 1 }, { name: '记录内容' }), ...cells.slice(1)], sort: {}, text: '', attention: attention(r) };
    const labelText = plain(name);
    const num = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v), when = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : null; };
    const status = U.status?.(r, { small: true }) || {}, lamp = ['amber', 'red', 'blue', 'gray'].includes(status.tone);
    if (lamp && status.note) cells[0] += `<small>${status.note}</small>`;
    // 技能：只有一列次数的表把 Claude、Codex 各自的数摆在名字下面；三家分列的用量表（skillUsageTable）另取 nameCell、skillMore，各家的数有自己的列
    const nameCell = cells[0], skillMore = skills ? detailOf(r, /\blive-mark--(?:reworded|rewritten)\b/.test(label + mark)) : '';
    if (skills) cells[0] += skillMore;
    // 技能一次也没用过（M747，本人 11-24 16:13 选 A，例 personal-profile）：没有最近一次、近 30 天 0 次、各家累计也是 0；只是没读到的不算。
    // “很久没用”卡把它排最前、写“没用过”，表里“最近使用日期”也写“没用过”
    const never = (skills || skillUsageSection) && r.last == null && num(r.count) === 0 && (skillUsageSection
      ? r.last_at == null && [r.claude_total, r.codex_total, r.antigravity_total].every(value => value === 0)
      : ['claude_total', 'codex_total'].every(k => !(k in r) || num(r[k]) === 0) && !(num(r.antigravity_d30) > 0));
    if (never && 'last' in r) cells[2] = `<span class="book-never">${text('没用过')}</span>`;
    return {
      key, cells, nameCell, skillMore, never, title: esc(labelText), text: labelText, attention: attention(r), detail, lamp: lamp ? status.lamp : '',
      expand: knowledge && long,
      sort: { name: labelText.toLowerCase(), count: num(r.count), last: when(r.last), idle: never ? 0 : when(r.last), at: recordTime(r) },
      bar: skills ? num(r.count) : null,
    };
  }
  // 点开一行看到的：接口给的那句说明，以及各家已有的技能次数和最近一次
  function detailOf(r, nameMarked) {
    // 接口那句只是“名字：近 30 天（有）N 次（记录）”、和次数那一列同一个数时不再重复写；空格、冒号写法不同也算同一句
    const squash = s => U.sp(String(s)).replace(/\s+/g, '').replace(/：/g, ':');
    const duplicate = skills && typeof r.text === 'string' && typeof (r.name || r.label) === 'string' && r.count != null &&
      [String(r.count), Number(r.count).toLocaleString('zh-CN')]
        .some(value => [`近30天${value}次`, `近30天有${value}次记录`].some(tail => squash(r.text) === squash(`${r.name || r.label}:${tail}`)));
    // 同处标一次：名字已有签时，说明沿用次数去重；有单独内容则照常显示。
    const rewritten = U.visitorLabel(r, 'text', '这个技能的说明', recordViewer) || (!nameMarked && U.visitorRewrittenField(r, 'text', '这个技能的说明', recordViewer));
    let body = (!duplicate || rewritten) && r.text && (r.name || r.label) ? text(r.text) : '';
    if (nameMarked && body.includes('live-mark--reworded')) body = esc(U.fieldText(r.text, recordViewer));
    const tag = body.includes('data-trust-view') ? '' : rewritten;
    const say = body && body !== marker(r, recordViewer) ? `<p>${body}${tag ? ` ${tag}` : ''}</p>` : '';
    if (!skills) return say;
    const hosts = [['claude', 'Claude'], ['codex', 'Codex'], ['antigravity', 'Antigravity']].map(([k, label]) => {
      const lowerBound = k === 'antigravity';
      const d30 = lowerBound ? 'antigravity_d30' : k;
      const count = lowerBound ? observedSkillCount : window.ProjectAdditions.recorded;
      const last = r[`${k}_last`];
      const parts = [d30 in r && `近 30 天 ${count(r[d30], ' 次')}`, `${k}_d7` in r && `近 7 天 ${count(r[`${k}_d7`], ' 次')}`,
        `${k}_total` in r && `累计 ${count(r[`${k}_total`], ' 次')}`, `${k}_last` in r && `最近 ${last == null ? count(null) : stamp(last)}`].filter(Boolean);
      return parts.length ? `<span class="book-detail__host"><b>${label}</b><span class="book-detail__metrics">${parts.map(s => `<span class="book-detail__metric">${text(s)}</span>`).join('')}</span></span>` : '';
    }).join('');
    const basis = r.state_text ? `<span class="book-detail__basis">${text(`按${sp(U.fieldText ? U.fieldText(r.state_text, recordViewer) : r.state_text)}算`)}</span>` : '';
    return say + (hosts || basis ? `<p class="book-detail__kv">${hosts}${basis}</p>` : '');
  }
  function watchRecords() {
    if (recordWatch) return;
    $('record-section').hidden = $('record-title').hidden = false;
    const cursor = recordAt && !exactBatch && params.get('cursor');
    const query = exactBatch ? { section, record: recordAt } : cursor ? { section, cursor } : { section };
    const refresh = U.refreshList(cursor => window.Live.get(`projects/${enc(id)}/records`, { section, cursor }, undefined, true), (d, meta) => {
      recordReadState = meta; recordViewer = meta.viewer?.kind || 'public'; drawRecords(withTime(d, meta));
      recordsStaleAt = isStale(d) ? sourceTime(d) || meta.at : null; updateCutoff();
    }, () => recordAt || groupPrivate ? null : { ...recordSource, items }, undefined, undefined, text => {
      refillNote = text; showRefreshNote($('record-section'), {});
    });
    recordWatch = window.Live.watch(`projects/${enc(id)}/records`, query, {
      data: refresh,
      phase: (s) => { if (s.data == null) ['none', 'gone'].includes(s.phase) ? recordRead.done(false) : recordRead.set(s); },
      link(s) {
        if (cursor && s.meta?.status === 400 && s.meta.error === 'live_invalid_cursor') {
          recordWatch?.stop();
          refresh(null, s.meta);
          recordRead.done(false);
          U.html($('record-note'), '这条记录的定位链接已失效，请点上方“看全部”重新查找。');
          return;
        }
        if (phoneBatch && batchReadBlocked(s.meta, s.publicPaused)) clearPhoneBatchTime();
        if (s.data == null && ['none', 'gone'].includes(s.phase)) {
          U.html($('record-note'), missingHtml(s, sectionName));
          if (s.readFailed || s.meta?.status >= 400) { if (!$('head').querySelector('.lamp')) $('head').insertAdjacentHTML('afterbegin', '<span class="lamp" data-tone="off" aria-hidden="true"></span>'); $('head').querySelector('.lamp').setAttribute('data-tone', 'off'); L.tone(hero, 'gray'); }
        }
        showRefreshNote($('record-section'), s);
      },
    });
  }
  $('summary').addEventListener('click', (e) => {
    const btn = e.target.closest('#archive-records');
    if (!btn) return;
    archiveOpen = !archiveOpen;
    if (archiveOpen) watchRecords();
    const set = () => {
      $('record-title').hidden = !archiveOpen;
      archiveFold.inert = !archiveOpen;
      archiveFold.setAttribute('aria-hidden', String(!archiveOpen));
      archiveFold.classList.toggle('is-open', archiveOpen);
      btn.setAttribute('aria-expanded', String(archiveOpen));
      btn.firstElementChild.textContent = archiveOpen ? '收起逐份档案' : '展开逐份档案';
    };
    if (archiveOpen) set(); else U.anchorFold(btn, set);
  });
  // 账簿的样子：技能用量带次数条和“用得最多”“很久没用”两张摘要卡；“认识”一行好几句话，用一整页；别的明细左右两页
  function bookSetup() {
    const by = (id, label, key, dir) => ({ id, label, by: key, dir });
    // 智能体的技能用量（skill_rows）是三家分列的七列表，和 skill_usage 一样摆一整页；一次摆出的行数和原来左右两页一样（40 行）
    if (skills) return {
      name: '技能名称', more: loadNext, singleUntil: 8, ...(skillUsageSection ? { spread: false, page: 40 } : {}),
      columns: [{ id: 'name', label: '技能名称' }, { id: 'count', label: '近 30 天用了几次', bar: true }, { id: 'last', label: '最近使用日期' }],
      sorts: [by('count-desc', '按近 30 天用了几次（降序）', 'count', -1), by('count-asc', '按近 30 天用了几次（升序）', 'count', 1), by('last-desc', '按最近使用日期（近的在前）', 'last', -1), by('last-asc', '按最近使用日期（久的在前）', 'idle', 1), by('name', '按技能名称（A→Z）', 'name', 1)],
      picks: [
        { id: 'top', title: '用得最多', sub: n => `前 ${n} 项`, by: 'count', dir: -1, n: 3, keep: r => r.sort.count > 0, icon: 'bars', tone: 'green', mark: 'crown', value: r => r.pick?.count ?? r.cells?.[1] ?? '', sort: 'count-desc' },
        { id: 'old', title: '很久没用', sub: n => `最久的 ${n} 项`, by: 'idle', dir: 1, n: 3, icon: 'time', tone: 'warm', mark: 'clock', value: r => r.never ? '<span class="book-never">没用过</span>' : r.pick?.last ?? r.cells?.[2] ?? '', sort: 'last-asc' },
      ],
    };
    if (knowledge) return {
      name: '名称', spread: false, more: loadNext,
      columns: [{ id: 'name', label: '这一项' }, { id: 'say', label: '认识' }, { id: 'at', label: '整理时间' }],
      sorts: [{ id: 'given', label: '原来的顺序' }, by('at-desc', '按整理时间（新的在前）', 'at', -1), by('name', '按名称', 'name', 1)],
    };
    // 按字段摆的明细表（手机采集每天、夜检进度这类，每列一个字段）和技能用量表一样摆一整页：左右两页时一列只剩百来像素，日期、项目名被拆在词中间；一次摆出的行数和原来两页一样（40 行）
    const fieldTable = !!(businessFields[`${id}/${section}`] || extraBusinessFields[`${id}/${section}`]) ||
      launcherResults;
    return {
      name: '名称', more: loadNext, spread: !skillUsageSection && !fieldTable, singleUntil: 8, ...(fieldTable ? { page: 40 } : {}),
      columns: [{ id: 'name', label: '这一项' }, { id: 'state', label: '情况' }, { id: 'at', label: wechatArchive ? '时间' : '时刻' }],
      sorts: [{ id: 'given', label: '原来的顺序' }, by('at-desc', '按时刻（新的在前）', 'at', -1), by('at-asc', '按时刻（早的在前）', 'at', 1), by('name', '按名称', 'name', 1)],
    };
  }
  // 已读到的都摆出来了，后端还有下一批：照原接口按 cursor 取，接在后面
  async function loadNext() {
    const cursor = next, source = recordSource;
    if (cursor == null) return false;
    const stopped = s => s.offline || s.phase === 'gone' || s.publicPaused || s.meta?.withdrawn || s.meta?.publicationRevoked ||
      [400, 401, 403, 404, 410].includes(s.meta?.status) || s.meta?.error === 'live_invalid_cursor';
    const read = () => window.Live.get(`projects/${enc(id)}/records`, { section, cursor });
    let s = await read();
    while (!fillOn && s.again && !stopped(s) && source === recordSource && cursor === next) {
      showRefreshNote($('record-section'), { data: source, fallbackNote: true });
      await s.again;
      if (source !== recordSource || cursor !== next) return;
      s = await read();
    }
    if (source !== recordSource || cursor !== next) return;
    showRefreshNote($('record-section'), {});
    const data = withTime(s.data, s.meta);
    const fresh = !s.readFailed && !(s.meta?.status >= 400) && Array.isArray(data?.items);
    if (stopped(s) || fresh && (data.next === cursor || cursors.has(data.next))) {
      pageGap = missingHtml(s, sectionName);
      drawRecordNote(source);
      if (knowledge) drawToc(tocRows);
      return false;
    }
    if (fresh && (s.meta.viewer?.kind || 'public') === recordViewer && sourceTime(source) === sourceTime(data)) {
      cursors.add(cursor);
      drawRecords(data, true); recordsStaleAt ||= isStale(data) ? sourceTime(data) : null; updateCutoff();
    } else if (fillOn && fillOn === fillRun) {
      // 说明书本人版正在一次取全：这一批没读到，由取全那边隔几秒再取（M548）。
      // 这一批和第一批截止时刻不同 = 数据换了一版：先重读第一批，新的一版到了从头取。
      if (fresh && sourceTime(source) !== sourceTime(data)) await window.Live.get(`projects/${enc(id)}/records`, { section });
      return true;
    } else {
      U.html($('record-note'), U.waitMissingHtml(s.nextAt, '', s.readFailed || s.meta?.status >= 400) + ' · 下一页可重试，当前记录仍可查看。');
    }
    return false;
  }
  if (!id) {
    headRead.done(false); summaryRead?.done(false);
    U.html($('head'), U.head('没有说是哪个项目', { lamp: false }));
    $('rec').hidden = true;
  } else {
    $('back').href = route(`/live/project/?id=${enc(id)}`);
    if (section !== 'results' && !archives) watchRecords();
    window.Live.watch(`projects/${enc(id)}`, null, {
      data(d, meta) { projectRead = meta; if (d) projectRestricted = false; recordViewer = meta.viewer?.kind || 'public'; drawProject(d); projectStaleAt = isStale(d) ? d.at || meta.at : null; updateCutoff(); },
      phase(s) {
        if (s.data != null || skillUsageSection && recordSource && !projectRestricted) return;
        if (!s.meta?.publicationRevoked && ['none', 'gone'].includes(s.phase)) { headRead.done(false); summaryRead?.done(false); }
        else { headRead.set(s); summaryRead?.set(s); }
      },
      link(s) {
        bar?.set(s); L.offline(s.offline);
        const batchBlocked = phoneBatch && batchReadBlocked(s.meta, s.publicPaused);
        projectRestricted = batchBlocked || locked(s) || s.publicPaused || (phoneBatch && projectRestricted);
        if (batchBlocked) clearPhoneBatchTime();

        if (s.data == null && ['none', 'gone'].includes(s.phase)) {
          if (skillUsageSection && recordSource && !locked(s)) { drawHeader(); return; }
          $('rec').hidden = true;
          if (phoneBatch) drawRecordTime();
          U.html($('head'), locked(s) ? missingHtml(s, '项目') : U.head(!s.offline && s.meta?.publicationRevoked ? '项目逐项明细' : missingText(s, '项目')));
          $('head').querySelector('.lamp')?.setAttribute('data-tone', 'off');
          $('meta').hidden = $('say').hidden = $('acts').hidden = true;
          L.tone(hero, 'gray');
        }
        if (!recordSource) showRefreshNote(body, s);
        else showRefreshNote(body, {});
      },
    });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
