/* Cube Game — Wiss New Year guest (unlocks January 1, 2027) */
(() => {
  'use strict';
  const unlockAt = new Date(2027, 0, 1, 0, 0, 0, 0); // local time
  const preview = new URLSearchParams(location.search).get('cgChristmasPreview') === '1';
  const isUnlocked = () => preview || Date.now() >= unlockAt.getTime();
  const button = document.getElementById('wissEventButton');
  const overlay = document.getElementById('wissEventOverlay');
  if (!button || !overlay) return;

  const status = button.querySelector('.wiss-event-status');
  const closeButton = overlay.querySelector('.wiss-close');
  const cake = overlay.querySelector('.wiss-party-cake');
  const eatButton = overlay.querySelector('.wiss-feed');
  const message = overlay.querySelector('.wiss-message');

  function updateLock() {
    const unlocked = isUnlocked();
    button.disabled = !unlocked;
    button.classList.toggle('is-locked', !unlocked);
    button.setAttribute('aria-label', unlocked ? 'Meet Wiss — New Year party' : 'Wiss unlocks January 1, 2027');
    status.textContent = unlocked ? 'MEET WISS' : 'LOCKED · JAN 1';
  }
  function openParty() {
    if (!isUnlocked()) return;
    overlay.hidden = false;
    document.body.classList.add('wiss-event-open');
  }
  function closeParty() {
    overlay.hidden = true;
    document.body.classList.remove('wiss-event-open');
  }

  button.addEventListener('click', openParty);
  closeButton.addEventListener('click', closeParty);
  overlay.addEventListener('click', event => { if (event.target === overlay) closeParty(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !overlay.hidden) closeParty(); });
  eatButton.addEventListener('click', () => {
    if (cake.classList.contains('is-eaten')) return;
    cake.classList.add('is-eaten');
    eatButton.disabled = true;
    message.textContent = 'Yum! Happy New Year! 🎉';
  });
  updateLock();
  // Re-check at the unlock moment even if the game stays open overnight.
  if (!preview) {
    const delay = Math.max(1000, unlockAt.getTime() - Date.now() + 50);
    window.setTimeout(updateLock, Math.min(delay, 2147483647));
  }
})();
