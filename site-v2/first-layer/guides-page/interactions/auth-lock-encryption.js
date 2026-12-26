const one = selector => body.querySelector(selector);
const first = one('#popup-choice');
if (!first || first.querySelector('.g4-chooser')) return;
first.querySelector('h2').insertAdjacentHTML('beforeend', '<span class="g4-hint" data-demo>点选看区别，这里不会授权或解锁</span>');
const nav = one('.choices');
const tasks = [
  ['只办眼前这一步', 'M4 4h16v5a3 3 0 0 0 0 6v5H4v-5a3 3 0 0 0 0-6zM9 12l2 2 4-4'],
  ['查资料、填普通密码', 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2H3zM3 11h18l-1 8H4z'],
  ['连续办几件要验证的事', 'm12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8.5 11.5l2.5 2.5 4.5-5']
];
// 增强时直接用这一版的正文。脚本没加载时，所有选项与双机场景仍顺排可读。
const choices = [...nav.children].map(card => ({
  option: card.querySelector('h3').textContent,
  flag: card.querySelector('.flag')?.textContent,
  paragraphs: [...card.querySelectorAll('p')]
}));
nav.className = 'g4-chooser';
nav.dataset.demo = '';
nav.innerHTML = `
  <div class="g4-picks" role="group" aria-label="点情境查看弹窗选项，仅作演示">
    ${choices.map(({ option, flag }, i) => `
      <button type="button" aria-controls="g4-effect" data-choice="${i}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${tasks[i][1]}"/></svg>
        <span>${tasks[i][0]}<strong>${option}</strong>${flag ? '<small>' + flag + '</small>' : ''}</span>
      </button>`).join('')}
  </div>
  <div id="g4-effect" class="g4-effect" aria-live="polite"></div>`;
function selectIn(group, initial, update) {
  const buttons = [...group.querySelectorAll('button')];
  function select(i) {
    buttons.forEach((b, index) => b.setAttribute('aria-pressed', index === i));
    update(i);
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
  select(initial);
}
selectIn(nav, 1, i => one('#g4-effect').replaceChildren(...choices[i].paragraphs));

const places = [...first.querySelectorAll('.g4-panel')];
const switcher = document.createElement('div');
switcher.setAttribute('role', 'group');
switcher.setAttribute('aria-label', '办事的电脑和确认位置，仅作演示');
switcher.dataset.demo = '';
for (const panel of places) {
  const name = panel.querySelector('h4');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name.textContent;
  button.dataset.place = panel.dataset.place;
  name.hidden = true;
  switcher.append(button);
}
one('.g4-locations').append(switcher);
selectIn(switcher, places.findIndex(panel => panel.dataset.place === 'remote'), i => {
  places.forEach((panel, index) => { panel.hidden = index !== i; });
});

// 跳入折叠的手机说明时，目录跟随目标节，避免展开前的高度把高亮留在第二节。
one('a[href="#phone-approval"]').addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  api.go(1, 'phone-approval');
});

const demo = one('.links');
demo.className = 'g4-demo';
demo.dataset.demo = '';
const clock = hour => String(hour).padStart(2, '0') + ':00';
const group = (key, label, values) => `
  <div class="g4-field" role="group" aria-label="${label}">
    <span>${label}</span>
    <div class="g4-switch">${values.map(([v, text]) => `<button type="button" data-key="${key}" data-hour="${v}">${text}</button>`).join('')}</div>
  </div>`;
demo.innerHTML = `
  <div class="g4-title"><h3>授权结束后，资料还能用多久？</h3><span>台式机示例 · 仅当前对话获授权</span></div>
  <p>假设 09:00 在台式机为当前对话开了 6 小时无限制授权，原定 15:00 到期。</p>
  <div class="g4-controls">
    ${group('old', '原资料期', [[0,'原来锁着'],[13,'到 13:00'],[19,'到 19:00']])}
    ${group('end', '无限制授权', [[15,'自然到期'],[11,'11:00 提前结束']])}
  </div>
  <div class="g4-map">
    <div class="g4-axis" aria-hidden="true">${[9,11,13,15,17,19].map(hour => `<span>${clock(hour)}</span>`).join('')}</div>
    <strong>无限制授权</strong><div class="g4-track g4-grant"><i></i></div><b class="g4-end"></b>
    <strong>个人资料</strong><div class="g4-track g4-private"><i></i></div><b class="g4-expiry"></b>
    <div class="g4-scrub">
      <div class="g4-pointer"></div>
      <input type="range" min="9" max="19" step="1" value="16" aria-label="拖动或点选示例时间，查看两项权限">
    </div>
  </div>
  <div class="g4-readout"><output aria-live="polite"></output><span>点按或拖动时间轴</span></div>
  <p class="g4-reason"></p>`;
const state = {old: 19, end: 15};
const scrub = one('.g4-scrub input');
const percent = hour => (hour - 9) * 10 + '%';
function inspectTime() {
  const hour = +scrub.value, expired = hour >= Math.max(state.old, 15);
  demo.style.setProperty('--g4-at', percent(hour));
  const grant = hour < state.end ? '无限制授权有效' : '无限制授权已结束';
  const lock = expired ? '个人资料已锁定' : '本机各对话仍可用个人资料';
  scrub.setAttribute('aria-valuetext', `${clock(hour)}，${grant}，${lock}`);
  one('.g4-readout output').innerHTML = `<b>${clock(hour)}</b>${grant}，${lock}。`;
}
function draw() {
  demo.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', state[b.dataset.key] === +b.dataset.hour));
  const until = Math.max(state.old, 15);
  demo.style.setProperty('--g4-grant', percent(state.end));
  demo.style.setProperty('--g4-private', percent(until));
  one('.g4-end').textContent = clock(state.end) + ' 结束';
  one('.g4-expiry').textContent = clock(until) + ' 锁定';
  const reason = state.old === 19 ? '原资料期更晚，仍到 19:00。' :
    state.old === 13 ? '原资料期只到 13:00，随授权延到 15:00。' : '资料随授权解锁到 15:00。';
  one('.g4-reason').innerHTML = `<b>${reason}</b>${state.end === 11 ? '11:00 提前结束授权，资料期也不会缩短。' : '比较原资料期和新授权期，资料按较晚的时间锁定。'}`;
  inspectTime();
}
demo.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  state[b.dataset.key] = +b.dataset.hour;
  draw();
}));
scrub.addEventListener('input', inspectTime);
draw();

// 每次切版都移动当前正文节点，保留该版的原文、改写标记和链接。
function indexRows(selector, prompts, recovery) {
  const rows = one(selector);
  rows.className = 'g4-index';
  [...rows.children].forEach((entry, i) => {
    const title = entry.querySelector('h3');
    const row = document.createElement('details');
    const extra = recovery ? `<span>${recovery[i]}</span>` : '';
    row.innerHTML = `<summary><span></span><span>${prompts[i]}</span>${extra}</summary>`;
    const technical = title.querySelector('small');
    if (technical) {
      technical.className = 'g4-technical';
      title.after(technical);
    }
    row.querySelector('span').append(...title.childNodes);
    title.remove();
    entry.className = 'answer';
    entry.replaceWith(row);
    row.append(entry);
  });
  if (recovery) rows.insertAdjacentHTML('afterbegin', '<div class="g4-tablehead"><span>工具</span><span>什么时候用</span><span>换机或恢复时看什么</span></div>');
}
indexRows('.entries', ['看台式机的剩余时间，用手机批准一件事，或临时开备用远控',
  '在顶部两张卡管理资料锁和全局授权，在下方查密码或剪贴板历史',
  '选要办事的电脑，找回等待确认的窗口，或给笔记本单独授权',
  '在笔记本上查密码，或在新电脑上打开备份，不改变电脑授权']);
one('.factors').className = 'g4-factors';
indexRows('.tools', ['按条目取用账号密码、银行卡、密钥或加密笔记',
  '经本人明确同意，加密高敏文件、目录或 ZIP，保留原件',
  '用独立密码或密钥文件保护，或把内容藏进图片',
  '给本机程序和 AI 高频调用，密钥总账留在密码中心'],
  ['完整程序包、同代恢复集，四选一验证',
   '完整程序包、匹配的恢复集和整个 .pcaf 目录包',
   '原密码或密钥文件，再加 .enc 文件或图片载体',
   '本机只留加密副本，密钥失效才从总账同步']);
