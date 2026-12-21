/* Miqaat: when the site is opened inside another app's built in browser (Instagram, LinkedIn, Facebook,
   TikTok and others), ask the person to open it in their phone's real browser, with steps for their phone.
   Those browsers often forget settings and can't install the app or keep it working offline. */
(function () {
  var ua = navigator.userAgent || '';
  var apps = [
    [/Instagram/i, 'Instagram'], [/Barcelona/i, 'Threads'], [/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i, 'Facebook'],
    [/LinkedInApp/i, 'LinkedIn'], [/BytedanceWebview|musical_ly|TikTok|trill/i, 'TikTok'], [/Snapchat/i, 'Snapchat'],
    [/Twitter|TwitterAndroid/i, 'X'], [/Pinterest/i, 'Pinterest'], [/\bLine\//i, 'LINE'], [/MicroMessenger/i, 'WeChat'], [/KAKAOTALK/i, 'KakaoTalk']
  ];
  var app = null;
  for (var i = 0; i < apps.length; i++) if (apps[i][0].test(ua)) { app = apps[i][1]; break; }
  var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua);
  // a plain Android web view with no app name, but not a real browser
  if (!app && android && /; wv\)/.test(ua) && !/Electron/i.test(ua)) app = 'this app';
  if (!app || (!ios && !android)) return;
  try { if (sessionStorage.getItem('miqaat.inapp') === 'stay') return; } catch (e) { /* storage blocked */ }

  var browser = ios ? 'Safari' : 'Chrome';
  var dots = ios
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  var choose = {
    Instagram: ios ? 'Open in external browser' : 'Open in Chrome',
    Threads: ios ? 'Open in external browser' : 'Open in browser',
    Facebook: ios ? 'Open in external browser' : 'Open in Chrome',
    LinkedIn: ios ? 'Open in Safari' : 'Open in browser',
    TikTok: 'Open in browser',
    X: ios ? 'Open in Safari' : 'Open in browser'
  }[app] || (ios ? 'Open in Safari' : 'Open in browser');
  var where = app === 'TikTok' ? 'at the top right, or the share arrow' : (ios && (app === 'Facebook')) ? 'at the bottom or top right' : 'at the top right';

  var css = '#miqaatInapp{position:fixed;inset:0;z-index:2147483000;display:flex!important;visibility:visible!important;flex-direction:column;justify-content:flex-end;'
    + 'background:rgba(4,12,10,.72);font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f6eedc;animation:mqIn .35s ease}'
    + '@keyframes mqIn{from{opacity:0}to{opacity:1}}'
    + '#miqaatInapp .mq-arrow{position:absolute;top:10px;right:18px;width:64px;height:84px;color:#e2b75e;animation:mqBob 1.4s ease-in-out infinite}'
    + '@keyframes mqBob{50%{transform:translateY(-8px)}}'
    + '#miqaatInapp .mq-sheet{background:linear-gradient(180deg,#123a30,#0b2620);border-top:2px solid #e2b75e;border-radius:22px 22px 0 0;padding:26px 22px calc(22px + env(safe-area-inset-bottom));'
    + 'box-shadow:0 -20px 60px rgba(0,0,0,.45);max-width:560px;width:100%;margin:0 auto;animation:mqUp .45s cubic-bezier(.2,.8,.2,1)}'
    + '@keyframes mqUp{from{transform:translateY(40px)}to{transform:none}}'
    + '#miqaatInapp h2{margin:0 0 6px;font-size:22px;line-height:1.25;color:#fff;font-weight:700}'
    + '#miqaatInapp p{margin:0 0 16px;color:#c9d6cf;font-size:15px}'
    + '#miqaatInapp ol{list-style:none;margin:0 0 18px;padding:0;display:flex;flex-direction:column;gap:10px}'
    + '#miqaatInapp li{display:flex;align-items:center;gap:12px;background:rgba(255,255,255,.06);border:1px solid rgba(226,183,94,.25);border-radius:14px;padding:11px 14px;font-size:15px}'
    + '#miqaatInapp li b{color:#f2d58c}'
    + '#miqaatInapp .mq-n{flex:none;width:26px;height:26px;border-radius:50%;background:#e2b75e;color:#0b2620;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:14px}'
    + '#miqaatInapp .mq-ic{display:inline-flex;vertical-align:middle;width:26px;height:26px;border-radius:8px;background:#f6eedc;margin:0 2px}'
    + '#miqaatInapp .mq-ic svg{width:100%;height:100%;fill:#0b2620}'
    + '#miqaatInapp .mq-btns{display:flex;flex-direction:column;gap:10px}'
    + '#miqaatInapp button,#miqaatInapp a.mq-go{appearance:none;border:0;border-radius:14px;padding:14px 16px;font:600 16px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;text-align:center;text-decoration:none}'
    + '#miqaatInapp a.mq-go{background:#e2b75e;color:#0b2620}'
    + '#miqaatInapp .mq-copy{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.18)}'
    + '#miqaatInapp .mq-stay{background:none;color:#a9bab2;font-weight:500;font-size:14px;padding:8px}'
    + '#miqaatInapp :focus-visible{outline:3px solid #f2d58c;outline-offset:2px}'
    + '@media (prefers-reduced-motion:reduce){#miqaatInapp,#miqaatInapp .mq-sheet,#miqaatInapp .mq-arrow{animation:none}}';

  var href = location.href;
  var go = android
    ? 'intent://' + location.host + location.pathname + location.search + location.hash.replace(/#/, '%23') + '#Intent;scheme=' + location.protocol.replace(':', '') + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(href) + ';end'
    : 'x-safari-' + href;

  function show() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var d = document.createElement('div'); d.id = 'miqaatInapp'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'mqTitle');
    d.innerHTML = '<svg class="mq-arrow" viewBox="0 0 64 84" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 80C14 46 30 22 52 10"/><path d="M34 8l18 2-4 18"/></svg>'
      + '<div class="mq-sheet">'
      + '<h2 id="mqTitle">Open Miqaat in ' + browser + '</h2>'
      + '<p>You\'re in ' + (app === 'this app' ? 'an app\'s' : app + '\'s') + ' built in browser. It can forget your settings and can\'t install Miqaat or keep it working offline.</p>'
      + '<ol>'
      + '<li><span class="mq-n">1</span><span>Tap <span class="mq-ic">' + dots + '</span> ' + where + '.</span></li>'
      + '<li><span class="mq-n">2</span><span>Choose <b>' + choose + '</b>.</span></li>'
      + '</ol>'
      + '<div class="mq-btns">'
      + '<a class="mq-go" href="' + go + '">Open in ' + browser + '</a>'
      + '<button type="button" class="mq-copy">Copy the link instead</button>'
      + '<button type="button" class="mq-stay">Stay here for now</button>'
      + '</div></div>';
    document.body.appendChild(d);
    var copy = d.querySelector('.mq-copy');
    copy.onclick = function () {
      var done = function () { copy.textContent = 'Link copied. Paste it into ' + browser + '.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(href).then(done, fallback); else fallback();
      function fallback() { var t = document.createElement('textarea'); t.value = href; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { copy.textContent = href; } t.remove(); }
    };
    d.querySelector('.mq-stay').onclick = function () { try { sessionStorage.setItem('miqaat.inapp', 'stay'); } catch (e) { /* storage blocked */ } d.remove(); };
    d.querySelector('.mq-go').focus();
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
