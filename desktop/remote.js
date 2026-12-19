// Phone remote: while switched on, a phone on the same Wi-Fi can open the settings
// and change them. Every change needs the 6-digit PIN shown on the masjid computer.
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const posters = require('./posters');

const PORT = 8787;
const KEY = 'miqaat.settings.v1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

let ctx = null, server = null, tokens = new Set();
const fails = new Map();

const newPin = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
function addresses() {
  // Prefer the masjid Wi-Fi or cable address (192.168.x, 10.x, 172.16-31.x) over VPN adapters such as Tailscale (100.64-127.x).
  const rank = ip => /^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip) ? 9 : 5;
  const ips = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' || a.internal || /^169\.254\./.test(a.address)) continue;
    const vpn = /tailscale|zerotier|vpn|virtual|vmware|hyper-v|vethernet|wsl|docker|loopback/i.test(name);
    ips.push({ ip: a.address, r: rank(a.address) + (vpn ? 10 : 0) });
  }
  return ips.sort((x, y) => x.r - y.r).map(x => `http://${x.ip}:${PORT}/`);
}
async function info() {
  const p = ctx.prefs().remote, urls = server ? addresses() : [];
  let qr = '';
  if (urls[0]) { try { qr = await require('qrcode').toDataURL(urls[0], { margin: 1, width: 220, color: { dark: '#0f4436', light: '#ffffff' } }); } catch (e) { qr = ''; } }
  return { on: !!p.on, running: !!server, pin: p.pin, urls, qr, port: PORT };
}

function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function raw(req, limit) {
  return new Promise((ok, bad) => {
    let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > limit) { bad(new Error('too big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts)));
    req.on('error', bad);
  });
}
function body(req, limit = 8 * 1024 * 1024) {
  return new Promise((ok, bad) => {
    let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > limit) { bad(new Error('too big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')));
    req.on('error', bad);
  });
}
const authed = (req, u) => tokens.has(String(req.headers.authorization || '').replace(/^Bearer /, '') || (u && u.searchParams.get('t')) || '');

async function handle(req, res) {
  const u = new URL(req.url, 'http://x');
  const win = ctx.getWin();
  if (u.pathname === '/' || u.pathname === '/app' || u.pathname === '/app/') { res.writeHead(302, { Location: '/app/index.html?remote=1' }); return res.end(); }

  if (u.pathname === '/api/login' && req.method === 'POST') {
    const ip = req.socket.remoteAddress, f = fails.get(ip) || { n: 0, t: 0 };
    if (f.n >= 5 && Date.now() - f.t < 60000) return json(res, 429, { error: 'wait' });
    let pin = '';
    try { pin = String(JSON.parse(await body(req, 1000)).pin || ''); } catch (e) { /* bad body */ }
    if (pin && pin === ctx.prefs().remote.pin) { fails.delete(ip); const t = crypto.randomBytes(24).toString('hex'); tokens.add(t); return json(res, 200, { token: t }); }
    fails.set(ip, { n: (Date.now() - f.t < 60000 ? f.n : 0) + 1, t: Date.now() });
    return json(res, 401, { error: 'pin' });
  }
  if (u.pathname === '/api/settings') {
    if (!authed(req)) return json(res, 401, { error: 'pin' });
    if (!win) return json(res, 503, { error: 'busy' });
    if (req.method === 'GET') {
      const s = await win.webContents.executeJavaScript(`localStorage.getItem(${JSON.stringify(KEY)})`);
      return json(res, 200, { settings: s ? JSON.parse(s) : {} });
    }
    if (req.method === 'PUT') {
      let s;
      try { s = JSON.parse(await body(req)); } catch (e) { return json(res, 400, { error: 'bad' }); }
      if (!s || typeof s !== 'object' || Array.isArray(s)) return json(res, 400, { error: 'bad' });
      win.webContents.send('remote:settings', s);
      return json(res, 200, { ok: true });
    }
  }

  // Posters: the phone sends a picture it has already made screen sized; this computer checks it and keeps it.
  const pm = u.pathname.match(/^\/api\/posters(?:\/([a-f0-9]{16})(?:\.jpg)?)?$/);
  if (pm) {
    if (!authed(req, u)) return json(res, 401, { error: 'pin' });
    if (req.method === 'POST' && !pm[1]) {
      let buf; try { buf = await raw(req, 12 * 1024 * 1024); } catch (e) { return json(res, 413, { error: 'size' }); }
      const out = posters.add(buf);
      return json(res, out.error ? (out.error === 'full' ? 409 : 400) : 200, out);
    }
    if (req.method === 'GET' && pm[1]) {
      const f = posters.file(pm[1]);
      return fs.readFile(f, (err, data) => { if (err) return json(res, 404, { error: 'not found' }); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' }); res.end(data); });
    }
    if (req.method === 'DELETE' && pm[1]) { posters.remove(pm[1]); return json(res, 200, { ok: true }); }
    return json(res, 405, { error: 'method' });
  }

  // The settings page itself, served from the app's own copy of the dashboard.
  if (req.method === 'GET' && u.pathname.startsWith('/app/')) {
    const rel = decodeURIComponent(u.pathname.slice(5)) || 'index.html';
    const file = path.normalize(path.join(ctx.appDir, rel));
    if (!file.startsWith(ctx.appDir)) return json(res, 404, { error: 'not found' });
    fs.readFile(file, (err, data) => {
      if (err) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }
  json(res, 404, { error: 'not found' });
}

function listen() {
  if (server) return;
  server = http.createServer((req, res) => { handle(req, res).catch(() => { try { json(res, 500, { error: 'failed' }); } catch (e) { /* closed */ } }); });
  server.on('error', () => { server = null; });
  server.listen(PORT, '0.0.0.0');
}
function stop() { if (server) { server.close(); server = null; } tokens = new Set(); }

module.exports = {
  start(c) {
    ctx = c;
    const p = ctx.prefs().remote;
    if (!p.pin) { p.pin = newPin(); ctx.savePrefs(); }
    if (p.on) listen();
  },
  wire(ipc) {
    ipc.handle('remote:info', () => info());
    ipc.handle('remote:set', async (e, on) => {
      const p = ctx.prefs().remote; p.on = !!on; if (!p.pin) p.pin = newPin(); ctx.savePrefs();
      if (on) listen(); else stop();
      await new Promise(r => setTimeout(r, 300));
      return info();
    });
    ipc.handle('remote:newpin', () => { ctx.prefs().remote.pin = newPin(); ctx.savePrefs(); tokens = new Set(); return info(); });
  },
};
