(() => {
  let host;
  let box;

  function ensure() {
    if (host?.isConnected) return;
    host = document.createElement('div');
    host.id = 'site-siege-tooltip-host';
    Object.assign(host.style, { position: 'fixed', inset: '0 auto auto 0', pointerEvents: 'none', zIndex: '2147483647' });
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      .tooltip { position: fixed; display: none; min-width: 150px; padding: 8px 10px; border: 1px solid #24231f; background: #f3f1ec; color: #24231f; font: 12px/1.4 "Segoe UI", Arial, sans-serif; }
      .tag { color: #a7442e; font-weight: 700; }
      .hp-row { display: flex; justify-content: space-between; gap: 16px; margin-top: 5px; font-variant-numeric: tabular-nums; }
      .hp-bar { height: 7px; margin-top: 5px; overflow: hidden; background: #d7d2c8; }
      .hp-fill { height: 100%; background: #a7442e; transition: width 140ms ease; }
      .hp-fill.warning { background: #b97831; }
      .hit-hint { margin-top: 5px; color: #68655e; font-size: 11px; }
    `;
    box = document.createElement('div');
    box.className = 'tooltip';
    shadow.append(style, box);
    document.documentElement.append(host);
  }

  function position(x, y) {
    const offset = 14;
    const rect = box.getBoundingClientRect();
    const left = x + rect.width + offset > window.innerWidth ? x - rect.width - offset : x + offset;
    const top = y + rect.height + offset > window.innerHeight ? y - rect.height - offset : y + offset;
    box.style.left = `${Math.max(8, left)}px`;
    box.style.top = `${Math.max(8, top)}px`;
  }

  function show(element, x, y, damage) {
    const state = window.SiteSiege;
    if (!element || !state.game.destroyMode) return hide();
    ensure();
    const stats = state.getTargetStats(element);
    const hp = Math.max(0, stats.hp);
    const ratio = stats.maxHp > 0 ? Math.max(0, Math.min(1, hp / stats.maxHp)) : 0;
    const severity = ratio <= .25 ? '' : ratio <= .6 ? 'warning' : '';
    box.innerHTML = `<div class="tag">${element.tagName}</div>
      <div class="hp-row"><span>HP rămas</span><strong>${hp} / ${stats.maxHp}</strong></div>
      <div class="hp-bar"><div class="hp-fill ${severity}" style="width:${ratio * 100}%"></div></div>
      <div class="hit-hint">Click pentru atac · ${damage} daune</div>`;
    box.style.display = 'block';
    position(x, y);
  }

  function hide() { if (box) box.style.display = 'none'; }
  window.SiteSiegeTooltip = { show, hide, position };
})();
