(() => {
  'use strict';
  const id = new URLSearchParams(location.search).get('id');
  const U = window.LiveUI, { esc } = U;
  document.body.dataset.equipmentProject = id;
  const pending = () => window.ProjectAdditions.missing(), nightly = '计划任务 · 每晚核对';
  // 卡头的刷新标识照这块读数自己的 refresh_seconds 写“每 N 分钟刷新”（additions.js 同一套换算）；没给周期就不写
  const every = (m, ...keys) => window.ProjectAdditions.refreshText(keys.map(key => m?.[key]).find(x => Number(x?.refresh_seconds) > 0));
  const projects = { chineseasr: 'chinese-asr', localocr: 'localocr', proxyclean: 'proxyclean', 'sunshine-remote-streaming': 'sunshine-remote-streaming' };
  const fmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const currentYear = () => {
    const now = window.Live?.clock?.();
    const t = now ? Date.parse(now) : Date.now();
    return fmt.formatToParts(Number.isFinite(t) ? t : Date.now()).find(part => part.type === 'year').value;
  };
  const icons = {
    ready: '<path d="M2 12h4l2.7-6 4.1 13 3-7h6"/>',
    interface: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.4"/><path d="m3 17 5-4 4 3 4-5 5 6"/>',
    hard: '<path d="M3 20h18M6 16v-4m4 4V7m4 9v-6m4 6V4"/>',
    models: '<path d="m12 2 8 4.5v11L12 22l-8-4.5v-11zM4 6.5l8 4.5 8-4.5M12 11v11"/>',
    receipts: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2m-6 9 2 2 4-4"/>',
    inventory: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    now: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M12 8v3m-7 4 7-4 7 4"/>',
    actions: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    artifacts: '<path d="m3 9 9 5 9-5-9-5-9 5Zm0 5 9 5 9-5"/>',
    changes: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5h5"/>',
    unpushed: '<path d="M4 14v5h16v-5M12 15V4m-4 4 4-4 4 4"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4"/>',
    computer: '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  };
  const cardIcons = id === 'sunshine-remote-streaming' ? {
    ...icons,
    now: icons.computer,
    reach: '<path d="M2 9a16 16 0 0 1 20 0M5 13a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01"/>',
    failover: '<path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4"/>',
    'more-data': '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  } : icons;
  const icon = value => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${value}</svg>`;
  const date = (value, dayOnly = false) => {
    if (typeof value !== 'string') return '';
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const zoned = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
    const time = Date.parse(zoned ? value : dateOnly ? `${value}T00:00:00+08:00` : `${value.replace(' ', 'T')}+08:00`);
    if (!Number.isFinite(time)) return '';
    const p = Object.fromEntries(fmt.formatToParts(time).map(part => [part.type, part.value]));
    return `${p.year === currentYear() ? '' : p.year + '年'}${p.month}月${p.day}日${dayOnly || dateOnly ? '' : ` ${p.hour}:${p.minute}`}`;
  };
  const number = value => Number.isFinite(value) ? value.toLocaleString('zh-CN') : pending();
  const link = (href, label) => `<a class="more more--link" href="${esc(href)}">${esc(label)} <span aria-hidden="true">›</span></a>`;
  const intro = (anchor, label = '项目介绍') => link(`/${projects[id]}/project.html#${anchor}`, label);
  const store = route => link(route('/live/storage/#disks-card'), '还剩多少地方 · 存储页');
  const stats = (items, cls = '') => `<div class="eq-stats ${cls}">${items.map(([label, value, foot = '']) => `<div><small>${esc(label)}</small><strong>${value}</strong>${foot}</div>`).join('')}</div>`;
  const row = (label, value, extra = '') => `<div class="eq-row"><span>${label}</span><strong>${value}</strong>${extra}</div>`;
  const cut = metric => date(metric?.at) ? `<span>截止 ${date(metric.at)}</span>` : '';
  const brief = (label, level = 'idle') => `<span class="eq-line" data-level="${level}"><i class="eq-dot" data-level="${level}" aria-hidden="true"></i>${esc(label)}</span>`;
  const subsection = (title, html) => `<div class="eq-sub"><h3>${title}</h3>${html}</div>`;
  const galleryHint = '<span class="eq-gallery-hint">点图看大图</span>';
  const bar = (items, { overlap, labelsBelow = false } = {}) => {
    if (!items.every(([, value]) => Number.isFinite(value) && value >= 0)) return `<p class="pj-note">${pending()}</p>`;
    const total = items.reduce((n, [, value]) => n + value, 0);
    if (!total) return '<p class="pj-note">这批记录共 0 项</p>';
    const segments = items.map(([, value], index) => `<i data-part="${index}" style="--part:${value}"></i>`).join('');
    const copy = ([label, value, display]) => `${esc(label)} <b>${esc(display ?? number(value))}</b>`;
    const below = (value, index) => labelsBelow && (index > 0 || value * 4 < total);
    const labels = items.map((item, index) => item[0]
      ? `<span style="--part:${item[1]}">${below(item[1], index) ? '' : copy(item)}</span>` : '').join('');
    const legend = labelsBelow ? `<div class="eq-bar-key">${items.map((item, index) => below(item[1], index)
      ? `<span><i data-part="${index}" aria-hidden="true"></i>${copy(item)}</span>` : '').join('')}</div>` : '';
    const middle = (items[0][1] + (items[1]?.[1] || 0) / 2) / total * 100;
    return `<div class="eq-segments${overlap ? ' eq-segments--overlap' : ''}">
      ${overlap ? `<div class="eq-overlap" style="--middle:${middle}%">${esc(overlap)}</div>` : ''}
      <div class="eq-bar" aria-hidden="true">${segments}</div><div class="eq-bar-labels">${labels}</div></div>${legend}`;
  };

  function modelCapacity(bytes, maximumFractionDigits = 2) {
    return Number.isFinite(bytes) ? `${(bytes / 2 ** 30).toLocaleString('zh-CN', { maximumFractionDigits })} GB` : pending();
  }

  function asrModels(data) {
    const groups = [['本机', data?.local], ['云端', data?.cloud]];
    const names = { 'qwen-audio-3.1-asr-flash': 'Flash', 'qwen-audio-3.1-asr-flash-message': 'Flash Message' };
    const short = purpose => String(purpose || '').replace('Win+H 听写、本地精转', 'Win+H、本地精转')
      .replace('手动选高质量路线', '手动高质量转写').replace('时间戳、断句、标点和说话人', '对时、断句、标点、辨声');
    const body = groups.filter(([, rows]) => rows?.length).map(([label, rows]) => `<tbody>
      <tr><th class="eq-model-group" colspan="3">${label}</th></tr>
      ${rows.map(model => `<tr><th scope="row" title="${esc(model.name)}">${esc(names[model.name] || model.name)}</th><td>${label === '本机' ? modelCapacity(model.bytes) : '—'}</td><td title="${esc(model.purpose)}">${esc(short(model.purpose))}</td></tr>`).join('')}
    </tbody>`).join('');
    return `<div class="eq-model-list" id="asr-models"><h3>语音模型清单</h3>${body
      ? `<table><thead><tr><th>型号</th><th>大小</th><th>用途</th></tr></thead>${body}</table>`
      : `<p class="pj-note">${pending()}</p>`}</div>`;
  }

  function serviceLine(metric, label, ready, fallback) {
    const at = date(metric?.at);
    if (metric?.read_error === 'source_timeout') {
      const reason = U.fieldText(metric.gap || metric.unknown_text);
      const detail = at && reason === `${at.slice(-5)} 的数` ? '' : reason;
      if (!detail.includes('超时')) metric = { ...metric, gap: ['这次读取超时', detail].filter(Boolean).join(' · ') };
    }
    const gap = (U.isStale?.(metric) || metric?.read_error || metric?.readFailed)
      && window.ProjectAdditions.readingGap(metric, metric.label || '服务状态');
    if (!gap) return [label ? brief(label, ready ? 'ok' : 'idle') : fallback(), ''];
    const previous = label ? esc(label) : metric.value ? fallback() : '';
    return [brief(gap), previous ? `上次${at ? ' ' + at : ''} · ${previous}` : ''];
  }

  function asr({ m, value, field, timed, detail, card, route, more }) {
    const file = value('file_service'), cloud = value('cloud_review'), dictation = value('dictation_status');
    const status = { auto: '开着', paused: '已暂停', expired: '已到期', error: '已暂停' }[cloud?.state] || pending();
    const freeUntil = date(cloud?.free_until, true);
    const freeExpired = freeUntil && Date.parse(cloud.free_until) <= Date.now();
    const freeLabel = !freeUntil ? '' : freeExpired
      ? `${cloud.state === 'auto' ? '最早一路的' : ''}免费期 ${freeUntil} 已到` : `免费用到 ${freeUntil}`;
    const latest = date(cloud?.last_run_at);
    const lastResult = cloud?.last_result === 'success' ? '成功' : cloud?.last_result === 'failed' ? '未成功' : '';
    const fileLabel = file?.persistence_ready === false ? '转写任务存储未就绪'
      : { on_demand: '用到时会启动', ok: '文件转写服务正常', error: '文件转写服务异常' }[file?.status];
    const [fileLine, lastFile] = serviceLine(m.file_service, fileLabel, file?.status === 'ok' && file.persistence_ready !== false, () => field('file_service'));
    const fileError = file?.status === 'error' && U.fieldText(m.file_service.text);
    const fileCounts = !file || file.status === 'on_demand' ? '' : [
      fileError && !fileError.startsWith('服务状态：') && fileError !== fileLabel && fileError,
      Number.isFinite(file.queue_length) && `排队 ${number(file.queue_length)}`,
      typeof file.busy === 'boolean' && `正在处理 ${file.busy ? '是' : '否'}`,
      (file.status === 'ok' || (!file.status && (file.queue_length != null || file.busy != null)) || Number.isFinite(file.gpu_conflict_count)) && `显卡冲突 ${number(file.gpu_conflict_count)}`,
    ].filter(Boolean).join(' · ');
    const dictationRun = { running: '听写程序在运行', ready: '听写程序待启动', disabled: '听写已停用' }[dictation?.task_state] || pending();
    const dictationGap = window.ProjectAdditions.readingGap(m.dictation_status, '听写状态');
    const noDictation = dictationGap || { disabled: '听写已停用，无本次识别记录', running: '本次启动后暂无听写记录', ready: '听写尚未启动' }[dictation?.task_state];
    const started = date(dictation?.started_at), ready = date(dictation?.model_ready_at);
    const sinceStart = at => !started || Date.parse(at) >= Date.parse(dictation.started_at) ? date(at) : '';
    const lastText = sinceStart(dictation?.last_text_at), lastModel = sinceStart(dictation?.last_recognition_at);
    const speed = dictation?.cpu_checked && Number.isFinite(dictation.sample_count) && Number.isFinite(dictation.median_seconds)
      ? ` · 此前 ${number(dictation.sample_count)} 次，中位 ${number(dictation.median_seconds)} 秒` : '';
    const speedScope = speed ? '这批历史用时只计模型识别，按识别前后各 1 秒配对 CPU 采样，采样未到 100%。'
      : Number.isFinite(dictation?.sample_count) && dictation.sample_count > 0 ? '留存的用时待和当时的 CPU 采样核对。' : '';
    const dictationResult = dictationGap || dictation?.task_state === 'disabled' ? noDictation
      : lastText ? `最近一次听写出字 ${lastText}${speed}` : lastModel ? `最近一次听写识别 ${lastModel}${speed}`
      : noDictation || '听写日志未返回识别时间';
    card('ready', '现在能用吗', every(m, 'dictation_status', 'file_service'), [
      subsection('录音文件', `<p>${[fileLine, lastFile, esc(fileCounts)].filter(Boolean).join(' · ')}</p>${row('最近一次本地转写', timed('local_latest'), cut(m.local_latest))}`),
      subsection('自动交云端转', `<p>${brief(status, cloud?.state === 'auto' ? 'ok' : 'idle')}${freeLabel ? ` · ${freeLabel}` : ''}</p>${row('最近一次自动云转', latest ? esc([latest, lastResult].filter(Boolean).join(' · ')) : cloud?.last_result === 'none' ? '还没有自动转写记录' : pending())}`),
      subsection(link(route('/live/task/?id=task-15271e7647f872143321e8ee'), 'Win+H 听写'), `<p>${brief([dictationRun, started && `${started} 启动`, ready && `${ready} 模型就绪`].filter(Boolean).join(' · '), dictation?.task_state === 'running' ? 'ok' : 'idle')}</p><p>${brief(dictationResult)}</p>`),
    ].join(''), m.file_service, [speedScope, intro('project-05', 'Win+H 听写怎么用')]);

    const total = value('complete_audio'), local = value('local_complete'), cloudCount = value('cloud_complete'), overlap = value('overlap');
    const reconciles = [total, local, cloudCount, overlap].every(Number.isFinite) && total === local + cloudCount - overlap;
    card('inventory', '转好了多少', nightly, `<div class="eq-big">${number(total)} <small>段</small></div>`
      + (reconciles ? `<div>${bar([['本地', local - overlap, number(local)], ['', overlap], ['云端', cloudCount - overlap, number(cloudCount)]], { overlap: `两边都转过 ${number(overlap)}` })}
        <p class="pj-note">${number(local)} + ${number(cloudCount)} − ${number(overlap)} = ${number(total)}，同一段录音只算一次</p></div>` : '')
      + row('云稿覆盖', Number.isFinite(value('cloud_hours')) ? `${number(Math.round(value('cloud_hours') * 100) / 100)} 小时` : pending()), m.complete_audio);

    card('models', '为它装了什么', nightly, `<div class="eq-model-top"><div class="eq-big">${modelCapacity(value('models_bytes'), 1)}</div>
      <span>语音模型组件 <b>${field('model_components')}</b> ${detail('model_components')}</span></div>`
      + asrModels(value('model_card')) + `<div class="eq-links">${store(route)}</div>`, m.models_bytes);

    const receipt = value('receipt_states');
    const labels = [['执行', 'execution', 'completed', '顺利完成'], ['覆盖', 'coverage', 'complete', '全段完整'], ['质量自评', 'quality', 'sufficient', '机器认为够用']];
    const groups = labels.every(([, group, result]) => Number.isFinite(receipt?.[group]?.[result]));
    card('receipts', groups ? '每份稿转完整了吗' : '留了多少份回执', nightly,
      `<div class="eq-big">${number(receipt?.denominator ?? value('local_receipts'))} <small>份回执</small></div>`
      + (groups ? stats(labels.map(([label, group, result, words]) => [label, number(receipt[group][result]), `<small>${words}</small>`])) : '')
      + `<div class="eq-stat-copy"><p>按执行完、覆盖完整、质量自评三组统计</p>
        <p>不是准确率，三组不能相加</p>${detail('receipt_states', '明细')}</div>`, m.receipt_states,
      ['三组统计各自以留存回执为分母。', intro('project-03', '稿子哪几处要回听')]);
    more(['local_audio', 'local_complete_receipts', 'cloud_results', 'cloud_undated', 'cloud_unnamed', 'local_missing_duration', 'local_missing_duration_audio', 'file_job_success', 'api_retained_jobs']);
  }

  function ocr({ m, value, field, timed, detail, card, route, more }) {
    card('interface', '界面', '', '', null);
    const service = value('service_readiness');
    const readiness = { ready: '识字服务就绪', on_demand: '用到时会启动', loading: '正在准备', busy: '正在处理',
      job_state_persistence_failed: '任务状态保存失败' }[service?.readiness];
    const [serviceNow, lastService] = serviceLine(m.service_readiness, readiness, service?.readiness === 'ready', () => field('service_readiness'));
    let status;
    if (service?.readiness === 'on_demand') {
      status = m.service_readiness.q === 'ok' ? esc(m.service_readiness.note) : '';
    } else {
      const gpu = { ready: '显卡就绪', not_probed: '显卡尚未探测' }[service?.gpu_status] || window.ProjectAdditions.missing('显卡待补读数');
      const jobs = Number.isFinite(service?.active_jobs_count) ? `${number(service.active_jobs_count)} 个` : pending();
      status = `${gpu} · 正在处理 ${jobs}`;
    }
    const problem = service?.readiness === 'job_state_persistence_failed' && U.fieldText(m.service_readiness.text);
    status = [lastService, problem && !problem.startsWith('服务正常：') && problem !== readiness && esc(problem), status].filter(Boolean).join(' · ');
    card('ready', '现在能交给它吗', every(m, 'service_readiness'),
      `<div class="eq-ocr-ready">${serviceNow}</div>`
      + (status ? `<p class="eq-ocr-detail">${status}</p>` : '')
      + (!lastService && m.latest_completed?.at !== m.service_readiness?.at ? `<p class="pj-note eq-ocr-live-date">${cut(m.service_readiness)}</p>` : '')
      + row('最近一次识别', timed('latest_completed'))
      + row('近 7 天', field('recent_7'), '份') + row('近 30 天', field('recent_30'), '份'),
    m.latest_completed || m.service_readiness);

    const models = value('escalated'), denominator = value('available_materials');
    const percent = part => Number.isFinite(models?.total) && models.total > 0 ? `${(100 * part / models.total).toFixed(1)}%` : models?.total === 0 ? '—' : pending();
    const sufficient = value('sufficient'), unsure = value('low_confidence'), unknown = value('unknown');
    const matches = [sufficient, unsure, unknown, denominator].every(Number.isFinite) && sufficient + unsure + unknown === denominator;
    card('hard', '难认的有多少', nightly,
      subsection('自动挑模型：多少要换强模型', bar([['普通模型就够', models?.total - models?.strong, percent(models?.total - models?.strong)], ['换强模型', models?.strong, percent(models?.strong)]])
        + `<p class="pj-note">换强模型 ${number(models?.strong)} / ${number(models?.total)} 次</p>`)
      + subsection(`识别稿还完整的 ${number(denominator)} 份`,
        (matches ? bar([['自评够用', sufficient], ['没把握', unsure], ['没给结论', unknown]], { labelsBelow: true })
          : stats([['自评够用', number(sufficient)], ['没把握', number(unsure)], ['没给结论', number(unknown)]])))
      + `<div class="eq-stat-copy"><p>都是机器自评，不是人工核过的准确率</p>${detail('flags', '没给结论的原因')}</div>`,
      m.escalated, [intro('project-04', '难读的页怎么换模型')]);

    const count = value('quality_cases'), passed = value('quality_passed');
    const allPassed = Number.isFinite(count) && count > 0 && passed === count;
    card('models', '为它装了什么', nightly,
      `<div class="eq-model-top"><div class="eq-big">${modelCapacity(value('models')?.bytes)}</div>
      <span>模型组件 <b>${number(value('models')?.components)}</b> ${detail('models')}</span></div>`
      + row('正式运行版本', field('runtime'))
      + `<div class="eq-release" id="release"><div class="eq-card-title"><h3>${date(m.tests?.at, true)} 正式版验收</h3><span class="eq-tag">换版本时记下</span></div>`
      + stats([['既有测试', field('tests')], ['按条件跳过', field('skipped')], ['质量案例',
        `<span>${allPassed ? '<i class="eq-tick" aria-hidden="true">✓</i> ' : ''}${number(passed)} / ${number(count)}${allPassed ? ' 全过' : ''}</span>${detail('quality_cases')}`]], 'eq-release-stats')
      + `</div><div class="eq-links">${store(route)}</div>`, m.models, [intro('project-06', '换模型前怎么验收')]);
    more(['completed_records', 'processed_pages', 'available_results', 'available_pages', 'available_materials', 'cpu_results', 'types', 'recent_records_7', 'recent_records_30', 'job_states']);
  }

  let actionPage = 0;
  const actionPageSize = 5;

  function proxy({ m, value, field, detail, card, route, viewer }) {
    const running = value('running')?.count, takeover = value('takeover'), system = value('system_proxy');
    const none = takeover === '未发现活动 TUN';
    const off = none && running === 0 && system === '关';
    const tun = typeof takeover === 'string' && takeover.includes('TUN 开着');
    const systemOnly = none && system === '开';
    const clash = html => html.replace(/Clash(?! Verge)/g, 'Clash Verge');
    const reported = off ? '代理现在关着' : tun ? clash(takeover.split('（')[0]) : systemOnly ? 'Windows 系统代理' : none ? '没有活动 TUN' : pending();
    const endpoint = (key, label) => `<span>${icon(icons[key])}${label}</span>`;
    const flow = `<div class="eq-flow"><div class="eq-track">
      ${endpoint('computer', '这台电脑')}<i aria-hidden="true">→</i>
      <b>${esc(off ? '直接连接' : reported)}${tun ? ' · TUN 开着' : ''}</b>
      <i aria-hidden="true">→</i>${endpoint('globe', '外网')}</div>
      <div class="eq-system-proxy">Windows 系统代理：${field('system_proxy')}</div></div>`;
    const saved = (label, tunKey, proxyKey) => {
      const t = value(tunKey), p = value(proxyKey);
      const state = ['开', '关'].includes(t) && ['开', '关'].includes(p) ? t === '开' && p === '关' ? '合' : '需核对' : pending();
      return `<tr><th scope="row">${label}</th><td>${field(tunKey)}</td><td>${field(proxyKey)}</td>
        <td${state === '合' ? ' class="eq-saved-ok"' : ''}>${state}</td></tr>`;
    };
    const backupName = /^备用(.+?)保存的 TUN 开关$/.exec(U.fieldText(m.bird_tun?.label, viewer))?.[1];
    const backup = backupName ? `${esc(backupName)}（备用）${U.visitorRewrittenTag('备用客户端名称', '', viewer)}` : '备用客户端';
    const now = card('now', '现在谁在管上网', '后台取数时核验', `<div class="eq-network">${flow}<div>`
      + stats([['实际接管', esc(reported)], ['同时运行', Number.isFinite(running) ? `${number(running)} 个` : pending()], ['开关不合习惯', Number.isFinite(value('deviations')) ? `${number(value('deviations'))} ${esc(m.deviations.unit || '项')}` : field('deviations'), detail('deviations')], ['保存的设置合习惯', field('saved')]], 'eq-proxy-stats')
      + `<h3>两家各自保存的开关</h3><table class="eq-proxy-table"><thead><tr><th>客户端</th><th>TUN</th><th>系统代理</th><th>合习惯</th></tr></thead><tbody>${saved('Clash Verge', 'clash_tun', 'clash_proxy')}${saved(backup, 'bird_tun', 'bird_proxy')}</tbody></table></div></div>`,
    takeover && m.takeover, [intro('project-04', '怎么认出接管的代理')]);
    now.footerLinks = link(route('/live/traffic/#program-card'), '谁在占流量 · 流量页')
      + link(route('/live/project/?id=pcconfig#pc-wiring'), 'AI 出口和守护 · 电脑大本营');

    const undo = value('undo'), close = value('close');
    const repairs = Array.isArray(value('repair_events')) ? value('repair_events') : [];
    const actions = [undo?.at && [undo.at, '改设置前留了一份撤销记录', ''], close?.at && [close.at, '用它关代理', esc(close.state_text || pending())],
      ...repairs.filter(item => item?.at).map(item => [item.at, U.fieldHtml(item.text || item.title, { kind: viewer }), esc(item.state_text || '')])].filter(Boolean);
    actions.sort((a, b) => Date.parse(b[0]) - Date.parse(a[0]));
    const timeline = actions.map(([at, label, result]) => `<li><time datetime="${esc(at)}">${esc(date(at))}</time><span>${label}${result ? ` · ${result}` : ''}</span></li>`);
    const repairSummary = repairs.length ? detail('repairs', '修复明细') : m.repairs?.text ? field('repairs') : '';
    const actionsCard = card('actions', '它办过的事', '有动作时记录',
      (timeline.length ? `<ol class="eq-action-list">${timeline.join('')}</ol>
      <nav class="eq-action-pages" aria-label="操作历史翻页"><button type="button" class="more">‹ 更早</button>
      <span>共 ${number(timeline.length)} 条 · 每页 ${actionPageSize} 条</span>
      <button type="button" class="more">较新 ›</button></nav>` : '')
      + (repairSummary ? `<p class="pj-note">${repairSummary}</p>` : ''),
    m.repairs, [intro('project-06', '改设置前怎么留撤销记录')]);
    if (timeline.length) {
      const rows = actionsCard.viz.querySelectorAll('.eq-action-list > li');
      const [older, newer] = actionsCard.viz.querySelectorAll('.eq-action-pages > button');
      const pageCount = Math.ceil(rows.length / actionPageSize);
      const show = () => {
        actionPage = Math.max(0, Math.min(actionPage, pageCount - 1));
        rows.forEach((li, i) => { li.hidden = Math.floor(i / actionPageSize) !== actionPage; });
        older.disabled = actionPage + 1 >= pageCount;
        older.title = older.disabled ? '已到最早的记录，不能再往前翻' : '';
        newer.disabled = actionPage === 0;
        newer.title = newer.disabled ? '已到最新的记录，不能再往后翻' : '';
      };
      older.onclick = () => { actionPage++; show(); };
      newer.onclick = () => { actionPage--; show(); };
      show();
    } else actionPage = 0;
    const scale = ['tracked_files', 'doc_files', 'code_files', 'doc_words'];
    const installedAt = Number.isFinite(value('installed')?.count) && date(m.installed.at);
    const scaleAt = scale.every(key => Number.isFinite(value(key)) && m[key].at === m.tracked_files?.at)
      && date(m.tracked_files.at);
    const rows = ['installed', ...scale].map(key => m[key]?.label
      ? row(esc(m[key].label), key === 'installed' ? clash(field(key)) : field(key), detail(key)) : '');
    const info = card('more-data', '更多数据', '规模有变化才更新时间', rows.join(''));
    info.cut.textContent = [installedAt && '客户端核验于 ' + installedAt, scaleAt && '规模截至 ' + scaleAt].filter(Boolean).join(' · ');
    info.cut.hidden = !info.cut.textContent;
  }

  let failoverPage = 0;
  function sunshine({ m, value, field, card, route, more }) {
    const session = value('session') || '', capture = value('capture') || '', picture = value('picture') || {};
    const active = session.startsWith('是'), idle = session.startsWith('否');
    const current = capture.includes('虚拟') ? 'virtual' : capture.includes('主屏') ? 'main' : '';
    const source = value('capture_basis');
    const method = {
      'capture-log': '按 Sunshine 的抓屏记录和 Windows 屏幕位置确认。',
      'display-topology': '抓屏记录分不清时，按 Windows 里的主屏状态判断。主屏在线按主屏，离线按备用虚拟屏。',
      configured: '主机当前配置在这块屏。',
    }[source];
    const mode = [picture.width && picture.height && `${picture.width}×${picture.height}`,
      picture.hz && `${picture.hz} Hz`, picture.scale && `缩放 ${picture.scale}%`,
      typeof picture.hdr === 'boolean' && `HDR ${picture.hdr ? '开' : '关'}`,
      picture.color_space, value('bits') && `每色道 ${value('bits')} 位`].filter(Boolean);
    const modeLine = mode.map((reading, i) =>
      `<span class="stream-unit">${esc(reading)}${i < mode.length - 1 ? ' ·' : ''}</span>`).join('<wbr> ');
    const screen = (which, name) => `<span class="stream-screen" data-current="${current === which}">
      ${active && current === which ? '<small>正在抓这块</small>' : ''}<i aria-hidden="true"></i>${name}</span>`;
    const status = active ? `正在往外送${capture ? ' · ' + capture.replace('（在线）', '') : ''}` : idle ? '现在没在送画面' : pending();
    card('now', '现在', every(m, 'session', 'capture'),
      '<p class="stream-subtitle">现在主机在送画面吗，抓的是哪块屏？</p>'
      + `<div class="stream-now"><div class="stream-diagram">
        ${screen('main', '主屏')}${screen('virtual', '备用虚拟屏')}
        <span class="stream-arrow">${active ? '往外送' : '串流'} <b aria-hidden="true">→</b></span>
        <span class="stream-client"><i aria-hidden="true"></i>笔记本、手机</span></div>
        <div class="stream-current"><div class="stream-status">${brief(status, active ? 'ok' : 'idle')}</div>
        ${row(active ? '抓屏状态' : idle ? '现用配置' : '串流抓的屏', capture ? esc(active ? '在线' : capture) : pending())}
        ${row('这块屏的画面', modeLine || pending())}
        <p class="pj-note">这里写的是主机屏幕的参数。接收画质取决于串流设置和<span class="stream-unit">连接情况</span>。</p></div></div>`,
      m.session, [method && esc(method), intro('project-07', '主屏和备用屏怎么切换')]);

    const verify = value('path_check') || {};
    const verdict = { pass: '通过', warn: '有提醒', block: '受阻' }[verify.status];
    const check = verdict ? brief(verdict + (verify.coverage === 'host-only' ? ' · 只验主机这边' : verify.coverage === 'host-and-selected-peer' ? ' · 主机和对端路径' : ''), verify.status === 'pass' ? 'ok' : 'idle') : pending();
    const connections = value('connections') || {};
    const since = date(connections.since);
    const counts = Number.isFinite(connections.count) && Number.isFinite(connections.disconnected)
      ? `接入 ${number(connections.count)} 条 · 断开 ${number(connections.disconnected)} 条` : pending();
    const withUnit = (key, unit) => Number.isFinite(value(key)) ? `${number(value(key))} ${unit}` : pending();
    const reach = card('reach', '从外面连得上吗', '计划任务 · 每天体检',
      row(link(route('/live/task/?id=task-17be67a8cf5ded2d9b2664df'), '远程串流体检'), check + (m.path_check?.at ? `<small>${esc(date(m.path_check.at))}</small>` : ''))
      + row('现存日志最近一次接入', date(value('last_connection')) ? timedDate(value('last_connection')) : field('last_connection'))
      + row('接入和断开记录', counts + (since ? `<small>日志从 ${esc(since)} 起</small>` : ''))
      + row('主机串流媒体端点', withUnit('media_endpoints', '个'))
      + row('主机串流连接表（RTSP）', withUnit('rtsp_connections', '条')),
    m.connections, ['体检范围以回执为准。手机的画面和操作要实连确认。', intro('project-10', '手机那头怎样验')]);
    reach.footerLinks = link(route('/live/computer/#moonlight-stream'), '对面设备和网络 · 电脑页');

    const saved = value('failover_events')?.items;
    const older = key => {
      const match = /^(\d{4}-\d\d-\d\d(?: \d\d:\d\d:\d\d)?)，(.+)$/.exec(value(key) || '');
      return match && { at: match[1], text: key === 'missing_screen' ? '找不到可抓的屏，' + match[2] : '自动' + match[2] };
    };
    const events = Array.isArray(saved) ? saved : [older('missing_screen'), older('last_switch')].filter(Boolean);
    const pageSize = 5, pages = Math.max(1, Math.ceil(events.length / pageSize));
    failoverPage = Math.min(failoverPage, pages - 1);
    const encoding = value('encoding') || {}, worker = value('worker_health') || {};
    const windowStart = date(encoding.since, true);
    const checkTime = date(worker.last_successful_cycle_at);
    const failedActions = Number.isFinite(worker.failed_window_actions) ? `窗口操作失败 ${number(worker.failed_window_actions)} 次` : '';
    const failover = card('failover', '主屏没了接住没有', every(m, 'failover_events', 'worker_health'),
      (events.length ? `<ol class="eq-action-list">${events.map(({ at, text }, index) => `<li${Math.floor(index / pageSize) !== failoverPage ? ' hidden' : ''}>
        <time datetime="${esc(at)}">${timedDate(at)}</time><span>${esc(text)}</span></li>`).join('')}</ol>`
        : `<p class="pj-note">${Array.isArray(saved) ? '现存日志没有换屏或恢复记录' : pending()}</p>`)
      + `<div class="stream-checks">${row('传画面卡住（编码超时）', Number.isFinite(encoding.count) ?
        `${windowStart ? esc(windowStart) + '起 ' : ''}${number(encoding.count)} 条${encoding.latest ? ' · 最近 ' + timedDate(encoding.latest) : ''}` : pending())}
        ${row('最近一次监测成功', [checkTime && esc(checkTime), failedActions].filter(Boolean).join(' · ') || pending())}</div>`
      + (events.length ? `<nav class="eq-action-pages" aria-label="换屏记录翻页">
        <button class="more" type="button">‹ 更早</button><span>共 ${number(events.length)} 条 · 每页 ${pageSize} 条</span>
        <button class="more" type="button">较新 ›</button></nav>` : ''),
    m.worker_health?.at ? m.worker_health : m.encoding, [intro('project-07', '主屏离线怎么接住')]);
    if (events.length) {
      const rows = failover.viz.querySelectorAll('.eq-action-list > li');
      const [earlier, later] = failover.viz.querySelectorAll('.eq-action-pages > button');
      const show = page => {
        failoverPage = Math.max(0, Math.min(page, pages - 1));
        rows.forEach((li, i) => { li.hidden = Math.floor(i / pageSize) !== failoverPage; });
        earlier.disabled = failoverPage + 1 >= pages;
        earlier.title = earlier.disabled ? '已到最早的记录，不能再往前翻' : '';
        later.disabled = failoverPage === 0;
        later.title = later.disabled ? '已到最新的记录，不能再往后翻' : '';
      };
      earlier.onclick = () => show(failoverPage + 1);
      later.onclick = () => show(failoverPage - 1);
      show(failoverPage);
    }
    const files = value('file_counts') || {};
    more(['version', 'config_backups', 'file_counts'], {
      config_backups: withUnit('config_backups', '个'),
      file_counts: Number.isFinite(files.tracked) ?
        `文档 ${number(files.docs)} · 代码 ${number(files.code)} · Git 跟踪 ${number(files.tracked)}${m.file_counts?.at ? `<small>规模截止 ${timedDate(m.file_counts.at)}</small>` : ''}` : field('file_counts'),
    }, every(m, 'version', 'config_backups'));
  }
  const timedDate = value => esc(date(value) || pending());

  const grids = {
    chineseasr: ['ready', 'artifacts', 'inventory', 'models', 'receipts', 'more-data', 'project-history', 'unpushed'],
    localocr: ['interface', 'ready', 'artifacts', 'hard', 'models', 'more-data', 'project-history', 'unpushed'],
    proxyclean: ['now', 'actions', 'more-data'],
    'sunshine-remote-streaming': ['now', 'reach', 'failover', 'more-data', 'project-history', 'unpushed'],
  };
  const config = { ownsSections: true, grid: grids[id], fixedGrid: true,
    headingIcon: key => cardIcons[key] ? icon(cardIcons[key]) : '' };
  if (id === 'chineseasr') Object.assign(config, {
    artifactTitles: true, historyInGrid: true, artifactPageSize: 5, artifactTitle: '成品 · 最近转好的稿',
    artifactNote: '文件名、日期、路线和时长公开，转出来的字只在可信设备上打开。个别文件名对外换了说法。',
    artifactExplain: intro('project-04', '长录音怎么交出去转完'),
  });
  if (id === 'localocr') Object.assign(config, {
    artifactTitles: true, historyInGrid: true, artifactPageSize: 5, artifactTitle: '成品 · 最近识好的',
    artifactNote: '文件名和日期公开，认出来的字只在可信设备上打开。个别文件名对外换了说法。',
  });
  if (id === 'localocr') config.interfaceCard = 'interface';
  if (id === 'proxyclean') config.interfaceNote = '三张图右下原有的“维护工具”入口 2026年11月27日已撤下，图上已去掉。';
  if (id === 'sunshine-remote-streaming') config.historyInGrid = true;
  config.board = (data, viewer, graph, host, { route, records }) => {
    host.dataset.equipment = id;
    const m = Object.fromEntries((data.sections || []).flatMap(section => (section.metrics || []).map(metric => [metric.id, metric])));
    const value = key => viewer === 'public' && (m[key]?.visibility === 'owner' || m[key]?.hidden) ? null : m[key]?.value;
    const field = key => {
      if (!m[key]) return pending();
      const v = value(key);
      return Number.isFinite(v) && !m[key].visibility && !m[key].visitor_labels ? number(v)
        : U.fieldHtml(m[key].value == null && m[key].count != null ? { ...m[key], value: m[key].count } : m[key], { name: m[key].label, kind: viewer }) || pending();
    };
    const detail = (key, label = '明细') => m[key]?.section ? link(records(m[key].section), label) : '';
    const timed = key => esc(date(value(key)) || pending());
    const cards = [];
    const card = (key, title, tag, html, metric, notes = []) => {
      const b = graph(key, title);
      b.head.classList.add('eq-heading');
      U.html(b.head, `<b>${icon(cardIcons[key] || icons.inventory)}${esc(title)}</b>${tag ? `<span class="eq-tag">${tag}</span>` : key === 'interface' ? galleryHint : ''}`, false);
      if (key !== 'interface') U.html(b.viz, html, false);
      const reference = notes.filter(Boolean).join('<br>');
      U.html(b.explain, reference, false);
      b.explain.hidden = !reference;
      U.html(b.cut, cut(metric), false);
      b.cut.hidden = !cut(metric);
      cards.push(b);
      return b;
    };
    const more = (keys, labels = {}, cadence = nightly) => {
      const rows = keys.map(key => {
        const title = m[key]?.label || '';
        return title ? row(esc(title), labels[key] || (m[key].section && !value(key) ? '' : field(key)), detail(key)) : '';
      }).filter(Boolean);
      card('more-data', '更多数据', cadence,
        rows.slice(0, 5).join('') + (rows.length > 5 ? `<details class="eq-more" data-fold-anchor><summary class="more"><span class="eq-more-open">展开（还有 ${rows.length - 5} 条）</span><span class="eq-more-close">收起</span></summary>${rows.slice(5).join('')}</details>` : ''), m[keys[0]]);
    };
    ({ chineseasr: asr, localocr: ocr, proxyclean: proxy, 'sunshine-remote-streaming': sunshine })[id]({ m, value, field, timed, detail, card, route, more, viewer });
    return cards;
  };
  (window.ProjectPages ||= {})[id] = config;
})();
