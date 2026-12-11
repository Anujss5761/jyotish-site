// Shared helpers for every page
// Installable app: register the small offline helper (not in the preview)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.JK_PREVIEW) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { }));
// Opened as a file or with a static server (like VS Code Live Server)? The pages need the Node server for accounts and data.
(() => {
  if (window.JK_PREVIEW) return;
  const show = () => {
    if (document.getElementById('need-server-js')) return;
    const d = document.createElement('div'); d.id = 'need-server-js'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99;background:#fff3cd;color:#3d2c00;border:1px solid #e0b84c;border-radius:10px;padding:12px 14px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.15)';
    d.innerHTML = '<b>This page needs the website server.</b> Opening the pages with Live Server or another static server can’t load accounts or data. In VS Code’s terminal, inside the project folder, run <code>npm install</code> once, then <code>npm start</code>, and open <a href="http://localhost:3000">http://localhost:3000</a>. On the internet, use your Render link.';
    (document.body || document.documentElement).appendChild(d);
  };
  const check = () => fetch('/api/config', { credentials: 'same-origin' }).then(r => { if (!(r.headers.get('content-type') || '').includes('json')) show(); }).catch(show);
  if (location.protocol !== 'file:') check();
})();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = ms => ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtTime = ms => ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const LABEL = { refund_pending: 'refund pending', accepted: 'accepted, payment due', confirmed: 'confirmed', active: 'live now', missed: 'missed' };
const badge = s => `<span class="badge b-${esc(s)}">${esc(LABEL[s] || String(s).replace(/_/g, ' '))}</span>`;
const rupees = paise => '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
// Consultation categories (same list as the server) and per-minute price text
const CATS = { career: 'Career and job', business: 'Business and money', marriage: 'Marriage and matching', love: 'Love and relationships', family: 'Family and children',
  health: 'Health', education: 'Education and exams', vastu: 'Vastu', numerology: 'Numerology', tarot: 'Tarot and palmistry' };
// Birth details card shown to the astrologer (requests, incoming chats and the chat window)
const birthCard = (b, title = 'Birth details') => {
  if (!b) return '';
  const [y, m, d] = String(b.dob).split('-').map(Number), dt = new Date(y, m - 1, d);
  let t = 'Not known';
  if (b.tob) { const [h, mi] = b.tob.split(':').map(Number); t = `${(h % 12) || 12}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  return `<div class="bd"><div class="bd-hd">${title}</div><dl>${row('Name', b.name)}${row('Gender', b.gender)}${row('Date of birth', dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))}${row('Time of birth', t)}${row('Place of birth', b.place)}</dl></div>`;
};
const MEDIUM = { chat: 'Chat', voice: 'Voice call', video: 'Video call' };
const perMin = paise => paise > 0 ? rupees(paise) + '/min' : 'Free';
const METHOD = { upi: 'UPI', wallet: 'Wallet', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' };
// Load Razorpay's checkout script once, only when someone pays
let rzpLoading = null;
const loadRazorpay = () => rzpLoading || (rzpLoading = new Promise((res, rej) => {
  if (window.Razorpay) return res();
  const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = () => res(); s.onerror = () => { rzpLoading = null; rej(new Error('Could not load Razorpay. Check your connection and try again.')); };
  document.head.appendChild(s);
}));

async function api(path, opts = {}) {
  const o = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
  if (opts.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
  let r;
  try { r = await fetch(path, o); } catch (e) { throw new Error('Could not reach the server. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; e.data = j; throw e; }
  return j;
}

// Redirect to the right page for a role
const home = role => role === 'admin' ? '/admin.html' : role === 'astrologer' ? '/astrologer.html' : '/app.html';

// Require a signed-in user with one of the given roles; returns /api/me data
async function requireRole(...roles) {
  try {
    const me = await api('/api/me');
    if (roles.length && !roles.includes(me.user.role)) { location.replace(home(me.user.role)); return new Promise(() => { }); }
    return me;
  } catch (e) { location.replace('/'); return new Promise(() => { }); }
}

function wireHeader(me) {
  document.querySelectorAll('[data-who]').forEach(e => { e.textContent = me.user.name; });
  document.querySelectorAll('[data-initials]').forEach(e => { e.textContent = initials(me.user.name); });
  const w = $('who'); if (w) w.textContent = me.user.name;
  const out = async () => { await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => { }); location.replace('/'); };
  document.querySelectorAll('[data-logout], #logout').forEach(b => { b.onclick = out; });
}

// Navigation: every button with data-v="name" (sidebar and bottom bar) shows <section id="v-name">
function wireTabs(onShow) {
  const bs = [...document.querySelectorAll('[data-v]')];
  const views = [...new Set(bs.map(b => b.dataset.v))];
  const show = (v, focus) => {
    bs.forEach(b => { if (b.dataset.v === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    views.forEach(x => { const s = $('v-' + x); if (s) s.hidden = x !== v; });
    const cur = bs.find(b => b.dataset.v === v);
    if (cur) document.title = (cur.dataset.t || cur.textContent.trim()) + ' | Jyotish Kundli';
    if (onShow) onShow(v);
    history.replaceState(null, '', '#' + v);
    window.scrollTo(0, 0);
    if (focus) { const h = document.querySelector('#v-' + v + ' h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  };
  bs.forEach(b => b.addEventListener('click', () => show(b.dataset.v, true)));
  const start = location.hash.slice(1);
  show(views.includes(start) ? start : views[0]);
  return show;
}

// In-page confirmation (works everywhere, unlike the browser's confirm pop-up)
function askConfirm(msg, okText = 'Confirm') {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<p>${esc(msg)}</p><div class="row"><button type="button" class="btn-ghost" data-r="0">Cancel</button><button type="button" class="btn-no" data-r="1">${esc(okText)}</button></div>`;
    document.body.appendChild(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener('click', e => { const r = e.target.dataset && e.target.dataset.r; if (r !== undefined) done(r === '1'); });
    d.addEventListener('cancel', e => { e.preventDefault(); done(false); });
    d.showModal();
  });
}
