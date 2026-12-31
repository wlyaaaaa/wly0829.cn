// 组件清单和审计分开看；普通路径异常不推断为仿冒。
(() => {
  'use strict';
  const V = window.LiveViz, C = window.LiveChart, D = window.LiveDetail, U = window.LiveUI, S = window.LiveStat, sync = C.sync();
  const missing = (reason = '') => U.offline?.() ? U.offlineCardText() : data ? U.waitMissing(read.nextAt, reason, read.readFailed) : U.waitWord;
  const fmt = (v, unit) => C.value(v, unit) ?? missing();
  const audits = [['elevated', '提权启动'], ['crashes', '非零退出'], ['short_lived', '不到 5 秒即退出'], ['lolbins', '脚本和系统工具调用'], ['silent', '后台外联'], ['destinations', '外联目的地类别'], ['services', 'svchost 服务对应'], ['lineage', '命令解释器启动关系'], ['sensitive', '凭据窗口期后台活动']];
  const statusNames = new Map([['protection', '防护状态'], ['impersonation', '程序身份筛查']]);
  let data = null, read = {}, initial = true, auditScope;
  const viewer = () => window.Live?.viewerKind?.() || 'public';
  const stamp = at => at ? [U.date(at), U.time(at)].filter(Boolean).join(' ') : '';
  const windowText = (w, registry = false) => registry ? ['现存进程登记（含历史）', w?.to && `截至 ${stamp(w.to)}`].filter(Boolean).join(' · ')
    : w?.from && w.to ? `${stamp(w.from)} 至 ${stamp(w.to)}` : w?.to ? `截至 ${stamp(w.to)}` : '';
  function countBasis(basis, detail = false) {
    if (!basis) return '';
    const count = detail ? basis.count : basis;
    const kinds = { elevated_start_events: '按匹配启动行数算', nonzero_exit_events_joined_registry: detail ? '按已列程序的非零退出事件计数' : '按匹配的非零退出事件计数', nonzero_exit_events: '按统计面板记录的非零退出事件计数',
      svchost_registry_rows_with_service_name: '按已列服务的登记条数算', nonpositive_signature_or_core_name_outside_windows: '按已列组件的登记条数算',
      activity_samples_with_flagged_remote_ports: '按活动测量次数算', unsigned_activity_during_sensitive_focus_above_resource_threshold: '按活动测量次数算' };
    // 后台给的说法是半句（“明细已列出的匹配行数”），说成整句：每行右边那个数是什么（L1）
    const label = U.sp(count?.label).replace(/^明细已列出的匹配(.+)$/, '每行右边的数是这个程序匹配到的$1');
    return label || kinds[basis.kind] || ({ distinct_process_keys: '按去重后的进程身份算', registry_rows: '按现存登记条数算（含历史）', events: basis.source === 'stat_panel' ? '按统计面板记录的事件计数' : '按事件条数算', matching_rows_per_program_in_returned_groups: '按已列程序的匹配行数算' })[count?.aggregation] || '';
  }
  const countUnit = (basis, unit) => ({ distinct_process_keys: '个进程身份', registry_rows: '条' })[basis?.aggregation] || unit;
  const figure = (key, label, unit = '次') => S.figure({ key, label, value: data?.summary?.[key], unit: countUnit(data?.summary?.count_basis?.[key], unit) }, data?.summary, key);
  function headline(d, legacy, basisNode) {
    const s = { ...legacy, ...d?.summary }, fields = [['crashes', '非零退出', '次'], ['elevated', '提权', '次'], ['impersonation', '系统进程名路径异常登记', '条'], ['unsigned', '未签名进程', '个']];
    const known = fields.filter(([key]) => s[key] != null).slice(0, 2).map(([key, label, unit]) => {
      const basis = s.count_basis?.[key], w = basis?.window ?? s.windows?.[key];
      return { label, text: `${label} ${S.text(s, key)} ${countUnit(basis, unit)}`, basis, w, period: windowText(w, w?.from === null && ['impersonation', 'unsigned'].includes(key)) };
    });
    const common = known[0]?.w, shared = common?.from && common.to && known.every(({ w }) => w?.from === common.from && w.to === common.to);
    if (basisNode) {
      const lines = known.map(({ label, basis, period }) => {
        const line = [countBasis(basis), !shared && period].filter(Boolean).join(' · ');
        return line && `${label}：${line}`;
      });
      if (known.length) lines.push('这些活动计数不代表入侵');
      basisNode.textContent = lines.filter(Boolean).join('；'); basisNode.hidden = !basisNode.textContent;
    }
    const period = shared ? U.sp(common.label) || windowText(common) : '';
    return known.length ? [period, ...known.map(({ text }) => text)].filter(Boolean).join('，') : d?.text || missing();
  }
  // 程序身份筛查（SCREENING1204，本人 12-04 18:41 选 A「只核像冒充的」）：读字段只在这一处。
  // 新回包给 data.security_screening（programs、strong、at、q、last_review），只有疑似冒充系统文件（strong > 0）才在 attention_summary.review 里；
  // 旧回包没有它时，从 review 里那一项取同样的数，strong 不大于 0 的当普通线索，不算“要核实”。
  function screeningOf(d, g) {
    const all = g?.review || [], isScreening = x => /impersonation/.test(x?.key || '');
    const row = all.find(isScreening), s = d?.security_screening && typeof d.security_screening === 'object' ? d.security_screening : null;
    const src = s || row;
    if (!src) return { info: null, review: all, row: null };
    const strong = Number.isInteger(src.strong) ? src.strong : null;
    const flagged = s ? !!row : strong > 0;
    const last = s?.last_review && (s.last_review.conclusion || s.last_review.text) ? s.last_review : null;
    return { info: { programs: Number.isInteger(src.programs) ? src.programs : null, strong, at: src.at, q: src.q, last },
      review: flagged ? all : all.filter(x => !isScreening(x)), row: flagged ? row : null };
  }
  function conclusion(g, d) {
    const screen = screeningOf(d, g);
    const confirmed = g.confirmed?.length ?? 0, review = screen.review, unread = g.unread || [];
    const strong = screen.info?.strong || 0;
    const setting = !unread.some(row => row.key === 'protection') && protectionSignal(d).text;
    const stale = screen.info?.q && screen.info.q !== 'ok';
    const clear = !unread.length && !review.length && !strong && !stale && !setting && !U.offline?.();
    return [confirmed ? `已确认异常 ${confirmed} 组` : clear && '没有要核实的程序', setting,
      stale && !unread.some(row => /impersonation/.test(row.key)) && '程序身份筛查待更新',
      !screen.row && strong > 0 && !stale && `${strong} 组疑似冒充系统文件`,
      review.length && (screen.row && review.length === 1 && strong && !stale
        ? `${strong} 组疑似冒充系统文件要核实` : `${review.length} 项要核实`),
      unread.length && `${unread.length} 组待补读数`].filter(Boolean).join('，');
  }
  const deviceNames = { primary: '台式机', secondary: '笔记本' };
  const profiles = { Private: '专用', Public: '公用', Domain: '域' };
  const switchText = v => v === true ? '开' : v === false ? '关' : '未记录开关状态';
  const deviceState = item => ({ stale: '读数已过期', offline: '离线', unknown: '本次没读到' })[item.q] ||
    (!['ok', 'partial'].includes(item.q) || !U.archiveStamp(item.at) ? '缺读数' : '');
  const devicesOf = p => Array.isArray(p?.devices) && Object.keys(deviceNames).map(id => p.devices.find(v => v.id === id) || { id });
  const legacyNetworks = f => Object.keys(profiles).filter(k => typeof f?.[k.toLowerCase() + '_enabled'] === 'boolean')
    .map(category => ({ category, enabled: f[category.toLowerCase() + '_enabled'] }));
  function protectionSignal(d) {
    const p = d?.protection, block = d?.blocks?.protection || p;
    if (p?.visibility === 'owner' && viewer() !== 'owner') return { level: 'gray' };
    const old = U.offline?.() || read?.readFailed || U.isStale(d) || U.isStale(block) || d?.read_error ||
      block?.read_error || block?.error || ['unavailable', 'computing'].includes(block?.state);
    if (old) return { level: 'gray', text: U.offline?.() ? '防护显示上次记录' : '防护读数待更新' };
    const devices = devicesOf(p);
    if (devices) {
      const alerts = [], gaps = [];
      for (const item of devices) {
        const name = deviceNames[item.id], state = deviceState(item);
        if (state) {
          gaps.push(item.q === 'unknown' ? '本次没读到' + name + '的防护状态' : name + (item.q === 'offline' ? '' : '防护') + state);
          continue;
        }
        if (item.realtime === false) alerts.push(name + '实时防护关着');
        const off = item.networks?.find(n => n.enabled === false && !n.expected_off);
        if (off) alerts.push(name + (profiles[off.category] || '') + '防火墙关着');
        if (item.cloud_ok === false) alerts.push(name + (item.cloud_source === 'maps' ? '上次云端发送失败' : '上次云端更新失败'));
        if (item.interrupted_count > 0) alerts.push(name + '快扫中断 ' + item.interrupted_count + ' 次');
        if (item.q === 'partial' || item.realtime == null || !item.networks || item.networks.some(n => n.enabled == null)) {
          const missing = item.missing?.map(k => k === '排除总数' ? '排除项总数' : k);
          gaps.push(name + (missing?.length && missing.length <= 2 ? '缺少' + missing.join('、') : '有防护读数待补'));
        }
      }
      if (alerts.length) return { level: 'yellow', text: alerts.join('，') };
      if (gaps.length) return { level: 'gray', text: gaps.join('，') };
    } else if (p?.firewall?.enabled === false || p?.firewall?.public_enabled === false || p?.antivirus?.realtime === false) {
      return { level: 'yellow', text: p.antivirus?.realtime === false ? '实时防护关着' : '有防火墙配置未启用' };
    } else if (typeof p?.firewall?.private_enabled !== 'boolean' || typeof p?.firewall?.public_enabled !== 'boolean' || p?.antivirus?.realtime == null) {
      return { level: 'gray', text: '防护读数不全' };
    }
    return {};
  }
  function protectionLevel(level, signal) {
    return ['red', 'blue', 'yellow', 'amber'].includes(level) ? level : signal.level || level;
  }
  function serviceRows(rows) {
    const merged = new Map();
    for (const r of rows) {
      const name = [r.name, U.sp(r.category).replace(/\s*·\s*已签名$/, '')].filter(Boolean).map(U.sp).join(' · '), old = merged.get(name);
      if (!old) { merged.set(name, { ...r, name }); continue; }
      const partial = old.count == null || r.count == null || S.partial(old, 'count') || S.partial(r, 'count');
      merged.set(name, { ...old, count: old.count == null && r.count == null ? null : (old.count ?? 0) + (r.count ?? 0), ...(partial ? { q: 'partial', partial: ['count'], gap: old.gap || r.gap || (U.offline?.() ? '部分服务计数未存全' : '有服务次数：' + missing()) } : {}) });
    }
    return [...merged.values()];
  }
  // 后台把一个程序的各条线索拼成一长串（“无签名；ℹ 可疑运行特征；父程序 未知；签名校验异常；…”）。
  // 拆开去重：原因合成一句，启动它的程序另列。
  function categoryNote(category) {
    const parts = category.split('；').map(t => t.replace(/^ℹ\s*/, '').trim()).filter(Boolean);
    const parents = [...new Set(parts.filter(t => t.startsWith('父程序')).map(t => t.replace(/^父程序\s*/, '')))];
    const traits = [...new Set(parts.filter(t => !t.startsWith('父程序')))];
    const shown = parents.slice(0, 6);
    return [traits.join('、'), shown.length && `启动它的程序：${shown.join('、')}${parents.length > shown.length ? ` 等 ${parents.length} 个` : ''}`].filter(Boolean).join(' · ');
  }
  // 明细先露一部分（签名线索 10 个，别的每个小类 5 个），底下“再看 20 个”每点一次多摆 20 个，一直能看到底，到底按钮就没了（L1；本人 11-26 02:12）。按钮数的是一行行的程序，用“个”，不和次数、登记条数混。
  // 签名线索、短命进程、后台外联三类后台可能只给了前一部分（truncated）：后台有分批读口（computer/security?audit=…，L1）时，先把这一类按批取好，
  // 点“再看”照整份往下摆，下一批在点之前先取好；后台没有这个读口（现役）时摆完手里的为止，照旧写“仅显示已返回的程序”。
  const AUDIT_STEP = 20, PAGED_AUDITS = ['impersonation', 'short_lived', 'silent'];
  const auditShown = new Map(), auditLists = new Map(), auditPages = {};
  let auditRefresh = [];
  const auditCategory = source => { const raw = U.sp(source.category).replace(/\s*[（(]\s*[)）]/g, ''); return raw.includes('；') ? categoryNote(raw) : raw; };
  // 一行：时间、程序名（签名线索和分批读来的多类混排时，原因写在下一行小字），次数（排行前 3 上面的小标签里有，行里也照写，不空着）
  // 线索说明按“、”“，”“：”“ · ”分成几段，折行时整段换到下一行，不从“未知”“7 个”“git-remote-https.exe”这种词中间折开（L1）
  const clueSegs = (t, breaks = /(、|，|：| · )/g) => U.esc(t).replace(breaks, '$1\u0001').split('\u0001').filter(Boolean).map(s => `<span class="security-seg">${s}</span>`).join('');
  function auditLine({ unit, period }, source, why) {
    const when = source.window && windowText(source.window, unit === '条');
    return `<li><span class="vz-audit__t">${U.esc(stamp(source.time))}</span><span>${U.esc(U.sp(source.name))}${when && when !== period ? `<small class="stat-gap">${U.esc(when)}</small>` : ''}${why ? `<small class="stat-gap security-clue-why">${clueSegs(why)}</small>` : ''}</span><span class="vz-audit__c">${source.count == null ? '' : `${U.esc(S.text(source, 'count'))} ${unit}`}</span></li>`;
  }
  function auditListHtml(id) {
    const list = auditLists.get(id);
    if (!list) return '';
    const page = list.paged && auditPages[list.paged], shown = auditShown.get(id) ?? list.first;
    const preview = page && !page.rows;
    const total = preview ? null : page?.total ?? list.rows.length, left = total - shown;
    const waiting = page?.rows && page.rows.length < Math.min(total, shown) && !page.failed;
    const button = page?.failed === 'page' ? '再取下一批 <span class="more__chev">›</span>' : waiting ? U.busyHtml()
      : preview ? (shown < list.rows.length ? '再看一批已读到的记录 <span class="more__chev">›</span>' : '') : left > AUDIT_STEP ? `再看 ${AUDIT_STEP} 个（还有 ${left} 个） <span class="more__chev">›</span>` : left > 0 ? `再看剩下 ${left} 个 <span class="more__chev">›</span>` : '';
    // 列表保留未展示的原记录，只有已经露出的行才格式化日期、原因和次数。
    const lines = list.rows.slice(0, shown).map(r => auditLine(list, r, list.mixed ? auditCategory(r) : '')).join('');
    const retry = page?.failed === 'first' || preview && page.busy
      ? `<button class="more" type="button" data-audit-more="${U.esc(id)}" data-retry${page.busy ? ' disabled aria-busy="true"' : ''}>${page.busy ? U.busyHtml() : '只读到一部分，重新读取 <span class="more__chev">›</span>'}</button>` : '';
    return `<ul class="vz-audit__rows">${lines}</ul>${button ? `<button class="more" type="button" data-audit-more="${U.esc(id)}"${waiting ? ' disabled aria-busy="true"' : ''}>${button}</button>` : ''}${retry}`;
  }
  function auditGroup(id, { unit, period }, list) {
    auditLists.set(id, { ...list, unit, period });
    const { note } = list;
    return `<li class="security-audit-group" data-audit-id="${U.esc(id)}">${note ? `<p class="vz-note">${U.esc(note)}</p>` : ''}<div data-audit-list>${auditListHtml(id)}</div></li>`;
  }
  // 分批读口：第一批连同下一批一起取（够点一次），以后每点一次先把再下一批取好；换了一批读数（source_at 变了）就从头取
  async function auditFill(key) {
    const page = auditPages[key], id = `${key}|*`;
    while (page && !page.busy && !page.failed && (page.rows == null || page.rows.length < (auditShown.get(id) ?? page.first) + AUDIT_STEP && page.next)) {
      const gen = page.gen, first = page.rows == null;
      page.busy = true;
      const s = await window.Live.get('computer/security', first ? { audit: key, limit: String(Math.min(200, (auditShown.get(id) ?? page.first) + AUDIT_STEP)) }
        : { audit: key, limit: String(AUDIT_STEP), cursor: page.next }).catch(() => null);
      page.busy = false;
      if (page !== auditPages[key]) return;
      if (gen !== page.gen) continue;
      const d = s?.data;
      if (!Array.isArray(d?.rows) || s.readFailed || s.meta?.readFailed || s.meta?.status >= 400 || s.meta?.viewer?.kind !== viewer() ||
          d.source_at && Date.parse(d.source_at) !== Date.parse(page.at)) { page.failed = first ? 'first' : 'page'; break; }
      page.rows = first ? d.rows : [...page.rows, ...d.rows];
      page.next = d.rows.length && d.next !== page.next ? d.next : null;
      page.total = Number.isFinite(d.total) ? d.total : page.rows.length;
      if (!page.next || page.rows.length >= (auditShown.get(id) ?? page.first)) page.prev = null;
      if (first) { auditRefresh.forEach(f => f()); return auditFill(key); }
    }
    const host = document.querySelector(`[data-audit-id="${CSS.escape(id)}"] [data-audit-list]`);
    if (host && auditLists.has(id)) { updatePagedRows(key); host.innerHTML = auditListHtml(id); }
  }
  // 分批读来的整份换掉手里的那份（同一批读数里排在前面的也照整份重排）；只有一种原因时原因照旧写在上面，多种混排时写在每行下面
  function updatePagedRows(key) {
    const page = auditPages[key], list = auditLists.get(`${key}|*`);
    if (page && list && (page.prev || page.rows)) Object.assign(list, auditRowsFor(key, page.prev || page.rows));
  }
  function auditRowsFor(key, rows) {
    if (key === 'impersonation') return { rows, note: '', mixed: true };
    const category = rows.length ? auditCategory(rows[0]) : '';
    const mixed = rows.some((r, i) => i > 0 && auditCategory(r) !== category);
    return { rows, note: mixed ? '' : category, mixed };
  }
  function auditRows(c) {
    const registry = c.key === 'impersonation', id = `${c.key}|*`, first = registry ? 10 : 5;
    if (c.paged) {
      const page = auditPages[c.key]; return auditGroup(id, c, { first, paged: c.key, ...auditRowsFor(c.key, page?.prev ?? page?.rows ?? c.source) });
    }
    if (registry) return auditGroup(id, c, { first, ...auditRowsFor(c.key, c.source) });
    const groups = new Map();
    for (const r of c.source) {
      const category = auditCategory(r);
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(r);
    }
    return [...groups].map(([note, rows]) => auditGroup(`${c.key}|${note}`, c, { rows, first, note })).join('');
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-audit-more]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.auditMore, list = auditLists.get(id);
    if (!list) return;
    const page = list.paged && auditPages[list.paged];
    if (page?.failed === 'page' || page?.failed === 'first' && 'retry' in btn.dataset) page.failed = null; else auditShown.set(id, (auditShown.get(id) ?? list.first) + AUDIT_STEP);
    const host = btn.closest('[data-audit-list]');
    if (page) auditFill(list.paged);
    host.innerHTML = auditListHtml(id);
  });
  function auditPeriod(key, rows, registry) {
    const total = data?.audit_totals?.[key], block = data?.blocks?.[`audits.${key}`];
    const stale = block?.state === 'stale' || block?.q === 'stale' || block?.stale === true;
    const stats = stale ? block : total ?? block, basis = stats?.count_basis ?? block?.count_basis;
    const rowWindow = rows.find(r => r.window)?.window;
    const supplied = stale ? rowWindow ?? block.window ?? basis?.window
      : total?.window ?? total?.count_basis?.window ?? block?.window ?? block?.count_basis?.window ?? rowWindow;
    const period = stale || registry ? { ...supplied, to: supplied?.to ?? block?.source_at ?? block?.at } : supplied ?? data?.window;
    return { stats, basis, when: windowText(period, registry) };
  }
  function commonAuditPeriod() {
    const counts = new Map();
    for (const [key] of audits) {
      const rows = data?.audits?.[key];
      if (key === 'services' || !Array.isArray(rows)) continue;
      const { stats, when } = auditPeriod(key, rows, false);
      if ((rows.length ? rows.some(r => r.count != null) : stats?.totals_q !== 'unknown') && when.includes(' 至 ')) {
        counts.set(when, (counts.get(when) || 0) + 1);
      }
    }
    return [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  function auditChapter(list) {
    return (el) => {
      el.innerHTML = '<p class="vz-note" data-common-period hidden></p><div data-audit></div><p class="vz-note" data-missing></p>';
      const view = V.audit(el.querySelector('[data-audit]'), { rows: auditRows });
      const heading = el.firstElementChild;
      const set = () => {
        const unreadSections = [], ready = [], common = list === audits ? commonAuditPeriod() : '', fetch = [];
        for (const [key, title] of list) {
          const name = key === 'impersonation' && data?.summary?.impersonation === 0 ? '其他组件或路径异常（不计入高危仿冒）' : title;
          let rows = data?.audits?.[key];
          if (!Array.isArray(rows) || rows.length && rows.every((r) => r.count == null)) { unreadSections.push(name); continue; }
          if (key === 'services') rows = serviceRows(rows);
          const status = data?.groups?.find((g) => g.key === `audits.${key}`);
          const registry = key === 'services' || key === 'impersonation', unit = registry ? '条' : '次';
          const { stats, basis, when } = auditPeriod(key, rows, registry);
          if (!rows.length && stats?.totals_q === 'unknown') { unreadSections.push(name); continue; }
          const serviceTotal = key === 'services' && Number.isFinite(stats?.total);
          const count = serviceTotal ? stats.total : stats?.returned_count ?? rows.reduce((n, r) => n + (r.count ?? 0), 0);
          const scope = serviceTotal ? '共' : key === 'crashes' ? '已列程序合计' : registry ? '已列' : '';
          // 签名线索的条数写明是在哪段统计范围里数的（照后台给的范围）。
          // 后台只给了前一部分、又有分批读口的三类：先取好整份，取到了就不再写“仅显示已返回的…”
          const bundled = data.audit_pages?.[key];
          const paged = !!bundled || PAGED_AUDITS.includes(key) && !!stats?.truncated;
          if (bundled) {
            // 同组已带齐公开行，沿用原来的展开位置和每次 20 条，不再跨批请求。
            auditPages[key] = { rows: bundled.rows, total: bundled.total, next: null };
          } else if (paged) {
            const page = auditPages[key] ||= { at: undefined, rows: null, next: null, total: null, busy: false, failed: null, gen: 0, first: key === 'impersonation' ? 10 : 5 };
            const snap = data?.blocks?.[`audits.${key}`]?.at ?? stats?.at ?? data?.at ?? null;
            if (page.at !== snap) {
              if (viewer() === 'owner') page.prev ||= page.rows;
              page.gen += 1; page.at = snap; page.rows = null; page.next = null; page.total = null; page.failed = null;
              if (!U.offline?.()) fetch.push(key);
            }
          }
          const detail = [countBasis(basis, true), key === 'impersonation' && when && `统计范围：${when}`, key === 'crashes' && stats?.events != null && `整个时段 ${stats.events} 次事件`,
            // 后台只给了前一部分（又没有分批读口、或读口还没取到）：照实写列了前几个、一共几个（看图的人说“仅显示已返回的”是技术话）
            serviceTotal && stats.returned_count < count && `已列 ${stats.returned_count} 条登记`,
            !serviceTotal && stats?.truncated && !(paged && auditPages[key]?.rows) && (rows.length ? `只列出了前 ${rows.length} ${registry ? '条登记' : '个程序'}${Number.isFinite(stats.total) && stats.total > rows.length ? `，共 ${stats.total} ${registry ? '条' : '个'}` : ''}` : `仅显示已返回的${registry ? '登记' : '程序'}`)].filter(Boolean).join('；');
          const top = [...rows].sort((a, b) => b.count - a.count);
          const gap = [...new Set(rows.filter(r => r.count == null || S.has(r)).map(r => r.count == null && !U.offline?.() ? `有程序计数：${missing(r.gap)}` : r.gap).filter(Boolean))].join('；');
          const badges = top.slice(0, 3);
          ready.push({ ...status, key, paged, name, when: when === common ? '' : when, period: when, unit, scope, detail, count, gap, lower: !serviceTotal && (stats?.at_least === true || rows.some(r => r.count == null || S.partial(r, 'count'))), source: rows,
            top: badges.filter(r => r.count != null || !U.offline?.()).map(r => ({ ...r, text: S.text(r, 'count') })) });
        }
        heading.hidden = !common;
        heading.textContent = common ? `统计时段 ${common}` : '';
        view.set(ready.length ? ready : null);
        U.html(el.lastElementChild, ready.length && unreadSections.length && !U.offline?.() ? U.esc(`${unreadSections.join('、')}：${missing()}`) : '');
        fetch.forEach(auditFill);
      };
      auditRefresh.push(set);
      return { set };
    };
  }
  function firewallText(networks, compact) {
    if (!networks) return '未记录防火墙状态';
    if (!networks.length) return '无活动网络';
    const groups = new Map();
    for (const n of networks) {
      const label = (profiles[n.category] || '其他') + (compact ? '' : '防火墙') + switchText(n.enabled);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(n);
    }
    return [...groups].map(([label, rows]) => {
      if (compact) return label;
      const names = [...new Set(rows.map(n => ({ home: '家庭网', tailscale: 'Tailscale' })[n.kind]).filter(Boolean))].join('、');
      const scope = names && rows.some(n => n.kind === 'other') ? '含 ' + names : names;
      const expected = rows.every(n => n.enabled === false && n.expected_off);
      const note = [scope, expected && '按设置'].filter(Boolean).join('，');
      return label + (note ? `（${note}）` : '');
    }).join(compact ? ' ' : '，');
  }
  const small = text => text ? `<small>${U.nowrap(text)}</small>` : '';
  function noRecord(text, block) {
    if (U.isStale(block) || U.isStale(data?.blocks?.protection)) return '防护记录已过期';
    if (read?.readFailed || read?.again || block?.read_error || data?.blocks?.protection?.state === 'unavailable')
      return missing(U.fieldText(block?.gap) || '这次没能读取防护记录');
    return block?.q === 'unknown' || block?.q === 'partial' && block.gap ? U.fieldText(block.gap) || '防护记录不完整' : text;
  }
  function deviceRow(item, compact) {
    const name = deviceNames[item.id], state = deviceState(item), at = U.archiveStamp(item.at);
    if (state) return [name, U.esc(state) + small(at && '上次 ' + at)];
    const historical = U.offline?.() || U.isStale(data) || U.isStale(data?.blocks?.protection) || read?.readFailed;
    const realtime = (historical ? '上次' : '') + (compact ? '实时' : '实时防护') + switchText(item.realtime);
    const firewall = firewallText(item.networks, compact);
    if (compact) return [name, U.esc(realtime) + small(firewall)];
    const x = item.exclusions || {}, quick = U.archiveStamp(item.quick_scan_at), stopped = U.archiveStamp(item.interrupted_at);
    const scan = [quick && `上次快扫 ${quick} 完成`,
      item.interrupted_count > 0 && `${quick ? '随后' : ''}中断 ${item.interrupted_count} 次${stopped ? '，最近 ' + stopped : ''}`].filter(Boolean).join('，');
    const cloud = U.archiveStamp(item.cloud_at), signatures = U.archiveStamp(item.signatures_at);
    const cloudText = item.cloud_source === 'maps' ? (item.cloud_ok ? '云端响应' : '云端发送') : '云端更新';
    const history = [signatures && '病毒库更新 ' + signatures,
      cloud && `上次${cloudText}${item.cloud_ok === true ? '成功' : item.cloud_ok === false ? '失败' : '未记录结果'} ${cloud}`].filter(Boolean).join(' · ');
    const changed = U.archiveStamp(x.changed_at);
    const exclusions = [x.count != null ? `排除项共 ${x.count} 条` : noRecord('防护检查未返回排除项总数', item),
      x.added != null && x.removed != null && `近 24 小时新增 ${x.added} 次、移除 ${x.removed} 次`,
      changed && '最近变动 ' + changed].filter(Boolean).join(' · ');
    const lack = item.missing?.filter(key => key !== '排除总数' && key !== '快扫完成时间').join('、');
    return [name, U.nowrap(`${realtime} · 截至 ${at}`) + small(firewall) + small(scan || scanGap(item)) + small(history) + small(exclusions) + small(lack && '缺少' + lack)];
  }
  function scanGap(item) {
    return noRecord(item.missing?.includes('快扫完成时间') ? '检查未返回快扫完成时间' : '尚无快扫记录', item);
  }
  function scanSummary(item) {
    const scan = U.archiveStamp(item.quick_scan_at);
    return small(`${deviceNames[item.id]} ${deviceState(item) || scan || scanGap(item)}`) +
      (!deviceState(item) && item.interrupted_count > 0 ? small(`随后中断 ${item.interrupted_count} 次`) : '');
  }
  function protection(el, compact = false) {
    const state = (v) => v == null ? missing() : v ? '开着' : '没开';
    const when = (v, empty = '未记录时间') => v ? `${U.date(v) === U.date(new Date().toISOString()) ? '' : U.date(v) + ' '}${U.time(v)}` : noRecord(empty, data?.protection);
    // 共用取数回调先给数据、再更新本人/访客身份；等身份更新后画明细。
    return { set() { queueMicrotask(() => {
      const p = data?.protection;
      if (!p) { U.html(el, `<p class="${U.offline?.() ? 'vz-note' : 'vz-wait'}">${missing()}</p>`); return; }
      const owner = document.documentElement.dataset.liveViewer === 'owner';
      if (p.visibility === 'owner' && !owner) { U.html(el, U.visibilityNote(p, 'public', '防护状态')); return; }
      const cell = (v, format, quality, key) => {
        const obj = v && typeof v === 'object' ? v : null, marker = obj ? U.visibilityNote(obj, owner ? 'owner' : 'public') : '';
        if (obj?.visibility === 'owner' && !owner) return marker;
        const value = obj ? obj.value : v;
        if (value == null && U.offline?.()) return '';
        const text = obj?.visibility === 'rewritten' ? value ?? missing() : format(value);
        return (value == null ? `<span class="security-missing">${U.esc(text)}</span>` : U.esc(text)) + (marker ? ` · ${marker}` : '') + (value != null && S.partial(quality, key) && quality.gap ? `<small class="stat-gap">${U.esc(quality.gap)}</small>` : '');
      };
      const devices = devicesOf(p), updates = p.updates;
      const rows = [];
      if (devices) {
        rows.push(...devices.map(item => deviceRow(item, compact)));
        if (compact) rows.push(['上次完成快扫', devices.map(scanSummary).join('')]);
      } else {
        // 旧版汇总开关不代表每个网络配置都开着，也没有笔记本的读数。
        const networks = legacyNetworks(p.firewall).filter(n => !compact || n.category !== 'Domain');
        const signatures = cell(p.antivirus?.signatures_at, when);
        rows.push(['台式机实时防护', cell(p.antivirus?.realtime, state)], ['病毒库更新', compact ? `<small>${signatures}</small>` : signatures],
          ['防火墙', networks.length ? U.esc(firewallText(networks, compact)) : p.firewall?.enabled === false ? '未开启' : '只有汇总，未分网络']);
        if (!compact) rows.push(['上次扫描', cell(p.antivirus?.last_scan_at, v => when(v, '尚无扫描记录'))]);
      }
      const pending = cell(updates?.pending, v => S.text({ ...updates, pending: v }, 'pending', x => fmt(x, '个')), updates, 'pending');
      const security = updates?.security_pending;
      const overdue = updates?.security_overdue === true && updates.q === 'ok';
      if (!compact) rows.push(['台式机上次安装更新', cell(updates?.installed_at, v => v ? when(v) : noRecord(
          updates?.installed_at === null ? '更新历史未返回安装日期' : '未提供更新历史', updates))]);
      rows.push([(compact ? '' : '台式机') + (updates?.pending > 0 ? '有更新还没装' : '还没装的更新'), pending +
        (Number.isInteger(security) ? small(`安全更新 ${security} 个`) : '') + (overdue ? small('有安全更新已等满一个月') : '')],
        [compact ? '系统盘加密' : '台式机系统盘加密', cell(p.system_disk?.encrypted, v => v == null ? missing() : v ? '已加密' : '没加密')]);
      const marker = U.visibilityNote(p, owner ? 'owner' : 'public');
      const shown = rows.filter(([, v]) => v || !U.offline?.()), older = !data?.blocks?.protection && U.olderNote?.(p.at, p);
      const items = shown.map(([key, value], i) => `<div${devices && i < 2 ? ' class="security-device"' : ''}><dt>${U.esc(key)}</dt><dd>${value}</dd></div>`).join('');
      U.html(el, `${marker ? `<p class="vz-note">${marker}</p>` : ''}${items ? `<dl class="security-protection${compact ? ' security-protection--summary' : ''}">${items}</dl>` : `<p class="vz-note">${missing()}</p>`}${older ? `<p class="vz-note">${U.esc(older)}</p>` : ''}`);
    }); } };
  }
  const blockCutoff = block => block?.window?.to ?? block?.to ?? block?.at;
  function group(key, name, line, figures, present, rest) {
    const keys = key === 'impersonation' ? [key, 'audits.impersonation'] : key === 'audit' ? [key, 'audits'] : [key];
    const given = keys.map(key => data?.groups?.find(g => (g.key ?? g.id) === key)).find(Boolean);
    const raw = data?.[key], block = data?.blocks?.[key] || raw;
    const sampledAt = key === 'lifecycle' ? (Object.hasOwn(block ?? {}, 'source_at') ? block.source_at : blockCutoff(block))
      : block?.window?.to ?? block?.source_at ?? block?.at;
    const reading = ['protection', 'lifecycle'].includes(key) && Date.parse(sampledAt) === Date.parse(given?.at) && V.blockState(block, U.offline?.(), raw)?.text;
    const status = lastRead({ ...given, key }, data), sectionReason = reading && status.reason;
    const shown = key === 'protection' && reading ? U.status(status).note.replace(/<[^>]+>/g, '').split(' · ') : [];
    const cutoff = reading && reading.replace(key === 'protection' ? /^(?:上次记录|截至) / : /^上次记录 /, '数据截至 ');
    const readAt = blockCutoff(data?.blocks?.[key] || given) ?? given?.at;
    const sameRead = key !== 'lifecycle' || Date.parse(sampledAt) === Date.parse(readAt);
    const repeated = U.isCutoffNote(cutoff) && (shown.some(text => U.sameCutoffNote(text, cutoff)) ||
      sameRead && sectionReason?.startsWith(`数据截至 ${stamp(sampledAt)}`) && [U.time(sampledAt), stamp(sampledAt)].some(time => U.sameCutoffNote(cutoff, `数据截至 ${time}`)));
    const pictures = { protection: '/live/img/card-security-protect.webp', impersonation: '/live/img/grp-cpu.webp', lifecycle: '/live/img/grp-network.webp', audit: '/live/img/card-security-audit.webp' };   // 图址写全，构建才认得出、换成云端地址
    return { ...status, key, name, pic: pictures[key], line: present ? line : '', figures: figures.some((f) => f.value != null || f.line) ? figures : [], palette: ['teal', 'violet'], sourceNotes: !repeated, summarizeCutoffs: key === 'audit' || key === 'lifecycle', grafana: V.grafanaGroup(data?.grafana), ...rest };
  }
  // 卡里还画着上一轮的读数时，卡头不写“没有记录”：写上次读到是几点、多久读一次，和图上的“最近实测”说同一个时刻（M451）
  function auditRead(d, key) {
    const rows = d?.audits?.[key], total = d?.audit_totals?.[key];
    return Number.isFinite(d?.summary?.[key]) || Array.isArray(rows) && rows.some(row => row?.count != null) ||
      Number.isFinite(total?.returned_count) && total.totals_q !== 'unknown';
  }
  const auditHasData = d => audits.some(([key]) => auditRead(d, key));
  const drawn = { protection: d => d?.protection?.devices?.some(item => item.at) || d?.protection?.firewall?.enabled != null || d?.protection?.antivirus?.realtime != null,
    lifecycle: d => d?.lifecycle?.series?.length > 0, audit: auditHasData, audits: auditHasData, 'audits.impersonation': d => d?.audits?.impersonation != null };
  function lastRead(g, d) {
    if (g.key === 'protection' && d) {
      const signal = protectionSignal(d), level = protectionLevel(g.level, signal);
      if (level !== g.level) g = { ...g, level, reason: signal.text };
    }
    const missing = /^(?:没有记录|还没读到|暂时读不到)[。.]?$/;
    const reason = U.sp(g.reason || g.why);
    if (!(reason ? missing.test(reason) : g.level === 'gray')) return g;
    const audit = g.key === 'audit' || g.key === 'audits';
    const part = g.key?.startsWith('audits.') && audits.find(([key]) => g.key === `audits.${key}`);
    if (!(part ? auditRead(d, part[0]) : drawn[g.key]?.(d))) {
      return part && reason && auditHasData(d) ? { ...g, reason: `${part[1]}${reason}` } : g;
    }
    if (audit || part) {
      const reading = '已有读数，各类时段见下方统计';
      return { ...g, reason: reading, ...(missing.test(U.sp(g.why)) ? { why: reading } : {}) };
    }
    const block = d?.blocks?.[g.key] || g;
    const at = block.source_at ?? blockCutoff(block), every = block.refresh_seconds ?? g.refresh_seconds;
    const cadence = every >= 3600 && every % 3600 === 0 ? `每${every === 3600 ? '' : ` ${every / 3600} 个`}小时读一次` : every > 0 ? `每 ${fmt(every, '秒')}读一次` : '';
    const reading = Number.isFinite(Date.parse(at)) ? [`数据截至 ${stamp(at)}`, cadence].filter(Boolean).join(' · ') : '';
    return reading ? { ...g, reason: reading, ...(missing.test(U.sp(g.why)) ? { why: reading } : {}) } : g;
  }
  // 行为审计卡头那句由各小类的“最近一次记录于 …”去重拼成。后台某一轮只更新了其中几类时，各类停在不同时刻，
  // 只写两个时刻读着像打哑谜：并成一句，写明各指哪几类；所有小类都停着时，类数最多的那个时刻写“其余 N 类”（M1574）
  const auditStamp = /^最近一次记录于\s+((?:\d{2}-\d{2}\s+)?\d{2}:\d{2})$/;
  function auditStamps(groups) {
    const subs = audits.map(([key, title]) => [groups.find(g => g.key === `audits.${key}`), title]).filter(([g]) => g);
    const times = new Map();
    for (const [g, title] of subs) {
      const at = auditStamp.exec(U.sp(g.reason))?.[1];
      if (at) times.set(at, [...(times.get(at) || []), title]);
    }
    if (times.size < 2) return groups;
    const rows = [...times], all = rows.reduce((n, [, names]) => n + names.length, 0) === subs.length;
    const most = rows.reduce((a, b) => b[1].length > a[1].length ? b : a), rest = all && most[1].length > 1 ? most : null;
    const said = [...rows.filter(row => row !== rest), ...(rest ? [rest] : [])]
      .map(row => `${row === rest ? `其余 ${row[1].length} 类` : row[1].join('、')}最近一次记录于 ${row[0]}`).join('；');
    return groups.map(g => subs.some(([s]) => s === g) && auditStamp.test(U.sp(g.reason)) ? { ...g, reason: said } : g);
  }
  const summaryGroup = d => d?.groups?.find(g => (g.key ?? g.id) === 'summary');
  const sentences = items => items.flatMap(item => U.sp(item).split('；').map(s => s.trim()).filter(Boolean));
  function headerStatusData(d) {
    if (d) {
      const screen = screeningOf(d, d.attention_summary).info;
      let level = protectionLevel(d.level, protectionSignal(d));
      if (['green', 'ok'].includes(level) && (d.attention_summary?.unread?.length ||
          screen?.q && screen.q !== 'ok')) level = 'gray';
      if (['green', 'ok'].includes(level) && screen?.strong > 0) level = 'yellow';
      d = d.attention_summary ? { ...d, level, attention_count: undefined, gray_count: undefined, ai_fixing_count: undefined } : { ...d, level };
    }
    if (typeof d?.why !== 'string') return d;
    const visibleWarnings = (d.groups || []).filter(g => (g.key ?? g.id) !== 'summary' && ['red', 'yellow'].includes(g.level));
    const reasons = sentences(visibleWarnings.map(g => g.reason || g.why));
    const why = U.sp(d.why);
    const at = d.level === 'red' && Number.isFinite(Date.parse(d.alert_at)) && d.alert_at;
    const lead = at && [U.time(at), stamp(at)].map(label => `最后读到 ${label} 时`).find(prefix => why.startsWith(prefix));
    return reasons.includes(why) || lead && reasons.includes(why.slice(lead.length).trim())
      ? { ...d, why: undefined } : d;
  }
  // 到了预计时间仍显示原读数时刻，真正报了读取故障时另保留失败事实。
  function impersonationReading(d) {
    const g = d?.groups?.find(x => (x.key ?? x.id) === 'audits.impersonation'), at = g?.at;
    if (!g || ['red', 'yellow'].includes(g.level) || !Number.isFinite(Date.parse(at))) return '';
    const short = t => U.date(t) === U.date(Date.now()) ? U.time(t) : stamp(t), every = g.refresh_seconds ?? d?.audits?.refresh_seconds;
    const failed = g.read_error === true || Object.values(g.missing || {}).some(r => (r?.reason_code ?? r?.reason ?? r) === 'read_failed');
    const round = d?.audits?.at, tried = failed && Date.parse(round) > Date.parse(at) ? round : at;
    const next = every > 0 ? Date.parse(tried) + every * 1000 : NaN;
    const later = next > Date.now() ? `下次 ${short(next)} 再读` : '';
    const said = failed ? `上次 ${short(at)} 的数` : `${short(at)} 的数`;
    return [said, later].filter(Boolean).join(' · ');
  }
  function formatImpersonation(card) {
    const status = card.querySelector('.grp__status');
    const reading = impersonationReading(data);
    if (status && reading) {
      const keep = status.textContent.split(' · ').map(s => s.trim()).filter(s => /项要处理$|^AI 在修|AI 已接手/.test(s));
      const summary = U.esc(reading).replace('再读', '<span style="white-space:nowrap">再读</span>');
      U.html(status, [summary, ...keep.map(U.esc)].join(' · '));
      // 卡头另写着的读数时刻（“最近一次记录于 …”“上次读到 … · 每小时读一次”）和这一句重了，只留这一句
      for (const part of card.querySelectorAll('.grp__said, .grp__cutoff')) {
        const note = part.textContent.trim();
        if (/^(?:最近一次记录于|上次读到|数据截[止至]|截至)\s*\d/.test(note)) U.html(part, '');
        else if (/^这次没读到，最近一次记录于\s+[\d:-]+(?: \d{2}:\d{2})?$/.test(note)) U.html(part, '');
      }
      queueMicrotask(() => V.cardLineTitle(status.parentElement));
      return;
    }
    const block = status.querySelector('[data-block="audits.impersonation"]:not([data-state="unavailable"])');
    if (!block) return;
    const warning = status.firstChild;
    const lead = warning?.nodeType === Node.TEXT_NODE && /^(最后读到 [\d:-]+(?: \d\d:\d\d)?) 时\s*/u.exec(warning.data);
    const [label, ...details] = block.textContent.split(' · ');
    if (lead && details.some(text => U.sameCutoffNote(lead[1], text))) {
      warning.data = warning.data.slice(lead[0].length);
      if (label === '仿冒与路径异常' && details.length === 1) block.textContent = details[0];
    }
    const first = status.querySelector('[data-block]');
    const previous = block.previousSibling;
    if (first === block && previous && !previous.textContent.trimEnd().endsWith('·')) block.before(' · ');
    // 悬停提示只写行里看得见的几句，句句用“ · ”隔开（样式补的分隔也补上；藏起来的不算）。
    // 后面统计说明（data-stat-note）是下一轮微任务才加进来的，等它加完再写。
    queueMicrotask(() => V.cardLineTitle(status.parentElement));
  }
  const board = V.board(document.getElementById('board'), { key: 'security', sync, reading(id, point, t) {
    if (id === 'start' || id === 'exit') return point?.value != null ? { ...point, caption: t == null ? '最近实测' : '' } : t != null ? { text: point?.reason === '还没登录' ? point.reason : '没测到' } : null;
  }, onCount(c) {
    const seen = new Set();
    c = { ...c, warn: c.warn.flatMap(g => { const reason = U.sp(g.reason).split('；').filter(s => s && !seen.has(s) && seen.add(s)).join('；'); return reason || !g.reason ? [{ ...g, reason }] : []; }) };
    D.count(c);
    const hero = document.getElementById('hero');
    const count = hero.querySelector('[data-part="count"]'), groups = data?.attention_summary;
    const headStatus = headerStatusData(data);
    window.LiveLight.tone(hero, headStatus);
    queueMicrotask(() => {
      // 取数先画明细，再更新受众。用这一次更新后的身份写称呼。
      const report = (title, items, detail, start = ' · ', between = '；') => items.length
        ? `<b>${title} ${items.length} ${title === '需核实' ? '项' : '组'}</b>${start}${items.map(detail).join(between)}` : '';
      const who = g => U.issueHandling(g.handling, g.text).html;
      // 页顶这几行的时刻和电脑页页顶同一种写法：今天的只写钟点，别的天带日期（M1010）
      const day = t => Number.isFinite(Date.parse(t)) ? [U.date(t) === U.date(Date.now()) ? '' : U.date(t), U.time(t)].filter(Boolean).join(' ') : '';
      if (groups) {
        const name = g => U.fieldHtml(g.name, { name: '检测分组' });
        const screen = screeningOf(data, groups);
        // 疑似冒充系统文件在核时谁在管：沿后台 handling.state，none 待接、queued 排着（带几点接）、fixing 在核。
        const screeningHandling = g => {
          const state = g.handling?.state, next = day(g.ai_next_at);
          const words = { none: '等 AI 接手', queued: next ? `排着，${next} 接` : '排着等 AI 接', fixing: 'AI 在核' }[state];
          return words ? U.issueHandling(g.handling, words).html : who(g);
        };
        // 只有普通线索（没签名、路径不常见，但没有疑似冒充系统文件）时不算要核实，单写一行：粗体链接，下一行灰字写数和读到时刻。
        const screenLine = ({ info, row }) => {
          if (!info || row) return '';
          const last = info.last && [U.fieldText(info.last.conclusion ?? info.last.text).trim().replace(/[。.]$/, ''), day(info.last.at)];
          const fields = [info.strong != null && `${info.q === 'stale' ? '上次' : ''}${info.strong} 组疑似冒充系统文件`,
            info.programs != null && `${info.programs} 个程序没签名或路径不常见${info.programs ? '，单凭这一点不能判定入侵' : ''}`,
            day(info.at) && `${day(info.at)} 读到`, '这里只查程序身份，不查账号登录，也不涵盖全部远控记录',
            last?.[0] && `上次 AI 核过：${last[0]}${last[1] ? `（${last[1]}）` : ''}`].filter(Boolean);
          const note = fields.length ? `<small class="security-review-detail">${clueSegs(fields.join('；'), /([，；])/g)}</small>` : '';
          return `<a href="#grp-impersonation" data-goto="impersonation"><b><span class="security-seg">程序身份筛查</span><span class="security-seg security-review-link"><span class="security-review-dot">&nbsp;· </span>看是哪几个 ›</span></b></a>${note}`;
        };
        const reported = new Set([...groups.confirmed, ...screen.review].map(g => g.key));
        const lines = [
          report('已确认异常', groups.confirmed, g => `${name(g)}（${[g.at && U.esc(day(g.at)) + ' 读到', who(g)].filter(Boolean).join('，')}）`),
          report('待补读数', groups.unread, g => {
            const fields = [day(g.at) && `上次 ${U.esc(day(g.at))}`, !reported.has(g.key) && who(g)].filter(Boolean);
            return name(g) + (fields.length ? `（${fields.join('，')}）` : '');
          }),
          report('需核实', screen.review, (g, i) => {
            const screening = /impersonation/.test(g.key || '');
            const info = screening ? screen.info : null;
            const fields = screening ? [info.strong > 0 && `${info.strong} 组疑似冒充系统文件`,
              '这里只查程序身份，不查账号登录，也不涵盖全部远控记录',
              `AI 只读看文件、签名和安装来历，真有问题才告诉${U.you(viewer())}`,
              info.programs != null && `从 ${info.programs} 个没签名或路径不常见的程序里挑出来的`, day(info.at) && `${day(info.at)} 读到`]
              : [Number.isInteger(g.programs) && `${g.programs} 个程序名`, day(g.at) && `${day(g.at)} 读到`];
            const handling = screening ? screeningHandling(g) : who(g);
            const details = [clueSegs(fields.filter(Boolean).join('；'), /([，；])/g), handling].filter(Boolean).join('；');
            const note = details ? `<small class="security-review-detail">${details}</small>` : '';
            return `<a href="#grp-impersonation" data-goto="impersonation"><span class="security-seg">${i ? '' : '· '}${name(g)}</span>${screening ? '<span class="security-seg security-review-link"><span class="security-review-dot">&nbsp;· </span>看是哪几个 ›</span>' : ''}</a>${note}`;
          }, ' ', ''),
          screenLine(screen)
        ].filter(Boolean);
        count.hidden = false;
        U.html(count, lines.map(line => `<span style="flex-basis:100%">${line}</span>`).join(''));
      } else count.hidden = true;
      const title = headline(data, summaryGroup(data), hero.querySelector('[data-part="basis"]'));
      const counted = html => html.replace(/(<span class="live-unit">[^<]+ 个<\/span>进程身份)/g, '<span class="security-count">$1</span>');
      // 大标题先说结论（有没有确认的异常、几组要核实），退出和提权次数挪到下一行。
      const verdict = groups && conclusion(groups, data), head = hero.querySelector('[data-part="head"]');
      let figures = hero.querySelector('[data-part="figures"]');
      if (verdict && !figures) { figures = document.createElement('p'); figures.className = 'hero__count'; figures.dataset.part = 'figures'; head.after(figures); }
      if (figures) { figures.hidden = !verdict; U.html(figures, verdict ? `<span>${counted(U.nowrap(title))}</span>` : ''); }
      const words = verdict ? U.head(verdict, { lamp: false }).replace(/，(?!结果不全)/g, '，<br>')
        .replace(/\d+ 组疑似冒充系统文件/, '<span class="security-count">$&</span>')
        : counted(U.head(title, { lamp: false })).replace(/(，)(?=提权)/, '$1<br>');
      U.html(head, U.status(headStatus).lamp + words);
    });
  } });
  function lifecycleData(d) {
    const merged = D.merge(d, ['lifecycle']), life = d?.lifecycle;
    if (!life) return merged;
    const gaps = life.missing_intervals;
    // 一格内只要有实测分钟就保留，不能因开头缺记录而抹掉整格。
    const bucket = life.step > 60 ? life.step : 0;
    const covered = t => gaps.some(([a, b]) => a <= t && t < b && t + bucket <= b);
    const series = merged.series.map(s => !['start', 'exit'].includes(s.id) ? s : {
      ...s, from: s.from ?? life.from ?? merged.from, to: s.to ?? life.to ?? merged.to,
      points: gaps?.length ? s.points.map(p => p[1] != null && covered(p[0]) ? [p[0], null] : p) : s.points,
    });
    return { ...merged, series, missing_intervals: gaps, bucket_seconds: life.step };
  }
  function lifecycle(el) {
    el.classList.add('security-life');
    const recent = at => `最近实测 ${U.esc(stamp(new Date(at * 1000).toISOString()))}`;
    const chart = C.create(el, { size: 'mid', sync, floor: 0, title: '进程启动与退出', unit: '次', lines: [{ id: 'exit', label: '退出', hue: 'apricot' }, { id: 'start', label: '启动', hue: 'teal' }], onRead(values, t) {
      const [exit, start] = values;
      const sharedAt = t == null && start?.at != null && start.at === exit?.at ? start.at : null;
      const title = el.querySelector('.chart__name');
      title.querySelector('.stat-gap')?.remove();
      if (sharedAt != null) title.insertAdjacentHTML('beforeend', `<small class="stat-gap" style="letter-spacing:.01em">${recent(sharedAt)}</small>`);
      for (const v of values) {
        const cell = el.querySelector(`.chart__val[data-line="${v.id}"] b`);
        if (t == null && v.at != null && sharedAt == null) cell.innerHTML = `${U.esc(v.text)}<small class="stat-gap">${recent(v.at)}</small>`;
        if (t != null && v.value == null) cell.textContent = v.reason || '没测到';
      }
    } });
    const note = document.createElement('p');
    note.className = 'vz-note';
    el.append(note);
    return { set() {
      chart.set(lifecycleData(data));
      // 七天图的新旧回包间隔不同。一天图的步长和缺段两端的点距都不能用来推算。
      const life = data?.lifecycle, step = life?.step ?? life?.bucket_seconds;
      const range = life?.range ?? life?.label ?? data?.range;
      const week = range ? range === '7d' || range === '近 7 天' : step > 60;
      let interval = '按时段分组';
      if (week && Number.isFinite(step) && step > 0) {
        const unit = step === 3600 ? '小时' : step % 60 === 0 ? ` ${step / 60} 分钟` : ` ${step} 秒`;
        interval = `每${unit}一个点`;
      }
      note.textContent = `一天的图按分钟统计次数。七天的图${interval}，显示每分钟的平均次数，不是这段时间的总次数。只算有启动或退出记录的分钟，整段没记录就留空。`;
    } };
  }
  let hashDone = false;
  function goTo(key) {
    const card = document.getElementById(`grp-${key}`);
    if (!card) return false;
    board.open(key, true);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }
  document.getElementById('hero')?.addEventListener?.('click', e => {
    const link = e.target.closest('[data-goto]');
    if (link && goTo(link.dataset.goto)) e.preventDefault();
  });
  document.getElementById('board')?.addEventListener?.('click', e => {
    const link = e.target.closest('[data-security-goto]');
    if (link) { e.preventDefault(); e.stopPropagation(); board.open('impersonation', true); document.getElementById('grp-impersonation')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }
  });
  D.mount({ resource: 'computer/security', statusData: headerStatusData, board: { ...board, blocks(d, map, offline) {
    const legacy = summaryGroup(d);
    // 防护卡等这轮读取结果和两台设备的状态都到齐再定灯，避免旧汇总覆盖。
    board.blocks(d?.groups ? { ...d, groups: auditStamps(d.groups.filter(g => g !== legacy && g.key !== 'protection').map(g => lastRead(g, d))) } : d, map, offline);
  } }, merge: lifecycleData, render(d, meta) {
    const scope = `${viewer()}:${!!U.offline?.()}:${!!d?.audit_pages}`;
    if (!d || d.audit_pages || auditScope !== scope) {
      auditLists.clear();
      for (const key of PAGED_AUDITS) delete auditPages[key];
    }
    data = d; read = meta; auditScope = scope;
    const life = d?.lifecycle, points = life?.series?.[0]?.points, step = life?.step ?? (points?.length > 1 ? points[1][0] - points[0][0] : null);
    const interval = step > 0 ? fmt(step, '秒') : null;
    const known = [
      group('protection', statusNames.get('protection'), '', [], d?.protection != null, { build: (el) => protection(el) }),
      group('impersonation', statusNames.get('impersonation'), ['按进程登记筛查签名和路径，命中后仍需核实', U.sp(d?.source_record_issue_text)].filter(Boolean).join('；'), [figure('impersonation', '系统进程名路径异常登记', '条'), figure('unsigned', '未签名进程登记', '条')], d?.summary != null || d?.audits?.impersonation != null, { build: auditChapter([['impersonation', '签名与路径待核线索']]) }),
      group('lifecycle', '进程什么时候集中启动、退出', interval ? `每 ${interval}` : '', [{ key: 'start', label: '启动', line: 'start', hue: 'teal' }, { key: 'exit', label: '退出', line: 'exit', hue: 'apricot' }], d?.lifecycle?.series?.length, { build: lifecycle }),
      group('audit', '行为审计', 'AI 常会批量运行本机脚本，短时退出或提权次数多不等于异常。点开各类，重点核对陌生程序和来源。', [figure('elevated', '提权启动'), figure('crashes', '非零退出'), figure('short_lived', '短命进程退出')], d?.audits != null, { build: auditChapter(audits) }),
    ];
    const oldSummary = summaryGroup(d);
    const list = window.LiveAdaptive?.groups(d, known, ['audits', 'audits.impersonation', ...audits.map(([key]) => `audits.${key}`), ...(oldSummary ? ['summary'] : [])]) || known;
    board.set(list); window.LiveAdaptive?.tail(document.getElementById('board'), list);
    for (const card of document.getElementById('board').children) if (card.dataset.key) card.id = `grp-${card.dataset.key}`;
    const wanted = /^#grp-([\w-]+)$/.exec(location.hash)?.[1];
    if (d && wanted && !hashDone) hashDone = goTo(wanted);
    queueMicrotask(() => {
      const root = document.getElementById('board'), impersonation = root?.querySelector('[data-key="impersonation"]'), audit = root?.querySelector('[data-key="audit"] .grp__said');
      if (impersonation && d?.groups?.some(g => ['impersonation', 'audits.impersonation'].includes(g.key) && ['red', 'yellow'].includes(g.level))) U.html(impersonation.querySelector('.grp__said'), '');
      if (impersonation) formatImpersonation(impersonation);
      if (audit && d?.groups?.some(g => ['audits', 'audit'].includes(g.key) && ['red', 'yellow'].includes(g.level))) U.html(audit, '<a class="security-audit-link" href="#grp-impersonation" data-security-goto>见“程序身份筛查” ›</a>');
      // 卡头那句各类时刻（M1574）只在“、”“；”后面换行，每段连着自己的类名整段换（同页线索说明用的 clueSegs），不出现没有主语的“最近一次记录于 10:03；”一行
      else if (audit && !audit.children.length && /最近一次记录于 \d/.test(audit.textContent)) U.html(audit, clueSegs(audit.textContent, /([、；])/g));
    });
    const summary = document.getElementById('board').querySelector('[data-key="protection"] .grp__figs');
    if (d && summary) protection(summary, true).set();
    const otherGroups = (d?.groups || []).filter(g => g !== oldSummary), pageNotes = [].concat(d?.note || []);
    const seen = new Set(sentences([...pageNotes, d?.why, ...otherGroups.map(g => g.reason || g.why)]));
    const legacyNotes = sentences([oldSummary?.reason || oldSummary?.why, ...[].concat(oldSummary?.note || [])]).filter(s => !seen.has(s));
    const faults = d?.app_crashes;
    const crashCount = Number.isFinite(faults?.count) ? faults.count : null;
    const crashStale = U.isStale(d);
    const crashTone = crashCount == null || crashStale ? 'gray' : crashCount === 0 ? 'ok' : 'amber';
    const confirmedCrashes = d ? (crashCount != null
      ? `${crashStale ? '上次记录 · ' : ''}Windows 事件日志 · ${windowText(faults.window)}${crashCount === 0 && faults.q !== 'partial' ? '无应用崩溃（0 次）' : `应用崩溃 ${faults.q === 'partial' ? '至少 ' : ''}${crashCount} 次`}`
      : `Windows 事件日志 · ${faults?.gap || '应用崩溃次数待补'}`) : '';
    const plainNotes = [...new Set([...pageNotes, ...legacyNotes].filter(Boolean))].filter(s => !otherGroups.some(g => ['red', 'yellow'].includes(g.level) && g.reason === s));
    const note = document.getElementById('hero').querySelector('[data-part="note"]');
    note.hidden = !plainNotes.length && !confirmedCrashes;
    U.html(note, plainNotes.map((s) => `<span>${U.esc(s)}</span>`).join('')
      + (confirmedCrashes ? `<span class="security-crash-pill" data-tone="${crashTone}"><i class="security-crash-pill__dot" aria-hidden="true"></i>${U.esc(confirmedCrashes)}</span>` : ''));
    const s = d?.summary; S.finish({ ...d, impersonation: { q: s?.q, partial: s?.partial, gap: s?.gap, impersonation: s?.impersonation, unsigned: s?.unsigned, records: d?.audits?.impersonation }, audit: { counts: { q: s?.q, partial: s?.partial, gap: s?.gap, elevated: s?.elevated, crashes: s?.crashes, short_lived: s?.short_lived }, rows: d?.audits } });
    if (d && initial) {
      initial = false;
      if (!wanted) {
        try { if (!localStorage.getItem('wly-live-board:security')) board.open('lifecycle', true); }
        catch { board.open('lifecycle', true); }
      }
    }
  } });
})();
