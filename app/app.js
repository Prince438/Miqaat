/* Miqaat: masjid salaah time dashboard. Everything runs locally; nothing is fetched from the internet. */
(function () {
'use strict';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const PRAYERS = [
  { k: 'fajr', en: 'Fajr', ar: 'الفجر' },
  { k: 'zuhr', en: 'Zuhr', ar: 'الظهر' },
  { k: 'asr', en: 'Asr', ar: 'العصر' },
  { k: 'maghrib', en: 'Maghrib', ar: 'المغرب' },
  { k: 'isha', en: 'Isha', ar: 'العشاء' },
];
const HIJRI_MONTHS = ['Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani", 'Jumada al-Ula', 'Jumada al-Ukhra', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhul Qa'dah", 'Dhul Hijjah'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const KEY = 'miqaat.settings.v1';

const DEFAULTS = {
  masjid: { name: 'Masjid', nameAr: '' },
  loc: { lat: -26.553, lng: 27.944 },
  source: 'calculated',
  calc: { method: 'Karachi', madhab: 'Hanafi', fajrAngle: 18, ishaAngle: 18, adjust: { fajr: 0, sunrise: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 } },
  timetable: null,
  overrides: {},
  monthLock: {},
  ownClock: { on: false, offset: 0 },
  ui: { settings: 'simple' },
  jamaat: {
    fajr: { mode: 'fixed', time: '04:30', offset: 30 },
    zuhr: { mode: 'fixed', time: '13:00', offset: 30 },
    asr: { mode: 'fixed', time: '17:00', offset: 20 },
    maghrib: { mode: 'offset', time: '18:45', offset: 5 },
    isha: { mode: 'fixed', time: '20:20', offset: 20 },
  },
  adhaan: {
    fajr: { mode: 'fixed', time: '04:00', offset: 0 }, zuhr: { mode: 'fixed', time: '12:15', offset: 0 }, asr: { mode: 'fixed', time: '16:45', offset: 0 },
    maghrib: { mode: 'auto', time: '18:40', offset: 0 }, isha: { mode: 'fixed', time: '20:05', offset: 0 },
  },
  jumuah: { show: true, adhaan: '12:30', khutbah: '12:45', salaah: '13:15', khutbahShow: true },
  hijri: { adjust: 0, atMaghrib: true, extra30: null, follow: 'local' },
  display: { theme: 'midnight', clock: 'analogue', h24: false, seconds: true, nightDim: false, shift: true, lang: 'en', arDigits: false, depth: true, noticeAnim: 'sweep', roll: true, sky: true, shimmer: true, table: 'rows', tdepth: true, tintro: true, tlight: true, tprog: true, colOp: 90, backOn: true, backOp: 30, backCol: 100, pstyle: 'scroll', panim: 'twin', pspeed: 'slowest', pglow: 'bright' },
  posters: { list: [], secs: 20, after: 5, every: 15 },
  newMonth: { show: false, days: 3, after: 10, off: null, custom: null }, // off and custom are keyed by month, so they are kept whole
  notify: { begins: true, before: 10, seconds: 45, chime: false, timed: [], janazahEvery: 10, nikahEvery: 15, nikahSeconds: 60, janazahSeconds: 60 },
  janazah: [],
  nikah: [],
  alert: { enabled: true, minutes: 8, chime: true, text: 'Please switch your phone to silent' },
  notices: ['Open settings with the round button in the corner to add your masjid name, jamaat times and announcements.'],
  reminders: { builtin: true, custom: [], seconds: 25 },
};

/* ---------------- settings store ---------------- */
function merge(base, extra) {
  if (Array.isArray(base) || base === null || typeof base !== 'object') return extra === undefined ? base : extra;
  const out = {};
  for (const k of Object.keys(base)) out[k] = merge(base[k], extra && typeof extra === 'object' ? extra[k] : undefined);
  return out;
}
function load() {
  try { return merge(DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return merge(DEFAULTS, {}); }
}
let S = load();
let rev = 0;
let remotePush = null, REMOTE = null;
function save() { rev++; if (remotePush) { remotePush(); return; } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable: keep running with in-memory settings */ } }
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

/* ---------------- time helpers ---------------- */
const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const mdKey = d => pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
function at(day, hm) {
  if (!hm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hm); if (!m) return null;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), +m[1], +m[2], 0);
}
function fmt(d) {
  if (!d) return '--:--';
  let h = d.getHours(); const m = pad(d.getMinutes());
  if (S.display.h24) return pad(h) + ':' + m;
  h = h % 12 || 12; return h + ':' + m;
}
const hoursOf = d => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;

/* ---------------- screen language ---------------- */
/* Wording for the masjid screen comes from lang.js; Quran and hadith translations from content.js. The settings panel stays in English. */
const LANGS = window.LANGS || { en: {} };
const LG = () => LANGS[S.display.lang] || LANGS.en;
/* Arabic and Urdu screens can show numbers in Arabic-Indic digits (٤:٠٧) */
const useDigits = () => !!(S.display.arDigits && LG().digits);
const dg = str => (useDigits() ? String(str).replace(/[0-9]/g, n => LG().digits[n]) : String(str));
const fmtS = d => dg(fmt(d));
const T = (k, v) => { let x = LG()[k]; if (x == null) x = LANGS.en[k]; return dg(String(x == null ? '' : x).replace(/\{(\w)\}/g, (m, n) => (v && v[n] != null ? v[n] : ''))); };
const pName = (k, friday) => (LG().prayers || LANGS.en.prayers)[k === 'zuhr' && friday ? 'jumuah' : k];
const dateWords = (d, opts) => { try { return d.toLocaleDateString((useDigits() && LG().digitLocale) || LG().locale || 'en-GB', opts); } catch (e) { return d.toLocaleDateString('en-GB', opts); } };
/* Default wording the masjid hasn't changed follows the screen language. */
const isDefault = (val, en) => !val || val.trim() === en;

/* ---------------- salaah times for a day ---------------- */
function calculate(day) {
  const A = window.adhan;
  const c = new A.Coordinates(+S.loc.lat || 0, +S.loc.lng || 0);
  const mk = () => {
    let p;
    if (S.calc.method === 'Custom' || !A.CalculationMethod[S.calc.method]) {
      p = A.CalculationMethod.Other(); p.fajrAngle = +S.calc.fajrAngle || 18; p.ishaAngle = +S.calc.ishaAngle || 18;
    } else p = A.CalculationMethod[S.calc.method]();
    p.madhab = S.calc.madhab === 'Hanafi' ? A.Madhab.Hanafi : A.Madhab.Shafi;
    return p;
  };
  const p = mk(); const a = S.calc.adjust;
  p.adjustments = { fajr: +a.fajr || 0, sunrise: +a.sunrise || 0, dhuhr: +a.zuhr || 0, asr: +a.asr || 0, maghrib: +a.maghrib || 0, isha: +a.isha || 0 };
  const t = new A.PrayerTimes(c, day, p);
  const p0 = mk(); p0.methodAdjustments = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  const plain = new A.PrayerTimes(c, day, p0), noon = plain.dhuhr; // without any minute adjustments: true solar noon and sunset
  const ok = x => (x instanceof Date && !isNaN(x) ? x : null);
  return { fajr: ok(t.fajr), sunrise: ok(t.sunrise), zuhr: ok(t.dhuhr), asr: ok(t.asr), maghrib: ok(t.maghrib), isha: ok(t.isha), zawaal: ok(noon), sunset: ok(plain.maghrib) };
}

const cache = new Map();
function dayInfo(day, noOverride) {
  const ck = dayKey(day) + '#' + rev + (noOverride ? 'b' : '');
  if (cache.has(ck)) return cache.get(ck);
  if (cache.size > 12) cache.clear();
  let begins, ttRow = null, note = '';
  if (S.source === 'timetable') {
    if (S.timetable) ttRow = S.timetable[mdKey(day)] || (mdKey(day) === '02-29' ? S.timetable['02-28'] : null);
    if (ttRow) {
      begins = {};
      for (const k of ['fajr', 'sunrise', 'zuhr', 'asr', 'maghrib', 'isha', 'zawaal', 'sunset']) begins[k] = at(day, ttRow[k]);
      if (!begins.sunset) begins.sunset = begins.maghrib;
    } else note = S.timetable ? 'No timetable entry for this date, so calculated times are shown.' : 'No timetable loaded yet, so calculated times are shown.';
  }
  if (!begins) begins = calculate(day);
  const friday = day.getDay() === 5 && S.jumuah.show;
  // times changed by hand for this one date, in the Month tab
  const ov = noOverride ? null : (S.overrides || {})[dayKey(day)];
  if (ov) for (const k of ['sunrise', 'zawaal', 'sunset']) if (ov[k]) begins[k] = at(day, ov[k]) || begins[k];
  const jamaat = {}, adhaan = {};
  for (const { k } of PRAYERS) {
    // the adhaan: when the salaah time begins, unless the masjid sets its own
    const a = (S.adhaan || {})[k] || { mode: 'auto' }; let ad = begins[k];
    if (ttRow && ttRow['a_' + k]) ad = at(day, ttRow['a_' + k]);
    else if (a.mode === 'fixed') ad = at(day, a.time) || begins[k];
    else if (a.mode === 'offset' && begins[k]) ad = new Date(begins[k].getTime() + (+a.offset || 0) * 60000);
    if (k === 'zuhr' && friday) ad = at(day, S.jumuah.adhaan) || ad;
    if (ov && ov['a_' + k]) ad = at(day, ov['a_' + k]) || ad;
    adhaan[k] = ad;
    const j = S.jamaat[k]; let t = null;
    if (ttRow && ttRow['j_' + k]) t = at(day, ttRow['j_' + k]);
    else if (j.mode === 'fixed') t = at(day, j.time);
    else if (ad) t = new Date(ad.getTime() + (+j.offset || 0) * 60000);
    if (k === 'zuhr' && friday) t = at(day, S.jumuah.salaah) || t;
    if (ov && ov['j_' + k]) t = at(day, ov['j_' + k]) || t;
    jamaat[k] = t;
  }
  const info = { day, begins, adhaan, jamaat, friday, note };
  cache.set(ck, info);
  return info;
}

/* Which salaah's time it is now, and which jamaat comes next. */
function status(now) {
  const today = dayInfo(now), tomorrow = dayInfo(addDays(now, 1)), b = today.begins;
  let current = null;
  if (b.fajr && now < b.fajr) current = 'isha';
  else if (b.sunrise && now < b.sunrise) current = 'fajr';
  else if (b.zuhr && now < b.zuhr) current = null;
  else if (b.asr && now < b.asr) current = 'zuhr';
  else if (b.maghrib && now < b.maghrib) current = 'asr';
  else if (b.isha && now < b.isha) current = 'maghrib';
  else current = 'isha';
  let next = null, running = null;
  for (const info of [today, tomorrow]) {
    for (const p of PRAYERS) {
      const t = info.jamaat[p.k]; if (!t) continue;
      if (info === today && now >= t && now - t < (+S.alert.minutes || 0) * 60000) running = { p, t, info };
      if (!next && t > now) next = { p, t, info, isToday: info === today };
    }
    if (next) break;
  }
  return { today, current, next, running };
}

/* ---------------- dial ---------------- */
const NS = 'http://www.w3.org/2000/svg';
function pt(r, h) { const a = (h - 12) / 24 * 2 * Math.PI; return [500 + r * Math.sin(a), 500 - r * Math.cos(a)]; }
function arc(r, h1, h2) {
  if (h2 <= h1) h2 += 24;
  const [x1, y1] = pt(r, h1), [x2, y2] = pt(r, h2);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${h2 - h1 > 12 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}
function el(name, attrs, text) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}
function star(R, r, n, rot) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n; const q = i % 2 ? r : R; pts.push((500 + q * Math.sin(a)).toFixed(1) + ',' + (500 - q * Math.cos(a)).toFixed(1)); }
  return pts.join(' ');
}
/* Gradients for the raised metal, domed face and bead. They follow the theme colours and only show when depth is on. */
function depthDefs(svg) {
  const d = el('defs', {});
  d.innerHTML = `
    <linearGradient id="gMetal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" style="stop-color:var(--metal-pale)"/><stop offset=".35" style="stop-color:var(--metal)"/>
      <stop offset=".6" style="stop-color:var(--bevel-dark)"/><stop offset=".8" style="stop-color:var(--metal)"/><stop offset="1" style="stop-color:var(--metal-pale)"/>
    </linearGradient>
    <radialGradient id="gFace" cx=".38" cy=".3" r=".85">
      <stop offset="0" style="stop-color:var(--lift)"/><stop offset=".7" style="stop-color:var(--ground)"/><stop offset="1" style="stop-color:var(--ground-deep)"/>
    </radialGradient>
    <radialGradient id="gBead" cx=".35" cy=".3" r=".8">
      <stop offset="0" stop-color="#fff"/><stop offset=".45" style="stop-color:var(--text)"/><stop offset="1" style="stop-color:var(--bevel-dark)"/>
    </radialGradient>
    <linearGradient id="gNiche" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color:var(--ground-deep)"/><stop offset=".55" style="stop-color:var(--ground)"/><stop offset="1" style="stop-color:var(--lift)"/>
    </linearGradient>
    <linearGradient id="gGloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/>
    </linearGradient>`;
  svg.append(d);
}
let dialSig = '';
function drawDial(st, now) {
  const { today } = st, b = today.begins;
  const style = S.display.clock;
  const sig = dayKey(now) + rev + st.current + S.display.h24 + style;
  if (sig === dialSig) return; dialSig = sig;
  const svg = $('#dial'); svg.textContent = '';
  const H = k => (b[k] ? hoursOf(b[k]) : null);
  document.body.dataset.clock = style;
  svg.setAttribute('viewBox', style === 'digital' ? '0 0 1000 200' : '0 0 1000 1000');
  handTurns = null;
  depthDefs(svg);
  if (style === 'analogue') return drawAnalogue(svg);
  if (style === 'arabic') return drawAnalogue(svg, true);
  if (style === 'horizon') return drawHorizon(svg, st, now);
  if (style === 'countdown') return drawRing(svg, st);
  if (style === 'digital') return drawStrip(svg, st, H);
  if (style === 'mihrab') return drawMihrab(svg, st);

  svg.append(el('circle', { class: 'dp d-face', cx: 500, cy: 500, r: 462 }));
  // rosette behind the clock, echoing the wall pattern
  svg.append(el('polygon', { class: 'd-rose', points: star(318, 318 * 0.765, 8, 0) }));
  svg.append(el('polygon', { class: 'd-rose', points: star(318, 318 * 0.765, 8, Math.PI / 8) }));
  svg.append(el('circle', { class: 'd-rim', cx: 500, cy: 500, r: 462 }));
  svg.append(el('circle', { class: 'd-rim', cx: 500, cy: 500, r: 388 }));

  for (let h = 0; h < 24; h++) {
    const major = h % 6 === 0; const [x1, y1] = pt(462, h), [x2, y2] = pt(major ? 446 : 452, h);
    svg.append(el('line', { class: 'd-tick' + (major ? ' major' : ''), x1, y1, x2, y2 }));
    if (h % 2 === 0) {
      const [x, y] = pt(484, h);
      svg.append(el('text', { class: 'd-hour', x, y }, S.display.h24 ? pad(h) : String(h % 12 || 12)));
    }
  }
  // daylight and night
  if (H('sunrise') != null && H('maghrib') != null) {
    svg.append(el('path', { class: 'd-nightring', d: arc(396, H('maghrib'), H('sunrise')) }));
    svg.append(el('path', { class: 'd-day', d: arc(396, H('sunrise'), H('maghrib')) }));
  }
  // the time of each salaah
  const spans = [['fajr', 'fajr', 'sunrise'], ['zuhr', 'zuhr', 'asr'], ['asr', 'asr', 'maghrib'], ['maghrib', 'maghrib', 'isha'], ['isha', 'isha', 'fajr']];
  for (const [k, from, to] of spans) {
    if (H(from) == null || H(to) == null) continue;
    svg.append(el('path', { class: 'd-seg' + (st.current === k ? ' now' : ''), d: arc(425, H(from) + 0.04, H(to) - 0.04), style: `stroke:var(--${k})` }));
  }
  for (const p of PRAYERS) {
    const h = H(p.k); if (h == null) continue;
    const [x1, y1] = pt(404, h), [x2, y2] = pt(446, h);
    svg.append(el('line', { class: 'd-mark', x1, y1, x2, y2 }));
    const [x, y] = pt(338, h);
    const label = pName(p.k, today.friday);
    svg.append(el('text', { class: 'd-name' + (st.current === p.k ? ' now' : ''), x, y }, label));
    const j = today.jamaat[p.k];
    if (j) { const [jx, jy] = pt(425, hoursOf(j)); svg.append(el('rect', { class: 'd-jamaat', x: jx - 7, y: jy - 7, width: 14, height: 14, transform: `rotate(45 ${jx} ${jy})` })); }
  }
  svg.append(el('circle', { class: 'dp d-bezel', cx: 500, cy: 500, r: 462 }));
  svg.append(el('circle', { class: 'dp d-groove', cx: 500, cy: 500, r: 406 }));
  svg.append(el('circle', { class: 'dp d-sheen', cx: 500, cy: 500, r: 438 }));
  const g = el('g', { id: 'hand' });
  g.append(el('line', { class: 'd-hand', x1: 500, y1: 500 - 372, x2: 500, y2: 500 - 408 }));
  g.append(el('circle', { class: 'd-bead', cx: 500, cy: 500 - 425, r: 15 }));
  svg.append(g);
  handTurns = null;
}
/* A classic 12-hour face with hands. */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = n => String(n).split('').map(d => AR_DIGITS[+d]).join('');
function drawAnalogue(svg, arabic) {
  svg.append(el('circle', { class: 'dp d-face', cx: 500, cy: 500, r: 478 }));
  svg.append(el('polygon', { class: 'd-rose', points: star(300, 300 * 0.765, 8, 0) }));
  svg.append(el('polygon', { class: 'd-rose', points: star(300, 300 * 0.765, 8, Math.PI / 8) }));
  svg.append(el('circle', { class: 'd-rim strong', cx: 500, cy: 500, r: 478 }));
  svg.append(el('circle', { class: 'd-rim', cx: 500, cy: 500, r: 462 }));
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, sin = Math.sin(a), cos = Math.cos(a);
    if (i % 5) svg.append(el('line', { class: 'd-tick', x1: 500 + 462 * sin, y1: 500 - 462 * cos, x2: 500 + 448 * sin, y2: 500 - 448 * cos }));
    else {
      const x = 500 + 438 * sin, y = 500 - 438 * cos;
      if (arabic) svg.append(el('polygon', { class: 'a-mark', points: star(16, 16 * 0.62, 8, 0).split(' ').map(q => { const [px, py] = q.split(','); return (+px - 500 + x).toFixed(1) + ',' + (+py - 500 + y).toFixed(1); }).join(' ') }));
      else svg.append(el('rect', { class: 'a-mark', x: x - 11, y: y - 11, width: 22, height: 22, transform: `rotate(45 ${x} ${y})` }));
      svg.append(el('text', { class: 'a-num' + (arabic ? ' ar' : ''), x: 500 + 362 * sin, y: 500 - 362 * cos }, arabic ? arNum(i / 5 || 12) : String(i / 5 || 12)));
    }
  }
  svg.append(el('circle', { class: 'dp d-bezel wide', cx: 500, cy: 500, r: 478 }));
  if (arabic) { // lancet-shaped hands, each ending in a small lozenge
    svg.append(el('path', { id: 'hH', class: 'a-blade hour', d: 'M500 560L482 500L500 300L488 282L500 250L512 282L500 300L518 500Z' }));
    svg.append(el('path', { id: 'hM', class: 'a-blade min', d: 'M500 570L488 500L500 180L491 166L500 140L509 166L500 180L512 500Z' }));
    svg.append(el('line', { id: 'hS', class: 'a-hand sec', x1: 500, y1: 590, x2: 500, y2: 112 }));
  } else {
    svg.append(el('line', { id: 'hH', class: 'a-hand hour', x1: 500, y1: 545, x2: 500, y2: 265 }));
    svg.append(el('line', { id: 'hM', class: 'a-hand min', x1: 500, y1: 555, x2: 500, y2: 140 }));
    svg.append(el('line', { id: 'hS', class: 'a-hand sec', x1: 500, y1: 590, x2: 500, y2: 112 }));
  }
  svg.append(el('circle', { class: 'a-hub', cx: 500, cy: 500, r: 17 }));
}
/* The day laid out as a straight band from midnight to midnight, under a large digital clock. */
function drawStrip(svg, st, H) {
  const X = h => 20 + h / 24 * 960;
  svg.append(el('rect', { class: 's-night', x: 20, y: 80, width: 960, height: 40 }));
  if (H('sunrise') != null && H('maghrib') != null) svg.append(el('rect', { class: 's-day', x: X(H('sunrise')), y: 68, width: X(H('maghrib')) - X(H('sunrise')), height: 5 }));
  const spans = [['fajr', H('fajr'), H('sunrise')], ['zuhr', H('zuhr'), H('asr')], ['asr', H('asr'), H('maghrib')], ['maghrib', H('maghrib'), H('isha')], ['isha', H('isha'), 24], ['isha', 0, H('fajr')]];
  for (const [k, a, z] of spans) {
    if (a == null || z == null || z <= a) continue;
    svg.append(el('rect', { class: 's-seg' + (st.current === k ? ' now' : ''), x: X(a) + 1.5, y: 80, width: Math.max(0, X(z) - X(a) - 3), height: 40, style: `fill:var(--${k})` }));
  }
  for (const p of PRAYERS) {
    const h = H(p.k); if (h == null) continue;
    const up = p.k === 'maghrib';
    svg.append(el('line', { class: 'd-mark', x1: X(h), y1: up ? 58 : 80, x2: X(h), y2: up ? 120 : 138 }));
    svg.append(el('text', { class: 'd-name' + (st.current === p.k ? ' now' : ''), x: X(h), y: up ? 36 : 162 }, pName(p.k, st.today.friday)));
    const j = st.today.jamaat[p.k];
    if (j) { const jx = X(hoursOf(j)); svg.append(el('rect', { class: 'd-jamaat', x: jx - 6, y: 94, width: 12, height: 12, transform: `rotate(45 ${jx} 100)` })); }
  }
  svg.append(el('rect', { class: 'dp s-gloss', x: 20, y: 80, width: 960, height: 40 }));
  const g = el('g', { id: 'hand' });
  g.append(el('line', { class: 'd-hand', x1: 0, y1: 70, x2: 0, y2: 130 }));
  g.append(el('circle', { class: 'd-bead', cx: 0, cy: 100, r: 13 }));
  svg.append(g);
}
/* A mihrab arch framing the clock, with one lamp for each salaah of the day. */
function drawMihrab(svg, st) {
  svg.append(el('path', { class: 'dp m-niche', d: 'M150 965V480A430 430 0 0 1 500 70A430 430 0 0 1 850 480V965Z' }));
  svg.append(el('path', { class: 'm-arch', d: 'M150 965V480A430 430 0 0 1 500 70A430 430 0 0 1 850 480V965' }));
  svg.append(el('path', { class: 'm-arch thin', d: 'M190 965V486A392 392 0 0 1 500 122A392 392 0 0 1 810 486V965' }));
  svg.append(el('rect', { class: 'm-base', x: 110, y: 960, width: 780, height: 10 }));
  svg.append(el('polygon', { class: 'm-star', points: star(62, 62 * 0.765, 8, 0).split(' ').map(q => { const [x, y] = q.split(','); return x + ',' + (y - 235).toFixed(1); }).join(' ') }));
  svg.append(el('circle', { class: 'm-star', cx: 500, cy: 265, r: 22 }));
  PRAYERS.forEach((p, i) => {
    const x = 500 + (i - 2) * 96, y = 880;
    svg.append(el('rect', { class: 'm-lamp' + (st.current === p.k ? ' now' : ''), x: x - 15, y: y - 15, width: 30, height: 30, transform: `rotate(45 ${x} ${y})`, style: `--c:var(--${p.k})` }));
  });
}
/* The sun's path across the sky from sunrise to Maghrib, and the moon's path below the horizon through the night. */
let hor = null;
const HX = 500, HY = 520, HR = 400, NR = 105;
const dayPt = f => [HX - HR * Math.cos(Math.PI * f), HY - HR * Math.sin(Math.PI * f)];
const nightPt = g => [HX + HR * Math.cos(Math.PI * g), HY + NR * Math.sin(Math.PI * g)];
function horizonPos(t) {
  const h = hor; if (!h) return null;
  if (t >= h.rise && t <= h.set) return { day: true, p: dayPt((t - h.rise) / (h.set - h.rise)) };
  const [a, b] = t < h.rise ? [h.prevSet, h.rise] : [h.set, h.nextRise];
  return { day: false, p: nightPt(Math.min(1, Math.max(0, (t - a) / (b - a)))) };
}
function drawHorizon(svg, st, now) {
  const t = st.today.begins, y = dayInfo(addDays(now, -1)).begins, n = dayInfo(addDays(now, 1)).begins;
  if (!t.sunrise || !t.maghrib) { hor = null; return; }
  hor = { rise: t.sunrise, set: t.maghrib, prevSet: y.maghrib || new Date(t.sunrise - 12 * 3600e3), nextRise: n.sunrise || new Date(t.maghrib.getTime() + 12 * 3600e3) };
  const d = el('defs', {});
  d.innerHTML = `<radialGradient id="gSun"><stop offset="0" stop-color="#fff6d6"/><stop offset=".45" style="stop-color:var(--zuhr)"/><stop offset="1" style="stop-color:var(--zuhr);stop-opacity:0"/></radialGradient>
    <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--metal-pale);stop-opacity:.16"/><stop offset="1" style="stop-color:var(--metal-pale);stop-opacity:0"/></linearGradient>`;
  svg.append(d);
  svg.append(el('path', { class: 'h-dome', d: `M${HX - HR} ${HY}A${HR} ${HR} 0 0 1 ${HX + HR} ${HY}Z` }));
  svg.append(el('path', { class: 'h-arc', d: `M${HX - HR} ${HY}A${HR} ${HR} 0 0 1 ${HX + HR} ${HY}` }));
  svg.append(el('path', { class: 'h-arc night', d: `M${HX + HR} ${HY}A${HR} ${NR} 0 0 1 ${HX - HR} ${HY}` }));
  svg.append(el('line', { class: 'h-ground', x1: 40, y1: HY, x2: 960, y2: HY }));
  for (const p of PRAYERS) {
    const tm = t[p.k]; if (!tm) continue;
    const pos = horizonPos(tm); if (!pos) continue;
    const [x, yy] = pos.p, out = pos.day ? 1 : -1;
    const nx = (x - HX) / HR, ny = pos.day ? (yy - HY) / HR : (yy - HY) / NR;
    const len = Math.hypot(nx, ny) || 1, ox = nx / len, oy = ny / len;
    svg.append(el('circle', { class: 'h-mark' + (st.current === p.k ? ' now' : ''), cx: x, cy: yy, r: 11, style: `fill:var(--${p.k})` }));
    let tx = x + ox * (pos.day ? 52 : 40), ty = yy + oy * (pos.day ? 52 : 40);
    if (p.k === 'maghrib') { tx = x - 10; ty = yy - 44; }
    if (!pos.day) ty += 12;
    svg.append(el('text', { class: 'd-name' + (st.current === p.k ? ' now' : ''), x: tx, y: ty }, pName(p.k, st.today.friday)));
  }
  const g = el('g', { id: 'hand' });
  g.append(el('circle', { class: 'h-glow', r: 70 }));
  g.append(el('circle', { class: 'h-sun', r: 24 }));
  g.append(el('path', { class: 'h-moon', d: 'M-6 -22A22 22 0 1 0 14 17A17 17 0 1 1 -6 -22Z' }));
  svg.append(g);
}
/* A ring that empties as the next jamaat comes closer, coloured for that salaah. */
let ring = null;
function drawRing(svg, st) {
  const nxt = st.next; ring = null;
  const C = 2 * Math.PI * 430;
  svg.append(el('circle', { class: 'r-track', cx: 500, cy: 500, r: 430 }));
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, major = i % 5 === 0;
    svg.append(el('line', { class: 'd-tick' + (major ? ' major' : ''), x1: 500 + 470 * Math.sin(a), y1: 500 - 470 * Math.cos(a), x2: 500 + (major ? 452 : 460) * Math.sin(a), y2: 500 - (major ? 452 : 460) * Math.cos(a) }));
  }
  if (!nxt) return;
  // the interval starts at the most recent jamaat before now (or this salaah's beginning, if later)
  const now = clock(); let start = null;
  for (const info of [dayInfo(addDays(now, -1)), st.today]) for (const p of PRAYERS) { const j = info.jamaat[p.k], b = info.begins[p.k]; for (const x of [j, b]) if (x && x <= now && (!start || x > start)) start = x; }
  if (!start || nxt.t - start > 12 * 3600e3) start = new Date(nxt.t - 3 * 3600e3);
  ring = { start, end: nxt.t, C };
  svg.append(el('circle', { id: 'ringArc', class: 'r-arc', cx: 500, cy: 500, r: 430, transform: 'rotate(-90 500 500)', style: `stroke:var(--${nxt.p.k});stroke-dasharray:${C.toFixed(1)}` }));
  const g = el('g', { id: 'ringBead' }); g.append(el('circle', { class: 'd-bead', cx: 500, cy: 70, r: 16 })); svg.append(g);
}
let handTurns = null;
function moveHand(now) {
  const style = S.display.clock;
  if (style === 'horizon') {
    const g = $('#hand'), pos = horizonPos(now); if (!g || !pos) return;
    g.setAttribute('transform', `translate(${pos.p[0].toFixed(1)} ${pos.p[1].toFixed(1)})`); g.classList.toggle('night', !pos.day);
    return;
  }
  if (style === 'countdown') {
    const a = document.getElementById('ringArc'); if (!a || !ring) return;
    const left = Math.min(1, Math.max(0, (ring.end - now) / (ring.end - ring.start)));
    a.style.strokeDashoffset = (ring.C * (1 - left)).toFixed(1);
    const b = document.getElementById('ringBead'); if (b) b.setAttribute('transform', `rotate(${(360 * (1 - left)).toFixed(2)} 500 500)`);
    return;
  }
  if (style === 'analogue' || style === 'arabic') {
    const turn = (id, deg) => { const n = document.getElementById(id); if (n) n.setAttribute('transform', `rotate(${deg.toFixed(2)} 500 500)`); };
    turn('hH', (hoursOf(now) % 12) * 30); turn('hM', (now.getMinutes() + now.getSeconds() / 60) * 6); turn('hS', now.getSeconds() * 6);
    const sec = document.getElementById('hS'); if (sec) sec.style.display = S.display.seconds ? '' : 'none';
    return;
  }
  const g = $('#hand'); if (!g) return;
  if (style === 'digital') { g.style.transform = ''; g.setAttribute('transform', `translate(${(20 + hoursOf(now) / 24 * 960).toFixed(1)} 0)`); return; }
  const deg = (hoursOf(now) - 12) / 24 * 360;
  if (handTurns === null) g.style.transition = 'none'; else g.style.transition = '';
  handTurns = deg;
  g.style.transformOrigin = '500px 500px';
  g.style.transform = `rotate(${deg}deg)`;
}

/* ---------------- Hijri date from an online calendar ---------------- */
/* Screens that are online can follow Saudi Arabia's announced dates or Turkey's Diyanet, from the free AlAdhan service.
   This month and next are stored, so the screen carries on through internet cuts; without them it uses the calculated date. */
const FEED_KEY = 'miqaat.hijriFeed.v1';
const FEEDS = { HJCoSA: "Saudi Arabia's announced dates", DIYANET: "Turkey's Diyanet calendar" };
let feed = (() => { try { return JSON.parse(localStorage.getItem(FEED_KEY)) || null; } catch (e) { return null; } })();
let feedBusy = false, feedError = '';
function feedDay(d) {
  if (!feed || feed.method !== S.hijri.follow) return null;
  const v = (feed.days || {})[dayKey(d)];
  return v ? { d: v[0], m: v[1], y: v[2] } : null;
}
async function feedFetch(force) {
  const m = S.hijri.follow; if (!FEEDS[m] || feedBusy || !navigator.onLine) return;
  const today = dayKey(clock());
  if (!force && feed && feed.method === m && feed.on === today) return;
  feedBusy = true; feedError = '';
  try {
    const now = clock(), days = {};
    for (const k of [0, 1]) {
      const t = new Date(now.getFullYear(), now.getMonth() + k, 1);
      const r = await fetch(`https://api.aladhan.com/v1/gToHCalendar/${t.getMonth() + 1}/${t.getFullYear()}?calendarMethod=${m}`, { cache: 'no-store' });
      const j = await r.json();
      for (const e of (j && j.data) || []) {
        const g = /^(\d{2})-(\d{2})-(\d{4})$/.exec(e.gregorian && e.gregorian.date), h = /^(\d{2})-(\d{2})-(\d{4})$/.exec(e.hijri && e.hijri.date);
        if (g && h) days[`${g[3]}-${g[2]}-${g[1]}`] = [+h[1], +h[2], +h[3]];
      }
    }
    if (!Object.keys(days).length) throw new Error('no dates');
    feed = { method: m, on: today, days };
    try { localStorage.setItem(FEED_KEY, JSON.stringify(feed)); } catch (e) { /* storage full: keep it for this session */ }
    render();
  } catch (e) { feedError = "Couldn't reach the online calendar. Showing " + (feed && feed.method === m ? 'the stored dates.' : 'the calculated date until it can.'); }
  feedBusy = false; hijriForm();
}
setInterval(() => feedFetch(false), 30 * 60000);
addEventListener('online', () => feedFetch(false));

const PRESETS = [
  { id: "emerald-astrolabe", name: "Emerald and brass", sub: "Astrolabe clock", theme: "emerald", clock: "astrolabe", table: "rows" },
  { id: "midnight-analogue", name: "Midnight and copper", sub: "Analogue clock", theme: "midnight", clock: "analogue", table: "rows" },
  { id: "kiswah-mihrab", name: "Kiswah black and gold", sub: "Mihrab clock", theme: "kiswah", clock: "mihrab", table: "rows" },
  { id: "iznik-arabic", name: "Iznik white and cobalt", sub: "Arabic numerals", theme: "iznik", clock: "arabic", table: "rows" },
  { id: "samarkand-horizon", name: "Samarkand turquoise", sub: "Sun path clock", theme: "samarkand", clock: "horizon", table: "rows" },
  { id: "plum-pillars", name: "Plum and rose gold", sub: "Pillars layout", theme: "plum", clock: "countdown", table: "pillars" },
  { id: "andalus-arches", name: "Andalus olive", sub: "Arches layout", theme: "andalus", clock: "countdown", table: "arches" },
  { id: "parchment-timeline", name: "Parchment and ink", sub: "Timeline layout", theme: "parchment", clock: "analogue", table: "timeline" },
  { id: "alhambra-arches", name: "Alhambra terracotta", sub: "Arches with Arabic numerals", theme: "alhambra", clock: "arabic", table: "arches" },
  { id: "madinah-digital", name: "Madinah marble and green", sub: "Digital clock", theme: "madinah", clock: "digital", table: "rows" },
  { id: "sahara-mihrab", name: "Sahara sand and henna", sub: "Mihrab with timeline", theme: "sahara", clock: "mihrab", table: "timeline" },
  { id: "midnight-pillars", name: "Midnight pillars", sub: "Digital clock with pillars", theme: "midnight", clock: "digital", table: "pillars" },
  { id: "emerald-arches", name: "Emerald arches", sub: "Sun path with arches", theme: "emerald", clock: "horizon", table: "arches" },
  { id: "kiswah-countdown", name: "Kiswah countdown", sub: "Countdown ring with timeline", theme: "kiswah", clock: "countdown", table: "timeline" },
  { id: "iznik-pillars", name: "Iznik pillars", sub: "Analogue clock with pillars", theme: "iznik", clock: "analogue", table: "pillars" },
  { id: "madinah-arches", name: "Madinah arches", sub: "Mihrab clock with arches", theme: "madinah", clock: "mihrab", table: "arches" },
  { id: "parchment-astrolabe", name: "Parchment astrolabe", sub: "Astrolabe clock", theme: "parchment", clock: "astrolabe", table: "rows" },
  { id: "samarkand-timeline", name: "Samarkand timeline", sub: "Digital clock with timeline", theme: "samarkand", clock: "digital", table: "timeline" },
  { id: "plum-arabic", name: "Plum and Arabic numerals", sub: "Arabic numerals clock", theme: "plum", clock: "arabic", table: "rows" },
  { id: "sahara-pillars", name: "Sahara sun path", sub: "Sun path with pillars", theme: "sahara", clock: "horizon", table: "pillars" }
];

/* Presets: a cover-flow strip of ready-made designs (theme, clock and salaah panel together).
   In settings, tapping the middle card (or "Use this design") applies it. In the welcome card the middle card is the choice. */
let pf = null, pfW = null;
function presetIndex() { return PRESETS.findIndex(p => p.theme === S.display.theme && p.clock === S.display.clock && p.table === (S.display.table || 'rows')); }
/* The previews show the screen in the language chosen for it. Other languages' previews are fetched when needed; offline it falls back to English. */
const presetLang = () => (S.display.lang && S.display.lang !== 'en' && LANGS[S.display.lang]) ? S.display.lang : '';
const presetSrc = id => `presets/${presetLang() ? presetLang() + '/' : ''}${id}.webp`;
function makeFlow(root, pick) {
  const stage = $('.pf-stage', root), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  stage.innerHTML = PRESETS.map((p, i) => `<div class="pf-card" data-i="${i}" role="option" aria-label="${esc(p.name)}, ${esc(p.sub)}"><img src="${presetSrc(p.id)}" alt="" draggable="false" loading="lazy"></div>`).join('');
  $('.pf-dots', root).innerHTML = PRESETS.map(() => '<i></i>').join('');
  const cards = $$('.pf-card', stage), n = PRESETS.length, useBtn = $('.pf-use', root);
  let shownLang = presetLang();
  cards.forEach((c, i) => { const im = $('img', c); im.onerror = () => { const en = `presets/${PRESETS[i].id}.webp`; if (!im.src.endsWith(en)) im.src = en; }; });
  const langImgs = () => { if (shownLang === presetLang()) return; shownLang = presetLang(); cards.forEach((c, i) => { $('img', c).src = presetSrc(PRESETS[i].id); }); };
  const start = Math.max(0, presetIndex());
  const f = { pos: start, target: start, raf: 0 };
  const clamp = v => Math.max(0, Math.min(n - 1, v));
  const draw = () => {
    langImgs();
    const cw = cards[0].offsetWidth, near = cw * .42, far = cw * .17;
    cards.forEach((c, i) => {
      const o = i - f.pos, a = Math.abs(o), sg = Math.sign(o), a1 = Math.min(a, 1), a2 = Math.max(a - 1, 0);
      const x = sg * (a1 * near + a2 * far), ry = -Math.max(-1, Math.min(1, o)) * 52, z = -a1 * 150 - a2 * 50;
      c.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${ry}deg)`;
      c.style.opacity = a > 3.6 ? 0 : String(Math.max(0, 1 - a2 * .28));
      c.style.zIndex = String(100 - Math.round(a * 10));
      c.classList.toggle('mid', a < .5);
      c.style.pointerEvents = a > 3.6 ? 'none' : '';
    });
    const k = Math.round(f.pos), p = PRESETS[k], on = pick ? Math.round(f.target) : presetIndex();
    setText($('.pf-name', root), p.name); setText($('.pf-sub', root), p.sub);
    if (useBtn) { useBtn.disabled = on === k; useBtn.textContent = on === k ? 'In use' : 'Use this design'; }
    $$('.pf-dots i', root).forEach((d, i) => { d.classList.toggle('on', i === k); d.classList.toggle('use', i === on); });
    cards.forEach((c, i) => { c.classList.toggle('use', i === on); c.setAttribute('aria-selected', i === k); });
    $('.pf-nav.prev', root).disabled = k === 0; $('.pf-nav.next', root).disabled = k === n - 1;
  };
  const tick = () => {
    const d = f.target - f.pos;
    f.pos = still || Math.abs(d) < .002 ? f.target : f.pos + d * .16;
    draw(); f.raf = f.pos !== f.target ? requestAnimationFrame(tick) : 0;
  };
  const go = t => { f.target = clamp(t); if (!f.raf) f.raf = requestAnimationFrame(tick); };
  const use = () => { if (pick) return; const p = PRESETS[Math.round(f.target)]; Object.assign(S.display, { theme: p.theme, clock: p.clock, table: p.table }); changed(); draw(); };
  $('.pf-nav.prev', root).onclick = () => go(Math.round(f.target) - 1);
  $('.pf-nav.next', root).onclick = () => go(Math.round(f.target) + 1);
  if (useBtn) useBtn.onclick = use;
  const flow = $('.pflow', root);
  flow.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(Math.round(f.target) + (e.key === 'ArrowRight' ? 1 : -1)); }
    else if (e.key === 'Enter' && e.target === flow && !pick) use();
  });
  // scrolling: each notch moves one design; at either end the page scrolls on as normal
  let acc = 0, accT = 0;
  stage.addEventListener('wheel', e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, k = Math.round(f.target);
    if ((d < 0 && k === 0) || (d > 0 && k === n - 1)) return;
    e.preventDefault();
    if (performance.now() - accT > 300) acc = 0; accT = performance.now();
    acc += e.deltaMode ? d * 40 : d;
    if (Math.abs(acc) >= 45) { go(k + Math.sign(acc)); acc = 0; }
  }, { passive: false });
  // dragging and tapping
  let drag = null;
  stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, p: f.target, moved: false, id: e.pointerId }; });
  stage.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; stage.setPointerCapture(drag.id); stage.classList.add('drag'); }
    if (drag.moved) { f.target = f.pos = clamp(drag.p - dx / (cards[0].offsetWidth * .5)); draw(); }
  });
  const end = e => {
    if (!drag) return; const d = drag; drag = null; stage.classList.remove('drag');
    if (d.moved) return go(Math.round(f.target));
    const c = e.target.closest && e.target.closest('.pf-card'); if (!c) return;
    const i = +c.dataset.i; i === Math.round(f.target) ? use() : go(i);
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', () => { if (drag) { drag = null; stage.classList.remove('drag'); go(Math.round(f.target)); } });
  new ResizeObserver(draw).observe(stage);
  draw();
  return { draw, index: () => Math.round(f.target) };
}
function presetFlow() { const r = $('#pfSettings'); if (r && !pf) pf = makeFlow(r, false); }
function presetSync() { if (pf) pf.draw(); }

/* ---------------- dashboard ---------------- */
function hijriParts(now, st, adj) {
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const mag = st.today.begins.maghrib;
  if (S.hijri.atMaghrib && mag && now >= mag) d = addDays(d, 1);
  if (adj === undefined && S.hijri.follow && S.hijri.follow !== 'local') { const f = feedDay(d); if (f) return f; }
  d = addDays(d, adj === undefined ? (+S.hijri.adjust || 0) : adj);
  const read = dt => {
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(dt);
      const v = t => parseInt((parts.find(p => p.type === t) || {}).value, 10);
      const m = v('month'), y = v('year'), dd = v('day');
      return !m || !y || y > 1700 ? null : { d: dd, m, y };
    } catch (e) { return null; }
  };
  const h = read(d), x = S.hijri.extra30;
  // a month the masjid declared to have 30 days where the calendar has 29: every later date moves back by one
  if (h && x && (adj === undefined) && (h.y > x.y || (h.y === x.y && h.m > x.m))) {
    const p = read(addDays(d, -1));
    if (p && p.d === 29 && p.m === x.m && p.y === x.y) return { d: 30, m: x.m, y: x.y };
    return p;
  }
  return h;
}
function hijriText(now, st) { const h = hijriParts(now, st); return h ? dg(h.d + ' ' + (LG().hijri || HIJRI_MONTHS)[h.m - 1] + ' ' + h.y) : ''; }
function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
let rowsSig = '', lastIntro = '';
/* How far through the current salaah's time we are, for the progress bar on its row. */
function rowProgress(st, now) {
  const r = $('#rows .row.now'); if (!r || !st.current) return;
  const t = st.today.begins, tm = dayInfo(addDays(now, 1)).begins, ye = dayInfo(addDays(now, -1)).begins;
  let a = t[st.current], z = null;
  if (st.current === 'fajr') z = t.sunrise;
  else if (st.current === 'zuhr') z = t.asr;
  else if (st.current === 'asr') z = t.maghrib;
  else if (st.current === 'maghrib') z = t.isha;
  else if (st.current === 'isha') { if (t.fajr && now < t.fajr) { a = ye.isha; z = t.fajr; } else z = tm.fajr; }
  if (!a || !z || z <= a) return;
  r.style.setProperty('--p', (Math.min(1, Math.max(0, (now - a) / (z - a))) * 100).toFixed(2) + '%');
}
function render() {
  const now = clock();
  const st = status(now);
  const { today } = st;

  document.body.dataset.theme = S.display.theme; patternTile();
  document.body.dataset.depth = S.display.depth ? 'on' : 'off';
  if (!S.display.shift) burnShift();
  document.body.dataset.anim = S.display.noticeAnim || 'slide';
  const D = S.display, bd = document.body.dataset;
  bd.pstyle = D.pstyle || 'plate'; bd.panim = D.panim || 'both'; bd.pspeed = D.pspeed || 'slow'; bd.pglow = D.pglow || 'normal';
  bd.table = D.table || 'rows';
  document.body.style.setProperty('--backop', D.backOn === false ? 0 : Math.min(100, Math.max(0, D.backOp === undefined ? 90 : +D.backOp)) / 100);
  document.body.style.setProperty('--backcol', Math.min(100, Math.max(0, +D.backCol || 0)) / 100);
  document.body.style.setProperty('--colop', Math.min(100, Math.max(10, +D.colOp || 100)) / 100); bd.tdepth = D.tdepth ? 'on' : 'off'; bd.tintro = D.tintro ? 'on' : 'off'; bd.tlight = D.tlight ? 'on' : 'off'; bd.tprog = D.tprog ? 'on' : 'off';
  document.body.classList.toggle('shimmer', !!S.display.shimmer);
  livingSky(now);
  setText($('#mName'), S.masjid.name || 'Masjid');
  setText($('#mNameAr'), S.masjid.nameAr || '');
  setText($('#hijri'), hijriText(now, st));
  setText($('#greg'), dateWords(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  applyLang();

  // clock
  const h = S.display.h24 ? pad(now.getHours()) : String(now.getHours() % 12 || 12);
  const sig = h + pad(now.getMinutes()) + (S.display.seconds ? pad(now.getSeconds()) : '') + S.display.h24 + useDigits();
  const c = $('#clock');
  if (c.dataset.sig !== sig) {
    const prev = (c.dataset.sig || '').split(''), cur = (h + pad(now.getMinutes())).split(''), roll = S.display.roll && prev.length;
    c.dataset.sig = sig;
    const off = h.length === 1 && prev.length && (prev.length - 1 - (S.display.seconds ? 2 : 0)) !== cur.length;
    const b = (x, i) => `<b${roll && !off && prev[i] !== x ? ' class="r"' : ''}>${dg(x)}</b>`;
    c.innerHTML = cur.slice(0, h.length).map((x, i) => b(x, i)).join('') + '<i>:</i>' + cur.slice(h.length).map((x, i) => b(x, i + h.length)).join('') +
      (S.display.seconds ? `<small${roll ? ' class="r"' : ''}>${dg(pad(now.getSeconds()))}</small>` : '');
  }

  // next jamaat
  if (st.next) {
    const jumNext = st.next.p.k === 'zuhr' && st.next.info.friday, name = pName(st.next.p.k, jumNext);
    const secs = Math.max(0, Math.round((st.next.t - now) / 1000));
    setText($('#nextLabel'), jumNext ? T('jumuahIn') : T('jamaatIn', { p: name }));
    setText($('#countdown'), dg(Math.floor(secs / 3600) + ':' + pad(Math.floor(secs / 60) % 60) + ':' + pad(secs % 60)));
    $('#countdown').classList.toggle('soon', secs <= 300);
  } else { setText($('#nextLabel'), ''); setText($('#countdown'), ''); }

  // table
  const nextKey = st.next && st.next.isToday ? st.next.p.k : '';
  // the next thing to happen today, an adhaan or a jamaat; that one time is highlighted
  let hot = null;
  for (const p of PRAYERS) for (const [kind, t] of [['a', today.adhaan[p.k]], ['j', today.jamaat[p.k]]]) if (t && t > now && (!hot || t < hot.t)) hot = { k: p.k, kind, t };
  const hotKey = hot ? hot.k + hot.kind : '';
  const hp = hijriParts(now, st); const ramadan = !!hp && hp.m === 9;
  const sig2 = dayKey(now) + rev + st.current + nextKey + hotKey + ramadan + S.display.lang + useDigits();
  if (sig2 !== rowsSig) {
    rowsSig = sig2;
    const introKey = dayKey(now) + st.current + S.display.table, intro = introKey !== lastIntro; lastIntro = introKey;
    $('#rows').classList.toggle('enter', false); if (intro) { void $('#rows').offsetWidth; $('#rows').classList.add('enter'); }
    $('#rows').innerHTML = PRAYERS.map((p, i) => {
      const jum = p.k === 'zuhr' && today.friday, j = today.jamaat[p.k];
      const past = j && now >= j && st.current !== p.k && nextKey !== p.k && !(st.current === 'isha' && now < (today.begins.fajr || now));
      return `<div class="row${st.current === p.k ? ' now' : ''}${nextKey === p.k ? ' next' : ''}${past ? ' past' : ''}" style="--c:var(--${p.k});--i:${i}"><i class="shine"></i><i class="prog"></i>
        <div class="who"><span class="chip"></span><span class="en">${pName(p.k, jum)}</span><span class="ar" lang="ar" dir="rtl">${jum ? 'الجمعة' : p.ar}</span></div>
        <div class="t begins${hotKey === p.k + 'a' ? ' hot' : ''}">${fmtS(today.adhaan[p.k])}</div><div class="t jam${hotKey === p.k + 'j' ? ' hot' : ''}">${fmtS(today.jamaat[p.k])}</div></div>`;
    }).join('') + (S.jumuah.show && !today.friday
      ? `<div class="row jum" style="--c:var(--metal);--i:5"><i class="shine"></i><i class="prog"></i>
        <div class="who"><span class="chip"></span><span class="en">${pName('jumuah')}</span><span class="ar" lang="ar" dir="rtl">الجمعة</span></div>
        <div class="t begins">${fmtS(at(now, S.jumuah.adhaan))}</div><div class="t jam">${fmtS(at(now, S.jumuah.salaah))}</div></div>` : '');
    $('#rows').classList.toggle('six', S.jumuah.show && !today.friday);
    const b = today.begins;
    const mi = (label, t, cls) => `<div class="mi${cls ? ' ' + cls : ''}"><span>${label}</span><b>${fmtS(t)}</b></div>`;
    $('#sunBox').innerHTML = ramadan
      ? mi(T('suhoor'), b.fajr, 'rm') + mi(T('iftaar'), b.maghrib, 'rm')
      : mi(T('sunrise'), b.sunrise) + (b.zawaal ? mi(T('zawaal'), b.zawaal) : '') + (b.sunset ? mi(T('sunset'), b.sunset) : '');
    $('#jumuahBox').innerHTML = S.jumuah.show && S.jumuah.khutbahShow !== false ? mi(T('khutbah'), at(now, S.jumuah.khutbah), 'jm') : '';
    setText($('#sourceNote'), today.note);
    if (!$('#settings').hidden) settingsLive();
  }
  drawDial(st, now);
  moveHand(now);
  rowProgress(st, now);
  clockLive();
  showAlert(st, now);
  showBanner(st, now);
  ppSweep(now);
  nightDim(st, now);
}

/* ---------------- janazah notices ---------------- */
function janazahWhen(j, now) {
  let day = '';
  if (j.date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(j.date);
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3], 12), k = dayKey(d);
      day = k === dayKey(now) ? 'today' : k === dayKey(addDays(now, 1)) ? 'tomorrow' : 'on ' + d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    }
  }
  let time = (j.time || '').trim();
  const hm = /^(\d{1,2})[:.h](\d{2})$/.exec(time);
  if (hm) time = 'at ' + fmt(at(now, pad(+hm[1]) + ':' + hm[2]));
  else if (time) time = time[0].toLowerCase() + time.slice(1);
  return [day, time].filter(Boolean).join(' ');
}
/* A notice stays up until an hour after the janazah (or the end of that day when no clock time is given). With no date it stays until removed. */
function specialActive(key, now) {
  const need = SPECIAL[key].need;
  return (S[key] || []).filter(j => {
    if (!j || j.saved === false || !(j[need] || '').trim()) return false;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(j.date || ''); if (!m) return true;
    const hm = /^(\d{1,2})[:.h](\d{2})$/.exec((j.time || '').trim());
    const end = hm ? new Date(+m[1], +m[2] - 1, +m[3], +hm[1] + 1, +hm[2]) : new Date(+m[1], +m[2] - 1, +m[3] + 1);
    return now < end;
  });
}
/* The dua made for the newly married (Abu Dawud 2130, Tirmidhi 1091). */
const NIKAH_DUA = 'بَارَكَ اللَّهُ لَكَ وَبَارَكَ عَلَيْكَ وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ';
function nikahText(n, now) {
  if (!((S.display.lang || 'en') === 'en')) {
    const x = k => (n[k] || '').trim(), when = [dayWords(n.date, now), timeWords(n.time, now)].filter(Boolean).join(' ');
    const groom = x('groom') + (x('groomOf') ? ' (' + T('sonOf', { x: x('groomOf') }) + ')' : '');
    const bride = x('bride') ? x('bride') + (x('brideOf') ? ' (' + T('daughterOf', { x: x('brideOf') }) + ')' : '') : (x('brideOf') ? T('daughterOf', { x: x('brideOf') }) : '');
    return { title: T('nTitle', { x: bride ? groom + ' ' + (x('bride') ? T('and') : T('to')) + ' ' + bride : groom }), lines: [
      (when || x('place')) && T('nikah') + ': ' + [when, x('place')].filter(Boolean).join(', '),
      x('walimah') && T('walimah') + ': ' + x('walimah'), x('note')].filter(Boolean) };
  }
  const v = k => (n[k] || '').trim();
  const groom = v('groom') + (v('groomOf') ? ', son of ' + v('groomOf') + ',' : '');
  const bride = v('bride') ? v('bride') + (v('brideOf') ? ', daughter of ' + v('brideOf') : '') : (v('brideOf') ? 'the daughter of ' + v('brideOf') : '');
  const title = 'Nikah of ' + (bride ? groom + (v('bride') ? ' and ' : ' to ') + bride : groom.replace(/,$/, ''));
  const when = janazahWhen(n, now), lines = [];
  if (when || v('place')) lines.push('Nikah ' + [when, v('place') ? 'at ' + v('place') : ''].filter(Boolean).join(' '));
  if (v('walimah')) lines.push('Walimah: ' + v('walimah'));
  if (v('note')) lines.push(v('note'));
  return { title, lines };
}
const SPECIAL = {
  janazah: { need: 'name', every: 'janazahEvery', ar: () => window.ISTIRJA || '', text: (j, now) => janazahText(j, now), solemn: true },
  nikah: { need: 'groom', every: 'nikahEvery', ar: () => NIKAH_DUA, text: nikahText, solemn: false },
};
function specialEvent(key, entry, when) {
  const t = SPECIAL[key].text(entry, when);
  return { kind: key, entry, at: when, ar: SPECIAL[key].ar(), phrase: true, solemn: SPECIAL[key].solemn, c: '', title: t.title, sub: t.lines.join('\n') };
}
function janazahText(j, now) {
  if (!((S.display.lang || 'en') === 'en')) {
    const when = [dayWords(j.date, now), timeWords(j.time, now)].filter(Boolean).join(' '), x = k => (j[k] || '').trim();
    return { title: T('jTitle', { x: x('name') + (x('note') ? ', ' + x('note') : '') }), lines: [
      (x('pickupPlace') || x('pickupTime')) && T('pickup') + ': ' + [x('pickupPlace'), timeWords(j.pickupTime, now)].filter(Boolean).join(', '),
      (when || x('place')) && T('jSalaah') + ': ' + [when, x('place')].filter(Boolean).join(', '),
      x('burial') && T('burial') + ': ' + x('burial')].filter(Boolean) };
  }
  const when = janazahWhen(j, now), place = (j.place || '').trim(), burial = (j.burial || '').trim();
  const lines = [];
  const pFrom = (j.pickupPlace || '').trim(); let pTime = (j.pickupTime || '').trim();
  const phm = /^(\d{1,2})[:.h](\d{2})$/.exec(pTime);
  if (phm) pTime = 'at ' + fmt(at(now, pad(+phm[1]) + ':' + phm[2])); else if (pTime) pTime = pTime[0].toLowerCase() + pTime.slice(1);
  if (pFrom || pTime) lines.push('Pickup ' + [pFrom ? 'from ' + pFrom : '', pTime].filter(Boolean).join(' '));
  if (when || place) lines.push('Janazah salaah ' + [when, place ? 'at ' + place : ''].filter(Boolean).join(' '));
  if (burial) lines.push('Burial at ' + burial);
  return { title: 'Janazah of ' + j.name.trim() + ((j.note || '').trim() ? ', ' + j.note.trim() : ''), lines };
}

/* ---------------- sliding notices ---------------- */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function parseTimed(line) {
  const m = /^(?:([a-z]{3})[a-z]*\s+)?(\d{1,2})[:.](\d{2})\s*\|\s*(.+)$/i.exec(line.trim()); if (!m) return null;
  const day = m[1] ? DAYS.indexOf(m[1].toLowerCase()) : -1; if (m[1] && day < 0) return null;
  if (+m[2] > 23 || +m[3] > 59) return null;
  return { day, hm: pad(+m[2]) + ':' + m[3], text: m[4].trim() };
}
/* "12:30, 13:10" -> the times that can be read, and the pieces that cannot. */
function parseTimes(str) {
  const ok = [], bad = [];
  String(str || '').split(/[,;\s]+/).filter(Boolean).forEach(x => {
    const m = /^(\d{1,2})[:.h](\d{2})$/.exec(x);
    if (m && +m[1] < 24 && +m[2] < 60) ok.push(pad(+m[1]) + ':' + m[2]); else bad.push(x);
  });
  return { ok, bad };
}
/* Every notice that has a set time on the given day. Each has a start, an end and a plain name used in overlap warnings. */
function eventsForDay(day) {
  const ev = [], t = dayInfo(day), N = S.notify, dur = Math.max(10, +N.seconds || 45) * 1000;
  const add = e => { if (e.at) { e.end = new Date(e.at.getTime() + (e.len || dur)); ev.push(e); } };
  for (const p of PRAYERS) {
    const jum = p.k === 'zuhr' && t.friday, name = pName(p.k, jum), ar = jum ? 'الجمعة' : p.ar;
    const b = t.begins[p.k], j = t.jamaat[p.k];
    if (N.begins && b) add({ id: 'b' + p.k, kind: 'system', at: b, ar, c: p.k, title: T('begun', { p: pName(p.k) }), sub: j ? T(jum ? 'jumuahAt' : 'jamaatAt', { t: fmt(j) }) : '' });
    if (+N.before > 0 && j) add({ id: 'j' + p.k, kind: 'system', at: new Date(j - N.before * 60000), ar, c: p.k, title: jum ? T('jumuahSoon', { n: N.before }) : T('jamaatSoon', { p: name, n: N.before }), sub: T('at', { t: fmt(j) }) });
    if (S.alert.enabled && j) add({ id: 'a' + p.k, kind: 'alert', at: j, len: Math.max(1, +S.alert.minutes || 1) * 60000, title: 'the full screen ' + name + (jum ? ' salaah' : ' jamaat') + ' notice' });
  }
  if (t.friday && S.jumuah.khutbahShow !== false) add({ id: 'kh', kind: 'system', at: at(day, S.jumuah.khutbah), ar: 'الجمعة', c: 'zuhr', title: T('khutbahNow'), sub: '' });
  (N.timed || []).forEach((line, i) => { const x = parseTimed(line); if (x && (x.day < 0 || x.day === day.getDay())) add({ id: 't' + i, kind: 'timed', line: i, at: at(day, x.hm), ar: '', c: '', title: x.text, sub: '' }); });
  Object.keys(SPECIAL).forEach(key => (S[key] || []).forEach((j, i) => {
    parseTimes(j && j.showAt).ok.forEach(hm => {
      const when = at(day, hm); if (!specialActive(key, when).includes(j)) return;
      add(Object.assign(specialEvent(key, j, when), { id: key + i + hm, sp: key + i, len: panelDur(key) }));
    });
  }));
  return ev;
}
/* Notices whose times overlap in the coming week. Whichever starts first stays on screen, so the other is cut short or hidden. */
function findConflicts() {
  const out = [], seen = new Set(), base = clock();
  for (let d = 0; d < 7; d++) {
    const day = addDays(base, d), ev = eventsForDay(day).sort((x, y) => x.at - y.at);
    const dayText = d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'on ' + day.toLocaleDateString('en-GB', { weekday: 'long' });
    for (let i = 0; i < ev.length; i++) for (let k = i + 1; k < ev.length; k++) {
      const a = ev[i], b = ev[k];
      if (b.at >= a.end) break;
      if (a.kind === 'alert' && b.kind === 'alert') continue;
      const key = a.id + '|' + b.id; if (seen.has(key)) continue; seen.add(key);
      out.push({ a, b, dayText });
    }
  }
  return out;
}
const evName = e => (e.kind === 'alert' ? e.title : '"' + e.title + '"') + ' (' + fmt(e.at) + (e.kind === 'alert' ? ' to ' + fmt(e.end) : '') + ')';
let bannerShown = '', bannerPreview = 0, previewSpecial = null;
function showBanner(st, now) {
  const box = $('#banner'), N = S.notify, dur = Math.max(10, +N.seconds || 45) * 1000;
  // of the notices due now, the one that started first stays up
  let e = eventsForDay(now).filter(x => x.kind !== 'alert' && now >= x.at && now < x.end).sort((x, y) => x.at - y.at)[0];
  // the new Islamic month pages come before the regular janazah and nikah rotation, after anything with a set time
  const mo = !e && $('#alert').hidden ? monthEvent(st, now) : null;
  // posters come after the month pages, and also before the janazah and nikah rotation
  const po = !e && !mo && $('#alert').hidden ? posterEvent(st, now) : null;
  sideLayout(!!mo || !!(po && po.side), now);
  monthPanel(mo, st, now);
  posterPanel(po, st, now);
  if (mo || po) { nikahPanel(null, now); janazahPanel(null, now); box.classList.remove('in'); holdTicker(false); return; }
  if (!e) { // nothing with a set time is due: a regular janazah or nikah slide-in may take the gap
    for (const key of Object.keys(SPECIAL)) {
      const list = specialActive(key, now), every = +N[SPECIAL[key].every] || 0;
      if (!list.length || every < 1) continue;
      const slot = Math.floor((now.getHours() * 60 + now.getMinutes()) / every);
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, slot * every);
      if (now - start < (panelDur(key) || dur)) { e = Object.assign(specialEvent(key, list[slot % list.length], now), { id: key + 's' + slot, at: start }); break; }
    }
  }
  if (Date.now() < bannerPreview) {
    e = { id: 'preview' + bannerPreview, at: now, ar: 'العصر', c: 'asr', title: T('jamaatSoon', { p: pName('asr'), n: 10 }), sub: T('at', { t: fmt(st.today.jamaat.asr) }) };
    if (previewSpecial) e = Object.assign(specialEvent(previewSpecial.key, previewSpecial.entry, now), { id: e.id });
    else if (previewTimed) e = { id: e.id, kind: 'timed', at: now, ar: '', c: '', title: previewTimed, sub: '' };
  }
  const isPanel = !!e && $('#alert').hidden && (e.kind === 'nikah' || e.kind === 'janazah');
  nikahPanel(isPanel && e.kind === 'nikah' ? e : null, now);
  janazahPanel(isPanel && e.kind === 'janazah' ? e : null, now);
  if (!e || !$('#alert').hidden || isPanel) { box.classList.remove('in'); holdTicker(false); return; }
  const id = dayKey(now) + e.id;
  if (bannerShown !== id) {
    bannerShown = id;
    box.style.setProperty('--c', e.c ? `var(--${e.c})` : 'var(--metal)');
    $('#bannerAr').textContent = e.ar; $('#bannerTitle').textContent = e.title; $('#bannerSub').textContent = e.sub;
    $('#bannerTitle').classList.toggle('small', e.title.length > 60 || !!e.phrase); $('#bannerTitle').classList.toggle('tiny', !!e.phrase && e.title.length > 70);
    $('#bannerAr').classList.toggle('phrase', !!e.phrase); $('#bannerSub').classList.toggle('two', e.sub.includes('\n')); $('#bannerSub').classList.toggle('three', e.sub.split('\n').length > 2);
    box.classList.toggle('solemn', !!e.solemn); box.classList.toggle('joy', !!e.phrase && !e.solemn);
    $('#bannerAr').classList.toggle('longp', (e.ar || '').length > 50);
    if (S.notify.chime && now - e.at < 15000) chime([[659.25, 0]]);
  }
  box.classList.add('in');
  holdTicker(true);
}
/* While a slide-in notice covers the bottom of the screen, the reminder panel steps away and its rotation pauses; it carries on where it left off afterwards. */
let tkHeld = false, tkDue = 0, tkLeft = 0;
function holdTicker(on) {
  if (on === tkHeld) return;
  tkHeld = on;
  $('#ticker').classList.toggle('held', on);
  if (on) { tkLeft = Math.max(0, tkDue - Date.now()); clearTimeout(tkTimer); }
  else { clearTimeout(tkTimer); const ms = Math.max(6000, tkLeft); tkDue = Date.now() + ms; tkTimer = setTimeout(() => showTicker(true), ms); }
}
/* ---------------- new Islamic month pages ---------------- */
let mpShown = '', mpTimer = 0, mpPreviewUntil = 0, mpPreviewMonth = 0;
function monthPageList(h) {
  const M = (window.HIJRI_INFO || [])[h.m - 1]; if (!M) return [];
  const name = HIJRI_MONTHS[h.m - 1], D = window.NEW_MOON_DUA || {}, src = s => s ? `<span class="mp-src">${esc(s)}</span>` : '';
  const tx = s => esc(s).replace(/ﷺ/g, '<span class="saw">ﷺ</span>');
  const item = x => `<li class="mp-a"><b>${esc(x.when)}</b><span>${tx(x.t)}</span>${src(x.src)}</li>`;
  const off = new Set(((S.newMonth || {}).off || {})[h.m] || []), keep = p => (x, i) => !off.has(p + i);
  const C = ((S.newMonth || {}).custom || {})[h.m] || {}, cu = k => (C[k] || []).filter(x => (x.t || '').trim()).map(x => ({ when: (x.when || '').trim(), t: x.t.trim() }));
  const duaOwn = cu('dua');
  const pages = [];
  pages.push({ s: 10, cls: 'intro', html: `<div class="mp-kicker mp-a">A new Islamic month begins</div>
    <div class="mp-moon mp-a" aria-hidden="true"><svg viewBox="0 0 100 100"><defs><radialGradient id="mpGlow"><stop offset="0" stop-color="#fbeabb" stop-opacity=".55"/><stop offset="1" stop-color="#fbeabb" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#mpGlow)"/><path d="M60 18a33 33 0 1 0 0 64 27 27 0 1 1 0-64z" fill="#f2d58c"/></svg></div>
    <div class="mp-ar mp-a" lang="ar" dir="rtl">${esc(M.ar)}</div>
    <div class="mp-name mp-a">${esc(name)} ${dg(String(h.y))}</div>
    <div class="mp-mean mp-a">${esc(M.meaning)}</div>` });
  if (!off.has('dua') || duaOwn.length) pages.push({ s: (off.has('dua') ? 8 : 18) + 6 * duaOwn.length, cls: 'dua', html: (off.has('dua') ? `<div class="mp-title mp-a">Dua</div>` : `<div class="mp-title mp-a">Dua on seeing the new moon</div>
    <div class="mp-dua mp-a" lang="ar" dir="rtl">${esc(D.ar || '')}</div>
    <div class="mp-tr mp-a">${esc(D.tr || '')}</div>
    <div class="mp-en mp-a">${esc(D.en || '')}</div><div class="mp-src mp-a">${esc(D.src || '')}</div>`) + duaOwn.map(x => `<p class="mp-own mp-a">${tx(x.t)}</p>`).join('') });
  const about = M.about.filter(keep('a')).concat(cu('a')), events = M.events.filter(keep('e')).concat(cu('e'));
  if (about.length) pages.push({ s: 16 + 5 * cu('a').length, cls: 'about', html: `<div class="mp-title mp-a">About ${esc(name)}</div>
    ${about.map(x => `<p class="mp-p mp-a">${tx(x.t)}${src(x.src)}</p>`).join('')}` });
  if (events.length) pages.push({ s: 16 + 5 * cu('e').length, cls: 'list', html: `<div class="mp-title mp-a">In the month of ${esc(name)}</div><ul class="mp-list">${events.map(item).join('')}</ul>` });
  const dates = M.dates.filter(keep('d')).concat(M.dates.length > 1 ? [] : (window.EVERY_MONTH || []).filter(keep('w'))).concat(cu('d'));
  if (dates.length) pages.push({ s: 18 + 5 * cu('d').length, cls: 'list', html: `<div class="mp-title mp-a">${M.dates.length ? 'Days to look forward to' : 'Sunnah fasts this month'}</div><ul class="mp-list">${dates.map(item).join('')}</ul>` });
  return pages;
}
const monthDur = h => monthPageList(h).reduce((t, p) => t + p.s, 0) * 1000;
function monthEvent(st, now) {
  if (Date.now() < mpPreviewUntil) return { id: 'preview' + mpPreviewUntil, preview: true };
  const N = S.newMonth; if (!N || !N.show || !window.HIJRI_INFO) return null;
  const h = hijriParts(now, st); if (!h || h.d > Math.max(1, +N.days || 3)) return null;
  const dur = monthDur(h), after = Math.max(0, +N.after || 0) * 60000;
  for (const p of PRAYERS) {
    const j = st.today.jamaat[p.k]; if (!j) continue;
    const s = j.getTime() + after;
    if (now >= s && now < s + dur) return { id: dayKey(now) + p.k, start: s };
  }
  return null;
}
/* While the month pages fill the left half, the dashboard stands as one column on the right:
   the clock, the times beneath it, and today's notices in a box of their own. Each part glides to its new place. */
function dayBoxFill(now) {
  const box = $('#dayBox'), items = [];
  ['janazah', 'nikah'].forEach(key => specialActive(key, now).forEach(j => {
    const t = SPECIAL[key].text(j, now), main = key === 'janazah' ? t.lines.find(l => /salaah|salat|صلاة|نماز|namaz|солат|намаз/i.test(l)) : '';
    items.push({ kind: key, title: t.title, sub: main || t.lines[0] || '' });
  }));
  const timed = [];
  (S.notify.timed || []).forEach(line => { const x = parseTimed(line); if (x && (x.day < 0 || x.day === now.getDay())) timed.push(x); });
  timed.sort((a, b) => a.hm.localeCompare(b.hm)).forEach(x => { const w = at(now, x.hm); items.push({ kind: 'timed', time: dg(fmt(w)), past: w < now, title: x.text }); });
  const shown = items.slice(0, 5);
  box.innerHTML = shown.length ? `<div class="db-head"><svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-11 3.2-7.8H7.8V-3.2L11 0 7.8 3.2V7.8H3.2L0 11-3.2 7.8H-7.8V3.2L-11 0-7.8-3.2V-7.8H-3.2Z"/></svg><span>${esc(T('today'))}</span><i></i></div>
    <ul class="db-list">${shown.map(x => `<li class="db-item db-${x.kind}${x.past ? ' past' : ''}">${x.time ? `<span class="db-time">${esc(x.time)}</span>` : `<span class="db-mark" aria-hidden="true"></span>`}<span class="db-txt"><b dir="auto">${esc(x.title)}</b>${x.sub ? `<small dir="auto">${esc(x.sub)}</small>` : ''}</span></li>`).join('')}</ul>` : '';
  box.hidden = !shown.length; box.classList.toggle('many', shown.length > 3);
}
function sideLayout(on, now) {
  const body = document.body; if (body.classList.contains('side-half') === on) return;
  if (body.classList.contains('portrait') || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (on) dayBoxFill(now); body.classList.toggle('side-half', on); return; }
  const stage = $('#stage'), parts = ['.top', '.dialwrap', '.times', 'footer'].map(q => $(q, stage));
  const first = parts.map(e => e.getBoundingClientRect());
  if (on) dayBoxFill(now);
  stage.style.transition = 'none'; body.classList.toggle('side-half', on);
  const k = on ? .66 : 1, ease = 'cubic-bezier(.65,0,.25,1)';
  parts.forEach((e, i) => {
    const a = first[i], b = e.getBoundingClientRect(); if (!a.width || !b.width) return;
    const dx = (a.left + a.width / 2 - b.left - b.width / 2) / k, dy = (a.top + a.height / 2 - b.top - b.height / 2) / k;
    e.animate([{ transform: `translate(${dx}px,${dy}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: 1100, delay: on ? 250 + i * 120 : i * 60, easing: ease, fill: 'backwards' });
  });
  if (on && !$('#dayBox').hidden) $('#dayBox').animate([{ opacity: 0, transform: 'translateY(4rem)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  requestAnimationFrame(() => { stage.style.transition = ''; });
}
function monthPanel(ev, st, now) {
  const box = $('#monthPanel'), on = !!ev;
  box.classList.toggle('in', on); box.setAttribute('aria-hidden', on ? 'false' : 'true');
  if (!on) { if (mpShown) { mpShown = ''; clearTimeout(mpTimer); } return; }
  if (mpShown === ev.id) return; mpShown = ev.id;
  let h = hijriParts(now, st); if (!h) return;
  if (ev.preview && mpPreviewMonth) h = Object.assign({}, h, { m: mpPreviewMonth, y: h.y + (mpPreviewMonth < h.m ? 1 : 0) });
  const pages = monthPageList(h), wrap = $('#mpPages'), dots = $('#mpDots');
  wrap.innerHTML = pages.map((p, i) => `<section class="mp-page ${p.cls}" data-i="${i}">${p.html}</section>`).join('');
  dots.innerHTML = pages.map(() => '<i></i>').join('');
  // a page with custom lines can run long: shrink it to fit rather than spill past the frame
  $$('.mp-page', wrap).forEach(el => { el.style.zoom = ''; const k = el.children, a = k[0], b = k[k.length - 1]; if (!a) return;
    const hgt = b.getBoundingClientRect().bottom - a.getBoundingClientRect().top; if (hgt > el.clientHeight) el.style.zoom = Math.max(.6, el.clientHeight / hgt * .96).toFixed(3); });
  // join partway if the pages already started (a restart or a late open), so every screen shows the same page
  let elapsed = ev.start ? Math.max(0, (now - ev.start) / 1000) : 0, i = 0;
  while (i < pages.length - 1 && elapsed >= pages[i].s) { elapsed -= pages[i].s; i++; }
  const show = (k, left) => {
    $$('.mp-page', wrap).forEach((el, n) => { el.classList.toggle('on', n === k); el.classList.toggle('gone', n < k); });
    $$('i', dots).forEach((d, n) => { d.classList.toggle('on', n === k); d.classList.toggle('done', n < k); d.style.setProperty('--t', pages[k].s + 's'); });
    clearTimeout(mpTimer);
    if (k < pages.length - 1) mpTimer = setTimeout(() => show(k + 1), (left || pages[k].s) * 1000);
  };
  requestAnimationFrame(() => show(i, pages[i].s - elapsed));
}



/* ---------------- posters ---------------- */
/* Pictures the masjid adds (an Eid programme, a class flyer). In the Windows app they are kept on the computer
   and can come from a phone through the phone remote; in a browser they stay in that browser. A portrait poster
   fills the left half beside the clock column; a landscape poster fills the screen with the time along the bottom. */
const PP_MAX = 20, ppBroken = new Set(), ppWeb = new Map(), ppWebWait = new Set();
let ppShown = '', ppPreview = null;
const ppDB = (() => {
  let p = null;
  const db = () => p || (p = new Promise((ok, bad) => { const r = indexedDB.open('miqaat-posters', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }));
  const run = (mode, fn) => db().then(d => new Promise((ok, bad) => { const t = d.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => ok(q && q.result); t.onerror = () => bad(t.error); }));
  return { put: (k, v) => run('readwrite', st => st.put(v, k)), get: k => run('readonly', st => st.get(k)), del: k => run('readwrite', st => st.delete(k)), keys: () => run('readonly', st => st.getAllKeys()) };
})();
const PSTORE = {
  url(id) {
    if (isDesktop) return 'miqaat://posters/' + id + '.jpg';
    if (REMOTE) return '/api/posters/' + id + '.jpg?t=' + encodeURIComponent(REMOTE.token());
    if (ppWeb.has(id)) return ppWeb.get(id);
    if (!ppWebWait.has(id)) { ppWebWait.add(id); ppDB.get(id).then(b => { if (b) ppWeb.set(id, URL.createObjectURL(b)); else ppBroken.add(id); ppShown = ''; ppList(); }).catch(() => ppBroken.add(id)); }
    return '';
  },
  async add(blob) {
    if (isDesktop) return shell.posters.add(new Uint8Array(await blob.arrayBuffer()));
    if (REMOTE) {
      const r = await fetch('/api/posters', { method: 'POST', headers: { Authorization: 'Bearer ' + REMOTE.token(), 'Content-Type': 'image/jpeg' }, body: blob });
      if (r.status === 401) { REMOTE.relogin(); return { error: 'pin' }; }
      return r.json();
    }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
    await ppDB.put(id, blob); ppWeb.set(id, URL.createObjectURL(blob)); return { id };
  },
  remove(id) {
    if (isDesktop) return shell.posters.remove(id);
    if (REMOTE) return fetch('/api/posters/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + REMOTE.token() } }).catch(() => {});
    if (ppWeb.has(id)) { URL.revokeObjectURL(ppWeb.get(id)); ppWeb.delete(id); }
    return ppDB.del(id).catch(() => {});
  },
};
/* A phone photo can be 12 MB; the screen needs far less. Make it screen sized here so it sends in a moment. */
async function ppPrep(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src; await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
    return blob ? { blob, w, h } : null;
  } catch (e) { return null; } finally { URL.revokeObjectURL(src); }
}
const ppTall = p => !p.w || !p.h || p.h >= p.w * 0.9;
function ppToday(now, mode) {
  const d = dayKey(now);
  return (S.posters.list || []).filter(p => p.on !== false && !ppBroken.has(p.id) && (!p.from || p.from <= d) && (!p.until || p.until >= d)
    && (!mode || p.mode === mode || p.mode === 'both') && PSTORE.url(p.id));
}
/* where the month pages sit after a jamaat today, so the posters can follow them */
function monthSlot(st, now) {
  const N = S.newMonth; if (!N || !N.show || !window.HIJRI_INFO) return null;
  const h = hijriParts(now, st); if (!h || h.d > Math.max(1, +N.days || 3)) return null;
  return { after: Math.max(0, +N.after || 0) * 60000, dur: monthDur(h) };
}
function posterEvent(st, now) {
  const P = S.posters, secs = Math.max(5, +P.secs || 20) * 1000, portraitScreen = document.body.classList.contains('portrait');
  const ev = (id, p) => ({ id, p, side: portraitScreen || ppTall(p) });
  if (ppPreview) {
    if (Date.now() < ppPreview.until) { const p = (P.list || []).find(x => x.id === ppPreview.id); if (p) return ev('pv' + ppPreview.until, p); }
    else ppPreview = null;
  }
  if (!(P.list || []).length) return null;
  const A = ppToday(now, 'after');
  if (A.length) {
    const ms = monthSlot(st, now);
    for (const k of PRAYERS) {
      const j = st.today.jamaat[k.k]; if (!j) continue;
      let s = j.getTime() + Math.max(0, +P.after || 0) * 60000;
      if (ms) s = Math.max(s, j.getTime() + ms.after + ms.dur);
      if (now >= s && now < s + A.length * secs) { const i = Math.floor((now - s) / secs); return ev(dayKey(now) + k.k + i, A[i]); }
    }
  }
  const D = ppToday(now, 'day'), every = Math.max(1, +P.every || 15);
  if (D.length) {
    const min = now.getHours() * 60 + now.getMinutes(), slot = Math.floor(min / every);
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, slot * every);
    if (now - start < secs) return ev(dayKey(now) + 'd' + slot, D[slot % D.length]);
  }
  return null;
}
function posterPanel(ev, st, now) {
  const box = $('#posterPanel'), on = !!ev;
  box.classList.toggle('in', on); box.setAttribute('aria-hidden', on ? 'false' : 'true');
  if (!on) { ppShown = ''; return; }
  box.classList.toggle('full', !ev.side); box.classList.toggle('side', !!ev.side);
  if (!ev.side) { // the time along the bottom of a full screen poster
    setText($('#ppMasjid'), S.masjid.name || '');
    setText($('#ppTime'), dg(fmt(now)));
    setText($('#ppNext'), ($('#nextLabel').textContent || '') + '  ' + ($('#countdown').textContent || ''));
  }
  if (ppShown === ev.id) return; ppShown = ev.id;
  const url = PSTORE.url(ev.p.id), img = $('#ppImg');
  $('#ppBack').style.backgroundImage = `url("${url}")`;
  img.onerror = () => { ppBroken.add(ev.p.id); ppShown = ''; };
  img.classList.remove('show'); img.alt = ev.p.name || '';
  img.onload = () => requestAnimationFrame(() => img.classList.add('show'));
  img.src = url;
}

/* settings: the list of posters */
function ppStatus(p) {
  const d = dayKey(clock());
  if (ppBroken.has(p.id)) return ['bad', 'Picture missing'];
  if (p.on === false) return ['off', 'Hidden'];
  if (p.until && p.until < d) return ['off', 'Ended'];
  if (p.from && p.from > d) return ['new', 'Starts later'];
  return ['ok', 'Showing'];
}
function ppList() {
  const box = $('#ppList'); if (!box) return;
  const list = S.posters.list || [];
  $('#ppCount').innerHTML = `<span class="notr">${list.length} / ${PP_MAX}</span> <span>posters</span>`;
  $('#ppAdd').classList.toggle('off', list.length >= PP_MAX);
  box.innerHTML = list.length ? list.map(p => { const [c, t] = ppStatus(p), url = PSTORE.url(p.id);
    return `<div class="pp-card" data-id="${p.id}">
      <div class="pp-thumb ${ppTall(p) ? 'tall' : 'wide'}">${url ? `<img src="${esc(url)}" alt="" loading="lazy">` : ''}</div>
      <div class="pp-fields">
        <div class="pp-top"><input type="text" class="pp-name" maxlength="60" placeholder="Name, for example Eid programme" value="${esc(p.name || '')}" aria-label="Poster name"><span class="jz-chip ${c}">${t}</span></div>
        <div class="pp-shape">${ppTall(p) ? 'Portrait: shows beside the clock and times' : 'Landscape: fills the screen with the time along the bottom'}</div>
        <label class="check"><input type="checkbox" class="pp-on"${p.on === false ? '' : ' checked'}>Show on the screen</label>
        <div class="pp-grid">
          <label><span>When</span><select class="pp-mode"><option value="after"${p.mode === 'after' ? ' selected' : ''}>After each salaah</option><option value="day"${p.mode === 'day' ? ' selected' : ''}>Through the day</option><option value="both"${p.mode === 'both' ? ' selected' : ''}>Both</option></select></label>
          <label><span>From</span><input type="date" class="pp-from" value="${esc(p.from || '')}"></label>
          <label><span>Until</span><input type="date" class="pp-until" value="${esc(p.until || '')}"></label>
        </div>
        <div class="rowbtns"><button type="button" class="btn pp-prev">Preview on the screen</button><button type="button" class="btn pp-del">Remove</button></div>
      </div></div>`; }).join('') : `<p class="pp-empty">No posters yet. Add a photo or picture of a poster, and it shows on the screen.</p>`;
}
function ppMsg(t, bad) { const m = $('#ppMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); m.hidden = !t; }
async function ppAddFiles(files) {
  files = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name));
  if (!files.length) return ppMsg("That file isn't a picture. Choose a photo or an image file.", true);
  let added = 0, err = '';
  for (const f of files) {
    if ((S.posters.list || []).length >= PP_MAX) { err = "There's room for 20 posters. Remove one to add another."; break; }
    ppMsg(files.length > 1 ? 'Adding the posters...' : 'Adding the poster...');
    const pic = await ppPrep(f);
    if (!pic) { err = "Miqaat couldn't open that picture. Try a JPEG or PNG."; continue; }
    let out; try { out = await PSTORE.add(pic.blob); } catch (e) { out = { error: 'net' }; }
    if (!out || out.error) { err = out && out.error === 'full' ? "There's room for 20 posters. Remove one to add another." : out && out.error === 'pin' ? 'Type the PIN again, then add the poster.' : "Couldn't save the poster. Check the connection to the masjid screen and try again."; if (out && (out.error === 'full' || out.error === 'pin')) break; continue; }
    S.posters.list = (S.posters.list || []).concat([{ id: out.id, w: out.w || pic.w, h: out.h || pic.h, name: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').slice(0, 60), on: true, mode: 'after', from: '', until: '' }]);
    added++; changed(); ppList();
  }
  ppMsg(err || (added === 1 ? 'Poster added.' : 'Posters added.'), !!err);
}
function ppEdit(id, fn) { S.posters.list = (S.posters.list || []).map(p => (p.id === id ? Object.assign({}, p, fn(p)) : p)); save(); render(); }
/* a poster whose until date passed more than a week ago is removed, with its picture */
/* tidy pictures no poster uses any more, after a reset or a settings file from elsewhere */
function ppTidy() {
  if (REMOTE) return; const keep = (S.posters.list || []).map(p => p.id);
  if (isDesktop) { if (shell.posters) shell.posters.prune(keep); return; }
  ppDB.keys().then(ks => ks.forEach(k => { if (!keep.includes(k)) ppDB.del(k); })).catch(() => {});
}
setTimeout(() => { try { ppTidy(); } catch (e) { /* storage unavailable */ } }, 30000);
let ppSwept = '';
function ppSweep(now) {
  const d = dayKey(now); if (ppSwept === d || REMOTE) return; ppSwept = d;
  const cut = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)), old = (S.posters.list || []).filter(p => p.until && p.until < cut);
  if (!old.length) return;
  old.forEach(p => PSTORE.remove(p.id)); S.posters.list = S.posters.list.filter(p => !old.includes(p)); save();
}

/* settings: one fold per month, tick what shows on its pages */
function nmPicker() {
  const box = $('#nmMonths'); if (!box || !window.HIJRI_INFO) return;
  const W = window.EVERY_MONTH || [], D = window.NEW_MOON_DUA || {};
  const tx = s => esc(s).replace(/ﷺ/g, '<span class="saw">ﷺ</span>');
  const tick = (m, id, text, sub) => { const o = new Set((S.newMonth.off || {})[m] || []);
    return `<label class="nm-item"><input type="checkbox" data-m="${m}" data-id="${id}"${o.has(id) ? '' : ' checked'}><span><span class="notr">${text}</span>${sub ? `<small class="notr">${esc(sub)}</small>` : ''}</span></label>`; };
  const group = (title, rows, m, k) => `<div class="nm-group"><div class="nm-gt">${title}</div>${rows}${own(m, k)}</div>`;
  const own = (m, k) => { const list = ((S.newMonth.custom || {})[m] || {})[k] || [], max = NM_MAX[k], when = k === 'e' || k === 'd';
    return list.map((x, n) => `<div class="nm-own" data-m="${m}" data-k="${k}" data-n="${n}"><div class="nm-own-top"><span class="nm-own-tag">Your own</span><button type="button" class="nm-del" aria-label="Remove">Remove</button></div>
      ${when ? `<input type="text" class="nm-when" maxlength="30" placeholder="${k === 'e' ? 'When, for example 2 AH' : 'When, for example 1st night'}" value="${esc(x.when || '')}">` : ''}
      <textarea class="nm-text" rows="2" placeholder="Write it in a sentence or two">${esc(x.t || '')}</textarea>
      <div class="nm-count"><span class="notr">${nmWords(x.t)} / ${NM_WORDS}</span> <span>words</span></div></div>`).join('')
      + (list.length < max ? `<button type="button" class="btn nm-add" data-m="${m}" data-k="${k}">Add your own</button>` : ''); };
  const open = new Set($$('.nm-month[open]', box).map(d => d.dataset.m));
  box.innerHTML = window.HIJRI_INFO.map((M, i) => { const m = i + 1, hid = ((S.newMonth.off || {})[m] || []).length, mine = Object.values((S.newMonth.custom || {})[m] || {}).some(a => a.length);
    const rows = (a, p) => a.map((x, k) => tick(m, p + k, (x.when ? '<b>' + esc(x.when) + '</b> ' : '') + tx(x.t), x.src)).join('');
    return `<details class="nm-month" data-m="${m}"${open.has(String(m)) ? ' open' : ''}><summary><span class="nm-name notr">${esc(HIJRI_MONTHS[i])}</span><span class="nm-ar notr" lang="ar" dir="rtl">${esc(M.ar)}</span>${mine ? '<span class="jz-chip mine">Your own added</span>' : ''}<span class="jz-chip ${hid ? 'new' : 'ok'}">${hid ? 'Some hidden' : 'All shown'}</span><svg class="jz-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary>
      <div class="nm-body">${group('Dua page', tick(m, 'dua', 'Dua on seeing the new moon', D.src), m, 'dua')}${group('About the month', rows(M.about, 'a'), m, 'a')}${group('History', rows(M.events, 'e'), m, 'e')}${group('Days to look forward to', rows(M.dates, 'd') + (M.dates.length > 1 ? '' : rows(W, 'w')), m, 'd')}
      <div class="rowbtns"><button type="button" class="btn primary nm-prev" data-m="${m}">Preview this month</button><button type="button" class="btn nm-all" data-m="${m}">Tick all</button><button type="button" class="btn nm-none" data-m="${m}">Untick all</button></div></div></details>`; }).join('');
}
const NM_WORDS = 25, NM_MAX = { dua: 1, a: 2, e: 2, d: 2 };
const nmWords = t => (String(t || '').trim().match(/\S+/g) || []).length;
function nmCustom(m) { S.newMonth.custom = Object.assign({}, S.newMonth.custom); return S.newMonth.custom[m] = Object.assign({}, S.newMonth.custom[m]); }
function nmSet(m, ids) { S.newMonth.off = Object.assign({}, S.newMonth.off); if (ids.length) S.newMonth.off[m] = ids; else delete S.newMonth.off[m]; save(); nmPicker(); }

/* ---------------- nikah panel ---------------- */
const nikahDur = () => Math.max(10, +S.notify.nikahSeconds || 60) * 1000;
const panelDur = key => key === 'nikah' ? nikahDur() : key === 'janazah' ? Math.max(10, +S.notify.janazahSeconds || 60) * 1000 : 0;
/* "2026-11-21" -> Today / Tomorrow / Saturday 21 November; "13:30" -> at 13:30; words are kept as written. */
function dayWords(iso, now) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12), k = dayKey(d);
  return k === dayKey(now) ? T('today') : k === dayKey(addDays(now, 1)) ? T('tomorrow') : dateWords(d, { weekday: 'long', day: 'numeric', month: 'long' });
}
function timeWords(str, now) {
  const t = (str || '').trim(), hm = /^(\d{1,2})[:.h](\d{2})$/.exec(t);
  if (hm) return T('at', { t: fmt(at(now, pad(+hm[1]) + ':' + hm[2])) });
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
let janazahShown = '';
/* "Janazah 1/2": shown when more than one janazah (or nikah) falls on the same day. */
function dayCount(key, j) {
  const src = (j && j._src) || j, need = SPECIAL[key].need; if (!src) return '';
  const same = (S[key] || []).filter(x => x && x.saved !== false && (x[need] || '').trim() && (x.date || '') === (src.date || ''));
  if (same.length < 2) return '';
  const n = same.indexOf(src) + 1; if (n < 1) return '';
  return `<div class="jp-count jp-a">${esc(T(key === 'nikah' ? 'nWord' : 'jWord'))} ${dg(n + '/' + same.length)}</div>`;
}
function janazahPanel(e, now) {
  const box = $('#janazahPanel'), on = !!e;
  document.body.classList.toggle('side-left', on);
  box.classList.toggle('in', on); box.setAttribute('aria-hidden', on ? 'false' : 'true');
  if (!on) { janazahShown = ''; return; }
  const id = dayKey(now) + e.id;
  if (janazahShown === id) return; janazahShown = id;
  const j = e.entry || {}, v = k => esc((j[k] || '').trim());
  const row = (label, lines) => { lines = lines.filter(Boolean); return lines.length ? `<div class="jp-row jp-a"><div class="jp-k">${label}</div>${lines.map(l => `<div class="jp-v">${l}</div>`).join('')}</div>` : ''; };
  const day = dayWords(j.date, now), time = esc(timeWords(j.time, now));
  $('#jpBody').innerHTML = `
    <div class="jp-top">
      ${dayCount('janazah', j)}
      <div class="jp-ar jp-a" lang="ar" dir="rtl">${esc(window.ISTIRJA || '')}</div>
      <div class="jp-lead jp-a">${T('jLead')}</div>
      <div class="jp-name jp-a">${v('name')}</div>
      ${v('note') ? `<div class="jp-note jp-a">${v('note')}</div>` : ''}
    </div>
    <div class="jp-rows">
      ${row(T('pickup'), [v('pickupPlace') ? T('from', { x: v('pickupPlace') }) : '', esc(timeWords(j.pickupTime, now))])}
      ${row(T('jSalaah'), [[esc(day), day && time ? time[0].toLowerCase() + time.slice(1) : time].filter(Boolean).join(', '), v('place')])}
      ${row(T('burial'), [v('burial')])}
    </div>
    <div class="jp-bot jp-a">${T('jDua')}</div>`;
  $$('#jpBody .jp-a').forEach((x, i) => x.style.setProperty('--d', (0.8 + i * 0.14).toFixed(2) + 's'));
  box.classList.remove('play'); void box.offsetWidth; box.classList.add('play');
}
let nikahShown = '';
function nikahPanel(e, now) {
  const box = $('#nikahPanel'), on = !!e;
  document.body.classList.toggle('side', on);
  box.classList.toggle('in', on); box.setAttribute('aria-hidden', on ? 'false' : 'true');
  if (!on) { nikahShown = ''; return; }
  const id = dayKey(now) + e.id;
  if (nikahShown === id) return; nikahShown = id;
  const n = e.entry || {}, v = k => esc((n[k] || '').trim());
  let date = '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(n.date || '');
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3], 12), k = dayKey(d); date = k === dayKey(now) ? T('today') : k === dayKey(addDays(now, 1)) ? T('tomorrow') : dateWords(d, { weekday: 'long', day: 'numeric', month: 'long' }); }
  let time = (n.time || '').trim(); const hm = /^(\d{1,2})[:.h](\d{2})$/.exec(time);
  if (hm) time = T('at', { t: fmt(at(now, pad(+hm[1]) + ':' + hm[2])) }); else if (time) time = time[0].toUpperCase() + time.slice(1);
  const bride = v('bride'), brideOf = v('brideOf');
  const brideHtml = bride ? `<div class="nk-name nk-a">${bride}</div>` + (brideOf ? `<div class="nk-of nk-a">${T('daughterOf', { x: brideOf })}</div>` : '')
    : brideOf ? `<div class="nk-of nk-a">${(S.display.lang || 'en') === 'en' ? 'the daughter of' : T('daughterOf', { x: '' }).trim()}</div><div class="nk-name sm nk-a">${brideOf}</div>` : '';
  $('#nkBody').innerHTML = `
    <div class="nk-top">
      ${dayCount('nikah', n).replace('jp-count jp-a', 'jp-count nk-count nk-a')}
      <div class="nk-bism nk-a" lang="ar" dir="rtl">${esc(window.BISMILLAH || '')}</div>
      <div class="nk-lead nk-a">${T('nLead')}</div>
      <div class="nk-name nk-a">${v('groom')}</div>
      ${v('groomOf') ? `<div class="nk-of nk-a">${T('sonOf', { x: v('groomOf') })}</div>` : ''}
      ${brideHtml ? `<div class="nk-and nk-a"><i></i><span>${bride ? T('and') : T('to')}</span><i></i></div>` + brideHtml : ''}
    </div>
    <div class="nk-mid">
      <svg class="nk-rule nk-a" viewBox="0 0 200 20"><path d="M0 10H78M122 10H200"/><g transform="translate(100 10)"><rect x="-6" y="-6" width="12" height="12"/><rect x="-6" y="-6" width="12" height="12" transform="rotate(45)"/></g></svg>
      ${date ? `<div class="nk-date nk-a">${esc(date)}</div>` : ''}
      ${time ? `<div class="nk-time nk-a">${esc(time)}</div>` : ''}
      ${v('place') ? `<div class="nk-place nk-a">${v('place')}</div>` : ''}
      ${v('walimah') ? `<div class="nk-wal nk-a"><b>${T('walimah')}</b>${v('walimah')}</div>` : ''}
      ${v('note') ? `<div class="nk-note nk-a">${v('note')}</div>` : ''}
    </div>
    <div class="nk-bot">
      <div class="nk-dua nk-a" lang="ar" dir="rtl">${esc(NIKAH_DUA)}</div>
      ${LG().nDua === '' ? '' : `<div class="nk-dua-en nk-a">${esc(LG().nDua || LANGS.en.nDua)}</div>`}
    </div>`;
  $$('#nkBody .nk-a').forEach((x, i) => x.style.setProperty('--d', (0.85 + i * 0.11).toFixed(2) + 's'));
  drawNikahFrame();
  box.classList.remove('play'); void box.offsetWidth; box.classList.add('play');
  if (S.notify.chime && now - e.at < 15000) chime([[523.25, 0], [783.99, 0.5]]);
}
/* The card's frame: a gold pointed arch with flower sprays, drawn to the panel's real size so the arch keeps its shape. */
function drawNikahFrame() {
  const box = $('#nikahPanel'), svg = $('#nkFrame');
  const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const f = x => x.toFixed(1), tall = H > W;
  const flower = (x, y, r, rot, d) => {
    let g = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><g class="nk-bloom" style="--d:${d}s">`;
    for (const a of [-58, 58]) g += `<ellipse class="nk-leaf" cx="0" cy="${f(-r * 1.55)}" rx="${f(r * .42)}" ry="${f(r * 1.05)}" transform="rotate(${a + 180})"/>`;
    for (let i = 0; i < 5; i++) g += `<ellipse class="nk-petal" cx="0" cy="${f(-r * .55)}" rx="${f(r * .42)}" ry="${f(r * .62)}" transform="rotate(${i * 72})"/>`;
    return g + `<circle class="nk-heart" r="${f(r * .3)}"/></g></g>`;
  };
  const bud = (x, y, r, rot, d) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><g class="nk-bloom" style="--d:${d}s"><ellipse class="nk-leaf" cx="${f(r * 1.1)}" cy="0" rx="${f(r * 1.1)}" ry="${f(r * .4)}"/><circle class="nk-petal" r="${f(r * .62)}"/><circle class="nk-heart" r="${f(r * .22)}"/></g></g>`;
  const spray = (x, y, r, rot, d, b1 = rot - 35, b2 = rot + 215) => flower(x, y, r, rot, d)
    + bud(x + Math.cos(b1 * Math.PI / 180) * r * 2.3, y + Math.sin(b1 * Math.PI / 180) * r * 2.3, r * .55, b1, d + .15)
    + bud(x + Math.cos(b2 * Math.PI / 180) * r * 2.3, y + Math.sin(b2 * Math.PI / 180) * r * 2.3, r * .55, b2, d + .25);
  let out = `<defs><linearGradient id="nkGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dc9a"/><stop offset=".3" stop-color="#c9a24b"/><stop offset=".55" stop-color="#8f6a26"/><stop offset=".8" stop-color="#d9b866"/><stop offset="1" stop-color="#f6e3a8"/></linearGradient></defs>`;
  const m = Math.min(W, H) * .06;
  if (tall) {
    const arch = mm => { const span = W - 2 * mm, ab = mm + .866 * span, top = `A${f(span)} ${f(span)} 0 0 1 ${f(W / 2)} ${f(mm)}A${f(span)} ${f(span)} 0 0 1 ${f(W - mm)} ${f(ab)}`;
      return { ab, top: `M${f(mm)} ${f(ab)}${top}Z`, d: `M${f(mm)} ${f(H - mm)}V${f(ab)}${top}V${f(H - mm)}Z` }; };
    const a1 = arch(m), a2 = arch(m + W * .028);
    out += `<path class="nk-span" fill-rule="evenodd" d="M0 0H${W}V${f(a1.ab)}H0Z ${a1.top}"/>`;
    out += `<path class="nk-line thick" pathLength="1" d="${a1.d}"/><path class="nk-line" pathLength="1" d="${a2.d}"/>`;
    for (let y = a1.ab + 34; y < H - m - 40; y += 30) out += `<circle class="nk-dot" cx="${f(m + W * .014)}" cy="${f(y)}" r="1.7"/><circle class="nk-dot" cx="${f(W - m - W * .014)}" cy="${f(y)}" r="1.7"/>`;
    const r = W * .03, sy = m + .1 * H;
    out += `<g transform="translate(${f(W / 2)} ${f(sy)})"><g class="nk-bloom star" style="--d:1.1s"><rect x="${f(-r)}" y="${f(-r)}" width="${f(2 * r)}" height="${f(2 * r)}"/><rect x="${f(-r)}" y="${f(-r)}" width="${f(2 * r)}" height="${f(2 * r)}" transform="rotate(45)"/><circle r="${f(r * .38)}"/></g></g>`;
    out += spray(W / 2, m + W * .045, W * .036, 0, 1.5, 28, 152);
    out += spray(m, a1.ab, W * .03, -20, 1.7) + spray(W - m, a1.ab, W * .03, 200, 1.75);
    out += spray(m + W * .05, H - m - W * .02, W * .042, -50, 1.9) + spray(W - m - W * .05, H - m - W * .02, W * .042, 230, 1.95);
  } else {
    const k = W * .012;
    out += `<rect class="nk-line thick" pathLength="1" x="${f(m)}" y="${f(m)}" width="${f(W - 2 * m)}" height="${f(H - 2 * m)}" rx="${f(m * .6)}"/><rect class="nk-line" pathLength="1" x="${f(m + k)}" y="${f(m + k)}" width="${f(W - 2 * m - 2 * k)}" height="${f(H - 2 * m - 2 * k)}" rx="${f(m * .4)}"/>`;
    const r = H * .045;
    out += spray(m + r, m + r, r, 45, 1.5) + spray(W - m - r, m + r, r, 135, 1.55) + spray(m + r, H - m - r, r, -45, 1.6) + spray(W - m - r, H - m - r, r, 225, 1.65) + spray(W / 2, m, r * .9, 90, 1.7);
  }
  svg.innerHTML = out;
}

/* Living sky: the light over the wall follows the time of day, with faint stars after Isha. */
let skyBuilt = false;
function livingSky(now) {
  const box = $('#sky');
  if (!S.display.sky) { box.dataset.phase = 'off'; return; }
  if (!skyBuilt) {
    skyBuilt = true; let html = '';
    for (let i = 0; i < 90; i++) {
      const x = (i * 37.7) % 100, y = (i * 61.3 + (i % 7) * 9) % 72, sz = 1 + (i % 3) * .5;
      html += `<i style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${sz}px;height:${sz}px;animation-delay:${(i % 11) * .7}s;animation-duration:${4 + (i % 5)}s"></i>`;
    }
    box.innerHTML = html;
  }
  const b = dayInfo(now).begins; let phase = 'day';
  if (b.fajr && now < b.fajr) phase = 'night';
  else if (b.sunrise && now < b.sunrise) phase = 'dawn';
  else if (b.asr && now >= b.asr && b.maghrib && now < b.maghrib && b.maghrib - now < 75 * 60000) phase = 'late';
  else if (b.maghrib && now >= b.maghrib && b.isha && now < b.isha) phase = 'dusk';
  else if (b.isha && now >= b.isha) phase = 'night';
  if (box.dataset.phase !== phase) box.dataset.phase = phase;
}

/* Optional: dim the screen through the night, from an hour after Isha jamaat until half an hour before Fajr. */
function nightDim(st, now) {
  let on = false;
  if (S.display.nightDim) {
    const t = st.today, f = t.begins.fajr, i = t.jamaat.isha || t.begins.isha;
    if (f && now < f - 30 * 60000) on = true;
    if (i && now > i.getTime() + 60 * 60000) on = true;
  }
  $('#dim').classList.toggle('on', on);
}

/* ---------------- jamaat notice ---------------- */
let chimed = '', previewUntil = 0;
function showAlert(st, now) {
  const box = $('#alert');
  let run = S.alert.enabled ? st.running : null;
  if (Date.now() < previewUntil) run = { p: PRAYERS[2], t: now, info: st.today, preview: true };
  if (!run) { box.hidden = true; return; }
  const jum = run.p.k === 'zuhr' && run.info.friday;
  setText($('#alertAr'), LG().noArName ? '' : (jum ? 'الجمعة' : run.p.ar));
  setText($('#alertTitle'), jum ? T('alertJumuah') : T('alertJamaat', { p: pName(run.p.k) }));
  setText($('#alertMsg'), isDefault(S.alert.text, LANGS.en.silent) && S.alert.text ? T('silent') : (S.alert.text || ''));
  setText($('#alertClock'), fmtS(now));
  box.hidden = false;
  const id = dayKey(now) + run.p.k + (run.preview ? previewUntil : '');
  if (chimed !== id) { chimed = id; if (S.alert.chime && (run.preview || now - run.t < 15000)) chime(); }
}
function chime(notes) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
    (notes || [[523.25, 0], [659.25, 0.9], [783.99, 1.8]]).forEach(([f, t]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0, ctx.currentTime + t);
      g.gain.linearRampToValueAtTime(0.28, ctx.currentTime + t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + t + 2.6);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 2.7);
    });
    setTimeout(() => ctx.close(), 6000);
  } catch (e) { /* no sound device */ }
}

/* ---------------- announcements and reminders ---------------- */
let tkIndex = parseInt(new URLSearchParams(location.search).get('tk') || '-1', 10), tkTimer = null;
function tickerItems() {
  const notices = (S.notices || []).filter(Boolean).map(t => ({ kind: 'notice', en: t.trim() === LANGS.en.firstNotice ? T('firstNotice') : t }));
  { // tell people the day before a fixed jamaat time changes (this happens with a loaded timetable)
    const n = clock(), a = dayInfo(n), b = dayInfo(addDays(n, 1)), ch = [];
    for (const p of PRAYERS) {
      if (p.k === 'zuhr' && (a.friday || b.friday)) continue;
      const tt = S.source === 'timetable' && S.timetable && (S.timetable[mdKey(n)] || {})['j_' + p.k];
      if (!tt || !a.jamaat[p.k] || !b.jamaat[p.k]) continue;
      if (fmt(a.jamaat[p.k]) !== fmt(b.jamaat[p.k])) ch.push(pName(p.k) + ' ' + fmt(b.jamaat[p.k]));
    }
    if (ch.length) notices.unshift({ kind: 'notice', en: T('changes', { x: ch.join(', ') }) });
  }
  // one ayah, then one hadith (your own reminders take turns with the ahadith), and so on
  const builtin = S.reminders.builtin ? (window.REMINDERS || []).filter(r => !tooLong(r)).map(localReminder) : [];
  const A = builtin.filter(r => r.kind === 'ayah');
  const H = builtin.filter(r => r.kind === 'hadith').concat((S.reminders.custom || []).filter(Boolean).map(line => { const [en, ref] = line.split('|'); return { kind: 'custom', en: en.trim(), ref: (ref || '').trim() }; }));
  let rem = [];
  if (A.length && H.length) for (let i = 0; i < Math.max(A.length, H.length); i++) rem.push(A[i % A.length], H[i % H.length]);
  else rem = A.concat(H);
  const jz = []; Object.keys(SPECIAL).forEach(key => specialActive(key, clock()).forEach(j => { const t = SPECIAL[key].text(j, clock()); jz.push({ kind: 'special', ar: SPECIAL[key].ar(), en: t.title, lines: t.lines }); }));
  const weave = list => { if (!jz.length) return list; const o = []; let k = 0; if (!list.length) return jz; list.forEach((x, i) => { if (i % 2 === 0) o.push(jz[k++ % jz.length]); o.push(x); }); return o; };
  if (!notices.length) return weave(rem);
  if (!rem.length) return weave(notices);
  const out = []; const n = Math.max(notices.length, rem.length);
  // alternate, starting each cycle of reminders on a different day so the same one is not always first
  const shift = rem.length % 2 ? clock().getDate() % rem.length : (clock().getDate() % (rem.length / 2)) * 2; // even, so ayah and hadith keep alternating
  for (let i = 0; i < n; i++) { out.push(notices[i % notices.length]); out.push(rem[(i + shift) % rem.length]); }
  return weave(out);
}
/* A built-in reminder in the screen language: the published translation where there is one, otherwise the English. */
const MS_MAX = 330; /* Basmeih's Malay adds explanations in brackets; longer ayaat would shrink too far on screen */
const tooLong = r => S.display.lang === 'ms' && r.kind === 'ayah' && r.tr && r.tr.ms && r.tr.ms.length > MS_MAX;
function localReminder(r) {
  const l = LANGS[S.display.lang] ? S.display.lang : 'en'; if (l === 'en') return r;
  const ref = localRef(r.ref);
  if (l === 'ar') return r.kind === 'ayah' ? Object.assign({}, r, { en: '', ref }) : (r.tr && r.tr.ar ? Object.assign({}, r, { ar: r.tr.ar, en: '', ref }) : r);
  const t = r.tr && r.tr[l];
  return t ? Object.assign({}, r, { en: t, ref, lang: l }) : r; // no verified translation: English text with its English reference
}
function localRef(ref) {
  const L = LG(); if (!ref || L === LANGS.en) return ref;
  let m = /^Surah (.+?) (\d+):([\d-]+)$/.exec(ref);
  if (m) { const ar = (window.SURAH_AR || {})[m[2]], name = L.dir === 'rtl' && ar ? ar : ((L.surahs || {})[m[2]] || m[1]);
    return dg((L.surahAfter ? name + ' ' + L.surah : (L.surah || 'Surah') + ' ' + name) + ' ' + m[2] + ':' + m[3]); }
  m = /^(Sahih al-Bukhari|Sahih Muslim|Jami at-Tirmidhi) (\d+)$/.exec(ref);
  if (m) return dg(((L.books || {})[{ 'Sahih al-Bukhari': 'bukhari', 'Sahih Muslim': 'muslim', 'Jami at-Tirmidhi': 'tirmidhi' }[m[1]]] || m[1]) + ' ' + m[2]);
  return ref;
}
/* Language, direction and fixed wording on the page; runs on every draw but only changes things when the language does. */
let langShown = '';
function applyLang() {
  const code = LANGS[S.display.lang] ? S.display.lang : 'en'; if (langShown === code) return; langShown = code;
  const L = LG(), b = document.body, tn = L.turn || LANGS.en.turn;
  b.dataset.lang = code; b.classList.toggle('rtl', L.dir === 'rtl'); b.classList.toggle('no-arname', !!L.noArName);
  const th = $$('.thead span'); if (th.length > 2) { th[1].textContent = T('adhaan'); th[2].textContent = T('jamaat'); }
  document.body.style.setProperty('--l-adhaan', JSON.stringify(T('adhaan'))); document.body.style.setProperty('--l-jamaat', JSON.stringify(T('jamaat')));
  ['#rows', '.thead', '#sunBox', '#jumuahBox', '#nextLabel', '#banner', '#alert', '#jpBody', '#nkBody', '#turn', '#dial'].forEach(q => { const n = $(q); if (n) n.setAttribute('lang', code); });
  const t = $('#turn'); if (t) { t.dir = L.dir || 'ltr'; setText($('.turn-made', t), tn.made); setText($('h2', t), tn.title); setText($('.turn-how', t), tn.how); setText($('.turn-note', t), tn.note); }
  janazahShown = ''; nikahShown = '';
  settingsLang();
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function showTicker(advance) {
  const items = tkForce ? [tkForce] : tickerItems(); const box = $('#ticker');
  clearTimeout(tkTimer);
  const ms = Math.max(8, +S.reminders.seconds || 25) * 1000;
  if (tkHeld) tkLeft = ms; // paused under a notice: start the full time once it is gone
  else { tkDue = Date.now() + ms; tkTimer = setTimeout(() => showTicker(true), ms); }
  if (!items.length) { box.innerHTML = ''; return; }
  if (advance) tkIndex++;
  if (tkIndex < 0) tkIndex = 0;
  const it = tkForce || items[tkIndex % items.length];
  const paint = () => {
    box.dataset.kind = it.kind; box.setAttribute('lang', it.lang || (it.kind === 'notice' || it.kind === 'special' ? langShown || 'en' : 'en'));
    if (it.kind === 'special') box.innerHTML = `<div class="tk-ar long" lang="ar">${esc(it.ar)}</div><div class="tk-notice jzt">${esc(it.en)}</div><div class="tk-en small">${esc(it.lines.join('. '))}</div>`;
    else if (it.kind === 'notice') box.innerHTML = `<div class="tk-notice${it.en.length > 110 ? ' small' : ''}">${esc(it.en)}</div>`;
    else box.innerHTML = (it.ar ? `<div class="tk-ar${it.ar.length > 100 ? ' long' : ''}" lang="ar">${esc(it.ar)}</div>` : '') +
      (it.en ? `<div class="tk-en${it.ar ? '' : ' solo'}${it.en.length > 120 ? ' small' : ''}"${it.lang ? ` lang="${it.lang}"` : ''}>${esc(it.en)}</div>` : '') + (it.ref ? `<div class="tk-ref">${esc(it.ref)}</div>` : '');
    box.classList.remove('out');
    // the travelling glint lives inside the panel, so it fades and sweeps with it; its position carries on from where it was
    const g = document.createElement('i'); g.className = 'glint';
    const lap = parseFloat(getComputedStyle(document.body).getPropertyValue('--glintT')) || 16;
    g.style.animationDelay = (-((performance.now() / 1000) % lap)).toFixed(2) + 's';
    box.append(g);
    // shrink the text a little at a time until it fits inside the panel, so vowel marks never spill over the edge
    let fs = 1, fa = 1; box.style.setProperty('--fs', 1); box.style.setProperty('--fa', 1);
    const over = () => box.scrollHeight > box.clientHeight + 1;
    while (fa > 0.78 && over()) { fa -= 0.04; box.style.setProperty('--fa', fa.toFixed(2)); } // the Arabic gives way first
    while (fs > 0.6 && over()) { fs -= 0.04; box.style.setProperty('--fs', fs.toFixed(2)); }
    if (advance) { box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); }
  };
  if (advance && items.length > 1) { box.classList.add('out'); setTimeout(paint, 600); } else paint();
}

/* ---------------- timetable files ---------------- */
function parseCsvLine(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map(s => s.trim());
}
function parseDate(s) {
  s = s.trim().toLowerCase(); let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return [+m[2], +m[3]];
  if ((m = /^(\d{1,2})[-/. ]+([a-z]{3})/.exec(s))) { const i = MONTHS.indexOf(m[2]); return i < 0 ? null : [i + 1, +m[1]]; }
  if ((m = /^([a-z]{3})[a-z]*[-/. ]+(\d{1,2})/.exec(s))) { const i = MONTHS.indexOf(m[1]); return i < 0 ? null : [i + 1, +m[2]]; }
  if ((m = /^(\d{1,2})[-/.](\d{1,2})/.exec(s))) { let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; return [mo, d]; }
  return null;
}
/* Accepts 5:10, 05:10:00, 5.10, 5:10 PM. Afternoon and evening salaah written on a 12-hour clock are moved to the afternoon. */
function parseTime(s, col) {
  if (!s) return ''; const m = /^(\d{1,2})[:.h](\d{2})(?::\d{2})?\s*([ap])?/i.exec(s.trim()); if (!m) return null;
  let h = +m[1]; const mi = +m[2]; if (h > 23 || mi > 59) return null;
  if (m[3]) { h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); }
  else if (/asr|maghrib|isha|sunset/.test(col) && h < 12) h += 12;
  else if (/zuhr/.test(col) && h < 10) h += 12;
  else if (/zawaal/.test(col) && h < 6) h += 12;
  return pad(h) + ':' + pad(mi);
}
const COLS = [
  ['date', /^(date|day)/],
  ['a_fajr', /fajr.*(adh|azaan|azan)/], ['a_zuhr', /(zuhr|dhuhr|zohr|thuhr).*(adh|azaan|azan)/], ['a_asr', /asr.*(adh|azaan|azan)/], ['a_maghrib', /maghrib.*(adh|azaan|azan)/], ['a_isha', /(isha|esha).*(adh|azaan|azan)/],
  ['j_fajr', /fajr.*(jam|iqa)|(jam|iqa).*fajr/], ['j_zuhr', /(zuhr|dhuhr|zohr|thuhr).*(jam|iqa)|(jam|iqa).*(zuhr|dhuhr|zohr|thuhr)/],
  ['j_asr', /asr.*(jam|iqa)|(jam|iqa).*asr/], ['j_maghrib', /maghrib.*(jam|iqa)|(jam|iqa).*maghrib/], ['j_isha', /(isha|esha).*(jam|iqa)|(jam|iqa).*(isha|esha)/],
  ['fajr', /fajr|subh/], ['sunrise', /sunrise|shuruq|ishraq/], ['zawaal', /zawaal|zawal/], ['sunset', /sunset|ghurub/], ['zuhr', /zuhr|dhuhr|zohr|thuhr/], ['asr', /asr/], ['maghrib', /maghrib/], ['isha', /isha|esha/],
];
function parseTimetable(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { error: 'This file is empty.' };
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : (lines[0].includes('\t') ? '\t' : ',');
  const head = parseCsvLine(lines[0], sep).map(h => h.toLowerCase());
  const map = head.map(h => { const hit = COLS.find(([, re]) => re.test(h)); return hit ? hit[0] : null; });
  const need = ['date', 'fajr', 'sunrise', 'zuhr', 'asr', 'maghrib', 'isha'].filter(k => !map.includes(k));
  if (need.length) return { error: 'The first row must name the columns. Missing: ' + need.join(', ') + '. Download the template to see the layout.' };
  const table = {}; const bad = [];
  lines.slice(1).forEach((line, i) => {
    const cells = parseCsvLine(line, sep); const row = {}; let md = null, ok = true;
    map.forEach((k, ci) => {
      if (!k) return; const v = cells[ci] || '';
      if (k === 'date') md = parseDate(v);
      else { const t = parseTime(v, k); if (t === null) ok = false; else if (t) row[k] = t; }
    });
    if (!md || md[0] < 1 || md[0] > 12 || md[1] < 1 || md[1] > 31 || !ok || !row.fajr || !row.maghrib) { bad.push(i + 2); return; }
    table[pad(md[0]) + '-' + pad(md[1])] = row;
  });
  return { table, days: Object.keys(table).length, bad };
}
function templateCsv() {
  const y = clock().getFullYear(); const keepSource = S.source; S.source = 'calculated';
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const f = d => (d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '');
  const rows = ['Date,Fajr,Sunrise,Zuhr,Asr,Maghrib,Isha,Fajr Jamaat,Zuhr Jamaat,Asr Jamaat,Maghrib Jamaat,Isha Jamaat'];
  for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d = addDays(d, 1)) {
    const b = calculate(d);
    rows.push([pad(d.getDate()) + ' ' + names[d.getMonth()], f(b.fajr), f(b.sunrise), f(b.zuhr), f(b.asr), f(b.maghrib), f(b.isha), '', '', '', '', ''].join(','));
  }
  S.source = keepSource;
  return rows.join('\r\n');
}
/* The Windows app saves a file. The web version cannot start downloads, so it copies the text instead. */
/* Downloads work in the Windows app and on a normal website; inside a sandboxed preview frame they are blocked, so the text is copied instead. */
function canDownload() { if (isDesktop) return true; try { return window.self === window.top; } catch (e) { return false; } }
function download(name, text, type, statusEl) {
  if (canDownload()) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const say = t => { if (statusEl) { statusEl.dataset.fresh = '1'; statusEl.textContent = t; } };
  const done = () => say('Copied. Paste it into Notepad and save it as ' + name + '.');
  try { navigator.clipboard.writeText(text).then(done, () => say('Copying was blocked by the browser. This works in the Windows app.')); }
  catch (e) { say('Copying was blocked by the browser. This works in the Windows app.'); }
}
function readFile(input, cb) {
  const f = input.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { cb(String(r.result)); input.value = ''; }; r.readAsText(f);
}

/* ---------------- settings panel ---------------- */
const isDesktop = !!window.shell;
let deskRefresh = null;
/* In the desktop app the Miqaat mark opens the website in the browser. */
if (isDesktop) { const b = document.getElementById('sBrand'); if (b) { b.href = 'https://miqaat-teal.vercel.app/'; b.target = '_blank'; b.rel = 'noopener'; } }
/* On a phone the turn-sideways message shows a phone turning; elsewhere a plain frame. */
{ const t = document.getElementById('turn'), small = Math.min(screen.width, screen.height) < 600;
  if (t && (/iPhone|Android.+Mobile|Mobile Safari|Windows Phone/i.test(navigator.userAgent) || (matchMedia('(pointer:coarse)').matches && small))) t.classList.add('phone'); }
/* Phones and tablets that allow it keep full screen in landscape. */
const lockLandscape = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) { /* not supported here */ } };
const fs = fn => { try { const r = fn(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* full screen refused */ } };
const shell = window.shell || {
  toggleFullscreen() { fs(() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().then(lockLandscape))); },
  leaveFullscreen() { if (document.fullscreenElement) fs(() => document.exitFullscreen()); },
  getPrefs: async () => ({}), setPrefs() {}, quit() {},
};

function fillForm() { nmPicker(); ppList();
  $$('#settings [data-bind]').forEach(inp => {
    const v = getPath(S, inp.dataset.bind);
    if (inp.type === 'checkbox') inp.checked = !!v;
    else if (inp.type === 'radio') inp.checked = inp.value === v;
    else if (inp.hasAttribute('data-lines')) inp.value = (v || []).join('\n');
    else inp.value = v == null ? '' : v;
  });
  $('#timeRows').innerHTML = PRAYERS.map(p => `<div class="tcard" data-k="${p.k}">
    <div class="tc-head"><strong>${p.en}</strong><span class="tc-today"></span></div>${p.k === 'maghrib' ? `
    <label class="check tc-sun"><input type="checkbox" id="mgAuto"><span>Change with sunset each day<small>The adhaan moves with sunset through the year, and the salaah follows a few minutes later. This works without internet. Turn it off to set fixed times instead.</small></span></label>
    <div class="tc-line tc-mgtoday" id="mgTodayRow"><span class="tc-lab">Today</span><span class="tc-fixed">Your masjid's adhaan time today. It then moves with sunset from there.</span><input type="time" id="mgToday" aria-label="Maghrib adhaan today"></div>` : ''}
    <div class="tc-line"><span class="tc-lab">Adhaan</span>
      <select data-a="${p.k}.mode" aria-label="${p.en} adhaan"><option value="auto">When the salaah time begins</option><option value="offset">Minutes after the time begins</option><option value="fixed">Fixed time</option></select>
      <input type="time" data-a="${p.k}.time" aria-label="${p.en} adhaan time"><input type="number" min="${p.k === 'maghrib' ? -60 : 0}" max="120" data-a="${p.k}.offset" aria-label="${p.en} adhaan minutes after the time begins"></div>
    <div class="tc-line"><span class="tc-lab">Salaah</span>
      <select data-j="${p.k}.mode" aria-label="${p.en} salaah"><option value="offset">Minutes after the adhaan</option><option value="fixed">Fixed time</option></select>
      <input type="time" data-j="${p.k}.time" aria-label="${p.en} salaah time"><input type="number" min="0" max="120" data-j="${p.k}.offset" aria-label="${p.en} salaah minutes after the adhaan"></div>
  </div>`).join('') + `<div class="tcard" data-k="jumuah">
    <div class="tc-head"><strong>Jumu'ah</strong><span class="tc-today">Fridays</span></div>
    <div class="tc-line"><span class="tc-lab">Adhaan</span><span class="tc-fixed">Fixed time</span><input type="time" data-bind="jumuah.adhaan" aria-label="Jumu'ah adhaan time"></div>
    <div class="tc-line"><span class="tc-lab">Salaah</span><span class="tc-fixed">Fixed time</span><input type="time" data-bind="jumuah.salaah" aria-label="Jumu'ah salaah time"></div>
    <div class="tc-line tc-by"><label class="tc-lab tc-tog"><input type="checkbox" data-bind="jumuah.khutbahShow">Khutbah</label><span class="tc-fixed">Show on screen</span><input type="time" data-bind="jumuah.khutbah" aria-label="Jumu'ah khutbah time"></div>
  </div>`;
  $$('#timeRows [data-j]').forEach(inp => { inp.value = getPath(S.jamaat, inp.dataset.j); });
  $$('#timeRows [data-a]').forEach(inp => { inp.value = getPath(S.adhaan, inp.dataset.a); });
  $$('#timeRows [data-bind]').forEach(inp => { const v = getPath(S, inp.dataset.bind); if (inp.type === 'checkbox') inp.checked = !!v; else inp.value = v || ''; });
  janazahForm(); nikahForm(); lnForm('notices'); lnForm('timed'); lnForm('custom'); clockForm(); hijriForm(); applyMode();
  settingsLive();
}
/* Janazah and nikah notices: typing changes a draft; nothing reaches the screen until Save notice is pressed. */
const drafts = new WeakMap();
let openJz = null; // the notice whose card is expanded
const jzOpen = () => $$('#settings .jz').forEach(c => { const o = (c.dataset.ln ? lnRows[c.dataset.ln] : S[c.dataset.kind] || [])[+c.dataset.i] === openJz; c.classList.toggle('open', o); c.querySelector('.jz-sum').setAttribute('aria-expanded', o); });
const draftView = e => Object.assign({}, e, drafts.get(e) || {});
const isDirty = e => { const d = drafts.get(e); return !!d && Object.keys(d).some(k => (d[k] || '') !== (e[k] || '')); };
const SAVE_ROW = `<div class="jz-save"><button class="btn primary" data-jz-act="save">Save notice</button><span class="jz-state" role="status" aria-live="polite"></span></div>`;
function jzState(card) {
  const key = card.dataset.kind, e = (S[key] || [])[+card.dataset.i]; if (!e) return;
  const st = card.querySelector('.jz-state'), btn = card.querySelector('[data-jz-act="save"]'), dirty = isDirty(e), fresh = e.saved === false;
  let cls, txt;
  if (card.dataset.err) { cls = 'bad'; txt = card.dataset.err; }
  else if (fresh) { cls = 'new'; txt = 'Not saved yet. It will not show on the screen until you save it.'; }
  else if (dirty) { cls = 'dirty'; txt = 'Unsaved changes. The screen still shows the last saved version.'; }
  else { cls = 'ok'; txt = specialActive(key, clock()).includes(e) ? 'Saved. Showing on the screen.' : 'Saved.'; }
  st.className = 'jz-state ' + cls; st.textContent = txt;
  const v = draftView(e), dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.date || '');
  const day = dm ? new Date(+dm[1], +dm[2] - 1, +dm[3]).toLocaleDateString(sLoc(), { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const title = key === 'nikah' ? ((v.groom || '').trim() ? v.groom.trim() + ((v.bride || '').trim() ? ' and ' + v.bride.trim() : '') : 'New nikah notice') : ((v.name || '').trim() || 'New janazah notice');
  setText(card.querySelector('.jz-title'), title);
  setText(card.querySelector('.jz-sub'), [day, (v.time || '').trim(), (v.place || '').trim()].filter(Boolean).join(' · ') || 'No date or time yet');
  const chip = card.querySelector('.jz-chip'); chip.className = 'jz-chip ' + cls;
  chip.textContent = { ok: 'Saved', dirty: 'Unsaved changes', new: 'Not saved', bad: 'Needs a name' }[cls];
  btn.textContent = !fresh && !dirty ? 'Saved' : 'Save notice'; btn.disabled = !fresh && !dirty && !card.dataset.err;
  card.classList.toggle('unsaved', fresh || dirty);
}
const anyUnsaved = () => Object.keys(SPECIAL).some(k => (S[k] || []).some(e => e.saved === false || isDirty(e))) || Object.values(lnRows).some(r => r.some(lnDirty));

/* Announcements, timed sliding notices and your own reminders: the same folding rows, each saved on its own.
   They are still stored as lines of text ("Fri 12:30 | message", "text | source"), as before. */
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LN = {
  notices: { box: '#lnNotices', get: () => S.notices || [], set: v => { S.notices = v; }, noun: 'announcement', empty: 'No announcements yet.',
    fields: [{ k: 'text', label: 'Announcement', area: true, ph: 'Classes for children every Saturday after Zuhr' }],
    parse: line => ({ text: line }), join: v => v.text.trim(), need: v => (v.text || '').trim() ? '' : 'Write the announcement before saving.',
    title: v => v.text, sub: () => 'Takes its turn at the bottom of the screen', preview: v => ({ tk: { kind: 'notice', en: v.text.trim() } }) },
  timed: { box: '#lnTimed', get: () => S.notify.timed || [], set: v => { S.notify.timed = v; }, noun: 'timed notice', empty: 'No timed notices yet.',
    fields: [{ k: 'day', label: 'Day', opts: [['-1', 'Every day']].concat(DAY_NAMES.map((d, i) => [String(i), d])) }, { k: 'time', label: 'Time', type: 'time' }, { k: 'text', label: 'Message', ph: 'Please fill the front rows first' }],
    parse: line => { const x = parseTimed(line); return x ? { day: String(x.day), time: x.hm, text: x.text } : { day: '-1', time: '', text: line }; },
    join: v => (+v.day >= 0 ? DAYS[+v.day] + ' ' : '') + v.time + ' | ' + v.text.trim(),
    need: v => !/^\d{2}:\d{2}$/.test(v.time || '') ? 'Choose a time before saving.' : !(v.text || '').trim() ? 'Write the message before saving.' : '',
    title: v => v.text, sub: v => (+v.day >= 0 ? DAY_NAMES[+v.day] + 's' : 'Every day') + (v.time ? ' at ' + v.time : ''), preview: v => ({ banner: v.text.trim() }) },
  custom: { box: '#lnCustom', get: () => S.reminders.custom || [], set: v => { S.reminders.custom = v; }, noun: 'reminder', empty: 'No reminders of your own yet.',
    fields: [{ k: 'text', label: 'Reminder', area: true, ph: 'Smiling in the face of your brother is charity' }, { k: 'ref', label: 'Source (optional)', ph: 'Tirmidhi' }],
    parse: line => { const [a, ...b] = line.split('|'); return { text: (a || '').trim(), ref: b.join('|').trim() }; },
    join: v => v.text.trim() + ((v.ref || '').trim() ? ' | ' + v.ref.trim() : ''), need: v => (v.text || '').trim() ? '' : 'Write the reminder before saving.',
    title: v => v.text, sub: v => (v.ref || '').trim() || 'Your own reminder', preview: v => ({ tk: { kind: 'custom', en: v.text.trim(), ref: (v.ref || '').trim() } }) },
};
const lnRows = { notices: [], timed: [], custom: [] };
const lnView = (kind, r) => Object.assign({}, r.saved != null ? LN[kind].parse(r.saved) : {}, r.draft || {});
const lnDirty = r => r.saved == null || (!!r.draft && Object.keys(r.draft).length > 0);
function lnForm(kind) {
  const c = LN[kind], box = $(c.box); if (!box) return;
  const rows = lnRows[kind];
  if (!rows.some(lnDirty)) lnRows[kind] = c.get().filter(x => (x || '').trim()).map(line => ({ saved: line, draft: null }));
  const field = (f, v) => {
    const val = esc(v[f.k] == null ? '' : v[f.k]), ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
    if (f.opts) return `<label>${f.label}<select data-lf="${f.k}">${f.opts.map(([o, t]) => `<option value="${o}"${String(v[f.k]) === o ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    if (f.area) return `<label>${f.label}<textarea rows="3" data-lf="${f.k}"${ph}>${val}</textarea></label>`;
    return `<label>${f.label}<input type="${f.type || 'text'}" data-lf="${f.k}" value="${val}"${ph}></label>`;
  };
  box.innerHTML = lnRows[kind].map((r, i) => {
    const v = lnView(kind, r), fs = c.fields.map(f => field(f, v));
    const body = kind === 'timed' ? `<div class="two">${fs[0]}${fs[1]}</div>${fs[2]}` : fs.join('');
    return `<div class="jz ln" data-ln="${kind}" data-i="${i}"><div class="jz-sum" role="button" tabindex="0" aria-expanded="false"><span class="jz-sum-text"><b class="jz-title"></b><small class="jz-sub"></small></span><span class="jz-chip"></span><span class="jz-mini"><button class="btn" data-ln-act="preview">Preview</button><button class="btn danger" data-ln-act="remove">Remove</button></span><svg class="jz-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div>
    <div class="jz-body">${body}
    <div class="jz-save"><button class="btn primary" data-ln-act="save">Save ${c.noun}</button><span class="jz-state" role="status" aria-live="polite"></span></div>
    <div class="rowbtns"><button class="btn" data-ln-act="preview">Preview on screen</button><button class="btn danger" data-ln-act="remove">Remove this ${c.noun}</button></div></div></div>`;
  }).join('') || `<p class="hint">${c.empty}</p>`;
  $$('.ln', box).forEach(lnState); jzOpen();
}
function lnState(card) {
  const kind = card.dataset.ln, c = LN[kind], r = lnRows[kind][+card.dataset.i]; if (!r) return;
  const v = lnView(kind, r), fresh = r.saved == null, dirty = lnDirty(r);
  let cls, txt;
  if (card.dataset.err) { cls = 'bad'; txt = card.dataset.err; }
  else if (fresh) { cls = 'new'; txt = 'Not saved yet. It will not show on the screen until you save it.'; }
  else if (dirty) { cls = 'dirty'; txt = 'Unsaved changes. The screen still shows the last saved version.'; }
  else { cls = 'ok'; txt = 'Saved.'; }
  const st = card.querySelector('.jz-state'); st.className = 'jz-state ' + cls; st.textContent = txt;
  const btn = card.querySelector('[data-ln-act="save"]'); btn.textContent = !dirty ? 'Saved' : 'Save ' + c.noun; btn.disabled = !dirty && !card.dataset.err;
  setText(card.querySelector('.jz-title'), (c.title(v) || '').trim() || 'New ' + c.noun);
  setText(card.querySelector('.jz-sub'), c.sub(v));
  const chip = card.querySelector('.jz-chip'); chip.className = 'jz-chip ' + cls;
  chip.textContent = { ok: 'Saved', dirty: 'Unsaved changes', new: 'Not saved', bad: 'Not saved' }[cls];
  card.classList.toggle('unsaved', dirty);
}
let tkForce = null, previewTimed = null;
function lnWire() {
  const pane = $('[data-pane="messages"]');
  const commit = kind => LN[kind].set(lnRows[kind].filter(r => r.saved != null).map(r => r.saved));
  pane.addEventListener('input', ev => {
    const f = ev.target.dataset.lf; if (!f) return;
    const card = ev.target.closest('.ln'), r = lnRows[card.dataset.ln][+card.dataset.i];
    r.draft = Object.assign(r.draft || {}, { [f]: ev.target.value });
    if (r.saved != null) { const base = LN[card.dataset.ln].parse(r.saved); if (Object.keys(r.draft).every(k => String(r.draft[k]) === String(base[k] == null ? '' : base[k]))) r.draft = null; }
    delete card.dataset.err; lnState(card);
  });
  pane.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('jz-sum') && ev.target.closest('.ln')) { ev.preventDefault(); ev.target.click(); } });
  pane.addEventListener('click', ev => {
    const add = ev.target.closest('[data-ln-add]');
    if (add) { const kind = add.dataset.lnAdd, r = { saved: null, draft: kind === 'timed' ? { day: '-1', time: '', text: '' } : {} }; lnRows[kind].push(r); openJz = r; lnForm(kind); const f = $(`${LN[kind].box} .jz.open [data-lf]:not(select)`); if (f) f.focus(); return; }
    const card = ev.target.closest('.ln'); if (!card) return;
    const kind = card.dataset.ln, i = +card.dataset.i, r = lnRows[kind][i], c = LN[kind];
    const sum = ev.target.closest('.jz-sum');
    if (sum && !ev.target.closest('button')) { openJz = openJz === r ? null : r; jzOpen(); if (openJz) setTimeout(() => card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); return; }
    const act = ev.target.dataset.lnAct; if (!act) return;
    const v = lnView(kind, r);
    if (act === 'save') {
      const why = c.need(v);
      if (why) { card.dataset.err = why; lnState(card); return; }
      delete card.dataset.err; r.saved = c.join(v); r.draft = null; commit(kind); changed(); lnState(card);
      card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); $('#sNudge').hidden = !anyUnsaved();
    } else if (act === 'remove') {
      lnRows[kind].splice(i, 1); if (openJz === r) openJz = null; commit(kind); changed(); lnForm(kind); $('#sNudge').hidden = !anyUnsaved();
    } else if (act === 'preview') {
      if (c.need(v)) { card.dataset.err = c.need(v).replace('before saving', 'to preview it'); lnState(card); return; }
      const pv = c.preview(v), back = () => { tkForce = null; previewTimed = null; openSettings(); $('#sTabs [data-tab="messages"]').click(); showTicker(false); };
      closeSettings();
      if (pv.tk) { tkForce = pv.tk; showTicker(false); setTimeout(back, 9000); }
      else { previewTimed = pv.banner; bannerPreview = Date.now() + 9000; render(); setTimeout(back, 10500); }
    }
  });
}
function nikahForm() {
  const box = $('#nkList'); const list = S.nikah || [];
  const f = (j, k, label, ph, type) => `<label>${label}<input type="${type || 'text'}" data-jz="${k}" value="${esc(j[k] || '')}"${ph ? ` placeholder="${ph}"` : ''}></label>`;
  box.innerHTML = list.map(draftView).map((j, i) => `<div class="jz" data-kind="nikah" data-i="${i}"><div class="jz-sum" role="button" tabindex="0" aria-expanded="false"><span class="jz-sum-text"><b class="jz-title"></b><small class="jz-sub"></small></span><span class="jz-chip"></span><span class="jz-mini"><button class="btn" data-jz-act="preview">Preview</button><button class="btn danger" data-jz-act="remove">Remove</button></span><svg class="jz-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div><div class="jz-body">
    <h4>Groom</h4>
    <div class="two">${f(j, 'groom', 'Name of the groom')}${f(j, 'groomOf', 'Son of (optional)')}</div>
    <h4>Bride</h4>
    <div class="two">${f(j, 'bride', 'Name of the bride (optional)')}${f(j, 'brideOf', 'Daughter of (optional)')}</div>
    <p class="hint">Leave the bride's name empty to announce her as "the daughter of".</p>
    <h4>Nikah</h4>
    <div class="two">${f(j, 'date', 'Date', '', 'date')}${f(j, 'time', 'Time', '14:00 or After Asr')}</div>
    ${f(j, 'place', 'Where the nikah is')}
    ${f(j, 'walimah', 'Walimah details (optional)', 'Saturday 19:00 at Roshnee Hall')}
    ${f(j, 'note', 'Extra line (optional)', 'All are welcome')}
    <h4>On screen</h4>
    ${f(j, 'showAt', 'Show this notice at exact times (optional)', '12:30, 13:05')}
    <p class="status warn jzWarn"></p>
    ${SAVE_ROW}
    <div class="rowbtns"><button class="btn" data-jz-act="preview">Preview on screen</button><button class="btn danger" data-jz-act="remove">Remove this notice</button></div></div></div>`).join('')
    || '<p class="hint">No nikah notices at the moment.</p>';
  $$('.jz', box).forEach(jzState); jzOpen();
}
function janazahForm() {
  const box = $('#jzList'); const list = S.janazah || [];
  const f = (j, k, label, ph, type) => `<label>${label}<input type="${type || 'text'}" data-jz="${k}" value="${esc(j[k] || '')}"${ph ? ` placeholder="${ph}"` : ''}></label>`;
  box.innerHTML = list.map(draftView).map((j, i) => `<div class="jz" data-kind="janazah" data-i="${i}"><div class="jz-sum" role="button" tabindex="0" aria-expanded="false"><span class="jz-sum-text"><b class="jz-title"></b><small class="jz-sub"></small></span><span class="jz-chip"></span><span class="jz-mini"><button class="btn" data-jz-act="preview">Preview</button><button class="btn danger" data-jz-act="remove">Remove</button></span><svg class="jz-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div><div class="jz-body">
    ${f(j, 'name', 'Name of the deceased')}
    ${f(j, 'note', 'Relation or note (optional)', 'father of Yusuf and Ahmed')}
    <h4>Pickup</h4>
    <div class="two">${f(j, 'pickupPlace', 'Pickup from (optional)', '12 Crescent Street, Roshnee')}${f(j, 'pickupTime', 'Pickup time', '13:30 or After Zuhr')}</div>
    <h4>Janazah salaah</h4>
    <div class="two">${f(j, 'date', 'Date', '', 'date')}${f(j, 'time', 'Time', '14:00 or After Zuhr')}</div>
    ${f(j, 'place', 'Where the janazah salaah is')}
    <h4>Burial</h4>
    ${f(j, 'burial', 'Burial place (optional)')}
    <h4>On screen</h4>
    ${f(j, 'showAt', 'Show this notice at exact times (optional)', '12:30, 13:05')}
    <p class="status warn jzWarn"></p>
    ${SAVE_ROW}
    <div class="rowbtns"><button class="btn" data-jz-act="preview">Preview on screen</button><button class="btn danger" data-jz-act="remove">Remove this notice</button></div></div></div>`).join('')
    || '<p class="hint">No janazah notices at the moment.</p>';
  $$('.jz', box).forEach(jzState); jzOpen();
}
function settingsLive() { langNote();
  if (!$('#timeRows').children.length) return;
  { const now = clock(), L = lockOf(now), pane = $('[data-pane="times"]');
    pane.classList.toggle('lockedpane', !!L); $('#timesLock').hidden = !L;
    if (L) setText($('#timesLockText'), MONTH_NAMES[now.getMonth()] + ' ' + now.getFullYear() + ' follows the Month table, so times can only be changed there. Turn off "The dashboard follows this table" in the Month tab to use these settings again. Settings here still apply to months that are not ticked.');
    $$('[data-pane="times"] input, [data-pane="times"] select, [data-pane="times"] .rowbtns button').forEach(x => { x.disabled = !!L; }); }
  $('#calcBox').hidden = S.source !== 'calculated';
  $('#ttBox').hidden = S.source !== 'timetable';
  $('#customAngles').hidden = S.calc.method !== 'Custom';
  presetSync();
  $$('#themePick button').forEach(b => b.classList.toggle('on', b.dataset.themeV === S.display.theme));
  $$('#clockPick button').forEach(b => b.classList.toggle('on', b.dataset.clockV === S.display.clock));
  $('#backSliders').classList.toggle('off', S.display.backOn === false); $$('#backSliders input').forEach(i => { i.disabled = S.display.backOn === false; });
  setText($('#backColVal'), (+S.display.backCol || 0) === 0 ? 'matches the background' : (+S.display.backCol) + '%');
  setText($('#backOpVal'), (S.display.backOp === undefined ? 90 : +S.display.backOp) + '%');
  const cols = ['pillars', 'arches'].includes(S.display.table);
  $('#colOpBox').hidden = !cols; setText($('#colOpVal'), (+S.display.colOp || 100) + '%');
  $$('#pstylePick button').forEach(b => b.classList.toggle('on', b.dataset.pstyleV === (S.display.pstyle || 'plate')));
  $$('#tablePick button').forEach(b => b.classList.toggle('on', b.dataset.tableV === (S.display.table || 'rows')));
  $$('#animPick button').forEach(b => b.classList.toggle('on', b.dataset.animV === (S.display.noticeAnim || 'slide')));
  const info = dayInfo(clock());
  if ($('#mgAuto')) $('#mgAuto').checked = S.adhaan.maghrib.mode !== 'fixed' && S.jamaat.maghrib.mode !== 'fixed';
  if ($('#mgToday')) { const on = $('#mgAuto').checked, d = info.adhaan.maghrib; $('#mgTodayRow').hidden = !on; $('#mgToday').value = d ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : ''; }
  for (const p of PRAYERS) {
    const fixed = S.jamaat[p.k].mode === 'fixed', am = (S.adhaan[p.k] || {}).mode || 'auto';
    $(`[data-j="${p.k}.time"]`).hidden = !fixed; $(`[data-j="${p.k}.offset"]`).hidden = fixed;
    $(`[data-a="${p.k}.time"]`).hidden = am !== 'fixed'; $(`[data-a="${p.k}.offset"]`).hidden = am !== 'offset';
    const card = $(`.tcard[data-k="${p.k}"]`), bad = [];
    const tt = S.source === 'timetable' && S.timetable && S.timetable[mdKey(clock())];
    if (info.adhaan[p.k] && info.begins[p.k] && info.adhaan[p.k] < info.begins[p.k]) bad.push(tw('the adhaan is before the salaah time begins') + ' (' + fmt(info.begins[p.k]) + ')');
    if (info.jamaat[p.k] && info.adhaan[p.k] && info.jamaat[p.k] < info.adhaan[p.k]) bad.push(tw('the salaah is before the adhaan'));
    card.querySelector('.tc-today').textContent = 'Today: adhaan ' + fmt(info.adhaan[p.k]) + ', salaah ' + fmt(info.jamaat[p.k]) + (tt && (tt['a_' + p.k] || tt['j_' + p.k]) ? ' (from timetable)' : '');
    card.classList.toggle('bad', bad.length > 0);
    card.dataset.warn = bad.length ? tw('Check:') + ' ' + bad.join(' ' + tw('and') + ' ') + '.' : '';
  }
  $('#todayPreview').innerHTML = ['fajr', 'sunrise', 'zuhr', 'asr', 'maghrib', 'isha'].map(k => `<div>${k[0].toUpperCase() + k.slice(1)}<b>${fmt(info.begins[k])}</b></div>`).join('');

  // overlapping and unreadable notice times
  const conf = findConflicts(), say = (x, other, day) => evName(x) + ' overlaps with ' + evName(other) + ' ' + day + '.';
  const badLines = (S.notify.timed || []).map((l, i) => (parseTimed(l) ? '' : 'Timed notice ' + (i + 1) + ' cannot be read. Open it, set its day and time, and save it again.')).filter(Boolean);
  const lines = conf.map(c => say(c.b, c.a, c.dayText));
  const nc = $('#notifyConflicts');
  nc.classList.toggle('warn', !!(lines.length || badLines.length));
  nc.textContent = badLines.concat(lines.length ? ['Overlapping notices in the next 7 days. Whichever starts first stays on screen, so the other is cut short or hidden:'].concat(lines.map(l => '• ' + l)) : ['No notices overlap in the next 7 days.']).join('\n');
  $$('#settings .jz:not(.ln)').forEach(card => {
    const key = card.dataset.kind, i = +card.dataset.i, e0 = (S[key] || [])[i] || {}, j = draftView(e0), w = [], need = SPECIAL[key].need;
    const pt = parseTimes(j.showAt);
    if (pt.bad.length) w.push('Cannot read: ' + pt.bad.join(', ') + '. Write times like 12:30, separated by commas.');
    if (pt.ok.length && !(j[need] || '').trim()) w.push('Add the name of the ' + (key === 'nikah' ? 'groom' : 'deceased') + ' before this notice can show.');
    pt.ok.forEach(hm => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(j.date || ''); if (m && (j[need] || '').trim() && !isDirty(e0) && e0.saved !== false && !specialActive(key, new Date(+m[1], +m[2] - 1, +m[3], +hm.slice(0, 2), +hm.slice(3))).includes(e0)) w.push(hm + ' is after this notice comes down, so it will not show then.'); });
    conf.forEach(c => { if (c.a.sp === key + i) w.push(say(c.a, c.b, c.dayText)); else if (c.b.sp === key + i) w.push(say(c.b, c.a, c.dayText)); });
    card.querySelector('.jzWarn').textContent = w.join('\n'); jzState(card);
  });
  if (!$('#ttStatus').dataset.fresh) setText($('#ttStatus'), S.timetable ? Object.keys(S.timetable).length + ' days loaded.' : 'No timetable loaded.');
}
function changed() { save(); rowsSig = ''; dialSig = ''; render(); settingsLive(); showTicker(false); }

/* Settings note under the language choice. */
function langNote() {
  const box = $('#langNote'); if (!box) return;
  const l = LANGS[S.display.lang] ? S.display.lang : 'en', src = (window.LANG_SOURCES || {})[l] || {};
  const nameEn = { ar: 'Arabic', ms: 'Malay', ur: 'Urdu', fr: 'French', ru: 'Russian', id: 'Indonesian', tr: 'Turkish', bn: 'Bengali', ja: 'Japanese' }[l] || 'English';
  const allHadithEnglish = /hadith stay in English/.test(src.hadith || '');
  const left = l === 'en' ? [] : (window.REMINDERS || []).filter(r => !(l === 'ar' && r.kind === 'ayah') && !(r.tr && r.tr[l]) && !(allHadithEnglish && r.kind === 'hadith'))
    .map(r => r.ref + ((r.trSkip || {})[l] ? ' (' + r.trSkip[l].replace(/\s*Left in English\.?$/, '').replace(/\.$/, '') + ')' : ''));
  const nd = l !== 'en' && l !== 'ar' && LG().nDua == null;
  const dr = $('#arDigitsRow'); if (dr) dr.hidden = !LG().digits;
  const skipped = (window.REMINDERS || []).filter(tooLong).map(r => r.ref);
  box.innerHTML = 'The wording musallis see on the screen. The settings follow this language too.' + (l === 'en' ? '' :
    `<br><b>Quran:</b> ${esc(src.quran || '')}.<br><b>Hadith:</b> ${esc(src.hadith || '')}.`
    + (left.length ? `<br><b>Also shown in English</b><span>, as no verified translation was found:</span> ${left.map(esc).join('; ')}.` : '')
    + (nd ? '<br><span>The meaning of the nikah dua is shown in English too.</span>' : '')
    + (skipped.length ? `<br><b>Left out on Malay screens</b><span> because Basmeih's translation of them is too long to read comfortably:</span> ${skipped.map(esc).join('; ')}.` : '')
    + '<br><span>Ask someone who reads this language well to check the screen before using it at the masjid.</span>');
}

/* ---------------- month grid ---------------- */
const MCOLS = [
  ['a_fajr', 'Fajr', 'Adhaan'], ['j_fajr', 'Fajr', 'Salaah'], ['sunrise', 'Sun', 'Sunrise'], ['zawaal', 'Sun', 'Zawaal'],
  ['a_zuhr', 'Zuhr', 'Adhaan'], ['j_zuhr', 'Zuhr', 'Salaah'], ['a_asr', 'Asr', 'Adhaan'], ['j_asr', 'Asr', 'Salaah'],
  ['sunset', 'Sun', 'Sunset'], ['a_maghrib', 'Maghrib', 'Adhaan'], ['j_maghrib', 'Maghrib', 'Salaah'], ['a_isha', 'Isha', 'Adhaan'], ['j_isha', 'Isha', 'Salaah'],
];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let mView = null;
const monthKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const lockOf = d => (S.monthLock || {})[typeof d === 'string' ? d : monthKey(d)];
const hm24 = d => (d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '');
/* Tick: copy every time the month would use into the table, so nothing else can move it. Untick: remove those copies again. */
function lockMonth(y, m, on) {
  const mk = y + '-' + pad(m + 1), days = new Date(y, m + 1, 0).getDate();
  S.overrides = S.overrides || {}; S.monthLock = S.monthLock || {};
  if (on) {
    const filled = {};
    for (let d = 1; d <= days; d++) {
      const day = new Date(y, m, d, 12), key = dayKey(day), info = dayInfo(day), ov = S.overrides[key] || (S.overrides[key] = {});
      MCOLS.forEach(([k]) => { if (!ov[k]) { const v = hm24(mValue(info, k)); if (v) { ov[k] = v; (filled[key] = filled[key] || {})[k] = v; } } });
    }
    S.monthLock[mk] = { filled };
  } else {
    const L = S.monthLock[mk]; if (!L) return;
    Object.entries(L.filled || {}).forEach(([key, ks]) => { const ov = S.overrides[key]; if (!ov) return; Object.entries(ks).forEach(([k, v]) => { if (ov[k] === v) delete ov[k]; }); if (!Object.keys(ov).length) delete S.overrides[key]; });
    delete S.monthLock[mk];
  }
}
function mValue(info, key) {
  if (key[1] === '_') return (key[0] === 'a' ? info.adhaan : info.jamaat)[key.slice(2)];
  return info.begins[key];
}
function monthGrid(full) {
  if (!mView) { const n = clock(); mView = { y: n.getFullYear(), m: n.getMonth() }; }
  const days = new Date(mView.y, mView.m + 1, 0).getDate(), table = $('#mGrid');
  if (full) {
    $('#mTitle').textContent = strLang === 'en' ? MONTH_NAMES[mView.m] + ' ' + mView.y : new Date(mView.y, mView.m, 1).toLocaleDateString(sLoc(), { month: 'long', year: 'numeric' });
    $('#mLock').checked = !!lockOf(mView.y + '-' + pad(mView.m + 1));
    $('#mLockLabel').textContent = 'The dashboard follows this table for all of ' + $('#mTitle').textContent;
    const groups = []; MCOLS.forEach(([, g]) => { const last = groups[groups.length - 1]; if (last && last[0] === g) last[1]++; else groups.push([g, 1]); });
    let html = '<thead><tr><th rowspan="2">Day</th>' + groups.map(([g, n]) => `<th colspan="${n}" class="g">${g === 'Sun' ? '' : g}</th>`).join('') + '</tr><tr>'
      + MCOLS.map(([, , l]) => `<th>${l}</th>`).join('') + '</tr></thead><tbody>';
    html += '<tr class="fill"><td>Every day</td>' + MCOLS.map(([k]) => `<td><input data-fill="${k}" inputmode="numeric" aria-label="Set ${k} for every day"></td>`).join('') + '</tr>';
    for (let d = 1; d <= days; d++) {
      const day = new Date(mView.y, mView.m, d, 12), fri = day.getDay() === 5;
      html += `<tr data-d="${dayKey(day)}"${fri ? ' class="fri"' : ''}><td>${day.toLocaleDateString(sLoc(), { weekday: 'short' })} ${d}${fri ? '<small>Jumu\'ah</small>' : ''}</td>`
        + MCOLS.map(([k]) => `<td><input data-m="${k}" inputmode="numeric" aria-label="${k} on ${dayKey(day)}"></td>`).join('') + '</tr>';
    }
    table.innerHTML = html + '</tbody>';
  }
  let changedCount = 0;
  $$('#mGrid tbody tr[data-d]').forEach(tr => {
    const key = tr.dataset.d, [y, m, d] = key.split('-').map(Number), day = new Date(y, m - 1, d, 12);
    const base = dayInfo(day), ov = (S.overrides || {})[key] || {}, L = lockOf(key.slice(0, 7)), filled = (L && L.filled && L.filled[key]) || {};
    tr.querySelectorAll('input[data-m]').forEach(inp => {
      const k = inp.dataset.m, set = !!ov[k] && ov[k] !== filled[k];
      inp.classList.toggle('locked', !!ov[k] && !set);
      inp.placeholder = fmt(mValue(base, k)) === '--:--' ? '' : fmt(mValue(base, k));
      if (document.activeElement !== inp) { inp.value = ov[k] ? fmt(at(day, ov[k])) : ''; inp.classList.remove('bad'); }
      inp.classList.toggle('set', set); if (set) changedCount++;
    });
  });
  const lockedView = !!lockOf(mView.y + '-' + pad(mView.m + 1));
  $('#mGrid').classList.toggle('locked', lockedView);
  setText($('#mStatus'), (lockedView ? 'This month follows the table. Times can only be changed here. ' : '')
    + (changedCount ? changedCount + ' time' + (changedCount === 1 ? '' : 's') + ' changed by hand this month.' : lockedView ? '' : 'Nothing changed by hand this month. Every box shows the time that will be used.'));
}
function mSet(key, k, raw) {
  const v = raw.trim();
  S.overrides = S.overrides || {};
  const ov = S.overrides[key] || (S.overrides[key] = {}), L = lockOf(key.slice(0, 7)), keep = L && L.filled && L.filled[key] && L.filled[key][k];
  if (!v) { if (keep) ov[k] = keep; else delete ov[k]; }
  else { const t = parseTime(v, k); if (!t) return false; ov[k] = t; }
  if (!Object.keys(ov).length) delete S.overrides[key];
  return true;
}
function wireMonth() {
  $('#mPrev').onclick = () => { mView.m--; if (mView.m < 0) { mView.m = 11; mView.y--; } monthGrid(true); };
  $('#mNext').onclick = () => { mView.m++; if (mView.m > 11) { mView.m = 0; mView.y++; } monthGrid(true); };
  $('#mGrid').addEventListener('change', e => {
    const inp = e.target; if (!inp.dataset.m) return;
    if (!mSet(inp.closest('tr').dataset.d, inp.dataset.m, inp.value)) { inp.classList.add('bad'); setText($('#mStatus'), 'Write times like 13:00 or 1:00 PM.'); return; }
    inp.classList.remove('bad'); changed(); monthGrid(false);
  });
  $('#mGrid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    const td = e.target.closest('td'), tr = td.parentElement, i = [...tr.children].indexOf(td), next = tr.nextElementSibling;
    e.target.dispatchEvent(new Event('change', { bubbles: true }));
    if (next && next.children[i]) next.children[i].querySelector('input').focus();
  });
  $('#mLock').onchange = e => { lockMonth(mView.y, mView.m, e.target.checked); changed(); monthGrid(true); };
  $('#timesGoMonth').onclick = () => $('[data-tab="month"]').click();
  $('#mFill').onclick = () => {
    const fills = $$('#mGrid [data-fill]').filter(i => i.value.trim()); let bad = false;
    fills.forEach(i => { if (!parseTime(i.value, i.dataset.fill)) { i.classList.add('bad'); bad = true; } });
    if (bad) { setText($('#mStatus'), 'Write times like 13:00 or 1:00 PM.'); return; }
    if (!fills.length) { setText($('#mStatus'), 'Type a time in the "Every day" row first, under the column you want to fill.'); return; }
    $$('#mGrid tbody tr[data-d]').forEach(tr => fills.forEach(i => mSet(tr.dataset.d, i.dataset.fill, i.value)));
    fills.forEach(i => { i.value = ''; i.classList.remove('bad'); });
    changed(); monthGrid(false);
  };
  let armed = 0;
  $('#mClear').onclick = e => {
    if (Date.now() - armed > 4000) { armed = Date.now(); e.target.textContent = 'Click again to clear this month'; setTimeout(() => { e.target.textContent = 'Clear changes for this month'; }, 4000); return; }
    const mk = mView.y + '-' + pad(mView.m + 1), pre = mk + '-', L = lockOf(mk);
    Object.keys(S.overrides || {}).forEach(k => { if (k.startsWith(pre)) delete S.overrides[k]; });
    if (L) Object.entries(L.filled || {}).forEach(([key, ks]) => { S.overrides[key] = Object.assign({}, ks); }); // a followed month goes back to the times it was ticked with
    e.target.textContent = 'Clear changes for this month'; changed(); monthGrid(false);
  };
}

/* ---------------- date and time ---------------- */
function clockForm() {
  const on = !!(S.ownClock && S.ownClock.on), now = clock();
  $('#ownTime').checked = on; $('#ownBox').hidden = !on;
  $('#ownDate').value = dayKey(now); $('#ownTimeVal').value = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
  setText($('#pcHint'), on ? 'The dashboard is using your own date and time, not this computer\'s clock.' : 'The dashboard follows this computer\'s clock and time zone, so keep Windows set to the correct time, or turn on the switch above to set your own.');
}
function clockLive() {
  if ($('#settings').hidden) return;
  const now = clock();
  setText($('#clockNow'), now.toLocaleDateString(sLoc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()));
  setText($('#clockSource'), S.ownClock && S.ownClock.on ? 'Your own date and time' : 'This computer\'s clock');
}
function wireClock() {
  $('#ownTime').onchange = e => {
    S.ownClock = { on: e.target.checked, offset: e.target.checked ? (+(S.ownClock || {}).offset || 0) : 0 };
    changed(); clockForm(); clockLive();
    setText($('#ownStatus'), e.target.checked ? 'Set the date and time below, then press "Set date and time".' : 'Following this computer\'s clock again.');
  };
  $('#ownSet').onclick = () => {
    const d = $('#ownDate').value, t = $('#ownTimeVal').value;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d), hm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
    if (!m || !hm) { setText($('#ownStatus'), 'Choose both a date and a time first.'); return; }
    const want = new Date(+m[1], +m[2] - 1, +m[3], +hm[1], +hm[2], +(hm[3] || 0));
    S.ownClock = { on: true, offset: want - realNow() };
    changed(); clockLive(); setText($('#ownStatus'), 'Date and time set. The clock keeps running from here.');
  };
  $('#ownNudge').onclick = e => {
    const n = +e.target.dataset.n; if (!n) return;
    S.ownClock = { on: true, offset: (+(S.ownClock || {}).offset || 0) + n * 1000 };
    changed(); clockForm(); clockLive();
  };
  $('#ownReset').onclick = () => { S.ownClock = { on: true, offset: 0 }; changed(); clockForm(); clockLive(); setText($('#ownStatus'), 'Matched to this computer\'s clock. Adjust from here if needed.'); };
}

/* ---------------- Hijri date ---------------- */
function hijriForm() {
  const now = clock(), st = { today: dayInfo(now) }, h = hijriParts(now, st);
  setText($('#hijriNow'), h ? h.d + ' ' + ((strLang !== 'en' && LANGS[strLang].hijri) || HIJRI_MONTHS)[h.m - 1] + ' ' + h.y : '');
  const adj = +S.hijri.adjust || 0;
  const fol = S.hijri.follow || 'local', online = !!FEEDS[fol];
  if ($('#hjFollow')) $('#hjFollow').value = fol;
  $$('.hj-local').forEach(n => { n.hidden = online; });
  setText($('#hjFeed'), !online ? '' : feedBusy ? 'Fetching the dates...' : feedError || (feed && feed.method === fol
    ? `Following ${FEEDS[fol]}. Updated ${feed.on === dayKey(clock()) ? 'today' : feed.on}; checked again each day while the screen is online.`
    : 'Will fetch the dates as soon as the screen is online.'));
  setText($('#hijriAdj'), online ? FEEDS[fol] : adj ? (adj > 0 ? '+' : '') + adj + ' day' + (Math.abs(adj) === 1 ? '' : 's') + ' from the calculated date' : 'The calculated date, no adjustment');
  if (h && document.activeElement !== $('#hjDay') && document.activeElement !== $('#hjYear')) { $('#hjDay').value = h.d; $('#hjMonth').value = h.m; $('#hjYear').value = h.y; }
}
/* Find the adjustment that makes today's Hijri date read as the date chosen. A 30th that the calendar does not have is reached as the day after the 29th. */
function setHijri(d, m, y, flag) {
  const now = clock(), st = { today: dayInfo(now) };
  for (let r = 0; r <= 45; r++) for (const a of r ? [r, -r] : [0]) {
    const h = hijriParts(now, st, a); if (h && h.d === d && h.m === m && h.y === y) return a;
  }
  if (d === 30) for (let r = 0; r <= 45; r++) for (const a of r ? [r, -r] : [0]) {
    const h = hijriParts(now, st, a); if (h && h.d === 29 && h.m === m && h.y === y) return flag ? { a: a + 1, extra: true } : a + 1;
  }
  return null;
}
function wireHijri() {
  $('#hjSet').onclick = () => {
    const d = +$('#hjDay').value, m = +$('#hjMonth').value, y = +$('#hjYear').value;
    if (!(d >= 1 && d <= 30) || !(y > 1300 && y < 1700)) { setText($('#hjStatus'), 'Choose a day from 1 to 30 and a year like 1448.'); return; }
    S.hijri.extra30 = null;
    let a = setHijri(d, m, y, true);
    if (a === null) { setText($('#hjStatus'), 'That date is too far from today. Check the month and year.'); return; }
    if (a.extra) { S.hijri.extra30 = { m, y }; a = a.a; }
    S.hijri.adjust = a; changed(); hijriForm(); setText($('#hjStatus'), 'Hijri date set. It moves on by itself each day' + (S.hijri.atMaghrib ? ' at Maghrib.' : ' at midnight.'));
  };
  $('#hjFollow').onchange = e => { S.hijri.follow = e.target.value; changed(); hijriForm(); feedFetch(true); };
  $('#hjBack').onclick = () => { S.hijri.adjust = (+S.hijri.adjust || 0) - 1; changed(); hijriForm(); setText($('#hjStatus'), ''); };
  $('#hjFwd').onclick = () => { S.hijri.adjust = (+S.hijri.adjust || 0) + 1; changed(); hijriForm(); setText($('#hjStatus'), ''); };
  $('#hjReset').onclick = () => { S.hijri.adjust = 0; S.hijri.extra30 = null; changed(); hijriForm(); setText($('#hjStatus'), 'Back to the calculated date.'); };
}

/* Simple shows the everyday settings; Advanced settings shows everything. */
function applyMode() {
  const simple = (S.ui && S.ui.settings) !== 'all', box = $('#settings');
  box.classList.toggle('simple', simple);
  $$('.smode button').forEach(b => b.classList.toggle('on', b.dataset.mode === (simple ? 'simple' : 'all')));
  const cur = $('#sTabs button.on');
  if (simple && cur && cur.classList.contains('adv')) $('[data-tab="masjid"]').click();
}

function openSettings() { fillForm(); $('#settings').hidden = false; if (deskRefresh) deskRefresh(); shell.getPrefs().then(p => { $('#prefFull').checked = !!(p && p.startFullscreen); $('#prefAuto').checked = !!(p && p.autostart); }); $('#sClose').focus(); }
function closeSettings() { $('#settings').hidden = true; }

/* Settings layout: a title for each page, and each group of settings in its own card. */
const PANE_INFO = {
  masjid: ['General', 'Screen language, masjid name, location, clock and Hijri date.'],
  times: ['Salaah times', "How the times are worked out, the adhaan and jamaat for each salaah, and Jumu'ah."],
  month: ['Month', "The whole month's timetable, to check or change any day."],
  jamaat: ['Notifications', 'What the screen shows when jamaat starts.'],
  display: ['Display', 'Presets, theme, clock style and how the screen looks.'],
  messages: ['Notifications', 'Sliding notices, announcements, and the ayaat and ahadith along the bottom.'],
  janazah: ['Notifications', 'Janazah notices for the screen.'],
  nikah: ['Notifications', 'Nikah announcements for the screen.'],
  newmonth: ['Notifications', 'Pages about the new Islamic month, shown after each salaah.'],
  posters: ['Posters', 'Pictures of posters and flyers to show on the screen.'],
  backup: ['Backup', 'Copy your settings to another computer, or start again.'],
  updates: ['Updates', 'Check for new versions of Miqaat for Windows and install them when it suits you.'],
};
const NOTIFY_SUBS = ['messages', 'jamaat', 'janazah', 'nikah', 'newmonth'];
const SUB_NAMES = { messages: 'Announcements', jamaat: 'Jamaat alerts', janazah: 'Janazah', nikah: 'Nikah', newmonth: 'New month' };
let lastSub = 'messages';
const H_ICONS = {"Location": "<path d=\"M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>","Date and time": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4M12 13v3l2 1\"/>","Hijri date": "<path d=\"M15.5 4.5a8 8 0 1 0 4 11.5 6.5 6.5 0 0 1-4-11.5z\"/><path d=\"M18 5l.6 1.4L20 7l-1.4.6L18 9l-.6-1.4L16 7l1.4-.6z\"/>","Where beginning times come from": "<path d=\"M3 18h18M7 18a5 5 0 0 1 10 0M12 5v3M5.3 9.3l2 2M18.7 9.3l-2 2\"/>","Calculation": "<path d=\"M4 20h16M4 20L15 7M9.5 20a6 6 0 0 0-2-4.4\"/><circle cx=\"15\" cy=\"7\" r=\"1.5\"/>","Masjid timetable": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"1.5\"/><path d=\"M4 10h16M4 15h16M10 5v15\"/>","Adhaan and salaah times": "<path d=\"M12 2.5l2 3v2.5h-4V5.5z\"/><path d=\"M9.5 8h5v13h-5zM7.5 21h9M11 12h2\"/>","Jumu'ah": "<path d=\"M5 20v-6a7 7 0 0 1 14 0v6zM12 3.5V7M3 20h18M10 20v-3a2 2 0 0 1 4 0v3\"/>","When each salaah time begins today": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8\"/>","When jamaat starts": "<circle cx=\"8\" cy=\"8\" r=\"2.5\"/><circle cx=\"16\" cy=\"8\" r=\"2.5\"/><path d=\"M3.5 19c0-3 2-5 4.5-5s4.5 2 4.5 5M11.5 19c0-3 2-5 4.5-5s4.5 2 4.5 5\"/>","Presets": "<rect x=\"3\" y=\"8\" width=\"13\" height=\"11\" rx=\"1.5\"/><path d=\"M7 5h12a2 2 0 0 1 2 2v9\"/>","Theme": "<path d=\"M12 3a9 9 0 0 0 0 18c1.4 0 2-.9 2-1.8s-.9-1.4-.9-2.3.9-1.4 1.8-1.4h2.2a4 4 0 0 0 3.9-4C21 6.6 17 3 12 3z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/><circle cx=\"10\" cy=\"7\" r=\"1\"/><circle cx=\"15\" cy=\"7.5\" r=\"1\"/>","Clock style": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 7v5l3 2M12 4v1M12 19v1M4 12h1M19 12h1\"/>","Clock": "<circle cx=\"12\" cy=\"13.5\" r=\"7\"/><path d=\"M12 13.5V10M10 3h4M12 3v3.5M18.5 6.5l1.5-1.5\"/>","Salaah times panel": "<rect x=\"3.5\" y=\"5\" width=\"4.5\" height=\"14\" rx=\"1\"/><rect x=\"9.75\" y=\"5\" width=\"4.5\" height=\"14\" rx=\"1\"/><rect x=\"16\" y=\"5\" width=\"4.5\" height=\"14\" rx=\"1\"/>","Backing behind text": "<rect x=\"7\" y=\"7\" width=\"13\" height=\"13\" rx=\"2\"/><path d=\"M4 16V6a2 2 0 0 1 2-2h10\"/>","Reminder panel": "<path d=\"M6 6h12a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4zM6 10v6a2 2 0 0 0 2 2h10a2 2 0 0 0 0-4H8\"/>","Motion": "<path d=\"M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6\"/>","Look": "<path d=\"M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>","This computer": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M9 20h6M12 16v4\"/>","Sliding notices": "<rect x=\"3\" y=\"15\" width=\"18\" height=\"5\" rx=\"2\"/><path d=\"M12 12V4M8 8l4-4 4 4\"/>","Your own timed notices": "<circle cx=\"12\" cy=\"13\" r=\"7.5\"/><path d=\"M12 9.5V13l2.5 1.5M4.5 4.5L2.5 6.5M19.5 4.5l2 2\"/>","Announcements": "<path d=\"M3.5 10v4h3.5l8 4.5v-13L7 10z\"/><path d=\"M18 9a3.5 3.5 0 0 1 0 6M7 14l1.2 5h2.3l-1-5\"/>","Reminders": "<path d=\"M3 5.5c3-1 6-.8 9 1.2 3-2 6-2.2 9-1.2V19c-3-1-6-.8-9 1.2-3-2-6-2.2-9-1.2z\"/><path d=\"M12 6.7v13.5\"/>","Janazah notices": "<path d=\"M12 2.5v2.5M8.5 5h7l-1 3h-5z\"/><path d=\"M7 8h10l-.8 8a4.2 4.2 0 0 1-8.4 0z\"/><path d=\"M12 11v4\"/>","Nikah notices": "<circle cx=\"9\" cy=\"14.5\" r=\"5\"/><circle cx=\"15\" cy=\"14.5\" r=\"5\"/><path d=\"M12 3l2 2-2 2-2-2z\"/>","Copy settings to another computer": "<rect x=\"2.5\" y=\"4\" width=\"9\" height=\"7\" rx=\"1.2\"/><rect x=\"12.5\" y=\"13\" width=\"9\" height=\"7\" rx=\"1.2\"/><path d=\"M15 6h3a1.5 1.5 0 0 1 1.5 1.5V10M17.5 8l2 2 2-2\"/>","Start again": "<path d=\"M4.5 12a7.5 7.5 0 1 0 2.2-5.3\"/><path d=\"M4.5 3.5v4h4\"/>"};
function cardify() {
  $$('#settings section[data-pane]').forEach(sec => {
    const info = PANE_INFO[sec.dataset.pane];
    const kids = [...sec.children];
    let card = null, lead = [];
    const open = h => { card = document.createElement('div'); card.className = 's-card' + (h && h.classList.contains('adv') ? ' adv' : ''); h.before(card); };
    kids.forEach(el => {
      if (el.tagName === 'H3') { open(el); card.append(el); return; }
      if (el.firstElementChild && el.firstElementChild.tagName === 'H3' && el.tagName === 'DIV') { el.classList.add('s-card'); card = null; return; }
      if (card) card.append(el); else lead.push(el);
    });
    if (lead.some(el => el.matches('label, .two') || el.querySelector('label'))) {
      const c = document.createElement('div'); c.className = 's-card'; lead[0].before(c); lead.forEach(el => c.append(el));
    }
    $$('.s-card > h3:first-child', sec).forEach(h3 => {
      const ico = H_ICONS[h3.textContent.trim()]; if (!ico) return;
      h3.classList.add('has-ico'); h3.insertAdjacentHTML('afterbegin', `<svg class="h-ico" viewBox="0 0 24 24" aria-hidden="true">${ico}</svg>`);
    });
    if (info) {
      const h = document.createElement('header'); h.className = 'pane-head';
      const sub = NOTIFY_SUBS.includes(sec.dataset.pane) ? `<nav class="subtabs" aria-label="Notification types">${NOTIFY_SUBS.map(k => `<button type="button" data-sub="${k}"${k === sec.dataset.pane ? ' class="on" aria-current="page"' : ''}>${SUB_NAMES[k]}</button>`).join('')}</nav>` : '';
      h.innerHTML = `<h2>${info[0]}</h2>${sub}<p>${info[1]}</p>`; sec.prepend(h);
    }
  });
}

function wire() {
  cardify(); lnWire(); watchSettings();
  $('#sFeedback').addEventListener('click', ev => {
    if (!navigator.onLine) { ev.preventDefault(); const n = $('#sFbOff'); n.hidden = false; setTimeout(() => { n.hidden = true; }, 9000); return; }
    const q = new URLSearchParams({ from: 'app', lang: S.display.lang || 'en', v: typeof BUILD !== 'undefined' ? BUILD : '' });
    if ((S.masjid.name || '').trim() && S.masjid.name.trim() !== 'Masjid') q.set('masjid', S.masjid.name.trim());
    ev.currentTarget.href = '../feedback/?' + q;
  });
  $('#settings').addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) $(`#sTabs [data-tab="${b.dataset.sub}"]`).click(); });
  /* Maghrib: one switch between following sunset and fixed times */
  $('#timeRows').addEventListener('change', e => {
    if (e.target.id === 'mgToday') {
      /* The masjid's own Maghrib time today becomes a gap from sunset that carries on every day. */
      const m = /^(\d{1,2}):(\d{2})/.exec(e.target.value), b = dayInfo(clock()).begins.maghrib;
      if (!m || !b) return;
      const t = new Date(b); t.setHours(+m[1], +m[2], 0, 0);
      const bm = new Date(b); bm.setSeconds(0, 0);
      const gap = Math.round((t - bm) / 60000), a = S.adhaan.maghrib;
      if (gap === 0) a.mode = 'auto'; else { a.mode = 'offset'; a.offset = gap; }
      changed(); fillForm(); return;
    }
    if (e.target.id !== 'mgAuto') return;
    const a = S.adhaan.maghrib, j = S.jamaat.maghrib;
    if (e.target.checked) { a.mode = 'auto'; j.mode = 'offset'; if (!(+j.offset > 0)) j.offset = 5; }
    else {
      const info = dayInfo(clock()), hm = d => d ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : null;
      a.mode = 'fixed'; a.time = hm(info.adhaan.maghrib) || a.time; j.mode = 'fixed'; j.time = hm(info.jamaat.maghrib) || j.time;
    }
    changed(); fillForm();
  });
  let nudged = 0;
  const tryClose = () => {
    if (anyUnsaved() && Date.now() - nudged > 8000) {
      nudged = Date.now(); const n = $('#sNudge'); n.hidden = false; n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash'); return;
    }
    $('#sNudge').hidden = true; closeSettings();
  };
  $('#gear').onclick = openSettings; $('#sClose').onclick = tryClose; $('#sClose2').onclick = tryClose;
  $('#sNudgeGo').onclick = () => { const k = Object.values(lnRows).some(r => r.some(lnDirty)) ? 'messages' : (S.janazah || []).some(e => e.saved === false || isDirty(e)) ? 'janazah' : 'nikah'; $(`#sTabs [data-tab="${k}"]`).click(); const c = $(`[data-pane="${k}"] .jz.unsaved`); if (c) { openJz = c.dataset.ln ? lnRows[c.dataset.ln][+c.dataset.i] : S[c.dataset.kind][+c.dataset.i]; jzOpen(); c.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
  /* the tab you pick stays in view in the swipeable tab row on small screens */
  $('#sTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
  $('#sTabs').onclick = e => {
    let tb = e.target.closest('[data-tab]'); if (!tb) return;
    if (tb.dataset.tab === 'notify') tb = $(`#sTabs [data-tab="${lastSub}"]`);
    const t = tb.dataset.tab, isSub = NOTIFY_SUBS.includes(t); if (isSub) lastSub = t;
    $$('#sTabs button').forEach(b => b.classList.toggle('on', b === tb || (isSub && b.dataset.tab === 'notify')));
    $('.s-body').scrollTop = 0;
    $$('#settings [data-pane]').forEach(p => { p.hidden = p.dataset.pane !== t; });
    $('#settings').classList.toggle('wide', t === 'month');
    if (t === 'month') monthGrid(true);
  };
  $('#settings').addEventListener('input', e => {
    const inp = e.target;
    if (inp.dataset.jz) {
      const card = inp.closest('.jz'), e = S[card.dataset.kind][+card.dataset.i];
      const d = drafts.get(e) || {}; d[inp.dataset.jz] = inp.value; drafts.set(e, d);
      delete card.dataset.err; jzState(card); return;
    }
    if (inp.dataset.a) { setPath(S.adhaan, inp.dataset.a, inp.type === 'number' ? (parseFloat(inp.value) || 0) : inp.value); return changed(); }
    if (inp.dataset.j) { setPath(S.jamaat, inp.dataset.j, inp.type === 'number' ? (parseFloat(inp.value) || 0) : inp.value); return changed(); }
    const path = inp.dataset.bind; if (!path) return;
    let v;
    if (inp.type === 'checkbox') v = inp.checked;
    else if (inp.type === 'range') v = +inp.value;
    else if (inp.type === 'radio') { if (!inp.checked) return; v = inp.value; }
    else if (inp.type === 'number' || inp.hasAttribute('data-num')) { v = parseFloat(inp.value.replace(',', '.')); if (isNaN(v)) return; }
    else if (inp.hasAttribute('data-lines')) v = inp.value.split('\n').map(s => s.trim()).filter(Boolean);
    else v = inp.value;
    setPath(S, path, v); changed();
  });
  presetFlow();
  $('#themePick').onclick = e => { const b = e.target.closest('button'); if (b) { S.display.theme = b.dataset.themeV; changed(); } };
  wireMonth(); wireClock(); wireHijri();
  $('.smode').onclick = e => { const m = e.target.dataset.mode; if (!m) return; S.ui = { settings: m }; save(); applyMode(); };
  $('#pstylePick').onclick = e => { const b = e.target.closest('button'); if (b) { S.display.pstyle = b.dataset.pstyleV; changed(); } };
  $('#tablePick').onclick = e => { const b = e.target.closest('button'); if (b) { S.display.table = b.dataset.tableV; changed(); } };
  $('#animPick').onclick = e => { const b = e.target.closest('button'); if (b) { S.display.noticeAnim = b.dataset.animV; changed(); bannerPreview = Date.now() + 5000; render(); } };
  $('#clockPick').onclick = e => { const b = e.target.closest('button'); if (b) { S.display.clock = b.dataset.clockV; changed(); } };
  $('#jzAdd').onclick = () => { openJz = { saved: false, name: '', note: '', date: dayKey(clock()), time: '', place: S.masjid.name || '', burial: '', showAt: '', pickupPlace: '', pickupTime: '' }; S.janazah = (S.janazah || []).concat([openJz]); changed(); janazahForm(); const f = $('#jzList .jz:last-child input'); if (f) f.focus(); };
  $('#nkAdd').onclick = () => { openJz = { saved: false, groom: '', groomOf: '', bride: '', brideOf: '', date: dayKey(clock()), time: '', place: S.masjid.name || '', walimah: '', note: '', showAt: '' }; S.nikah = (S.nikah || []).concat([openJz]); changed(); nikahForm(); const f = $('#nkList .jz:last-child input'); if (f) f.focus(); };
  const cardClick = ev => {
    const sum = ev.target.closest('.jz-sum');
    if (sum && !ev.target.closest('button')) { const c = sum.closest('.jz'), e1 = S[c.dataset.kind][+c.dataset.i]; openJz = openJz === e1 ? null : e1; jzOpen(); if (openJz) setTimeout(() => c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); return; }
    const act = ev.target.dataset.jzAct; if (!act) return; const card = ev.target.closest('.jz'), key = card.dataset.kind, i = +card.dataset.i;
    const e = S[key][i];
    if (act === 'save') {
      const v = draftView(e), need = SPECIAL[key].need;
      if (!(v[need] || '').trim()) { card.dataset.err = 'Add the name of the ' + (key === 'nikah' ? 'groom' : 'deceased') + ' before saving.'; jzState(card); const f = card.querySelector(`[data-jz="${need}"]`); if (f) f.focus(); return; }
      delete card.dataset.err; Object.assign(e, drafts.get(e) || {}); e.saved = true; drafts.delete(e); changed(); settingsLive();
      card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); $('#sNudge').hidden = !anyUnsaved();
      return;
    }
    if (act === 'remove') { drafts.delete(e); S[key].splice(i, 1); changed(); janazahForm(); nikahForm(); settingsLive(); $('#sNudge').hidden = !anyUnsaved(); }
    else if ((draftView(e)[SPECIAL[key].need] || '').trim()) { const ms = key === 'nikah' ? 14000 : 9000; previewSpecial = { key, entry: Object.assign(draftView(e), { _src: e }) }; bannerPreview = Date.now() + ms; closeSettings(); render(); setTimeout(() => { previewSpecial = null; openSettings(); $('[data-tab="' + key + '"]').click(); }, ms + 1500); }
  };
  $('#jzList').onclick = cardClick; $('#nkList').onclick = cardClick;
  const sumKey = ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('jz-sum')) { ev.preventDefault(); cardClick({ target: ev.target }); } };
  $('#jzList').onkeydown = sumKey; $('#nkList').onkeydown = sumKey;
  $('#ppFile').onchange = e => { const f = e.target.files; ppAddFiles(f).finally(() => { e.target.value = ''; }); };
  $('#ppList').addEventListener('input', e => { const c = e.target.closest('.pp-card'); if (c && e.target.classList.contains('pp-name')) ppEdit(c.dataset.id, () => ({ name: e.target.value })); });
  $('#ppList').addEventListener('change', e => {
    const c = e.target.closest('.pp-card'); if (!c) return; const id = c.dataset.id, t = e.target;
    if (t.classList.contains('pp-on')) ppEdit(id, () => ({ on: t.checked }));
    else if (t.classList.contains('pp-mode')) ppEdit(id, () => ({ mode: t.value }));
    else if (t.classList.contains('pp-from')) ppEdit(id, () => ({ from: t.value }));
    else if (t.classList.contains('pp-until')) ppEdit(id, () => ({ until: t.value }));
    else return;
    ppList();
  });
  $('#ppList').addEventListener('click', e => {
    const c = e.target.closest('.pp-card'); if (!c) return; const id = c.dataset.id;
    const del = e.target.closest('.pp-del'), pv = e.target.closest('.pp-prev');
    if (del) {
      if (!del.classList.contains('sure')) { del.classList.add('sure'); del.textContent = tw('Press again to remove'); setTimeout(() => { if (del.isConnected) { del.classList.remove('sure'); del.textContent = tw('Remove'); } }, 4000); return; }
      PSTORE.remove(id); S.posters.list = (S.posters.list || []).filter(p => p.id !== id); changed(); ppList(); ppMsg('Poster removed.');
    }
    if (pv) {
      const ms = Math.max(5, +S.posters.secs || 20) * 1000;
      ppPreview = { id, until: Date.now() + ms }; ppShown = ''; closeSettings(); render();
      setTimeout(() => { openSettings(); $('[data-tab="posters"]').click(); const k = $('.pp-card[data-id="' + id + '"]'); if (k) k.scrollIntoView({ block: 'center' }); }, ms + 1200);
    }
  });
  nmPicker();
  $('#nmMonths').onchange = ev => { const c = ev.target.closest('input[data-m]'); if (!c) return; const m = c.dataset.m;
    nmSet(m, $$('input[data-m="' + m + '"]', $('#nmMonths')).filter(x => !x.checked).map(x => x.dataset.id)); };
  $('#nmMonths').addEventListener('input', ev => {
    const row = ev.target.closest('.nm-own'); if (!row) return;
    const { m, k } = row.dataset, n = +row.dataset.n, c = nmCustom(m), list = (c[k] || []).slice(), x = Object.assign({}, list[n]);
    if (ev.target.classList.contains('nm-when')) x.when = ev.target.value;
    else {
      const ta = ev.target, words = ta.value.match(/\S+\s*/g) || [];
      if (words.length > NM_WORDS) { const lead = ta.value.match(/^\s*/)[0]; ta.value = lead + words.slice(0, NM_WORDS).join(''); }
      x.t = ta.value; const w = nmWords(x.t);
      row.querySelector('.nm-count .notr').textContent = w + ' / ' + NM_WORDS; row.classList.toggle('full', w >= NM_WORDS);
    }
    list[n] = x; c[k] = list; save();
  });
  $('#nmMonths').addEventListener('click', ev => {
    const add = ev.target.closest('.nm-add'), del = ev.target.closest('.nm-del');
    if (add) { const { m, k } = add.dataset, c = nmCustom(m); c[k] = (c[k] || []).concat([{ when: '', t: '' }]); save(); nmPicker();
      const rows = $$('.nm-own[data-m="' + m + '"][data-k="' + k + '"]', $('#nmMonths')); const last = rows[rows.length - 1]; if (last) (last.querySelector('input,textarea')).focus(); }
    if (del) { const row = del.closest('.nm-own'), { m, k } = row.dataset, c = nmCustom(m); c[k] = (c[k] || []).filter((_, i) => i !== +row.dataset.n); if (!c[k].length) delete c[k]; if (!Object.keys(c).length) delete S.newMonth.custom[m]; save(); nmPicker(); }
  });
  $('#nmMonths').onclick = ev => { const b = ev.target.closest('.nm-all,.nm-none,.nm-prev'); if (!b) return; const m = b.dataset.m; if (b.classList.contains('nm-prev')) return nmRun(+m);
    nmSet(m, b.classList.contains('nm-all') ? [] : $$('input[data-m="' + m + '"]', $('#nmMonths')).map(x => x.dataset.id)); };
  const nmRun = m => {
    const st = { today: dayInfo(clock()) }, h0 = hijriParts(clock(), st), h = h0 && m ? Object.assign({}, h0, { m }) : h0;
    const ms = h ? monthDur(h) : 60000;
    mpPreviewMonth = m || 0; mpPreviewUntil = Date.now() + ms; mpShown = ''; closeSettings(); render();
    setTimeout(() => { mpPreviewMonth = 0; openSettings(); if (m) { $('[data-tab="newmonth"]').click(); const d = $('.nm-month[data-m="' + m + '"]'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } } }, ms + 1500);
  };
  $('#nmPreview').onclick = () => nmRun(0);
  $('#testBanner').onclick = () => { bannerPreview = Date.now() + 9000; closeSettings(); render(); setTimeout(openSettings, 10500); };
  $('#testAlert').onclick = () => { previewUntil = Date.now() + 6000; closeSettings(); render(); setTimeout(openSettings, 6200); };
  $('#prefFull').onchange = e => shell.setPrefs({ startFullscreen: e.target.checked });
  $('#prefAuto').onchange = e => shell.setPrefs({ autostart: e.target.checked });
  $('#btnFull').onclick = () => shell.toggleFullscreen();
  $('#btnQuit').onclick = () => shell.quit();

  const ttMsg = (t, bad) => { const s = $('#ttStatus'); s.dataset.fresh = '1'; s.className = 'status' + (bad ? ' bad' : ''); s.textContent = t; };
  $('#ttTemplate').onclick = () => download('salaah-timetable.csv', templateCsv(), 'text/csv', $('#ttStatus'));
  $('#ttLoad').onclick = () => $('#ttFile').click();
  $('#ttFile').onchange = e => readFile(e.target, text => {
    const r = parseTimetable(text);
    if (r.error) return ttMsg(r.error, true);
    if (!r.days) return ttMsg('No usable rows were found. Dates should look like 01 Jan and times like 05:10.', true);
    S.timetable = r.table; changed();
    ttMsg(r.days + ' days loaded.' + (r.days < 365 ? '\nDays that are missing will show calculated times.' : '') + (r.bad.length ? '\nSkipped rows that could not be read: ' + r.bad.slice(0, 12).join(', ') + (r.bad.length > 12 ? ' and more' : '') + '.' : ''), r.bad.length > 0);
  });
  $('#ttClear').onclick = () => { S.timetable = null; changed(); ttMsg('Timetable removed.'); };

  $('#bkSave').onclick = () => download('miqaat-settings.json', JSON.stringify(S, null, 1), 'application/json', $('#bkStatus'));
  $('#bkLoad').onclick = () => $('#bkFile').click();
  $('#bkFile').onchange = e => readFile(e.target, text => {
    try { const o = JSON.parse(text); if (!o || typeof o !== 'object' || !o.masjid) throw 0; S = merge(DEFAULTS, o); changed(); fillForm(); ppTidy(); setText($('#bkStatus'), 'Settings loaded.'); }
    catch (err) { setText($('#bkStatus'), 'That file is not a Miqaat settings file.'); }
  });
  let resetArmed = 0;
  $('#bkWelcome').onclick = () => { closeSettings(); welcome(true); };
  $('#bkReset').onclick = e => {
    if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); e.target.textContent = 'Click again to reset everything'; setTimeout(() => { e.target.textContent = 'Reset all settings'; }, 4000); return; }
    S = merge(DEFAULTS, {}); changed(); fillForm(); ppTidy(); e.target.textContent = 'Reset all settings'; setText($('#bkStatus'), 'All settings reset.');
  };

  document.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    if (e.key === 'F11') { e.preventDefault(); shell.toggleFullscreen(); }
    else if (e.key === 'Escape') { if (!$('#settings').hidden) closeSettings(); else shell.leaveFullscreen(); }
    else if (!typing && (e.key === 's' || e.key === 'S' || e.key === 'F2')) { if ($('#settings').hidden && $('#welcome').hidden) openSettings(); }
  });
  let idleT;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if ($('#settings').hidden) document.body.classList.add('idle'); }, 5000); };
  document.addEventListener('mousemove', wake); wake();
}

/* ---------------- layout scaling ---------------- */
function fit() {
  const w = innerWidth, h = innerHeight, portrait = h > w * 1.05;
  document.body.classList.toggle('portrait', portrait);
  const u = portrait ? Math.min(w / 96, h / 168) : Math.min(w / 160, h / 90);
  document.documentElement.style.fontSize = u + 'px';
  if (document.body.classList.contains('side')) drawNikahFrame();
}
/* Each theme has its own wall pattern: eight-point stars, twelve-point stars on a lattice of circles, or interlaced petals. */
const THEME_PATTERN = { emerald: 'khatam', midnight: 'khatam', parchment: 'khatam', alhambra: 'khatam', kiswah: 'hex', madinah: 'hex', iznik: 'petal', samarkand: 'trellis', andalus: 'zellige', plum: 'petal', sahara: 'trellis' };
let tileKind = '';
function patternTile() {
  const kind = THEME_PATTERN[S.display.theme] || 'khatam';
  if (kind === tileKind) return; tileKind = kind;
  const poly = (cx, cy, R, r, n) => { const q = []; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n; const d = i % 2 ? r : R; q.push((cx + d * Math.sin(a)).toFixed(2) + ',' + (cy - d * Math.cos(a)).toFixed(2)); } return `<polygon points="${q.join(' ')}"/>`; };
  let w = 120, h = 120, body = '';
  if (kind === 'khatam') { const R = 60, r = R * Math.SQRT1_2 / Math.cos(Math.PI / 8); body = poly(60, 60, R, r, 8) + poly(60, 60, R * 0.42, r * 0.42, 8); }
  else if (kind === 'hex') {
    h = 120 * Math.sqrt(3);
    for (const [x, y] of [[60, h / 2], [0, 0], [120, 0], [0, h], [120, h]]) body += `<circle cx="${x}" cy="${y.toFixed(2)}" r="60"/>` + poly(x, y, 42, 30, 12);
  } else if (kind === 'trellis') { // a diamond lattice with a quatrefoil in each opening
    body = '<path d="M0 60L60 0L120 60L60 120Z"/>';
    for (const [x, y] of [[60, 60], [0, 0], [120, 0], [0, 120], [120, 120]]) for (const [dx, dy] of [[0, -13], [13, 0], [0, 13], [-13, 0]]) body += `<circle cx="${x + dx}" cy="${y + dy}" r="11"/>`;
  } else if (kind === 'zellige') { // interlocking eight-point stars joined by crosses
    for (const [x, y] of [[0, 0], [120, 0], [0, 120], [120, 120], [60, 60]]) { const R = 42, r = R * Math.SQRT1_2 / Math.cos(Math.PI / 8); body += poly(x, y, R, r, 8); }
    body += '<path d="M60 0V18M60 102V120M0 60H18M102 60H120"/>';
  } else {
    for (const [x, y] of [[60, 60], [0, 0], [120, 0], [0, 120], [120, 120]]) body += `<circle cx="${x}" cy="${y}" r="60"/>`;
    body += poly(60, 60, 14, 14 * 0.6, 4);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h.toFixed(2)}"><g fill="none" stroke="#000" stroke-width="1.6">${body}</g></svg>`;
  const st = document.documentElement.style;
  st.setProperty('--tile', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  st.setProperty('--tile-size', `12rem ${(12 * h / w).toFixed(3)}rem`);
}

/* A test hook: ?now=2026-11-16T17:10:00 freezes the clock for checking layouts. */
const fake = new URLSearchParams(location.search).get('now');
const fakeRun = new URLSearchParams(location.search).has('run'), fakeT0 = Date.now(); // test hook: ?now=…&run lets the clock tick from that time
/* The dashboard's clock: the computer's, or the masjid's own when "Use my own date and time" is ticked (kept as a difference from the computer's clock, so it keeps running). */
function clock() {
  if (fake) return new Date(new Date(fake).getTime() + (fakeRun ? Date.now() - fakeT0 : 0) + (S.ownClock && S.ownClock.on ? +S.ownClock.offset || 0 : 0));
  return new Date(Date.now() + (S.ownClock && S.ownClock.on ? +S.ownClock.offset || 0 : 0));
}
const realNow = () => (fake ? new Date(new Date(fake).getTime() + (fakeRun ? Date.now() - fakeT0 : 0)) : new Date());
window.__miqaat = { parseTimetable, templateCsv, dayInfo, status, get S() { return S; }, set(p, v) { setPath(S, p, v); changed(); }, openSettings, preview() { previewUntil = Date.now() + 60000; render(); },
  banner(ms) { bannerPreview = Date.now() + (ms || 9000); render(); },
  special(key, entry, ms) { previewSpecial = { key, entry }; bannerPreview = Date.now() + (ms || 14000); render(); },
  openTab(t) { openSettings(); const b = document.querySelector('[data-tab="' + t + '"]'); if (b) b.click(); },
  close() { closeSettings(); } };

patternTile(); fit(); wire();
if (isDesktop || /[?&]remote=/.test(location.search)) $$('.web').forEach(e => { e.hidden = true; });
if (!isDesktop) { $$('.desk').forEach(e => { e.hidden = true; }); if (!canDownload()) { $('#ttTemplate').textContent = 'Copy template'; $('#bkSave').textContent = 'Copy settings'; } }
/* On a website, keep a copy of every file so the dashboard still opens and runs with no internet. */
welcome();
feedFetch(false);
if (!isDesktop && !/[?&]remote=/.test(location.search) && canDownload() && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not available here */ }
}

/* ---------------- first-time setup ---------------- */
/* A rough guess at the usual calculation method for an area, offered after "Use my location". The masjid can always choose another. */
function methodFor(lat, lng) {
  const inBox = (a, b, c, d) => lat >= a && lat <= b && lng >= c && lng <= d;
  if (inBox(15, 72, -170, -50)) return 'NorthAmerica';
  if (inBox(16, 33, 34, 56)) return 'UmmAlQura';
  if (inBox(22, 27, 51, 57)) return 'Dubai';
  if (inBox(28, 31, 46, 49)) return 'Kuwait';
  if (inBox(24, 27, 50, 52)) return 'Qatar';
  if (inBox(36, 42, 26, 45)) return 'Turkey';
  if (inBox(22, 32, 24, 37)) return 'Egyptian';
  if (inBox(-11, 7, 95, 142)) return 'Singapore';
  if (inBox(35, 72, -25, 45)) return 'MoonsightingCommittee';
  return 'Karachi';
}
function welcome(again) {
  const box = $('#welcome'), q = new URLSearchParams(location.search);
  let saved = true; try { saved = localStorage.getItem(KEY) !== null; } catch (e) { /* no storage: don't ask */ } if (remotePush || /[?&]remote=/.test(location.search)) saved = true;
  if (!again && (saved || q.has('now') || q.has('panel') || q.has('nowelcome') || !box)) return;
  $('#wName').value = again ? (S.masjid.name || '') : ''; $('#wLat').value = S.loc.lat; $('#wLng').value = S.loc.lng;
  $('#wLang').value = S.display.lang || 'en'; $('#wLang').onchange = e => { S.display.lang = e.target.value; rowsSig = ''; dialSig = ''; render(); showTicker(false); if (pfW) pfW.draw(); };
  $('#wMethod').innerHTML = $('[data-bind="calc.method"]').innerHTML; $('#wMethod').value = S.calc.method;
  $('#wMadhab').innerHTML = $('[data-bind="calc.madhab"]').innerHTML; $('#wMadhab').value = S.calc.madhab;
  const hint = (el, t, cls) => { el.textContent = t; el.className = 'w-hint' + (cls ? ' ' + cls : ''); };
  $('#wLocate').onclick = () => {
    if (!navigator.geolocation) { hint($('#wLocHint'), 'This device can\'t share its location. Type the numbers in instead.', 'bad'); return; }
    hint($('#wLocHint'), 'Finding your location...');
    navigator.geolocation.getCurrentPosition(p => {
      const lat = +p.coords.latitude.toFixed(4), lng = +p.coords.longitude.toFixed(4), m = methodFor(lat, lng);
      $('#wLat').value = lat; $('#wLng').value = lng; $('#wMethod').value = m;
      hint($('#wLocHint'), 'Location found. If this screen isn\'t at the masjid, type the masjid\'s own numbers instead.', 'ok');
      hint($('#wMethodHint'), 'We picked ' + $('#wMethod').selectedOptions[0].textContent + ', the method usually used in your area. Change it if your masjid follows another.', 'ok');
    }, () => hint($('#wLocHint'), 'Couldn\'t get your location. Type the numbers in instead: right click the masjid in Google Maps to copy them.', 'bad'), { timeout: 15000, maximumAge: 600000 });
  };
  const close = () => { box.hidden = true; };
  /* New masjids start on fixed adhaan and salaah times, filled in from today's times at their location so they start out right. */
  const seedFixed = () => {
    let b = null; try { b = calculate(clock()); } catch (e) { return; }
    const GAP = { fajr: 30, zuhr: 15, asr: 15, maghrib: 5, isha: 15 };
    const hm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const up = (d, step) => { const t = new Date(d); t.setSeconds(0, 0); if (d.getSeconds() || d.getMilliseconds()) t.setMinutes(t.getMinutes() + 1); const m = t.getMinutes() % step; if (m) t.setMinutes(t.getMinutes() + step - m); return t; };
    PRAYERS.forEach(({ k }) => {
      if (!b[k] || S.adhaan[k].mode !== 'fixed' || S.jamaat[k].mode !== 'fixed') return;
      const ad = up(b[k], k === 'maghrib' ? 1 : 5), sal = up(new Date(ad.getTime() + GAP[k] * 60000), 5);
      S.adhaan[k].time = hm(ad); S.jamaat[k].time = hm(sal);
    });
  };
  $('#wSkip').onclick = () => { if (!again) { seedFixed(); save(); } close(); };
  /* Step 4: fill in the masjid's own times now, starting from the worked-out times. */
  const hmOf = d => d ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '';
  const mins = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const formLoc = () => {
    const lat = parseFloat($('#wLat').value.replace(',', '.')), lng = parseFloat($('#wLng').value.replace(',', '.'));
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) S.loc = { lat, lng };
    S.calc.method = $('#wMethod').value; S.calc.madhab = $('#wMadhab').value;
  };
  let wTouched = false;
  const fillTimes = () => {
    if (wTouched) return;
    const keep = again ? JSON.stringify({ a: S.adhaan, j: S.jamaat, loc: S.loc, calc: S.calc }) : null;
    formLoc(); if (!again) seedFixed();
    let info = null; try { info = dayInfo(clock()); } catch (e) { /* use the stored times */ }
    $$('#wTimes .w-trow[data-k]').forEach(r => {
      const k = r.dataset.k, a = $('[data-w="a"]', r), j = $('[data-w="j"]', r);
      if (k === 'jumuah') { a.value = S.jumuah.adhaan; j.value = S.jumuah.salaah; }
      else if (k === 'maghrib') { a.value = hmOf(info && info.adhaan.maghrib); j.value = hmOf(info && info.jamaat.maghrib); }
      else { a.value = hmOf(info && info.adhaan[k]) || S.adhaan[k].time; j.value = hmOf(info && info.jamaat[k]) || S.jamaat[k].time; }
    });
    if (keep) { const o = JSON.parse(keep); S.adhaan = o.a; S.jamaat = o.j; S.loc = o.loc; S.calc = o.calc; }
  };
  const timesMode = () => {
    const now = $('#wTimesMode').value === 'now';
    $('#wTimes').hidden = !now;
    hint($('#wTimesHint'), now ? "Change any time to match the masjid's timetable. Maghrib keeps the same gap from sunset every day, so it moves with the seasons by itself." : "You start with times worked out for today at the masjid's location. Set the masjid's own times any time in Settings, Salaah times.");
    if (now) fillTimes();
  };
  $('#wTimesMode').value = 'later'; timesMode();
  if (isDesktop && shell.getPrefs) shell.getPrefs().then(p => { $('#wAuto').checked = again ? !!p.autostart : false; }); else $('#wAuto').checked = false;
  $('#wTimesMode').onchange = timesMode;
  $('#wTimes').oninput = () => { wTouched = true; };
  /* Moving the Maghrib adhaan moves its salaah by the same amount, keeping the gap. */
  { const ma = $('.w-trow[data-k="maghrib"] [data-w="a"]'), mj = $('.w-trow[data-k="maghrib"] [data-w="j"]');
    let prev = null;
    ma.onfocus = () => { prev = mins(ma.value); };
    ma.onchange = () => {
      const now = mins(ma.value), j = mins(mj.value);
      if (prev != null && now != null && j != null) { const t = (j + now - prev + 1440) % 1440; mj.value = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
      prev = now;
    };
  }
  ['#wLat', '#wLng', '#wMethod', '#wMadhab'].forEach(q => { $(q).onchange = () => { if (!$('#wTimes').hidden) fillTimes(); }; });
  const applyTimes = () => {
    if ($('#wTimesMode').value !== 'now') return;
    let sunset = null; try { sunset = calculate(clock()).maghrib; } catch (e) { /* keep sunset mode as it is */ }
    $$('#wTimes .w-trow[data-k]').forEach(r => {
      const k = r.dataset.k, a = $('[data-w="a"]', r).value, j = $('[data-w="j"]', r).value;
      if (k === 'jumuah') { if (a) S.jumuah.adhaan = a; if (j) S.jumuah.salaah = j; return; }
      if (k === 'maghrib') {
        const am = mins(a), jm = mins(j);
        if (am != null && sunset) { const sm = sunset.getHours() * 60 + sunset.getMinutes(), gap = am - sm; S.adhaan.maghrib = gap ? { mode: 'offset', time: a, offset: gap } : { mode: 'auto', time: a, offset: 0 }; }
        if (am != null && jm != null) S.jamaat.maghrib = { mode: 'offset', time: j, offset: Math.max(0, jm - am) };
        return;
      }
      if (a) S.adhaan[k] = { mode: 'fixed', time: a, offset: 0 };
      if (j) S.jamaat[k] = { mode: 'fixed', time: j, offset: S.jamaat[k].offset || 0 };
    });
  };
  $('#wForm').onsubmit = e => {
    e.preventDefault();
    const lat = parseFloat($('#wLat').value.replace(',', '.')), lng = parseFloat($('#wLng').value.replace(',', '.'));
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) { hint($('#wLocHint'), 'Those numbers don\'t look right. Latitude is between -90 and 90, longitude between -180 and 180.', 'bad'); return; }
    const name = $('#wName').value.trim();
    if (name) S.masjid.name = name;
    S.loc = { lat, lng }; S.calc.method = $('#wMethod').value; S.calc.madhab = $('#wMadhab').value; if (!again) seedFixed(); applyTimes();
    if (isDesktop && shell.setPrefs) shell.setPrefs({ autostart: $('#wAuto').checked });
    if (pfW) { const p = PRESETS[pfW.index()]; Object.assign(S.display, { theme: p.theme, clock: p.clock, table: p.table }); }
    close(); changed();
  };
  box.hidden = false; if (!pfW) pfW = makeFlow($('#pfWelcome'), true);
  setTimeout(() => $('#wName').focus(), 400);
}

/* ---------------- pasting a location ---------------- */
/* Google Maps copies "-26.5657, 27.9412" (or 26°33'56.6"S 27°56'28.4"E). Pasted into either box, it fills both. */
function readCoords(text) {
  const t = String(text).trim();
  const dms = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*°\s*(?:(\d+(?:[.,]\d+)?)\s*['′]\s*)?(?:(\d+(?:[.,]\d+)?)\s*(?:"|″|''))?\s*([NSEW])/gi)];
  if (dms.length === 2) {
    const v = m => { const n = x => parseFloat((x || '0').replace(',', '.')); const d = n(m[1]) + n(m[2]) / 60 + n(m[3]) / 3600; return /[SW]/i.test(m[4]) ? -d : d; };
    const [a, b] = dms; const latFirst = /[NS]/i.test(a[4]);
    return { lat: v(latFirst ? a : b), lng: v(latFirst ? b : a), both: true };
  }
  const nums = t.match(/-?\d+(?:[.,]\d+)?/g) || [];
  const f = x => parseFloat(x.replace(',', '.'));
  if (nums.length === 2) return { lat: f(nums[0]), lng: f(nums[1]), both: true };
  if (nums.length === 1) return { one: f(nums[0]) };
  return null;
}
document.addEventListener('paste', e => {
  const inp = e.target; if (!inp.classList || !inp.classList.contains('coord')) return;
  const c = readCoords((e.clipboardData || window.clipboardData).getData('text')); if (!c) return;
  e.preventDefault();
  const box = inp.closest('.w-two') || inp.closest('section') || document;
  const put = (el, v) => { if (!el || isNaN(v)) return; el.value = String(+v.toFixed(6)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  if (c.both) {
    if (Math.abs(c.lat) > 90 || Math.abs(c.lng) > 180) return;
    put($('[data-coord="lat"]', box), c.lat); put($('[data-coord="lng"]', box), c.lng);
    const h = $('#wLocHint'); if (h && box.closest('#welcome')) { h.textContent = 'Both numbers filled in from what you pasted.'; h.className = 'w-hint ok'; }
  } else put(inp, c.one);
});


/* ---------------- settings in the screen's language ----------------
   Each language's wording lives in i18n/<code>.js (English phrase -> translation). The panel's text is swapped in place,
   including text the app writes later, so the settings code itself stays in English. */
let STR = null, strLang = 'en', strBusy = 0;
const ORIG_T = new WeakMap(), ORIG_A = new WeakMap();
const sLoc = () => strLang === 'en' ? 'en-GB' : (LANGS[strLang] && LANGS[strLang].locale) || 'en-GB';
function settingsLang() {
  const l = LANGS[S.display.lang] && S.display.lang !== 'en' ? S.display.lang : 'en';
  const done = () => { strLang = STR ? l : 'en'; const st = $('#settings'); if (st) { st.dir = strLang !== 'en' && LANGS[strLang].dir === 'rtl' ? 'rtl' : 'ltr'; st.setAttribute('lang', strLang); } refreshSettingsDates(); try { janazahForm(); nikahForm(); hijriForm(); settingsLive(); } catch (e) { /* settings not built yet */ } trSettings(); };
  if (l === 'en') { STR = null; return done(); }
  if (window['S_TR_' + l]) { STR = window['S_TR_' + l]; return done(); }
  const sc = document.createElement('script'); sc.src = 'i18n/' + l + '.js';
  sc.onload = () => { if ((LANGS[S.display.lang] ? S.display.lang : 'en') !== l) return; STR = window['S_TR_' + l] || null; done(); };
  sc.onerror = () => { STR = null; done(); };
  document.head.append(sc);
}
const tw = s => (STR && STR[s]) || s;
function trPattern(k) {
  const comma = LANGS[strLang].dir === 'rtl' ? '، ' : (strLang === 'ja' ? '、' : ', ');
  let m;
  if ((m = /^Today: adhaan (\S+), salaah (\S+)( \(from timetable\))?$/.exec(k)) && STR['Today: adhaan'])
    return STR['Today: adhaan'] + ' ' + m[1] + comma + STR['salaah'] + ' ' + m[2] + (m[3] ? ' ' + STR['(from timetable)'] : '');
  if ((m = /^(Mondays|Tuesdays|Wednesdays|Thursdays|Fridays|Saturdays|Sundays|Every day) at (\d{1,2}:\d{2})$/.exec(k)) && STR[m[1]])
    return STR[m[1]] + ' ' + (LANGS[strLang].at || '') + ' ' + m[2];
  if ((m = /^The dashboard follows this table for all of (.+)$/.exec(k)) && STR['The dashboard follows this table for all of'])
    return STR['The dashboard follows this table for all of'] + ' ' + m[1];
  return null;
}
function trText(en) {
  const key = en.replace(/\s+/g, ' ').trim(); if (!key || !STR) return en;
  let t = STR[key] || trPattern(key);
  if (!t && key.endsWith('.') && STR[key.slice(0, -1)]) t = STR[key.slice(0, -1)] + (LANGS[strLang].dir === 'rtl' || strLang !== 'ja' ? '.' : '。');
  return t ? en.replace(en.trim(), t) : en;
}
function trSettings() {
  const root = $('#settings'); if (!root) return;
  strBusy++;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    if (n.parentElement && n.parentElement.closest('textarea,script,style,.jz-title,.notr')) continue;
    const cur = n.nodeValue, st = ORIG_T.get(n), en = st && cur === st[1] ? st[0] : cur, out = trText(en);
    if (out !== cur) n.nodeValue = out;
    ORIG_T.set(n, [en, out]);
  }
  root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
    let rec = ORIG_A.get(el); if (!rec) ORIG_A.set(el, rec = {});
    ['placeholder', 'title', 'aria-label'].forEach(a => {
      const cur = el.getAttribute(a); if (cur == null) return;
      const st = rec[a], en = st && cur === st[1] ? st[0] : cur, out = trText(en);
      if (out !== cur) el.setAttribute(a, out);
      rec[a] = [en, out];
    });
  });
  strBusy--;
}
let trQueued = false;
function watchSettings() {
  const root = $('#settings'); if (!root) return;
  new MutationObserver(() => { if (strBusy || trQueued || strLang === 'en' && !STR) return; trQueued = true; queueMicrotask(() => { trQueued = false; trSettings(); }); })
    .observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
}
// dates written in settings follow its language
function refreshSettingsDates() { try { if ($('#mGrid') && mView) monthGrid(true); } catch (e) { /* not drawn yet */ } }


/* ---------------- Windows app: screen, updates, phone remote ---------------- */
if (isDesktop && shell.updates) {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const msg = (parts, kind) => {
    const m = $('#updMsg'); m.hidden = !parts; m.className = 'upd-msg' + (kind ? ' ' + kind : ''); m.textContent = '';
    (parts || []).forEach(p => m.append(typeof p === 'string' ? document.createTextNode(p) : p));
  };
  const vb = v => el('b', 'notr', v);
  let upd = { state: 'idle' };
  const showUpd = () => {
    const st = upd.state, go = $('#updGo'), ban = $('#updBanner');
    ban.hidden = !(st === 'available' || st === 'ready' || st === 'downloading' || st === 'installing');
    $('#updDot').hidden = ban.hidden;
    $('#updBannerV').textContent = ''; if (upd.version) $('#updBannerV').append(document.createTextNode(tw('Version') + ' '), vb(upd.version));
    $('#updBannerGo').textContent = st === 'ready' ? 'Restart and update' : 'See update';
    go.hidden = !(st === 'available' || st === 'ready');
    go.textContent = st === 'ready' ? 'Restart and update' : 'Download update';
    $('#updCheck').disabled = st === 'checking' || st === 'downloading' || st === 'installing';
    if (st === 'checking') msg(['Checking for updates...']);
    else if (st === 'none') msg(['You have the latest version.'], 'good');
    else if (st === 'available') msg([el('span', '', 'A new version is ready to download:'), document.createTextNode(' '), vb(upd.version)].concat(upd.notes ? [el('br'), el('span', 'notr', upd.notes.slice(0, 400))] : []));
    else if (st === 'downloading') { const bar = el('span', 'upd-bar'); const i = el('i'); i.style.width = (upd.percent || 0) + '%'; bar.append(i); msg([el('span', '', 'Downloading the update...'), document.createTextNode(' ' + (upd.percent || 0) + '%'), bar]); }
    else if (st === 'installing') msg(['Installing the update. Miqaat will open again in a moment.'], 'good');
    else if (st === 'ready') msg(['The update is ready. Miqaat will close for a moment and open again with the new version.'], 'good');
    else if (st === 'error') msg([upd.during === 'download' ? "The update couldn't be downloaded or installed. Check that this computer is connected to the internet, then try again." : "Couldn't check for updates. Check that this computer is connected to the internet, then try again."].concat(upd.message ? [el('br'), el('small', 'notr upd-detail', upd.message)] : []), 'err');
    else if (st === 'dev') msg(['Updates work in the installed app.']);
    else msg(null);
  };
  shell.updates.on(d => {
    const during = upd.state === 'downloading' ? 'download' : '';
    upd = Object.assign({}, d.state === 'downloading' || d.state === 'ready' ? upd : {}, d);
    if (d.state === 'error' && during) upd.during = during;
    showUpd();
  });
  $('#updCheck').onclick = () => { upd = { state: 'checking' }; showUpd(); shell.updates.check(); };
  const install = () => { upd.state = 'installing'; showUpd(); shell.updates.install(); };
  const goUpd = () => { if (upd.state === 'ready') install(); else if (upd.state === 'available') { upd.state = 'downloading'; upd.percent = 0; showUpd(); shell.updates.download(); } };
  $('#updGo').onclick = goUpd;
  $('#updBannerGo').onclick = () => {
    if (upd.state === 'ready') return install();
    const t = $('#sTabs [data-tab="updates"]'); if (t) t.click();
  };
  $('#prefUpd').onchange = e => shell.setPrefs({ autoCheck: e.target.checked });
  shell.version().then(v => { $('#updVer').textContent = v; });

  const drawScreens = list => {
    const box = $('#prefScreens'); box.textContent = '';
    list.forEach(d => {
      const l = el('label', 'check scr'), i = el('input'); i.type = 'checkbox'; i.value = d.id; i.checked = d.chosen;
      l.append(i, document.createTextNode(tw('Screen') + ' ' + d.n + ', ' + d.width + ' × ' + d.height + (d.primary ? ' (' + tw('main screen') + ')' : '')));
      box.append(l);
    });
    $('#screenRow').hidden = list.length < 2;
  };
  $('#prefScreens').onchange = e => {
    const ids = $$('#prefScreens input:checked').map(i => +i.value);
    if (!ids.length) { e.target.checked = true; return; }
    shell.setScreen(ids).then(drawScreens);
  };
  const drawRemote = r => {
    $('#prefRemote').checked = !!r.on;
    const has = r.running && r.urls.length;
    $('#remoteOn').hidden = !(r.on && has); $('#rmNoNet').hidden = !(r.on && !has);
    $('#rmUrl').textContent = r.urls[0] || ''; $('#rmMore').hidden = r.urls.length < 2; $('#rmMoreUrls').textContent = r.urls.slice(1, 4).join('   '); $('#rmPin').textContent = (r.pin || '').replace(/^(\d{3})(\d{3})$/, '$1 $2');
    if (r.qr) $('#rmQr').src = r.qr;
  };
  $('#prefRemote').onchange = e => shell.remote.set(e.target.checked).then(drawRemote);
  $('#rmNewPin').onclick = () => shell.remote.newPin().then(drawRemote);
  shell.remote.onSettings(o => { S = merge(DEFAULTS, o); changed(); if (!$('#settings').hidden) fillForm(); });

  deskRefresh = () => {
    shell.getPrefs().then(p => { $('#prefUpd').checked = p.autoCheck !== false; });
    if (shell.updates.auto && upd.state !== 'downloading' && upd.state !== 'ready' && upd.state !== 'installing') shell.updates.auto();
    shell.screens().then(drawScreens);
    shell.remote.info().then(drawRemote);
    showUpd();
  };
}

/* Several screens at once: when another Miqaat window changes the settings, show them here too. */
addEventListener('storage', e => {
  if (e.key !== KEY || remotePush) return;
  S = load(); rowsSig = ''; dialSig = ''; render(); showTicker(false);
  if (!$('#settings').hidden) fillForm();
});

/* ---------------- phone remote: this page opened from a phone on the masjid Wi-Fi ---------------- */
if (!isDesktop && new URLSearchParams(location.search).get('remote') && location.port === '8787') {
  document.documentElement.classList.add('remote');
  let token = sessionStorage.getItem('miqaat.remote') || '', timer = 0, busy = false, again = false;
  const bar = (t, bad) => { const b = $('#remoteBar'); b.hidden = false; b.classList.toggle('bad', !!bad); $('#remoteState').textContent = t; };
  const api = (p, o = {}) => fetch('/api/' + p, Object.assign({ cache: 'no-store' }, o, { headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, o.headers || {}) }));
  const push = async () => {
    if (busy) { again = true; return; }
    busy = true; bar('Sending to the masjid screen...');
    try { const r = await api('settings', { method: 'PUT', body: JSON.stringify(S) }); if (r.status === 401) { login(); throw 0; } if (!r.ok) throw 0; bar('Saved on the masjid screen'); }
    catch (e) { bar("Couldn't reach the masjid screen. Check that this phone is on the masjid Wi-Fi.", true); }
    busy = false; if (again) { again = false; push(); }
  };
  const start = async () => {
    const r = await api('settings');
    if (r.status === 401) return login();
    const j = await r.json();
    remotePush = () => { clearTimeout(timer); timer = setTimeout(push, 500); };
    REMOTE = { token: () => token, relogin: () => login() };
    S = merge(DEFAULTS, j.settings || {}); rowsSig = ''; dialSig = ''; render(); openSettings();
    bar('Connected to the masjid screen');
  };
  const login = () => {
    if ($('#rmLogin')) return;
    const w = document.createElement('div'); w.id = 'rmLogin';
    w.innerHTML = '<form><h2>Miqaat phone remote</h2><p>Type the PIN shown on the masjid computer, under Settings, Display, Phone remote.</p><input inputmode="numeric" autocomplete="one-time-code" maxlength="7" aria-label="PIN" required><button class="btn primary">Connect</button><p class="err" aria-live="polite"></p></form>';
    document.body.append(w);
    const f = $('form', w), inp = $('input', w), err = $('.err', w);
    inp.focus();
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = '';
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: inp.value.replace(/\D/g, '') }) });
        if (r.status === 429) { err.textContent = 'Too many tries. Wait a minute, then try again.'; return; }
        if (!r.ok) { err.textContent = "That PIN isn't right. Check the masjid computer and try again."; inp.select(); return; }
        token = (await r.json()).token; sessionStorage.setItem('miqaat.remote', token); w.remove(); start();
      } catch (x) { err.textContent = "Couldn't reach the masjid screen. Check that this phone is on the masjid Wi-Fi."; }
    };
  };
  if (token) start().catch(login); else login();
}
/* ---------------- screens left on for days ---------------- */
/* Keep the display awake while Miqaat is showing (the desktop app does this itself). */
if (!isDesktop) {
  let lock = null;
  const wake = async () => {
    if (lock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { /* not allowed here; try again on the next tap or key */ }
  };
  wake(); document.addEventListener('visibilitychange', wake);
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, wake, { passive: true }));
}
/* Pick up a new version overnight. The site build stamps BUILD; between 1 and 2 am the screen checks once and reloads if there is a newer one. */
const BUILD = '20261223060227';
if (!isDesktop && !/^__/.test(BUILD) && /^https?:$/.test(location.protocol)) {
  let checked = '';
  setInterval(() => {
    const now = clock(), day = dayKey(now);
    if (now.getHours() !== 1 || checked === day || !$('#settings').hidden) return;
    checked = day;
    fetch('version.json?' + Date.now(), { cache: 'no-store' }).then(r => (r.ok ? r.json() : null))
      .then(j => { if (j && j.v && j.v !== BUILD) location.reload(); }).catch(() => { /* offline: try again tomorrow */ });
  }, 60000);
}
/* Burn-in protection: every few minutes the whole picture drifts a few pixels, too slowly to notice. */
function burnShift() {
  const b = document.body;
  if (!S.display.shift) { b.style.removeProperty('--bx'); b.style.removeProperty('--by'); return; }
  const px = Math.max(2, Math.round(5 * innerHeight / 1080)), r = () => Math.round((Math.random() * 2 - 1) * px);
  b.style.setProperty('--bx', r() + 'px'); b.style.setProperty('--by', r() + 'px');
}
setInterval(burnShift, 4 * 60000);
{ const q = new URLSearchParams(location.search);
  if (q.get('theme')) S.display.theme = q.get('theme');
  if (q.get('clock')) S.display.clock = q.get('clock');
  if (q.get('anim')) S.display.noticeAnim = q.get('anim');
  if (q.get('table')) S.display.table = q.get('table');
  if (q.get('pstyle')) S.display.pstyle = q.get('pstyle');
  if (q.get('panim')) S.display.panim = q.get('panim');
  if (q.get('flat')) S.display.tdepth = false;
  if (q.get('colop')) S.display.colOp = +q.get('colop');
  if (q.get('backop')) S.display.backOp = +q.get('backop');
  if (q.get('backoff')) S.display.backOn = false;
  if (q.get('backcol')) S.display.backCol = +q.get('backcol');
  if (q.get('shimmer')) S.display.shimmer = true;
  if (q.get('demo')) { S.masjid.name = 'Masjid an-Noor'; S.masjid.nameAr = 'مسجد النور'; }
  if (q.get('lock')) setTimeout(() => { lockMonth(2026, 10, true); S.overrides['2026-11-18'] = Object.assign(S.overrides['2026-11-18'] || {}, { j_asr: '17:15' }); changed(); if ($('[data-tab="' + (q.get('panel') || 'month') + '"]')) $('[data-tab="' + (q.get('panel') || 'month') + '"]').click(); }, 120);
  if (q.get('hadj')) S.hijri.adjust = +q.get('hadj');
  if (q.get('nonotice')) S.notices = [];
  if (q.get('mode')) S.ui = { settings: q.get('mode') };
  if (q.get('own')) S.ownClock = { on: true, offset: 35 * 60000 };
  if (q.get('ov')) S.overrides = { '2026-11-20': { j_zuhr: '13:20' }, '2026-11-16': { a_asr: '16:50', j_asr: '17:10' }, '2026-11-17': { j_maghrib: '18:45' } };
  if (q.get('panel')) setTimeout(() => { openSettings(); const b = document.querySelector('[data-tab="' + q.get('panel') + '"]'); if (b) b.click(); }, 50);
  if (q.get('alert')) previewUntil = Date.now() + 60000;
  if (q.get('banner')) bannerPreview = Date.now() + 60000;
  if (q.get('jz')) S.janazah = [{ name: 'Hajee Ebrahim Moosa', note: 'father of Yusuf and Ahmed', date: '2026-11-16', time: 'After Zuhr', place: 'Masjid an-Noor', burial: 'Roshnee Cemetery', pickupPlace: q.get('pick') ? '12 Crescent Street, Roshnee' : '', pickupTime: q.get('pick') || '', showAt: q.get('jz') === '1' ? '' : q.get('jz') }];
  if (q.get('jzp') && S.janazah.length) { previewSpecial = { key: 'janazah', entry: S.janazah[0] }; bannerPreview = Date.now() + 60000; }
  if (q.get('nk')) { S.nikah = [{ groom: 'Muhammad Patel', groomOf: 'Yusuf Patel', bride: '', brideOf: 'Ismail Kajee', date: '2026-11-21', time: 'After Asr', place: 'Masjid an-Noor', walimah: 'Sunday 13:00 at Roshnee Hall', note: '', showAt: '' }]; if (q.get('nk') === 'p') { previewSpecial = { key: 'nikah', entry: S.nikah[0] }; bannerPreview = Date.now() + 60000; } }
  if (q.get('adh')) { S.adhaan.zuhr = { mode: 'fixed', time: '12:15', offset: 0 }; S.adhaan.asr = { mode: 'offset', time: '', offset: 10 }; S.jamaat.zuhr = { mode: 'fixed', time: '12:10', offset: 0 }; }
  if (q.get('timed')) S.notify.timed = q.get('timed').split('~'); }
render(); showTicker(false);
addEventListener('resize', fit);
setInterval(render, 500);
})();
