const creditLabel = document.getElementById('credits');
const amountInput = document.getElementById('credit-amount');
const status = document.getElementById('status');
const addButton = document.getElementById('add-btn');
const site = new URLSearchParams(location.search).get('site') || 'local';
const creditsKey = `site_siege_credits_${site}`;
document.getElementById('site-label').textContent = site;

function showCredits(value) {
  creditLabel.textContent = Number(value) || 0;
}

chrome.storage.local.get({ [creditsKey]: 0 }, (data) => {
  if (chrome.runtime.lastError) {
    status.textContent = 'Nu am putut citi soldul.';
    return;
  }
  showCredits(data[creditsKey]);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[creditsKey]) showCredits(changes[creditsKey].newValue);
});

document.querySelectorAll('[data-amount]').forEach((button) => {
  button.addEventListener('click', () => {
    amountInput.value = button.dataset.amount;
    amountInput.focus();
  });
});

document.getElementById('credit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const amount = Number(amountInput.value);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000) {
    status.textContent = 'Introdu un număr între 1 și 100000.';
    return;
  }

  addButton.disabled = true;
  status.textContent = 'Se actualizează soldul…';
  chrome.runtime.sendMessage({ type: 'site_siege.dev_add_credits', amount, site }, (response) => {
    addButton.disabled = false;
    if (chrome.runtime.lastError || !response?.ok) {
      status.textContent = 'Creditele nu au putut fi adăugate. Încearcă din nou.';
      return;
    }
    showCredits(response.credits);
    status.textContent = `Au fost adăugate ${response.added} credite.`;
  });
});
