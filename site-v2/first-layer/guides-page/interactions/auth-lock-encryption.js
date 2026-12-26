const one = selector => body.querySelector(selector);
const first = one('#popup-choice');
if (!first || first.querySelector('.g4-chooser')) return;
first.querySelector('h2').insertAdjacentHTML('beforeend', '<span class="g4-hint" data-demo>点情境看区别，这里不会授权或解锁</span>');
const choices = [
  {
    task: '只办眼前这一步', option: '只放行这次',
    icon: '<path d="M4 4h16v5a3 3 0 0 0 0 6v5H4v-5a3 3 0 0 0 0-6zM9 12l2 2 4-4"/>',
    scope: '<b>只认这次的动作和对象。</b>例如删除或转移一个 GitHub 仓库、查一条 BitLocker 恢复密钥、改一次验证方式或默认时长。换对象或动作都要重新批准。',
    effect: '<b>不解锁资料，不开无限制授权，也不续期。</b>本机弹窗首次显示起 5 分钟超时。手机最多等 30 分钟，批准后原连接须在 5 分钟内领取并使用。'
  },
  {
    task: '查资料、填普通密码', option: '解锁个人资料',
    icon: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2H3zM3 11h18l-1 8H4z"/>',
    scope: '<b>这台电脑上的对话共用。</b>AI 能查受管私人文件夹，也能查看、复制或后台代填单个普通网站或软件密码。另开窗口或对话都不续期。',
    effect: '<b>不开也不延长无限制授权。</b>下方六类操作仍要本人验证。资料期按当前设置预填，核对时为 24 小时，可填 0.5–72 小时，支持小数。'
  },
  {
    task: '连续办几件要验证的事', option: '开无限制授权',
    icon: '<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8.5 11.5l2.5 2.5 4.5-5"/>',
    scope: '<b>弹窗默认仅当前对话，</b>可选全局。网页和桌面入口开全局。所选范围和期限内，本人明确指令优先于 AI 自有规则，六类免复验。登记新通行密钥或账号仍需真实新凭据。',
    effect: '<b>主机资料同时解锁，整机共用。</b>仅当前对话的授权不跨对话。授权时长按当前设置预填，核对时为 24 小时，可填 0.5–72 小时，支持小数。'
  }
];
const nav = one('.choices');
nav.className = 'g4-chooser';
nav.dataset.demo = '';
nav.innerHTML = `
  <div class="g4-picks" role="group" aria-label="点情境查看弹窗选项，仅作演示">
    ${choices.map(({task, option, icon}, i) => `
      <button type="button" aria-controls="g4-effect" data-choice="${i}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>
        <span>${task}<strong>${option}</strong>${i === 1 ? '<small>日常默认</small>' : ''}</span>
      </button>`).join('')}
  </div>
  <div id="g4-effect" class="g4-effect" aria-live="polite"></div>`;
function showChoice(i) {
  nav.querySelectorAll('button').forEach((button, index) => button.setAttribute('aria-pressed', index === i));
  const choice = choices[i];
  one('#g4-effect').innerHTML = `<p>${choice.scope}</p><p>${choice.effect}</p>`;
}
nav.querySelectorAll('button').forEach(button => button.addEventListener('click', () => showChoice(+button.dataset.choice)));
showChoice(1);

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
  <div class="g4-title"><h3>授权结束后，资料还能用多久？</h3><span>主机示例 · 仅当前对话获授权</span></div>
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

const exceptions = first.querySelector('details');
exceptions.insertAdjacentHTML('beforebegin', `
  <h3 class="g4-subhead">只解锁资料，这六类仍须本人验证</h3>
  <ol class="g4-six">
    <li>批量导出或成批外发私人资料、聊天记录</li>
    <li>够扣款的银行卡信息、支付密码、网银密码或 Windows 登录密码</li>
    <li>取 BitLocker 恢复密钥原文</li>
    <li>删除、转移 GitHub 仓库或将私有仓库改为公开</li>
    <li>改验证方式、恢复方式、AI 授权入口或授权设置</li>
    <li>成批删除散落难找的重要个人资料唯一原件</li>
  </ol>`);
exceptions.querySelector('.answer').insertAdjacentHTML('afterbegin', `
  <p><b>第②项</b>密码中心按记录保护 High Value/（高价值凭据）。改名或从浏览器重新导入也不会取消保护。查看、复制、使用、改写或退役，只有适用的无限制授权能免验。</p>`);
const cross = first.querySelector('details:last-child .answer p:last-child b');
cross.after('只有两机本次启动后由台式机签发的全局授权，笔记本才能复用。');
first.dataset.copyText = first.dataset.copyText.replace('主机同时解锁资料，两项截止取晚。', '主机同时解锁资料，资料截止取原资料期和新授权期中较晚的那个。');

// 每次切版都移动当前正文节点，保留该版的原文、改写标记和链接。
function indexRows(selector, prompts, recovery) {
  const rows = one(selector);
  rows.className = 'g4-index';
  [...rows.children].forEach((entry, i) => {
    const title = entry.querySelector('h3');
    const row = document.createElement('details');
    const extra = recovery ? `<span>${recovery[i]}</span>` : '';
    row.innerHTML = `<summary><span></span><span>${prompts[i]}</span>${extra}</summary>`;
    row.querySelector('span').append(...title.childNodes);
    title.remove();
    entry.className = 'answer';
    entry.replaceWith(row);
    row.append(entry);
  });
  if (recovery) rows.insertAdjacentHTML('afterbegin', '<div class="g4-tablehead"><span>工具</span><span>什么时候用</span><span>换机或恢复时看什么</span></div>');
}
indexRows('.entries', ['进「授权与状态」看剩余时间、用手机审批或管理备用远控',
  '打开「密码中心」管全机资料、全局授权、密码和剪贴板历史',
  '断网或换机时，从备份盘打开「密码中心.exe」查改所选密码库']);
one('.sub span').textContent = '断网时优先用恢复码，带上同代完整恢复集';
one('.factors').className = 'g4-factors';
const bounds = one('.bounds');
const windows = bounds.lastElementChild.querySelector('.unit').closest('p');
windows.className = 'g4-windows';
bounds.before(windows);
const opened = bounds.lastElementChild.querySelector('p:nth-of-type(4)');
bounds.firstElementChild.append(opened);
bounds.firstElementChild.querySelector('h3').textContent = '锁定后，哪些访问会停？';
bounds.lastElementChild.querySelector('h3').textContent = '哪些仍能照常使用？';
indexRows('.tools', ['按条目取用账号密码、银行卡、密钥或加密笔记',
  '经本人明确同意，加密高敏文件、目录或 ZIP，保留原件',
  '用独立密码或密钥文件保护，或把内容藏进图片',
  '给本机程序和 AI 高频调用，密钥总账留在密码中心'],
  ['完整程序包、同代恢复集，四选一验证',
   '完整程序包、匹配的恢复集和整个 .pcaf 目录包',
   '原密码或密钥文件，再加 .enc 文件或图片载体',
   '本机只留加密副本，密钥失效才从总账同步']);
