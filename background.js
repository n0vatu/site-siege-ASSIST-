const MAX_DAMAGE_LEVEL = 5;
let writeQueue = Promise.resolve();

function wholeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['site_siege_history'], (data) => {
    if (!Array.isArray(data.site_siege_history)) chrome.storage.local.set({ site_siege_history: [] });
  });
});

function safeSite(value) {
  const site = String(value || 'local').toLowerCase();
  return /^[a-z0-9.-]{1,253}$/.test(site) ? site : 'local';
}

async function purchaseDamageUpgrade(site) {
  const host = safeSite(site);
  const creditsKey = `site_siege_credits_${host}`;
  const upgradesKey = `site_siege_upgrades_${host}`;
  const data = await chrome.storage.local.get({ [creditsKey]: 0, [upgradesKey]: { damageLevel: 0 } });
  const credits = wholeNumber(data[creditsKey]);
  const currentLevel = Math.max(0, Math.min(MAX_DAMAGE_LEVEL, Number(data[upgradesKey]?.damageLevel) || 0));
  if (currentLevel >= MAX_DAMAGE_LEVEL) return { ok: false, reason: 'max_level', credits, damageLevel: currentLevel };

  const cost = 50 + currentLevel * 50;
  if (credits < cost) return { ok: false, reason: 'not_enough_credits', credits, damageLevel: currentLevel, cost };

  const nextLevel = currentLevel + 1;
  const nextCredits = credits - cost;
  await chrome.storage.local.set({
    [creditsKey]: nextCredits,
    [upgradesKey]: { damageLevel: nextLevel }
  });
  return { ok: true, credits: nextCredits, damageLevel: nextLevel, cost };
}

async function recordRound(result) {
  const score = wholeNumber(result?.score);
  if (score <= 0) return { ok: false, reason: 'empty_score' };

  const hostname = safeSite(result.hostname);
  const creditsKey = `site_siege_credits_${hostname}`;
  const upgradesKey = `site_siege_upgrades_${hostname}`;
  const data = await chrome.storage.local.get({ site_siege_history: [], [creditsKey]: 0, [upgradesKey]: { damageLevel: 0 } });
  const creditsEarned = Math.floor(score / 50);
  const credits = wholeNumber(data[creditsKey]) + creditsEarned;
  const damageLevel = Math.max(0, Math.min(MAX_DAMAGE_LEVEL, Number(data[upgradesKey]?.damageLevel) || 0));
  const entry = {
    hostname,
    title: String(result.title || result.hostname || 'Pagină fără titlu').slice(0, 200),
    score,
    initialHP: wholeNumber(result.initialHP),
    remainingHP: wholeNumber(result.remainingHP),
    hpRemoved: wholeNumber(result.hpRemoved),
    destroyedAt: new Date().toISOString(),
    creditsEarned,
    creditsBalance: credits,
    upgradesBought: damageLevel,
    upgrades: damageLevel ? [{ name: 'Puterea tunului', level: damageLevel, effect: `${15 + damageLevel * 3} damage per lovitură` }] : []
  };
  const history = Array.isArray(data.site_siege_history) ? data.site_siege_history : [];
  await chrome.storage.local.set({ site_siege_history: [entry, ...history].slice(0, 200), [creditsKey]: credits });
  return { ok: true, creditsEarned, credits };
}

async function addTestCredits(amount, site) {
  const parsed = Number(amount);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100000) {
    return { ok: false, reason: 'invalid_amount' };
  }
  const key = `site_siege_credits_${safeSite(site)}`;
  const data = await chrome.storage.local.get({ [key]: 0 });
  const current = wholeNumber(data[key]);
  if (current > Number.MAX_SAFE_INTEGER - parsed) return { ok: false, reason: 'invalid_amount' };
  const credits = current + parsed;
  await chrome.storage.local.set({ [key]: credits });
  return { ok: true, credits, added: parsed };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  let operation;
  if (request?.type === 'site_siege.purchase_damage') operation = () => purchaseDamageUpgrade(request.site);
  else if (request?.type === 'site_siege.record_round') operation = () => recordRound(request.result);
  else if (request?.type === 'site_siege.dev_add_credits') operation = () => addTestCredits(request.amount, request.site);
  if (!operation) return false;
  writeQueue = writeQueue.catch(() => undefined).then(operation);
  writeQueue.then(sendResponse).catch(() => sendResponse({ ok: false, reason: 'storage_error' }));
  return true;
});
