(() => {
  const U = window.LiveUI, { esc } = U;
  const pages = window.ProjectPages ||= {};
  const digits = new Intl.NumberFormat('zh-CN');
  const n = value => Number.isFinite(value) ? digits.format(value) : '';
  const bytes = value => Number.isFinite(value) ? U.trafficBytes(value) : '';
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  const missing = () => window.ProjectAdditions.missing();
  const dated = (stamp, at) => typeof at === 'string' && /^\d{4}-\d\d-\d\d/.test(at) ?
    stamp(at).replace(/^(?:(\d{4})-)?(\d\d)-(\d\d)/, (_, y, m, d) => `${y ? y + '年' : ''}${+m}月${+d}日`) : '';
  const line = (label, value, note = '') => `<div class="b2-line"><span>${esc(label)}</span><b>${esc(value || missing())}</b>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
  const read = (value, unit) => Number.isFinite(value) ? `${n(value)} ${unit}` : '';
  const stat = (label, value, ...notes) => `<div class="b2-stat"><span>${esc(label)}</span><b>${esc(value || missing())}</b>${notes.filter(Boolean).map(note => `<small>${esc(note)}</small>`).join('')}</div>`;
  const stats = (...values) => `<div class="b2-stats">${values.join('')}</div>`;
  const paragraph = text => text ? `<p class="b2-lead">${esc(text)}</p>` : '';
  const note = text => text ? `<p class="b2-note">${esc(text)}</p>` : '';
  const tag = (text, tone = '') => text ? `<span class="b2-badge" data-tone="${tone}">${esc(text)}</span>` : '';
  const backup = id => '/live/backup/?id=' + id + '#copies-section';
  const project = (id, anchor = '') => '/live/project/?id=' + id + anchor;
  const paths = {
    config: 'm3 7 9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
    wechat: 'M4 5h16v11h-8l-5 4v-4H4z M8 10h1m3 0h1m3 0h1',
    artifacts: 'M3 6h7l2 2h9v12H3z',
    changes: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l4 2',
    repo: 'M3 6a9 3 0 1 0 18 0A9 3 0 1 0 3 6Zm0 0v12c0 4 18 4 18 0V6M3 12c0 4 18 4 18 0',
    'b2-go': 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
    file: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6',
    aicli: 'M3 4h18v13H3zm9 13v4m-5 0h10',
    verification: 'M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z m-4 10 3 3 5-5',
    growth: 'M4 19h16 M6 15v-4m6 4V5m6 10V8',
    ledger: 'M12 6C8 3 4 4 2 5v15c4-2 7-2 10 0 3-2 6-2 10 0V5c-4-2-8-1-10 1v14',
  };
  const icon = key => {
    if (key === 'wechat') {
      const logo = window.LiveBrands?.img('微信', { cls: 'b2-icon b2-brand-icon', size: 20 });
      if (logo) return logo;
    }
    return paths[key] ? `<svg class="b2-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>` : '';
  };
  const headingIcon = key => icon(({ 'dev-retained': 'artifacts', restore: 'repo', stored: 'config', installed: 'aicli', 'aicli-interface': 'aicli', unpushed: 'file' })[key] || key);
  const settings = { separateHistory: true, fixedGrid: true, changeLabel: '最近改动', headingIcon, compactChangeNotes: true };
  const repoLines = (...rows) => `<div class="b2-repo-lines">${rows.join('')}</div>`;

  function repoCutoffs(left) {
    const repo = left.find(b => b.key === 'repo'), local = left.find(b => b.key === 'unpushed');
    if (!repo || !local || local.note.hidden) return;
    const cutoff = local.note.textContent.replace(/^数据截至\s*/, '').trim();
    if (!cutoff) return;
    const size = repo.cut.hidden ? '' : repo.cut.textContent.replace(/^截至\s*/, '').trim();
    U.html(repo.cut, esc(join(size && '规模截至 ' + size, '改动截至 ' + cutoff)), false);
    repo.cut.hidden = false;
    local.note.hidden = true;
  }

  function common(proj, graph, board, h) {
    board.dataset.b2 = proj.id;
    const rows = new Map((proj.sections || []).flatMap(s => (s.metrics || []).map(m => [m.id, m])));
    const metric = id => rows.get(id) || {};
    const value = id => metric(id).value;
    const date = at => dated(h.stamp, at);
    const link = (url, title) => `<a class="b2-link" href="${esc(h.route(url))}">${esc(title)} <span aria-hidden="true">›</span></a>`;
    const jump = (...items) => `<ul class="b2-jumps">${items.map(([url, title, image = 'file']) =>
      `<li><a class="b2-link" href="${esc(h.route(url))}">${icon(image)}<span>${esc(title)}</span><span aria-hidden="true">›</span></a></li>`).join('')}</ul>`;
    function card(key, title, html, reading = {}, description = '') {
      const b = graph(key, title);
      b.group = key;
      if (html !== null) U.html(b.viz, html || note(missing()), false);
      for (const btn of b.viz.querySelectorAll('[data-b2-fold]:not([aria-expanded])')) {
        U.fold(btn, btn.nextElementSibling);
        btn.addEventListener('click', () => {
          btn.firstChild.textContent = btn.getAttribute('aria-expanded') === 'true' ? '收起 ' : btn.dataset.b2Fold + ' ';
        });
      }
      if (description) U.html(b.explain, esc(description), false);
      b.explain.hidden = !description;
      const at = date(reading.at || reading.source_at);
      U.html(b.cut, at ? '截至 ' + esc(at) : '', false);
      b.cut.hidden = !at;
      return b;
    }
    const copies = id => h.additions.backups?.sets?.find(row => row.id === id) || {};
    const next = (id, tier) => {
      const copy = copies(id)[tier];
      const tasks = h.additions.tasks;
      const task = copy?.task_id && [...(tasks?.items || []), ...(tasks?.groups || []).flatMap(g => g.items || [])].find(t => t.id === copy.task_id);
      const at = task?.next_run_at || task?.next_at || task?.next || copy?.next_run_at;
      const state = task?.state || copy?.task_state;
      const enabled = task?.enabled ?? copy?.enabled;
      const gap = window.ProjectAdditions.readingGap(task || copy, '备份排程');
      if (gap) return esc(gap);
      const label = enabled === false || state === 'disabled' || task?.not_running_reason === 'disabled' ? '已停用'
        : state === 'running' || copy?.running ? '本轮进行中'
        : task?.scheduler_readable === false || task?.source_readable === false ? '这次未能读取备份排程'
        : Date.parse(at) > Date.now() ? date(at)
        : enabled && state !== 'unknown' && (at || copy?.next_run_at === null || task?.next_at === null || task?.next === null)
          && (!at || Number.isFinite(Date.parse(at))) ? '待排下次' : '';
      if (!label) return esc(window.ProjectAdditions.missing('备份记录未提供下次排程'));
      return copy?.task_id ? link('/live/task/?id=' + encodeURIComponent(copy.task_id), label) : esc(label);
    };
    return { metric, value, date, link, jump, card, copies, next };
  }

  function diskCopy(label, row, date) {
    const at = date(row?.content_at), checked = date(row?.confirmed_at || row?.checked_at);
    const success = row?.state === 'complete' && row?.refresh_state !== 'failed';
    const status = row?.outcome?.state === 'mostly_successful' ? row.status_text || '本轮部分成功'
      : row?.outcome?.state === 'failed' ? '本轮未完成' : '';
    return `<div class="b2-copy">${tag(label, status ? 'warn' : at && success ? 'ok' : '')}
      <span>${esc(join(status, at || (checked && '最近确认 ' + checked)) || missing())}</span>
      ${at && checked && checked !== at ? `<small>${esc('核对 ' + checked)}</small>` : ''}</div>`;
  }

  pages['devconfig-backup'] = {
    ...settings,
    ownsSections: true, reads: ['backups', 'tasks'], artifactLabel: '', compactArtifacts: true,
    artifactFileIcon: true, unpushedGroup: 'repo', orderSections: repoCutoffs, pictureSide: 'right',
    grid: ['config', 'wechat', 'repo', 'artifacts', 'changes', 'b2-go'],
    headline(m) {
      const { available, planned, optional_absent } = m?.value || {};
      if (Number.isFinite(available)) return { label: '装进箱的配置', value: available, unit: '处',
        sub: join(Number.isFinite(planned) && '计划 ' + n(planned), Number.isFinite(optional_absent) && '本机缺 ' + n(optional_absent)) };
    },
    adapt: p => ({ ...p, about: '把开发和日用软件的设置打成一包，换机时可找回。微信原件也单独留副本。' }),
    board(proj, viewer, graph, board, h) {
      const { metric, value: v, date, link, jump, card, copies, next } = common(proj, graph, board, h);
      const sources = v('sources') || {}, size = v('package_size') || {}, boundary = v('capture_boundary') || {}, compression = v('compression') || {};
      const completed = v('config_completed'), filesAt = metric('files').at, captured = metric('capture_boundary').at;
      const configAt = date(completed), wechatAt = date(v('wechat_completed'));
      // 先写包回执，热备和清理后才写采集回执。只合并成包后五分钟内的记录。
      const completedMs = Date.parse(completed);
      const filesDiffer = filesAt && Date.parse(filesAt) !== completedMs;
      const captureDelay = Date.parse(captured) - completedMs;
      const samePackage = !filesDiffer && captureDelay >= 0 && captureDelay <= 5 * 60_000;
      // 采集回执只给跳过总数。沿用和未收录分项在对应配置包的来源说明里。
      const skippedDetail = [];
      if (samePackage && Date.parse(metric('sources').at) === completedMs) {
        for (const [, count, kind] of (sources.explanation_text || '').matchAll(/(\d+) 个文件(沿用上一包|未收录)/g))
          skippedDetail.push(`${kind === '沿用上一包' ? '沿用旧版' : kind} ${count} 个`);
      }
      const captureTitle = samePackage ? '这包采集与恢复的边界' : join('采集与恢复的边界',
        date(captured) || (Object.keys(boundary).length && '未提供采集时刻'),
        boundary.skipped_file_count > 0 && '有文件跳过', boundary.warning_count > 0 && read(boundary.warning_count, '条文件警告'));
      const copiesBody = (id, title, nextLabel) => {
        const data = copies(id);
        return `<div class="b2-copies">${diskCopy('G 盘', data.g, date)}${diskCopy('H 盘', data.h, date)}</div>
          <div class="b2-foot"><span>${nextLabel} ${next(id, 'g')}</span>${link(backup(id), title)}</div>`;
      };
      const retained = v('retained'), configuredKeep = copies('devconfig').mechanism?.g_policy?.retention_count;
      const capture = boundary.skipped_file_count > 0 ? '这包有文件跳过' : boundary.warning_count > 0 ? '完成，有文件警告' : '';
      return [
        card('config', '开发配置包', paragraph(configAt && join('最新一包 ' + configAt, read(sources.available, '处配置'), samePackage && capture)) +
          stats(stat('装进箱的配置', read(sources.available, '处'), join(Number.isFinite(sources.planned) && '计划 ' + n(sources.planned), Number.isFinite(sources.optional_absent) && '本机缺 ' + n(sources.optional_absent))),
            stat('有意不装', read(v('exclusions'), '处')), stat('包里实际文件', read(v('files'), '个'),
              filesDiffer && date(filesAt)),
            stat('包大小', bytes(size.bytes), join(size.original_bytes && '原 ' + bytes(size.original_bytes), Number.isFinite(compression.percent) && '压小 ' + n(Math.round(compression.percent)) + '%'))) +
          line('通过完整性检查的数据库副本', read(v('sqlite'), '个')) +
          '<h3>' + esc(captureTitle) + '</h3>' +
          stats(stat('本轮采集跳过', read(boundary.skipped_file_count, '个'), ...skippedDetail), stat('采完又变化', read(boundary.changed_after_capture_count, '个'), '采集期间又改过'),
            stat('文件核对方式', boundary.capture_consistency && '逐文件核验', '各文件采集时间不同'),
            stat('恢复入口', '配置包副本', '按所需日期选一包')) +
          copiesBody('devconfig', '副本详情 · 备份页', '下一包'),
          { at: samePackage && captured },
          '包内核查按文件做，选好恢复日期后，先从备份页取对应配置包。'),
        card('wechat', '微信原始副本', paragraph(wechatAt && '微信原件最近一份 ' + wechatAt) +
          stats(stat('副本大小', bytes(v('wechat_size'))), stat('文件数', read(v('wechat_files'), '个'))) +
          copiesBody('wechat', '副本详情 · 备份页', '下一次'), metric('wechat_files')),
        card('dev-retained', '留着的包', paragraph(join(Number.isFinite(retained) && '本机留着 ' + read(retained, '个配置包'),
          Number.isFinite(configuredKeep) && retained > configuredKeep && boundary.warning_count > 0 && '通常留 ' + n(configuredKeep) + ' 个，' +
            (samePackage ? '这轮有文件告警，多留一份已核验的包' : '有文件告警时多留一份已核验的包'))) +
          line('当前包名', v('package_name'))),
        card('repo', '仓库', repoLines(line('自有文档', read(v('docs_files'), '个')),
          line('自有代码（含测试）', read(v('code_files'), '个'))), metric('code_files')),
        card('b2-go', '去实况里看', jump([backup('devconfig'), '备份页 · 开发配置的每个副本', 'repo'],
          [backup('wechat'), '备份页 · 微信原件的每个副本', 'wechat'], [project('pcconfig', '#pc-recovery'), '电脑大本营 · 整台电脑出事怎么恢复', 'aicli'],
          [project('codex-memory'), 'AI 存档室 · 对话备份', 'artifacts'], ['/devconfig-backup/project.html', '讲解 · 换机时怎么搬回去', 'ledger'])),
      ].map(b => {
        if (b.key === 'dev-retained') b.group = 'artifacts';
        return b;
      });
    },
  };

  function diskArchive(label, status, at, verified, count, detail = '') {
    return `<div class="b2-disk"><b>${icon('repo')}${esc(label)}</b><span>${esc(join(status === 'complete' ? '完成' : status === 'failed' ? '未完成' : '', at) || missing())}</span>
      <small>${esc(join(verified === true ? '读回已核' : verified === false ? '读回未通过' : '', detail, read(count, '个文件')))}</small></div>`;
  }

  pages['codex-memory'] = {
    ...settings,
    ownsSections: true, reads: ['backups', 'tasks'],
    unpushedGroup: 'repo', orderSections: repoCutoffs, changes: { shown: 4 },
    grid: ['restore', 'stored', 'growth', 'repo', 'changes', 'ledger', 'b2-go'],
    headline(m) {
      const count = m?.value ?? m?.count;
      if (Number.isFinite(count)) return { label: '本次备份的主对话', value: count, unit: '份' };
    },
    adapt: p => ({ ...p, about: '每天备份 Codex、Claude 和 Antigravity 未归档和近 30 天归档的主对话。' }),
    board(proj, viewer, graph, board, h) {
      const { metric, value: v, date, link, jump, card, next } = common(proj, graph, board, h);
      const archive = v('archive_copies') || {}, hot = date(archive.hot_completed_at), cold = date(archive.cold_completed_at);
      const matched = archive.same_generation && archive.coverage_complete && archive.hot_readback_verified && archive.cold_readback_verified;
      const agreement = archive.same_generation === true ? join('同一代', read(archive.omitted_file_count, '个遗漏'))
        : archive.same_generation === false ? '两份不同代' : missing();
      const recoverable = archive.hot_readback_verified === true ? hot : '';
      const total = v('conversations'), gained = v('new_conversations'), dropped = v('previous_only_conversations');
      const net = v('net_conversations');
      const comparison = v('comparison_window') || '';
      const noPrior = comparison === '没有可比较的上一份成功存档；增量为空。' && Number.isFinite(total)
        && [gained, dropped, net, v('new_images')].every(value => value == null);
      const unavailable = () => noPrior ? '—' : missing();
      const amount = (value, unit = '份') => read(value, unit) || unavailable();
      const previous = Number.isFinite(total) && Number.isFinite(net) ? total - net : null;
      const scale = Number.isFinite(previous) && Number.isFinite(total) ? Math.max(previous, total) : 0;
      const bar = (label, count, change, text, positive) => {
        const percent = scale > 0 ? Math.max(0, count / scale * 100) : 0;
        return `<div class="b2-bar"><span>${label}</span><b>${esc(amount(count))}</b><span class="b2-bar__track" aria-hidden="true">
          <span class="${positive ? 'is-current' : ''}" style="width:${percent}%"></span></span><small>${esc(Number.isFinite(change) ? text : unavailable())}</small></div>`;
      };
      const scope = comparison.match(/当前存档 ([\d\s:-]+)；上一份 ([\d\s:-]+)/);
      const hotNext = next('codex_conversations', 'g'), coldNext = next('codex_conversations', 'h');
      const ledgerProgress = v('ledger_progress') || {};
      const ledger = (name, key) => {
        const at = date(v(key + '_ledger')), progress = ledgerProgress[key] || {};
        return `<div class="b2-line"><b>${name} 记到</b><span>${esc(at || missing())}</span>
          ${tag(progress.behind === true ? '旧了' : progress.partial === true ? '部分记入' : progress.failed === true ? '上轮未完成' : '', 'warn')}
          ${progress.window_end ? `<small>上轮截至 ${esc(date(progress.window_end))}</small>` : ''}</div>`;
      };
      return [
        card('restore', '最近能恢复到哪', paragraph(matched ? '两块盘存的是同一代，读回都核过，一个没漏。' : '') +
          `<div class="b2-recovery">${stat('现在能恢复到这一刻', recoverable)}
          ${diskArchive('G 盘 · 热副本', archive.hot_status, hot, archive.hot_readback_verified, archive.hot_file_count)}
          <b class="b2-agreement">${esc(agreement)}</b>
          ${diskArchive('H 盘 · 冷副本', archive.cold_status, cold, archive.cold_readback_verified, archive.cold_file_count,
            archive.coverage_complete === true ? '覆盖完整' : archive.coverage_complete === false ? '覆盖不完整' : '')}
          <div class="b2-schedule"><span>热备 · ${hotNext}</span><span>冷备 · ${coldNext}</span>
          ${link(backup('codex_conversations'), '每个副本的详情 · 备份页')}</div></div>`, metric('archive_copies')),
        card('stored', '存了什么', paragraph(metric('conversations').scope || '本次主对话总数不含找回区。') +
          `<div class="b2-stored-total"><strong>${esc(n(total) || missing())}</strong>${Number.isFinite(total) ? '<b>份对话</b>' : ''}<span>一共 <b>${esc(bytes(v('total_bytes')) || missing())}</b></span></div>` +
          '<div class="b2-stored-lines">' +
          (Number.isFinite(v('antigravity_conversations')) ? line('其中 Antigravity 桌面对话', read(v('antigravity_conversations'), '份')) : '') +
          (Number.isFinite(v('desktop_recovery_files')) ? line('找回区 · Codex 和 Claude 正文文件', read(v('desktop_recovery_files'), '个')) : '') +
          (Number.isFinite(v('antigravity_recovery_conversations')) ? line('找回区 · Antigravity 对话库', read(v('antigravity_recovery_conversations'), '份')) : '') +
          line('对话记录文件', bytes(v('conversation_bytes')), '含压缩') +
          line('其中 Codex 压缩保存的对话文件', read(v('compressed_conversations'), '个')) +
          line('全部文件', read(v('files'), '个')) +
          line('生成图片', join(read(v('images'), '张'), bytes(v('image_bytes')))) +
          `<div class="b2-disk-total">${line('G 盘存档目录合计', bytes(v('store_bytes')), '含前一份')}</div></div>`, metric('conversations')),
        card('growth', '比上一份多收的', (scope ? `<p class="b2-lead b2-growth-window"><span>上一份 ${esc(scope[2].trim())}</span> → <span>这一份 ${esc(scope[1].trim())}</span></p>`
          : paragraph(noPrior ? '还没有同范围的上一份备份，下一份完成后再比较。' : '')) +
          bar('上一份对话', previous, dropped, `这次未再收录 ${read(dropped, '份')}`, false) + bar('这一份对话', total, gained, `新收 ${read(gained, '份')}`, true) +
          stats(stat('新收的对话', amount(gained)), stat('上一份备份有、这一份没有的对话', amount(dropped)),
            Number.isFinite(net) && net < 0 ? stat('净少', amount(-net)) : stat('净多', amount(net))) +
          line('新收的图', amount(v('new_images'), '张')), metric(noPrior ? 'conversations' : 'new_conversations'), '只比较同一范围的主对话。转入找回区的，算在上一份有、这一份没有的对话里。'),
        card('ledger', '技能使用账本记到哪', paragraph('日备顺带把技能使用记进账本。') +
          ledger('Codex', 'codex') + ledger('Claude', 'claude') +
          `<div class="b2-foot"><span>日备 · ${hotNext}</span>${link('/live/agents/#skills-used', '技能用了多少 · 智能体')}</div>`,
          metric('ledger_progress').at ? metric('ledger_progress') : metric('codex_ledger')),
        card('repo', '仓库和旧东西', line('留下的旧配置小快照', read(v('old_config_snapshots'), '份'), '已停用') +
          paragraph('现在的设置归配置搬家箱。') + link(project('devconfig-backup','#config'), '看配置搬家箱') +
          repoLines(line('自有文档', join(read(v('docs_files'), '个'), read(v('docs_nonspace_chars'), '字'))),
            line('自有代码（含测试）', read(v('code_files'), '个'))), metric('old_config_snapshots')),
        card('b2-go', '去实况里看', jump([backup('codex_conversations'), '备份页 · 对话的每个副本'],
          ['/live/agents/#skills-used','智能体 · 技能用了多少'], ['/live/agents/#talk','智能体 · 某句原话当时怎么说的'],
          ['/codex-memory/对话存得牢.html','讲解 · 对话存得牢'], ['/codex-memory/换机不丢对话.html','讲解 · 换机不丢对话'])),
      ];
    },
  };

  function verificationLinks(proj, { records, route }) {
    const rows = (proj.sections || []).flatMap(s => s.metrics || []);
    const tested = rows.find(m => m.id === 'profile_evidence')?.value?.history?.tested
      ?? Number(rows.find(m => m.id === 'results')?.value?.match?.(/\d+/)?.[0]);
    const detail = Number.isFinite(tested) ? `<a class="b2-link" href="${esc(records('results'))}">${n(tested)} 套逐套记录 ›</a>` : '';
    return detail + `<a class="b2-link" href="${esc(route('/ai-cli-profile-manager/project.html'))}">什么算验过 · 讲解 ›</a>`;
  }

  pages['ai-cli-profile-manager'] = {
    ...settings,
    ownsSections: true, artifactGroup: 'verification', artifactLabel: '', compactArtifacts: true,
    artifactCompactRow: true, artifactFooter: verificationLinks, pictureSide: 'right',
    interfaceCard: 'aicli-interface',
    interfaceNote: '选好以后，在桌面版里用本机的 Qwen3.8 27B 回答问题，思考摘要也是中文；比如问它“我喜欢吃什么”，它会照偏好库里的记录列出喜欢吃的和口味倾向（9 月 15 日试过）。',
    grid: ['installed', 'aicli-interface', 'verification', 'changes', 'b2-go'],
    board(proj, viewer, graph, board, h) {
      const { metric, value: v, jump, card } = common(proj, graph, board, h);
      const install = v('install_details') || {};
      const old = (v('installed') || '').match(/^([^；]+)；程序文件 (\d+)\/(\d+)/);
      const version = install.version || old?.[1], matching = install.matched_files ?? (old && +old[2]);
      const fileCount = install.source_files ?? (old && +old[3]), different = install.different_files;
      const differentRows = (different || []).map(file => line(file.name, file.state === 'missing' ? '没装上' : '和源码不同'));
      const fold = (rows, from = 5) => rows.length > from ?
        `<button type="button" class="more" data-b2-fold="还有 ${rows.length - from} 个">还有 ${rows.length - from} 个 <span class="more__chev">›</span></button>
        <div class="fold"><div>${rows.slice(from, from + 5).join('')}${fold(rows, from + 5)}</div></div>` : '';
      const bridge = install.bridge || {}, current = v('profile_evidence') || {};
      const bridgeGap = window.ProjectAdditions.readingGap(metric('install_details'), '桌面桥安装状态');
      const bridgeVersion = bridge.version?.replace(/\+([0-9a-f]{7})[0-9a-f]+$/i, '（$1）');
      const historyCounts = v('results')?.match?.(/\d+/g)?.map(Number) || [];
      const history = current.history || Object.fromEntries(['tested','text_passed','agent_tested','agent_passed'].map((key, i) =>
        [key, historyCounts[i]]));
      const nowMs = Date.parse(window.Live?.clock?.() || '') || Date.now();
      const nowBj = new Date(nowMs + 8 * 3600000), yearNow = nowBj.getUTCFullYear();
      const todayMd = (nowBj.getUTCMonth() + 1) * 100 + nowBj.getUTCDate();
      const clean = value => typeof value === 'string' ? value.replace('用过旧版本', '（旧版）').replaceAll('；', ' · ') : '';
      const short = value => clean(value).replace(/^(?:(\d{4})-)?(\d\d)-(\d\d)/, (_, y, a, b) => `${y && +y !== yearNow ? `${y}年` : ''}${+a}月${+b}日`);
      const timeline = [
        [v('last_agent_pass'), '真干活过关'], [v('latest_agent'), '真干活测试'],
        [v('last_text_pass'), '回话通过'], [v('latest_test'), '最近测试'],
      ].filter(([at]) => typeof at === 'string' && at).map(([at, label]) => {
        const raw = clean(at);
        const stamp = /^(?:(?:(\d{4})-)?(\d{1,2})-(\d{1,2})|(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日) (\d\d):(\d\d)(?::(\d\d))?\s*(?:·\s*)?(.*)$/.exec(raw);
        const state = stamp?.[10].replace(/^（旧版）(?= · |$)/, '旧版')
          .replace(/(^| · )(?:(回话|工具|回话和工具|实战) · )?(未通过|通过)(?= · |$)/u,
            (_, separator, level, result) => `${separator}${level || ''}测试${result === '通过' ? '过了' : '没过'}`);
        if (!stamp) return { date: short(at), label, sort: 0 };
        const y = stamp[1] || stamp[4], mo = Number(stamp[2] || stamp[5]), da = Number(stamp[3] || stamp[6]);
        const yr = y ? Number(y) : (mo * 100 + da > todayMd ? yearNow - 1 : yearNow);
        return { date: `${y && Number(y) !== yearNow ? `${y}年` : ''}${mo}月${da}日`, time: `${stamp[7]}:${stamp[8]}`, state, label,
          sort: Date.UTC(yr, mo - 1, da, Number(stamp[7]), Number(stamp[8]), Number(stamp[9] || 0)) };
      }).sort((a, b) => a.sort - b.sort);
      const localProfiles = current.profiles ?? v('profiles'), currentAgent = v('current_agent'), recent = join(read(v('tested7'), '套'),
        Number.isFinite(v('tested30')) && '近 30 天 ' + read(v('tested30'), '套'));
      return [
        card('installed', '装的是哪版', paragraph(version && Number.isFinite(matching) && `装着 ${version}，${n(fileCount)} 个程序文件里 ${n(matching)} 个和源码一致。`) +
          `<b class="b2-module-number">${esc(version || missing())}</b>` +
          (Number.isFinite(fileCount) && fileCount > 0 && Number.isFinite(matching) ?
            `<div class="b2-file-meter"><progress aria-label="与源码一致的文件" value="${matching}" max="${fileCount}"></progress><span>${matching}/${fileCount}</span></div>` : '') +
          (differentRows.length ? '<h3>不一致的 ' + n(differentRows.length) + ' 个</h3><div class="b2-difference-list">' +
            differentRows.slice(0, 5).join('') + fold(differentRows) + '</div>' :
            fileCount > matching ? line('不一致的 ' + n(fileCount - matching) + ' 个', missing()) : '') +
          line('桌面桥', bridgeGap || (bridge.installed === false || bridge.exists === false || !install.bridge && Number.isFinite(fileCount)
            ? '未安装' : join(bridgeVersion, bridge.running_processes === 0 ? '未运行' : read(bridge.running_processes, '个进程在跑'))
              || '安装检查未返回桌面桥状态'),
            v('bridge_installed') ? '启用记录 ' + short(v('bridge_installed')) : ''),
          metric('install_details').at ? metric('install_details') : metric('installed'),
          '安装目录与登记的源码按文件核对。测试证据另见下方。'),
        card('aicli-interface', '界面', null),
        card('verification', '验到哪一层',
          paragraph(join(Number.isFinite(current.recorded) && '现存配置有测试记录 ' + read(current.recorded, '套'),
            currentAgent === 0 && version && ('这版 ' + version + (current.version_agent_tested === 0 ?
              ' 还没让 AI 真干活测过' : ' 还没有让 AI 真干活过关的记录')))) +
          `<div class="b2-verification"><div>${stats(stat('现存的启动配置', read(localProfiles, '套')),
            stat('最后一次回话通过', read(current.text_passed, '套')), stat('这版真干活过关', read(currentAgent, '份'),
              Number.isFinite(current.agent_tested) && '现存实测 ' + n(current.agent_tested) + ' · 通过 ' + n(current.agent_passed)),
            stat('近 7 天新实测', recent))}</div>
          <div><b>历史上（含已删的配置）</b>${line('测过', read(history.tested, '套'))}
            ${line('最后一次回话通过', read(history.text_passed, '套'))}
            ${line('做过真干活', read(history.agent_tested, '套'), Number.isFinite(history.agent_passed) ? '过了 ' + read(history.agent_passed, '套') : '')}</div>
          <div><b>各项最近一次记录</b><ol class="b2-timeline">${timeline.map(t => `<li><b>${esc(t.date)}</b>${t.time ? `<time>${esc(t.time)}</time>` : ''}${t.state ? `<span>${esc(t.state)}</span>` : ''}<small>${esc(t.label)}</small></li>`).join('')}</ol></div></div>` +
          (!proj.artifacts ? `<div class="b2-foot">${verificationLinks(proj, h)}</div>` : ''), metric('results')),
        card('b2-go', '去实况里看', jump(['/ai-cli-profile-manager/桌面换模型.html', '讲解 · 桌面换模型'],
          ['/ai-cli-profile-manager/组队干活.html', '讲解 · 组队干活'], ['/ai-cli-profile-manager/长任务托管.html', '讲解 · 长任务托管'],
          ['/live/environment/#software','电脑大本营 · Codex、Claude 装的是哪版'], ['/live/agents/#settings','智能体 · 三家现在用什么设置']) +
          note(join('仓库', Number.isFinite(v('doc_files')) && '自有文档 ' + read(v('doc_files'), '份'),
            Number.isFinite(v('code_files')) && '自有代码 ' + read(v('code_files'), '份'),
            Number.isFinite(v('tracked_files')) && 'Git 跟踪 ' + read(v('tracked_files'), '份'))), metric('code_files')),
      ];
    },
  };
})();
