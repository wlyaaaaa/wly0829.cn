const core = body.querySelector('#core-exports')
const cards = [...core.querySelectorAll('.mep-card')]
const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const read = el => escapeText(el.textContent)
const shapes = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2.5 2.5L16 13"/>',
  wallet: '<path d="M20 9V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2M4 6l11-4 1 3"/><rect x="13" y="10" width="9" height="5.5" rx="2"/><path d="M16 12.7h.5"/>',
  chat: '<path d="M19 11c0-4.4-4.2-7.5-8.6-7.5S2 6.3 2 10.6a6.7 6.7 0 0 0 3 5.3l-.5 3.2 4-1.8a8 8 0 0 0 2 .2"/><path d="M22 15.4a5.3 5.3 0 0 1-2 4l.5 2.3-3-1.3c-3 .6-7.1-.8-7.1-5s4.1-5.8 6.9-5.3c2.6.4 4.7 2.5 4.7 5.3Z"/>',
  bank: '<path d="M2 9h20L12 3 2 9Zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-7-7Zm0 0v7h7M8 13h8m-8 4h6"/>',
  key: '<path d="M10 14a6 6 0 1 1 2 2l-3 3H6v3H2v-4Z"/><circle cx="16.5" cy="7.5" r="1"/>',
  more: '<path d="m9 5 7 7-7 7"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  go: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  eye: '<path d="M2 12c5-9 15-9 20 0-5 9-15 9-20 0Z"/><circle cx="12" cy="12" r="3"/>'
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`
const sources = [
  {
    symbol: 'wallet', avoid: '别选「用于材料证明」', wrong: '用于材料证明',
    file: '邮箱收 ZIP，解压取 CSV', code: '6 位解压码在「支付宝 → 消息 → 服务消息」',
    receipt: '收不到就查垃圾邮件，搜索支付宝官方邮件。',
    tips: ['从支付宝「我的」进账单。', '进账单列表，找右上角的「···」。', '点右上角的「···」展开菜单。', '进「开具交易流水证明」，再向下滑到用途选项。', '向下滑到用途，选个人对账才能拿到 CSV 表格。']
  },
  {
    symbol: 'chat', avoid: '别选「用做证明材料」', wrong: '用做证明材料',
    file: '优先直接下载 XLSX 到手机', code: '加密包的解压码在「微信支付」服务号消息里',
    receipt: '邮件链接限 24 小时。过期后回「下载账单」重申同一段日期。',
    tips: ['打开微信，从「我」进入服务。', '进入服务后，找「钱包」。', '从钱包进入账单。', '退回账单列表，滑到页顶。', '右上角没写「常见问题」，就点「···」或去「客服中心」找「下载账单」。', '点「下载账单」，再选用途。', '选个人对账拿 XLSX。只能发邮件时，收到链接后 24 小时内下载。']
  },
  {
    symbol: 'bank', avoid: '勾选「显示交易对手」和「显示摘要」',
    file: '邮箱收加密 PDF', code: '等「已发送」，再到「流水打印 → 申请记录」取码',
    receipt: '按申请时间配对文件和码。「处理中」先等，别重复申请。',
    tips: ['也可从「我的 → 收支明细 → 右上角 ··· → 打印流水」进入。', '选要对账的储蓄卡。关联的活期现金理财进出也在这份流水里。', '有这两项就都勾上，方便匹配支付记录。', '核对收件地址。提交时需要刷脸或输入取款密码。']
  }
].map((item, i) => {
  const card = cards[i]
  if (api.owner) {
    const [, file, code] = card.querySelectorAll('.mep-band span')
    item.file = read(file)
    item.code = read(code)
    item.avoid = read(card.querySelector('.mep-avoid'))
  }
  return {...item, name: read(card.querySelector('h3')), path: [...card.querySelectorAll('.mep-flow span')].map(read)}
})

const stage = document.createElement('div')
stage.className = 'g6-stage'
stage.dataset.demo = ''
stage.innerHTML = `
  <div class="g6-period">${icon('calendar')}</div>
  <div class="g6-board">
    <div class="g6-routes">${sources.map((s, i) => `
      <div class="g6-row" data-source="${i}">
        <div class="g6-name">
          <h3><button type="button" data-step="0" title="从第一步看${s.name}的导出路径">${icon(s.symbol)}${s.name}</button></h3>
          <span>${s.avoid}</span>
        </div>
        <div class="g6-path">${s.path.map((label, n) => `
          <span>${n ? icon('go') : ''}<button type="button" data-step="${n}">${label}</button></span>`).join('')}
        </div>
        <button type="button" class="g6-end" data-step="${s.path.length}" title="看${s.name}的文件和取码位置">
          <span>${icon('file')}<strong>${s.file}</strong></span><span>${icon('key')}${s.code}</span>
        </button>
        ${i === 1 ? '<div class="g6-sub">只支持邮箱投递时，收到链接后 24 小时内下载。</div>' : ''}
        ${i === 2 ? '<div class="g6-sub"><span>需刷脸或输入取款密码。</span><span>备用入口　我的 → 收支明细 → 右上角「···」→ 打印流水</span></div>' : ''}
      </div>`).join('')}
    </div>
    <div class="g6-demo">
      <div class="g6-invite">手机示意 · 点路径切换步骤</div>
      <div class="g6-phone">
        <div class="g6-top"></div><div class="g6-meter" aria-hidden="true"></div>
        <div class="g6-screen" aria-live="polite"></div>
      </div>
      <div class="g6-controls">
        <button type="button" data-move="prev">${icon('more')}上一步</button>
        <button type="button" data-move="next"></button>
      </div>
    </div>
  </div>`
const rows = [...stage.querySelectorAll('.g6-row')]
const tip = core.querySelector('.mep-tip')
stage.querySelector('.g6-period').append(...tip.childNodes)
if (api.owner) {
  // 本人稿的收件说明、附注和截图要求只从已挂载的当版正文读取。
  rows.forEach((row, i) => {
    const card = cards[i]
    row.querySelector('.g6-name h3').after(card.querySelector('.mep-when'))
    row.querySelector('.g6-sub')?.remove()
    const extra = document.createElement('div')
    extra.className = 'g6-sub'
    extra.append(...card.querySelectorAll('.mep-band span:nth-child(n+4), .mep-note'))
    if (extra.childNodes.length) row.append(extra)
  })
}
tip.replaceWith(stage)
cards.forEach(el => el.remove())
const prev = stage.querySelector('[data-move="prev"]')
const next = stage.querySelector('[data-move="next"]')
const screen = stage.querySelector('.g6-screen')
let app = 0, step = sources[0].path.length - 1, wrong = false
function show() {
  const s = sources[app], size = s.path.length
  const end = step === size, last = step === size - 1
  const title = end ? '文件与取码' : (step ? s.path[step - 1] : '从这里开始')
  const choice = last && s.wrong
  const corner = (app === 0 && step === 2) || (app === 1 && step === 4)
  const search = app === 2 && step === 0
  const label = search ? icon('search') + '流水打印' : corner && !app ? '···' : s.path[step]
  for (const [i, row] of rows.entries()) {
    row.classList.toggle('g6-selected', i === app)
    for (const b of row.querySelectorAll('.g6-path button, .g6-end'))
      b.setAttribute('aria-pressed', i === app && +b.dataset.step === step)
  }
  stage.querySelector('.g6-top').innerHTML = `<b>${s.name}</b><span>${end ? '收件' : (step + 1) + ' / ' + size}</span>`
  stage.querySelector('.g6-meter').style.setProperty('--progress', Math.min(1, (step + 1) / size) * 100 + '%')
  const note = wrong ? '这是盖章 PDF，不能自动导表。请改选「用于个人对账」。'
    : end ? s.receipt : s.tips[step]
  screen.innerHTML = `<div class="g6-display${corner ? ' g6-corner' : ''}">
    <strong>${search ? '顶部搜索' : title}</strong>
    ${end ? `<div class="g6-paper">${icon('file')}${s.file}</div><div class="g6-paper">${icon('key')}${s.code}</div>` : `
      <button type="button" aria-label="${s.path[step]}" class="g6-target" data-move="tap">${label}${corner || search ? '' : icon(choice ? 'check' : 'more')}</button>
      ${corner ? '<div class="g6-stubs" aria-hidden="true"></div>' : ''}
      ${app === 2 && step === 2 ? '<div class="g6-columns">' + icon('check') + '显示交易对手<br>' + icon('check') + '显示摘要</div>' : ''}
      ${choice ? `<button type="button" data-move="mistake" aria-pressed="${wrong}">${s.wrong}<i></i></button>`
        : `<span class="g6-after">接下来 · ${last ? '文件与取码' : s.path[step + 1]}</span>`}`}
    <span class="g6-nudge">${note}</span>
  </div>`
  prev.disabled = step === 0
  next.innerHTML = (end ? '从头看' : wrong ? '改选用途' : last ? '看文件' : '下一步') + icon('more')
}
stage.addEventListener('click', event => {
  const b = event.target.closest('button')
  if (!b) return
  const command = b.dataset.move
  if (b.hasAttribute('data-step')) {
    app = +b.closest('[data-source]').dataset.source
    step = +b.dataset.step
  } else if (command === 'prev') step--
  else if (command === 'tap' || (command === 'next' && !wrong)) step = (step + 1) % (sources[app].path.length + 1)
  wrong = command === 'mistake'
  show()
  if (command === 'tap' || wrong) (screen.querySelector(wrong ? '[data-move="mistake"]' : '.g6-target') || next).focus({preventScroll: true})
})
show()

const shots = body.querySelector('#balance-screenshots')
shots.querySelector('.mep-tip').append('下面可切换情形，看看漏了哪一项。')
const examples = [
  {
    fields: ['总资产', '活期 / 现金理财'],
    cases: [
      ['总览同屏', '总资产和活期或现金理财子账户要在同一张图里。', '留在总览，别点进拆开的子页。'],
      ['顶部滑出', '少了总资产。', '回到总览往上翻，让总资产和子账户一起露出来。', 0]
    ]
  }, {
    fields: ['账户总额', '可用现金', '各持仓股数'],
    cases: [
      ['股数可见'],
      ['股数在右侧', '少了股数这一列。', '横向滑到股票名和股数同框，再向下截其余持仓。', 2]
    ]
  }, {
    fields: ['本月待还', '下月应还', '可用额度'],
    cases: [
      ['本月未还清', '还款日前截，三项要同框。', '关掉或滑开顶部活动浮层，别让它挡住金额。'],
      ['本月已还清', '还款日前只需截下月应还和可用额度。', '下月应还和本月剩余欠款要分开看。']
    ]
  }, {
    fields: ['全部待还', '下期应还', '还款日'],
    cases: [
      ['仅新增消费', '白条首页截清这三项就够。', '新分期或提前还款还要补截「分期详情」。'],
      ['新分期或提前还款', '截完首页三项，再补一张「分期详情」长图。', '要看清每期金额和剩余期数，截到最后一期。'],
      ['无变化', '这次可以跳过。', '没有新增消费、新分期或提前还款，就不用截白条。']
    ]
  }
]
shots.querySelector('.mep-grid').classList.add('g6-shots')
shots.querySelectorAll('.mep-shot').forEach((card, i) => {
  const original = card.querySelector('.mep-phone')
  if (api.owner) examples[i].fields = [...original.querySelectorAll('.mep-field + text')]
    .flatMap(el => i === 2 ? read(el).split(/\s*\/\s*/) : read(el))
  const {cases, fields} = examples[i]
  const phone = document.createElement('div')
  const title = read(original.querySelector('.mep-display'))
  phone.className = 'g6-sample g6-phone'
  phone.dataset.demo = ''
  phone.innerHTML = `<div class="g6-top"><b>${title}</b><button type="button">${icon('eye')}</button></div><div class="g6-fields"></div>`
  original.replaceWith(phone)
  const switcher = document.createElement('div')
  switcher.className = 'g6-choices'
  switcher.dataset.demo = ''
  switcher.innerHTML = cases.map(([name]) => `<button type="button">${name}</button>`).join('')
  const message = card.querySelector('.mep-check')
  const note = card.querySelector('.mep-note')
  if (api.owner || cases[0].length === 1) cases[0] = [cases[0][0], message.textContent, note.textContent]
  message.before(switcher)
  message.setAttribute('aria-live', 'polite')
  const eye = phone.querySelector('button')
  const choices = [...switcher.children]
  let scenario = 0, hidden = false
  function draw() {
    const [,check,more,missing] = cases[scenario]
    const skip = i === 3 && scenario === 2
    choices.forEach((b, n) => b.setAttribute('aria-pressed', n === scenario))
    eye.hidden = skip
    eye.setAttribute('aria-pressed', hidden)
    eye.title = hidden ? '在示意图上恢复显示' : '试试隐藏金额'
    eye.setAttribute('aria-label', eye.title)
    const lines = fields.map((f, n) => {
      if (i === 2 && scenario === 1 && !n) return ''
      const mark = n === missing ? '缺' : hidden ? '****' : icon('check')
      return `<div class="g6-field${n === missing ? ' g6-missing' : ''}">${f}<span>${mark}</span></div>`
    }).join('')
    phone.querySelector('.g6-fields').innerHTML = skip ? '<b>这次不用截</b>' : lines +
      (i === 3 && scenario === 1 ? '<b>＋ 分期详情长图</b>' : '')
    message.textContent = hidden ? '星号挡住了数字，截图得重来。' : check
    message.classList.toggle('g6-retry', hidden || missing !== undefined)
    note.textContent = hidden ? '点金额旁的「小眼睛」，等数字全部显示再截。' : more
  }
  eye.onclick = () => { hidden = !hidden; draw() }
  choices.forEach((b, n) => { b.onclick = () => { scenario = n; hidden = false; draw() } })
  draw()
})

const sequence = document.createElement('figure')
sequence.className = 'mep-card g6-shots g6-stitch'
sequence.dataset.demo = ''
const stockHead = '<div class="g6-column-head">股票<span>股数</span></div>'
const sameRow = '<div class="g6-overlap">乙<span>20 股</span></div>'
const [total, cash] = examples[1].fields
sequence.innerHTML = `
  <figcaption>
    <strong>持仓一屏截不完</strong>
    <div class="g6-choices" role="group" aria-label="对比两种截法">
      <button type="button">截全了</button><button type="button">漏了一只</button>
    </div>
  </figcaption>
  <div class="g6-spread">
    <div class="g6-phone g6-sample g6-cut">
      <b>第 1 张</b>
      <div>${total}<span>可见</span></div>
      <div>${cash}<span>可见</span></div>
      ${stockHead}<div>甲<span>10 股</span></div>${sameRow}
      <small class="g6-hole" aria-hidden="true">漏了乙</small>
    </div>
    <div class="g6-phone g6-sample g6-cut">
      <b>第 2 张</b>
      ${stockHead}${sameRow}<div>丙<span>30 股</span></div>
    </div>
    <div class="g6-result" aria-live="polite" aria-atomic="true">
      <small>示例持仓按甲、乙、丙排列</small>
      <strong></strong><p></p>
    </div>
  </div>`
const modes = [...sequence.querySelectorAll('button')]
function compareShots(missing) {
  sequence.classList.toggle('g6-gap', missing)
  modes.forEach((button, i) => button.setAttribute('aria-pressed', i === Number(missing)))
  sequence.querySelector('.g6-result strong').textContent = missing
    ? '从甲跳到丙，漏了乙。' : '接着上张最后一行，截到最后一只。'
  sequence.querySelector('.g6-result p').textContent = missing
    ? '回到甲那一行，补截到丙。要是还得分屏，下一张就从乙开始。'
    : '两张都有「乙 20 股」，只算一只。最后一张能看清丙和它的股数，才算截全。'
}
modes.forEach((button, i) => { button.onclick = () => compareShots(i === 1) })
compareShots(false)
shots.querySelector('.mep-grid').after(sequence)
