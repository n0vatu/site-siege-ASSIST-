(() => {
  const BASE_DAMAGE = 15;
  const DAMAGE_PER_LEVEL = 3;
  const BASE_HP_BY_TAG = { H1: 60, H2: 45, H3: 35, IMG: 40, BUTTON: 30, A: 20 };
  const site = window.location.hostname || 'local';
  const currentScoreKey = `site_siege_current_${site}`;
  const bestScoreKey = `site_siege_best_${site}`;
  const upgradesKey = `site_siege_upgrades_${site}`;
  const elementStats = new Map();
  const scannedElements = new Set();
  const destroyedElements = [];

  const game = {
    destroyMode: false,
    score: 0,
    bestScore: 0,
    damagePerClick: BASE_DAMAGE,
    scanned: false,
    ready: false,
    lastHovered: null,
    previousOutline: ''
  };

  function getInitialHP(element) {
    const base = BASE_HP_BY_TAG[element.tagName] || 15;
    const rect = element.getBoundingClientRect();
    return base + Math.min(40, Math.floor((rect.width * rect.height) / 15000) * 5);
  }

  function getTargetStats(element) {
    if (!elementStats.has(element)) {
      const maxHp = getInitialHP(element);
      elementStats.set(element, { hp: maxHp, maxHp });
    }
    return elementStats.get(element);
  }

  function getVisibleTargets() {
    return Array.from(document.querySelectorAll('*')).filter((element) => {
      if (element === document.body || element === document.documentElement || element.id === 'site-siege-tooltip-host') return false;
      const wasDestroyed = element.dataset.siegeDestroyed === 'true';
      const style = window.getComputedStyle(element);
      if (!wasDestroyed && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0)) return false;
      const rect = element.getBoundingClientRect();
      return wasDestroyed || (rect.width > 0 && rect.height > 0);
    });
  }

  function emptyPageStats() {
    return { images: 0, links: 0, buttons: 0, divs: 0, totalHP: 0, totalMaxHP: 0 };
  }

  function scanPage() {
    getVisibleTargets().forEach((element) => {
      scannedElements.add(element);
      getTargetStats(element);
    });
    game.scanned = true;
    return getPageStats();
  }

  function getPageStats() {
    if (!game.scanned) return emptyPageStats();
    const tracked = Array.from(scannedElements).filter((element) => element.isConnected);
    const health = tracked.reduce((sum, element) => {
      const stats = elementStats.get(element);
      sum.current += Math.max(0, stats.hp);
      sum.max += stats.maxHp;
      return sum;
    }, { current: 0, max: 0 });
    const remaining = tracked.filter((element) => !element.closest('[data-siege-destroyed="true"]'));

    return {
      images: remaining.filter((element) => element.tagName === 'IMG').length,
      links: remaining.filter((element) => element.tagName === 'A').length,
      buttons: remaining.filter((element) => element.tagName === 'BUTTON' || (element.tagName === 'INPUT' && element.type === 'button')).length,
      divs: remaining.filter((element) => element.tagName === 'DIV').length,
      totalHP: health.current,
      totalMaxHP: health.max
    };
  }

  function saveScore() {
    chrome.storage.local.set({ [currentScoreKey]: game.score });
  }

  function saveBestScore() {
    if (game.score <= game.bestScore) return;
    game.bestScore = game.score;
    chrome.storage.local.set({ [bestScoreKey]: game.bestScore });
  }

  function clearHover() {
    if (!game.lastHovered) return;
    game.lastHovered.style.outline = game.previousOutline;
    game.lastHovered = null;
    game.previousOutline = '';
  }

  function destroyElement(element) {
    let collateral = 0;
    for (const child of element.querySelectorAll('*')) {
      if (child.dataset.siegeDestroyed === 'true') continue;
      const style = window.getComputedStyle(child);
      const rect = child.getBoundingClientRect();
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0 || rect.width <= 0 || rect.height <= 0) continue;
      if (game.scanned) scannedElements.add(child);
      const stats = getTargetStats(child);
      collateral += Math.max(0, stats.hp);
      stats.hp = 0;
    }
    game.score += collateral;
    saveBestScore();
    saveScore();

    destroyedElements.push({
      element,
      display: element.style.display,
      transition: element.style.transition,
      opacity: element.style.opacity,
      transform: element.style.transform,
      filter: element.style.filter
    });
    element.dataset.siegeDestroyed = 'true';
    element.style.transition = 'filter 120ms ease, opacity 250ms ease, transform 250ms ease';
    element.style.filter = '';
    element.style.opacity = '0';
    element.style.transform = 'scale(.9)';
    setTimeout(() => { element.style.display = 'none'; }, 250);
    return collateral;
  }

  function hit(element) {
    if (!game.ready || !element || !(element instanceof Element)) return { ready: false };
    if (game.scanned) scannedElements.add(element);
    const stats = getTargetStats(element);
    const dealt = Math.min(game.damagePerClick, stats.hp);
    stats.hp -= dealt;
    game.score += dealt;
    saveBestScore();
    saveScore();
    const collateral = stats.hp <= 0 ? destroyElement(element) : 0;
    return { ready: true, dealt, collateral, destroyed: stats.hp <= 0, stats, score: game.score };
  }

  function restorePage() {
    while (destroyedElements.length) {
      const item = destroyedElements.pop();
      if (!item.element.isConnected) continue;
      const element = item.element;
      element.style.display = item.display;
      element.style.transition = 'none';
      element.style.opacity = item.opacity;
      element.style.transform = item.transform;
      element.style.filter = item.filter;
      delete element.dataset.siegeDestroyed;
      requestAnimationFrame(() => { element.style.transition = item.transition; });
    }
    elementStats.forEach((stats) => { stats.hp = stats.maxHp; });
    game.score = 0;
    game.destroyMode = false;
    game.scanned = false;
    scannedElements.clear();
    elementStats.clear();
    clearHover();
    saveScore();
  }

  chrome.storage.local.get({ [bestScoreKey]: 0, [upgradesKey]: { damageLevel: 0 } }, (data) => {
    game.bestScore = Number(data[bestScoreKey]) || 0;
    const level = Math.max(0, Math.min(5, Number(data[upgradesKey]?.damageLevel) || 0));
    game.damagePerClick = BASE_DAMAGE + level * DAMAGE_PER_LEVEL;
    game.ready = true;
    saveScore();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[upgradesKey]) return;
    const level = Math.max(0, Math.min(5, Number(changes[upgradesKey].newValue?.damageLevel) || 0));
    game.damagePerClick = BASE_DAMAGE + level * DAMAGE_PER_LEVEL;
  });

  window.SiteSiege = { game, getTargetStats, getPageStats, scanPage, clearHover, hit, restorePage, site };
})();
