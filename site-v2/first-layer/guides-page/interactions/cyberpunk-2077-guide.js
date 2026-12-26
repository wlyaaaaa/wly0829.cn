const $ = (s, root = body) => root.querySelector(s);
const all = (s, root = body) => [...root.querySelectorAll(s)];
const overview = $('#overview'), story = $('#story-missables');
const travel = all('#explore-travel .cp-panel'), leisure = all('#jobs-leisure .cp-panel');
const jobs = all('#jobs-leisure tbody tr'), life = all('#life-combat .cp-panel');
const faq = all('#controls-rescue .cp-faq details');
const boarding = all('#explore-travel details li');
all(':is(#explore-travel, #jobs-leisure, #controls-rescue) .cp-figure img').forEach(img => img.style.aspectRatio = '1440 / 810');

// Keep the published branching advice behind independent, spoiler-free save reminders.
const saveHints = [
  ['第一幕', '《拿货》', '进全食品厂前'],
  ['第一幕', '《偷货》', '到绀碧大厦顶楼时'],
  ['离开绀碧', '车上对话', '做去向选择前'],
  ['第二幕', '《303号房》', '进门前'],
  ['第二幕', '《插管》', '到油田、谈话前'],
  ['往日之影', '《狗咬狗》', '进狗镇前'],
  ['往日之影', '《审判日》', '体育馆连入矩阵前，单独留一格'],
  ['终局', '《夜曲 Op.55 N.1》', '进余烬餐厅前']
];
const subs = all('.cp-sub', story), steps = all('.cp-story-step', story);
$('.cp-lead', story).innerHTML = '在分岔前<strong>新建手动存档</strong>，别覆盖原来那一格。想看另一条路就从这里重来，两条路的奖励不会合到同一份存档里。';
subs[0].textContent = '一、什么时候进狗镇，什么时候收尾';
subs[1].textContent = '二、八处留档提醒';
subs[1].insertAdjacentHTML('afterend', '<p class="g7-note" data-demo>点任务看选择和后果。复制本节只带已展开的剧情。<button type="button" class="g7-link" data-close>收起所有剧透</button></p>');
subs[2].textContent = '三、四组支线别拖太久';
[
  ['第一幕', '进厂前先存', '到绀碧大厦记得搜套房和楼顶，离开时留心车上的对话。'],
  ['第二幕', '《电波》后可去狗镇', '想先拿资料片装备，做完太平洋区巫毒帮线就接《往日之影》。'],
  ['支线收尾', '给五条人物线留时间', '帕南、朱迪、强尼与罗格、克里、瑞弗。《插管》到油田时先存。'],
  ['终局', '赴约前单独留档', '想做的支线先收尾。资料片后续如果遇到手术选择，答应前再单独存一格。']
].forEach(([period, title, tip], i) => {
  steps[i].innerHTML = `<span class="cp-story-badge">${period}</span><h3>${title}</h3><p>${tip}</p>`;
});
const spoilerBox = document.createElement('div');
spoilerBox.className = 'g7-saves';
function reminder([period, title, time], note) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `<details><summary><span>${period}</span><strong>${title}</strong><span>${time}</span><i aria-hidden="true"></i></summary>
    <div class="g7-consequence">${note}</div></details>`;
  return wrapper;
}
const saves = all('tbody tr', story).map((row, i) => {
  const why = i === 2 ? '《再见杰克》的后续取决于车上的选择。想参加葬礼、领纪念物，就留意下面的去向。' : row.cells[1].innerHTML;
  const how = row.cells[2].innerHTML.replace('帮军用科技（洗芯片或不洗）可触发梅瑞德斯后续奖励', '想见到梅瑞德斯的后续剧情，留意军用科技和芯片的处理方式');
  return reminder(saveHints[i], `<p>${why}</p><p>${how}</p>`);
});
spoilerBox.append(...saves);
$('.cp-table-wrap', story).replaceWith(spoilerBox);
const extra = document.createElement('div');
extra.className = 'g7-saves g7-extra';
const choices = $('.cp-split', story);
const timed = spoilerBox.cloneNode(false);
const sideHints = [
  ['H10 公寓', '《快乐在一起》', '第一次聊完就去查线索，别快进时间'],
  ['米契短信', '《飞翔鸟》', '收到短信就去，别先做《举手之劳》'],
  ['帕南线', '《冲破风暴》《举手之劳》', '救援开始后别离开太久'],
  ['太平洋区', '《我爱过山车》', '在《两生花》前去一趟海边']
];
all('.cp-panel:nth-child(2) li', choices).forEach((li, i) => timed.append(reminder(sideHints[i], li.innerHTML)));
choices.before(timed);
timed.insertAdjacentHTML('afterend', '<h3 class="cp-sub">四、路线取舍与装备补领</h3>');
[$('.cp-panel', choices), $('.cp-callout', story)].forEach((panel, i) => {
  const detail = document.createElement('details');
  const title = ['《审判日》两条路各能拿什么', '错过的装备哪些还能补'][i];
  detail.innerHTML = `<summary><strong>${title}</strong><i aria-hidden="true"></i></summary>`;
  $('h3', panel)?.remove();
  detail.append(panel);
  extra.append(detail);
});
choices.replaceWith(extra);
function updateStory() {
  $('[data-close]', story).hidden = !$('.g7-saves details[open]', story);
  const visible = [...steps.map(s => s.innerText), ...all('.g7-saves details', story).map(d => (d.open ? d : $('summary', d)).innerText)];
  story.dataset.copyText = [$('.cp-lead', story).innerText, ...visible].join('\n');
}
story.addEventListener('toggle', updateStory, true);
$('[data-close]', story).onclick = () => all('details[open]', story).forEach(d => d.open = false);
updateStory();

// Each stop points to the matching published instructions, without reading a save file.
const routes = [
  ['逛夜景', 'M3 13a9 9 0 0 0 15 6A10 10 0 0 1 7 5a9 9 0 0 0-4 8M17 3v7m-3-3.5h6', [
    ['绿线地铁', '坐上绿线，等夜之城亮灯', '收到交通卡短信后，第一趟从沃森的原版老站上车。北区新站留到第二趟。', '在地图空白处按[右摇杆]开向导，用[A]选站，再按[右摇杆]确认。搭绿线 D 往市中心，按[X]起身去窗边看夜景。', '首乘指南', boarding[0]],
    ['小溪渡轮', '在水面上回望天际线', '去小溪环路码头，按[X]登船。快传只认已开放的快传点，别对着渡轮图标按住 A。', '按[A]靠栏杆看水面，按[B]转身。想在下一站下船，提前按[Y]。', '乘船按键', boarding[2]],
    ['屋顶酒吧', '飞上宪章山的屋顶', '酒吧没有步行入口。先在「虚拟车行」买浮空车，步行时长按[十字键右]选车，短按召车。', '用[X]升空，飞到停机坪上方再按[A]下降。想拍下夜景，同时按下两支摇杆。', '空中交通', travel[1]]
  ]],
  ['过日子', 'M3 10l9-7 9 7v10H3zM9 20v-7h6v7', [
    ['公寓早餐', '从一顿热饭开始', '去食品店挑食材，带回公寓按[X]做菜。想换口味，就在电脑的 CHEF 里翻翻 30 道食谱。', '按住[Y]叫出生活轮盘，用[LB]或[RB]翻页，看今天还缺什么。', '居家操作', life[0]],
    ['街头篮球', '傍晚去街角投篮', '地图筛选「街头游戏」，找个篮球场。想换场地打台球，去野狼酒吧找 8 球台。', '走路时地图收起来了，按住[LB]扫描就能看见。', '球类与街机', leisure[0]],
    ['深夜黑胶', '带一张唱片回家', '日本街拉面店旁有 27 张黑胶可挑，每张 500 币。', '回到公寓，在唱机前按[X]放歌。想看今晚的天际线，按下双摇杆，换到无人机镜头。', '唱片与收藏', leisure[1]]
  ]],
  ['接一单', 'M3 7h18v13H3zM8 7V4h8v3M3 12h18M12 11v3', [
    ['开出租', '去快传点，接一趟客', '在快传点叫出租车，连按两次[X]。只想坐后排看风景，可以另叫战斗出租车。', '自己开车时，按住[LB]再点[十字键下]点火。限时工作一次只接一份。', '出租与送货', jobs[2]],
    ['急救出勤', '去小唐人街找招募员', '到医疗中心找创伤小组的招募员，再上楼顶登机。想走地面急救，就发「911 急救」短信。', '长按[十字键下]打开短信。每跑完一单地面急救，都要发「恢复接单」。', '急救入口', jobs[3]],
    ['街头巡逻', '换上警服，等一通呼叫', '先结束手上的限时工作。打开「暂停 → 模组 → NCPD 第一响应」。', '来单时按住[RB]，点[十字键左]接单，点[十字键右]拒绝。', '执勤入口', jobs[4]]
  ]],
  ['试身手', 'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 12h.1', [
    ['换流派', '先选主力，再配副手', '技术能力中路 3 级升满，才能开共享容量的第二槽。角色页按[A]洗点，全洗前先卸第二槽。', '想潜入，扫描时按[左摇杆]开超频。想近战，退出扫描再短按[LB + RB]开斯安威斯坦。', '双系统配法', $('#life-combat .cp-viz-card:nth-child(2)')],
    ['竞技场', '声望到 10，再进竞技场', '在游戏电脑打开 enemyarena.nc，选天梯或无尽模式。', '先正常离场，再存档。想换套打法，回角色页按[A]洗点，全洗前先卸第二槽。', '竞技场入口', leisure[1]],
    ['活捉悬赏', '先算好注册的代价', '声望到 3，还要准备 5,000 币。在游戏电脑打开 blackledger.net 注册猎人，注册后帮派会报复。', '打晕目标，放进后备箱。亲自送到交付点可省 35% 抽成。别和限时工作一起接。', '注册与交付', $('#jobs-leisure details')]
  ]],
  ['推剧情', 'M5 4h10a4 4 0 0 1 0 8H9a4 4 0 0 0 0 8h10M16 17l3 3-3 3', [
    ['第一幕', '去全食品厂之前', '《拿货》进厂前，先新建一个手动存档。《偷货》到了绀碧大厦顶楼，再留一格。', '记不清进度，先对照任务名。复制给 AI 只会复制文字，问的时候附上任务名或截图。', '留档时机', saves[0]],
    ['进狗镇', '《电波》后再去狗镇', '做完太平洋区巫毒帮线，可以接《往日之影》。《狗咬狗》进狗镇前单独存一格，开头别中途离开。', '到《审判日》，在体育馆连入矩阵之前再单独留档。想看两条路线，保留分岔前的那一格。', '狗镇留档', saves[5]],
    ['去余烬', '进余烬之前，再看一次任务栏', '想做的资料片任务和人物支线先收尾。《夜曲 Op.55 N.1》进餐厅前再存一格。', '碰到手术选择，答应前另存。要看选项会带来什么后果，再点开对应任务。', '终局留档', saves[7]]
  ]]
];
const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const nav = document.createElement('div');
nav.className = 'g7-tour';
nav.innerHTML = `<div class="g7-moods" role="group" aria-label="选择游玩路线">
  <strong>今晚想做什么？</strong>
  ${routes.map(([name,path], i) => `<button data-mood="${i}">${icon(path)}${name}</button>`).join('')}
  <button class="g7-link" data-pad>手柄速查 ${icon('M5 12h14m-6-6 6 6-6 6')}</button></div>
  <div class="g7-atlas">
    <div class="g7-scene" role="group" aria-label="点图中站名换一站">
      <div class="g7-postcard"></div>
      <div class="g7-spots">${[0,1,2].map(i => `<button data-stop="${i}"><b>0${i+1}</b><span></span></button>`).join('')}</div>
    </div>
    <div class="g7-guide">
      <div aria-live="polite" aria-atomic="true" class="g7-info"></div>
      <div class="g7-actions"><button class="g7-link" data-read></button><button data-next></button></div>
    </div>
  </div>`;
const quick = $('.cp-rescue', overview);
quick.innerHTML = `<span class="cp-rescue-title">临时卡住了？</span>
  <button data-help="0">小地图消失 <kbd class="cp-kbd">按住 LB</kbd></button>
  <button data-help="1">点火 <kbd class="cp-kbd">按住 LB 再点下</kbd> 维修 <kbd class="cp-kbd">RB + A</kbd></button>
  <button data-help="2">画面发暗、走路晃 <kbd class="cp-kbd">按住 Y</kbd></button>`;
const spec = document.createElement('p');
spec.className = 'g7-spec';
spec.textContent = '《往日之影》2.51 · 351 项模组 · 飞智八爪鱼 5 手柄 · 4K 路径追踪与原生 HDR10 实测 70.7 FPS';
spec.insertAdjacentHTML('beforeend', '<span data-demo>复制本节会带上当前站点和按键，不会读取游戏存档。</span>');
overview.replaceChildren($('h2', overview), nav, quick, spec);
let current = 0, index = 0;
const moods = all('[data-mood]', nav), spots = all('[data-stop]', nav);
const fmt = s => s.replace(/\[(.*?)\]/g, '<kbd class="cp-kbd">$1</kbd>');
function choose(i) {
  index = i;
  body.dataset.g7Route = current;
  body.dataset.g7Stop = index;
  const [name,,stops] = routes[current], [place, title, start, move, label] = stops[i];
  const next = stops[(i + 1) % stops.length];
  spots.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  $('.g7-info').innerHTML = `<div class="g7-stopno">${name}　/　0${i+1}　${place}</div>
    <h3>${title}</h3><p>${fmt(start)}</p><p>${fmt(move)}</p>`;
  $('[data-read]', nav).innerHTML = label + icon('M6 18 18 6M7 6h11v11');
  const action = i === stops.length - 1 ? '重看' : current === 2 ? '另看' : '下一站';
  $('[data-next]', nav).innerHTML = `${action} · ${next[0]} ${icon('M5 12h14m-6-6 6 6-6 6')}`;
  overview.dataset.copyText = [spec.firstChild.data, '当前查看的路线（非存档进度）', name + ' · ' + stops.map(s => s[0]).join(' → '),
    place + '　' + title, start, move, '小地图消失按住 LB 扫描。点火按住 LB 再点十字键下，维修同时按 RB 和 A。画面发暗或走路晃，按住 Y 查状态。'].join('\n').replace(/[\[\]]/g, '');
}
function switchMood(i, station = 0) {
  current = i;
  const [,,stops] = routes[i];
  moods.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  $('.g7-scene').dataset.scene = i;
  $('.g7-scene').toggleAttribute('data-pin', i < 3);
  spots.forEach((b, j) => $('span', b).textContent = stops[j][0]);
  choose(station);
}
const back = document.createElement('button');
const pad = $('#controls-rescue .cp-figure');
const targets = new Set([...routes.flatMap(r => r[2].map(stop => stop[5])), ...faq.slice(0, 3), pad]);
[...targets].forEach((target, i) => target.id ||= 'g7-point-' + i);
back.className = 'g7-link g7-return';
back.dataset.demo = '';
back.textContent = '返回刚才的路线';
back.onclick = () => { back.remove(); api.go(7, 'overview'); spots[index].focus({preventScroll:true}); };
function read(target) {
  const disclosure = target.closest('details');
  if (disclosure) disclosure.open = true;
  const container = target.matches('tr') ? target.cells[0] : target;
  if (target === pad) container.prepend(back);
  else container.append(back);
  api.go(7, target.id);
  back.focus({preventScroll:true});
}
moods.forEach((b, i) => b.onclick = () => switchMood(i));
spots.forEach((b, i) => b.onclick = () => choose(i));
$('.g7-scene').onclick = event => {
  if (event.target.closest('button')) return;
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
  choose(current === 0 ? (x < .35 ? 0 : x > .71 && y < .56 ? 2 : 1) : Math.min(2, Math.floor(x * 3)));
};
all('[data-help]', quick).forEach((b, i) => b.onclick = () => read(faq[i]));
$('[data-pad]', nav).onclick = () => read(pad);
$('[data-read]', nav).onclick = () => read(routes[current][2][index][5]);
$('[data-next]', nav).onclick = () => choose((index + 1) % spots.length);
switchMood(Number(body.dataset.g7Route || 0), Number(body.dataset.g7Stop || 0));
