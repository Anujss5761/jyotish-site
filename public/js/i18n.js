/* English / Hindi switch. Translates visible text in place and restores it when switched back.
   Text is matched exactly, or as a template where numbers, names and “quoted mantras” become slots. */
(function () {
  const W = window, D = document, LS = 'jk-lang';
  const HI = W.JK_HI || { phrases: {}, tokens: {} };
  let lang = 'en';
  try { lang = localStorage.getItem(LS) === 'hi' ? 'hi' : 'en'; } catch (e) {}

  const orig = new WeakMap();      // text node -> original English
  const origAttr = new WeakMap();  // element -> {attr: original}
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
  const extra = new Set();         // user names etc. that pass through untouched

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let tokRe = null;
  function buildTokRe() {
    const names = [...Object.keys(HI.tokens), ...extra].filter(Boolean).sort((a, b) => b.length - a.length);
    tokRe = new RegExp('(“[^”]*”|"[^"]*"|' + (names.length ? names.map(esc).join('|') + '|' : '') + '\\d+(?:[.,:/-]\\d+)*)', 'g');
  }
  // Turn a string into {key, slots}; slots keep the original pieces.
  function templ(s) {
    if (!tokRe) buildTokRe();
    const slots = [];
    const key = s.replace(tokRe, (m, _a, off) => {
      // only treat names as tokens on word boundaries
      const pre = s[off - 1], post = s[off + m.length];
      if (/^[A-Za-z]/.test(m) && ((pre && /[A-Za-z]/.test(pre)) || (post && /[A-Za-z]/.test(post)))) return m;
      slots.push(m); return '{' + (slots.length - 1) + '}';
    });
    return { key, slots };
  }
  const tokHi = m => (m in HI.tokens) ? HI.tokens[m] : m;
  const MONS = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December|\d+)$/;
  // "Sun" next to a date or month is the weekday, not the planet
  const slotHi = (sl, i) => (sl[i] === 'Sun' && (MONS.test(sl[i - 1] || '') || MONS.test(sl[i + 1] || ''))) ? 'रवि' : tokHi(sl[i]);
  const VALUE_LABELS = new Set(['Name', 'Gender', 'Place of birth', 'Date of birth', 'Time of birth', 'Place', 'City', 'Phone', 'Email']);
  const strip = (x, c) => x == null ? null : x.replace(new RegExp('\\s*' + c + '$'), '');
  function tr(s) {
    const t = s.replace(/\s+/g, ' ').trim();
    if (!t || !/[A-Za-z]/.test(t)) return null;
    if (HI.phrases[t] != null) return HI.phrases[t];
    const { key, slots } = templ(t);
    if (slots.length && HI.phrases[key] != null) return HI.phrases[key].replace(/\{(\d+)\}/g, (_, i) => slotHi(slots, +i));
    // only names, numbers and punctuation: translate the names
    if (slots.length && !/[A-Za-z]/.test(key)) return key.replace(/\{(\d+)\}/g, (_, i) => slotHi(slots, +i));
    // sentence by sentence, then clause by clause
    for (const sp of [/(?<=[.!?])\s+(?=[A-Z{“(\d₹])/, /;\s+/]) {
      const parts = t.split(sp);
      if (parts.length > 1) { const hs = parts.map(x => tr(x)); if (hs.every(x => x != null)) return hs.join(sp.source.startsWith(';') ? '; ' : ' '); }
    }
    if (t === 'Sun' && lastWkd) return 'रवि';
    if (HI.tokens[t] != null) return HI.tokens[t];
    // "..., preferred time: <what the user typed>"
    let pt = t.match(/^(.*?), preferred time: (.+)$/); if (pt) { const a = tr(pt[1]); if (a) return a + ', पसंदीदा समय: ' + (tr(pt[2]) ?? pt[2]); }
    // "Label: rest"
    const m = t.match(/^([^:]{1,60}):\s+(.+)$/);
    if (m) {
      const a = tr(m[1]) ?? strip(tr(m[1] + ':'), ':'), b = tr(m[2]);
      if (a && b) return a + ': ' + b;
      // labels whose value is something a person typed (a name, a town): translate the label, keep the value
      if (a && VALUE_LABELS.has(m[1])) return a + ': ' + m[2];
    }
    // "thing (95%)" and "thing, 30 minutes"
    let r = t.match(/^(.+?)\s+\((\d+%?)\)$/); if (r) { const a = tr(r[1]); if (a) return a + ' (' + r[2] + ')'; }
    r = t.match(/^(.+), (\d+) minutes$/); if (r) { const a = tr(r[1]); if (a) return a + ', ' + r[2] + ' मिनट'; }
    // leading punctuation, missing or extra full stop
    r = t.match(/^([.,;:])\s*(.+)$/); if (r) { const a = tr(r[2]); if (a) return (r[1] === '.' ? '।' : r[1]) + ' ' + a; }
    if (/\.$/.test(t)) { const a = tr(t.slice(0, -1)); if (a) return a + '।'; }
    else if (!/[।:]$/.test(t) && HI.phrases[templ(t + '.').key] != null) return strip(tr(t + '.'), '।');
    return null;
  }
  let lastWkd = false;
  function doText(n) {
    const p = n.parentNode; lastWkd = !!(p && p.classList && p.classList.contains('wkd'));
    if (!orig.has(n)) orig.set(n, n.nodeValue);
    const en = orig.get(n);
    if (lang === 'en') { if (n.nodeValue !== en) n.nodeValue = en; return; }
    const h = tr(en);
    if (h != null) {
      const lead = en.match(/^\s*/)[0], trail = en.match(/\s*$/)[0];
      const v = lead + h + trail; if (n.nodeValue !== v) n.nodeValue = v;
    } else if (n.nodeValue !== en) n.nodeValue = en;
  }
  function doAttrs(el) {
    // an <option> without a value uses its text as the value: pin it before translating
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', orig.has(el.firstChild) ? orig.get(el.firstChild) : el.textContent);
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      let o = origAttr.get(el); if (!o) { o = {}; origAttr.set(el, o); }
      if (!(a in o)) o[a] = el.getAttribute(a);
      const v = lang === 'en' ? o[a] : (tr(o[a]) ?? o[a]);
      if (el.getAttribute(a) !== v) el.setAttribute(a, v);
    }
    if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button') && el.value) {
      let o = origAttr.get(el); if (!o) { o = {}; origAttr.set(el, o); }
      if (!('value' in o)) o.value = el.value;
      el.value = lang === 'en' ? o.value : (tr(o.value) ?? o.value);
    }
  }
  let busy = false;
  let nameSig = '';
  function walk(root) {
    if (!root) return;
    const pend = obs ? obs.takeRecords() : [];
    const sig = ((D.getElementById('n') || {}).value || '') + '|' + ((D.getElementById('p') || {}).value || '');
    if (sig !== nameSig) { nameSig = sig; names(); }
    busy = true;
    try {
      if (root.nodeType === 3) { if (!skip(root.parentNode)) doText(root); return; }
      if (root.nodeType !== 1 || skip(root)) return;
      doAttrs(root);
      const it = D.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        // text boxes: translate their hint text but never what people typed
        acceptNode: n => n.nodeType === 1 ? (skip(n) ? ((n.tagName === 'TEXTAREA' && !n.closest('[translate="no"],.notr') && doAttrs(n)), NodeFilter.FILTER_REJECT) : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT
      });
      let n; while ((n = it.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
    } finally { if (obs) obs.takeRecords(); busy = false; if (pend.length) onMut(pend); }
  }
  const skip = el => !el || (el.nodeType === 1 && (SKIP.has(el.tagName) || el.closest('[translate="no"],.notr')));

  function names() {
    const add = v => { v = (v || '').trim(); if (v && v.length > 1) v.split(/\s+/).concat(v).forEach(x => x.length > 1 && extra.add(x)); };
    try { add((D.getElementById('n') || {}).value); } catch (e) {}
    try { const pl = (D.getElementById('p') || {}).value; if (pl) { extra.add(pl.trim()); pl.split(/[,\s]+/).forEach(x => x.length > 1 && extra.add(x)); } } catch (e) {}
    try { (JSON.parse(localStorage.getItem('jk-profiles') || '[]') || []).forEach(p => add(p.n)); } catch (e) {}
    try { (((W.KV || {})['jk-profiles']) || []).forEach(p => add(p.n)); } catch (e) {}
    try { add(W.ME_NAME); } catch (e) {}
    tokRe = null;
  }

  let obs = null;
  function onMut(ms) {
    if (busy || lang === 'en') return;
    for (const m of ms) {
      if (m.type === 'characterData') { const n = m.target; if (orig.get(n) !== n.nodeValue && !busy) { orig.set(n, n.nodeValue); walk(n); } }
      else if (m.type === 'attributes') { const el = m.target, o = origAttr.get(el); if (o && m.attributeName in o) { const cur = el.getAttribute(m.attributeName); if (cur !== (tr(o[m.attributeName]) ?? o[m.attributeName])) { o[m.attributeName] = cur; } } doAttrsSafe(el); }
      else m.addedNodes.forEach(n => { if (n.nodeType === 3) orig.delete(n); walk(n); });
    }
  }
  obs = new MutationObserver(onMut);
  function doAttrsSafe(el) { busy = true; try { doAttrs(el); } finally { obs.takeRecords(); busy = false; } }

  function apply() {
    D.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
    D.documentElement.classList.toggle('lang-hi', lang === 'hi');
    names(); walk(D.body);
    D.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  }
  function set(l) { lang = l === 'hi' ? 'hi' : 'en'; try { localStorage.setItem(LS, lang); } catch (e) {} apply(); }

  // Same, for synchronous work such as building the PDF from the page text.
  function englishSync(fn) {
    if (lang === 'en') return fn();
    lang = 'en'; walk(D.body);
    try { return fn(); } finally { lang = 'hi'; walk(D.body); }
  }
  // Run something (like building a PDF from the page) with English text, then switch back.
  async function withEnglish(fn) {
    if (lang === 'en') return fn();
    const keep = lang; lang = 'en'; walk(D.body);
    try { return await fn(); } finally { lang = keep; apply(); }
  }

  D.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lang]'); if (b) { e.preventDefault(); set(b.dataset.lang); } });

  // the English text of an element, whatever language is showing
  const enText = el => { let t = ''; const w = D.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) t += orig.has(n) ? orig.get(n) : n.nodeValue; return t; };
  // other people's names (astrologers, users, chat partners) pass through untranslated
  const addNames = list => { let ch = false; for (const v of list || []) { const t = String(v || '').trim(); if (t.length > 1 && !extra.has(t)) { extra.add(t); ch = true; } } if (ch) { tokRe = null; if (lang === 'hi') walk(D.body); } };
  W.I18N = { addNames, enText, set, get: () => lang, apply, withEnglish, englishSync, tr, templ, refreshNames: () => { names(); } };
  const start = () => { apply(); obs.observe(D.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
