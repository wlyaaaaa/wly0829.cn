// 实况自己画的曲线（第二、三层共用）。不引图表库：一张 SVG 画线和底，坐标字是叠在图上的 HTML（不跟着缩放变小）。
// 密集曲线分格画中位数和常见范围，尖峰在边缘标实数。原始值、缺段和指读时刻都保留。
// 线不发光，线下一层很淡的同色渐变铺底；只有线头“最后一分钟”那颗点带一点光。颜色用彩虹光那几种（青、蓝紫、粉、蓝、杏），
// 不用绿、黄、红——那三种是状态灯的颜色。缺测（null）就断开，不插值；指上去：一条细竖线、线上一颗同色小灯，头上的数换成那一分钟的。
//
// 用法：
//   const sync = LiveChart.sync();                    几张图一起指同一分钟（可不给）
//   const c = LiveChart.create(host, {
//     lines: [{ id: 'cpu', label: 'CPU', hue: 'teal' }],   接口 series 的 id；hue = teal|violet|pink|blue|apricot（不给就按 palette 轮）
//     palette: ['teal', 'violet'],                   一组一对颜色，线没写 hue 时按顺序取
//     size: 'hero' | 'spark' | 'ribbon',             ribbon：织锦里的一行丝带（28px，铺底更浓），LiveViz.weave 用                        hero：大图（240px，横轴最多 4 个时刻，纵轴只写底和顶）；
//                                                    spark：走势小线（32px，没有坐标和字，指上去把那一分钟的数交给 onRead）
//                                                    不给就是原来的中等图；small: true 是原来并排的小图（旧页面还在用，保留）
//     show: ['cpu'],                                 先画哪几条（不给就全画）；c.show(ids) 换线
//     unit: '%', floor: 0 | 'auto', ceil: 100,       不给 unit 就用 series 自己的；floor 'auto' 跟着数走（温度）
//     formatValue: (value, unit) => text,          自定义轴和读数文字，字节轴随之用十进制步长
//     stack: true,                                   几条叠起来画（功耗分项这类），头上每条写自己的数
//     band: true,                                    密集时的波动带（默认开）
//     glow: true,                                    线本身发一层光（默认不发）
//     series.chart_window.calendar_days 按北京时间自然日显示，首尾各占一格，日读数放在格子中间。
//     series.break_before: [t, ...]，时段在这些秒重新开始，保留当时的实测值，不与上一段相连。
//     head: false,                                   不要头上那行名字和数（spark 默认不要）
//     intervalStarts: true,                          每点是这一格的真实起点，按小数秒读到下一格之前（游戏时段）
//     onRead: (vals, t) => {},                       头上的数变了（指着、不指）：vals = [{ id, label, value, unit, text, at }]，at 是实际采样的秒或 null，t 是指着的秒或 null
//     headValue: (id, val, t) => null,               卡头自带读数时直接写这一份；返回 null 沿用通用读数。
//     sync,
//   });
//   c.set({ from, to, series, missing_intervals, confirmed_off_spans, bucket_seconds })   每分钟重读后再调一次。
//                                     missing_intervals 可省；[from, to, 原因文字?] 使用 Unix 秒，左闭右开；[] 表示没有缺测。
//                                     confirmed_off_spans 是已证实关机区间，sleep_spans 是睡眠区间，pre_login_spans 只解释已有缺段，均为 Unix 秒。
//                                     bucket_seconds 可省；点读只用所在桶的样本，首桶可从图窗起点截断。
//                                     exact_buckets 为真时，两端不足一个像素的格子仍能指读。
//                                     series.chart_window 可单独给 from/to、bucket_seconds、bucket_offset_seconds、missing_intervals。
//   c.show(ids, { title, unit, floor, ceil, stack })   换成另几条线（300 毫秒淡换，纵轴范围和单位跟着换）
//   c.wait('还没读到')               没有数时图里写一句话（建好时自己写“正在读”）
//   sync.mark(t, '卡了 2.3 秒')      几张图在 t（秒）那一刻铺一道半透明粉色竖带，大图顶上一颗小药丸写这句；mark(null) 取消
// 时间跨度跟着数走：series 自己带 from/to（近 90 天那种）就用自己的，否则用整包的。
//   LiveChart.value(v, unit)        数怎么写：%、℃、B、B/s、GB、秒、分钟、W、MHz、ms、µs、V、A、kWh（“度”也写成 kWh）、次、次/s、个、FPS
//   LiveChart.html(v, unit)         同上，数字包 <b>、单位包 <small>，大字用
//   LiveChart.sum(series)           { max, maxAt, min, avg, last, lastAt }：页面写“最忙是 14:20，CPU 到 41%”用
//   特殊时间轴沿用 limits、trace、extremes 和 rangeAt，传连续段，断点两边分开算。
//   LiveChart.hues                  线的颜色，页面上和曲线对应的东西用同一种
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const HUE = { teal: '#16a6c4', violet: '#7a63e8', pink: '#e2639f', blue: '#3f87ee', apricot: '#e8913f' };
  const ORDER = ['teal', 'violet', 'pink', 'blue', 'apricot'];
  const SIZE = {
    mid: { top: 14, bottom: 26, left: 60, lines: 4, h: null },
    small: { top: 14, bottom: 26, left: 56, lines: 2, h: null },
    hero: { top: 16, bottom: 28, left: 58, lines: 4, h: 240 },
    spark: { top: 4, bottom: 4, left: 0, lines: 0, h: 32 },
    ribbon: { top: 3, bottom: 1, left: 0, lines: 0, h: 28 },   // 织锦里的一行丝带（LiveViz.weave）
  };
  const GAP_LABEL = '没记录';
  let uid = 0;

  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const spanLabel = kind => kind === 'frame_idle' ? '没检测到程序在出画面' :
    kind === 'frame_unmeasured' ? '设备在采集，未测到帧率' :
    kind === 'pre_login' ? '还没登录' : kind === 'sleep' ? '睡眠' : '关机';
  const spanText = ([from, to, , kind], step) => spanLabel(kind) + ' ' + gapRange(from, to, step);
  const dayKey = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = d => !window.LiveUI?.offline?.() && dayKey.format(d) === dayKey.format(new Date(window.Live?.clock?.() ?? Date.now()));
  const spaced = (s) => (window.LiveUI?.fieldText?.(s) ?? (typeof s === 'object' ? '' : String(s ?? ''))).replace(/([一-鿿])([0-9A-Za-z])/g, '$1 $2').replace(/([0-9A-Za-z%℃])([一-鿿])/g, '$1 $2');
  const esc = (s) => (window.LiveUI?.fieldText?.(s) ?? (typeof s === 'object' ? '' : String(s ?? ''))).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // —— 数怎么写 ——
  const trim = (v, d = 2) => {
    const scale = 10 ** Math.min(d, Math.abs(v) < 10 ? 2 : 1);
    return String(Math.round((v + Number.EPSILON) * scale) / scale);
  };
  function duration(s) {
    const m = Math.round(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return h % 24 ? `${d} 天 ${h % 24} 小时` : `${d} 天`;
    if (h) return m % 60 ? `${h} 小时 ${m % 60} 分钟` : `${h} 小时`;
    if (s > 0 && s < 60) return s < 10 ? `${trim(s, 1)} 秒` : `${Math.round(s)} 秒`;
    return `${Math.max(m, 0)} 分钟`;
  }
  function bytes(v) {
    const g = v / 2 ** 30;
    if (Math.abs(g) >= 1) return value(g, 'GB');
    const m = v / 2 ** 20;
    return Math.abs(m) >= 1 ? `${trim(m, 1)} MB` : Math.abs(v) >= 1024 ? `${trim(v / 1024, 1)} KB` : `${trim(v, 0)} B`;
  }
  function rate(v) {
    const m = v / 2 ** 20;
    if (Math.abs(m) >= 1) return `${trim(m, m >= 10 ? 0 : 1)} MB/s`;
    const k = v / 1024;
    return Math.abs(k) >= 1 ? `${trim(k, 1)} KB/s` : `${trim(v, 1)} B/s`;
  }
  const count = (v, u) => (Math.abs(v) >= 1e4 ? `${trim(v / 1e4, 1)} 万${u || ''}` : `${Math.round(v)}${u ? ' ' + u : ''}`);
  function value(v, unit) {
    if (v == null || !Number.isFinite(v)) return null;
    switch (unit) {
      case '%': return v > 0 && v < .01 ? '不到 0.01%' : `${Math.abs(v) < 10 ? trim(v, 2) : Math.round(v)}%`;
      case '℃': return `${Math.round(v)}℃`;
      case 'B': return bytes(v);
      case 'B/s': return rate(v);
      case 'GB': return v !== 0 && Math.abs(v) < 1 ? bytes(v * 2 ** 30) : `${trim(v, 2)} GB`;
      case 'MB': return bytes(v * 2 ** 20);
      case 'KB': return bytes(v * 1024);
      case 'MB/s': return rate(v * 2 ** 20);
      case 'KB/s': return rate(v * 1024);
      case '秒': case 's': return duration(v);
      case '分钟': case 'min': return duration(v * 60);
      case 'MHz': return v >= 1000 ? `${trim(v / 1000, 1)} GHz` : `${Math.round(v)} MHz`;
      case 'kWh': case '度': return `${trim(v, Math.abs(v) >= 10 ? 1 : 2)} kWh`;
      case 'W': return `${trim(v, 1)} W`;
      case 'ms': return Math.abs(v) >= 1000 ? value(v / 1000, '秒') : `${trim(v, 1)} ms`;
      case 'µs': case 'us': return Math.abs(v) >= 1000 ? value(v / 1000, 'ms') : `${trim(v, 1)} µs`;
      case 'V': return `${v.toFixed(2)} V`;
      case 'A': return `${trim(v, 1)} A`;
      case 'FPS': case 'fps': return `${Math.round(v)} FPS`;
      case '次/s': case '次/秒': return count(v, '次/秒');
      case '次': case '个': return count(v, unit);
      default: return `${trim(v, 1)}${unit ? ' ' + unit : ''}`;
    }
  }
  // 大字：数字 <b>，单位 <small>
  const html = (v, unit) => {
    const s = value(v, unit);
    return s == null ? '' : esc(s).replace(/(-?\d[\d.,]*)|([^\d\s-][^\d]*?)(?=\s*-?\d|\s*$)/g, (m, n, u) => (n ? `<b>${n}</b>` : `<small>${u.trim()}</small>`)).replace(/\s+/g, '');
  };

  // —— 一句人话用：最高、最高在几点、平均、最后 ——
  function sum(series) {
    if (series?.stats !== undefined) return series.stats?.count > 0 ? series.stats : null;
    let max = -Infinity, maxAt = null, min = Infinity, total = 0, n = 0, last = null, lastAt = null;
    for (const [t, v] of series?.points || []) {
      if (v == null || !Number.isFinite(v)) continue;
      if (v > max) { max = v; maxAt = t; }
      if (v < min) min = v;
      total += v; n++; last = v; lastAt = t;
    }
    return n ? { max, maxAt, min, avg: total / n, last, lastAt } : null;
  }

  // —— 纵轴：取整到好读的数 ——
  function niceStep(span, n) {
    const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function scale(lo, hi, { floor, ceil, unit, labelled, lines = 4 }) {
    const upper = labelled && ceil == null && unit !== '%' && hi > 0 ? hi * 1.1 : Infinity;
    if (unit === 'GB' && lo >= 0 && hi < .01 && upper >= .01) return { min: 0, max: .01, ticks: [0, .01] };
    const integerBatches = unit === '批' && ceil == null;
    let min = floor === 'auto' ? lo - (hi - lo) * .3 : 0;
    if (lo >= 0 && min < 0) min = 0;
    if (floor !== 'auto' && lo < 0) min = lo;
    let max = hi + (hi - min) * .14;
    if (ceil != null) max = Math.min(max, ceil);
    if (unit === '%' && floor === 0 && ceil === 100) { min = 0; max = 100; }
    if (!(max > min)) max = min + 1;
    // 字节、字节每秒的刻度按 1024 取整（自己传了格式的也一样，字都按 1024 写）
    const big = unit === 'B/s' || unit === 'B' ? [2 ** 40, 2 ** 30, 2 ** 20, 1024].find((d) => max >= d) || 1 : 1;
    const nice = niceStep((max - min) / big, Math.max(lines, 2)) * big;
    const step = integerBatches ? Math.ceil(nice) : Math.max(unit === 'GB' ? .01 : 0, nice);
    if (floor === 'auto') min = Math.floor(min / step) * step;
    if (integerBatches) max = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(v);
    if (labelled && hi > (ticks.at(-1) ?? -Infinity) + step * 1e-6) {
      const top = Math.min(ceil ?? Infinity, Math.ceil(hi / step) * step);
      if (top > (ticks.at(-1) ?? -Infinity)) ticks.push(top);
      max = Math.max(max, top);
    }
    if (max > upper) {
      // 只有原刻度偏高才改。顶格贴近峰值，给字留一个完整的格距。
      const precision = 10 ** Math.floor(Math.log10(hi / big / 25)) * big;
      max = Math.min(upper, Math.ceil((hi + precision * 1e-8) / precision) * precision);
      while (ticks.length && ticks.at(-1) > max - (max - min) * .08) ticks.pop();
      ticks.push(max);
    }
    return { min, max, ticks };
  }

  function polyline(points, move = true) {
    return points.map(([x,y],i) => (i || !move ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2)).join('');
  }

  // 卡顿页和点距宽的原始曲线沿用单调三次曲线（Fritsch–Carlson）。
  function curve(p, move = true) {
    if (p.length === 1) return `${move ? 'M' : 'L'}${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}h.01`;
    const n = p.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / ((p[i + 1][0] - p[i][0]) || 1));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    let path = `${move ? 'M' : 'L'}${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const h = (p[i + 1][0] - p[i][0]) / 3;
      path += `C${(p[i][0] + h).toFixed(1)},${(p[i][1] + m[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - m[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
    }
    return path;
  }

  // 每条线单独保留左闭右开的空段。具体原因优先于空点，已确认的关机和睡眠再按实际起止切开。
  function gapsFor(points, time, reason) {
    const { t0, t1, missingIntervals, offSpans } = time;
    const gaps = [];
    let start;
    for (const [t, v] of points) {
      if (!Number.isFinite(v)) start ??= t;
      else if (start != null) { gaps.push([start, t]); start = null; }
    }
    if (start != null) gaps.push([start, t1]);
    if (!points.some(p => Number.isFinite(p[1]))) gaps.splice(0, gaps.length, [t0, t1, reason]);
    for (const [a, b, why, kind] of [...missingIntervals, ...offSpans]) {
      if (!(a < b && b > t0 && a < t1)) continue;
      for (let i = gaps.length - 1; i >= 0; i--) {
        const [left, right, ...detail] = gaps[i];
        if (right <= a || b <= left) continue;
        gaps.splice(i, 1);
        if (left < a) gaps.push([left, a, ...detail]);
        if (b < right) gaps.push([b, right, ...detail]);
      }
      gaps.push([a, b, why, kind]);
    }
    // 只解释本条线原有的空段。整机帧率的分钟记录不能盖住实测、关机、睡眠或登录前。
    for (const [tag, spans] of [['pre_login', time.preLoginSpans], ['frame_idle', time.frameIdleSpans],
      ['frame_unmeasured', time.frameUnmeasuredSpans]]) {
      for (const [a, b] of spans || []) {
        for (let i = gaps.length - 1; i >= 0; i--) {
          const [left, right, why, kind] = gaps[i];
          const from = Math.max(left, a, t0), to = Math.min(right, b, t1);
          if (kind || !(from < to) || (why && tag !== 'pre_login')) continue;
          gaps.splice(i, 1, [from, to, '', tag]);
          if (left < from) gaps.push([left, from, why]);
          if (to < right) gaps.push([to, right, why]);
        }
      }
    }
    return gaps.filter(([a, b]) => b > t0 && a < t1 && a < b).sort(([a], [b]) => a - b);
  }
  function segments(points, l) {
    const { missingIntervals, bucketSeconds, t0, t1 } = l.time;
    const out = [], breaks = new Set(l.series.break_before);
    let cur = null, index = 0;
    for (const [at, v] of points) {
      if (!Number.isFinite(v)) { cur = null; continue; }
      let t = bucketSeconds ? Math.max(t0, at) : at;
      if (breaks.has(at)) cur = null;
      while (index < missingIntervals.length && missingIntervals[index][1] <= t) { cur = null; index++; }
      let next = index;
      while (next < missingIntervals.length && missingIntervals[next][0] <= t) {
        cur = null;
        t = missingIntervals[next++][1];
      }
      // 小时等汇总的起点可能落在缺段里。保留本格实际有数的部分，不把空段当成读数。
      if (t > t1 || t > at && (!bucketSeconds || t >= at + bucketSeconds || t === t1)) continue;
      index = next;
      if (!cur) out.push(cur = []);
      cur.push([t, v]);
    }
    return out;
  }
  // 各线分别取常用范围再合轴，稀疏的线不被另一条密线淹没。只有远离这段范围的孤峰才收轴。
  function limits(series, opts = {}) {
    const auto = opts.floor === 'auto';
    let lo = Infinity, hi = -Infinity, low = Infinity, high = -Infinity, usual = -Infinity;
    for (const values of series) {
      if (!values.length) continue;
      const sorted = Float64Array.from(values).sort(), n = sorted.length;
      lo = Math.min(lo, sorted[0]); hi = Math.max(hi, sorted[n - 1]);
      const trim = n < 6 ? 0 : Math.max(1, Math.floor(n * .01));
      const a = sorted[trim];
      let b = sorted[n - 1 - trim];
      // 若连第 99 百分位也在急升，向内多看 1%。长时间为零的曲线仍要看清真正有活动的时段。
      if (n >= 100) {
        const edge = sorted[n - 1 - Math.floor(n * .02)];
        if (edge > 0 && b > edge * 2) b = edge;
      }
      if (!b && sorted[n - 1] > 0) {
        const first = sorted.findIndex(v => v > 0);
        b = sorted[n - 1 - Math.floor((n - first) * .01)];
      }
      if (n < 50 && sorted[n - 1] <= 3 * b) b = sorted[n - 1];
      const p90 = sorted[n - 1 - Math.floor(n / 10)];
      usual = Math.max(usual, p90 > 0 ? p90 : b);
      low = Math.min(low, a); high = Math.max(high, b);
    }
    if (!Number.isFinite(hi)) return { min: 0, max: 1 };
    if (opts.ceil != null || opts.unit === '%') return { min: lo, max: hi };
    // 连续尖峰能抬高第 99 百分位。普通图用实测最高判断九成读数是否挤在底部三分之一。
    if (usual > 0 && high > 3 * usual) high = usual * 1.12;
    else if (!opts.framePlot && usual > 0 && hi > 3 * usual) high = Math.min(high, usual * 1.35);
    const span = Math.max(high - (auto ? low : Math.min(0, low)), Math.abs(high) * .2, 1e-9);
    const upper = hi - high > span * .65, lower = (auto || lo < 0) && low - lo > span * .65;
    return { min: lower ? low - span * .06 : lo, max: upper ? high : hi, upper, lower };
  }

  // 连续段逐格保留：时刻、中位数、带子下沿和上沿、最低和最高、两极值时刻、首末样本时刻。
  function buckets(seg, toX, px, peak, framePlot) {
    const out = [];
    for (let i = 0; i < seg.length;) {
      const first = i, key = Math.floor(toX(seg[i][0]) / px);
      const values = [];
      let min = i, max = i;
      do {
        const v = seg[i][1];
        if (v < seg[min][1]) min = i;
        if (v > seg[max][1]) max = i;
        values.push(v);
        i++;
      } while (i < seg.length && seg[first] !== peak && seg[i] !== peak && Math.floor(toX(seg[i][0]) / px) === key);
      values.sort((a,b) => a - b);
      const n = values.length, mid = n >> 1, tail = !framePlot || n < 5 ? 0 : Math.max(1, Math.floor(n * .1));
      const median = n % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
      out.push([(seg[first][0] + seg[i-1][0]) / 2, median, values[tail], values[n-1-tail],
        values[0], values[n-1], seg[min][0], seg[max][0], seg[first][0], seg[i-1][0]]);
    }
    return out;
  }

  // 按实测时刻查格，即使同一像素有两段，也不会把断点两边混在一起。
  function rangeAt(bins, t) {
    let left = 0, right = bins.length;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (bins[mid][9] < t) left = mid + 1; else right = mid;
    }
    const b = bins[left];
    return b && b[8] <= t ? [b[4], b[5]] : null;
  }

  // 帧率图用格内常见范围，普通图用高低值。边界直连，缺口两边不互借读数。
  function ribbon(rows, x, y) {
    return polyline(rows.map(b => [x(b[0]), y(b[3])])) +
      polyline(rows.map(b => [x(b[0]), y(b[2])]).reverse(), false) + 'Z';
  }

  // 同图各线共用格宽，单独画时间轴的图也按这套判断。
  function sampling(parts, width, sc, framePlot, tiny) {
    const span = sc.max - sc.min;
    const px = framePlot ? (tiny ? 6 : 5) : 1;
    let keepDetail = !framePlot || !sc.upper && !sc.lower;
    for (const runs of parts) {
      let motion = 0, steps = 0, lo = Infinity, hi = -Infinity;
      for (const run of runs) {
        if (run.length > width * (framePlot ? 3 : 4.5)) {
          if (framePlot || tiny) return { px, keepDetail: false };
          keepDetail = false;
        }
        let last;
        for (const [, value] of run) {
          const v = framePlot || tiny ? value : Math.max(sc.min, Math.min(sc.max, value));
          if (last != null) { motion += Math.abs(v - last); steps++; }
          lo = Math.min(lo, v); hi = Math.max(hi, v);
          last = v;
        }
      }
      // 来回跳得又大又密才用三像素一格。断点两侧不相减，越界的部分靠标记显示，不计入图内路程。
      // 平均一步超过实测起伏的九分之一，且每七像素累计跳过一个图高。
      if (!framePlot && !tiny && motion > steps * (hi - lo) / 9 && motion > width * span / 7) {
        return { px: 3, keepDetail: false };
      }
      if (motion >= width * span * (framePlot ? .075 : .32)) keepDetail = false;
    }
    return { px, keepDetail };
  }

  // 图层只管实测线、波动带和极值。外层保留各页的时间轴、图例、点击和原始读数。
  function trace(runs, x, y, sc, { framePlot, px, color, area, straight, keepDetail, bins = [], marks = [] } = {}) {
    if (px == null && !framePlot && runs.length) {
      const width = x(runs.at(-1).at(-1)[0]) - x(runs[0][0][0]);
      ({ px, keepDetail } = sampling([runs], width, sc));
    }
    px ??= framePlot ? 5 : 1;
    let line = '', band = '', fill = '', dense = false;
    const dots = [];
    // 轴内最高点独占一格，避免被邻点的中位数吞掉。越界峰值另在真实时刻标数。
    let peak;
    if (!keepDetail) {
      for (const seg of runs) for (const p of seg) if ((!peak || p[1] > peak[1]) && (!framePlot || p[1] <= sc.max)) peak = p;
      if (peak?.[1] > sc.max) peak = null;
    }
    for (const seg of runs) {
      const width = x(seg.at(-1)[0]) - x(seg[0][0]);
      const tight = seg.length > 1 && (seg.length - 1) * (framePlot ? 1 : px) > width + .01;
      const grouped = tight && buckets(seg, x, px, peak, framePlot);
      if (grouped) for (const b of grouped) bins.push(b);
      const rows = grouped && !keepDetail ? grouped : seg;
      const points = [];
      for (const [t, v,,, min = v, max = v, atMin = t, atMax = t] of rows) {
        if (max > sc.max) marks.push({ x: x(atMax), v: max, color, up: true });
        if (min < sc.min) marks.push({ x: x(atMin), v: min, color, up: false });
      }
      if (rows !== seg) {
        dense = true;
        // 首尾一直画到真实采样点，避免相邻两段各空出半格。
        const a = seg[0][0], b = seg.at(-1)[0];
        if (a < rows[0][0]) rows.unshift([a, ...rows[0].slice(1)]);
        if (b > rows.at(-1)[0]) rows.push([b, ...rows.at(-1).slice(1)]);
        if (rows.some(r => r[2] < r[3])) band += ribbon(rows, x, y);
      }
      for (const [t, v] of rows) points.push([x(t), y(v)]);
      if (points.length === 1) { dots.push(points[0]); continue; }
      // 分过格的常规曲线一律直连。小时流量等稀疏原始点保留原图线形。
      const smooth = !framePlot && !straight && width > 3 * (seg.length - 1);
      const connect = smooth ? curve : polyline;
      const d = connect(points);
      line += d;
      if (area) fill += d + area(rows, points, connect) + 'Z';
    }
    return { line, fill, band, dots, dense, bins, marks };
  }

  // 按天或按周排的短图，仍由原图定位刻度、日期、末次读数和交互。
  function discrete(values, x, y, sc, options) {
    const runs = [];
    let run;
    values.forEach((v, i) => {
      if (!Number.isFinite(v)) { run = null; return; }
      if (!run) runs.push(run = []);
      run.push([i, v]);
    });
    return trace(runs, x, y, sc, { straight: true, px: 1, ...options });
  }

  const dotPath = dots => dots.map(([x,y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h.01`).join('');
  function extremes(marks, left, right, top, bottom, format, limit = right - left < 440 ? 3 : 5) {
    let svg = '';
    for (const up of [true, false]) {
      // 每边先取最差的一次，邻近的合并，标签旁留白。其余极值仍能逐格指读。
      const sorted = marks.filter(m => m.up === up).sort((a, b) => up ? b.v - a.v : a.v - b.v);
      const peak = sorted[0];
      if (!peak) continue;
      const slots = up && marks.some(m => !m.up) ? Math.ceil(limit / 2) : limit;
      const visible = [], separation = Math.max(18, (right - left) / 18);
      for (const m of sorted) {
        if (visible.some(p => Math.abs(m.x - p.x) < separation)) continue;
        visible.push(m);
        if (visible.length >= slots) break;
      }
      limit -= visible.length;
      const y = up ? top : bottom, sign = up ? -1 : 1;
      for (const m of visible) {
        svg += `<path data-extreme="${m.v}" d="M${m.x.toFixed(1)} ${y + sign * 5}l-2.4 ${-sign * 3.6}h4.8Z" fill="${m.color}" opacity="${m === peak ? 1 : .72}"/>`;
      }
      if (format) {
        const label = format(peak.v), end = peak.x > (left + right) / 2;
        const x = peak.x + (end ? -6 : 6);
        const width = label.length * 7.5 + 8;
        const bg = label.includes('FPS') ? `<rect x="${x - (end ? width - 4 : 4)}" y="${y + sign * 10 - 8}" width="${width}" height="17" fill="white" rx="4"/>` : '';
        svg += bg + `<text x="${x}" y="${y + sign * 10 + 4}"  text-anchor="${end ? 'end' : 'start'}" font-size="11.5" font-weight="600" fill="${peak.color}" stroke="white" stroke-width="3" paint-order="stroke">${esc(label)}</text>`;
      }
    }
    return svg;
  }


  // 默认找最近的点，按桶读时找当前桶内的第一个样本。
  function sampleAt(points, t, bucketSeconds, offset = 0, intervalStarts = false) {
    if (bucketSeconds) t = Math.floor((t - offset) / bucketSeconds) * bucketSeconds + offset;
    let lo = 0, hi = points.length - 1;
    if (hi < 0) return null;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid][0] < t) lo = mid; else hi = mid; }
    if (intervalStarts) return points[hi][0] <= t ? points[hi] : points[lo][0] <= t ? points[lo] : null;
    if (bucketSeconds) {
      const sample = points[lo][0] >= t ? points[lo] : points[hi];
      return sample[0] >= t && sample[0] < t + bucketSeconds ? sample : null;
    }
    return Math.abs(points[lo][0] - t) <= Math.abs(points[hi][0] - t) ? points[lo] : points[hi];
  }

  const el = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const date = at => {
    if (!at) return '';
    const s = dateFormat.format(new Date(at));
    const prefix = dateFormat.format(new Date(window.Live?.clock?.() ?? Date.now())).slice(0, 5);
    return s.startsWith(prefix) ? s.slice(5) : s;
  };
  const md = d => date(d);
  function gapRange(from, to, bucketSeconds) {
    const start = new Date(from * 1000), end = new Date(to * 1000);
    const startDay = md(start), endDay = md(end);
    const withSeconds = bucketSeconds > 0 && bucketSeconds < 60;
    const time = d => clock.format(d) + (withSeconds ? ':' + String(d.getUTCSeconds()).padStart(2, '0') : '');
    if (!withSeconds && Math.floor(from / 60) === Math.floor(to / 60)) {
      const length = to - from < 1 ? '不到 1 秒' : `约 ${Math.round(to - from)} 秒`;
      return `${startDay} ${time(start)}（${length}）`;
    }
    return `${startDay} ${time(start)}–${startDay === endDay ? '' : endDay + ' '}${time(end)}`;
  }
  function when(t, data) {
    const d = new Date(t * 1000), text = clock.format(d), span = data.t1 - data.t0;
    if (data.daily || span > 20 * 86400) return md(d);
    if (span > 36 * 3600) return `${md(d)} ${text}`;
    return !today(d) || dayKey.format(d) !== dayKey.format(new Date(data.t1 * 1000)) ? `${md(d)} ${text}` : text;
  }
  // 竖的刻度：24 小时内每 6 小时，几天内每天零点，更长每 15 天
  function timeTicks(t0, t1) {
    const span = t1 - t0, out = [];
    const step = span > 20 * 86400 ? 15 * 86400 : span > 36 * 3600 ? 86400 : 6 * 3600;
    for (let t = Math.ceil(t0 / 3600) * 3600; t <= t1; t += 3600) {
      const d = new Date(t * 1000), hour = Number(clock.format(d).slice(0, 2));
      if (step === 6 * 3600 ? hour % 6 : hour) continue;
      if (step > 86400 && Math.round((t - t0) / 86400) % 15) continue;
      out.push([t, hour ? clock.format(d) : md(d)]);
      if (step >= 86400) t += 23 * 3600;
    }
    return out;
  }

  const batchReadings = draw => (window.LiveUI?.chartReadings ?? (run => run()))(draw);

  // —— 同组可见的图一起指同一分钟；滑入视口时接上当前时刻 ——
  function sync() {
    const charts = new Map(), visible = new Set();
    let pointed = null, marked = null, said = '';
    const viewport = new IntersectionObserver(entries => {
      const entering = [];
      for (const { target, isIntersecting } of entries) {
        const c = charts.get(target);
        if (!c) continue;
        if (isIntersecting) { visible.add(c); if (c.time?.() !== pointed) entering.push(c); }
        else visible.delete(c);
      }
      if (entering.length) batchReadings(() => { for (const c of entering) c.point(pointed); });
    });
    const paint = t => {
      if (t === pointed) return;
      pointed = t;
      for (const c of visible) if (!c.surface || c.surface.isConnected) c.point(t);
    };
    const group = {
      add(c) {
        charts.set(c.surface ?? c, c);
        if (c.surface) viewport.observe(c.surface);
        else { visible.add(c); if (pointed != null) c.point(pointed); }
        if (marked != null) c.mark(marked, said);
      },
      remove(c) { if (c.surface) viewport.unobserve(c.surface); visible.delete(c); charts.delete(c.surface ?? c); },
      at: t => queuePoint(group, () => t, paint),
      fromPointer: read => queuePoint(group, read, paint),
      mark: (t, text = '') => { marked = t; said = text; for (const c of charts.values()) c.mark(t, text); },
    };
    return group;
  }

  const pointJobs = new Map();
  let pointFrame = 0, scrolled = false, pointerSource = null, pointerEvents = false;
  function schedulePoints() { if (!pointFrame) pointFrame = requestAnimationFrame(flushPoints); }
  function queuePoint(group, read, paint) { pointJobs.set(group, { read, paint }); schedulePoints(); }
  function clearPointer() { const source = pointerSource; pointerSource = null; source?.clear(); }
  function flushPoints() {
    if (scrolled && pointerSource) {
      const { plot, clientX, clientY } = pointerSource;
      if (!plot.contains(document.elementFromPoint(clientX, clientY))) clearPointer();
    }
    scrolled = false;
    pointFrame = 0;
    // 同一帧只取最后一个位置，先量所有绘图区，再一起改光标、文字和动画。
    const ready = Array.from(pointJobs.values(), ({ read, paint }) => [paint, read()]);
    pointJobs.clear();
    if (ready.length) batchReadings(() => { for (const [paint, time] of ready) paint(time); });
  }
  const reveals = new Map();
  function finishReveals() { for (const finish of reveals.values()) finish(false); }
  let visibility, printing = false;
  const moving = () => !printing && !document.hidden && document.documentElement.classList.contains('mo-on');
  function watchReveal(plot, finish) {
    if (!visibility) {
      const settle = () => {
        for (const [target, finish] of reveals) if (!moving() || !target.isConnected) finish(false);
      };
      visibility = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.intersectionRatio >= 0.3 && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0) reveals.get(entry.target)?.(moving());
      }, { threshold: 0.3 });
      new MutationObserver(settle).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      document.addEventListener('visibilitychange', settle);
      window.addEventListener('beforeprint', () => { printing = true; settle(); });
      window.addEventListener('afterprint', () => { printing = false; });
    }
    reveals.set(plot, finish);
    visibility.observe(plot);
  }

  function create(host, opts) {
    const id = `lc${++uid}`;
    const kind = opts.size || (opts.small ? 'small' : 'mid');
    const pad = SIZE[kind] || SIZE.mid;
    const palette = (opts.palette || []).concat(ORDER);
    const all = opts.lines.map((l, i) => ({ ...l, color: HUE[l.hue] || (l.hue && /^#|^rgb/.test(l.hue) ? l.hue : HUE[palette[i % palette.length]]) }));
    const tiny = kind === 'spark' || kind === 'ribbon';
    const hasHead = opts.head ?? !tiny;
    const formatValue = opts.formatValue ?? value;
    const knownGap = reason => /^(?:不适用|没有记录|这段时间没有读数|[\s\S]*(?:仅本人可见|只对本人开放))$/.test(reason);
    let view = { ids: opts.show || all.map((l) => l.id), title: opts.title, unit: opts.unit, axisUnit: opts.axisUnit, floor: opts.floor, ceil: opts.ceil, stack: !!opts.stack };
    const band = opts.band !== false;
    host.classList.add('chart', `chart--${kind}`);
    host.innerHTML = `${hasHead ? '<div class="chart__head"><span class="chart__name"></span><span class="chart__vals"></span></div>' : ''}
      <div class="chart__plot"><div class="chart__axis" aria-hidden="true"></div><p class="chart__wait"></p><span class="chart__flag" hidden></span><span class="chart__tip" hidden></span></div>`;
    const nameEl = host.querySelector('.chart__name');
    const valsEl = host.querySelector('.chart__vals');
    const plot = host.querySelector('.chart__plot');
    const axis = host.querySelector('.chart__axis');
    const wait = host.querySelector('.chart__wait');
    const tip = host.querySelector('.chart__tip');
    const flag = host.querySelector('.chart__flag');
    const svg = el('svg', { class: 'chart__svg', 'aria-hidden': 'true', 'pointer-events': 'none' });
    const curves = el('g', { class: 'chart__curves' });
    plot.prepend(svg);

    let payload = null, data = null, on = [], vals = {}, sharedEl = null, headKey = null;
    let gapNotes, drawnMode, gapHints = [], xTicks = [], touching = false;
    const textWidth = s => [...String(s ?? '')].reduce((n, c) => n + (/[一-鿿]/.test(c) ? 12 : 7), 0);
    function clearCoveredTicks() {
      for (const tick of xTicks) tick.el.classList.remove('is-covered');
    }
    function updateCoveredTicks(xx, label) {
      if (!xTicks.length) return;
      if (tip.hidden || tiny) { clearCoveredTicks(); return; }
      const plotRect = plot.getBoundingClientRect?.();
      const scale = plotRect?.width > 0 ? W / plotRect.width : 0;
      const tipRect = scale ? tip.getBoundingClientRect?.() : null;
      let tipLeft, tipRight, tipTop = 0, tipBottom = 0;
      const hasTipRect = Boolean(tipRect && tipRect.width > 0);
      if (hasTipRect) {
        tipLeft = (tipRect.left - plotRect.left) * scale;
        tipRight = (tipRect.right - plotRect.left) * scale;
        tipTop = (tipRect.top - plotRect.top) * scale;
        tipBottom = (tipRect.bottom - plotRect.top) * scale;
      } else {
        const estW = Math.min(Math.max(W - 16, 100), tip.offsetWidth || (textWidth(label) + 16));
        tipLeft = Math.max(0, Math.min(W - estW, xx - estW / 2));
        tipRight = tipLeft + estW;
      }
      const padX = 8;
      for (const tick of xTicks) {
        if (!tick.measured && scale) {
          const r = tick.el.getBoundingClientRect?.();
          if (r && r.width > 0) {
            tick.left = (r.left - plotRect.left) * scale;
            tick.right = (r.right - plotRect.left) * scale;
            tick.top = (r.top - plotRect.top) * scale;
            tick.bottom = (r.bottom - plotRect.top) * scale;
            tick.measured = true;
          }
        }
        const hOverlap = tick.left < tipRight + padX && tick.right > tipLeft - padX;
        const vOverlap = !(tick.measured && hasTipRect && tipRect.height > 0) || (tick.top < tipBottom && tick.bottom > tipTop);
        tick.el.classList.toggle('is-covered', hOverlap && vOverlap);
      }
    }
    const modeAt = t => window.LiveUI?.offline?.() ? 0 : Math.abs(Date.now() / 1000 - t) < 90 ? 2 : 1;
    let W = 0, H = 0, sc = null, unit = view.unit || '', hover = null, cursor = null, marked = null, markText = '', markEl = null;
    // 自然日图用每一天的中心放读数，边界放缺段。首尾两天也各占一整格。
    const x = (t) => pad.left + (t - data.t0 + (data.daily ? 43200 : 0)) / (data.t1 - data.t0 + (data.daily ? 86400 : 0)) * (W - pad.left);
    const y = (v) => {
      const top = pad.top + (sc.upper ? (tiny ? 10 : 17) : 0);
      const bottom = H - pad.bottom - (sc.lower ? (tiny ? 10 : 17) : 0);
      const c = Math.min(Math.max(v, sc.min), sc.max);
      return bottom - ((c - sc.min) / (sc.max - sc.min)) * (bottom - top);
    };

    // 头：一条线时名字用接口给的 label，几条时用 title、每条前面写自己的名字
    function heading(list) {
      if (!hasHead) return;
      const key = list.map((l) => l.id).join() + '|' + (view.title || '');
      if (key === headKey) return;
      headKey = key;
      const shown = list.length ? list : all.filter((l) => view.ids.includes(l.id)).slice(0, 1);
      nameEl.textContent = spaced(list.length === 1 && !view.title ? list[0].series?.label || list[0].label : view.title || shown[0]?.label || '').replace(/\s*[(（](?:次|次\/秒|次\/s|个|人|项|份|条|秒|分钟|小时|%|℃|W|V|A|kWh|度|ms|FPS|MHz|GHz|[GMKT]?B(?:\/s)?)[)）]\s*$/, '');
      nameEl.title = nameEl.textContent;
      valsEl.classList.remove('is-shared-gap');
      valsEl.innerHTML = shown.map((l) => `<span class="chart__val" data-line="${esc(l.id)}" style="--c:${l.color}"><i class="chart__key"></i>${shown.length > 1 ? `<span class="chart__label">${esc(l.label)}</span>` : ''}<b></b></span>`).join('')
        + (shown.length > 1 ? '<span class="chart__head-shared" hidden></span>' : '');
      vals = Object.fromEntries([...valsEl.querySelectorAll('.chart__val')].map((n) => [n.dataset.line, n.querySelector('b')]));
      sharedEl = shown.length > 1 ? valsEl.querySelector('.chart__head-shared') : null;
    }
    heading([]);

    // 叠起来画时：每条线的点换成“它加上它下面那几条”的和（同一时刻对齐），底是下面那条的和
    function stacked() {
      let below = new Map();
      return on.map((l) => {
        const pts = l.series.points.map(([t, v]) => [t, v == null || !Number.isFinite(v) ? null : v + (below.get(t) ?? 0)]);
        const base = new Map(below);
        below = new Map(pts.filter(([, v]) => v != null));
        return { l, pts, base };
      });
    }

    function draw() {
      svg.replaceChildren();
      curves.replaceChildren();
      gapNotes?.replaceChildren();
      gapHints = [];
      plot.removeAttribute('title');
      cursor = null;
      if (!data || W <= pad.left || H <= pad.top + pad.bottom) { axis.innerHTML = ''; xTicks = []; return; }
      const noteIntervals = [];
      drawnMode = modeAt(data.t1);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      const defs = el('defs');
      const clip = el('clipPath', { id: `${id}-plot` });
      const extra = data.daily ? 4 : 0;
      clip.append(el('rect', { x: pad.left, y: pad.top - extra, width: W - pad.left, height: H - pad.bottom - pad.top + 2 * extra })); defs.append(clip);
      svg.append(defs);
      const layers = view.stack ? stacked() : on.map((l) => ({ l, pts: l.series.points, base: null }));
      const parts = layers.map(({ l, pts }) => segments(pts, l));
      const session = opts.intervalStarts;
      const { framePlot } = payload;
      const dotRadius = framePlot && !session ? 2 : 3.5;
      const markerX = t => opts.insetEdgeDots ? Math.min(x(t), W - dotRadius - 1) : x(t);
      if (session) {
        const pattern = el('pattern', { id: `${id}-gap`, patternUnits: 'userSpaceOnUse', width: 8, height: 8 });
        pattern.append(el('rect', { width: 8, height: 8, fill: 'none' }),
          el('path', { d: 'M-2 2L2-2M0 8L8 0M6 10L10 6', stroke: 'rgba(100,99,91,.14)', 'stroke-width': 1 }));
        defs.append(pattern);
      }
      // 多线同一缺段共用底轨/淡灰块和说明，单独缺数只占自己的行；无画面空闲段留白并保留悬停说明。
      const spans = new Map(), height = H - pad.bottom - pad.top;
      const shortGapPx = 6;
      const maskAttr = {};
      if (session) {
        const dots = parts.flat().filter(run => run.length === 1);
        if (dots.length) {
          const bounds = { x: pad.left, y: pad.top, width: W - pad.left, height };
          const mask = el('mask', { ...bounds, id: `${id}-gap-mask`, maskUnits: 'userSpaceOnUse' });
          mask.append(el('rect', { ...bounds, fill: 'white' }));
          for (const [[t]] of dots) mask.append(el('rect', { ...bounds, x: x(t) - dotRadius, width: 2 * dotRadius, fill: 'black' }));
          defs.append(mask);
          maskAttr.mask = `url(#${id}-gap-mask)`;
        }
      }
      on.forEach((l, i) => {
        for (const gap of l.time.missingIntervals) {
          const key = JSON.stringify(gap);
          if (!spans.has(key)) spans.set(key, { gap, rows: [] });
          spans.get(key).rows.push(i);
        }
      });
      let namedGap = false;
      for (const { gap, rows } of spans.values()) {
        const [start, end, why, kind] = gap, reason = typeof why === 'string' ? why.trim() : '';
        const from = Math.max(start, data.t0), to = Math.min(end, data.t1);
        if (!(from < to)) continue;
        const shift = data.daily ? 43200 : 0, a = x(from-shift), b = x(to-shift), width = b - a, common = rows.length === on.length;
        const laneHeight = common ? height : Math.min(18, height / on.length);
        const step = on[rows[0]].time.bucketSeconds;
        const label = kind ? spanText(gap, step) : reason || GAP_LABEL;
        const prefix = common ? '' : rows.map(i => on[i].label).join('、') + '：';
        const range = data.daily ? [when(from, data), ...(to - from > 86400 ? [when(to - 1, data)] : [])].join(' 至 ') : gapRange(from, to, step);
        const detail = prefix + (kind ? label : `${range} ${label}`);
        if (!session) gapHints.push({ a, b, detail, kind });
        let fits = false;
        const idleBlank = !session && kind === 'frame_idle';
        const railOnly = !session && !idleBlank && (width < shortGapPx || (tiny && (framePlot || !common)) || (framePlot && !common));
        if (!idleBlank) {
          for (const i of common || railOnly ? [0] : rows) {
            const top = pad.top + i * laneHeight;
            const group = el('g', {
              class: 'chart__gap',
              ...(!common && !railOnly ? { 'data-line': on[i].id } : {}),
              ...(!session ? { 'data-gap-style': railOnly ? 'rail' : 'block' } : {}),
            });
            if (session) {
              group.append(el('rect', { x: a, y: top, width, ...maskAttr, height: laneHeight, fill: `url(#${id}-gap)` }));
            } else if (railOnly) {
              const railH = tiny ? 2 : 3;
              const railW = tiny ? Math.max(width, .5) : Math.max(width, 1);
              group.append(el('rect', {
                x: Math.min(a, W - railW), y: H - pad.bottom - railH, width: railW, height: railH,
                fill: tiny ? 'rgba(100,99,91,.18)' : 'rgba(100,99,91,.28)',
              }));
            } else {
              group.append(el('rect', {
                x: Math.min(a, W - 1), y: top, width: Math.max(width, 1), height: laneHeight,
                fill: 'rgba(100,99,91,.06)',
              }));
            }
            svg.append(group);
            if (tiny || railOnly || width <= 38 || !common || (namedGap && label.includes(GAP_LABEL))) continue;
            const text = el('text', { x: (a + b) / 2, y: top + laneHeight / 2 + (session ? 0 : 4), fill: '#837f78', 'font-size': width < 50 ? 10 : 12, 'text-anchor': 'middle' });
            text.textContent = kind ? spanLabel(kind) : label;
            group.append(text);
            fits = text.getComputedTextLength() + 12 <= width;
            if (!fits) text.remove();
            else if (text.textContent.includes(GAP_LABEL)) namedGap = true;
          }
        }
        if (tiny || session) continue;
        if (opts.onGapNotes && !kind && reason) { noteIntervals.push([from, to, reason]); continue; }
        const note = document.createElement('p');
        note.className = 'chart__gap-note';
        note.style.cssText = fits || !reason || namedGap && label === GAP_LABEL ? 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'
          : 'margin:4px 0 0;font-size:12px;color:#68665f;overflow-wrap:anywhere';
        note.textContent = detail;
        gapNotes ??= host.appendChild(document.createElement('div'));
        gapNotes.append(note);
      }
      opts.onGapNotes?.(noteIntervals);
      if (opts.glow) {
        const blur = el('filter', { id: `${id}-blur`, x: '-5%', y: '-40%', width: '110%', height: '180%' });
        blur.append(el('feGaussianBlur', { stdDeviation: '5' }));
        defs.append(blur);
      }

      // 横线（很淡）+ 坐标字（HTML，叠在图上）
      const grid = el('g', { class: 'chart__grid' });
      const labels = [], xSpecs = [];
      if (!tiny) {
        const ys = kind === 'hero' ? [sc.ticks[0], sc.ticks.at(-1)] : sc.ticks;
        for (const v of sc.ticks) {
          const yy = Math.round(y(v)) + .5;
          grid.append(el('line', { x1: pad.left, x2: W, y1: yy, y2: yy, class: v === sc.ticks[0] ? 'is-base' : '' }));
        }
        if (data.hasValues) for (const v of [...new Set(ys)]) labels.push(`<span class="chart__y" style="top:${y(v).toFixed(1)}px;width:${pad.left - 10}px">${esc(view.axisUnit === '' ? trim(v, 2) : v === 0 && unit !== 'GB' ? '0' : formatValue(v, unit))}</span>`);
        const freshEnd = !data.daily && drawnMode === 2 && today(new Date(data.t1 * 1000));
        const endText = freshEnd && on.some((l) => !l.series.stale && l.series.state !== 'stale' && l.series.points.at(-1)?.[1] != null && Math.abs(l.series.points.at(-1)[0] - data.t1) < 60) ? '现在' : when(data.t1, data);
        const endWidth = textWidth(endText) + 14;
        const startText = (data.daily || opts.showStartDate) && data.t1 - data.t0 > 36 * 3600 ? md(new Date(data.t0 * 1000)) : '';
        const startWidth = startText ? startText.length * 7 + 10 : 6;
        const first = data.daily ? Math.max(pad.left, x(data.t0) - startWidth / 2) : pad.left;
        const last = data.daily ? Math.max(0, W - x(data.t1) - endWidth / 2) : 0;
        let ticks = timeTicks(data.t0, data.t1).filter(([t, text]) => {
          const xx = x(t), half = textWidth(text) / 2;
          return xx - half >= first + startWidth && xx + half <= W - last - (kind === 'hero' ? endWidth : 6);
        });
        let prevRight = -Infinity;
        ticks = ticks.filter(([t, text]) => {
          const xx = Math.round(x(t)) + .5, half = textWidth(text) / 2;
          if (xx - half < prevRight + 8) return false;
          prevRight = xx + half;
          return true;
        });
        if (kind === 'hero' && ticks.length > 4) ticks = ticks.filter((_, i) => i % Math.ceil(ticks.length / 4) === 0);
        for (const [t, text] of ticks) {
          const xx = Math.round(x(t)) + .5;
          const half = textWidth(text) / 2;
          grid.append(el('line', { x1: xx, x2: xx, y1: pad.top - 4, y2: H - pad.bottom, class: 'is-time' }));
          labels.push(`<span class="chart__x" style="left:${xx}px">${esc(text)}</span>`);
          xSpecs.push({ left: xx - half, right: xx + half });
        }
        if (startText) {
          const tw = textWidth(startText);
          labels.push(`<span class="chart__x is-now" style="left:${first}px">${esc(startText)}</span>`);
          xSpecs.push({ left: first, right: first + tw });
        }
        if (kind === 'hero') {
          const tw = textWidth(endText);
          labels.push(`<span class="chart__x is-now" style="right:${last}px">${esc(endText)}</span>`);
          xSpecs.push({ left: W - last - tw, right: W - last });
        }
      }
      axis.innerHTML = labels.join('');
      xTicks = Array.from(axis.querySelectorAll?.('.chart__x') || [], (node, i) => ({
        el: node, left: xSpecs[i]?.left ?? 0, right: xSpecs[i]?.right ?? 0, measured: false,
      }));
      markEl = el('g', { class: 'chart__mark' });
      svg.append(grid, markEl);
      mark(marked, markText);
      svg.append(curves);

      const bottom = H - pad.bottom;
      const marks = [];
      const primary = on.findIndex(l => l.primary);
      const { px, keepDetail } = sampling(parts, W - pad.left, sc, framePlot, tiny);
      let previous = new Map();
      layers.forEach(({ l, pts, base }, li) => {
        const grad = el('linearGradient', { id: `${id}-${l.id}`, x1: 0, y1: 0, x2: 0, y2: 1 });
        grad.innerHTML = view.stack
          ? `<stop offset="0" stop-color="${l.color}" stop-opacity=".32"/><stop offset="1" stop-color="${l.color}" stop-opacity=".14"/>`
          : `<stop offset="0" stop-color="${l.color}" stop-opacity="${kind === 'ribbon' ? .42 : kind === 'spark' ? .16 : .22}"/><stop offset="${kind === 'ribbon' ? 1 : .85}" stop-color="${l.color}" stop-opacity="${kind === 'ribbon' ? .06 : 0}"/>`;
        defs.append(grad);
        const outline = new Map(), muted = !view.stack && on.length > 2 && (primary >= 0 ? li !== primary : li >= 2);
        const traceData = trace(parts[li], x, y, sc, { color: l.color, marks, keepDetail, px, framePlot, straight: tiny && !framePlot,
          area(rows, p, connect) {
            if (!base) return `L${p.at(-1)[0].toFixed(1)},${bottom}L${p[0][0].toFixed(1)},${bottom}`;
            const under = rows.map(([t, v,,,,,,,first = t]) => {
              outline.set(t, v);
              return [x(t), y(previous.get(t) ?? base.get(first) ?? 0)];
            }).reverse();
            return connect(under, false);
          }
        });
        previous = outline;
        const { line, fill: area, band: bandPath, dots, dense } = traceData;
        // 叠图的轮廓用累计值，指读的高低仍是该分项自身的实测。
        l.bins = base && traceData.bins.length ? segments(l.series.points, l).flatMap(run => buckets(run, x, px)) : traceData.bins;
        let clipId = `${id}-plot`;
        if (l.series.chart_window && (l.time.t0 > data.t0 || l.time.t1 < data.t1)) {
          clipId += `-${li}`;
          const left = Math.max(pad.left, x(l.time.t0)), right = Math.min(W, x(l.time.t1));
          const clip = el('clipPath', { id: clipId });
          clip.append(el('rect', { x: left, y: pad.top, width: Math.max(0, right - left), height: H - pad.bottom - pad.top }));
          defs.append(clip);
        }
        const g = el('g', { class: 'chart__line', 'clip-path': `url(#${clipId})`, style: `--c:${l.color}` });
        g.append(el('path', { d: area, fill: `url(#${id}-${l.id})`, class: 'chart__area' }));
        if (band && bandPath && !view.stack) g.append(el('path', { d: bandPath, class: 'chart__band' }));
        if (opts.glow) g.append(el('path', { d: line, class: 'chart__halo', filter: `url(#${id}-blur)` }));
        const style = framePlot && !session
          ? (tiny ? 'stroke-width:1.25' : muted ? 'stroke-width:1.2;opacity:.82' : 'stroke-width:1.55')
          : (muted ? 'stroke-width:1.15;opacity:.58' : framePlot ? (dense ? 'stroke-width:1.65' : '') :
            tiny ? 'stroke-width:1.15' : 'stroke-width:1.5');
        g.append(el('path', { d: line, class: 'chart__stroke', style }));
        const isolatedR = tiny ? 1.5 : dense ? 1.8 : dotRadius;
        const dotOpacity = framePlot && !session && muted ? { opacity: '.88' } : {};
        for (const [cx,cy] of dots) g.append(el('circle', { class: 'chart__dot', r: isolatedR, cx: opts.insetEdgeDots ? Math.min(cx, W - dotRadius - 1) : cx, cy, fill: l.color, ...dotOpacity }));
        const last = pts.at(-1), lastRun = parts[li].at(-1);
        const edgeDot = (opts.showEdgeDot || opts.edgeDotLines?.includes(l.id)) && last && lastRun?.at(-1)?.[0] === last[0] &&
          last[0] >= l.time.t0 && last[0] <= l.time.t1 && Number.isFinite(last[1]);
        const dot = last && lastRun?.at(-1)?.[0] === last[0] && Number.isFinite(last[1]) && (tiny || lastRun.length !== 1 || edgeDot)
          ? el('circle', { class: 'chart__now', r: tiny ? 2 : framePlot && !session ? 2.5 : dotRadius, cx: markerX(last[0]).toFixed(1), cy: y(last[1]).toFixed(1) }) : null;
        if (dot && !edgeDot) g.append(dot);
        curves.append(g);
        if (edgeDot) {
          const markers = el('g', { class: 'chart__line', style: `--c:${l.color}` });
          markers.append(dot); curves.append(markers);
        }
      });

      if (marks.length) curves.insertAdjacentHTML('beforeend', extremes(marks, pad.left, W, y(sc.max), y(sc.min),
        !framePlot || W - pad.left > 105 ? v => formatValue(v, unit) : null));

      // 指着的那一分钟：细竖线 + 每条线上一颗同色小灯
      cursor = el('g', { class: 'chart__cursor' });
      cursor.append(el('line', { y1: pad.top - 6, y2: H - pad.bottom }));
      for (const l of on) cursor.append(el('circle', { r: tiny ? 3 : 4.5, 'data-line': l.id, style: `--c:${l.color}` }));
      svg.append(cursor);
      point(hover);
    }
    const gapAt = (l, t) => l.time.missingIntervals?.find(([from, to]) => from <= t && t < to);
    const sample = (l, t) => {
      const { t0, t1, bucketSeconds, offset } = l.time;
      if (l.series.chart_window && (t < t0 || t > t1) || gapAt(l, t)) return null;
      const raw = l.series.read_points;
      if (raw?.values) {
        const bucket = bucketSeconds ? Math.floor((t - offset) / bucketSeconds) * bucketSeconds + offset : t;
        const i = bucketSeconds ? Math.max(0, Math.ceil((bucket - raw.start) / raw.step))
          : Math.max(0, Math.min(raw.values.length - 1, Math.ceil((t - raw.start) / raw.step - .5)));
        const at = raw.start + i * raw.step;
        return i < raw.values.length && (!bucketSeconds || at < bucket + bucketSeconds) ? [at, raw.values[i]] : null;
      }
      return sampleAt(raw?.points || l.series.points, t, bucketSeconds, offset, opts.intervalStarts);
    };
    // 头上的数：平时是最后一分钟，指着时是那一分钟
    function headHtml(node, next) {
      if (opts.headValue) window.LiveUI.html(node, next, false);
      else if (node.innerHTML !== next) node.innerHTML = next;
    }
    function clearSharedGap() {
      if (hasHead) valsEl.classList.remove('is-shared-gap');
      if (sharedEl) {
        sharedEl.hidden = true;
        if (sharedEl._html !== undefined || sharedEl.textContent !== '') { delete sharedEl._html; sharedEl.textContent = ''; }
      }
      for (const b of Object.values(vals)) if (b) b.hidden = false;
    }
    function noReadout(t) {
      clearSharedGap();
      if (opts.headValue) for (const [id, node] of Object.entries(vals)) {
        const custom = opts.headValue(id, null, t);
        if (custom != null) headHtml(node, custom);
      }
      opts.onRead?.([], t);
    }
    function readout(t, samples) {
      const out = [], entries = [];
      for (const [i, l] of on.entries()) {
        const p = t == null ? l.series.points.findLast(q => Number.isFinite(q[1]))
          : samples ? samples[i] : sample(l, t);
        const v = p && p[1] != null && Number.isFinite(p[1]) ? p[1] : null;
        const unavailable = window.LiveUI.fieldText(l.series.gap || l.series.reason);
        const gap = t != null && v == null && gapAt(l, t);
        // 指读用原始点，缩过的线只管画图。原始格缺数时也按指到的时刻判断。
        const beforeLogin = t != null && v == null && (gap ? gap[3] === 'pre_login' :
          l.time.t0 <= t && t < l.time.t1 && l.time.preLoginSpans?.some(([a, b]) => a <= t && t < b));
        const reason = beforeLogin ? spanLabel('pre_login') : t != null && v == null && (gap?.[3] ? spanText(gap, l.time.bucketSeconds) : gap?.[2] ||
          (gap && l.time.bucketSeconds && Number.isFinite(sampleAt(l.series.points, t, l.time.bucketSeconds, l.time.offset)?.[1]) && '这段没记录') ||
          (unavailable && !l.series.points.some(([, value]) => Number.isFinite(value)) && unavailable));
        const missing = l.time.bucketSeconds >= 86400 ? '这一天没采到' : l.time.bucketSeconds >= 3600 ? '这一小时没采到' : l.time.bucketSeconds === 180 ? '这 3 分钟没采到' : '这一分钟没采到';
        const text = formatValue(v, view.unit || l.series.unit) || (window.LiveUI?.offline?.() ? '' : reason || (t != null ? (l.time.bucketSeconds ? missing : '这一刻没记录') : knownGap(unavailable) ? unavailable : window.LiveUI.collectionText('', l.series)));
        const row = { id: l.id, label: l.label, value: v, unit: view.unit || l.series.unit, text, at: v == null ? null : p[0], ...(reason ? { reason } : {}) };
        out.push(row);
        const node = vals[l.id];
        const custom = node ? opts.headValue?.(l.id, row, t) : null;
        const gapMarkup = v == null && custom == null
          ? (t == null && !['warming', 'computing'].includes(l.series.state || l.series.q) && window.LiveUI.isWait(text)
            ? window.LiveUI.waitMissingHtml(payload?.nextAt, unavailable, window.LiveUI.isAgain(text))
            : window.LiveUI.waitText(text, { nextAt: payload?.nextAt }))
          : null;
        entries.push({ row, node, custom, gapMarkup });
      }
      const sharedGap = hasHead && sharedEl && entries.length > 1 &&
        entries.every(e => e.row.value == null && e.custom == null && e.row.text &&
          e.row.text === entries[0].row.text && e.gapMarkup === entries[0].gapMarkup);
      if (sharedGap) {
        valsEl.classList.add('is-shared-gap');
        for (const { node } of entries) {
          if (!node) continue;
          node.hidden = true;
          if (node._html !== undefined || node.textContent !== '') { delete node._html; node.textContent = ''; }
          if (node.style.fontSize) node.style.cssText = '';
        }
        sharedEl.hidden = false;
        headHtml(sharedEl, entries[0].gapMarkup);
      } else {
        clearSharedGap();
        for (const { row, node, custom, gapMarkup } of entries) {
          if (!node) continue;
          if (custom != null) headHtml(node, custom);
          else if (row.value == null) headHtml(node, gapMarkup);
          else if (node._html !== undefined || node.textContent !== row.text) { delete node._html; node.textContent = row.text; }
          if (!!node.style.fontSize !== (row.value == null)) node.style.cssText = row.value == null ? 'font-size:13.5px;font-weight:400;color:var(--muted)' : '';
        }
      }
      opts.onRead?.(out, t);
    }

    function point(t) {
      if (data?.daily && t != null) t = Math.floor((t + 28800) / 86400) * 86400 - 28800;
      hover = t;
      const off = !cursor || !data || t == null || t < data.t0 || t > data.t1;
      host.classList.toggle('is-pointing', !off);
      if (off) {
        tip.hidden = true;
        clearCoveredTicks();
        cursor?.classList.remove('is-on');
        plot.removeAttribute('title');
        if (data && t == null) readout(null); else noReadout(t);
        return;
      }
      const xx = Math.round(x(t)) + .5;
      const pos = x(t);
      const hint = gapHints.filter(g => g.kind === 'pre_login' || g.kind === 'frame_idle' || g.kind === 'frame_unmeasured' ? g.a <= pos && pos < g.b : g.a - 1 <= pos && pos <= g.b + 1)
        .map(g => g.a <= pos && pos < g.b ? g.detail : '附近空档 · ' + g.detail).join('\n');
      if (plot.title !== hint) plot.title = hint;
      const rule = cursor.firstElementChild;
      const translateRule = `translateX(${xx}px)`;
      if (rule.style.transform !== translateRule) rule.style.transform = translateRule;
      const samples = on.map(l => sample(l, t));
      const ranges = [];
      if (pointerSource === source || touching) on.forEach((l,i) => {
        const p = samples[i], range = Number.isFinite(p?.[1]) && rangeAt(l.bins, p[0]);
        if (range && range[0] !== range[1]) ranges.push((on.length > 1 ? l.label + ' ' : '') +
          range.map(v => formatValue(v, view.unit || l.series.unit)).join(' – '));
      });
      let below = 0;
      for (const [i, l] of on.entries()) {
        const dot = cursor.children[i + 1], p = samples[i];
        const ok = p && p[1] != null && Number.isFinite(p[1]);
        const display = ok ? '' : 'none';
        if (dot.style.display !== display) dot.style.display = display;
        if (ok) {
          let at = l.time.bucketSeconds ? Math.max(p[0], data.t0, l.time.t0) : p[0];
          for (const [from, to] of l.time.missingIntervals) {
            if (from > at) break;
            if (at < to) at = to;
          }
          const cx = x(at).toFixed(1), cy = y(p[1] + (view.stack ? below : 0)).toFixed(1);
          const translateDot = `translate(${Number(cx)}px, ${Number(cy)}px)`;
          if (dot.style.transform !== translateDot) dot.style.transform = translateDot;
        }
        below = ok ? below + p[1] : 0;
      }
      if (!cursor.classList.contains('is-on')) cursor.classList.add('is-on');
      tip.hidden = tiny && !ranges.length;
      if (!tip.hidden) {
        const label = [when(samples[0]?.[0] ?? t, data), ...ranges].join(' · ');
        if (tip.textContent !== label) tip.textContent = label;
        tip.style.maxWidth = Math.max(W - 16, 100) + 'px';
        tip.style.whiteSpace = 'normal';
        tip.style.height = 'auto';
        tip.style.width = 'max-content';
        tip.style.borderRadius = '5px';
        tip.style.bottom = tiny ? '100%' : '';
        tip.style.translate = `clamp(${-xx}px, -50%, calc(${W - xx}px - 100%)) 0`;
        tip.style.transform = `translateX(${xx}px)`;
      }
      readout(t, samples);
      updateCoveredTicks(xx, tip.textContent);
    }

    // 一刻：半透明粉色竖带（前后 10 分钟），大图顶上一颗小药丸写一句；跨度超过 8 天的图不画
    function mark(t, text = '') {
      marked = t;
      markText = text;
      flag.hidden = true;
      if (!markEl) return;
      markEl.replaceChildren();
      if (t == null || !data || t < data.t0 || t > data.t1 || data.t1 - data.t0 > 8 * 86400) return;
      const a = x(Math.max(t - 600, data.t0)), b = x(Math.min(t + 600, data.t1)), xx = Math.round(x(t)) + .5;
      markEl.append(el('rect', { x: a.toFixed(1), y: pad.top - 6, width: Math.max(b - a, 3).toFixed(1), height: H - pad.bottom - pad.top + 6, rx: 3 }));
      markEl.append(el('line', { x1: xx, x2: xx, y1: pad.top - 6, y2: H - pad.bottom }));
      if (text && kind === 'hero') {
        flag.textContent = text;
        flag.hidden = false;
        flag.style.left = `${Math.min(Math.max(xx, pad.left + 50), W - 50)}px`;
      }
    }

    const chip = tiny && host.closest('.vz-chip-cell');
    const surface = chip || plot;
    const source = { plot: surface, clear: () => send(() => null) };
    const send = read => opts.sync ? opts.sync.fromPointer(read) : queuePoint(source, read, t => { if (hover !== t) point(t); });
    if (!pointerEvents) {
      pointerEvents = true;
      window.addEventListener('pointermove', e => { if (pointerSource && e.pointerType === 'mouse' && !pointerSource.plot.contains(e.target)) clearPointer(); }, true);
      window.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget) clearPointer(); });
      window.addEventListener('scroll', () => { if (pointerSource) { scrolled = true; schedulePoints(); } }, { capture: true, passive: true });
      window.addEventListener('blur', clearPointer);
      document.addEventListener('visibilitychange', () => { if (document.hidden) clearPointer(); });
    }
    const atPointer = (e) => {
      if (!data) return;
      touching = e.pointerType !== 'mouse';
      if (pointerSource && pointerSource !== source) clearPointer();
      if (chip && e.pointerType === 'mouse' && pointerSource !== source) source.hit = plot.getBoundingClientRect();
      pointerSource = e.pointerType === 'mouse' ? source : null;
      if (pointerSource) { source.clientX = e.clientX; source.clientY = e.clientY; }
      const clientX = e.clientX, offset = e.target === plot ? e.offsetX : null;
      send(() => {
        if (!data || W <= pad.left || !plot.isConnected) return null;
        let local = offset;
        if (local == null) {
          const r = svg.getBoundingClientRect();
          if (!r.width) return null;
          local = (clientX - r.left) * W / r.width;
        }
        const px = Math.min(Math.max(local - pad.left, 0), W - pad.left);
        if (payload.exact_buckets && px >= W - pad.left - 1) return data.t1;
        if (payload.exact_buckets && px <= 1) return data.t0;
        if (data.daily) return Math.min(data.t1, data.t0 + Math.floor(px / (W - pad.left) * data.days) * 86400);
        const at = data.t0 + (px / (W - pad.left)) * (data.t1 - data.t0);
        return opts.intervalStarts ? at : Math.round(at);
      });
    };
    window.LiveUI.pointing(plot, atPointer, () => {
      touching = false;
      if (pointerSource !== source) source.clear();
      else if (!chip) clearPointer();
    });
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || (!plot.contains(e.target) && pointerSource !== source)) return;
      plot.setPointerCapture(e.pointerId);
      atPointer(e);
    });
    if (chip) {
      let press, dragged = false;
      chip.addEventListener('pointerdown', e => { press = e.button === 0 ? [e.clientX, e.clientY] : null; dragged = false; });
      chip.addEventListener('pointercancel', () => { press = null; dragged = false; });
      chip.addEventListener('pointermove', e => {
        if (press && e.buttons & 1) dragged ||= Math.hypot(e.clientX - press[0], e.clientY - press[1]) * (window.visualViewport?.scale || 1) > 6;
        // 指读文字换行时小图会下移，鼠标仍在原绘图区内就继续读。
        if (e.pointerType !== 'mouse' || pointerSource !== source || plot.contains(e.target)) return;
        const { left, top, right, bottom } = source.hit;
        if (e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) atPointer(e);
        else clearPointer();
      });
      chip.addEventListener('pointerleave', () => { if (pointerSource === source) clearPointer(); });
      chip.addEventListener('click', e => {
        if (e.detail && dragged) { e.preventDefault(); e.stopPropagation(); }
        press = null; dragged = false;
      });
    }
    const me = { point, mark, time: () => hover, surface: host.closest('.grp__fig,.vz-chip-cell,.vz-weave__row') || host };
    opts.sync?.add(me);

    function measure(w = plot.clientWidth, h = plot.clientHeight) {
      if (w === W && h === H) return;
      W = w; H = h;
      draw();
    }
    const resize = new ResizeObserver(() => measure());
    resize.observe(plot);

    function empty(text, nextAt) {
      drawBatch?.delete(plot);
      data = null;
      markEl = null;
      on = [];
      svg.replaceChildren();
      axis.innerHTML = '';
      xTicks = [];
      clearSharedGap();
      gapNotes?.replaceChildren();
      plot.removeAttribute('title');
      opts.onGapNotes?.([]);
      flag.hidden = true;
      cursor = null;
      const U = window.LiveUI, W = window.LiveWait, off = U?.offline?.();
      wait.innerHTML = tiny ? '' : off ? U.offlineCardText() : U.waitText(text, { nextAt });
      const token = U.isWait(text) ? text.trim() : W.tailWait.exec(String(text ?? '').trim())?.[2];
      wait.hidden = false;
      host.classList.add('is-empty');
      const valEntries = Object.entries(vals);
      const singleName = valEntries.length === 1 && nameEl?.textContent?.trim();
      for (const [id, b] of valEntries) {
        const lineLabel = all.find(l => l.id === id)?.label;
        headHtml(b, !off && token ? U.waitCell(token, singleName && lineLabel === singleName ? '' : lineLabel) : '');
        b.style.cssText = '';
      }
      noReadout(null);
    }
    empty(window.LiveUI.waitWord);

    function render(fade, afterDraw) {
      const byId = new Map((payload?.series || []).map((s) => [s.id, s]));
      const next = all.filter((l) => view.ids.includes(l.id) && byId.has(l.id)).map((l) => ({ ...l, series: byId.get(l.id) }));
      if (!next.length && payload?.missing_intervals?.length && Date.parse(payload.from) < Date.parse(payload.to)) {
        const line = all.find(l => view.ids.includes(l.id));
        if (line) next.push({ ...line, series: { id: line.id, label: line.label, points: [] } });
      }
      heading(next);
      if (!next.length) {
        const U = window.LiveUI, text = U.collectionText('', payload), reason = U.fieldText(payload?.gap || payload?.reason);
        empty(knownGap(reason) ? reason : payload && U.isWait(text) && !['warming', 'computing'].includes(payload.state || payload.q)
          ? U.waitMissing(payload.nextAt, reason, U.isAgain(text)) : text, payload?.nextAt);
        return false;
      }
      let lo = Infinity, hi = -Infinity;
      const values = [];
      if (view.stack) {
        const tot = new Map();
        for (const l of next) for (const [t, v] of l.series.points) if (v != null && Number.isFinite(v)) tot.set(t, (tot.get(t) || 0) + v);
        for (const v of tot.values()) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (tot.size) lo = Math.min(lo, 0);
        values.push([...tot.values()]);
      } else for (const l of next) {
        const row = [];
        for (const [, v] of l.series.points) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); row.push(v); }
        values.push(row);
      }
      wait.classList.toggle('fog__text', !window.LiveUI?.offline?.() && next.some((l) => l.series.state === 'computing'));
      const hasValues = Number.isFinite(lo);
      if (!hasValues) {
        const allIdle = payload.framePlot && !payload.missing_intervals?.length &&
          !next.some(({ series: s }) => s.chart_window?.missing_intervals?.length) &&
          !payload.confirmed_off_spans?.length && !payload.sleep_spans?.length &&
          !payload.frame_unmeasured_spans?.length;
        if (!allIdle && next.some(({ series: s }) =>
          Date.parse(s.chart_window?.from ?? s.from ?? payload.from) < Date.parse(s.chart_window?.to ?? s.to ?? payload.to)
          && (s.chart_window?.missing_intervals?.length || payload.missing_intervals?.length ||
            !['warming', 'computing'].includes(s.state || s.q || payload.state || payload.q) &&
            !/不适用|仅本人可见|只对本人开放/.test(s.reason)))) { lo = 0; hi = 1; }
        else { empty([...new Set(next.map((l) => l.series.reason).filter(Boolean))].join('；') || (next.some((l) => l.series.state === 'computing') ? window.LiveUI.waitWord : allIdle ? (payload.emptyText || '近 24 小时未打游戏，无有效前台帧率样本') : '这段时间没有读数'), payload?.nextAt); return true; }
      }
      unit = view.unit || next[0].series.unit;
      const span = next[0].series.from ? next[0].series : payload;
      const readWindow = (frame, timing) => ({ t0: Date.parse(frame.from) / 1000, t1: Date.parse(frame.to) / 1000,
        bucketSeconds: Number.isFinite(timing.bucket_seconds) && timing.bucket_seconds > 0 ? timing.bucket_seconds : 0,
        offset: timing.bucket_offset_seconds ?? 0, missingIntervals: Array.isArray(timing.missing_intervals) ? timing.missing_intervals : [],
        preLoginSpans: timing.pre_login_spans,
        frameIdleSpans: timing.frame_idle_spans, frameUnmeasuredSpans: timing.frame_unmeasured_spans,
        offSpans: [...(timing.confirmed_off_spans ?? []).map(([a, b]) => [a, b, '', 'off']),
          ...(timing.sleep_spans ?? []).map(([a, b]) => [a, b, '', 'sleep'])] });
      data = { ...readWindow(span, payload), hasValues };
      on = next.map(l => {
        const own = l.series.chart_window, time = own ? readWindow({ ...span, ...own }, { ...payload, ...own }) : { ...data };
        time.missingIntervals = gapsFor(l.series.points, time, l.series.reason);
        return { ...l, time };
      });
      const durations = on.filter(l => l.series.from && l.series.chart_window).map(l => l.time);
      if (durations.length) { data.t0 = Math.min(...durations.map(t => t.t0)); data.t1 = Math.max(...durations.map(t => t.t1)); }
      data.daily = next.every(l => l.series.chart_window?.calendar_days);
      if (data.daily) data.days = (data.t1 - data.t0) / 86400 + 1;
      const total = byId.get('total');
      if (total?.points && data.bucketSeconds === 3600 && unit === '批' && view.ceil == null && !view.stack) {
        const totalSpan = total.from ? total : payload;
        if (Date.parse(totalSpan.from) / 1000 === data.t0 && Date.parse(totalSpan.to) / 1000 === data.t1) {
          const firstHour = Math.floor(data.t0 / 3600) * 3600;
          for (const [t, v] of total.points) {
            if (t >= firstHour && t <= data.t1 && Number.isFinite(v)) hi = Math.max(hi, v);
          }
        }
      }
      const scaleOpts = { framePlot: payload.framePlot, floor: view.floor, ceil: view.ceil, unit, labelled: !tiny, lines: pad.lines || 2 };
      const range = hasValues && view.ceil == null && unit !== '%' && unit !== '批' ? limits(values, scaleOpts) : {};
      sc = scale(range.lower ? range.min : lo, range.upper ? range.max : hi, scaleOpts);
      sc.upper = hi > sc.max;
      sc.lower = lo < sc.min;
      wait.hidden = true;
      host.classList.remove('is-empty');
      const finish = (w, h, fade) => {
        W = 0;
        measure(w, h);
        if (!W || !H || hover != null && (hover < data.t0 || hover > data.t1)) readout(hover);
        if (fade) fadeIn();
        afterDraw?.();
      };
      if (drawBatch) {
        if (!resizeJobs.has(plot)) {
          resize.disconnect();
          resizeJobs.set(plot, measure);
          watchResize(plot);
        }
        drawBatch.set(plot, { finish, fade: fade || drawBatch.get(plot)?.fade });
      } else finish(undefined, undefined, fade);
      return true;
    }

    // 第一次有线：露出三成时从左往右画出来（700 毫秒，--mo-out；坐标字不动）。只这一次；以后每分钟重读不再画。
    // 换时间窗（24 小时 / 7 天这类，整段长短变了）：和换线一样 300 毫秒淡换，不硬切。
    let drawn = false, lastSpan = 0, reveal, fade;
    const speed = () => batchSpeed ?? readSpeed();
    function finishDraw(play) {
      if (play && reveal) return;
      visibility?.unobserve(plot);
      reveals.delete(plot);
      reveal?.cancel();
      curves.style.clipPath = '';
      if (play) {
        const easing = getComputedStyle(document.documentElement).getPropertyValue('--mo-out').trim() || 'cubic-bezier(.16,1,.3,1)';
        reveal = curves.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'] }, { duration: 700 * speed(), easing });
        reveals.set(plot, finishDraw);
        const animation = reveal;
        animation.finished.then(() => { if (reveal === animation) reveals.delete(plot); }, () => {});
      }
    }
    function drawIn() {
      if (!moving() || typeof IntersectionObserver !== 'function' || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
      curves.style.clipPath = 'inset(0 100% 0 0)';
      watchReveal(plot, finishDraw);
    }
    function fadeIn() {
      finishDraw(false);
      fade?.cancel();
      if (moving()) fade = curves.animate({ opacity: [0, 1] }, { duration: 300 * speed(), easing: 'ease' });
    }

    return {
      set(next) {
        if (next === payload && data && (next?.fromFallback || resizeJobs.has(plot) && modeAt(data.t1) === drawnMode)) {
          if (!drawBatch?.has(plot)) readout(hover);
          return true;
        }
        payload = next;
        return render(false, () => {
          const span = data.t1 - data.t0;
          if (lastSpan ? Math.abs(span - lastSpan) > lastSpan * 0.1 : next.fadeNewCharts) fadeIn();
          // 随站包一次补齐各组，收包时就播放，避免未滚到的图只露坐标轴。
          else if (next.fromFallback && (!drawn || curves.style.clipPath)) finishDraw(moving());
          else if (!drawn) drawIn();
          drawn = true;
          lastSpan = span;
        });
      },
      show(ids, o = {}) {
        view = { ids: [].concat(ids), title: o.title, unit: o.unit, axisUnit: o.axisUnit, floor: o.floor, ceil: o.ceil, stack: !!o.stack };
        headKey = null;
        return payload ? render(true) : false;
      },
      wait: empty,
      point,
      mark,
      destroy() {
        drawBatch?.delete(plot);
        resize.disconnect();
        if (resizeJobs.delete(plot)) resizeBatch.unobserve(plot);
        finishDraw(false);
        if (pointerSource === source) clearPointer();
        opts.sync?.remove?.(me);
      },
    };
  }

  // 一批曲线先量齐，再统一画。图多时，量下一张不会为刚画的曲线重排整页。
  let drawBatch, batchSpeed, resizeBatch;
  const resizeJobs = new WeakMap();
  function watchResize(plot) {
    resizeBatch ??= new ResizeObserver(entries => {
      // 电脑页的绘图区没有内边距，SVG 和坐标字都绝对定位；画图不参与绘图区排版。
      // 直接用观察器已经算好的尺寸。尺寸没变时 measure 只返回，不再改 SVG。
      const measured = entries.map(({ target, contentRect }) => [resizeJobs.get(target), Math.round(contentRect.width), Math.round(contentRect.height)]);
      for (const [measure, w, h] of measured) measure?.(w, h);
    });
    resizeBatch.observe(plot);
  }
  const readSpeed = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mo-speed')) || 1;
  function batch(draw) {
    if (drawBatch) return draw();
    return batchReadings(() => {
      const jobs = drawBatch = new Map();
      try { return draw(); }
      finally {
        drawBatch = null;
        if (jobs.size) {
          const measured = Array.from(jobs, ([plot, job]) => [job, plot.clientWidth, plot.clientHeight]);
          batchSpeed = readSpeed();
          try { for (const [{ finish, fade }, w, h] of measured) finish(w, h, fade); }
          finally { batchSpeed = undefined; }
        }
      }
    });
  }

  window.LiveChart = { date, create, sync, value, html, sum, buckets, limits, trace, discrete, extremes, dotPath, rangeAt, finishReveals, batch, hues: HUE };
})();
