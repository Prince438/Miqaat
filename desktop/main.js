// Miqaat for Windows: shows the dashboard full screen on the masjid TV, keeps it awake,
// recovers by itself, offers optional updates and an optional phone remote on the masjid Wi-Fi.
const { app, BrowserWindow, ipcMain, screen, powerSaveBlocker, protocol, net, shell: osShell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const posters = require('./posters');

const APP_DIR = path.join(__dirname, 'app');
const PREFS_FILE = () => path.join(app.getPath('userData'), 'prefs.json');
const DEFAULT_PREFS = { startFullscreen: true, autostart: false, displayIds: null, autoCheck: true, remote: { on: false, pin: '' } };

let prefs = null;
let quitting = false;

/* ---------------- one copy only ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', () => { const w = mainWin(); if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } });

/* ---------------- preferences kept on this computer ---------------- */
function loadPrefs() {
  try { prefs = Object.assign({}, DEFAULT_PREFS, JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8'))); }
  catch (e) { prefs = JSON.parse(JSON.stringify(DEFAULT_PREFS)); }
  prefs.remote = Object.assign({ on: false, pin: '' }, prefs.remote || {});
}
function savePrefs() { try { fs.writeFileSync(PREFS_FILE(), JSON.stringify(prefs, null, 2)); } catch (e) { /* read-only profile: keep in memory */ } }
// Exactly one "start with Windows" entry: clear any old or doubled entries, then add one if it's switched on.
function applyAutostart() {
  try {
    const items = (app.getLoginItemSettings({ args: ['--autostart'] }).launchItems) || [];
    for (const it of items) app.setLoginItemSettings({ openAtLogin: false, name: it.name, path: it.path, args: it.args });
    app.setLoginItemSettings({ openAtLogin: false });
    app.setLoginItemSettings({ openAtLogin: false, args: ['--autostart'] });
    if (prefs.autostart) app.setLoginItemSettings({ openAtLogin: true, name: 'Miqaat', path: process.execPath, args: ['--autostart'] });
  } catch (e) { /* not allowed on this PC */ }
}

/* ---------------- the dashboard files, served from inside the app ---------------- */
// A fixed address (miqaat://app/) keeps the masjid's settings in the same place across updates.
protocol.registerSchemesAsPrivileged([{ scheme: 'miqaat', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
function serveFiles() {
  protocol.handle('miqaat', req => {
    const u = new URL(req.url);
    if (u.hostname === 'posters') { const f = posters.file(decodeURIComponent(u.pathname).replace(/^\/+|\.jpg$/g, '')); return f && fs.existsSync(f) ? net.fetch(pathToFileURL(f).toString()) : new Response('Not found', { status: 404 }); }
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

/* ---------------- screens: Miqaat can show on one or several at once ---------------- */
// One window per chosen screen. They share the same settings; the first one is the main window.
const wins = new Map(); // display id -> window
// MIQAAT_TEST_SCREENS=2 splits one test screen into two, to try several screens without the hardware.
const allDisplays = () => {
  if (process.env.MIQAAT_TEST_SCREENS !== '2') return screen.getAllDisplays();
  const d = screen.getPrimaryDisplay(), w = Math.floor(d.bounds.width / 2), h = d.bounds.height;
  const mk = (id, x) => ({ id, label: 'Test ' + id, scaleFactor: 1, size: { width: w, height: h }, bounds: { x, y: 0, width: w, height: h }, workArea: { x, y: 0, width: w, height: h } });
  return [mk(1, 0), mk(2, w)];
};
const primaryDisplay = () => allDisplays()[0] && process.env.MIQAAT_TEST_SCREENS === '2' ? allDisplays()[0] : screen.getPrimaryDisplay();
const mainWin = () => { for (const w of wins.values()) if (!w.isDestroyed()) return w; return null; };
const allWins = () => [...wins.values()].filter(w => !w.isDestroyed());
function chosenIds() {
  const all = allDisplays().map(d => d.id);
  let ids = Array.isArray(prefs.displayIds) ? prefs.displayIds : (prefs.displayId != null ? [prefs.displayId] : []);
  ids = ids.filter(id => all.includes(id));
  return ids.length ? ids : [primaryDisplay().id];
}
function displayList() {
  const prim = primaryDisplay().id, on = chosenIds();
  return allDisplays().map((d, i) => ({
    id: d.id, n: i + 1, primary: d.id === prim, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
    label: d.label || '', chosen: on.includes(d.id),
  }));
}
const fullOn = (w, d) => { w.setBounds(d.bounds); w.setFullScreen(true); };
function openOn(d) {
  const b = d.workArea;
  const w = new BrowserWindow({
    x: b.x + Math.round(b.width * 0.1), y: b.y + Math.round(b.height * 0.1), width: Math.round(b.width * 0.8), height: Math.round(b.height * 0.8),
    backgroundColor: '#0b1f1a', show: false, title: 'Miqaat', icon: path.join(APP_DIR, 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  wins.set(d.id, w);
  w.loadURL('miqaat://app/index.html');
  w.once('ready-to-show', () => { w.show(); if (prefs.startFullscreen || wins.size > 1) fullOn(w, d); });
  // Links to the website open in the normal browser, not inside the masjid screen.
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) osShell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('miqaat://')) { e.preventDefault(); if (/^https?:/.test(url)) osShell.openExternal(url); } });
  // Self-recovery: if the page crashes or freezes, bring it back.
  w.webContents.on('render-process-gone', () => { if (!quitting) setTimeout(() => { if (!w.isDestroyed()) w.reload(); }, 2000); });
  let hang = null;
  w.on('unresponsive', () => { hang = setTimeout(() => { if (!w.isDestroyed()) w.webContents.forcefullyCrashRenderer(); }, 30000); });
  w.on('responsive', () => { clearTimeout(hang); });
  w.on('closed', () => { if (wins.get(d.id) === w) wins.delete(d.id); });
  return w;
}
// Open a window on every chosen screen, close windows on screens no longer chosen or unplugged.
let syncing = false;
function syncWindows() {
  const byId = new Map(allDisplays().map(d => [d.id, d]));
  if (!byId.size) return; // no screen reported yet (the PC is still starting): try again when one appears
  const want = chosenIds().filter(id => byId.has(id));
  syncing = true;
  try {
    // Open the new windows first, then close the ones no longer wanted, so Miqaat never has zero windows and quits.
    for (const id of want) {
      const d = byId.get(id), w = wins.get(id);
      if (!w || w.isDestroyed()) openOn(d);
      else if (w.isFullScreen()) { w.setFullScreen(false); setTimeout(() => { if (!w.isDestroyed()) fullOn(w, d); }, 150); }
    }
    for (const [id, w] of [...wins]) if (!want.includes(id)) { wins.delete(id); if (!w.isDestroyed()) w.destroy(); }
  } finally { setTimeout(() => { syncing = false; }, 500); }
}
// If a screen is unplugged or the TV turns off and on, put Miqaat back where it belongs.
function watchScreens() {
  let t = null;
  const again = () => { clearTimeout(t); t = setTimeout(syncWindows, 1500); };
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
const send = (ch, data) => { allWins().forEach(w => w.webContents.send(ch, data)); };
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
  // Check shortly after opening, every 3 hours, and each time settings are opened.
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
  // Full screen applies to the window that asked, on its own screen.
  const winOf = e => BrowserWindow.fromWebContents(e.sender);
  const dispOf = w => screen.getDisplayMatching(w.getBounds());
  ipcMain.on('win:fullscreen', e => {
    const w = winOf(e); if (!w) return;
    if (w.isFullScreen()) w.setFullScreen(false);
    else { const id = [...wins].find(([, x]) => x === w); const d = (id && allDisplays().find(x => x.id === id[0])) || dispOf(w); fullOn(w, d); }
  });
  ipcMain.on('win:leave', e => { const w = winOf(e); if (w && w.isFullScreen()) w.setFullScreen(false); });
  ipcMain.on('app:quit', () => { quitting = true; app.quit(); });
  ipcMain.handle('app:version', () => app.getVersion());

  ipcMain.handle('screens:list', () => displayList());
  ipcMain.handle('screens:set', (e, ids) => {
    ids = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(n => !Number.isNaN(n));
    if (!ids.length) return displayList();
    prefs.displayIds = ids; delete prefs.displayId; savePrefs();
    setTimeout(syncWindows, 50);
    return displayList();
  });

  // Opening settings checks right away (a few seconds' gap only stops two screens checking at once).
  ipcMain.handle('posters:add', (e, bytes) => posters.add(bytes));
  ipcMain.handle('posters:remove', (e, id) => posters.remove(id));
  ipcMain.handle('posters:prune', (e, keep) => posters.prune(keep));

  ipcMain.on('upd:auto', () => autoCheck(5 * 1000));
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
  if (!fs.existsSync(PREFS_FILE())) savePrefs();
  applyAutostart();
  serveFiles();
  wireIpc();
  // Started with Windows: give the screens and TV a few seconds to wake up before opening.
  const startedAtLogin = process.argv.includes('--autostart');
  setTimeout(syncWindows, startedAtLogin ? 6000 : 0);
  watchScreens();
  setupUpdates();
  // Keep the screen on and the PC awake while Miqaat is showing.
  powerSaveBlocker.start('prevent-display-sleep');
  remote.start({ getWin: () => mainWin(), prefs: () => prefs, savePrefs, appDir: APP_DIR });
});
app.on('before-quit', () => { quitting = true; });
// Quit when someone closes Miqaat, but not while windows are being moved between screens.
app.on('window-all-closed', () => { if (quitting || !syncing) app.quit(); });
