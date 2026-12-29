const pageSlug = document.body.dataset.page;
const data = window.PAGE_DATA[pageSlug];
const config = window.PROJECT_CONFIG;
const pageConfig = config.pages[pageSlug] || {};
const coverTitle = pageConfig.title || config.title;
const theme = { ...config.theme, ...pageConfig.theme };
const background = new URL(pageConfig.background || config.background, document.baseURI).href;
const detailArt = pageConfig.detailArt === undefined ? config.detailArt : pageConfig.detailArt;
const buttonArt = { ...config.buttonArt, ...pageConfig.buttonArt };
const glow = pageConfig.glow || config.glow;
const pageRoot = document.documentElement;
window.PAGE_APPEARANCE = { bgId: pageRoot.dataset.bgId, background, theme, detailArt, buttonArt, glow };
const buttonAsset = file => file.includes('/') ? file : 'assets/buttons/' + file;
const pictures = document.querySelector('#pictures'), dialog = document.querySelector('#details');
const drawer = document.querySelector('.drawer'), detailBody = document.querySelector('.detail-body');
const shot = document.querySelector('.detail-shot'), closeButton = document.querySelector('#close');
for (const [key,value] of Object.entries(theme)) pageRoot.style.setProperty(`--${key}`,value);
pageRoot.style.setProperty('--project-background',`url("${background}")`);
window.dispatchEvent(new Event('motion:appearance'));
const escapeHtml = s => s.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function reference(name) {
  const target = data.find(item => item.title === name);
  // 图题与子页同名时，当前图的细节应打开子页，别再打开自己。
  const page = config.references[name];
  const href = target && (target !== active || !page) ? `#${target.id}` : page;
  return href ? `<a class="reference" href="${href}">〔${escapeHtml(name)}〕 →</a>` : `<span class="reference unavailable">〔${escapeHtml(name)}〕</span>`;
}
function dress(text, quotes = false) {
  const token = /`[^`]+`|\*\*[^*]+\*\*|“[^”\n]{1,12}”|〔[^〕]+〕|\d+(?:\.\d+)?\s*(?:秒|分钟|小时|天|个|次|项|处|条|张|份|家|%)/g;
  let result = '', end = 0;
  for (const match of text.matchAll(token)) {
    result += escapeHtml(text.slice(end,match.index)); const value = match[0];
    if (value[0] === '`') result += `<code>${escapeHtml(value.slice(1,-1)).replace(/([/\\.])/g,'$1<wbr>')}</code>`;
    else if (value.startsWith('**')) result += `<strong>${escapeHtml(value.slice(2,-2))}</strong>`;
    else if (value[0] === '“') result += quotes ? `<span class="quote">${escapeHtml(value)}</span>` : escapeHtml(value);
    else if (value[0] === '〔') result += reference(value.slice(1,-1));
    else result += `<span class="number">${escapeHtml(value)}</span>`;
    end = match.index + value.length;
  }
  return result + escapeHtml(text.slice(end));
}
const sentences = text => (text.match(/[^。]+。?|。/g) || []).map(s=>`<p>${dress(s,true)}</p>`).join('');
function parseItem(text) {
  const lines = text.split('\n'), children = lines.slice(1).filter(s=>s.trim()).map(s=>s.trim().replace(/^[-*]\s/,''));
  let main = lines[0], type = 'point', step = '';
  if (/^>\s?/.test(main)) {type = 'notice';main = main.replace(/^>\s?/,'');}
  else if (/^\d+\.\s/.test(main)) {type = 'step';step = main.match(/^\d+/)[0];main = main.replace(/^\d+\.\s/,'');}
  else if (/^\*\*[^*]+\*\*$/.test(main)) return {type:'heading',main:main.slice(2,-2),children};
  const named = main.match(/^([^：，。；,;]{1,14})：([\s\S]*)$/);
  return {type,step,children,name:named?.[1],main:named ? named[2] : main};
}
const panes = new Map(), shots = new Map(), paginations = new Map();
// 细节条数＝右栏编了号的那几条：小标题不算，“出处”“源码”放在栏底另列、也不算（和右栏的 01、02… 对得上）
const detailCount = item => item.detail.map(parseItem).filter(entry=>entry.type !== 'heading' && !['出处','源码'].includes(entry.name)).length;
function fitPictures() {
  // 正文的可用宽度已经扣掉滚动条预留区。
  const width = document.body.clientWidth;
  pictures.style.setProperty('--picture-scale',Math.min(1,width / pictures.offsetWidth));
  pictures.style.setProperty('--picture-area-width',`${width}px`);
}
// 图上会变的数（性能实测快照这类）由代码叠在图上，换数不用重出图。项目配置 overlays 按图节编号写：
// items 里每条一个数，x、y 是这个数中心在画幅里的百分比位置，size 是字高占画幅宽的百分比；
// values 是快照数据，组装时从 data 指的文件重新读进来。没有 overlays 的图节不受影响。
const overlayFormats = {
  seconds: v => (v < 10 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v))),
  thousands: v => Math.round(v).toLocaleString('en-US'),
  month: v => String(Number(String(v).slice(5, 7))),
  day: v => String(Number(String(v).slice(8, 10))),
};
function overlayText(template, values) {
  return template.replace(/\{([\w.]+)(?:\|(\w+))?\}/g, (_, path, format) => {
    const value = path.split('.').reduce((node, key) => node?.[key], values);
    return value == null || value === '' ? '—' : format ? overlayFormats[format](value) : String(value);
  });
}
function overlay(item) {
  const spec = config.overlays?.[item.id];
  if (!spec && !item.draft) return null;
  const layer = document.createElement('div');
  layer.className = 'picture-overlay';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.aspectRatio = `${item.width}/${item.height}`;
  if (item.draft) {
    const [title, ...lines] = item.imageText.split('\n').filter(Boolean);
    const text = document.createElement('div');
    text.className = 'picture-copy';
    text.innerHTML = `<h2>${escapeHtml(title)}</h2>${lines.map(line => `<p>${escapeHtml(line)}</p>`).join('')}`;
    layer.removeAttribute('aria-hidden');
    layer.append(text);
    return layer;
  }
  for (const mark of spec.items) {
    const span = document.createElement('span');
    span.textContent = overlayText(mark.text, spec.values || {});
    Object.assign(span.style, {left: `${mark.x}%`, top: `${mark.y}%`, fontSize: `${mark.size}cqw`, color: mark.color || '', fontWeight: mark.weight || ''});
    if (mark.rotate) span.style.setProperty('--overlay-rotate', `${mark.rotate}deg`);
    layer.append(span);
  }
  return layer;
}
const notes = pictures.querySelector(':scope > .owner-note, :scope > .owner-notes');
const firstPicture = pictures.querySelector('[data-initial-cover]');
let active, opener, originalRect, openedId;
data.forEach((item,index) => {
  const figure = (!index && firstPicture) || document.createElement('section'); figure.className = 'picture';figure.id = item.id;
  figure.classList.toggle('buttons-below',!!item.buttonsBelow);
  const count = detailCount(item);
  const title = escapeHtml(item.title);
  const fallbackTitle = index === 0 && item.title === '封面' ? escapeHtml(coverTitle) : title;
  if (figure !== firstPicture) {
    figure.innerHTML = `<img ${index ? 'data-picture-src' : 'src'}="${item.image}" data-cover-pending width="${item.width}" height="${item.height}" alt="${title}" ${index ? '' : 'fetchpriority="high"'}><h2 class="picture-title-fallback">${fallbackTitle}</h2>`;
    const image = figure.firstElementChild;
    if (image.naturalWidth) image.removeAttribute('data-cover-pending');
    else image.addEventListener('load', () => image.removeAttribute('data-cover-pending'), { once: true });
  }
  const marks = overlay(item);
  if (marks) figure.querySelector(':scope > img').after(marks);
  const face = pageConfig.detailFace;
  const detailLabel = face ? `<span class="more-label more-label--face" style="--detail-face:${face}">细节</span>` : '<span class="more-label">展开细节</span>';
  figure.insertAdjacentHTML('beforeend', `<div class="picture-actions"></div><button class="more${detailArt ? ' art' : ''}" type="button" title="细节 ${count} 条" aria-label="展开细节：${title}" aria-expanded="false" aria-controls="details">${detailLabel}<b>${count}</b>${detailArt ? '' : '<i aria-hidden="true">→</i>'}</button>`);
  const actions = figure.querySelector('.picture-actions');
  const place = (group, [left, bottom, width]) => {
    group.classList.add('picture-actions--placed');
    Object.assign(group.style, {left: `${left}%`, bottom: `${bottom}%`, maxWidth: `${width}%`});
  };
  if (item.buttonArea) place(actions, item.buttonArea);
  // 个别按钮要放到画里另一块空处时，图节可按按钮的字记 buttonAreas: {"看本项目实况": [左距, 底距, 可用宽度]}。
  const groupFor = label => {
    if (!item.buttonAreas?.[label]) return actions;
    const group = document.createElement('div');
    group.className = 'picture-actions';
    place(group, item.buttonAreas[label]);
    actions.after(group);
    return group;
  };
  item.buttons.forEach(button => {
    const el = document.createElement(button.href ? 'a' : 'button');
    const art = buttonArt[button.label];
    el.className = `pill ${art ? 'pill--art' : 'pill--text'}`;
    if (art) {
      const [, width, w, h] = art;
      el.style.setProperty('--button-width', width);
      if (w && h) el.style.aspectRatio = `${w}/${h}`;
    }
    const label = document.createElement('span');
    label.className = 'button-label';
    label.textContent = button.label;
    el.append(label);
    if (button.href) el.href = button.href;else {el.type = 'button';el.disabled = true;el.title = '页面尚未建立';}
    groupFor(button.label).append(el);
  });
  const more = figure.querySelector('.more');
  // 窄窗时按图内空白区定位，左距和顶距均为画幅百分比。
  if (item.detailPos && !item.buttonsBelow) {
    more.style.setProperty('--detail-left', item.detailPos[0] + '%');
    more.style.setProperty('--detail-top', item.detailPos[1] + '%');
  }
  more.addEventListener('click',event => openDetails(item,event.currentTarget));
  if (figure !== firstPicture) pictures.insertBefore(figure, notes);
});
fitPictures();
// 首次定位时，浏览器可能还没等到由脚本插入的图节。
if (location.hash) {
  let id;
  try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  const target = id && document.getElementById(id);
  if (target?.parentElement === pictures && target.matches('.picture')) {
    target.scrollIntoView({block:'start',behavior:'instant'});
  }
}
const pictureImages = [...pictures.querySelectorAll(':scope > .picture > img')];
function loadPictureAsset(img, key, priority) {
  if (!img.dataset[key]) {
    if (!img.complete && img.fetchPriority === 'low' && priority === 'auto') img.fetchPriority = priority;
    return;
  }
  img.fetchPriority = priority;
  img.src = img.dataset[key];
  delete img.dataset[key];
}
const initialTop = scrollY;
let pictureFrame, moved = false;
function queuePictureLoads() {
  if (pictureFrame) return;
  pictureFrame = requestAnimationFrame(() => {
    pictureFrame = 0;
    const rows = pictureImages.map(img => [img, img.getBoundingClientRect()]);
    const visible = ({top, bottom}) => bottom > 0 && top < innerHeight;
    const visiblePictures = rows.filter(([, rect]) => visible(rect)).map(([img]) => img);
    const buttons = [...pictures.querySelectorAll('.pill--art, .more.art')]
      .map(control => [control, control.querySelector(':scope > img')]);
    const visibleButtons = buttons.filter(([control]) => visible(control.getBoundingClientRect()));
    for (const img of visiblePictures) loadPictureAsset(img, 'pictureSrc', 'auto');
    for (const [, img] of visibleButtons) if (img) loadPictureAsset(img, 'buttonSrc', 'auto');
    // 静止时先供首屏。开始翻阅后，慢图不再挡住附近图片的请求。
    if (!moved && (visiblePictures.some(img => img.dataset.imageState !== 'failed' &&
      (!img.naturalWidth || !img.complete || img.hasAttribute('data-cover-pending'))) ||
      visibleButtons.some(([control, img]) => img?.dataset.imageState !== 'failed' &&
        !control.classList.contains('has-button-art')))) return;
    const next = rows.find(([, rect]) => rect.top >= innerHeight)?.[0];
    if (next) loadPictureAsset(next, 'pictureSrc', 'low');
    if (moved) for (const [img, {top, bottom}] of rows)
      if (bottom > -1400 && top < innerHeight + 1400) loadPictureAsset(img, 'pictureSrc', 'low');
    // 小按钮随后整页低优先级取；正文图仍只取下一张和附近的图。
    for (const [, img] of buttons) if (img) loadPictureAsset(img, 'buttonSrc', 'low');
  });
}
addEventListener('scroll', () => { moved ||= scrollY !== initialTop; queuePictureLoads(); }, {passive:true});
addEventListener('resize', queuePictureLoads);
pictures.addEventListener('load', queuePictureLoads, true);
new MutationObserver(queuePictureLoads).observe(pictures, {
  subtree:true, childList:true, attributes:true, attributeFilter:['data-cover-pending','data-image-state']
});
queuePictureLoads();
function buildPane(item) {
  const pane = document.createElement('div');pane.className = 'detail-pane';pane.dataset.picture = item.id;
  const entries = item.detail.map(parseItem), named = entries.map((entry,i)=>({...entry,i})).filter(e=>e.name && !['出处','源码'].includes(e.name));
  let order = 1, number = 0;
  if (named.length >= 4) pane.innerHTML = `<nav class="quick-index" aria-label="本栏速查" style="--order:${order++}">${named.map(e=>`<a href="#${item.id}-detail-${e.i}">${escapeHtml(e.name)}</a>`).join('')}</nav>`;
  const article = document.createElement('div');article.className = 'detail-entries';
  entries.forEach((entry,i) => {
    if (['出处','源码'].includes(entry.name)) return;
    const el = document.createElement(entry.type === 'heading' ? 'h3' : 'section');el.id = `${item.id}-detail-${i}`;
    el.className = `detail-item ${entry.type}`;el.style.setProperty('--order',order++);
    if (entry.type === 'heading') el.textContent = entry.main;
    else {
      number++;el.dataset.number = entry.step || String(number).padStart(2,'0');
      el.innerHTML = `<div class="item-copy">${entry.name ? `<h3>${dress(entry.name)}</h3>` : ''}${sentences(entry.main)}</div>`;
      if (entry.children.length) {
        const lines = entry.children.some(s=>/^(?:>\s?|\d+\.\s)/.test(s));
        const pairs = !lines && entry.children.every(s=>/^([^：，。；]{1,14})：/.test(s));
        el.querySelector('.item-copy').insertAdjacentHTML('beforeend',`<div class="subitems ${pairs ? 'pairs' : lines ? 'lines' : 'tags'}">${entry.children.map(s=>{const child=parseItem(s);return `<div>${pairs ? `<h4>${dress(child.name)}</h4>${sentences(child.main)}` : dress(s.replace(/^>\s?/,''))}</div>`;}).join('')}</div>`);
      }
    }
    article.append(el);
  });pane.append(article);
  const sources = document.createElement('footer');sources.className = 'sources';sources.style.setProperty('--order',order++);
  entries.filter(e=>['出处','源码'].includes(e.name)).forEach(entry=>{
    const row = document.createElement('div');row.className = 'source-row';
    const repo = entry.main.match(/`([^`]+\/[^`]+)`/);
    row.innerHTML = `<b>${entry.name}</b><div>${entry.name === '源码' && repo ? `<a class="source-link" href="https://github.com/${escapeHtml(repo[1])}" target="_blank" rel="noopener">${dress(entry.main)} ↗</a>` : dress(entry.main)}</div>`;sources.append(row);
  });pane.append(sources);
  const index = data.indexOf(item), pagination = document.createElement('nav');pagination.className = 'pagination';pagination.ariaLabel = '翻张';pagination.dataset.picture = item.id;pagination.style.setProperty('--order',order++);
  for (const delta of [-1,1]) {
    const next = data[index+delta];if (!next) {pagination.append(document.createElement('span'));continue;}
    const button = document.createElement('button');button.type = 'button';
    // 下一张：标题最后两个字和“›”连在一起折行，不让“›”带一个字单独掉到下一行
    if (delta < 0) button.textContent = `‹ 上一张 ${next.title}`;
    else { const chars = [...next.title], tail = document.createElement('span');tail.style.whiteSpace = 'nowrap';tail.textContent = `${chars.slice(-2).join('')} ›`;button.append(`下一张 ${chars.slice(0,-2).join('')}`,tail); }
    button.addEventListener('click',()=>openDetails(next));pagination.append(button);
  }paginations.set(item.id,pagination);return pane;
}
const wideLandscape = matchMedia('(min-width: 160rem) and (orientation: landscape)');
const widestPicture = Math.max(...data.map(item => item.width));
function placeShot() {
  const pad = 20, stageWidth = dialog.clientWidth, drawerWidth = drawer.offsetWidth;
  const width = stageWidth - drawerWidth - 3*pad;
  const scale = Math.min(1,width/active.width,(dialog.clientHeight-2*pad)/active.height);
  let x = pad;
  if (wideLandscape.matches) {
    // 用本页最宽的图定位说明栏，翻张时只换图，栏留在原处。
    const gap = 2*pad, imageSpan = Math.min(width,widestPicture);
    const inset = (stageWidth - drawerWidth - imageSpan - gap)/2;
    dialog.style.setProperty('--drawer-inset',`${inset}px`);
    x = Math.max(pad,stageWidth - drawerWidth - inset - gap - active.width*scale);
  } else {
    dialog.style.removeProperty('--drawer-inset');
  }
  shot.style.width = `${active.width}px`;
  shot.style.setProperty('--shot-x',`${x}px`);shot.style.setProperty('--shot-y',`${(dialog.clientHeight-active.height*scale)/2}px`);shot.style.setProperty('--shot-scale',scale);
}
// 全站动效（motion.js）给的开合口子；没有它或动效关着时，照原来瞬间开合。
const motion = () => (window.MOTION_DETAIL && window.MOTION_DETAIL.active() ? window.MOTION_DETAIL : null);
function fillDetails(item) {
  document.querySelector('#detail-title').innerHTML = item.title.split(/([A-Za-z]+)/).map(part => /^[A-Za-z]+$/.test(part) ? `<span class="title-latin">${escapeHtml(part)}</span>` : escapeHtml(part)).join('');
  document.querySelector('.detail-meta').textContent = `${pageConfig.meta}　${String(data.indexOf(item)+1).padStart(2,'0')} / ${String(data.length).padStart(2,'0')}`;
  document.querySelector('.detail-count').textContent = `${detailCount(item)} 条细节`;
  if (!panes.has(item.id)) panes.set(item.id,buildPane(item));
  if (!shots.has(item.id)) {
    const imageLayer = document.createElement('div');imageLayer.className = 'shot-layer';imageLayer.dataset.picture = item.id;
    imageLayer.innerHTML = `<img src="${item.image}" data-cover-pending width="${item.width}" height="${item.height}" alt="${escapeHtml(item.title)}">`;
    const image = imageLayer.firstElementChild;
    const marks = overlay(item);
    if (marks) imageLayer.append(marks);
    const show = () => image.decode().then(() => image.removeAttribute('data-cover-pending'), () => {});
    image.addEventListener('load', show);
    if (image.naturalWidth) show();
    shots.set(item.id,imageLayer);
  }
  detailBody.replaceChildren(panes.get(item.id));shot.replaceChildren(shots.get(item.id));
  drawer.querySelector('.pagination')?.remove();drawer.append(paginations.get(item.id));
}
let backingOut = false;
function openDetails(item,button) {
  const M = motion(), state = document.body.dataset.detailState, previous = active;
  if (backingOut || state === 'closing') return;
  // 一次展开只占一条历史，栏内翻张、点交叉引用都更新这一条。
  if (history.state?.projectDetail !== item.id) {
    const entry = {...history.state, projectDetail: item.id};
    if (dialog.open) history.replaceState(entry, '');
    else history.pushState(entry, '');
  }
  const flipping = M && dialog.open && state === 'open' && previous && previous !== item;
  if (opener) opener.setAttribute('aria-expanded','false');
  active = item;opener = button || document.querySelector(`#${item.id} .more`);
  originalRect = document.querySelector(`#${item.id} > img`).getBoundingClientRect();
  if (flipping) {
    M.flip({dir: data.indexOf(item) > data.indexOf(previous) ? 1 : -1, shot, drawer, apply: () => {fillDetails(item);placeShot();}});
    document.body.dataset.activePicture = item.id;opener.setAttribute('aria-expanded','true');detailBody.scrollTop = 0;updateProgress();
    return;
  }
  const wasOpen = dialog.open && state === 'open';
  if (!wasOpen) openedId = item.id;
  fillDetails(item);
  document.body.classList.add('reading');document.body.dataset.detailState = 'open';document.body.dataset.activePicture = item.id;
  if (!dialog.open) dialog.showModal();
  dialog.classList.add('open');opener.setAttribute('aria-expanded','true');detailBody.scrollTop = 0;updateProgress();placeShot();closeButton.focus({preventScroll:true});
  if (M && !wasOpen) M.open({shot, drawer, from: originalRect, item});
}
function closeDetails() {
  if (backingOut || !dialog.open || document.body.dataset.detailState !== 'open') return;
  if (history.state?.projectDetail) {
    backingOut = true;
    history.back();
    return;
  }
  const M = motion();
  if (M) {
    document.body.dataset.detailState = 'closing';
    M.close({shot, drawer, item: active}, () => {
      dialog.classList.remove('open');dialog.close();document.body.classList.remove('reading');document.body.dataset.detailState = 'closed';delete document.body.dataset.activePicture;
      opener.setAttribute('aria-expanded','false');opener.focus({preventScroll:true});
    });
    return;
  }
  document.body.dataset.detailState = 'closing';dialog.classList.remove('open');
  shot.style.setProperty('--shot-x',`${originalRect.left}px`);shot.style.setProperty('--shot-y',`${originalRect.top-document.querySelector('.site-header').offsetHeight}px`);shot.style.setProperty('--shot-scale',originalRect.width/active.width);
  dialog.close();document.body.classList.remove('reading');document.body.dataset.detailState = 'closed';delete document.body.dataset.activePicture;
  // 没有动效时也停在收起前正在看的那张（M723）：翻过张的，页面挪到那张；没翻过的不挪，停在原处
  if (active.id !== openedId) document.getElementById(active.id)?.scrollIntoView({block:'start',behavior:'instant'});
  opener.setAttribute('aria-expanded','false');opener.focus({preventScroll:true});
}
function syncDetails() {
  const item = data.find(item => item.id === history.state?.projectDetail);
  if (item && (!dialog.open || active !== item)) openDetails(item);
  else if (!item && dialog.open) closeDetails();
}
addEventListener('popstate', () => {
  backingOut = false;
  // 等浏览器恢复滚动位置后再收起，翻过张时仍落回正在读的图。
  requestAnimationFrame(syncDetails);
});
dialog.addEventListener('close', syncDetails);
closeButton.addEventListener('click',closeDetails);
dialog.addEventListener('cancel',event=>{event.preventDefault();closeDetails();});
document.querySelector('.detail-stage').addEventListener('click',event=>{if (!event.composedPath().includes(drawer)) closeDetails();});
detailBody.addEventListener('click',event=>{
  const link = event.target.closest('a[href^="#"]');if (!link) return;
  event.preventDefault();const id = link.getAttribute('href').slice(1);
  if (link.closest('.quick-index')) document.getElementById(id).scrollIntoView({block:'start'});
  else if (data.some(item=>item.id === id)) openDetails(data.find(item=>item.id === id));
});
function updateProgress() {
  const max = detailBody.scrollHeight-detailBody.clientHeight;
  dialog.style.setProperty('--read-progress',`${max > 0 ? Math.max(6,detailBody.scrollTop/max*100) : 100}%`);
  detailBody.classList.toggle('can-scroll',max > 0 && detailBody.scrollTop < max-2);
}
detailBody.addEventListener('scroll',updateProgress,{passive:true});
const pictureViewport = () => `${innerWidth}/${devicePixelRatio}`;
let fittedFor = pictureViewport(), readingPicture, rememberTimer;
function rememberPicture() {
  if (dialog.open || fittedFor !== pictureViewport()) return;
  const y = scrollY, hash = location.hash;
  readingPicture = { y, hash };
  if (y <= 2) return;
  const line = Math.min(128, innerHeight / 3);
  let nearest = Infinity;
  for (const picture of pictures.querySelectorAll('.picture[id]')) {
    const { top, bottom } = picture.getBoundingClientRect(), distance = Math.abs(top - line);
    if (bottom <= 0 || top >= innerHeight || distance >= nearest) continue;
    nearest = distance;
    readingPicture = { y, hash, id: picture.id, top: top * devicePixelRatio };
  }
}
addEventListener('scroll', () => {
  if (dialog.open || fittedFor !== pictureViewport() || readingPicture?.y === scrollY) return;
  readingPicture = null; // 还在滚时按这次滚动走，别用停在上一张时的位置。
  clearTimeout(rememberTimer);
  rememberTimer = setTimeout(rememberPicture, 120);
}, { passive: true });
addEventListener('hashchange', rememberPicture);
addEventListener('pageshow', rememberPicture);
dialog.addEventListener('close', rememberPicture);
rememberPicture();
addEventListener('resize', () => {
  const next = pictureViewport(), changed = fittedFor !== next, at = readingPicture;
  fittedFor = next;
  fitPictures();
  if (dialog.open) { if (changed) readingPicture = null; placeShot(); updateProgress(); return; }
  if (!changed) return; // 只变窗口高度时照常阅读。
  clearTimeout(rememberTimer);
  const picture = at?.id ? document.getElementById(at.id) : null;
  if (!at || at.hash !== location.hash || (at.y > 2 && picture?.parentElement !== pictures)) {
    rememberPicture(); return;
  }
  // 图节在这次 resize 已经排好；按同一图节离屏幕顶的距离补一次。
  const dy = picture ? picture.getBoundingClientRect().top - at.top / devicePixelRatio : -scrollY;
  if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: 'instant' });
  readingPicture = { ...at, y: scrollY, top: (picture?.getBoundingClientRect().top ?? 0) * devicePixelRatio };
});
document.body.dataset.detailState = 'closed';
syncDetails();
