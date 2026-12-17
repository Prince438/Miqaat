// Copies the dashboard (../app) into this folder so the desktop app carries it offline.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'app'), dst = path.join(__dirname, 'app');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: f => !/[\\/]sw\.js$/.test(f) });
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.copyFileSync(path.join(src, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
// electron-builder reads build/release-notes.md as the release notes.
fs.copyFileSync(path.join(__dirname, 'release-notes.md'), path.join(__dirname, 'build', 'release-notes.md'));
console.log('Copied the dashboard into desktop/app');
