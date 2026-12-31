import { mountInterface } from '/live/project/interface.js';

const U = window.LiveUI;
const { esc } = U;
const frameOriginal = '/live/project/interfaces/pc-panel-hub/01.webp';
// 1 倍以上、2 倍以内的屏，组装出的档位缩得太狠或压得太软，小字发碎，改用这张 288×1152 定稿图；换 01.webp 时同步重出（decided/pc-panel-hub.md）。
const frameHiDpi = '/live/project/pc-panel-hub.webp';
const frameShot = fetch('/live/project/interface-data.json')
  .then(response => response.ok ? response.json() : null)
  .then(manifest => manifest?.['pc-panel-hub']?.[0])
  .catch(() => null);

const frameSizes = new ResizeObserver(async entries => {
  const [variants, original = frameOriginal] = await frameShot || [];
  const density = window.devicePixelRatio;
  for (const { target, contentRect: { width, height } } of entries) {
    if (!target.isConnected || !width || !height) continue;
    const scale = 2 * density;
    const picked = variants?.find(([w, h]) => w >= width * scale && h >= height * scale);
    const src = density > 1 && density <= 2 ? frameHiDpi : picked?.[2] || variants?.at(-1)?.[2] || original;
    if (target.dataset.frameSrc === src && target.hasAttribute('src')) continue;
    target.dataset.frameSrc = src;
    target.onerror = () => { target.onerror = null; target.src = src + '?retry=1'; };
    target.src = src;
  }
});
const visibleFrames = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) frameSizes.observe(target, { box: 'device-pixel-content-box' });
    else frameSizes.unobserve(target);
  }
});
const projectBoard = document.querySelector('#pj-board');
const artifactFrames = new Set();
new MutationObserver(records => {
  for (const image of artifactFrames) {
    if (image.isConnected) continue;
    visibleFrames.unobserve(image);
    frameSizes.unobserve(image);
    artifactFrames.delete(image);
  }
  for (const image of projectBoard.querySelectorAll('.ph-artifact-thumb')) {
    if (artifactFrames.has(image)) continue;
    artifactFrames.add(image);
    visibleFrames.observe(image);
  }
  // 列表就地更新行内容时会清掉模板外写入的 src。
  for (const { type, target } of records) {
    if (type !== 'attributes' || !artifactFrames.has(target) || target.hasAttribute('src')) continue;
    frameSizes.unobserve(target);
    visibleFrames.unobserve(target);
    visibleFrames.observe(target);
  }
}).observe(projectBoard, { childList: true, subtree: true, attributeFilter: ['src'] });

const heroPicture = document.querySelector('#pj-hero .card__pic');
if (heroPicture) {
  const screens = document.createElement('div');
  screens.className = 'ph-hero-screens';
  screens.innerHTML = `
    <figure class="ph-hero-vertical">
      <figcaption><time datetime="2026-12-01T05:36:35+08:00">2026年12月1日 05:36</time> 实拍</figcaption>
    </figure>
    <figure>
      <div class="ph-hero-curve-frame"></div>
      <figcaption><time datetime="2026-12-01T02:33+08:00">2026年12月1日 02:33</time> 实拍</figcaption>
    </figure>`;
  const vertical = heroPicture.querySelector('img');
  vertical.alt = '机箱竖屏';
  screens.querySelector('.ph-hero-vertical').prepend(vertical);
  screens.querySelector('.ph-hero-curve-frame').append(Object.assign(document.createElement('img'), {
    className: 'ph-hero-curve',
    src: '/live/project/interfaces/pc-panel-hub/hs2-hero.webp',
    alt: '联力水冷曲面屏',
    decoding: 'async',
  }));
  heroPicture.closest('#pj-hero').querySelector('.card__tint')?.remove();
  heroPicture.replaceWith(screens);
  visibleFrames.observe(vertical);
}
const svg = {
  turzx: '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  hs2: '<path d="M2 5q10 4 20 0v14q-10-4-20 0z"/>',
  more: '<path d="M4 20v-5m5 5v-9m5 9V6m5 14V3"/>',
};
const icon = key => `<svg class="ph-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg[key]}</svg>`;
// 卡头刷新标识照读数自己的 refresh_seconds 写（additions.js 同一套换算），没给周期就不写
const badgeOf = (metrics, ...ids) => {
  const text = window.ProjectAdditions.refreshText(ids.map(id => metrics.get(id)).find(m => Number(m?.refresh_seconds) > 0));
  return text ? `<small class="ph-badge">${text}</small>` : '';
};

function row(label, reading, link, linkLabel = '明细') {
  return `<div class="ph-row"><span>${esc(label)}</span><b>${reading}${link ? ` <a class="more" href="${esc(link)}">${linkLabel} <span class="more__chev">›</span></a>` : ''}</b></div>`;
}

function timing(metrics, reading) {
  const parts = [['fetch_ms', '取数'], ['render_ms', '绘制'], ['send_ms', '发送'], ['sleep_ms', '等下一秒']];
  const samples = parts.map(([id]) => metrics.get(id)?.value);
  const work = metrics.get('elapsed_ms')?.value;
  const valid = samples.every(n => Number.isFinite(n) && n >= 0) && Number.isFinite(work) && work >= 0;
  const total = valid ? work + samples[3] : null;
  const heading = total ? `最近一帧的 ${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(total / 1000)} 秒怎么花的` : '最近一帧怎么花的';
  if (!total) return `<section class="ph-timing"><h3>${heading}</h3><p class="pj-note">${total === 0 ? '这一帧用时 0 毫秒' : esc(window.ProjectAdditions.missing('这一帧缺少有效的分段耗时'))}</p></section>`;
  const segments = samples.map((n, i) => `<span class="ph-t${i}" style="flex-grow:${n}"></span>`).join('');
  const legend = parts.map(([id, label], i) => `<li><span class="ph-t${i}" aria-hidden="true"></span>${label} ${reading(id, { unit: '' })} 毫秒</li>`).join('');
  return `<section class="ph-timing"><h3>${heading}</h3><div class="ph-bar" aria-hidden="true">${segments}</div><ul>${legend}</ul><p class="pj-note">干活共 ${reading('elapsed_ms', { unit: '' })} 毫秒</p></section>`;
}

function screen(graph, key, title, about, badge = '') {
  const card = graph(key, title);
  U.html(card.head, `<b>${icon(key)}${title}</b><span>${about}</span>${badge}`);
  card.viz.classList.add('ph-screen', `ph-screen--${key}`);
  if (!card.picture) {
    card.picture = document.createElement('div');
    card.picture.className = 'ph-picture';
    card.readings = document.createElement('div');
    card.readings.className = 'ph-readings';
    card.viz.append(card.picture, card.readings);
  }
  return card;
}

function footer(ctx, path, label, explanation, at) {
  return `<div class="ph-footer"><details class="pj-notes"><summary class="live-disclosure">说明 <span class="disclosure-chev">›</span></summary><p class="pj-note">${explanation}</p></details><a class="more" href="${esc(ctx.route(path))}">${label}</a><span class="pj-cut">${at ? `截至 ${esc(ctx.stamp(at))}` : esc(window.ProjectAdditions.missing())}</span></div>`;
}

function render(proj, viewer, graph, board, ctx) {
  const metrics = new Map((proj.sections || []).flatMap(s => (s.metrics || []).map(m => [m.id, m])));
  const reading = (key, overrides = {}) => {
    const m = metrics.get(key);
    return m && m.q !== 'unknown' ? ctx.value({ ...m, ...overrides }).html : esc(window.ProjectAdditions.missing(U.fieldText(m?.unknown_text || m?.gap)));
  };
  const details = key => metrics.get(key) && ctx.metricHref(metrics.get(key));
  const at = key => metrics.get(key)?.at;
  const vertical = screen(graph, 'turzx', '机箱竖屏', '它还在送画面吗，读数有没有缺？', badgeOf(metrics, 'elapsed_ms', ...metrics.keys()));
  const curved = screen(graph, 'hs2', '曲面屏', '上面现在有什么，它帮我挪走了多少窗口？', badgeOf(metrics, 'elapsed_ms', ...metrics.keys()));
  const keepDates = html => html.replace(/（(?:\d{4}年)?\d{1,2}月\d{1,2}日[^（）]*）/g, '<span class="ph-date">$&</span>');
  if (!vertical.gallery) vertical.gallery = mountInterface(proj.id || 'pc-panel-hub', vertical.viz, keepDates,
    { embedded: true, figureHosts: [vertical.picture, curved.picture] });

  const started = metrics.get('stream_started');
  const music = metrics.get('hs2_music');
  const musicReading = music && (music.count === 0 || Array.isArray(music.value) && !music.value.length)
    ? '没有在放' : reading('hs2_music');
  const wallpaper = metrics.get('wallpaper');
  const restarts = metrics.get('wallpaper_restarts');
  const savedZero = restarts?.value === 0;
  const savedAttempts = Number.isFinite(restarts?.value) && restarts.value > 0;
  const wallpaperReading = wallpaper?.value ? reading('wallpaper') : savedZero ? '保留的记录里 0 次'
    : savedAttempts ? '留着的记录里没有一次显示成功' : esc(window.ProjectAdditions.missing());

  const screenReadings = metrics.get('readings')?.value;
  const readingSummary = Number.isFinite(screenReadings?.missing) && Number.isFinite(screenReadings?.stale)
    ? `${screenReadings.missing} 类读数没读到、${screenReadings.stale} 类是旧的` : '';
  U.html(vertical.readings, `${started?.value ? `<p class="pj-note ph-start">这一轮从 ${esc(ctx.stamp(started.value))} 起</p>` : ''}
    ${row('这一轮没重启、已连续送出', reading('sent'))}${row('这一轮送失败', reading('failed'))}
    ${row('屏上', readingSummary ? reading('readings', { text: readingSummary, value: { ...screenReadings, text: readingSummary } }) : reading('readings'), details('reading_gaps'))}${timing(metrics, reading)}`, false);
  U.html(curved.readings, `${row('最近一次刷新', reading('hs2_updated'))}
    ${row('此刻的卡片', reading('hs2_count'), details('hs2_cards'))}
    ${row('正在显示的音乐', musicReading, music?.count > 0 ? details('hs2_music') : '')}
    <div class="ph-subhead"><h3>${viewer === 'owner' ? '替你收拾的' : '替本人收拾的'}</h3><span class="pj-cut">${at('moves') ? `截至 ${esc(ctx.stamp(at('moves')))}` : ''}</span></div>
    ${row('这一轮把误跑到曲面屏的窗口挪走', reading('moves'), details('recent_moves'), '记录')}
    ${row('最近一次挪窗', metrics.get('moves')?.value === 0 && !metrics.get('last_move')?.value
      ? esc(window.ProjectAdditions.readingGap(metrics.get('moves'), '挪窗次数') || '本轮未触发挪窗') : reading('last_move'))}${row('救回动态壁纸', wallpaperReading)}`, false);
  for (const [card, path, label, explanation, until] of [
    [vertical, '/live/computer/', '实时 CPU、显卡、硬盘 › 电脑页', '画面时间来自电脑的写屏记录。取数可与绘制、发送重叠，干活耗时以整帧计时为准。', at('sent')],
    [curved, '/live/phone/', '手机电量 › 手机页', '挪窗只数曲面屏这一轮的保护动作，壁纸恢复以成功回执为准。', at('hs2_updated')],
  ]) {
    if (card.screenFooter) continue;
    card.screenFooter = document.createElement('div');
    card.viz.after(card.screenFooter);
    card.screenFooter.innerHTML = footer(ctx, path, label, explanation, until);
  }
  for (const [card, until] of [[vertical, at('sent')], [curved, at('hs2_updated')]]) {
    U.html(card.screenFooter.querySelector('.pj-cut'), until ? `截至 ${esc(ctx.stamp(until))}` : esc(window.ProjectAdditions.missing()), false);
  }

  const more = ctx.block('more-data', 'kv');
  const order = ['self_score', 'fallback', 'missing_fields', 'fps_status', 'weather_status', 'period_ms', 'preview', 'wallpaper_restarts', 'docs_files', 'code_files', 'code_words'];
  const rows = order.flatMap(key => {
    const m = metrics.get(key);
    if (!m) return [];
    const refresh = !m.cadence && m.refresh_seconds === 600 ? null : m.refresh_seconds;
    return [ctx.kvRow({ ...m, refresh_seconds: refresh, note: key === 'self_score' ? '程序自己加权打的分' : undefined })];
  });
  ctx.fill(more, { label: '更多数据', rows, empty: window.ProjectAdditions.missing(), explain: ['规模读数按夜间检查更新。'] }, ctx.animate);
  const cut = [at('self_score') && `读数截至 ${ctx.stamp(at('self_score'))}`, at('code_files') && `规模截至 ${ctx.stamp(at('code_files'))}`].filter(Boolean).join(' · ');
  more.cut.hidden = !cut;
  more.cut.textContent = cut;
  more.head.querySelector('b')?.insertAdjacentHTML('afterbegin', icon('more'));
  more.head.insertAdjacentHTML('beforeend', badgeOf(metrics, 'self_score', 'code_files'));
  board.classList.add('ph-board');
  return [vertical, curved, more];
}

const currentFrame = item => item.kind === 'image' && /机箱(?:竖)?屏此刻的画面/.test(item.title || '');
(window.ProjectPages ||= {})['pc-panel-hub'] = {
  ownsSections: true,
  ownsInterface: true,
  separateHistory: true,
  grid: ['turzx', 'hs2', 'more-data', 'artifacts', 'changes', 'unpushed'],
  adapt: project => ({
    ...project,
    sections: project.sections?.map(section => ({
      ...section,
      metrics: section.metrics?.map(metric => metric.id === 'updated' && typeof metric.note === 'string'
        ? { ...metric, note: metric.note.replace(/\s*回答[：:].*$/, '') }
        : metric),
    })),
  }),
  board: render,
  artifactTitle: item => currentFrame(item)
    ? '机箱竖屏此刻的画面' + (item.recent_detail ? '' : '<small class="ph-artifact-summary">诊断用的最新一帧</small>') : '',
  artifactThumb: item => currentFrame(item)
    ? `<img class="ph-artifact-thumb" alt="机箱竖屏的画面样例" decoding="async">` : '',
};
