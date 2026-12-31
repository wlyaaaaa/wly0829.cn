(() => {
  const U = window.LiveUI;
  let row = null, resource = null, watcher = null;
  function html() {
    if (!row) return '';
    const labels = {
      'healthy-noop': ['三屏巡检正常（未触发恢复）', 'ok'],
      'not-eligible': ['三屏巡检正常（无需恢复）', 'ok'],
      repaired: ['屏幕自动恢复 · 已恢复正常', 'amber'],
      'restart-did-not-recover-three-screens': ['屏幕自动恢复 · 重启后仍未恢复三屏', 'red'],
    };
    const actions = { RestartGpu: '重启显卡', RestartGpuOnce: '重启一次显卡', None: '无动作' };
    const field = v => U.fieldHtml(v ?? '回执未填');
    const [headline, tone] = labels[row.status] || [`屏幕巡检 · ${row.status ?? '回执未填'}`, 'gray'];
    const when = row.at ? `${U.esc(U.date(row.at))} ${U.esc(U.time(row.at))}` : '';
    const headHtml = labels[row.status] ? U.esc(headline) : `屏幕巡检 · ${field(row.status)}`;
    return `<details class="display-recovery" data-tone="${tone}"><summary class="live-disclosure"><i class="display-recovery__dot" aria-hidden="true"></i><span>${headHtml}${when ? ` · <time>${when}</time>` : ''}</span></summary><div class="display-recovery__body"><p class="row__sub">检查前 ${field(row.before?.count)} 屏 → 检查后 ${field(row.after?.count)} 屏</p><p class="row__sub">执行动作：${field(actions[row.action] || row.action)}</p></div></details>`;
  }
  function watch(href, changed) {
    if (href === resource) return;
    watcher?.stop(); resource = href; row = null;
    if (!href) return;
    watcher = window.Live.watch(href.replace(/^.*\/live\/v1\//, '').replace(/^\/(?:__live\/)?/, ''), null, {
      data(d) { row = [...(d?.rows || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] || null; changed(); },
    });
  }
  window.DisplayRecovery = { html, watch };
})();
