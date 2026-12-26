const get = selector => body.querySelector(selector);
const before = get('#before');
const ac = get('#ac-back');
const review = get('#save-and-redline');
const icon = (drawing, view) => `<svg aria-hidden="true" viewBox="${view}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">${drawing}</svg>`;
const chip = icon(`
  <g stroke-width="2.7"><path d="M21 12V5m10 7V5m10 7V5m10 7V5M21 60v7m10-7v7m10-7v7m10-7v7M12 21H5m7 10H5m7 10H5m7 10H5m55-30h7m-7 10h7m-7 10h7m-7 10h7"/></g>
  <rect x="12" y="12" width="48" height="48" rx="8" fill="#f8fbf9"/>
  <path d="M20 27l7-7h25v32H20z" fill="#d9efe3"/><circle cx="26" cy="46" r="1" fill="currentColor"/>
  <path d="M29 30h14v12H29zM32 26v4m4-4v4m4-4v4M32 42v4m4-4v4m4-4v4" stroke="#00A650"/>
`, '0 0 72 72');
const usb = icon(`
  <path d="M10 20h25v32H10a3 3 0 0 1-3-3V23a3 3 0 0 1 3-3z" fill="#f8fbf9"/>
  <path d="M15 27h7v4h-7zm0 14h7v4h-7z" fill="#b4cfc1"/>
  <rect x="32" y="13" width="82" height="46" rx="9" fill="#d9efe3"/>
  <path d="M39 19v34m50 0V19M50 36h27m-7-6 7 6-7 6m-11-6 6-8m-1 8 6 8" stroke="#00A650"/>
  <circle cx="50" cy="36" r="2.7" fill="#00A650" stroke="none"/>
  <rect x="98" y="25" width="7" height="22" rx="3.5" fill="white"/>
`, '0 0 120 72');
const box = '<input type="checkbox" autocomplete="off">';
before.querySelector('ol li:last-child').remove();
before.querySelector('.phone').insertAdjacentHTML('afterbegin', '<b>重启前先存图</b>');
before.insertAdjacentHTML('beforeend', `
  <div class="g8-backups" data-demo>
    <div class="g8-media">
      <label>${chip}<span><span><kbd>F3</kbd> 第一份 · 主板</span><b>Setup Profile 1</b>清 CMOS 可能丢失这份存档。</span>${box}</label>
      <label>${usb}<span><span><kbd>F3</kbd> 第二份 · U 盘 · Select File in HDD/FDD/USB</span><b>RECOVER <span>约 28 GB · FAT32</span></b>Kingston DataTraveler 3.0，别选 2 TB 致态盘。</span>${box}</label>
    </div>
    <div class="g8-foot"><b role="status" class="g8-back-status"></b><span>BIOS 不显示盘符，找 F 盘就认卷标 RECOVER。两份都只在同版 F4b 读回。</span></div>
    <div class="g8-demo">点卡片打勾，只在本页做标记。换册或刷新后清空，不改电脑设置。<a href="#save-and-redline">看 F10 核对表 ↓</a></div>
  </div>`);
const backups = [...before.querySelectorAll('.g8-media input')];
function showBackups() {
  const [board, stick] = backups.map(el => el.checked);
  get('.g8-back-status').textContent = board && stick ? '两份都已勾选' : board ? '还差 U 盘存档' : stick ? '还差主板存档' : '两份都在，才开始改';
}
before.querySelector('.g8-media').addEventListener('change', () => { showBackups(); update(); });
showBackups();

const options = `<div class="g8-switch" data-demo role="group" aria-label="AC BACK 改前的值">
  <button type="button" data-ac="unknown">还没看</button>
  <button type="button" data-ac="kept">原本已是 Memory</button>
  <button type="button" data-ac="change">需要改</button>
</div>`;
ac.querySelector('table').outerHTML = `
  <div class="g8-ac">
    <b>AC BACK 原来是什么？</b>${options}
    <div class="g8-choice" role="status" data-demo></div>
  </div>`;
ac.querySelector('.path + p').innerHTML = '按 <kbd>Esc</kbd> 退回「设置」。常见原值是 Always Off，以屏幕为准。';
const cpu = get('#cstate-pss');
const explanation = document.createElement('div');
explanation.className = 'g8-core';
explanation.append(...cpu.querySelectorAll('table ~ p'));
explanation.children[1].innerHTML = '改后 3–7 天里，如果只在待机或逛网页等轻载时突然重启，<b>只把本节两项改回 Disabled</b>。';
explanation.querySelector('.result').innerHTML = '空闲核心能降频休眠，全天待机发热更少。待机功耗预计降低约 <span class="g8-watts">20–35 W</span>，以实测为准。';
cpu.append(explanation);

const records = [...body.querySelectorAll('#igpu tr, #cstate-pss tr')].map(tr => [
  tr.closest('section').id, tr.cells[0].textContent, tr.cells[1].textContent, tr.querySelector('strong').textContent
]);
records.splice(3, 0, ['ac-back', 'AC BACK', '现场原值', 'Memory']);
const rows = records.map(([id, name, was, goal], i) => `
  <label class="g8-line" data-id="${id}">${box}
    <span>${i < 3 ? '01' : i === 3 ? '02' : '03'}</span><b>${name}</b>
    <span class="g8-was">${was}</span><span aria-hidden="true">→</span><b>${goal}</b>
  </label>`).join('');
const [how, condition, list, wait, late, undo, revert, limit] = review.querySelectorAll('p');
condition.remove();
list.remove();
how.insertAdjacentHTML('afterend', `
  <div class="g8-f10" data-demo>
    <div class="g8-select"><b>AC BACK 改前的值</b>${options}<button class="g8-clear" type="button">清空表内勾选</button></div>
    <div class="g8-compare">
      <div class="g8-sheet">
        <div class="g8-line g8-head"><span>核对</span><span>章节</span><span>弹窗里的项目</span><span>改前</span><span></span><span>目标值</span></div>
        ${rows}
        <div class="g8-guards">
          <label>${box}没有多出别的改动</label>
          <label>${box}电压和时序都没变</label>
        </div>
      </div>
      <div class="g8-aside">
        <div role="status" class="g8-live"></div>
        <div class="g8-fix"><b>少了一项，或值对不上？</b>
          <div>先别保存，回到对应页核对。</div>
          <div><a href="#igpu">01 核显</a><a href="#ac-back">02 来电</a><a href="#cstate-pss">03 休眠</a></div>
          <b>还有其他项目？</b>
          <div>不选 Yes。撤掉误改的项目，再核对整张表。拿不准就放弃本次改动。</div>
        </div>
      </div>
    </div>
    <div class="g8-rule">逐项对上、没有额外改动、电压和时序都没变，才选 <b>Yes</b>。本表只记勾选，不检测或更改 BIOS。</div>
  </div>`);
const rollback = document.createElement('div');
rollback.className = 'g8-rollback';
rollback.innerHTML = '<div><b>重启后黑屏</b></div><div><b>改错了怎么退</b></div>';
rollback.firstChild.append(wait, late);
rollback.lastChild.append(undo, revert);
limit.before(rollback);
const toggles = [...body.querySelectorAll('[data-ac]')];
const lines = [...review.querySelectorAll('label.g8-line')];
const acLine = lines.find(el => el.dataset.id === 'ac-back');
const [extras, volts] = review.querySelectorAll('.g8-guards input');
let state;
function choose(next) {
  if (state === next) return;
  state = next;
  toggles.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.ac === next)));
  acLine.hidden = state === 'kept';
  const acMark = acLine.querySelector('input');
  acMark.checked = extras.checked = volts.checked = false;
  acMark.disabled = state !== 'change';
  acLine.querySelector('.g8-was').textContent = state === 'unknown' ? '先选原值' : '现场原值';
  get('.g8-choice').innerHTML = ({
    kept: '保持 <b>Memory</b>，F10 应列 <b>5 项</b>，不含 AC BACK。',
    change: '改为 <b>Memory</b>，F10 应列 <b>6 项</b>，含 AC BACK。',
    unknown: '目标是 <b>Memory</b>。原值决定 F10 列 5 项还是 6 项。'
  })[state];
  update();
}
function update() {
  const marks = lines.filter(row => !row.hidden).map(row => row.querySelector('input').checked);
  const count = marks.filter(Boolean).length;
  const pending = state === 'unknown';
  const title = pending ? '应有 5 或 6 项' : `应有 ${marks.length} 项`;
  const detail = pending ? '只有 AC BACK 需要改时，弹窗里才会多出这一行。' :
    state === 'kept' ? 'AC BACK 保持 Memory，不应列入变更。' : '应包含 AC BACK，原值按屏幕核对，目标是 Memory。';
  const missing = lines.filter(row => !row.hidden && !row.querySelector('input').checked);
  const status = pending ? '请先选 AC BACK 原值' : missing.length === 1 ? `还差 ${missing[0].querySelector('b').textContent}` :
    missing.length ? `还有 ${missing.length} 项待勾选` :
    !extras.checked ? '再看弹窗里有没有其他改动。' : !volts.checked ? '还需确认电压、时序没变。' :
    !backups.every(el => el.checked) ? '<a href="#before">回看改前两份备份 ↑</a>' : '核对表已勾完，以 BIOS 弹窗为准。';
  get('.g8-live').innerHTML = `
    <div><b>${title}</b><span>已勾 ${count} 项</span></div>
    <div class="g8-progress" aria-hidden="true">${marks.map((v, i) => `<i class="${v ? 'done' : pending && i === 3 ? 'maybe' : ''}"></i>`).join('')}</div>
    <div>${detail}</div><b>${status}</b>`;
}
toggles.forEach(btn => btn.addEventListener('click', () => choose(btn.dataset.ac)));
review.addEventListener('change', update);
get('.g8-clear').addEventListener('click', () => {
  review.querySelectorAll('input').forEach(el => { el.checked = false; });
  update();
});
choose('unknown');

const checks = get('#verify .checks');
for (const heading of checks.querySelectorAll('h3')) {
  heading.innerHTML = `<label data-demo>${box}${heading.innerHTML}</label>`;
}
checks.insertAdjacentHTML('afterend', '<div class="g8-after" data-demo role="status"></div>');
function showChecks() {
  const count = checks.querySelectorAll(':checked').length;
  const observed = checks.lastElementChild.querySelector('input').checked;
  const note = count === 4 ? '勾选只作记录，电脑的实际状态仍需核实。' :
    observed ? '其余各项也要逐一核对。' : '第 4 项包括轻载观察，3–7 天没有异常重启再勾选。';
  get('.g8-after').textContent = `已勾 ${count} / 4 项 · ${note}`;
}
checks.addEventListener('change', showChecks);
checks.addEventListener('click', event => {
  if (event.target.closest('label') || !body.ownerDocument.getSelection().isCollapsed) return;
  event.target.closest('.checks > div')?.querySelector('input').click();
});
showChecks();

// 本人版与公开版使用同一份正文。只在本页同步重绘时带回勾选，换册不保留。
const marks = [...body.querySelectorAll('.g8-backups input, .g8-f10 input, #verify .checks input')];
if (body.biosChecks) {
  choose(body.biosChecks.state);
  marks.forEach((box, i) => { box.checked = body.biosChecks.values[i]; });
  showBackups();
  showChecks();
  update();
}
api.onCleanup(() => {
  body.biosChecks = { state, values: marks.map(box => box.checked) };
  queueMicrotask(() => { delete body.biosChecks; });
});

// 公网竖图和手册跨域，浏览器会忽略链接上的 download。
for (const link of body.querySelectorAll('a.save[download]')) {
  if (link.origin === location.origin) continue;
  link.addEventListener('click', async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      const response = await fetch(link.href, { credentials: 'omit' });
      if (!response.ok) throw new Error();
      const file = document.createElement('a');
      file.href = URL.createObjectURL(await response.blob());
      file.download = link.download;
      file.click();
      setTimeout(() => URL.revokeObjectURL(file.href), 1000);
    } catch {
      if (link.isConnected) location.assign(link.href);
    }
  });
}
