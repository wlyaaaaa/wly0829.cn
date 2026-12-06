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
  function days(d, viewer, waiting, open) {
    if (d?.visibility === 'owner' && viewer !== 'owner' || d?.items && !d.items.length || !d?.items && !waiting) return '';
    return `<details id="phone-traffic-days"${open ? ' open' : ''}><summary class="more">看近 30 天逐日明细 <span class="more__chev" aria-hidden="true"><span class="disclosure-closed">▾</span><span class="disclosure-open">▴</span></span></summary>${d?.items ? d.items.filter(r => r.visibility !== 'owner' || viewer === 'owner').map(r => `<p class="use-note">${U.esc(r.date)}${[['mobile_bytes', '移动', r.q], ['wifi_bytes', 'Wi-Fi', r.wifi_q]].filter(([k]) => r[k] != null).map(([k, label, q]) => ` · ${label} ${r.lower_bound === true || r.at_least === true || q === 'partial' ? '至少 ' : ''}${U.esc(window.LiveChart.value(r[k], 'B'))}${q === 'stale' ? '（旧读数）' : ''}`).join('')}${r.text && r.text !== r.date ? ` · ${U.esc(r.text)}` : ''}</p>`).join('') : `<p class="use-note">${U.waitText(waiting, { name: '手机流量', block: true })}</p>`}</details>`;
  }
  window.PhoneDraw10 = { diagnosis, days };
})();
