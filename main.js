'use strict';
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain } = require('electron');
const path = require('path');
const fs   = require('fs');

// ─── State ────────────────────────────────────────────────────────────────────
let tray            = null;
let reminderWindow  = null;
let settingsWindow  = null;
let countdownHandle = null;
let tooltipHandle   = null;
let cycleStartTime  = null;
let currentInterval = 20; // minutes
let currentCycleIdx = 0;

// ─── Settings ─────────────────────────────────────────────────────────────────
function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

const defaultCycles = [
  { minutes: 20, message: "Let's rest the neck" },
  { minutes: 45, message: "Let's stand up" },
  { minutes: 60, message: "Let's rest the eyes" },
];

function loadSettings() {
  const defaults = { cycles: defaultCycles, startOnBoot: false };
  try {
    const saved = JSON.parse(fs.readFileSync(getSettingsPath(), 'utf8'));
    // Migrate old format (single interval + snooze) to cycles
    if (!saved.cycles && saved.interval) {
      saved.cycles = [{ minutes: saved.interval, message: "Let's rest the neck" }];
      delete saved.interval;
      delete saved.snooze;
    }
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

function saveSettingsData(settings) {
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2));
}

// ─── Timer / cycle ────────────────────────────────────────────────────────────
function startCycle() {
  clearTimeout(countdownHandle);
  clearInterval(tooltipHandle);

  const { cycles } = loadSettings();
  if (!cycles.length) return;

  // Wrap around if needed
  if (currentCycleIdx >= cycles.length) currentCycleIdx = 0;

  const cycle = cycles[currentCycleIdx];
  currentInterval = cycle.minutes;
  cycleStartTime  = Date.now();

  countdownHandle = setTimeout(showReminder, currentInterval * 60 * 1000);
  tooltipHandle   = setInterval(updateTrayTooltip, 5000);
  updateTrayTooltip();
}

function updateTrayTooltip() {
  if (!tray) return;
  const elapsed   = (Date.now() - cycleStartTime) / 1000;
  const remaining = Math.max(0, currentInterval * 60 - elapsed);
  const m = Math.floor(remaining / 60);
  const s = Math.floor(remaining % 60);
  const label = `AssRest \u2014 next reminder in ${m}m ${s}s`;
  tray.setToolTip(label);
  updateContextMenu(label);
}

// ─── Reminder window ──────────────────────────────────────────────────────────
function showReminder() {
  clearTimeout(countdownHandle);
  clearInterval(tooltipHandle);

  const { cycles } = loadSettings();
  const cycle = cycles[currentCycleIdx] || cycles[0] || { minutes: 20, message: "Let's rest the neck" };

  if (tray) {
    tray.setToolTip(`AssRest \u2014 ${cycle.message}`);
    updateContextMenu(cycle.message);
  }

  if (reminderWindow) {
    reminderWindow.focus();
    return;
  }

  reminderWindow = new BrowserWindow({
    width: 520,
    height: 380,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    center: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  reminderWindow.loadFile(path.join(__dirname, 'src', 'reminder', 'index.html'));
  reminderWindow.on('closed', () => { reminderWindow = null; });
}

// ─── Settings window ──────────────────────────────────────────────────────────
function openSettings() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 480,
    height: 600,
    minWidth: 400,
    minHeight: 400,
    title: 'AssRest Settings',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.loadFile(path.join(__dirname, 'src', 'settings', 'index.html'));
  settingsWindow.on('closed', () => { settingsWindow = null; });
}

// ─── Tray ─────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');

  // Auto-generate icons if missing
  if (!fs.existsSync(iconPath)) {
    require('./scripts/generate-icon');
  }

  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon);
  tray.setToolTip('AssRest');
  tray.on('click', () => tray.popUpContextMenu());
  tray.on('double-click', () => openSettings());
  updateContextMenu('Starting\u2026');
}

function updateContextMenu(statusLabel) {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: 'AssRest', enabled: false },
    { label: statusLabel || '\u2026', enabled: false },
    { type: 'separator' },
    { label: 'Settings', click: openSettings },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

// ─── IPC handlers ─────────────────────────────────────────────────────────────
ipcMain.on('dismiss-reminder', () => {
  if (reminderWindow) reminderWindow.close();
  // Advance to next cycle
  currentCycleIdx++;
  startCycle();
});

ipcMain.handle('get-settings', () => loadSettings());

ipcMain.handle('get-current-cycle', () => {
  const { cycles } = loadSettings();
  const cycle = cycles[currentCycleIdx] || cycles[0] || { minutes: 20, message: "Let's rest the neck" };
  return cycle;
});

ipcMain.on('save-settings', (event, settings) => {
  saveSettingsData(settings);
  if (process.platform === 'win32') {
    app.setLoginItemSettings({ openAtLogin: !!settings.startOnBoot });
  }
  currentCycleIdx = 0;
  startCycle();
});

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  app.setAppUserModelId('com.assrest.app');
  createTray();
  startCycle();
});

// Keep app alive in the tray — do NOT call app.quit() here
app.on('window-all-closed', () => {});

app.on('before-quit', () => {
  clearTimeout(countdownHandle);
  clearInterval(tooltipHandle);
});
