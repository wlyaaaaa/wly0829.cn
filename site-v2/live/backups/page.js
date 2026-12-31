// 备份：按大类看全局，按成员查异常；内容时间、核对时间和恢复点各看自己的记录。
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
  const protection = s => s.protection ?? D.protection(s);
  const hasBackupProblem = state => ['gap', 'local_copy_no_cloud', 'stale'].includes(state);
  const TIER = { success: ['complete', '齐了'], mostly_successful: ['mostly', '大部分成功'], partial_success: ['partial', '部分成功'], failed: ['failed', '备份失败'] };
  // 旧回包按与 data.groups 相同的顺序归组。未登记的成员也必须进总表。
  const legacy = [
    ['password_center_recovery_sets', '密码中心恢复副本'], ['personal_data', '个人资料'], ['personal_media', '照片视频音乐录音'],
    ['wechat', '微信聊天记录'], ['documents_and_local_saves', '文档和本地存档'], ['timeaudit', '电脑使用记录'],
    ['ai_usage_ledger', 'AI 使用记录'], ['codex_conversations', 'Codex 对话'], ['clipboard_history', '剪贴板记录'],
    ['recovery_kit', '电脑恢复套件', ['recovery-kit', 'core_recovery_context', 'software_environment']],
    ['devconfig', '开发配置'], ['system_images', '系统盘整盘镜像'], ['local_toolbox', '本地工具', ['local_toolbox', 'aida64']],
    ['downloads_personal_data', '下载和安装包'], ['g_projects', '历史项目', null, 'cold_archive'],
    ['ai_memory_archive', 'AI 历史记忆', ['codex_memory', 'other_ai_memory'], 'cold_archive'],
    ['g_software', '离线安装包与固件', null, 'cold_archive'],
  ].map(([id, name, ids, lifecycle = 'active']) => ({ id, name, member_ids: ids || [id], lifecycle }));
  function groupSets(d) {
    const remaining = new Map((d.sets || []).map(s => [s.id, s])), groups = [];
    for (const group of d.groups?.length ? d.groups : legacy) {
      const members = group.member_ids.map(id => remaining.get(id)).filter(Boolean);
      if (!members.length) continue;
      members.forEach(s => remaining.delete(s.id));
      groups.push({ ...group, members, cold: group.lifecycle === 'cold_archive' });
    }
    for (const s of remaining.values()) groups.push({ id: s.id, name: s.name || s.id, members: [s] });
    return groups;
  }
  const retiredG = s => s.g?.retired === true || s.id === 'codex_memory' && s.g?.state === 'disabled';
  const keptWechat = s => s.id === 'wechat' && s.h?.receipt_status === 'retained_previous';
  const detail = s => esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}`));
  const label = (s, name = s.name || s.id) => U.fieldHtml(U.privateField(s.name) || s.name?.visibility === 'pending' ? s.name : name,
    { name: '备份资料', place: 'title', kind: viewer });
  const nameTag = s => U.visitorLabel(s, ['$', 'name'], '这类备份资料的名称', viewer) || U.visitorRewrittenField(s, 'name', '这类备份资料的名称', viewer);
  const groupName = g => g.members.length === 1 ? label(g.members[0], g.name) : U.fieldHtml(g.name, {name:'资料名', kind:viewer});
  // 同一份单格结论供大类、头图和恢复点使用。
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
  const detailReads = [U.reading($('attention'), { ghost: U.ghost.rows(4), name: '各类备份副本', retry: true }),
    U.reading($('restore'), { ghost: U.ghost.rows(3), name: '恢复点和最近一次恢复', slow: false, retry: true })];
  const bar = U.topbar({ ask: () => `请看实况备份：${headline || U.collectionText()}。请说明现在的情况。` });
  L.add(hero); document.querySelector('[data-back]').href = route('/live/#backups');
  // 恢复点类别的“展开／收起”：状态记在按钮的 aria-expanded 上，刷新重画时保留
  $('points').addEventListener('click', e => {
    const btn = e.target.closest('.backup-toggle');
    if (!btn) return;
    const open = btn.getAttribute('aria-expanded') === 'true';
    const set = () => btn.setAttribute('aria-expanded', String(!open));
    if (open) U.anchorFold(btn, set); else set();
  });
  const widePoints = matchMedia('(min-width: 1440px)'), twoPoints = matchMedia('(min-width: 800px)');
  const openPoints = () => [...$('points').querySelectorAll('.backup-toggle[aria-expanded="true"]')].map(btn => btn.closest('.backup-group').dataset.key);
  const matrixDetails = () => new Map([...$('backup-matrix').querySelectorAll('tr[data-set] details')].map(el => {
    const cell = el.closest('td,th'), key = el.closest('tr').dataset.set;
    return [JSON.stringify([key, cell.cellIndex, el.className, [...cell.querySelectorAll('details')].indexOf(el)]), el];
  }));
  let resume = U.rememberList(() => ({ viewer, points: openPoints(),
    details: [...matrixDetails()].filter(([, el]) => el.open).map(([key]) => key) }));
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
    const opened = new Set(resume?.viewer === viewer ? resume.points : openPoints());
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
  const hMedia = item => ({ offline: '未接入', locked: '已锁定' })[item?.h_media || item?.state] || '';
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
  const waiting = cloud => { const values = ['waiting', 'stable'].map(k => cloud?.[k]).filter(n => n != null); return { target: cloud?.target, count: values.length ? values.reduce((sum, n) => sum + n, 0) : null, q: values.length < 2 || D.partial(cloud, 'waiting') || D.partial(cloud, 'stable') ? 'partial' : 'ok' }; };
  const photoWait = (cloud, pending) => [
    D.photoQueue(cloud, pending) || (pending.count === 0 && !D.partial(pending, 'count') ? '没有在等上传的'
      : pending.count != null ? `${D.count(pending, 'count')} 项在等上传` : D.photoUploadWait(pending)),
    cloud.unconfirmed > 0 && `${cloud.unconfirmed} 项已上传、等下次备份核对`,
  ].filter(Boolean);
  const gap = (item, keepWords = false) => {
    if (item?.q !== 'partial' || !item.gap || offline() && /还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|未读/.test(item.gap)) return '';
    const note = U.fieldHtml(item.gap, { name: '备份说明', place: 'body', kind: viewer });
    return `<small>${keepWords && note === esc(item.gap) ? tableText(item.gap) : note}</small>`;
  };
  const actionHtml = s => {
    const list = [...(s.actions || [])];
    if (!list.some(a => a.intent === 'ask' || a.label === '问情况')) list.push({ kind: 'copy', label: '问情况', intent: 'ask' });
    return U.actions(s, list).replace(/<(button|a)\b([^>]*data-(?:act|open)="(\d+)"[^>]*)>/g, (tag, kind, attrs, i) => list[i].kind === 'open' || /^(我办完了|不办了|晚点提醒|在电脑上打开|打开对话|打开汇报|Grafana)/.test(list[i].label || '') ? `<${kind}${attrs} data-needs-pc>` : tag);
  };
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
  const dot = tone => `<span class="lamp lamp--sm" data-tone="${tone}" aria-hidden="true"></span>`;
  function qualify(group, s, d) {
    const issues = [], waits = [], offlineH = hMedia(s.h) || hMedia(d.summary);
    let red = false, pendingH = false, fault = false;
    for (const [key, where] of Object.entries(names)) {
      const c = cellOf(s.id, key), copy = s[key];
      if (!c || ['none', 'retired'].includes(c.state) || key === 'local' && !copy) continue;
      const skipped = key === 'h' && (offlineH || hSkipped(copy) || hSkipped(d.summary));
      if (c.state === 'waiting') waits.push(where);
      if (skipped && c.state === 'unknown') pendingH = true;
      if (!BAD.includes(c.state) && (skipped || c.state !== 'unknown')) continue;
      fault ||= BAD.includes(c.state);
      const failed = c.state === 'failed' || /失败/.test(c.label);
      red ||= failed;
      const o = copy?.outcome, missed = o?.exact && o.failed > 0 ? `，${o.failed} ${c.unit || '份'}没备上` : '';
      const reason = (key === 'photos' && c.state === 'unknown' && copy?.status_text) || copy?.why || D.backupFailureReason(copy?.failure_reason) || copy?.gap || (failed && copy?.status_text);
      const streak = failed && copy?.failure_streak > 1 && !reason ? `，连续 ${copy.failure_streak} 次` : '';
      const when = c.state === 'stale' && copy?.content_at ? `，停在 ${stamp(copy.content_at)}` : '';
      const problem = c.state === 'unknown' && c.label === '上次确认有副本' ? `${copyNotChecked}（${c.label}）` : c.label;
      const extra = reason && !emptyWord(reason) && !sp(problem).includes(sp(U.fieldText(reason, viewer))) ? U.fieldHtml(reason, {name:'副本说明', kind:viewer}) : '';
      const note = extra ? copy?.fileNotes ? `，${extra}` : `（${extra}）` : '';
      const place = key === 'photos' && copy?.provider_name || where;
      const prefix = !skipped && problem.includes(place) ? '' : place;
      const report = c.skippedFiles ? copy.fileNotes.summary + missed + streak + when
        : problem + missed + streak + when + (copy?.fileNotes ? ` · ${copy.fileNotes.summary}` : '');
      issues.push(esc(`${prefix}${skipped ? '上次记录：' : ''}${report}`) + note);
    }
    const state = protection(s), waiting = pendingH || waits.length > 0 || state === 'waiting' || group.waiting_member_ids?.includes(s.id);
    const retired = s.id === 'codex_memory' && retiredG(s) && ['complete','ready'].includes(s.h?.state) && !issues.length;
    const flagged = group.problem_member_ids?.includes(s.id) || group.members.length === 1 && ['failed','gap','stale','unknown'].includes(group.q);
    const unverified = ['unknown','partial','stale','gap','failed'].includes(s.q) || state === 'unknown';
    if (!issues.length && !retired && !pendingH && (flagged || hasBackupProblem(state) || state === 'single' || !waiting && unverified && !offlineH)) {
      const fallback = { single: '只有一份', local_copy_no_cloud: '云端还没有副本', stale: '副本旧了', gap: '副本有缺' };
      issues.push(U.fieldHtml(s.why || s.gap || fallback[state] || '副本尚未核实', {name:'备份说明', kind:viewer}));
      fault = hasBackupProblem(state) || state === 'single' || s.q === 'failed' || group.q === 'failed';
      red ||= fault && (s.q === 'failed' || s.level === 'red');
    }
    return { s, fault, reason: issues.join('；'), tone: red ? 'red' : issues.length ? 'amber' : '', waiting, waits, pendingH };
  }
  const disclose = (face, body, cls = '') => body ? `<details class="backup-info"><summary${cls ? ` class="${cls}"` : ''}>${face}</summary>${body}</details>` : face;
  function photoCounts(cloud) {
    return [cloud.waiting > 0 && `${D.count(cloud, 'waiting')} 排队`, cloud.stable > 0 && `${D.count(cloud, 'stable')} 等稳定`,
      cloud.unconfirmed > 0 && `${cloud.unconfirmed} 等核对`, cloud.external_unreadable > 0 && `${cloud.external_unreadable} 读不到`,
      cloud.failed > 0 && `上传失败 ${D.count(cloud,'failed')} 项`].filter(Boolean).join(' · ');
  }
  const photoTag = (cloud, state, label) => tableText(`${cloud?.provider_name || '照片云'} · ${BAD.includes(state) || state === 'unknown' ? label : photoCounts(cloud) || label}`);
  const toggle = (id, text, expanded = '') => `<button type="button" class="more backup-disclosure" aria-controls="backup-${esc(id)}"><span class="more__chev" aria-hidden="true">▸</span><span class="more__shut">${text}</span>${expanded ? `<span class="more__open">${expanded}</span>` : ''}</button>`;
  const fold = (id, content) => `<div id="backup-${esc(id)}" class="fold"><div>${content}</div></div>`;
  function showMatrix(html, autoOpen) {
    const root = $('backup-matrix');
    if (root._html === html) return;
    const opened = new Set([...root.querySelectorAll('.fold.is-open')].map(el => el.id));
    const sheet = document.createElement('div');
    U.html(sheet, html, false);
    root.replaceChildren(...sheet.childNodes);
    root._html = html;
    for (const button of root.querySelectorAll('.backup-disclosure')) {
      const box = $(button.getAttribute('aria-controls'));
      U.fold(button, box, null, true);
      if (opened.has(box.id) || autoOpen.has(box.id)) box._liveOpen();
    }
  }
  function mergedTable(d, groups, confirmedH, emptySets, retainedTime) {
    const field = (value, name) => U.fieldHtml(value, { name, place: 'body', kind: viewer });
    const textField = (value, name) => {
      const html = field(value, name), text = U.fieldText(value, viewer);
      return html === esc(text) ? tableText(text) : html;
    };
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
    const caption = () => batchNote || localCaption ? `<caption class="pj-note">${batchNote}${localCaption}</caption>` : '';
    const tierNote = () => tierSeen ? '<p class="pj-note">G、H 盘各按最近一次备上多少分档：没备上的不超过一半写“大部分成功”，超过一半写“部分成功”，一份也没备上才写“备份失败”。份数没数全时照备份程序报的档位写，比例说不准；一点结果都没收到的，不算失败。</p>' : '';
    const refreshLabels = { read: '本次已核对清单', failed: '清单核对失败', not_recorded: '没有核对记录', not_applicable: '本次无需核对清单' };
    const columnHead = (key, name) => {
      const { observed_at, refresh_counts } = d.columns?.[key] || {};
      const media = key === 'h' && hMedia(d.summary), skipped = key === 'h' && hSkipped(d.summary);
      const reads = Object.entries({ read: '有记录', failed: '核对失败', not_recorded: skipped ? '本轮未核对' : '没登记', not_applicable: '不适用' })
        .filter(([state]) => refresh_counts?.[state] > 0).map(([state, label]) => `${refresh_counts[state]} 类${label}`);
      // 核对时刻和各类计数排成一行小字，窄列里自然折行，不再一项一行（M1636）
      const parts = [media, skipped, reads.length && !media && (!skipped || refresh_counts.read) && !batchFailed && observed_at && `${stamp(observed_at).trim()} 核对`, ...reads].filter(Boolean);
      return `<th scope="col">${disclose(esc(name) + (media ? ` · ${media}` : ''), parts.length ? `<small>${parts.map(tableText).join(' · ')}</small>` : '')}</th>`;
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
      return paths.length < 2 ? entry(paths[0]) : `${entry(paths[0])}<details class="backup-paths"><summary>另 ${paths.length - 1} 个</summary>${paths.slice(1).map(entry).join('<br>')}</details>`;
    };
    const copyCell = (s, key) => {
      const copy = s[key], retired = key === 'g' && retiredG(s);
      const cloud = key === 'photos', original = key === 'local', cold = key === 'h';
      const earlier = cold && (hMedia(copy) || hMedia(d.summary) || hSkipped(copy) || hSkipped(d.summary));
      // G、H 盘和云端各格自己的副本证据（copy_evidence，M382）：只看同一去处的，不拿 H 盘的证据说 G 盘有副本；
      // latest_usable.basis=backup_completed 是备份完成的时刻，不当内容日期；旧随站包没有这个字段时照原来的判法
      const ev = !original ? copy?.copy_evidence : null, evReady = ev?.state === 'ready';
      const usable = ev?.latest_usable?.place === key && Number.isFinite(Date.parse(ev.latest_usable.at)) ? ev.latest_usable : null;
      // count 和 archive_count 是两种数量。前者按这一格清单的口径读，后者才是保留的归档数。
      const archives = Number.isInteger(copy?.archive_count);
      const unit = ({ archive_payload_files: '个包内文件', verified_chain_files: '个镜像链文件',
        verified_managed_logical_files: '个受管文件' })[copy?.count_basis]
        || (archives || cold && ['devconfig', 'timeaudit'].includes(s.id) || s.id === 'wechat' && (key === 'g' || cold) ? '个受管文件' : '份');
      const countLabel = unit === '份' ? '份数' : '文件数';
      const cell = (state, label, lines = [], details = '', skippedFiles = false, coverage = '') => {
        const short = { '已确认有原件': '已确认', '上次确认有副本': '上次确认', '只核实部分副本': '部分核实',
          '不适用：以 G 盘那份为准': '以 G 盘为准', '不适用：历史存档只放在 G 盘': '仅存档', '不适用：按系统清单现生成': '按清单生成' };
        cells.set(`${s.id}:${key}`, { state, label, short: short[label], unit, skippedFiles });
        const count = key === 'g' && state === 'complete' && label === '齐了' && copy?.count > 1 && copy.count < 100 ? ` ${D.count(copy, 'count')}${unit}` : '';
        const text = cloud ? photoTag(copy, state, label) : tableText((short[label] || label) + count);
        const info = [short[label] && label, ...lines].filter(Boolean).map(text => `<small>${tableText(text)}</small>`).join('') + details;
        const countNote = copy?.fileNotes ? `<small>${esc(copy.fileNotes.count)}</small>` : '';
        const coverageNote = coverage ? `<small>${tableText(coverage)}</small>` : '';
        const tag = cloud ? 'div' : 'td';
        return `<${tag} data-copy="${key}" data-state="${state}">${disclose(`<b>${text}</b>${countNote}${coverageNote}`, info)}</${tag}>`;
      };
      if (!retired && (copy?.required === false || cold && U.coldCopyState(copy) === 'none' || original && copy?.original_state === 'not_applicable')) return cell('none', notApplicableLabel(s, key));
      const current = cold ? U.coldCopyState(copy) : copy?.state, complete = ['ready', 'complete', 'completed'], queued = ['waiting', 'queued', 'stable'];
      const problem = state => ({
        failed: cloud ? '上传失败' : original ? '原件读取失败' : '备份失败',
        missing: original ? '已确认原件缺失' : '已确认没有副本',
        gap: '副本有缺', stale: original ? '原件记录已过期' : '副本旧了', partial: original ? '只核实部分原件' : '只核实部分副本',
      })[state];
      const photoCounts = cloud && Number.isFinite(copy?.unconfirmed);
      const awaitingConfirmation = cloud && D.cloudPending(copy);
      const usage = (key === 'g' || cold) && s.id === 'ai_usage_ledger';
      const failed = copy?.failed > 0 && !['missing', 'stale'].includes(current) || !cold && copy?.error || copy?.outcome?.state === 'failed'
        || usage && (copy?.failure_reason || copy?.outcome?.failed > 0);
      const anomaly = problem(failed ? 'failed' : awaitingConfirmation ? '' : current);
      const refresh = batchFailed && !retainedAt ? 'failed' : copy?.refresh_state ?? (s.read_error === true ? 'failed' : '');
      const prior = refresh === 'failed' || refresh === 'not_recorded' || refresh === 'not_applicable';
      const originalConfirmed = original && (copy?.original_state ?? (current === 'ready' ? 'confirmed' : 'unverified')) === 'confirmed';
      const legacyCloud = cloud && copy && !Object.hasOwn(copy, 'confirmed_state') && !Object.hasOwn(copy, 'confirmed_at');
      const confirmedAt = legacyCloud ? copy.checked_at : copy?.confirmed_at;
      const historical = cloud && (copy?.confirmed_state ?? (legacyCloud && (confirmedAt || copy.content_at || batchFailed && retainedAt) ? current : null));
      const confirmed = cold ? confirmedH.has(s.id) : complete.includes(historical);
      const showConfirmation = cold ? confirmed : cloud ? historical && historical !== 'unknown'
        : key === 'g' && copy?.confirmed_state === 'complete' && (copy.count == null || stamp(copy.checked_at) !== stamp(confirmedAt));
      const historicalProblem = prior && !(awaitingConfirmation && historical === 'partial') && problem(historical), currentState = current === 'stale' ? 'stale' : anomaly ? 'gap' : '';
      const pending = cloud ? waiting(copy) : null, inQueue = cloud && (ev?.state === 'transferring' || pending.count > 0 || queued.includes(current) || prior && queued.includes(historical));
      const knownCloud = cloud && (evReady || confirmed || !prior && complete.includes(current));
      const knownState = originalConfirmed || cold && confirmed || knownCloud ? 'complete' : '';
      const state = retired ? 'retired' : currentState || (ev?.state === 'gap' ? 'gap' : '') || (historicalProblem ? (historical === 'stale' ? 'stale' : 'gap') : '')
        || (awaitingConfirmation ? 'unknown' : inQueue ? 'waiting' : knownState)
        || (key === 'g' && (evReady ? 'complete' : ev?.state === 'unknown' ? 'unknown' : ''))
        || (original || cold ? 'unknown' : D.copyState(copy));
      const uploads = cloud && copy?.sent != null ? `已传 ${copy.total != null ? D.pair(copy, key) : D.transferCount(copy, 'sent', key)}` : '';
      const uploadNote = cloud && confirmed && (prior || anomaly) ? `上次确认${uploads || '已传齐'}` : uploads;
      const waitNote = !photoCounts && inQueue && pending.count > 0 ? `${prior ? '上次还有 ' : ''}${D.photoUploadWait(pending)}` : '';
      const unconfirmed = photoCounts ? photoWait(copy, pending).join(' · ') : cloud && copy?.sent != null && copy.total > copy.sent && !copy.failed && current !== 'failed' && !waitNote
        && !D.partial(copy, 'sent') && !D.partial(copy, 'total') ? `尚未确认上传 ${copy.total - copy.sent} ${D.transferUnit(copy.target || key)}` : '';
      // 当前副本没核对成时，上次核对的时刻仍照实显示。
      const hLabel = confirmed ? '上次确认有副本' : earlier ? '副本尚未核实' : '副本待确认';
      const image = D.imageBackupResult(s.id, key, copy, stamp), gaps = key === 'g' ? D.imageBackupGaps(s) : {};
      const label = retired ? 'G 盘已停用，保留旧副本' : image?.label || anomaly || (original ? (originalConfirmed ? '已确认有原件' : '没核实原件')
        : cold ? (state === 'gap' ? '副本有缺' : hLabel) : (historicalProblem && `上次记录：${historicalProblem}`)
          || (cloud && ev?.state === 'gap' && '副本有缺') || (awaitingConfirmation && '副本待确认') || waitNote || uploadNote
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
      if (copy?.fileNotes) {
        for (const value of [copy.gap, D.backupFailureReason(copy.failure_reason)]) {
          if (!value || emptyWord(value) || U.fieldText(copy.why, viewer).includes(U.fieldText(value, viewer))) continue;
          const line = textField(priorText(value), '副本说明');
          if (!causes.includes(line)) causes.push(line);
        }
        causes.push(copy.fileNotes.slot);
      }
      const countReason = copy?.missing?.count, countCode = countReason?.reason_code ?? countReason;
      const lines = [image?.note, awaitingConfirmation && U.fieldText(copy.status_text, viewer),
        s.id === 'devconfig' && key === 'g' && U.fieldText(copy?.status_note, viewer), earlier && anomaly && '上次冷备结果', cold && confirmed && anomaly && hLabel, uploadNote !== label && uploadNote, waitNote !== label && waitNote, unconfirmed, cloud && D.photoReadFailure(copy),
        cloud && copy?.sent == null && copy?.total != null && `共 ${D.transferCount(copy, 'total', key)}`,
        archives && `保留 ${D.count(copy, 'archive_count')} 份归档`,
        !cloud && copy?.count != null && `${D.count(copy, 'count')} ${unit}`,
        !cloud && (copy?.count != null || earlier) && copy?.checked_at && (!lastCheck || Date.parse(confirmedAt) !== Date.parse(copy.checked_at)) && `${earlier ? '上次核对' : '清单核对'} ${stamp(copy.checked_at).trim()}`,
        !cloud && !original && copy?.count == null && (gaps.count || receiptField(countLabel, copy?.missing?.count)),
        gaps.bytes,
        copy?.failed > 0 && `${cloud ? '上传失败' : '失败'} ${D.transferCount(copy, 'failed', key)}`,
        lastCheck,
        original && D.sourceSubset(copy, stamp),
        copy?.content_at && `${content} ${stamp(copy.content_at).trim()}`,
        !cloud && !original && copy?.content_at == null && (gaps.content_at || (evReady ? '副本内容是哪天的，没记下' : receiptField('副本日期', copy?.missing?.content_at))),
        !cloud && !original && copy?.content_at == null && usable?.basis === 'backup_completed' && `备份完成 ${stamp(usable.at).trim()}`,
        cloud && !(batchFailed && refresh === 'failed') && refreshLabels[refresh]];
      // 旧回包可能只用状态句说明跳过文件。账本的收集进度另列，不能据此推断副本有缺。
      const told = state === 'complete' && copy?.status_text != null && sp(U.fieldText?.(copy.status_text, viewer) ?? copy.status_text).trim();
      // G、H 盘这一轮按备上、没备上的份数分了档（outcome.state，M780）：少数没备上写“大部分成功”（黄）、较多没备上写“部分成功”（橙）、全没备上才是“备份失败”（红），
      // 和计划任务同一套颜色；后台没给分档或分不出的照旧
      const o = copy?.outcome;
      // AI 使用记录的 status_text 也会带两家账本进度和补收安排，表里只取一句。
      const usageNote = usage && copy?.status_text;
      const usageSentences = usageNote ? sp(U.fieldText(usageNote, viewer)).split(/[。；\n]+/).map(s => s.trim()).filter(Boolean) : [];
      const compactUsage = (state, label) => {
        const failure = label === '备份失败' && U.fieldText(D.backupFailureReason(copy.failure_reason), viewer);
        const summary = failure || usageSentences[1] || usageSentences[0];
        const note = [...new Set([textField(priorText(usageNote), '副本说明'), ...causes])];
        const details = `<details class="backup-note"><summary>副本说明</summary><div>${note.join('<br>')}</div></details>`;
        if (state === 'complete') return cell(state, label, lines, details, false, priorText(summary));
        return cell(state, label, [summary !== label && priorText(summary), ...(earlier ? lines : [label === copyNotChecked && lastCheck])], details);
      };
      const legacyTier = o?.state === 'warn' && /^本轮大部分成功(?:[，。]|$)/.test(told) && TIER.mostly_successful;
      const skippedFiles = copy?.fileNotes && !copy.source_removals_only;
      const useOutcome = o?.state !== 'success' || !skippedFiles && state === 'complete' && told;
      const tier = !image && !retired && (key === 'g' || cold) && useOutcome && (TIER[o?.state] || legacyTier);
      // 收集进度单列。账本副本有核对依据时，不把待收说明当成漏备文件。
      if (usageNote && state === 'complete' && !skippedFiles && (!tier || tier[0] === 'complete'))
        return compactUsage('complete', earlier ? hLabel : '副本齐了');
      if (tier) {
        const exactCounts = o?.exact === true && Number.isInteger(o.ok) && Number.isInteger(o.failed);
        const split = ['mostly', 'partial'].includes(tier[0]) && exactCounts;
        if (tier[0] !== 'complete') tierSeen = true;
        const tierLabel = earlier && tier[0] === 'complete' ? hLabel : tier[1];
        if (usageSentences.length > 1) return compactUsage(tier[0], tierLabel);
        const counts = split ? `${earlier ? '上次' : '这轮'}备上 ${o.ok} ${unit}、没备上 ${o.failed} ${unit}` : '';
        // 没备全、失败的那一档，后台给的这一轮说明（如“这轮未备份……”）也写上
        const said = !told && copy.status_text != null && priorText(sp(U.fieldText?.(copy.status_text, viewer) ?? copy.status_text).trim());
        const note = causes.length ? `<details class="backup-note"><summary>副本说明</summary><div>${causes.join('<br>')}</div></details>` : '';
        return cell(tier[0], tierLabel, [told !== tier[1] && priorText(told), said, counts, ...lines], note);
      }
      const countMissing = copy?.count == null && countCode !== 'not_applicable';
      const gEvidenceOnly = key === 'g' && state === 'complete' && (refresh === 'failed' || countMissing);
      const gConfirmed = copy?.confirmed_state === 'complete' && confirmedAt;
      const evidenceLabel = gConfirmed || evReady ? '上次确认有副本' : '只核实部分副本';
      if (gEvidenceOnly) {
        if (refresh === 'failed' && !batchFailed) lines.unshift('本次核对未完成');
        if (countMissing && !receiptField(countLabel, countReason)) lines.unshift(countCode ? `${countLabel}：${U.fieldText(reason(countReason), viewer)}` : `没有${countLabel}记录`);
      }
      // 证据说这一格有缺（如有文件跳过），不因为原状态是齐的就标绿（M382）
      const unchecked = !earlier && (refresh === 'failed' || copy?.read_error || current === 'unknown' || copy?.q === 'unknown');
      if (copy?.fileNotes && !told && copy.status_text) lines.unshift(priorText(U.fieldText(copy.status_text, viewer)));
      if (skippedFiles && state === 'complete') {
        const note = `<details class="backup-note"><summary>副本说明</summary><div>${causes.join('<br>')}</div></details>`;
        return cell('gap', '有文件跳过', [priorText(told), ...lines], note, true);
      }
      const retained = cold && keptWechat(s) && copy.state === 'waiting' && state === 'complete' && !unchecked;
      const shownState = retained ? 'waiting' : told ? 'gap' : gEvidenceOnly || unchecked && state === 'complete' ? 'unknown' : state;
      if (usageSentences.length > 1) return compactUsage(shownState, told ? '有缺' : gEvidenceOnly ? evidenceLabel : label);
      const shownLabel = retained ? '保留上次完整副本，等 G 盘备齐' : priorText(told) || (gEvidenceOnly && evidenceLabel) || (unchecked && state === 'complete' && copyNotChecked) || label;
      return cell(shownState, shownLabel, lines, causes.length ? `<details class="backup-note"><summary>副本说明</summary><div>${causes.join('<br>')}</div></details>` : '');
    };
    cells.clear();
    const sets = groups.flatMap(g => g.members), autoOpen = new Set();
    const table = (body, head = '') => `<table class="backup-grid">${head ? caption() : ''}<colgroup>${'<col>'.repeat(8)}</colgroup>${head}<tbody>${body}</tbody></table>`;
    const memberRow = (g, s) => {
      if (s.private_count) return `<tr><td colspan="8">${U.privateSummary(s.private_count, {unit:'类资料'})}</td></tr>`;
      const child = g.members.length > 1, state = U.status(s, {small:true, cover:d});
      const copies = ['local','g','h'].map(k => copyCell(s, k)).join('');
      const photos = s.photos && s.photos.required !== false ? copyCell(s, 'photos') : '';
      const item = qualify(g, s, d);
      g.items.push(item);
      const ps = points(d, s.id).sort((a,b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
      const links = ps.map(pt => `<a href="${esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}&point=${encodeURIComponent(pt.id)}`))}">${esc(pt.at ? stamp(pt.at) : '恢复点时间未登记')}</a>`);
      const notes = [...new Set((d.restore || []).filter(r => r.set === s.id)
        .flatMap(r => [r.gap, !Number.isFinite(Date.parse(r.restore_sessions?.last_at)) && r.restore_sessions?.text])
        .filter(note => note && !emptyWord(note)))].map(note => `<small>${textField(D.backupRestoreNote(note), '恢复说明')}</small>`).join('');
      const restoreReason = restoreText(d, s), short = typeof restoreReason === 'string' && (
        /镜像和近期删除/.test(restoreReason) ? '镜像保留' : /按工具取回/.test(restoreReason) ? '按工具取回' : /不能按日期回退|不能据此选备份版本/.test(restoreReason) ? '保留当前副本'
        : /以前各家的资料原样留着/.test(restoreReason) ? '保留历史副本' : /没有逐日归档/.test(restoreReason) ? '最近一次写入' : /保留原来/.test(restoreReason) ? '保留旧副本' : /最近一次核对/.test(restoreReason) ? '最近一次核对' : '');
      const restore = links.length ? links[0] + disclose(`<span class="backup-total">共 ${links.length} 个</span>`, links.slice(1).join('') + notes)
        : disclose(short || textField(restoreReason, '恢复点'), (short ? `<small>${textField(restoreReason, '恢复点')}</small>` : '') + notes);
      const sizeAt = s.bytes == null ? '' : D.sizeEvidence(s, stamp);
      const sizeGap = D.imageBackupGaps(s).size || receiptField('大小', s.missing?.bytes);
      const sizeOrigin = { g: 'G 盘副本', h: 'H 盘副本', drive: '云端副本' }[s.size_source] || '';
      const size = s.bytes == null ? textField(sizeGap || (s.missing?.bytes ? reason(s.missing.bytes) : U.collectionText('大小', s, null, 'bytes')), '大小')
        : disclose(U.nowrap(D.count(s, 'bytes', U.gb)) + (sizeOrigin ? `<small style="display:block;font-weight:400;color:var(--muted)">${esc(sizeOrigin)}</small>` : ''), sizeAt && `<small>${tableText(sizeAt)}</small>`);
      const why = d.read_error ? cutoffParts(state.note).join(' · ') : state.note;
      const name = memberName(g, s);
      return `<tr data-set="${esc(s.id)}" data-key="${esc(s.id)}" class="${child ? 'backup-child' : ''}" data-alert="${item.tone}">
        <th scope="row">${item.tone ? dot(item.tone) : ''}<a href="${detail(s)}">${name}&nbsp;›</a>${nameTag(s)}${child ? '' : coldBadge(g, item.tone)}${why ? `<small>${why}</small>` : ''}${photos}</th>
        <td class="backup-location">${localPaths(s)}</td><td>${size}</td>${copies}<td class="backup-restore">${restore}</td><td>${actionHtml(s)}</td></tr>`;
    };
    const row = g => {
      g.items = [];
      const rows = g.members.map(s => memberRow(g, s)).join('');
      g.problems = g.items.filter(i => i.tone);
      g.fault = g.problems.some(i => i.fault);
      g.waiting = !g.problems.length && g.items.some(i => i.waiting);
      if (g.members.length === 1) return rows;
      const tone = g.problems.find(i => i.tone === 'red')?.tone || g.problems[0]?.tone || '';
      const n = g.members.length, id = `members-${g.id}`;
      if (tone || g.waiting) autoOpen.add(`backup-${id}`);
      const groupCell = key => {
        const values = g.members.map(s => cellOf(s.id, key)).filter(Boolean);
        const worst = values.find(c => c.state === 'failed') || values.find(c => BAD.includes(c.state)) || values.find(c => ['unknown','waiting'].includes(c.state));
        const ready = values.filter(c => c.state === 'complete').length;
        const consistent = g.cold && key === 'h' && ready === n && !tone && !g.waiting;
        const text = consistent ? 'G/H 一致' : (worst?.label === '只核实部分副本' ? '部分核实' : worst?.label) || (ready === n ? (key === 'local' ? '已确认' : key === 'h' ? '上次确认' : `齐了 ${n}项`)
          : ready ? `${ready} 项齐了` : key === 'local' && g.id === 'recovery_kit' ? '以 G 盘为准' : '不适用');
        return `<td data-copy="${key}" data-state="${worst?.state || (ready ? 'complete' : 'none')}">${groupBadge(values, n, ready, text)}</td>`;
      };
      const bytes = g.members.every(s => Number.isFinite(s.bytes)) ? U.trafficBytes(g.members.reduce((total,s) => total + s.bytes, 0)) : '分项查看';
      const button = toggle(id, `含 ${n} 项`, '收起');
      const locations = g.members.flatMap(s => s.local_paths || []);
      const base = typeof locations[0]?.path === 'string' && locations[0].path.match(/^(.+)[\\/][^\\/]+$/)?.[1];
      const sameFolder = base && g.members.every(s => s.local_paths?.length) && locations.every(p => typeof p.path === 'string' && p.path.startsWith(base + '\\') && !p.visitor_labels);
      const location = sameFolder ? esc(base) : g.id === 'recovery_kit' ? '恢复材料与清单' : g.members.map(s => memberName(g, s) + nameTag(s)).join('、');
      return `<tr class="backup-parent" data-group="${esc(g.id)}" data-alert="${tone}"><th scope="row">${tone ? dot(tone) : ''}${groupName(g)}${coldBadge(g, tone)} ${button}</th>
        <td class="backup-location">${location}</td><td>${esc(bytes)}</td>${['local','g','h'].map(groupCell).join('')}
        <td>分项查看</td><td>${actionHtml(g)}</td></tr><tr class="backup-nest"><td colspan="8">${fold(id, table(rows))}</td></tr>`;
    };
    const shown = [], extra = [], cold = [], flagged = [];
    // 前三类固定位置，其他异常组紧跟照片视频，避免排在首屏以下。
    let active = 0;
    for (const g of groups) {
      const html = row(g);
      if (!g.cold) active++;
      g.visible = g.problems.length || g.waiting || g.default_visible || !g.cold && active <= 7;
      const prominent = !g.cold && active <= 3;
      (g.problems.length && !prominent ? flagged : g.visible ? shown : g.cold ? cold : extra).push(html);
    }
    shown.splice(3, 0, ...flagged);
    if (!sets.length) return U.html($('backup-matrix'), `<p class="pj-note">${esc(emptySets ? '没有备份资料' : missing('各类资料在各去处的副本'))}</p>`);
    // 按需更新快核（M1332）：Get-ColdExcludedDirectoryNames 排除 _staging，PersonalReplica.Cold.ps1 应用到 H 冷备。
    // 微信保留旧套时，public_dashboard_storage.py 的 retained_wechat_manifest 读的是上次完整清单。
    const differences = sets.filter(({ private_count, g, h }) => !private_count && (g?.required !== false || g.retired === true) && h?.required !== false
      && Number.isFinite(g?.count) && Number.isFinite(h?.count) && g.count !== h.count);
    const differentCounts = differences.some(s => !keptWechat(s));
    const wechatNote = differences.some(keptWechat) ? '<p class="pj-note">微信的 G 盘和 H 盘文件数来自不同批次。H 盘保留上次的完整副本，等 G 盘备齐再换。</p>' : '';
    const history = d.task_history?.gap ? `<p class="pj-note">${textField(d.task_history.gap, '备份任务历史')}</p>` : '';
    const retired = (d.retired_drive || []).filter(row => ['devconfig', 'wechat'].includes(row.id));
    const driveDate = at => at ? new Date(at).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'long' }) : '日期未核实';
    const driveHistory = retired.length ? `<p class="pj-note">Google 云盘旧备份（不计入今天的结果）：${retired.map(row =>
      `${U.labeledHtml(row, ['$', 'name'], '停用备份的资料名', viewer, textField(row.name, '备份资料'))}（停用：${tableUnit(driveDate(row.stopped_at))}，最后成功上传：${tableUnit(driveDate(row.last_success_at))}）`
    ).join('、')}。云端是否还有副本、何时到期都不清楚。</p>` : '';
    const countScopeNote = differentCounts ? '<p class="pj-note">G、H 两盘的份数算的范围不一样：G 盘是热镜像，中转区（_staging）里还没归档的文件也一起数；H 盘冷备照规则不收中转区，另外还数了手机恢复包、留存包这些 G 盘这一格没算进来的文件。所以两边份数不一样，不等于 H 盘少备了；H 盘备没备全，看它那一格的状态。</p>' : '';
    const head = `<thead><tr><th scope="col">资料名</th><th scope="col">本地位置</th><th scope="col">大小</th>${['local','g','h'].map(k => columnHead(k, names[k])).join('')}<th scope="col">恢复点</th><th scope="col">操作</th></tr></thead>`;
    const more = extra.length ? toggle('extra', `另有 ${extra.length} 类活跃资料全部齐了（点开查看）`, `收起这 ${extra.length} 类活跃资料`) + fold('extra', table(extra.join(''))) : '';
    const archives = groups.filter(g => g.cold && !g.visible).map(groupName).join('、');
    const drawer = cold.length ? `<div class="backup-sheet backup-cold">${toggle('cold', `已折叠 · ${cold.length} 类静态冷档（${archives}） · G/H 一致 · 点开查看 ›`, `收起 ${cold.length} 类静态冷档`)}${fold('cold', table(cold.join(''), head))}</div>` : '';
    D.backupTable($('backup-matrix'), sets, viewer, () => showMatrix(`<div class="backup-sheet">${table(shown.join(''), head)}${more}</div>${drawer}${tierNote()}${history}${countScopeNote}${wechatNote}${driveHistory}`, autoOpen));
  }
  function memberName(g, s) {
    if (g.members.length === 1) return groupName(g);
    return s.id === 'local_toolbox' && s.name === g.name ? label(s, '网盘命令行等独立工具') : label(s);
  }
  const coldBadge = (g, tone) => g.cold && tone ? '<span class="backup-cold-tag">冷档</span>' : '';
  function groupBadge(values, n, ready, text) {
    if (ready && ready < n) {
      const rest = n - ready;
      if (values.filter(c => c.state === 'none' && c.short === '仅存档').length === rest)
        return `<b>${ready} 项已确认</b><small>${rest} 项仅存档</small>`;
      if (values.filter(c => c.state === 'retired').length === rest)
        return `<b>${ready} 项齐了</b><small>${rest} 项保留旧副本</small>`;
    }
    return `<b>${esc(text)}</b>`;
  }
  function summary(d, groups, hCopies, emptySets, retainedTime) {
    const sets = d.sets || [], supplied = d.summary || {};
    const active = groups.filter(g => !g.cold), cold = groups.filter(g => g.cold && !g.visible);
    const problems = groups.flatMap(g => g.problems.map(i => ({...i, g})));
    const ready = active.filter(g => !g.waiting && !g.problems.length).length;
    const queued = active.filter(g => g.waiting).length;
    const faults = active.filter(g => g.fault).length;
    const unchecked = active.filter(g => g.problems.length && !g.fault).length;
    const unknown = Math.max(0, (supplied.sets || 0) - sets.length);
    const totals = D.backupTotals(sets.map(s => ({ ...s, name: U.fieldText(s.name, viewer) })), supplied, nextAt), photos = totals.photos;
    const local = Object.hasOwn(supplied, 'local_only') ? supplied : { local_only: groups.filter(g => g.members.some(s => protection(s) === 'local_copy_no_cloud')).length };
    const level = problems.some(i => i.tone === 'red') ? 'red' : problems.length ? 'yellow' : !sets.length || unknown || d.read_error ? 'gray' : 'green';
    headline = !sets.length ? emptySets ? '没有备份资料' : missing('备份清单') : `${active.length} 类活跃资料${problems.length ? ` · ${problems.length} 项需留意` : ''}`;
    U.html($('head'), U.status({level}).lamp + `<span class="head__lead">${esc(headline)}</span>`);
    // 服务端旧摘要按单项统计，本页按合并后的大类统计，保留其他读数说明。
    const why = typeof d.why === 'string' ? d.why.replace(/(?:\d+\s*类资料\s*·\s*\d+\s*类齐了\s*·\s*\d+\s*类在等\s*·\s*)?\d+\s*类有备份问题\s*·\s*\d+\s*类备份结果待确认[。 ]*/, '') : d.why;
    const status = U.status({...d, why, attention_count:0, gray_count:0}, {showZeroFixing:false}).note;
    const coldProblems = groups.filter(g => g.cold && g.problems.length).length;
    const totalNote = sets.length > groups.length ? `（共 ${sets.length} 项）` : '';
    const counts = [cold.length && `另 ${cold.length} 类冷档<span class="cold-closed">已折叠</span><span class="cold-open">已展开</span>${totalNote}`,
      !cold.length && totalNote && `共 ${sets.length} 项`,
      sets.length && `${ready} 齐了 · ${queued} 在等 · ${faults} 故障${unchecked ? ` · ${unchecked} 待确认` : ''}`, coldProblems && `另有 ${coldProblems} 类冷档异常`,
      unknown && `${unknown} 项没核对成`, d.read_error && retainedTime ? `沿用 ${esc(stamp(retainedTime))} 的记录` : status].filter(Boolean);
    U.html($('note'), wrapSummary(counts.join(' · '))); $('note').hidden = !counts.length;
    L.tone(hero, level); homeRead.done();
    const notice = ({s, g, tone, reason}) => {
      const prefix = g.members.length > 1 ? groupName(g) + ' → ' : '';
      const marks = ['is-attention','attention-gap', `attention-${protection(s)}`];
      return `<li class="${esc(marks.join(' '))}" data-key="${esc(s.id)}" data-alert="${tone}"><a href="${detail(s)}">${dot(tone)}${prefix}${memberName(g, s)}${g.cold ? '（冷档）' : ''}</a><span>${nameTag(s)}${reason}</span><div>${actionHtml(s)}</div></li>`;
    };
    const wait = groups.flatMap(g => g.items.filter(i => !i.tone && i.waiting).map(({s, waits, pendingH}) => {
      if (pendingH) return `${memberName(g, s)}的 H 盘副本等${(hMedia(s.h) || hMedia(supplied)) === '已锁定' ? '解锁' : '接回'}后核实`;
      if (!s.photos?.required || !waiting(s.photos).count) return `${memberName(g, s)} ${esc(waits.join('、'))}在等`;
      const cloud = s.photos, note = [cloud.waiting > 0 && `${D.count(cloud,'waiting')} 项排队上传`, cloud.stable > 0 && `${D.count(cloud,'stable')} 项等文件稳定`].filter(Boolean);
      return tableText(`${cloud.provider_name || '照片云'}有 ${note.join('、')}${cloud.external_unreadable > 0 ? `（${cloud.external_unreadable} 项外部原图读不到，已停止重试）` : ''}`);
    }));
    const calm = !sets.length ? esc(headline) : unknown ? `还有 ${unknown} 项没核对成` : problems.length ? '' : '目前没有故障';
    const verification = d.verification && !sets.some(s => s.id === 'recovery-kit') ? `<a href="${esc(route('/live/backup/?id=recovery-kit'))}">恢复材料校验 ›</a>` : '';
    U.html($('quiet'), [calm, ...wait, verification].filter(Boolean).join('；'));
    U.html($('sets'), problems.map(notice).join(''));
    $('attention').dataset.alert = problems.some(i => i.tone === 'red') ? 'red'
      : problems.length || wait.length || unknown || d.read_error || !sets.length ? 'amber' : '';
    $('attention').hidden = false;
    const hGroup = (label, rows) => {
      const text = rows.map(groupName).join('、');
      return disclose(`${rows.length} 类${label}`, text && `<small>${text}</small>`);
    };
    const big = (text, known) => known ? `<b>${tableText(text)}</b>` : `<small>${esc(text)}</small>`;
    const icons = {
      g:'M3 14l3-9h12l3 9v5H3z M3 14h18 M16 16.5h2',
      h:'M3 10l3-6h12l3 6v3H3z M3 10h18 M5 13l-2 4v3h18v-3l-2-4 M3 17h18',
      photos:'M7 19a5 5 0 1 1 .4-10A6.5 6.5 0 0 1 20 11a4.2 4.2 0 0 1-2 8z',
      local:'M3 4h18v13H3z M12 17v3 M8 20h8 M3 14h18',
      google:'M6 18a4.5 4.5 0 0 1 .3-9A6 6 0 0 1 18 9a4.5 4.5 0 1 1 0 9z',
    };
    const cardLabel = text => esc(text).replace(/（[^（）]+）$/u, m => `<span class="backup-unit">${m}</span>`);
    const card = (key, label, value, extra = '', href = '', brandHtml = '') => `<div class="backup-${key}">${brandHtml ? `<span class="backup-summary-brand" aria-hidden="true">${brandHtml}</span>` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`}<div><span>${href ? `<a href="${esc(route(href))}">${cardLabel(label)} ›</a>` : cardLabel(label)}</span>${value}${extra}</div></div>`;
    function requiredUnread() {
      // G 盘三个数各说各的（M382）：required_missing 确认没有副本，required_unconfirmed 副本这一轮没核对成，
      // required_unread 只是副本没记内容日期、照样核过有副本，不写成“没确认有副本”（M849）；没给的不写
      const t = d.summary?.targets?.g || {}, n = key => Number.isInteger(t[key]) && t[key] > 0 ? t[key] : 0;
      return [n('required_missing') && `${t.required_missing} 类确认没有副本`, n('required_unconfirmed') && `${t.required_unconfirmed} 类副本这一轮没核对成`,
        n('required_unread') && `还有 ${t.required_unread} 类副本没记是哪天的内容`].filter(Boolean).map(text => `<small>${esc(text)}</small>`).join('');
    }
    const cards = [], gUnread = requiredUnread();
    const byDisk = key => problems.filter(({s}) => BAD.includes(cellOf(s.id,key)?.state));
    const issue = items => {
      if (!items.length) return '';
      const label = items.every(i => i.g.cold) ? '冷档 ' : '';
      return `<small class="backup-warning">${label}${items.length} 项异常</small>`;
    };
    const hIssues = byDisk('h');
    const hUnknown = problems.filter(({s}) => cellOf(s.id, 'h')?.state === 'unknown' && !hMedia(s.h) && !hMedia(supplied) && !hSkipped(s.h) && !hSkipped(supplied));
    cards.push(card('g', `G 盘${totals.g_partial ? '已核对的最新副本' : '最新副本'}`, totals.g ? `<b class="backup-ts">${tableText(stamp(totals.g).trim())}</b>` : big('没有副本日期记录', false), issue(byDisk('g')) + gUnread));
    const hRunAt = d.cold_run?.at || sets.find(s => hCopies.has(s.id) && Date.parse(s.h.copy_success_at) === Date.parse(supplied.h_latest_at))?.h.copy_success_at;
    const media = hMedia(supplied), skipped = hSkipped(supplied);
    const required = active.filter(g => g.members.some(s => s.h?.required));
    const confirmed = required.filter(g => g.members.every(s => !s.h?.required || hCopies.has(s.id) && cellOf(s.id,'h')?.state === 'complete'));
    const runTime = hRunAt && Date.parse(hRunAt) !== Date.parse(supplied.h_skipped_at) ? stamp(hRunAt).trim() : '';
    const runTitle = d.cold_run?.title || (hIssues.length || hUnknown.length ? '核对' : '收完');
    const run = runTime ? `${runTime} ${runTitle}` : '';
    const hBig = media ? big(media, true)
      : runTime ? `<b class="backup-ts">${tableText(runTime)}</b>`
      : totals.h ? `<b class="backup-ts">${tableText(stamp(totals.h).trim())}</b>`
      : `<small>${U.waitMissingHtml(nextAt, '', failedRead)}</small>`;
    const hSubState = !media && runTime ? `<small class="backup-run-state">${esc(runTitle === '收完' ? '冷备已收完' : runTitle === '核对' ? '本轮冷备核对' : runTitle)}</small>`
      : !media && !runTime && totals.h ? '<small class="backup-run-state">副本内容日期</small>' : '';
    const hCounts = required.length ? disclose(`<span class="backup-unit">${confirmed.length} / ${required.length} 类</span><span class="backup-unit">活跃资料</span><span class="backup-unit">已确认<span class="disclosure-chev" aria-hidden="true">›</span></span>`, hGroup('应备',required) + hGroup('上次确认有副本',confirmed), 'live-disclosure') : '';
    cards.push(card('h','H 盘（按大类）', hBig,
      hSubState + issue(hIssues) + (hUnknown.length ? `<small>${hUnknown.length} 项待确认</small>` : '') + hCounts + [skipped, media && run].filter(Boolean).map(t => `<small>${esc(t)}</small>`).join('')));
    const pending = waiting(photos), readError = d.read_error === true;
    const pair = D.pair(photos), known = photos.sent != null && photos.total != null;
    const cloud = supplied.photos?.copy_evidence ? supplied.photos : sets.find(s => s.id === 'personal_media')?.photos;
    const notes = [D.cloudPending(cloud) && !photos.unconfirmed && (U.fieldText(cloud.status_text, viewer) || '云端副本待确认'),
      pending.count == null && offline() ? '' : photoWait(photos, pending).join(' · '),
      photos.failed > 0 && `上传失败 ${D.count(photos,'failed')} 项`, D.photoReadFailure(photos)].filter(Boolean);
    const compact = photoCounts(photos);
    const photoBrand = window.LiveBrands?.img(photos.provider_name, { cls: 'backup-card-logo', size: 36 }) || '';
    cards.push(card('photos', `${photos.provider_name || '照片云'}（${photos.scope || '照片视频'}）`, big(known ? `${pair} 项` : pair, known),
      disclose(esc(compact || notes.join(' · ')), compact && `<small>${esc(notes.join(' · '))}</small>`) + (readError ? '' : gap(photos, true)), '', photoBrand));
    cards.push(card('local','仅本地未上云', local.local_only == null ? `<small>${U.waitMissingHtml(nextAt, U.fieldText(local.gap, viewer), failedRead)}</small>`
      : big((local.local_only === 0 && D.partial(local, 'local_only') ? '已读范围内 0' : D.count(local, 'local_only')) + ' 类', true), unknown ? '' : gap(local)));
    // Google 账号空间：云盘、邮件和相册共用一份配额；照各自回包给，旧值带原来的测量时刻并标没刷新（PCConfig dashboard-api-contract 459、657）
    const tb = n => n >= 2 ** 40 ? `${(n / 2 ** 40).toFixed(2)} TB` : U.gb.scaled(n);
    const quota = (name, g, note) => {
      if (viewer !== 'owner' && g?.content_locked) return `<small>${name} 仅本人可见</small>`;
      const at = g?.observed_at || g?.at;
      const old = g?.q === 'stale' || Number.isFinite(g?.stale_after) && Date.now() - Date.parse(at) > g.stale_after * 1000;
      const value = Number.isFinite(g?.free_bytes) ? `<b>${tableUnit(tb(g.free_bytes))}</b>` :
        `<small>${offline() ? esc(missing()) : U.waitMissingHtml(nextAt, '待补读数', failedRead || g?.read_error)}</small>`;
      const facts = [Number.isFinite(g?.total_bytes) && '共 ' + tb(g.total_bytes), note, at && `测于 ${stamp(at)}`].filter(Boolean);
      const brand = window.LiveBrands?.img(name, { cls: 'backup-cloud-logo', size: 18 }) || '';
      const label = `<span class="cloud-balance"><span class="cloud-balance__name">${brand}${esc(name)}</span> ${value}</span>` + (old ? `<small>没刷新${at ? ' · ' + stamp(at) : ''}</small>` : '');
      return disclose(label, `<small>${esc(facts.join(' · '))}</small>`);
    };
    cards.push(card('google', '云盘剩余', quota('夸克', d.quark, '主盘'), quota('Google', d.google_drive, '云盘、邮件和相册共用'), '/live/storage/#cloud-card'));
    U.html($('backup-summary'), cards.join(''));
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
      $('attention').hidden = true;
      for (const id of ['backup-summary', 'backup-matrix', 'sets', 'quiet', 'points']) U.html($(id), '', false);
      return;
    }
    const emptySets = d.summary?.sets === 0 || d.q === 'ok' && d.sets?.length === 0 && !Object.hasOwn(d.summary || {}, 'sets');
    const retainedTime = [d.source_at, d.at].find(at => Number.isFinite(Date.parse(at)));
    const categories = groupSets(d);
    for (const group of categories) group.members = group.members.map(s => D.backupMember(s, d.file_warnings, viewer));
    const hConfirmed = copy => copy?.retired !== true && U.coldCopyState(copy) === 'complete';
    const hCopies = new Set((d.sets || []).filter(s => hConfirmed(s.h)).map(s => s.id));
    mergedTable(d, categories, hCopies, emptySets, retainedTime);
    summary(d, categories, hCopies, emptySets, retainedTime);
    // 恢复区最上面写最近一次恢复，各类下面列能退回的日期，末尾说明其余几类的去向。
    const kindText = kind => kind === 'system' ? '整机恢复' : '文件恢复';
    const order = new Map(categories.flatMap(g => g.members).map((s,i) => [s.id,i]));
    const groups = (d.restore || []).filter(g => g.points?.length || g.restore_sessions?.last_at)
      .sort((a,b) => (order.get(a.set) ?? Infinity) - (order.get(b.set) ?? Infinity));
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
      if (without || notes.length) restored.push({ key: 'restore-rest', cls: 'row row--flat row--empty backup-rest', html: `<span></span><div class="row__text">${without ? `<p class="row__sub">其余 ${without} 项资料的恢复点情况见上面总表。</p>` : ''}${notes.length ? `<p class="row__sub">${notes.map(note => note.replace(/[。.]$/, '')).join('；')}。</p>` : ''}</div>` });
    }
    restoreRows = restored.length ? restored : empty(restoreText(d));
    layoutRestorePoints();
    if (resume?.viewer === viewer) {
      const details = matrixDetails();
      for (const key of resume.details) if (details.has(key)) details.get(key).open = true;
    }
    resume = null;
    const coverage = [d.coverage?.local_note, d.columns?.local?.note].some(note => note && sp(note) === sp(d.coverage)) ? '' : U.fieldHtml(d.coverage, { name: '备份范围', place: 'body', kind: viewer });
    U.html($('coverage'), coverage); $('coverage').hidden = !coverage;
    if (!lit) { lit = true; L.lightUp([hero, $('backup-matrix'), $('sets'), $('points')]); }
    // 表格和恢复点到齐后再落一次，避免打开链接时停在未填满的表格位置。
    landRestore();
    U.land({ keepOnBack: true });
  }
  window.Live.watch('backups', null, { phase(s) { if (s.data == null && (s.offline || !s.meta?.publicationRevoked)) { homeRead.set(s); detailReads.forEach(r => r.set(s)); } },
    data(d, meta) {
      const viewerChanged = viewer !== meta.viewer.kind;
      if (viewer === meta.viewer.kind && !meta.withdrawn && !meta.publicationRevoked && data && !inventoryUnknown(data) && inventoryUnknown(d) && !d?.restore?.length) return;
      viewer = meta.viewer.kind; nextAt = meta.nextAt; failedRead = meta.readFailed;
      if (viewerChanged) for (const id of ['sets', 'quiet', 'backup-matrix', 'backup-summary', 'points']) U.html($(id), '', false);
      if (data && !viewerChanged) U.anchor(() => render(d, meta.publicationRevoked)); else render(d, meta.publicationRevoked);
      if (d) detailReads.forEach(r => r.done());
    }, link(s) { const changed = disconnected !== s.offline; nextAt = s.nextAt; failedRead = s.readFailed; disconnected = s.offline; bar?.set(s); L.offline(s.offline);
      if (s.publicPaused) render(null, false, true);
      else if (s.data == null && (!s.offline && (s.readFailed || [404, 408, 429, 500, 502, 503, 504].includes(s.meta?.status)) || s.phase === 'none' || s.phase === 'gone')) {
        detailReads.forEach(r => r.set(s));
        if (s.phase === 'gone') {
          homeRead.set(s);
          if (!lit) { lit = true; L.lightUp([hero, $('backup-matrix'), $('sets'), $('points')]); }
        } else {
          render(null, s.meta?.publicationRevoked);
          if (s.meta?.publicationRevoked) homeRead.set(s);
        }
      }
      else if (s.data && (changed || data == null)) render(s.data);
    } });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
