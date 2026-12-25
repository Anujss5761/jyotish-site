// Career & City Guidance: the section at the end of My kundli (user app), and the read-only view an astrologer sees
// when a user shares it. All maths runs in guidance-engine.js on the chart calc.js already calculated; this file
// only asks for the user's confirmed details, shows the results and saves them to the account.
(function () {
  const W = window, D = document, E = W.JKGuideEngine;
  const $ = id => D.getElementById(id);
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const call = (u, o) => (typeof api === 'function' ? api(u, o) : fetch(u, { method: (o && o.method) || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: o && o.body ? JSON.stringify(o.body) : undefined })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; } return j; }));
  const hash = s => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16).padStart(8, '0'); };
  const fmtDay = ms => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const PH_NAME = { student: 'Student', jobseeker: 'Job seeker', employee: 'Employee', business: 'Business owner', homemaker: 'Homemaker', retired: 'Retired' };
  const RCLS = { Favourable: 'fav', Neutral: 'neu', Challenging: 'chal' };
  const AREA = { career: 'Career', money: 'Money', peace: 'Peace of mind' };

  // ---------- rules (admin-editable, from the server) ----------
  let CFG = null, VER = 0, cfgP = null;
  function loadCfg() {
    if (!cfgP) cfgP = call('/api/guidance/config').then(j => {
      CFG = j.cfg; VER = j.version;
      const t = CFG && CFG.translations; // Hindi text the admin added for new rules
      if (t && typeof t === 'object' && W.JK_HI) { Object.assign(W.JK_HI.phrases, t); if (W.I18N && W.I18N.get() === 'hi') W.I18N.apply(); }
      if (W.I18N) W.I18N.addNames((CFG.cities || []).map(c => c[0]));
      return j;
    }).catch(e => { cfgP = null; throw e; });
    return cfgP;
  }
  const names = r => { if (!W.I18N || !r) return; const n = []; if (r.city) n.push(r.city.name); for (const s of r.suggestions || []) n.push(s.name); W.I18N.addNames(n); };

  // ---------- shared rendering (user and astrologer) ----------
  const meter = (label, v) => `<div class="cg-meter"><div class="cg-mt"><span>${h(label)}</span><b>${v}%</b></div><div class="track" role="img" aria-label="${h(label)} ${v}%"><span style="width:${Math.max(2, v)}%"></span></div></div>`;
  const rate = r => `<span class="cg-r cg-${RCLS[r] || 'neu'}">${h(r)}</span>`;
  const list = (a, cls = '') => a && a.length ? `<ul class="${cls}">${a.map(x => `<li>${h(x)}</li>`).join('')}</ul>` : '';
  const why = (title, body) => `<details class="cg-why"><summary>${h(title || 'Why this result?')}</summary>${body}</details>`;
  const disclaimer = () => `<p class="notice small cg-note">These results are guidance based on Vedic astrology, not a guarantee. The match score shows how well a field fits your birth chart; it is not a chance of success. Your skills, effort and choices matter most.</p>`;
  function accuracyNote(ta) {
    if (ta === 'unknown') return `<p class="notice small cg-warn"><b>Birth time not known.</b> The ascendant, houses and D10 chart depend on the exact birth time, so these results are much less reliable. Planet signs and periods are still useful.</p>`;
    if (ta === 'approx') return `<p class="notice small cg-warn"><b>Birth time is approximate.</b> If it is off by more than a few minutes, the houses and D10 chart can change, so treat these results as less reliable.</p>`;
    return '';
  }
  function profCard(p, i) {
    const reasons = (p.why || []).map(x => `<li class="cg-plus">${h(x.t)}</li>`).join('') + (p.against || []).map(x => `<li class="cg-minus">${h(x.t)}</li>`).join('');
    return `<article class="card cg-prof"><div class="cg-ph"><span class="cg-rank">${i + 1}</span><h3>${h(p.name)}</h3></div>
      ${meter('Astrological match score', p.score)}
      <div class="cg-cols"><div><h4>Strengths</h4>${list(p.strengths) || '<p class="small mut">—</p>'}</div><div><h4>Challenges</h4>${list(p.challenges) || '<p class="small mut">—</p>'}</div></div>
      <h4>Favourable periods</h4>${p.periods && p.periods.length ? `<ul>${p.periods.map(x => `<li>${h(x.text)}${x.now ? ' <span class="tag">running now</span>' : ''}</li>`).join('')}</ul>` : '<p class="small mut">No strongly favourable period in the next 12 years; steady effort works best.</p>'}
      <h4>Next steps</h4>${p.steps && p.steps.length ? `<ol>${p.steps.map(x => `<li>${h(x)}</li>`).join('')}</ol>` : ''}
      ${why('Why this result?', reasons ? `<ul class="cg-reasons">${reasons}</ul>` : '<p class="small mut">This field has no strong links in your chart either way.</p>')}
    </article>`;
  }
  function cityBlock(c, title) {
    if (!c) return '';
    const rows = Object.keys(AREA).map(k => `<div class="cg-crow"><span>${h(AREA[k])}</span>${rate(c.ratings[k])}</div>`).join('');
    const reasons = Object.keys(AREA).map(k => `<h4>${h(AREA[k])}</h4>${list(c.why[k])}`).join('');
    return `<div class="cg-city"><h3>${h(title || c.name)}</h3><p class="small mut">${c.dirName ? `${c.km} km to the ${h(c.dirName)} of your birthplace` : 'Close to your birthplace'}</p>${rows}${why('Why this result?', reasons)}</div>`;
  }
  function remedyBlock(R) {
    if (!R) return '';
    const eff = (R.effects || []).map(x => `<div class="cg-eff"><p><b>${h(x.area)}</b></p><p class="small">${h(x.cause)}</p><p class="small mut">${h(x.eases)}</p></div>`).join('');
    const KL = { habit: 'Habit', mantra: 'Mantra', daan: 'Daan (giving)', fast: 'Fasting (optional)' };
    const month = (R.month || []).map(x => `<li><b>${h(KL[x.k] || x.k)}:</b> ${h(x.t)}</li>`).join('');
    return `${eff ? `<h3>Areas that need care</h3>${eff}` : '<p class="small mut">No major weak point stands out right now. The steps below keep things steady.</p>'}
      <div class="cg-plan"><div><h4>Start today <span class="tag">free</span></h4>${list(R.today)}</div>
      <div><h4>Next 30 days</h4>${month ? `<ul>${month}</ul>` : ''}</div>
      <div><h4>Long term</h4>${list(R.long)}</div></div>`;
  }
  const phaseName = id => PH_NAME[id] || id;
  // read-only view for the astrologer the user shared it with
  function sharedView(res, inputs) {
    if (!res) return '<p class="small mut">No guidance to show.</p>';
    names(res);
    const inp = inputs || {};
    return `<div class="cg">${disclaimer()}${accuracyNote(inp.ta)}
      <p><b>Current situation (confirmed by the user):</b> ${h(phaseName(inp.phase))}${inp.fieldText || inp.fieldName ? ', ' + h(inp.fieldName || inp.fieldText) : ''}${inp.exp ? `, ${h(inp.exp)} years experience` : ''}</p>
      <p><b>Current city:</b> ${h(inp.city ? inp.city.name : '—')}</p><p><b>Running period:</b> ${h(res.periods.mdText)}</p>
      <h3>Top professions</h3>${res.top.map((p, i) => `<div>${meter(`${i + 1}. ${p.name}`, p.score)}</div>`).join('')}
      ${res.current && !res.current.unmatched ? `<p>Current field: ${h(res.current.name)}, ${res.current.score}%</p>` : ''}
      ${cityBlock(res.city)}${remedyBlock(res.remedies)}</div>`;
  }
  W.JKGuideView = { sharedView };

  // ---------- user app ----------
  if (!W.JK_FEATURES || !W.JK_FEATURES.guidance) return; // paused, see common.js
  if (!E || !$('f')) return; // only on pages with the kundli calculator
  const H = { calcAt: (dt, la, lo, tz) => W.JKCalc.calc(dt, la, lo, tz), dasha: (m, u) => W.JKCalc.dasha(m, u), ants: m => W.JKCalc.ants(m) };
  let S = null; // { chart, pkey, inputs, result }
  const pkeyOf = c => ((c.name || '').toLowerCase().replace(/\W+/g, '') || 'kundli') + '|' + (c.dob || '');
  const engineChart = c => ({ L: c.L, asc: c.asc, birthUT: c.birthUT, dt: c.dt, lat: c.lat, lon: c.lon, tz: c.tz });
  function fpOf(c, inputs, now) {
    const ms = E.monthStart(now);
    return hash(JSON.stringify([c.dob, c.tob, c.lat, c.lon, c.tz, c.nd, c.ta, inputs, VER, E.ENGINE_VERSION, E.periodKey(engineChart(c), H, now), ms.y, ms.m]));
  }
  const box = () => $('career');
  const head = () => `<h2>Career &amp; City Guidance</h2>`;
  const errBox = msg => `<p class="notice small" role="alert">${h(msg)}</p>`;

  D.addEventListener('jk:chart', e => start(e.detail));
  async function start(c) {
    const b = box(); if (!b) return;
    S = { chart: c, pkey: pkeyOf(c), inputs: null, result: null, saved: false };
    b.innerHTML = head() + '<p class="small mut">Loading your Career &amp; City guidance…</p>';
    try { await loadCfg(); } catch (e) { b.innerHTML = head() + errBox('Could not load the guidance rules: ' + e.message + ' Please try again later.'); return; }
    if (!CFG || !Array.isArray(CFG.professions)) { b.innerHTML = head() + errBox('Guidance rules are not set up yet. Please tell the site owner.'); return; }
    let saved = null;
    try { saved = await call('/api/guidance?p=' + encodeURIComponent(S.pkey)); } catch (e) { saved = null; }
    if (S.chart !== c) return; // a newer chart was calculated meanwhile
    if (saved && saved.found && saved.inputs && saved.inputs.confirmed) {
      S.inputs = saved.inputs;
      const fp = fpOf(c, S.inputs, Date.now());
      if (saved.fp === fp && saved.result && saved.result.engine === E.ENGINE_VERSION) { S.result = saved.result; S.saved = true; render(); }
      else compute();
    } else askPhase();
  }

  // Step 1: predicted phase -> "Is this correct?" -> details form
  function askPhase(edit) {
    const b = box(); if (!b) return;
    let pred;
    try { pred = E.run({ cfg: CFG, cfgVersion: VER, chart: engineChart(S.chart), now: Date.now(), inputs: null, H }).phase; }
    catch (e) { b.innerHTML = head() + errBox(e.message); return; }
    const cur = S.inputs || {};
    const phase = cur.phase || pred.phase;
    b.innerHTML = head() + disclaimer() + accuracyNote(S.chart.ta) + `<article class="card cg-step">
      <p class="small mut">Step 1 of 2: your current situation</p>
      <p>From your chart and running period, you are likely a <b>${h(phaseName(pred.phase))}</b> right now.</p>
      ${why('Why this prediction?', list(pred.reasons))}
      <p><b>Is this correct?</b></p>
      <div class="acts cg-yn"><button type="button" class="btn-s" id="cg-yes">Yes, that's right</button><button type="button" class="btn-s btn-ghost" id="cg-no">No, let me change it</button></div>
      <form id="cg-form" class="cg-form" ${edit ? '' : 'hidden'} novalidate>
        <label>I am currently<select id="cg-phase">${E.PHASES.map(p => `<option value="${p}" ${p === phase ? 'selected' : ''}>${h(phaseName(p))}</option>`).join('')}</select></label>
        <label>Current state<select id="cg-st"><option value="">Choose state</option>${(W.JK_PLACES || []).map(x => `<option value="${h(x[0])}" ${cur.city && cur.city.state === x[0] ? 'selected' : ''}>${h(x[0])}</option>`).join('')}</select></label>
        <label>Current city or town<input id="cg-city" list="cg-cl" autocomplete="off" placeholder="Type and pick from the list" value="${h(cur.city ? cur.city.name : '')}"><datalist id="cg-cl"></datalist></label>
        <p class="small mut">We never guess your city. Pick the place where you live now.</p>
        <label>Field of study or work<select id="cg-field"><option value="">Choose a field</option>${CFG.professions.map(p => `<option value="${h(p.id)}" ${cur.field === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}<option value="other" ${cur.field === 'other' ? 'selected' : ''}>Other (type it)</option><option value="none" ${cur.field === 'none' ? 'selected' : ''}>Not decided yet</option></select></label>
        <label id="cg-ft-l" ${cur.field === 'other' ? '' : 'hidden'}>Your field in a few words<input id="cg-ft" maxlength="80" value="${h(cur.fieldText || '')}"></label>
        <label>Years of experience<input id="cg-exp" type="number" min="0" max="60" step="1" inputmode="numeric" value="${h(cur.exp ?? 0)}"></label>
        <p id="cg-err" class="small err" role="alert"></p>
        <div class="acts"><button type="submit">Show my guidance</button>${S.result ? '<button type="button" class="btn-ghost" id="cg-cancel">Cancel</button>' : ''}</div>
      </form></article>`;
    const f = $('cg-form'), show = () => { f.hidden = false; $('cg-city').focus(); };
    $('cg-yes').onclick = () => { $('cg-phase').value = pred.phase; show(); };
    $('cg-no').onclick = () => { show(); $('cg-phase').focus(); };
    $('cg-field').onchange = () => { $('cg-ft-l').hidden = $('cg-field').value !== 'other'; };
    if ($('cg-cancel')) $('cg-cancel').onclick = render;
    const fill = () => {
      const st = (W.JK_PLACES || []).find(x => x[0] === $('cg-st').value), q = $('cg-city').value.trim().toLowerCase();
      let opts = [];
      if (st) opts = st[1].map(c => c[0]);
      else if (q.length >= 2) for (const [, cs] of W.JK_PLACES || []) { for (const c of cs) if (c[0].toLowerCase().startsWith(q)) opts.push(c[0]); if (opts.length > 60) break; }
      $('cg-cl').innerHTML = opts.slice(0, 2000).map(n => `<option value="${h(n)}">`).join('');
    };
    $('cg-st').onchange = fill; $('cg-city').oninput = () => { if (!$('cg-st').value) fill(); }; fill();
    f.onsubmit = e => {
      e.preventDefault();
      const er = $('cg-err'); er.textContent = '';
      const city = findCity($('cg-city').value, $('cg-st').value);
      if (!city) { er.textContent = 'Please pick your current city from the list (choose the state first to see all its places).'; $('cg-city').focus(); return; }
      const field = $('cg-field').value, ft = $('cg-ft').value.trim(), exp = Math.max(0, Math.min(60, parseInt($('cg-exp').value, 10) || 0));
      if (!field) { er.textContent = 'Please choose your field of study or work (or "Not decided yet").'; $('cg-field').focus(); return; }
      if (field === 'other' && !ft) { er.textContent = 'Please type your field in a few words.'; $('cg-ft').focus(); return; }
      const fp = CFG.professions.find(p => p.id === field);
      S.inputs = { confirmed: true, predicted: pred.phase, phase: $('cg-phase').value, field: field === 'none' ? '' : field, fieldText: field === 'other' ? ft : '', fieldName: fp ? fp.name : '', exp, city, ta: S.chart.ta || 'exact' };
      compute();
    };
  }
  function findCity(name, state) {
    const n = String(name || '').trim().toLowerCase(); if (!n) return null;
    const P = W.JK_PLACES || [];
    const look = (sn, cs) => { const c = cs.find(x => x[0].toLowerCase() === n); return c ? { name: c[0], state: sn, lat: c[1], lon: c[2] } : null; };
    const st = P.find(x => x[0] === state);
    if (st) { const r = look(st[0], st[1]); if (r) return r; }
    for (const [sn, cs] of P) { const r = look(sn, cs); if (r) return r; }
    const c = (CFG.cities || []).find(x => x[0].toLowerCase() === n);
    return c ? { name: c[0], state: c[1], lat: c[2], lon: c[3] } : null;
  }

  function compute() {
    const b = box(); if (!b) return;
    const now = Date.now();
    try { S.result = E.run({ cfg: CFG, cfgVersion: VER, chart: engineChart(S.chart), now, inputs: S.inputs, H }); }
    catch (e) { b.innerHTML = head() + errBox('Could not calculate the guidance: ' + e.message); return; }
    S.saved = false; render();
    call('/api/guidance', { method: 'PUT', body: { p: S.pkey, inputs: S.inputs, fp: fpOf(S.chart, S.inputs, now), result: S.result } })
      .then(() => { S.saved = true; const m = $('cg-save'); if (m) m.textContent = ''; })
      .catch(e => { const m = $('cg-save'); if (m) m.textContent = 'Could not save to your account (' + e.message + '). The results above are still correct and will be saved next time.'; });
  }

  function render() {
    const b = box(); if (!b || !S || !S.result) return;
    const r = S.result, inp = S.inputs || {};
    names(r);
    const cur = r.current;
    const curTxt = !cur ? '' : cur.unmatched
      ? `<p><b>${h(cur.text)}</b></p><p>This field is not in our list, so there is no score for it. Choose the closest field in your details to see one.</p>`
      : `${meter('Astrological match score', cur.score)}<p class="small"><span>Rank ${cur.rank} of ${cur.of} fields for your chart.</span> <span>${cur.score >= 70 ? 'This is a strong match.' : cur.score >= 50 ? 'This is a fair match.' : 'This is a weaker match in the chart, but your skills and experience still count. The steps in the action plan help most.'}</span></p>`;
    const opts = [[inp.city.name, inp.city.state, inp.city.lat, inp.city.lon], ...(CFG.cities || []).filter(c => c[0] !== inp.city.name)];
    const sel = (id, i) => `<select id="${id}">${opts.map((c, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${h(c[0])}</option>`).join('')}</select>`;
    b.innerHTML = head() + disclaimer() + accuracyNote(S.chart.ta) + `
      <article class="card cg-sum"><div class="cg-sumrow"><div>
        <p><b>Current situation:</b> ${h(phaseName(inp.phase))}${inp.phase !== inp.predicted ? ' <span class="small mut">(you corrected the prediction)</span>' : ''}</p>
        <p><b>Field:</b> <span>${h(inp.fieldName || inp.fieldText || 'Not decided yet')}</span>${inp.exp ? `<span aria-hidden="true"> · </span><b>Experience:</b> <span>${h(inp.exp)} years</span>` : ''}</p>
        <p><b>Current city:</b> ${h(inp.city.name)}</p>
        <p><b>Running period:</b> ${h(r.periods.mdText)}</p></div>
        <button type="button" class="btn-s btn-ghost" id="cg-edit">Edit my details</button></div>
        <p id="cg-save" class="small mut" role="status"></p></article>
      <h3 class="cg-h">Best professions for you</h3>
      ${r.top.map(profCard).join('')}
      ${cur ? `<article class="card"><h3><span>Your current field</span>${cur.unmatched ? '' : `<span aria-hidden="true">: </span><span>${h(cur.name)}</span>`}</h3>${curTxt}</article>` : ''}
      <h3 class="cg-h">Current city check</h3>
      <article class="card">${cityBlock(r.city, inp.city.name)}
        ${r.directions && r.directions.length ? `<h4>Favourable directions from your birthplace</h4><p>${r.directions.map(d => `<span>${h(d.name)} (${h(d.lord)})</span>`).join(', ')}</p>` : ''}
        ${r.suggestions && r.suggestions.length ? `<h4>Cities that suit your chart</h4><ul class="cg-sugg">${r.suggestions.map(s => `<li><b>${h(s.name)}</b> <span class="small mut">${s.dirName ? `${s.km} km, ${h(s.dirName)}` : ''}</span><span class="cg-mini">${Object.keys(AREA).map(k => `<span>${h(AREA[k])}: ${rate(s.ratings[k])}</span>`).join('')}</span></li>`).join('')}</ul>` : ''}
      </article>
      <article class="card"><h3>Compare two cities</h3><div class="cg-cmp">${sel('cg-a', 0)}${sel('cg-b', 1)}<button type="button" class="btn-s" id="cg-go">Compare</button></div><div id="cg-cmpout"></div></article>
      <h3 class="cg-h">Remedies and action plan</h3>
      <article class="card">${remedyBlock(r.remedies)}
        <p class="notice small">Please consult an astrologer before wearing any gemstone. Free and low-cost remedies above come first.</p>
        <div class="acts"><button type="button" class="btn-s" data-goto="astro">Book an astrologer</button></div></article>
      <p class="small mut">Calculated for ${h(r.month)}. Results update when your birth details, city, field, running period or the guidance rules change.</p>`;
    if (!S.saved) $('cg-save').textContent = 'Saving…';
    $('cg-edit').onclick = () => askPhase(true);
    $('cg-go').onclick = () => {
      const a = opts[+$('cg-a').value], c = opts[+$('cg-b').value], out = $('cg-cmpout');
      if (a === c) { out.innerHTML = '<p class="small err">Choose two different cities.</p>'; return; }
      try {
        const ev = x => E.cityEval({ cfg: CFG, chart: engineChart(S.chart), now: Date.now(), H, city: { name: x[0], state: x[1], lat: x[2], lon: x[3] } });
        const A = ev(a), B = ev(c);
        if (W.I18N) W.I18N.addNames([A.name, B.name]);
        const verdict = Math.abs(A.total - B.total) < 0.5 ? 'Both cities look similar for your chart.' : `Overall, ${h((A.total > B.total ? A : B).name)} looks more supportive for your chart.`;
        out.innerHTML = `<table class="cg-tbl"><thead><tr><th></th><th>${h(A.name)}</th><th>${h(B.name)}</th></tr></thead><tbody>${Object.keys(AREA).map(k => `<tr><th>${h(AREA[k])}</th><td>${rate(A.ratings[k])}</td><td>${rate(B.ratings[k])}</td></tr>`).join('')}</tbody></table><p>${verdict}</p>
          <div class="cg-cols">${cityBlock(A)}${cityBlock(B)}</div>`;
      } catch (e) { out.innerHTML = errBox(e.message); }
    };
  }
})();
