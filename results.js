function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function renderRound(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const isLegacy = typeof entry.initialHP !== 'number';
  const score = Math.max(0, Number(entry.score) || 0);
  const initialHP = Math.max(0, Number(entry.initialHP) || 0);
  const hpRemoved = Math.max(0, Number(entry.hpRemoved) || 0);
  const progress = initialHP ? Math.min(1, hpRemoved / initialHP) : 0;
  const scoreColor = isLegacy ? '#9da0aa' : `hsl(${Math.round(progress * 120)}, 72%, 52%)`;
  const date = new Date(entry.destroyedAt);
  const when = Number.isNaN(date.getTime()) ? 'Dată necunoscută' : date.toLocaleString('ro-RO');
  const upgrades = Array.isArray(entry.upgrades) ? entry.upgrades.filter((item) => item && typeof item === 'object') : [];
  const upgradeText = upgrades.length
    ? upgrades.map((item) => `${escapeHTML(item.name)} Nv. ${Number(item.level) || 0} (${escapeHTML(item.effect)})`).join('<br>')
    : 'Niciun upgrade cumpărat';

  return `<article class="round-card ${isLegacy ? 'legacy-round' : ''}">
    ${isLegacy ? '<div class="legacy-note">Înregistrare veche — salvată înainte de urmărirea HP-ului și a upgrade-urilor. Scorul nu este inclus în recordurile noi.</div>' : ''}
    <div class="round-heading"><span>Scor final</span><strong class="score" style="--score-color:${scoreColor}">${score}</strong></div>
    <div class="meter"><div style="width:${progress * 100}%;background:${scoreColor}"></div></div>
    <div class="facts"><div><span>HP inițial</span><strong>${initialHP || '—'}</strong></div><div><span>HP eliminat</span><strong>${hpRemoved || '—'}</strong></div></div>
    <section class="upgrade-info"><div class="section-title">Upgrade-uri active (${Number(entry.upgradesBought) || 0} cumpărate)</div><div>${upgradeText}</div></section>
    <div class="credits-line"><span>Credite obținute</span><strong>+${Number(entry.creditsEarned) || 0}</strong></div>
    <div class="credits-line"><span>Sold după rundă</span><strong>${Number(entry.creditsBalance) || 0}</strong></div>
    <div class="date">Rundă încheiată: ${escapeHTML(when)}</div>
  </article>`;
}

function renderResults(history) {
  history = history.filter((entry) => entry && typeof entry === 'object');
  const root = document.getElementById('results');
  document.getElementById('site-total').textContent = `${history.length} ${history.length === 1 ? 'rundă salvată' : 'runde salvate'}`;
  if (!history.length) {
    root.innerHTML = '<div class="empty">Niciun rezultat salvat încă. Încheie o rundă cu „Restaurează pagina” pentru a o arhiva.</div>';
    return;
  }

  const groups = new Map();
  history.forEach((entry) => {
    const hostname = entry.hostname || 'local';
    if (!groups.has(hostname)) groups.set(hostname, []);
    groups.get(hostname).push(entry);
  });

  root.innerHTML = Array.from(groups.entries()).map(([hostname, rounds], index) => {
    const currentRounds = rounds.filter((entry) => typeof entry.initialHP === 'number');
    const bestScore = currentRounds.length ? Math.max(...currentRounds.map((entry) => Number(entry.score) || 0)) : null;
    const groupId = `site-rounds-${index}`;
    const title = rounds[0]?.title || hostname;
    return `<section class="site-group">
      <button class="site-toggle" type="button" aria-expanded="false" aria-controls="${groupId}">
        <span class="site-copy"><strong class="site-name">${escapeHTML(title)}</strong><span class="domain">${escapeHTML(hostname)}</span></span>
        <span class="site-summary"><span>${rounds.length} ${rounds.length === 1 ? 'rundă' : 'runde'}</span><span class="best-score">Record nou: ${bestScore ?? '—'}</span><span class="chevron" aria-hidden="true">⌄</span></span>
      </button>
      <div class="round-list" id="${groupId}" hidden>${rounds.map(renderRound).join('')}</div>
    </section>`;
  }).join('');

  root.querySelectorAll('.site-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));
      document.getElementById(button.getAttribute('aria-controls')).hidden = expanded;
    });
  });
}

chrome.storage.local.get({ site_siege_history: [] }, (data) => {
  renderResults(Array.isArray(data.site_siege_history) ? data.site_siege_history : []);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.site_siege_history) return;
  renderResults(Array.isArray(changes.site_siege_history.newValue) ? changes.site_siege_history.newValue : []);
});
