// Copies the dashboard (../app) into this folder so the desktop app carries it offline.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'app'), dst = path.join(__dirname, 'app');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: f => !/[\\/]sw\.js$/.test(f) });
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.copyFileSync(path.join(src, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
console.log('Copied the dashboard into desktop/app');
