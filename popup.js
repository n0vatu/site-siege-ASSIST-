const byId = (id) => document.getElementById(id);
let currentSite = 'local';

function showStatus(message) {
  byId('status').textContent = message;
}

function sendToActiveTab(message, callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab?.id || !/^https?:/.test(tab.url || '')) {
      showStatus('Deschide o pagină web obișnuită pentru a juca.');
      return;
    }
    try { currentSite = new URL(tab.url).hostname || 'local'; } catch { currentSite = 'local'; }
    chrome.tabs.sendMessage(tab.id, message, (response) => {
      if (chrome.runtime.lastError || !response) {
        showStatus('Nu am putut citi pagina. Reîncarcă pagina și încearcă din nou.');
        return;
      }
      callback?.(response);
    });
  });
}

function updatePageHealth(current, maximum) {
  const ratio = maximum > 0 ? Math.max(0, Math.min(1, current / maximum)) : 0;
  const fill = byId('page-hp-fill');
  const bar = fill.parentElement;
  byId('total-hp').textContent = `${current} / ${maximum}`;
  fill.style.width = `${ratio * 100}%`;
  fill.classList.toggle('warning', ratio <= .6 && ratio > .25);
  fill.classList.toggle('critical', ratio <= .25);
  bar.setAttribute('aria-valuemax', String(maximum));
  bar.setAttribute('aria-valuenow', String(current));
}

function updatePageState(response) {
  byId('score-val').textContent = response.score ?? 0;
  byId('best-score-val').textContent = response.bestScore ?? 0;
  byId('img-count').textContent = response.images ?? 0;
  byId('link-count').textContent = response.links ?? 0;
  byId('btn-count').textContent = response.buttons ?? 0;
  byId('div-count').textContent = response.divs ?? 0;
  updatePageHealth(response.totalHP ?? 0, response.totalMaxHP ?? 0);
  byId('destroy-btn').disabled = !response.scanned;
  byId('destroy-btn').textContent = response.destroyMode ? 'Oprește distrugerea' : 'Activează distrugerea';
  if (!response.scanned) showStatus('Scanează pagina pentru a începe.');
  else showStatus('');
}

byId('scan-btn').addEventListener('click', () => sendToActiveTab({ action: 'scan_page' }, updatePageState));
byId('destroy-btn').addEventListener('click', () => sendToActiveTab({ action: 'toggle_destroy' }, updatePageState));
byId('restore-btn').addEventListener('click', () => sendToActiveTab({ action: 'restore_page' }, (response) => {
  updatePageState(response);
  showStatus(response.savedResult ? `Rundă salvată. +${response.creditsEarned} credite.` : 'Pagina a fost restaurată.');
}));
function openSitePage(path) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab?.url) {
      try { currentSite = new URL(tab.url).hostname || 'local'; } catch { currentSite = 'local'; }
    }
    chrome.tabs.create({ url: `${chrome.runtime.getURL(path)}?site=${encodeURIComponent(currentSite)}` });
  });
}
byId('upgrades-btn').addEventListener('click', () => openSitePage('upgrades.html'));
byId('results-btn').addEventListener('click', () => openSitePage('results.html'));
byId('devtools-btn').addEventListener('click', () => openSitePage('devtools.html'));

function updateCredits() {
  const key = `site_siege_credits_${currentSite}`;
  chrome.storage.local.get({ [key]: 0 }, (data) => {
    byId('credits-val').textContent = Number(data[key]) || 0;
  });
}
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (tab?.url) {
    try { currentSite = new URL(tab.url).hostname || 'local'; } catch { currentSite = 'local'; }
    updateCredits();
  }
});
chrome.storage.onChanged.addListener((changes, area) => {
  const key = `site_siege_credits_${currentSite}`;
  if (area === 'local' && changes[key]) byId('credits-val').textContent = changes[key].newValue ?? 0;
});

sendToActiveTab({ action: 'get_state' }, updatePageState);
