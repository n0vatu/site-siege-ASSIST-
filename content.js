let destroyMode = false;
let lastHovered = null;
let score = 0;
let bestScore = 0;
const destroyedElements = [];

let tooltipHost = null;
let tooltipBox = null;

const siteKey = `site_siege_best_${window.location.hostname || 'local'}`;

chrome.storage.local.get([siteKey], (result) => {
  bestScore = result[siteKey] || 0;
});
const currentScoreKey = `site_siege_current_${window.location.hostname || 'local'}`;

function saveCurrentScore() {
  chrome.storage.local.set({ [currentScoreKey]: score });
}

function saveBestScoreIfNeeded() {
  if (score > bestScore) {
    bestScore = score;
    chrome.storage.local.set({ [siteKey]: bestScore });
  }
}

const POINTS_BY_TAG = {
  IMG: 25,
  BUTTON: 15,
  A: 10,
  H1: 30,
  H2: 20,
  H3: 15
};

const BASE_HP_BY_TAG = {
  H1: 60,
  H2: 45,
  H3: 35,
  IMG: 40,
  BUTTON: 30,
  A: 20
};

const DAMAGE_PER_CLICK = 15;
const elementStats = new WeakMap();

function getPointsForElement(el) {
  return POINTS_BY_TAG[el.tagName] || 5;
}

function getInitialHP(el) {
  let hp = BASE_HP_BY_TAG[el.tagName] || 15;
  const rect = el.getBoundingClientRect();
  const area = rect.width * rect.height;

  // Bonus mic de HP pentru elemente mai mari, limitat ca să nu fie exagerat
  const sizeBonus = Math.min(40, Math.floor(area / 15000) * 5);
  return hp + sizeBonus;
}

function getOrCreateStats(el) {
  if (!elementStats.has(el)) {
    const maxHp = getInitialHP(el);
    elementStats.set(el, { hp: maxHp, maxHp });
  }
  return elementStats.get(el);
}

function clearHoverOutline() {
  if (lastHovered) {
    lastHovered.style.outline = '';
    lastHovered = null;
  }
}

function ensureTooltip() {
  if (tooltipHost && tooltipHost.isConnected) return;

  tooltipHost = document.createElement('div');
  tooltipHost.id = 'site-siege-tooltip-host';
  tooltipHost.style.position = 'fixed';
  tooltipHost.style.top = '0';
  tooltipHost.style.left = '0';
  tooltipHost.style.pointerEvents = 'none';
  tooltipHost.style.zIndex = '2147483647';

  const shadow = tooltipHost.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    .tooltip {
      position: fixed;
      display: none;
      padding: 6px 10px;
      border-radius: 6px;
      background: rgba(20, 20, 24, 0.95);
      color: #ffffff;
      font-family: Arial, sans-serif;
      font-size: 12px;
      line-height: 1.4;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      white-space: nowrap;
    }
    .tag {
      color: #ff6961;
      font-weight: bold;
    }
    .pts {
      color: #ffd60a;
      font-weight: bold;
    }
  `;

  tooltipBox = document.createElement('div');
  tooltipBox.className = 'tooltip';

  shadow.appendChild(style);
  shadow.appendChild(tooltipBox);
  document.documentElement.appendChild(tooltipHost);
}

function positionTooltip(clientX, clientY) {
  if (!tooltipBox) return;
  const offset = 14;
  let x = clientX + offset;
  let y = clientY + offset;

  const rect = tooltipBox.getBoundingClientRect();
  if (x + rect.width > window.innerWidth - 8) {
    x = clientX - rect.width - offset;
  }
  if (y + rect.height > window.innerHeight - 8) {
    y = clientY - rect.height - offset;
  }

  tooltipBox.style.left = `${Math.max(8, x)}px`;
  tooltipBox.style.top = `${Math.max(8, y)}px`;
}

function updateTooltip(el, clientX, clientY) {
  if (!el || !destroyMode) {
    hideTooltip();
    return;
  }

  ensureTooltip();
  const stats = getOrCreateStats(el);

  tooltipBox.innerHTML = `
    <div><span class="tag">${el.tagName}</span></div>
    <div>HP: ${Math.max(0, stats.hp)}/${stats.maxHp}</div>
  `;
  tooltipBox.style.display = 'block';
  positionTooltip(clientX, clientY);
}

function hideTooltip() {
  if (tooltipBox) {
    tooltipBox.style.display = 'none';
  }
}

document.addEventListener('mouseover', (e) => {
  if (!destroyMode) return;
  const target = e.target;

  if (!target || target === document.body || target === document.documentElement || target === tooltipHost) {
    hideTooltip();
    return;
  }

  clearHoverOutline();
  lastHovered = target;
  target.style.outline = '2px solid #ff3b30';
  updateTooltip(target, e.clientX, e.clientY);
});

document.addEventListener('mousemove', (e) => {
  if (!destroyMode || !lastHovered) return;
  positionTooltip(e.clientX, e.clientY);
});

document.addEventListener('click', (e) => {
  if (!destroyMode) return;
  const target = e.target;

  if (!target || target === document.body || target === document.documentElement || target === tooltipHost) {
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  clearHoverOutline();

  const stats = getOrCreateStats(target);
  const dealt = Math.min(DAMAGE_PER_CLICK, stats.hp);
  stats.hp -= dealt;
  score += dealt;
  saveBestScoreIfNeeded();
  saveCurrentScore();

  // Feedback vizual scurt la lovitură
  target.style.transition = 'filter 0.12s ease, opacity 0.25s ease, transform 0.25s ease';
  target.style.filter = 'brightness(1.35)';
  setTimeout(() => {
    if (stats.hp > 0) {
      target.style.filter = '';
    }
  }, 120);

  if (stats.hp > 0) {
    console.log(`Lovit ${target.tagName} (-${dealt} HP, +${dealt} pct). HP rămas: ${stats.hp}/${stats.maxHp} | Scor: ${score}`);
    updateTooltip(target, e.clientX, e.clientY);
    return;
  }

  // HP-ul a ajuns la 0 -> element distrus
  hideTooltip();
  target.dataset.siegeDestroyed = 'true';
  destroyedElements.push({
    el: target,
    prevDisplay: target.style.display,
    prevTransition: target.style.transition,
    prevOpacity: target.style.opacity,
    prevFilter: target.style.filter
  });

  target.style.filter = '';
  target.style.opacity = '0';
  target.style.transform = 'scale(0.9)';

  setTimeout(() => {
    target.style.display = 'none';
  }, 250);

  console.log(`Distrus: ${target.tagName} (+${dealt} pct la ultima lovitură, total HP element: ${stats.maxHp}). Scor total: ${score}`);
}, true);

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'scan_page') {
    const images = document.querySelectorAll('img').length;
    const links = document.querySelectorAll('a').length;
    const buttons = document.querySelectorAll('button, input[type="button"]').length;

   
    const elements = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (!el || el === document.body || el === document.documentElement || el === tooltipHost) {
        return false;
      }
      if (el.closest && el.closest('#site-siege-tooltip-host')) {
        return false;
      }
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    const totalHP = elements.reduce((sum, el) => {
      const stats = getOrCreateStats(el);
      return sum + Math.max(0, stats.hp);
    }, 0);

    sendResponse({ images, links, buttons, totalHP });
  } else if (request.action === 'toggle_destroy') {
    destroyMode = !destroyMode;
    if (!destroyMode) {
      clearHoverOutline();
      hideTooltip();
    }
    sendResponse({ destroyMode, score, bestScore });
  } else if (request.action === 'get_state') {
    sendResponse({ destroyMode, score, bestScore });
  } else if (request.action === 'restore_page') {
    while (destroyedElements.length > 0) {
      const item = destroyedElements.pop();
      const el = item.el;
      if (!el || !el.isConnected) continue;

      el.style.display = item.prevDisplay;
      el.style.transition = 'none';
      el.style.opacity = item.prevOpacity;
      el.style.transform = '';
      el.style.filter = item.prevFilter || '';
      delete el.dataset.siegeDestroyed;

      // Readucem tranziția inițială după un tick, ca să nu facă animație aiurea la revenire
      requestAnimationFrame(() => {
        el.style.transition = item.prevTransition;
      });
    }

    score = 0;
    saveCurrentScore();
    destroyMode = false;
    clearHoverOutline();
    hideTooltip();

    console.log('Pagina a fost restaurată.');
    sendResponse({ score, destroyMode, bestScore });
  }

  return true;
});