const BASE_DAMAGE = 15;
const MAX_LEVEL = 5;
let credits = 0;
let upgrades = { damageLevel: 0 };
let buying = false;
const site = new URLSearchParams(location.search).get('site') || 'local';
const creditsKey = `site_siege_credits_${site}`;
const upgradesKey = `site_siege_upgrades_${site}`;
document.getElementById('site-label').textContent = site;

function nextCost(level) { return 50 + level * 50; }

function render() {
  const level = Math.min(MAX_LEVEL, Math.max(0, Number(upgrades.damageLevel) || 0));
  document.getElementById('credits').textContent = credits;
  document.getElementById('level').textContent = level;
  document.getElementById('damage').textContent = `${BASE_DAMAGE + level * 3} daune per lovitură`;
  document.getElementById('level-fill').style.width = `${level / MAX_LEVEL * 100}%`;
  const button = document.getElementById('buy-btn');
  if (level >= MAX_LEVEL) {
    button.textContent = 'Nivel maxim atins';
    button.disabled = true;
  } else {
    const cost = nextCost(level);
    button.textContent = `Cumpără · ${cost} credite`;
    button.disabled = buying || credits < cost;
  }
}

function load() {
  chrome.storage.local.get({ [creditsKey]: 0, [upgradesKey]: { damageLevel: 0 } }, (data) => {
    credits = Number(data[creditsKey]) || 0;
    upgrades = data[upgradesKey] || { damageLevel: 0 };
    render();
  });
}

document.getElementById('buy-btn').addEventListener('click', () => {
  if (buying) return;
  const level = Number(upgrades.damageLevel) || 0;
  if (level >= MAX_LEVEL) return;
  const cost = nextCost(level);
  if (credits < cost) return;
  buying = true;
  render();
  chrome.runtime.sendMessage({ type: 'site_siege.purchase_damage', site }, (response) => {
    buying = false;
    if (chrome.runtime.lastError || !response) {
      document.getElementById('status').textContent = 'Nu s-a putut salva upgrade-ul. Încearcă din nou.';
      render();
      return;
    }
    if (!response.ok) {
      document.getElementById('status').textContent = response.reason === 'not_enough_credits' ? 'Nu ai suficiente credite.' : 'Ai atins nivelul maxim.';
      credits = response.credits ?? credits;
      upgrades = { damageLevel: response.damageLevel ?? level };
      render();
      return;
    }
    credits = response.credits;
    upgrades = { damageLevel: response.damageLevel };
    document.getElementById('status').textContent = 'Upgrade cumpărat. Se aplică acum.';
    render();
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[creditsKey]) credits = Number(changes[creditsKey].newValue) || 0;
  if (changes[upgradesKey]) upgrades = changes[upgradesKey].newValue || { damageLevel: 0 };
  render();
});

load();
