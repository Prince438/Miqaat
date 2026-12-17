// Miqaat for Windows: shows the dashboard full screen on the masjid TV, keeps it awake,
// recovers by itself, offers optional updates and an optional phone remote on the masjid Wi-Fi.
const { app, BrowserWindow, ipcMain, screen, powerSaveBlocker, protocol, net, shell: osShell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP_DIR = path.join(__dirname, 'app');
const PREFS_FILE = () => path.join(app.getPath('userData'), 'prefs.json');
const DEFAULT_PREFS = { startFullscreen: true, autostart: true, displayId: null, autoCheck: true, remote: { on: false, pin: '' } };

let win = null;
let prefs = null;
let quitting = false;

/* ---------------- one copy only ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

/* ---------------- preferences kept on this computer ---------------- */
function loadPrefs() {
  try { prefs = Object.assign({}, DEFAULT_PREFS, JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8'))); }
  catch (e) { prefs = JSON.parse(JSON.stringify(DEFAULT_PREFS)); }
  prefs.remote = Object.assign({ on: false, pin: '' }, prefs.remote || {});
}
function savePrefs() { try { fs.writeFileSync(PREFS_FILE(), JSON.stringify(prefs, null, 2)); } catch (e) { /* read-only profile: keep in memory */ } }
function applyAutostart() {
  try { app.setLoginItemSettings({ openAtLogin: !!prefs.autostart, args: ['--autostart'] }); } catch (e) { /* not allowed on this PC */ }
}

/* ---------------- the dashboard files, served from inside the app ---------------- */
// A fixed address (miqaat://app/) keeps the masjid's settings in the same place across updates.
protocol.registerSchemesAsPrivileged([{ scheme: 'miqaat', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
function serveFiles() {
  protocol.handle('miqaat', req => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

/* ---------------- choosing the screen ---------------- */
function targetDisplay() {
  const all = screen.getAllDisplays();
  return all.find(d => d.id === prefs.displayId) || screen.getPrimaryDisplay();
}
function placeOnDisplay(full) {
  if (!win) return;
  const d = targetDisplay();
  const wasFull = win.isFullScreen();
  if (wasFull) win.setFullScreen(false);
  const b = d.workArea;
  win.setBounds({ x: b.x + Math.round(b.width * 0.1), y: b.y + Math.round(b.height * 0.1), width: Math.round(b.width * 0.8), height: Math.round(b.height * 0.8) });
  if (full === undefined ? wasFull : full) setTimeout(() => { win.setBounds(d.bounds); win.setFullScreen(true); }, 150);
}
function displayList() {
  const prim = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id, n: i + 1, primary: d.id === prim, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
    label: d.label || '', chosen: d.id === targetDisplay().id,
  }));
}

/* ---------------- the window ---------------- */
function createWindow() {
  const d = targetDisplay(), b = d.workArea;
  win = new BrowserWindow({
    x: b.x + Math.round(b.width * 0.1), y: b.y + Math.round(b.height * 0.1), width: Math.round(b.width * 0.8), height: Math.round(b.height * 0.8),
    backgroundColor: '#0b1f1a', show: false, title: 'Miqaat', icon: path.join(APP_DIR, 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('miqaat://app/index.html');
  win.once('ready-to-show', () => {
    win.show();
    if (prefs.startFullscreen) { win.setBounds(d.bounds); win.setFullScreen(true); }
  });
  // Links to the website open in the normal browser, not inside the masjid screen.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) osShell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('miqaat://')) { e.preventDefault(); if (/^https?:/.test(url)) osShell.openExternal(url); } });

  // Self-recovery: if the page crashes or freezes, bring it back.
  win.webContents.on('render-process-gone', () => { if (!quitting) setTimeout(() => win && win.reload(), 2000); });
  let hang = null;
  win.on('unresponsive', () => { hang = setTimeout(() => win && win.webContents.forcefullyCrashRenderer(), 30000); });
  win.on('responsive', () => { clearTimeout(hang); });
  win.on('closed', () => { win = null; });
}

// If a screen is unplugged or the TV turns off and on, put Miqaat back where it belongs.
function watchScreens() {
  const again = () => setTimeout(() => { if (win && win.isFullScreen()) placeOnDisplay(true); }, 1500);
  screen.on('display-added', again);
  screen.on('display-removed', again);
}

/* ---------------- updates: only when the masjid chooses ---------------- */
let updater = null, lastCheck = 0, autoCheck = () => {};
// No release published yet (or none readable) is not a fault: tell them they're up to date.
function updError(e) {
  const m = String((e && e.message) || e);
  if (/\b40[14]\b|No published versions|Unable to find latest version|Cannot find latest|latest\.yml/i.test(m)) return { state: 'none' };
  return { state: 'error', message: m.split('\n')[0].slice(0, 200) };
}
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
function setupUpdates() {
  if (!app.isPackaged) return;
  try { updater = require('electron-updater').autoUpdater; } catch (e) { return; }
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  // One clean download pass with one progress bar (no partial download first, then a full one).
  updater.disableDifferentialDownload = true;
  // Keep a short record of what the updater did, for fixing problems.
  const logFile = path.join(app.getPath('userData'), 'updates.log');
  const log = (lvl, m) => { try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + lvl + ' ' + m + '\n'); } catch (e) { /* ignore */ } };
  updater.logger = { info: m => log('info', m), warn: m => log('warn', m), error: m => log('error', m), debug: () => {} };
  updater.on('checking-for-update', () => send('upd', { state: 'checking' }));
  updater.on('update-available', i => send('upd', { state: 'available', version: i.version, notes: typeof i.releaseNotes === 'string' ? i.releaseNotes.replace(/<[^>]+>/g, '').trim() : '' }));
  updater.on('update-not-available', () => send('upd', { state: 'none' }));
  updater.on('download-progress', p => send('upd', { state: 'downloading', percent: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', i => send('upd', { state: 'ready', version: i.version }));
  updater.on('error', e => send('upd', updError(e)));
  // Check shortly after opening, every 3 hours, and when settings are opened if the last check was over 30 minutes ago.
  autoCheck = (minGap = 0) => {
    if (!prefs.autoCheck || Date.now() - lastCheck < minGap) return;
    lastCheck = Date.now();
    updater.checkForUpdates().catch(() => {});
  };
  setTimeout(() => autoCheck(), 15 * 1000);
  setInterval(() => autoCheck(), 3 * 60 * 60 * 1000);
}

/* ---------------- talking to the dashboard ---------------- */
function wireIpc() {
  ipcMain.handle('prefs:get', () => prefs);
  ipcMain.handle('prefs:set', (e, p) => {
    Object.assign(prefs, p || {});
    savePrefs();
    if ('autostart' in (p || {})) applyAutostart();
    return prefs;
  });
  ipcMain.on('win:fullscreen', () => {
    if (!win) return;
    if (win.isFullScreen()) win.setFullScreen(false);
    else { win.setBounds(targetDisplay().bounds); win.setFullScreen(true); }
  });
  ipcMain.on('win:leave', () => { if (win && win.isFullScreen()) win.setFullScreen(false); });
  ipcMain.on('app:quit', () => { quitting = true; app.quit(); });
  ipcMain.handle('app:version', () => app.getVersion());

  ipcMain.handle('screens:list', () => displayList());
  ipcMain.handle('screens:set', (e, id) => { prefs.displayId = id; savePrefs(); placeOnDisplay(true); return displayList(); });

  ipcMain.on('upd:auto', () => autoCheck(30 * 60 * 1000));
  ipcMain.handle('upd:check', async () => {
    lastCheck = Date.now();
    if (!updater) { send('upd', { state: app.isPackaged ? 'error' : 'dev', message: 'Updates work in the installed app.' }); return; }
    try { await updater.checkForUpdates(); } catch (e) { send('upd', updError(e)); }
  });
  ipcMain.handle('upd:download', async () => { if (updater) { try { await updater.downloadUpdate(); } catch (e) { send('upd', { state: 'error', message: String(e.message || e).split('\n')[0] }); } } });
  ipcMain.on('upd:install', () => { if (updater) { quitting = true; setTimeout(() => updater.quitAndInstall(true, true), 1200); } });

  remote.wire(ipcMain);
}

/* ---------------- phone remote on the masjid Wi-Fi ---------------- */
const remote = require('./remote');

/* ---------------- start ---------------- */
process.on('uncaughtException', e => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'errors.log'), new Date().toISOString() + ' ' + (e.stack || e) + '\n'); } catch (x) { /* ignore */ } });

app.whenReady().then(() => {
  loadPrefs();
  if (!fs.existsSync(PREFS_FILE())) { savePrefs(); applyAutostart(); }
  serveFiles();
  wireIpc();
  createWindow();
  watchScreens();
  setupUpdates();
  // Keep the screen on and the PC awake while Miqaat is showing.
  powerSaveBlocker.start('prevent-display-sleep');
  remote.start({ getWin: () => win, prefs: () => prefs, savePrefs, appDir: APP_DIR });
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
