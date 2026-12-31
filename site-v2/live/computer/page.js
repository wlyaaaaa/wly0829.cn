// 实况第二层：电脑（样板：数据多的页“一组一行，点开成章”）。
// 页头：一幅打开的玻璃机箱，读数标签直接标在画上；第一句下面“几组里几组要留意”、各自一句原因、设备三颗小药丸。
// 组的级别只认 /computer 的 groups；没给级别就只列读数。
// 数只从 Live 来；null 写“还没读到”，不当 0。
(() => {
  'use strict';
  const U = window.LiveUI;
  const Light = window.LiveLight;
  const Chart = window.LiveChart;
  const V = window.LiveViz;
  const Stat = window.ComputerStat;
  const { esc, sp } = U;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const offline = () => !!U.offline?.();
  const offlineWait = () => offline() && !!(window.Live?.offlineLoading?.() || window.Live?.fallbackLoading?.());
  const unread = (state = lastState, reason = '', failed = state?.readFailed) => offline() ? U.offlineCardText() : U.waitMissing(state?.nextAt, reason, failed);
  const missing = (d, key) => offline() ? U.offlineCardText() : computer || lastState?.readFailed
    ? unread(lastState, fieldGap(d, key) || d?.gap || d?.reason, d?.read_error || lastState?.readFailed) : U.waitWord;
  function fieldGap(d, key) {
    const gap = d?.missing?.[key];
    return gap && typeof gap === 'object' ? U.fieldText({ ...gap, text: gap.text || gap.reason }, netViewer) : gap;
  }
  const publicationRevoked = meta => !!meta?.publicationRevoked;
  const daysText = n => n < 1 ? '不到 1 天' : n < 365 ? `${Math.round(n)} 天` : `${Math.round(n / 365)} 年`;
  const fullText = n => n == null ? '' : `${n < 1 ? '' : '约 '}${daysText(n)}满`;
  // “约 N 天满”按后台给的日均增速算；写明按多快算的，免得和存储页的一周涨幅对不上还看不出为什么。
  const fullBasis = m => {
    const f = m?.forecast, rate = f?.daily_growth_bytes, days = (Date.parse(f?.to) - Date.parse(f?.from)) / 864e5;
    return Number.isFinite(rate) && rate > 0 ? `按${days > 1 ? `近 ${Math.round(days)} 天` : ''}平均每天多用 ${Chart.value(rate / 2 ** 30, 'GB')} 算` : '';
  };
  const route = (path) => path + (params.has('fixture') ? `${path.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}` : '');

  const hero = $('hero');
  const part = (name) => hero.querySelector(`[data-part="${name}"]`) || document.querySelector(`[data-part="${name}"]`);
  const notices = $('notices');
  Light.add(hero);
  function showUnread(card, name, failed, message = `${name}：${unread()}`) {
    if (!card) return;
    card.classList.toggle('is-unread', failed);
    let say = card.querySelector('[data-unread]');
    if (failed && !say) { say = document.createElement('p'); say.dataset.unread = ''; say.className = 'computer-chart-end'; card.querySelector('.card__body').append(say); }
    if (say) { say.hidden = !failed; U.html(say, failed ? esc(message) : ''); }
  }
  const stabilityMissing = (d, key) => offline() ? U.offlineCardText() : U.waitMissing(null,
    key === 'clean_restart' && (fieldGap(d.counts, key) || d.counts?.gap) || fieldGap(d, key) ||
    key === 'recent' && fieldGap(d, 'events') || d.gap || d.text || d.reason, d.read_error || stabilityState?.readFailed);
  const stabilityCount = d => d.counts?.clean_restart;
  const stabilityEvents = d => d.events || d.recent;
  function stabilityDetails(d) {
    const kinds = { bugcheck: '蓝屏', unexpected_power_loss: '非正常关机', whea_corrected: '硬件纠错', whea_fatal: '致命硬件错误', disk_error: '磁盘错误', clean_restart: '正常重启或关机' };
    const stamp = at => at && typeof at === 'object' ? U.fieldHtml(at, { name: '事件时间' }) : dateTimeAt(at);
    const count = stabilityCount(d);
    const rows = count == null ? '' : `<dl class="stability-counts"><div><dt>${kinds.clean_restart}</dt><dd>${U.fieldHtml(typeof count === 'object' ? count : Stat.text(count, '', d.counts, 'clean_restart'), { name: kinds.clean_restart })}</dd></div></dl>`;
    const recent = stabilityEvents(d)?.filter(r => r.kind !== 'clean_restart').sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const gaps = new Map();
    const gap = (key, name) => {
      const reason = stabilityMissing(d, key);
      gaps.set(reason, [...(gaps.get(reason) || []), name]);
    };
    if (!recent) gap('events', '事件时间带');
    if (count == null) gap('clean_restart', kinds.clean_restart);
    if (!recent) gap('recent', '异常事件');
    const timeline = recent ? window.LiveEvents.render(d, () => {
      const reason = stabilityMissing(d, 'events'), names = gaps.get(reason);
      if (names) gaps.delete(reason);
      return names ? `${names.join('、')} · ${reason}` : reason;
    }) : '';
    const missingLines = gaps.size ? `<div class="stability-gaps">${[...gaps].map(([reason, names]) => `<p class="row__sub">${names.join('、')} · ${esc(reason)}</p>`).join('')}</div>` : '';
    // 同一分钟里一模一样的记录合成一行写“× 次数”，和上面时间带的合点一致。
    const merged = list => list.reduce((out, r) => {
      const key = typeof r.text === 'object' || typeof r.at === 'object' ? null : `${r.kind}|${sp(r.text || '')}|${stamp(r.at)}`, last = out.at(-1);
      if (key && last?.key === key) last.times++; else out.push({ ...r, key, times: 1 });
      return out;
    }, []);
    const list = rows => `<ul class="rows stability-events">${U.mergePrivateRows(rows, { value: r => r.text, kind: netViewer }).map(r => r.private_count ? `<li class="row">${U.privateSummary(r.private_count, { unit: '条' })}</li>` : `<li class="row"><div class="row__text"><p class="row__main">${U.fieldHtml(typeof r.text === 'object' ? r.text : sp(r.text || kinds[r.kind] || '').replaceAll('磁盘错误记录', '磁盘错误'), { name: '异常事件' })}${r.times > 1 ? ` <span class="stability-times">× ${r.times}</span>` : ''}</p><p class="row__sub"><time>${stamp(r.at)}</time></p></div></li>`).join('')}</ul>`;
    const note = U.olderNote?.(d?.at, d);
    const shown = recent ? merged(recent) : [], rest = shown.slice(5).reduce((n, r) => n + (r.times || 1), 0);
    return `${timeline}${note ? `<p class="row__sub">${U.fieldHtml(note, { name: '读数时间' })}</p>` : ''}${rows}${missingLines}${window.DisplayRecovery?.html() || ''}
      ${count != null && Stat.gap(d.counts, 'clean_restart') ? `<p class="row__sub">${U.fieldHtml(Stat.gap(d.counts, 'clean_restart'), { name: '正常重启或关机' })}</p>` : ''}${recent ? `<p class="l2-part">异常事件 · ${U.fieldHtml(Stat.text(recent.length, '条', d, 'events_count'), { name: '事件数量' })}</p>` : ''}${!recent ? '' : recent.length ? list(shown.slice(0, 5)) + (shown.length > 5 ? `<details class="vz-more" data-fold-count="${rest}"><summary class="more"><span class="stability-more">展开（还有 ${rest} 条）</span><span class="stability-less">收起</span> <span class="more__chev">›</span></summary>${list(shown.slice(5))}</details>` : '') : '<p class="row__sub">近 30 天没有异常记录</p>'}`;
  }
  let stabilityWatch = null, stabilityDetail = null, stabilityState, stabilityEl = null, recoveryPreview, startStability;
  const stabilityHost = $('stability-title').closest('section');
  stabilityHost.replaceChildren();
  stabilityHost.removeAttribute('aria-labelledby');
  const stabilityBoard = V.board(stabilityHost, { key: 'computer-stability' });
  function renderStability() {
    const s = computer?.stability;
    stabilityBoard.data({ series: [] });
    const counts = [...sp(s?.text).matchAll(/(蓝屏|非正常关机|硬件纠错|致命硬件错误|磁盘错误(?:记录)?)\s*(\d+)\s*次/g)].map(m => `${m[1].replace('磁盘错误记录', '磁盘错误')} ${m[2]} 次`);
    if (stabilityDetail?.counts?.disk_error != null && !counts.some(x => x.startsWith('磁盘错误'))) counts.push(`磁盘错误 ${Stat.text(stabilityDetail.counts.disk_error, '次', stabilityDetail.counts, 'disk_error')}`);
    const stabilityRange = stabilityDetail?.q === 'partial' || s?.q === 'partial' ? '近 30 天内已保留的日志' : '近 30 天';
    const d = stabilityDetail;
    const gaps = d ? [!d.events || !d.events_from || !d.events_to ? 'events' : '', !stabilityEvents(d) ? 'recent' : '', stabilityCount(d) == null ? 'clean_restart' : ''].filter(Boolean) : [];
    const summary = counts.length ? `${stabilityRange}：${counts.join('、')}` : s?.text || (offline() ? '' : d ? stabilityMissing(d, 'summary') : stabilityState?.readFailed ? unread(stabilityState) : U.waitWord);
    const say = sp(summary);
    const label = gaps.some(key => sp(stabilityMissing(d, key)) === say) ? '' : say;
    const revoked = !s && !d && mainRevoked;
    const line = revoked ? '' : d && gaps.length && !offline() ? label + U.againMark(stabilityState?.nextAt, label ? ' · ' : '') : summary;
    stabilityBoard.set([{ ...(d || s), level: undefined, reason: d ? '' : s?.reason, key: 'stability', name: '台式机稳不稳', line, palette: ['teal', 'violet'],
      ...(revoked && { wait: true }),
      fallbackLoading: !s && !stabilityDetail && offlineWait(),
      figures: [], build(el) {
        stabilityEl = el;
        recoveryPreview = document.createElement('div');
        recoveryPreview.hidden = true;
        el.after(recoveryPreview);
        return { set() {
        if (stabilityWatch) {
          if (stabilityWatch === true && offline() && !offlineWait() && !stabilityDetail) U.html(el, '');
          return;
        }
        U.html(el, U.waitCell(U.waitWord));
        // 电脑连不上又没存下来：卡顶那行已经写了“这块没存下来”，下面不再写第二遍（r83 返修）
        const read = U.reading(el, { ghost: U.ghost.rows(1), name: '台式机稳不稳', startedAt: null });
        // 先占位再订阅：浏览器里存过这份数时 Live.watch 会当场回调 data，data 里又 renderStability → set()，不占位会重复订阅、无限递归
        stabilityWatch = true;
        startStability = () => {
          if (stabilityWatch !== true) return;
          const href = computer?.stability?.href || 'computer/stability';
          read.set({ phase: 'idle', startedAt: Date.now() });
          stabilityWatch = window.Live.watch(href.replace(/^.*\/live\/v1\//, '').replace(/^\/__live\//, ''), null, {
          phase(st) {
            if (!st.data && !st.offline && !st.readFailed) read.set(st);
          },
          link(st) {
            const prev = stabilityState;
            stabilityState = st;
            stabilityDetail = st.data;
            if (st.data !== prev?.data || st.nextAt !== prev?.nextAt || st.offline !== prev?.offline || st.readFailed !== prev?.readFailed) {
              if (st.data) { U.html(el, stabilityDetails(st.data)); recoveryPreview.hidden = true; read.done(); }
              else if (!st.offline && st.meta?.publicationRevoked) read.set(st);
              else if (st.publicPaused || st.meta?.withdrawn) {
                U.html(el, esc(st.text));
                read.done(false);
              } else if (st.readFailed && !st.offline && computer?.stability?.text) read.set(st);
              else if (prev?.data || st.offline || st.readFailed) {
                U.html(el, st.offline && computer?.stability?.text ? esc(U.offlineCardText()) : '');
                read.done(false);
              }
              renderStability();
            }
            U.blockNote(el, st);
          },
          });
          watchDisplayRecovery(computer?.display_recovery?.href);
        };
        U.near(el.closest('.grp'), startStability, true);
        } };
      } }]);
    const subtitle = stabilityHost.querySelector('.grp__said');
    const word = subtitle?.textContent.trim();
    if (U.isWait(word)) {
      subtitle.innerHTML = U.waitCell(word, '台式机稳定性');
      V.cardLineTitle(subtitle.parentElement);
    }
    showUnread(stabilityBoard.cards()[0], '台式机稳不稳', !offline() && stateDone && !s && !stabilityDetail && !revoked);
    if (revoked) stabilityBoard.groupPhase('stability', lastState);
  }
  for (const a of document.querySelectorAll('.stage a[href^="/live/"]')) a.href = route(a.getAttribute('href'));

  const SUBPAGES = [['/live/storage/', '存储'], ['/live/traffic/', '海外流量'], ['/live/power/', '功耗'], ['/live/smooth/', '卡顿和游戏帧率'], ['/live/apps/', '谁在占'], ['/live/usage/', '使用时间'], ['/live/security/', '安全'], ['/live/environment/', '软件与环境'], ['/live/startup/', '自启动']];
  part('grafana').insertAdjacentHTML('beforebegin', SUBPAGES.map(([path, label]) => `<a href="${esc(route(path))}">${esc(label)} ›</a>`).join(''));

  // “‹ 实况”：从第一层点进来的，退回去（第一层记着原来滚到哪）；别处来的直接去第一层
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);

  // ================= 各组：名字、画、颜色、收着时的大数字、展开后的大图和小格 =================
  // series 按 id 取（/computer/charts）；group 是接口 series.group 的名字（Grafana 地址也按它找）。
  const sync = Chart.sync();
  const SERIES_HUE = { 'disk-read': 'blue', 'disk-write': 'apricot', download: 'teal', upload: 'pink' };
  const L = (id, label) => ({ id, label, hue: SERIES_HUE[id] });
  const GROUPS = [
    { key: 'cpu', group: 'CPU 和显卡', name: 'CPU 和显卡', pic: '/live/img/grp-cpu.webp', palette: ['teal', 'violet'],
      figures: [{ key: 'cpu', label: 'CPU', line: 'cpu', ceil: 100 }, { key: 'gpu', label: '显卡', line: 'gpu', ceil: 100 }, { key: 'clock', label: 'CPU 频率', line: 'cpu-clock' }, { key: 'power', label: 'CPU 功率', line: 'cpu-power' }],
      chips: [
        { key: 'use', label: 'CPU 和显卡占用', lines: [L('cpu', 'CPU'), L('gpu', '显卡')], ceil: 100 },
        { key: 'ccd', label: '两组核心\u200b负载', lines: [L('ccd0', '核心组 1'), L('ccd1', '核心组 2')], ceil: 100 },
        { key: 'clock', label: 'CPU 频率', lines: [L('cpu-clock', 'CPU 频率')], floor: 'auto' },
        { key: 'gclock', label: '显卡时钟', lines: [L('gpu-core-clock', '核心'), L('gpu-mem-clock', '显存')], floor: 'auto' },
        { key: 'power', label: '功率', lines: [L('cpu-power', 'CPU'), L('gpu-power', '显卡')] },
        { key: 'bw', label: '显卡 PCIe 带宽占用', lines: [L('gpu-bandwidth', 'PCIe 带宽')], ceil: 100 },
        { key: 'volt', label: '核心电压', lines: [L('cpu-vcore', 'CPU'), L('gpu-vcore', '显卡')], floor: 'auto' },
      ],
      line: (s) => { const c = sumOf(s, 'cpu'), g = sumOf(s, 'gpu'); return c ? `${c.avg < 20 ? '一天都很闲' : c.avg < 50 ? '有忙有闲' : '一直挺忙'}，最忙是 ${clock(c.maxAt)}，CPU 到过 ${Chart.value(c.max, '%')}${g ? `、显卡 ${Chart.value(g.max, '%')}` : ''}` : ''; },
      build: throttle },
    { key: 'memory', group: '内存', name: '内存', pic: '/live/img/grp-memory.webp', palette: ['violet', 'blue'],
      figures: [{ key: 'used', label: '内存已用容量', line: 'memory' }, { key: 'press', label: '物理内存占用率', line: 'mem-pressure', ceil: 100 }, { key: 'vram', label: '整卡显存已用', line: 'gpu-memory' }],
      chips: [
        { key: 'used', label: '内存已用容量', lines: [L('memory', '内存已用容量')] },
        { key: 'commit', label: '提交内存', lines: [L('memory-commit', '提交内存')] },
        { key: 'press', label: '物理内存占用率', lines: [L('mem-pressure', '物理内存占用率')], ceil: 100 },
        { key: 'swap', label: '页面文件占用', lines: [L('memory-swap', '页面文件占用')], ceil: 100 },
        { key: 'paging', label: '换页', lines: [L('mem-paging', '换页')] },
        { key: 'vram', label: '显存总占用', lines: [L('gpu-memory', '显存')] },
      ] },
    { key: 'disk', group: '磁盘', name: '磁盘', pic: '/live/img/grp-disk.webp', palette: ['blue', 'apricot'], titleFirst: true, readHeight: 293,
      figures: [{ key: 'read', label: '读', line: 'disk-read' }, { key: 'write', label: '写', line: 'disk-write' }, { key: 'iops', label: '每秒读写次数', line: 'disk-iops' }, { key: 'free', label: '最紧的盘剩', line: 'disk-free' }],
      chips: [
        { key: 'rw', label: '读写', lines: [L('disk-read', '读'), L('disk-write', '写')] },
        { key: 'free', label: '最紧的盘剩余', lines: [L('disk-free', '最紧的盘剩余')], floor: 'auto' },
        { key: 'busy', label: '最忙磁盘的忙碌率', lines: [L('disk', '最忙磁盘的忙碌率')], ceil: 100 },
        { key: 'iops', label: '每秒读写次数', lines: [L('disk-iops', '每秒读写次数')] },
        { key: 'lat', label: '最高响应延迟', lines: [L('disk-latency', '最高响应延迟')] },
      ],
      hero: (lv) => (['yellow', 'red'].includes(lv) && series('disk-free')?.points?.some(p => p[1] != null) ? 'free' : 'rw'),
      line: (s) => { const r = sumOf(s, 'disk-read'), l = sumOf(s, 'disk-latency'); return r ? `${r.avg < 20 * 2 ** 20 ? '读写很少' : '读写不少'}，最忙是 ${clock(r.maxAt)}，读到 ${Chart.value(r.max, 'B/s')}${l ? `，响应最慢 ${Chart.value(l.max, 'ms')}` : ''}` : ''; } },
    { key: 'network', group: '网络', name: '网络', pic: '/live/img/grp-network.webp', palette: ['teal', 'pink'],
      figures: [{ key: 'down', label: '下载', line: 'download' }, { key: 'up', label: '上传', line: 'upload' }, { key: 'ping', label: '延迟', line: 'net-ping' }],
      chips: [
        { key: 'rate', label: '公网网速', lines: [L('download', '下载'), L('upload', '上传')] },
        { key: 'quality', label: '网络质量', lines: [L('net-ping', '延迟'), L('net-jitter', '抖动')] },
        { key: 'loss', label: '丢包', lines: [L('net-loss', '丢包')] },
        { key: 'tcp', label: 'TCP 连接数', lines: [L('tcp-conn', 'TCP 连接数')], floor: 'auto' },
      ],
      line: (s) => { const p = sumOf(s, 'net-ping'), l = sumOf(s, 'net-loss'), d = sumOf(s, 'download'); return p ? `${p.avg < 60 && !(l?.max > 1) ? '一直很稳' : '有时不太稳'}，延迟平均 ${Chart.value(p.avg, 'ms')}${d ? `，下载最快 ${Chart.value(d.max, 'B/s')}（${clock(d.maxAt)}）` : ''}` : ''; }, build: exitsChapter },
    { key: 'power', group: '电源和温度', name: '电源和温度', pic: '/live/img/grp-power.webp', palette: ['pink', 'apricot'],
      figures: [{ key: 'watt', label: '整机功率', line: 'power-total' }, { key: 'ct', label: 'CPU 温度', line: 'cpu-temp' }, { key: 'gt', label: '显卡核心温度', line: 'gpu-temp' }, { key: 'dt', label: '磁盘最高温度', line: 'disk-temp' }],
      chips: [
        { key: 'temp', label: '温度', lines: [{ ...L('cpu-temp', 'CPU'), hue: 'apricot' }, { ...L('gpu-temp', '显卡核心'), hue: 'pink' }], floor: 'auto' },
        { key: 'watt', label: '整机功率', lines: [L('power-total', '整机功率')] },
        { key: 'dtemp', label: '磁盘最高温度', lines: [L('disk-temp', '磁盘最高温度')], floor: 'auto' },
      ],
      line: (s) => { const t = sumOf(s, 'cpu-temp'), w = sumOf(s, 'power-total'); return t ? `CPU 最高 ${Chart.value(t.max, '℃')}${w ? `，整机平均 ${Chart.value(w.avg, 'W')}` : ''}` : ''; } },
    { key: 'machine', group: '机器自己', name: '机器自己', pic: '/live/img/grp-machine.webp', palette: ['violet', 'teal'],
      figures: [{ key: 'jit', label: '调度抖动', line: 'sched-jitter' }, { key: 'ctx', label: '上下文切换', line: 'ctx-switch' }, { key: 'procs', label: '进程', line: 'procs' }, { key: 'threads', label: '整机线程', line: 'threads' }],
      chips: [
        { key: 'jit', label: '调度抖动', lines: [L('sched-jitter', '调度抖动')] },
        { key: 'ctx', label: '上下文切换', lines: [L('ctx-switch', '上下文切换')] },
        { key: 'procs', label: '进程数', lines: [L('procs', '进程数')], floor: 'auto' },
        { key: 'threads', label: '线程数', lines: [L('threads', '线程数')], floor: 'auto' },
      ] },
    { key: 'long', group: '长期', name: '近 90 天的高负载', pic: '/live/img/grp-long.webp', palette: ['apricot', 'pink'],
      figures: [{ key: 'ch', label: 'CPU 高负载温度', line: 'cpu-heat-90d' }, { key: 'gh', label: '显卡高负载核心温度', line: 'gpu-heat-90d' }],
      chips: [
        { key: 'heat', label: '温度', lines: [L('cpu-heat-90d', 'CPU'), L('gpu-heat-90d', '显卡核心')], floor: 'auto' },
        { key: 'seconds', label: '高负载持续时间', lines: [L('cpu-seconds-90d', 'CPU'), L('gpu-seconds-90d', '显卡')] },
        { key: 'samples', label: '高负载采样次数', lines: [L('cpu-samples-90d', 'CPU'), L('gpu-samples-90d', '显卡')] },
        { key: 'eff', label: '长期能效', lines: [L('cpu-eff-90d', 'CPU'), L('gpu-eff-90d', '显卡')], floor: 'auto' },
      ] },
  ];
  const knownSeriesNames = Object.fromEntries([
    ...GROUPS.flatMap(g => g.chips.flatMap(c => c.lines.map(l => [l.id, l.label]))),
    ...GROUPS.flatMap(g => g.figures.map(f => [f.line, f.label])),
  ]);
  const cleanUnit = text => text && typeof text === 'object' ? text : sp(text).replace(/\s*[（(](?:MHz|GHz|µs|us|ms|W|GB|MB|%|每小时平均|每分钟平均)[)）]/g, '').replace(/GPU\s*板卡功率/g, '显卡功率').replace(/GPU\s*负载/g, '显卡占用').replace(/双\s*CCD\s*负载/g, '两组核心负载').replace(/CCD\s*([01])/gi, (_, n) => `核心组 ${Number(n) + 1}`).replace(/\s*\(大缓存\)/g, '（大缓存）');
  const seriesName = (s, fallback = '') => cleanUnit(s?.label && s.label !== s.id ? s.label : fallback || knownSeriesNames[s?.id] || (s?.panel !== s?.id ? s?.panel : '') || s?.name || s?.title || s?.text || s?.id || '');
  const NOW = { download: 'net-down', upload: 'net-up', 'memory-capacity': 'memory' };
  const OLD_HISTORY = { threads: '采到的活跃进程线程', 'gpu-memory': '采到的进程专用显存', 'net-jitter': '历史探针抖动', 'memory-commit': '系统提交内存' };
  const TEMP_LINES = { 'CPU 温度': 'cpu-temp', 'CPU 封装温度': 'cpu-temp', 'GPU 核心': 'gpu-temp', 'GPU 核心温度': 'gpu-temp', '显卡核心温度': 'gpu-temp' };
  const retiredGpuTemperature = s => /^gpu-hotspot(?:-90d)?$/.test(s.id) || /^(?:GPU\s*|显卡)热点(?:负载)?(?:温度)?$/.test(s.label);

  // ================= 组的级别和原因由后端给 =================
  // 不从读数自行推导告警。
  let computer = null, charts = null, at = null, lastState = null, stateDone = false, netViewer = 'public', hardware = null;
  let addressKind = 'public';
  let mainComputer = null, mainRevoked = false, savedComputerAt = null;
  let span = '24h', chartsWatch, chartsLayoutReady = false, chartRangeChanged = false;
  const rangeButtons = document.querySelectorAll('#weave-card [data-range]');
  const rangeTitles = document.querySelectorAll('#weave-title [data-weave-title]');
  const chartReadingHeights = { cpu: 573, memory: 311, network: 552, power: 311, machine: 522, long: 293 };
  const chartGroups = new Map(), chartDone = new Set(), chartStates = new Map(), chartStarts = new Map();
  const chartStartedAt = group => offline() ? undefined : chartStarts.get(group) ?? null;
  let shownChartGroups = chartGroups, savedChartPack, savedChartGroups;
  let chartFrame = 0, weaveFrame = 0, pendingChartData = false, pendingChartFade = false;
  const readSavedCharts = () => window.Live.fallbackResource('computer/charts');
  const savedChartsRead = () => savedChartPack !== undefined;
  // 读数 id：示意数约定的名字，和开发实例现在给的名字（cpu-usage_percent 这种）都认
  const METRIC_ALIAS = { cpu: 'cpu-usage_percent', 'cpu-temp': 'cpu-temperature_celsius', memory: 'memory-used_bytes', 'memory-total': 'memory-total_bytes', 'net-down': 'download_bytes_per_second' };
  const LIGHT_READINGS = { cpu: 'cpu-temp', disk: 'disk-free', network: 'net-loss' };
  const stale = m => m?.q === 'stale' || m?.state === 'stale' || m?.stale === true;
  const restricted = m => m?.hidden || m?.hidden_block || m?.visibility === 'owner' || m?.public === 'owner' || m?.visibility === 'pending' || m?.rewrite === 'pending';
  const sampledAt = m => iso(m?.sampled_at ?? m?.source_at ?? m?.at);
  let computerVisitorAt, homeDevicesAt;
  const hardwareReadAt = new WeakMap(), chartReadAt = new WeakMap();
  const expired = (m, visitorAt) => Number.isFinite(m?.stale_after) && m.stale_after > 0 && (Date.parse(visitorAt) || Date.now()) - Date.parse(sampledAt(m)) > m.stale_after * 1000;
  const fresh = (m, visitorAt) => Number.isFinite(m?.value) && !!sampledAt(m) && m.q === 'ok' && !stale(m) && !m.read_error && !m.refresh_error && !expired(m, visitorAt);
  const metric = (id) => {
    const earlyMetrics = !computer && !offline() && hardware?.meta.viewer?.kind === window.Live.viewerKind() && hardware.data?.metrics;
    const m = (computer?.metrics || earlyMetrics || []).find(m => m.id === id || m.id === METRIC_ALIAS[id]);
    const b = V.blockState(m, gfOff);
    const readingAt = computer ? hardwareReadAt.has(m) ? hardwareReadAt.get(m) : computerVisitorAt : hardware?.meta.visitorAt;
    const at = sampledAt(m), old = stale(m) || expired(m, readingAt);
    const keep = Number.isFinite(m?.value) && !!at && (old || m.read_error || offline());
    return m && { ...m, at, stale: old, value: restricted(m) && (netViewer !== 'owner' || m.visibility === 'pending') ? m : (b?.empty || b?.wait) && !keep ? null : m.value };
  };
  function applyHardware(d) {
    if (!d?.metrics || hardware?.meta?.viewer?.kind !== netViewer || offline()) return d;
    const readings = hardware.data?.metrics?.filter(m => fresh(m, hardware.meta.visitorAt)) || [];
    const metrics = d.metrics.map(row => {
      const reading = readings.find(m => m.id === row.id);
      if (!reading) return row;
      const next = { ...row, source_at: sampledAt(row) }, at = sampledAt(reading);
      if (!window.Live.mergeHardware([next], [{ ...reading, at }])) return row;
      const merged = { ...next, sampled_at: at, timestamp_basis: reading.timestamp_basis };
      if (row.id === 'memory' || row.id === 'memory-total') merged.unit = reading.unit;
      hardwareReadAt.set(merged, hardware.meta.visitorAt);
      return merged;
    });
    return metrics.some((m, i) => m !== d.metrics[i]) ? { ...d, metrics } : d;
  }
  function readingRecovered(key, group) {
    const m = LIGHT_READINGS[key] && metric(LIGHT_READINGS[key]);
    return !offline() && fresh(m, hardwareReadAt.has(m) ? hardwareReadAt.get(m) : computerVisitorAt) && Date.parse(m.at) >= (Date.parse(group?.at) || 0);
  }
  const series = (id) => charts?.series?.find((s) => s.id === id) || null;
  const sumOf = (s, id) => Chart.sum((s || charts)?.series?.find((x) => x.id === id));
  const clock = (t) => (t == null ? '' : stampAt(t));
  const screenName = value => typeof value === 'string' ? ({
    'Generic PnP Monitor': '通用显示器', 'VDD by MTT': '虚拟显示器（VDD by MTT）',
  })[value] || value : value;
  function hostText(id, m) {
    if (m?.value == null) return m?.q === 'warming' ? U.waitWord : missing(m, 'value');
    if (typeof m.value === 'object' && !Array.isArray(m.value)) return m.value;
    if (id === 'os-update') return ({ reboot_required: '装好了，等重启', updates_pending: m.pending == null ? '有没装的' : `有 ${m.pending} 个没装`, ok: '都装好了' })[m.value] || missing(m, 'value');
    if (id === 'displays') return m.value.length ? m.value.map(d => [
      sp(screenName(d.name)), window.ComputerDraw10.screenReading(d, v => U.fieldText(v, netViewer), true), d.primary === true && '主屏',
    ].filter(Boolean).join(' · ')).join('；') : m.q === 'ok' && !m.read_error ? '没有检测到屏幕' : U.collectionText('屏幕', m);
    if (id === 'net') return m.value === 'wired' ? '有线' : m.value === 'wireless' ? `无线${m.ssid ? ` · ${m.ssid}` : ''}` : missing(m, 'value');
    return m.value;
  }
  // 笔记本在不在线只看连接那组（state、availability）；电量带自己读到的时间（battery.at），电量本身旧了或笔记本这会儿读不到时写“上次读到的”。
  // 不再拿库存的 at 写“数据截止”，免得和“在线”打架（M253、M319）
  const laptopBattery = (x, now, visitorAt) => {
    const b = x.battery, t = Date.parse(b?.at);
    if (b?.percent == null) return U.collectionText('电量', b ? { ...b, gap: b.gap || x.gap, q: b.q || 'unknown' } : x, null, b ? 'percent' : 'battery');
    const old = b.q === 'stale' || b.stale === true || Number.isFinite(b.stale_after) && Number.isFinite(t) && ((Date.parse(visitorAt) || now) - t) / 1000 > b.stale_after;
    const when = Number.isFinite(t) ? U.cutoffStamp(b.at) : '';
    return `${old || laptopUnavailable(x) ? '上次读到的' : ''}电量 ${b.percent}%${b.charging ? '\u00a0· 接着电源' : ''}${when ? `\u00a0· ${when}` : ''}`;
  };
  function hostRows(key) {
    const items = key === 'machine' ? [['os', '系统'], ['displays', '屏幕'], ['os-update', '系统更新']] : [['net', '连接']];
    let rows = items.map(([id, label]) => [label, hostText(id, metric(id)), id === 'os-update' && ['reboot_required', 'updates_pending'].includes(metric(id)?.value)]);
    if (key === 'machine') rows.splice(rows.findIndex(r => r[0] === '系统更新'), 1);
    if (key === 'machine') rows.unshift(['CPU', hostText('cpu-model', metric('cpu-model'))], ['显卡', hostText('gpu-model', metric('gpu-model'))], ['显存总量', capacity('gpu-memory-total')]);
    // 屏幕和首屏台式机格读同一份配置；笔记本的系统写在首屏笔记本格，自动恢复写在“台式机稳不稳”卡。
    if (key === 'machine' && configuredScreens().length) rows = rows.map(row => row[0] === '屏幕' ? [row[0], configuredScreens().map(r => `${r.label} ${screenBrief(r)}`).join('；')] : row);
    if (offline()) rows = rows.filter(([, text]) => text && text !== '还没读到' && text !== '没有记录' && text !== missing());
    const updateLamp = U.status(metric('os-update'), { small: true }).lamp;
    return rows.length ? `<ul class="rows">${rows.map(([label, text, warn]) => `<li class="row row--flat"${warn ? ' style="--gut:25px"' : ''}>${warn ? updateLamp : ''}<div class="row__text"><p class="row__main"><span class="row__title">${U.fieldHtml(label, { name: '电脑信息', place: 'label' })}</span><span class="row__meta">${hostReadingHtml(label, text)}</span></p></div></li>`).join('')}</ul>` : offline() ? '' : `<p class="row__sub">${missing()}</p>`;
  }
  // 首屏台式机格的“主屏”来自台式机配置里写了简称的屏幕。
  const configuredScreens = () => ((computer?.devices?.length ? computer.devices : homeDevices || []).find(x => x.id === 'main')?.configuration || []).filter(r => r.group === 'screens' && r.brief);
  const screenBrief = r => r.brief === true ? r.spec : r.brief;
  function hostReadingHtml(label, text) {
    const configured = label === '屏幕' && configuredScreens();
    if (configured?.length) return configured.map(r => `<span class="computer-display">${U.esc(r.label)} · ${unitHtml(screenBrief(r), r.label)}</span>`).join('');
    const screens = label === '屏幕' && metric('displays')?.value, net = label === '连接' && metric('net');
    if (Array.isArray(screens) && screens.length) return screens.map(d => {
      const render = (value, name) => typeof value === 'object' ? U.fieldHtml(value, { name, kind: netViewer }) : U.nowrap(value);
      const name = d.name && U.fieldHtml(screenName(d.name), { name: '屏幕', place: 'title', kind: netViewer });
      const primary = d.primary === true ? '主屏' : d.primary && typeof d.primary === 'object' ? render(d.primary, '是否主屏') : '';
      return `<span class="computer-display">${[name, window.ComputerDraw10.screenReading(d, render, true), primary].filter(Boolean).join(' · ')}</span>`;
    }).join('');
    if (net?.value === 'wireless' && net.ssid) return `无线 · ${U.fieldHtml(typeof net.ssid === 'object' ? net.ssid : { ...net, value: net.ssid }, { name: '无线网络名称', kind: netViewer })}`;
    return unitHtml(text, label);
  }
  // 从机器上低频读到的规格（data.hardware）：有哪项摆哪项，带截至哪天；回包没有就不显示（M654）。
  function hardwareSpecHtml() {
    const h = computer?.hardware;
    if (!h || typeof h !== 'object') return '';
    const text = v => v == null || v === '' ? '' : U.fieldHtml(v, { name: '硬件规格', kind: netViewer });
    const size = n => !Number.isFinite(n) || n <= 0 ? '' : n >= 1e12 ? `${+(n / 1e12).toFixed(1)} TB` : `${Math.round(n / 1e9)} GB`;   // 硬盘按包装上的十进制写
    const disk = d => d && typeof d === 'object' && !d.visibility && !d.hidden ? U.esc([d.model, size(d.capacity_bytes), d.bus_type].filter(Boolean).map(U.sp).join(' · ')) : text(d);
    const rows = [['处理器', text(h.cpu)], ['主板', [text(h.board), h.bios != null && h.bios !== '' ? `BIOS ${text(h.bios)}` : ''].filter(Boolean).join(' · ')], ['显卡', (Array.isArray(h.gpu) ? h.gpu : [h.gpu]).map(text).filter(Boolean).join('<br>')],
      ['内存', U.memorySpec(h.memory ?? computer?.memory?.spec, h.source_at, true).split(' · ').filter(Boolean).map(part => `<span class="live-unit">${U.esc(part)}</span>`).join(' · ')], ['硬盘', (Array.isArray(h.disks) ? h.disks : []).map(disk).filter(Boolean).join('<br>')]].filter(([, html]) => html);
    if (!rows.length) return '';
    const at = Number.isFinite(Date.parse(h.source_at)) ? ` · 截至 ${U.esc(dateAt(h.source_at))}` : '';
    return `<section class="desktop-config__group"><h3>从机器上读到的规格${at}</h3><dl>${rows.map(([label, html]) => `<div><dt>${label}</dt><dd>${html}</dd></div>`).join('')}</dl></section>`;
  }
  function hostChapter(el) { return { set() { U.html(el, hostRows('machine')); } }; }
  const iso = time => Number.isFinite(time) ? new Date(time * 1000).toISOString() : Number.isFinite(Date.parse(time)) ? time : null;
  const clockNow = () => window.Live?.clock?.() ?? Date.now();
  const dateAt = at => { const t = iso(at); return t ? U.cutoffStamp(t, 'date', clockNow(), false) : ''; };
  const dateTimeAt = at => {
    const t = iso(at);
    return t ? [dateAt(t), U.time(t)].filter(Boolean).join(' ') : '';
  };
  // 无论离线备用还是在线跨日旧数，今天简写时分，昨日及更早必带月日，跨年必带四位年份；后台写死时分的截止句同样按原时刻补全日期。
  const offlineStamp = at => offline() && U.archiveStamp(iso(at) || '') || '';
  const stampAt = at => {
    const t = iso(at);
    return t ? offlineStamp(t) || U.cutoffStamp(t, undefined, clockNow(), false) : '';
  };
  // 只在句子里的时分就是这一项原时刻的时分时才改写；对不上说明句子写的不是这一项的时刻，照原样不动
  const BAKED_CUTOFF = /^((?:这次没读到[，,]\s*)?(?:最近一次记录于|数据截[止至])\s*)(\d\d:\d\d)(?!\d)/;
  const dated = (text, at) => {
    const stamp = typeof text === 'string' && stampAt(at), hit = stamp && BAKED_CUTOFF.exec(text);
    return hit && stamp.length > 5 && hit[2] === stamp.slice(-5) ? text.replace(BAKED_CUTOFF, `$1${stamp}`) : text;
  };
  const gb = v => v / 2 ** 30;
  const pressureLine = () => 'mem-pressure';
  const bucket = s => s?.id === 'disk-free' && s.chart_window?.bucket_seconds === DAY ? '日值'
    : s?.chart_window?.bucket_seconds === 180 ? '3\u00a0分钟均值'
    : ({ hour_mean: '小时均值', minute_mean: '分钟均值', five_minute_sample: matchMedia('(max-width: 960px)').matches ? '5\u00a0分钟一次' : '每\u00a05\u00a0分钟一次', daily_sustained_load_mean: '高负载日均', daily_load_mean: '上次高负载日均', daily: '日值' })[s?.aggregation] || (s?.group === '长期' ? '高负载日均' : span === '7d' ? '小时均值' : '分钟均值');
  const weaveBucket = () => span === '7d' ? '小时均值' : '分钟均值';
  const historyName = s => typeof s?.basis === 'string' && s.basis.includes(' · ') ? s.basis.split(' · ')[0] : OLD_HISTORY[s?.id];
  function hottestReadDisk() {
    let hottest = null;
    for (const disk of computer?.metrics || []) {
      if (!/^disk-[a-z]-temp$/.test(disk.id)) continue;
      const m = metric(disk.id);
      if (m?.q === 'ok' && !stale(m) && !m.read_error && m.unit === '℃' && iso(m.at) &&
          Number.isFinite(m.value) && (!hottest || m.value > hottest.value)) hottest = m;
    }
    return hottest;
  }
  function snapshot(id, s) {
    const pressure = id === 'mem-pressure';
    const direct = metric(NOW[id] || id);
    const used = pressure && metric('memory'), t = used && metric('memory-total');
    // 同一时刻的已用和总量才能算占用率。直接实测同刻或更新时沿用实测。
    const ratio = used && Number.isFinite(used.value) && used.value >= 0 && Number.isFinite(t?.value) && t.value > 0 && used.value <= t.value
      && ['B', 'GB'].includes(used.unit) && t.unit === used.unit && Date.parse(used.at) === Date.parse(t.at)
      && (direct?.value == null || Number.isFinite(direct.value) && Date.parse(used.at) > Date.parse(direct.at));
    const disk = id === 'disk-temp' && direct?.value == null && hottestReadDisk();
    const m = disk || (ratio ? used : direct || used);
    if (!m) return null;
    if (m.value && typeof m.value === 'object') return { value: null, text: m.value };
    if (!Number.isFinite(m.value) || typeof m.unit !== 'string') return null;
    if ((id === 'memory-capacity' || id === 'memory') && !['B', 'GB'].includes(m.unit)) return null;
    if (pressure && !ratio && (!direct || m.unit !== '%')) return null;
    const stamp = iso(m.at), unit = pressure ? '%' : ['B', 'GiB'].includes(m.unit) ? 'GB' : m.unit;
    const value = ratio ? m.value / t.value * 100 : m.unit === 'B' ? gb(m.value) : m.value;
    const text = id === 'threads' ? `${Math.round(value).toLocaleString('en-US')} ${unit || '个'}` : id === 'net-loss' && unit === '%' && !Stat.partial(m) ? lossText(value) : Stat.partial(m) ? Stat.text(value, unit, m) : undefined;
    const origin = m.timestamp_basis === 'provider_read' ? '传感器读回' : '实测';
    const caption = disk ? (offline() ? '上次已读盘最高温' : '已读盘最高温')
      : [id === 'net-jitter' ? probeCount(m) : ratio ? '按已用／总容量' : '', (stale(m) || offline() || m.read_error === true ? '上次' : '') + origin].filter(Boolean).join('\u00a0· ');
    return { value, unit, at: stamp, caption, text, basis: m.basis, gap: Stat.gap(m) };
  }
  // 抖动、丢包按这一笔实际用了几次探测写，次数取回包的 sample_count；回包没给次数就不写次数（M1133）
  const probeCount = (m, gap = '\u00a0') => Number.isInteger(m?.sample_count) && m.sample_count > 0 ? `最近${gap}${m.sample_count}${gap}次探测` : '';
  const sameBasis = (live, s) => !!live?.basis && s?.basis === live.basis;
  function reading(id, point, pointerTime, surface, shownSeries) {
    if (surface === 'figure' && (id.startsWith('app-') || ['n', 'long', 'last'].includes(id))) return null;
    const s = shownSeries || series(id), long = s?.group === '长期' || id.endsWith('-90d');
    const period = s?.chart_window?.bucket_seconds ?? (long ? 86400 : span === '7d' ? 3600 : 60);
    const minuteChart = surface && s?.group === 'CPU 和显卡' && period === 60;
    const tempChart = surface === 'hero' && ['cpu-temp', 'gpu-temp'].includes(id);
    const memoryCurve = surface === 'hero' && (id === 'mem-pressure' || id === 'memory-capacity' && hasSamples(s));
    const live = !long && !minuteChart && !tempChart && !memoryCurve && snapshot(id, s);
    const latest = (minuteChart || tempChart) && pointerTime == null && Number.isFinite(point?.value) ? point : Number.isFinite(s?.latest?.value) ? s.latest : null;
    const same = sameBasis(live, s);
    if (pointerTime == null && live && (surface !== 'weave' || same)) return live;
    const temperature = pointerTime == null && !minuteChart && !tempChart && surface !== 'weave' && computer?.temperatures?.find(t => TEMP_LINES[t.label] === id
      && Number.isFinite(t.value) && iso(t.at));
    const last = pointerTime == null && !latest && (s?.stats?.count > 0 && Number.isFinite(s.stats.last) ? s.stats : Chart.sum(s && { points: s.points }));
    const historyAt = iso(latest?.at ?? last?.lastAt);
    const source = pointerTime != null ? point : temperature && (!historyAt || Date.parse(temperature.at) >= Date.parse(historyAt)) ? temperature : latest;
    const value = source ? source.value : last?.last, unit = source?.unit ?? s?.unit;
    if (!Number.isFinite(value)) {
      if (pointerTime != null) {
        const reason = U.fieldText(point?.reason) || (!hasSamples(s) && (s?.gap || s?.reason));
        if (reason) return { value: null, text: reason };
        const when = iso(pointerTime);
        const label = period >= 86400 ? dateAt(when) : stampAt(when);
        const window = period >= 86400 ? '这一天' : period >= 3600 ? '这一小时' : period === 180 || period === 300 ? `这 ${period / 60} 分钟` : '这一分钟';
        return { value: null, text: `${label} ${window}没采到`.trim() };
      }
      return { value: null, text: s?.gap || metric(NOW[id] || id)?.gap || (!s && offline() ? missing() : s?.reason || (s || chartDone.size ? '没有记录' : U.waitWord)) };
    }
    const stamp = iso(source?.at ?? (long ? s?.last_measured_at : null)) || iso(last?.lastAt);
    const basis = s?.latest_instant_at && iso(source?.at) === s.latest_instant_at ? '即时实测' : source && source === temperature ? '分钟均值' : bucket(s);
    const inRowLabel = surface === 'weave' && (period === 180 || id === 'memory-capacity' && s?.aggregation === 'five_minute_sample') && basis === bucket(s);
    const showBasis = !inRowLabel && (surface !== 'weave' || basis !== weaveBucket() || id === 'net-loss');
    const label = long && pointerTime == null ? (surface === 'hero' ? '最后实测' : '') : [surface !== 'weave' && !same && OLD_HISTORY[id] && historyName(s), showBasis && basis].filter(Boolean).join(' · ');
    const day = long && shownChartGroups.get('长期')?.day_coverage?.find(d => d.day_start === beijingDay(Date.parse(stamp) / 1000));
    const device = id.startsWith('cpu-') ? 'cpu' : 'gpu';
    const duration = V.dur(day?.[device + '_seconds']);
    const count = surface === 'hero' && day && !/(?:samples|seconds)-90d$/.test(id) && duration
      ? `高负载 ${duration.replaceAll(' ', '\u00a0')}` : '';
    const old = day?.state === 'not_read' || pointerTime == null && (stale(s) ||
      !long && s?.stale_after > 0 && (Date.parse(chartReadAt.get(s)) || Date.now()) - Date.parse(stamp) > (period + s.stale_after) * 1000);
    const caption = long && surface === 'hero' && pointerTime == null
      ? [old ? '上次实测' : label, count.replaceAll('\u00a0', '')].filter(Boolean).join('\u00a0· ')
      : old && s?.group === '内存' && /^(分钟|小时)均值$/.test(label)
      ? `上次${label}` : [old ? '上次' : '', count, label].filter(Boolean).join('\u00a0· ');
    return { value: unit === 'B' ? gb(value) : value, unit: unit === 'B' || unit === 'GiB' ? 'GB' : unit, at: stamp, caption, dateOnly: long };
  }
  const DAY = 86400, BEIJING_OFFSET = 8 * 3600;
  const beijingDay = t => Math.floor((t + BEIJING_OFFSET) / DAY) * DAY - BEIJING_OFFSET;
  const loadKey = id => id.startsWith('cpu-') ? 'cpu_load' : 'gpu_load';
  function longGaps(s, pack) {
    if (!pack.day_coverage?.length) return;
    const known = new Set(s.points.filter(([, v]) => Number.isFinite(v)).map(([t]) => beijingDay(t)));
    const countOrDuration = /-(?:samples|seconds)-90d$/.test(s.id);
    const key = loadKey(s.id), panel = key === 'cpu_load' ? 'h20' : 'h19';
    const failures = (pack.unavailable_panels || []).filter(e => e.panel === panel);
    const gaps = [];
    for (const day of pack.day_coverage) {
      const from = day.day_start, to = from + DAY;
      if (countOrDuration && known.has(from)) continue;
      let reason = day.state === 'read' && day[key] === false ? '当天没有持续至少 1 分钟的高负载' : '';
      if (day.state === 'not_read' && !known.has(from)) {
        const issue = failures.find(e => Date.parse(e.from) / 1000 < to && from < Date.parse(e.to) / 1000);
        reason = { source_timeout: '读取超时', docker_unavailable: '采集服务不可用' }[issue?.reason] || '当天没有可用的负载读数';
      }
      if (!reason) continue;
      const last = gaps.at(-1);
      if (last?.[1] === from && last[2] === reason) last[1] = to;
      else gaps.push([from, to, reason]);
    }
    return gaps;
  }
  const readingCaption = r => [r.caption, r.at && (r.dateOnly ? dateAt(r.at) : stampAt(r.at))].filter(Boolean).join(' ');
  const readingText = r => r.text && typeof r.text === 'object' ? r.text : [r.text ?? Stat.text(r.value, r.unit), readingCaption(r)].filter(Boolean).join(' · ');

  const hasSamples = s => s?.points?.some(p => Number.isFinite(p[1]));
  const hasChartSamples = pack => pack?.series?.some(s => !retiredGpuTemperature(s) && hasSamples(s));
  function groupHasReadings(key) {
    const g = activeGroups().find(g => g.key === key);
    return !!g && (g.chips.some(c => c.lines.some(l => snapshot(l.id, series(l.id))?.value != null)) || charts?.series?.some(s => s.group === g.group && (Number.isFinite(s.latest?.value) || hasSamples(s))));
  }
  function judge(key) {
    const given = computer?.groups?.find((g) => (g.key ?? g.id) === key);
    if (given?.level === 'gray' && readingRecovered(key, given)) return null;
    return key === 'network' ? networkLoss(given) : given || null;
  }
  // 丢包按后台给的一位小数写（13.3%），首屏读数签、网络卡和告警写同一个数。
  const lossText = v => `${Number(v.toFixed(1))}%`;
  // 网络组的判断和丢包读数是同一个“最近 N 次探测丢包”，N 取这一笔的 sample_count。读数比判断新时，首屏、告警、网络卡都写读数的值和时刻（M021、M1133）。
  function networkLoss(g) {
    const m = metric('net-loss'), at = iso(m?.at);
    if (!g || !Number.isFinite(m?.value) || m.unit !== '%' || !at || Date.parse(at) < (Date.parse(g.at) || 0)) return g || null;
    const text = `${probeCount(m, ' ') || '探测'}丢包 ${lossText(m.value)}`, swap = s => typeof s === 'string' && /最近\s*\d+\s*次探测丢包/.test(s) ? text : s;
    return { ...g, at, source_at: at, reason: swap(g.reason), why: swap(g.why) };
  }
  function scopeGroupStatus(card) {
    const at = card.source_at ?? card.at;
    const [why, reason, savedCutoff] = [card.why, card.reason, card.stale_text].map(text => dated(text, at));
    const reportedCutoff = [why, reason].find(text => typeof text === 'string' && U.isReadingCutoff(text));
    const cutoff = savedCutoff || (!card.read_error && U.staleText({ ...card, stale: true })) || reportedCutoff;
    const describe = text => {
      if (text === '没有记录') return '状态判断暂无记录';
      if (typeof text !== 'string' || !text) return text;
      if (!U.isReadingCutoff(text)) return `状态判断 · ${text}`;
      // “状态判断最近一次记录于 06:54”两句粘在一起读不通，改成一句人话。
      const when = /((?:\d{4}-)?\d\d-\d\d\s+\d\d:\d\d|\d\d:\d\d)/.exec(text)?.[1];
      return when ? `状态判断停在 ${when}，之后没更新` : `状态判断 · ${text}`;
    };
    card.why = describe(U.sameCutoffNote(why, cutoff) ? cutoff : why || (!cutoff && U.collectionText('', card)));
    card.stale_text = describe(cutoff);
    card.reason = describe(reason);
    if (card.reason === card.why || card.reason === card.stale_text) card.reason = '';
  }
  const latestStutter = () => [...(computer?.stutters || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] || null;

  // ================= 两组不是曲线：卡顿（竖的小时间线）、谁在占（此刻各前三） =================
  // 起止差是采样区间，不能当成画面连续停住的时长。
  const intervalSeconds = n => n < .005 ? '不到 0.01' : n.toFixed(2).replace(/\.00$/, '');
  const stutterLabel = seconds => Number.isFinite(seconds) && seconds > 0 ? `这 ${intervalSeconds(seconds)} 秒里卡过` : '卡过';
  function stutterGroup() {
    const list = computer?.stutters;
    const last = latestStutter();
    const longest = list?.length ? Math.max(...list.map((s) => s.seconds || 0)) : null;
    return {
      key: 'stutter', name: '卡顿', pic: '/live/img/head-smooth.webp', palette: ['pink', 'violet'],
      line: list == null ? '' : `近 24 小时记到卡顿 ${Stat.text(list.length, '次', computer?.blocks?.stutters)}，只统计有前台帧的时段`,
      figures: list == null ? [] : [
        { key: 'n', label: `近 24 小时有前台帧时${Stat.gap(computer?.blocks?.stutters) ? ` · ${Stat.gap(computer.blocks.stutters)}` : ''}`, text: Stat.text(list.length, '次', computer?.blocks?.stutters) },
        { key: 'long', label: '最长区间', text: longest ? `${intervalSeconds(longest)} 秒` : '—' },
        { key: 'last', label: '最近一次', text: last?.at ? U.cutoffStamp(last.at) : '—' },
      ],
      grafana: range(grafana?.dashboards?.find((d) => /流畅/.test(d.title))?.url || grafana?.stutters),
      build: stutterChapter,
    };
  }
  const stutterId = s => String(s.id ?? s.at);
  let picked = null;
  function stutterCards(list) {
    const cards = list => [...list].map((s) => { const id = stutterId(s), note = U.fieldHtml(s.text, { name: '卡顿说明' }); return `<div><button class="stut__card${picked === id ? ' is-picked' : ''}" style="width:100%" type="button" data-stutter="${esc(id)}" aria-pressed="${picked === id}">
          <span class="stut__t"><small>${esc(dateAt(s.at))}</small>${esc(U.time(s.at))}</span><span class="stut__s">${stutterLabel(s.seconds).replace(' 秒', '&nbsp;秒')}</span>
          <span class="stut__w">${U.fieldHtml(s.text, { name: '卡顿说明', place: 'button' })}</span></button>${note.includes('live-mark') ? `<span class="row__sub">${note}</span>` : ''}</div>`; }).join('');
    const types = s => s.micro === true ? '微卡顿' : s.micro === false ? '卡顿' : '没分出轻重';
    return [...new Set(list.map(types))].map(kind => {
      const rows = list.filter(s => types(s) === kind).sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
      return `<section class="stut-group"><h3 class="use-two__k">${kind}</h3><div class="stut">${cards(rows.slice(0,5))}</div>${rows.length > 5 ? `<details class="vz-more" data-fold-count="${rows.length - 5}"><summary class="more">展开（还有 ${rows.length-5} 条）</summary><div class="stut">${cards(rows.slice(5))}</div></details>` : ''}</section>`;
    }).join('');
  }
  function stutterChapter(el) {
    el.innerHTML = `<div class="stut" data-x="cards"></div>
      <div class="stut-foot"><p class="use-note">逐帧看，去<a class="more more--link" href="${esc(route('/live/smooth/'))}">卡顿和游戏帧率 <span class="more__chev">›</span></a></p></div>`;
    const box = el.querySelector('[data-x="cards"]');
    const link = el.querySelector('.stut-foot a'), prefix = link.previousSibling, label = link.firstChild;
    const selection = () => computer?.stutters?.find(s => stutterId(s) === picked);
    const showLink = s => {
      const at = Date.parse(s?.at), selected = Number.isFinite(at);
      link.setAttribute('href', route('/live/smooth/') + (selected ? `#stutter-at=${at}` : ''));
      prefix.data = selected ? '' : '逐帧看，去';
      label.data = selected ? '看这次卡顿的帧率 ' : '卡顿和游戏帧率 ';
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-stutter]');
      if (!b) return;
      picked = picked === b.dataset.stutter ? null : b.dataset.stutter;
      const s = selection();
      sync.mark(s ? Date.parse(s.at) / 1000 : null, s ? stutterLabel(s.seconds) : '');
      showLink(s);
      box.querySelectorAll('[data-stutter]').forEach(node => { const on = picked === node.dataset.stutter; node.classList.toggle('is-picked', on); node.setAttribute('aria-pressed', String(on)); });
    });
    const draw = () => {
      const list = computer?.stutters;
      U.html(box, list == null ? (offline() ? '' : `<p class="vz-wait">${missing()}</p>`) : !list.length ? '<p class="vz-wait">近 24 小时有前台帧的时段没记到卡顿</p>'
        : stutterCards(list));
      showLink(selection());
    };
    draw();
    return { set: draw };
  }

  const APPS = [['cpu', 'CPU'], ['gpu', '显卡'], ['memory', '内存']];
  const appBlock = () => computer?.blocks?.apps_now;
  const appGap = key => appBlock()?.rankings?.[key]?.missing_reason === 'read_failed' ? '进程明细' + U.againWord : '这类没有可用的进程明细';
  const sampleNote = (at, reading = appBlock()) => iso(at) ? `${stale(reading) || offline() ? '上次实测' : '采样'} ${window.Live.automaticTime(iso(at))}` : '';
  // 首批沿用电脑主包同一次采样的三条和续页信息。旧包等主包到后另取首批，换采样保留已展开的条数。
  const APP_FIRST = 3, APP_STEP = 10;
  let ranksStarted = false;
  const readRank = (k, limit) => window.Live.get('computer/processes', { group: k, limit: String(limit) });
  const rankRows = d => d.items.map(a => ({ ...a, at: d.source_at }));
  const appMore = Object.fromEntries(APPS.map(([k]) => [k, { at: null, rows: null, prev: null, next: null, total: null, shown: APP_FIRST, busy: false, failed: null, gen: 0 }]));
  const appRanks = Object.values(appMore);
  let appsShown = APP_FIRST;
  const appsRetry = () => appRanks.some(m => m.at && m.failed && m.shown > APP_FIRST);
  const appsWaiting = () => appRanks.some(m => m.at && !m.failed && (m.rows ? m.next && m.rows.length < m.shown : m.shown > APP_FIRST));
  let appRedraw = null;
  const appScope = () => `${netViewer}:${addressKind}:${!!savedComputerAt}`;
  function appSample(k, at) {
    const m = appMore[k], scope = appScope();
    if (scope === m.scope && (at === m.at || Date.parse(at) < Date.parse(m.at))) return;
    if (scope === m.scope && refreshEndedRank(k, Date.parse(at), 'overviewAt')) return;
    m.prev = scope === m.scope ? m.prev || (m.rows && { rows: m.rows, q: m.q }) : null; m.scope = scope;
    m.gen += 1; m.at = at; m.rows = null; m.next = null; m.total = null; m.failed = null; m.catchUp = m.checkedAt = m.overviewAt = 0;
    const rank = appBlock()?.rankings?.[k], rows = computer?.apps_now?.[k], sample = Date.parse(at);
    if (m.shown === APP_FIRST && netViewer === window.Live.viewerKind() && Number.isFinite(sample) &&
        Array.isArray(rows) && rows.length && rows.every(row => Date.parse(row.at) === sample) &&
        Date.parse(rank?.at) === sample && Number.isInteger(rank.total) && rank.total >= rows.length &&
        (rank.total === rows.length ? rank.next === null : typeof rank.next === 'string' && rank.next)) {
      Object.assign(m, { rows, total: rank.total, next: rank.next, q: appBlock().q, prev: null });
    } else if (at && ranksStarted) appFill(k);
  }
  // 续页失效重取时，总览可能还没换。已到底的列没有游标，单独跟进新采样，不拖住其他列展开。
  function refreshEndedRank(k, at, source = 'checkedAt') {
    const m = appMore[k];
    if (!ranksStarted || offline() || netViewer !== window.Live.viewerKind() || m.scope !== appScope() ||
        m.shown <= APP_FIRST || !m.rows?.length || m.next || m.total !== m.rows.length || !(Date.parse(m.at) < at)) return false;
    if (m[source] < at) {
      if (m.busy && m.catchUp >= at) return true;
      m[source] = at;
      m.catchUp = at;
      m.failed = null;
      if (!m.busy) appFill(k);
    }
    return true;
  }
  async function appFill(k) {
    const m = appMore[k];
    while (m.at && !m.busy && !m.failed && (m.catchUp || m.rows == null || m.rows.length < m.shown && m.next)) {
      const gen = m.gen, catchUp = m.catchUp, first = !!catchUp || m.rows == null;
      m.busy = true;
      let s = null;
      try {
        if (first) s = await readRank(k, Math.min(200, m.shown));
        else s = await window.Live.get('computer/processes', { group: k, limit: String(APP_STEP), cursor: m.next });
      } catch { s = null; }
      m.busy = false;
      if (gen !== m.gen) continue;
      // 这个读口的 400 是 live_invalid_process_query。重读首批前留住旧表，直到新表齐了再换。
      if (!first && s?.meta?.status === 400) {
        m.prev ||= { rows: m.rows, q: m.q };
        m.rows = m.next = null;
        continue;
      }
      const d = s?.data, observed = Date.parse(d?.source_at), expected = Date.parse(m.at);
      const count = (first ? 0 : m.rows.length) + (d?.items?.length || 0);
      if (!Array.isArray(d?.items) || s.meta?.readFailed || s.meta?.viewer?.kind !== netViewer ||
          Number.isFinite(d.total) && (d.total < count || d.total > count && (!d.items.length || !d.next || d.next === m.next)) ||
          !Number.isFinite(observed) || (first ? observed < expected : observed !== expected)) {
        if (catchUp && m.catchUp > catchUp) continue;
        m.failed = first ? 'first' : 'page';
        break;
      }
      if (catchUp) {
        // 别列的新时刻只用来唤起读取，收到本列自己的较新样本就换。读取中又来新时刻才补一次。
        if (catchUp === m.catchUp || observed >= m.catchUp || d.next) m.catchUp = 0;
        m.prev = { rows: m.rows, q: m.q };
      }
      if (first) m.at = d.source_at;
      m.rows = first ? rankRows(d) : [...m.rows, ...rankRows(d)];
      m.q = d.q;
      m.next = d.items.length && d.next !== m.next ? d.next : null;
      m.total = Number.isFinite(d.total) ? d.total : m.rows.length;
      if (!m.next || m.rows.length >= m.shown) m.prev = null;
      if (first && !catchUp && observed > expected) for (const [other] of APPS) refreshEndedRank(other, observed);
    }
    appRedraw?.();
  }
  // 后台认得的 Windows 组件给了易认的名字（display_label）就写它，name 还是原进程的标识（M961）
  const rankName = a => U.programName?.(a.display_label || a.name) ?? a.name;
  // 续读的行照前 3 个的写法：访客看不到的名字照样写“仅本人可见”，程序名换成易认的名字
  function sampleRows(k, overviewAt) {
    const m = appMore[k], { rows, q } = m.prev || m, at = rows?.[0]?.at;
    if (!rows || m.scope !== appScope() || !(appsShown > APP_FIRST || Date.parse(at) > Date.parse(overviewAt))) return null;
    return { rows: formatRank(k, rows, appsShown, netViewer), at, q };
  }
  function formatRank(k, rows, shown, kind) {
    return rows.slice(0, shown).map((a, i) => {
      const hidden = restricted(a) && kind !== 'owner' || a.visibility === 'pending' || a.name && typeof a.name === 'object';
      const name = hidden ? (typeof a.name === 'object' && a.name ? a.name : { visibility: a.visibility ?? 'owner', hidden_what: a.hidden_what, hidden_block: a.hidden_block }) : rankName(a);
      return { key: `${k}-s${i}`, name, value: hidden ? null : a.value, unit: hidden ? null : a.unit, at: hidden ? null : a.at, sub: '' };
    });
  }
  function appMoreButton(waiting, retry) {
    const left = Math.max(0, ...appRanks.map(m => (m.total ?? m.prev?.rows.length ?? 0) - appsShown));
    const hidden = !(left || retry || waiting);
    const text = waiting ? U.busyHtml() : retry ? '再取下一批 <span class="more__chev">›</span>'
      : `再看 ${APP_STEP} 个（还有 ${left} 个） <span class="more__chev">›</span>`;
    return { hidden, waiting, text };
  }
  function programRows(k) {
    const rows = new Map();
    for (const [i, a] of (computer?.apps_now?.[k] || []).entries()) {
      const hidden = restricted(a) && netViewer !== 'owner' || a.visibility === 'pending';
      const key = `${k}-${i}`, name = hidden ? { visibility: a.visibility ?? 'owner', hidden_what: a.hidden_what, hidden_block: a.hidden_block } : rankName(a);
      const amount = hidden ? null : a.value;
      // 先认结构标记（content_locked、hidden 这类），再认占位字（“〈哪一样〉仅本人可见”，和旧的两种写法）。
      const marked = [a, a.name].some(v => v && typeof v === 'object' && (v.content_locked || v.hidden || v.hidden_block))
        || typeof a.name === 'string' && /(?:仅本人可见|可信设备可见|正在换说法)$/.test(a.name.trim());
      const identity = !hidden && !marked && typeof a.name === 'string' ? a.name : key;
      const old = rows.get(identity);
      if (old && Number.isFinite(old.value) && Number.isFinite(amount) && old.unit === a.unit && old.at === a.at) { old.value += amount; old.lower_bound ||= Stat.partial(a); old.gap ||= Stat.gap(a); }
      else rows.set(old ? key : identity, { key, name, value: amount, unit: hidden ? null : a.unit, at: hidden ? null : a.at, lower_bound: !hidden && Stat.partial(a), gap: hidden ? '' : Stat.gap(a), visibility: name?.visibility === 'owner' && hidden ? 'owner' : undefined });
    }
    return [...rows.values()].slice(0, 3).map(a => ({ ...a, text: a.lower_bound ? Stat.text(a.value, a.unit, a) : undefined, sub: [sampleNote(a.at), a.gap].filter(Boolean).join(' · ') }));
  }
  function appsGroup() {
    const busy = computer?.busy, tops = APPS.map(([k]) => programRows(k)[0]);
    return {
      key: 'apps', name: offline() ? '谁在占' : '此刻谁在占', pic: '/live/img/head-apps.webp', palette: ['blue', 'violet'],
      line: busy?.state === 'busy' ? [({ cpu: 'CPU', gpu: '显卡', memory: '内存' })[busy.trigger], '占用高', busy.since ? `${U.cutoffStamp(busy.since)} 起` : ''].filter(Boolean).join(' · ') : '',
      grafana: range(grafana?.dashboards?.find(d => /应用|程序/.test(d.title))?.url || grafana?.groups?.['应用'] || grafanaHref()),
      figures: tops.some(Boolean) ? APPS.map(([key, name], i) => { const a = tops[i]; return { key: `app-${key}`, label: a?.name && typeof a.name === 'object' ? a.name : [name, a?.name].filter(Boolean).join(' · '), value: a?.value, unit: a?.unit, text: a ? a.text : appGap(key), gap: a?.sub }; }) : [],
      build: appsChapter,
    };
  }
  function appsChapter(el) {
    el.innerHTML = `<div class="grp-trio apps-ranks">${APPS.map(([k, name]) => `<div><span class="grp-trio__k">${name} <small data-sample="${k}"></small></span><div data-x="${k}"></div><small data-app-short="${k}" hidden></small></div>`).join('')}</div>
      <div class="apps-rank-actions"><div><button class="more" type="button" data-app-more hidden></button></div>
      <p style="margin:8px 0 0"><a class="more more--link" href="${esc(route('/live/apps/'))}" data-mo-open>谁在占 <span class="more__chev">›</span></a></p></div>`;
    const end = document.createElement('p'); end.className = 'computer-chart-end'; el.prepend(end);
    const more = el.querySelector('[data-app-more]');
    const ranks = Object.fromEntries(APPS.map(([k]) => [k, V.rank(el.querySelector(`[data-x="${k}"]`), { show: Infinity, mark: true, missing: () => appGap(k), keepNameOnlyRows: true })]));
    el.addEventListener('click', e => {
      const btn = e.target.closest('[data-app-more]');
      if (!btn || btn.disabled) return;
      // 第一次往下展开前记下卡片这时的高度：画照这个高度留在顶上，不跟着卡片拉长放大（L1）
      const card = el.closest('.grp');
      if (card && !card.classList.contains('grp--long')) { card.style.setProperty('--pic-h', `${card.offsetHeight}px`); card.classList.add('grp--long'); }
      // 重试可能欠着下一批，也可能只是刷新原榜失败；都从实际已展开的位置往下取一批。
      for (const m of appRanks) { m.failed = null; m.shown = appsShown + APP_STEP; }
      draw();
      for (const [k] of APPS) appFill(k);
    });
    const paintedRanks = new Map();
    const draw = () => {
      const entries = APPS.map(([k]) => {
        const rows = programRows(k);
        return [k, rows, appBlock()?.rankings?.[k]?.at || rows[0]?.at || null];
      });
      const empty = !entries.some(([, rows]) => rows.length), trio = el.querySelector('.apps-ranks');
      trio.hidden = empty; end.hidden = !empty || !computer; U.html(end, esc(unread()));
      if (empty) { more.hidden = true; return; }
      if (!offline()) for (const [k, , at] of entries) appSample(k, at);
      const waiting = appsWaiting(), retry = appsRetry();
      // 三列都收到这一批（或已读到底）再一起展开。失败时还留在上一批的行数。
      if (!waiting && !appRanks.some(m => m.failed && !m.catchUp)) appsShown = appRanks[0].shown;
      const columns = entries.map(([k, preview, at]) => {
        const sampled = sampleRows(k, at);
        return [k, sampled?.rows || preview, sampled];
      });
      const count = Math.max(1, ...columns.map(([, rows]) => rows.length));
      trio.style.setProperty('--app-rank-rows', count);
      for (const [k, rows, sampled] of columns) {
        const at = rows[0]?.at;
        const shared = sampled ? sampleNote(sampled.at, sampled)
          : rows.length > 1 && at && rows.every(row => Date.parse(row.at) === Date.parse(at)) ? sampleNote(at) : '';
        el.querySelector(`[data-sample="${k}"]`).textContent = shared ? ` · ${shared}` : '';
        const shown = rows.length ? shared ? rows.map(a => ({ ...a, sub: a.gap })) : rows : null;
        // 其他组的曲线每次到数会重排分组，排行没变化时不用再量一遍行的位置。
        const key = JSON.stringify([netViewer, offline(), shown ?? appGap(k)]);
        if (paintedRanks.get(k) !== key) {
          paintedRanks.set(k, key);
          ranks[k].set(shown);
        }
        const short = el.querySelector(`[data-app-short="${k}"]`), m = appMore[k];
        short.hidden = !sampled || m.prev != null || m.total !== rows.length || rows.length >= count;
        if (!short.hidden) short.textContent = `这一列只有 ${m.total} 个`;
      }
      const state = appMoreButton(waiting, retry);
      more.hidden = state.hidden || offline(); more.disabled = state.waiting;
      if (state.waiting) more.setAttribute('aria-busy', 'true'); else more.removeAttribute('aria-busy');
      U.html(more, state.text);
    };
    appRedraw = draw;
    draw();
    return { set: draw };
  }

  // 显卡降频：共用状态时间轴，放进“CPU 和显卡”那组（none/power/thermal/idle 配 teal/apricot/pink/violet）
  function throttle(el) {
    el.innerHTML = '<p class="grp-split__k">显卡降频原因</p><div data-x="tl"></div>';
    const group = '机器自己';
    const view = V.timeline(el.lastElementChild, { legendObservedOnly: true, rows: [{ key: 'day', label: '近 24 小时' }] });
    const read = U.reading(el.lastElementChild, { ghost: '<span class="fog__note">正在读显卡降频原因</span>' + U.ghost.chart(),
      startedAt: chartStartedAt(group), slow: false });
    const draw = () => {
      const s = series('gpu-throttle');
      const state = chartStates.get(group), pack = shownChartGroups.get(group);
      const loaded = s?.timeline || s?.points?.length && s.states;
      if (!loaded && (['none', 'gone'].includes(state?.phase) || pack?.state === 'unavailable' || s?.state === 'unavailable')) {
        read.set(offline() ? { phase: 'gone' } : { phase: 'unavailable', say: '显卡降频原因：' + U.waitMissingHtml(state?.nextAt, s?.reason || pack?.gap, state?.readFailed) });
        return;
      }
      if (!savedChartsRead() && ((!pack && !chartDone.has(group)) || s?.state === 'computing')) {
        read.set(offline() ? { phase: 'gone' } : { phase: 'wait', startedAt: chartStartedAt(group) }); return;
      }
      read.done();
      const throttleLabel = label => ['未知限频原因', '降频原因没读到'].includes(label) ? '没记到' : label;
      if (s?.timeline) {
        const states = s.timeline.states;
        view.set(Array.isArray(states) ? { ...s.timeline, states: states.map(state => ({ ...state, label: throttleLabel(state.label) })) } : s.timeline);
        return;
      }
      if (!s?.points?.length || !s.states) { view.set(null); return; }
      const hues = { none: 'teal', power: 'apricot', thermal: 'pink', idle: 'violet' };
      const states = Object.entries(s.states).map(([id, label]) => ({ id, label: throttleLabel(label), hue: hues[id] || 'blue' }));
      const index = new Map(states.map((x, i) => [x.id, i]));
      const spans = s.points.filter((p, i, all) => !i || p[1] !== all[i - 1][1]).map(([t, state]) => [t, index.get(state) ?? null]);
      view.set({ states, rows: { day: { from: s.from || charts.from, to: s.to || charts.to, spans } } });
    };
    draw();
    return { set: draw };
  }

  let exits = null, exitsViewer, exitsVisitorAt, exitsRead, drawExits = () => {}, exitJump = "", exitsSettled = false, exitGuardOld = false;
  // 各测点怎么测、多少秒内有效都照回包的 probe_method、stale_after 写；没给的不写那一半（M1073）
  const EXIT_PROBES = { https_head: '从台式机发 HTTPS 请求测', residential_https: '从台式机经住宅线路发 HTTPS 请求测' };
  const exitLimit = x => Number.isFinite(x?.stale_after) && x.stale_after > 0 ? x.stale_after : null;
  const exitBasis = x => {
    const limit = exitLimit(x), how = EXIT_PROBES[x?.probe_method] || '';
    const valid = limit && `${limit % 60 || limit < 120 ? `${limit} 秒` : `${limit / 60} 分钟`}内有效`;
    return [how, valid].filter(Boolean).join('，');
  };
  function exitRows(items, state, visitorAt) {
    const names = { bilibili: '哔哩哔哩', claude: 'Claude', openai: 'OpenAI' };
    return [...new Set([...Object.keys(names), ...(items || []).map(x => x.id)])].map((id) => {
      const x = items?.find((r) => r.id === id) || {}, probing = state === 'probing' && id !== 'claude';
      // 与后台 network_exits.rows 一样，分别看该测点的原时刻和它自己的有效秒数，旧主包可能仍保存 ok=true。
      const age = ((Date.parse(visitorAt) || Date.now()) - Date.parse(x.at)) / 1000, limit = exitLimit(x);
      // 访客那份在开始做之后还会换上更新的读数，比那份的时刻晚不算错。
      const stale = U.isStale(x) || Number.isFinite(age) && (age < 0 && !visitorAt || limit != null && age > limit);
      const cutoff = stale && U.staleText({ at: x.at, stale: true });
      const gap = offline() ? U.offlineCardText() : probing || !exitsSettled && !state ? U.waitWord : U.waitMissing(exitsRead?.nextAt, x.gap, x.read_error || exitsRead?.readFailed);
      const status = stale ? dated(x.gap, x.at) || cutoff || gap
        : x.ok === true ? (id === 'claude' ? `线路通${x.fixed_ip === false ? '，出口不是固定 IP' : ''}` : '通') : x.ok === false ? `不通${x.since ? ` · 从 ${stampAt(x.since)} 起` : ''}` : gap;
      const note = stale ? [id === 'claude' && x.gap && cutoff, probing && '正在测…', exitBasis(x)].filter(Boolean).join(' · ')
        : x.ms && typeof x.ms === 'object' ? x.ms : id === 'claude' && x.ok == null ? exitBasis(x) : [x.ms != null && (x.ms >= 1000 ? `${Number((x.ms / 1000).toFixed(x.ms < 10000 ? 2 : 1))} 秒` : `${Math.round(x.ms)} ms`), x.at && `${stampAt(x.at)} 核验`, probing && '正在测…', id === 'claude' && x.fixed_ip === true && '出口是固定 IP ✓', exitBasis(x)].filter(Boolean).join(' · ');
      return { id, name: names[id] || [x.label, x.name, x.title, x.text].find(v => sp(v) && !/^(?:没有记录|这一项)$/.test(sp(v))) || id, lamp: U.status(stale ? { level: 'gray' } : x, { small: true }).lamp, status, note };
    });
  }
  function exitGuard(guard, visitorAt) {
    let label = '这一轮没拿到状态', tone = 'gray';
    switch (guard?.mode) {
      case 'observe': label = '只观察'; tone = 'amber'; break;
      case 'enforce': label = '会自己动手'; tone = 'green'; break;
      case 'off': case 'disabled': case 'stopped': label = '没开'; break;
    }
    // 后台以 120 秒判定守护回执是否新鲜；停用取计划任务状态，守护回执早于停用不代表停用时刻。
    const at = guard?.observed_at, stale = exitGuardOld || U.isStale(guard) || (Date.parse(visitorAt) || Date.now()) - Date.parse(at) > 120000;
    const stamp = tone !== 'gray' && U.staleText({ at, stale }).replace(/^数据截止 /, '');
    const detail = route('/live/task/?id=task-da408b6346691a43dbb3d55c');
    return `代理守护　<span class="exit-guard__mode" data-tone="${tone}">${label}</span>${stamp ? ` · ${esc(stamp)}` : ''} <a class="exit-guard__detail more__chev" href="${esc(detail)}" aria-label="查看代理守护详情">›</a>`;
  }
  const guardStages = {
    state_write: '写状态', process_snapshot: '读进程清单', wsl_list: '读 WSL 系统列表',
    process_reclaim: '回收进程内存', wsl_cache: '回收 WSL 缓存', ubuntu_cache: '回收 Ubuntu 缓存',
    ocr_reclaim: '回收本地 OCR 占用', growth: '处置内存异常增长', growth_completion: '完成内存增长处置',
  };
  const guardReasons = {
    growth: '发现内存用量异常增长', early: '可用内存降到开始回收的门槛',
    severe: '内存压力达到严重档', emergency: '内存压力达到急救档', manual: '收到手动回收请求',
  };
  const guardResults = {
    released: '完成内存回收', failed: '回收未完成', action_failed: '回收未完成',
    skipped: '跳过回收', rejected: '对象未通过核对', no_action: '没有执行回收',
    pending: '动作还没完成', queued: '排队等候', deferred: '等下轮处理', timeout: '处理超时',
    blocked: '动作受阻', suspended: '已暂停进程', resumed: '已恢复进程',
  };
  const guardStage = stage => Object.hasOwn(guardStages, stage) ? guardStages[stage] : '';
  const guardResult = status => Object.hasOwn(guardResults, status) ? guardResults[status] : '';
  const guardCountLabels = {
    ended: n => `结束 ${n} 个进程`, suspended: n => `暂停 ${n} 个进程`, resumed: n => `恢复 ${n} 个进程`,
    protected: n => `保留 ${n} 个受保护的进程`, failed: n => `${n} 项失败`,
    skipped: n => `跳过 ${n} 项`, pending: n => `${n} 项待处理`,
  };
  function guardAction(action) {
    const stage = guardStage(action.stage) || '回收动作';
    const counts = Object.keys(guardCountLabels).filter(k => Number.isInteger(action.counts?.[k]) && action.counts[k] > 0)
      .map(k => guardCountLabels[k](action.counts[k]));
    const delta = action.available_delta_bytes;
    const change = !Number.isFinite(delta) ? '' : delta === 0 ? '没有变化'
      : `${delta > 0 ? '多了' : '少了'} ${U.gb.scaled(Math.abs(delta))}`;
    return { stage, work: [stage, counts.join('，')].filter(Boolean).join('，'), status: guardResult(action.status), change };
  }
  // 先于共用的文档点击处理记下原生展开状态，仍由共用入口保存位置与版本标记。
  let guardBack = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && window.history.state?.guardBack;
  window.addEventListener('click', e => {
    const link = e.target.closest?.('a[href]');
    if (!link) return;
    const detail = $('memory-guard-detail');
    const keep = link.origin === location.origin && /^\/live\/(environment|startup|laptop)\/$/.test(link.pathname) && detail && !detail.hidden;
    if (!keep && !window.history.state?.guardBack) return;
    window.history.replaceState({ ...window.history.state, guardBack: keep ? { viewer: netViewer, open: detail.open, records: $('memory-guard-history').open } : null }, '');
  }, true);
  function memoryGuardDetail(card, details, guard, eventTime) {
    if (!details) {
      details = document.createElement('details');
      details.id = 'memory-guard-detail';
      details.className = 'memory-guard-detail';
      details.innerHTML = '<summary class="more">详情</summary><div data-guard-latest></div>' +
        '<details id="memory-guard-history"><summary class="more">查看留存记录</summary><div data-guard-history></div></details>';
      if (guardBack?.viewer === netViewer) {
        details.open = guardBack.open;
        details.querySelector('details').open = guardBack.records;
      }
      guardBack = null;
      // 详情里的阅读操作与整张内存卡的展开按钮独立。
      details.addEventListener('click', e => e.stopPropagation());
      card.querySelector('.grp__head').append(details);
    }
    details.hidden = false;
    const stamp = ({ at, at_precision }) => {
      if (!Number.isFinite(Date.parse(at))) return '';
      if (at_precision === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(at)) return dateAt(at);
      const seconds = at_precision !== 'minute' && /[T ]\d{2}:\d{2}(:\d{2})/.exec(at);
      return eventTime(at) + (seconds ? seconds[1] : '');
    };
    const reply = text => `<p class="row__sub">${U.nowrap(text)}</p>`;
    const latest = guard.last_trigger;
    let headline;
    if (latest) {
      const actions = (latest.actions ?? []).map(guardAction);
      const reason = Object.hasOwn(guardReasons, latest.reason) ? guardReasons[latest.reason] : '没有记下这次触发的原因';
      const work = actions.map(a => a.work).join('；') || (latest.status === 'no_action' ? '没有执行回收' : '没有记下这次的动作');
      const status = guardResult(latest.status);
      const result = [status, ...actions.map(a => {
        const text = [a.status === status ? '' : a.status, a.change && '整机可用内存' + a.change].filter(Boolean).join('，');
        return text && actions.length > 1 ? `${a.stage}，${text}` : text;
      })].filter(Boolean).join('；') || '没有记下这次的结果';
      const at = stamp(latest);
      headline = `<p class="row__sub"><b>最近一次触发</b>${at ? '　' + esc(at) : ''}</p>` +
        reply(`为什么触发 · ${reason}`) + reply(`做了什么 · ${work}`) + reply(`结果 · ${result}`);
    } else {
      const noTrigger = latest === null && guard.last_trigger_at === null && guard.state !== 'unknown';
      headline = reply(noTrigger ? '还没有触发记录' : '这一轮没收到最近一次触发的详情');
    }
    U.html(details.querySelector('[data-guard-latest]'), headline, false);
    const history = guard.history;
    let entries = reply('这一轮没收到留存记录');
    if (Array.isArray(history?.actions)) {
      const rows = history.actions.map(action => {
        const a = guardAction(action);
        const done = ['released', 'suspended', 'resumed'].includes(action.status);
        return `<tr${done ? ' data-done' : ''}><td>${U.nowrap(stamp(action) || '—')}</td><td>${U.nowrap(a.work)}</td>
          <td>${esc(a.status || '—')}</td><td>${U.nowrap(a.change || '—')}</td></tr>`;
      });
      entries = rows.length ? `<table class="memory-guard-history"><thead><tr>
        <th>时刻</th><th>动作</th><th>结果</th><th>整机可用内存变化</th>
        </tr></thead><tbody>${rows.join('')}</tbody></table>`
        : reply(history.incomplete === false ? '没有历史动作记录' : '留存范围内没有历史动作记录');
      if (history.incomplete === true) entries = reply('这里只列保留下来的动作，更早或缺失的记录看不到。') + entries;
    }
    U.html(details.querySelector('[data-guard-history]'), entries, false);
  }
  function renderMemoryGuard(card) {
    let row = card.querySelector('.memory-guard');
    if (!row) {
      row = document.createElement('p');
      row.className = 'grp__line memory-guard';
      card.querySelector('.grp__head').append(row);
    }
    row.hidden = !computer && !stateDone;
    const guard = computer?.memory?.guard;
    const details = card.querySelector('#memory-guard-detail');
    const watching = guard?.state === 'watching';
    row.toggleAttribute('data-watching', watching);
    if (!guard) {
      if (details) details.hidden = true;
      U.html(row, `内存守护：${esc(unread())}`, false);
      return;
    }
    const labels = {
      disabled: '已停用', released: '已执行内存回收，守护继续', alert: '内存压力仍高，等待可回收项目',
      error: '检查出错', action_failed: '回收动作未完成',
    };
    const known = watching || Object.hasOwn(labels, guard.state);
    const status = watching ? '在看着' : known ? labels[guard.state] : unread(lastState, guard.reason);
    const observedAt = guard.observed_at;
    const observed = Date.parse(observedAt), now = Date.now();
    const old = guard.stale === true || (Date.parse(computerVisitorAt) || now) - observed > 15000;
    let cutoff = '';
    if (known && old && Number.isFinite(observed)) {
      cutoff = ` · ${stampAt(observedAt)}`;
    }
    const early = guard.trigger_levels?.early?.available_below_bytes;
    const emergency = guard.trigger_levels?.emergency?.available_below_bytes;
    const gb = bytes => Number((bytes / 2 ** 30).toFixed(2));
    const limits = Number.isFinite(early) && Number.isFinite(emergency)
      ? ` <span>· 可用内存低于 ${gb(early)} GB 开始回收，</span><span>低于 ${gb(emergency)} GB 急救</span>` : '';
    const at = guard.last_trigger_at;
    const stamp = typeof at === 'string' ? Date.parse(at) : NaN;
    const eventTime = value => stampAt(value);
    const last = Number.isFinite(stamp) ? `上次触发 ${eventTime(at, stamp)}` : at === null && known ? '还没触发过' : '';

    const segments = [];
    const success = guard.last_success;
    const succeededAt = Date.parse(success?.at);
    if (Number.isFinite(succeededAt)) {
      const stage = guardStage(success.stage), delta = success.available_delta_bytes;
      const effect = !Number.isFinite(delta) ? '' : delta > 0
        ? `，可用内存多出 ${gb(delta)} GB` : '，可用内存没多出来';
      segments.push(` <span>· ${esc(`最近一次成功 ${eventTime(success.at, succeededAt)}${stage ? ' ' + stage : ''}${effect}`)}</span>`);
    }
    let recovered = '';
    const failureSize = 'font-size:clamp(12px,1.4vw,1em)';
    for (const failure of guard.failures ?? []) {
      const stage = guardStage(failure.stage);
      const reason = stage && failure.reason.includes('超时') ? failure.reason : `${stage}失败：${failure.reason}`;
      const text = `${eventTime(failure.at)} ${reason}`;
      if (failure.later_success_at) {
        if (!recovered) recovered = ` <span style="${failureSize}">· ${esc(`${text}，${eventTime(failure.later_success_at)} 已恢复`)}</span>`;
      } else {
        const limit = failure.timeout_seconds == null ? '' : `（限时 ${failure.timeout_seconds} 秒）`;
        segments.push(` <span data-tone="amber" style="${failureSize};color:#a76500">· ${esc(text + limit)}</span>`);
      }
    }
    U.html(row, `<span>内存守护　<span class="memory-guard__status">${status}</span>${cutoff}</span>${limits}${last ? ` <span>· ${last}</span>` : ''}${segments.join('')}${recovered}`, false);
    memoryGuardDetail(card, details, guard, eventTime);
  }
  const exitsBlocked = r => r?.publicPaused || r?.meta?.withdrawn || publicationRevoked(r?.meta) || r?.meta?.status === 403;
  function exitField(value, name) {
    const html = U.fieldHtml(value, { name });
    return typeof value === 'string' ? html.replace(/出口(?:是固定 IP ✓|不是固定 IP)|\d+ (?:秒|分钟)内有效/g, '<span class="exit-word">$&</span>') : html;
  }
  // 总览和独立探测可能先后换批，逐条采用同一版较新的实测，访客按已到的最新成品时刻判旧。
  function overviewExits() {
    const meta = lastState?.meta;
    if (!computer || meta?.viewer?.kind !== netViewer || mainRevoked ||
        meta.withdrawn || lastState.publicPaused || netViewer !== window.Live.viewerKind()) return null;
    if (!Array.isArray(computer.exits)) return [];
    return computer.exits.filter(x => Number.isFinite(Date.parse(x.at)) && exitLimit(x) &&
      (U.isStale(x) || (!x.q || x.q === 'ok') && !x.read_error && !x.refresh_error && typeof x.ok === 'boolean'));
  }
  function exitsChapter(el) {
    el.innerHTML = '<div data-host-readings></div><section class="vz-exits" id="exits"><div class="exit-head"><p class="grp-split__k">连得上吗</p><p class="exit-guard" hidden></p></div><div data-exits></div><div data-draw10-network></div></section>';
    const guard = el.querySelector('.exit-guard');
    drawExits = () => {
      const saved = window.Live.fallbackResource('computer/exits');
      const blocked = !offline() && (lastState?.publicPaused || exitsBlocked(exitsRead));
      const reading = saved !== undefined ? saved : !blocked && exitsViewer === netViewer && netViewer === window.Live.viewerKind() ? exits : null;
      const overview = saved === undefined && !offline() && !blocked && overviewExits();
      const directAt = saved === undefined && !offline() && reading && exitsVisitorAt;
      const visitorAt = overview && Date.parse(computerVisitorAt) > (Date.parse(directAt) || 0) ? computerVisitorAt : directAt;
      guard.hidden = saved === undefined ? !exitsSettled && (!reading || reading.state === 'probing' && !reading.guard) : !reading?.guard;
      if (!guard.hidden) U.html(guard, exitGuard(reading?.guard, visitorAt), false);
      U.html(el.querySelector('[data-draw10-network]'), window.ComputerDraw10?.network(computer, netViewer, computerVisitorAt, lastState) || '');
      const items = new Map((reading?.items || (offline() && computer?.exits) || []).map(x => [x.id, x]));
      for (const x of overview || []) {
        const prior = items.get(x.id), sampled = Date.parse(x.at);
        if (!prior || !U.isStale(x) && (visitorAt || sampled <= Date.now()) && sampled > (Date.parse(prior.at) || 0)) items.set(x.id, x);
      }
      const rows = exitRows([...items.values()], reading?.state, visitorAt)
        .filter(r => !offline() || !['还没读到', '没有记录', U.offlineCardText()].includes(r.status));
      // 块已经说没存下来，下面不再列一串“没有记录”（r83 返修第二轮）。
      el.querySelector('.vz-exits').hidden = offline() && !rows.length;
      U.html(el.querySelector('[data-host-readings]'), hostRows('network'));
      U.html(el.querySelector('[data-exits]'), rows.map(r => `<div class="exit-row" style="grid-template-columns:12px 100px 14em minmax(0,1fr)" data-exit="${esc(r.id)}">${r.lamp || '<span></span>'}<b>${U.fieldHtml(r.name, { name: '线路', place: 'label' })}</b><span>${exitField(r.status, '线路状态')}</span><small>${exitField(r.note, '线路说明')}</small></div>`).join('') || `<p class="row__sub">${missing()}</p>`);
    };
    finishExitAnchor(el.querySelector("#exits"));
    return { set: drawExits };
  }
  function renderSeparateTraffic(card) {
    const separate = computer?.traffic?.program_table?.separate;
    const row = separate && U.separateTraffic({
      ...separate, note: U.separateTrafficNote,
    });
    let reading = card.querySelector('[data-traffic-separate]');
    if (!row) { reading?.remove(); return; }
    if (!reading) {
      reading = document.createElement('p');
      reading.dataset.trafficSeparate = '';
      card.querySelector('.grp__head').after(reading);
    }
    U.html(reading, `<b>${esc(row.name)} 海外流量</b> · ${U.nowrap(row.summary)}`, false);
  }
  async function readExits(get, paint, active = () => true) {
    const until = Date.now() + 60000;
    let first = true, last = null, result;
    while (Date.now() < until && active()) {
      if (document.hidden) {
        await new Promise(resolve => document.addEventListener('visibilitychange', resolve, { once: true }));
        continue;
      }
      let timeout;
      const query = first && window.Live.viewerKind() === 'owner' ? { probe: 1 } : null; first = false;
      result = await Promise.race([get(query), new Promise((resolve) => { timeout = setTimeout(() => resolve(null), until - Date.now()); })]);
      clearTimeout(timeout);
      if (exitsBlocked(result)) return result;
      if (result?.data && active()) { last = result; paint(last.data, last.meta); }
      if (last?.data.state !== 'probing') break;
      await new Promise((resolve) => setTimeout(resolve, Math.min(2000, Math.max(0, until - Date.now()))));
    }
    if (last?.data.state === 'probing' && active()) paint({ ...last.data, state: 'ok' }, last.meta);
    return result;
  }

  let grafana = null, gfOff = false;
  const grafanaHref = () => grafana?.dashboards?.find((d) => /整机硬件/.test(d.title))?.url || grafana?.groups?.['CPU 和显卡'] || grafana?.href || grafana?.dashboards?.[0]?.url || '';
  const range = (href) => {
    if (V.grafanaPaused(grafana)) return '';
    if (!href || !charts) return href || '';
    const url = new URL(href, location.href);
    if (url.searchParams.has('from')) return url.href;   // 后端已经带了时间段（长期那组是 90 天），不改
    url.searchParams.set('from', String(Date.parse(charts.from)));
    url.searchParams.set('to', String(Date.parse(charts.to)));
    return url.href;
  };
  function gfState() {
    const main = computer?.devices?.find((x) => x.id === 'main');
    gfOff = main?.state === 'offline';
    document.body.classList.toggle('gf-off', gfOff);
  }
  // Grafana 谁点都直接跳（本人 11-16 07:30：外人可以跳转登录但是打不开）；只在主机没开、连不上时拦住
  document.addEventListener('click', (e) => { if (gfOff && e.target.closest('[data-gf]')) e.preventDefault(); });
  function renderGrafana() {
    if (V.grafanaPaused(grafana)) return U.html(part('grafana'), V.grafanaLink(grafana));
    const href = grafanaHref();
    const issue = grafana?.service_state === 'unavailable' ? '图表服务暂不可用'
      : grafana?.reachable === false ? '这次没连上 Grafana 登录页' : '';
    const note = issue ? `<small class="row__sub">${issue}</small>` : '';
    U.html(part('grafana'), href ? `<a class="gf" href="${esc(range(href))}" target="_blank" rel="noopener" data-gf>Grafana <span class="more__chev">↗</span></a>${note}` : '');
  }

  // ================= 组：拼给 LiveViz.board =================
  const boardHost = $('board');
  const chartCards = new WeakSet();
  let paintNear = 0, weaveNear = false;
  function drawNear(card) {
    if (!card.isConnected || chartCards.has(card)) return;
    chartCards.add(card);
    if (!paintNear) paintNear = requestAnimationFrame(() => { paintNear = 0; refresh(); });
  }
  const board = V.board(boardHost, {
    key: 'computer',
    deferCharts(card, index) {
      if (index < 2) chartCards.add(card);
      else U.near(card, () => drawNear(card), false, 1000);
      return () => !chartCards.has(card);
    },
    sync, reading, keepChips: true, edgeDotLines: ['net-loss'],
    onCount: renderCount,
  });
  // 接口给的 series 和上面约定的 id 对不上时：按 series.group / panel 现搭这一组（一个 panel 一格，前四格做收着时的大数字）
  const AUTO_FLOOR = ['℃', 'MHz', 'V'];
  function generic(g) {
    const list = (charts?.series || []).filter((s) => s.group === g.group && s.kind !== 'states' && s.points?.some((p) => p[1] != null) && seriesName(s));
    if (!list.length) return null;
    const panels = new Map();
    for (const s of list) { const k = s.panel && s.panel !== s.id ? s.panel : seriesName(s); if (!panels.has(k)) panels.set(k, []); panels.get(k).push(s); }
    const chips = [...panels].map(([k, ss], i) => ({ key: `p${i}`, label: typeof k === 'object' ? k : cleanUnit(k).replaceAll('IOPS', '每秒读写次数'), lines: ss.map((s) => L(s.id, typeof seriesName(s) === 'object' ? seriesName(s) : seriesName(s).replaceAll('IOPS', '每秒读写次数'))), floor: AUTO_FLOOR.includes(ss[0].unit) || ss[0].from ? 'auto' : 0, ceil: ss[0].unit === '%' ? 100 : undefined }));
    const figures = chips.slice(0, 4).map((c) => ({ key: c.key, label: c.label, line: c.lines[0].id }));
    const first = Chart.sum(list[0]);
    const line = first ? typeof list[0].label === 'object' ? list[0].label : `${cleanUnit(list[0].label || list[0].panel || '')}平均 ${Chart.value(first.avg, list[0].unit)}，最高 ${Chart.value(first.max, list[0].unit)}` : '';
    return { chips, figures, line };
  }
  function activeGroups() {
    const given = computer?.groups;
    const known = GROUPS.filter(g => !given || given.some(x => (x.key ?? x.id) === g.key));
    const used = new Set([...GROUPS.map(g => g.key), 'apps', 'stutter']);
    const extra = (given || []).filter(g => !used.has(g.key ?? g.id)).map(g => {
      const key = g.key ?? g.id;
      return { ...g, adaptive: true, key, group: g.group || key, name: window.LiveAdaptive.name(g), pic: '/live/img/grp-machine.webp',
        palette: [window.LiveAdaptive.hue(key, ['teal', 'violet', 'blue', 'apricot', 'pink'])], figures: [], chips: [] };
    });
    return [...known, ...extra];
  }
  const waitingGuard = key => key === 'memory' && !computer && !stateDone;
  function groups() {
    const out = activeGroups().map((g0) => {
      const auto = g0.adaptive && generic(g0);
      const g = auto ? { ...g0, chips: auto.chips, figures: auto.figures, line: () => auto.line, say: null, hero: null } : { ...g0 };
      const j = judge(g.key), pack = shownChartGroups.get(g.group);
      const level = j?.level || 'none';
      if (g.key === 'long') g.chips = g.chips.filter(c => pack ? c.key === 'heat' || c.lines.some(l => hasSamples(series(l.id))) : c.key !== 'eff' || c.lines.some(l => hasSamples(series(l.id))));
      if (g.key === 'memory') {
        const capacityId = 'memory-capacity', history = hasSamples(series(capacityId));
        const hasCapacity = history || snapshot(capacityId, null)?.value != null;
        g.figures = g.figures.filter(f => f.key !== 'used' || hasCapacity)
          .map(f => f.key === 'used' ? { ...f, line: capacityId } : f);
        const hasPressureHistory = hasSamples(series(pressureLine()));
        g.chips = g.chips.map(c => c.key === 'used' ? { ...c, liveOnly: !history,
          label: history ? c.label : '内存已用容量（即时）', lines: [L(capacityId, c.label)] }
          : c.key === 'press' && history && !hasPressureHistory ? { ...c, liveOnly: true } : c);
        g.hero = history && !hasPressureHistory ? 'used' : 'press';
      }
      const represented = new Set(g.chips.flatMap(c => c.lines.map(l => l.id)));
      const extra = (charts?.series || []).filter(s => s.group === g.group && s.kind !== 'states' && !represented.has(s.id) && (hasSamples(s) || g.key !== 'long' && (s.gap || s.latest)));
      g.chips = [...g.chips, ...extra.map(s => ({ key: s.id, label: seriesName(s), lines: [{ ...L(s.id, seriesName(s)), hue: SERIES_HUE[s.id] || window.LiveAdaptive.hue(s.id, g.palette) }] }))];
      const card = {
        ...j, adaptive: g.adaptive, key: g.key, name: g.name, pic: g.pic, palette: g.palette, reason: j?.reason,
        line: '',
        figures: g.figures.map(f => {
          const s = series(f.line), r = g.key === 'cpu' ? reading(f.line, null, null, 'figure') : reading(f.line), m = f.line === 'disk-free' && metric('disk-free');
          const label = f.line === 'power-total' ? seriesName(s, f.label) : m?.note ? typeof m.note === 'object' ? m.note : `${sp(m.note)} 剩余${m.days_to_full == null ? '' : ` · ${fullText(m.days_to_full)}`}` : f.label;
          return { ...f, label, hue: SERIES_HUE[f.line], value: r.value, unit: r.unit, text: r.text, gap: r.gap, ...(g.key !== 'long' && (f.ceil === 100 || s?.unit === '%') ? { floor: 0, ceil: 100 } : {}) };
        }),
        chips: g.chips, hero: typeof g.hero === 'function' ? g.hero(level) : g.hero,
        say(c, sums, payload) {
          const text = chartSummary(c, sums, payload);
          return typeof text === 'string' ? text.replace(/(\d) (?=[KMGT]?B\b|万次\/秒)/g, '$1\u00a0') : text;
        },
        build: g.key === 'machine' ? hostChapter : g.build, titleFirst: true, readHeight: g.readHeight,
        grafana: range(grafana?.groups?.[g.group]),
      };
      if (j?.why === '没有记录' && j.lamp_missing?.includes('cpu-temp')) card.why = 'CPU 温度待采集';
      card.chips = card.chips.map(c => {
        if (g.key !== 'long' && (c.ceil === 100 || c.lines?.every(l => series(l.id)?.unit === '%'))) c = { ...c, floor: 0, ceil: 100 };
        const id = c.lines[0].id, label = id === 'power-total' ? seriesName(series(id), c.label) : c.key === 'vram' ? `整卡显存已用 · 共 ${capacity('gpu-memory-total')}` : c.label;
        const lines = c.lines.map(l => ({ ...l, label: c.key === 'ccd' ? seriesName(series(l.id), l.label) : l.label }));
        return { ...c, label, lines, text: pairReadings({ ...c, lines }) };
      });
      if (offline()) card.figures = card.figures.filter(f => f.value != null || typeof f.text === 'object' || series(f.line)?.points?.some(p => p[1] != null));
      const meta = pack?.state ? pack : pack?.blocks?.[g.group];
      const hasReadings = groupHasReadings(g.key);
      const hasHistory = hasChartSamples(pack);
      const b = V.blockState(meta, gfOff, hasHistory ? pack : null);
      const offlineDone = offline() && !offlineWait();
      const ended = offline() && !pack && (savedChartsRead() || offlineDone || chartDone.has(g.group));
      const waiting = !savedChartsRead() && !offlineDone && (b ? b.wait && !hasHistory : !pack && !chartDone.has(g.group));
      const loading = offlineWait() && meta?.state !== 'unavailable' && !hasHistory && !hasReadings;
      const revoked = !offline() && publicationRevoked(chartStates.get(g.group)?.meta);
      const chartWait = loading || waiting || revoked && !hasReadings;
      const wait = chartWait || waitingGuard(g.key);
      if (wait && !g.adaptive) card.readName = !chartWait ? '内存守护状态' : g.key === 'machine' ? '系统运行曲线'
        : g.key === 'cpu' ? 'CPU 和显卡曲线' : `${g.name}曲线`;
      const ids = card.chips.flatMap(c => c.lines.map(l => l.id));
      let chartNote = b?.gap || b?.reason || (b?.empty ? b.text : '');
      if (chartNote === '没有记录') {
        if (hasHistory) chartNote = '';
        else if (hasReadings) chartNote = '曲线没有记录';
      }
      if (hasReadings && card.level === 'gray') scopeGroupStatus(card);
      const why = card.why !== card.text && card.why !== card.stale_text ? card.why : '';
      const empty = b?.empty && !hasReadings;
      return { ...card, cutoffIds: { '': ids, [g.name]: ids }, wait, fallbackLoading: loading, readStartedAt: chartStartedAt(g.group), readHeight: card.readHeight || (wait ? chartReadingHeights[g.key] || 210 : undefined), empty: !loading && empty, line: empty && !ended ? b.text : '',
        blocks: b && !ended && !loading && !(b.empty && hasReadings && !pack?.series?.length) ? [{ key: g.name, ...b, text: chartNote === why || chartNote === card.reason ? '' : chartNote }] : [] };
    });
    const st = stutterGroup(), j = judge('stutter');
    // 这两组只靠 /computer：它还在读时自己在雾里（不跟曲线那一读），读完了才说“还没读到”
    const loading = !computer && offlineWait();
    const wait = loading || !computer && (!stateDone || mainRevoked);
    if (!computer?.groups || j || computer.stutters != null) out.splice(1, 0, { ...st, ...j, partial: j?.missing_readings?.length ? j.missing_readings : j?.partial, missingNames: j?.missing_names, reason: j?.reason, wait, readName: '卡顿记录', fallbackLoading: loading, readHeight: 108 });
    const accountIndex = out.findIndex(g => g.key === 'network');
    const accountViewer = offline() || savedComputerAt ? 'public' : netViewer;
    const account = window.ComputerDraw10.accounts(mainRevoked ? null : computer, accountViewer, route('/live/items/') + '#do', missing(computer, 'site_logins'));
    out.splice(accountIndex < 0 ? out.length : accountIndex + 1, 0, { ...account, wait: wait || mainRevoked, fallbackLoading: loading, readHeight: 320 });
    out.push({ ...appsGroup(), ...judge('apps'), wait, fallbackLoading: loading });
    return [...out.filter(g => !g.adaptive), ...out.filter(g => g.adaptive)]
      .map(g => g.why && g.why === g.reason && g.why !== g.text && g.why !== g.stale_text ? { ...g, reason: '' } : g);
  }
  function chartSummary(c, sums, payload) {
    const s = sums[0];
    const one = payload?.series?.find(x => x.id === (s?.id ?? c.lines[0]?.id)), frame = one?.from ? one : payload;
    const days = one?.group === '长期' ? shownChartGroups.get('长期')?.day_coverage : null;
    const missed = days?.filter(d => d.state === 'not_read').length;
    const coverage = days?.length ? ['只看持续至少\u00a01\u00a0分钟的高负载', missed && `${missed} 天缺负载记录`].filter(Boolean).join(' · ') : '';
    if (s?.max == null) return coverage || null;
    const at = new Date(s.maxAt * 1000).toISOString(), hours = (Date.parse(frame.to) - Date.parse(frame.from)) / 3600000;
    const when = hours > 30 * 24 ? dateAt(at) : hours > 36 || beijingDay(Date.parse(at) / 1000) !== beijingDay(Date.parse(frame.to) / 1000) ? dateTimeAt(at) : U.cutoffStamp(at);
    const average = ['GB', '℃', '%', 'ms', 'W', 'V'].includes(s.unit) ? `${s.avg.toFixed(1)}${['℃', '%'].includes(s.unit) ? '' : ' '}${s.unit}` : (Chart.value(s.avg, s.unit) || '').replace(/-?\d+(?:\.\d+)?/, n => Number(n).toFixed(1));
    if (one?.group === '内存' && (s.unit === '%' || one.id === 'memory-capacity') && Number.isFinite(s.lastAt)) {
      const last = new Date(s.lastAt * 1000).toISOString();
      const ending = one.latest_instant_at ? `末点 ${U.cutoffStamp(last)} 即时实测` : `曲线记录至 ${U.cutoffStamp(last)}`;
      if (one.id === 'memory-capacity' && one.basis) return `图上最高 ${Chart.value(s.max, s.unit)}（${when}），各点平均 ${average} · ${ending} · ${bucket(one)}，${one.basis}`;
      if (one.latest_instant_at) return `图上最高 ${Chart.value(s.max, s.unit)}（${when}），各点平均 ${average} · ${ending}，此前为${bucket(one)}${one.minute_mean_end ? `（${bucket(one)}送到 ${U.cutoffStamp(one.minute_mean_end)}，之后的还没送来）` : ''}`;
      return `${bucket(one)}最高 ${Chart.value(s.max, s.unit)}（${when}），平均 ${average} · 曲线记录至 ${U.cutoffStamp(last)}`;
    }
    const jitter = one?.id === 'net-ping' && sums.find(x => x.id === 'net-jitter' && x.max > s.max);
    return typeof s.label === 'object' ? s.label : [`${c.lines.length > 1 ? s.label || '' : ''}最高 ${Chart.value(s.max, s.unit)}（${when}），平均 ${average}`,
      jitter && `抖动最高 ${Chart.value(jitter.max, jitter.unit)}`, coverage].filter(Boolean).join(' · ');
  }
  const weaveCard = $('weave-card');
  // 上面的读数卡增减时，留住正在看的短期曲线。
  let keepingWeave = false;
  function keepWeavePosition(update) {
    if (keepingWeave) return update();
    const before = window.scrollY > 0 ? weaveCard.getBoundingClientRect() : null;
    keepingWeave = true;
    try { update(); }
    finally { keepingWeave = false; }
    if (!before || before.bottom <= 0 || before.top >= innerHeight) return;
    const delta = weaveCard.getBoundingClientRect().top - before.top;
    if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' });
  }
  let pendingOrder = null;
  function placeCards() {
    if (!pendingOrder || boardHost.querySelector('.grp:hover, .grp:focus-within')) return;
    const cards = new Map(board.cards().map(card => [card.dataset.key, card]));
    pendingOrder.map(g => cards.get(g.key)).filter(Boolean).forEach((card, i) => {
      if (boardHost.children[i] !== card) boardHost.insertBefore(card, boardHost.children[i] || null);
    });
    pendingOrder = null;
  }
  let orderFrame = 0;
  for (const event of ['pointerout', 'focusout']) boardHost.addEventListener(event, e => {
    if (!pendingOrder || orderFrame || boardHost.contains(e.relatedTarget?.closest?.('.grp') ?? null)) return;
    orderFrame = requestAnimationFrame(() => { orderFrame = 0; keepWeavePosition(placeCards); });
  });
  const refresh = () => keepWeavePosition(() => Chart.batch(() => {
    if (readSavedCharts() !== savedChartPack) paintCharts(false);
    const list = groups(); board.set(list);
    formatComputerChips();
    const disk = metric('disk-free');
    const drive = [disk?.drive, disk?.note, disk?.label].find(value => typeof value === 'string' && /^[A-Z]\s*[:：]?\s*(?:盘(?:剩余)?)?$/i.test(value.trim()))?.trim()[0].toUpperCase();
    const diskLinks = $('board').querySelector('[data-key="disk"] .grp__gf');
    if (diskLinks) {
      const target = drive ? `storage-disk-${drive}` : 'disks-card';
      let link = diskLinks.parentElement.querySelector('[data-storage-jump]');
      if (!link) {
        link = document.createElement('a');
        link.dataset.storageJump = '';
        link.className = 'gf';
        diskLinks.before(link);
      }
      link.href = route('/live/storage/') + '#' + target;
      link.textContent = drive ? `看 ${drive} 盘 ›` : '每块盘 ›';
    }
    // 沿用读完后的严重程度顺序，避免「在读」的组和读完的组交换位置。
    const priority = { red: 0, yellow: 1, ok: 2, none: 3 };
    // 登录和余额有自己的状态灯，跟着网络卡移动，不计入电脑硬件告警。
    const network = list.find(g => g.key === 'network');
    const rank = g => priority[g.key === 'accounts' && network ? network.level : g.level] ?? 2;
    pendingOrder = [...list].sort((a, b) => Number(!!a.adaptive) - Number(!!b.adaptive) || rank(a) - rank(b));
    placeCards();
    const savedExits = window.Live.fallbackResource('computer/exits');
    const visibleExits = savedExits === undefined ? exits : savedExits;
    for (const g of list) {
      const def = activeGroups().find(x => x.key === g.key), alert = ['yellow', 'red'].includes(g.level) && g.reason;
      const hardware = g.key === 'machine' && ['cpu-model', 'gpu-model', 'os', 'displays'].some(id => metric(id)?.value != null);
      const has = alert || (def ? groupHasReadings(g.key) || hardware || (g.key === 'network' && visibleExits?.items?.length)
        : g.key === 'stutter' ? computer?.stutters != null : computer != null);
      const ready = def ? chartDone.has(def.group) || stateDone && !computer && !mainRevoked : !!computer || stateDone;
      const reading = def ? chartStates.get(def.group) : lastState;
      const revoked = !offline() && publicationRevoked(reading?.meta);
      const card = $('board').querySelector(`.grp[data-key="${CSS.escape(g.key)}"]`);
      showUnread(card, g.name, !offline() && ready && !has && !revoked);
      if (revoked) board.groupPhase(g.key, reading);
      if (g.key === 'memory' && card) renderMemoryGuard(card);
      if (g.key === 'network' && card) renderSeparateTraffic(card);
    }
    hero.classList.toggle('is-unread', !offline() && stateDone && !computer);
    if (!computer && stateDone) renderStability();
    renderChartEnds();
    document.querySelectorAll('[data-gf][data-needs-pc]').forEach(a => a.removeAttribute('data-needs-pc'));
    document.querySelectorAll('.dev-pill[href^="/mcp/"]').forEach(a => a.setAttribute('data-needs-pc', ''));
    for (const text of $('board').querySelectorAll('.grp__said')) if (!text.querySelector('.live-mark')) U.html(text, U.nowrap(text.textContent), false);
    updateChartTargets();
  }));
  function capacity(id) {
    const m = metric(id);
    return m?.value && typeof m.value === 'object' ? m.value : m?.value == null ? U.collectionText(m?.label || '', m) : Stat.text(m.unit === 'B' ? m.value / 2 ** 30 : m.value, m.unit === 'B' ? 'GB' : m.unit, m) + (Stat.gap(m) ? ` · ${Stat.gap(m)}` : '');
  }
  function pairReadings(c) {
    const reads = c.lines.map(l => readingText(reading(l.id)));
    return reads.length === 1 ? reads[0] : reads.map((text, i) => `${U.fieldText(c.lines[i].label)} ${U.fieldText(text)}`).join('\n');
  }
  // ================= 各组下面：同一条时间轴看全部（织锦），和上面各组共用一个 sync =================
  const WEAVE_LABEL = { 'disk-iops': '每秒读写次数', cpu: 'CPU 占用', gpu: '显卡占用', ccd0: '核心组 1 负载', ccd1: '核心组 2 负载', 'gpu-core-clock': '显卡核心频率', 'gpu-mem-clock': '显存频率',
    'cpu-vcore': 'CPU 电压', 'gpu-vcore': '显卡电压', 'disk-read': '磁盘读', 'disk-write': '磁盘写', download: '下载', upload: '上传', 'net-ping': '延迟', 'net-jitter': '抖动',
    'gpu-bandwidth': '显卡 PCIe 带宽占用', 'memory-commit': '提交内存', 'memory-swap': '页面文件占用', 'mem-paging': '换页', disk: '最忙磁盘的忙碌率', 'disk-latency': '最高响应延迟',
    'disk-temp': '磁盘最高温度', 'disk-free': '最紧的盘剩余', 'net-loss': '丢包', 'tcp-conn': 'TCP 连接数', 'cpu-temp': 'CPU 温度', 'gpu-temp': '显卡核心温度',
    'gpu-power': '显卡功率', 'cpu-power': 'CPU 功率', 'cpu-clock': 'CPU 频率', 'sched-jitter': '调度抖动', 'ctx-switch': '上下文切换',
    'gpu-memory': '显存（各程序合计）', threads: '线程（各程序合计）', procs: '活跃进程（不含闲着的）' };
  const diskDriveLabel = value => {
    if (typeof value !== 'string') return '';
    const text = cleanUnit(value).trim();
    const m = /^([A-Z])\s*[:：]?\s*(?:盘(?:剩余.*)?)?$/i.exec(text) || /(?:^|[\s（(])([A-Z])\s*(?:[:：]|\s*盘)/i.exec(text);
    return m ? `${m[1].toUpperCase()} 盘剩余` : '';
  };
  function diskFreeLabel(s) {
    const fromSeries = diskDriveLabel(s?.drive) || diskDriveLabel(s?.note) || diskDriveLabel(s?.label);
    if (fromSeries) return fromSeries;
    const disk = metric('disk-free');
    if (disk?.note && typeof disk.note === 'object') return disk.note;
    const fromMetric = diskDriveLabel(disk?.drive) || diskDriveLabel(disk?.note) || diskDriveLabel(disk?.label);
    if (fromMetric) return fromMetric;
    if (typeof disk?.note === 'string' && disk.note.trim()) {
      const note = sp(disk.note).trim();
      return note.endsWith('剩余') ? note : `${note}剩余`;
    }
    return '最紧的盘剩余';
  }
  const weaveHost = $('weave');
  let weaveSeries = new Map();
  const weave = V.weave(weaveHost, {
    sync, reading: (id, point, time, surface) => reading(id, point, time, surface, weaveSeries.get(id)), hue: s => SERIES_HUE[s.id],
    order: GROUPS.map((g) => g.group),
    hues: Object.fromEntries(GROUPS.map((g) => [g.group, g.palette])),
    label: s => {
      if (typeof s.label === 'object') return s.label;
      const base = s.id === pressureLine() ? '物理内存占用率'
        : s.id === 'disk-free' ? diskFreeLabel(s)
        : /^ccd[01]$/.test(s.id) ? seriesName(s, WEAVE_LABEL[s.id])
        : WEAVE_LABEL[s.id] || !sameBasis(snapshot(s.id, s), s) && historyName(s) || seriesName(s);
      if (base && typeof base === 'object') return base;
      return [base, bucket(series(s.id) || s) !== weaveBucket() && bucket(series(s.id) || s)].filter(Boolean).join(' · ');
    },
    floor: (s) => s.id === 'disk-free' ? 'auto' : undefined,
  });
  function fitWeaveAxis() {
    const axis = weaveHost.querySelector('.vz-weave__axis'), end = axis.querySelector('.is-now');
    if (!end) return;
    const ticks = [...axis.querySelectorAll('span:not(.is-now)')];
    for (const tick of ticks) tick.hidden = false;
    const limit = end.getBoundingClientRect().left - 8;
    const hide = ticks.map(tick => tick.getBoundingClientRect().right > limit);
    ticks.forEach((tick, i) => { tick.hidden = hide[i]; });
  }
  let weaveAxisFrame = 0;
  new ResizeObserver(() => {
    if (weaveAxisFrame) return;
    weaveAxisFrame = requestAnimationFrame(() => { weaveAxisFrame = 0; fitWeaveAxis(); });
  }).observe(weaveHost);
  function weaveData(d) {
    const list = (d?.series || []).filter(s => s.group !== '长期' && (s.id !== 'mem-pressure' || pressureLine() !== 'memory') && (WEAVE_LABEL[s.id] || seriesName(s))).map(({ from, to, ...s }) => s);
    // 稀疏的分钟数据可能全在右端。像切换时间档一样淡入，让已有实测立即开始显现。
    return d ? { ...d, fadeNewCharts: true, series: list } : null;
  }
  let savedWeaveView, savedWeaveComputer;
  function paintWeave(view) {
    cancelAnimationFrame(weaveFrame);
    weaveFrame = 0;
    if (!weaveNear) return;
    if (view?.fromFallback && view === savedWeaveView && computer === savedWeaveComputer) return;
    savedWeaveView = view;
    savedWeaveComputer = computer;
    const data = weaveData(view);
    const plotted = !!data?.series.some(s => s.kind !== 'states' && hasSamples(s));
    if (!plotted && offline()) {
      weaveCard.classList.remove('has-no-charts');
      weaveEnd.hidden = true;
      weave.set(null);
      weaveRead ||= U.reading($('weave'), weaveReading);
      weaveRead.set({ phase: 'wait' });
      return;
    }
    const ready = savedChartsRead() || weaveReady(), ended = ready && !plotted;
    const waiting = offline() ? [] : activeGroups().filter(g => g.key !== 'long' && chartStarts.has(g.group) && !chartDone.has(g.group));
    if (ready) weaveCard.style.minHeight = '';
    weaveCard.classList.toggle('has-no-charts', ended);
    weaveEnd.hidden = !ended && !waiting.length;
    if (ended) {
      const state = activeGroups().map(g => chartStates.get(g.group)).find(s => s?.readFailed || s?.nextAt) ?? lastState;
      U.html(weaveEnd, esc(unread(state)));
    } else if (waiting.length) {
      // 合写的一行只报这些组共同等候的时长。
      const startedAt = Math.max(...waiting.map(g => chartStarts.get(g.group)));
      U.html(weaveEnd, U.waitLine(U.waitWord, `${waiting.map(g => g.group).join('、')}曲线`, null, startedAt));
    }
    if (!plotted && !ready) {
      weaveRead ||= U.reading($('weave'), weaveReading);
      weaveRead.set({ phase: 'idle' });
      return;
    }
    weaveSeries = new Map(data?.series.map(s => [s.id, s]));
    Chart.batch(() => weave.set(data, weaveMarks(data)));
    fitWeaveAxis();
    weaveRead?.done(plotted); weaveRead = null;
    $('weave').querySelectorAll('.vz-weave__name').forEach(el => { el.title = el.textContent; });
  }

  Light.add($('weave-card'));
  // 织锦先留图的位置，等哪些组由下面的状态行写。
  const weaveReading = { ghost: U.ghost.chart(), startedAt: null };
  let weaveRead = U.reading($('weave'), weaveReading);
  const weaveReady = () => activeGroups().every(g => g.key === 'long' || chartDone.has(g.group));
  const weaveEnd = document.createElement('p'); weaveEnd.className = 'computer-chart-end'; weaveEnd.hidden = true; $('weave').after(weaveEnd);
  const keepChartWords = html => html.replace(/<[^>]*>|上次传感器读回|上次实测|曲线|没存下来|连上后|补上/g,
    token => token.startsWith('<') ? token : `<span class="live-unit">${token}</span>`);
  function renderChartEnds() {
    for (const g of activeGroups()) {
      const state = chartStates.get(g.group), pack = shownChartGroups.get(g.group);
      const noPack = !pack?.series?.length || (savedChartsRead() || pack.state === 'computing') && !hasChartSamples(pack);
      const ended = noPack && (savedChartsRead() || ['gone', 'none'].includes(state?.phase) || pack?.state === 'unavailable' || !!pack && chartDone.has(g.group) && pack.state !== 'computing');
      const card = $('board').querySelector(`.grp[data-key="${CSS.escape(g.key)}"]`);
      if (!card) continue;
      const lines = (noPack || waitingGuard(g.key)) && new Map([...g.chips.flatMap(c => c.lines.map(l => [l.id, l.label])), ...g.figures.map(f => [f.line, f.label])]);
      const known = lines ? [...lines].flatMap(([id, label]) => {
        const r = snapshot(id, series(id));
        return r && (r.value != null || r.text) ? [`${U.fieldHtml(label, { name: '读数' })} ${U.fieldHtml(readingText(r), { name: label })}`] : [];
      }) : [];
      card.classList.toggle('has-no-charts', ended || !!known.length);
      const chapter = card.querySelector('.grp__chapter');
      let note = chapter.querySelector('.computer-chart-end');
      if (!note) { note = document.createElement('p'); note.className = 'computer-chart-end'; note.dataset.keep = ''; chapter.prepend(note); }
      const block = pack?.state ? pack : pack?.blocks?.[g.group];
      const failure = block?.state === 'unavailable' ? block.gap || block.reason || '' : '';
      const revoked = !offline() && publicationRevoked(state?.meta);
      const chartGap = failure === '没有记录' ? '曲线没有记录' : failure || pack?.gap || `${g.name}曲线${state?.readFailed ? '这次' : ''}没读到`;
      const status = offline() ? failure : revoked ? '' : ended ? unread(state, chartGap) : '';
      const reason = card.querySelector('.grp__line')?.textContent.includes(U.fieldText(status)) ? '' : status;
      if (revoked && groupHasReadings(g.key)) known.push(U.waitLine(U.againWord, '曲线', state.nextAt));
      note.hidden = !known.length && !reason;
      U.html(note, keepChartWords([...known, U.fieldHtml(reason, { name: g.name })].filter(Boolean).join('　')));
    }
  }
  const weaveMarks = data => {
    const start = Date.parse(data?.from) / 1000, end = Date.parse(data?.to) / 1000;
    return (computer?.stutters || []).map(s => ({ t: Date.parse(s.at) / 1000, text: stutterLabel(s.seconds) })).filter(m => m.t >= start && m.t <= end);
  };

  // ================= 页头：一句总的话、几组要留意、原因、重启会打断什么、设备 =================
  function headText(d) {
    const up = d.metrics?.find((m) => m.id === 'uptime');
    if (savedComputerAt && up?.value != null && typeof up.value !== 'object') {
      // 横幅写的是整份随站数据的时刻；开机时长自己的实测时刻跟它不在同一分钟时，写明这是几点读到的开机时长（M1538）
      const own = readingStamp(sampledAt(up)), whole = readingStamp(savedComputerAt);
      return `${own && own !== whole ? `开机时长 ${own} 读到` : `${own || whole} 记录`} · 当时已开机 ${Stat.text(up.value, up.unit, up)}`;
    }
    return up?.value && typeof up.value === 'object' ? up.value : up?.value != null ? `${Stat.text(up.value, up.unit, up)} · 连续开机${Stat.gap(up) ? ` · ${Stat.gap(up)}` : ''}` : tagText('cpu') || (offline() ? '电脑' : missing(up, 'value'));
  }
  // 首卡说明和窄窗的画上浮签只在词与词之间换行：词、时刻、数和单位各自连在一起，分隔点跟着前一个词、不落到行首（M1172、M1540）
  const heroSeg = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const heroKeep = /((?:\d{2}-\d{2}[ \u00a0])?\d{1,2}:\d{2}(?::\d{2})?|\d+(?:[.,]\d+)*\s?(?:[GMKT]?B(?:\/s)?|ms|[GM]?Hz|W|%|℃|小时|分钟|秒|天|个|项|组|次)(?![A-Za-z])|上次传感器读回|程序身份筛查|防护状态|防火墙|网络丢包|后台任务|客户端连接|哪几个|卡顿|确认|读到|接手|运行)/;
  const heroRun = (run, unit = 'live-unit') => {
    if (run.length <= 4 || !heroSeg) return `<span class="${unit}">${run}</span>`;
    const parts = [];
    for (const { segment } of heroSeg.segment(run)) {
      if (segment.length === 1 && parts.length && parts[parts.length - 1].length < 4) parts[parts.length - 1] += segment; else parts.push(segment);
    }
    return parts.map(part => part.length > 1 ? `<span class="${unit}">${part}</span>` : part).join('');
  };
  const heroWords = text => text.replace(/[\u3400-\u9fff]+/g, run => heroRun(run));
  // 小格标题仍由共用卡片生成；保留原文，只给窄窗留词间的折行位置。
  const chipParts = /([+＋]\s*(?:显卡|外设)|(?:共 )?\d+(?:\.\d+)?\s*[KMGT]?B\b|已用|容量|占用率|占用|剩余|最紧的盘|每秒|读写|次数|最高|温度|估算|功耗)/;
  const chipTitle = text => esc(text).replaceAll(' · ', '\u00a0· ').split(chipParts)
    .map((part, i) => i % 2 ? `<span class="computer-chip-term">${part}</span>`
      : part.replace(/[\u3400-\u9fff]+/g, run => heroRun(run, 'computer-chip-term'))).join('');
  // 线程数保留千分位。共用组件把它当普通文字，只补数和单位的标签。
  function formatChipValue(root) {
    const value = root?.querySelector('.vz-reading__value');
    if (value?.childNodes.length !== 1 || value.firstChild.nodeType !== Node.TEXT_NODE) return;
    const parts = /^(\d[\d,]*)\s+个$/.exec(value.textContent);
    if (parts) value.innerHTML = `<b>${parts[1]}</b><small>个</small>`;
  }
  const chipValueWatch = new MutationObserver(changes => {
    for (const root of new Set(changes.map(({ target }) => target.closest('.vz-chip-cell__v')))) formatChipValue(root);
  });
  let watchedChipValues = [];
  function formatComputerChips() {
    for (const label of boardHost.querySelectorAll('.vz-chip-cell:is([data-key="used"], [data-key="press"], [data-key="swap"], [data-key="vram"], [data-key="free"], [data-key="iops"], [data-key="watt"], [data-key="dtemp"]) .vz-chip-cell__k')) {
      if (!label.children.length) {
        const html = chipTitle(label.textContent);
        if (html !== label.innerHTML) label.innerHTML = html;
      }
    }
    const values = [...boardHost.querySelectorAll('.vz-chip-cell[data-key="threads"] .vz-chip-cell__v')];
    if (values.length !== watchedChipValues.length || values.some((root, i) => root !== watchedChipValues[i])) {
      chipValueWatch.disconnect();
      for (const root of values) chipValueWatch.observe(root, { childList: true, subtree: true });
      watchedChipValues = values;
    }
    for (const root of values) formatChipValue(root);
  }
  const keepHeroWords = html => html.replace(/<[^>]*>|[^<]+/g, token => token.startsWith('<') ? token
    : token.replaceAll(' · ', '\u00a0· ').replaceAll(' ›', '\u00a0›').split(heroKeep).map((part, i) => i % 2 ? `<span class="live-unit">${part}</span>` : heroWords(part)).join(''));
  // 原来的写法：只把时刻和几个词连在一起。宽窗的画上浮签和串流说明照用，样子不变；窄窗的浮签才按词分（M1540）
  const keepWideWords = html => html.replace(/<[^>]*>|(?:\d{2}-\d{2}[ \u00a0])?\d{1,2}:\d{2}(?::\d{2})?|上次传感器读回|程序身份筛查|防护状态|防火墙|网络丢包|后台任务|客户端连接|卡顿|确认|读到|接手|运行/g,
    token => token.startsWith('<') ? token : `<span class="live-unit">${token}</span>`);
  // 程序身份筛查（SCREENING1204，本人 12-04 18:41 选 A「只核像冒充的」）：读字段只在这一处，和安全页 screeningOf 同一个定义。
  // 新回包给 security_screening（programs、strong、at、q、last_review），只有 strong > 0 才在 attention_summary.review 里；
  // 旧回包没有它时，从 review 里那一项取数，strong 不大于 0 的是普通线索，不进“需核实”。
  function screeningOf(d, g) {
    const all = g?.review || [], isScreening = x => /impersonation/.test(x?.key || '');
    const row = all.find(isScreening), s = d?.security_screening && typeof d.security_screening === 'object' ? d.security_screening : null;
    const src = s || row;
    if (!src) return { info: null, review: all, row: null };
    const strong = Number.isInteger(src.strong) ? src.strong : null, flagged = s ? !!row : strong > 0;
    return { info: { programs: Number.isInteger(src.programs) ? src.programs : null, strong, at: src.at },
      review: flagged ? all : all.filter(x => !isScreening(x)), row: flagged ? row : null };
  }
  function previousMcp(x) {
    if (x.id !== 'secondary-mcp' || !['online', 'offline'].includes(x.state)) return '';
    if (!savedComputerAt && !stale(x) && !expired(x, computerVisitorAt ?? window.Live.clock?.())) return '';
    return `上次${x.state === 'offline' ? '不通' : x.authenticated_at ? '通' : '入口通'}，现在未确认`;
  }
  // 分组可能已经过期，却没被列入“本次读取失败”。各自按本版生成时刻和有效期核对。
  function readingGaps(d, unread, names) {
    const missing = Array.isArray(d?.missing_readings) ? d.missing_readings : [];
    const gaps = new Set([...unread, ...missing].map(g => sp(U.fieldText(names[g?.key] ?? g?.name ?? g)).trim()).filter(Boolean));
    const block = d?.blocks?.stutters, row = judge('stutter');
    const health = Array.isArray(d?.health_gaps) ? d.health_gaps : null;
    const stoppedAt = block && 'recorded_at' in block ? block.recorded_at : row?.recorded_at ?? unread.find(g => g.key === 'stutter')?.recorded_at;
    if (d && !offline()) {
      const lost = x => x && (stale(x) || expired(x, computerVisitorAt) || x.read_error || x.refresh_error || x.gray_reason ||
        ['gray', 'off'].includes(x.level) || ['unavailable', 'warming'].includes(x.state) ||
        ['unknown', 'unavailable', 'partial', 'stale', 'warming'].includes(x.lamp_q ?? x.q));
      for (const key of Object.keys(names)) if (lost(judge(key))) gaps.add(names[key]);
      for (const [key, id] of Object.entries(LIGHT_READINGS)) {
        const m = metric(id);
        if (lost(m) || (m && m.value == null)) gaps.add(names[key]);
      }
      // 总览的更新时刻不代表最后一笔合格帧。电脑没有在用时，采集端会明确说明。
      const quiet = (row?.lamp_q ?? block?.lamp_q) === 'ok' && /电脑没有在用/.test(block?.reason || row?.reason);
      const oldFrame = !health && (block && 'recorded_at' in block && !stoppedAt ||
        expired({ at: stoppedAt, stale_after: block?.stale_after ?? row?.stale_after }, computerVisitorAt));
      if (lost(block) || (!quiet && (d.stutters == null || oldFrame))) gaps.add(names.stutter);
    }
    return { givenMissing: [...gaps], stoppedAt, healthGap: health?.join('、') };
  }
  function renderCount(c) {
    const extra = ['yellow', 'red'].includes(computer?.stability?.level) ? [{ key: 'stability', name: '台式机稳定性', level: computer.stability.level, reason: computer.stability.text }] : [];
    const remote = (computer?.remote || []).filter(x => x.state === 'offline' || ['yellow', 'red', 'blue'].includes(x.level)).map(x => {
      const previous = previousMcp(x);
      return { ...x, key: 'remote-' + x.id, level: previous ? 'gray' : x.level, reason: previous || x.why || x.text || '连不上' };
    });
    const update = updateWarning(), warnings = [...c.warn.filter(g => g.key !== 'accounts'), ...extra, ...(update ? [update] : []), ...remote];
    const names = { cpu: 'CPU 温度', stutter: '卡顿', disk: '磁盘余量', network: '网络丢包',
      protection: '防护状态', 'audits.impersonation': '程序身份筛查' };
    const groupLevels = computer?.attention_count_basis?.group_levels, keys = Object.keys(groupLevels || names);
    const groups = { confirmed: [], review: [], unread: [] };
    if (computer?.attention_summary) Object.assign(groups, computer.attention_summary);
    else for (const key of keys) {
      const known = judge(key), level = groupLevels?.[key] || known?.level;
      const bucket = ['gray', 'off'].includes(level) ? 'unread' : ['red', 'yellow', 'blue'].includes(level) ? key === 'audits.impersonation' ? 'review' : 'confirmed' : '';
      if (bucket) groups[bucket].push({ ...known, key, level, name: names[key] || known?.name || key });
    }
    const screen = screeningOf(computer, groups);
    groups.review = screen.review;
    const when = t => stampAt(t);
    const at = g => when(g.at);
    const who = g => U.issueHandling(g.handling, g.text).html;
    const label = g => U.fieldHtml(g.name, { name: '检测分组' });
    // 异常原因和跟进留在分组里，首行只报组名和读数时刻（M1771）。
    const said = g => {
      const name = U.fieldText(g.name).trim(), detail = g.key === 'protection' ? judge(g.key) : null;
      const related = ['red', 'yellow', 'blue'].includes(detail?.level) ? [detail.reason, detail.why] : [];
      const why = [g.reason, g.why, ...related].find(value => {
        const text = U.fieldText(value).trim();
        return text && text !== name;
      });
      return why == null ? '' : U.fieldHtml(why, { name: '异常说明' });
    };
    const confirmedGroups = groups.confirmed.map(g => g.key === 'network' ? networkLoss(g) : g);
    const confirmedByKey = new Map(confirmedGroups.map(g => [g.key, g]));
    const protectionHref = esc(route('/live/security/') + '#grp-protection');
    const confirmed = confirmedGroups.map(g => {
      const name = label(g), stamp = at(g);
      const heading = g.key === 'protection'
        ? `<a id="attention-protection" href="${protectionHref}">${U.withChevron(name)}</a>` : name;
      return heading + (stamp ? `<wbr><span class="computer-attention-at">（${esc(stamp)} 读到）</span>` : '');
    });
    const { givenMissing, stoppedAt, healthGap } = readingGaps(computer, groups.unread, names);
    const stutterMissing = givenMissing.includes(names.stutter), stamp = when(iso(stoppedAt));
    const stutterGap = healthGap ?? (stutterMissing ? (stamp ? `卡顿读数停在 ${stamp}` : '这次没读到卡顿记录') + '，暂无最新依据' : '');
    const frameScope = /前台帧|卡顿采样/.test(stutterGap) && '卡顿次数只统计有前台帧的时段';
    const earlier = frameScope ? [frameScope] : [], unresolved = [];
    const unread = g => {
      if (g.key === 'stutter' || readingRecovered(g.key, g)) return [];
      unresolved.push(g.name);
      const m = LIGHT_READINGS[g.key] && metric(LIGHT_READINGS[g.key]);
      const archive = offline() && (m?.archive_status ?? g.archive_status), failed = m?.read_error || m?.refresh_error;
      const stamp = archive ? archive.at : m?.last_success_at ?? m?.sampled_at ?? m?.source_at ?? (failed && !stale(m) ? null : m ? m.at : g.at);
      if (!offline() && LIGHT_READINGS[g.key]) {
        if (Number.isFinite(m?.value) && (failed || stale(m)) && when(stamp)) earlier.push(label(g) + (failed ? '这次没读到，' : '') + '上次实测 ' + esc(when(stamp)));
        else if (m?.value == null && [m?.why, m?.reason, g.why, g.reason].includes('没有记录')) earlier.push(label(g) + '没有记录');
        else return [{ name: label(g), stamp: m?.last_success_at ?? (Number.isFinite(m?.value) ? stamp : null) }];
        return [];
      }
      return [{ name: label(g), stamp }];
    };
    const review = groups.review.map(g => {
      const href = route('/live/security/') + '#grp-impersonation';
      // 程序身份筛查只有疑似冒充系统文件才进这里（SCREENING1204 选 A）：写有几个、AI 只读核对、真有问题才告诉本人，和安全页页顶同一套说法。
      const screening = /impersonation/.test(g.key || ''), info = screening ? screen.info : null;
      const fields = (screening ? [info.strong > 0 && `疑似冒充系统文件 ${info.strong} 个`,
        `AI 只读看文件、签名和安装来历，真有问题才告诉${U.you(netViewer)}`,
        info.programs != null && `从 ${info.programs} 个没签名或路径不常见的程序里挑出来的`, when(info.at) && `${when(info.at)} 读到`]
        : [Number.isInteger(g.programs) && `${g.programs} 个程序名`, at(g) && `${at(g)} 读到`]).filter(Boolean).map(esc);
      const next = when(g.ai_next_at), state = g.handling?.state;
      const words = screening && { none: '等 AI 接手', queued: next ? `排着，${next} 接` : '排着等 AI 接', fixing: 'AI 在核' }[state];
      const handling = words ? U.issueHandling(g.handling, words).html : who(g);
      if (handling) fields.push(handling);
      return `<a${screening ? ' id="attention-impersonation"' : ''} href="${esc(href)}">${label(g)}${screening ? ' · ' + U.withChevron('看是哪几个') : ''}</a>${fields.length ? `（${fields.join('；')}）` : ''}`;
    });
    // 有健康摘要时按整段采样窗口判断，只有旧包才用最后一帧的时刻。
    const lacking = givenMissing.flatMap(name => {
      const key = Object.keys(names).find(key => names[key] === name);
      const row = groups.unread.find(x => sp(U.fieldText(x.name)).trim() === name)
        || computer?.groups?.find(g => (g.key ?? g.id) === key);
      return unread({ ...row, key: row?.key ?? key, name });
    });
    const latest = lacking.reduce((last, { stamp }) => Date.parse(stamp) > (last ? Date.parse(last) : -Infinity) ? stamp : last, null);
    const missingNames = lacking.slice(0, 3).map(({ name }) => name).join('、');
    const missingCount = lacking.length > 3 ? `等 ${lacking.length} 项` : '';
    const known = computer?.attention_count != null || computer?.attention_groups != null || computer?.attention_summary || givenMissing.length > 0;
    const missing = lacking.length && `${missingNames}${missingCount}这次没读到${latest ? `（最后一次读到在 ${esc(when(latest))}）` : ''}`;
    const basisGap = stutterGap || (unresolved.length ? unresolved.slice(0, 3).join('、') + '暂无最新依据' : '');
    if (computer) window.showRestart(part('restart'), route, offline() || !!savedComputerAt, netViewer, computer.interrupt, basisGap);
    else { window.showRestart.clear(true); U.html(part('restart'), ''); part('restart').hidden = true; }
    const lines = !confirmed.length && basisGap
      ? [esc(stutterGap), missing, ...earlier, !warnings.length && !review.length && givenMissing.length < keys.length && '已读到的项目里，暂未发现异常']
      : [`<b>已确认异常 ${confirmed.length} 组</b>${confirmed.length ? '：' + confirmed.join('；') : ''}`, esc(stutterGap), ...earlier, missing];
    if (review.length) lines.push(`<b>需核实 ${review.length} 组</b> · ${review.join('、')}`);
    part('count').hidden = !known;
    U.html(part('count'), known ? lines.filter(Boolean).map(line => `<span style="flex-basis:100%">${keepHeroWords(line)}</span>`).join('') : '');
    const sections = [...warnings, ...confirmedGroups.filter(g => !warnings.some(w => w.key === g.key))];
    part('warns').hidden = !sections.length;
    U.html(part('warns'), sections.map(g => {
      if (g === update) return `<li><a href="${protectionHref}" style="white-space:nowrap">系统更新已装好，重启电脑后生效 ›</a></li>`;
      const issue = confirmedByKey.get(g.key), handling = issue && U.issueHandling(issue.handling, issue.text);
      const followup = handling && handling.html.replace(handling.lamp, '');
      const target = g.key === 'protection' ? `href="${protectionHref}"` : `href="#grp-${esc(g.key)}" data-goto="${esc(g.key)}"`;
      const reason = g.reason ? U.fieldHtml(g.reason, { name: '原因' }) : issue ? said(issue) : '';
      return `<li><a ${target}>${U.status(g, { small: true }).lamp}<b>${U.fieldHtml(g.name, { name: '要留意的事', place: 'label' })}</b></a> <span>${issue || keys.includes(g.key) ? '' : '另列 · '}${typeof g.name === 'object' ? U.fieldHtml(g.name, { name: '要留意的事' }) + ' ' : ''}${reason}</span>${followup ? `<span class="computer-attention-followup">${followup}</span>` : ''}</li>`;
    }).join(''));
    if (litHero) Light.lightUp([part('warns')]);
  }
  hero.addEventListener('click', (e) => {
    const a = e.target.closest('[data-goto]');
    if (!a) return;
    e.preventDefault();
    const remote = a.dataset.goto.startsWith('remote-');
    const card = remote ? part('devs').querySelector(`[data-remote="${CSS.escape(a.dataset.goto.slice(7))}"]`) : a.dataset.goto === 'stability' ? stabilityBoard.cards()[0] : $('board').querySelector(`.grp[data-key="${CSS.escape(a.dataset.goto)}"]`);
    if (!card) return;
    if (!remote) (a.dataset.goto === 'stability' ? stabilityBoard : board).open(a.dataset.goto, true);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // 画上的读数标签：[组, 部件那一点 x%, y%, 标签 x%, y%]；换画要重新标点
  const TAGS = [
    { key: 'cpu', pt: [57.5, 38], at: [47.5, 22] },
    { key: 'gpu', pt: [54, 56], at: [44.5, 66] },
    { key: 'memory', pt: [65.5, 33], at: [72, 13] },
    { key: 'disk', pt: [68.2, 54], at: [86, 55] },
    { key: 'power', pt: [59, 74], at: [50, 85] },
    { key: 'network', pt: [76.5, 43], at: [89, 32] },
  ];
  function tagText(key, captions) {
    const disk = metric('disk-free');
    const fields = { cpu: [['cpu', 'CPU'], ['cpu-temp', '温度']], gpu: [['gpu', '显卡'], ['gpu-temp', '温度']], memory: [[pressureLine(), '内存占用']],
      disk: [['disk-free', disk?.note ? `${sp(disk.note)}剩余` : '最紧的盘剩余']], power: [['power-total', seriesName(series('power-total'), '整机功率')]],
      network: [networkTag()] };
    if (key === 'disk' && disk?.note && typeof disk.note === 'object') return disk.note;
    const reads = fields[key].map(([id, label]) => [label, reading(id)]);
    const marked = reads.find(([, r]) => r.text && typeof r.text === 'object');
    if (marked) return marked[1].text;
    const short = r => r.text ?? Stat.text(r.value, r.unit);
    const remember = (name, r) => captions?.push([name, [readingCaption(r), !r.at && '没记下时刻'].filter(Boolean).join(' ')]);
    const used = key === 'memory' && reading('memory-capacity');
    if (typeof used?.text === 'object') return used.text;
    if (used?.value != null) {
      remember(key, used);
      return `内存 ${used.text ?? Chart.value(used.value, used.unit)}${Number.isFinite(metric('memory-total')?.value) ? ' / ' + capacity('memory-total') : ''}`;
    }
    const values = reads.filter(([, r]) => r.value != null);
    const text = values.map(([label, r], i) => {
      remember(label === '温度' ? key + '-temp' : key, r);
      return i && label === '温度' ? short(r) : `${U.fieldText(label)} ${short(r)}`;
    }).join(' · ');
    if (text && key === 'disk' && disk?.days_to_full != null && snapshot('disk-free', null)?.value != null) return [text, fullText(disk.days_to_full), fullBasis(disk)].filter(Boolean).join(' · ');
    return text;
  }

  function networkTag() {
    return ['yellow', 'red'].includes(judge('network')?.level) && reading('net-loss').value != null
      ? ['net-loss', '丢包'] : ['download', '下载'];
  }
  function renderTags() {
    const narrow = matchMedia('(max-width: 1100px)').matches;
    const frame = hero.querySelector('.mach').getBoundingClientRect(), scale = Math.max(frame.width / 2000, frame.height / 667);
    const point = ([x, y]) => [(x / 100 * 2000 * scale - (2000 * scale - frame.width) / 2) / frame.width * 100, (y / 100 * 667 * scale - (667 * scale - frame.height) / 2) / frame.height * 100];
    const NAME = { cpu: 'CPU', gpu: '显卡', memory: '内存', disk: '磁盘', power: '整机', network: '网络', 'cpu-temp': 'CPU 温度', 'gpu-temp': '显卡温度' };
    const captions = [];
    const pendingTags = activeGroups().filter(g => ['memory', 'network'].includes(g.key) && !chartDone.has(g.group)).map(g => g.key);
    U.html(part('lines'), TAGS.map((t) => { const pt = point(t.pt), at = point(t.at); return `<line x1="${pt[0]}" y1="${pt[1]}" x2="${Math.min(94, Math.max(12, at[0]))}" y2="${at[1]}"/>`; }).join(''), false);
    U.html(part('tags'), TAGS.map((t) => {
      const pt = point(t.pt), at = point(t.at);
      const text = tagText(t.key, captions), reading = metric(({ cpu: 'cpu', gpu: 'gpu', memory: 'memory', disk: 'disk-free', power: 'power-total', network: 'net-down' })[t.key]);
      const go = t.key === 'gpu' ? 'cpu' : t.key;
      const gap = offline() ? '' : pendingTags.includes(t.key) ? U.waitWord : U.collectionText();
      const pending = !text && U.isWait(gap);
      const empty = gap ? NAME[t.key] + ' ' + gap : '';
      const body = pending ? U.waitCell(gap, NAME[t.key], true) : U.fieldHtml(text || empty, { name: NAME[t.key] }), marker = body.includes('live-mark');
      return `<i class="mach__pt" style="left:${pt[0]}%;top:${pt[1]}%"></i><${marker ? 'span' : 'a'} class="mach__tag${text ? '' : ' is-none'}"${offline() && !text ? ' hidden' : ''}${marker ? '' : ` href="#grp-${go}" data-goto="${go}"`} style="left:${Math.min(94, Math.max(12, at[0]))}%;top:${at[1]}%">${U.status(reading, { small: true }).lamp}${(narrow ? keepHeroWords : keepWideWords)(body)}</${marker ? 'span' : 'a'}>`;
    }).join(''));
    const groups = Map.groupBy(captions, ([, caption]) => caption);
    const captionLine = part('tag-readings');
    captionLine.hidden = !captions.length;
    U.html(captionLine, keepHeroWords([...groups].map(([caption, reads]) => {
      const keys = reads.map(([key]) => key);
      const labels = keys.filter(key => !key.endsWith('-temp') || !keys.includes(key.slice(0, -5))).map(key => NAME[key]);
      return esc(`${groups.size === 1 ? '图中读数' : labels.join('、')}：${caption}`);
    }).join('；')));
    // 窄窗把长浮签折在插画里。宽窗沿用浮签的单行排版和原来的避让边界。
    const body = hero.querySelector('.card__body');
    const left = narrow ? frame.left + 12 : body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight) + 16;
    const right = (narrow ? frame.right : hero.querySelector('.card__glass').getBoundingClientRect().right) - 12;
    const tags = [...part('tags').querySelectorAll('.mach__tag:not([hidden])')];
    const rects = tags.map(tag => tag.getBoundingClientRect());
    tags.forEach((tag, i) => {
      const r = rects[i];
      const shift = narrow ? Math.max(left - r.left, Math.min(0, right - r.right)) : Math.max(0, Math.min(left - r.left, right - r.right));
      if (r.width && shift) tag.style.left = `calc(${tag.style.left} + ${shift.toFixed(1)}px)`;
    });
  }

  const PC = { main: 'main', secondary: 'sub', secondary_laptop: 'sub' };   // 连接电脑页上的哪一台
  const DEV_NAME = { main: '台式机', secondary: '笔记本', secondary_laptop: '笔记本', phone: '手机' };
  const DEV_STATE = { online: '在线', offline: '连不上' };
  const hardwarePane = $('desktop-config');
  const hardwareToggle = () => hero.querySelector('[data-desktop-config-toggle]');
  hero.addEventListener('click', (event) => {
    const button = event.target.closest('[data-desktop-config-toggle], [data-desktop-config-close]');
    if (!button) return;
    const toggle = hardwareToggle();
    const open = hardwarePane.hidden;
    const set = () => {
      hardwarePane.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    if (open) set(); else U.anchorFold(button, set, hardwareToggle, hero);
    const target = open ? $('desktop-config-title') : toggle;
    target.focus({ preventScroll: true });
    if (open) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function hardwareDetails(rows, title) {
    const group = (key, name, items = rows.filter(row => row.group === key)) =>
      `<section class="desktop-config__group"><h3>${name}</h3><dl>${items.map(row =>
        `<div><dt>${esc(row.label)}</dt><dd>${U.fieldHtml(row.spec, { name: row.label })}</dd></div>`).join('')}</dl></section>`;
    const screens = rows.filter(row => row.group === 'screens');
    const cooler = rows.find(row => row.screen);
    if (cooler) screens.splice(1, 0, { label: '水冷屏', spec: cooler.screen });
    return `<div class="desktop-config__head"><h2 id="desktop-config-title" tabindex="-1">${title}</h2>
      <button class="desktop-config__action" type="button" data-desktop-config-close>收起 <span aria-hidden="true">‹</span></button></div>
      <div class="desktop-config__columns"><div>${group('host', '主机')}${group('storage', '硬盘')}</div>
      <div>${group('screens', '屏幕', screens)}${group('former', '以前的主屏')}${hardwareSpecHtml()}</div></div>`;
  }

  let homeDevices = null, devicesWatch = null, streamProject = null, streamWatch = null, streamAudience = null;
  let moonlightLanded = false;
  function watchStream(d) {
    const native = d?.remote?.find(x => x.connection_type === 'moonlight')?.streaming;
    const need = native && !params.has('fixture') &&
      (!native.started_at || ![native.capture?.width, native.capture?.height, native.capture?.hz].every(Number.isFinite));
    if (need && streamWatch && streamAudience === netViewer) return;
    streamWatch?.stop(); streamWatch = null; streamProject = null; streamAudience = netViewer;
    if (!need) return;
    const viewer = netViewer;
    streamWatch = window.Live.watch('projects/sunshine-remote-streaming', null, {
      data(project, meta) {
        if (netViewer !== viewer) return;
        streamProject = meta.viewer?.kind === viewer ? project : null;
        renderDevices(computer || {});
      },
      link(state) {
        if (netViewer === viewer && streamProject && state.data == null && ['none', 'gone'].includes(state.phase)) {
          streamProject = null;
          renderDevices(computer || {});
        }
      },
    });
  }
  function renderDevices(d) {
    const visitorAt = d.devices?.length ? computerVisitorAt : homeDevicesAt;
    const refNow = U.laptopClock(visitorAt);
    const list = (d.devices?.length ? d.devices : homeDevices || []).map(x => U.laptopConnection(x, refNow));
    const hasHardware = x => x.configuration?.length || [].concat(x.hw || []).some(Boolean);
    let hardware = '';
    part('devs').classList.toggle('has-hardware', list.some(hasHardware));
    U.html(part('devs'), list.filter(x => !offline() || ['online', 'offline'].includes(x.state) || hasHardware(x) || laptopUnavailable(x)).map((x) => {
      // 页面连不上时台式机不写“在线”（那是断开前的旧状态，和顶上“连不上电脑”打架），用现成的“连不上”（M741）。
      const isLaptop = x.id === 'secondary_laptop';
      const reported = (isLaptop ? DEV_STATE[x.state] : x.text || DEV_STATE[x.state]) || (x.state === 'unknown' ? missing(x, 'state') : '');
      const disconnected = !isLaptop && offline() && (/^(电脑不在线|不在线)$/.test(x.text || '') || x.id === 'main' && !x.text && x.state === 'online');
      const unavailable = laptopUnavailable(x, refNow);
      const state = unavailable || offSinceText(x, refNow) || (disconnected ? '连不上' : reported);
      const lampRow = x.id === 'phone'
        ? { ...x, level: U.phoneLampLevel(x, offline()) }
        : disconnected || (isLaptop && (unavailable || x.state !== 'online') && x.level === 'green')
          ? { ...x, level: 'gray' } : x;
      const badge = `${U.status(lampRow, { small: true }).lamp}<b>${U.fieldHtml(DEV_NAME[x.id] || x.label || x.name || x.title || x.text || x.id, { name: DEV_NAME[x.id] || '设备', place: 'label' })}</b>`;
      const reading = U.fieldHtml(state, { name: '设备状态', place: 'label' });
      const inner = badge + reading;
      const pc = x.pc || PC[x.id];
      const detail = { phone: '/live/phone/', secondary_laptop: '/live/laptop/' }[x.id];
      const connect = pc ? `<a class="dev-pill" href="/mcp/?pc=${esc(pc)}" data-needs-pc>${detail ? '远程连接 ›' : inner}</a>` : '';
      // 窄于 1440 时状态按词连着折（“读不到”不拆开），› 不单独落到行首；整句包成一段，免得每个词在弹性布局里各占一格。宽窗照旧（M1172 同一病根）
      const readingLink = !unavailable && matchMedia('(max-width: 1439px)').matches ? `<span>${devWords(reading)}\u00a0›</span>` : `${reading} ›`;
      const detailReading = unavailable ? `<span class="dev-laptop-unavailable">${readingLink.replace(/\d\d-\d\d \d\d:\d\d 起 ›/g, '<span>$&</span>')}</span>` : readingLink;
      const pill = detail ? `<a class="dev-pill" href="${esc(route(detail))}">${badge}${detailReading}</a>${connect}` : connect || `<span class="dev-pill">${inner}</span>`;
      const notes = [x.name, x.text].map(value => U.fieldHtml(value, { name: '设备信息' })).filter(html => html.includes('live-mark')).join(' ');
      if (x.id === 'main' && x.configuration?.length) {
        const rows = x.configuration;
        hardware = hardwareDetails(rows, inner);
        // 标题数和展开里列出的对上：主机、硬盘、屏幕（含水冷屏）算项数，以前的主屏另写（M264）。
        const shown = rows.filter(row => ['host', 'storage', 'screens'].includes(row.group)).length + (rows.some(row => row.screen) ? 1 : 0);
        const former = rows.filter(row => row.group === 'former').length;
        // 数和单位不拆行（“32 GB”不折成“32 / GB”）。
        const narrowSpec = matchMedia('(max-width: 1439px)').matches;
        const summary = rows.filter(row => row.brief).map(row => `<div><dt>${esc(row.label)}</dt><dd>${tieDots(unitHtml(row.brief === true ? row.spec : row.brief, row.label), narrowSpec)}</dd></div>`).join('');
        return `<div class="dev-spec">${pill}${notes ? `<p class="row__sub">${notes}</p>` : ''}
          <dl class="desktop-config__summary">${summary}</dl>
          <button class="desktop-config__action" type="button" aria-controls="desktop-config" aria-expanded="${!hardwarePane.hidden}" data-desktop-config-toggle>
            <span>全部配置（${shown}\u00a0项${former ? `，另有以前的主屏 ${former}\u00a0台` : ''}）</span><span>收起</span><span aria-hidden="true">›</span></button></div>`;
      }
      let hw = [].concat(x.hw || []).filter(Boolean).flatMap(s => typeof s === 'object' ? [s] : sp(s).split(' · '));
      if (x.id === 'main') for (const [id, label] of [['gpu-model', '显卡'], ['cpu-model', 'CPU']]) { const m = metric(id); if (m?.value && !hw.some(s => typeof s === 'object' && s.hidden_what && s.hidden_what === m.value.hidden_what || typeof s === 'string' && (s.startsWith(label + '：') || s.startsWith(label + ':') || sp(m.value).startsWith(s) || s.includes(sp(m.value))))) hw.unshift(typeof m.value === 'object' ? m.value : `${label}：${sp(m.value)}`); }
      // 笔记本这会儿读不到时，下面的电量是上次读到的，写明，不跟“读不到”打架。
      const battery = x.id === 'secondary_laptop' && (!offline() || x.battery?.percent != null) ? `<p class="row__sub">${U.fieldHtml(x.battery?.percent && typeof x.battery.percent === 'object' ? x.battery.percent : laptopBattery(x, refNow, visitorAt), { name: '电量' })}</p>` : '';
      // 笔记本的系统写在笔记本格里（原来夹在“机器自己”卡里）。
      const os = x.id === 'secondary_laptop' && x.os != null ? `<p class="row__sub">${U.fieldHtml(typeof x.os === 'object' ? x.os : `系统 ${sp(x.os)}`, { name: '笔记本系统' })}</p>` : '';
      hw = U.mergePrivateRows(hw, { kind: netViewer });
      // 后台给了 presence、两条路的证据都不够（unknown），调试连接也不是确实断了：格里大字照旧，这句放进小字（主持 11-26 01:56 定）
      const linkNote = x.id === 'phone' && x.presence?.state === 'unknown' && x.state !== 'offline' ? '<p class="row__sub">手机连接正在核对</p>' : '';
      return `<div class="dev-spec">${pill}${notes ? `<p class="row__sub">${notes}</p>` : ''}${linkNote}${hw.length ? `<p class="row__sub row__hw"${x.hw_at ? ` title="${esc(`${dateTimeAt(x.hw_at)} 的硬件信息`)}"` : ''}>${hw.map(s => s.private_count ? `<span class="computer-hw-item">${U.privateSummary(s.private_count, { unit: '项' })}</span>` : `<span class="computer-hw-item" title="${U.fieldHtml(s, { name: '硬件信息', place: 'label' })}">${unitHtml(s)}</span>`).join('')}</p>` : ''}${os}${battery}</div>`;
    }).join('') + remoteEntries(d.remote, d.automatic_results));
    U.html(hardwarePane, hardware, false);
    if (!moonlightLanded && location.hash === '#moonlight-stream' && $('moonlight-stream')) showAnchor();
    if (!hardware) hardwarePane.hidden = true;
  }
  const readingStamp = at => dateTimeAt(at);
  function laptopUnavailable(x, refNow) {
    return x.id === 'secondary_laptop' && x.availability === 'unavailable' ? U.laptopUnavailableText(x, refNow) : '';
  }
  // 几点起离线（本人 11-25 23:19 选 A：台式机、笔记本那一行写“HH:MM 起离线”）：
  // 台式机看页面确认离线时边缘给的关机时刻（X-Live-Offline-Since）；笔记本看后台 offline_since（这次持续离线的第一次观察，M918）
  // 手机那一行和实况首页、手机页同一套（主持 11-26 定）：调试连接和 Tailscale 都找不到才叫离线（presence 同级的 offline_since），
  // 只有电脑到手机的调试连接断写“电脑连不上 · HH:MM 起”（offline.since），手机这时可能还在线
  function offSinceText(x, refNow) {
    const link = lastState?.link;
    const stamp = since => U.laptopOfflineSince(since, refNow);
    // 只断调试连接：这格已印着“手机”，写“电脑连不上”，看得出是电脑这头连不上它、手机可能还在线（主持 11-26 定）；
    // 没有起点、后台也没给别的说法时同样写“电脑连不上”，不写成像手机自己毛病的“连不上”
    if (x.id === 'phone' && x.presence?.state !== 'offline' && x.state === 'offline') {
      const since = stamp(x.offline?.since) ? ` · ${stamp(x.offline.since)} 起` : '';
      if (since || !x.text) return `电脑连不上${since}`;
    }
    const since = x.id === 'main' && offline() && link?.reason === 'host-off' ? link.offSince
      : x.id === 'secondary_laptop' && x.state === 'offline' ? x.offline_since
      : x.id === 'phone' && x.presence?.state === 'offline' ? x.offline_since : null;
    const formatted = stamp(since);
    return formatted ? `${formatted} 起离线` : '';
  }
  // 分隔点跟着前一个词、不落到行首：只把文字里“ · ”前面的空格换成不折行的空格，标签不动，宽窗样子不变（首卡设备规格）。
  // 窄于 1440 时另外：带连字符的型号（DDR5-6400、SFX-L）连成一个，不从连字符处折；数和后面的汉字单位（16 核、32 线程）连着。宽窗不做，包了字的像素会变
  // 设备格里的状态按词分开连着：单字跟后面以“不”开头的词连成一个（读不到、连不上），别的单字跟前一个词；私事标记过的原样
  function devWords(html) {
    if (!heroSeg || html.includes('live-mark')) return html;
    return html.replace(/<[^>]*>|[^<]+/g, token => token.startsWith('<') ? token : token.replace(/[\u3400-\u9fff]+/g, run => {
      const words = [...heroSeg.segment(run)].map(x => x.segment), parts = [];
      for (let i = 0; i < words.length; i++) {
        if (words[i].length === 1 && words[i + 1]?.startsWith('不')) words[i + 1] = words[i] + words[i + 1];
        else if (words[i].length === 1 && parts.length) parts[parts.length - 1] += words[i];
        else parts.push(words[i]);
      }
      return parts.map(part => `<span class="live-unit">${part}</span>`).join('');
    }));
  }
  function tieDots(html, narrow = false) {
    return html.replace(/<[^>]*>|[^<]+/g, token => token.startsWith('<') ? token
      : (narrow ? token.replace(/(\d) (?=[\u3400-\u9fff])/g, '$1\u00a0').replace(/[0-9A-Za-z]+(?:-[0-9A-Za-z]+)+/g, '<span class="computer-unit">$&</span>') : token).replaceAll(' · ', '\u00a0· '));
  }
  function unitHtml(text, name = '硬件信息') { if (U.isWait(text)) return U.waitCell(text, name); const body = U.fieldHtml(text, { name }); return body.includes('live-mark') ? body : body.replace(/踏雪|\d+(?:[.,]\d+)*\s*(?:[GMKT]B|ms|GHz|MHz|Hz|℃|次|个|%)/g, '<span class="computer-unit">$&</span>'); }
  function mainMcpResults(results) {
    const group = (title, entries) => {
      const groups = new Map();
      for (const [id, name] of entries) {
        const result = results?.[id];
        const reading = window.Live.automaticResult?.(result);
        const sshWithoutProbe = id === '37' && reading?.state === 'missing' && reading.detail === '服务在跑，能不能连上没有记录';
        const text = sshWithoutProbe ? '服务在跑 · 能不能连上还没测到'
          : reading?.detail === '电脑还没登录' ? '等登录 · 电脑登录后才开始跑' : reading?.inline;
        if (!text) continue;
        const key = reading.state === 'recovered' ? JSON.stringify([result.at, result.recovered_at, text]) : id;
        // 项名只在括号前折（“本机取数程序 / （登录后才跑）”），不从词中间断
        const label = name.split(/(?=（)/).map(part => `<span>${part}</span>`).join('');
        if (!groups.has(key)) groups.set(key, { labels: [], text });
        groups.get(key).labels.push(label);
      }
      const rows = [...groups.values()].map(({ labels, text }) =>
        `<div><b>${labels.join('、<wbr>')}</b><span>${esc(text)}</span></div>`).join('');
      return rows ? `<section class="computer-mcp-results" data-group="${title}"><b>${title}</b><div>${rows}</div></section>` : '';
    };
    // 实况服务三项和备用入口在主机 MCP 下面并排占一整行，免得撑高“手机 | 主机 MCP”那一行（COMPPHONE1204 选 B）
    const row = group('实况服务', [['01', '实况服务自检（每 10 秒）'], ['02', '实况网页前台'], ['03', '本机取数程序（登录后才跑）']])
      + group('备用入口', [['37', '台式机 SSH']]);
    return row ? `<div class="dev-spec computer-mcp-row">${row}</div>` : '';
  }
  function remoteEntries(items, results) {
    if (!items?.length) return U.offline?.() ? '' : `<span class="dev-spec row__sub">远程入口 · ${esc(missing(computer, 'remote'))}</span>`;
    return items.filter(x => !U.offline?.() || x.state !== 'unknown').map(x => {
      const isMcp = x.id === 'main-mcp' || x.id === 'secondary-mcp';
      // 探过但没探出结果（超时、网络错）时 at 是那次探测的时间：写“这次没探出通不通”，时间写“探测”，不写“没有记录”配“实测”。
      const probed = x.state === 'unknown' && !!readingStamp(x.at);
      const state = x.state && typeof x.state === 'object' ? x.state : probed ? '这次没探出通不通' : ({ online: isMcp && !x.authenticated_at ? '入口通' : '通', offline: '不通' })[x.state] || missing(x, 'state');
      const previous = previousMcp(x);
      const reading = previous || (savedComputerAt && x.state === 'online' ? `上次${state}` : state);
      // 还在等连接状态时，入口名后面只放一条细条，下面不再另写一遍（QA 2026-12-05）。
      const waiting = U.isWait(reading);
      const inner = `${U.status(previous ? { level: 'gray' } : x, { small: true }).lamp}${U.fieldHtml(x.name || '远程入口', { name: '远程入口', place: 'label' })}${waiting ? ' ' + U.waitCell(reading, '连接状态') : ` · ${U.fieldHtml(reading, { name: '连接状态', place: 'label' })}`}`;
      const note = U.fieldHtml({ value: '', visibility: x.visibility }, { name: '连接地址', kind: netViewer });
      const href = typeof x.href === 'string' ? x.href : '', localLink = href.startsWith('/mcp/');
      const nameNote = [x.name, x.state].map(value => U.fieldHtml(value, { name: '远程入口' })).filter(html => html.includes('live-mark')).join(' · ');
      const stamp = readingStamp(x.state === 'online' && x.authenticated_at || x.at), stampText = stamp && `${esc(stamp)} ${probed ? '探测' : '实测'}`;
      // 串流和旁边两条 MCP 一样标上读到的时刻（M759）。
      if (x.connection_type === 'moonlight') return `<div class="dev-spec" id="moonlight-stream" data-remote="${esc(x.id || '')}"><span class="dev-pill">${inner}</span><p class="row__sub">${[nameNote, stampText, ...[x.host, x.connect_hint].filter(Boolean).map(value => keepWideWords(U.fieldHtml(value, { name: '串流连接信息' })))].filter(Boolean).join('\u00a0· ')} <a class="more" href="${esc(route('/live/project/?id=sunshine-remote-streaming'))}#now">串流细节\u00a0› 随身桌面\u00a0›</a></p>${x.streaming ? window.ComputerDraw10?.streaming(x.streaming, netViewer, streamProject) || '' : ''}</div>`;
      // MCP 接口本身只认 AI 客户端，浏览器打开是一页 405；“MCP 地址”改去连接电脑页，那里写着地址和怎么连。
      const mcpPage = isMcp && !localLink && route(`/mcp/?pc=${x.id === 'secondary-mcp' ? 'sub' : 'main'}`);
      const label = localLink ? '连接电脑 ›' : isMcp ? 'MCP 地址和连法 ›' : href;
      const link = (href || mcpPage) && (netViewer === 'owner' || x.visibility !== 'owner') ? `<a class="more" href="${esc(mcpPage || href)}" data-needs-pc>${esc(label)}</a>` : note || (x.href || (['online', 'offline'].includes(x.state) || probed) && (x.state !== 'online' || x.missing?.href || x.read_error) ? U.fieldHtml(x.href || missing(x, 'href'), { name: '连接地址' }) : '');
      const main = x.id === 'main-mcp';
      const observation = isMcp ? [[nameNote, stampText].filter(Boolean).join(' · '), link].filter(Boolean).join(' ')
        : [nameNote, stampText, link].filter(Boolean).join(' · ');
      return `<div class="dev-spec" data-remote="${esc(x.id || '')}"><span class="dev-pill">${inner}</span><p class="row__sub${isMcp ? ' computer-mcp-observation' : ''}">${observation}</p></div>${main ? mainMcpResults(results) : ''}`;
    }).join('');
  }
  function updateWarning() {
    const m = metric('os-update');
    return m?.value === 'reboot_required' ? { key: 'machine', name: '系统更新', ...m, reason: updateReason(m) } : null;
  }

  function updateReason(m) {
    const since = m.value === 'reboot_required' ? readingStamp(m.reboot_since) : '';
    return since ? `装好了 · ${since} 起等重启` : hostText('os-update', m);
  }

  function renderHero(d) {
    U.html(part('head'), U.status(d).lamp + U.head(headText(d), { lamp: false }));
    const why = typeof d.why === 'string' && (d.missing_readings?.length || d.attention_summary?.unread?.length)
      ? d.why.replace(/^判断状态的读数不完整[，,。]?/, '') : d.why;
    const handled = [...d.attention_summary?.confirmed || [], ...d.attention_summary?.review || [], ...d.attention_summary?.unread || []].some(g => g.handling);
    const gaps = Array.isArray(d.health_gaps) ? d.health_gaps : [];
    const other = typeof why === 'string' && gaps.length ? why.split('、').filter(x => !gaps.includes(x)).join('、') : why;
    const note = U.status({ ...d, why: other || why, text: why && !other ? why : d.text,
      partial: d.partial?.filter(key => !gaps.includes(key)), attention_count: null, gray_count: null },
      { showZeroFixing: false, showHandling: !handled }).note;
    const hardwareNote = computer && !offline() && publicationRevoked(hardware?.meta) ? U.waitCell(U.againWord, '硬件读数', true, hardware.nextAt) : '';
    part('note').hidden = !(note || hardwareNote);
    U.html(part('note'), keepHeroWords(note) + hardwareNote);
    renderGrafana();
    renderDevices(d);
    renderTags();
  }
  const tone = (d) => U.status(d).tone;

  // ================= 页眉〔问情况〕：页头那句 + 要留意的 + 几样读数 =================
  function ask() {
    if (!computer) return '';
    const c = board.counts();
    const said = [headText(computer), ...c.warn.map((g) => `${U.fieldText(g.name)}：${U.fieldText(g.reason)}`), ...TAGS.map((t) => tagText(t.key)), part('tag-readings').textContent].filter(Boolean);
    return `请看实况电脑${at ? `（${U.cutoffStamp(at)} 的数）` : ''}：${said.map(U.fieldText).join('；')}。请说明现在的情况。`;
  }
  const bar = U.topbar({ ask });

  // ================= 取数：/computer（读数、好坏、卡过、设备）和 /computer/charts（曲线） =================
  const heroRead = U.reading(hero.querySelector('.card__body'), {
    ghost: '<span class="fog__note">' + U.waitWord + '</span><p class="hero__count fog__text">开机时长<br>各组状态</p>' +
      '<div class="hero__devs">' + ['台式机', '笔记本', '手机', '远程连接'].map(name =>
        `<div class="dev-spec"><b>${name}</b><p class="row__sub">${U.ghost.value()}</p></div>`).join('') + '</div>',
    slow: false,
  });
  let litHero = false, first = true, savedChartFrame = false;
  function lightUp() {
    if (litHero) return;
    litHero = true;
    Light.lightUp([hero, part('warns'), ...stabilityBoard.cards(), ...board.cards(), $('weave-card'), notices]);
  }

  refresh();
  const responsiveness = window.ComputerResponsiveness?.mount($('responsiveness'));
  U.connection({ conn: { stage: 'loading' } }, '电脑读数');
  const paintMain = (raw, meta) => {
    netViewer = meta.viewer?.kind || 'public';
    addressKind = meta.addressKind || netViewer;
    const previousGroups = activeGroups().map(g => g.group).join('\n');
    mainComputer = raw;
    computerVisitorAt = meta.visitorAt;
    savedComputerAt = meta.source === 'fallback' ? meta.at : null;
    computer = applyHardware(raw);
    watchStream(raw);
    responsiveness?.(raw?.responsiveness, netViewer);
    if (stabilityWatch && stabilityWatch !== true) watchDisplayRecovery(raw?.display_recovery?.href);
    gfState();
    renderStability();
    if (raw && !raw.devices?.length && !devicesWatch) devicesWatch = window.Live.watch('home', null, {
      data(d, meta) { homeDevices = d?.computer?.devices || []; homeDevicesAt = meta.visitorAt; renderDevices(computer || {}); },
    });
    const d = computer || {};
    grafana = d.grafana || null;
    at = meta.at;
    if (first && raw && meta.source === 'fallback' && readSavedCharts()) {
      // 已有的读数先出一帧，再铺整页曲线；不等各图重读。
      savedChartFrame = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        savedChartFrame = false;
        if (!readSavedCharts()) return;
        paintCharts(false, true);
        refresh();
        renderTags();
      }));
    }
    requestAnimationFrame(() => { if (stabilityHost.getBoundingClientRect().top < (scrollY ? 2 : 1) * innerHeight) startStability?.(); });
    if (previousGroups !== activeGroups().map(g => g.group).join('\n')) watchCharts();
    else {
      if (charts) paintCharts(false);
      refresh();
    }
    renderHero(d);
    if (computer) drawExits();
    if (raw) {
      Light.tone(hero, tone(raw));
      heroRead.done();
      if (first) showAnchor();
      first = false;
    }
    requestAnimationFrame(lightUp);
  };
  // Live 同一回包会先通知正文再通知状态。等状态到这一回调，两者一起画一次。
  let mainChanged = false;
  window.Live.watch('computer', null, {
    phase(state) {
      if (state.data != null || mainRevoked) return;
      heroRead.set(state.offline && offlineWait() ? { phase: 'wait' } : state);
      if (!stateDone && (state.phase === 'none' || state.phase === 'gone')) { stateDone = true; refresh(); }
    },
    data() { mainChanged = true; },
    link: state => keepWeavePosition(() => {
      const hasNewMain = mainChanged;
      mainChanged = false;
      lastState = state;
      U.connection(state, '电脑读数');
      const wasRevoked = mainRevoked;
      mainRevoked = !state.offline && !state.publicPaused && publicationRevoked(state.meta);
      if (hasNewMain) paintMain(state.data, state.meta);
      else {
        gfState();
        if (computer) { refresh(); renderHero(computer); renderStability(); drawExits(); }
        else if (state.phase === 'gone') { paintWeave(charts); refresh(); renderStability(); }
      }
      bar?.set(state);
      Light.offline(state.offline);
      if (state.data == null && state.phase === 'none') {
        heroRead.set(state);
        U.html(part('head'), U.head(mainRevoked ? '电脑' : state.text || U.collectionText()));
        requestAnimationFrame(lightUp);
      }
      if (state.data == null && (!stateDone || mainRevoked !== wasRevoked) && (state.phase === 'none' || state.phase === 'gone')) { stateDone = true; refresh(); }
      if (state.phase === 'gone') requestAnimationFrame(lightUp);
      U.blockNote(hero.querySelector('.card__body'), state);
    }),
  });
  function watchDisplayRecovery(href = 'computer/displays/recovery') {
    window.DisplayRecovery?.watch(href.replace(/^.*\/live\/v1\//, '').replace(/^\/(?:__live\/)?/, ''), () => {
      if (stabilityDetail) U.html(stabilityEl, stabilityDetails(stabilityDetail));
      else if (recoveryPreview) {
        const html = window.DisplayRecovery.html();
        recoveryPreview.hidden = !html;
        U.html(recoveryPreview, html);
      }
    });
  }
  renderStability();
  U.near(board.cards().find(card => card.dataset.key === 'apps'), () => {
    ranksStarted = true;
    if (computer && !offline()) for (const [k] of APPS) appFill(k);
  }, false, 1000);
  // 硬件小包：页面看得见时约每 5 秒取一次，只换 CPU 占用、内存和 CPU 温度这几行，不重取整包（M519）
  // 小包不带 rev，data 只来第一次；每读完一次都会来的是 link。
  window.Live.watch('computer/hardware', null, {
    link: state => {
      const wasRevoked = publicationRevoked(hardware?.meta);
      hardware = state;
      const revoked = publicationRevoked(state.meta);
      const next = revoked ? mainComputer : applyHardware(computer);
      if (next !== computer || !computer && state.data || revoked !== wasRevoked) keepWeavePosition(() => {
        computer = next;
        if (revoked && charts) paintCharts(false);
        refresh();
        if (computer) renderHero(computer); else renderTags();
      });
    },
  });

  // —— 24 小时／近 7 天：换一档就换一份曲线，各线用自己的统计间隔 ——
  function updateChartTargets() {
    // 等首帧卡框排好再观察，已定位的默认分组可以先于摘要读取。
    if (!chartsWatch || !chartsLayoutReady) return;
    const groupsBySeries = new Map(charts?.series?.map(s => [s.id, s.group]));
    const rows = [...$('weave').querySelectorAll('[data-series]')];
    const cpuCard = board.cards().find(card => card.dataset.key === 'cpu');
    chartsWatch.targets(g => [
      ...board.cards().filter(card => card.dataset.key === g.key),
      // 机箱标签和大图共用读数；缺即时值时首屏也读取历史样本。
      ...(['cpu', 'power'].includes(g.key) || g.key === 'memory' && snapshot(pressureLine()) == null ||
        g.key === 'network' && snapshot(networkTag()[0]) == null ? [hero.querySelector('.mach')] : []),
      // CPU 卡片还显示电源组的小图和机器组的显卡降频时间轴。
      g.key === 'power' ? cpuCard?.querySelector('.grp__main') : null,
      ...(g.key === 'machine' ? [cpuCard?.querySelector('.grp__head'), cpuCard?.querySelector('.grp__extra')] : []),
      ...(g.key === 'long' ? [] : chartDone.has(g.group)
        ? rows.filter(row => groupsBySeries.get(row.dataset.series) === g.group)
        : [$('weave-card')]),
    ].filter(Boolean));
  }

  function timedSeries(s, pack) {
    const from = s.from ?? pack.from, to = s.to ?? pack.to;
    const daily = s.group === '长期' || s.id === 'disk-free' && Date.parse(to) - Date.parse(from) > 7 * DAY * 1000;
    const bucketSeconds = s.bucket_seconds ?? s.step_seconds ?? (daily ? DAY : pack.bucket_seconds ?? pack.step_seconds ?? 0);
    const gaps = s.group === '长期' && !s.id.endsWith('-eff-90d') ? longGaps(s, pack) : null;
    const chart_window = { from, to, bucket_seconds: bucketSeconds, bucket_offset_seconds: daily ? -BEIJING_OFFSET : 0,
      missing_intervals: gaps?.length ? gaps : s.missing_intervals ?? pack.missing_intervals ?? gaps,
      off_spans: daily || bucketSeconds >= DAY ? [] : pack.off_spans,
      ...(!daily && bucketSeconds < DAY && pack.pre_login_spans?.length && {
        pre_login_spans: pack.pre_login_spans, confirmed_off_spans: pack.confirmed_off_spans, sleep_spans: pack.sleep_spans }) };
    return { state: pack.state, reason: pack.reason, aggregation: pack.aggregation, ...s, from, to, chart_window,
      ...(!hasSamples(s) && s.gap ? { reason: s.gap } : {}) };
  }
  function chartLines(group, pack) {
    const lines = (pack.series || []).filter(s => s.group === group && !retiredGpuTemperature(s));
    if (group === '内存') {
      const older = lines.find(s => s.id === 'memory');
      if (!older) return lines;
      const id = older.unit === '%' ? 'mem-pressure' : 'memory-capacity';
      return hasSamples(lines.find(s => s.id === id)) ? lines.filter(s => s !== older)
        : [...lines.filter(s => s !== older && s.id !== id), { ...older, id }];
    }
    if (group !== '长期') {
      const native = lines.find(s => s.id === 'gpu-temp'), legacy = lines.find(s => s.id === 'gpu-core-temp');
      const core = hasSamples(native) || Number.isFinite(native?.latest?.value) ? native : legacy || native;
      return lines.flatMap(s => s === core ? [{ ...s, id: 'gpu-temp', label: '显卡核心温度' }]
        : s.id === 'gpu-temp' || s.id === 'gpu-core-temp' ? [] : [s]);
    }
    const clean = lines.filter(s => !/^h\d+-高负载/.test(s.id));
    for (const device of ['cpu', 'gpu']) for (const [field, unit] of [['samples', '次'], ['seconds', '秒']]) {
      const id = `${device}-${field}-90d`, points = (pack.day_coverage || []).map(d => [d.day_start, d.state === 'read' ? d[`${device}_${field}`] ?? null : null]);
      if (!clean.some(s => s.id === id) && points.some(([, v]) => Number.isFinite(v))) clean.push({ id, group, unit, points });
    }
    return clean;
  }
  function appendMemorySample(s) {
    const pressure = s.id === pressureLine() && s.unit === '%';
    const capacity = s.id === 'memory-capacity' && s.unit === 'B';
    if ((!pressure && !capacity) || !hasSamples(s) || offline()) return s;
    const m = metric(NOW[s.id] || s.id), latest = Date.parse(m?.at) / 1000;
    const from = Date.parse(s.from) / 1000, end = Date.parse(s.to) / 1000;
    if (m?.unit !== s.unit || m.q !== 'ok' || m.read_error || m.timestamp_basis !== 'sample'
        || !Number.isFinite(m.value) || m.value < 0 || pressure && m.value > 100
        || !(latest > end && end > from && latest <= Date.now() / 1000)) return s;
    const start = latest - (end - from), lower = new Date(start * 1000).toISOString(), upper = new Date(latest * 1000).toISOString();
    const points = [...s.points.filter(([t]) => t >= start && t <= end), [latest, m.value]];
    const misses = s.chart_window.missing_intervals || [];
    const step = s.chart_window.bucket_seconds || (span === '7d' ? 3600 : 60);
    const late = latest - end > step;
    if (late) points.splice(-1, 0, [end + step / 2, null]);
    const gaps = misses;
    return { ...s, from: lower, to: upper, points, latest_instant_at: upper, minute_mean_end: late ? new Date(end * 1000).toISOString() : null,
      latest: { at: upper, value: m.value, unit: s.unit },
      stats: { ...Chart.sum({ points }), count: points.filter(([, v]) => Number.isFinite(v)).length },
      chart_window: { ...s.chart_window, from: lower, to: upper, missing_intervals: gaps } };
  }
  function paintCharts(rangeChange, nextFrame = false) {
    const pack = readSavedCharts();
    if (pack && savedChartFrame) return;
    const savedGroups = pack?.range === span && Date.parse(pack.from) < Date.parse(pack.to)
      ? activeGroups().filter(g => !publicationRevoked(chartStates.get(g.group)?.meta)).map(g => g.group) : [];
    const groupKey = savedGroups.join('\n');
    // 各图单独的读口陆续回来时，随站图仍是同一份合包，不必把整页曲线再画一遍。
    if (pack !== undefined && pack === savedChartPack && groupKey === savedChartGroups && !rangeChange) return;
    savedChartPack = pack;
    savedChartGroups = groupKey;
    shownChartGroups = chartGroups;
    if (savedChartsRead()) {
      shownChartGroups = new Map();
      for (const group of savedGroups) {
        const saved = { ...pack, series: (pack.series || []).filter(s => s.group === group) };
        if (hasChartSamples(saved)) shownChartGroups.set(group, saved);
      }
    }
    const frames = [...shownChartGroups].filter(([g, p]) => g !== '长期' && Date.parse(p.from) < Date.parse(p.to)).map(([, p]) => p);
    const frame = frames.length ? { from: frames.reduce((a, p) => Date.parse(a) < Date.parse(p.from) ? a : p.from, frames[0].from),
      to: frames.reduce((a, p) => Date.parse(a) > Date.parse(p.to) ? a : p.to, frames[0].to) } : shownChartGroups.get('长期');
    charts = frame ? { from: frame.from, to: frame.to, fadeNewCharts: rangeChange, fromFallback: savedChartsRead(),
      series: [...shownChartGroups].flatMap(([group, p]) => chartLines(group, p).map(s => {
        const line = appendMemorySample(timedSeries(s, p));
        chartReadAt.set(line, chartReadAt.get(p));
        return line;
      })) } : null;
    if (charts && !shownChartGroups.has('电源和温度') && !savedChartsRead() && !chartDone.has('电源和温度')) {
      for (const id of ['gpu-power', 'cpu-vcore', 'gpu-vcore']) charts.series.push({ id, group: '电源和温度', points: [], state: 'computing' });
    }
    // 调用方紧接着用 refresh 画新卡。这里只换它会读取的曲线，旧卡不再先画一遍。
    board.data(charts, false);
    if (nextFrame) {
      cancelAnimationFrame(weaveFrame);
      weaveFrame = requestAnimationFrame(() => keepWeavePosition(() => paintWeave(charts)));
    } else paintWeave(charts);
  }

  function queueChartPaint(data, fade) {
    pendingChartData ||= data;
    pendingChartFade ||= fade;
    if (chartFrame) return;
    // 多个读口同帧回来只画一次；先给上方读数一次出屏机会。
    chartFrame = requestAnimationFrame(() => {
      chartFrame = requestAnimationFrame(() => keepWeavePosition(() => Chart.batch(() => {
        chartFrame = 0;
        const data = pendingChartData, fade = pendingChartFade;
        pendingChartData = pendingChartFade = false;
        if (data) paintCharts(fade, true); else if (!weaveFrame) paintWeave(charts);
        refresh();
        renderTags();
        if (data && computer) renderGrafana();
      })));
    });
  }

  function revokeChart(group, state) {
    const alreadyRevoked = publicationRevoked(chartStates.get(group)?.meta);
    chartStates.set(group, state);
    if (alreadyRevoked) {
      const g = activeGroups().find(g => g.group === group);
      if (g) board.groupPhase(g.key, state);
      return;
    }
    chartGroups.delete(group);
    chartDone.add(group);
    paintCharts(false);
    refresh();
    renderTags();
  }
  const priorCharts = new Set();
  function watchCharts(rangeChange = false) {
    cancelAnimationFrame(chartFrame);
    chartFrame = 0;
    pendingChartData = pendingChartFade = false;
    if (rangeChange) {
      weaveCard.style.minHeight = `${weaveCard.offsetHeight}px`;
      Chart.finishReveals();
      weave.set(null);
    }
    const previousWatch = chartsWatch;
    chartsWatch = null;
    chartRangeChanged = rangeChange;
    if (rangeChange) previousWatch?.resetGroups(g => g.key !== 'long');
    else previousWatch?.stop();
    const wanted = activeGroups(), names = new Set(wanted.map(g => g.group));
    for (const group of new Set([...chartGroups.keys(), ...chartDone, ...chartStates.keys()])) {
      if ((rangeChange && group !== '长期') || !names.has(group)) {
        chartGroups.delete(group); chartDone.delete(group); chartStates.delete(group);
      }
    }
    for (const title of rangeTitles) title.setAttribute('aria-hidden', String(title.dataset.weaveTitle !== span));
    $('weave-bucket').textContent = span === '7d' ? '默认小时均值' : weaveBucket();
    for (const button of rangeButtons) button.setAttribute('aria-pressed', String(button.dataset.range === span));
    paintCharts(rangeChange);
    refresh();
    const width = g => {
      const card = $('board').querySelector(`.grp[data-key="${CSS.escape(g.key)}"]`);
      const chapter = card?.querySelector('.grp__chapter');
      // 在读时雾会藏起绘图区，先用已经排好的章节和织锦的实际横向布局。
      const chapterCss = chapter && getComputedStyle(chapter);
      const heroWidth = chapter && ((chapter.clientWidth || $('board').clientWidth) - parseFloat(chapterCss.paddingLeft) -
        parseFloat(chapterCss.paddingRight) - parseFloat(getComputedStyle(card.querySelector('.grp__main')).columnGap)) * 1.3 / 2.3;
      const ribbon = $('weave').querySelector('.vz-weave__over'), ribbonCss = getComputedStyle(ribbon);
      const ribbonWidth = ribbon.clientWidth || $('weave').clientWidth - parseFloat(ribbonCss.left) - parseFloat(ribbonCss.right);
      return Math.max(V.chartWidth(card?.querySelector('.grp__main')) || heroWidth || 0, g.key === 'long' ? 0 : ribbonWidth || 0);
    };
    const noteHost = g => board.cards().find(card => card.dataset.key === g.key)?.querySelector('.card__body');
    chartsWatch = rangeChange ? previousWatch : null;
    chartsWatch ||= window.watchComputerChartViewport(wanted, (g, read, startedAt) => {
      const pendingPhase = () => {
        if (chartDone.has(g.group)) return;
        board.groupPhase(g.key, { phase: 'idle', startedAt: chartStartedAt(g.group) });
        if (chartsWatch) queueChartPaint(false, false);
      };
      chartStarts.set(g.group, startedAt);
      pendingPhase();
      const watch = V.watchChart('computer/charts', g.group, g.key === 'long' ? '24h' : span, () => width(g), {
      link(state) {
        read(state.data != null || state.phase === 'none' || state.phase === 'gone');
        U.blockNote(noteHost(g), state);
      },
      phase: state => keepWeavePosition(() => {
        if (state.data != null) return;
        if (!state.publicPaused && publicationRevoked(state.meta)) { revokeChart(g.group, state); return; }
        if (!['none', 'gone'].includes(chartStates.get(g.group)?.phase) || ['none', 'gone'].includes(state.phase)) chartStates.set(g.group, state);
        board.groupPhase(g.key, { ...state, startedAt: chartStartedAt(g.group) });
        if (state.phase === 'none' || state.phase === 'gone') {
          chartDone.add(g.group); queueChartPaint(false, false);
        }
      }),
      data: (d, meta) => keepWeavePosition(() => {
        // 带点数的读口撤回后会改读原查询，收到空数据时先清这组再等下一次读数。
        if (!d) { if (publicationRevoked(meta) || priorCharts.delete(g.group)) revokeChart(g.group, { phase: 'none', meta, nextAt: meta.nextAt }); return; }
        if (meta.source === 'previous') priorCharts.add(g.group); else priorCharts.delete(g.group);
        chartStates.delete(g.group);
        chartDone.add(g.group); chartGroups.set(g.group, d); chartReadAt.set(d, meta.visitorAt);
        if (meta.source === 'fallback' && readSavedCharts()) return;
        queueChartPaint(true, g.key !== 'long' && chartRangeChanged);
      }),
      });
      // 收起订阅时已经连上了：这块上次挂的“旧数”说明一起收走，不留到连上以后（M741）。
      return { stop() {
        chartStarts.delete(g.group);
        pendingPhase();
        watch.stop();
        if (!window.Live?.offline?.()) U.blockNote(noteHost(g), null);
      } };
    });
    updateChartTargets();
  }
  for (const b of rangeButtons) {
    b.addEventListener('click', () => {
      if (offline() || b.dataset.range === span) return;
      span = b.dataset.range;
      keepWeavePosition(() => watchCharts(true));
    });
  }
  watchCharts();
  let exitsGeneration = 0, exitsNear = false, exitsStarted = 0, exitsTimer;
  function scheduleExits() {
    clearTimeout(exitsTimer);
    if (document.hidden || exitsStarted === null || !exitsNear && exitsGeneration) return;
    const due = exitsGeneration ? exitsStarted + (window.Live.viewerKind() === 'owner' ? 15000 : 30000) - Date.now() : 0;
    if (due > 0 || exitsGeneration && offline()) exitsTimer = setTimeout(scheduleExits, due > 0 ? due : 15000);
    else probeExits();
  }
  const probeExits = async () => {
    const started = Date.now();
    exitsStarted = null;
    const generation = ++exitsGeneration, active = () => generation === exitsGeneration;
    try {
      const result = await readExits(async (query) => {
        let r = await window.Live.get('computer/exits', query);
        if (r?.meta?.source === 'copy' && !document.hidden) r = await window.Live.get('computer/exits', query);
        return r;
      }, (d, meta) => { exits = d; exitsViewer = meta?.viewer?.kind; exitsVisitorAt = meta?.visitorAt; if (!computer) refresh(); drawExits(); }, active);
      if (!active()) return;
      exitsSettled = true;
      if (result?.data || !exitsBlocked(exitsRead)) exitsRead = result;
      exitGuardOld = !result?.data || result.meta?.source === 'copy' || result.meta?.status >= 400;
      drawExits();
    } finally {
      if (active()) { exitsStarted = started; scheduleExits(); }
    }
  };
  scheduleExits();
  document.addEventListener('visibilitychange', scheduleExits);
  document.querySelector('.live-at')?.addEventListener('click', probeExits);
  U.near(board.cards().find(card => card.dataset.key === 'network'), () => {
    exitsNear = true;
    scheduleExits();
  });
  function finishExitAnchor(target) {
    if (exitJump !== 'waiting' || !target) return;
    exitJump = 'queued';
    requestAnimationFrame(() => {
      if (exitJump !== 'queued' || location.hash !== '#exits') return;
      exitJump = 'done';
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  function cancelExitAnchor() {
    if (exitJump === 'waiting' || exitJump === 'queued') exitJump = 'done';
  }
  for (const event of ['wheel', 'touchmove']) window.addEventListener(event, cancelExitAnchor, { passive: true });
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) cancelExitAnchor();
  });
  function showAnchor() {
    if (location.hash === '#moonlight-stream') {
      if ($('moonlight-stream')) {
        moonlightLanded = true;
        landOn('moonlight-stream');
      }
      return;
    }
    moonlightLanded = false;
    if (location.hash === '#exits') {
      const network = $('board').querySelector('[data-key="network"]');
      if (exitJump || !network) return;
      exitJump = 'waiting';
      board.open('network', true);
      const target = $('exits');
      if (target) finishExitAnchor(target);
      else network.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    exitJump = '';
    if (location.hash === '#stutters') {
      board.open('stutter', true);
      requestAnimationFrame(() => $('board').querySelector('[data-key="stutter"]')?.scrollIntoView({ block: 'start' }));
    }
    // 首页电脑卡和页内带 #grp- 的入口都落到对应的组卡。
    const key = location.hash.startsWith('#grp-') ? location.hash.slice(5) : '';
    if (key && $('board').querySelector(`.grp[data-key="${CSS.escape(key)}"]`)) { board.open(key, true); landOn(key); }
  }
  // 带 #grp-… 跳来（首页卡上的行）：落到那一组以后，上面几块还会分几拨读完长高（图、列表），把它顶下去；
  // 落地后一段时间内上面每长高一次就把它拉回顶上，人自己滚、按键或点了就不再拉（M708）；
  // 这段时间盖住两笔读数（一笔最多等 Live.readWait 28 秒，没读到约 2 秒后再读一笔）再多留一点，约 70 秒，慢回来、重读才回来的图和列表顶下去也拉得回来
  let landKey = '', landUntil = 0;
  const pinLanding = () => {
    if (landKey && Date.now() < landUntil) ($(landKey) || $(`grp-${landKey}`))?.scrollIntoView({ block: 'start', behavior: 'instant' });
    else landKey = '';
  };
  const landOn = key => { landKey = key; landUntil = Date.now() + 2 * (window.Live?.readWait || 28000) + 14000; requestAnimationFrame(pinLanding); };
  new ResizeObserver(pinLanding).observe($('stage'));
  for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) window.addEventListener(event, () => { landKey = ''; }, { passive: true });
  let tagsFrame = 0;
  new ResizeObserver(() => {
    if (!computer || tagsFrame) return;
    tagsFrame = requestAnimationFrame(() => { tagsFrame = 0; if (computer) renderTags(); });
  }).observe(hero);
  U.near(weaveCard, () => { weaveNear = true; paintWeave(charts); updateChartTargets(); }, false, 1000);
  window.addEventListener('beforeprint', () => {
    for (const card of board.cards()) chartCards.add(card);
    weaveNear = true;
    refresh();
    paintWeave(charts);
  });
  U.onBeijingDayChange(() => {
    if (computer) { renderHero(computer); renderTags(); refresh(); }
    if (exits) drawExits();
  });
  window.addEventListener('hashchange', showAnchor); showAnchor();

  // 每组的卡带一个锚点（页头标签、要留意那几行点过来）
  new MutationObserver(() => { for (const c of $('board').children) if (c.dataset.key) c.id = `grp-${c.dataset.key}`; }).observe($('board'), { childList: true });

  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.add('is-ready');
    chartsLayoutReady = true;
    updateChartTargets();
  }));
})();
