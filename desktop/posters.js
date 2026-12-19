// Posters: pictures the masjid puts on the screen, kept on this computer so they work offline.
// Every picture is opened and saved again as a fresh JPEG, so only real images are ever kept.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app, nativeImage } = require('electron');

const MAX = 20, LONG = 2400;
const dir = () => path.join(app.getPath('userData'), 'posters');
const okId = id => typeof id === 'string' && /^[a-f0-9]{16}$/.test(id);
const file = id => (okId(id) ? path.join(dir(), id + '.jpg') : null);
const count = () => { try { return fs.readdirSync(dir()).filter(f => /^[a-f0-9]{16}\.jpg$/.test(f)).length; } catch (e) { return 0; } };

function add(buf) {
  if (!buf || !buf.length || buf.length > 12 * 1024 * 1024) return { error: 'size' };
  if (count() >= MAX) return { error: 'full' };
  let img = nativeImage.createFromBuffer(Buffer.from(buf));
  if (img.isEmpty()) return { error: 'image' };
  let { width: w, height: h } = img.getSize();
  if (Math.max(w, h) > LONG) { const k = LONG / Math.max(w, h); img = img.resize({ width: Math.round(w * k), height: Math.round(h * k), quality: 'best' }); ({ width: w, height: h } = img.getSize()); }
  const id = crypto.randomBytes(8).toString('hex');
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(file(id), img.toJPEG(86));
  return { id, w, h };
}
function remove(id) { const f = file(id); if (f) { try { fs.unlinkSync(f); } catch (e) { /* already gone */ } } return true; }
// Drop pictures that no poster uses any more (after a reset or an import).
function prune(keep) {
  const k = new Set((keep || []).filter(okId));
  try { for (const f of fs.readdirSync(dir())) { const id = f.replace(/\.jpg$/, ''); if (okId(id) && !k.has(id)) fs.unlinkSync(path.join(dir(), f)); } } catch (e) { /* no folder yet */ }
  return true;
}

module.exports = { add, remove, prune, file, okId, MAX };
