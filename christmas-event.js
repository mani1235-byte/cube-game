/* Cube Game — New Year 2027 seasonal layer.
   Main menu: large decorative falling presents.
   Gameplay: snowfall + Santa arrival + small, sliceable gift-cube targets. */
(() => {
  'use strict';
  const preview = new URLSearchParams(location.search).get('cgChristmasPreview') === '1';
  const isEventDate = () => {
    const now = new Date();
    return now.getFullYear() === 2027 && now.getMonth() === 0 && now.getDate() === 1;
  };
  const isEnabled = () => preview || isEventDate();
  const isPlaying = () => document.body.classList.contains('is-playing');
  const boostBox = document.getElementById('cgChristmasBoost');
  const boostValue = document.getElementById('cgChristmasBoostValue');
  const boostWindow = document.getElementById('cgChristmasBoostWindow');
  let snowTimer = null;
  let menuPresentTimer = null;
  let momentTimer = null;
  let momentEndTimer = null;
  let snowLayer = null;
  let presentLayer = null;
  let santaMoment = false;
  let wasPlaying = false;

  function getBoost(now = new Date()) {
    const hour = now.getHours();
    if (hour < 12) return { multiplier: 2, window: '00:00–12:00' };
    if (hour < 13) return { multiplier: 4, window: '12:00–13:00' };
    if (hour < 18) return { multiplier: 8, window: '13:00–18:00' };
    return { multiplier: 16, window: '18:00–24:00' };
  }
  function updateBoost() {
    const active = isEnabled();
    document.body.classList.toggle('cg-christmas-event', active);
    if (boostBox) boostBox.hidden = !active;
    if (active && boostValue && boostWindow) {
      const boost = getBoost();
      boostValue.textContent = `×${boost.multiplier}`;
      boostWindow.textContent = boost.window;
    }
  }
  function makeLayer(className) {
    const layer = document.createElement('div');
    layer.className = className;
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    return layer;
  }
  function dropSnow() {
    if (!snowLayer || !isEnabled()) return;
    const flake = document.createElement('span');
    flake.className = 'cg-snowflake';
    flake.textContent = Math.random() > .5 ? '❄' : '·';
    flake.style.left = `${Math.random() * 100}%`;
    flake.style.fontSize = `${8 + Math.random() * 15}px`;
    flake.style.setProperty('--drift', `${Math.round(Math.random() * 150 - 75)}px`);
    flake.style.animationDuration = `${6 + Math.random() * 8}s`;
    snowLayer.appendChild(flake);
    setTimeout(() => flake.remove(), 15000);
  }
  function dropMenuPresent() {
    if (!presentLayer || !isEnabled() || isPlaying()) return;
    const present = document.createElement('span');
    present.className = 'cg-present-drop cg-menu-present';
    present.textContent = ['🎁', '🎀', '🧧'][Math.floor(Math.random() * 3)];
    present.style.left = `${Math.random() * 94}%`;
    present.style.setProperty('--drift', `${Math.round(Math.random() * 180 - 90)}px`);
    present.style.fontSize = `${42 + Math.random() * 34}px`;
    present.style.animationDuration = `${5 + Math.random() * 4}s`;
    presentLayer.appendChild(present);
    setTimeout(() => present.remove(), 10000);
  }
  function showSantaAlert() {
    const alert = document.createElement('div');
    alert.className = 'cg-santa-alert';
    alert.textContent = '🎅 SANTA HAS ARRIVED — SNOW & PRESENT STORM!';
    document.body.appendChild(alert);
    setTimeout(() => alert.remove(), 3600);
  }
  function showSantaCharacter() {
    const santa = document.createElement('div');
    santa.className = 'cg-santa-character';
    santa.setAttribute('aria-hidden', 'true');
    santa.textContent = '🎅🛷';
    document.body.appendChild(santa);
    setTimeout(() => santa.remove(), 6500);
  }
  function startSantaMoment() {
    if (!isEnabled() || !isPlaying() || santaMoment) return false;
    santaMoment = true;
    document.body.classList.add('cg-santa-moment');
    if (snowLayer) snowLayer.hidden = false;
    // Do not use decorative emoji presents over the game: the game creates
    // actual gift-cube targets, which use its normal slicing and reward logic.
    if (presentLayer) presentLayer.hidden = true;
    showSantaCharacter();
    showSantaAlert();
    momentEndTimer = setTimeout(() => {
      santaMoment = false;
      document.body.classList.remove('cg-santa-moment');
      scheduleNextMoment();
    }, 14000);
    return true;
  }
  function scheduleNextMoment() {
    clearTimeout(momentTimer);
    if (!isEnabled()) return;
    momentTimer = setTimeout(() => {
      if (isPlaying()) startSantaMoment();
      else scheduleNextMoment();
    }, 65000 + Math.random() * 45000);
  }
  function watchGameplayEntry() {
    const playing = isPlaying();
    if (playing && !wasPlaying) {
      clearTimeout(momentTimer);
      clearTimeout(momentEndTimer);
      santaMoment = false;
      startSantaMoment();
    }
    if (!playing && wasPlaying) {
      santaMoment = false;
      document.body.classList.remove('cg-santa-moment');
      if (snowLayer) snowLayer.hidden = false;
      if (presentLayer) presentLayer.hidden = false;
    }
    wasPlaying = playing;
  }
  function init() {
    if (!isEnabled()) return;
    snowLayer = makeLayer('cg-snow-layer');
    presentLayer = makeLayer('cg-present-rain');
    snowLayer.hidden = false;
    presentLayer.hidden = false;
    menuPresentTimer = setInterval(dropMenuPresent, 380);
    snowTimer = setInterval(dropSnow, 180);
    updateBoost();
    setInterval(updateBoost, 15000);
    setInterval(watchGameplayEntry, 100);
    watchGameplayEntry();
  }
  window.CGChristmasEvent = {
    isSantaMoment: () => santaMoment && isEnabled() && isPlaying(),
    isMenuPresentMode: () => isEnabled() && !isPlaying(),
    onPresentSliced: () => {
      const menuGift = isEnabled() && !isPlaying();
      if (!isEnabled() || (!santaMoment && !menuGift)) return;
      const baseReward = 5;
      const reward = baseReward * (window.WinBoostSystem?.getMultiplier?.() || 1);
      if (window.CoinSystem?.earn) window.CoinSystem.earn(reward, 'christmas-present');
      const toast = document.createElement('div');
      toast.className = 'cg-santa-alert';
      toast.textContent = `🎁 PRESENT SLICED · +${reward} COINS`;
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3000);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
