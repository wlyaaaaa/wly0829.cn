// 键位、设备和用途都从当前清单读取。示例的顺序单独标在相应的操作上。
const actions = [];
const html = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const otherKeys = { '鼠标左键拖动':'左键', '鼠标右键拖动':'右键', '双击桌面空白':'左键', 'Space（空格）':'Space', '双击 Ctrl':'Ctrl', '鼠标前侧键':'前侧键', '鼠标后侧键':'后侧键' };
function add(row, cap, name, tip, extra = false) {
  const combo = cap.textContent, keys = combo.split('+').map(k => otherKeys[k] || k);
  const action = {id:actions.length, row, cap, combo:html(combo), name:html(name), tip:html(tip), keys, extra,
    device:row.dataset.device, label:row.querySelector('small').textContent};
  actions.push(action);
  return action;
}
for (const row of body.querySelectorAll('li.shortcut')) {
  const name = row.querySelector('strong')?.textContent;
  const tip = row.dataset.tip || row.querySelector('.g3-detail').textContent;
  for (const cap of row.querySelectorAll('kbd')) {
    const a = add(row, cap, cap.dataset.name || name || cap.textContent, tip);
    cap.setAttribute('role','button');
    cap.tabIndex = 0;
    cap.title = '在键盘图上看' + cap.textContent;
    cap.setAttribute('aria-label',cap.title);
    cap.addEventListener('click', () => { show(a); board.scrollIntoView({block:'center',behavior:'smooth'}); board.focus({preventScroll:true}); });
    cap.addEventListener('keydown', event => { if (['Enter',' '].includes(event.key)) { event.preventDefault(); cap.click(); } });
  }
}
for (const cap of body.querySelectorAll('.g3-esc')) {
  add(cap.closest('.shortcut'), cap, cap.dataset.name, cap.dataset.tip, true);
}
const remoteLink = (id, title) => '<a href="/guides/remote-streaming-mobile/#'+id+'">'+title+' ↗</a>';
body.querySelector('[data-remote="input-hotkeys"]')?.closest('section').insertAdjacentHTML('beforeend', '<div class="g3-remote" data-demo>'+remoteLink('stream-blackout','画面卡住、变黑或连不上')+remoteLink('input-hotkeys','键鼠跑错电脑或点不到底边')+'</div>');

const board = document.createElement('div');
board.className = 'g3-stage';
board.dataset.demo = '';
board.tabIndex = -1;
const layout = [
  'Esc _:0.5 F1 F2 F3 F4 _:0.5 F5 F6 F7 F8 _:0.5 F9 F10 F11 F12 _:0.5 led',
  '~ 1 2 3 4 5 6 7 8 9 0 - = Backspace:2 Del',
  'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5 Home',
  "Caps:1.75 A S D F G H J K L ; ' Enter:2.25 PgUp",
  'Shift:2.25 Z X C V B N M , . / Shift:1.75 ↑ PgDn',
  'Ctrl:1.25 Win:1.25 Alt:1.25 Space:6.25 Alt Fn Ctrl ← ↓ →'
];
function keycap(item) {
  const [k,width=1] = item.split(':');
  if (k === '_') return '<i style="width:'+width+'em"></i>';
  if (k === 'led') return '<i class="g3-led"></i>';
  const size = k.length >= 4 || /^F\d/.test(k) ? 'small' : k.length > 1 ? 'mid' : 'big';
  const label = k === 'Win' ? '<i class="g3-win"></i>' : k;
  return '<button class="g3-key" style="width:'+width+'em" data-key="'+k+'" aria-label="'+k+'"><span><b class="g3-'+size+'">'+label+'</b></span></button>';
}
board.innerHTML = `
  <div class="g3-figure">
    <div class="g3-desk">
      <div class="g3-keyboard" role="group" aria-label="点按键查组合">
        ${layout.map(line=>'<div>'+line.split(' ').map(keycap).join('')+'</div>').join('')}
      </div>
      <div class="g3-mouse" role="group" aria-label="点鼠标按键查用途">
        <button data-key="左键" aria-label="鼠标左键"></button>
        <button data-key="右键" aria-label="鼠标右键"></button>
        <i class="g3-wheel"></i>
        <button data-key="前侧键" aria-label="鼠标前侧键"></button>
        <button data-key="后侧键" aria-label="鼠标后侧键"></button>
      </div>
    </div>
    <div class="g3-caption"><i></i><span>当前按法</span><span>点深色键或鼠标按键查用途。只演示，不执行。</span></div>
  </div>
  <div class="g3-info">
    <div class="g3-shortcuts"></div>
    <div class="g3-result" aria-live="polite"></div>
  </div>`;
body.prepend(board);
const choices = board.querySelector('.g3-shortcuts'), result = board.querySelector('.g3-result');
const legend = board.querySelector('.g3-caption span');
const buttons = [...board.querySelectorAll('[data-key]')];
let current, selectedKey, subset, menu;
const byKey = key => subset.filter(a => a.keys.includes(key));
function illuminate(keys) {
  const seen = new Set();
  buttons.forEach(b => {
    const k = b.dataset.key;
    const on = keys.includes(k) && !seen.has(k) && (selectedKey?.dataset.key !== k || selectedKey === b);
    b.classList.toggle('g3-on', on);
    if (on) seen.add(k);
  });
}
function show(a, remember = false) {
  if (!remember) selectedKey = null;
  current = a;
  legend.textContent = '当前按法';
  illuminate(a.keys);
  const all = [...body.querySelectorAll('section[id]')].map(section => {
    const items = subset.filter(x => section.contains(x.row) && !x.extra);
    if (!items.length) return '';
    const heading = html([...section.querySelector('h2').childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim());
    return '<optgroup label="'+heading+'">'+items.map(x => `<option value="${x.id}">${x.name}　${x.combo}</option>`).join('')+'</optgroup>';
  }).join('');
  choices.innerHTML = menu.map(x => `<button data-pick="${x.id}" aria-pressed="${x.row===a.row && !a.extra}">${x.row.dataset.short ? html(x.row.dataset.short) : x.name}</button>`).join('')
    + '<label>全部操作<select aria-label="选择全部清单中的操作"><option hidden selected>按用途选</option>'+all+'</select></label>';
  const alternatives = subset.filter(x=>x.row===a.row && !x.extra && !a.extra);
  const combo = alternatives.length > 1
    ? alternatives.map(x=>`<button data-pick="${x.id}" aria-pressed="${x===a}">${x.combo}</button>`).join('')
    : a.combo.split('+').join(' + ');
  const back = selectedKey && byKey(selectedKey.dataset.key).some(x=>x.row!==a.row);
  const remote = a.row.dataset.remote;
  const link = remote ? remoteLink(remote, remote === 'stream-blackout' ? '串流排障' : '串流键鼠') : '';
  result.innerHTML = `<div class="g3-purpose"><b>${a.name}</b><span>${a.label}</span></div>
    <div class="g3-chord">${combo}</div>
    <div class="g3-tip">${a.tip}</div>
    <div class="g3-foot">${back ? '<button data-reverse>‹ 返回 '+selectedKey.dataset.key+' 的组合</button>' : link}<button data-locate>在清单中查看 ↓</button></div>`;
  body.querySelector('.g3-current')?.classList.remove('g3-current');
  a.cap.classList.add('g3-current');
}
function reverse(b) {
  selectedKey = b;
  const k = b.dataset.key, matches = byKey(k);
  if (matches.every(x=>x.row===matches[0].row)) return show(matches[0],true);
  legend.textContent = '所选按键';
  body.querySelector('.g3-current')?.classList.remove('g3-current');
  illuminate([k]);
  choices.innerHTML = `<div class="g3-match"><b>${k} · ${matches.length} 种按法</b><button data-reset>按用途找</button></div>`;
  result.innerHTML = '<div class="g3-matches">'+matches.map(x => `<button data-pick="${x.id}"><span>${x.name}</span><b>${x.combo}</b><small>${x.label}</small>${matches.length===2?'<span class="g3-explain">'+x.tip+'</span>':''}</button>`).join('')+'</div>';
}
board.addEventListener('click', event => {
  const b = event.target.closest('button');
  if (!b) return;
  if (b.hasAttribute('data-key')) reverse(b);
  if (b.hasAttribute('data-pick')) {
    const a = actions[b.dataset.pick];
    show(a, selectedKey && a.keys.includes(selectedKey.dataset.key));
  }
  if (b.hasAttribute('data-reset')) show(current);
  if (b.hasAttribute('data-reverse')) reverse(selectedKey);
  if (b.hasAttribute('data-locate')) {
    current.row.scrollIntoView({block:'center',behavior:'smooth'});
    current.cap.focus({preventScroll:true});
    current.row.animate([{background:'#dbf6e6'},{background:'transparent'}],{duration:1700});
  }
});
board.addEventListener('change', event => show(actions[event.target.value]));
function filter(device) {
  subset = actions.filter(a => device === 'all' || a.device === 'both' || a.device === device);
  const preferred = device === 'all' ? 'desktop' : device;
  const primary = subset.filter(a => a.device === preferred && a.cap === a.row.querySelector('kbd'));
  menu = primary.filter(a => a.row.dataset.example).sort((x,y) => x.row.dataset.example - y.row.dataset.example);
  for (const b of buttons) {
    const count = byKey(b.dataset.key).length;
    b.disabled = !count;
    b.title = b.ariaLabel + (count ? ' · 点按查看用途' : ' · 本册在所选设备下没有收录');
    if (count) delete b.dataset.disabledReason;
    else b.dataset.disabledReason = '本册在所选设备下没有收录';
  }
  board.hidden = !subset.length;
  if (!board.hidden) show(subset.includes(current) ? current : primary.find(a=>a.row.hasAttribute('data-initial')) || menu[0] || subset[0]);
}
filter('all');
const onFilter = event => filter(event.detail);
body.addEventListener('guide-filter', onFilter);
api.onCleanup(() => body.removeEventListener('guide-filter', onFilter));
