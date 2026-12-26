// "Life now": the first section of My kundli and a card on Home. The maths is in life-engine.js (fixed rules), the wording
// in life-text.js. Answers ("Is this true for you?") are saved in the account under jk-life and tune later results a little.
(function () {
  const W = window, D = document, E = W.JKLifeEngine, T = W.JK_LIFE_TEXT, $ = id => D.getElementById(id);
  if (!E || !T || !$('f') || !$('out')) return;
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mon = t => new Date(t).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace('Sept', 'Sep');
  const ym = t => new Date(t).toISOString().slice(0, 7);
  const LV = ['Calm', 'Mild', 'Noticeable', 'Strong pressure'];
  // calc.js loads after this file, so its maths and remedies are read when a chart is ready
  const REM = { Rahu: ['Om Rahave Namah', 'Saturday', 'a blanket or black sesame'], Ketu: ['Om Ketave Namah', 'Tuesday', 'a blanket or sesame'] };
  const H2 = { pos: t => W.JKCalc.calc(t, 23, 79, 0).L, dasha: (m, u) => W.JKCalc.dasha(m, u), ants: m => W.JKCalc.ants(m), get ORDER() { return W.JKCalc.DL; }, get YEARS() { return W.JKCalc.DY; } };
  let S = null;

  // ---------- saved answers ----------
  const all = () => { const v = (W.KV || {})['jk-life']; return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : {}; };
  const mine = () => all()[S.key] || {};
  function answer(id, area, v) {
    const a = all(), m = a[S.key] = a[S.key] || {}; m[id] = { a: area, v, d: S.r.day };
    const ks = Object.keys(m); if (ks.length > 150) ks.sort((x, y) => m[x].d < m[y].d ? -1 : 1).slice(0, ks.length - 150).forEach(k => delete m[k]);
    W.kvSave('jk-life', a);
  }
  // earlier "now" answers shift that area slightly: No = lower, Yes = higher (limited, and only from the next day)
  function tuneOf(m, day) { const t = {}; for (const [id, x] of Object.entries(m)) if (id.startsWith('now|') && x.d < day) t[x.a] = Math.max(-.6, Math.min(.3, (t[x.a] || 0) + (x.v === 'n' ? -.3 : x.v === 'y' ? .1 : 0))); return t; }

  // ---------- pieces ----------
  function reason(e) {
    if (e.k === 'house') return `House ${e.h} needs support: its lord ${e.p} is in house ${e.lh}.`;
    if (e.k === 'occ') return `${e.p} sits in house ${e.h} of your birth chart.`;
    if (e.k === 'planet') return `${e.p}, a key planet for this area, needs support in your birth chart.`;
    if (e.k === 'md') return `${e.p} Mahadasha putting pressure on this area.`;
    if (e.k === 'ad') return `${e.p} Antardasha putting pressure on this area.`;
    if (e.k === 'pd') return `${e.p} Pratyantar dasha putting pressure on this area.`;
    if (e.k === 'num') return `Numerology: personal year ${e.n} asks for extra care here.`;
    const pts = e.b !== null && e.b <= 3 && e.p !== 'Jupiter' && e.p !== 'Venus' ? ` It has only ${e.b} of 8 Ashtakavarga points there.` : '';
    if (e.sade) return `${e.p} transit in house ${e.hM} from your Moon (Sade Sati).` + pts;
    if (e.best && e.best.x > 0) return (e.best.on ? `${e.p} transit through house ${e.best.h} of your chart.` : `${e.p} transit aspecting house ${e.best.h} of your chart.`) + pts;
    return `${e.p} transit in house ${e.hM} from your Moon.` + pts;
  }
  const reasons = ev => `<details class="ln-why"><summary>Why this result?</summary><ul>${[...ev].filter(e => e.v > .12).sort((x, y) => y.v - x.v).slice(0, 5).map(e => `<li>${h(reason(e))}</li>`).join('')}</ul></details>`;
  // pressure level 0-100 for the bars: 50 = this area's average over many charts and years
  const pct = z => Math.round(Math.max(4, Math.min(100, 50 + z * 22)));
  const bar = (label, v, cls) => `<div class="ln-pb"><div><span>${label}</span><b>${v}%</b></div><span class="track" role="img" aria-label="${label} ${v}%"><span class="${cls}" style="width:${v}%"></span></span></div>`;
  // steps ticked today, saved as jk-life-steps {day, done: {profile: {area: [0, 2]}}}
  const steps = () => { const v = (W.KV || {})['jk-life-steps']; return v && v.day === S.r.day && v.done ? JSON.parse(JSON.stringify(v)) : { day: S.r.day, done: {} }; };
  const doneOf = a => ((steps().done[S.key] || {})[a]) || [];
  const stepBar = a => bar('Steps done today', Math.round(doneOf(a).length / (T.do[a].length + 1) * 100), 'ok');
  const span = p => `<b>${ym(p.from) === ym(p.to) ? mon(p.from) : `${mon(p.from)} to ${mon(p.to)}`}</b>`;
  function ask(id, area, q) {
    const v = (mine()[id] || {}).v, b = (k, t) => `<button type="button" data-lf="${h(id)}" data-area="${area}" data-ans="${k}" aria-pressed="${v === k}">${t}</button>`;
    return `<div class="ln-ask" role="group" aria-label="${q}"><span class="small">${q}</span>${b('y', 'Yes')}${b('p', 'Partly')}${b('n', 'No')}</div>`;
  }
  const mantraTask = p => `Chant “${REM[p][0]}” 108 times`;
  function step(a, k, text, how, extra) {
    return `<li class="ln-st"><label><input type="checkbox" data-step="${k}" data-area="${a}"${doneOf(a).includes(k) ? ' checked' : ''}><span><span class="ln-t">${text}</span>${how ? `<small><b>How:</b> <span>${how}</span></small>` : ''}</span></label>${extra || ''}</li>`;
  }
  function mantraStep(a, k, p) {
    const has = W.jkHasTask && W.jkHasTask(mantraTask(p));
    return step(a, k, `Chant “${h(REM[p][0])}” 108 times`, '', has ? '<span class="ok small">In your checklist</span>' : `<button type="button" class="link" data-ladd="${p}">Add to my checklist</button>`);
  }
  const eg = t => t ? `<p class="ln-eg small"><b>For example:</b> <span>${t}</span></p>` : '';
  function problem(p) {
    const a = p.area, d = p.driver, top = [...p.ev].filter(e => e.v > 0).sort((x, y) => y.v - x.v)[0];
    const since = p.since === null ? 'It started recently.' : p.since === 0 ? 'It has been building for more than 3 years.' : `It started around ${mon(p.since)}.`;
    const ease = p.ease ? (p.ease - S.now < 50 * 864e5 ? 'Likely to ease within the next few weeks.' : `Likely to ease around ${mon(p.ease)}.`) : 'Likely to ease slowly over the next few years, with better phases in between.';
    return `<article class="card ln-c"><div class="ln-hd"><h4>${T.name[a]}</h4><span class="ln-l l${p.level}">${LV[p.level]}</span></div>
      <p class="ln-feel">${T.feel[a][d]}</p>
      <h5>What is happening?</h5><p>${T.planet[d]}</p>${eg(T.ex[a][d])}
      <div class="ln-qa"><div><h5>How strong is it?</h5><p><b>${pct(p.z)} out of 100.</b> <span>Average is 50.</span> <span>${T.strong[p.level]}</span></p></div>
        <div><h5>How long will it last?</h5><p><span>${since}</span> <b>${ease}</b></p></div></div>
      <h5>Where may you notice it?</h5><dl class="ln-see">${T.who[a].map((w, k) => `<div><dt>${w}</dt><dd>${T.seen[a][T.style[d]][k]}</dd></div>`).join('')}</dl>
      <h5>What should you do?</h5><ul class="ln-do">${T.do[a].map((x, k) => step(a, k, x, T.how[a][k])).join('')}${mantraStep(a, 3, d)}</ul>
      <p class="small mut"><span>Optional:</span> <span>Donate ${REM[d][2]} on ${REM[d][1]}</span></p>
      <h5>What should you avoid?</h5><p>${T.avoid[a]}</p>
      <div class="ln-two"><div><p><b>If you follow this:</b> <span>${T.follow[a]}</span></p><p class="ln-x"><b>For example:</b> <span>${T.followEx[a]}</span></p><div data-sb="${a}">${stepBar(a)}</div></div>
        <div><p><b>If nothing changes:</b> <span>${T.else[a]}</span></p><p class="ln-x"><b>For example:</b> <span>${T.elseEx[a]}</span></p>${bar('Pressure in your chart now', pct(p.z), 'l' + p.level)}${p.later === null ? '' : `<p class="small mut">About ${pct(p.later)}% in 3 months, from the planets alone.</p>`}</div></div>
      ${top ? `<h5>What is the main reason?</h5><p>${h(reason(top))}</p>` : ''}
      ${reasons(p.ev).replace('Why this result?', 'See all reasons')}${ask(`now|${a}|${S.r.day.slice(0, 7)}`, a, 'True for you?')}</article>`;
  }
  // one plain line under each bar
  const areaLine = (a, i, n) => i === n - 1 && n > 1 ? 'The easiest area for you now.' : i === 0 && a.level ? 'The most pressure is here now.' : ['No special pressure now.', 'A little pressure. Small habits are enough.', 'You may feel this. Take steady steps.', 'Strong at this time. Go slowly and ask for support.'][a.level];
  const accNote = ta => ta === 'unknown' ? '<p class="notice small">Your birth time is not known, so this uses your Moon sign in place of the ascendant. It is less reliable.</p>' : ta === 'approx' ? '<p class="notice small">Your birth time is approximate. If it is off by more than a few minutes, some results can change.</p>' : '';

  function score() {
    const v = Object.entries(mine()).filter(([k]) => k.startsWith('past|')).map(([, x]) => x.v); if (!v.length) return '';
    return `<p class="ln-score">You marked ${v.filter(x => x === 'y').length} of ${v.length} past periods as true and ${v.filter(x => x === 'p').length} as partly true.</p>`;
  }
  function render() {
    const b = $('life'); if (!b || !S) return; const r = S.r, t = r.today;
    const open = new Set([...b.querySelectorAll('details[open]')].map(d => [...b.querySelectorAll('details')].indexOf(d)));
    b.innerHTML = `<h2>Life now</h2><p class="small mut"><span>Updated for ${new Date(S.now).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}.</span> <span>It is recalculated every day from the current planet positions, your birth chart, your running dasha and your numbers.</span></p>${accNote(S.c.ta)}
      <article class="card ln-today"><h3>Today</h3><p>${t.good ? `The Moon is in house ${t.moonHouse} from your birth Moon: usually an easier day.` : `The Moon is in house ${t.moonHouse} from your birth Moon: a day to go slowly.`}</p>
        <div class="ln-kv"><div><span class="small mut">Take extra care with</span><b>${T.name[t.care]}</b></div><div><span class="small mut">Smoother today</span><b>${T.name[t.smooth]}</b></div><div><span class="small mut">Personal day ${t.day}</span><b class="ln-feel">${T.year[t.day]}</b></div></div></article>
      <h3 class="ln-h">What you may be facing now</h3>
      ${r.problems.length ? r.problems.map(problem).join('') : '<p class="card">No area is under clear pressure right now. This is a good time to build habits and finish old work.</p>'}
      ${r.support.length ? `<h3 class="ln-h">What is supporting you now</h3><div class="card">${r.support.map(s => `<p class="ln-sup"><b>${T.name[s.area]}</b><span class="ln-feel">${T.good[s.area]}</span></p>`).join('')}</div>` : ''}
      <h3 class="ln-h">Periods you have already lived through</h3>
      <p class="small mut">These come only from your birth details. Compare them with your real life and answer honestly, so you can judge for yourself how well the chart fits you.</p>
      <div class="ln-tl">${r.past.map(p => `<article class="card"><p class="ln-w">${span(p)} <span class="small mut">Age ${p.age}</span></p><h4>${T.name[p.area]}</h4><p class="ln-feel">${T.feel[p.area][p.driver]}</p>${eg(T.ex[p.area][p.driver])}${reasons(p.ev)}${ask(`past|${p.area}|${ym(p.peak)}`, p.area, 'Did this happen?')}</article>`).join('') || '<p class="card">No strong past period stands out in this chart.</p>'}
      ${r.pastGood.map(p => `<article class="card ln-g"><p class="ln-w">${span(p)} <span class="small mut">Age ${p.age}</span></p><div class="ln-hd"><h4>${T.name[p.area]}</h4><span class="ln-l lg">Good period</span></div><p class="ln-feel">${T.good[p.area]}</p>${eg(T.goodEx[p.area])}${ask(`past|${p.area}|${ym(p.peak)}g`, p.area, 'Did this happen?')}</article>`).join('')}</div>
      <div id="ln-score" role="status">${score()}</div>
      <h3 class="ln-h">What may come in the next 3 years</h3>
      <div class="ln-tl">${r.next.map(p => `<article class="card"><p class="ln-w">${span(p)}</p><h4>${T.name[p.area]}</h4><p><span class="small mut">Prepare for:</span> <span class="ln-feel">${T.feel[p.area][p.driver]}</span></p>${eg(T.ex[p.area][p.driver])}<p class="small"><b>Start with:</b> <span>${T.do[p.area][0]}</span></p><p class="small"><b>If you follow this:</b> <span>${T.follow[p.area]}</span></p><p class="small"><b>If nothing changes:</b> <span>${T.else[p.area]}</span></p>${reasons(p.ev)}</article>`).join('')}
      ${r.nextGood.map(p => `<article class="card ln-g"><p class="ln-w">${span(p)}</p><div class="ln-hd"><h4>${T.name[p.area]}</h4><span class="ln-l lg">Good period</span></div><p><span class="small mut">A good time for:</span> <span class="ln-feel">${T.good[p.area]}</span></p>${eg(T.goodEx[p.area])}</article>`).join('')}
      ${r.next.length + r.nextGood.length ? '' : '<p class="card">No sharp highs or lows stand out in the next 3 years. Steady effort works best.</p>'}</div>
      <details class="card ln-all"><summary>Pressure in each area of life today</summary>
        <p class="small mut">A longer bar means more pressure, so a short bar is good. The line in the middle is the average.</p>${r.areas.map((a, i) => `<div class="ln-bar"><div class="ln-bt"><b>${T.name[a.area]}</b><span><b>${pct(a.z)}%</b> <span class="ln-l ${a.level ? 'l' + a.level : 'lg'}">${LV[a.level]}</span></span></div><span class="track" aria-hidden="true"><span class="l${a.level}" style="width:${pct(a.z)}%"></span></span><small>${areaLine(a, i, r.areas.length)}</small></div>`).join('')}</details>
      <div class="card"><p>Want to talk about any of this with a person?</p><button type="button" class="btn-s" data-goto="astro">Book an astrologer</button></div>
      <p class="notice small">This is guidance from traditional Vedic astrology and numerology, not a proven fact or a guarantee. For health, legal or money problems, please also speak to a qualified professional. If you feel very low, talk to someone you trust or a doctor today.</p>`;
    b.querySelectorAll('details').forEach((d, i) => { if (open.has(i)) d.open = true; });
  }
  function home() {
    const b = $('life-body'); if (!b) return;
    if (!S || !$('life')) { b.innerHTML = '<p>See which areas of your life may be under pressure today, when it is likely to ease and what helps. All you need is your birth date, time and place.</p><button type="button" class="btn-s" data-goto="kundli">Show my life now</button>'; return; }
    const r = S.r, p = r.problems[0];
    b.innerHTML = (p ? `<div class="ln-hd"><h4>${T.name[p.area]}</h4><span class="ln-l l${p.level}">${LV[p.level]}</span></div><p class="ln-feel">${T.feel[p.area][p.driver]}</p><p class="small"><b>Start with:</b> <span>${T.do[p.area][0]}</span></p>` : '<p>No area is under clear pressure right now. This is a good time to build habits and finish old work.</p>') +
      (p && p.area === r.today.care ? `<p class="small mut"><span>Smoother today</span>: <b>${T.name[r.today.smooth]}</b></p>` : `<p class="small mut"><span>Take extra care with</span>: <b>${T.name[r.today.care]}</b></p>`) +
      `<button type="button" class="link" id="open-life">See my full Life now</button>`;
  }
  function start(c) {
    const b = $('life'); if (!b) return;
    Object.assign(REM, W.JKCalc.REM);
    const key = ((c.name || '').toLowerCase().replace(/\W+/g, '') || 'kundli') + '|' + c.dob, now = Date.now();
    try {
      const m = all()[key] || {}, day = new Date(now + 5.5 * 36e5).toISOString().slice(0, 10);
      S = { c, key, now, r: E.run({ L: c.L, asc: c.asc, birthUT: c.birthUT, dob: c.dob }, now, H2, { noTime: c.ta === 'unknown', tune: tuneOf(m, day) }) };
      render();
    } catch (e) { S = null; b.innerHTML = '<h2>Life now</h2><p class="notice small" role="alert">This section could not be calculated. Please check the birth details and try again.</p>'; }
    home();
  }
  D.addEventListener('jk:chart', e => start(e.detail));
  // a page left open overnight updates itself for the new day
  D.addEventListener('visibilitychange', () => { if (!D.hidden && S && S.r.day !== new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)) start(S.c); });
  $('out').addEventListener('click', e => {
    const f = e.target.closest('[data-lf]');
    if (f) { const on = f.getAttribute('aria-pressed') === 'true'; if (on) return; answer(f.dataset.lf, f.dataset.area, f.dataset.ans); f.parentNode.querySelectorAll('[data-lf]').forEach(x => x.setAttribute('aria-pressed', String(x === f))); $('ln-score').innerHTML = score(); return; }
    const a = e.target.closest('[data-ladd]');
    if (a && W.jkAddTask) { W.jkAddTask(mantraTask(a.dataset.ladd)); $('life').querySelectorAll(`[data-ladd="${a.dataset.ladd}"]`).forEach(x => { x.outerHTML = '<span class="ok small" role="status">In your checklist</span>'; }); }
  });
  $('out').addEventListener('change', e => {
    const c = e.target.closest('[data-step]'); if (!c || !S) return;
    const v = steps(), m = v.done[S.key] = v.done[S.key] || {}, a = c.dataset.area, k = +c.dataset.step, l = new Set(m[a] || []);
    if (c.checked) l.add(k); else l.delete(k); m[a] = [...l].sort(); W.kvSave('jk-life-steps', v);
    const b = $('life').querySelector(`[data-sb="${a}"]`); if (b) b.innerHTML = stepBar(a);
  });
  $('rf') && $('rf').addEventListener('click', () => { S = null; home(); });
  home();
})();
