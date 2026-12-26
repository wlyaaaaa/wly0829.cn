(() => {
  const U = window.LiveUI;
  function diagnosis(d, viewer, { archived, recentlyRan, visitorAt, read }) {
    if (!d || d.visibility === 'owner' && viewer !== 'owner') return '';
    const old = archived || d.q === 'stale' || d.at && d.stale_after != null && (Date.parse(visitorAt) || Date.now()) - Date.parse(d.at) > d.stale_after * 1000;
    const at = U.archiveStamp(d.at);
    const rows = (d.reasons || []).filter(r => r.visibility !== 'owner' || viewer === 'owner');
    const summary = !at ? archived ? U.offlineCardText() : d.text && d.text !== '没有记录' ? d.text : U.waitMissing(read?.nextAt, '', read?.readFailed)
      : old ? `上次诊断：${at}${rows.length ? '' : '，当时没有记下停采原因'}。${!archived && recentlyRan ? '最近一轮有采集记录。' : ''}`
      : `${at} 的诊断：${d.text || '没有记下停采原因'}`;
    return `<h3 class="use-two__k">采集停下的原因</h3><p class="use-note">${U.esc(summary)}</p>${rows.map(r => `<p class="use-note">${r.evidence === 'possible' ? '可能：' : old ? '当时记录：' : '记录条件：'}${U.esc(r.text)}${r.action ? `<br>${U.esc(r.action)}` : ''}</p>`).join('')}`;
  }
  function dayRows(items) {
    const count = Math.ceil(items.length / 2);
    function row(r) {
      // 旧读数的 q 只标旧，移动仍有 partial，Wi-Fi 的部分时段或缺测原因只随逐日说明返回。
      const wifi = typeof r.state_text === 'string' ? r.state_text.split('；Wi-Fi：')[1] : '';
      function reading(key, quality) {
        if (!Number.isFinite(r[key])) return '<small>无读数</small>';
        const lower = r.lower_bound === true || r.at_least === true || quality === 'partial' ||
          r.partial?.includes(key) || (key === 'wifi_bytes' && wifi?.endsWith('（部分时段）'));
        const old = quality === 'stale' ? '<small>旧读数</small> ' : '';
        return `${old}<span>${lower ? '<small>至少</small> ' : ''}${U.esc(window.LiveChart.value(r[key], 'B'))}</span>`;
      }
      const notes = [r.text !== r.date && r.text, r.note].filter(Boolean);
      if (r.wifi_bytes == null && wifi) {
        const reason = wifi.replace('流量桶', '流量记录');
        notes.push(reason.includes('Wi-Fi') ? reason : `Wi-Fi：${reason}`);
      }
      return `<tbody><tr><th scope="row">${U.esc(r.date)}</th><td>${reading('mobile_bytes', r.q)}</td><td>${reading('wifi_bytes', r.wifi_q)}</td></tr>
        ${notes.length ? `<tr><td colspan="3">${U.esc([...new Set(notes)].join(' · '))}</td></tr>` : ''}</tbody>`;
    }
    const table = rows => `<table><thead><tr><th scope="col">日期</th><th scope="col">移动流量</th><th scope="col">Wi-Fi 流量</th></tr></thead>${rows.map(row).join('')}</table>`;
    return `<div class="phone-daily" style="--day-rows:${count + 1}">${table(items.slice(0, count))}${items.length > count ? table(items.slice(count)) : ''}</div>`;
  }
  function days(d, viewer, waiting, open) {
    const restricted = row => viewer !== 'owner' && U.privateField(row);
    if (restricted(d) || restricted(d?.items)) return '';
    const items = Array.isArray(d?.items) ? d.items.filter(r => !restricted(r)) : null;
    if (items && !items.length && d.items.length || !items && !waiting) return '';
    const note = items ? '近 30 天没有逐日流量记录' : U.waitText(waiting, { name: '手机流量', block: true });
    const body = items?.length ? dayRows(items) : `<p class="use-note">${note}</p>`;
    return `<details id="phone-traffic-days"${open ? ' open' : ''}><summary class="more">看近 30 天逐日明细 <span class="more__chev" aria-hidden="true"><span class="disclosure-closed">▾</span><span class="disclosure-open">▴</span></span></summary>${body}</details>`;
  }
  window.PhoneDraw10 = { diagnosis, days };
})();
