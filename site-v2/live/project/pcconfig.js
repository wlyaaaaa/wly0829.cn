(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  const grid = ['pc-wiring', 'pc-register', 'pc-recovery', 'software-versions', 'pc-duty',
    'artifacts', 'changes', 'pc-interface', 'more-data', 'pc-go'];
  const finite = Number.isFinite, join = (...parts) => parts.filter(Boolean).join(' · ');
  const number = value => finite(value) ? value.toLocaleString('zh-CN') : '';
  const amount = (value, unit) => finite(value) ? number(value) + ' ' + unit : '';
  const bytes = value => finite(value) ? U.trafficBytes(value) : '';
  const seconds = value => finite(value) ? value.toFixed(1) + ' 秒' : '';
  const shortDay = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' });
  const minute = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const toolLogo = name => window.LiveBrands?.img(name, { cls: 'pc-app-icon', size: 18 }) || '';
  let artifactsWatch, artifactsCard;
  const artifactViews = new Map();
  const parse = at => typeof at === 'string' && Date.parse(at);
  const time = at => parse(at) && at.length > 10 ? minute.format(new Date(at)) : '';
  const say = (label, value) => value ? label + ' ' + value : '';
  const numberParts = (value, labels) => Object.entries(labels).map(([key, name]) => say(name, number(value[key]))).filter(Boolean);
  const numbers = (value, labels) => join(...numberParts(value, labels));
  const keepParts = parts => U.dottedParts(parts.map(text => `<span class="live-parts__keep">${esc(text)}</span>`));
  const task = key => '/live/task/?id=task-' + {
    nightly: 'a0f1e885d401f70a9b57e87f', governance: '0178e14375c388a4e0737b81', cleanup: 'ef6d2a31e84f3a8a5b28e7a8',
  }[key];
  const addresses = {
    env: '/live/environment/', phone: '/live/phone/#grp-collect', notify: '/live/notifications/#history',
    backups: '/live/backups/#restore', smooth: '/live/smooth/#board', tasks: '/live/tasks/?project=pcconfig',
    auto: '/live/automation/category/?type=auto-repair',
  };
  const paths = {
    wire: 'M12 8v3m0 0-6 5m6-5 6 5 M9 5a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM2 19a3 3 0 1 0 6 0 3 3 0 0 0-6 0Zm14 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
    book: 'M12 6C8 3 4 4 2 5v15c4-2 7-2 10 0 3-2 6-2 10 0V5c-4-2-8-1-10 1v14',
    shield: 'm12 2 8 4v5c0 5-4 9-8 11-4-2-8-6-8-11V6z m-4 10 3 3 5-5',
    case: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-9-1v3 M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
    bell: 'M9 20a3 3 0 0 0 6 0m-9-3h12l-2-3V9a4 4 0 0 0-8 0v5zM12 5V3',
    phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm2 3h4',
    disk: 'M3 6a9 4 0 1 0 18 0A9 4 0 1 0 3 6Zm0 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',
    grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
    screen: 'M3 4h18v13H3zm9 13v4m-5 0h10',
    mail: 'M2 5h20v14H2zm0 0 10 8L22 5',
    wave: 'M2 12h5l3-8 4 16 3-8h5',
    calendar: 'M3 6h18v15H3zm0 4h18M8 3v6m8-6v6',
  };
  const icon = key => '<svg class="pc-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';
  const title = (text, mark = '') => '<b>' + esc(text) + '</b>' + mark;
  const tag = (text, state) => '<span class="pc-tag" data-pc-state="' + state + '">' + esc(text) + '</span>';
  const words = text => esc(text).replace(/(?:桌面 \d[\d,]*|(?:(?:主机|笔记本)?截至 |下次 )?(?:\d{4}年)?\d{1,2}月\d{1,2}日(?: \d\d:\d\d)?|\d\d-\d\d(?: \d\d:\d\d)?|(?:· )?\d[\d,.]* (?:[KMGT]?B|个文件|分钟|次|条|个)|状态读取|实时记录|定时检查)/g,
    word => '<span class="pc-nowrap">' + word + '</span>');
  const small = (text, cls = '') => text ? '<small class="pc-small' + cls + '">' + words(text) + '</small>' : '';
  const signalWords = text => U.dottedParts((Array.isArray(text) ? text : String(text).split(' · '))
    .filter(Boolean)
    .map(part => part.length <= 10 ? `<span class="live-parts__keep">${esc(part)}</span>` : words(part)));
  const signalSmall = text => text ? `<small class="pc-small">${signalWords(text)}</small>` : '';
  const row = (head, body, foot = '') => '<div class="pc-row"><p class="pc-row__head">' + head + '</p>' + (body || U.ghost.value()) + foot + '</div>';
  const paragraph = (text, cls = '') => text ? '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + words(text) + '</p>' : '';
  const lineGroup = (...lines) => lines.map(text => paragraph(text)).join('');
  const loading = '<div data-read="wait" role="status"><div class="fog">' + U.ghost.card(1) + '</div></div>';
  const out = (caption, href, route, tail = '') => {
    const arrow = '<span aria-hidden="true">›</span>';
    return '<a class="pc-link" href="' + esc(route(href)) + '">' + esc(caption) +
      (tail ? '<span class="pc-nowrap">' + esc(tail) + ' ' + arrow + '</span>' : ' ' + arrow) + '</a>';
  };
  const links = (...items) => items.some(Boolean) ? '<div class="pc-links">' + items.filter(Boolean).join('') + '</div>' : '';
  // 自动修理多久一轮照后台 dispatch.interval_seconds 写（M1617）；没给写待补读数，不写死
  const dispatchEvery = s => !(Number.isFinite(s) && s > 0) ? '每轮间隔待补读数'
    : s % 3600 === 0 ? `每 ${s / 3600} 小时一轮` : s % 60 === 0 ? `每 ${s / 60} 分钟一轮` : `每 ${s} 秒一轮`;

  function recentArtifacts(viewer, route, stamp, guarded) {
    const pack = artifactViews.get(viewer);
    if (!pack) return loading;
    const rows = pack.items.filter(item => !guarded(item)).map(item => {
      const target = U.artifactAction(item, viewer, route);
      const label = U.fieldText(item.recent_title || item.title, viewer).replace(/^电脑大本营\s*·\s*/, '');
      const desc = U.fieldText(item.recent_detail, viewer);
      const action = typeof target?.href === 'string' ? `<a class="pc-link" href="${esc(target.href)}" aria-label="${esc(target.label + '：' + label)}">${esc(target.label)} ›</a>` : '';
      return `<li class="pc-artifact"><b title="${esc(desc || label)}">${window.ProjectAdditions.artifactName(label, viewer)}</b><time>${esc(stamp(item.at, item.at_precision))}</time>${action}</li>`;
    });
    const list = entries => '<ul class="pc-artifacts">' + entries.join('') + '</ul>';
    const rest = rows.length > 5 ? '<details class="pc-more"><summary><span>展开</span><span>收起</span></summary>' + list(rows.slice(5)) + '</details>' : '';
    return (rows.length ? list(rows.slice(0, 5)) + rest : paragraph('还没有产物')) + (pack.hidden ? U.privateSummary(pack.hidden) : '');
  }

  function board(data, viewer, block, boardEl, { additions, records, route, stamp, dayStamp }) {
    boardEl.classList.add('pj-board--pcconfig');
    const guarded = val => val?.hidden || val?.hidden_block || val?.rewrite === 'pending' ||
      viewer === 'public' && (val?.private === true || val?.visibility === 'owner' || val?.public === 'owner');
    const indexed = new Map((data.sections || []).flatMap(s => s.metrics || []).map(m => [m.id, m]));
    const metric = key => {
      const m = indexed.get(key);
      return m && !guarded(m) && !guarded(m.value) ? m : {};
    };
    const has = (...keys) => keys.some(key => metric(key).value != null || finite(metric(key).count));
    const v = key => metric(key).value ?? {};
    const format = (at, precision) => parse(at) ? stamp(at, precision) : '';
    const cutoff = (at, cadence) => parse(at) ? join('截至 ' + dayStamp(at), cadence) : cadence || '';
    const at = (key, cadence) => { const m = metric(key); return m.value != null || finite(m.count) ? cutoff(m.at || m.source_at, cadence) : ''; };
    const masked = (data, key) => viewer === 'public' &&
      (guarded(data) || guarded(data?.[key]) || U.visitorFieldKind(data, key) === 'hidden')
      ? U.fieldHtml({ visibility: 'owner', hidden_block: data?.[key]?.hidden_block || data?.hidden_block }, { name: '这项读数', kind: viewer }) : '';
    const jump = (href, text, tail) => out(text, href, route, tail);
    const rec = (id, text, unit) => {
      const m = metric(id);
      if (!m.section || typeof m.section !== 'string') return '';
      return out(text + (unit && Number.isFinite(m.count) ? ' ' + number(m.count) + ' ' + unit : ''), records(m.section), href => href);
    };
    const card = (key, label, ico, html) => {
      const b = block(key, label);
      b.group = key;
      U.html(b.head, icon(ico) + title(label), false);
      const opened = b.viz.querySelector('details')?.open;
      if (html != null && U.html(b.viz, html || loading, false) && opened) b.viz.querySelector('details')?.setAttribute('open', '');
      return b;
    };
    const connection = (name, status, state, reading, lines, footer = '', extra = '') => {
      const ready = status || reading || lines.some(Boolean) || extra;
      const body = (paragraph(reading, 'pc-reading') || U.ghost.value()) + lines.filter(line => line !== null).map(line => `<p>${line ? signalWords(line) : U.ghost.value()}</p>`).join('') + extra;
      return '<div class="pc-signal" data-pc-state="' + state + '"><h3>' + esc(name) + (status ? tag(status, state) : '') + '</h3>' +
        (ready ? body + '<div class="pc-signal__tail">' + footer + '</div>' : loading) + '</div>';
    };
    const watched = additions.computer?.remote || [];
    const host = watched.find(r => r.id === 'main-mcp') || {}, laptop = watched.find(r => r.id === 'secondary-mcp') || {};
    const hostWord = item => ({ online: '在线', offline: '离线' })[item.state];
    const hostDate = (label, item) => hostWord(item) && parse(item.at) && label + '截至 ' + dayStamp(item.at);
    const machineReady = hostWord(host) || hostWord(laptop) || has('mcp_routes');
    const machine = '<p>主机 ' + (hostWord(host) || U.ghost.value()) + ' · 笔记本 ' + (hostWord(laptop) || U.ghost.value()) + '</p>' +
      (small(say('电脑 MCP 登记入口', amount(v('mcp_routes'), '个'))) || '<p>电脑 MCP 登记入口 ' + U.ghost.value() + '</p>') +
      small(hostDate('主机', host)) + small(hostDate('笔记本', laptop));
    const remote = v('remote'), latency = v('latency'), guard = v('proxy_guard'), protection = v('protection'), egress = v('egress_config');
    const ingress = v('ingress'), repair = v('ingress_repair'), batch = v('phone'), received = additions.phone?.received;
    const phoneMask = masked(received, 'phone_upto') || masked(additions.phone, 'received');
    const phoneAt = !phoneMask && format(U.fieldText(received?.phone_upto, viewer));
    const notices = v('notices'), notify = v('notification_queue');
    const repairLine = repair.result && repair.text && parse(metric('ingress_repair').at)
      ? signalSmall(join('上次自动修复 ' + repair.text, format(metric('ingress_repair').at))) : '';
    const online = host.state === 'online', offline = host.state === 'offline', protectedNow = protection.status === 'protected';
    const webOk = ingress.phase === 'healthy' && ingress.public_status === 'reachable';
    const webState = webOk ? 'ok' : ingress.public_status === 'unreachable' || ingress.status === 'fail' ? 'bad' : '';
    // 远程次数的范围照后台口径（M1382）：主机日志记满 24 小时写“近 24 小时”；不满照用后台的 explanation_text（“现有日志覆盖 M 分钟”），后台没给才自己按整分钟补
    const span = remote.window?.seconds, fullDay = finite(span) && span >= 86400;
    const covered = fullDay ? '' : typeof remote.explanation_text === 'string' && remote.explanation_text || (finite(span) ? '现有日志覆盖 ' + amount(Math.floor(span / 60), '分钟') : '');
    const times = amount(remote.total, '次'), desk = say('桌面', number(remote.desktop));
    const remoteCounts = (fullDay ? [say('近 24 小时', times), desk] : [covered, covered ? say('共', times) : times, desk]).filter(Boolean);
    const detailCadence = (() => {
      const s = finite(data.refresh_seconds) && data.refresh_seconds > 0 ? data.refresh_seconds : 600;
      if (s >= 3600 && s % 3600 === 0) return `约每 ${s / 3600} 小时读`;
      if (s >= 60) return s === 60 ? '每分钟读' : `约每 ${Math.round(s / 60)} 分钟读`;
      return `每 ${Math.round(s)} 秒读`;
    })();
    const wiring = '<div class="pc-signals">' +
      connection('AI 经它办事', online ? '通' : offline ? '未连通' : '', online ? 'ok' : offline ? 'bad' : '', seconds(latency.median_seconds), [
        finite(latency.p95_seconds) && '95% 在 ' + seconds(latency.p95_seconds) + '内返回',
        remoteCounts.length ? remoteCounts : '',
        // 范围照这项自己的 label（主机日志满 24 小时才是“近 24 小时”，不满是实际覆盖的分钟数或“现有日志”）；跟上面的操作次数分开算
        say(typeof metric('rule_requests').label === 'string' && metric('rule_requests').label.trim() || '规则和资料状态读取（现有日志）', amount(v('rule_requests'), '次')),
      ], rec('remote_tools', '逐工具') + signalSmall(at('remote', detailCadence))) +
      connection('AI 出口', protectedNow ? '保护中' : '', protectedNow ? 'ok' : '', amount(protection.programs, '类程序'), [
        egress.configuration_ok === true ? '出口设置核对通过' : egress.configuration_ok === false ? '出口设置核对没通过' : '',
        join(({ observe: '守护在观察', enforce: '守护在执行保护' })[guard.mode], say('失败缓冲', amount(v('proxy_failures'), '条'))),
      ], signalSmall(at('proxy_guard', '守护实时记录'))) +
      '<div class="pc-machine"><span class="pc-machine__art" aria-hidden="true"><i></i><i></i></span><h3>这台电脑</h3>' + (machineReady ? machine : loading) + '</div>' +
      connection('网页入口', webOk ? '正常' : webState === 'bad' ? '有故障' : '', webState, amount(ingress.ready_connections, '条连接就绪'), [
        join(webOk ? '公开回读能通' : webState === 'bad' ? '公开回读有异常' : '', say('连续失败', number(ingress.consecutive_failures))),
      ], jump('/live/project/?id=wly0829.cn#website-status', '看网站外网状态') + signalSmall(at('ingress', '守护定时检查')), repairLine) +
      connection('手机传回', batch.last_received_at ? '已收到' : '', batch.last_received_at ? 'ok' : '', time(batch.last_received_at) || format(batch.last_received_at), [
        say('电脑收到', join(amount(batch.copied_files, '个文件'), bytes(batch.copied_bytes))),
        phoneAt ? say('手机记到', phoneAt) : null, say('本轮核过', amount(v('phone_verified'), '个')),
      ], jump(addresses.phone, '去手机采集') + signalSmall(at('phone', '收到时更新')), phoneMask && '<p>手机记到 ' + phoneMask + '</p>') +
      connection(viewer === 'public' ? '叫本人' : '叫你', notify.enabled === true ? '守护启用' : notify.enabled === false ? '已停' : '',
        notify.enabled === true ? 'ok' : notify.enabled === false ? 'bad' : '', say('手机', amount(notices.phone, '条')), [
          numbers(notices, { mail: '邮件', mail_unknown: '没收到结果' }), numbers(notify, { pending: '排队', mail_waiting: '邮件等待' }),
      ], jump(addresses.notify, '去通知回执') + signalSmall(at('notices', '近 24 小时'))) + '</div>';
    const wireReady = machineReady || received?.phone_upto || has('remote', 'latency', 'rule_requests', 'protection', 'egress_config', 'proxy_guard', 'proxy_failures', 'ingress', 'ingress_repair', 'phone', 'phone_verified', 'notices', 'notification_queue');
    const wireFoot = '<footer class="pc-wire-foot"><details><summary>说明</summary><p>电脑工具按请求计，规则和资料状态读取单列、不并进上面的次数，范围照它自己的日志写：满 24 小时才写近 24 小时，不满写实际覆盖多久。手机只写最近一次收到的批次。通知在这里分列手机和邮件，飞书的送达情况到「通知回执」里看。送达不代表已读。</p></details>' +
      links(jump('/pcconfig/remote.html', '讲解：远程操作'), jump('/pcconfig/phone-link.html', '手机互通')) + '</footer>';

    const registry = v('registry'), check = v('config_checks'), reasons = check.skipped_by_reason || v('skip_reasons');
    const reconcile = v('reconciliation'), maintenance = v('maintenance'), governance = v('governance_schedule');
    const groups = [['retired', '已退役'], ['other_host', '另一台电脑'], ['secret_bearing', '含秘密'],
      ['conditional_expectation', '有条件'], ['not_provably_read_only', '无法保证只查看、不改动'], ['unsupported_shape', '格式暂不支持']]
      .filter(([key]) => finite(reasons[key]));
    const counts = [['repositories', '仓库', '个'], ['software', '保养的软件', '个'], ['settings', '设置', '项']]
      .map(([key, label, unit]) => '<div>' + esc(label) + (paragraph(amount(registry[key], unit), 'pc-reading') || U.ghost.value()) + '</div>').join('');
    const { checked, mismatched, unavailable, skipped } = check;
    const matched = [checked, mismatched, unavailable].every(finite) ? checked - mismatched - unavailable : null;
    const checkedText = finite(checked) ? `这次核对 ${number(checked)} 项` : '这次核对项数没取到';
    const resultText = checked > 0 && matched === checked ? '都相符' :
      numbers({ matched, mismatched, unavailable }, { matched: '相符', mismatched: '不符', unavailable: '查不了' });
    const skipText = finite(skipped) ? `另有 ${number(skipped)} 项按条件跳过` : '跳过项数没取到';
    const reasonBar = groups.length ? '<div class="pc-reasons">' + groups.map(([key, label]) => '<div>' + esc(label) +
      '<b>' + esc(number(reasons[key])) + '</b></div>').join('') + '</div>' : '';
    const envCounts = [['software', '软件版本', '#software'], ['software_changes', '变化已有记录', '#software-changes'],
      ['runtimes', 'PowerShell', '#runtimes'], ['startup', '开机启动', '#startup']]
      .map(([key, label, hash]) => jump(addresses.env + hash, say(label, number(metric(key).count)) || label));
    const maintenanceState = ({ pass: '通过', fail: '没通过' })[maintenance.status];
    const dated = at => parse(at) ? dayStamp(at) : '';
    const nextGovernance = dated(governance.next_run_at);
    // 旧回包的 task_differences 只数清单落后。每项差异各有一种改动类型和一种核对结果。
    const breakdown = 'task_list_behind' in reconcile || 'task_needs_review' in reconcile;
    const changes = [reconcile.task_added, reconcile.task_changed, reconcile.task_removed];
    const total = breakdown ? reconcile.task_differences : changes.every(finite) ? changes.reduce((a, b) => a + b) : null;
    const behind = breakdown ? reconcile.task_list_behind : reconcile.task_differences;
    const review = breakdown ? reconcile.task_needs_review
      : finite(total) && finite(behind) && total >= behind ? total - behind : null;
    const types = numberParts(reconcile, { task_added: '新增', task_changed: '改动', task_removed: '移除' });
    const classes = [finite(behind) && `${number(behind)} 项登记落后于实际`, finite(review) && `${number(review)} 项还需核对原因`].filter(Boolean);
    const differences = lineGroup(
      say('登记清单', dated(reconcile.task_registry_at)),
      join(say('计划任务差异', amount(total, '项')), types.join('、')) || (has('reconciliation') && '没收到计划任务的核对结果'),
      total !== 0 && classes.length && (total > 0 ? '其中 ' : '') + classes.join('，'),
      (typeof reconcile.startup_note === 'string' && reconcile.startup_note.trim()) ||
        say('开机自启差异', amount(reconcile.startup_differences, '处')));
    const register = '<div class="pc-stats">' + counts + '</div>' + small(at('registry', '登记变化时更新')) +
      row(title('上次对账') + small(say('周检回执', dated(metric('reconciliation').at))),
        differences,
        links(rec('governance', '对账逐项', '条'))) +
      row(title('软件治理'), (maintenanceState ? tag(maintenanceState, maintenance.status === 'pass' ? 'ok' : 'bad') : '') +
        paragraph((typeof maintenance.detail === 'string' && maintenance.detail.trim()) ||
          join(maintenance.execution_status === 'error' && '运行有错误', say('后续', amount(maintenance.attention, '项')))) +
        links(nextGovernance && jump(task('governance'), (maintenance.status === 'fail' ? '整轮能否通过，看下次周检 ' : '下次周检 ') + nextGovernance)),
        small(say('周检回执', dated(metric('maintenance').at)))) +
      row(title('配置核对'), paragraph(join(checkedText, resultText) + '。' + skipText) + reasonBar) +
      row(title('上次全盘目录盘点'), paragraph(format(v('inventory'))), links(rec('inventory_report', '盘点记录'))) + links(...envCounts) +
      links(jump('/live/project/?id=devconfig-backup#config', '这些软件的设置打包在配置搬家箱'));

    const restore = additions.backups?.restore, restoreMask = masked(additions.backups, 'restore');
    const restored = (!restoreMask && Array.isArray(restore) ? restore : []).filter(set => !guarded(set)).flatMap(set => {
      const latest = (set.points || []).reduce((found, point) => !guarded(point) && parse(point.at) > (parse(found) || 0) ? point.at : found, '');
      return latest ? [{ name: U.fieldText(set.name, viewer), day: shortDay.format(new Date(latest)) }] : [];
    });
    const restoreDays = new Map();
    for (const item of restored) restoreDays.set(item.day, (restoreDays.get(item.day) || 0) + 1);
    const [commonDay, commonCount] = [...restoreDays].sort((a, b) => b[1] - a[1])[0] || [];
    const recoverWords = commonDay ? lineGroup(commonCount + ' 类可恢复到 ' + commonDay,
      ...restored.filter(set => set.day !== commonDay).map(set => set.name + '到 ' + set.day)) : '';
    const nightly = v('nightly_schedule'), result = v('nightly_result'), scope = v('nightly_scope');
    const stage = ({ registries: '正在查登记', active_rules: '正在查现行规则', project_checks: '正在逐项目查', postprocessing: '各项目已查完，正在整理结果' })[nightly.stage];
    const stateText = ({ running: '在跑', completed: '已完成', failed: '没跑完', disabled: '已停用', waiting: '在等下一轮' })[nightly.state];
    const resultAt = metric('nightly_result').at || nightly.last_completed_at, thisResult = resultAt && parse(resultAt) === parse(nightly.finished_at);
    const freeze = v('freeze_retention'), blue = v('recovery_config'), blackbox = say('黑匣子跨度', amount(v('blackbox_retained_span'), '小时'));
    const anchorCount = say('恢复锚点登记', amount(v('restore_anchors'), '个')), nightlyNext = format(nightly.next_run_at);
    const recovery = row(title('能恢复到哪'), paragraph(commonDay, 'pc-reading') + recoverWords +
      (restoreMask ? '<p>' + restoreMask + '</p>' : '') + links(jump(addresses.backups, '去备份页恢复区')),
      small(cutoff(additions.backups?.source_at, '随备份记录更新'))) +
      row(title('换新电脑整机恢复'), paragraph(U.fieldText(v('restore'), viewer)) + small(anchorCount && join(anchorCount, at('restore_anchors')))) +
      row(title('每晚自检'), (stateText ? tag(stateText, nightly.state === 'failed' ? 'bad' : ['running', 'completed'].includes(nightly.state) ? 'ok' : '') : '') +
        lineGroup(say('本轮开始', format(nightly.started_at)), join(stage, say('已完成', amount(nightly.completed_count, '项')))) +
        links(nightlyNext && jump(task('nightly'), '下次 ' + nightlyNext)) +
        small(resultAt && say(thisResult ? '本轮结果截至' : '最近完成的一轮截至', format(resultAt))) +
        `<p>${keepParts([...numberParts(scope, { checked: '查过', unconfigured: '没做自检' }),
          ...numberParts(result, { passed: '通过', failed: '没通过', unknown: '没出结论' })])}</p>` +
        links(rec('nightly_progress', '逐项目进度', '条')), small(at('nightly_schedule'))) +
      row(title('诊断现场'), paragraph(numbers(freeze, { retained: '现存', week: '近 7 天', partial: '不完整' })) +
        small(blackbox && join(blackbox, at('blackbox_retained_span'))),
        links(rec('freeze_records', '最近三份'), jump(addresses.smooth, '去卡顿和游戏帧率页'))) +
      row(title('蓝屏自动重启'), paragraph(join(typeof blue.auto_reboot === 'boolean' && (blue.auto_reboot ? '开' : '关'),
        say('转储类型', number(blue.dump_type)))), small(at('recovery_config')));

    const software = additions.software, idle = v('codex_idle'), daily = Array.isArray(software?.items);
    const items = daily ? software.items.filter(item => !guarded(item)) : [];
    const deviceReading = device => !device || guarded(device) ? '' :
      window.ProjectAdditions.deviceGap(device, dayStamp, viewer) ||
      (device.installed === false ? '未安装' : U.fieldText(device.version, viewer));
    const devicesShown = [['secondary_laptop', '笔记本'], ['phone', '手机']].filter(([key]) =>
      items.some(({ devices }) => devices?.[key]?.installed !== false && deviceReading(devices?.[key])));
    const deviceCutoffs = new Map(devicesShown.map(([key]) => {
      const times = new Set(items.map(item => item.devices?.[key]).filter(deviceReading).map(device => parse(device.at)));
      return [key, times.size === 1 && [...times][0] ? new Date([...times][0]).toISOString() : ''];
    }));
    const toolRows = items.map(item => {
      const name = U.fieldText(item.name, viewer), logo = toolLogo(name);
      const version = U.fieldText(item.version, viewer), installed = format(item.installed_or_updated_on, 'date'), change = item.last_change;
      const interval = version && parse(change?.after) && parse(change?.by) ? format(change.after) + ' 到 ' + format(change.by) + ' 之间换成这版' : '';
      const date = say('安装或更新', installed) || interval;
      const devices = devicesShown.map(([key, label]) => {
        const device = item.devices?.[key], value = deviceReading(device);
        return value ? small(join(say(label, value), !deviceCutoffs.get(key) && cutoff(device.at))) : '';
      }).join('');
      const reading = item.installed_versions?.length || item.version_gap ? window.ProjectAdditions.desktopVersion(item, viewer, true)
        : esc(version || (item.installed === false ? '未安装' : '版本没取到'));
      return '<div class="pc-row pc-tool"><p class="pc-tool__head">' + logo + title(name) +
        '<span class="pc-nowrap">' + reading + '</span></p>' + small(date) +
        (devices ? '<div class="pc-tool__devices">' + devices + '</div>' : '') + '</div>';
    }).join('');
    const deviceNotes = small(join(...devicesShown.map(([key, label]) => {
      const sampled = deviceCutoffs.get(key);
      return sampled && label + cutoff(sampled);
    })), ' pc-device-note');
    const idleName = ({ waiting: '等空闲再升级', completed: '已升级', succeeded: '已升级', failed: '升级未完成' })[idle.status];
    const managed = new Map((additions.managedSoftware || []).filter(item => !guarded(item)).map(item => [item.component_id, item]));
    const cli = managed.get('codex'), cliVersion = U.fieldText(cli?.current_version, viewer) || (idleName === '已升级' ? idle.target_version : '');
    const cliNote = join(idleName && (idle.target_version !== cliVersion ? say(idleName, idle.target_version) : idleName), idle.reason === 'cli_in_use' && '现在命令行在用');
    const managedTool = (name, version, note) => `<div class="pc-row pc-tool"><p class="pc-tool__head">${toolLogo(name)}${title(name)}<span class="pc-nowrap">${esc(version || '版本没取到')}</span></p>${small(note)}</div>`;
    const dailyNotice = additions.softwareRead || !daily && software !== undefined
      ? items.length ? '台式机的每日清单这次没取回来，仍显示上次的清单' : '台式机的每日清单这次没取回来，下面只列按周维护的工具'
      : !daily ? '正在读台式机的每日清单' : !software.items.length ? '台式机的每日清单里没有工具' : '';
    const tools = paragraph(dailyNotice) + toolRows + deviceNotes + small(join(cutoff(software?.at, '台式机每日采样'), say('下次', parse(software?.next_run_at) && dayStamp(software.next_run_at))), ' pc-device-note') +
      small('台式机的日用清单：固定常用的、不常用但要紧的，再按最近 30 天实际用过的已登记程序补到 10 个左右；同一个软件、同一个下载渠道才比新旧。按周维护的工具清单另算。', ' pc-device-note') +
      (cli || cliVersion || cliNote ? managedTool('Codex 命令行', cliVersion, join(cliNote, format(cli?.current_observed_at) || at('codex_idle'))) : '') +
      ['pwsh7', 'git', 'python'].map(key => managed.get(key)).filter(Boolean)
        .map(item => managedTool(U.fieldText(item.name, viewer), U.fieldText(item.current_version, viewer), format(item.current_observed_at))).join('');

    const limits = keepParts(numberParts(v('delivery_watch'), { not_started_minutes: '排队没开工（分钟）', ended_grace_minutes: '收尾等（分）', max_silence_minutes: '没跑出结果（分钟）' }));
    const duty = row(title('故障收件箱') + small(at('inbox')), paragraph(numbers(v('inbox'), { changes: '变化记录', record_only: '只留本机', recovered: '恢复记录' }))) +
      row(title('上轮 AI 体检') + small(at('inspection')), paragraph(numbers(v('inspection'), { fixed: '修好', closed: '关闭', following: '继续跟进' }))) +
      row(title('定时任务提醒时限'), limits && `<p>${limits}</p>`, small(at('delivery_watch'))) +
      row(title('现存自动任务结论'), paragraph(amount(v('automation_receipts'), '份'))) +
      row(title('故障自动接手'), links(jump(addresses.auto, '现在由自动任务里的“自动修理”', `接手，${dispatchEvery(data.dispatch?.interval_seconds)}`))) +
      links(jump('/pcconfig/incidents.html', '讲解：故障值班'));

    const clean = v('cleanup'), health = v('collector_health'), gpu = v('gpu_lease'), signals = v('source_evidence');
    const gpuState = gpu.active === false || gpu.text === '当前无活动租约' ? '当前没人在用' :
      gpu.active === true || gpu.text === '有活动租约' ? '当前有程序在用' : '';
    const recap = (label, text, seen) => '<div class="pc-recap"><span>' + esc(label) + '</span><div><b>' +
      (text ? words(text) : U.ghost.value()) + '</b>' + small(seen) + '</div></div>';
    const held = item => bytes(item?.bytes) || amount(item?.directories, '个目录');
    const cleanup = recap('子任务清理上一轮', join(bytes(clean.candidates?.bytes), amount(clean.candidates?.directories, '个目录')), at('cleanup')) +
      recap('保留', join(say('有改动', held(clean.held_dirty)), say('可接续', held(clean.held_resumable))));
    const extra = links(rec('transport', '看电脑入口怎样响应')) +
      small(metric('transport').section && join('包含自动查询，不代表实际办成多少事', at('transport'))) +
      (typeof egress.configuration_ok === 'boolean' ? paragraph('上次出口设置核对' + (egress.configuration_ok ? '通过' : '没通过')) +
        small(join(say('当时的配置版本', egress.version), at('egress_config'))) : '') +
      small(finite(v('ipc_errors').requests) && '同一个请求重复失败只算一次') +
      small(finite(health.total) && '按每路采集器自己的运行频率核对') +
      small(finite(signals.candidate_count) && '核对的是实况背后的数据来源');
    const ipc = v('ipc_errors');
    const more = cleanup +
      recap('近 7 天异常电脑工具请求', 'count_note' in ipc ? number(ipc.requests) : say('至少', number(ipc.requests)), join(ipc.count_note, at('ipc_errors'))) +
      recap('网页采集器', numbers(health, { confirmed: '近期运行', total: '共' }), at('collector_health')) +
      recap('实况来源核对', numbers(signals, { candidate_count: '核对', null_count: '缺数据' }), at('source_evidence')) +
      recap('本地 AI 显卡', gpuState, at('gpu_lease')) +
      (extra ? '<details class="pc-more"><summary><span>展开</span><span>收起</span></summary>' + extra + '</details>' : '') +
      links(jump(task('cleanup'), '去计划任务看清理'));
    const go = [
      ['screen', '软件与环境', '软件版本、变化记录、PowerShell、开机启动', addresses.env],
      ['phone', '手机采集', '手机记到几时、电脑收到了什么', addresses.phone],
      ['mail', '通知回执', '哪条没送到、为什么', addresses.notify],
      ['disk', '备份', '每类副本、能恢复到哪天', addresses.backups],
      ['wave', '卡顿和游戏帧率', '当时发生了什么', addresses.smooth],
      ['calendar', '计划任务', '名下任务的运行和成败', addresses.tasks],
    ].map(([ico, label, desc, url]) => '<li><a href="' + esc(route(url)) + '">' + icon(ico) +
      '<span>' + title(label) + small(desc) + '</span><span aria-hidden="true">›</span></a></li>').join('');

    artifactsCard = () => card('artifacts', '最近产物', 'case', recentArtifacts(viewer, route, stamp, guarded));
    const art = artifactsCard();
    artifactsWatch ??= window.Live.watch('projects/pcconfig/artifacts', null, {
      data(pack, meta) {
        if (!Array.isArray(pack?.items)) return;
        artifactViews.set(meta?.viewer?.kind || 'public', pack);
        artifactsCard();
      },
    });
    return [
      card('pc-wiring', '总接线：现在哪一段通', 'wire', wireReady ? wiring + wireFoot : ''),
      card('pc-register', '电脑户口本', 'book', has('registry', 'reconciliation', 'maintenance', 'governance_schedule', 'config_checks', 'inventory', 'software', 'software_changes', 'runtimes', 'startup') ? register : ''),
      card('pc-recovery', '出了事接得住吗', 'shield', commonDay || has('restore', 'restore_anchors', 'nightly_schedule', 'nightly_result', 'freeze_retention', 'recovery_config') ? recovery : ''),
      card('software-versions', '日用工具在用哪一版', 'case', tools),
      card('pc-duty', '故障值班', 'bell', has('inbox', 'inspection', 'delivery_watch', 'automation_receipts') ? duty : ''),
      art,
      card('pc-interface', '界面', 'phone', null),
      card('more-data', '更多数据', 'disk', has('cleanup', 'ipc_errors', 'collector_health', 'source_evidence', 'gpu_lease', 'transport', 'egress_config') ? more : ''),
      card('pc-go', '去实况里看', 'grid', '<ul class="pc-go">' + go + '</ul>'),
    ];
  }

  // 主机日志不满 24 小时时，读数名“近 24 小时干了几次”说大了，换成跟项目列表页一样的“AI 远程用电脑”；满 24 小时照后台给的名字（M1382）
  const partialDay = m => m?.id === 'remote' && typeof m.label === 'string' && finite(m.value?.window?.seconds) && m.value.window.seconds < 86400;
  const partialIn = s => Array.isArray(s?.metrics) && s.metrics.some(partialDay);
  const adapt = p => !Array.isArray(p.sections) || !p.sections.some(partialIn) ? p
    : { ...p, sections: p.sections.map(s => partialIn(s) ? { ...s, metrics: s.metrics.map(m => partialDay(m) ? { ...m, label: 'AI 远程用电脑' } : m) } : s) };

  window.ProjectPages ??= {};
  window.ProjectPages.pcconfig = { board, grid, adapt, ownsSections: true, noArtifacts: true, changes: { shown: 5 },
    interfaceCard: 'pc-interface', interfaceNote: '11 月 24 日本人截图 · 点图看大图' };
})();
