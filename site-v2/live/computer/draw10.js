(() => {
  const U = window.LiveUI, E = U.esc;
  const stamp = at => at && Number.isFinite(Date.parse(at)) ? [U.date(at), U.time(at)].filter(Boolean).join(' ') : '';
  const allowed = (x, viewer) => x && x.visibility !== 'pending'
    && (viewer === 'owner' || !(x.visibility === 'owner' || x.public === 'owner' || x.hidden || x.hidden_block || x.rewrite === 'pending'));
  const field = (value, name, kind) => U.fieldHtml(value, { name, kind });
  const fieldValue = value => value && typeof value === 'object' ? value.value ?? value.text ?? value.label : value;
  const chinese = value => typeof value === 'string' && /[\u3400-\u9fff]/.test(value);
  const dotted = (...values) => values.filter(Boolean).join(' · ');
  const grayLamp = () => U.status({ level: 'gray' }, { small: true }).lamp;
  const cutoff = at => `<span class="computer-net-cutoff">${grayLamp()}${E(at)}</span>`;
  function officialFailure(error) {
    if (/无法连|连不上|超时|中断|断开|\b(?:TLS|EOF|timeout)\b/i.test(error)) return '连不上官方状态页';
    if (/回包无法读取|内容认不出/.test(error)) return '官方状态页的内容读不出来';
    return '';
  }
  function official(d, viewer = 'public', visitorAt) {
    const ext = d?.external;
    if (!allowed(ext, viewer)) return '';
    if (!ext.official_status?.length) {
      return ext.official_notice_zh
        ? `<section class="computer-official" data-state="notice"><p class="computer-official__pill" data-tone="amber"><i class="computer-official__dot" aria-hidden="true"></i><span>${field(ext.official_notice_zh, '官方通告', viewer)}</span></p></section>`
        : '';
    }
    const items = ext.official_status.filter(x => allowed(x, viewer)).map(x => {
      const rawName = x.name ?? (x.id === 'claude' ? 'Claude' : x.id === 'openai' ? 'OpenAI' : x.id);
      const nameHtml = field(rawName, '服务名称', viewer);
      const issue = ({ minor: '部分服务异常', major: '服务严重异常', critical: '重大故障' })[x.state];
      const at = stamp(x.at), ts = Date.parse(x.at), known = x.state != null;
      const state = issue || ({ none: '运行正常', maintenance: '正在维护' })[x.state] || (known ? `官方标为 ${x.state}` : '还没取到过');
      const stale = known && (!at || U.offline() || U.isStale(x) || x.gap || x.refresh_error
        || (Number.isFinite(x.stale_after) && (Date.parse(visitorAt) || Date.now()) - ts > x.stale_after * 1000));
      const attempt = U.archiveStamp(x.refresh_attempted_at);
      const reason = x.refresh_error && officialFailure(x.refresh_error);
      const suffix = reason ? `，${reason}` : '';
      const failure = x.refresh_error && `${[attempt, '查询失败'].filter(Boolean).join(' ')}${suffix}`;
      const fallback = issue ? `${issue}，官方已发通告` : '官方已发通告';
      const notices = (x.incidents || []).filter(i => allowed(i, viewer)).map(i => {
        const summary = [i.summary_zh, i.title].find(v => v && (!allowed(v, viewer) || chinese(fieldValue(v))));
        const original = allowed(i.title, viewer) && fieldValue(i.title);
        const details = typeof original === 'string' && original.trim() && original !== fieldValue(summary)
          ? `<details class="vz-more"><summary class="more">官方原文</summary>${E(original)}</details>` : '';
        const announced = stamp(i.announced_at);
        return `<div class="computer-official__incident"><p class="row__sub">${dotted(summary ? field(summary, '通告摘要', viewer) : fallback, announced && `通告 ${E(announced)}`)}</p>${details}</div>`;
      });
      const healthy = x.state === 'none' && !notices.length && !stale && !x.refresh_error;
      const severity = x.state === 'major' || x.state === 'critical' ? 'red'
        : issue || x.state === 'maintenance' || notices.length || x.refresh_error ? 'amber' : 'gray';
      const tone = U.offline() ? 'gray' : stale && !issue && !notices.length && !x.refresh_error ? 'gray' : severity;
      const badge = x.refresh_error ? '查询失败'
        : !known ? '还没取到过'
        : stale ? `上次：${state}`
        : x.state === 'none' && notices.length ? '官方已发通告'
        : state;
      return { nameHtml, at, ts, state, stale, failure, notices, healthy, tone, badge };
    });
    if (!items.length) return '';
    const mergedTime = list => {
      const unique = [...new Set(list.map(i => i.at).filter(Boolean))];
      if (!unique.length) return '';
      if (unique.length === 1) return unique[0];
      const earliest = list.filter(i => i.at && Number.isFinite(i.ts)).sort((a, b) => a.ts - b.ts)[0];
      return earliest ? `截至 ${earliest.at}` : unique[0];
    };
    const healthy = items.filter(i => i.healthy), abnormal = items.filter(i => !i.healthy);
    if (!abnormal.length) {
      const names = healthy.map(i => i.nameHtml).join('、');
      const time = mergedTime(healthy);
      return `<section class="computer-official" data-state="ok"><p class="computer-official__pill" data-tone="ok"><i class="computer-official__dot" aria-hidden="true"></i><span>厂商官方服务器正常（${names} 状态页）${time ? ` · <time class="computer-official__time">${E(time)}</time>` : ''}</span></p></section>`;
    }
    const alerts = abnormal.map(i => {
      const meta = dotted(
        i.stale && i.failure ? E(`上次查到的状态是“${i.state}”`) : '',
        i.stale ? cutoff(i.at || '查询时间不详') : E(i.at),
        E(i.failure || '')
      );
      return `<article class="computer-official__alert" data-tone="${i.tone}"><p class="computer-official__head"><i class="computer-official__dot" aria-hidden="true"></i><b>${i.nameHtml} 官网状态页</b><span class="computer-official__badge">${E(i.badge)}</span>${meta ? `<span class="computer-official__meta">${meta}</span>` : ''}</p>${i.notices.join('')}</article>`;
    }).join('');
    const quiet = healthy.length ? (() => {
      const names = healthy.map(i => i.nameHtml).join('、');
      const time = mergedTime(healthy);
      return `<p class="computer-official__quiet"><i class="computer-official__dot" aria-hidden="true"></i><span>其余官方服务器正常（${names} 状态页）${time ? ` · <time class="computer-official__time">${E(time)}</time>` : ''}</span></p>`;
    })() : '';
    return `<section class="computer-official" data-state="alert">${alerts}${quiet}</section>`;
  }
  const LOGIN_TEXT = { authenticated: '已登录', expired: '登录已过期', unconfigured: '未登录', timeout: '检查超时' };
  function loginText(x) {
    if (x.status == null && !x.checked_at) return '';
    const text = typeof x.text === 'string' ? x.text.trim() : '';
    if (text && !/^(?:状态未知|未核实)[。.]?$/.test(text)) return text;
    // 一周才查一次，不写几秒后再读（M1841）
    if (x.status === 'unknown' && x.checked_at) return U.offline() ? U.offlineCardText() : '登录这次没查出结果';
    return LOGIN_TEXT[x.status] || '';
  }
  // 最近一次确认到的登录结果（后台 last_confirmed_status、last_confirmed_at）：跟这次检查不是同一次时并排写出来，
  // 比如这次检查超时、最近确认已登录是几天前；就是这一次的结果时不重复写（M1625）
  const CONFIRMED_TEXT = { authenticated: '已登录', expired: '登录已过期', unconfigured: '未登录' };
  const confirmedText = x => {
    const word = CONFIRMED_TEXT[x.last_confirmed_status], at = stamp(x.last_confirmed_at);
    const same = x.status === x.last_confirmed_status && Date.parse(x.checked_at) === Date.parse(x.last_confirmed_at);
    return word && at && !same ? `最近确认${word} ${at}` : '';
  };
  const checkTime = at => U.archiveStamp(at) || stamp(at);
  const lamp = level => U.status({ level: U.offline() ? 'gray' : level }, { small: true }).lamp;
  function timeTag(at) {
    const text = checkTime(at);
    return text ? `<time datetime="${E(at)}">${E(text)}</time>` : '';
  }
  function interval(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return '';
    const [n, unit] = [[604800, '周'], [86400, '天'], [3600, '小时'], [60, '分钟'], [1, '秒']].find(([n]) => !(seconds % n));
    return `每${seconds === n && n >= 86400 ? '' : ` ${seconds / n} `}${unit}查一次`;
  }
  function loginItemStale(x, source, nowMs) {
    if (x.stale === true) return true;
    const limit = Number(source?.stale_after);
    const ts = Date.parse(x.checked_at);
    return Number.isFinite(limit) && limit > 0 && Number.isFinite(ts) && Number.isFinite(nowMs) && (nowMs - ts) > limit * 1000;
  }
  function loginPill(x, viewer, source, nowMs) {
    const stale = loginItemStale(x, source, nowMs);
    const baseLevel = x.status === 'expired' ? 'red' : x.status === 'authenticated' ? 'ok' : x.status ? 'yellow' : 'gray';
    const level = stale && baseLevel !== 'red' ? 'gray' : baseLevel;
    const rawStatement = loginText(x) || (x.checked_at ? '登录这次没查出结果' : '尚无检查记录');
    const statement = stale && x.checked_at ? `上次：${rawStatement}` : rawStatement;
    const issue = allowed(x.search_issue, viewer) && x.search_issue;
    const confirmed = confirmedText(x);
    return `<li class="account-pill" data-level="${level}">${lamp(level)}<b>${field(x.name, '网站名称', viewer)}</b>
      <span>${E(statement)}</span>${timeTag(x.checked_at)}
      ${confirmed ? `<small>${E(confirmed)}</small>` : ''}
      ${issue?.text ? `<small class="account-search">${field(issue.text, '搜索情况', viewer)} ${E(checkTime(issue.checked_at))}</small>` : ''}</li>`;
  }
  function loginSummary(items, source, nowMs) {
    if (!items.length) return '';
    const total = items.length, expired = items.filter(x => x.status === 'expired').length;
    const stale = items.filter(x => loginItemStale(x, source, nowMs)).length;
    const ok = items.filter(x => x.status === 'authenticated' && !loginItemStale(x, source, nowMs)).length;
    const signedOut = items.filter(x => x.status === 'unconfigured' && !loginItemStale(x, source, nowMs)).length;
    const unknown = total - ok - expired - signedOut - items.filter(x => x.status !== 'expired' && loginItemStale(x, source, nowMs)).length;
    const blocked = items.filter(x => x.search_issue?.text).length;
    return dotted(ok === total ? `${total} 个站都登着` : `${ok} 个站已登录`, expired && `${expired} 个已过期`,
      signedOut && `${signedOut} 个未登录`, stale && `${stale} 个待重查`, unknown > 0 && `${unknown} 个还未确认`, blocked && `${blocked} 个站搜索受阻`);
  }
  const yuan = n => `${n.toFixed(2)} 元`;
  function balanceState(name, row, viewer = 'owner') {
    const value = row?.balance_yuan, threshold = row?.threshold_yuan;
    const known = Number.isFinite(value), masked = !known && row?.balance_hidden === true;
    const current = (known || masked) && row.q === 'ok' && Number.isFinite(Date.parse(row.at)) &&
      !(row.stale_after > 0 && Date.parse(window.Live.clock()) - Date.parse(row.at) > row.stale_after * 1000);
    const low = current && row.low_balance === true;
    const level = low ? 'red' : current && row.low_balance === false ? 'ok' : 'gray';
    const limit = Number.isFinite(threshold) ? `${name}低于 ${threshold} 元` : '';
    const amount = known && low && Number(value.toFixed(2)) >= threshold ? `${value} 元` : known && yuan(value);
    const remaining = known ? `${current ? '' : '上次'}${value < 0 ? '余额' : '剩'} ${amount}`
      : masked ? `${current ? '' : '上次'}${row.low_balance === true ? '余额不足' : row.low_balance === false ? '余额够' : ''}` : '';
    const costs = row?.costs, days = costs?.days_remaining_rounded ?? costs?.days_remaining;
    const daysText = (known ? value > 0 : masked) && Number.isFinite(days) && days >= 0
      ? `${current && !U.isStale(costs) ? '够用' : '上次估计可用'}${Math.round(days) ? `约 ${Math.round(days)} 天` : '不到 1 天'}` : '';
    const spends = dotted(daysText,
      Number.isFinite(costs?.month_spend_yuan) && `${U.isStale(costs) ? '账期花费' : '本月花了'} ${yuan(costs.month_spend_yuan)}`);
    const extra = dotted(low && limit && `低于提醒线 ${threshold} 元`, spends);
    const recovered = level === 'ok' && checkTime(row.recovered_at);
    const note = dotted(!current && (row?.gap || (known || masked ? '余额待更新' : U.waitMissing(null, `${name}余额待补读数`))),
      recovered && `${recovered} 余额已恢复`, spends && costs.at && `花费按${U.isStale(costs) ? '上次' : ''} ${checkTime(costs.at)} 的数`, costs?.gap);
    return { name, level, limit, every: interval(row?.refresh_seconds), note,
      html: `<span class="account-pill" data-level="${level}">${lamp(level)}<b>${name}</b>
        ${remaining && `<span>${E(remaining)}</span>`}${extra && `<span>${E(extra)}</span>`}${timeTag(row?.at)}</span>` };
  }
  function balances(d, href, viewer = 'owner') {
    const rows = [balanceState('阿里云', d?.aliyun, viewer), balanceState('DeepSeek', d?.deepseek, viewer)];
    const names = level => rows.filter(b => b.level === level).map(b => b.name).join('、');
    const low = names('red'), missing = names('gray');
    const line = dotted(low && `${low} 余额不够，${U.addressed('要你充值', viewer)}`, missing && `${missing} 余额待更新`) || '余额都够';
    const action = `<a class="more" href="${E(href)}">${E(U.addressed('要你做\u00a0›', viewer))}</a>`;
    const pills = rows.map(b => `<div>${b.html}${b.level === 'red' ? action : ''}</div>`).join('');
    const notes = rows.filter(b => b.note).map(b => `${b.name} · ${E(b.note)}`).join('　');
    const pace = rows[0].every && rows[0].every === rows[1].every ? `余额${rows[0].every}` :
      rows.filter(b => b.every).map(b => `${b.name} ${b.every}`).join('，');
    const limits = rows.map(b => b.limit).filter(Boolean);
    const reminder = [pace, limits.length && `${limits.join('、')}时提醒充值，充到各自的提醒线后自动撤下`].filter(Boolean).join('。');
    const ownerTag = viewer === 'owner'
      ? U.visitorHiddenTag('具体余额数字和可用天数', '访客能看到余额是否够用、云服务花费和提醒线，看不到具体余额数字与可用天数', 'owner', '具体余额访客看不到')
      : '';
    return { line, low, missing, reminder, html: `<div class="account-balances"><strong>余额</strong>${pills}
      ${ownerTag}</div>${notes && `<p class="account-note">${notes}</p>`}` };
  }
  function accounts(d, viewer, href, missing) {
    const source = allowed(d?.site_logins, viewer) && d.site_logins;
    const items = (source?.items || []).filter(x => allowed(x, viewer));
    const latest = items.reduce((at, x) => Date.parse(x.checked_at) > (Date.parse(at) || 0) ? x.checked_at : at, null);
    const nowMs = Date.parse(window.Live?.clock?.()) || Date.now();
    const blockStale = source?.q === 'stale'
      || (Number(source?.stale_after) > 0 && latest && (nowMs - Date.parse(latest)) > Number(source.stale_after) * 1000);
    const every = interval(source?.refresh_seconds);
    const owner = viewer === 'owner', money = d && allowed(d.balances, viewer) && balances(d.balances, href, viewer);
    const check = [`AI 用${U.you(viewer)}的账号去这些站搜东西、查记录`, every,
      latest && `${blockStale ? '上次检查' : '最近检查'} ${stamp(latest)}`].filter(Boolean).join(' · ');
    const names = items.length ? `<ul class="computer-logins">${items.map(x => loginPill(x, viewer, source, nowMs)).join('')}</ul>` :
      `<p>${E(missing)}</p>`;
    const instructions = U.addressed('常用搜索站查出登录过期会先列入「要你知道」，平时不自动重登；下次搜索用到该站时由当次 AI 登录恢复，或你顺手登录后自动撤下。GitHub 客户端失效另行提醒。', viewer);
    const content = `<p class="account-note">${E(check)}</p>${names}${money?.html || ''}
      <div class="account-notes"><p>按需补搜，不在定期检查里。<b>百度网页</b> 不用登录 · <b>Gemini</b> 走 Antigravity</p>
      <p>${instructions}</p>
      ${money?.reminder ? `<p>${E(U.sp(money.reminder))}。</p>` : ''}</div>`;
    const red = money?.low || items.some(x => x.status === 'expired');
    const warn = !items.length || blockStale || money?.missing || items.some(x => x.status !== 'authenticated' || loginItemStale(x, source, nowMs) || x.search_issue?.text);
    return { key: 'accounts', name: money || owner ? '账号和余额' : '账号登录', pic: '/live/img/route-flowers.webp', palette: ['pink', 'apricot'],
      line: dotted(loginSummary(items, source, nowMs), money?.line), level: !d ? 'none' : red ? 'red' : warn ? 'yellow' : 'ok', content,
      build: el => ({ set: group => U.html(el, group.content) }) };
  }
  function screenReading(s, render, withHz = false) {
    const numbers = [s?.width, s?.height], dimensions = numbers.every(Number.isFinite) ? render(numbers.join('×'), '分辨率')
      : numbers.some(n => n && typeof n === 'object')
        ? numbers.map((n, i) => n == null ? '' : render(n, i ? '高度' : '宽度')).filter(Boolean).join(' · ')
        : render(U.collectionText('分辨率', s, null, 'resolution'), '分辨率');
    const hz = withHz && (Number.isFinite(s?.hz) ? render(`${s.hz} Hz`, '刷新率')
      : render(s?.hz ?? U.collectionText('刷新率', s, null, 'hz'), '刷新率'));
    return [dimensions, hz].filter(Boolean).join(' · ');
  }
  function streaming(s, viewer, project) {
    if (!allowed(s, viewer)) return '';
    const metrics = allowed(project, viewer) && (viewer === 'owner' || project.guard !== 'owner')
      ? project.sections?.flatMap(g => g.metrics || []) || [] : [];
    const find = id => metrics.find(m => m.id === id && allowed(m, viewer) && allowed(m.value, viewer));
    const picture = find('picture'), last = find('last_connection');
    const lastAt = typeof last?.value === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(last.value)
      ? last.value.replace(' ', 'T') + '+08:00' : '';
    const sourcedAt = metric => stamp(metric?.source_at ?? metric?.at);
    const from = metric => sourcedAt(metric) ? ` · ${U.isStale(metric) ? '最后读到' : '读数时间'} ${E(sourcedAt(metric))}` : '';
    const render = (value, label) => typeof value === 'object' ? field(value, label, viewer) : U.nowrap(value);
    const n = (key, unit) => Number.isFinite(s[key]) ? render(`${s[key]} ${unit}`)
      : s[key] && typeof s[key] === 'object' ? render(s[key], key)
        : s.missing?.[key] && s.missing[key] !== '没有记录' ? render(U.collectionText('', s, null, key)) : '';
    const hasScreenData = d => d && [d.width, d.height, d.hz, d.missing].some(v => v != null);
    const projectPicture = !hasScreenData(s.capture) && sourcedAt(picture) &&
      ['width', 'height', 'hz'].some(k => Number.isFinite(picture.value?.[k]) && picture.value[k] > 0);
    const projectStart = !stamp(s.started_at) && stamp(lastAt);
    const rows = [['最近接入', render(stamp(s.started_at) || projectStart) +
      (projectStart && (!projectPicture || sourcedAt(last) !== sourcedAt(picture)) ? from(last) : '')],
      ['时长', n('duration_seconds', '秒')]];
    if (projectPicture || hasScreenData(s.capture)) {
      rows.push(['台式机捕获设置', screenReading(projectPicture ? picture.value : s.capture, render, true)
        + (projectPicture ? from(picture) : '') + ' · 这是台式机发出去的设置，笔记本上实际看到的画质看下面']);
    }
    const client = [['客户端分辨率', hasScreenData(s.resolution) && screenReading(s.resolution, render)],
      ['客户端帧率', n('fps', '帧/秒')], ['丢帧', n('dropped_frames', '帧')], ['延迟', n('latency_ms', 'ms')]];
    rows.push(...client);
    const noClientRecord = !client.some(([, value]) => value)
      && ['resolution', 'fps', 'dropped_frames', 'latency_ms'].every(key => s.missing?.[key] === '没有记录');
    const known = rows.filter(([, v]) => v), note = [
      noClientRecord && '笔记本上实际看到的分辨率、帧率、丢帧和延迟，这一场没有笔记本端的记录',
      s.gap && field(s.gap, '串流记录的缺口', viewer),
      stamp(s.source_at ?? s.at) && `${U.isStale(s) ? '最后读到' : '读数时间'} ${render(stamp(s.source_at ?? s.at))}`,
    ].filter(Boolean).join(' · ');
    if (!known.length && !note) return '';
    return `<details class="vz-more"><summary class="more">最近一次串流</summary>${known.map(([k, v]) => `<p class="row__sub">${E(k)} · ${v}</p>`).join('')}${note ? `<p class="row__sub">${note}</p>` : ''}</details>`;
  }
  window.ComputerDraw10 = { network: official, official, accounts, streaming, screenReading };
})();
