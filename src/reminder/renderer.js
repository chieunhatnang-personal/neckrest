'use strict';

async function init() {
  const cycle = await window.electronAPI.getCurrentCycle();

  document.getElementById('title').textContent = cycle.message;
  document.getElementById('message').textContent =
    `${cycle.minutes} minutes have passed. Take a moment for yourself.`;

  document.getElementById('btn-dismiss').addEventListener('click', () => {
    window.electronAPI.dismissReminder();
  });
}

init();
