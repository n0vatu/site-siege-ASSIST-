(() => {
  const state = window.SiteSiege;
  const tooltip = window.SiteSiegeTooltip;

  document.addEventListener('mouseover', (event) => {
    if (!state.game.destroyMode) return;
    const target = event.target;
    if (!(target instanceof Element) || target === document.body || target === document.documentElement || target.id === 'site-siege-tooltip-host') {
      tooltip.hide();
      return;
    }
    state.clearHover();
    state.game.lastHovered = target;
    state.game.previousOutline = target.style.outline;
    target.style.outline = '2px solid #a7442e';
    tooltip.show(target, event.clientX, event.clientY, state.game.damagePerClick);
  });

  document.addEventListener('mousemove', (event) => {
    if (state.game.destroyMode && state.game.lastHovered) tooltip.position(event.clientX, event.clientY);
  });

  document.addEventListener('click', (event) => {
    if (!state.game.destroyMode || !(event.target instanceof Element)) return;
    const target = event.target;
    if (target === document.body || target === document.documentElement || target.id === 'site-siege-tooltip-host') return;
    if (!state.game.ready) return;

    event.preventDefault();
    event.stopPropagation();
    state.clearHover();
    const result = state.hit(target);
    if (!result.ready) return;
    target.style.filter = 'brightness(1.25)';
    setTimeout(() => { if (!result.destroyed && target.isConnected) target.style.filter = ''; }, 120);
    if (result.destroyed) {
      tooltip.hide();
      return;
    }
    tooltip.show(target, event.clientX, event.clientY, state.game.damagePerClick);
  }, true);

  function getState() {
    return { ...state.getPageStats(), destroyMode: state.game.destroyMode, score: state.game.score, bestScore: state.game.bestScore, ready: state.game.ready, scanned: state.game.scanned };
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'scan_page') {
      sendResponse({ ...state.scanPage(), destroyMode: state.game.destroyMode, score: state.game.score, bestScore: state.game.bestScore, scanned: true });
      return false;
    }
    if (request.action === 'get_state') {
      sendResponse(getState());
      return false;
    }
    if (request.action === 'toggle_destroy') {
      if (!state.game.scanned) {
        sendResponse({ ...getState(), needsScan: true });
        return false;
      }
      state.game.destroyMode = !state.game.destroyMode;
      if (!state.game.destroyMode) {
        state.clearHover();
        tooltip.hide();
      }
      sendResponse(getState());
      return false;
    }
    if (request.action !== 'restore_page') return false;

    const finishedScore = state.game.score;
    const pageStats = state.getPageStats();
    state.restorePage();
    tooltip.hide();
    if (finishedScore <= 0) {
      sendResponse({ ...getState(), savedResult: false });
      return false;
    }

    chrome.runtime.sendMessage({
      type: 'site_siege.record_round',
      result: {
        hostname: window.location.hostname || 'local',
        title: document.title || window.location.hostname || 'Pagină fără titlu',
        score: finishedScore,
        initialHP: pageStats.totalMaxHP,
        remainingHP: pageStats.totalHP,
        hpRemoved: Math.max(0, pageStats.totalMaxHP - pageStats.totalHP),
        destroyedAt: new Date().toISOString()
      }
    }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        sendResponse({ ...getState(), savedResult: false, saveError: true });
        return;
      }
      sendResponse({ ...getState(), savedResult: true, creditsEarned: response.creditsEarned, credits: response.credits });
    });
    return true;
  });
})();
