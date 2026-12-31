(() => {
  'use strict';
  const U = window.LiveUI;
  const { esc } = U;
  const registry = window.ProjectPages ||= {};
  const pending = () => window.ProjectAdditions.missing();
  const gap = (metric, subject) => esc(window.ProjectAdditions.readingGap(metric, subject));
  const nightly = '计划任务 · 每晚核对';
  const job = '计划任务 · 每晚';
  const vaultPage = '/live/project/?id=vault-tool';
  const vaultIntro = '/vault-tool/project.html';
  const keyPage = '/live/project/?id=key';
  const fmt = n => Number.isFinite(n) ? n.toLocaleString('zh-CN') : pending();
  const safe = text => esc(text ?? pending());
  const date = (at, stamp) => at ? stamp(at) : pending();
  const row = (label, value, note = '') => `<div class="pp-row"><span>${esc(label)}</span><div>${value}${note ? `<small class="pp-note">${note}</small>` : ''}</div></div>`;
  const noBreak = content => `<span class="pp-nowrap">${content}</span>`;
  const dateLabel = (at, stamp) => noBreak(safe(date(at, stamp)));
  const link = (href, label) => `<a class="more more--link pp-nowrap" href="${esc(href)}">${esc(label)} <span class="more__chev">›</span></a>`;
  const tile = (value, note, accent = true) => `<div class="pp-tile"><strong${accent ? ' class="pp-big"' : ''}>${value}</strong><div>${note}</div></div>`;
  const valueUnit = (n, unit) => Number.isFinite(n) ? noBreak(`${fmt(n)} <small>${unit}</small>`) : pending();
  const mark = (label, tone = '') => `<span class="pp-tag${tone ? ' pp-tag--' + tone : ''}">${esc(label)}</span>`;
  const cut = (at, stamp, prefix = '截至') => at ? `${prefix} ${stamp(at)}` : '';
  const metrics = data => Object.fromEntries((data.sections || []).flatMap(s => (s.metrics || []).map(m => [m.id, m])));
  const cell = (m, key) => m[key]?.value;
  const metricText = (m, key, viewer) => {
    const field = m[key], value = field?.value;
    if (viewer === 'public' && U.privateField(field)) return U.fieldHtml(field, { name: field.label || '这项项目读数', kind: viewer });
    const html = Number.isFinite(value) ? esc([fmt(value), field.unit].filter(Boolean).join(' '))
    : safe(U.fieldText(field?.text ?? value?.text ?? value, viewer) || pending());
    return U.labeledHtml(field, ['$', 'text', 'value'], '这项项目读数', viewer, html);
  };
  const rows = (m, specs, viewer) => specs.map(([key, label]) => row(label, metricText(m, key, viewer))).join('');

  function pager(host, { length, total = length, size = 5, paint, fetch, cutoff = '', empty = '没有记录', singlePageControls = true }) {
    const pages = Math.max(1, Math.ceil(total / size));
    host.toggleAttribute('data-paged', pages > 1);
    let page = Math.min(Number(host.dataset.page) || 0, pages - 1);
    const draw = () => {
      host.dataset.page = page;
      const controls = pages > 1 || singlePageControls;
      const pageText = pages > 1 ? ` · 第 ${page + 1}/${pages} 页` : controls ? ` · 每页 ${size} 条` : '';
      U.html(host, `${paint(page * size, (page + 1) * size) || `<p>${empty}</p>`}
        <div class="pp-page"><span>共 ${fmt(total)} 条${pageText}</span>
        ${controls ? `<button class="more" type="button" data-step="-1"${page ? '' : ' disabled title="已是第一页，不能再往前翻"'}>‹ 上一页</button>
        <button class="more" type="button" data-step="1"${page + 1 < pages ? '' : ' disabled title="已到末页，不能再往后翻"'}>下一页 ›</button>` : ''}
        ${cutoff ? `<small class="pp-page-cut">${esc(cutoff)}</small>` : ''}</div>`, false);
    };
    host.onclick = async event => {
      const button = event.target.closest('button[data-step]');
      if (!button || button.disabled) return;
      const next = page + Number(button.dataset.step);
      if (next * size >= length) {
        if (!fetch) return;
        button.disabled = true;
        button.innerHTML = U.busyHtml();
        host.dataset.page = next;
        if (!await fetch()) { host.dataset.page = page; draw(); }
        return;
      }
      page = next;
      draw();
    };
    draw();
  }

  function history(add, { changeLog, changeIssue, changeRow, loadMoreChanges, stamp }, size = 5) {
    const { items = [], total = items.length, next, source_at, at } = changeLog || {};
    const block = add('changes', '最近改动', window.ProjectAdditions.refreshText(changeLog), '');
    if (!changeLog) { U.html(block.viz, `<p>${window.ProjectAdditions.changeReadingHtml(changeIssue)}</p>`, false); return; }
    pager(block.viz, { length: items.length, total, size, fetch: next && loadMoreChanges, cutoff: cut(source_at || at, stamp),
      paint: (start, end) => items.length ? '<div class="pp-change-list">' + items.slice(start, end).map((it, i) => {
        const record = changeRow(it, start + i);
        return `<div class="${record.cls}">${record.html}</div>`;
      }).join('') + '</div>' : '' });
  }

  function chart(series, field) {
    if (!Array.isArray(series?.days) || !series.days.length) return `<p>${gap(field, '交付记录') || (Array.isArray(series?.days) ? '近 30 天暂无交付记录' : '交付记录缺少每日统计')}</p>`;
    const keys = ['claude', 'codex', 'other'], labels = ['Claude', 'Codex', '没标来源'];
    const totals = series.days.map(d => keys.reduce((sum, key) => sum + d[key], 0));
    const spread = [...totals].sort((a, b) => a - b);
    const typical = spread.at(-2) || spread.at(-1) || 0;
    const step = 5 * 2 ** Math.max(0, Math.ceil(Math.log2(typical / 15)));
    const ceiling = 3 * step;
    const ticks = Array.from({ length: 4 }, (_, i) => `<span>${fmt(ceiling - i * step)}</span>`).join('');
    const bjYear = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(Date.now());
    const day = value => {
      const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(value));
      return m ? `${m[1] === bjYear ? '' : `${m[1]}年`}${+m[2]}月${+m[3]}日` : String(value);
    };
    return `<div class="pp-chart" role="img" aria-label="近 30 天每日向程序交付次数，纵轴每格 ${step} 次">
      <div class="pp-y-axis" aria-hidden="true">${ticks}</div><div class="pp-plot">
      ${series.days.map((d, i) => {
        const total = totals[i], tip = [day(d.date), ...keys.map((key, j) => `${labels[j]} ${fmt(d[key])}`)].join(' · ');
        return `<div class="pp-bar" title="${esc(tip)}"><i style="--height:${Math.min(100, 100 * total / ceiling)}%">
          ${keys.map(key => `<span class="pp-${key}" style="--share:${total ? 100 * d[key] / total : 0}%"></span>`).join('')}
          ${total > ceiling ? `<b>${fmt(total)}</b>` : ''}</i></div>`;
      }).join('')}</div>
      <div class="pp-axis">${[0, Math.floor(series.days.length / 2), series.days.length - 1].map(i => `<span>${esc(day(series.days[i].date))}</span>`).join('')}</div>
      <div class="pp-legend">${keys.map((key, i) => `<span><i class="pp-${key}"></i>${labels[i]} ${fmt(series.days.reduce((sum, d) => sum + d[key], 0))}</span>`).join('')}</div></div>`;
  }

  // 这组数是一次快照，实测项各自标明日期。
  const desktopTimings = [
    ['解开个人资料', '约 3–10 秒'],
    ['锁上个人资料', '约 1–3 秒'],
    ['手机批准来回', '约 5–20 秒'],
    ['Windows 锁屏', '约 1 秒'],
    ['Windows 解锁屏幕', '约 2–5 秒'],
    ['打开界面', '9.44 秒', '2026年12月8日 · 实测'],
    ['程序冷启动取用', '6.78 秒', '2026年12月4日 · 实测'],
    ['程序热启动取用', '1.38 秒', '2026年12月4日 · 实测'],
  ];

  function password(add, m, d, viewer, ctx) {
    const { stamp, route, records } = ctx;
    const self = viewer === 'owner' ? '你自己复制' : '本人自己复制';
    const n = key => fmt(cell(m, key));
    const usageParts = days => {
      const [all, delivered, copied] = ['successful', 'delivered', 'copied'].map(key => cell(m, key + days));
      const other = all - delivered - copied;
      return U.dottedParts([
        noBreak(`${days === 7 ? '近 7 天：' : ''}交给程序 <b>${fmt(delivered)}</b>`),
        noBreak(`${self} <b>${fmt(copied)}</b>`),
        [all, delivered, copied].every(Number.isFinite) && other > 0 && noBreak(`查看或使用 <b>${fmt(other)}</b>`),
      ]);
    };
    const lifetime = cell(m, 'delivery_series') || {};
    const last = cell(m, 'last_success');
    const chartDays = cell(m, 'days30');
    add('usage', '密码取用了多少次', '只算账本里记下的成功取用',
      `<div class="pp-usage"><div><span>近 30 天取用</span><strong class="pp-big">${valueUnit(cell(m, 'successful30'), '次')}</strong>
        <p>${usageParts(30)}</p>
        <p>${usageParts(7)}</p>
        <p>最近一次取用 ${safe(date(last, stamp))}</p>
        <p>累计交给程序 ${valueUnit(lifetime.total, '次')}${lifetime.since ? '（' + esc(stamp(lifetime.since)) + '起）' : ''}</p></div>
        <div><b>近 30 天每天交给程序</b>${Number.isFinite(chartDays) ? '（有取用的天数含复制、查看和使用，共 ' + fmt(chartDays) + ' 天）' : ''}
        ${chart(lifetime, m.delivery_series)}${link(records('caller_hosts'), '明细')}</div></div>`, cut(last || m.successful30?.at, stamp),
      '柱子按账本中成功交付给程序的记录统计。累计从现存账本最早一天起算。');
    add('interface', '界面', '更新网页时换图', '');
    const desktop = cell(m, 'desktop_version');
    const mobile = cell(m, 'mobile_version'), mobileCode = cell(m, 'mobile_code');
    const pack = cell(m, 'recent_package');
    const packageLine = pack?.version ? `<span class="pp-package-line">${U.dottedParts([
      noBreak(`${fmt(pack.count ?? m.packages?.count)} 个`), noBreak(esc(pack.version)), dateLabel(pack.file_at, stamp),
      noBreak(`${esc(U.trafficBytes(pack.bytes))} ${link(records('packages'), '明细')}`),
    ])}</span>`
      : m.packages?.count === 0 ? '0 个' : link(records('packages'), '明细');
    const androidAt = m.mobile_version?.at, newPackage = cell(m, 'newer_package');
    const mobileTiming = key => {
      const metric = m[key];
      if (viewer === 'public' && U.privateField(metric)) return metricText(m, key, viewer);
      if (metric?.q === 'unknown' || !Number.isFinite(metric?.value)) return '无实测值';
      return metricText(m, key, viewer) + (metric.at ? `（${esc(stamp(metric.at))} 实测）` : '');
    };
    add('installed', '装到哪一版', '装新版时顺带记',
      row('电脑程序装的版本', safe(desktop?.version), U.dottedParts([desktop?.source && esc(desktop.source), Number.isFinite(desktop?.epoch) && noBreak('安装内部编号 ' + fmt(desktop.epoch)), dateLabel(m.desktop_installed?.at, stamp)])) +
      row('手机装的版本', `${safe(mobile)}${Number.isFinite(mobileCode) ? '（内部版 ' + fmt(mobileCode) + '）' : ''}`, safe(date(androidAt, stamp))) +
      row('本地安装包', packageLine) +
      row('还没装到手机的新包', typeof newPackage === 'boolean' ? newPackage ? '有' : '没有' : metricText(m, 'newer_package', viewer), m.newer_package?.checked_at ? `每晚核对 · 最近成功 ${dateLabel(m.newer_package.checked_at, stamp)}` : '') +
      row('手机解锁 · 同步', `${mobileTiming('mobile_unlock')} · ${mobileTiming('mobile_sync')}`),
      cut(m.desktop_installed?.at || androidAt, stamp),
      '电脑版本读取安装清单，内部编号随安装更新。手机解锁和同步只列有记录的实测值。');
    const credentials = cell(m, 'credential_updates') || {}, recovery = cell(m, 'recovery_set') || {};
    const checks = [['G_readback_verified', 'G 盘读回'], ['private_git_readback_verified', '私有 Git 读回'], ['H_set_readback_verified', 'H 盘恢复集读回'], ['H_pointer_readback_verified', 'H 盘指针读回']];
    const task = cell(m, 'credential_task');
    // 几点检查、下次几点照计划任务字段写（M1616，写法同规模格 M1610）：credential_task.daily_at（北京时间“18:17”）、next_run_at；只给一个写那半句，都没给写待补读数
    const taskDaily = /^\d\d:\d\d$/.test(task?.daily_at || '') ? task.daily_at : '', taskNext = Number.isFinite(Date.parse(task?.next_run_at)) ? stamp(task.next_run_at) : '';
    const taskPlan = [taskDaily && `每天 ${taskDaily} 检查`, taskNext && `下次 ${taskNext}${taskDaily ? '' : ' 检查'}`].filter(Boolean).map(noBreak).join('，') || `检查时间${pending()}`;
    add('recovery', '过期提醒和恢复', taskDaily ? '计划任务 · 每天' : '计划任务',
      `<section class="pp-inset"><b>凭据</b><div class="pp-triplet">${[['expired', '已过期'], ['expiring_within_14_days', '14 天内到期'], ['reported_update_required', '要更新']].map(([key, label]) => tile(fmt(credentials[key]), esc(label))).join('')}</div>
      ${task?.failed === true && task.href ? `<div class="pp-warning">${link(route(task.href), '这次计划任务记失败')} </div>` : ''}
      <small>${U.dottedParts([taskPlan, m.credential_updates?.at && noBreak(esc(cut(m.credential_updates.at, stamp)))])}</small></section>
      <section class="pp-inset"><b>恢复集</b><strong class="pp-big">${recovery.complete === true ? '完整' : recovery.complete === false ? '待核对' : pending()} · ${valueUnit(recovery.asset_count, '项')}</strong>
      <div class="pp-legend">${checks.map(([key, label]) => mark(recovery[key] === true ? '✓ ' + label : recovery[key] === false ? label + '待核对' : window.ProjectAdditions.readingGap(m.recovery_set, label) || label + '尚无核对结果', recovery[key] === true ? 'green' : '')).join('')}</div>
      <small>${esc(cut(m.recovery_set?.at, stamp, '截至'))} · 恢复演练另算</small> ${link(route('/live/backup/?id=password_center_recovery_sets'), '副本详情 · 备份')}</section>`, '',
      '过期提醒按每天检查结果更新。恢复集完整表示登记的副本都已核对。');
    add('desktop-speed', '电脑上这几步有多快', '一次性快照',
      `<div class="pp-speeds">${desktopTimings.map(([label, duration, moment = '2026年12月1日 · 估算']) =>
        `<div><b>${esc(label)}</b><strong>${esc(duration)}</strong><small>${esc(moment)}</small></div>`).join('')}</div>`, '',
      '估算按电脑已醒、验证设备已就绪。解开资料包含本人确认，手机批准包含来回等待，解锁屏幕从登录界面开始计。');
    history(add, ctx);
    add('more-data', '更多数据', job, `<div class="pp-readouts">${rows(m, [
      ['registered_targets', '登记的取用通道'], ['duration_hours', '解锁时长可选（小时）'], ['docs_files', '自有文档文件'],
      ['code_files', '自有代码文件（含测试）'], ['tracked_files', 'Git 已跟踪文件'],
    ], viewer)}${row('文档', valueUnit(d.size?.docs_chars, '字'))}${row('代码', `${valueUnit(d.size?.code_chars, '字')} · ${valueUnit(d.size?.code_lines, '行')}`)}${row('词数（汉字和英文单词）', `${noBreak('文档 ' + n('docs_units'))} · ${noBreak('代码 ' + n('code_units'))}`)}</div>`, cut(d.size?.at, stamp),
      '文档和代码字数均不计空白。文件数、代码行数和词数分别统计。');
  }

  function key(add, m, d, viewer, ctx) {
    const { stamp } = ctx;
    const archive = cell(m, 'archived_file') || {}, timeline = cell(m, 'archive_history')?.dates;
    const remote = cell(m, 'remote_match') || {};
    const saved = cell(m, 'encrypted_changed'), written = cell(m, 'encrypted_modified');
    const amount = Number.isFinite(archive.count) ? valueUnit(archive.count, '张') : pending();
    const status = { match: '一致', behind: '远端落后', different: '远端和本机不同',
      retry: remote.last_match_at ? '上次一致' : window.ProjectAdditions.readingHtml(window.ProjectAdditions.retryStatus(remote.nextAt)) }[remote.state] || pending();
    const last = remote.last_match_at && esc(cut(remote.last_match_at, stamp, '最后一致'));
    const box = add('archive', '密钥存好了吗', nightly, `<div class="pp-triplet">
      ${tile(status, '远端私人仓库与本机' + (last ? `<small>${last}</small>` : ''), remote.state === 'match')}
      ${tile(amount, '当前加密图片' + (Number.isFinite(archive.bytes) ? ` · 共 ${esc(U.trafficBytes(archive.bytes))}` : ''), false)}
      ${tile(safe(date(saved, stamp)), `最后一次入库<small>图片文件改于 ${safe(date(written, stamp))}</small>`, false)}
      </div><section class="pp-inset pp-versions"><b>存过的 ${fmt(cell(m, 'versions'))} 版</b><div></div></section>`, cut(m.versions?.at, stamp),
      '每版是一次加密载体在本机历史中的变化，远端核对只比默认分支和本机提交。');
    box.tailLink = link(vaultIntro, '怎么用 · 加密保险箱讲解');
    const host = box.viz.querySelector('.pp-versions > div');
    function draw(page) {
      const end = timeline.length - page * 5, start = Math.max(0, end - 5);
      box.viz.dataset.versionPage = page;
      U.html(host, `<div class="pp-timeline">${timeline.slice(start, end).map((at, i) => {
        const version = start + i + 1;
        return `<div><i></i><b>${noBreak(`第 ${version} 版`)}${version === timeline.length ? ' · ' + noBreak('现在用的') : ''}</b><small>${safe(date(at, stamp))}</small></div>`;
      }).join('')}</div>
        ${timeline.length > 5 ? `<div class="pp-page"><button class="more" data-direction="1"${start ? '' : ' disabled title="已到最早的记录，不能再往前翻"'}>‹ 更早</button><button class="more" data-direction="-1"${page > 0 ? '' : ' disabled title="已到最新的记录，不能再往后翻"'}>更新 ›</button></div>` : ''}`, false);
      host.onclick = event => {
        const button = event.target.closest('[data-direction]');
        if (button && !button.disabled) draw(page + Number(button.dataset.direction));
      };
    }
    if (Array.isArray(timeline) && timeline.length) draw(Math.min(Number(box.viz.dataset.versionPage || 0), Math.floor((timeline.length - 1) / 5)));
    else U.html(host, `<p>${gap(m.archive_history, '版本历史') || (Array.isArray(timeline) && !cell(m, 'versions') ? '暂无版本记录' : '版本时间轴缺少入库日期')}</p>`, false);
    history(add, ctx);
    const keyRows = [
      ['tracked_files', '本仓已跟踪文件', '安全说明、实况接入文件和加密图片'],
      ['document_files', '本仓文档文件', '密钥保管和日常维护说明'],
      ['code_files', '本仓自有代码文件', '更新和核对实况的程序'],
    ];
    add('more-data', '更多数据', nightly, `<div class="pp-readouts pp-key-readouts">${keyRows.map(([key, label, note]) =>
      `<div class="pp-row"><span>${esc(label)}<small class="pp-note">${esc(note)}</small></span><strong>${noBreak(metricText(m, key, viewer))}</strong></div>`).join('')}</div>`, cut(d.size?.at, stamp),
      '只统计本仓文件。加密图片的大小和入库次数在上面的密钥卡。');
  }

  function vault(add, m, d, viewer, ctx) {
    const { stamp, route, records, arts } = ctx;
    const file = cell(m, 'local_file') || {}, backup = cell(m, 'key_backup') || {};
    const modified = cell(m, 'modified');
    const hidden = key => viewer === 'public' && U.privateField(m[key]);
    const issue = gap(m.local_file, '本机文件') || (file.error ? '本机文件检查失败' : '');
    const absent = !hidden('local_file') && !issue && file.exists === false;
    const image = !hidden('local_file') && file.kind === 'image';
    const extra = image && file.standalone;
    const fileText = hidden('local_file') ? metricText(m, 'local_file', viewer)
      : issue || (absent ? (image ? '本机未找到加密图片' : '默认目录下没有独立加密文件')
        : file.exists && Number.isFinite(file.bytes) ? `${image ? '本机加密图片' : '独立加密文件'}在 · ${noBreak(safe(U.trafficBytes(file.bytes)))}`
        : '本机文件检查未返回文件属性');
    const change = hidden('modified') ? metricText(m, 'modified', viewer)
      : absent ? (image ? '请到 Key 核对备份记录。' : '这次只检查了独立文件，不能据此判断加密图片是否还在。')
      : issue ? '本机改动日期尚未核实'
      : gap(m.modified, '本机改动日期') || (modified ? `${image ? '图片' : ''}最后改动 ${dateLabel(modified, stamp)}` : '文件检查未返回本机改动日期');
    const standalone = !image || issue ? ''
      : extra?.exists === false ? `${absent ? '' : '保险箱存在图片里，'}默认目录下没有另存独立加密文件。`
      : extra?.exists && Number.isFinite(extra.bytes) ? `另有独立加密文件 · ${noBreak(safe(U.trafficBytes(extra.bytes)))}` +
        (extra.modified ? ` · 最后改动 ${dateLabel(extra.modified, stamp)}` : '')
      : '独立加密文件的属性未能读取。';
    add('vault', '手边的保险箱', job, `<strong class="pp-big">${fileText}</strong><p>${change}</p>
      ${standalone ? `<p>${standalone}</p>` : ''}
      ${row('Key 仓密钥备份', `${Number.isFinite(backup.versions) ? '存了 ' + fmt(backup.versions) + ' 版' : gap(m.key_backup, 'Key 备份') || '未返回版本数'}` +
        (backup.changed ? ` · 最后入库 ${dateLabel(backup.changed, stamp)}` : backup.versions > 0 ? ' · 缺少入库日期' : '') +
        ' ' + link(route(keyPage), '去 Key'), backup.at && `Key 截至 ${dateLabel(backup.at, stamp)}`)}`,
      cut(m.local_file?.at, stamp), '每晚只查文件是否存在、大小和改动时间，不解密。存了几版看 Key 的入库记录。');
    const required = cell(m, 'windows_required_packages');
    add('capabilities', '能做什么', job, `<div class="pp-pair">${tile(valueUnit(cell(m, 'slot_capacity'), '套'), '两套解锁，任一套都能打开<br>' + link('/vault-tool/双层密码.html', '双层密码怎么用'))}
      ${tile(required === 0 ? '不用装' : valueUnit(required, '个'), required === 0 ? 'Windows 上加密无需另装第三方包' : 'Windows 上加密需要的第三方包')}</div>`, cut(m.slot_capacity?.at, stamp),
      '两套是可用的解锁方式。第三方包数按 Windows 默认加密方式计算。');
    const artifacts = arts?.items || [];
    const artifact = add('artifacts', '最近产物', '交付时登记', '');
    artifact.viz.toggleAttribute('data-single-artifact', artifacts.length === 1);
    if (!arts) U.html(artifact.viz, `<p>${window.ProjectAdditions.readingHtml(ctx.artsState ? window.ProjectAdditions.readingStatus(ctx.artsState) : undefined)}</p>`, false);
    else pager(artifact.viz, { length: artifacts.length, empty: '还没有产物', cutoff: cut(arts?.source_at || arts?.at, stamp), singlePageControls: false,
      paint: (start, end) => artifacts.slice(start, end).map(a => {
        const title = U.fieldText(a.title ?? a.name, viewer);
        const imageCarrier = title.includes('图片载体原处保存');
        const text = imageCarrier ? '在加密图片里直接改字，保存回原处。' : safe(U.fieldText(a.summary ?? a.text, viewer) || '');
        return `<article class="pp-artifact"><div><b>${esc(title || '成品')}</b>${U.visitorLabel(a, ['$', 'title', 'name'], '这份成品的名称', viewer)}<time>${safe(date(a.at, stamp))}</time></div>
          <p>${U.labeledHtml(a, ['summary', 'text'], '这份成品的说明', viewer, text)}</p>${imageCarrier ? link(vaultIntro, '怎么用 · 讲解') : ''}</article>`;
      }).join('') });
    history(add, ctx, 4);
    const legacy = cell(m, 'legacy_ops'), counts = m.legacy_ops?.count;
    add('more-data', '更多数据', job, `<div class="pp-two pp-readouts">${row('自有文档文件', metricText(m, 'docs_files', viewer))}
      ${row('文档词数（汉字和字母数字串）', fmt(cell(m, 'docs_words')))}
      ${row('自有代码文件（含测试）', metricText(m, 'code_files', viewer))}
      ${row('代码词数（汉字和字母数字串）', fmt(cell(m, 'code_words')))}
      ${rows(m, [['tracked_files', 'Git 已跟踪文件'], ['test_definitions', '测试定义']], viewer)}
      ${row('代码', valueUnit(cell(m, 'code_chars'), '字'))}
      <div class="pp-row pp-legacy-row"><span>旧日志可辨操作</span><div>${noBreak(`${Number.isFinite(legacy) ? fmt(legacy) + '次' : metricText(m, 'legacy_ops', viewer)}${Number.isFinite(counts) ? '（' + fmt(counts) + '类）' : ''}`)}${cell(m, 'log_modified') ? ` <small class="pp-note pp-nowrap">${safe(date(cell(m, 'log_modified'), stamp))}后没再写</small>` : ''} ${link(records('legacy_ops'), '明细')}</div></div></div>`,
      [cut(d.size?.at, stamp), cut(m.legacy_ops?.at, stamp, '旧日志截至')].filter(Boolean).join(' · '),
      '字数不计空白。词数每个汉字算一词，连续的英文字母、数字和下划线也算一词。旧日志只统计留下记录的操作。');
  }

  const definitions = {
    passwordcenter: { render: password, grid: ['usage', 'interface', 'installed', 'recovery', 'desktop-speed', 'changes', 'more-data', 'unpushed', 'artifacts'], full: ['usage', 'interface', 'desktop-speed'],
      interfaceCard: 'interface', interfacePageSize: 8 },
    key: { render: key, grid: ['archive', 'changes', 'more-data'], full: ['archive'],
      adapt: d => ({
        ...d, links: [...(d.links || []), { label: '给加密保险箱用', href: vaultPage }],
        sections: (d.sections || []).map(s => ({ ...s, metrics: (s.metrics || []).map(m => m.id === 'versions' ? { ...m, note: '' } : m) })),
      }) },
    'vault-tool': { render: vault, grid: ['vault', 'capabilities', 'artifacts', 'changes', 'more-data'], full: ['more-data'],
      readsArtifacts: true, artifactLabel: '最近产物',
      strip(d) {
        const m = metrics(d);
        if (cell(m, 'local_file')?.exists === false) return '';
        const at = cell(m, 'modified'), time = new Date(at);
        if (!at || !Number.isFinite(+time)) return '';
        const fmt = new Intl.DateTimeFormat('zh-CN', {
          timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        });
        const parts = Object.fromEntries(fmt.formatToParts(time).map(({ type, value }) => [type, value]));
        const nowYear = fmt.formatToParts(Date.now()).find(({ type }) => type === 'year').value;
        return `<div class="pj-cell"><span class="pj-cell__k">最后改动</span><span class="pj-cell__v"><b>${parts.year === nowYear ? '' : `${parts.year}年`}${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}</b></span></div>`;
      },
      adapt: d => {
        d = { ...d, about: '给选定文件加密、解密，并核对备份能否恢复。' };
        const m = metrics(d);
        if (d.size && d.size.code_chars == null && Number.isFinite(m.code_chars?.value)) d = { ...d, size: { ...d.size, code_chars: m.code_chars.value } };
        return { ...d, headline: null };
      } },
  };
  for (const [id, definition] of Object.entries(definitions)) {
    registry[id] = {
      ...definition, ownsSections: true, ownsChanges: true, noArtifacts: id !== 'passwordcenter', quietCommitRetry: true,
      board(d, viewer, graph, el, ctx) {
        el.dataset.preciseProject = id;
        const blocks = [];
        function add(key, label, cadence, body, cutoff = '', note = '') {
          const b = graph(key, label);
          b.group = key;
          b.el.classList.toggle('pp-full', definition.full.includes(key));
          U.html(b.head, '<b>' + esc(label) + (key === 'interface' ? ' <small>点图看大图</small>' : '') + '</b>' + mark(cadence, 'green'), false);
          if (!['interface', 'changes', 'artifacts'].includes(key)) U.html(b.viz, body, false);
          b.cut.hidden = !cutoff; U.html(b.cut, esc(cutoff), false);
          b.explain.hidden = !note; U.html(b.explain, esc(note), false);
          blocks.push(b);
          return b;
        }
        definition.render(add, metrics(d), d, viewer, { ...ctx, stamp: ctx.dayStamp });
        return blocks;
      },
    };
  }
})();
