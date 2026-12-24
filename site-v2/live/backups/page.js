// 备份：各类副本安静排一行，内容时间和核对时间分开，恢复不推断起算日前的历史。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, D = window.LiveDataViz, $ = id => document.getElementById(id), { esc, sp } = U;
  let disconnected = false, nextAt = null, failedRead = false;
  const offline = () => U.offline?.() ?? disconnected, missing = (name = '备份') => offline() ? '这块没存下来，连上后补上。' : `${name}暂时读不到`;
  const inventoryUnknown = d => !d?.sets?.length && d?.summary?.sets == null && (!d?.summary || d.summary.q === 'unknown');
  const p = new URLSearchParams(location.search), hero = $('hero'), stamp = at => at ? `${U.date(at)} ${U.time(at)}` : offline() ? '' : U.collectionText();
  const route = href => { const u = new URL(href, location.href); if (p.has('fixture')) u.searchParams.set('fixture', p.get('fixture')); return u.pathname + u.search + u.hash; };
  const empty = text => [{ key: 'empty', cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${U.fieldHtml(text, { name: '备份', place: 'body', kind: viewer })}</p>` }];
  const names = { local: '本机', g: 'G 盘', h: 'H 盘', photos: '照片云' };
  const protection = s => s.protection ?? D.protection(s.g?.retired === true ? { ...s, g: null } : s);
  const hasBackupProblem = state => ['gap', 'local_copy_no_cloud', 'stale'].includes(state);
  const TIER = { success: ['complete', '齐了'], mostly_successful: ['mostly', '大部分成功'], partial_success: ['partial', '部分成功'], failed: ['failed', '备份失败'] };
  // 20 类资料按重要性固定排（本人 11-25 选的 A），恢复点区以此为起点分栏：
  // 丢了找不回的 → 自己做的和记下的 → 重装电脑和 AI 时用的 → 旧存档和能重新下载的。后台新加的类排最后，更新网站时照重要性排进来（docs/update.md 第九节）
  const IMPORTANCE = [
    'password_center_recovery_sets', 'personal_data', 'personal_media', 'wechat', 'documents_and_local_saves',
    'g_projects', 'timeaudit', 'ai_usage_ledger', 'codex_conversations', 'clipboard_history',
    'core_recovery_context', 'recovery-kit', 'devconfig', 'system_images', 'local_toolbox', 'software_environment',
    'other_ai_memory', 'codex_memory', 'g_software', 'downloads_personal_data',
  ];
  const byImportance = (list, key = x => x.id) => list.map((x, i) => [x, IMPORTANCE.indexOf(key(x)), i])
    .sort((a, b) => (a[1] < 0 ? IMPORTANCE.length : a[1]) - (b[1] < 0 ? IMPORTANCE.length : b[1]) || a[2] - b[2]).map(([x]) => x);
  // 总表每格最后画成什么（状态、字），左栏“为什么”和右栏“副本旧了”照它说，和总表同一个说法
  const cells = new Map(), cellOf = (id, key) => cells.get(`${id}:${key}`);
  const BAD = ['stale', 'gap', 'mostly', 'partial', 'failed'];
  const plain = text => { const note = D.backupRestoreNote(text); return note !== text ? note : ''; };
  let data = null, headline = '', lit = false, viewer = 'public';
  let restorePending = location.hash === '#restore' && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward';
  const landRestore = () => {
    if (!restorePending || !$('points').childElementCount) return;
    requestAnimationFrame(() => {
      if (!restorePending || location.hash !== '#restore') return;
      restorePending = false;
      $('restore').scrollIntoView({ block: 'start', behavior: 'instant' });
      $('topbar').dispatchEvent(new Event('live:anchor-landed'));
    });
  };
  addEventListener('hashchange', () => { restorePending = location.hash === '#restore'; landRestore(); });
  for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    addEventListener(event, () => { restorePending = false; }, { passive: true });
  }
  const homeRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(1), name: '备份' });
  const detailReads = [U.reading($('sets').closest('.l2-col'), { ghost: U.ghost.rows(4), name: '各类备份副本' }), U.reading($('restore'), { ghost: U.ghost.rows(3), name: '恢复点和最近一次恢复', slow: false })];
  const bar = U.topbar({ ask: () => `请看实况备份：${headline || U.collectionText()}。请说明现在的情况。` });
  L.add(hero); U.fold($('more'), $('rest-box'), null, true); document.querySelector('[data-back]').href = route('/live/#backups');
  // 恢复点类别的“展开／收起”：状态记在按钮的 aria-expanded 上，刷新重画时保留
  $('points').addEventListener('click', e => {
    const btn = e.target.closest('.backup-toggle');
    if (!btn) return;
    const open = btn.getAttribute('aria-expanded') === 'true';
    const set = () => btn.setAttribute('aria-expanded', String(!open));
    if (open) U.anchorFold(btn, set); else set();
  });
  const widePoints = matchMedia('(min-width: 1440px)'), twoPoints = matchMedia('(min-width: 800px)');
  let restoreRows = [];
  function layoutRestorePoints() {
    const root = $('points'), groups = restoreRows.filter(row => row.lines);
    if (!groups.length) { U.list(root, restoreRows); return; }
    const n = Math.min(groups.length, widePoints.matches ? 3 : twoPoints.matches ? 2 : 1);
    const columns = Array.from({ length: n }, () => []), heights = columns.map(() => 0);
    // 先给能展开的类别留栏尾，再按默认可见的行数，把其它类别补进较短的栏。
    const shortest = () => heights.indexOf(Math.min(...heights));
    const expandable = groups.filter(row => row.folds);
    for (const row of expandable) {
      const i = shortest();
      columns[i].push(row); heights[i] += row.lines;
    }
    for (const row of groups.filter(row => !row.folds)) {
      const i = shortest(), at = columns[i].findIndex(item => item.folds);
      columns[i].splice(at < 0 ? columns[i].length : at, 0, row); heights[i] += row.lines;
    }
    const opened = new Set([...root.querySelectorAll('.backup-toggle[aria-expanded="true"]')].map(btn => btn.closest('.backup-group').dataset.key));
    U.list(root, [restoreRows[0], { key: 'restore-columns', cls: 'backup-columns', html: '<ul class="rows"></ul>'.repeat(n) }, ...restoreRows.slice(groups.length + 1)]);
    const lists = root.querySelector('.backup-columns').children;
    columns.forEach((rows, i) => {
      U.list(lists[i], rows);
      for (const li of lists[i].children) if (opened.has(li.dataset.key)) li.querySelector('.backup-toggle')?.setAttribute('aria-expanded', 'true');
    });
  }
  for (const rule of [widePoints, twoPoints]) rule.addEventListener('change', () => { if (data && restoreRows.length) layoutRestorePoints(); });
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  // 先保住时刻、数量和备份术语，通用分词只处理剩下的文字。
  const backupWords = new Intl.Segmenter('zh', { granularity: 'word' });
  const tableUnit = text => `<span class="backup-unit">${esc(text)}</span>`;
  const tableProse = text => Array.from(backupWords.segment(text), ({ segment, isWordLike }) =>
    isWordLike && /\p{Script=Han}/u.test(segment) ? tableUnit(segment) : esc(segment)).join('');
  const tableNumber = String.raw`\d+(?:[.,]\d+)*`;
  const copyNotChecked = '这一轮没核对成';
  const hMedia = item => item?.h_media === 'offline' ? '未接入' : item?.h_media === 'locked' ? '已锁定' : '';
  const hSkipped = item => Number.isFinite(Date.parse(item?.h_skipped_at)) ? `${stamp(item.h_skipped_at).trim()} 跳过冷备` : '';
  const tableUnits = new RegExp('(' + [
    String.raw`(?:\d{4}-)?\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?(?: 清单|[。，、；）])?|· 按`,
    String.raw`${tableNumber}[ \t]*/[ \t]*${tableNumber}[ \t]*[个项]|${tableNumber}[ \t]*项(?=照片或视频待传)|${tableNumber}[ \t]*(?:个(?:文件|目录)?|项(?:照片(?:或视频)?)?|份|类)`,
    '跳过冷备|上次冷备|副本(?:内容)?日期|原件记录日期|本机原件|恢复点(?:清单)?|恢复集(?:发布)?|保留旧副本|镜像|未?备入|删除|整组|回退|受管(?:源树|文件)?|份数|照片或视频待传|或视频|待传',
    '上次(?:确认|核对|仍有)|已确认|没核实|(?:本次)?没读到|读到记录|未登记|不适用|没有(?:副本|记录)?|有(?:原件|副本)|(?:备份|上传|读取)失败|(?:大)?部分成功',
  ].join('|') + ')');
  const tableText = value => window.LiveWait.hasAgainMark(value) ? esc(value) : String(value ?? '').split(tableUnits)
    .map((part, i) => i % 2 ? tableUnit(part) : tableProse(part)).join('');
  const wrapSummary = html => html.replace(/ · (?![^<]*>)/g, '&nbsp;· ');
  const cutoffParts = note => note.split(' · ').filter(text => !U.isReadingCutoff(text));
  const points = (d, id) => (d.restore || []).filter(r => r.set === id).flatMap(r => (r.points || []).map(pt => ({ ...pt, kind: r.kind })));
  const noRestoreList = '恢复点没记下', restoreListFailed = () => offline() ? '这块没存下来，连上后补上。' : U.waitMissing(nextAt, '恢复点清单更新失败', true);
  const restoreText = (d, s) => {
    const coverage = s?.restore_summary, group = d.restore?.find(r => r.set === s?.id);
    if (coverage?.count != null && coverage.q !== 'unknown') return coverage.count === 0 && !coverage.lower_bound && !D.partial(coverage, 'count')
      ? coverage.q === 'stale' ? '上次清单没有恢复点' : '没有恢复点' : `恢复点 ${D.count(coverage, 'count')} 个`;
    if (coverage?.reason) return ({
      '这次没有读到恢复点清单': restoreListFailed(),
      '这次没读到备份数据': restoreListFailed(),
      '这类备份没有登记恢复点清单': noRestoreList,
    })[coverage.reason] || coverage.reason;
    const missingRestore = (s || d).missing?.restore;
    const code = missingRestore?.reason_code ?? missingRestore;
    if (code === 'not_applicable' || s?.restore?.applicable === false) return '不适用';
    if (code === 'not_recorded') return noRestoreList;
    if (code === 'read_failed' || group?.read_error || !Array.isArray(d.restore) && d.read_error) return restoreListFailed();
    if (group?.points?.length === 0 && !['partial', 'unknown'].includes(group.q)) return group.q === 'stale' ? '上次清单没有恢复点' : '没有恢复点';
    if (Array.isArray(d.restore) && !group && !D.partial(d, 'restore')) return noRestoreList;
    return '恢复点清单待核对';
  };
  // 在队与稳定期互不重叠。合计用来判断是否有等待项，旧回包仍显示合计。
  const waiting = cloud => { const values = ['waiting', 'stable'].map(k => cloud?.[k]).filter(n => n != null); return { count: values.length ? values.reduce((sum, n) => sum + n, 0) : null, q: values.length < 2 || D.partial(cloud, 'waiting') || D.partial(cloud, 'stable') ? 'partial' : 'ok' }; };
  const hasPhotoCounts = sets => sets.some(s => Number.isFinite(s.photos?.unconfirmed));
  const photoWait = (cloud, pending) => [
    D.photoQueue(cloud, pending) || (pending.count === 0 && !D.partial(pending, 'count') ? '没有在等上传的'
      : pending.count != null ? `${D.count(pending, 'count')} 项在等上传` : D.photoUploadWait(pending)),
    cloud.unconfirmed > 0 && `${cloud.unconfirmed} 项已上传、等下次备份核对`,
  ].filter(Boolean);
  function uncheckedNames(sets, total) {
    const names = byImportance(sets).map(s => {
      if (s.private_count || viewer !== 'owner' && (U.visitorWholeHidden(s, ['$', 'name']) || U.privateField(s.name) || s.name?.visibility === 'pending')) return '';
      return U.fieldText(s.name, viewer).trim();
    }).filter(Boolean);
    const hidden = total - names.length;
    return names.join('、') + (hidden > 0 ? `${names.length ? '和另 ' : ''}${hidden} 类` : '');
  }
  const gap = (item, keepWords = false) => {
    if (item?.q !== 'partial' || !item.gap || offline() && /还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|未读/.test(item.gap)) return '';
    const note = U.fieldHtml(item.gap, { name: '备份说明', place: 'body', kind: viewer });
    return `<small>${keepWords && note === esc(item.gap) ? tableText(item.gap) : note}</small>`;
  };
  const actionHtml = s => { const list = s.actions?.length ? s.actions : [{ kind: 'copy', label: '问情况', intent: 'ask' }]; return U.actions(s, list).replace(/<(button|a)\b([^>]*data-(?:act|open)="(\d+)"[^>]*)>/g, (tag, kind, attrs, i) => list[i].kind === 'open' || /^(我办完了|不办了|晚点提醒|在电脑上打开|打开对话|打开汇报|Grafana)/.test(list[i].label || '') ? `<${kind}${attrs} data-needs-pc>` : tag); };
  const emptyWord = value => /^(?:没有记录|未记录|不适用|—)$/.test(sp(U.fieldText?.(value, viewer) ?? value).trim());
  function notApplicableLabel(s, key) {
    if (key === 'photos') return '不适用：这类备份不往云端传';
    if (key === 'g' && s.mechanism?.schedule?.g?.kind === 'original') return '不适用：原件就在 G 盘';
    if (key === 'local') {
      const gap = s.local?.missing?.location, code = gap?.reason_code ?? gap;
      if (code === 'retained_on_g') return '不适用：历史存档只放在 G 盘';
      if (code === 'generated_from_system_inventory') return '不适用：按系统清单现生成';
      if (code === 'primary_on_g' || s.local_location_note === '恢复材料以 G 盘为准，H 盘保留离线副本。') return '不适用：以 G 盘那份为准';
    }
    return '不适用';
  }
  // 左栏只列要留意的几类：总表里有一格标了颜色（副本旧了、这轮没备全或失败），或后台判了有备份问题
  const noticed = s => !s.private_count && (hasBackupProblem(protection(s)) || ['g', 'h', 'photos'].some(k => BAD.includes(cellOf(s.id, k)?.state)));
  // 一句为什么：先说出问题的去处，再说哪里已备好、哪里没核实；字和总表那一格同一个说法
  function whyLine(s) {
    const problems = [], fine = [], confirmed = [], unchecked = [];
    for (const key of ['g', 'h', 'photos']) {
      const c = cellOf(s.id, key); if (!c) continue;
      const copy = s[key] || {}, o = copy.outcome || {}, where = names[key], n = v => o.exact === true && Number.isInteger(v);
      const run = key === 'h' && (hMedia(copy) || hSkipped(copy)) ? '上次' : '这轮';
      if (c.label === '上次确认有副本') confirmed.push(`${where}${c.label}`);
      else if (c.state === 'stale') problems.push(`${where}${c.label}${copy.content_at ? `，停在 ${stamp(copy.content_at).trim()}` : ''}`);
      else if (c.state === 'mostly') problems.push(`${where}${run}大部分成功${n(o.failed) ? `，${o.failed} 份没备上` : ''}`);
      else if (c.state === 'partial') problems.push(`${where}${run}部分成功${n(o.ok) && n(o.failed) ? `，备上 ${o.ok} 份、没备上 ${o.failed} 份` : ''}`);
      else if (c.state === 'failed') problems.push(`${where}${run}备份失败`);
      else if (c.state === 'gap') {
        const located = c.label.includes(where);
        problems.push(`${located ? '' : where}${run === '上次' ? '上次记录：' : ''}${c.label}`);
      }
      else if (c.state === 'complete' && c.label === '齐了') fine.push(where);
      else if (c.state === 'complete') confirmed.push(`${where}${c.label}`);
      else if (c.state === 'unknown' && (key === 'g' || key === 'h')) unchecked.push(`${where}${c.label}`);
    }
    if (!problems.length) return '';
    const other = fine.filter(where => !problems.some(text => text.includes(where)));
    const tail = [other.length && `${other.join('、')}已备好`, ...confirmed, ...unchecked].filter(Boolean);
    return esc([...problems, ...tail].reduce((line, text) => line + (/[。！？]$/.test(line) ? '' : '；') + text));
  }
  function setRow(s, d) {
    if (s.private_count) return { key: s.key || s.id, cls: 'row row--flat row--empty', html: `<span></span><p class="row__sub">${U.privateSummary(s.private_count, { unit: '类资料' })}</p>` };
    const state = U.status(s, { small: true, cover: d }), name = U.fieldHtml(s.name, { name: '备份资料', place: 'title', kind: viewer }), nameNote = U.fieldHtml(s.name, { name: '名称', place: 'body', kind: viewer });
    const sub = [whyLine(s) || state.note, nameNote !== name ? nameNote : U.visitorLabel(s, ['$', 'name'], '这类备份资料的名称', viewer)].filter(Boolean).join(' · ');
    const category = protection(s), marks = new Set(['is-attention', `attention-${category}`]);
    if (hasBackupProblem(category)) marks.add('attention-gap');
    return { key: s.id, cls: ['row row--flat', ...marks].join(' '), html: `${state.tone === 'green' ? '' : state.lamp}<div class="row__text"><p class="row__main"><a class="row__title" href="${esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}`))}">${name} <span class="more__chev">›</span></a></p>${sub ? `<p class="row__sub">${sub}</p>` : ''}</div><div class="row__acts">${actionHtml(s)}</div>` };
  }
  function mergedTable(d, confirmedH, emptySets, retainedTime) {
    const field = (value, name) => U.fieldHtml(value, { name, place: 'body', kind: viewer });
    const textField = (value, name) => {
      const html = field(value, name), text = U.fieldText(value, viewer);
      return html === esc(text) ? tableText(text) : html;
    };
    // 说明整句摆出来：不截成“…”，也不做成点开只是同一句话的展开。
    const explain = (value, name) => `<small>${textField(value, name)}</small>`;
    const batchFailed = d.read_error === true;
    const local = d.columns?.local;
    const localNote = local?.note ?? (local?.has_inventory_gaps ? '现有备份记录没有完整的本机原件库存' : !local ? d.coverage?.local_note : '');
    const retainedAt = retainedTime ? stamp(retainedTime).trim() : sp(d.gap ?? d.summary?.gap).match(/(?:保留|沿用) (.+?) 的记录/)?.[1];
    const retainedShort = retainedTime && U.date(retainedTime) === U.date(Date.now()) ? U.time(retainedTime) : retainedAt;
    const batchReason = ({ busy: retainedAt ? '' : '备份清单正在更新。', timeout: '备份清单更新超时。' })[d.read_error_kind] ?? '备份清单更新失败。';
    const batchNote = batchFailed ? `<span>${batchReason}${retainedAt ? `下表是 ${esc(retainedShort)} 的记录。` : '下表是上一次的记录。'}</span>` : '';
    const localCaption = localNote ? `<span>${field(localNote, '本机说明')}</span>` : '';
    // 表里出现备份结果分档时，在表头说明确数和估档的区别。
    // 按需更新快核（M928）核法：E:/PCConfig/tools/remote-computer-mcp/run_outcomes.py 的 run_outcome，现备上数大于等于没备上数算大部分成功；变了改这句
    let tierSeen = false;
    const caption = () => {
      const tierNote = tierSeen ? '<span>G、H 盘各按最近一次备上多少分档：没备上的不超过一半写“大部分成功”（黄），超过一半写“部分成功”（橙），一份也没备上才写“备份失败”（红）。份数没数全时照备份程序报的档位写，比例说不准；一点结果都没收到的，不算失败。</span>' : '';
      return batchNote || localCaption || tierNote ? `<caption class="pj-note">${batchNote}${localCaption}${tierNote}</caption>` : '';
    };
    const refreshLabels = { read: '本次已核对清单', failed: '清单核对失败', not_recorded: '没有核对记录', not_applicable: '本次无需核对清单' };
    const columnHead = (key, name) => {
      const { observed_at, refresh_counts } = d.columns?.[key] || {};
      const media = key === 'h' && hMedia(d.summary), skipped = key === 'h' && hSkipped(d.summary);
      const reads = Object.entries({ read: '有记录', failed: '核对失败', not_recorded: skipped ? '本轮未核对' : '没登记', not_applicable: '不适用' })
        .filter(([state]) => refresh_counts?.[state] > 0).map(([state, label]) => `${refresh_counts[state]} 类${label}`);
      // 核对时刻和各类计数排成一行小字，窄列里自然折行，不再一项一行（M1636）
      const parts = [media, skipped, reads.length && !media && (!skipped || refresh_counts.read) && !batchFailed && observed_at && `${stamp(observed_at).trim()} 核对`, ...reads].filter(Boolean);
      return `<th scope="col">${esc(name)}${parts.length ? `<small>${parts.map(tableText).join('&nbsp;· ')}</small>` : ''}</th>`;
    };
    const reasons = { generated_from_system_inventory: '由系统信息生成，没有原件目录', task_profile_binding_unavailable: '没登记来源目录', backup_manifest_unavailable: '备份清单无法使用', source_config_unavailable: '来源配置无法使用', read_failed: '核对失败' };
    const reason = value => {
      if (value?.visibility || value?.public || value?.hidden || value?.hidden_block) return value;
      const text = typeof value === 'string' ? value : value?.text || value?.reason;
      const code = value?.reason_code || text;
      return Object.hasOwn(reasons, code) ? reasons[code] : /[\u3400-\u9fff]/.test(text || '') ? text
        : U.collectionText('', { missing_reason: code, source_at: value?.source_at, last_success_at: value?.last_success_at });
    };
    const receiptField = (name, value) => ({ not_recorded: `回执没写${name}`, read_failed: `${name}核对失败` })[value?.reason_code ?? value];
    const localPaths = s => {
      const paths = s.local_paths?.length ? s.local_paths : s.local?.location?.paths;
      if (!paths?.length) return textField(s.local_location_note || reason(s.missing?.local_paths || s.local?.missing?.location), '本地位置');
      const path = value => {
        const html = field(value, '本地位置'), plain = U.fieldText(value, viewer);
        return html === esc(plain) && /[\\/]/.test(plain) ? plain.split(/(?<=[\\/])(?=[^\\/])/).map(tableUnit).join('<wbr>') : html;
      };
      // M1790：后台在这条位置的 visitor_labels.path 标了 hidden 的，本人版原位挂“访客看不到”；访客回包里这条路径是空的（空串或 null）时写“这个位置仅本人可见”，不留空格子。
      // 定稿 11-29 是路径两版照给，后台放回以后标记和空串都没了，这两样自动不出现。
      const entry = p => viewer !== 'owner' && (p?.path == null || p.path === '') ? U.visitorPrivateTag('这个位置仅本人可见', viewer) : U.labeledHtml(p, ['$', 'path'], '这份备份的本地位置', viewer, path(p.path));
      return `${entry(paths[0])}${paths.length > 1 ? `<details><summary>${tableText(`另有 ${paths.length - 1} 个`)}</summary>${paths.slice(1).map(entry).join('<br>')}</details>` : ''}`;
    };
    const copyCell = (s, key) => {
      const copy = s[key], retired = key === 'g' && copy?.retired === true;
      const cloud = key === 'photos', original = key === 'local', cold = key === 'h';
      const earlier = cold && (hMedia(copy) || hSkipped(copy));
      // G、H 盘这一格自己的副本证据（copy_evidence，M382）：只看同一去处的，不拿 H 盘的证据说 G 盘有副本；
      // latest_usable.basis=backup_completed 是备份完成的时刻，不当内容日期；旧随站包没有这个字段时照原来的判法
      const ev = !cloud && !original ? copy?.copy_evidence : null, evReady = ev?.state === 'ready';
      const usable = ev?.latest_usable?.place === key && Number.isFinite(Date.parse(ev.latest_usable.at)) ? ev.latest_usable : null;
      const cell = (state, label, lines = [], details = '', lead = '') => `<td data-copy="${key}" data-state="${state}"><b>${tableText(label)}</b>${lead}${lines.filter(Boolean).map(text => `<small>${tableText(text)}</small>`).join('')}${details}</td>`;
      if (!retired && (copy?.required === false || original && copy?.original_state === 'not_applicable')) return cell('none', notApplicableLabel(s, key));
      const current = copy?.state, complete = ['ready', 'complete', 'completed'], queued = ['waiting', 'queued', 'stable'];
      const problem = state => ({
        failed: cloud ? '上传失败' : original ? '原件读取失败' : '备份失败',
        missing: original ? '已确认原件缺失' : '已确认没有副本',
        stale: original ? '原件记录已过期' : '副本旧了', partial: original ? '只核实部分原件' : '只核实部分副本',
      })[state];
      const photoCounts = cloud && Number.isFinite(copy?.unconfirmed);
      const awaitingConfirmation = photoCounts && copy.unconfirmed > 0 && current === 'partial';
      const anomaly = problem(copy?.failed > 0 && !['missing', 'stale'].includes(current) ? 'failed' : awaitingConfirmation ? '' : current);
      const refresh = batchFailed ? 'failed' : copy?.refresh_state ?? (s.read_error === true ? 'failed' : '');
      const prior = refresh === 'failed' || refresh === 'not_recorded' || refresh === 'not_applicable';
      const originalConfirmed = original && (copy?.original_state ?? (current === 'ready' ? 'confirmed' : 'unverified')) === 'confirmed';
      const legacyCloud = cloud && copy && !Object.hasOwn(copy, 'confirmed_state') && !Object.hasOwn(copy, 'confirmed_at');
      const confirmedAt = legacyCloud ? copy.checked_at : copy?.confirmed_at;
      const historical = cloud && (copy?.confirmed_state ?? (legacyCloud && (confirmedAt || copy.content_at || batchFailed && retainedAt) ? current : null));
      const confirmed = cold ? confirmedH.has(s.id) : complete.includes(historical);
      const showConfirmation = cold ? confirmed : cloud ? historical && historical !== 'unknown'
        : key === 'g' && copy?.confirmed_state === 'complete' && (copy.count == null || stamp(copy.checked_at) !== stamp(confirmedAt));
      const historicalProblem = prior && problem(historical), currentState = current === 'stale' ? 'stale' : anomaly ? 'gap' : '';
      const pending = cloud ? waiting(copy) : null, inQueue = cloud && (pending.count > 0 || queued.includes(current) || prior && queued.includes(historical));
      const knownCloud = cloud && (confirmed || !prior && complete.includes(current));
      const knownState = originalConfirmed || cold && confirmed || knownCloud ? 'complete' : '';
      const state = retired ? 'retired' : currentState || (historicalProblem ? (historical === 'stale' ? 'stale' : 'gap') : '')
        || (inQueue ? 'waiting' : knownState) || (awaitingConfirmation ? 'unknown' : '')
        || (key === 'g' && (evReady ? 'complete' : ev?.state === 'unknown' ? 'unknown' : ''))
        || (original || cold ? 'unknown' : D.copyState(copy));
      const uploads = cloud && copy?.sent != null ? `已传 ${copy.total != null ? D.pair(copy, key) : D.transferCount(copy, 'sent', key)}` : '';
      const uploadNote = cloud && confirmed && (prior || anomaly) ? `上次确认${uploads || '已传齐'}` : uploads;
      const waitNote = !photoCounts && inQueue && pending.count > 0 ? `${prior ? '上次还有 ' : ''}${D.photoUploadWait(pending)}` : '';
      const unconfirmed = photoCounts ? photoWait(copy, pending).join(' · ') : cloud && copy?.sent != null && copy.total > copy.sent && !copy.failed && current !== 'failed' && !waitNote
        && !D.partial(copy, 'sent') && !D.partial(copy, 'total') ? `尚未确认上传 ${copy.total - copy.sent} ${D.transferUnit(key)}` : '';
      // 当前副本没核对成时，上次核对的时刻仍照实显示。
      const hLabel = confirmed ? '上次确认有副本' : earlier ? '副本尚未核实' : copyNotChecked;
      const image = D.imageBackupResult(s.id, key, copy, stamp), gaps = key === 'g' ? D.imageBackupGaps(s) : {};
      const label = retired ? '已停用，保留旧副本' : image?.label || anomaly || (original ? (originalConfirmed ? '已确认有原件' : '没核实原件')
        : cold ? hLabel : (historicalProblem && `上次记录：${historicalProblem}`) || waitNote || uploadNote
          || ({ complete: '齐了', gap: '有缺', stale: '副本旧了', waiting: '在等', unknown: copyNotChecked })[state]);
      const showLastCheck = label === copyNotChecked || (earlier || showConfirmation) && (cloud || copy?.count == null || Date.parse(confirmedAt) !== Date.parse(copy.checked_at));
      const lastCheck = confirmedAt && showLastCheck && `上次核对 ${stamp(confirmedAt).trim()}`;
      const content = original ? '原件记录日期' : copy?.at_precision === 'h_recovery_set_published' ? '恢复集发布' : cloud ? '副本内容' : '副本内容日期';
      const detailNames = { eligible_at: '可传时间', sent: '已传数', total: '总数' };
      const details = Object.entries(detailNames).flatMap(([k, name]) => {
        const why = copy?.missing?.[k];
        if (!why || copy[k] != null || !(k === 'eligible_at' ? uploads || inQueue : copy.sent != null || copy.total != null)) return [];
        const explanation = cloud && k === 'eligible_at' && why === 'not_recorded' ? '不知道' : reason(why);
        return [`${name}：${field(explanation, name)}`];
      });
      // 点开“副本说明”要多给一句原因：取第一句真有内容的（停用的副本 gap 写“没有记录”时用停用原因），只剩“没有记录”“不适用”这种空话的不做成可展开的字。
      const priorText = value => earlier && typeof value === 'string' ? value.replace(/这轮|本轮/g, '上次') : value;
      const causes = [[copy?.why, copy?.gap, D.backupFailureReason(copy?.failure_reason), retired && copy.reason].find(value => value && !emptyWord(value))].filter(Boolean).map(value => textField(priorText(value), '副本说明'))
        .concat(details.filter(line => !emptyWord(line.replace(/<[^>]*>/g, '').replace(/^[^：]*：/, ''))));
      const countReason = copy?.missing?.count, countCode = countReason?.reason_code ?? countReason;
      const lines = [image?.note, earlier && anomaly && '上次冷备结果', cold && confirmed && anomaly && hLabel, uploadNote !== label && uploadNote, waitNote !== label && waitNote, unconfirmed, cloud && D.photoReadFailure(copy),
        cloud && copy?.sent == null && copy?.total != null && `共 ${D.transferCount(copy, 'total', key)}`,
        key === 'g' && s.id === 'timeaudit' && countCode === 'not_applicable' && Number.isInteger(copy.archive_count)
          ? `${D.count(copy, 'archive_count')} 份归档` : !cloud && copy?.count != null && `${D.count(copy, 'count')} 份`,
        !cloud && (copy?.count != null || earlier) && copy?.checked_at && (!lastCheck || Date.parse(confirmedAt) !== Date.parse(copy.checked_at)) && `${earlier ? '上次核对' : '清单核对'} ${stamp(copy.checked_at).trim()}`,
        !cloud && !original && copy?.count == null && (gaps.count || receiptField('份数', copy?.missing?.count)),
        gaps.bytes,
        copy?.failed > 0 && `${cloud ? '上传失败' : '失败'} ${D.transferCount(copy, 'failed', key)}`,
        lastCheck,
        original && D.sourceSubset(copy, stamp),
        copy?.content_at && `${content} ${stamp(copy.content_at).trim()}`,
        !cloud && !original && copy?.content_at == null && (gaps.content_at || (evReady ? '副本内容是哪天的，没记下' : receiptField('副本日期', copy?.missing?.content_at))),
        !cloud && !original && copy?.content_at == null && usable?.basis === 'backup_completed' && `备份完成 ${stamp(usable.at).trim()}`,
        cloud && !(batchFailed && refresh === 'failed') && refreshLabels[refresh]];
      // 后台给了这份副本这一轮的状态（如“本轮大部分成功，有文件跳过”）就照它写、不再绿色“齐了”；没给照旧（M607）
      const told = state === 'complete' && copy?.status_text != null && sp(U.fieldText?.(copy.status_text, viewer) ?? copy.status_text).trim();
      // G、H 盘这一轮按备上、没备上的份数分了档（outcome.state，M780）：少数没备上写“大部分成功”（黄）、较多没备上写“部分成功”（橙）、全没备上才是“备份失败”（红），
      // 和计划任务同一套颜色；后台没给分档或分不出的照旧
      const o = copy?.outcome;
      // AI 使用记录的 status_text 也会带两家账本进度和补收安排，表里只取一句。
      const usageNote = (key === 'g' || cold) && s.id === 'ai_usage_ledger' && copy?.status_text;
      const usageSentences = usageNote ? sp(U.fieldText(usageNote, viewer)).split(/[。；\n]+/).map(s => s.trim()).filter(Boolean) : [];
      const compactUsage = (state, label) => {
        const failure = label === '备份失败' && U.fieldText(D.backupFailureReason(copy.failure_reason), viewer);
        const summary = failure || usageSentences[1];
        const note = [...new Set([textField(priorText(usageNote), '副本说明'), ...causes])];
        cells.set(`${s.id}:${key}`, { state, label });
        return cell(state, label, [summary !== label && priorText(summary), ...(earlier ? lines : [label === copyNotChecked && lastCheck])], `<details class="backup-note"><summary>副本说明</summary><div>${note.join('<br>')}</div></details>`);
      };
      const legacyTier = o?.state === 'warn' && /^本轮大部分成功(?:[，。]|$)/.test(told) && TIER.mostly_successful;
      const tier = !image && (key === 'g' || cold) && (told || anomaly === problem('failed')) && (TIER[o?.state] || legacyTier);
      if (tier) {
        const exactCounts = o?.exact === true && Number.isInteger(o.ok) && Number.isInteger(o.failed);
        const split = ['mostly', 'partial'].includes(tier[0]) && exactCounts;
        if (tier[0] !== 'complete') tierSeen = true;
        const tierLabel = earlier && tier[0] === 'complete' ? hLabel : tier[1];
        if (usageSentences.length > 1) return compactUsage(tier[0], tierLabel);
        const counts = split ? `${earlier ? '上次' : '这轮'}备上 ${o.ok} 份、没备上 ${o.failed} 份` : '';
        // 没备全、失败的那一档，后台给的这一轮说明（如“这轮未备份……”）也写上
        const said = !told && copy.status_text != null && priorText(sp(U.fieldText?.(copy.status_text, viewer) ?? copy.status_text).trim());
        const narrowFailure = cold && s.id === 'devconfig' && tier[0] === 'failed' && said;
        const failureNote = narrowFailure ? `<small class="backup-failure-long">${tableText(said)}</small>` : '';
        const link = narrowFailure ? `<a class="backup-narrow-detail" href="${esc(route('/live/backup/?id=devconfig#copies-section'))}">详情 ›</a>` : '';
        const note = causes.length ? `<details class="backup-note"><summary>副本说明</summary><div>${causes.join('<br>')}</div></details>` : '';
        cells.set(`${s.id}:${key}`, { state: tier[0], label: tierLabel });
        return cell(tier[0], tierLabel, [told !== tier[1] && priorText(told), !narrowFailure && said, counts, ...lines], note + link, failureNote);
      }
      const countMissing = copy?.count == null && countCode !== 'not_applicable';
      const gEvidenceOnly = key === 'g' && state === 'complete' && (refresh === 'failed' || countMissing);
      const gConfirmed = copy?.confirmed_state === 'complete' && confirmedAt;
      const evidenceLabel = gConfirmed || evReady ? '上次确认有副本' : '只核实部分副本';
      if (gEvidenceOnly) {
        if (refresh === 'failed' && !batchFailed) lines.unshift('本次核对未完成');
        if (countMissing && !receiptField('份数', countReason)) lines.unshift(countCode ? `份数：${U.fieldText(reason(countReason), viewer)}` : '没有份数记录');
      }
      // 证据说这一格有缺（如有文件跳过），不因为原状态是齐的就标绿（M382）
      const evGap = ev?.state === 'gap' && !told && !gEvidenceOnly && state === 'complete';
      const shownState = told || evGap ? 'gap' : gEvidenceOnly ? 'unknown' : state;
      if (usageSentences.length > 1) return compactUsage(shownState, (told || evGap) && state === 'complete' ? '有缺' : gEvidenceOnly ? evidenceLabel : label);
      const shownLabel = priorText(told) || (gEvidenceOnly && evidenceLabel) || (evGap && '有缺') || label;
      cells.set(`${s.id}:${key}`, { state: shownState, label: shownLabel });
      return cell(shownState, shownLabel, lines, causes.length ? `<details class="backup-note"><summary>副本说明</summary><div>${causes.join('<br>')}</div></details>` : '');
    };
    cells.clear();
    const sets = U.mergePrivateRows(byImportance((d.sets || []).filter(s => s.name)), { value: s => s.name, kind: viewer });
    const rows = sets.map(s => {
      if (s.private_count) return `<tr><td colspan="9">${U.privateSummary(s.private_count, { unit: '类资料' })}</td></tr>`;
      const state = U.status(s, { small: true, cover: d }), ps = points(d, s.id).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
      const links = ps.map(pt => `<a href="${esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}&point=${encodeURIComponent(pt.id)}`))}">${esc(pt.at ? stamp(pt.at) : '恢复点时间未登记')}</a>`);
      const restore = links.length ? links[0] + (links.length > 1 ? `<details><summary>${tableText(`共 ${links.length} 个，`)}${tableUnit('查看其余')}</summary>${links.slice(1).join('')}</details>` : '<small>共 1 个</small>') : textField(restoreText(d, s), '恢复点');
      const notes = [...new Set((d.restore || []).filter(g => g.set === s.id)
        .flatMap(g => [g.gap, !Number.isFinite(Date.parse(g.restore_sessions?.last_at)) && g.restore_sessions?.text])
        .filter(note => note && !emptyWord(note)))];
      const note = d.read_error === true ? cutoffParts(state.note).join(' · ') : state.note;
      const why = note && (s.why && note === field(s.why, '状态说明') ? explain(s.why, '备份说明') : `<small>${note}</small>`);
      const sizeAt = s.bytes == null ? '' : D.sizeEvidence(s, stamp);
      const sizeGap = D.imageBackupGaps(s).size || receiptField('大小', s.missing?.bytes);
      return `<tr data-set="${esc(s.id)}"><th scope="row"><span class="backup-name">${state.tone === 'green' ? '' : state.lamp}<a href="${esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}`))}">${U.fieldHtml(s.name, {name:'备份资料', kind:viewer, place:'title'})}&nbsp;›</a>${U.visitorLabel(s, ['$', 'name'], '这类备份资料的名称', viewer) || U.visitorRewrittenField(s, 'name', '这类备份资料的名称', viewer)}</span>${why}</th><td class="backup-location">${localPaths(s)}</td><td>${s.bytes == null ? textField(sizeGap || (s.missing?.bytes ? reason(s.missing.bytes) : U.collectionText('大小', s, null, 'bytes')), '大小') : U.nowrap(D.count(s, 'bytes', U.gb))}${sizeAt ? `<small>${tableText(sizeAt)}</small>` : ''}</td>${Object.keys(names).map(key => copyCell(s, key)).join('')}<td class="backup-restore">${restore}${notes.map(note => `<small>${textField(D.backupRestoreNote(note), '恢复说明')}</small>`).join('')}</td><td>${actionHtml(s)}</td></tr>`;
    });
    if (!rows.length) return U.html($('backup-matrix'), `<p class="pj-note">${esc(emptySets ? '没有备份资料' : missing('各类资料在各去处的副本'))}</p>`);
    // 按需更新快核（M1332）：PCConfig 的 Invoke-CoreRecoveryMaintenance.ps1:1296–1311 排除 _staging，PersonalReplica.Cold.ps1:206–213、246–252 应用到 H 冷备。
    // G 热镜像的份数由 public_dashboard_storage.py:303–318 汇总选中映射的 post_destination_files，H 盘的核对份数在同文件 1287–1307 汇总。
    const differentCounts = sets.some(({ private_count, g, h }) => !private_count && (g?.required !== false || g.retired === true) && h?.required !== false
      && Number.isFinite(g?.count) && Number.isFinite(h?.count) && g.count !== h.count);
    const history = d.task_history?.gap ? `<p class="pj-note">${textField(d.task_history.gap, '备份任务历史')}</p>` : '';
    const retired = (d.retired_drive || []).filter(row => ['devconfig', 'wechat'].includes(row.id));
    const driveDate = at => at ? new Date(at).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'long' }) : '日期未核实';
    const driveHistory = retired.length ? `<p class="pj-note">Google 云盘旧备份（不计入今天的结果）：${retired.map(row =>
      `${U.labeledHtml(row, ['$', 'name'], '停用备份的资料名', viewer, textField(row.name, '备份资料'))}（停用：${tableUnit(driveDate(row.stopped_at))}，最后成功上传：${tableUnit(driveDate(row.last_success_at))}）`
    ).join('、')}。云端是否还有副本、何时到期都不清楚。</p>` : '';
    const countScopeNote = differentCounts ? '<p class="pj-note">G、H 两盘的份数算的范围不一样：G 盘是热镜像，中转区（_staging）里还没归档的文件也一起数；H 盘冷备照规则不收中转区，另外还数了手机恢复包、留存包这些 G 盘这一格没算进来的文件。所以两边份数不一样，不等于 H 盘少备了；H 盘备没备全，看它那一格的状态。</p>' : '';
    // 资料名、本地位置和操作按比例分剩余宽度。
    const columns = [.419, .353, 0, 0, 0, 0, 0, 0, .228];
    const colgroup = columns.map(share => `<col style="--backup-col-share:${share}">`).join('');
    U.html($('backup-matrix'), `<table class="backup-grid">${caption()}<colgroup>${colgroup}</colgroup><thead><tr><th scope="col">资料名</th><th scope="col">本地位置</th><th scope="col">大小</th>${Object.entries(names).map(([key, name]) => columnHead(key, name)).join('')}<th scope="col">恢复点</th><th scope="col">操作</th></tr></thead><tbody>${rows.join('')}</tbody></table>${history}${countScopeNote}${driveHistory}`);
  }
  function summary(d, retainedTime) {
    const sets = d.sets || [], supplied = d.summary || {};
    const fullList = Array.isArray(d.sets) && (supplied.sets == null || supplied.sets === sets.length);
    const buckets = fullList ? sets.map(protection) : null;
    const fromRows = (...states) => buckets?.filter(state => states.includes(state)).length;
    const value = (key, fallback) => Object.hasOwn(supplied, key) ? supplied[key] : fallback;
    const total = value('sets', fullList ? sets.length : null), unknown = value('unknown', fromRows('unknown'));
    const unchecked = hasPhotoCounts(sets) && unknown > 0 && uncheckedNames(sets.filter(s => protection(s) === 'unknown'), unknown);
    const number = (key, n) => D.partial(supplied, key) ? (n === 0 ? '已读范围内 0' : `至少 ${n}`) : String(n);
    const retained = d.read_error === true && retainedTime;
    // Latest copy dates are described on their own cards, including when the dates cover only part of the inventory.
    const partial = d.partial?.filter(key => !['g_latest_at', 'h_latest_at'].includes(key) && !(retained && key === 'source'));
    const dataForLamp = { ...d, attention_count: 0, gray_count: retained ? 0 : d.gray_count, partial };
    const state = U.status(dataForLamp);
    headline = total == null ? offline() ? U.collectionText('资料总数', supplied, null, 'sets') : U.waitMissing(nextAt, U.fieldText(supplied.gap, viewer), failedRead) : `${number('sets', total)} 类资料`;
    U.html($('head'), state.lamp + U.head(headline, { lamp: false }));
    const legacyCategories = !d.columns && fullList && ['ready', 'waiting', 'gaps', 'unknown', 'local_only', 'single'].reduce((n, key) => Number.isFinite(supplied[key]) ? n + supplied[key] : NaN, 0) === total;
    // “在等”按类数；同一屏照片云那格按项写“在等 N 项”。有在等的就不再写“0 类在等”，免得一处说 0、一处说 19。
    const filesWaiting = [supplied.photos, ...sets.map(s => s.photos)].some(cloud => waiting(cloud).count > 0);
    const counts = [
      ['ready', value('ready', fromRows('complete')), '齐了'],
      ['waiting', value('waiting', fromRows('waiting')), '在等'],
      ['gaps', value('gaps', fromRows('gap', 'local_copy_no_cloud', 'stale')), '有备份问题'],
      ['unknown', unknown, unchecked ? '尚未证实' : '没核对成'],
      ['local_only', legacyCategories && supplied.local_only || null, '整类没传云端'],
      ['single', legacyCategories && supplied.single || null, '只有一份'],
    ].filter(([key, n]) => n != null && !(key === 'waiting' && n === 0 && filesWaiting))
      .map(([key, n, label]) => tableUnit(`${number(key, n)} 类${label}`) + (key === 'unknown' && unchecked ? esc(`（${unchecked}）`) : '')).join(' · ');
    const totals = D.backupTotals(sets.map(s => ({ ...s, name: U.fieldText?.(s.name, viewer) ?? sp(s.name) })), supplied, nextAt), photos = totals.photos;
    const local = Object.hasOwn(supplied, 'local_only') ? supplied : { local_only: fromRows('local_copy_no_cloud'), q: unknown > 0 ? 'partial' : 'ok' };
    const notices = d.read_error === true ? cutoffParts(state.note) : [state.note];
    const stateNote = [...notices, d.attention_count > 0 && `${esc(d.attention_count)} 类亮红灯或黄灯`].filter(Boolean).join(' · ');
    U.html($('note'), wrapSummary([counts, stateNote.replace(/\d+ 项读数(?:不完整|还不能确认)/g, '<span class="backup-unit">$&</span>')].filter(Boolean).join(' · '))); $('note').hidden = !counts && !stateNote;
    L.tone(hero, d); homeRead.done();
    // 先看 H 盘这一格自己的副本证据（copy_evidence，M382）：证实有就算有，证据说还不能证实就不算；旧随站包没有这个字段时照原来的判法
    const hConfirmed = copy => copy && copy.required !== false && copy.retired !== true && (copy.copy_evidence?.state === 'ready' || copy.copy_evidence?.state !== 'unknown' && (
      Object.hasOwn(copy, 'confirmed_state') || Object.hasOwn(copy, 'confirmed_at')
        ? copy.confirmed_state === 'complete' && !!copy.confirmed_at
        : !!copy.content_at && ['ready', 'complete', 'completed'].includes(copy.state)));
    const hGroup = (label, rows) => {
      const names = rows.map(s => s.name).filter(Boolean).map(name => U.fieldHtml(name, { name: '备份资料', place: 'body', kind: viewer }));
      const publicNames = names.filter(name => !name.includes('live-mark--owner') || viewer === 'owner');
      if (names.length > publicNames.length) publicNames.push(`${names.length - publicNames.length} 类${U.fieldHtml({ visibility: 'owner' }, { name: '名称', place: 'body', kind: viewer })}`);
      const title = `${rows.length} 类${label}`;
      return publicNames.length ? `<details><summary>${title}</summary><small>${publicNames.join('、')}</small></details>` : `<small>${title}</small>`;
    };
    const big = (text, known) => known ? `<b>${tableText(text)}</b>` : `<small>${esc(text)}</small>`;
    const card = (label, value, extra = '', cls = '') => `<div class="${cls}"><span>${esc(label)}</span>${value}${extra}</div>`;
    function requiredUnread() {
      // G 盘三个数各说各的（M382）：required_missing 确认没有副本，required_unconfirmed 副本这一轮没核对成，
      // required_unread 只是副本没记内容日期、照样核过有副本，不写成“没确认有副本”（M849）；没给的不写
      const t = d.summary?.targets?.g || {}, n = key => Number.isInteger(t[key]) && t[key] > 0 ? t[key] : 0;
      return [n('required_missing') && `${t.required_missing} 类确认没有副本`, n('required_unconfirmed') && `${t.required_unconfirmed} 类副本这一轮没核对成`,
        n('required_unread') && `还有 ${t.required_unread} 类副本没记是哪天的内容`].filter(Boolean).map(text => `<small>${esc(text)}</small>`).join('');
    }
    const cards = [], gUnread = requiredUnread(), hRequired = sets.filter(s => s.h?.required === true), hCopies = sets.filter(s => hConfirmed(s.h));
    if (!offline() || totals.g || gUnread) cards.push(card(`G 盘${totals.g_partial ? '已核对的最新副本' : '最新副本'}`, big(totals.g ? stamp(totals.g) : '没有副本日期记录', totals.g != null), gUnread));
    const hRunAt = d.cold_run?.at || hCopies.find(s => Date.parse(s.h.copy_success_at) === Date.parse(supplied.h_latest_at))?.h.copy_success_at;
    const media = hMedia(supplied), skipped = hSkipped(supplied);
    if (!offline() || media || skipped || hRunAt || totals.h || hRequired.length || hCopies.length) {
      const groups = fullList || sets.length ? hGroup('应备', hRequired) + hGroup('上次确认有副本', hCopies) : '';
      const latestCopy = hCopies.map(s => Date.parse(s.h.content_at)).filter(Number.isFinite).sort((a, b) => b - a)[0];
      const runTime = hRunAt && stamp(hRunAt).trim();
      const previous = d.cold_run?.at && !skipped ? `${runTime} ${d.cold_run.title || '上次冷备'}`
        : runTime && Date.parse(hRunAt) !== Date.parse(supplied.h_skipped_at) ? media || skipped ? `上次冷备 ${runTime}` : `上一轮 ${runTime} 收完`
        : latestCopy ? `已核对的副本内容日期 ${stamp(latestCopy).trim()}` : '';
      const hText = [media, skipped, previous].filter(Boolean).join(' · ');
      // 卡片标题写明这格只算哪一处、按什么计：H 盘按资料类，照片云按照片视频（M1636）
      cards.push(card('H 盘（按资料类计）', hText ? big(hText, true) : groups || offline() ? '' : `<small>${U.waitMissingHtml(nextAt, '', failedRead)}</small>`, groups));
    }
    const pending = waiting(photos), readError = d.read_error === true;
    if (!offline() || photos.sent != null || photos.total != null) {
      const pair = D.pair(photos), known = photos.sent != null && photos.total != null, items = (o, key) => D.count(o, key) + (o[key] == null ? '' : ' 项');
      const [wait, confirm] = Number.isFinite(photos.unconfirmed) ? photoWait(photos, pending) : [D.photoUploadWait(pending)];
      const counts = [pending.count == null && offline() ? '' : wait, confirm,
        photos.failed == null && offline() ? '' : `上传失败 ${photos.failed === 0 ? '0 项' : items(photos, 'failed')}`, D.photoReadFailure(photos)];
      const countText = counts.filter(Boolean).map((text, i, list) => {
        const parts = esc(text).split(/(?<=，)/);
        if (i < list.length - 1) parts[parts.length - 1] += '&nbsp;·';
        return parts.map(part => `<span class="cloud-count">${part}</span>`).join('');
      }).join(' ');
      const pairText = pair.replace(/^(至少 )?(.+)$/, (_, prefix, value) => esc(prefix || '') + tableUnit(value + (known ? ' 项' : '')));
      const scopes = [...new Set(sets.filter(s => s.photos?.required === true && s.photos.scope).map(s => U.fieldText?.(s.photos.scope, viewer) ?? sp(s.photos.scope)))];
      // 标题写这格只算什么，“已传”挪进读数，和本人批过的样子一致（BACKUPMECH1129）
      cards.push(card(scopes.length === 1 && scopes[0] ? `照片云（${scopes[0]}）` : '照片云', known ? `<b class="cloud-numbers">已传${/^至少 /.test(pair) ? '' : ' '}${pairText}</b>` : `<small>${pairText}</small>`,
        `<small>${countText}</small>${readError ? '' : gap(photos, true)}`, 'backup-cloud'));
    }
    if (!offline() || local.local_only != null) cards.push(card('有本地副本，整类没传云端', local.local_only == null ? `<small>${U.waitMissingHtml(nextAt, U.fieldText(local.gap, viewer), failedRead)}</small>` : big((local.local_only === 0 && D.partial(local, 'local_only') ? '已读范围内 0' : D.count(local, 'local_only')) + ' 类', true), unknown ? '' : gap(local)));
    // Google 账号空间：云盘、邮件和相册共用一份配额；照各自回包给，旧值带原来的测量时刻并标没刷新（PCConfig dashboard-api-contract 459、657）
    const g = d.google_drive;
    if (g && (Number.isFinite(g.free_bytes) || Number.isFinite(g.total_bytes) || viewer === 'public')) {
      const tb = n => n >= 2 ** 40 ? `${(n / 2 ** 40).toFixed(2)} TB` : `${(n / 2 ** 30).toFixed(1)} GB`;
      const at = g.observed_at || g.at, old = !!at && Number.isFinite(g.stale_after) && Date.now() - Date.parse(at) > g.stale_after * 1000;
      const value = Number.isFinite(g.free_bytes) ? big(`还剩 ${tb(g.free_bytes)}`, true) : `<small>${viewer === 'public' ? '具体容量只有本人看得到' : esc(missing())}</small>`;
      const facts = [Number.isFinite(g.total_bytes) && `共 ${tb(g.total_bytes)}`, '云盘、邮件和相册共用', at && `${old ? '没刷新，' : ''}测于 ${stamp(at)}`].filter(Boolean);
      cards.push(card('Google 账号空间', value, `<small>${esc(facts.join(' · '))}</small>`));
    }
    U.html($('backup-summary'), cards.join('') || `<p class="pj-note">${offline() ? esc(missing()) : U.waitMissingHtml(nextAt, '', failedRead)}</p>`);
    return new Set(hCopies.map(s => s.id));
  }
  function render(d, revoked = false, paused = false) {
    data = d; const unavailable = !d || inventoryUnknown(d) && !d.restore?.length;
    document.querySelector('.l2-board').hidden = unavailable && !revoked;
    $('backup-summary').hidden = $('backup-matrix').hidden = unavailable;
    hero.toggleAttribute('data-publication-revoked', unavailable && revoked);
    if (unavailable) {
      restoreRows = [];
      headline = revoked ? '备份' : offline() || paused ? missing() : U.waitMissing(nextAt, U.fieldText(d?.gap, viewer), failedRead || d?.read_error);
      const title = U.head(headline, { lamp: false });
      const status = U.status(d);
      U.html($('head'), status.lamp + title);
      U.html($('note'), wrapSummary(status.note)); $('note').hidden = !status.note; L.tone(hero, d);
      if (!revoked) homeRead.done(false);
      U.html($('coverage'), '', false);
      cells.clear();
      for (const id of ['backup-summary', 'backup-matrix', 'sets', 'rest', 'points']) U.html($(id), '', false);
      return;
    }
    const emptySets = d.summary?.sets === 0 || d.q === 'ok' && d.sets?.length === 0 && !Object.hasOwn(d.summary || {}, 'sets');
    const retainedTime = [d.source_at, d.at].find(at => Number.isFinite(Date.parse(at)));
    mergedTable(d, summary(d, retainedTime), emptySets, retainedTime);
    // 左栏：只列要留意的几类和一句为什么，其余几类一句话带过（本人 11-25 选 A，样子见 B1）
    const all = byImportance((d.sets || []).filter(s => s.name)), picked = all.filter(noticed);
    const sets = U.mergePrivateRows(picked, { value: s => s.name, kind: viewer });
    const others = all.length - picked.length, unchecked = all.filter(s => !noticed(s) && protection(s) === 'unknown');
    const hidden = Math.max(0, (d.summary?.unknown ?? 0) - all.filter(s => protection(s) === 'unknown').length);
    const uncheckedText = !picked.length || hasPhotoCounts(d.sets || [])
      ? uncheckedNames(unchecked, unchecked.length + hidden) : unchecked.length && ` ${unchecked.length} 类`;
    const restLine = picked.length ? [
      others && `其余 ${others} 类见上面大表`, uncheckedText && `其中${uncheckedText}的副本还没核实过`,
    ].filter(Boolean).join('；') : uncheckedText
      ? `现在没有出问题的；${uncheckedText}的副本还没核实过。${others ? `${others} 类见上面大表` : ''}`
      : others ? `现在没有要留意的；${others} 类见上面大表` : '';
    const limit = U.shouldFold(sets.length - 5) ? 5 : sets.length;
    const rows = all.length ? sets.slice(0, limit).map(s => setRow(s, d)) : empty(emptySets ? '没有备份资料' : missing('要留意的几类'));
    if (d.verification && !all.some(s => s.id === 'recovery-kit')) rows.push({ key: 'verification', cls: 'row row--flat', html: `<span></span><a class="row__title" href="${esc(route('/live/backup/?id=recovery-kit'))}">恢复材料校验 ›</a>` });
    U.list($('sets'), rows); U.list($('rest'), sets.slice(limit).map(s => setRow(s, d))); $('more').hidden = sets.length <= limit; U.html($('more'), `<span class="more__shut">还有 ${Math.max(sets.length - 5, 0)} 条</span><span class="more__open">收起</span> <span class="more__chev">›</span>`);
    // 恢复区最上面写最近一次恢复，各类下面列能退回的日期，末尾说明其余几类的去向。
    const kindText = kind => kind === 'system' ? '整机恢复' : '文件恢复';
    const groups = byImportance((d.restore || []).filter(g => g.points?.length || g.restore_sessions?.last_at), g => g.set);
    const lastRestore = g => [[g.restore_sessions?.last_at, g.restore_sessions?.kind || g.kind, g.restore_sessions?.text], ...(g.points || []).map(pt => [pt.restored_at, g.kind])]
      .filter(([at]) => Number.isFinite(Date.parse(at))).sort((a, b) => Date.parse(b[0]) - Date.parse(a[0]))[0];
    const latest = groups.map(g => [g, lastRestore(g)]).filter(([, r]) => r).sort((a, b) => Date.parse(b[1][0]) - Date.parse(a[1][0]))[0];
    const fromImage = latest?.[0].set === 'system_images' && latest[1][1] === 'files';
    const setName = g => (d.sets || []).find(s => s.id === g.set)?.name ?? g.name;
    const nameHtml = (g, place) => U.fieldHtml(setName(g) || kindText(g.kind) + '点', { name: '备份资料', place, kind: viewer });
    const restored = [];
    if (groups.length) {
      const [g, r] = latest || [], said = r?.[2] && plain(r[2]);
      const what = r ? `<b class="backup-latest__date">${esc(stamp(r[0]).trim())}</b> · ${fromImage ? '系统盘镜像的文件恢复操作' : `${nameHtml(g, 'body')} · ${kindText(r[1])}`}` : '没有恢复过的记录';
      const raw = !fromImage && r?.[2] ? `<p class="row__sub">${said ? esc(said) : U.fieldHtml(r[2], { name: '恢复说明', kind: viewer })}</p>` : '';
      restored.push({ key: 'restore-latest', cls: 'row row--flat backup-latest', html: `<span></span><div class="row__text"><p class="row__main">最近一次恢复：<span class="row__meta">${what}</span></p>${raw}</div>` });
    }
    for (const g of groups) {
      // 和详情页一样新的在前（M419）
      const newest = U.mergePrivateRows([...(g.points || [])].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)), { value: pt => pt.scope || pt, kind: viewer });
      // 说明只剩“最近一次记录于 …”的（后台标了这条记录旧了），写在它自己那一行下面：“旧了 · 最近一次记录于 …”，不并到栏底；这样的一条不收进“展开”，一眼看得到是哪条旧了
      const oldNote = (item, shown) => U.isCutoffNote(item?.gap) ? `<small class="backup-old">旧了${shown && U.sameCutoffNote(item.gap, `数据截至 ${shown}`) ? '' : ` · ${esc(sp(item.gap).replace(/[。.]$/, ''))}`}</small>` : '';
      let folded = 0;
      const dates = newest.map((pt, i) => { const old = !pt.private_count && oldNote(pt, pt.at && (U.date(pt.at) === U.date(Date.now()) ? U.time(pt.at) : stamp(pt.at).trim())), more = i && !old; if (more) folded++; return `<li${more ? ' data-more' : ''}>${pt.private_count ? U.privateSummary(pt.private_count)
        : `<span class="backup-can">能退回</span> <a href="${esc(route(`/live/backup/?id=${encodeURIComponent(g.set)}&point=${encodeURIComponent(pt.id)}`))}">${esc(pt.at ? stamp(pt.at).trim() : '恢复点时间未登记')}</a>${old}`}</li>`; }).join('');
      // 恢复点覆盖的范围和类名不一样时（如系统盘整盘镜像：Windows 系统和选定电脑配置）照旧写一句“范围：…”，同一类只写一次
      const scopes = [...new Set((g.points || []).map(pt => pt.scope).filter(scope => scope && sp(U.fieldText(scope, viewer)) !== sp(U.fieldText(setName(g), viewer))).map(scope => U.fieldHtml(scope, { name: '备份范围', place: 'body', kind: viewer })))];
      const own = lastRestore(g), from = g.points?.map(pt => pt.history_from).filter(Boolean).sort()[0];
      // Veeam 的文件恢复会话只说明系统镜像这类，其他类别沿用自己的恢复证据。
      const line = own ? (latest?.[0] === g ? '' : `最近一次${kindText(own[1])} ${esc(stamp(own[0]).trim())}`) : from ? `从 ${esc(U.date(from))} 起没有恢复过` : latest && !fromImage ? '没有恢复过的记录' : '';
      const stale = ['g', 'h'].some(k => cellOf(g.set, k)?.state === 'stale') ? '<span class="tag backup-tag-stale">副本旧了</span>' : '';
      const toggle = U.shouldFold(folded) ? `<button class="more backup-toggle" type="button" aria-expanded="false"><span class="more__shut">展开（还有 ${folded} 条）</span><span class="more__open">收起</span> <span class="more__chev" aria-hidden="true">›</span></button>` : '';
      const ownNote = line && own?.[2] && U.fieldHtml(D.backupRestoreNote(own[2]), { name: '恢复说明', kind: viewer });
      const subs = [scopes.length && `范围：${scopes.join('、')}`, line, ownNote, oldNote(g)].filter(Boolean).map(text => `<p class="row__sub">${text}</p>`).join('');
      const lines = 2 + (toggle ? 1 + newest.length - folded : newest.length) + (subs.match(/<p\b/g) || []).length;
      restored.push({ key: `restore:${g.set}:${g.kind}`, cls: 'row row--flat backup-group', lines, folds: Boolean(toggle), html: `<span></span><div class="row__text"><p class="row__main backup-group__head"><a class="row__title" href="${esc(route(`/live/backup/?id=${encodeURIComponent(g.set)}`))}">${nameHtml(g, 'title')}</a>${U.visitorLabel((d.sets || []).find(s => s.id === g.set) || g, ['$', 'name'], '恢复点所属资料的名称', viewer)}<span class="row__meta">${kindText(g.kind)}点</span>${stale}</p>${dates ? `<ul class="backup-dates">${dates}</ul>` : ''}${subs}${toggle}</div>` });
    }
    if (groups.length) {
      const without = (d.sets || []).filter(s => s.name && !groups.some(g => g.set === s.id && g.points?.length)).length;
      // 栏底只并写别的恢复说明：“最近一次记录于 …”已写在各自那一行；“没有恢复记录”最上面已经说了
      const seen = new Set(), notes = groups.flatMap(g => [g.gap, ...(g.points || []).map(pt => pt.gap)]).filter(text => text && !emptyWord(text) && !U.isCutoffNote(text) && !/^没有恢复(?:过的)?记录[。.]?$/.test(sp(U.fieldText(text, viewer))))
        .map(text => plain(text) ? esc(plain(text)) : U.fieldHtml(text, { name: '恢复说明', kind: viewer })).filter(html => !seen.has(html) && seen.add(html));
      if (without || notes.length) restored.push({ key: 'restore-rest', cls: 'row row--flat row--empty backup-rest', html: `<span></span><div class="row__text">${without ? `<p class="row__sub">其余 ${without} 类的恢复点情况见上面总表。</p>` : ''}${notes.length ? `<p class="row__sub">${notes.map(note => note.replace(/[。.]$/, '')).join('；')}。</p>` : ''}</div>` });
    }
    restoreRows = restored.length ? restored : empty(restoreText(d));
    layoutRestorePoints();
    const coverage = [d.coverage?.local_note, d.columns?.local?.note].some(note => note && sp(note) === sp(d.coverage)) ? '' : U.fieldHtml(d.coverage, { name: '备份范围', place: 'body', kind: viewer });
    const foot = [esc(restLine), coverage].filter(Boolean).join('<br>');
    U.html($('coverage'), foot); $('coverage').hidden = !foot;
    if (!lit) { lit = true; L.lightUp([hero, $('backup-matrix'), $('sets'), $('points')]); }
    // 表格和恢复点到齐后再落一次，避免打开链接时停在未填满的表格位置。
    landRestore();
    U.land({ keepOnBack: true });
  }
  window.Live.watch('backups', null, { phase(s) { if (s.data == null && !s.meta?.publicationRevoked) { homeRead.set(s); detailReads.forEach(r => r.set(s)); } },
    data(d, meta) {
      const publicNow = viewer !== 'public' && meta.viewer.kind === 'public';
      if (viewer === meta.viewer.kind && !meta.withdrawn && !meta.publicationRevoked && data && !inventoryUnknown(data) && inventoryUnknown(d) && !d?.restore?.length) return;
      viewer = meta.viewer.kind; nextAt = meta.nextAt; failedRead = meta.readFailed;
      if (publicNow) for (const id of ['sets', 'rest', 'points']) $(id).replaceChildren();
      if (data && !publicNow) U.anchor(() => render(d, meta.publicationRevoked)); else render(d, meta.publicationRevoked);
      if (d) detailReads.forEach(r => r.done());
    }, link(s) { const changed = disconnected !== s.offline; nextAt = s.nextAt; failedRead = s.readFailed; disconnected = s.offline; bar?.set(s); L.offline(s.offline);
      if (s.publicPaused) render(null, false, true);
      else if (s.data == null && (!s.offline && [404, 503].includes(s.meta?.status) || s.phase === 'none')) {
        detailReads.forEach(r => r.set(s)); render(null, s.meta?.publicationRevoked);
        if (s.meta?.publicationRevoked) homeRead.set(s);
      }
      else if (s.data && (changed || data == null)) render(s.data);
    } });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
