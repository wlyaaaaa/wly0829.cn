(() => {
  'use strict';
  const { esc } = window.LiveUI;
  const lower = (source, key) => source.lower_bound === true || source.at_least === true || window.LiveProjectViz.lower(source, key);
  const missing = '没有记录';
  const number = n => n.toLocaleString('zh-CN');

  function introRow(m, href) {
    const hasCount = [m.count, m.value?.projects, m.value?.skills].some(Number.isFinite);
    const said = m.text ?? missing;
    const bounded = lower(m, 'count') || (m.value && lower(m.value, 'count'));
    const text = hasCount && bounded && !said.includes('至少') ? `至少 ${said}` : said;
    return {
      key: m.id, cls: 'pj-fig pj-fig--wide',
      html: href ? `<a class="pj-fig__v pj-fig__link pj-text" href="${esc(href)}">${esc(text)}${window.ProjectAdditions?.metricCadence(m) || ''} <span class="more__chev">›</span></a>` : `<span class="pj-fig__v pj-text">${esc(text)}${window.ProjectAdditions?.metricCadence(m) || ''}</span>`,
    };
  }

  function staticAge(row, stamp) {
    return [
      row.at && stamp(row.at),
      Number.isFinite(row.age_days) && `${lower(row, 'age_days') ? '至少 ' : ''}${number(row.age_days)} 天没更新`,
    ].filter(Boolean).join(' · ');
  }

  function unclassifiedApps(metric) {
    const { computer_count: computer, phone_count: phone } = metric.value || {};
    const apps = n => n == null ? missing : `${number(n)} 个`;
    return {
      ...metric, label: '还没分类的应用', expandable: false, section: null, href: null,
      text: computer == null && phone == null ? missing : `电脑 ${apps(computer)}、手机 ${apps(phone)}`,
      value: null, count: null, lower_bound: false, at_least: false,
    };
  }

  function todoRows(section, row, stamp) {
    return (section.metrics || []).filter(m => m.label || m.id === 'unclassified_apps').map(m => {
      if (m.id === 'unclassified_apps') return row(unclassifiedApps(m));
      const key = m.count == null ? 'value' : 'count', n = m[key];
      const text = Number.isFinite(n) ? `${lower(m, key) ? '至少 ' : ''}${number(n)}${m.unit ? ` ${m.unit}` : ''}` : missing;
      return row({
        ...m, text, value: null, count: null, lower_bound: false, at_least: false,
        note: m.id === 'stale_static' && (m.at || m.age_days != null) ? staticAge(m, stamp) : m.note,
      });
    });
  }

  const periods = {
    new_site_7d: '新站 · 近 7 天', new_site_30d: '新站 · 近 30 天',
    legacy_site_7d: '旧站 · 近 7 天', legacy_site_30d: '旧站 · 近 30 天',
  };
  const readings = [
    ['visitors', '来访人数', '人'], ['pageviews', '看的次数', '次'], ['new_visitors', '新访客', '人'],
    ['returning_visitors', '回头客', '人'], ['cv_opens', '专用链接打开', '次'],
  ];
  const ranks = [['top_pages', 'page', '看得最多的页'], ['sources', 'category', '从哪来']];
  const count = (source, key, unit, metric = source) => Number.isFinite(source[key])
    ? `${lower(source, key) || lower(metric, key) ? '至少 ' : ''}${number(source[key])} ${unit}` : missing;

  function ownerText(value, stamp) {
    if (value == null) return missing;
    if (Array.isArray(value)) return value.map(item => ownerText(item, stamp)).join('；') || missing;
    if (typeof value === 'object') {
      const labels = { at: '时刻', region: '地区', network: '网络', count: '次数', opens: '打开次数' };
      return Object.entries(value).map(([key, item]) => `${labels[key] || key} ${ownerText(item, stamp)}`).join('，') || missing;
    }
    return typeof value === 'string' && /^\d{4}-\d\d-\d\d(?:T|$)/.test(value) && Number.isFinite(Date.parse(value))
      ? stamp(value) : typeof value === 'number' ? number(value) : String(value);
  }

  // 排行先露 5 行，“展开（还有 N 条）”一次多露 5 行；已读到的露完了还有下一页，就接着读（load 给下一页），到底再“收起”（R147）
  const RANK_STEP = 5;
  function pagedRank(host, { rows, total, load, rank }) {
    const state = host._paged ??= { shown: RANK_STEP };
    Object.assign(state, { rows: rows || [], total, load, rank, reading: null });
    if (!host.querySelector(':scope > .pj-rank-list')) {
      host.innerHTML = '<div class="pj-rank-list"></div><p class="pj-note pj-rank-note" hidden></p><button class="more pj-rank-step" type="button" hidden></button>';
      host.lastElementChild.addEventListener('click', () => stepRank(host));
    }
    host.lastElementChild.disabled = false;
    drawRank(host);
  }
  function drawRank(host) {
    const state = host._paged, all = state.rows, btn = host.querySelector(':scope > .pj-rank-step');
    // 手上已有的只剩一条、后面也没得再读，就一起摆出来（M1190）
    const asked = Math.min(all.length, Math.max(RANK_STEP, state.shown)), last = Number.isFinite(state.total) ? state.total <= all.length : !state.load;
    const n = all.length - asked === 1 && last ? all.length : asked;
    const list = host.querySelector(':scope > .pj-rank-list');
    window.LiveViz.rank(list, { show: Infinity, ...state.rank }).set(all.slice(0, n));
    const { readingHtml, retryStatus } = window.ProjectAdditions;
    const source = new Map(all.slice(0, n).map(row => [String(row.key), row]));
    for (const slot of list.querySelectorAll('.vz-rank__v > .vz-none')) {
      const text = slot.textContent.trim();
      if (text === U.waitWord || text === U.againWord) {
        const row = source.get(slot.closest('.vz-rank__row')?.dataset.key);
        slot.innerHTML = readingHtml(text === U.againWord ? retryStatus(row?.nextAt) : text);
      }
    }
    const left = (Number.isFinite(state.total) ? Math.max(state.total, all.length) : all.length) - n, end = left <= 0 && !state.load;
    btn.hidden = end && state.shown <= RANK_STEP;
    btn.toggleAttribute('data-open', end);
    btn.innerHTML = `${left > 0 ? `展开（还有 ${number(left)} 条）` : end ? '收起' : '接着读'} <span class="more__chev">›</span>`;
  }
  async function stepRank(host) {
    const state = host._paged, btn = host.querySelector(':scope > .pj-rank-step'), note = host.querySelector(':scope > .pj-rank-note');
    // 收起：按钮留在刚才的位置，不滚到这一块的顶（M1191）
    if (btn.hasAttribute('data-open')) { const go = () => { state.shown = RANK_STEP; drawRank(host); }; if (window.LiveUI?.anchorFold) window.LiveUI.anchorFold(btn, go, () => btn, host); else go(); return; }
    if (state.shown < state.rows.length) { state.shown += RANK_STEP; drawRank(host); return; }
    if (!state.load || btn.disabled) return;
    note.hidden = true;
    btn.disabled = true; btn.innerHTML = U.busyHtml();
    const read = state.reading = state.load();
    const got = await read.catch(() => null);
    if (state.reading !== read || btn.parentElement !== host) return;
    state.reading = null;
    btn.disabled = false;
    note.hidden = !!got; U.html(note, got ? '' : U.offline?.() ? '待补读数' : U.waitMissingHtml(null, '', true), false);
    if (got) Object.assign(state, { shown: Math.min(state.shown, state.rows.length) + RANK_STEP, rows: [...state.rows, ...got.rows], load: got.load });
    drawRank(host);
  }

  function visitors(host, section, viewer, stamp) {
    const details = section.owner_details ?? null;   // 两版同一套（本人禁令 11-24 14:16）：后台给了就照画
    const signature = JSON.stringify([section.metrics, details, viewer]);
    if (host.dataset.readings === signature) return;
    host.dataset.readings = signature;
    const metrics = (section.metrics || []).filter(m => Object.hasOwn(periods, m.id));
    if (!metrics.length) { host.innerHTML = `<p class="pj-note">${missing}</p>`; return; }
    const ownFields = [['regions', '地区'], ['networks', '网络'], ['cv_visits', '专用链接逐次']];
    const privateRows = metrics.map(m => {
      const own = details?.[m.id];
      const rows = ownFields.filter(([key]) => own && Object.hasOwn(own, key));
      return rows.length ? `<p class="pj-skill-period">${periods[m.id]}</p>${rows.map(([key, label]) => `<p class="pj-note">${label}：${esc(ownerText(own[key], stamp))}</p>`).join('')}` : '';
    }).join('');
    host.innerHTML = metrics.map(m => {
      const v = m.value;
      const period = `<p class="pj-part"><b>${periods[m.id]}${window.ProjectAdditions?.metricCadence(m) || ''}</b></p>`;
      if (!v) return `<div>${period}<p class="pj-note">${missing}</p></div>`;
      const dates = v.from && v.to ? `<p class="pj-note">${esc(stamp(v.from))} 至 ${esc(stamp(v.to))}</p>` : '';
      const figures = readings.filter(([key]) => Object.hasOwn(v, key)).map(([key, label, unit]) => `
        <li class="pj-kv__row"><span class="pj-kv__k">${label}</span><span class="pj-kv__v"><b>${count(v, key, unit, m)}</b></span></li>`).join('');
      const charts = ranks.filter(([key]) => Object.hasOwn(v, key)).map(([key, , label]) =>
        `<p class="pj-skill-period">${label}</p><div data-visit-rank="${key}"></div>`).join('');
      return `<div data-visit-period="${m.id}">${period}${dates}<ul class="pj-kv">${figures}</ul>${charts}</div>`;
    }).join('') + (privateRows ? `<div><details><summary class="live-disclosure"><span class="disclosure-closed">本人明细</span><span class="disclosure-open">收起本人明细</span><span class="disclosure-chev">›</span></summary>${privateRows}</details></div>` : '');
    for (const m of metrics) {
      for (const [key, name] of ranks) {
        const target = host.querySelector(`[data-visit-period="${m.id}"] [data-visit-rank="${key}"]`);
        if (!target) continue;
        const rows = (m.value[key] || []).map((r, i) => ({
          key: i, name: r[name], value: r.opens, text: count(r, 'opens', '次'), hue: '#00A650',
        }));
        pagedRank(target, { rows, rank: { empty: missing, unit: '次' } });
      }
    }
  }

  window.ProjectSiteReadings = { introRow, todoRows, visitors, pagedRank };
  const ID = 'wly0829.cn';
  const params = new URLSearchParams(location.search);
  if (params.get('id') !== ID || !document.getElementById('pj-board')) return;

  const U = window.LiveUI, missingReading = () => window.ProjectAdditions.missing();
  const icons = {
    link: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
    layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
    people: 'M3 21v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3m1-7a4 4 0 0 1 5 4v3M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4-3a3 3 0 0 1 0 6',
    file: 'M6 3h8l4 4v14H6zM13 3v5h5M9 12h6m-6 4h6',
    speed: 'M3 18v-2a9 9 0 1 1 18 0v2H3Zm9-2 4-5',
    picture: 'M3 5h18v14H3zm0 11 5-5 4 4 3-3 6 5',
    time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
    pulse: 'M2 12h5l2-6 4 12 2-6h7',
    globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-18 0h18M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18Z',
    monitor: 'M3 4h18v13H3zm9 13v4m-4 0h8',
  };
  const icon = name => `<svg class="site-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
  const withIcon = (name, title) => icon(name) + esc(title);
  const fmt = (v, unit) => Number.isFinite(v) ? `${number(v)} ${unit}` : missingReading();
  const first5 = 5, dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' });
  const when = (at, clock = true) => {
    if (!at || !Number.isFinite(Date.parse(at))) return '';
    const local = /^\d{4}-\d\d-\d\d$/.test(at) ? at : dateKey.format(new Date(at));
    const [y, m, d] = local.split('-').map(Number);
    const year = y !== +dateKey.format(new Date()).slice(0, 4) ? `${y}年` : '';
    return `${year}${m}月${d}日${clock && U.time(at) ? ` ${U.time(at)}` : ''}`;
  };
  const agoCut = at => at ? `<p class="site-cut">截至 ${esc(when(at))}</p>` : '';
  const latest = rows => rows.map(r => r?.at).filter(Boolean).sort().at(-1);
  const route = path => {
    const url = new URL(path, location.href);
    if (params.has('fixture') && url.pathname.startsWith('/live/')) url.searchParams.set('fixture', params.get('fixture'));
    return url.pathname + url.search + url.hash;
  };
  const link = (href, text, cls = '', glyph) => `<a class="${cls}" href="${esc(route(href))}">${glyph ? icon(glyph) : ''}<span>${esc(text)}</span> <span aria-hidden="true">›</span></a>`;
  const Record = name => `/live/records/?project=${ID}&section=${name}`;
  const auto = '/live/automation/work/?type=website#routine-website-';
  const inspect = auto + 'monitor', release = auto + 'release';
  const rules = '/live/project/?id=agents#rule-history', tasks = `/live/tasks/?project=${ID}&q=网站规则页更新`;
  const owned = new Set(['visits', 'versions', 'scale', 'more-data']);
  const holder = name => {
    const el = document.createElement('div'), anchor = el.appendChild(document.createElement('span'));
    el.className = `site-${name}`; anchor.hidden = true;
    return { el, anchor };
  };
  const gallery = holder('gallery'), documents = holder('documents');
  // 来访人明细还没到时先放跟明细里一样的标题，状态在标题下面；明细一到标题位置不动（M1621）。
  // 这张卡只在正文确认是本人版时才有，所以标题不用等回包。样子照明细自己的标题（PCConfig owner_site_ui 的 .list-head h1），见 site-readings.css。
  documents.el.prepend(Object.assign(document.createElement('div'), { className: 'site-documents__head', role: 'heading',
    innerHTML: `<svg class="site-documents__icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons.people}"/></svg>来访人 <span class="site-documents__tag">访客看不到</span>` }));
  documents.el.firstChild.setAttribute('aria-level', '3');
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/live/project/site-readings.css' }));
  function adapt(data) {
    const headline = typeof data.headline === 'string' ? data.headline : data.headline?.id;
    const siteMetrics = Object.fromEntries((data.sections || []).filter(s => owned.has(s.id))
      .flatMap(s => s.metrics || []).map(m => [m.id, m]));
    const sections = (data.sections || []).flatMap(s => owned.has(s.id)
      ? s.metrics?.some(m => m.id === headline) ? [{ ...s, metrics: [headline === 'visitors'
        ? { ...siteMetrics[headline], label: '近 7 天来访', unit: '个浏览器' } : siteMetrics[headline]] }] : []
      : [s]);
    return { ...data, sections, siteMetrics };
  }
  const relationLabel = {
    same: '与线上是同一版', older: '<span class="site-no-break">早于线上那版</span>，没有待发的新组装',
    newer: '比线上版新，有一次本地组装待发布', diverged: '本地和线上来自不同分支',
  };
  function probeRow(name, tone, status, detail = '', detailClass = '') {
    return `<li class="site-probe" data-result="${tone}"><i aria-hidden="true"></i><b>${esc(name)}</b><div><span>${esc(status)}</span>${detail ? `<small class="${detailClass}">${detail}</small>` : ''}</div></li>`;
  }
  function externalReadings(results) {
    const r = window.Live.automaticResult?.(results?.['09']);
    const desktop = r ? probeRow('台式机外网通道', r.state, r.state === 'ok' ? '都通' : r.text,
      esc(r.state === 'ok' ? [r.at && `上次 ${r.at}`, '4 条线路'].filter(Boolean).join(' · ') : r.detail)) : '';
    const google = results?.['11'] ? probeRow('Google 云端巡检', 'missing', '出事才报',
      '每 10 分钟从外面查一次；电脑连不上、通知程序停了或通知发不出去时才发邮件', 'site-google-note') : '';
    return desktop || google ? `<ul class="site-probes site-external-monitors">${desktop}${google}</ul>` : '';
  }
  function edgeRelease(row, publishedAt, attemptParts, siteTone, separateAttempt) {
    const L = window.Live, r = L.automaticResult?.(row), published = L.automaticTime?.(publishedAt);
    const website = probeRow('网站', siteTone, published ? `${separateAttempt ? '上次成功' : '上次发布'} ${published}` : attemptParts.length ? '发布回执' : missingReading(),
      attemptParts.join(' · '), separateAttempt ? 'site-publish-attempt' : '');
    let edge = '';
    if (r && row.provider === 'cloudflare') {
      const deployed = L.automaticTime(row.deployed_at), updated = L.automaticTime(row.source_commit_at);
      const status = r.state === 'ok' ? '线上正常' + (r.at ? ' · ' + r.at : '') : r.text;
      const when = deployed ? '上次部署 ' + deployed : updated && '源码最近更新 ' + updated;
      const message = deployed ? row.deployment_message : row.source_commit_message;
      const msg = message ? (/[()（）]/.test(message) ? ' · ' + message : '（' + message + '）') : '';
      const detail = [r.detail && esc(r.detail), when && esc(when + msg)].filter(Boolean).join('<br>');
      edge = probeRow('Cloudflare 边缘', r.state, status, detail, 'site-edge-deployment');
    } else if (r) {
      const paused = row.disabled_manually === true, deployed = L.automaticTime(row.deployed_at);
      const status = paused ? `自动发布暂停${r.at ? ` · ${r.at} 起` : ''}`
        : r.state === 'ok' && r.at ? `上次发布 ${r.at}` : r.text;
      const message = `（${esc(row.deployment_message)}）`;
      const deployment = row.deployment_message === '恢复上次部署' ? `<span class="site-no-break">${message}</span>` : message;
      const detail = [!paused && r.detail && esc(r.detail), deployed && row.deployment_message &&
        `线上用的是 ${esc(deployed)} 那次部署${deployment}`].filter(Boolean).join('<br>');
      edge = probeRow('历史边缘节点', paused ? 'missing' : r.state, status, detail, 'site-edge-deployment');
    }
    return `<div class="site-release-line"><h3>发布情况</h3><ul class="site-probes">${website}${edge}</ul></div>`;
  }
  const probeMissReasons = {
    probe_timeout: '探测超时', tls_error: '加密连接异常', transport_error: '传输异常',
    landing_unconfirmed: '跳转后的页面未确认', dns_error: '域名解析失败', response_incomplete: '响应没收全',
    monitor_probe_error: '巡检程序报错', response_invalid: '响应内容无效', paused: '暂停时未测',
    warming: '启动中', publication_revoked: '访客数据已撤回',
  };
  function missedProbes({ unknown_24h: count, unknown_reasons_24h: reasons }) {
    if (!Number.isFinite(count)) return `没测出结果的次数 ${missingReading()}`;
    let accounted = 0;
    const details = [];
    for (const [key, label] of Object.entries(probeMissReasons)) {
      const n = reasons?.[key];
      if (!Number.isInteger(n) || n <= 0) continue;
      accounted += n;
      details.push(`${label} ${fmt(n, '次')}`);
    }
    if (accounted < count) details.push(`原因未记录 ${fmt(count - accounted, '次')}`);
    return `另有 ${fmt(count, '次')}没测出结果${details.length ? `（${details.join('、')}）` : ''}`;
  }
  function statusCard(m, source = {}, results, viewer) {
    const { reachability = [], expirations = [], published = {}, local_build: local = {} } = source;
    const entries = [['home', '首页'], ['live', '实况首页'], ['cv', '专用链接']].map(([id, label]) => [label, reachability.find(r => r.id === id) || {}]);
    const result = entries.every(([, r]) => r.success === true) ? '三个入口现在都能打开'
      : entries.some(([, r]) => r.success === false) ? '有入口这次没通过检查' : '最近一次入口检查';
    const probes = entries.map(([label, r]) => {
      const last = r.failure_24h > 0 && when(r.last_failure_at);
      const counts = [r.success_24h, r.failure_24h, r.unknown_24h].some(Number.isFinite)
        ? `成功 ${fmt(r.success_24h, '次')} · 失败 ${fmt(r.failure_24h, '次')}${last ? `，最近 ${esc(last)}` : ''} · ${missedProbes(r)}`
        : missingReading();
      return probeRow(label, r.success === true ? 'ok' : r.success === false ? 'warn' : 'unset',
        r.success === true ? '能打开' : r.success === false ? '检查未通过' : missingReading(),
        `近 24 小时：${counts}`, r.failure_24h > 0 ? 'site-warn' : '');
    }).join('');
    const expiry = [['wly0829.cn', '证书'], ['live.wly0829.cn', '证书'], ['mcp.wly0829.cn', '证书'], ['wly0829.cn', '域名']].map(([host, label]) => {
      const row = expirations.find(r => r.host === host && (r.kind === 'domain') === (label === '域名')) || {};
      const max = Math.max(1, ...expirations.filter(r => r.kind === row.kind).map(r => r.remaining_days || 0));
      const renew = ({ automatic: '自动续期', manual: '需要手动续期' })[row.renewal];
      return `<li><b>${host} ${label}</b><span>${row.expires_at ? `到 ${esc(when(row.expires_at, false))}` : missingReading()} · ${Number.isFinite(row.remaining_days) && row.remaining_days < 0 ? `已过期 ${fmt(-row.remaining_days, '天')}` : `还剩 ${fmt(row.remaining_days, '天')}`}${renew ? ` · ${renew}` : ''}</span>
        <i aria-hidden="true" style="--remain:${Math.max(0, Math.min(100, (row.remaining_days || 0) / max * 100))}%"></i></li>`;
    }).join('');
    const attempt = m.publish_attempt?.value || {}, seconds = Number.isFinite(attempt.total_seconds) ? Math.round(attempt.total_seconds) : NaN;
    const elapsed = Number.isFinite(seconds) ? `用时 ${seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ` : ''}${seconds % 60} 秒` : '';
    const state = ({ uploaded_only: '素材已上传，网页还未发布', failed: '发布没成' })[attempt.status];
    const readback = Number.isFinite(published.total) && published.total > 0 && Number.isFinite(published.passed)
      ? published.passed === published.total ? `回读 ${number(published.total)} 页都通过` : `回读 ${number(published.passed)}/${number(published.total)} 页通过` : '';
    const registeredAt = m.published?.q === 'unknown' ? null : m.published?.at, localAt = local.at || m.pages?.at;
    const olderDetails = published.at && Date.parse(registeredAt) > Date.parse(published.at);
    const publishedAt = olderDetails ? registeredAt : published.at || registeredAt;
    const attemptedAt = attempt.completed_at || m.publish_attempt?.at;
    const attempted = Number.isFinite(Date.parse(attemptedAt)) ? window.Live.stamp(attemptedAt) : '';
    const edge = results?.['15'];
    const releaseTimes = [publishedAt, attemptedAt, edge?.at, edge?.deployed_at].map(at => Date.parse(at)).filter(Number.isFinite);
    const releaseCut = releaseTimes.length ? new Date(Math.max(...releaseTimes)).toISOString() : '';
    // Only the verified receipt can pair an attempt with its publication.
    const paired = !olderDetails && published.at && published.q === 'ok' && m.publish_attempt?.q === 'ok'
      && attempt.status === 'published' && published.attempt_at
      && published.attempt_at === attempt.completed_at && (!attempt.source_commit || attempt.source_commit === published.source_commit);
    const commit = paired ? published.source_commit : attempt.source_commit;
    const separate = !paired && (state || attempted || elapsed || commit);
    const outcome = separate && `最近一次${attempted ? ` <span class="site-no-break">${esc(attempted)}</span>` : ''}${state ? ` <span class="site-no-break">${esc(state)}</span>` : ''}`;
    const attemptParts = [outcome, elapsed && `<span class="site-no-break">${esc(elapsed)}</span>`, commit && `源码 ${esc(commit.slice(0, 7))}`].filter(Boolean);
    if (paired && readback) attemptParts.push(`<span class="site-readback">${esc(readback)}</span>`);
    return `<div class="site-halves">
      <section id="external"><h2>${withIcon('link', '外网打不打得开')}</h2><p class="site-lead">${result}</p><ul class="site-probes">${probes}</ul>${externalReadings(results)}<ul class="site-expiries">${expiry}</ul>
        <p class="site-cut">本机经公网路径检查${latest(reachability) ? ` · 入口截至 ${esc(when(latest(reachability)))}` : ''}${latest(expirations) ? ` · 证书和域名截至 ${esc(when(latest(expirations)))}` : ''}</p>
        ${link(inspect, '巡检记录 · 自动任务', 'site-go')}</section>
      <section><h2>${withIcon('layers', '外人看到的是哪一版')}</h2><p class="site-published"><strong>${esc(when(publishedAt) || missingReading())}</strong>${publishedAt ? ' <span>成功发布并回读</span>' : ''}</p>
        ${edgeRelease(edge, publishedAt, attemptParts, state ? 'warn' : publishedAt ? 'ok' : 'missing', separate)}
        ${!paired && published.source_commit ? `<p>${olderDetails ? esc(when(published.at)) + ' · ' : ''}线上源码 ${esc(published.source_commit.slice(0, 7))}${readback ? ` · <span class="site-readback">${esc(readback)}</span>` : ''}</p>` : ''}
        <p>本地最近一次组装：${[esc(when(localAt)), Object.hasOwn(relationLabel, local.relation) && relationLabel[local.relation]].filter(Boolean).join(' · ') || esc(missingReading())}</p>
        <p>${link(rules, '网站上的规则正文是哪一版 · AI 百工谱', 'site-go')}</p>
        ${link(release, '网站发布回执 · 自动任务', 'site-go')}${agoCut(releaseCut)}</section></div>`;
  }

  const pages = { '/': '首页', '/live/': '实况', '/principles/': '原理', '/skills/': '技能', '/projects/': '项目', '/rules/': '规则', '/guides/': '手册' };
  const rankRow = row => ({ key: row.page, name: row.title || pages[row.page] || row.page, value: row.opens, text: row.opens == null ? window.ProjectAdditions.missing(U.fieldText(row.gap), row) : undefined, hue: '#00A650' });
  function dailyChart(host, rows, launch) {
    const max = Math.max(1, ...rows.flatMap(r => [r.visitors || 0, r.pageviews || 0]));
    const first = Number.isFinite(Date.parse(launch)) && dateKey.format(new Date(launch));
    const hasCounts = r => [r.visitors, r.pageviews].every(Number.isFinite);
    const gaps = rows.filter(r => !hasCounts(r)).map(r => `${when(r.date, false)}：${r.gap || '没有日志'}`);
    const rowDay = value => {
      if (!value || !Number.isFinite(Date.parse(value))) return '';
      return /^\d{4}-\d\d-\d\d$/.test(value) ? value : dateKey.format(new Date(value));
    };
    const locals = rows.map(r => rowDay(r.date));
    const bjYear = dateKey.format(new Date(Date.now())).slice(0, 4);
    const crossYear = locals.some(k => k && k.slice(0, 4) !== bjYear) || new Set(locals.map(k => k.slice(0, 4)).filter(Boolean)).size > 1;
    let prevYear = '';
    U.html(host, `<div class="site-columns">${rows.map((r, i) => {
      const isStart = first === r.date && U.time(launch) !== '00:00';
      const bars = isStart || !hasCounts(r)
        ? `<span class="site-hatched">${isStart ? `${esc(U.time(launch))} 起` : '—'}</span>`
        : [r.visitors, r.pageviews].map(v => `<i style="--bar:${100 * v / max}%"><b>${number(v)}</b></i>`).join('');
      const fullDate = when(r.date, false);
      const local = locals[i], yr = local ? local.slice(0, 4) : '';
      const shortDate = local ? local.slice(5) : fullDate;
      const showYear = crossYear && yr && (!prevYear || yr !== prevYear);
      if (yr) prevYear = yr;
      return `<div><div class="site-bars" role="img" aria-label="${esc(`${fullDate}，来访 ${fmt(r.visitors, '个')}，打开 ${fmt(r.pageviews, '次')}`)}">${bars}</div><small style="display:block;margin-top:3px;line-height:1.25" title="${esc(fullDate)}">${esc(shortDate)}${showYear ? `<span style="display:block;font-size:9.5px;line-height:1.2;color:var(--muted)">${esc(yr)}</span>` : ''}</small></div>`;
    }).join('')}</div><p class="site-legend"><span>来访</span><span>打开</span></p>
      ${gaps.length ? `<p class="site-cut">${gaps.map(esc).join('<br>')}</p>` : ''}`, false);
  }
  function pager(host, state, total, count, next, forward) {
    const prev = state.page > 0 && !state.busy, more = !state.busy && ((state.page + 1) * first5 < count || next);
    const pages = Number.isFinite(total) ? `/${Math.max(1, Math.ceil(total / first5))}` : '';
    if (!host.firstChild) U.html(host, `<span aria-live="polite" tabindex="-1"></span>
      <button class="more" type="button" data-step="-1" aria-label="上一页">‹</button>
      <button class="more" type="button" data-step="1" aria-label="下一页">›</button>`, false);
    const [status, back, nextPage] = host.children, focused = document.activeElement;
    status.textContent = `第 ${state.page + 1}${pages} 页`;
    back.disabled = !prev; nextPage.disabled = !more;
    back.title = state.busy ? '正在读取下一页' : prev ? '' : '已是第一页，不能再往前翻';
    nextPage.title = state.busy ? '正在读取下一页' : more ? '' : '已到末页，不能再往后翻';
    if (host.contains(focused) && focused.disabled) (back.disabled ? nextPage.disabled ? status : nextPage : back).focus({ preventScroll: true });
    host.onclick = e => { const step = Number(e.target.closest('button')?.dataset.step); if (step && !state.busy) void forward(state.page + step); };
  }

  function visitsReadings(results) {
    return [['16', '浏览器来访记录'], ['17', '阿里云整点日志'], ['18', '阿里云实时日志'],
      ['19', '来访统计有没有漏'], ['20', '来访明细查询']].map(([id, name]) => {
      const row = results?.[id], L = window.Live, r = L.automaticResult?.(row);
      if (!r) return '';
      if (id === '17') {
        const detail = r.detail.replace(/\s*·\s*每份最多晚 48 小时到(?:，还不算晚)?$/, '');
        const status = r.state === 'ok' && r.at ? `存到 ${r.at} 那份 · 正常` : r.detail.endsWith('还不算晚') ? '还不算晚' : r.text;
        return probeRow(name, r.state, status, esc([detail, '每小时存一份 · 每份最多晚 48 小时到'].filter(Boolean).join(' · ')));
      }
      if (r.state === 'recovered' && !(r.recoveryCount > 1)) {
        const from = id === '19' && L.automaticTime(row.gap_from);
        const interval = from && r.at && from !== r.at ? `${from}–${r.at}` : r.at;
        const prior = [interval, row.detail ? `${row.detail}一次` : '出错一次'].filter(Boolean).join(' ');
        return probeRow(name, r.state, `${L.automaticTime(row.recovered_at)} 好了`, esc(prior));
      }
      return probeRow(name, r.state, r.text, esc(r.detail));
    }).join('');
  }
  const visitSections = ['daily', 'top_pages'];
  const readVisit = (id, cursor) => window.Live.get(`projects/${ID}/records${params.has('fixture') ? `-${id}` : ''}`, { section: id, cursor }, null, false, null, { single: true }).catch(() => null);
  const startReadings = () => Object.fromEntries(visitSections.map(id => [id, readVisit(id)]));

  let visitBlock, listeners, away = false;
  const online = () => navigator.onLine !== false && !U.offline?.();
  const retryReady = () => !away && !document.hidden && online();
  function syncRetries(event) {
    const state = visitBlock?.siteVisits;
    if (!state) return;
    if (event?.type === 'pagehide' || event?.type === 'pageshow') away = event.type === 'pagehide';
    const ready = event?.type !== 'offline' && retryReady();
    for (const id of visitSections) {
      const slot = state[id];
      clearTimeout(slot.timer);
      if (event?.type === 'online' && slot.missing && !slot.due) slot.due = Date.now();
      if (ready && slot.retry && slot.due) slot.timer = setTimeout(slot.retry, Math.max(0, slot.due - Date.now()));
    }
  }
  function clearVisits() {
    if (!visitBlock) return;
    listeners.abort();
    for (const id of visitSections) clearTimeout(visitBlock.siteVisits[id].timer);
    visitBlock.signature = visitBlock.siteVisits = null;
    visitBlock = null;
  }

  function visitsCard(b, m, data, viewer, openingReadings) {
    const launch = data.website_status?.visitor_launch_at, value = id => m[id]?.value;
    const v = value('visitors'), p = value('pageviews'), dev = value('devices');
    const counted = Number.isFinite(v), cohort = counted ? value('cohorts') || {} : {};
    const summary = counted ? `近 7 天 ${fmt(v, '个浏览器')}来过`
      : esc(window.ProjectAdditions.readingGap(m.visitors, '近 7 天来访') || missingReading());
    const heading = viewer === 'owner' ? '近 7 天专用链接来的（/cv）' : '近 7 天专用链接来的';
    const signature = JSON.stringify([m.visitors, m.pageviews, m.devices, m.cohorts, m.cv_visitors, m.daily, m.top_pages, m.dwell, m.speed, m.crawlers, launch, viewer]);
    if (b.signature === signature) {
      syncRetries();
      U.html(b.viz.querySelector('.site-visit-readings'), visitsReadings(data.automatic_results), false);
      return;
    }
    const prior = b.siteVisits, sameAudience = prior?.viewer === viewer;
    clearVisits();
    visitBlock = b;
    listeners = new AbortController();
    document.addEventListener('visibilitychange', syncRetries, { signal: listeners.signal });
    for (const event of ['pagehide', 'pageshow', 'offline', 'online'])
      window.addEventListener(event, syncRetries, { signal: listeners.signal });
    const start = id => ({ rows: [], failures: 0, ...(sameAudience && { rows: prior[id].rows, at: prior[id].at, total: prior[id].total, report: prior[id].report }), status: U.waitWord });
    const state = b.siteVisits = { viewer, daily: start('daily'), top_pages: { ...start('top_pages'), page: sameAudience ? prior.top_pages.page : 0 } };
    b.signature = signature;
    const tags = [['dwell', '已观察的页面停留', 'file'], ['speed', '打开速度（按省份和运营商）', 'speed'], ['crawlers', '图片桶 AI 爬虫请求下限', 'picture']]
      .map(([id, label, glyph]) => link(Record(id), `${label} ${fmt(m[id]?.count, '条')}`, 'site-chip', glyph)).join('');
    // 计数器只返回出现过的设备。只有空文本时，总打开次数为 0 才能确认三类都为 0。
    const deviceNames = ['电脑', '手机', '平板'];
    const hasCounts = dev && (p === 0 || deviceNames.some(name => Number.isFinite(dev[name])));
    const devices = deviceNames.map(name => {
      const count = hasCounts && !Object.hasOwn(dev, name) ? 0 : dev?.[name];
      const text = `${name} ${fmt(count, '次')}`;
      return Number.isFinite(count) ? `<span class="live-parts__keep">${text}</span>` : text;
    });
    // 父层更新会清空图和翻页器的子节点，不能复用还记着上次内容的空壳。
    const content = document.createElement('div');
    U.html(content, `<p class="site-lead">${summary}${counted || Number.isFinite(p) ? `，页面被打开 ${fmt(p, '次')}` : ''}</p>
      <div class="site-visit-grid"><div class="site-visit-counts"><strong>${fmt(v, '个浏览器')}</strong><p>页面被打开 ${fmt(p, '次')}</p>
      <p class="site-cut">“来过”先去掉本人、配对过的设备、家里的网络和认得出的程序、爬虫，认不清是谁的先不算，填表单的也不算；其余按浏览器算，只留下停留记录的也算来过。“打开”只数页面被打开几次。</p>
      <p>${U.dottedParts(devices)}</p><p>首次来 ${fmt(cohort.first_observed_in_window, '个')} · 以前来过 ${fmt(cohort.returning_observed_before_window, '个')}</p>
      <p class="site-cv-reading">${heading} <span>${fmt(counted ? value('cv_visitors') : null, '个')}</span> ${U.visitorRewrittenTag('专用链接的读数名称', '', viewer)}</p>
      <small class="site-cut">${launch ? `从 ${esc(when(launch))} 起统计` : ''}</small></div>
      <section><h3>近 7 天每天来访与打开</h3><div data-site-daily></div></section>
      <section><h3>${withIcon('file', '被打开最多的页')}</h3><div data-site-ranks></div><div class="site-pager" data-site-rank-nav></div></section></div>
      <ul class="site-probes site-visit-readings">${visitsReadings(data.automatic_results)}</ul>
      <div class="site-visit-foot"><div class="site-detail-links">${tags}</div>${agoCut(m.visitors?.at)}</div>`, false);
    b.viz.replaceChildren(...content.childNodes);
    const daily = b.viz.querySelector('[data-site-daily]'), rank = b.viz.querySelector('[data-site-ranks]'), nav = b.viz.querySelector('[data-site-rank-nav]');
    const reading = (host, slot) => {
      host.parentElement.querySelector('[data-site-record-cut]')?.remove();
      const text = slot.status && slot.at ? when(slot.at) : '';
      if (text) {
        const note = Object.assign(document.createElement('p'), { className: 'site-cut', textContent: '数据截至 ' + text });
        note.dataset.siteRecordCut = ''; host.after(note);
      }
    };
    const drawDaily = () => {
      const slot = state.daily;
      if (!slot.at && !slot.rows.length && slot.status) U.html(daily, '<p class="site-cut">' + window.ProjectAdditions.readingLine(slot.status, '近 7 天来访', esc) + '</p>', false);
      else dailyChart(daily, slot.rows, launch);
      reading(daily, slot);
    };
    const list = state.top_pages, drawRank = () => {
      const offset = list.page * first5;
      const noOpens = list.total === 0 && p === 0;
      window.LiveViz.rank(rank, { show: first5, unit: '次', empty: noOpens ? '这段时间没有打开记录' : '待补读数' }).set(list.rows.slice(offset, offset + first5).map(rankRow));
      const empty = !noOpens && rank.querySelector('.vz-rank__none');
      if (empty && list.status) U.html(empty, window.ProjectAdditions.readingLine(list.status, '被打开最多的页', esc), false);
      reading(rank, list);
      pager(nav, list, list.total, list.rows.length, list.next, async next => {
        if (next * first5 >= list.rows.length && list.next) {
          list.busy = true; drawRank();
          try { await receive('top_pages', list.next); } finally { list.busy = false; }
        }
        if (next >= 0 && next * first5 < list.rows.length) list.page = next;
        drawRank();
      });
    };
    async function receive(id, cursor, request = readVisit(id, cursor), report = { missed: true }) {
      const slot = state[id], draw = id === 'daily' ? drawDaily : drawRank;
      const incomplete = !slot.at || slot.report?.missed;
      if (!cursor) {
        clearTimeout(slot.timer);
        Object.assign(slot, { report, retry: null, due: 0, missing: false, awaitViewer: false });
      }
      const result = await request, packet = result?.data;
      if (b.siteVisits !== state) return;
      if ((result?.meta?.viewer?.kind || 'public') !== viewer || result?.again || result?.readFailed || result?.meta?.status >= 400 || !Array.isArray(packet?.items)) {
        slot.status = result ? window.ProjectAdditions.readingStatus(result) : U.waitMissing(null, '', true);
        // 主包补缺、接通通知和定时器只让最早的一路补读，迟到的通知作废。
        if (!cursor && packet && [200, 304].includes(result.meta?.status) && result.meta.viewer?.kind === viewer) slot.missing = true;
        const meta = result?.meta;
        const sameViewer = !meta?.viewer?.kind || meta.viewer.kind === viewer;
        // 后台已明确说明这份记录缺少可用统计，等下一批或手动重读，不循环询问同一份。
        if (!cursor && sameViewer && slot.missing && packet?.gap && !result.warming && !result.readFailed && !result.again) {
          draw(); return;
        }
        const unavailable = !meta?.withdrawn && !meta?.publicationRevoked &&
          !result?.publicPaused && ![400, 401, 403, 404, 410].includes(meta?.status);
        // 受众不符只等同版主包确认。失联时等网络恢复，不再往接通队列里加请求。
        const empty = unavailable && sameViewer && !result?.offline && !result?.hostOff && online();
        if (!cursor && unavailable && !sameViewer) slot.awaitViewer = true;
        else if (!cursor && unavailable && !empty) slot.missing = true;
        if (!cursor && sameViewer && (result?.again || slot.missing || empty)) {
          // 本卡独自安排两次短重读。仍缺读就等主包正常刷新或手动重读，不再循环倒数。
          if (slot.failures >= 2) {
            slot.status = '这次没读到，随页面更新再读，也可以点页顶读数重试。';
            slot.missing = true;
            draw();
            return;
          }
          const retry = slot.retry = () => {
            if (b.siteVisits !== state || slot.retry !== retry) return;
            if (!retryReady()) { slot.due = Date.now(); return; }
            slot.failures++;
            void receive(id, null, undefined, slot.report);
          };
          if (empty) {
            const delay = [2000, 4000][slot.failures];
            slot.due = Date.now() + delay;
            slot.status = window.ProjectAdditions.retryStatus(new Date(slot.due).toISOString());
            syncRetries();
          }
          result?.again?.then(retry);
        }
        draw();
        return;
      }
      if (!cursor) slot.failures = 0;
      if (!cursor && [200, 304].includes(result.meta?.status) && !result.warming && !U.isStale(packet)) {
        report.missed = false;
        report.changed = incomplete || slot.total !== packet.total ||
          JSON.stringify(slot.rows.slice(0, packet.items.length)) !== JSON.stringify(packet.items);
      }
      if (id === 'top_pages' && !cursor) slot.page = Math.min(slot.page, Math.max(0, Math.ceil(packet.items.length / first5) - 1));
      Object.assign(slot, { rows: cursor ? [...slot.rows, ...packet.items] : packet.items, total: packet.total, next: packet.next,
        at: packet.source_at || packet.at || result.meta?.at, status: U.isStale(packet) ? window.ProjectAdditions.readingStatus(result) : '' });
      draw();
    }
    state.retryMissing = (audience, parts) => {
      if (audience !== viewer) return;
      for (const id of visitSections) {
        const slot = state[id];
        // 给这次主读单独记结果，避免以后补到改写上一轮。
        if (slot.retry) slot.report = { missed: true };
        if (retryReady() && (slot.awaitViewer || slot.missing && !slot.retry)) {
          slot.failures = 0; void receive(id);
        } else if (slot.retry && (slot.missing || slot.due && slot.due <= Date.now())) slot.retry();
        if (slot.report?.missed) parts.push(slot.report);
      }
    };
    drawDaily(); drawRank();
    for (const id of visitSections) void receive(id, null, openingReadings?.[id]);
  }

  const sizes = [['HTML 文件（含跳转和功能页）', 'html_files'], ['成品包图片', 'images'], ['网页引用的图片', 'used_images'],
    ['图片总体积', 'image_bytes'], ['引用图片体积', 'used_image_bytes'], ['整个资源包', 'resource_bytes'], ['首页 HTML', 'index_bytes']];
  function sizeCard(m, source = {}) {
    const value = (id) => m[id]?.value, local = source.local_build?.at || m.pages?.at;
    // 成功发布的回执可能先到，规模表只用各项统计自己的时间。
    const measured = sizes.map(([, key]) => m[`published_${key}`]).filter(r => Number.isFinite(r?.value));
    const at = measured[0]?.at, mixed = new Set(measured.map(r => Date.parse(r.at))).size > 1;
    const stamp = when(at), current = source.published?.q === 'ok' && Date.parse(source.published.at) === Date.parse(at)
      && (!m.published?.at || Date.parse(m.published.at) === Date.parse(at));
    const published = mixed ? '各项时间见下方' : stamp ? (current ? '' : '上次统计 ') + stamp : missingReading();
    const row = (prefix, key) => {
      const metric = m[`${prefix}_${key}`], n = metric?.value;
      const text = Number.isFinite(n) && key.endsWith('_bytes') ? U.trafficBytes(n) : fmt(n, '个');
      return mixed && prefix === 'published' && Number.isFinite(n) ? `${text}（${esc(when(metric.at) || missingReading())}）` : text;
    };
    const bucket = source.bucket || {};
    return `<div class="site-size-figs">${[[value('pages'), '页'], [value('projects'), '个项目'], [value('skills'), '个技能']].map(([v,u]) => `<strong>${fmt(v,u)}</strong>`).join('')}</div>
      <p class="site-cut">按本地组装 ${esc(when(local) || missingReading())} 数的（项目含已冻结的）</p>
      <table class="site-scale"><thead><tr><th scope="col">内容</th><th scope="col">线上版 <small>${esc(published)}</small></th><th scope="col">本地组装 <small>${esc(when(local) || missingReading())}</small></th></tr></thead>
      <tbody>${sizes.map(([label,k]) => `<tr><th scope="row">${label}</th><td>${row('published',k)}</td><td>${row('build',k)}</td></tr>`).join('')}</tbody></table>
      <p class="site-cut">本地组装另有：旧地址跳转 ${fmt(value('build_redirects'), '个')} · 完整组装实测 ${fmt(value('build_seconds'), '秒')}</p>
      <p class="site-cut">线上图片桶 ${fmt(bucket.objects, '个对象')} · ${Number.isFinite(bucket.used_bytes) ? U.trafficBytes(bucket.used_bytes) : missingReading()}${bucket.at ? ` · ${esc(when(bucket.at))}` : ''}</p>
      <a class="more more--link" href="/live/project/?id=public-project-private-backup#companion-wly0829-cn">配套核对 <span class="more__chev">›</span> 私有配套库</a>`;
  }

  function board(data, viewer, graph, el, { openingReadings }) {
    if (!data) return [];
    el.dataset.siteProject = '';
    const m = data.siteMetrics, source = data.website_status || {}, out = [];
    const add = (id, title, glyph) => {
      const b = graph(id, title);
      b.group = id; b.head.hidden = !title; out.push(b);
      if (glyph) U.html(b.head, `<b>${withIcon(glyph, title)}</b>`, false);
      return b;
    };
    const place = (host, content) => { if (content.parentNode !== host) host.append(content); };
    const status = add('website-status', '');
    U.html(status.viz, statusCard(m, source, data.automatic_results, viewer), false);
    visitsCard(add('visits', '有没有人来看', 'people'), m, data, viewer, openingReadings);
    if (viewer === 'owner') place(add('website-visitors', '').viz, documents.el);
    U.html(add('scale', '网站有多大', 'layers').viz, sizeCard(m, source), false);
    place(add('website-gallery', '').viz, gallery.el);
    U.html(add('website-links', '去实况里看', 'layers').viz, `<nav class="site-links" aria-label="去实况里看">${[
      [release, '自动任务 · 网站发布回执', 'pulse'], [inspect, '自动任务 · 公网巡检', 'time'], [tasks, '计划任务 · 网站规则页', 'file'],
      [rules, 'AI 百工谱 · 网站规则正文是哪一版', 'file'], ['/wly0829-cn/project.html#project-19', '讲解 · 发布和回读怎么做', 'link']
    ].map(([href, label, glyph]) => link(href, label, '', glyph)).join('')}</nav>`, false);
    return out;
  }

  const order = ['website-status', 'visits', 'website-visitors', 'scale', 'website-gallery', 'website-links'];
  function orderSections(left, right) {
    left.push(...right.splice(0));
    const rank = b => (order.indexOf(b.group || b.key) + 1) || order.length + 1;
    left.splice(0, left.length, ...left.filter(b => b.key !== 'external').sort((a, b) => rank(a) - rank(b)));
  }
  window.ProjectPages = Object.assign(window.ProjectPages || {}, { [ID]: { adapt, board, startReadings, clear: clearVisits, orderSections, columns: keys => keys.map(() => 0),
    interfaceAnchor: () => gallery.anchor, documentsAnchor: () => documents.anchor } });
})();
