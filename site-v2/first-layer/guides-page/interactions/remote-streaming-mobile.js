const find = selector => body.querySelector(selector);
const board = find('#daily-remote');
if (!board) return;
const [stream, input, backup, files, phone] = ['stream-blackout', 'input-hotkeys', 'backup-wake', 'file-clipboard', 'phone-remote'].map(id => find('#' + id));
const [lagAway, still, display, curtain] = stream.querySelectorAll('details');
const [keys, mouse] = input.querySelectorAll('details');
const [standby, login, unresponsive] = backup.querySelectorAll('.recovery > div');
const [sticky, notice, restart, saving, slow, vpn, pair] = phone.querySelectorAll('details');
const [photos, , clipboard, transfer] = files.querySelectorAll('details');

// 移动当前版本的原文节点，保留本版链接和各节复制稿。
const grid = stream.querySelector('.triage');
const headings = [
  ['在家串流卡，UU 远程却很顺？', '检查笔记本 Wi-Fi 和网络丢帧'],
  ['有声音没画面，或一直连不上桌面？', '先等首帧，再看备用远控'],
  ['进了游戏，鼠标偏了、菜单下沿点不到？', '切换游戏鼠标'],
  ['重启停在登录页，还是整机没反应？', '先分清主机还能不能操作']
];
const [lagHome, black] = Array.from(grid.children, (box, i) => {
  const row = document.createElement('details');
  row.className = 'g5-reference';
  row.innerHTML = `<summary>${headings[i][0]}<span>${headings[i][1]}</span></summary>`;
  row.append(box.querySelector('.act'), box.querySelector('.signal'));
  grid.before(row);
  return row;
});
grid.remove();
lagHome.after(lagAway);
lagHome.insertAdjacentHTML('beforeend', '<p>两端代理已经放行 Tailscale 的 UDP 流量。关闭 Clash Verge 反而会断开 AI 和网页。重连 Wi-Fi 后仍卡，先看<a href="#backup-wake">怎么限时开启备用远控</a>。</p>');
black.after(still, display, curtain);
const halt = stream.querySelector('.g5-reference:last-child .act');
halt.querySelector('a[href="#backup-wake"]').before('强断电会丢未保存内容，正在写的文件可能变成 0 字节。');
const diagrams = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="g5-sky" x1="0" y1="0" x2=".3" y2="1">
    <stop stop-color="#89ccb6"/><stop offset=".54" stop-color="#e0f4dc"/><stop offset="1" stop-color="#f7f4cd"/>
  </linearGradient>
  <linearGradient id="g5-steel" x1="0" y1="0" x2=".25" y2="1">
    <stop stop-color="#edf0ea"/><stop offset=".6" stop-color="#c0cac5"/><stop offset="1" stop-color="#8e9d97"/>
  </linearGradient>
  <linearGradient id="g5-edge"><stop stop-color="#8a9a94"/><stop offset=".16" stop-color="#dde4df"/><stop offset=".8" stop-color="#c7d0cd"/><stop offset="1" stop-color="#788983"/></linearGradient>
  <linearGradient id="g5-case" x1="0" y1="0" x2=".9" y2="1">
    <stop stop-color="#44554e"/><stop offset="1" stop-color="#172923"/>
  </linearGradient>
  <radialGradient id="g5-shadow"><stop stop-color="#122c23" stop-opacity=".26"/><stop offset="1" stop-color="#123529" stop-opacity="0"/></radialGradient>
  <g id="g5-mountains">
    <path fill="url(#g5-sky)" d="M0 0H160V90H0z"/>
    <circle cx="116" cy="26" r="12" fill="#ffffec"/>
    <path fill="#97cabc" d="m0 31 34 9 9-4 15 6 7-1 13 5 19-3 4-3 21-4 5-3 15-7 18 4v46H0z"/>
    <path fill="#66af96" d="M0 23q9 8 24 10l10 8 22 5 20 9 16-1 12-4 17-3 39-18v61H0z"/>
    <path fill="#277963" d="M0 37q9 0 22 8l15 2 36 12 26-2 16-7 11-1 34-12v53H0z"/>
    <path fill="#d5eed6" d="m53 60 51-3-25 6 29 3 8 5-31-3-37 14-23 1 56-17-15-3z"/>
    <path fill="#175a49" d="m0 55 23 4 19 7 20 2-29 15 63-13 11-6 19-4 34-13v43H0z"/>
    <path fill="#103f36" d="m0 69 25 10 20 3 33-5 10 1 19-7 22-2 31-10v31H0z"/>
    <path fill="none" stroke="#153f36" stroke-width=".85" d="m47 19 4 2 3-3m4-3 2 1 2-2m-30 9 2 1 3-2"/>
  </g>
  <g id="g5-fan">
    <circle r="10.5" fill="#11201d" stroke="#62877a"/><circle r="8.2" fill="#28423b" stroke="#69cc96" stroke-width="1.5"/>
    ${Array.from({length:7},(_,i)=>`<path transform="rotate(${360*i/7})" fill="#719688" d="M0 0q-1-5 5-5l2 3Q4-2 0 0"/>`).join('')}
    <circle r="2.7" fill="#192b24"/>
  </g>
  <clipPath id="g5-phone-clip"><rect x="95" y="6" width="50" height="109" rx="8"/></clipPath>
</defs></svg>`;
const laptop = `
  <ellipse cx="120" cy="121" rx="119" ry="10" fill="url(#g5-shadow)"/>
  <rect x="34" y="9" width="172" height="102" rx="7" fill="#17251f" stroke="#82918c" stroke-width="2"/>
  <circle cx="120" cy="12" r="1" fill="#8fa49b"/>
  <g transform="translate(40 15)"><use href="#g5-mountains"/>
   <g class="g5-stats"><rect x="7" y="7" width="52" height="27" rx="3" fill="#102f25" opacity=".84"/>
    <path stroke="#e5f4e8" d="M12 13h19m2 0h6M12 17h14"/>
    <path d="M12 28h7l4-4 4 2 5-5 3 5 3-3 4 4 3-5 2 2h8" fill="none" stroke="#72f5a7" stroke-width="1.6"/></g>
   <g class="g5-black"><path fill="#14221f" d="M0 0H160V90H0z"/><path fill="#d4e8da" d="M66 41h6l7-6v20l-7-6h-6Z"/>
    <path fill="none" stroke="#d4e8da" stroke-width="2" d="M84 40q5 5 0 10m5-14q9 9 0 18"/></g>
   <path class="g5-pause" stroke="#fff" stroke-width="6" d="M74 35v20m12-20v20"/>
   <g class="g5-cursor"><rect x="42" y="20" width="76" height="52" rx="4" fill="#ebfff5" opacity=".8"/>
    <path stroke="#50876e" stroke-width="4" d="M53 34h39m-39 11h52m-52 11h41"/>
    <path class="g5-tip" d="M86 55l1 23 6-6 6 10 5-3-6-10h9Z" stroke="#fff" stroke-width="1.8" fill="#112e23"/></g>
  </g>
  <path d="M34 108h172l22 11v2q-1 3-8 3H20q-7 0-8-3v-2Z" fill="url(#g5-edge)" stroke="#75867f"/>
  <path d="M34 108h172l22 11H12Z" fill="#dbe2de"/>
  <path d="M46 109h148l10 6H36Z" fill="#56645e"/>
  <path stroke="#adbdb5" d="M41 112h157m-40 0h16" stroke-width=".8"/>
  <path stroke="#bac7c0" stroke-dasharray="1.5 8" d="M45 112h150" stroke-width="5"/>
  <path d="M99 116h42l3 2H96ZM98 119h44l-3 2h-38Z" fill="#82918b"/> `;
const desktop = `
  <ellipse cx="120" cy="121" rx="118" ry="9" fill="url(#g5-shadow)"/>
  <path d="M83 85h23l2 25 21 5v3H60v-3l21-5Z" fill="url(#g5-steel)" stroke="#859490"/>
  <path d="M60 116h69" stroke="#71817a" stroke-width="2"/>
  <rect x="7" y="9" width="175" height="102" rx="5" fill="#182822" transform="scale(1 .9)" stroke="#71877d" stroke-width="2"/>
  <g transform="translate(11 12) scale(1.04 .9)"><use href="#g5-mountains"/>
    <g class="g5-lock" fill="#fff"><circle cx="80" cy="45" r="20" fill="#0b3728" opacity=".74"/>
    <path d="M74 45v-6a6 6 0 1 1 12 0v6" fill="none" stroke="#fff" stroke-width="3"/><rect x="70" y="43" width="20" height="13" rx="2"/></g>
    <path class="g5-off" fill="#132620" d="M0 0H160V90H0z"/>
  </g>
  <path d="M20 115h101l8 7H12Z" fill="#576960" stroke="#7c9187"/>
  <path d="M20 118h101" stroke="#b5c2bc" stroke-width="4" stroke-dasharray="4 1.5"/>
  <ellipse cx="144" cy="119" rx="9" ry="3.5" fill="url(#g5-steel)" stroke="#7e8c84"/>
  <path d="M185 25l15-7 34 2v98l-32 3-17-4Z" fill="url(#g5-case)" stroke="#122921"/>
  <path d="M185 25l18 3 31-8-34-2z" fill="#63766b"/>
  <path d="M203 27l31-7v98l-31 3Z" fill="#24352e" stroke="#677970"/>
  <path d="M188 35v68m4-68v68m4-68v68" stroke="#708079" opacity=".6"/>
  <use href="#g5-fan" x="218" y="47"/><use href="#g5-fan" x="218" y="73"/><use href="#g5-fan" x="218" y="99"/>
  <path d="M212 30l8-1" stroke="#6adca7" stroke-width="2"/>`;
const mobile = `
  <ellipse cx="120" cy="121" rx="61" ry="7.5" fill="url(#g5-shadow)"/>
  <g transform="rotate(7 120 80)"><rect x="91" y="2" width="58" height="117" rx="11" fill="#263830" stroke="#8b9c94" stroke-width="2"/>
  <path stroke="#637269" stroke-width="2" d="M150 32v15m0 6v10"/>
  <g clip-path="url(#g5-phone-clip)"><use href="#g5-mountains" transform="translate(-21 5) scale(1.25)"/>
    <path fill="#fff" opacity=".86" d="M93 74h56v42H93Z"/>
    ${[0,1,2].map(i=>`<rect x="${100+i*14}" y="84" width="11" height="11" rx="3" fill="${['#29745b','#00a650','#99b8a4'][i]}"/>`).join('')}
    <circle cx="120" cy="48" r="17" fill="#123e32" opacity=".65"/>
    <g class="g5-wifi" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"><path d="M109 45q11-11 22 0m-19 4q8-8 16 0m-12 4q4-4 8 0"/><circle cx="120" cy="56.8" r="1" fill="white"/></g>
    <path class="g5-signal" stroke="white" stroke-width="3.5" d="M111 56v-5m6 5V47m6 9V43m6 13V39"/>
  </g><circle cx="120" cy="10" r="2" fill="#17231f"/><path d="M111 111h18" stroke="#34473c" stroke-width="2" stroke-linecap="round"/></g>`;
const hot = letter => `<span class="g5-combo"><kbd>Ctrl</kbd><i>+</i><kbd>Alt</kbd><i>+</i><kbd>Shift</kbd><i>+</i><kbd>${letter}</kbd></span>`;
const devices = [
  ['笔记本', '副驾驶', laptop, [['卡顿、丢帧','lag'],['有声无画','black'],['画面定住','still'],['鼠标出不来','escape'],['点不到菜单','aim'],['粘贴没反应','paste']]],
  ['家里台式机', '主驾驶', desktop, [['停在登录页','login'],['串流断了','standby'],['主屏掉线','display'],['只关实体屏','curtain'],['整机没反应','halt'],['传文件超时','transfer']]],
  ['手机', 'vivo', mobile, [['电脑找不到手机','lost'],['刚重启过手机','restart'],['收不到通知','notice'],['传图太慢','slow'],['回家还走外网','sticky'],['在外串流主机','vpn']]]
];
// 日常入口不占章节编号。保留原五节标题、目录与外部链接。
const day = find('.g5-day');
day.dataset.copySection = '';
const chapters = body.closest('.guide').querySelector('.chapters');
const home = document.createElement('a');
home.href = '#daily-remote';
home.innerHTML = '<span class="number" aria-hidden="true">⌂</span><span>日常远控</span>';
chapters.prepend(home);
const wire = n => `<div class="g5-wire" data-wire="${n}"><b></b><i></i>${n === 2 ? '<i></i>' : ''}<span></span></div>`;
const machine = ([name,role,art],n) => `<button type="button" class="g5-machine" data-machine="${n}">
  <svg viewBox="0 0 240 132" aria-hidden="true">${art}</svg>
  <strong>${name}<small>${role}</small></strong><span></span></button>`;
board.insertAdjacentHTML('afterbegin', `${diagrams}
  <div class="g5-head"><div role="group" aria-label="所在地点">
    <button type="button" data-place="0"><svg viewBox="0 0 24 24"><path d="m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>在家</button>
    <button type="button" data-place="1"><svg viewBox="0 0 24 24"><path d="M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12Z"/><circle cx="12" cy="10" r="3"/></svg>在外</button>
  </div><span class="g5-hint"></span><small>连线示意 · 不检测设备状态</small></div>
  <div class="g5-modes" role="group" aria-label="查阅方式" data-demo>
    <button type="button" data-mode="work">日常工作</button>
    <button type="button" data-mode="issues">按现象排查</button>
  </div>`);
for (const [i, station] of day.querySelectorAll('.g5-station').entries()) {
  station.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 240 132" aria-hidden="true">${devices[i][2]}</svg>`);
}
board.insertAdjacentHTML('beforeend', `<div class="g5-diagnosis" data-demo hidden>
  <div class="g5-map">${devices.map((d,n)=>(n?wire(n):'')+machine(d,n)).join('')}</div>
  <div class="g5-issues" role="group" aria-label="症状"></div>
  <div class="g5-result" aria-live="polite" aria-atomic="true"></div></div>`);
const issues = board.querySelector('.g5-issues'), result = board.querySelector('.g5-result');
const diagnosis = find('.g5-diagnosis');
let away = false, troubleshooting = false, device = 0, target;
const chosen = ['lag','login','lost'];
function answer(id) {
  switch (id) {
    case 'lag': return away
      ? [`笔记本按 ${hot('S')} 看网络丢帧`, '丢帧升高，去 Moonlight 设置 → 视频码率，把 <b>53 Mbps</b> 暂调到 <b>15–25 Mbps</b> 再重连。没丢帧却解码忽快忽慢，先查供电和显卡负载。', '对比重连前后', '延迟和网络丢帧都降下来就好。再按同一组键收起统计，回家调回 53 Mbps。', '为什么外网要降码率', lagAway]
      : [`笔记本按 ${hot('S')} 打开统计`, '如果 Moonlight 卡、UU 远程却很顺，先看笔记本是否连上 <b>5&nbsp;GHz</b>。仍卡或掉回 2.4&nbsp;GHz，断开 Wi-Fi，等 <b>2 秒</b> 再连。', '看这两个数', '延迟回到 <b>4–9&nbsp;ms</b>，网络丢帧 <b>0%</b>。再按一次收起统计。', '重连后还卡怎么办', lagHome];
    case 'black': return ['先等笔记本收到第一帧画面', '接通后最多等 <b>60 秒</b> 收画面。意外断流清理完旧连接，4 秒后自动重试，最多 2 次。按 <kbd>Esc</kbd> 取消。仍黑屏，限时开启备用远控。', '看远程窗口', '还能看到上一帧就选「画面定住」。家里主屏开黑幕不影响串流，别盲按 Ctrl+Win+R。', '怎样启用备用远控', standby];
    case 'still': return [`笔记本按 ${hot('D')} 最小化`, `切回串流窗口。若画面仍卡在同一帧，按 ${hot('Q')} 断开，再连台式机的 <b>Desktop（桌面）</b>。`, '看画面是否继续动', '只重连画面，台式机上的游戏和程序会继续运行。仍定格就换备用远控。', '为什么切换桌面后会定格', still];
    case 'escape': return [`笔记本按 ${hot('Z')} 释放键鼠`, '点回 Moonlight 窗口再按一次，就把键鼠交回台式机。若按 Win 仍弹出笔记本的开始菜单，切到全屏再试。', '鼠标能移出串流窗口', 'Z 管键鼠交给哪台电脑。鼠标能动却点不到游戏菜单下沿，选「点不到菜单」。', '按键发错电脑怎么办', keys];
    case 'aim': return [`笔记本按 ${hot('M')} 切换鼠标模式`, '先松开鼠标按键，让串流窗口获得焦点。自动切换仍不对才按这组键，在游戏相对移动和桌面坐标间切换。', '试点游戏菜单最下沿', '能点中就停。再按同一组键可切回，退游戏或回桌面自动恢复，无需改灵敏度。', '自动切换的两个条件', mouse];
    case 'paste': return [`笔记本按 ${hot('V')} 键入文字`, '在笔记本复制一段文字，先点准远端输入框，再按这组键。图片和文件走另一条路，右键文件用 Tailscale 发送。', '看台式机的输入框', '文字会直接打进去。单条超过 100 KB 的文字会跳过自动同步。', '哪些内容能自动同步', clipboard];
    case 'login': return ['先让台式机进入 Windows 桌面', '主机在线时，用笔记本或手机到 <b>授权与状态 → Windows → 解锁</b>，输入 6 位动态码。' + (away ? '登录页还没就绪就稍后再试。' : '人在电脑旁，也可用手机 PulseUnlock 自动解锁。'), '看到「Windows 已解锁」', '这时再从笔记本连 Moonlight。Sunshine 需要进入桌面后才能串流。', '核对登录页和备用办法', login];
    case 'standby': return ['台式机还在线，先限时开备用远控', '在手机或笔记本的 <b>授权与状态 → 备用远控</b> 选时长，默认 2 小时。确认服务在运行，再从笔记本连 UU 远程或 ToDesk。', '能操作桌面就不用重启', '弱网先试 UU 远程。用完在已配对设备点「停用」，4 秒内点「确认停用」。到期或重启也会自动停。', '核对时长和启用步骤', standby];
    case 'display': return ['先看笔记本上的远程画面', 'Windows 确认主屏离线、备用屏可用时，台式机的 Sunshine 会自动改抓 <b>2880 × 1800 HDR</b> 备用虚拟屏。不要盲改分辨率和缩放。', '画面能动就不用换屏', '刚有显卡故障时，至少连续 15 分钟没有新故障才恢复主动换屏。断开重连仍会重新选屏。', '主屏断开后怎么接替', display];
    case 'curtain': return ['在台式机桌面打开「主屏息屏切换」', '远程画面正常时，在台式机开始菜单点这项，或确认台式机已接管键盘后按 <kbd>Ctrl+Win+R</kbd>。只想恢复远程黑屏时别按。', '看顶部一闪而过的白卡', '绿点表示实体主屏变黑，远程画面保留。再按一次显示灰点，实体屏亮回。', '分清两种黑屏', curtain];
    case 'halt': return ['先分清是串流停了，还是整机没反应', '试用备用远控看桌面能否操作。若整机无响应，从卡死起先等约 <b>2 分钟</b>，留时间保存诊断现场，期间没有提示。', '桌面还能动就别断电', '强断电会丢未保存内容。来电开机目标为 Always On，实机待核对。断电后可能得回家按电源键。', '按主机响应情况分辨', unresponsive];
    case 'transfer': return ['先查收件电脑的下载目录', '即使提示超时也先看文件在不在。在台式机看 <b data-download></b>，在笔记本看 <b data-download></b>。', '收到文件就别重发', '没收到再看两台电脑托盘中的 Tailscale 是否都在线。文件夹先压成包再传。', '传不出去怎么办', transfer];
    case 'lost': return away
      ? ['手机没重启过，先查电量和省电模式', '省电模式可能冻结 TailSocks。关掉省电模式，进入微电模式时先插电退出。再开 <b>TailSocks</b>，显示断开就点连接。', '约 1 分钟后再试', '让电脑试取文件。若手机刚重启过，改看「刚重启过手机」。', '排查省电和连接状态', saving]
      : ['先让手机连上家里的 Wi-Fi', '进手机 <b>设置 → 开发者选项 → 无线调试</b>，确认已打开。若跳出授权提示，核对后允许。', '让电脑确认能连上手机', '能收到通知只说明通知通了。文件和剪贴板仍不通，再查无线调试配对。', '重新配对时看哪个端口', pair];
    case 'restart': return [away ? '在外重启后，先换条路传文件' : '回家先连家里的 Wi-Fi', '手机重启会关闭远程调试端口。' + (away ? 'TailSocks 即便在线也无法恢复直连。急用截图先用钉钉或微信文件传输助手。' : '保持无线调试开启，电脑确认局域网已通后，会立即检查并恢复连接。'), '回家再核对文件传输', '电脑能取到手机里的文件才算恢复。单凭收到通知无法判断。', '为什么重启后会断联', restart];
    case 'notice': return ['先查飞书个人群，再查邮件', '实况急件在手机首轮发送失败后会转到飞书。普通件等 <b>30 秒</b> 补发。手机和飞书都没确认，到 <b>120 秒</b> 再补邮件。', '把通知和传件分开看', '在电脑旁，即使无线调试断了，手机仍能通过蓝牙接收通知和撤回。', '查通知补发顺序', notice];
    case 'slow': return away
      ? ['手机先看 TailSocks 有没有绕远路', '实测绕海外中继时，每秒仅 55–177 KB。若代理支持应用访问控制，可让 TailSocks 绕过手机代理，再重连 VPN。', '用 5G 再传同一份文件', '直连实测每秒 500–1800 KB，延迟约 25 ms。换回原代理会恢复原状。', '对照代理菜单和速度', slow]
      : ['在手机上打开 Wi-Fi，连回家里的网络', '蓝牙传 10 MB 约需 1 分半。可直接让电脑 AI 取手机里的图，赶时间就说「走快线」。', '到收件电脑看原图', '手机往电脑传图无需再用聊天软件中转。要从电脑传回手机，看下方保存位置。', '手机图片怎么传', photos];
    case 'sticky': return ['回到电脑旁，连家里的 Wi-Fi', '已经走 TailSocks 时，靠近电脑不会自动切到蓝牙。连家里 Wi-Fi 会切回局域网，否则要等当前连接断开后才会在近处选蓝牙。', '看手机通知栏', '出现「电脑经蓝牙连接中」才是蓝牙。走 TailSocks 时，水冷屏不显示手机电量属正常。', '蓝牙和外网怎么切换', sticky];
    case 'vpn': return ['在外从手机连主机，用官方 Tailscale', '手机在外时打开官方 Tailscale 的 VPN，再用 Artemis 或 Moonlight 连台式机的 <b>Desktop（桌面）</b>。TailSocks 负责电脑连手机，方向相反。', '开关变绿，台式机显示在线', '这会临时顶掉常用代理 VPN。串流结束后关官方 Tailscale，重新打开常用代理 VPN。', '看两种连接的区别', vpn];
  }
}
function draw() {
  const id = chosen[device], selected = devices[device];
  board.dataset.problem = id;
  board.dataset.device = device;
  board.dataset.away = +away;
  const connection = id === 'vpn' ? '官方 Tailscale' : away ? 'TailSocks' : '无线调试';
  const captions = ['Moonlight 接收画面', 'Sunshine 发送画面', id === 'vpn' ? '手机往回连主机' : away ? '5G 或外网 Wi-Fi' : 'Wi-Fi 优先，蓝牙备用'];
  for (const b of board.querySelectorAll('[data-place]')) b.setAttribute('aria-pressed', +b.dataset.place === +away);
  day.hidden = troubleshooting;
  diagnosis.hidden = !troubleshooting;
  for (const b of board.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', (b.dataset.mode === 'issues') === troubleshooting);
  const route = away ? '在外先确认笔记本联网、Tailscale（双机私网）在线。' : '在家同网时优先走局域网。';
  board.querySelector('.g5-hint').innerHTML = troubleshooting ? '点设备，再选症状' :
    route + '台式机须进入桌面，<a href="/computer-access/#cell-win">停在登录页先解锁</a>。';
  if (!troubleshooting) return;
  for (const b of board.querySelectorAll('[data-machine]')) {
    b.setAttribute('aria-pressed', +b.dataset.machine === device);
    b.querySelector('span').textContent = captions[b.dataset.machine];
  }
  const arcs = [[away ? 'Tailscale' : '家中局域网', '串流与传件'], [connection, id === 'vpn' ? '手机连主机' : '文字剪贴板']];
  for (const w of board.querySelectorAll('[data-wire]')) {
    const [network, role] = arcs[w.dataset.wire-1];
    w.querySelector('b').textContent = network;
    w.querySelector('span').textContent = role;
  }
  if (issues.dataset.for !== String(device)) {
    issues.dataset.for = device;
    issues.innerHTML = selected[3].map(([label, key]) => `<button type="button" data-issue="${key}">${label}</button>`).join('');
  }
  for (const b of issues.children) b.setAttribute('aria-pressed', b.dataset.issue === id);
  const [title, action, check, expected, link, destination] = answer(id);
  target = destination;
  result.innerHTML = `<div><strong>${title}</strong><p>${action}</p></div>
    <div><strong><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg>${check}</strong>
    <p>${expected}</p><button type="button" data-jump>${link} <span>↘</span></button></div>`;
  if (id === 'transfer') {
    const paths = files.querySelectorAll('.paths code');
    result.querySelectorAll('[data-download]').forEach((el, i) => { el.textContent = paths[i].textContent; });
  }
}
const back = document.createElement('button');
back.type = 'button';
back.dataset.demo = '';
back.className = 'g5-back';
back.textContent = '↑ 回到刚才的问题';
back.addEventListener('click', () => {
  board.scrollIntoView({block:'start'});
  issues.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  back.parentElement.classList.remove('g5-point');
  back.remove();
});
function daily() {
  troubleshooting = false;
  if (back.isConnected) { back.parentElement.classList.remove('g5-point'); back.remove(); }
  draw();
}
const showHome = () => {
  if (location.hash === '#daily-remote' || location.hash.endsWith('&part=daily-remote')) daily();
};
for (const a of [home, ...body.querySelectorAll('a[href="#daily-remote"]')]) a.addEventListener('click', daily);
for (const a of body.querySelectorAll('a[href="#laptop-alone"]')) {
  a.addEventListener('click', () => { find('#laptop-alone').open = true; });
}
window.addEventListener('hashchange', showHome);
api.onCleanup(() => window.removeEventListener('hashchange', showHome));
board.addEventListener('click', e => {
  if (e.target.closest('a[href="#stream-blackout"]') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    e.preventDefault();
    device = 0;
    chosen[0] = 'black';
    troubleshooting = true;
    draw();
    board.scrollIntoView({block:'start'});
    issues.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    return;
  }
  const b = e.target.closest('button');
  if (!b || b.classList.contains('copy-section')) return;
  if (b.dataset.mode) troubleshooting = b.dataset.mode === 'issues';
  if (b.hasAttribute('data-jump')) {
    if (target.matches('details')) target.open = true;
    target.classList.add('g5-point');
    target.append(back);
    target.scrollIntoView({block:'start'});
    back.focus({preventScroll:true});
    return;
  }
  if (b.dataset.place) away = b.dataset.place === '1';
  if (b.dataset.machine) device = +b.dataset.machine;
  if (b.dataset.issue) {
    chosen[device] = b.dataset.issue;
    if (chosen[device] === 'vpn') away = true;
    if (chosen[device] === 'sticky') away = false;
  }
  if (device === 2 && ((!away && chosen[2] === 'vpn') || (away && chosen[2] === 'sticky'))) chosen[2] = 'lost';
  if (back.isConnected) { back.parentElement.classList.remove('g5-point'); back.remove(); }
  draw();
});
draw();
