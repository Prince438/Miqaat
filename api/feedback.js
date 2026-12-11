// Miqaat feedback: receives the feedback form and emails it to the owner.
// The owner's address and the mail key live only in Vercel's environment variables
// (FEEDBACK_TO and RESEND_API_KEY), so they never appear in the site or the code.
const hits = new Map(); // ip -> recent send times (best effort; each server instance keeps its own)

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Use the feedback form.' }); }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  // Bots fill in the hidden field, and send faster than a person can type.
  if (clean(body.website, 200) || (+body.took > 0 && +body.took < 2500)) return res.status(200).json({ ok: true });

  const message = clean(body.message, 5000), masjid = clean(body.masjid, 120), from = clean(body.from, 40) || 'website';
  const name = clean(body.name, 80), country = clean(body.country, 60);
  let email = clean(body.email, 200);
  if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) email = '';
  if (message.length < 3) return res.status(400).json({ ok: false, error: 'Please write a little more before sending.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown', now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  if (recent.length >= 5) return res.status(429).json({ ok: false, error: 'Thank you, we have your messages. Please wait a while before sending more.' });
  recent.push(now); hits.set(ip, recent);

  const KEY = process.env.RESEND_API_KEY, TO = process.env.FEEDBACK_TO;
  if (!KEY || !TO) return res.status(503).json({ ok: false, error: 'Feedback is not switched on yet. Please try again later.' });

  const lines = [
    message, '', '---',
    'Name: ' + (name || '(not given)'),
    'Masjid: ' + (masjid || '(not given)'),
    'Country: ' + (country || '(not given)'),
    'Reply to: ' + (email || '(not given)'),
    'Sent from: ' + from,
    'Screen language: ' + (clean(body.lang, 10) || '?') + ' · App version: ' + (clean(body.build, 40) || '?'),
    'Browser: ' + clean(req.headers['user-agent'], 300),
    'Time: ' + new Date().toISOString(),
  ];
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Miqaat feedback <onboarding@resend.dev>',
        to: [TO],
        reply_to: email ? (name ? `${name.replace(/[<>"]/g, '')} <${email}>` : email) : undefined,
        subject: 'Miqaat feedback' + ([name, masjid, country].filter(Boolean).length ? ' from ' + [name, masjid, country].filter(Boolean).join(', ') : '') + ': ' + message.replace(/\s+/g, ' ').slice(0, 60),
        text: lines.join('\n'),
      }),
    });
    if (!r.ok) { console.error('Resend error', r.status, await r.text().catch(() => '')); return res.status(502).json({ ok: false, error: 'It could not be sent just now. Please try again in a few minutes.' }); }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Feedback send failed', e);
    return res.status(502).json({ ok: false, error: 'It could not be sent just now. Please try again in a few minutes.' });
  }
};
