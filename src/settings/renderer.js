'use strict';

async function init() {
  const settings = await window.electronAPI.getSettings();

  const cyclesList = document.getElementById('cycles-list');
  const bootInput  = document.getElementById('start-on-boot');
  const status     = document.getElementById('status');

  bootInput.checked = settings.startOnBoot;

  // ─── Cycle rows ──────────────────────────────────────────────────────────
  function createCycleRow(cycle, index) {
    const row = document.createElement('div');
    row.className = 'cycle-row';
    row.innerHTML =
      `<span class="cycle-num">${index + 1}</span>` +
      `<input type="number" class="cycle-minutes" min="1" max="240" value="${cycle.minutes}">` +
      `<span class="unit">min</span>` +
      `<input type="text" class="cycle-message" placeholder="Reminder message" value="${escapeHtml(cycle.message)}">` +
      `<button class="btn-remove" title="Remove cycle">\u00d7</button>`;

    row.querySelector('.btn-remove').addEventListener('click', () => {
      row.remove();
      renumberRows();
    });

    return row;
  }

  function renumberRows() {
    const rows = cyclesList.querySelectorAll('.cycle-row');
    rows.forEach((row, i) => {
      row.querySelector('.cycle-num').textContent = i + 1;
    });
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Populate existing cycles
  settings.cycles.forEach((cycle, i) => {
    cyclesList.appendChild(createCycleRow(cycle, i));
  });

  // Add cycle button
  document.getElementById('btn-add-cycle').addEventListener('click', () => {
    const count = cyclesList.querySelectorAll('.cycle-row').length;
    cyclesList.appendChild(createCycleRow({ minutes: 20, message: '' }, count));
  });

  // ─── Save ────────────────────────────────────────────────────────────────
  document.getElementById('btn-save').addEventListener('click', () => {
    const rows = cyclesList.querySelectorAll('.cycle-row');
    const cycles = [];
    rows.forEach((row) => {
      const minutes = Math.max(1, Math.min(240, Number(row.querySelector('.cycle-minutes').value) || 20));
      const message = row.querySelector('.cycle-message').value.trim() || "Time for a break";
      cycles.push({ minutes, message });
    });

    if (cycles.length === 0) {
      cycles.push({ minutes: 20, message: "Let's rest the neck" });
    }

    const newSettings = {
      cycles,
      startOnBoot: bootInput.checked,
    };
    window.electronAPI.saveSettings(newSettings);
    status.textContent = 'Saved!';
    setTimeout(() => { status.textContent = ''; }, 2000);
  });

  document.getElementById('btn-cancel').addEventListener('click', () => {
    window.close();
  });
}

init();
