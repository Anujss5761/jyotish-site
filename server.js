// Jyotish Kundli website server: accounts, saved data, astrologers, consultation requests, admin panel.
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
// Local settings: a .env file next to server.js (never uploaded; see .env.example). Hosting settings always win.
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { }
const { connect } = require('./db');

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production' || !!process.env.RENDER;
const SECRET = process.env.SESSION_SECRET || (PROD ? null : 'dev-only-secret-change-me');
if (!SECRET) { console.error('Set SESSION_SECRET (any long random text) before starting in production.'); process.exit(1); }
const COOKIE = 'jk_session';
const DAY = 864e5;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
let db;

// ---------- small helpers ----------
const id = () => crypto.randomUUID();
const now = () => Date.now();
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(e);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const b64u = b => Buffer.from(b).toString('base64url');
const sign = data => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
const makeToken = u => { const p = b64u(JSON.stringify({ uid: u.id, tv: u.tv, exp: now() + 30 * DAY })); return p + '.' + sign(p); };
const readToken = t => {
  if (!t || !t.includes('.')) return null;
  const [p, s] = t.split('.');
  const good = sign(p);
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > now() ? o : null; } catch { return null; }
};
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const setSession = (res, u) => res.cookie(COOKIE, makeToken(u), { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 30 * DAY, path: '/' });

// Simple in-memory rate limiter (per IP + route group)
const hits = new Map();
const limit = (group, max, windowMs) => (req, res, next) => {
  const k = group + ':' + req.ip, t = now(), arr = (hits.get(k) || []).filter(x => t - x < windowMs);
  if (arr.length >= max) return bad(res, 'Too many attempts. Please wait a few minutes and try again.', 429);
  arr.push(t); hits.set(k, arr); next();
};
setInterval(() => { const t = now(); for (const [k, a] of hits) if (!a.some(x => t - x < 36e5)) hits.delete(k); }, 6e5).unref();

// ---------- security middleware ----------
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://*.razorpay.com; img-src 'self' data: blob: https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; frame-src https://*.razorpay.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  });
  next();
});
// ---------- Razorpay ----------
const RZ_ID = process.env.RAZORPAY_KEY_ID || '', RZ_SECRET = process.env.RAZORPAY_KEY_SECRET || '', RZ_HOOK = process.env.RAZORPAY_WEBHOOK_SECRET || '';
const FEE_PCT = Math.min(100, Math.max(0, Number(process.env.PLATFORM_FEE_PERCENT || 0) || 0));
const SITE_NAME = process.env.SITE_NAME || 'Jyotish Kundli';
const payOn = () => !!(RZ_ID && RZ_SECRET);
const hmacHex = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');
const safeEq = (a, b) => { a = String(a || ''); b = String(b || ''); return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); };
async function rz(pathname, method = 'GET', body) {
  const r = await fetch('https://api.razorpay.com/v1' + pathname, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: 'Basic ' + Buffer.from(RZ_ID + ':' + RZ_SECRET).toString('base64'), ...(body ? { 'Content-Type': 'application/json' } : {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.description) || 'Razorpay request failed (' + r.status + ')');
  return j;
}
// Mark a payment as paid exactly once, then confirm its request. If the request was cancelled or
// declined while the user was paying, the money is refunded straight away.
async function markPaid(p, paymentId, method) {
  const u = await db.run(`UPDATE payments SET status='paid', rz_payment_id=?, method=?, updated=? WHERE id=? AND status IN ('created','failed')`, [paymentId, method || '', now(), p.id]);
  if (!u.changes) return (await db.get('SELECT status FROM payments WHERE id=?', [p.id])).status;
  if (p.kind === 'topup') { await walletAdd(p.user_id, p.amount, 'topup', p.id, 'Added with ' + (method || 'Razorpay')); return 'paid'; }
  const r = await db.get('SELECT status FROM requests WHERE id=?', [p.request_id]);
  if (r && r.status === 'accepted') await db.run(`UPDATE requests SET status='confirmed', updated=? WHERE id=?`, [now(), p.request_id]);
  else if (!r || r.status !== 'confirmed') {
    try { await refundPayment({ ...p, status: 'paid', rz_payment_id: paymentId }, 'Request no longer active'); return 'refund_pending'; }
    catch (e) { console.error('Auto refund failed for', p.id, e.message); }
  }
  return 'paid';
}
async function refundPayment(p, reason) {
  if (p.status !== 'paid' || !p.rz_payment_id) throw new Error('Only a completed payment can be refunded.');
  const rf = await rz(`/payments/${encodeURIComponent(p.rz_payment_id)}/refund`, 'POST', { amount: p.amount, notes: { reason: String(reason).slice(0, 200) } });
  await db.run('UPDATE payments SET status=?, refund_id=?, updated=? WHERE id=?', [rf.status === 'processed' ? 'refunded' : 'refund_pending', rf.id || '', now(), p.id]);
}
// Razorpay calls this after payments and refunds, even if the user closed the browser.
app.post('/api/razorpay/webhook', express.raw({ type: '*/*', limit: '1mb' }), wrap(async (req, res) => {
  if (!RZ_HOOK) return bad(res, 'Webhook secret is not set on the server.', 503);
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!safeEq(hmacHex(RZ_HOOK, raw), req.get('x-razorpay-signature'))) return bad(res, 'Invalid signature.', 400);
  let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return bad(res, 'Invalid JSON.'); }
  const pay = ev.payload?.payment?.entity, refund = ev.payload?.refund?.entity;
  if ((ev.event === 'order.paid' || ev.event === 'payment.captured') && pay?.order_id) {
    const p = await db.get('SELECT * FROM payments WHERE rz_order_id=?', [pay.order_id]);
    if (p) await markPaid(p, pay.id, pay.method);
  } else if (ev.event === 'payment.failed' && pay?.order_id) {
    await db.run(`UPDATE payments SET status='failed', updated=? WHERE rz_order_id=? AND status='created'`, [now(), pay.order_id]);
  } else if (ev.event === 'refund.processed' && refund?.payment_id) {
    await db.run(`UPDATE payments SET status='refunded', updated=? WHERE rz_payment_id=?`, [now(), refund.payment_id]);
  }
  res.json({ ok: true });
}));

app.use(express.json({ limit: '300kb' }));
// Basic CSRF protection: state-changing API calls must be JSON (browsers cannot send that cross-site without permission).
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'DELETE'].includes(req.method) && !req.is('application/json')) return bad(res, 'Requests must be sent as JSON.', 415);
  next();
});

// Load the signed-in user on every API call
app.use('/api', wrap(async (req, res, next) => {
  const t = readToken(cookies(req)[COOKIE]);
  if (t) {
    const u = await db.get('SELECT id,email,name,role,disabled,tv,created,last_login FROM users WHERE id=?', [t.uid]);
    if (u && !u.disabled && u.tv === t.tv) req.user = u;
  }
  next();
}));
const need = (...roles) => (req, res, next) => {
  if (!req.user) return bad(res, 'Please log in first.', 401);
  if (roles.length && !roles.includes(req.user.role)) return bad(res, 'You do not have access to this.', 403);
  next();
};
const pub = u => ({ id: u.id, email: u.email, name: u.name, role: u.role, created: u.created });

// ---------- auth ----------
app.post('/api/auth/signup', limit('auth', 10, 6e5), wrap(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 80), email = str(b.email, 254).toLowerCase(), pass = String(b.password || '');
  const role = b.role === 'astrologer' ? 'astrologer' : 'user';
  if (name.length < 2) return bad(res, 'Enter your full name.');
  if (!emailOk(email)) return bad(res, 'Enter a valid email address.');
  if (pass.length < 8 || pass.length > 200) return bad(res, 'Use a password of at least 8 characters.');
  if (await db.get('SELECT id FROM users WHERE email=?', [email])) return bad(res, 'An account with this email already exists. Log in instead.', 409);
  if (role === 'astrologer') {
    if (str(b.phone, 20).replace(/\D/g, '').length < 10) return bad(res, 'Enter a phone or WhatsApp number with at least 10 digits.');
    if (str(b.bio, 1200).length < 30) return bad(res, 'Write a short bio of at least 30 characters.');
  }
  const u = { id: id(), email, name, role, tv: 0 };
  await db.run('INSERT INTO users (id,email,name,pass,role,disabled,tv,created,last_login) VALUES (?,?,?,?,?,0,0,?,?)',
    [u.id, email, name, await bcrypt.hash(pass, 10), role, now(), now()]);
  if (role === 'astrologer') await saveAstro(u.id, b, 'pending');
  setSession(res, u);
  res.json({ user: pub({ ...u, created: now() }) });
}));

app.post('/api/auth/login', limit('auth', 10, 6e5), wrap(async (req, res) => {
  const email = str(req.body?.email, 254).toLowerCase(), pass = String(req.body?.password || '');
  const u = await db.get('SELECT * FROM users WHERE email=?', [email]);
  if (!u || !(await bcrypt.compare(pass, u.pass))) return bad(res, 'Email or password is incorrect.', 401);
  if (u.disabled) return bad(res, 'This account has been disabled. Contact the site admin.', 403);
  await db.run('UPDATE users SET last_login=? WHERE id=?', [now(), u.id]);
  setSession(res, u);
  res.json({ user: pub(u) });
}));

app.post('/api/auth/logout', (req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });

// ---------- account ----------
app.get('/api/me', need(), wrap(async (req, res) => {
  const out = { user: pub(req.user) };
  if (req.user.role === 'astrologer') out.astrologer = await db.get('SELECT * FROM astrologers WHERE user_id=?', [req.user.id]);
  // Keep "last active" fresh at most once an hour
  if (!req.user.last_login || now() - req.user.last_login > 36e5) await db.run('UPDATE users SET last_login=? WHERE id=?', [now(), req.user.id]);
  res.json(out);
}));

app.put('/api/me', need(), wrap(async (req, res) => {
  const name = str(req.body?.name, 80);
  if (name.length < 2) return bad(res, 'Enter your full name.');
  await db.run('UPDATE users SET name=? WHERE id=?', [name, req.user.id]);
  res.json({ ok: true });
}));

app.post('/api/me/password', need(), limit('pw', 10, 6e5), wrap(async (req, res) => {
  const u = await db.get('SELECT * FROM users WHERE id=?', [req.user.id]);
  const next = String(req.body?.next || '');
  if (!(await bcrypt.compare(String(req.body?.current || ''), u.pass))) return bad(res, 'Your current password is incorrect.', 401);
  if (next.length < 8 || next.length > 200) return bad(res, 'Use a new password of at least 8 characters.');
  await db.run('UPDATE users SET pass=?, tv=tv+1 WHERE id=?', [await bcrypt.hash(next, 10), u.id]);
  setSession(res, { ...u, tv: u.tv + 1 });
  res.json({ ok: true });
}));

app.delete('/api/me', need('user', 'astrologer'), limit('pw', 10, 6e5), wrap(async (req, res) => {
  const u = await db.get('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!(await bcrypt.compare(String(req.body?.password || ''), u.pass))) return bad(res, 'Password is incorrect.', 401);
  await removeUser(u.id);
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
}));

async function removeUser(uid) {
  await db.run('DELETE FROM messages WHERE request_id IN (SELECT id FROM requests WHERE user_id=? OR astrologer_id=?)', [uid, uid]);
  await db.run('DELETE FROM wallet_tx WHERE user_id=?', [uid]);
  for (const s of ['DELETE FROM kv WHERE user_id=?', 'DELETE FROM astrologers WHERE user_id=?', 'DELETE FROM ask_log WHERE user_id=?',
    'DELETE FROM guidance WHERE user_id=?', 'DELETE FROM requests WHERE user_id=? OR astrologer_id=?', 'DELETE FROM users WHERE id=?'])
    await db.run(s, s.includes(' OR ') ? [uid, uid] : [uid]);
}

// ---------- Career & City Guidance ----------
// The kundli engine runs in the browser; these routes keep each user's confirmed details and results (private),
// the admin-editable rules, and sharing with an astrologer the user chooses.
const GCFG_FILE = path.join(__dirname, 'guidance-config.json');
const GCFG_DEFAULT = (() => { try { return JSON.parse(fs.readFileSync(GCFG_FILE, 'utf8')); } catch (e) { console.error('guidance-config.json:', e.message); return null; } })();
async function guidanceConfig() {
  const row = await db.get('SELECT body, version, updated FROM guidance_config WHERE id=1');
  if (row) { try { return { cfg: JSON.parse(row.body), version: Number(row.version), updated: Number(row.updated), custom: true }; } catch (e) { console.error('guidance_config row is not valid JSON'); } }
  return { cfg: GCFG_DEFAULT, version: 1, updated: null, custom: false };
}
function checkGuidanceConfig(c) {
  const num = v => typeof v === 'number' && isFinite(v);
  if (!c || typeof c !== 'object' || Array.isArray(c)) return 'The rules must be a JSON object.';
  if (!c.weights || typeof c.weights !== 'object') return '"weights" is missing.';
  for (const k of ['houseLord', 'exalted', 'own', 'debilitated', 'mahadasha', 'antardasha', 'scale']) if (!num(c.weights[k])) return `weights.${k} must be a number.`;
  if (!(c.weights.scale > 0)) return 'weights.scale must be more than 0.';
  if (!Array.isArray(c.professions) || c.professions.length < 5 || c.professions.length > 100) return '"professions" must be a list of 5 to 100 items.';
  const PLS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'], ids = new Set();
  for (const [i, p] of c.professions.entries()) {
    const at = `professions[${i}]`;
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9_-]{2,40}$/.test(p.id)) return `${at}.id must be 2-40 lowercase letters, numbers, - or _.`;
    if (ids.has(p.id)) return `${at}.id "${p.id}" is used twice.`; ids.add(p.id);
    if (typeof p.name !== 'string' || !p.name.trim()) return `${at}.name is missing.`;
    if (!p.planets || !Object.keys(p.planets).length) return `${at}.planets needs at least one planet.`;
    for (const [k, v] of Object.entries(p.planets)) { if (!PLS.includes(k)) return `${at}.planets: "${k}" is not a planet name.`; if (!num(v)) return `${at}.planets.${k} must be a number.`; }
    for (const [k, v] of Object.entries(p.houses || {})) if (!(+k >= 1 && +k <= 12) || !num(v)) return `${at}.houses must use house numbers 1-12 with number weights.`;
    for (const [k, v] of Object.entries(p.d10 || {})) if (!PLS.includes(k) || !num(v)) return `${at}.d10 must use planet names with number weights.`;
    for (const k of ['strengths', 'challenges', 'steps', 'keywords']) if (p[k] !== undefined && (!Array.isArray(p[k]) || p[k].some(x => typeof x !== 'string'))) return `${at}.${k} must be a list of text.`;
  }
  if (!c.remedies || typeof c.remedies !== 'object') return '"remedies" is missing.';
  for (const [k, r] of Object.entries(c.remedies)) if (!PLS.includes(k) || !r || typeof r.area !== 'string') return `remedies.${k} needs an "area" text.`;
  if (!Array.isArray(c.cities) || c.cities.length < 5) return '"cities" must list at least 5 cities.';
  for (const [i, x] of c.cities.entries()) if (!Array.isArray(x) || typeof x[0] !== 'string' || !num(x[2]) || !num(x[3]) || Math.abs(x[2]) > 90 || Math.abs(x[3]) > 180) return `cities[${i}] must be ["Name", "State", latitude, longitude].`;
  if (!c.directions || ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].some(d => !PLS.includes(c.directions[d]))) return '"directions" must give a planet for N, NE, E, SE, S, SW, W and NW.';
  if (!c.city || !num(c.city.favourable) || !num(c.city.challenging) || !num(c.city.farKm)) return '"city" needs favourable, challenging and farKm numbers.';
  if (!c.phase || ['studentMaxAge', 'jobSeekerMaxAge', 'retiredMinAge', 'businessMargin', 'homemakerMargin'].some(k => !num(c.phase[k]))) return '"phase" needs studentMaxAge, jobSeekerMaxAge, retiredMinAge, businessMargin and homemakerMargin numbers.';
  if (c.translations !== undefined && (typeof c.translations !== 'object' || Object.values(c.translations).some(v => typeof v !== 'string'))) return '"translations" must map English text to Hindi text.';
  return null;
}
const gKey = v => { const k = str(v, 120); return /^[\w .|:-]{1,120}$/.test(k) ? k : null; };
app.get('/api/guidance/config', need(), wrap(async (req, res) => {
  const g = await guidanceConfig();
  if (!g.cfg) return bad(res, 'Guidance rules are not available. Please tell the site owner.', 503);
  res.set('Cache-Control', 'no-cache').json({ version: g.version, cfg: g.cfg });
}));
app.get('/api/guidance', need('user'), wrap(async (req, res) => {
  const p = gKey(req.query.p); if (!p) return bad(res, 'Missing profile.');
  const row = await db.get('SELECT inputs, fp, result, updated FROM guidance WHERE user_id=? AND pkey=?', [req.user.id, p]);
  if (!row) return res.json({ found: false });
  const parse = (t, d) => { try { return JSON.parse(t); } catch (e) { return d; } };
  res.json({ found: true, inputs: parse(row.inputs, {}), fp: row.fp, result: row.result ? parse(row.result, null) : null, updated: Number(row.updated) });
}));
app.put('/api/guidance', need('user'), limit('guidance', 60, 6e4), wrap(async (req, res) => {
  const p = gKey(req.body?.p); if (!p) return bad(res, 'Missing profile.');
  const inputs = JSON.stringify(req.body?.inputs ?? {}), result = req.body?.result == null ? null : JSON.stringify(req.body.result), fp = str(req.body?.fp, 200);
  if (inputs.length > 5000) return bad(res, 'Your details are too long to save.', 413);
  if (result && result.length > 300000) return bad(res, 'This result is too large to save.', 413);
  const n = await db.get('SELECT COUNT(*) AS c FROM guidance WHERE user_id=?', [req.user.id]);
  const exists = await db.get('SELECT pkey FROM guidance WHERE user_id=? AND pkey=?', [req.user.id, p]);
  if (!exists && n.c >= 20) return bad(res, 'You can keep guidance for up to 20 profiles. Delete one in My kundli first.', 413);
  await db.run('INSERT INTO guidance (user_id,pkey,inputs,fp,result,updated) VALUES (?,?,?,?,?,?) ON CONFLICT (user_id,pkey) DO UPDATE SET inputs=excluded.inputs, fp=excluded.fp, result=excluded.result, updated=excluded.updated',
    [req.user.id, p, inputs, fp, result, now()]);
  res.json({ ok: true });
}));
app.delete('/api/guidance', need('user'), wrap(async (req, res) => {
  const p = gKey(req.query.p); if (!p) return bad(res, 'Missing profile.');
  await db.run('DELETE FROM guidance WHERE user_id=? AND pkey=?', [req.user.id, p]);
  await db.run("UPDATE requests SET share_guidance='' WHERE user_id=? AND share_guidance=?", [req.user.id, p]);
  res.json({ ok: true });
}));
app.get('/api/guidance/list', need('user'), wrap(async (req, res) => {
  const rows = await db.all('SELECT pkey, updated FROM guidance WHERE user_id=? AND result IS NOT NULL ORDER BY updated DESC', [req.user.id]);
  res.json(rows.map(r => ({ p: r.pkey, updated: Number(r.updated) })));
}));
// share (or stop sharing) saved guidance with the astrologer of one of the user's own requests
app.post('/api/requests/:id/share-guidance', need('user'), wrap(async (req, res) => {
  const r = await db.get('SELECT * FROM requests WHERE id=? AND user_id=?', [str(req.params.id, 40), req.user.id]);
  if (!r) return bad(res, 'Request not found.', 404);
  if (!req.body?.on) { await db.run("UPDATE requests SET share_guidance='' WHERE id=?", [r.id]); return res.json({ ok: true, shared: false }); }
  let p = req.body?.p ? gKey(req.body.p) : null;
  if (p && !(await db.get('SELECT pkey FROM guidance WHERE user_id=? AND pkey=? AND result IS NOT NULL', [req.user.id, p]))) p = null;
  if (!p) { const b = parseBirth(r.birth), want = b ? `${String(b.name || '').toLowerCase().replace(/\W+/g, '')}|${b.dob || ''}` : '';
    const row = (want && await db.get('SELECT pkey FROM guidance WHERE user_id=? AND pkey=? AND result IS NOT NULL', [req.user.id, want])) || await db.get('SELECT pkey FROM guidance WHERE user_id=? AND result IS NOT NULL ORDER BY updated DESC', [req.user.id]);
    p = row && row.pkey; }
  if (!p) return bad(res, 'Open My kundli → Career & City first, so there is guidance to share.', 409);
  await db.run('UPDATE requests SET share_guidance=? WHERE id=?', [p, r.id]);
  res.json({ ok: true, shared: true });
}));
app.get('/api/astro/requests/:id/guidance', need('astrologer'), wrap(async (req, res) => {
  const r = await db.get('SELECT * FROM requests WHERE id=? AND astrologer_id=?', [str(req.params.id, 40), req.user.id]);
  if (!r) return bad(res, 'Request not found.', 404);
  if (!r.share_guidance) return bad(res, 'The user has not shared their Career & City guidance with you.', 403);
  const row = await db.get('SELECT inputs, result, updated FROM guidance WHERE user_id=? AND pkey=?', [r.user_id, r.share_guidance]);
  if (!row || !row.result) return bad(res, 'The shared guidance is no longer available.', 404);
  res.json({ inputs: JSON.parse(row.inputs || '{}'), result: JSON.parse(row.result), updated: Number(row.updated) });
}));
// "Life now": how often users say a result was true. Only totals leave this route, never who answered or what they typed.
app.get('/api/admin/life-stats', need('admin'), wrap(async (req, res) => {
  const rows = await db.all("SELECT v FROM kv WHERE k='jk-life'"), out = { users: 0, now: {}, past: {} };
  for (const r of rows) {
    let v; try { v = JSON.parse(r.v); } catch (e) { continue; }
    let any = false;
    for (const m of Object.values(v || {})) for (const [id, x] of Object.entries(m || {})) {
      const w = id.split('|')[0]; if ((w !== 'now' && w !== 'past') || !x || !/^[a-z]{3,10}$/.test(x.a) || !['y', 'p', 'n'].includes(x.v)) continue;
      const c = out[w][x.a] = out[w][x.a] || { y: 0, p: 0, n: 0 }; c[x.v]++; any = true;
    }
    if (any) out.users++;
  }
  res.json(out);
}));
app.get('/api/admin/guidance/config', need('admin'), wrap(async (req, res) => {
  const g = await guidanceConfig(); res.json({ version: g.version, cfg: g.cfg, custom: g.custom, updated: g.updated });
}));
app.put('/api/admin/guidance/config', need('admin'), wrap(async (req, res) => {
  const c = req.body?.cfg, err = checkGuidanceConfig(c);
  if (err) return bad(res, err);
  const body = JSON.stringify(c); if (body.length > 400000) return bad(res, 'The rules are too large (max 400 KB).', 413);
  const g = await guidanceConfig(), v = g.version + 1;
  await db.run('INSERT INTO guidance_config (id,body,version,updated,updated_by) VALUES (1,?,?,?,?) ON CONFLICT (id) DO UPDATE SET body=excluded.body, version=excluded.version, updated=excluded.updated, updated_by=excluded.updated_by', [body, v, now(), req.user.id]);
  res.json({ ok: true, version: v });
}));
app.post('/api/admin/guidance/reset', need('admin'), wrap(async (req, res) => {
  if (!GCFG_DEFAULT) return bad(res, 'guidance-config.json is missing on the server.', 500);
  const g = await guidanceConfig(), v = g.version + 1;
  await db.run('INSERT INTO guidance_config (id,body,version,updated,updated_by) VALUES (1,?,?,?,?) ON CONFLICT (id) DO UPDATE SET body=excluded.body, version=excluded.version, updated=excluded.updated, updated_by=excluded.updated_by', [JSON.stringify(GCFG_DEFAULT), v, now(), req.user.id]);
  res.json({ ok: true, version: v });
}));

// ---------- saved app data (profiles, checklist progress) ----------
app.get('/api/kv', need(), wrap(async (req, res) => {
  const rows = await db.all('SELECT k,v FROM kv WHERE user_id=?', [req.user.id]);
  const out = {};
  for (const r of rows) { try { out[r.k] = JSON.parse(r.v); } catch { } }
  res.json(out);
}));

app.put('/api/kv/:k', need(), wrap(async (req, res) => {
  const k = str(req.params.k, 80);
  if (!/^[\w.-]+$/.test(k)) return bad(res, 'Invalid key.');
  const v = JSON.stringify(req.body?.v ?? null);
  if (v.length > 200000) return bad(res, 'This data is too large to save.', 413);
  const count = await db.get('SELECT COUNT(*) AS c FROM kv WHERE user_id=?', [req.user.id]);
  const exists = await db.get('SELECT k FROM kv WHERE user_id=? AND k=?', [req.user.id, k]);
  if (!exists && count.c >= 60) return bad(res, 'Storage limit reached for this account.', 413);
  await db.run('INSERT INTO kv (user_id,k,v,updated) VALUES (?,?,?,?) ON CONFLICT (user_id,k) DO UPDATE SET v=excluded.v, updated=excluded.updated',
    [req.user.id, k, v, now()]);
  res.json({ ok: true });
}));

// ---------- astrologers ----------
// Consultation categories. Astrologers pick the ones they offer and can set a per-minute rate for each.
const CATS = { career: 'Career and job', business: 'Business and money', marriage: 'Marriage and matching', love: 'Love and relationships', family: 'Family and children',
  health: 'Health', education: 'Education and exams', vastu: 'Vastu', numerology: 'Numerology', tarot: 'Tarot and palmistry' };
const MINUTES = [10, 15, 30, 60];          // session lengths a user can book
const LIVE_MIN = 5;                        // wallet must cover this many minutes to start a live chat
const LIVE_MAX = 120;                      // longest single live chat, in minutes
const ONLINE_MS = 120000;                  // an astrologer counts as online if their page checked in within 2 minutes
const parseCats = s => { try { const o = JSON.parse(s || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
// paise per minute; profiles from before per-minute pricing had one price per consultation (treated as 15 minutes)
const baseRate = a => a.rate > 0 ? a.rate : (a.price > 0 ? Math.round(a.price * 100 / 15) : 0);
const rateFor = (a, cat) => { const v = Number(parseCats(a.cats)[cat]); return v > 0 ? v : baseRate(a); };
// chat uses the category or base rate; voice and video calls have their own per-minute prices
const MEDIA = ['chat', 'voice', 'video'];
const mediumRate = (a, cat, medium) => medium === 'voice' ? a.voice_rate : medium === 'video' ? a.video_rate : rateFor(a, cat);
const isOnline = a => !!a.online && Number(a.seen) > now() - ONLINE_MS;
const rupeesIn = v => Math.round(Math.min(1000, Math.max(0, Number(v) || 0)) * 100);
const newRoom = () => 'JyotishKundli-' + crypto.randomBytes(9).toString('hex');

async function saveAstro(uid, b, status) {
  const f = [int(b.experience, 0, 70), str(b.languages, 120), str(b.specialties, 200), int(b.price, 0, 100000), str(b.phone, 20), str(b.city, 60), str(b.bio, 1200), now()];
  const ex = await db.get('SELECT user_id FROM astrologers WHERE user_id=?', [uid]);
  if (ex) await db.run('UPDATE astrologers SET experience=?,languages=?,specialties=?,price=?,phone=?,city=?,bio=?,updated=? WHERE user_id=?', [...f, uid]);
  else await db.run('INSERT INTO astrologers (experience,languages,specialties,price,phone,city,bio,updated,user_id,status) VALUES (?,?,?,?,?,?,?,?,?,?)', [...f, uid, status]);
  if (b.rate !== undefined) await db.run('UPDATE astrologers SET rate=? WHERE user_id=?', [rupeesIn(b.rate), uid]);
  if (b.cats && typeof b.cats === 'object') {
    const cats = {}; for (const k of Object.keys(CATS)) if (k in b.cats) cats[k] = rupeesIn(b.cats[k]);
    await db.run('UPDATE astrologers SET cats=? WHERE user_id=?', [JSON.stringify(cats), uid]);
  }
  // new astrologers keep their phone number private unless they choose to share it
  if (b.voiceRate !== undefined) await db.run('UPDATE astrologers SET voice_rate=? WHERE user_id=?', [rupeesIn(b.voiceRate), uid]);
  if (b.videoRate !== undefined) await db.run('UPDATE astrologers SET video_rate=? WHERE user_id=?', [rupeesIn(b.videoRate), uid]);
  if (b.sharePhone !== undefined || !ex) await db.run('UPDATE astrologers SET share_phone=? WHERE user_id=?', [b.sharePhone ? 1 : 0, uid]);
}
const astroPublic = (r, busy) => {
  const base = baseRate(r), cats = parseCats(r.cats);
  return { id: r.user_id, name: r.name, experience: r.experience, languages: r.languages, specialties: r.specialties, price: r.price, city: r.city, bio: r.bio,
    rate: base, cats: Object.fromEntries(Object.keys(CATS).filter(k => k in cats).map(k => [k, cats[k] > 0 ? cats[k] : base])),
    voice: r.voice_rate > 0 ? r.voice_rate : null, video: r.video_rate > 0 ? r.video_rate : null,
    online: isOnline(r), busy: !!(busy && busy.has(r.user_id)) };
};

// Approved astrologers are visible to everyone (landing page and user app). Phone numbers are never listed publicly.
app.get('/api/astrologers', wrap(async (req, res) => {
  const rows = await db.all(`SELECT a.*, u.name FROM astrologers a JOIN users u ON u.id=a.user_id WHERE a.status='approved' AND u.disabled=0 ORDER BY a.experience DESC`);
  const busy = new Set((await db.all(`SELECT astrologer_id FROM requests WHERE mode='live' AND status='active'`)).map(r => r.astrologer_id));
  rows.sort((a, b) => isOnline(b) - isOnline(a));
  res.json(rows.map(r => astroPublic(r, busy)));
}));

app.get('/api/config/categories', (req, res) => res.json({ categories: CATS, minutes: MINUTES, liveMin: LIVE_MIN, media: MEDIA }));
app.get('/api/astro/me', need('astrologer'), wrap(async (req, res) => {
  const a = await db.get('SELECT * FROM astrologers WHERE user_id=?', [req.user.id]);
  res.json(a ? { ...a, baseRate: baseRate(a), cats: parseCats(a.cats), isOnline: isOnline(a) } : a);
}));
// "Online for chat" switch; the astrologer's page keeps it alive while open
app.post('/api/astro/online', need('astrologer'), wrap(async (req, res) => {
  const a = await db.get('SELECT status FROM astrologers WHERE user_id=?', [req.user.id]);
  if (!a || a.status !== 'approved') return bad(res, 'Your profile must be approved before you can go online.', 403);
  await db.run('UPDATE astrologers SET online=?, seen=? WHERE user_id=?', [req.body?.on ? 1 : 0, now(), req.user.id]);
  res.json({ ok: true, online: !!req.body?.on });
}));

// Where the admin sends the astrologer's share: a UPI ID, or a bank account with IFSC.
const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/, IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
app.put('/api/astro/payout', need('astrologer'), wrap(async (req, res) => {
  const b = req.body || {}, upi = str(b.upi, 120).trim(), name = str(b.name, 80).trim(), acct = str(b.acct, 24).replace(/\s/g, ''), ifsc = str(b.ifsc, 11).trim().toUpperCase();
  if (name.length < 3) return bad(res, 'Enter the account holder’s name as it appears in the bank.');
  if (!upi && !acct) return bad(res, 'Enter a UPI ID, or a bank account number with IFSC.');
  if (upi && !UPI_RE.test(upi)) return bad(res, 'Enter a valid UPI ID, for example name@okhdfcbank.');
  if (acct && !/^\d{9,18}$/.test(acct)) return bad(res, 'A bank account number has 9 to 18 digits.');
  if (acct && !IFSC_RE.test(ifsc)) return bad(res, 'Enter a valid 11-character IFSC code, for example SBIN0001234.');
  const r = await db.run('UPDATE astrologers SET payout_upi=?, payout_name=?, payout_acct=?, payout_ifsc=?, updated=? WHERE user_id=?', [upi, name, acct, acct ? ifsc : '', now(), req.user.id]);
  if (!r.changes) return bad(res, 'Save your public profile first, then add payout details.', 409);
  res.json({ ok: true });
}));

app.put('/api/astro/me', need('astrologer'), wrap(async (req, res) => {
  const b = req.body || {};
  if (str(b.phone, 20).replace(/\D/g, '').length < 10) return bad(res, 'Enter a phone or WhatsApp number with at least 10 digits.');
  if (str(b.bio, 1200).length < 30) return bad(res, 'Write a short bio of at least 30 characters.');
  await saveAstro(req.user.id, b, 'pending');
  // A rejected profile goes back to the admin for review after the astrologer edits it
  await db.run(`UPDATE astrologers SET status='pending' WHERE user_id=? AND status='rejected'`, [req.user.id]);
  res.json({ ok: true });
}));

// ---------- consultation requests ----------
// Birth details for the consultation: name, gender, date, time (or not known) and place
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function readBirth(res, b) {
  b = b && typeof b === 'object' ? b : {};
  const name = str(b.name, 80).trim(), gender = ['Male', 'Female', 'Other'].includes(b.gender) ? b.gender : '', dob = str(b.dob, 10), place = str(b.place, 120).trim();
  const unknown = !!b.tobUnknown, tob = unknown ? '' : str(b.tob, 5);
  const fail = m => { bad(res, m); return null; };
  if (name.length < 2) return fail('Enter the name of the person the consultation is for.');
  const m = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/), d = m && new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  if (!d || d.getUTCDate() !== +m[3] || +m[1] < 1900 || d.getTime() > Date.now()) return fail('Enter a valid date of birth.');
  if (!unknown && !/^([01]\d|2[0-3]):[0-5]\d$/.test(tob)) return fail('Enter the birth time, or tick “I don’t know the birth time”.');
  if (place.length < 2) return fail('Enter the place of birth (town or city).');
  return { name, gender, dob, tob, tobUnknown: unknown, place };
}
const birthText = x => {
  const [y, mo, d] = x.dob.split('-').map(Number);
  let t = 'Not known';
  if (x.tob) { const [h, mi] = x.tob.split(':').map(Number); t = `${(h % 12) || 12}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
  return `Birth details\nName: ${x.name}${x.gender ? `\nGender: ${x.gender}` : ''}\nDate of birth: ${d} ${MONTHS[mo - 1]} ${y}\nTime of birth: ${t}\nPlace of birth: ${x.place}`;
};
const parseBirth = s => { try { const o = JSON.parse(s || ''); return o && o.dob ? o : null; } catch { return null; } };
// first chat message, so the astrologer sees the details before the consultation starts
const addBirthMsg = (rid, uid, x) => db.run('INSERT INTO messages (id,request_id,sender_id,body,created) VALUES (?,?,?,?,?)', [id(), rid, uid, birthText(x), now()]);

// Shared checks for booking a session or starting a live chat
async function pickAstro(res, astroId, catIn) {
  const a = await db.get(`SELECT a.* FROM astrologers a JOIN users u ON u.id=a.user_id WHERE a.user_id=? AND a.status='approved' AND u.disabled=0`, [str(astroId, 60)]);
  if (!a) { bad(res, 'This astrologer is not available.', 404); return null; }
  const cats = parseCats(a.cats); let cat = str(catIn, 20);
  if (Object.keys(cats).length) { if (!(cat in cats)) { bad(res, 'Choose one of the categories this astrologer offers.'); return null; } }
  else if (!(cat in CATS)) cat = '';
  return { a, cat, rate: rateFor(a, cat) };
}

app.post('/api/requests', need('user'), limit('req', 20, 36e5), wrap(async (req, res) => {
  const b = req.body || {};
  const p = await pickAstro(res, b.astrologerId, b.cat); if (!p) return;
  const birth = readBirth(res, b.birth); if (!birth) return;
  const phone = str(b.phone, 20);
  if (phone && phone.replace(/\D/g, '').length < 10) return bad(res, 'Enter a phone number with at least 10 digits, or leave it empty to talk in the app.');
  const open = await db.get(`SELECT COUNT(*) AS c FROM requests WHERE user_id=? AND astrologer_id=? AND status IN ('pending','accepted','confirmed','active')`, [req.user.id, p.a.user_id]);
  if (open.c > 0) return bad(res, 'You already have an open request with this astrologer.', 409);
  const medium = MEDIA.includes(b.medium) ? b.medium : 'chat';
  if (medium !== 'chat' && !(mediumRate(p.a, p.cat, medium) > 0)) return bad(res, `This astrologer doesn’t offer ${medium} calls.`);
  if (medium !== 'chat') p.rate = mediumRate(p.a, p.cat, medium);
  let minutes = int(b.minutes, 0, 600), amount;
  // Older astrologer profiles with one price per consultation keep that price when no length is chosen
  if (!minutes && medium === 'chat' && !(p.a.rate > 0) && p.a.price > 0) amount = p.a.price * 100;
  else { if (!MINUTES.includes(minutes)) minutes = 15; amount = p.rate * minutes; }
  const rid = id();
  await db.run('INSERT INTO requests (id,user_id,astrologer_id,status,preferred,message,phone,note,created,updated,amount,mode,cat,minutes,rate,room,birth,medium) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [rid, req.user.id, p.a.user_id, 'pending', str(b.preferred, 80), str(b.message, 800), phone, '', now(), now(), amount, 'session', p.cat, minutes, p.rate, newRoom(), JSON.stringify(birth), medium]);
  await addBirthMsg(rid, req.user.id, birth);
  res.json({ ok: true, requestId: rid });
}));

// Live chat paid per minute from the wallet: the astrologer must be online and the wallet must cover a few minutes
app.post('/api/live', need('user'), limit('req', 30, 36e5), wrap(async (req, res) => {
  const b = req.body || {};
  const p = await pickAstro(res, b.astrologerId, b.cat); if (!p) return;
  const birth = readBirth(res, b.birth); if (!birth) return;
  if (!isOnline(p.a)) return bad(res, 'This astrologer is offline right now. You can book a session instead.', 409);
  if (await db.get(`SELECT id FROM requests WHERE astrologer_id=? AND mode='live' AND status='active'`, [p.a.user_id])) return bad(res, 'This astrologer is in another chat right now. Please try again in a few minutes.', 409);
  const mine = await db.get(`SELECT id FROM requests WHERE user_id=? AND mode='live' AND status IN ('pending','active')`, [req.user.id]);
  if (mine) return res.status(409).json({ error: 'You already have a live chat open.', requestId: mine.id });
  if (p.rate > 0) {
    const bal = await balance(req.user.id), need_ = p.rate * LIVE_MIN;
    if (bal < need_) return res.status(402).json({ error: `Add money to your wallet first: a live chat needs at least ${LIVE_MIN} minutes (₹${(need_ / 100).toLocaleString('en-IN')}).`, need: need_ - bal, lowBalance: true });
  }
  const rid = id();
  await db.run('INSERT INTO requests (id,user_id,astrologer_id,status,preferred,message,phone,note,created,updated,amount,mode,cat,minutes,rate,room,birth) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [rid, req.user.id, p.a.user_id, 'pending', 'Now', str(b.message, 800), '', '', now(), now(), 0, 'live', p.cat, 0, p.rate, newRoom(), JSON.stringify(birth)]);
  await addBirthMsg(rid, req.user.id, birth);
  res.json({ ok: true, requestId: rid });
}));

app.get('/api/requests/mine', need('user'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT r.*, u.name AS astro_name, a.phone AS astro_phone, a.share_phone FROM requests r
    JOIN users u ON u.id=r.astrologer_id LEFT JOIN astrologers a ON a.user_id=r.astrologer_id WHERE r.user_id=? ORDER BY r.created DESC`, [req.user.id]);
  res.json(rows.map(r => ({ ...reqInfo(r), astrologer: r.astro_name, payable: r.status === 'accepted' && r.amount > 0,
    astroPhone: r.mode === 'session' && r.share_phone && ['confirmed', 'completed'].includes(r.status) ? r.astro_phone : null })));
}));

app.post('/api/requests/:id/cancel', need('user'), wrap(async (req, res) => {
  const r = await db.run(`UPDATE requests SET status='cancelled', updated=? WHERE id=? AND user_id=? AND status IN ('pending','accepted')`, [now(), req.params.id, req.user.id]);
  // (a live chat that has started is ended from the chat window, which bills the minutes used)
  if (!r.changes) return bad(res, 'This request can no longer be cancelled here. For a paid consultation, ask the astrologer or the site admin.', 409);
  res.json({ ok: true });
}));

app.get('/api/astro/requests', need('astrologer'), wrap(async (req, res) => {
  // the astrologer's page checks in here every few seconds, which keeps "Online for chat" alive
  await db.run('UPDATE astrologers SET seen=? WHERE user_id=?', [now(), req.user.id]);
  const rows = await db.all(`SELECT r.*, u.name AS user_name FROM requests r JOIN users u ON u.id=r.user_id WHERE r.astrologer_id=? ORDER BY r.created DESC`, [req.user.id]);
  res.json(rows.map(r => ({ ...reqInfo(r), user: r.user_name, phone: r.phone && ['confirmed', 'completed'].includes(r.status) ? r.phone : null })));
}));

const reqInfo = r => ({ id: r.id, status: r.status, mode: r.mode || 'session', cat: r.cat || '', catName: CATS[r.cat] || '', minutes: r.minutes, rate: r.rate,
  amount: r.amount, preferred: r.preferred, message: r.message, note: r.note, created: r.created, updated: r.updated,
  started: r.started || null, ended: r.ended || null, usedSec: r.used_sec || 0, chat: ['confirmed', 'completed', 'active'].includes(r.status), birth: parseBirth(r.birth), medium: r.medium || 'chat',
  guidanceShared: !!r.share_guidance });
// pending -> accepted (user pays) -> confirmed -> completed. Free consultations skip straight to confirmed.
// Live chats: pending -> active (billing from the wallet) -> completed.
const FLOW = { pending: ['accepted', 'declined'], accepted: ['declined'], confirmed: ['completed', 'declined'] };
app.post('/api/astro/requests/:id', need('astrologer'), wrap(async (req, res) => {
  const me = await db.get('SELECT status FROM astrologers WHERE user_id=?', [req.user.id]);
  if (!me || me.status !== 'approved') return bad(res, 'Your profile must be approved before you can respond to requests.', 403);
  const r = await db.get('SELECT * FROM requests WHERE id=? AND astrologer_id=?', [req.params.id, req.user.id]);
  if (!r) return bad(res, 'Request not found.', 404);
  const to = str(req.body?.status, 20);
  if (r.mode === 'live') {
    if (r.status === 'active' && to === 'completed') { await settleLive(r, 'Ended by astrologer'); return res.json({ ok: true }); }
    if (r.status !== 'pending' || !['accepted', 'declined'].includes(to)) return bad(res, `A ${r.status} chat cannot be marked ${to}.`, 409);
    if (to === 'declined') { await db.run(`UPDATE requests SET status='declined', note=?, updated=? WHERE id=? AND status='pending'`, [str(req.body?.note, 500), now(), r.id]); return res.json({ ok: true }); }
    if (await db.get(`SELECT id FROM requests WHERE astrologer_id=? AND mode='live' AND status='active'`, [req.user.id])) return bad(res, 'Finish your current live chat first.', 409);
    let maxMin = LIVE_MAX;
    if (r.rate > 0) maxMin = Math.min(LIVE_MAX, Math.floor(await balance(r.user_id) / r.rate));
    if (maxMin < 1) { await db.run(`UPDATE requests SET status='declined', note=?, updated=? WHERE id=?`, ['Wallet balance too low', now(), r.id]); return bad(res, 'The user’s wallet balance is too low, so the chat could not start.', 409); }
    const t = now();
    const u = await db.run(`UPDATE requests SET status='active', started=?, max_sec=?, user_seen=?, astro_seen=?, updated=? WHERE id=? AND status='pending'`, [t, maxMin * 60, t, t, t, r.id]);
    if (!u.changes) return bad(res, 'This chat request is no longer waiting.', 409);
    return res.json({ ok: true });
  }
  if (!(FLOW[r.status] || []).includes(to)) return bad(res, `A ${r.status} request cannot be marked ${to}.`, 409);
  let next = to;
  if (to === 'accepted' && !(r.amount > 0)) next = 'confirmed';
  if (r.status === 'confirmed' && to === 'declined') {
    const p = await db.get(`SELECT * FROM payments WHERE request_id=? AND status='paid'`, [r.id]);
    if (p) { try { await refundPayment(p, 'Declined by astrologer'); } catch (e) { return bad(res, 'The refund could not be started (' + e.message + '). Please contact the site admin.', 502); } }
  }
  await db.run('UPDATE requests SET status=?, note=?, updated=?' + (next === 'completed' ? ', ended=COALESCE(ended, ?)' : '') + ' WHERE id=?',
    next === 'completed' ? [next, str(req.body?.note, 500) || r.note, now(), now(), r.id] : [next, str(req.body?.note, 500) || r.note, now(), r.id]);
  res.json({ ok: true });
}));

// ---------- wallet ----------
async function balance(uid) { const r = await db.get('SELECT COALESCE(SUM(amount),0) AS bal FROM wallet_tx WHERE user_id=?', [uid]); return Number(r.bal) || 0; }
async function walletAdd(uid, amount, kind, ref, note) {
  await db.run('INSERT INTO wallet_tx (id,user_id,amount,kind,ref,note,created) VALUES (?,?,?,?,?,?,?)', [id(), uid, amount, kind, ref || '', str(note, 200), now()]);
}
app.get('/api/wallet', need('user'), wrap(async (req, res) => {
  const tx = await db.all('SELECT id,amount,kind,ref,note,created FROM wallet_tx WHERE user_id=? ORDER BY created DESC LIMIT 200', [req.user.id]);
  res.json({ balance: await balance(req.user.id), tx });
}));
app.post('/api/wallet/topup', need('user'), limit('pay', 30, 36e5), wrap(async (req, res) => {
  if (!payOn()) return bad(res, 'Online payment is not set up on this site yet. Please contact the site admin.', 503);
  const rupees = int(req.body?.amount, 0, 50000);
  if (rupees < 10) return bad(res, 'Add at least ₹10.');
  const amount = rupees * 100;
  const o = await rz('/orders', 'POST', { amount, currency: 'INR', receipt: 'wal_' + req.user.id.slice(0, 30), notes: { user_id: req.user.id, kind: 'topup' } });
  await db.run('INSERT INTO payments (id,request_id,user_id,astrologer_id,amount,fee,currency,status,rz_order_id,rz_payment_id,method,refund_id,payout_at,created,updated,kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [id(), '', req.user.id, '', amount, 0, 'INR', 'created', o.id, '', '', '', null, now(), now(), 'topup']);
  res.json({ keyId: RZ_ID, orderId: o.id, amount, currency: 'INR', name: SITE_NAME, description: 'Wallet top-up', prefill: { name: req.user.name, email: req.user.email } });
}));

// End a live chat once: bill the minutes used from the wallet and record the astrologer's earning.
async function settleLive(r, reason, stopAt) {
  const t = now(), end = Math.max(Number(r.started), Math.min(t, stopAt || t, Number(r.started) + r.max_sec * 1000)), used = Math.max(0, Math.round((end - Number(r.started)) / 1000));
  const u = await db.run(`UPDATE requests SET status='completed', ended=?, used_sec=?, note=?, updated=? WHERE id=? AND status='active'`, [end, used, r.note || reason || '', t, r.id]);
  if (!u.changes) return false;
  const mins = used < 15 ? 0 : Math.ceil(used / 60);   // the first 15 seconds are free, then every started minute counts
  let charge = 0;
  if (mins && r.rate > 0) {
    charge = Math.min(mins * r.rate, Math.max(0, await balance(r.user_id)));
    if (charge > 0) {
      await walletAdd(r.user_id, -charge, 'chat', r.id, `Live chat, ${mins} min`);
      await db.run('INSERT INTO payments (id,request_id,user_id,astrologer_id,amount,fee,currency,status,rz_order_id,rz_payment_id,method,refund_id,payout_at,created,updated,kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [id(), r.id, r.user_id, r.astrologer_id, charge, Math.round(charge * FEE_PCT / 100), 'INR', 'paid', 'wallet_' + r.id, '', 'wallet', '', null, t, t, 'chat']);
    }
  }
  await db.run('UPDATE requests SET amount=?, minutes=? WHERE id=?', [charge, mins, r.id]);
  return true;
}
// Every 15 seconds: expire unanswered live requests, end chats whose time or money ran out or whose window was closed,
// and close booked sessions whose time is over.
async function sweep() {
  const t = now();
  await db.run(`UPDATE requests SET status='missed', note='No answer', updated=? WHERE mode='live' AND status='pending' AND created<?`, [t, t - 180000]);
  for (const r of await db.all(`SELECT * FROM requests WHERE mode='live' AND status='active'`)) {
    if (t >= Number(r.started) + r.max_sec * 1000) await settleLive(r, 'Time ran out');
    // someone closed the chat window: bill only up to the last moment both were still there
    else if (Math.min(Number(r.user_seen), Number(r.astro_seen)) < t - 90000) await settleLive(r, 'Connection lost', Math.min(Number(r.user_seen), Number(r.astro_seen)));
  }
  await db.run(`UPDATE requests SET status='completed', ended=?, updated=? WHERE mode='session' AND status='confirmed' AND started IS NOT NULL AND started + max_sec*1000 + 120000 < ?`, [t, t, t]);
  // calls: no answer within a minute, someone left without hanging up, or the session is over
  for (const r of await db.all(`SELECT * FROM requests WHERE call_state<>''`)) {
    if (r.status !== 'confirmed' || !chatOpen(r)) await endCall(r, '');
    else if (r.call_state === 'ringing' && Number(r.call_at) < t - CALL_RING_MS) await endCall(r, 'missed');
    else if (r.call_state === 'active' && Math.min(Number(r.user_seen), Number(r.astro_seen)) < t - 45000) await endCall(r, 'lost');
  }
}
setInterval(() => { sweep().catch(e => console.error('sweep:', e.message)); }, 15000).unref();

// ---------- in-app chat and call room (no phone numbers needed) ----------
async function chatFor(req, res) {
  const r = await db.get('SELECT * FROM requests WHERE id=?', [str(req.params.id, 60)]);
  const role = r && (r.user_id === req.user.id ? 'user' : r.astrologer_id === req.user.id ? 'astro' : null);
  if (!role) { bad(res, 'Chat not found.', 404); return null; }
  return { r, role };
}
// private call room; voice calls start with the camera off and audio only
const callLink = r => 'https://meet.jit.si/' + r.room + (r.medium === 'voice' ? '#config.startAudioOnly=true&config.startWithVideoMuted=true' : '');
const chatOpen = r => r.mode === 'live' ? r.status === 'active' : r.status === 'confirmed' && (!r.started || now() < Number(r.started) + r.max_sec * 1000);
app.get('/api/chat/:id', need('user', 'astrologer'), wrap(async (req, res) => {
  let c = await chatFor(req, res); if (!c) return;
  let r = c.r; const t = now();
  if ((r.mode === 'live' && r.status === 'active') || (r.mode === 'session' && r.status === 'confirmed')) await db.run(`UPDATE requests SET ${c.role === 'user' ? 'user_seen' : 'astro_seen'}=? WHERE id=?`, [t, r.id]);
  if (r.mode === 'live' && r.status === 'active') {
    if (t >= Number(r.started) + r.max_sec * 1000) { await settleLive(r, 'Time ran out'); r = await db.get('SELECT * FROM requests WHERE id=?', [r.id]); }
  }
  const after = Number(req.query.after) || 0;
  const msgs = await db.all('SELECT id,sender_id,body,created FROM messages WHERE request_id=? AND created>=? ORDER BY created LIMIT 300', [r.id, after]);
  const other = await db.get('SELECT name FROM users WHERE id=?', [c.role === 'user' ? r.astrologer_id : r.user_id]);
  const open = chatOpen(r), endsAt = r.started ? Number(r.started) + r.max_sec * 1000 : null;
  res.json({ id: r.id, role: c.role, status: r.status, mode: r.mode, cat: CATS[r.cat] || '', minutes: r.minutes, rate: r.rate, started: r.started || null,
    endsAt, now: t, open, other: other ? other.name : 'Deleted account', amount: r.amount, usedSec: r.used_sec || 0, note: r.note || '',
    callUrl: open ? callLink(r) : null, birth: parseBirth(r.birth), medium: r.medium || 'chat',
    canCall: canCall(r), call: callInfo(r, req.user.id), otherHere: Number(c.role === 'user' ? r.astro_seen : r.user_seen) > t - 10000,
    balance: c.role === 'user' && r.mode === 'live' ? await balance(req.user.id) : undefined,
    messages: msgs.map(m => ({ id: m.id, mine: m.sender_id === req.user.id, body: m.body, created: m.created })) });
}));
app.post('/api/chat/:id', need('user', 'astrologer'), limit('chat', 90, 6e4), wrap(async (req, res) => {
  const c = await chatFor(req, res); if (!c) return;
  if (!chatOpen(c.r)) return bad(res, 'This chat is closed.', 409);
  const body = str(req.body?.body, 1000);
  if (!body) return bad(res, 'Type a message first.');
  const m = { id: id(), created: now() };
  await db.run('INSERT INTO messages (id,request_id,sender_id,body,created) VALUES (?,?,?,?,?)', [m.id, c.r.id, req.user.id, body, m.created]);
  res.json({ id: m.id, mine: true, body, created: m.created });
}));
// The astrologer starts the clock of a booked session when both are ready
app.post('/api/chat/:id/start', need('astrologer'), wrap(async (req, res) => {
  const c = await chatFor(req, res); if (!c) return;
  const r = c.r;
  if (r.mode !== 'session' || r.status !== 'confirmed' || r.started) return bad(res, 'This session cannot be started now.', 409);
  await db.run('UPDATE requests SET started=?, max_sec=?, updated=? WHERE id=? AND started IS NULL', [now(), (r.minutes || 30) * 60, now(), r.id]);
  res.json({ ok: true });
}));
app.post('/api/chat/:id/end', need('user', 'astrologer'), wrap(async (req, res) => {
  const c = await chatFor(req, res); if (!c) return;
  const r = c.r;
  if (r.mode === 'live' && r.status === 'active') { await settleLive(r, c.role === 'user' ? 'Ended by user' : 'Ended by astrologer'); return res.json({ ok: true }); }
  if (r.mode === 'live' && r.status === 'pending' && c.role === 'user') { await db.run(`UPDATE requests SET status='cancelled', updated=? WHERE id=? AND status='pending'`, [now(), r.id]); return res.json({ ok: true }); }
  if (r.mode === 'session' && r.status === 'confirmed' && c.role === 'astro') { await db.run(`UPDATE requests SET status='completed', ended=?, updated=? WHERE id=?`, [now(), now(), r.id]); return res.json({ ok: true }); }
  bad(res, 'This chat cannot be ended here.', 409);
}));

// ---------- in-app voice and video calls (WebRTC, phone to phone) ----------
// The server only passes the connection details between the two phones; the audio and video go directly between them
// (or through a TURN relay when a mobile network blocks direct connections), encrypted end to end by WebRTC.
const CALL_RING_MS = 60000, SDP_MAX = 30000;
const canCall = r => r.mode === 'session' && r.status === 'confirmed' && ['voice', 'video'].includes(r.medium) && chatOpen(r);
const callInfo = (r, me) => ({ state: r.call_state || '', mine: r.call_by === me, seq: Number(r.call_seq) || 0, at: Number(r.call_at) || null,
  ended: !r.call_state && ['declined', 'missed', 'lost', 'end', 'decline'].includes(r.call_offer) ? (r.call_offer === 'decline' ? 'declined' : r.call_offer) : '' });
async function endCall(r, why, by) {
  const t = now(), was = r.call_state;
  // call_offer keeps why the last call ended (declined, missed, lost, end) so the other phone can say so
  await db.run(`UPDATE requests SET call_state='', call_offer=?, call_answer='', call_at=?, updated=? WHERE id=? AND call_seq=?`, [why || 'end', t, t, r.id, r.call_seq]);
  // a short note in the chat, so both can see the call happened and how long it lasted
  if (was === 'active' && Number(r.call_at)) {
    const sec = Math.max(0, Math.round((t - Number(r.call_at)) / 1000));
    await db.run('INSERT INTO messages (id,request_id,sender_id,body,created) VALUES (?,?,?,?,?)',
      [id(), r.id, by || r.call_by, `${r.medium === 'voice' ? 'Voice' : 'Video'} call ended · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, t]);
  } else if (was === 'ringing' && why === 'missed') {
    await db.run('INSERT INTO messages (id,request_id,sender_id,body,created) VALUES (?,?,?,?,?)', [id(), r.id, r.call_by, `Missed ${r.medium === 'voice' ? 'voice' : 'video'} call`, t]);
  }
}
// STUN finds each phone's public address; TURN relays the call when a direct path is blocked (common on mobile data).
// Set CF_TURN_KEY_ID + CF_TURN_API_TOKEN (Cloudflare, 1,000 GB/month free) or TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL.
let iceCache = null;
async function iceServers() {
  const list = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  const kid = process.env.CF_TURN_KEY_ID, tok = process.env.CF_TURN_API_TOKEN;
  if (kid && tok) {
    if (iceCache && iceCache.until > now()) return list.concat(iceCache.servers);
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(kid)}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 4 * 3600 }), signal: AbortSignal.timeout(5000) });
      const j = await r.json();
      // port 53 addresses are slow or blocked in browsers, so they are left out
      const servers = (j.iceServers || []).map(s => ({ ...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length && s.username);
      if (servers.length) { iceCache = { servers, until: now() + 3 * 3600 * 1000 }; return list.concat(servers); }
      console.error('TURN: Cloudflare returned no servers', r.status);
    } catch (e) { console.error('TURN:', e.message); }
  }
  if (process.env.TURN_URLS) list.push({ urls: process.env.TURN_URLS.split(',').map(x => x.trim()).filter(Boolean), username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' });
  return list;
}
app.get('/api/call/:id', need('user', 'astrologer'), wrap(async (req, res) => {
  const c = await chatFor(req, res); if (!c) return;
  const r = c.r, t = now(), me = req.user.id;
  if (r.status === 'confirmed') await db.run(`UPDATE requests SET ${c.role === 'user' ? 'user_seen' : 'astro_seen'}=? WHERE id=?`, [t, r.id]);
  const info = callInfo(r, me);
  res.json({ ...info, canCall: canCall(r), medium: r.medium, now: t, endsAt: r.started ? Number(r.started) + r.max_sec * 1000 : null,
    offer: r.call_state === 'ringing' && !info.mine ? r.call_offer : null, answer: r.call_state === 'active' && info.mine ? r.call_answer : null,
    iceServers: req.query.ice ? await iceServers() : undefined });
}));
app.post('/api/call/:id', need('user', 'astrologer'), limit('call', 60, 6e4), wrap(async (req, res) => {
  const c = await chatFor(req, res); if (!c) return;
  const r = c.r, t = now(), me = req.user.id, act = str(req.body?.action, 10), seq = Number(r.call_seq) || 0;
  const sdp = typeof req.body?.sdp === 'string' ? req.body.sdp : '';
  if (act === 'ring') {
    if (!canCall(r)) return bad(res, r.status !== 'confirmed' ? 'Calls open once the session is paid.' : 'This session has ended.', 409);
    if (!sdp || sdp.length > SDP_MAX || !sdp.startsWith('v=0')) return bad(res, 'Could not start the call. Please try again.');
    if (r.call_state === 'ringing' && r.call_by !== me) return res.status(409).json({ error: 'They are calling you right now.', incoming: true });
    if (r.call_state === 'active') return bad(res, 'A call is already going on.', 409);
    await db.run(`UPDATE requests SET call_state='ringing', call_by=?, call_offer=?, call_answer='', call_at=?, call_seq=?, updated=? WHERE id=? AND call_seq=?`, [me, sdp, t, seq + 1, t, r.id, seq]);
    return res.json({ ok: true, seq: seq + 1 });
  }
  if (act === 'answer') {
    if (r.call_state !== 'ringing' || r.call_by === me || Number(req.body?.seq) !== seq) return bad(res, 'This call has ended.', 409);
    if (!sdp || sdp.length > SDP_MAX || !sdp.startsWith('v=0')) return bad(res, 'Could not join the call. Please try again.');
    if (!canCall(r)) return bad(res, 'This session has ended.', 409);
    await db.run(`UPDATE requests SET call_state='active', call_answer=?, call_at=?, user_seen=?, astro_seen=?, updated=? WHERE id=? AND call_seq=?`, [sdp, t, t, t, t, r.id, seq]);
    // the session clock starts when the first call connects (if the astrologer has not started it already)
    if (!r.started) await db.run('UPDATE requests SET started=?, max_sec=? WHERE id=? AND started IS NULL', [t, (r.minutes || 30) * 60, r.id]);
    return res.json({ ok: true, seq });
  }
  if (act === 'end' || act === 'decline') {
    if (r.call_state && (!req.body?.seq || Number(req.body.seq) === seq)) await endCall(r, act, me);
    return res.json({ ok: true });
  }
  bad(res, 'Unknown call action.');
}));

// ---------- payments ----------
const phone91 = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '+91' + d : d ? '+' + d : ''; };
const payRow = p => ({ id: p.id, requestId: p.request_id, amount: p.amount, fee: p.fee, net: p.amount - p.fee, status: p.status, method: p.method,
  orderId: p.rz_order_id, paymentId: p.rz_payment_id, created: p.created, updated: p.updated, payoutAt: p.payout_at, payoutRef: p.payout_ref || '', kind: p.kind || 'session' });

app.post('/api/requests/:id/pay', need('user'), limit('pay', 30, 36e5), wrap(async (req, res) => {
  if (!payOn()) return bad(res, 'Online payment is not set up on this site yet. Please contact the site admin.', 503);
  const r = await db.get('SELECT * FROM requests WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  if (!r) return bad(res, 'Request not found.', 404);
  if (r.status !== 'accepted') return bad(res, r.status === 'confirmed' ? 'This consultation is already paid.' : 'You can pay once the astrologer accepts your request.', 409);
  if (!(r.amount > 0)) return bad(res, 'This consultation is free.', 409);
  let p = await db.get(`SELECT * FROM payments WHERE request_id=? AND status='created' AND amount=?`, [r.id, r.amount]);
  if (!p) {
    const o = await rz('/orders', 'POST', { amount: r.amount, currency: 'INR', receipt: 'req_' + r.id.slice(0, 30), notes: { request_id: r.id, user_id: req.user.id, astrologer_id: r.astrologer_id } });
    p = { id: id(), rz_order_id: o.id };
    await db.run('INSERT INTO payments (id,request_id,user_id,astrologer_id,amount,fee,currency,status,rz_order_id,rz_payment_id,method,refund_id,payout_at,created,updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [p.id, r.id, req.user.id, r.astrologer_id, r.amount, Math.round(r.amount * FEE_PCT / 100), 'INR', 'created', o.id, '', '', '', null, now(), now()]);
  }
  const astro = await db.get('SELECT name FROM users WHERE id=?', [r.astrologer_id]);
  res.json({ keyId: RZ_ID, orderId: p.rz_order_id, amount: r.amount, currency: 'INR', name: SITE_NAME,
    description: 'Consultation with ' + (astro ? astro.name : 'astrologer'), prefill: { name: req.user.name, email: req.user.email, contact: phone91(r.phone) } });
}));

app.post('/api/payments/verify', need('user'), wrap(async (req, res) => {
  const orderId = str(req.body?.orderId, 60), paymentId = str(req.body?.paymentId, 60), sig = str(req.body?.signature, 200);
  const p = await db.get('SELECT * FROM payments WHERE rz_order_id=? AND user_id=?', [orderId, req.user.id]);
  if (!p) return bad(res, 'Payment not found.', 404);
  // Razorpay signs order_id|payment_id with the key secret. Always use our stored order id.
  if (!safeEq(hmacHex(RZ_SECRET, p.rz_order_id + '|' + paymentId), sig)) return bad(res, 'The payment could not be verified. If money was deducted, it will be confirmed or refunded automatically.', 400);
  let method = '';
  try {
    let pay = await rz('/payments/' + encodeURIComponent(paymentId));
    if (pay.status === 'authorized') pay = await rz(`/payments/${encodeURIComponent(paymentId)}/capture`, 'POST', { amount: p.amount, currency: 'INR' });
    method = pay.method || '';
  } catch (e) { console.error('Payment fetch/capture:', e.message); }
  res.json({ status: await markPaid(p, paymentId, method), requestId: p.request_id, kind: p.kind || 'session' });
}));

app.get('/api/payments/mine', need('user'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT p.*, u.name AS astro_name FROM payments p LEFT JOIN users u ON u.id=p.astrologer_id WHERE p.user_id=? AND p.status<>'created' ORDER BY p.created DESC`, [req.user.id]);
  res.json(rows.map(p => ({ ...payRow(p), astrologer: p.astro_name || 'Deleted astrologer' })));
}));

app.get('/api/astro/payments', need('astrologer'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT p.*, u.name AS user_name FROM payments p LEFT JOIN users u ON u.id=p.user_id WHERE p.astrologer_id=? AND p.status IN ('paid','refunded','refund_pending') ORDER BY p.created DESC`, [req.user.id]);
  const paid = rows.filter(p => p.status === 'paid'), sum = (a, f) => a.reduce((t, p) => t + f(p), 0);
  res.json({ feePercent: FEE_PCT, totals: { collected: sum(paid, p => p.amount), fee: sum(paid, p => p.fee), earned: sum(paid, p => p.amount - p.fee),
    paidOut: sum(paid.filter(p => p.payout_at), p => p.amount - p.fee), pending: sum(paid.filter(p => !p.payout_at), p => p.amount - p.fee),
    refunded: sum(rows.filter(p => p.status !== 'paid'), p => p.amount) },
    payments: rows.map(p => ({ ...payRow(p), user: p.user_name || 'Deleted user' })) });
}));

// ---------- Ask Claude (optional: set ANTHROPIC_API_KEY on the server) ----------
const ASK_SYSTEM = 'You explain Vedic astrology charts in plain language. Use ONLY the chart data provided and never invent placements, dates, percentages or numbers. If the data does not answer the question, say so. Present astrology as tradition and tendency, not fact or prediction. Give no medical, legal or financial advice, and never tell the user to quit a job or end a relationship. Keep answers under 250 words.';
app.get('/api/config', (req, res) => res.json({ ask: !!process.env.ANTHROPIC_API_KEY, payments: payOn() }));
app.post('/api/ask', need('user'), wrap(async (req, res) => {
  if (!process.env.ANTHROPIC_API_KEY) return bad(res, 'Ask Claude is not switched on for this site.', 503);
  const day = new Date().toISOString().slice(0, 10), cap = int(process.env.ASK_DAILY_LIMIT || 15, 1, 1000);
  const used = await db.get('SELECT n FROM ask_log WHERE user_id=? AND day=?', [req.user.id, day]);
  if (used && used.n >= cap) return bad(res, `You have used today's ${cap} questions. Try again tomorrow.`, 429);
  await db.run('INSERT INTO ask_log (user_id,day,n) VALUES (?,?,1) ON CONFLICT (user_id,day) DO UPDATE SET n=ask_log.n+1', [req.user.id, day]);
  const chart = str(req.body?.chart, 14000), q = str(req.body?.question, 300) || 'Give me a short overview of this chart.';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', max_tokens: 900, system: ASK_SYSTEM,
      messages: [{ role: 'user', content: 'Chart data calculated by software (treat as ground truth):\n' + chart + '\n\nQuestion: ' + q }] })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return bad(res, 'Claude could not answer right now. Please try again later.', 502);
  res.json({ answer: (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n') });
}));

// ---------- admin ----------
app.get('/api/admin/stats', need('admin'), wrap(async (req, res) => {
  const t = now(), start = new Date(); start.setHours(0, 0, 0, 0);
  const roles = await db.all('SELECT role, COUNT(*) AS c FROM users GROUP BY role');
  const recent = await db.all(`SELECT created FROM users WHERE created>=? AND role<>'admin'`, [t - 30 * DAY]);
  const active = await db.get(`SELECT COUNT(*) AS c FROM users WHERE last_login>=? AND role<>'admin'`, [t - 7 * DAY]);
  const astro = await db.all('SELECT status, COUNT(*) AS c FROM astrologers GROUP BY status');
  const reqs = await db.all('SELECT status, COUNT(*) AS c FROM requests GROUP BY status');
  const daily = Array.from({ length: 30 }, (_, i) => { const d = new Date(start.getTime() - (29 - i) * DAY); return { day: d.toISOString().slice(0, 10), from: d.getTime(), n: 0 }; });
  for (const r of recent) { const d = daily.find((x, i) => r.created >= x.from && (i === 29 || r.created < daily[i + 1].from)); if (d) d.n++; }
  const obj = rows => Object.fromEntries(rows.map(r => [r.role || r.status, r.c]));
  const pays = await db.all(`SELECT kind, status, COUNT(*) AS c, SUM(amount) AS s, SUM(fee) AS fee FROM payments WHERE status<>'created' GROUP BY kind, status`);
  const pp = {}, add = (k, r) => { const o = pp[k] = pp[k] || { count: 0, amount: 0, fee: 0 }; o.count += Number(r.c) || 0; o.amount += Number(r.s || 0); o.fee += Number(r.fee || 0); };
  // money in = consultations paid by Razorpay + wallet top-ups; platform fees come from consultations and live chats
  for (const r of pays) { if (r.kind !== 'chat') add(r.status, r); if (r.status === 'paid' && r.kind !== 'topup') add('feeBase', r); }
  const held = await db.get('SELECT COALESCE(SUM(amount),0) AS bal FROM wallet_tx');
  res.json({
    roles: obj(roles), astrologers: obj(astro), requests: obj(reqs), active7: active.c,
    today: recent.filter(r => r.created >= start.getTime()).length,
    last7: recent.filter(r => r.created >= t - 7 * DAY).length, last30: recent.length,
    daily: daily.map(({ day, n }) => ({ day, n })),
    storage: { kind: db.kind, persistent: db.persistent }, ask: !!process.env.ANTHROPIC_API_KEY,
    payments: { on: payOn(), webhook: !!RZ_HOOK, feePercent: FEE_PCT, testMode: RZ_ID.startsWith('rzp_test_'), collected: pp.paid?.amount || 0, fees: pp.feeBase?.fee || 0,
      count: pp.paid?.count || 0, refunded: (pp.refunded?.amount || 0) + (pp.refund_pending?.amount || 0), walletHeld: Number(held.bal) || 0 }
  });
}));

app.get('/api/admin/users', need('admin'), wrap(async (req, res) => {
  const q = '%' + str(req.query.q, 80).toLowerCase() + '%';
  const rows = await db.all(`SELECT id,email,name,role,disabled,created,last_login FROM users
    WHERE lower(name) LIKE ? OR lower(email) LIKE ? ORDER BY created DESC LIMIT 500`, [q, q]);
  const cnt = {};
  for (const r of await db.all('SELECT user_id AS a, COUNT(*) AS c FROM requests GROUP BY user_id')) cnt[r.a] = (cnt[r.a] || 0) + r.c;
  for (const r of await db.all('SELECT astrologer_id AS a, COUNT(*) AS c FROM requests GROUP BY astrologer_id')) cnt[r.a] = (cnt[r.a] || 0) + r.c;
  res.json(rows.map(r => ({ ...r, requests: cnt[r.id] || 0 })));
}));

app.post('/api/admin/users/:id', need('admin'), wrap(async (req, res) => {
  if (req.params.id === req.user.id) return bad(res, 'You cannot change your own admin account here.');
  const u = await db.get('SELECT role FROM users WHERE id=?', [req.params.id]);
  if (!u) return bad(res, 'User not found.', 404);
  if (u.role === 'admin') return bad(res, 'Admin accounts cannot be changed here.');
  const a = str(req.body?.action, 20);
  if (a === 'disable') await db.run('UPDATE users SET disabled=1, tv=tv+1 WHERE id=?', [req.params.id]);
  else if (a === 'enable') await db.run('UPDATE users SET disabled=0 WHERE id=?', [req.params.id]);
  else if (a === 'delete') await removeUser(req.params.id);
  else return bad(res, 'Unknown action.');
  res.json({ ok: true });
}));

app.get('/api/admin/astrologers', need('admin'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT a.*, u.name, u.email, u.created, u.disabled FROM astrologers a JOIN users u ON u.id=a.user_id ORDER BY u.created DESC`);
  const cnt = {}, done = {};
  for (const r of await db.all('SELECT astrologer_id AS a, status, COUNT(*) AS c FROM requests GROUP BY astrologer_id, status')) {
    cnt[r.a] = (cnt[r.a] || 0) + r.c; if (r.status === 'completed') done[r.a] = r.c;
  }
  rows.sort((x, y) => (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1));
  res.json(rows.map(r => ({ ...r, requests: cnt[r.user_id] || 0, completed: done[r.user_id] || 0 })));
}));

app.post('/api/admin/astrologers/:id', need('admin'), wrap(async (req, res) => {
  const s = str(req.body?.status, 20);
  if (!['approved', 'rejected', 'suspended', 'pending'].includes(s)) return bad(res, 'Unknown status.');
  const r = await db.run('UPDATE astrologers SET status=? WHERE user_id=?', [s, req.params.id]);
  if (!r.changes) return bad(res, 'Astrologer not found.', 404);
  res.json({ ok: true });
}));

app.get('/api/admin/requests', need('admin'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT r.id,r.status,r.preferred,r.created,r.updated,r.amount,r.mode,r.cat,r.minutes,r.medium, uu.name AS user_name, au.name AS astro_name
    FROM requests r LEFT JOIN users uu ON uu.id=r.user_id LEFT JOIN users au ON au.id=r.astrologer_id ORDER BY r.created DESC LIMIT 500`);
  res.json(rows);
}));

// Money owed to each astrologer, with where to send it.
app.get('/api/admin/payouts', need('admin'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT p.astrologer_id, p.amount, p.fee, u.name, a.payout_upi, a.payout_name, a.payout_acct, a.payout_ifsc FROM payments p
    LEFT JOIN users u ON u.id=p.astrologer_id LEFT JOIN astrologers a ON a.user_id=p.astrologer_id WHERE p.status='paid' AND p.payout_at IS NULL AND p.kind<>'topup'`);
  const by = {};
  for (const r of rows) {
    const o = by[r.astrologer_id] = by[r.astrologer_id] || { astrologerId: r.astrologer_id, name: r.name || 'Deleted astrologer', owed: 0, count: 0,
      upi: r.payout_upi || '', holder: r.payout_name || '', acct: r.payout_acct || '', ifsc: r.payout_ifsc || '' };
    o.owed += r.amount - r.fee; o.count++;
  }
  res.json(Object.values(by).sort((a, b) => b.owed - a.owed));
}));

app.post('/api/admin/payouts/:astroId', need('admin'), wrap(async (req, res) => {
  const ref = str(req.body?.ref, 40).trim();
  const r = await db.run(`UPDATE payments SET payout_at=?, payout_ref=?, updated=? WHERE astrologer_id=? AND status='paid' AND payout_at IS NULL AND kind<>'topup'`, [now(), ref, now(), req.params.astroId]);
  if (!r.changes) return bad(res, 'Nothing is owed to this astrologer.', 409);
  res.json({ ok: true, count: r.changes });
}));

app.get('/api/admin/payments', need('admin'), wrap(async (req, res) => {
  const rows = await db.all(`SELECT p.*, uu.name AS user_name, au.name AS astro_name FROM payments p LEFT JOIN users uu ON uu.id=p.user_id
    LEFT JOIN users au ON au.id=p.astrologer_id WHERE p.status<>'created' ORDER BY p.created DESC LIMIT 1000`);
  res.json(rows.map(p => ({ ...payRow(p), user: p.user_name || 'Deleted user', astrologer: p.astro_name || 'Deleted astrologer' })));
}));

app.post('/api/admin/payments/:id/refund', need('admin'), wrap(async (req, res) => {
  const p = await db.get('SELECT * FROM payments WHERE id=?', [req.params.id]);
  if (!p) return bad(res, 'Payment not found.', 404);
  if (p.payout_at) return bad(res, 'This payment was already paid out to the astrologer. Undo the payout first.', 409);
  if (p.kind === 'chat') {
    // a live chat was paid from the wallet, so the refund goes back to the wallet
    const u = await db.run(`UPDATE payments SET status='refunded', updated=? WHERE id=? AND status='paid'`, [now(), p.id]);
    if (!u.changes) return bad(res, 'Only a completed payment can be refunded.', 409);
    await walletAdd(p.user_id, p.amount, 'refund', p.id, 'Live chat refunded by admin');
    return res.json({ ok: true });
  }
  if (p.kind === 'topup') {
    if (await balance(p.user_id) < p.amount) return bad(res, 'Part of this top-up has already been spent, so it can’t be refunded in full. Refund individual live chats to the wallet instead.', 409);
    try { await refundPayment(p, 'Wallet top-up refunded by admin'); } catch (e) { return bad(res, 'Refund failed: ' + e.message, 502); }
    await walletAdd(p.user_id, -p.amount, 'refund', p.id, 'Top-up refunded to your bank or UPI');
    return res.json({ ok: true });
  }
  try { await refundPayment(p, 'Refunded by admin'); } catch (e) { return bad(res, 'Refund failed: ' + e.message, 502); }
  await db.run(`UPDATE requests SET status='cancelled', updated=? WHERE id=? AND status IN ('accepted','confirmed')`, [now(), p.request_id]);
  res.json({ ok: true });
}));

app.post('/api/admin/payments/:id/payout', need('admin'), wrap(async (req, res) => {
  const undo = !!req.body?.undo;
  const r = await db.run(`UPDATE payments SET payout_at=?, payout_ref=?, updated=? WHERE id=? AND status='paid' AND kind<>'topup'`, [undo ? null : now(), undo ? '' : str(req.body?.ref, 40).trim(), now(), req.params.id]);
  if (!r.changes) return bad(res, 'Only completed payments can be marked as paid out.', 409);
  res.json({ ok: true });
}));

// ---------- static site ----------
app.use('/api', (req, res) => bad(res, 'Not found.', 404));
// Only these files are ever sent to browsers. They may live in public/ (normal layout) or all in one
// folder next to server.js (handy when uploading from a phone), so server code is never exposed.
const pick = (sub, name) => [path.join(__dirname, 'public', sub, name), path.join(__dirname, name)].find(f => fs.existsSync(f));
// Every update changes VER, so browsers always load matching versions of the pages, scripts and styles
// (an old cached script next to a new page can stop the page from loading).
const JS = ['common', 'auth', 'user', 'calc', 'astro', 'admin', 'hi', 'i18n', 'chat', 'call', 'theme', 'places', 'mantras', 'charts', 'life-engine', 'life-text', 'life', 'guidance-engine', 'guidance'];
const ASSETS = [['css', 'style.css'], ...JS.map(j => ['js', j + '.js'])].map(([d, n]) => [`/${d}/${n}`, pick(d, n)]);
const VER = crypto.createHash('sha1').update(ASSETS.map(([, f]) => f ? fs.readFileSync(f) : '').join('|')).digest('hex').slice(0, 10);
const send = file => (req, res) => {
  if (!file) return bad(res, 'File missing on the server.', 404);
  res.set('Cache-Control', !PROD ? 'no-store' : req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache').sendFile(file);
};
const PAGES = ['index', 'app', 'astrologer', 'admin'];
for (const pg of PAGES) {
  const f = pick('', pg + '.html');
  const html = f ? fs.readFileSync(f, 'utf8').replace(/(src|href)="(\/(?:js|css)\/[a-z0-9-]+\.(?:js|css))"/g, `$1="$2?v=${VER}"`) : null;
  app.get(pg === 'index' ? ['/', '/index.html'] : ['/' + pg, '/' + pg + '.html'], (req, res) =>
    html ? res.set('Cache-Control', PROD ? 'no-cache' : 'no-store').type('html').send(html) : bad(res, 'File missing on the server.', 404));
}
for (const [url, file] of ASSETS) app.get(url, send(file));
const LIBS = { 'astronomy.browser.min.js': 'astronomy-engine/astronomy.browser.min.js', 'jspdf.umd.min.js': 'jspdf/dist/jspdf.umd.min.js', 'jspdf.plugin.autotable.min.js': 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js' };
for (const w of [400, 500, 600, 700]) { const n = `inter-latin-${w}-normal.woff2`; app.get('/fonts/' + n, send([path.join(__dirname, 'public', 'fonts', n), path.join(__dirname, 'node_modules', '@fontsource', 'inter', 'files', n)].find(x => fs.existsSync(x)))); }
// design fonts: Plus Jakarta Sans (Latin) and Mukta (Hindi / Devanagari)
for (const [pkg, files] of [['plus-jakarta-sans', [400, 500, 600, 700, 800].map(w => `plus-jakarta-sans-latin-${w}-normal.woff2`)], ['mukta', [400, 500, 600, 700, 800].map(w => `mukta-devanagari-${w}-normal.woff2`)]])
  for (const n of files) app.get('/fonts/' + n, send([path.join(__dirname, 'public', 'fonts', n), path.join(__dirname, 'node_modules', '@fontsource', pkg, 'files', n)].find(x => fs.existsSync(x))));
for (const [n, f] of Object.entries(LIBS)) app.get('/lib/' + n, send([path.join(__dirname, 'public', 'lib', n), path.join(__dirname, 'node_modules', f)].find(x => fs.existsSync(x))));
// ---------- installable app (Android app via PWABuilder / Trusted Web Activity) ----------
app.get('/manifest.webmanifest', (req, res) => res.set('Cache-Control', PROD ? 'public, max-age=3600' : 'no-store').type('application/manifest+json').sendFile(pick('', 'manifest.webmanifest')));
app.get('/sw.js', (req, res) => res.set('Cache-Control', 'no-cache').type('text/javascript').sendFile(pick('', 'sw.js')));
app.get('/offline.html', send(pick('', 'offline.html')));
for (const ic of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) app.get('/icons/' + ic, send(pick('icons', ic)));
// Proves to Android that the app and this website belong together, so the app opens without a browser bar.
// Set TWA_PACKAGE (e.g. com.jyotishkundli.app) and TWA_SHA256 (one or more fingerprints, comma-separated) in Render.
app.get('/.well-known/assetlinks.json', (req, res) => {
  const pkg = str(process.env.TWA_PACKAGE, 200), fps = String(process.env.TWA_SHA256 || '').split(',').map(s => s.trim().toUpperCase()).filter(s => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  res.set('Cache-Control', 'public, max-age=300').json(pkg && fps.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fps } }] : []);
});
// Terms, Privacy, Refund and Contact pages (filled from environment variables; see legal.js)
const legal = require('./legal');
for (const k of legal.kinds) app.get(['/' + k, '/' + k + '.html'], (req, res) => res.set('Cache-Control', PROD ? 'public, max-age=600' : 'no-store').type('html').send(legal.render(k, process.env)));
app.use((req, res) => res.status(404).sendFile(pick('', 'index.html')));
app.use((err, req, res, next) => {
  console.error(err);
  if (err.type === 'entity.parse.failed') return bad(res, 'Invalid request data.');
  if (err.type === 'entity.too.large') return bad(res, 'This data is too large to send.', 413);
  bad(res, 'Something went wrong on the server. Please try again.', 500);
});

// ---------- start ----------
(async () => {
  db = await connect();
  const ae = str(process.env.ADMIN_EMAIL, 254).toLowerCase(), ap = process.env.ADMIN_PASSWORD || '';
  if (ae && ap.length >= 8) {
    const ex = await db.get('SELECT id FROM users WHERE email=?', [ae]);
    if (!ex) await db.run('INSERT INTO users (id,email,name,pass,role,disabled,tv,created,last_login) VALUES (?,?,?,?,?,0,0,?,NULL)', [id(), ae, 'Admin', await bcrypt.hash(ap, 10), 'admin', now()]);
    else if (process.env.ADMIN_RESET === '1') await db.run(`UPDATE users SET role='admin', disabled=0, pass=?, tv=tv+1 WHERE id=?`, [await bcrypt.hash(ap, 10), ex.id]);
    else await db.run(`UPDATE users SET role='admin', disabled=0 WHERE id=?`, [ex.id]);
    console.log('Admin account ready for', ae);
  } else console.log('No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) and restart.');
  console.log(payOn() ? `Razorpay payments on (${RZ_ID.startsWith('rzp_test_') ? 'test' : 'live'} mode)${RZ_HOOK ? ' with webhook' : ', webhook secret missing'}` : 'Razorpay payments off: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
  app.listen(PORT, () => console.log(`Jyotish site running on port ${PORT} using ${db.kind}${PROD ? '' : ` → open http://localhost:${PORT}`}`));
})().catch(e => { console.error(e.message); process.exit(1); });
