// 自动清理卡：近 7 天删除多少、各盘这轮删除和还剩、出错 / 保护名单 / 下次几点、按规则分、各盘空闲走势。
// 数据：computer/storage 的 cleanup（自动清理自动任务每轮写回执，后台转给页面），字段见交回里的数据约定；
// 缺 cleanup 时仍画各盘容量和走势。
(() => {
  'use strict';
  const U = window.LiveUI, K = window.StorageKit, { esc } = U, DAY = 86400000;
  const RULE_HUES = ['#f3a6c4', '#9fbdf4', '#c4b2f2', '#9fdcd6', '#f6c88f', '#cfd5df'];
  const at = s => { const t = Date.parse(s); return Number.isFinite(t) ? t : null; };
  const num = n => Number.isFinite(n) ? n : null;
  const hm = s => U.cutoffStamp(s);
  const when = s => s ? `${U.date(s)} ${U.time(s)}` : '';
  const interrupted = r => r?.recovered_on_start === true || r?.completed_at_basis === 'last_progress';
  const lastProgress = r => '最后进度 ' + when(r.progress_at || r.finished_at);
  const removalBytes = row => num(row?.removed_logical_bytes);
  const diskRemoval = (run, volume) => run?.removed_by_volume?.[K.letter(volume)];
  function removalComplete(run, row = run, volume = null) {
    if (row && row !== run) {
      if (typeof row.complete === 'boolean') return row.complete;
      if (typeof row.removal_totals_complete === 'boolean') return row.removal_totals_complete;
      if (Array.isArray(run?.incomplete_volumes)) {
        const id = K.letter(volume || row);
        return id ? !run.incomplete_volumes.map(K.letter).includes(id) : run.incomplete_volumes.length === 0;
      }
    }
    return run?.removal_totals_complete === true;
  }
  const emptyRemoval = (run, row = run, volume = null) => removalComplete(run, row, volume) && run.result === 'ok' &&
    (row?.removed_entries === 0 || (row !== run && row?.removed_entries == null && removalBytes(row) === 0));
  function removalText(run, row = run, volume = null) {
    const bytes = removalBytes(row), entries = num(row?.removed_entries);
    const complete = removalComplete(run, row, volume);
    if (emptyRemoval(run, row, volume)) return run.quarantine ? '实际删除 0 B' : '没有到期的';
    if (bytes == null && entries == null) return row === run && interrupted(run) ? '删除量没有记录' : '';
    const showEntries = entries != null && (row === run || bytes == null || (!bytes && entries > 0));
    const amount = [showEntries && `${entries} 项`, bytes != null && K.size(bytes)].filter(Boolean).join('，');
    if (!complete && !entries && !bytes) return `已记录 ${amount}，总量不详`;
    return `${complete || run.removal_note ? '' : '至少'}删除 ${amount}`;
  }
  function receiptVolumes(run) {
    const known = Array.isArray(run?.volumes) ? run.volumes : [];
    const letters = new Set(known.map(K.letter));
    const extra = Object.entries(run?.removed_by_volume || {})
      .filter(([id, row]) => /^[A-Z]$/.test(id) && !letters.has(id) && (row?.removed_entries > 0 || removalBytes(row) > 0))
      .map(([id]) => ({ id: `${id}:` }));
    return extra.length ? known.concat(extra) : run?.volumes;
  }
  const readAmount = (value, label, viewer) => {
    const text = K.field(value, label, viewer);
    return K.isPlaceholder(text) ? text : K.size(K.raw(value));
  };
  const RULE_NAMES = {
    'website-cache': '网站施工缓存', 'website-work': '网站施工目录', 'codex-temp': 'Codex 临时目录',
    'claude-temp': 'Claude 临时目录', 'antigravity-temp': 'Antigravity 临时目录', 'shared-temp': '共享临时目录',
    'claude-session-temp': 'Claude 会话临时目录', 'codex-work': 'Codex 施工目录', 'windows-dumps': 'Windows 转储',
    'driver-diagnostics': '驱动诊断', diagnostics: '诊断记录', 'owner-temp': '个人临时目录', 'windows-temp': 'Windows 临时目录',
    'nvidia-downloads': '显卡驱动下载缓存', 'cloudmusic-cache': '网易云音乐缓存',
    'retired-restore-contents': '已退役的恢复产物', 'retired-claude-migration': '已退役的 Claude 迁移产物',
    // 下面这些和后台 public_dashboard_storage.py 的 CLEANUP_LABELS 同名同义（M538）
    'registered-worktrees': '登记的施工目录', 'idle-ai-git': '闲置 AI 分支', 'ai-build-cache': 'AI 构建缓存',
    'approved-old-website-docs': '已批准清理的网站旧文档', 'cinebench-textures': 'Cinebench 纹理资源', 'discovered-git': '发现的 Git 目录',
    'discovered-wrapper_temp': '发现的启动器临时目录', 'jetbrains-old-rebuildable-cache': 'JetBrains 可重建的旧缓存',
    'mcp-compile-cache': 'MCP 编译缓存', 'mcp-installer-files': 'MCP 安装文件', 'nvidia-dxcache': 'NVIDIA DirectX 着色器缓存',
    'report-pages': 'AI 汇报网页', 'retired-claude-vm-bundle-cache': '已退役的 Claude 虚拟机缓存', 'user-temp-installers': '用户临时安装包',
    'user-temp-test-fixtures': '用户临时测试材料', 'v-codex-cache': 'V 盘 Codex 缓存', 'v-codex-temp': 'V 盘 Codex 临时目录',
    'v-personal-scratch': 'V 盘个人暂存目录', 'v-work-scratch': 'V 盘工作暂存目录', 'website-direct-copy-cache': '网站直接复制缓存',
    'website-release-assets': '网站发布素材', 'website-source-generated': '网站源码生成产物', 'windows-delivery-optimization': 'Windows 传递优化缓存',
    // 下面这些是 automatic_cleanup.py 代码里写死、后台 CLEANUP_LABELS 还没收的规则（M538）
    'codex-derived': 'Codex 衍生文件', 'claude-artifact': 'Claude 过程产物', 'discovered-ai': '发现的 AI 临时目录',
    'discovered-cache': '发现的缓存目录', 'discovered-owner_rule': '本人定过要清的目录', 'discovered-child-worktree': '发现的子任务工作树',
    'downloads-redownload': '能重新下载的下载文件', 'retired-archive': '已退役的归档', 'weekly-judgment': '每周判定可删的项目',
    'empty-directories': '空文件夹',
  };
  const ICON = {
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="m7.8 12.3 2.9 2.9 5.6-6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 4.6 5.6v5.8c0 4.6 3.1 8.4 7.4 9.8 4.3-1.4 7.4-5.2 7.4-9.8V5.6z"/><path d="m8.6 12.1 2.4 2.4 4.4-4.7"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 7v5.3l3.4 2"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 7.2v6.2M12 16.6v.2"/></svg>',
  };

  // 回执整理成页面要用的几样：最近一轮、近 7 天每天、出错 / 保护名单合计、下次几点。
  function digest(d, now = Date.now()) {
    const c = d?.cleanup;
    if (!c || typeof c !== 'object') return null;
    const runs = (Array.isArray(c.runs) ? c.runs : []).filter(r => at(r.started_at) || at(r.finished_at)).sort((a, b) => (at(b.finished_at) ?? at(b.started_at)) - (at(a.finished_at) ?? at(a.started_at)));
    const done = runs.filter(r => r.result !== 'running' && at(r.finished_at));
    const last = done[0] || null, firstDay = K.dayId(now - 6 * DAY), today = K.dayId(now);
    const week = done.filter(r => {
      const day = K.dayId(at(r.finished_at));
      return firstDay <= day && day <= today;
    });
    const days = Array.from({ length: 7 }, (_, i) => { const t = now - (6 - i) * DAY; return { key: K.dayKey(t), bytes: null, runs: 0, partial: false }; });
    let total = null, partial = false;
    for (const r of week) {
      const bytes = removalBytes(r), incomplete = bytes == null || !removalComplete(r);
      if (bytes != null) total = (total ?? 0) + bytes;
      partial ||= incomplete;
      const day = days.find(x => x.key === K.dayKey(at(r.finished_at)));
      if (!day) continue;
      if (bytes != null) day.bytes = (day.bytes ?? 0) + bytes;
      day.partial ||= incomplete;
      day.runs++;
    }
    const unknownProtected = week.filter(r => num(r.protected_deleted) == null).length;
    const errors = week.filter(r => r.result === 'error'), deleted = week.reduce((n, r) => n + (num(r.protected_deleted) || 0), 0);
    // 周期由回包的 cleanup.interval_hours 提供，卡头另用 interval_source、boot_trigger 和 boot_delay_seconds 写出排程。
    const hours = c.interval_hours > 0 ? num(c.interval_hours) : null;
    const running = runs[0]?.result === 'running' ? runs[0] : null;
    let next = at(c.next_run_at), estimated = false;
    if (!next && last && !interrupted(last) && hours && c.interval_source !== 'fallback' && !running) { next = at(last.finished_at) + hours * 3600000; estimated = true; }
    const overdue = !!(!running && hours && last && !interrupted(last) && now - at(last.finished_at) > lateHours(hours) * 3600000);
    return { c, runs, last, week, days, total, partial, errors, deleted, unknownProtected, hours, next, estimated, overdue, running };
  }

  // 按需更新快核（M928）核法：“没按时跑”由下面 lateHours 计算，现两轮间隔再加 1 小时（间隔取 cleanup.interval_hours，现 6 小时，合计 13 小时）；变了核对“下次”那格
  function lateHours(hours) { return hours * 2 + 1; }

  // 给页首用：保护名单被删 > 出错或没按时跑；都没有返回 null（再看盘会不会满）。
  function alarm(d) {
    const g = digest(d);
    if (!g) return null;
    if (g.deleted > 0) return { tone: 'red', text: `保护名单里${g.unknownProtected ? '至少' : ''}有 ${g.deleted} 件被删了 · 自动清理近 7 天` };
    if (interrupted(g.last)) return { tone: 'amber', text: `自动清理上一轮中断 · ${lastProgress(g.last)}` };
    if (g.last?.result === 'error') return { tone: 'amber', text: `自动清理上一轮出错 · ${when(g.last.finished_at)}` };
    if (g.last?.result === 'warn') return { tone: 'amber', text: '部分完成' };
    if (g.overdue) return { tone: 'amber', text: `自动清理没按时跑 · 上次 ${when(g.last.finished_at)}` };
    return null;
  }

  function pill(g) {
    if (!g?.last && !g?.running) return Array.isArray(g?.c?.runs) && !g.c.runs.length
      ? '<span class="cl-pill" data-tone="gray"><i></i>还没有清理记录</span>' : '';
    if (g.deleted > 0) return '<span class="cl-pill" data-tone="red"><i></i>保护名单被删</span>';
    if (interrupted(g.last)) return '<span class="cl-pill" data-tone="amber"><i></i>上一轮中断</span>';
    if (g.last?.result === 'error') return '<span class="cl-pill" data-tone="amber"><i></i>上一轮出错</span>';
    if (g.last?.result === 'warn') return '<span class="cl-pill" data-tone="amber"><i></i>部分完成</span>';
    if (g.overdue) return '<span class="cl-pill" data-tone="amber"><i></i>没按时跑</span>';
    if (g.previous && g.running) return `<span class="cl-pill" data-tone="gray"><i></i>${esc(U.archiveStamp(g.running.progress_at) || U.archiveStamp(g.c.at) || '上次查看时')} 还在跑，现状未确认</span>`;
    if (g.running) return '<span class="cl-pill" data-tone="green"><i></i>正在跑</span>';
    if (!g.hours || g.previous) return `<span class="cl-pill" data-tone="gray"><i></i>上次 ${esc(U.archiveStamp(g.last.finished_at))} 跑完</span>`;
    return '<span class="cl-pill" data-tone="green"><i></i>运行正常</span>';
  }

  function receiptRows(source, viewer, kind, fields, render) {
    const { visible, hidden } = K.splitRows(source, viewer);
    const withheld = K.hiddenRows(hidden, kind, fields);
    return visible.map(render).concat(withheld || []).join('<br>') || (Array.isArray(source) ? '没有记录项' : '');
  }

  function movedText(q) {
    if (num(q?.moved_bytes) == null) return '';
    const count = num(q.moved_count) == null ? '' : `${q.moved_count} 项，`;
    return `挪进待删区 ${count}${K.size(q.moved_bytes)}`;
  }

  function receipts(g, viewer) {
    if (!g.week.length) return '';
    const amount = (value, label) => readAmount(value, label, viewer);
    const items = g.week.map(run => {
      const result = run.result === 'warn' ? '部分完成' : run.result === 'error' ? '出错' : '跑完';
      const summary = [interrupted(run) ? `中断 · ${lastProgress(run)}` : `${when(run.finished_at)} · ${result}`, removalText(run)].filter(Boolean).join(' · ');
      const shownStart = when(run.started_at);
      const reason = run.result === 'error' || run.result === 'warn' ? K.field(run.error, '运行说明', viewer) : '';
      const q = run.quarantine;
      const timing = [shownStart && `开始 ${shownStart}`, movedText(q),
        q?.purged_bytes > 0 && `删除量中有 ${K.size(q.purged_bytes)} 来自待删区`, reason, run.removal_note && K.field(run.removal_note, '删除量说明', viewer),
        interrupted(run) && run.recovered_at && `下轮补记 ${when(run.recovered_at)}`,
        interrupted(run) && '这轮没记录净腾出多少空间'].filter(Boolean);
      const receiptNote = timing.length ? `<p class="cl-sub">${timing.map(esc).join('<br>')}</p>` : '';
      const disks = receiptRows(receiptVolumes(run), viewer, '清理磁盘记录', '磁盘名称及前后余量', v => {
        const free = v.free_before != null && v.free_after != null ? `空闲 ${amount(v.free_before, '清理前余量')} → ${amount(v.free_after, '清理后余量')}`
          : v.free_after != null ? `清理后还剩 ${amount(v.free_after, '清理后余量')}` : v.free_before != null ? `清理前还剩 ${amount(v.free_before, '清理前余量')}` : '';
        return esc([K.volName(v, viewer), free, removalText(run, diskRemoval(run, v) || {}, v)].filter(Boolean).join(' · '));
      });
      const rules = receiptRows(run.rules, viewer, '清理规则记录', '规则名称和清理量', r => {
        const moved = r.quarantined_bytes > 0 && `挪入 ${K.size(r.quarantined_bytes)}`;
        const size = ruleRemoved(r);
        return esc([ruleLabel(r, viewer), moved, size != null && `删除 ${K.size(size)}`].filter(Boolean).join(' · '));
      });
      return `<details class="st-detail" data-key="${esc('cleanup-' + (run.id || run.finished_at))}"><summary class="live-disclosure">${esc(summary)}</summary>${receiptNote}<p class="cl-sub">各盘<br>${disks}</p><p class="cl-sub">各规则<br>${rules}</p></details>`;
    });
    return `<details class="st-detail" data-key="cleanup-receipts"><summary class="live-disclosure">近 7 天逐轮明细</summary>${items.join('')}</details>`;
  }

  function total(g, viewer, status) {
    if (!g?.last) return `<p class="cl-k">近 7 天</p><p class="cl-sub">${status}</p>`;
    const max = Math.max(...g.days.map(x => x.bytes), 1);
    const daily = x => x.partial && !x.bytes ? '记录为 0 B，总量不详' : `${x.partial && !g.c.removal_note ? '至少' : ''}删除 ${K.size(x.bytes)}`;
    const missing = g.days.map((x, i) => x.bytes == null && (x.runs > 0 || i === 6));
    const missingLabels = new Set();
    for (let i = 0; i < missing.length; i++) {
      if (!missing[i]) continue;
      const start = i;
      while (missing[i + 1]) i++;
      missingLabels.add(Math.floor((start + i) / 2));
    }
    const bars = g.days.map((x, i) => x.bytes == null
      ? `<li data-missing title="${esc(x.key)} 没记录"><span>${esc(x.key)}</span>${missingLabels.has(i) ? '<em>没记录</em>' : ''}</li>`
      : `<li${i === 6 ? ' class="is-today"' : ''}><b style="--h:${x.bytes ? Math.max(4, Math.round(x.bytes / max * 66)) : 2}px" title="${esc(`${x.key} ${daily(x)} · ${x.runs} 轮`)}"></b><span>${esc(x.key)}</span>${i === 6 || x.bytes === max && x.bytes ? `<em>${esc(`${x.partial && !g.c.removal_note ? x.bytes ? '至少 ' : '已记 ' : ''}${K.size(x.bytes)}`)}</em>` : ''}</li>`).join('');
    const last = [`最近一轮${interrupted(g.last) ? '中断 · ' + lastProgress(g.last) : ' ' + when(g.last.finished_at)}`, movedText(g.last.quarantine), removalText(g.last), g.last.removal_note].filter(Boolean).join(' · ');
    const measured = g.total != null;
    const note = g.c.removal_note || '';
    const label = !g.partial || note ? '共删除' : g.total ? '至少删除' : '删除记录不全';
    const moved = g.week.map(r => num(r.quarantine?.moved_bytes)).filter(n => n != null);
    const held = g.c.quarantine;
    const summary = [
      moved.length && `近 7 天${moved.length === g.week.length ? '' : '已记录'}挪入待删区 ${K.size(moved.reduce((a, b) => a + b, 0))}`,
      num(held?.bytes) != null && `待删区占用 ${K.size(held.bytes)}（${when(held.at)}）`,
    ].filter(Boolean).map(esc).join('<br>');
    const heading = measured ? `近 7 天${label} · ${g.week.length} 轮（含今天）` : '近 7 天';
    const other = g.last.removal_note ? note.replace(g.last.removal_note, '') : note;
    return `<p class="cl-k">${heading}</p><p class="cl-big">${esc(measured ? K.size(g.total) : `${g.week.length} 轮`)}</p>${other ? `<p class="cl-sub">${esc(other)}</p>` : ''}<p class="cl-sub">${summary ? summary + '<br>' : ''}${esc(last)}</p>${measured ? `<ol class="cl-days" aria-label="近 7 天每天删除">${bars}</ol>` : ''}${receipts(g, viewer)}`;
  }

  // 绿段来自删除回执，盘面前后的空闲变化不能当成删掉的字节。
  function volumes(d, g, viewer, nextAt) {
    const run = g?.last;
    const all = (d?.volumes || []).filter(v => K.letter(v) !== 'F');
    const live = new Map(all.map(v => [K.letter(v), v]));
    const fromRun = K.splitRows(receiptVolumes(run), viewer).visible.filter(r => K.letter(r) !== 'F')
      .map(r => ({ r, v: live.get(K.letter(r)) || { id: r.id } }));
    const seen = new Set(fromRun.map(x => K.letter(x.v) || K.letter(x.r)));
    const rest = all.filter(v => !seen.has(K.letter(v))).sort(K.order).map(v => ({ r: null, v }));
    const deleted = v => removalBytes(diskRemoval(run, v)) ?? 0;
    const rows = [...fromRun.sort((a, b) => deleted(b.v) - deleted(a.v) || K.order(a.v, b.v)), ...rest];
    if (!rows.length) return '';
    let anyRemoved = false;
    return `<ul class="cl-vols">${rows.map(({ r, v }) => {
      const liveFree = num(v.free), prior = volumeReadings.get(K.letter(v));
      if (liveFree != null && d.at) volumeReadings.set(K.letter(v), { free: liveFree, total: num(v.total), at: d.at });
      const oldAt = liveFree == null && prior && (num(r?.free_after) == null || at(prior.at) > at(run?.finished_at)) ? prior.at : null;
      const free = liveFree ?? (oldAt ? prior.free : num(r?.free_after)), totalBytes = num(v.total) ?? (oldAt ? prior.total : null);
      const freeNote = liveFree == null && free != null ? `（${hm(oldAt || run?.finished_at)} 的数）` : '';
      const removal = diskRemoval(run, v) || {}, bytes = removalBytes(removal), removed = removalText(run, removal, v);
      if (v.state === 'offline') {
        const left = free == null ? '' : `还剩 ${K.size(free)}${freeNote}`;
        const text = [removed, K.offlineRead(v, viewer), left].filter(Boolean).join(' · ');
        return `<li class="is-gray"><span class="cl-vol">${esc(K.volName(v))}</span><span class="cl-bar is-gray"></span><span class="cl-vol__t">${esc(text)}</span></li>`;
      }
      const left = free == null ? '' : `还剩 ${K.size(free)}${freeNote}`;
      const text = [removed, left].filter(Boolean).join(' · ');
      const segment = bytes > 0 && free > 0 && totalBytes > 0 ? Math.min(bytes, free) / totalBytes * 100 : 0;
      anyRemoved ||= segment > 0;
      const bar = totalBytes > 0 && free != null
        ? `<span class="cl-bar" role="img" aria-label="${esc(`${K.volName(v)} ${text}`)}"><i style="width:${((totalBytes - free) / totalBytes * 100).toFixed(2)}%"></i>${segment ? `<b style="width:${segment.toFixed(2)}%"></b>` : ''}</span>`
        : '<span></span>';
      const unread = free != null ? '' : K.waitMissing(nextAt, v, 'free', viewer);
      return `<li${free == null ? ' class="is-gray"' : ''}><span class="cl-vol">${esc(K.volName(v))}</span>${bar}<span class="cl-vol__t">${esc(text)}${free == null ? (text ? ' · ' : '') + unread : ''}</span></li>`;
    }).join('')}</ul><p class="cl-key"><span><i class="is-used"></i>蓝＝占用</span>${anyRemoved ? '<span><i class="is-freed"></i>绿＝这轮删除的文件大小</span>' : ''}<span><i class="is-free"></i>白＝${anyRemoved ? '其余' : ''}空闲</span>${rows.some(x => x.v.state === 'offline') ? '<span><i class="is-none"></i>斜线＝离线</span>' : ''}</p>`;
  }

  // 规则中文名：先用回执里 rules[] 的 label、failures[] 的 rule_name，再用上面的对照表；
  // 都没有就返回空，由 progress() 写一句“这条规则还没有中文名”，不露英文 id（M538）
  function ruleName(id, g, viewer) {
    if (!id || K.isPlaceholder(id)) return id || '';
    for (const r of g?.runs || []) {
      const hit = (Array.isArray(r.rules) && r.rules.find(x => x?.id === id)?.label) || (Array.isArray(r.failures) && r.failures.find(x => x?.rule_id === id)?.rule_name);
      const name = hit && K.field(hit, '清理规则名称', viewer);
      if (name && name !== id) return name;
    }
    return RULE_NAMES[id] || (/^[\w.-]+$/.test(id) ? '' : id);
  }

  // 回执 rules[] 的 label：后台对照表没收的规则会把英文 id 原样当 label 发来，这时按上面的表换成中文（M538）
  function ruleLabel(r, viewer) {
    const text = K.field(r?.label, '清理规则名称', viewer);
    if (!text || !/^[\w.-]+$/.test(text)) return text || '规则';
    return RULE_NAMES[text] || RULE_NAMES[r.id] || '还没有中文名的规则';
  }

  function progress(run, viewer, g) {
    const p = run.progress;
    if (viewer !== 'owner' && K.locked(p)) return '清理进度仅本人可见';
    const gap = K.field(run.progress_gap, '清理进度缺因', viewer);
    const event = K.field(p?.event, '清理步骤', viewer), rule = K.field(p?.rule, '清理规则', viewer);
    const step = ({ checking: '正在检查', candidate: '检查到待清项目', deleting: '正在删除', removed: '已移除', skipped: '已跳过' })[event] ||
      (K.isPlaceholder(event) ? event : rule && '正在处理');
    const entries = K.field(p?.removed_entries, '移除项数', viewer);
    const counts = [num(p?.quarantined_bytes) != null && `挪入待删区 ${K.size(p.quarantined_bytes)}`, entries && (K.isPlaceholder(entries) ? entries : `移除 ${entries} 项`),
      p?.removed_logical_bytes != null && `文件大小 ${readAmount(p.removed_logical_bytes, '移除文件大小', viewer)}`].filter(Boolean).join(' · ');
    const name = ruleName(rule, g, viewer);
    const title = rule && !name ? `${step}（这条规则还没有中文名）` : [step, name].filter(Boolean).join(' ');
    return [title, counts, at(run.progress_at) && `${U.archiveStamp(run.progress_at)} 读到`, gap].filter(Boolean).join(' · ');
  }

  // 一轮里出错的项按件数从多到少：“规则中文名 · 原因 · N 项”；没有 failures 的旧回执返回 null，沿用回执说明（M328）
  function failures(run, viewer) {
    const list = Array.isArray(run?.failures) ? run.failures.filter(f => f && typeof f === 'object') : [];
    if (!list.length) return null;
    return list.map(f => ({ n: num(f.count) || 1, place: K.field(f.rule_name, '清理规则名称', viewer) || K.field(f.path_category, '清理位置', viewer) || '有一条规则', why: K.field(f.reason, '清理出错原因', viewer) || '没写原因' }))
      .sort((a, b) => b.n - a.n).map(f => ({ n: f.n, text: `${f.place} · ${f.why} · ${f.n} 项` }));
  }

  const cleanupWords = text => esc(text).replace(/访问|碰到|文件大小|缓存|远端分支/g, '<span class="live-unit">$&</span>');
  // “近 7 天 N 轮出错”那栏的原因只在词与词之间折行：两个字以上的词、数和后面的单位各自连着，不拆成“访／问”“运／行”（M1172，跟 M1154、M1155 同一修法）
  const reasonSeg = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const reasonKeep = /(\d+(?:[.,]\d+)*\s?(?:[KMGT]?B|项|次|个|件|分钟|小时|天)|访问|碰到|文件大小|缓存|远端分支)/;
  const reasonUnit = text => `<span class="live-unit">${esc(text)}</span>`;
  // 一段连着的汉字按词分；单字并进前面不到 4 个字的词，开头的单字并进后面的词（“清理出错”“被拒绝”整块折）
  const reasonRun = run => {
    const parts = [];
    let carry = '';
    for (const { segment } of reasonSeg.segment(run)) {
      if (segment.length === 1 && parts.length && parts[parts.length - 1].length < 4) parts[parts.length - 1] += segment;
      else if (segment.length === 1 && !parts.length) carry += segment;
      else { parts.push(carry + segment); carry = ''; }
    }
    if (carry) parts.push(carry);
    return parts.map(part => part.length > 1 ? reasonUnit(part) : esc(part)).join('');
  };
  const reasonWords = text => !reasonSeg ? cleanupWords(text) : String(text ?? '').split(reasonKeep).map((part, i) => i % 2 ? reasonUnit(part)
    : part.split(/([\u3400-\u9fff]+)/).map((piece, j) => j % 2 ? reasonRun(piece) : esc(piece)).join('')).join('');
  const summaryWords = text => text.split(/(\d{2}:\d{2}|\d+ 轮)/).map((part, i) => i % 2 ? reasonUnit(part) : reasonWords(part)).join('');

  function tiles(g, viewer, taskId, status, readAt) {
    if (!g) return `<ul class="cl-tiles is-gray">${[['ok', '清理出错情况'], ['shield', '保护名单'], ['clock', '下次']].map(([i, k]) => `<li>${ICON[i]}<div><b>${k}</b><span>${status}</span></div></li>`).join('')}</ul>`;
    const n = g.week.length, err = g.errors.length, latestError = g.errors[0];
    // 最近出错那一轮写出原因：先露 3 条，其余收进“还有 N 项”（M328）
    const fails = failures(latestError, viewer) || [], restFails = fails.slice(3);
    const failedItems = num(latestError?.error_count) ?? (fails.length ? fails.reduce((sum, f) => sum + f.n, 0) : null);
    const finished = latestError?.finished_at;
    const errorAt = hm(finished);
    const errorSummary = `共 ${n} 轮 · ${interrupted(latestError) ? '最近一次中断 · ' + lastProgress(latestError) : '最近出错的一轮 ' + errorAt}${failedItems == null ? '' : `，${failedItems} 项没办完`}`;
    const failRow = f => `<span>${reasonWords(f.text)}</span>`;
    const failHtml = fails.slice(0, 3).map(failRow).join('') + (restFails.length ? `<details class="cl-fail-more" data-fold-count="${restFails.length}"><summary class="more live-disclosure"><span class="disclosure-closed">还有 ${restFails.reduce((n, f) => n + f.n, 0)} 项</span><span class="disclosure-open">收起</span> <span class="more__chev" aria-hidden="true">›</span></summary>${restFails.map(failRow).join('')}</details>` : '');
    const first = g.last?.result === 'warn' ? `<li data-tone="amber">${ICON.warn}<div><b>部分完成</b><span>${reasonWords(K.field(g.last.error, '运行说明', viewer))}</span></div></li>`
      : err ? `<li data-tone="amber">${ICON.warn}<div><b>${summaryWords(`近 7 天 ${err} 轮出错`)}</b><span>${summaryWords(errorSummary)}</span>${failHtml || `<span>${reasonWords(K.field(latestError.error, '清理出错原因', viewer) || '最近一次出错没有写原因')}</span>`}</div></li>`
      : `<li>${ICON.ok}<div><b>${reasonWords('近 7 天没出错')}</b>${g.week.some(r => r.result === 'warn') ? '' : `<span>${summaryWords(`${n} 轮都跑完`)}</span>`}</div></li>`;
    const hits = g.week.reduce((s, r) => s + (num(r.protected_hits) || 0), 0);
    const deleted = `<span class="live-unit">保护名单</span><wbr><span class="live-unit">${g.unknownProtected ? '至少' : ''}被删 ${g.deleted} 件</span>`;
    const second = g.deleted ? `<li data-tone="red">${ICON.shield}<div><b>${deleted}</b><span>近 7 天 · 要马上看</span></div></li>`
      : g.unknownProtected ? `<li data-tone="gray">${ICON.shield}<div><b>保护名单</b><span>${g.unknownProtected} 轮没记删除件数${g.unknownProtected < n ? `，其余 ${n - g.unknownProtected} 轮均为 0 件` : ''}</span></div></li>`
      : `<li>${ICON.shield}<div><b>${deleted}</b><span>${cleanupWords('近 7 天一直是 0' + (hits ? ` · 碰到保护名单 ${hits} 次，都跳过了` : ''))}</span></div></li>`;
    const seconds = interrupted(g.last) ? null : num(g.last?.duration_seconds) ??
      (at(g.last?.started_at) ? (at(g.last.finished_at) - at(g.last.started_at)) / 1000 : null);
    const duration = seconds == null ? '' : ` · 用时 ${seconds < 60 ? seconds + ' 秒' : Math.round(seconds / 60) + ' 分钟'}`;
    const lastNote = interrupted(g.last) ? '上次中断，实际用时不详'
      : g.last ? `上次 ${hm(g.last.finished_at)} ${g.last.result === 'ok' ? '跑完' : '结束'}${duration}` : '';
    const nextAt = g.next ? new Date(g.next).toISOString() : '';
    const nextText = g.next ? `下次${g.estimated ? '约 ' : ' '}${hm(nextAt)}` : '下次';
    const runNote = g.running && g.previous ? esc(`${U.archiveStamp(g.running.started_at)} 开始，还没确认是否已结束`)
      : g.running ? `<span class="task-result" data-state="running" data-result="running"><i class="task-dot" data-state="running" aria-hidden="true"></i>正在跑</span>${hm(g.running.started_at) ? ` <span class="live-unit">${esc(hm(g.running.started_at))} 开始</span>` : ''}` : U.nowrap(lastNote);
    const currentProgress = g.running && progress(g.running, viewer, g);
    const progressLine = g.running && [g.previous && currentProgress && '上次进度', U.visitorPrivateText(currentProgress, viewer) || cleanupWords(currentProgress)].filter(Boolean).join(' · ');
    const nextNote = [runNote, progressLine, ...[
      g.estimated && `下次时间按上次结束加 ${g.hours} 小时估算`,
      !g.running && g.last && !interrupted(g.last) && g.hours && `超过 ${lateHours(g.hours)} 小时没跑完一轮就标“没按时跑”`].filter(Boolean).map(cleanupWords)].filter(Boolean).join('<br>');
    const task = taskId ? `<span><a href="/live/task/?id=${encodeURIComponent(taskId)}#run-results"><span class="live-unit">计划任务里</span><wbr>${U.withChevron('每一轮的记录')}</a></span>` : '';
    const nextGap = g.running || g.next ? '' : interrupted(g.last) ? '计划任务没给下次时间' : g.hours ? K.waitMissing(readAt, g.c, 'next_run_at', viewer) : '未给定时安排';
    const third = `<li${g.previous || g.estimated || !g.next ? ' data-tone="gray"' : ''}>${ICON.clock}<div><b>${esc(nextText)}</b>${!g.next && nextGap ? `<span>${nextGap}</span>` : ''}${nextNote ? `<span>${nextNote}</span>` : ''}${task}</div></li>`;
    // 按需更新快核（M928）核法：E:/PCConfig/tools/auto_cleanup_conversations.py 的 preserve_quotes，现 Codex、Claude 清前确认原话已存，缺时补存并回读，通过才继续；变了改下方提示
    const kept = num(g.last?.skipped_unsaved_conversations);
    const emptyWeek = g.last ? '近 7 天没有已结束的清理记录' : status;
    const firstTile = n ? first : `<li data-tone="gray">${ICON.ok}<div><b>清理出错情况</b><span>${emptyWeek}</span></div></li>`;
    const secondTile = n ? second : `<li data-tone="gray">${ICON.shield}<div><b>保护名单</b><span>${emptyWeek}</span></div></li>`;
    return `<ul class="cl-tiles">${firstTile}${secondTile}${third}</ul>${kept ? `<p class="cl-foot"><b>${kept} 个</b>原话没存完的对话先留着，存完再清</p>` : ''}`;
  }

  const ruleRemoved = r => removalBytes(r) ?? (r.bytes_basis === 'removed_logical_bytes' && !r.removal_gap ? num(r.freed_bytes) : null);
  function rules(g, viewer, status) {
    const { visible, hidden } = K.splitRows(g?.last?.rules, viewer);
    const withheld = K.hiddenRows(hidden, '清理规则记录', '规则名称和删除量');
    const list = visible.map(r => ({ ...r, removed: ruleRemoved(r) })).filter(r => r.removed > 0 || r.quarantined_bytes > 0)
      .sort((a, b) => b.removed - a.removed || b.quarantined_bytes - a.quarantined_bytes);
    if (!g?.last) return `<p class="cl-sub">${status}</p>`;
    if (!list.length) return `<p class="cl-sub">${esc(withheld || (emptyRemoval(g.last) && !g.last.quarantine ? '最近一轮没有到期要删的。' : '最近一轮没有按规则确认的删除量。'))}</p>`;
    const sum = list.reduce((n, r) => n + r.removed, 0), name = r => ruleLabel(r, viewer);
    const row = (r, i) => {
      const amounts = [r.removed > 0 && `删除 ${K.size(r.removed)}`, r.quarantined_bytes > 0 && `挪入 ${K.size(r.quarantined_bytes)}`];
      return `<li><i style="background:${RULE_HUES[Math.min(i, RULE_HUES.length - 1)]}"></i><span>${cleanupWords(name(r))}</span><b>${amounts.filter(Boolean).map(esc).join('<br>')}</b></li>`;
    };
    // 规则多时先列腾出最多的 5 条，其余收进“展开”，免得这一栏比右边的走势图长出一大截、右边空着（M503）
    const shown = list.length > 6 ? 5 : list.length, rest = list.slice(shown);
    const more = rest.length ? `<details class="cl-rules-more" data-fold-count="${rest.length}" data-key="rules-more"><summary class="more live-disclosure"><span class="disclosure-closed">展开（还有 ${rest.length} 条）</span><span class="disclosure-open">收起</span> <span class="more__chev" aria-hidden="true">›</span></summary><ul class="cl-rules">${rest.map((r, i) => row(r, i + shown)).join('')}</ul></details>` : '';
    const bar = sum ? `<span class="cl-rulebar" role="img" aria-label="${esc(list.filter(r => r.removed).map(r => `${name(r)} 删除 ${K.size(r.removed)}`).join('，'))}">${list.map((r, i) => `<i style="width:${(r.removed / sum * 100).toFixed(2)}%;background:${RULE_HUES[Math.min(i, RULE_HUES.length - 1)]}"></i>`).join('')}</span>` : '';
    return `${bar}<ul class="cl-rules">${list.slice(0, shown).map(row).join('')}</ul>${more}${withheld ? `<p class="cl-sub">${esc(withheld)}</p>` : ''}`;
  }

  // —— 各盘空闲走势：共用曲线，按北京自然日标注（几条线、还没开始记、缺测斜线、清理那一下的绿点） ——
  // 横轴是含今天的 30 个北京自然日。开头缺的在图外写“还没开始记”，中间和末尾缺的画斜线写“没记录”，
  // 这两处都是图上各盘全都没有读数的地方；哪块盘比别的盘晚开始记，标题行写明它从哪天起才有记录（M1336）。
  const dayStart = t => Date.parse(`${K.dayId(t)}T00:00:00+08:00`);
  function trendData(d, g, now = Date.now(), visitorAt = null) {
    const vols = (d?.volumes || []).filter(v => K.letter(v) !== 'F');
    const runs = (g?.week || []).filter(r => at(r.started_at) && at(r.finished_at));
    const upper = Math.max(now, at(d?.at) ?? -Infinity, at(visitorAt) ?? -Infinity);
    const win = 30, today = dayStart(upper), from = today - (win - 1) * DAY, to = today + DAY - 1;
    const series = [];
    for (const v of vols.sort(K.order)) {
      const id = K.letter(v);
      const pts = K.trail(v, d).filter(([t]) => t >= from && t <= upper);
      const real = pts.filter(p => p[1] != null);
      if (real.length) series.push({ id, v, pts, color: K.hue(v), short: real.at(-1)[0] - real[0][0] < 3 * DAY });
    }
    if (!series.length) return null;
    const real = series.flatMap(s => s.pts.filter(p => p[1] != null).map(p => p[0]));
    const first = Math.min(...real), last = Math.max(...real);
    const recordedDays = new Set(real.map(dayStart));
    const firstDay = dayStart(first);
    const gaps = [];
    for (let t = firstDay + DAY; t <= today; t += DAY) {
      if (recordedDays.has(t)) continue;
      const end = Math.min(t + DAY, to), prev = gaps.at(-1);
      if (prev?.[1] === t) prev[1] = end;
      else gaps.push([t, end]);
    }
    const marks = [];
    for (const r of runs) for (const x of r.volumes || []) {
      const bytes = removalBytes(diskRemoval(r, x));
      if (!(bytes >= 50 * K.GiB) || !Number.isFinite(x.free_after) || !series.some(s => s.id === K.letter(x))) continue;
      marks.push({ id: K.letter(x), t: at(r.finished_at), v: x.free_after, bytes, partial: !removalComplete(r, diskRemoval(r, x) || {}, x) });
    }
    const late = series.map(s => ({ id: s.id, at: s.pts.find(p => p[1] != null)[0] })).filter(s => dayStart(s.at) > firstDay);
    return { series, from, to, win, last: recordedDays.has(today) ? null : last,
      before: firstDay > from ? [from, firstDay] : null, gaps, marks, late };
  }

  function ticks(max) {
    const unit = [1, K.KiB, K.MiB, K.GiB].findLast(n => n <= max) || 1;
    const steps = max >= K.TiB ? [256, 512, 1024, 2048, 4096, 8192] : [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 400, 512];
    const step = steps.map(n => n * unit).find(n => n * 4 >= max) || Math.ceil(max / (4 * unit)) * unit;
    const top = Math.max(step, Math.ceil(max / step) * step);
    return { top, list: Array.from({ length: top / step + 1 }, (_, i) => ({ n: i * step, text: i ? K.size(i * step) : '0' })) };
  }

  function trendReading(data, time) {
    const day = K.dayId(time);
    return data.series.flatMap(series => {
      const point = series.pts.filter(([t, n]) => n != null && K.dayId(t) === day)
        .reduce((best, p) => !best || Math.abs(p[0] - time) < Math.abs(best[0] - time) ? p : best, null);
      return point ? [{ series, point }] : [];
    });
  }

  function drawTrend(host, data) {
    if (!host) return;
    if (!data) { host.innerHTML = '<p class="cl-sub">各盘的空闲走势还没有记录。</p>'; return; }
    // 还没开始记、没记录的地方是图上每块盘都没有读数；只画了一块盘时直接写盘符
    const whose = data.series.length === 1 ? `${data.series[0].id} 盘` : '各盘都';
    const W = Math.max(320, host.clientWidth || 720), H = 236, L = 64, R = 34, T = 30, B = 26;
    const x = t => L + (t - data.from) / (data.to - data.from) * (W - L - R);
    const C = window.LiveChart, peaks = [];
    const bounds = C.limits(data.series.map(s => s.pts.map(p => p[1]).filter(Number.isFinite)));
    const ax = ticks(bounds.max * 1.04), y = n => T + (1 - Math.min(n / ax.top, 1)) * (H - T - B);
    const svg = [`<svg class="cl-trend__svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="各盘空闲走势">`,
      '<defs><pattern id="cl-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="rgb(140 140 150 / .06)"/><line x1="0" y1="0" x2="0" y2="7" stroke="rgb(140 140 150 / .28)" stroke-width="2"/></pattern></defs>'];
    for (const tk of ax.list) svg.push(`<line class="cl-grid" x1="${L}" x2="${W - R}" y1="${y(tk.n).toFixed(1)}" y2="${y(tk.n).toFixed(1)}"/><text class="cl-ytxt" x="${L - 10}" y="${(y(tk.n) + 4).toFixed(1)}" text-anchor="end">${esc(tk.text)}</text>`);
    if (data.before) {
      const x0 = x(data.before[0]), x1 = x(data.before[1]);
      svg.push(`<rect class="cl-before" x="${x0.toFixed(1)}" y="${T}" width="${(x1 - x0).toFixed(1)}" height="${H - T - B}"/><line class="cl-start" x1="${x1.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${T}" y2="${H - B}"/>`);
    }
    let namedGap = false;
    for (const [a, b] of data.gaps) {
      const x0 = x(a), x1 = x(b);
      svg.push(`<rect x="${x0.toFixed(1)}" y="${T}" width="${(x1 - x0).toFixed(1)}" height="${H - T - B}" fill="url(#cl-hatch)"/>`);
      const label = `${whose}没记录`;
      if (!namedGap && x1 - x0 > label.length * 13 + 8) {
        namedGap = true;
        svg.push(`<text class="cl-gaptxt" x="${((x0 + x1) / 2).toFixed(1)}" y="${T - 8}" text-anchor="middle">${esc(label)}</text>`);
      }
    }
    const n = Math.max(2, Math.min(5, Math.floor((W - L - R) / 130)));
    for (let i = 0; i < n; i++) { const t = data.from + (data.to - data.from) * i / (n - 1); svg.push(`<text class="cl-xtxt" x="${x(t).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${esc(i === n - 1 ? '今天' : K.dayKey(t))}</text>`); }
    const ends = [], fresh = [];
    for (const s of data.series) {
      const real = s.pts.filter(p => p[1] != null), [lastAt, lastFree] = real.at(-1);
      const dot = ([t, v]) => svg.push(`<circle class="cl-dot" cx="${x(t).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.6" fill="${s.color}"><title>${esc(`${K.volName(s.v)} ${K.dayKey(t)} 空闲 ${K.size(v)}`)}</title></circle>`);
      if (s.short) {
        const byDay = new Map(real.map(p => [K.dayKey(p[0]), p]));
        byDay.forEach(dot);
        const [t0, v0] = real[0];
        fresh.push({ s, x: x(t0) - 8, y: y(v0) });
      } else {
        const runs = [];
        for (const p of real) {
          const prev = runs.at(-1);
          if (prev && dayStart(p[0]) - dayStart(prev.at(-1)[0]) <= DAY) prev.push(p);
          else runs.push([p]);
        }
        const t = C.trace(runs, x, y, { min: 0, max: ax.top }, { color: s.color, straight: true, marks: peaks });
        s.bins = t.bins;
        for (const run of runs) if (run.length === 1) dot(run[0]);
        if (t.band) svg.push(`<path d="${t.band}" fill="${s.color}" opacity=".14"/>`);
        const style = data.series.indexOf(s) > 1 ? ' style="stroke-width:1.6;opacity:.72"' : '';
        if (t.line) svg.push(`<path class="cl-line" d="${t.line}" stroke="${s.color}"${style}><title>${esc(`${K.volName(s.v)} ${K.dayKey(lastAt)} 空闲 ${K.size(lastFree)}`)}</title></path>`);
      }
      if (!s.short) ends.push({ s, y: y(lastFree), x: x(lastAt) });
    }
    svg.push(C.extremes(peaks, L, W - R, T, H - B, v => K.size(v)));
    // 几个盘同一时候刚开始记、空闲又差不多时，“X 盘刚开始记”会叠在一起：横向挨着的往下错开一行，到底了整体往上收（M937）。
    fresh.sort((a, b) => a.y - b.y);
    fresh.forEach((f, i) => { for (const g of fresh.slice(0, i)) if (Math.abs(g.x - f.x) < 110) f.y = Math.max(f.y, g.y + 17); });
    const lift = fresh.length ? Math.max(0, Math.max(...fresh.map(f => f.y)) - (H - B - 4)) : 0;
    for (const f of fresh) svg.push(`<text class="cl-newtxt" x="${f.x.toFixed(1)}" y="${(f.y - lift + 4).toFixed(1)}" text-anchor="end" fill="${f.s.color}">${esc(`${K.letter(f.s.v)} 盘刚开始记`)}</text>`);
    ends.sort((a, b) => a.y - b.y);
    // 盘符贴着各自的线尾、互相不压。两条线的线尾几乎一样高（差不到 8px）时，两个字母左右并排、放在两条线尾中间那个高度；
    // 别的挨得近的合成一串。现在 13px 粗体的文字框实量 18px，按 21px 排开；
    // 整串不出图顶，最下面那个字母的底边留在底线上方 4px，不贴横轴日期（M1009）
    const gap = 21, floor = H - B - 13, slots = [];
    for (const e of ends) { const s = slots.at(-1); if (s && s.items.length === 1 && e.y - s.y < 8 && Math.abs(e.x - s.items[0].x) < 7 && K.letter(e.s.v) && K.letter(s.items[0].s.v)) { s.items.push(e); s.y = (s.y + e.y) / 2; } else slots.push({ items: [e], y: e.y }); }
    const runs = slots.map(s => ({ items: [s], at: s.y }));
    const place = r => { const n = r.items.length; r.at = Math.max(T, Math.min(floor - (n - 1) * gap, r.items.reduce((sum, s, i) => sum + s.y - i * gap, 0) / n)); };
    for (let merged = true; merged;) {
      merged = false; runs.forEach(place);
      for (let i = 1; i < runs.length && !merged; i++) if (runs[i].at < runs[i - 1].at + runs[i - 1].items.length * gap) { runs[i - 1].items.push(...runs.splice(i, 1)[0].items); merged = true; }
    }
    runs.forEach(r => r.items.forEach((s, i) => s.items.forEach((e, j) => { e.ly = r.at + i * gap; e.lx = Math.max(...s.items.map(item => item.x)) + j * 14; })));
    for (const e of ends) svg.push(`<text class="cl-end" x="${(e.lx + 8).toFixed(1)}" y="${(e.ly + 4).toFixed(1)}" fill="${e.s.color}">${esc(K.letter(e.s.v) || K.volName(e.s.v))}</text>`);
    const big = [...data.marks].sort((a, b) => b.bytes - a.bytes);
    big.forEach((m, i) => {
      const mx = x(m.t), my = y(m.v);
      svg.push(`<circle class="cl-mark" cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.5"/>`);
      if (i) return;
      const label = `自动清理${m.partial ? '至少' : ''}删除 ${K.size(m.bytes)}`, w = label.length * 12.5 + 8, px = Math.min(Math.max(L, mx - w + 14), W - R - w), py = Math.max(2, my - 32);
      svg.push(`<line class="cl-mark__stem" x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${(py + 20).toFixed(1)}" y2="${(my - 5).toFixed(1)}"/><rect class="cl-mark__pill" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="20" rx="10"/><text class="cl-mark__txt" x="${(px + w / 2).toFixed(1)}" y="${(py + 14).toFixed(1)}" text-anchor="middle">${esc(label)}</text>`);
    });
    svg.push('<g class="cl-guide" aria-hidden="true"></g></svg>', '<div class="cl-hover" role="tooltip" hidden></div>');
    if (data.before) {
      const [a, b] = data.before, start = K.dayKey(a), end = K.dayKey(b - 1);
      svg.push(`<p class="cl-sub">${esc(start === end ? start : start + ' 至 ' + end)} ${esc(whose)}还没开始记</p>`);
    }
    host.innerHTML = svg.join('');
    const plot = host.querySelector('svg'), tip = host.querySelector('.cl-hover'), guide = plot.querySelector('.cl-guide');
    function show(clientX) {
      const rect = plot.getBoundingClientRect();
      const pos = Math.max(L, Math.min(W - R, (clientX - rect.left) * W / rect.width));
      const t = data.from + (pos - L) / (W - L - R) * (data.to - data.from);
      const readings = trendReading(data, t);
      guide.innerHTML = `<line x1="${pos}" x2="${pos}" y1="${T}" y2="${H - B}"/>` +
        readings.map(({ series, point: [ts, value] }) => `<circle cx="${x(ts)}" cy="${y(value)}" r="4" fill="${series.color}"/>`).join('');
      const previous = !readings.length;
      const displayed = previous ? data.series.flatMap(series => {
        const point = series.pts.findLast(([ts, value]) => value != null && ts < dayStart(t));
        return point ? [{ series, point }] : [];
      }) : readings;
      tip.innerHTML = `<b>${esc(K.dayKey(t))}</b>` + displayed.map(({ series, point: [ts, value] }) => {
        const time = U.time(new Date(ts).toISOString());
        const recorded = previous ? `${K.dayKey(ts)}（${time} 的数）` : time;
        const range = !previous && series.bins && C.rangeAt(series.bins, ts);
        const extra = range && range[0] < range[1] ? ' · ' + range.map(v => K.size(v)).join(' – ') : '';
        return `<span>${esc(K.volName(series.v))} 还剩 ${esc(K.size(value))} · ${esc(recorded + extra)}</span>`;
      }).join('');
      tip.hidden = false;
      tip.style.left = `${Math.max(0, Math.min(host.clientWidth - tip.offsetWidth, pos + 12))}px`;
    }
    U.pointing(plot, e => { host._hoverX = e.clientX; show(e.clientX); }, () => {
      host._hoverX = null; tip.hidden = true; guide.innerHTML = '';
    });
    if (host._hoverX != null) show(host._hoverX);
  }

  const scheduleNode = document.getElementById('cleanup-schedule');
  const scheduleFallback = scheduleNode?.textContent;
  function cleanupSchedule(reading) {
    const { hours, c } = reading || {};
    const interval = hours ? `每 ${hours} 小时` : '';
    const fallbackNote = c?.interval_source === 'fallback' ? '（计划任务的设置这次没读到，先按默认算）' : '';
    const cycle = interval && `${interval}清一轮${fallbackNote}`;
    if (c?.boot_trigger !== true) return cycle ? `${cycle}：` : scheduleFallback;
    const delay = c.boot_delay_seconds;
    if (!(delay > 0)) {
      if (!cycle) return '开机时清一轮：';
      return fallbackNote ? `${cycle}，开机时也清一轮：` : `${interval}和开机时各清一轮：`;
    }
    const delayText = delay % 60 === 0 ? `${delay / 60} 分钟` : `${delay} 秒`;
    return cycle ? `${cycle}，开机 ${delayText}后也清一轮：` : `开机 ${delayText}后清一轮：`;
  }

  let lastTrend = null, observer = null, lastCleanup, readingViewer;
  const volumeReadings = new Map();
  function render(d, viewer = 'public', withheld = '', nextAt, meta) {
    const card = document.getElementById('cleanup-card');
    if (!card) return;
    if (viewer !== readingViewer || !d) { readingViewer = viewer; lastCleanup = null; volumeReadings.clear(); }
    const current = digest(d);
    if (scheduleNode) scheduleNode.textContent = cleanupSchedule(current);
    if (Array.isArray(current?.c?.runs)) lastCleanup = current;
    const g = Array.isArray(current?.c?.runs) ? current : lastCleanup;
    const old = g && g !== current && (g.c.at || g.last?.finished_at);
    if (g) {
      const sample = at(g.c.at) || at(g.running?.progress_at);
      g.previous = g !== current || U.offline() || meta?.source === 'fallback' || U.isStale(g.c) ||
        (sample && g.c.stale_after > 0 && (at(meta?.visitorAt) || Date.now()) - sample > g.c.stale_after * 1000);
    }
    const status = withheld ? esc(withheld) : Array.isArray(g?.c?.runs) ? '还没有已完成的清理记录' : K.waitMissing(nextAt, current?.c, 'runs', viewer);
    K.put(document.getElementById('cleanup-pill'), (g ? pill(g) : '') + (old ? `（${hm(old)} 的数） · ${K.waitMissing(nextAt, current?.c, 'runs', viewer)}`
      : !g && !withheld ? K.waitMissing(nextAt, d?.cleanup, 'runs', viewer) : ''));
    K.put(document.getElementById('cleanup-policy'), g?.c.quarantine || g?.last?.quarantine
      ? '可重建的缓存直接删。临时文件等先挪到同盘待删区，暂不腾空间，通常留 30 天。每盘上限取 150 GB 和该盘总容量的 20% 中较小者。超限或空闲空间低于警戒线时，只提前清这块盘，从最老的一批开始。G、H 盘的备份后悔期目录另算。'
      : '按各自的保留期处理缓存、临时目录和旧 AI 对话。');
    const bin = d?.recycle_bin;
    const excludedText = Array.isArray(bin?.excluded_volumes) && bin.excluded_volumes.length
      ? `${bin.excluded_volumes.join('、')} 盘不动。`
      : '全盘覆盖（含 D 盘及带回收站的可移动盘）。';
    K.put(document.getElementById('recycle-policy'), bin?.retention_days === 30 && bin.ai_retention_hours === 720
      ? `回收站每小时检查，可重建的缓存随查随清，其余普通项和残缺异常项留满 30 天。空间紧张时也只清到期的。G、H 盘都留满 30 天，${excludedText}`
      : bin?.retention_days === 7 && bin.ai_retention_hours === 0
        ? `按上次回收站记录，每小时检查一次，登记的 AI 产物可立即清理，其他留 7 天。${excludedText}`
        : `回收站另算，每小时检查一次。${excludedText}`);
    K.put(document.getElementById('cleanup-withheld'), withheld ? ` · ${esc(withheld)}` : '');
    K.put(document.getElementById('cleanup-total'), total(g, viewer, status));
    const hasDiskRemoval = Object.values(g?.last?.removed_by_volume || {}).some(row => removalBytes(row) != null);
    K.put(document.getElementById('cleanup-vols-k'), hasDiskRemoval ? '各盘 · 最近一轮删除 / 现在还剩' : '各盘 · 现在还剩');
    K.put(document.getElementById('cleanup-vols'), volumes(d, g, viewer, nextAt));
    K.put(document.getElementById('cleanup-tiles'), tiles(g, viewer, d?.cleanup?.task_id, status, nextAt));
    K.put(document.getElementById('cleanup-rules'), rules(g, viewer, status));
    const data = trendData(d, g, Date.now(), meta?.visitorAt);
    const late = data?.late.map(s => `${s.id} 盘 ${K.dayKey(s.at)} 起才有记录`).join('，');
    K.put(document.getElementById('cleanup-trend-k'), data ? `各盘空闲 · 近 ${data.win} 天${data.last ? ` · 读数截至 ${esc(K.dayKey(data.last))}` : ''}${late ? ` · ${esc(late)}` : ''}` : '各盘空闲');
    const host = document.getElementById('cleanup-trend');
    const key = JSON.stringify(data);
    if (key !== lastTrend?.key || host.clientWidth !== lastTrend?.w) { lastTrend = { key, w: host.clientWidth, data }; drawTrend(host, data); }
    if (!observer && typeof ResizeObserver === 'function') {
      let trendFrame = 0;
      observer = new ResizeObserver(() => {
        if (trendFrame) return;
        trendFrame = requestAnimationFrame(() => {
          trendFrame = 0;
          if (lastTrend && host.clientWidth !== lastTrend.w) { lastTrend.w = host.clientWidth; drawTrend(host, lastTrend.data); }
        });
      });
      observer.observe(host);
    }
  }
  window.StorageCleanup = { render, digest, alarm, failures, trendData, ticks, trendReading };
})();
