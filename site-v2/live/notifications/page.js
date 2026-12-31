(() => {
  'use strict';
  const U=window.LiveUI,L=window.LiveLight,V=window.LiveViz,$=id=>document.getElementById(id),{esc}=U;
  U.date = window.LiveChart.date;
  const params=new URLSearchParams(location.search),fixture=params.has('fixture'),resource='notifications/deliveries',sync=window.LiveChart.sync();
  const stamp=t=>t&&typeof t==='object'?t:t?`${isSameDay(t,Date.now())?'':showDay(t)+' '}${U.time(t)}`:(U.offline?.()?'':U.collectionText()),at=r=>r.at||r.started_at||r.queued_at;
  const HOUR=3600000, DAY=24*HOUR;
  const parse=t=>typeof t==='string'?Date.parse(t):NaN;
  const beijingDay=t=>new Date(t+8*HOUR).toISOString().slice(0,10),toMs=t=>typeof t==='number'?t:parse(t),isSameDay=(a,b)=>{const x=toMs(a),y=toMs(b);return Number.isFinite(x)&&Number.isFinite(y)?beijingDay(x)===beijingDay(y):U.date(a)===U.date(b);},showDay=t=>{const n=toMs(t);if(!Number.isFinite(n))return U.date(t);const d=beijingDay(n);return d.slice(0,4)===beijingDay(Date.now()).slice(0,4)?d.slice(5):d;};
  function interval(from,to){
    if(!hasWindow({from,to}))return '';
    const start=beijingDay(parse(from)),end=beijingDay(parse(to)),year=beijingDay(Date.now()).slice(0,4),display=d=>start.slice(0,4)===end.slice(0,4)&&d.slice(0,4)===year?d.slice(5):d;
    return `${display(start)} ${U.time(from)}–${start===end?'':display(end)+' '}${U.time(to)}`;
  }
  const combine=values=>values.find(v=>v&&typeof v==='object')||values.filter(Boolean).join(' · ');
  const lower=(o,key)=>[o,o?.[key]].some(v=>v?.lower_bound===true||v?.at_least===true||v?.isPartial===true)||o?.q==='partial'&&(!Array.isArray(o.partial)||o.partial.includes(key));
  const countText=(o,key,n)=>n==null?(U.offline?.()?'':U.collectionText('',o)):`${lower(o,key)?'至少 ':''}${n}`;
  // 到没到：手机、飞书机器人或 Gmail 确认接收，算到了；没有回执时，按派送记录区分排队、未开始、失败和结果未确认。
  function kindOf(r){
    if(r.status==='sent'||r.status==='failed')return r.status;
    if(r.status!=='not_started')return 'unsure';
    if(r.error_code==='delivery_error')return r.error_detail_code==='effect_unknown'?'unsure':'failed';
    if(r.started_at)return 'unsure';
    return r.queued_at&&!r.at&&!r.error_code?'queued':'not_started';
  }
  const stateWords={sent:'到了',failed:'派送失败',not_started:'未开始',queued:'还在排队',unsure:'还没确认到没到'};
  const stateWord=r=>r.status==='not_started'&&(r.error_code==='start'||r.error_code==='feishu_start_failed')?'启动失败':typeof r.status==='object'&&r.status?r.status:stateWords[kindOf(r)];
  const isMail=r=>['mail','email'].includes(r.channel),isFeishu=r=>r.channel==='feishu';
  const classNames={ai_wait:'AI 等你回答',ai_done:'AI 回复了',done:'做完了',ai_stopped:'AI 停了',need_you:'要你做的事',know:'要你知道的事',later:'你放着的事',urgent:'大问题',
    report_question:'汇报页出题',report_update:'汇报页更新',notice:'AI 留言',notice_keep:'AI 留言',notice_urgent:'急事',undelivered:'之前没送到的提醒'};
  const you=()=>U.you(viewer);
  const className=r=>{const list=[].concat(r.class??[]).map(c=>classNames[c]).filter(Boolean);return [...new Set(list)].map(v=>viewer==='owner'?v:v.replace(/你/g,'本人')).join('、');};
  const routeNames={lan:'局域网',cloud:'云端',tailscale:'Tailscale',direct:'直连',bluetooth:'蓝牙',bluetooth_direct:'蓝牙直通'};
  const channel=r=>isMail(r)?'邮件':r.channel==='phone'?'手机':isFeishu(r)?'飞书':r.channel_label||r.channel_name||r.channel||'';
  const way=r=>{
    if(r.route&&typeof r.route==='object')return r.route;
    if(r.channel!=='phone')return channel(r);
    const road=routeNames[r.route]||(typeof r.route==='string'?r.route:'');
    return road?`手机（经${road}）`:'手机';
  };
  // 卡在哪一步、为什么：前半句是哪一步，冒号后是原因。
  function stuck(r){
    const k=kindOf(r),mail=isMail(r),feishu=isFeishu(r),e=feishu&&/^feishu_/.test(r.error_detail_code)?r.error_detail_code:r.error_code;
    if(k==='sent')return '';
    if(k==='queued')return '已入队，还没开始发送';
    if(k==='failed'&&e==='delivery_error')return detailWords[r.error_detail_code]||'发送程序报告投递出错';
    if(k==='not_started')return e==='start'||e==='feishu_start_failed'?`没开始发：${feishu?'飞书发送程序':'发信程序'}没启动起来`:'没有开始发送的记录';
    const step=mail?'卡在交给 Gmail 那一步':feishu?'卡在交给飞书那一步':'卡在推到手机那一步';
    const noMailConfirmation='Gmail 没回确认';
    const why={interrupted:'正发的时候通知程序重启了，没等到回话',timeout:mail?'发信程序超时，没等到 Gmail 回话':feishu?'等飞书回话超时':'等手机回话超时',auth:mail?'Gmail 登录验证没通过':'手机那边验证没通过',
      start:'发送程序没启动起来',feishu_start_failed:'飞书发送程序没启动起来',feishu_key_invalid:'飞书机器人地址格式不对',feishu_rejected:'飞书没收下',feishu_request_failed:'连飞书失败或超时',invalid:mail?'Gmail 的回话看不懂，不知道发出去没有':feishu?'飞书的回话看不懂，不知道发出去没有':'手机的回话看不懂',exception:'发送程序出错了'}[e]
      ||(mail?(k==='failed'?'Gmail 没收下':noMailConfirmation):feishu?(k==='failed'?'飞书没收下':'没等到飞书回话'):(k==='failed'?'手机没回“已弹出”':'没等到手机回话'));
    return why===noMailConfirmation?why:`${step}：${why}`;
  }
  const shortWhy=r=>{const s=stuck(r);return s.slice(s.indexOf('：')+1).split('，')[0];};
  const sec=v=>{if(v&&typeof v==='object')return v;if(v==null)return '';const [n,unit]=v>=3600?[v/3600,'小时']:v>=60?[v/60,'分钟']:v>0&&v<1?[v*1000,'毫秒']:[v,'秒'];return `${Number(n.toFixed(n<10?1:0))} ${unit}`;};
  const took=r=>{
    const q=r.queue_seconds,s=r.send_seconds;
    if(r.status==='not_started')return '';
    if(typeof q==='number'&&typeof s==='number')return q>=60?`排队 ${sec(q)}才开始发，发了 ${sec(s)}`:`用了 ${sec(q+s)}`;
    return typeof s==='number'?`发了 ${sec(s)}`:'';
  };
  const marked=o=>o?.visibility==='owner'||o?.public==='owner',provided=field=>field&&typeof field==='object'&&!Array.isArray(field)?field.text??field.value:field;
  // 本人版原样给全；访客版藏起来的地方写“〈哪一样〉仅本人可见”。
  const keepTableWords=text=>window.LiveWords(text,/仅本人可见|蓝牙直通|蓝牙|飞书|定稿|实况|个人/g);
  const lock=what=>U.visitorPrivateTag(`${what}仅本人可见`, viewer);
  function shown(v,what,format=esc){
    if(v&&typeof v==='object'){
      if((v.hidden||v.hidden_block||marked(v))&&viewer!=='owner')return lock(what);
      const t=provided(v);return t==null?'':U.visitorPrivateText(t,viewer,what)||format(String(t));
    }
    return v==null?'':U.visitorPrivateText(v,viewer,what)||format(String(v));
  }
  const hiddenBatch=r=>viewer!=='owner'&&(r.hidden||marked(r));
  // 标题在本人版的 reminders[].title 里（一次可能含几件事）；开头和类别重名的那段去掉，免得写两遍（M306）
  const bare=(t,c)=>c&&typeof t==='string'&&t.startsWith(c)&&/^\s*[｜|·:：]/.test(t.slice(c.length))?t.slice(c.length).replace(/^\s*[｜|·:：]\s*/,'')||t:t;
  const reminderTag=x=>U.visitorLabel(x,['$','title'],'这条提醒的标题',viewer);
  const reminderTitles=r=>{
    const seen=new Map();
    for(const reminder of Array.isArray(r.reminders)?r.reminders:[]){
      const title=reminder?.title;if(title==null||title==='')continue;
      const previous=U.visitorFieldKind(seen.get(title),['$','title']);
      if(!previous||previous==='rewritten'&&U.visitorFieldKind(reminder,['$','title'])==='hidden')seen.set(title,reminder);
    }
    return Array.from(seen,([title,reminder])=>[title,reminderTag(reminder)]);
  };
  function titleOf(r,format){
    const value=r.title??r.text??r.body;
    if(value!=null&&value!=='')return U.labeledHtml(r,['$',r.title!=null?'title':r.text!=null?'text':'body'],'这条提醒的标题',viewer,shown(value,'提醒标题',format));
    const category=className(r);
    const titles=reminderTitles(r).map(([text,tag])=>[shown(bare(text,category),'提醒标题',format),tag]).filter(([text])=>text);
    return titles.map(([text,tag],i)=>{
      const divider=i<titles.length-1?'；':'';
      return text+(format===keepTitleWords&&tag&&divider?`<span class="notify-nw">${tag}${divider}</span>`:tag+divider);
    }).join('');
  }
  // 邮件决定和回执是两种证据。只有安排、没有发信记录时，不说已经补发。
  const channelName=c=>['mail','email'].includes(c)?'邮件':c==='phone'?'手机':c==='feishu'?'飞书':typeof c==='string'?c:'';
  const emailDecisions=new Map([
    ['phone_confirmed_no_mail','不用补（手机已送到）'],
    ['feishu_confirmed_no_mail','不用补（飞书已确认）'],
    ['report_already_read','不用补（汇报页已经看过）'],
    ['report_replaced','不用补（汇报页后来又更新了）'],
    ['report_no_mail_scheduled','这次没安排补'],
    ['queued','还在等着补'],['retry_queued','还在等着补'],['sending','正在补'],
    ['no_send_receipt','到点该补，没记下发没发出去'],
  ]);
  const channelGaps=new Map([['no_mail_receipt','这一轮没记下补没补'],['no_phone_receipt','没记下到没到']]);
  function others(r){
    const list=Array.isArray(r.reminders)&&r.reminders.length?r.reminders:[{}];
    function route(name,o,reason,gap){
      const hasStatus=typeof o?.status==='string',k=kindOf(o||{});
      const decision=name==='邮件'&&emailDecisions.get(reason);
      const pending=decision&&(k==='not_started'||k==='queued'||!hasStatus);
      const retrying=decision&&k==='failed'&&['retry_queued','sending'].includes(reason);
      const attempted=name==='邮件'&&['unknown','unconfirmed'].includes(o?.status)&&(o.started_at||o.error_code==='effect_unknown');
      const state=pending?decision:retrying?(reason==='sending'?'补过一次没送到，正在再补':'补过一次没送到，等着再补'):attempted?'补了，没收到回执'
        :hasStatus?stateWords[k]:channelGaps.get(gap)||'这一轮没记下补没补';
      return {name:channelName(o?.channel)||name,state,at:hasStatus&&!pending&&Number.isFinite(parse(o.at))?o.at:null,code:hasStatus&&k!=='sent'?o.error_code:null};
    }
    return list.map(x=>{
      const reason=x?.email_decision?.reason;
      const primary=route(isMail(r)||isFeishu(r)?'手机':'邮件',x?.other_channel,reason,x?.other_channel_gap);
      const extra=isFeishu(r)?(x?.email||reason)&&route('邮件',x?.email,reason):x?.feishu&&route('飞书',x.feishu);
      return {title:x?.title,tag:reminderTag(x),...primary,extra};
    });
  }
  function otherLine(r,html=false){
    const list=others(r),extra=list.map(o=>o.extra).filter(Boolean);
    function line(group){
      const [first]=group,name=first.name;
      if(list.length===1){
        const result=[first.at&&stamp(first.at),first.state].filter(Boolean).join(' ');
        return html?`同一件事走${esc(name)}：${keepWords(result)}`:`同一件事走${name}：${result}`;
      }
      const counts=new Map();for(const o of group)counts.set(o.state,(counts.get(o.state)??0)+1);
      const text=`${group.length===list.length?'这':'其中'} ${group.length} 件事走${name}：${counts.size===1?(group.length>1?'都':'')+first.state:[...counts].map(([s,n])=>`${s} ${n} 件`).join('、')}`;
      return html?esc(text):text;
    }
    return extra.length?[line(list),line(extra)].join('；'):line(list);
  }
  const keepWords=text=>`<span class="notify-nw">${esc(text)}</span>`;
  const keepTitleWords=text=>text.split(/(（[^（）]+）|\([^()]+\)|对话|前端 QA|叫不醒)/g).map((part,i)=>i%2?keepWords(part):esc(part)).join('');
  function retryReceipt(r){
    const {sent,total,at:confirmedAt}=r.recovery||{};
    const elapsed=(parse(confirmedAt)-parse(r.at))/1000;
    if(!(isMail(r)||isFeishu(r))||!validCount(sent)||!validCount(total)||sent<=0||sent>total||!(elapsed>0))return '';
    const message=isFeishu(r)?(sent===total?'飞书确认补送成功':`飞书确认补送 ${sent}/${total} 件`):sent===total?'补发成功':`补发成功 ${sent}/${total} 封`;
    return `${keepWords(`${Math.round(elapsed)} 秒后`)}<wbr>${keepWords(message)} · ${keepWords(U.time(confirmedAt))}`;
  }
  function attentionResult(r){
    if(r.channel!=='phone'){
      const statusHtml=retryReceipt(r);
      return statusHtml?{statusHtml,recovered:r.recovery.sent===r.recovery.total,partialRecovery:r.recovery.sent<r.recovery.total}:{};
    }
    const reminders=Array.isArray(r.reminders)?r.reminders:[];
    const {sent,total,at:batchRecoveredAt}=r.recovery||{};
    const recoveredAt=total===1?reminders[0]?.recovered_at??batchRecoveredAt:batchRecoveredAt;
    const recovered=validCount(sent)&&validCount(total)&&sent>0&&sent<=total&&Number.isFinite(parse(recoveredAt));
    const firstQueues=reminders.map(item=>item.first_queue_seconds);
    const firstQueue=r.is_retry===true&&firstQueues.length&&firstQueues.every(n=>Number.isFinite(n)&&n>=0)?Math.max(...firstQueues):null;
    const queued=parse(r.queued_at),elapsed=(parse(r.at)-queued)/1000;
    const retry=firstQueue!==null&&firstQueue<60&&elapsed>0?(elapsed>=60?`${Math.floor(elapsed/60)} 分钟`:sec(elapsed)):'';
    const duration=r.is_retry===true?took({...r,queue_seconds:firstQueue>=60?firstQueue:null}):undefined;
    const delivered=recovered?`${keepWords('补送到了')}<br>${keepWords(`${U.time(recoveredAt)} 到手机`)}`:'';
    if(recovered&&sent===total){
      return {statusHtml:`${retry?`${keepWords(`重试 ${retry}后`)}<wbr>`:''}${delivered}`,recovered:true,duration:retry?'':duration};
    }
    if(recovered)return {partialRecovery:true,statusHtml:`${keepWords(`其中 ${sent} 件`)}<wbr>${delivered}`,duration:retry?`重试了 ${retry}`:duration};
    if(retry&&r.status==='failed')return {statusHtml:`${keepWords(`重试了 ${retry}，`)}<wbr>${keepWords('没送到')}`,duration:''};
    return {duration:retry?`重试了 ${retry}`:duration};
  }
  // 原始原因代码的人话；没收录的只给代码
  const detailWords={provider_network_error:'连接发信服务时网络出错',effect_unknown:'Gmail 发信接口没回“已发出”，也没给邮件编号，可能发出去了也可能没有',provider_response_invalid:'发信程序的回话看不懂',provider_response_oversize:'发信程序的回话太长，没法读',
    process_timeout:'发信程序超时',mail_timeout:'发信程序超时',phone_timeout:'等手机回话超时',process_start_failed:'发信程序没启动起来',mail_worker_start_failed:'发信程序没启动起来',
    process_interrupted:'正发的时候通知程序重启了',mail_exception:'发信程序出错了',phone_exception:'推手机的程序出错了',dry_run:'只是试发，没有真的发'};
  const clock=t=>{const n=parse(t);if(!Number.isFinite(n))return '';const s=new Date(n+8*HOUR).toISOString(),full=s.slice(0,10),today=beijingDay(Date.now()),day=full.slice(0,4)===today.slice(0,4)?full.slice(5):full;return `${full===today?'':day+' '}${s.slice(11,19)}`;};
  const detailKey=r=>`${r.channel}|${at(r)}`;
  const detailOpen=new Set();
  // 明细 = 原始记录：提醒原标题、几个时刻精确到秒、原始原因代码。同一件事另一路怎样卡片上已经写了，一次含几件事或另一路也出了错时才在这里逐件写
  function detailHtml(r){
    const list=others(r),key=detailKey(r);
    // 两版同一套（本人禁令 11-24 14:16）：回包里给了原标题就两版照写；访客没拿到原文的用小签
    const title=o=>{
      const withheld=U.visitorPrivateText(o.title,viewer,'提醒原标题');
      return viewer!=='owner'&&!o.title?lock('提醒原标题'):`提醒原标题：${withheld||(o.title?esc(o.title):'没记下')}${!withheld&&o.title&&o.tag||''}`;
    };
    const road=o=>`走${esc(o.name)}：${esc([o.at&&clock(o.at),o.state].filter(Boolean).join(' '))}${o.code?`（原始原因 <code>${esc(o.code)}</code>）`:''}`;
    const routes=o=>[o,o.extra].filter(Boolean).map(road).join('；');
    const retry=isFeishu(r)&&retryReceipt(r);
    const which=list.length>1?`<p>这次一起发了 ${list.length} 件事：</p><ul>${list.map(o=>`<li>${title(o)}<span class="notify-other"> · 同一件事${routes(o)}</span></li>`).join('')}</ul>`
      :`<p>${title(list[0])}</p>${list[0].code||list[0].extra?`<p>同一件事${routes(list[0])}</p>`:''}`;
    const times=[[r.queued_at,'排上队'],[r.started_at,'开始发'],[r.at,'结束']].filter(([t])=>typeof t==='string'&&Number.isFinite(parse(t))).map(([t,w])=>`${clock(t)} ${w}`).join(' → ');
    const code=typeof r.error_detail_code==='string'&&r.error_detail_code?r.error_detail_code:typeof r.error_code==='string'?r.error_code:'',meaning=detailWords[code];
    return `<details class="notify-detail" data-fold-anchor data-detail-key="${esc(key)}"${detailOpen.has(key)?' open':''}><summary class="more live-disclosure delivery-more"><span class="delivery-more__closed">看明细</span><span class="delivery-more__open">收起明细</span><span class="more__chev" aria-hidden="true">›</span></summary>`
      +`<div class="delivery-detail">${which}`
      +(times?`<p>时间：${esc(times)}${retry?` → ${retry}`:''}</p>`:'')
      +(code?`<p>原始原因：<code>${esc(code)}</code>${meaning?`，${esc(meaning)}`:''}${typeof r.result==='string'&&r.result?`；记录里写的结果是“${esc(r.result)}”`:''}</p>`:'')
      +'</div></details>';
  }
  function notificationLinks(r){
    if(!Array.isArray(r.keys))return '';
    const ids=[...new Set(r.keys.filter(key=>typeof key==='string'&&key.startsWith('pending:')).map(key=>key.slice(8).replace(/:urgent$/,'')).filter(Boolean))];
    return ids.map((id,index)=>{
      const url=new URL('/live/',location.origin);url.searchParams.set('item',id);url.hash='needs';
      if(fixture)url.searchParams.set('fixture',params.get('fixture'));
      return `<a class="more" href="${esc(url.pathname+url.search+url.hash)}">回到原事${ids.length>1?` ${index+1}`:''}，看现在的状态 ›</a>`;
    }).join(' · ');
  }
  const what=(r,format)=>{const t=titleOf(r,format),c=className(r);return [c?`「${esc(c)}」那条`:'一条提醒',t].filter(Boolean).join('：');};
  const hero=$('hero'),heroRead=U.reading(hero.querySelector('.card__body'),{ghost:U.ghost.card(2),name:'通知发送回执'});
  const boards=Object.fromEntries(['attention','overview','history'].map(k=>[k,V.board($(k),{key:`notifications-v3-${k}`,sync,
    ...(k==='overview'?{reading:hourReading}:{})})]));
  const rates=V.figures($('delivery-rates'));
  let page=null,all=null,issues=[],history=[],payload=null,viewer='public',now=null,cutoff=null,phase='idle',first=true,headline='',attentionScope='',historyScope='',readState;
  let reading=null,shown_=null,collecting=false,redraw=false,emailScope=null,emailOpenScope=null;
  let historyPending = location.hash === '#history' && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward';
  for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    addEventListener(event, () => { historyPending = false; }, { passive: true });
  }
  const bar=U.topbar({ask:()=>`帮我看看通知发送回执：${headline||U.collectionText()}，没到的是哪几次、为什么。`});
  function hourReading(id,point,t,surface){
    if(surface!=='hero'||point?.value==null||!Number.isFinite(point.at)||!payload)return null;
    const start=point.at*1000,end=Math.min(Math.floor(start/HOUR)*HOUR+HOUR,parse(payload.to));
    const a=new Date(start).toISOString(),b=new Date(end).toISOString();
    return {value:point.value,unit:'次',caption:interval(a,b)||stamp(a)};
  }
  L.add(hero);
  // 从哪进来就回哪（M896）：手机页、项目页点进来的，左上返回回那一页、落回点开时的位置；实况首页点进来或直接打开的照旧回实况首页
  const back=document.querySelector('[data-back]');
  try{const from=new URL(document.referrer),name={'/live/phone/':'手机','/live/project/':'项目'}[from.pathname];if(from.origin===location.origin&&name){back.href=from.pathname+from.search;back.textContent=name;}}catch{}
  back.addEventListener('click',U.restoreBack);
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a=>{if(fixture){const u=new URL(a.href);u.searchParams.set('fixture',params.get('fixture'));a.href=u;}});
  // 还没读到明细（读不到接口、正在读）时 all 是 null：没有数就不写“平常大约多久”，不报脚本错（M552）
  const mode=key=>{const bins=new Map();(all||[]).filter(r=>r.status==='sent'&&typeof r[key]==='number').forEach(r=>bins.set(r[key],(bins.get(r[key])??0)+1));return [...bins].sort((a,b)=>b[1]-a[1])[0]?.[0];};
  // 新私事规则（本人 11-24 02:56）：不再合成“另有 N 次提醒仅本人可见”；后台还单条藏着的原位挂小签。
  const privateLine=(r)=>r.private_count?'':lock('这条提醒');
  const batchFolds=new Set();
  function rememberBatchFold(e){
    const key=e.target.dataset.batchFold;if(!key)return;
    if(e.target.open&&!e.target.hasAttribute('data-fold-flat'))batchFolds.add(key);else batchFolds.delete(key);
  }
  function attentionChapter(el){
    const firstCount=4;
    el.innerHTML='<div data-attention-groups></div>'
      +'<details data-attention-more hidden><summary class="more live-disclosure delivery-more">'
      +'<span class="delivery-more__closed"></span><span class="delivery-more__open">收起</span><span class="more__chev" aria-hidden="true">›</span>'
      +'</summary><div class="stut"></div></details>'
      +'<p class="delivery-note" data-attention-private hidden></p>';
    const more=el.querySelector('[data-attention-more]');
    const moreLabel=more.querySelector('.delivery-more__closed'),rest=more.querySelector('.stut');
    // 明细开着的那几张，数据刷新重画后照样开着；点卡片空白处也能开合明细
    el.addEventListener('toggle',e=>{const key=e.target.dataset?.detailKey;if(!key)return;if(e.target.open)detailOpen.add(key);else detailOpen.delete(key);},true);
    el.addEventListener('click',e=>{
      if(e.target.closest('a,summary,.delivery-detail')||getSelection?.().toString())return;
      const detail=e.target.closest('.stut__card')?.querySelector('.notify-detail');if(detail)detail.open=!detail.open;
    });
    function draw(){
      const cards=issues.map(r=>{
        if(r.private_count||hiddenBatch(r))return `<div class="delivery-private">${privateLine(r)}</div>`;
        const result=attentionResult(r),duration=result.duration??took(r),why=result.recovered?'':stuck(r);
        return `<div class="stut__card" data-status="${result.recovered?'recovered':kindOf(r)}"><span class="stut__t"><small>${at(r)&&typeof at(r)==='object'?'':isSameDay(at(r),Date.now())?'':esc(showDay(at(r)))}</small>${at(r)&&typeof at(r)==='object'?shown(at(r),'时刻'):esc(U.time(at(r)))}</span>`
          +`<span class="stut__s">${result.statusHtml??shown(stateWord(r),'到没到')}</span><span class="stut__w"><b class="notify-what">${what(r,keepTitleWords)}<span class="notify-nw">&nbsp;· 走${shown(channel(r),'渠道')}</span></b>`
          +`${why?`<span class="notify-why">${esc(why)}</span>`:''}<span class="notify-other">${esc(otherLine(r))}</span>${notificationLinks(r)?`<span class="notify-link">${notificationLinks(r)}</span>`:''}`
          +`${duration?`<small class="notify-took">${shown(duration,'耗时')}</small>`:''}</span>${detailHtml(r)}</div>`;
      });
      const allArrived=Array.isArray(page?.attention_rows)&&page.attention_window?.complete!==false&&!issues.length;
      U.html(el.querySelector('[data-attention-groups]'),issues.length?`<div class="stut">${cards.slice(0,firstCount).join('')}</div>`
        :`<p class="delivery-note${allArrived?' delivery-note--clear':''}">${Array.isArray(page?.attention_rows)?page.attention_window?.complete===false?`有记录的部分里，给${you()}的提醒都到了`:`近 24 小时给${you()}的提醒都到了`:page?.attention_rows===null?(U.offline?.()?'这块没存下来，连上后补上。':U.waitMissingHtml(readState?.nextAt,'没到的清单待补读数',page?.read_error)):'有记录的提醒都到了'}</p>`);
      const remaining=cards.slice(firstCount);
      more.hidden=!remaining.length;
      if(more.hidden)more.open=false;
      moreLabel.textContent=remaining.length?`展开其余 ${remaining.length} 条`:'';
      U.html(rest,remaining.join(''));
      const note=el.querySelector('[data-attention-private]'),count=issues.filter(r=>!r.private_count&&!hiddenBatch(r)).length;
      // 新私事规则（本人 11-24 02:56）：程序写的提醒原样给，不再写“各是哪件事，仅本人可见”。
      note.hidden=true;note.textContent='';void count;
    }
    return {set:draw};
  }
  // “每小时发了多少”图下那句：哪段没记录、为什么（M1335）；没有空档时整块收起
  // 由本页写进这组卡的空位，不挂看板的 build：挂了 build，断线又没读数时这张卡不再整卡变灰、写“没收到读数”（看板判缺数时看有没有 build）
  function gapNote(){
    const el=$('overview').querySelector('.grp__extra');if(!el)return;
    let line=el.querySelector('.notify-gap-note');
    if(!line){el.innerHTML='<p class="notify-gap-note"></p>';line=el.firstChild;}
    const text=payload?.gap_note||'';line.textContent=text;el.hidden=!text;
  }
  function historyChapter(el){
    el.addEventListener('toggle',rememberBatchFold,true);
    el.innerHTML='<p class="delivery-note" data-baseline></p><div data-history-groups></div><button class="more delivery-more" type="button" data-delivery-more hidden></button><p class="delivery-note" data-history-private hidden></p>';
    el.querySelector('[data-delivery-more]').onclick=()=>collect();
    function draw(){
      const q=mode('queue_seconds'),s=mode('send_seconds');
      el.querySelector('[data-baseline]').textContent=q!=null&&s!=null?`平常一次提醒从排队到发完大约 ${sec(q+s)}。`:'';
      const table=rows=>'<table class="delivery-table"><thead><tr><th>时间</th><th>什么提醒</th><th>走哪路</th><th>到没到</th></tr></thead><tbody>'+rows.map(r=>{
        if(r.private_count||hiddenBatch(r))return `<tr><td colspan="4">${privateLine(r)}</td></tr>`;
        const k=kindOf(r),links=notificationLinks(r);
        return `<tr data-status="${esc(k)}"><td>${shown(stamp(at(r)),'时刻')}</td><td>${what(r,keepTableWords)}${links?`<div>${links}</div>`:''}</td><td><span class="notify-route">${shown(way(r),'路线',keepTableWords)}</span></td>`
          +`<td><span class="notify-state">${retryReceipt(r)||shown(stateWord(r),'到没到')}</span>${k!=='sent'?`<div class="notify-why">${esc(stuck(r))}</div><div class="notify-other">${otherLine(r,true)}</div>`:''}${took(r)?`<small class="notify-took">${shown(took(r),'耗时')}</small>`:''}</td></tr>`;
      }).join('')+'</tbody></table>';
      const groups=new Map();
      for(const r of history){const key=r.private_count||hiddenBatch(r)?'private':isMail(r)?'email':r.channel||'other';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
      const note=el.querySelector('[data-history-private]');note.hidden=true;note.textContent='';
      U.html(el.querySelector('[data-history-groups]'),[...groups].map(([key,items])=>{
        const id=`channel-${key}`,label=key==='private'?'其他提醒':key==='email'?'邮件':key==='phone'?'手机':channel(items[0])||'其他';
        const fold=U.shouldFold(items.length-5);
        return `<section class="delivery-group" data-channel="${esc(key)}"><p class="delivery-note">${esc(label)} · ${items.length} 次</p>${table(fold?items.slice(0,5):items)}${fold?`<details data-fold-count="${items.length-5}" data-batch-fold="${esc(id)}"${batchFolds.has(id)?' open':''}><summary class="more live-disclosure delivery-more"><span class="delivery-more__closed">展开（还有 ${items.length-5} 次）</span><span class="delivery-more__open">收起</span><span class="more__chev" aria-hidden="true">›</span></summary>${table(items.slice(5))}</details>`:''}</section>`;
      }).join(''));
    }
    return {set:draw};
  }
  function paint(){
    // 断线又没存下来：几张卡照常摆着，各自写“这块没存下来，连上后补上。”，不收成整页一行字（M552）
    if(all===null&&(!!U.offline?.()||phase==='gone'))return;
    const absent=all===null&&phase==='none';['hero','attention','all-records'].forEach(id=>$(id).hidden=absent);$('missing').hidden=!absent;if(absent){$('missing').innerHTML=readState?.readFailed?U.waitLine(U.againWord,'通知发送回执',readState.nextAt):U.waitMissingHtml(readState?.nextAt);return;}
    const wait=all===null&&!['none','gone'].includes(phase),series=key=>payload?.series.find(s=>s.id===key)?.points.map(p=>p[1])||[];
    const known=series('total').filter(Number.isFinite),peak=known.length?Math.max(...known):null;
    const figure=(key,label,value,fields)=>({key,label,value,unit:'次',text:value!=null&&fields.some(k=>lower(page?.delivery24??page,k))?`至少 ${value} 次`:undefined});
    // 有没到的时，几次、怎么了首屏那句已经说过，这块标题只说下面列的是什么（M278）
    const title=issues.length?'具体是哪几次':'没送到的提醒';
    boards.attention.set([{key:'attention',...page?.groups?.find(g=>g.key==='attention'),name:title,wait,line:attentionScope,palette:['apricot','violet'],figures:[],build:attentionChapter}]);
    boards.overview.set([{key:'overview',...page?.groups?.find(g=>g.key==='overview'),name:'每小时发了多少',wait,line:payload?.scope||U.collectionText(),palette:['teal','blue'],
      figures:[figure('peak',payload&&!payload.complete?'有记录的一小时最多':'一小时最多',peak,['total']),figure('latest-hour','最后一小时没到',series('attention').at(-1)??null,['attention','failed','pending','unconfirmed'])],
      chips:[{key:'hourly',label:'每小时的提醒',unit:'次',floor:0,lines:[{id:'sent',label:'到了',hue:'teal'},{id:'attention',label:'没送到或没收到回执',hue:'apricot'}]}],
      say:()=>payload?.note||'每小时到了多少、没到多少'}]);
    boards.history.set([{key:'history',...page?.groups?.find(g=>g.key==='history'),name:'每一次',wait,line:!all?U.collectionText():(historyScope||U.againWord),palette:['blue','teal'],figures:[],build:historyChapter}]);
    if(payload)Object.values(boards).forEach(b=>b.data(payload));
    gapNote();
    if(all){heroRead.done();L.lightUp([hero,...Object.values(boards).flatMap(b=>b.cards())]);}
    if(all===null&&['none','gone'].includes(phase))rates.set(null);
    loadingRows();
  }
  function loadingRows(){const ghost=$('attention').querySelector('.grp__ghost');if(ghost&&!ghost.querySelector('.fog__row'))ghost.innerHTML=U.ghost.rows(4);}
  function deliveryRates(d,end){
    const stats=d.delivery7,channels=stats?.channels,supplied=Array.isArray(channels),full=supplied&&stats.complete===true&&!incomplete(stats)&&!channels.some(incomplete);
    const hasRows=Array.isArray(d.rows),windowRows=all.filter(r=>parse(at(r))>=end-7*DAY&&parse(at(r))<=end);
    $('rates-title').textContent=full?'近 7 天到了多少':supplied?'近 7 天到了多少（只算有记录的部分）':'近 7 天到了多少（只算已读到的记录）';
    const totals=channels?.length?Object.fromEntries(['sent','total'].map(key=>[key,channels.map(r=>r[key]).find(v=>v&&typeof v==='object')||(channels.every(r=>validCount(r[key]))?channels.reduce((n,r)=>n+r[key],0):null)])):null;
    if(totals){totals.partial=['sent','total'].filter(key=>lower(stats,key)||channels.some(r=>lower(r,key)));totals.q=totals.partial.length?'partial':'ok';}
    const kind=r=>r.channel==='mail'?'email':r.channel;
    rates.set([...new Set(['all','phone','email',...(channels||windowRows).map(kind).filter(Boolean)])].map((key,i)=>{
      const rows=key==='all'?windowRows:windowRows.filter(r=>kind(r)===key),aggregate=key==='all'?totals:channels?.find(r=>kind(r)===key);
      const sent=supplied?aggregate?.sent:hasRows?rows.filter(r=>r.status==='sent').length:null,total=supplied?aggregate?.total:hasRows?rows.length:null;
      if(U.offline?.()&&sent==null&&total==null)return null;
      const rate=validCount(sent)&&validCount(total)&&total>0&&sent<=total?sent/total:null,q=supplied?aggregate:d,markedValue=[sent,total].find(v=>v&&typeof v==='object');
      const sub=sent==null||total==null?[sent!=null?`到了 ${countText(q,'sent',sent)} 次`:'',total!=null?`共 ${countText(q,'total',total)} 次`:''].filter(Boolean).join(' · '):`到了 ${countText(q,'sent',sent)} / ${countText(q,'total',total)} 次`;
      return {key,label:key==='all'?'全部':channel(aggregate||rows[0]||{channel:key}),text:markedValue??(rate!=null?`${Number((100*rate).toFixed(1))}%`:total===0?(full?'这 7 天没有发':'这部分没有发'):U.offline?.()?'这块没存下来，连上后补上。':U.waitMissing(readState?.nextAt, '', readState?.readFailed)),frac:rate,hue:full?['violet','teal','blue'][i<3?i:Array.from(key).reduce((n,c)=>(n+c.codePointAt(0))%3,0)]:'apricot',sub:markedValue||sub};
    }).filter(Boolean));
    const email=channels?.find(r=>kind(r)==='email');
    const emailDetails=$('email-gaps');
    // 首包明细和统计一起换，只有旧包翻页时才保留展开那一刻的窗口。
    if(Array.isArray(d.email_gap_rows))emailOpenScope=null;
    emailScope=emailOpenScope??(full&&hasWindow(stats)&&validCount(email?.sent)&&validCount(email?.total)&&email.total>email.sent
      ?{count:email.total-email.sent,from:parse(stats.from),to:parse(stats.to)}:null);
    emailDetails.hidden=!emailScope;
    // 展开后按钮改说“收起”，一眼看得出已经打开、怎么收（M506）
    if(emailScope)U.html(emailDetails.querySelector('summary'),`<span class="disclosure-closed">看近 7 天发送时没确认到的 ${emailScope.count} 封邮件</span><span class="disclosure-open">收起这 ${emailScope.count} 封邮件</span><span class="disclosure-chev" aria-hidden="true">›</span>`);
    else emailDetails.open=false;
    if(emailDetails.open)drawEmailGaps();
    else U.html(emailDetails.querySelector('[data-email-gaps]'),'');
    const notes=[interval(stats?.from,stats?.to),stats?.gap,...(channels||[]).map(r=>r.gap)].filter(Boolean);
    U.html($('rates-note'),[...new Set(notes)].map(v=>typeof v==='string'?esc(plainGap(v)):shown(v,'记录范围')).join(' · '));
    $('rates-note').hidden=!$('rates-note').innerHTML;
  }
  // 后台的记录范围说明对谁都写“你”（“事项原文和你是否读过”）：访客版照别处写“本人”
  const plainGap=v=>v.replace(/你是否读过/g,`${you()}是否读过`).replace(/^发送日志未覆盖完整七天或有不完整记录，只统计(?:有记录|已读)的批次$/,'记录不满 7 天或有残缺，只算有记录的').replace('只统计已读批次','只算有记录的').replace(/批次/g,'次').replace(/批/g,'次');
  function emailGapRows(rows,scope=emailScope){
    return scope?(rows||[]).filter(r=>isMail(r)&&r.status!=='sent'&&parse(at(r))>=scope.from&&parse(at(r))<=scope.to):[];
  }
  function drawEmailGaps(){
    const direct=Array.isArray(page?.email_gap_rows);
    let rows=direct?emailGapRows(page.email_gap_rows).sort((a,b)=>parse(at(b))-parse(at(a))):emailGapRows(all,emailOpenScope??emailScope);
    if(emailOpenScope){
      if(emailOpenScope.rows?.length>rows.length)rows=emailOpenScope.rows;
      else emailOpenScope.rows=rows;
    }
    const cards=rows.map(r=>r.private_count||hiddenBatch(r)
      ?`<li>${privateLine(r,'封')}</li>`
      :`<li><b>${esc(showDay(at(r))+' '+U.time(at(r)))}</b> · ${what(r)} · ${retryReceipt(r)||esc(stateWord(r))}<div class="notify-why">${esc(stuck(r))}</div><div class="notify-other">${esc(otherLine(r))}</div></li>`);
    const missing=(emailOpenScope??emailScope)?.count>rows.length, shortfall=`还有 ${(emailOpenScope??emailScope)?.count-rows.length} 封邮件缺发送明细。`;
    U.html($('email-gaps').querySelector('[data-email-gaps]'),(cards.length?`<ul class="rows list">${cards.join('')}</ul>`:'')
      +(missing?`<p class="delivery-note">${direct?esc(shortfall):collecting?U.waitLine(U.waitWord,'这一周的邮件'):U.offline?.()?'其余几封没有存到这份离线数据里。':reading?.next||reading?.failed?U.waitMissingHtml(reading?.failedAt||readState?.nextAt,shortfall,reading?.failed):esc(shortfall)}</p>`:''));
  }
  $('email-gaps').addEventListener('toggle',async e=>{
    if(!e.target.open){emailOpenScope=null;if(shown_)show(shown_);return;}
    if(!emailScope)return;
    if(Array.isArray(page.email_gap_rows)){drawEmailGaps();return;}
    const scope=emailOpenScope={...emailScope};
    if(emailGapRows(all,scope).length<scope.count&&reading?.next){
      const request=collect(Infinity,batch=>Array.isArray(batch.first.email_gap_rows)||emailGapRows(batch.rows,scope).length>=scope.count);
      drawEmailGaps();
      await request;
    }
    drawEmailGaps();
  });
  const validCount=n=>Number.isInteger(n)&&n>=0,incomplete=o=>o?.complete===false||['partial','unknown'].includes(o?.q)||lower(o,'total')||lower(o,'sent');
  const hasWindow=w=>parse(w?.from)<=parse(w?.to);
  const gapNames={log_unavailable:'发送记录',before_first_receipt:'最早一次之前的记录',unknown_start:'记录从哪天开始',invalid_receipt:'发送结果',missing_completion_time:'发完的时刻'};
  function hourly(d,summary,from,end,recent,counts,loadedFrom,loadedTo,detailComplete){
    const start=Math.floor(from/HOUR)*HOUR,bins=Array.from({length:Math.floor((end-start)/HOUR)+1},()=>null);
    const source=summary?.hourly,reported=Array.isArray(source),gaps=(d.coverage?.gaps||[]).filter(g=>!hasWindow(g)||parse(g.to)>from&&parse(g.from)<=end);
    const totalsMatch=(n,s)=>n===summary?.total&&s===summary?.sent;
    let complete=false;
    if(reported){
      let damaged=false;
      for(const r of source){
        const time=parse(r?.at),i=Math.floor((time-start)/HOUR);
        if(!(time>=start&&time<=end)){damaged=true;continue;}
        const valid=!bins[i]&&validCount(r.sent)&&validCount(r.attention)&&(r.total===undefined||r.total===r.sent+r.attention);
        bins[i]=valid?[r.sent,r.attention]:[];damaged||=!valid;
      }
      const sum=i=>bins.reduce((n,b)=>n+(b?.[i]??0),0);
      complete=!incomplete(summary)&&!damaged&&totalsMatch(sum(0)+sum(1),sum(0));
    } else {
      complete=detailComplete&&(summary?(!incomplete(summary)&&totalsMatch(counts.total,counts.sent)):(loadedFrom<=from&&loadedTo>=end));
      for(const r of recent){
        const i=Math.floor((parse(at(r))-start)/HOUR);
        (bins[i]??=[0,0])[r.status==='sent'?0:1]++;
      }
    }
    const missing_intervals=[];
    const points=bins.map((bucket,i)=>{
      const left=Math.max(from,start+i*HOUR),right=Math.min(end,start+(i+1)*HOUR);
      const gap=gaps.find(g=>!hasWindow(g)||parse(g.from)<right&&parse(g.to)>left);
      const covered=complete||!gap&&(reported?bucket&&gaps.length>0:loadedFrom<=left&&loadedTo>=right);
      const values=bucket?.length===0||!covered&&!bucket?.some(Boolean)?[null,null]:bucket??[0,0];
      if(values[0]===null&&left<right){
        // 同一段空档按原因归拢：首条回执之前的，或这段没收到记录的（图下那句见 gap_note）
        const reason=gap?.reason==='before_first_receipt'&&hasWindow(gap)&&Number.isFinite(parse(gap.to))?gap.to:'';
        const previous=missing_intervals.at(-1);
        if(previous?.[1]===left/1000&&previous[2]===reason)previous[1]=right/1000;
        else missing_intervals.push([left/1000,right/1000,reason]);
      }
      const [sent,attention]=values;
      return [left/1000,sent,attention,sent==null?null:sent+attention];
    });
    const total=points.reduce((n,p)=>n+(p[3]??0),0),sent=points.reduce((n,p)=>n+(p[1]??0),0);
    const scope=complete?'近 24 小时':reported?'有记录的部分':'已读到的记录';
    const known=points.filter(p=>p[3]!=null),first=known[0]?.[0]*1000,last=known.at(-1)?.[0]*1000;
    const firstReceipt=gaps.find(g=>g.reason==='before_first_receipt'&&hasWindow(g)&&parse(g.to)>first&&parse(g.to)<Math.floor(first/HOUR)*HOUR+HOUR);
    const coveredFrom=complete||!known.length?from:Math.max(first,firstReceipt?parse(firstReceipt.to):first);
    const coveredTo=complete||!known.length?end:Math.min(end,Math.floor(last/HOUR)*HOUR+HOUR);
    const iso=t=>new Date(t).toISOString(),span=interval(iso(coveredFrom),iso(coveredTo));
    const note=!known.length?'这段时间没有可绘制的发送记录':complete&&total>0&&total===sent?`${total} 次全部到了`:`${total} 次，到了 ${sent} 次`;
    const series=['sent','attention','total'].map((id,i)=>({id,label:['到了','没送到或没收到回执','全部'][i],unit:'次',points:points.map(p=>[p[0],p[i+1]])}));
    // 斜纹区和图下这句都叫“没记录”（M1335）：共用图表只画斜纹，图下这句本页写，时刻到分钟，同一天只写一次日期，跨天两头都写
    const receiptNote=(at,gapEnd)=>{const hour=new Date(Math.floor(parse(at)/HOUR)*HOUR).toISOString();return `首条发送回执 ${isSameDay(at,gapEnd)?'':showDay(at)+' '}${U.time(at)}，算进 ${U.time(hour)} 这一小时`;};
    const gap_note=missing_intervals.map(([a,b,at])=>`${interval(iso(a*1000),iso(b*1000))} 没记录${at?`，${receiptNote(at,iso(b*1000))}`:''}`).join('；');
    return {from:iso(from),to:iso(end),series,complete,scope:`${span} · ${scope}`,note,bucket_seconds:3600,missing_intervals:missing_intervals.map(([a,b])=>[a,b,'']),gap_note};
  }
  function attentionRows(d,rows){
    const list=Array.isArray(d.attention_rows)?d.attention_rows:d.attention_rows===null?[]:rows.filter(r=>r.status!=='sent');
    const times=list.map(at).filter(t=>Number.isFinite(parse(t))).sort((a,b)=>parse(a)-parse(b)),a=times[0],b=times.at(-1);
    const end=parse(d.window?.to),window=d.attention_window;
    const bounds=hasWindow(window)?window:d.attention_rows!==undefined&&Number.isFinite(end)?{from:new Date(end-DAY).toISOString(),to:d.window.to}:null;
    const scoped=bounds&&(!a||parse(a)>=parse(bounds.from)&&parse(b)<=parse(bounds.to));
    attentionScope=scoped?[`近 24 小时（${interval(bounds.from,bounds.to)}）`,window?.complete===false?'只算有记录的部分':''].filter(Boolean).join(' · ')
      :[d.attention_rows===undefined?'已读到的记录':'',interval(a,b)].filter(Boolean).join(' · ');
    return [...list].sort((x,y)=>(parse(at(y))||-Infinity)-(parse(at(x))||-Infinity));
  }
  function tally(rows){
    const counts={total:rows.length,sent:0,failed:0,pending:0,unconfirmed:0};
    for(const r of rows){
      const k=kindOf(r);
      counts[k==='queued'||k==='not_started'?'pending':k==='unsure'?'unconfirmed':k]++;
    }
    return counts;
  }
  const audience=meta=>JSON.stringify([meta.viewer?.kind,meta.viewer?.device]);
  // 同一批分页共用采集窗口，rev 只对应单页。
  const snapshot=(d,meta)=>d.window?.from&&d.window?.to
    ?JSON.stringify([d.window.from,d.window.to])
    :meta.seq>=0?meta.seq:meta.rev;
  const cursorOf=d=>d.next??d.next_cursor;
  function appendRows(batch,rows){
    for(const row of rows){
      const id=row.receipt_id??row.batch_id??row.id;
      if(typeof id==='string'&&id!==''||typeof id==='number'){
        if(batch.ids.has(id))continue;
        batch.ids.add(id);
      }
      batch.rows.push(row);
    }
  }
  function show(batch){
    shown_=batch;renderDelivery(batch);
  }
  async function collect(depth,complete){
    if(!reading?.next||collecting)return;
    depth??=Math.max(shown_?.sources.length??1,reading.sources.length+1);
    const viewerKey=reading.audience;
    let rebased=false;
    collecting=true;updateHistoryControl();
    try {
      while(reading?.audience===viewerKey&&reading.next&&reading.sources.length<depth&&!complete?.(reading)){
        const batch=reading,cursor=batch.next;
        const response=fixture?{data:batch.first.pages?.[cursor]}:await window.Live.get(resource,{cursor},null,true).catch(()=>null);
        if(batch!==reading)continue;
        const data=response?.data;
        const saved=response?.meta?.source==='fallback';
        if((response?.meta?.status>=400&&!saved)||!Array.isArray(data?.rows)||cursorOf(data)===cursor){
          batch.failed=true;batch.failedAt=response?.nextAt;
          if(batch===shown_)show(batch);
          return;
        }
        if(!fixture&&(audience(response.meta)!==viewerKey||snapshot(data,response.meta)!==batch.version)){
          if(!rebased){
            rebased=true;
            await window.Live.get(resource,null).catch(()=>null);
            if(batch!==reading)continue;
          }
          batch.failed=true;return;
        }
        batch.sources.push(data);appendRows(batch,data.rows);batch.next=cursorOf(data);batch.failed=false;
      }
      if(reading?.audience===viewerKey&&Array.isArray(reading.first.rows))show(reading);
    } finally {
      collecting=false;
      updateHistoryControl();
    }
  }
  function updateHistoryControl(){
    const button=$('history').querySelector('[data-delivery-more]');
    if(!button)return;
    button.hidden=!reading?.next;
    button.disabled=collecting;
    button.innerHTML=collecting?`正在读更早的记录 ${U.waitCell(U.waitWord,'更早的记录')}`:reading?.failed?(U.offline?.()?'更早的记录没有存下来':U.waitMissingHtml(reading.failedAt,'',true)+' · 再试一次 ›'):'再显示更早的记录 ›';
  }
  function clearDelivery(){
    page=all=payload=emailScope=emailOpenScope=null;headline=attentionScope=historyScope='';issues=[];
    $('email-gaps').hidden=true;$('email-gaps').open=false;
    U.html($('email-gaps').querySelector('[data-email-gaps]'),'');
    U.html($('head'),U.head('通知发送回执',{lamp:false}));
    ['note','latest','attention-note','rates-note','coverage-note','all-sub'].forEach(id=>U.html($(id),''));
    $('attention-note').hidden=true;
    heroRead.done(false);L.tone(hero,'none');rates.set(null);
    Object.values(boards).forEach(b=>b.set([]));
    paint();
  }
  // 首屏那句话：没到的按“渠道 + 原因”归拢，几条一句说完。
  function problemLine(rows){
    const groups=new Map();
    for(const r of rows){
      if(r.private_count||hiddenBatch(r)||r.status==='sent')continue;
      const k=kindOf(r),reason=shortWhy(r);
      const key=`${channel(r)}|${k}|${reason}`;
      const g=groups.get(key)||{name:channel(r),k,reason,count:0,full:0,partial:0,mail:isMail(r)};
      const {recovered,partialRecovery}=attentionResult(r);
      g.count++;
      if(recovered)g.full++;
      if(partialRecovery)g.partial++;
      groups.set(key,g);
    }
    return [...groups.values()].map(({name,k,reason,count,full,partial,mail})=>{
      const label=k==='unsure'?'没确认送达':stateWords[k];
      const done=mail?'补发成功':'补送到了',left=count-full-partial;
      const after=[full&&`${full} 次${done}`,partial&&`${partial} 次只补送了一部分`,left&&k==='unsure'&&`另 ${left} 次仍未确认`].filter(Boolean);
      const line=`${name} ${count} 次`;
      return full||partial?`${line}当时${label}（${reason}），后来 ${after.join('，')}`:`${line}${label}（${reason}）`;
    }).join('；');
  }
  function renderDelivery({first:d,rows,next,sources}){
    page=d;
    all=rows.sort((a,b)=>(parse(at(b))||-Infinity)-(parse(at(a))||-Infinity));
    const times=all.map(at).filter(t=>Number.isFinite(parse(t))),oldest=parse(times.at(-1)),latest=parse(times[0]);
    const observed=d.window,readEnd=parse(cutoff||now)||Date.now(),rateEnd=parse(d.delivery7?.to)||readEnd;
    const summary=hasWindow(d.delivery24)?d.delivery24:null,end=summary?parse(summary.to):parse(observed?.to)||readEnd,from=summary?parse(summary.from):end-DAY;
    const inWindow=r=>parse(at(r))>=from&&parse(at(r))<=end,recent=all.filter(inWindow),counts=tally(recent);
    const detailsKnown=Array.isArray(d.rows)&&all.length===times.length&&!sources.some(incomplete);
    const loadedFrom=detailsKnown?next?oldest:parse(d.coverage?.from)||oldest:Infinity,loadedTo=parse(observed?.to)||latest;
    const detailComplete=detailsKnown&&(!next||oldest<from)&&(!hasWindow(observed)||parse(observed.from)<=from&&loadedTo>=end);
    payload=hourly(d,summary,from,end,recent,counts,loadedFrom,loadedTo,detailComplete);
    deliveryRates(d,rateEnd);
    issues=attentionRows(d,all);history=all;
    const detailCoversWindow=detailComplete&&loadedFrom<=from&&loadedTo>=end;
    const summaryMatchesDetails=summary&&['total','sent'].every(key=>!validCount(summary[key])||summary[key]===counts[key]);
    const supplement=detailCoversWindow&&summaryMatchesDetails&&['total','sent'].some(key=>!validCount(summary[key]));
    const totals=supplement?counts:summary||(Array.isArray(d.rows)?counts:{});
    const totalSource=supplement?counts:summary||d;
    const scope=supplement?'':summary?(incomplete(summary)?'只算有记录的部分':''):payload.complete?'':'只算已读到的记录';
    const allArrived=validCount(totals.total)&&validCount(totals.sent)&&totals.total>0&&totals.total===totals.sent&&!issues.length;
    // 后台给了近 24 小时分渠道的数，才按手机、飞书机器人和 Gmail 的确认回执分别计数。
    const perChannel=Array.isArray(summary?.channels)?[['phone','发到手机'],['feishu','飞书机器人确认'],['email','邮件交给 Gmail']].map(([id,label])=>{
      const c=summary.channels.find(c=>c.channel===id||id==='email'&&c.channel==='mail');
      return c&&validCount(c.sent)&&!(validCount(c.total)&&c.total===0)?`${label} ${countText(c,'sent',c.sent)} 次`:'';
    }).filter(Boolean).join('、'):'';
    // 后台按“发送批次”数：一次发送可能含两件事，所以写“次”不写“条”；近 24 小时这句写它自己的截止时刻，和下面明细读到的时刻分开（M501、M063）
    // 写“统计截至”：这一句的数是后台按这个时刻统计的，下面“最近一次”是明细里读到的最新一条，可能比它晚
    // 统计不全时“统计截至”和“只算……”并进同一个括号，不连着写两个括号
    const dayEnd=(t=>t?`（${t}）`:'')([summary&&Number.isFinite(parse(summary.to))?`统计截至 ${stamp(summary.to)}`:'',scope].filter(Boolean).join('，')),most=Math.max(1,...recent.map(r=>Number.isFinite(r.count)?r.count:1)),multi=most>1?`（有的一次含 ${most} 件事）`:'';
    const missingTotal=!validCount(totals.total);
    headline=missingTotal?'近 24 小时的发送总数待汇总'
      :totals.total===0?`近 24 小时${dayEnd}没有给${you()}发提醒`
      :`近 24 小时${dayEnd}给${you()}发了 ${countText(totalSource,'total',totals.total)} 次提醒${multi} · ${perChannel||(allArrived?'全部到了':validCount(totals.sent)?`到了 ${countText(totalSource,'sent',totals.sent)} 次`:`已到次数：${U.offline?.()?U.offlineCardText():U.waitMissing(readState?.nextAt,totalSource?.missing?.sent?.text,readState?.readFailed)}`)}`;
    const row=all[0];
    const gaps=d.coverage?.gaps||[],failed=d.read_error??(gaps.some(g=>g.reason==='log_unavailable')||/打不开|读取失败|读取超时/.test(provided(d.gap)||''));
    const sourceAt=Object.hasOwn(d,'source_at')?d.source_at:observed?.to??d.coverage?.at??d.at,stale=d.gray_reason==='stale'||d.q==='stale'||d.stale===true||d.state==='stale';
    const cutoffOnly=v=>{
      const text=U.sp(v),time=/(?:((?:\d{4}-)?\d\d-\d\d)\s+)?(\d\d:\d\d)/.exec(text);
      const sourceDay=Number.isFinite(parse(sourceAt))?beijingDay(parse(sourceAt)):'';
      return time&&time[2]===U.time(sourceAt)&&(!time[1]||(sourceDay?(time[1].length===10?time[1]===sourceDay:time[1]===sourceDay.slice(5)):time[1].endsWith(U.date(sourceAt).slice(-5))))&&
        (U.isReadingCutoff(v)||/^(?:上次记录于|沿用)\s*\d/.test(text));
    };
    const oldReading=stale&&!failed&&['gray','off'].includes(d.level)&&Number.isFinite(parse(sourceAt));
    const staleLine=oldReading?`数据截至 ${stamp(sourceAt)}`:'';
    // 后台的 why 是第一条没到的结果类别（“结果未知”这类），首屏那句已经说清，不再重复。
    // 新旧汇总句和上面逐条点名的是同一组数，有那一行时不再说第二遍（M278）
    const ownWhy=issues.length&&typeof d.why==='string'?d.why.split('；').filter(s=>!/^(?:有\s*\d+\s*件事要留意|(?:通知尚未确认送达|通知发送失败|这次通知还不知道发没发出去)(?:等\s*\d+\s*项)?[。]?)$/.test(U.sp(s))).join('；'):d.why;
    const why=oldReading&&cutoffOnly(ownWhy)||/^(?:结果未确认|结果未知|失败|未开始)$/.test(U.sp(ownWhy||''))?'':ownWhy;
    const missingNames={...gapNames,at:'发完的时刻',queue_seconds:'排队用时',send_seconds:'发送用时',delivery24:'近 24 小时的统计',delivery7:'近 7 天的统计',attention_rows:'没到的清单',...d.missing_names};
    // 没到的那几条上一行已经逐条点名，这里不再另写“N 项要处理”
    const header=U.status({...d,gray_count:undefined,attention_count:issues.length?0:d.attention_count,why:why||(!failed&&['gray','off'].includes(d.level)&&!oldReading?'通知记录没有更新':undefined),
      stale_text:oldReading?staleLine:d.stale_text},{missingNames,showZeroFixing:false,cutoffShown:oldReading?cutoffOnly:undefined});
    const namedMissing=header.tone==='gray'?[]:Object.entries(d.missing||{}).map(([key,reason])=>combine([missingNames[key]||(/[\u3400-\u9fff]/.test(key)?key:''),/[\u3400-\u9fff]/.test(reason)||typeof reason==='object'?reason:'']));
    const coverageNotes=[...new Set([...(d.coverage?.missing||[]),...namedMissing,...sources.filter(incomplete).map(o=>o.gap),...gaps.map(g=>g.text||combine([gapNames[g.reason]&&'缺'+gapNames[g.reason],interval(g.from,g.to)]))])].filter(v=>v&&!(oldReading&&cutoffOnly(v)));
    U.html($('head'),header.lamp+(missingTotal?`<span class="row__sub">${U.nowrap(headline)}</span>`:U.head(headline,{lamp:false})));
    const problems=problemLine(issues);
    U.html($('note'),problems?`${esc(problems)} <a class="more" href="#attention">看是哪几次 ›</a>`:'');
    U.html($('latest'),row?`最近一次：${shown(stamp(at(row)),'时刻')}，发到${shown(channel(row),'渠道')}，${shown(stateWord(row),'到没到')}`:'');
    const attentionNote=$('attention-note');
    // 后台在读数停了、停之前是红灯时写“最后读到 11-25 11:43 时通知发送失败”（时刻是那次告警的时刻），读着不知道在说什么：显示时改成说红灯从哪来
    const redNote=typeof header.note==='string'?header.note.replace(/^最后读到 ((?:\d{2}-\d{2} )?\d{2}:\d{2}) 时/,'亮红灯是因为 $1 记到'):header.note;
    U.html(attentionNote,[redNote].filter(Boolean).map(line=>`<span>${line}</span>`).join(''));
    attentionNote.hidden=!attentionNote.innerHTML;
    U.html($('coverage-note'),coverageNotes.map(v=>typeof v==='string'?esc(plainGap(v)):shown(v,'记录范围')).filter(Boolean).join(' · '));
    $('coverage-note').hidden=!$('coverage-note').innerHTML;
    const bounds=[times.at(-1),times[0],...sources.flatMap(o=>[o.records_window?.from,o.records_window?.to])]
      .filter(t=>Number.isFinite(parse(t))).sort((a,b)=>parse(a)-parse(b));
    const span=interval(bounds[0],bounds.at(-1));
    historyScope=Array.isArray(d.rows)?`已读到 ${all.length} 次${span?`（${span}）`:''}`:'';
    const week=d.delivery7?.channels,weekSent=Array.isArray(week)&&week.every(r=>validCount(r.sent)&&validCount(r.total))?[week.reduce((n,r)=>n+r.sent,0),week.reduce((n,r)=>n+r.total,0)]:null;
    const weekEnd=Number.isFinite(parse(d.delivery7?.to))?`（截至 ${stamp(d.delivery7.to)}）`:'';
    U.html($('all-sub'),weekSent?`近 7 天${weekEnd}${weekSent[1]} 次，到了 ${weekSent[0]} 次 · 里面有每小时的走势和每一次的明细`:'近 7 天的比例、每小时的走势和每一次的明细');
    L.tone(hero,header.tone);paint();updateHistoryControl();if(first){first=false;boards.attention.open('attention',true);boards.overview.open('overview',true);boards.history.open('history',true);}
    // 统计和历史一起画完后再定位，前面的明细和曲线占好位置才不会把落点推走。
    if (historyPending && Array.isArray(d.rows)) requestAnimationFrame(() => {
      if (!historyPending || location.hash !== '#history') return;
      historyPending = false;
      $('history').scrollIntoView({ block: 'start', behavior: 'instant' });
      $('topbar').dispatchEvent(new Event('live:anchor-landed'));
    });
  }
  paint();boards.attention.open('attention',true);
  window.Live.watch(resource,null,{
    data(d,meta){
      const kind=audience(meta),sameViewer=kind===reading?.audience,available=Array.isArray(d?.rows)||!!(d?.delivery24||d?.delivery7);
      if(!available&&sameViewer&&shown_&&!meta.withdrawn&&!meta.publicationRevoked)return;
      const version=available?snapshot(d,meta):null;
      viewer=meta.viewer.kind;redraw=true;
      $('items-link').textContent=`等${you()}的事 ›`;
      if(available&&sameViewer&&version===reading.version&&cursorOf(d)===cursorOf(reading.first)&&
          JSON.stringify(d.rows)===JSON.stringify(reading.first.rows)){
        reading.first=d;reading.sources[0]=d;
        return;
      }
      if(!available||!sameViewer){shown_=null;emailOpenScope=null;$('email-gaps').open=false;}
      reading=available?{audience:kind,version,first:d,rows:[],ids:new Set(),next:cursorOf(d),sources:[d]}:null;
      if(Array.isArray(d?.rows))appendRows(reading,d.rows);
    },
    link(s){
      readState=s;
      const fallback=s.fallbackNote||s.meta?.fallbackNote;
      bar?.set(s.offline?{...s,cutoffAt:null}:s);L.offline(s.offline);
      const draw=redraw||now!==s.now||cutoff!==s.cutoffAt;
      now=s.now;cutoff=s.cutoffAt;
      if(redraw&&!reading){phase='none';clearDelivery();}
      else if(reading&&!shown_)show(reading);
      else if(reading&&reading!==shown_&&Array.isArray(reading.first.rows)&&!collecting&&!reading.failed&&!s.offline){
        if(reading.next&&shown_.sources.length>1)collect(shown_.sources.length);
        else show(reading);
      } else if(shown_&&draw&&!collecting&&(reading===shown_||s.offline))renderDelivery(shown_);
      redraw=false;
      const retained=shown_&&reading&&reading!==shown_?shown_.first:null;
      const oldAt=retained?.source_at||retained?.window?.to||retained?.at||(fallback&&['copy','fallback'].includes(s.meta?.source)?s.shownAt:null);
      U.blockNote(hero.querySelector('.card__body'),!s.offline&&Number.isFinite(parse(oldAt))?{...s,fallbackNote:`${stamp(oldAt)} 的通知记录`}:s);
    },
    phase(s){readState=s;phase=s.phase;if(!s.data){heroRead.set(s);Object.values(boards).forEach(b=>b.phase(s));if(s.phase==='none')clearDelivery();}}
  });
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('is-ready')));
})();
