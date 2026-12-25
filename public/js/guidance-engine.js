/* Career & City Guidance engine.
   Pure functions: no random numbers, no network, no AI. The same chart, inputs, month and rules version always
   give the same result. Planet positions, the ascendant and the dasha come from the existing kundli engine (calc.js),
   passed in as `chart` and helper functions `H`. Weights and text live in guidance-config.json (editable by the admin). */
(function (root) {
  'use strict';
  const ENGINE_VERSION = 1;
  const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  const SL = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  const EX = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
  const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10] };
  const PL = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  const BEN = new Set(['Jupiter', 'Venus', 'Mercury', 'Moon']);
  // natural friendships (Parashara)
  const FR = {
    Sun: { f: ['Moon', 'Mars', 'Jupiter'], e: ['Venus', 'Saturn'] }, Moon: { f: ['Sun', 'Mercury'], e: [] },
    Mars: { f: ['Sun', 'Moon', 'Jupiter'], e: ['Mercury'] }, Mercury: { f: ['Sun', 'Venus'], e: ['Moon'] },
    Jupiter: { f: ['Sun', 'Moon', 'Mars'], e: ['Mercury', 'Venus'] }, Venus: { f: ['Mercury', 'Saturn'], e: ['Sun', 'Moon'] },
    Saturn: { f: ['Mercury', 'Venus'], e: ['Sun', 'Moon', 'Mars'] }, Rahu: { f: ['Mercury', 'Venus', 'Saturn'], e: ['Sun', 'Moon', 'Mars'] },
    Ketu: { f: ['Mars', 'Venus', 'Saturn'], e: ['Sun', 'Moon'] }
  };
  const rel = (a, b) => a === b ? 1 : FR[a].f.includes(b) ? 1 : FR[a].e.includes(b) ? -1 : 0;
  const COMB = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
  const DIGB = { Sun: 10, Mars: 10, Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7 };
  const ASPECT = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10] };
  const KEN = [1, 4, 7, 10], TRI = [1, 5, 9], DUS = [6, 8, 12], UPA = [3, 6, 10, 11];
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const DIR_NAME = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
  const YOGA_NAME = { Budhaditya: 'Budhaditya', Gajakesari: 'Gajakesari', Ruchaka: 'Ruchaka', Bhadra: 'Bhadra', Hamsa: 'Hamsa', Malavya: 'Malavya', Sasa: 'Sasa', Raja: 'Raja', Dhana: 'Dhana', Viparita: 'Viparita Raja' };
  const YOGA_MEAN = {
    Budhaditya: 'Sun and Mercury together: sharp mind and good communication.', Gajakesari: 'Jupiter in an angle from the Moon: wisdom and respect.',
    Ruchaka: 'Strong Mars in an angle: courage and technical drive.', Bhadra: 'Strong Mercury in an angle: intellect and business sense.',
    Hamsa: 'Strong Jupiter in an angle: knowledge and good guidance.', Malavya: 'Strong Venus in an angle: creativity and comfort.',
    Sasa: 'Strong Saturn in an angle: discipline and authority through work.', Raja: 'Lords of angles and trines connect: rise in status through effort.',
    Dhana: 'Lords of wealth and fortune connect: support for earnings.', Viparita: 'Lords of difficult houses sit in difficult houses: growth after obstacles.'
  };
  const PHASES = ['student', 'jobseeker', 'employee', 'business', 'homemaker', 'retired'];
  const PHASE_NAME = { student: 'Student', jobseeker: 'Job seeker', employee: 'Employee', business: 'Business owner', homemaker: 'Homemaker', retired: 'Retired' };
  const YEAR = 365.25 * 864e5;
  const norm = x => ((x % 360) + 360) % 360;
  const r1 = x => Math.round(x * 100) / 100;
  const fmt = ms => new Date(ms).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const d10sign = lon => { const s = Math.floor(norm(lon) / 30), k = Math.floor((norm(lon) % 30) / 3); return ((s % 2 === 0 ? s : s + 8) + k) % 12; };
  const signOf = lon => Math.floor(norm(lon) / 30);
  const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

  function dignity(p, s) {
    if (EX[p] !== undefined) {
      if (EX[p] === s) return 'exalted';
      if ((EX[p] + 6) % 12 === s) return 'debilitated';
      if (OWN[p].includes(s)) return 'own';
    }
    const r = rel(p, SL[s]);
    return r > 0 ? 'friendly' : r < 0 ? 'enemy' : 'neutral';
  }
  const DIG_WORD = { exalted: 'exalted', own: 'in its own sign', friendly: 'in a friendly sign', neutral: 'in a neutral sign', enemy: 'in an enemy sign', debilitated: 'debilitated' };

  // ---------- the chart, scored once ----------
  function base(chart, cfg) {
    const w = cfg.weights, L = chart.L, lg = signOf(chart.asc), d10lg = d10sign(chart.asc);
    const pos = {};
    for (const p of PL) { const s = signOf(L[p]); pos[p] = { lon: L[p], s, h: (s - lg + 12) % 12 + 1, d10: d10sign(L[p]), d10h: (d10sign(L[p]) - d10lg + 12) % 12 + 1 }; }
    const lord = h => SL[(lg + h - 1) % 12];
    const occ = h => PL.filter(p => pos[p].h === h);
    const aspectsOn = h => PL.filter(p => (ASPECT[p] || [7]).some(n => ((pos[p].h - 1 + n - 1) % 12) + 1 === h));
    const S = {};
    for (const p of PL) {
      const q = pos[p], parts = [], dg = dignity(p, q.s);
      parts.push({ k: 'dig', dg, v: w[dg] || 0 });
      const mal = !BEN.has(p);
      if (mal && UPA.includes(q.h)) parts.push({ k: 'upa', v: w.upachayaMalefic });
      else if (DUS.includes(q.h)) parts.push({ k: 'dus', v: w.dusthana });
      else if (KEN.includes(q.h) || TRI.includes(q.h)) parts.push({ k: 'angle', v: w.kendra });
      if (COMB[p]) { const d = Math.abs(norm(L[p] - L.Sun + 180) - 180); if (d < COMB[p]) parts.push({ k: 'comb', v: w.combust }); }
      if (DIGB[p] === q.h) parts.push({ k: 'digbala', v: w.digbala });
      if (p !== 'Jupiter' && aspectsOn(q.h).includes('Jupiter')) parts.push({ k: 'jup', v: w.jupiterAspect * 0.67 });
      const d10dg = dignity(p, q.d10);
      if (d10dg === 'exalted' || d10dg === 'own') parts.push({ k: 'd10good', v: w.d10Good });
      else if (d10dg === 'debilitated') parts.push({ k: 'd10bad', v: w.d10Bad });
      if (KEN.includes(q.d10h)) parts.push({ k: 'd10ken', v: w.d10Kendra });
      S[p] = { v: r1(parts.reduce((a, x) => a + x.v, 0)), dg, parts };
    }
    const HS = {};
    for (let h = 1; h <= 12; h++) {
      const lp = lord(h), parts = [{ k: 'lord', p: lp, v: S[lp].v * w.houseLord }];
      for (const p of occ(h)) parts.push(BEN.has(p) ? { k: 'ben', p, v: w.beneficInHouse } : { k: 'mal', p, v: UPA.includes(h) ? w.maleficInUpachaya : w.maleficInHouse });
      const asp = aspectsOn(h);
      if (asp.includes('Jupiter') && !occ(h).includes('Jupiter')) parts.push({ k: 'jup', v: w.jupiterAspect });
      if (asp.includes(lp) && pos[lp].h !== h) parts.push({ k: 'lordasp', v: w.lordAspect });
      HS[h] = { v: r1(parts.reduce((a, x) => a + x.v, 0)), lord: lp, parts };
    }
    // yogas
    const Y = [], add = (id, planets) => { if (!Y.some(y => y.id === id)) Y.push({ id, planets }); };
    if (pos.Sun.s === pos.Mercury.s) add('Budhaditya', ['Sun', 'Mercury']);
    if ([0, 3, 6, 9].includes((pos.Jupiter.s - pos.Moon.s + 12) % 12)) add('Gajakesari', ['Jupiter', 'Moon']);
    for (const [p, id] of [['Mars', 'Ruchaka'], ['Mercury', 'Bhadra'], ['Jupiter', 'Hamsa'], ['Venus', 'Malavya'], ['Saturn', 'Sasa']])
      if ((S[p].dg === 'exalted' || S[p].dg === 'own') && KEN.includes(pos[p].h)) add(id, [p]);
    const linked = (a, b) => a !== b && (pos[a].s === pos[b].s || (pos[a].s - pos[b].s + 12) % 12 === 6 || (SL[pos[a].s] === b && SL[pos[b].s] === a));
    const K = [lord(1), lord(4), lord(7), lord(10)], T = [lord(5), lord(9)];
    for (const a of K) for (const b of T) if (linked(a, b)) add('Raja', [a, b]);
    for (const p of [lord(4), lord(7), lord(10)]) if (T.includes(p)) add('Raja', [p]);   // yogakaraka
    for (const a of [lord(2), lord(11)]) for (const b of [lord(1), lord(5), lord(9)]) if (linked(a, b)) add('Dhana', [a, b]);
    for (const h of [6, 8, 12]) if ([6, 8, 12].includes(pos[lord(h)].h) && pos[lord(h)].h !== h) add('Viparita', [lord(h)]);
    return { lg, d10lg, pos, lord, occ, S, HS, yogas: Y, d10lord: h => SL[(d10lg + h - 1) % 12] };
  }

  // ---------- dasha and transits ----------
  function periods(chart, H, now) {
    const list = H.dasha(chart.L.Moon, new Date(chart.birthUT));
    const md = list.find(m => m.s <= now && now < m.e) || list[0];
    const ad = H.ants(md).find(a => a.s <= now && now < a.e) || H.ants(md)[0];
    const upcoming = [];
    for (const m of list) for (const a of H.ants(m)) if (a.e > now && a.s < now + 12 * YEAR) upcoming.push({ md: m.l, ad: a.l, s: a.s, e: a.e });
    return { md: { l: md.l, s: md.s, e: md.e }, ad: { l: ad.l, s: ad.s, e: ad.e }, upcoming };
  }
  function monthStart(now) { const d = new Date(now + 5.5 * 36e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), key: d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') }; }
  function transits(B, chart, H, now) {
    const ms = monthStart(now), T = H.calcAt(Date.UTC(ms.y, ms.m, 1, 0, 0), chart.lat, chart.lon, 5.5).L;
    const fromMoon = p => (signOf(T[p]) - B.pos.Moon.s + 12) % 12 + 1, fromLagna = p => (signOf(T[p]) - B.lg + 12) % 12 + 1;
    const sat = fromMoon('Saturn'), jup = fromMoon('Jupiter');
    const t = { month: ms.key, saturnFromMoon: sat, jupiterFromMoon: jup, jupiterFromLagna: fromLagna('Jupiter'), rahuFromMoon: fromMoon('Rahu'), saturnSign: signOf(T.Saturn),
      jupGood: [2, 5, 7, 9, 11].includes(jup), satHard: [12, 1, 2, 4, 8].includes(sat), sadeSati: [12, 1, 2].includes(sat), satGood: [3, 6, 11].includes(sat) };
    if (t.satHard) {   // first month Saturn leaves the hard houses (month steps, up to 8 years)
      for (let i = 1; i <= 96; i++) {
        const y = ms.y + Math.floor((ms.m + i) / 12), m = (ms.m + i) % 12, s = (signOf(H.calcAt(Date.UTC(y, m, 1, 0, 0), chart.lat, chart.lon, 5.5).L.Saturn) - B.pos.Moon.s + 12) % 12 + 1;
        if (![12, 1, 2, 4, 8].includes(s)) { t.satEase = Date.UTC(y, m, 1); break; }
      }
    }
    return t;
  }

  // ---------- sentences (fixed templates, so they translate to Hindi) ----------
  function planetLine(B, p, good) {
    return `${p} ${good ? 'is strong in your chart' : 'needs support in your chart'}: ${DIG_WORD[B.S[p].dg]}, house ${B.pos[p].h}.`;
  }
  function houseLine(B, h, good) {
    return `House ${h} ${good ? 'is well supported' : 'needs support'}: its lord ${B.HS[h].lord} is in house ${B.pos[B.HS[h].lord].h}.`;
  }
  function partLine(B, x) {
    switch (x.k) {
      case 'planet': return planetLine(B, x.p, x.v > 0);
      case 'house': return houseLine(B, x.h, x.v > 0);
      case 'tenth': return `Your 10th-house lord, ${x.p}, is a key planet for this field.`;
      case 'inTenth': return `${x.p} sits in your 10th house of career.`;
      case 'lagna': return `Your ascendant lord, ${x.p}, is a key planet for this field.`;
      case 'd10': return `${x.p} rules a key house of your D10 career chart.`;
      case 'd10in': return `${x.p} sits in the 10th house of your D10 career chart.`;
      case 'yoga': return `${YOGA_NAME[x.y]} yoga is present in your chart.`;
      case 'md': return x.v > 0 ? `Your running ${x.p} Mahadasha supports this field.` : `Your running ${x.p} Mahadasha asks for steady effort in this field.`;
      case 'ad': return x.v > 0 ? `Your running ${x.p} Antardasha supports this field.` : `Your running ${x.p} Antardasha asks for steady effort in this field.`;
      case 'jupT': return `Jupiter's transit this month supports growth.`;
      case 'satT': return x.v > 0 ? `Saturn's transit this month rewards hard work.` : `Saturn's transit this month asks for patience.`;
      default: return '';
    }
  }

  // ---------- current phase prediction ----------
  function predictPhase(B, chart, P, cfg, now) {
    const c = cfg.phase, age = (now - chart.birthUT) / YEAR, H = B.HS, S = B.S, reasons = [];
    const emp = H[6].v + H[10].v + S.Saturn.v * 0.5, bus = H[7].v + H[11].v * 0.5 + H[3].v * 0.5 + S.Mercury.v * 0.5 + S.Rahu.v * 0.3, home = H[4].v + S.Moon.v * 0.5;
    const study = [B.lord(4), B.lord(5), 'Mercury', 'Jupiter'];
    let phase;
    if (age < c.studentMaxAge) { phase = 'student'; reasons.push('Your age is usually a time of study.'); }
    else if (age < c.jobSeekerMaxAge) {
      if (age < c.studentMaxAge + 2 && (study.includes(P.md.l) || study.includes(P.ad.l))) { phase = 'student'; reasons.push(`Your running ${P.md.l}–${P.ad.l} period supports study.`); }
      else { phase = 'jobseeker'; reasons.push('Your age is usually a time of starting a career.'); reasons.push(`Your running ${P.md.l}–${P.ad.l} period is the background for this.`); }
    } else if (age >= c.retiredMinAge) { phase = 'retired'; reasons.push('Your age is usually a time after a long career.'); }
    else if (home - Math.max(emp, bus) > c.homemakerMargin) { phase = 'homemaker'; reasons.push('Your 4th house of home and family is much stronger than your houses of work.'); }
    else if (bus - emp > c.businessMargin) { phase = 'business'; reasons.push('Your 7th and 11th houses of trade and gains are stronger than your 6th house of service.'); }
    else { phase = 'employee'; reasons.push('Your 6th and 10th houses of service and career are stronger than your houses of trade.'); }
    return { phase, name: PHASE_NAME[phase], age: Math.floor(age), reasons, scores: { employment: r1(emp), business: r1(bus), home: r1(home) } };
  }

  // ---------- professions ----------
  function scoreProfession(B, prof, P, T, cfg) {
    const w = cfg.weights, parts = [], maxw = Math.max(1, ...Object.values(prof.planets));
    for (const [h, wh] of Object.entries(prof.houses)) parts.push({ k: 'house', h: +h, v: r1(wh * B.HS[h].v * w.houseScale) });
    for (const [p, wp] of Object.entries(prof.planets)) if (B.S[p]) parts.push({ k: 'planet', p, v: r1(wp * B.S[p].v / 3) });
    const l10 = B.lord(10), l1 = B.lord(1);
    if (prof.planets[l10]) parts.push({ k: 'tenth', p: l10, v: r1(w.tenthLordLink * prof.planets[l10] / maxw) });
    if (prof.planets[l1]) parts.push({ k: 'lagna', p: l1, v: r1(w.lagnaLord * 2 * prof.planets[l1] / maxw) });
    for (const p of B.occ(10)) if (prof.planets[p]) parts.push({ k: 'inTenth', p, v: r1(w.inTenth * prof.planets[p] / maxw) });
    const d10w = prof.d10 || {}, dmax = Math.max(1, ...Object.values(d10w).concat([0]));
    for (const p of new Set([B.d10lord(1), B.d10lord(10)])) if (d10w[p]) parts.push({ k: 'd10', p, v: r1(w.d10Link * d10w[p] / dmax) });
    for (const p of PL) if (B.pos[p].d10h === 10 && d10w[p]) parts.push({ k: 'd10in', p, v: r1(w.d10Link * d10w[p] / dmax) });
    for (const y of B.yogas) if (prof.yogas && prof.yogas[y.id]) parts.push({ k: 'yoga', y: y.id, v: r1(prof.yogas[y.id]) });
    if (prof.planets[P.md.l]) parts.push({ k: 'md', p: P.md.l, v: r1(w.mahadasha * prof.planets[P.md.l] / maxw * (B.S[P.md.l].v >= 0 ? 1 : -0.5)) });
    if (prof.planets[P.ad.l]) parts.push({ k: 'ad', p: P.ad.l, v: r1(w.antardasha * prof.planets[P.ad.l] / maxw * (B.S[P.ad.l].v >= 0 ? 1 : -0.5)) });
    if (T.jupGood && prof.planets.Jupiter) parts.push({ k: 'jupT', v: r1(w.transitGood) });
    if (prof.planets.Saturn && (T.satGood || T.satHard)) parts.push({ k: 'satT', v: r1(T.satGood ? w.transitGood : w.transitHard) });
    const raw = r1(parts.reduce((a, x) => a + x.v, 0));
    // the score is set later in run(), against this chart's average over all professions (see scoreAll)
    const score = 0;
    const sorted = parts.filter(x => Math.abs(x.v) >= 0.25).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    const pos = sorted.filter(x => x.v > 0).slice(0, 4), neg = sorted.filter(x => x.v < 0).slice(0, 2);
    const key = Object.entries(prof.planets).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const good = P.upcoming.filter(u => (key.slice(0, 2).includes(u.ad) || (prof.planets[u.md] && prof.planets[u.ad])) && B.S[u.ad].v >= -1).slice(0, 3)
      .map(u => ({ md: u.md, ad: u.ad, s: u.s, e: u.e, text: `${u.md}–${u.ad}: ${fmt(Math.max(u.s, P.md.s))} to ${fmt(u.e)}`, now: u.s <= P.now }));
    return { id: prof.id, name: prof.name, score, raw, why: pos.map(x => ({ t: partLine(B, x), v: x.v })), against: neg.map(x => ({ t: partLine(B, x), v: x.v })),
      strengths: prof.strengths || [], challenges: prof.challenges || [], steps: (prof.steps || []).slice(0, 3), periods: good };
  }
  // Score 0-100: how far a profession's raw total sits above or below this chart's average over all professions.
  // centerShare 1 = fully relative to the chart's average, 0 = absolute raw totals. midScore = the score of an average match;
  // minScore and maxScore are the lowest and highest scores shown.
  function scoreAll(list, cfg) {
    const w = cfg.weights, share = w.centerShare ?? 1, mid = w.midScore ?? 55, avg = list.reduce((a, x) => a + x.raw, 0) / Math.max(1, list.length);
    const top = (w.maxScore ?? 95) - mid, bot = mid - (w.minScore ?? 15);
    for (const x of list) { const d = (x.raw - avg * share) / w.scale, t = Math.tanh(d); x.score = Math.max(0, Math.min(100, Math.round(mid + (t >= 0 ? top : bot) * t))); }
    return list;
  }
  function matchField(cfg, field, text) {
    if (field && field !== 'other' && cfg.professions.some(p => p.id === field)) return field;
    const t = String(text || '').toLowerCase().trim(); if (!t) return null;
    let best = null, bs = 0;
    for (const p of cfg.professions) for (const k of p.keywords || []) { const kk = k.toLowerCase(); if (t.includes(kk) && kk.length > bs) { best = p.id; bs = kk.length; } }
    return best;
  }

  // ---------- city ----------
  function geo(a, b) {
    const R = 6371, toR = x => x * Math.PI / 180, dLa = toR(b.lat - a.lat), dLo = toR(b.lon - a.lon);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLo / 2) ** 2, km = 2 * R * Math.asin(Math.sqrt(h));
    const y = Math.sin(dLo) * Math.cos(toR(b.lat)), x = Math.cos(toR(a.lat)) * Math.sin(toR(b.lat)) - Math.sin(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.cos(dLo);
    const brg = norm(Math.atan2(y, x) * 180 / Math.PI);
    return { km: Math.round(km), dir: DIRS[Math.round(brg / 45) % 8] };
  }
  const rating = (v, c) => v >= c.favourable ? 'Favourable' : v <= c.challenging ? 'Challenging' : 'Neutral';
  function cityEval(B, chart, P, cfg, city, H) {
    if (!city || !isFinite(city.lat) || !isFinite(city.lon)) return null;
    const w = cfg.weights, c = cfg.city, ascC = H.calcAt(chart.dt, city.lat, city.lon, chart.tz).asc, lgC = signOf(ascC);
    // planets close to the relocated angles (equal-house cusps of the 1st, 4th, 7th and 10th) act more strongly in that city
    const orb = c.angleOrb || 12, near = (p, k) => { const d = Math.abs(((chart.L[p] - (ascC + k * 90)) % 360 + 540) % 360 - 180); return Math.max(0, 1 - d / orb); };
    const angle = (k, list) => list.reduce((a, p) => a + near(p, k) * B.S[p].v / 3, 0);
    const hR = p => (B.pos[p].s - lgC + 12) % 12 + 1, lordR = h => SL[(lgC + h - 1) % 12];
    const HR = h => { let v = B.S[lordR(h)].v * w.houseLord; for (const p of PL) if (hR(p) === h) v += BEN.has(p) ? w.beneficInHouse : UPA.includes(h) ? w.maleficInUpachaya : w.maleficInHouse; return r1(v); };
    const place = p => KEN.includes(hR(p)) || TRI.includes(hR(p)) ? 1 : DUS.includes(hR(p)) ? -1 : 0;
    const g = geo({ lat: chart.lat, lon: chart.lon }, city), same = g.km < 30;
    const dl = same ? null : cfg.directions[g.dir], dRel = dl ? rel(dl, B.lord(1)) + rel(dl, P.md.l) : 0, dStr = dl ? B.S[dl].v / 4 : 0;
    const far = g.km > c.farKm;
    let career = HR(10) * 0.8 + HR(9) * 0.4 + place(P.md.l) + (dl ? dRel * 0.5 + dStr * 0.5 : 0);
    let money = HR(2) * 0.6 + HR(11) * 0.6 + (HR(12) < 0 ? -0.4 : 0) + place(P.ad.l) * 0.5 + (dl ? dRel * 0.3 : 0);
    let peace = HR(4) * 0.8 + place('Moon') - PL.filter(p => !BEN.has(p) && hR(p) === 12).length * 0.3 + (dl ? dRel * 0.4 : 0);
    const ang = { career: angle(3, PL) + angle(0, PL) * 0.5, money: angle(0, ['Jupiter', 'Venus', 'Mercury', 'Moon']) * 0.5, peace: angle(1, PL) };
    career += ang.career * (c.angleWeight ?? 1); money += ang.money * (c.angleWeight ?? 1); peace += ang.peace * (c.angleWeight ?? 1);
    if (far && (B.HS[12].v > 0 || B.HS[9].v > 0)) career += 0.5;
    if (far && B.HS[4].v > 2) peace -= 0.5;
    career = r1(career); money = r1(money); peace = r1(peace);
    const word = v => v > 1.5 ? 'strong' : v < -0.5 ? 'weak' : 'average';
    const why = {
      career: [`In this city your 10th house of career is ${SIGNS[(lgC + 9) % 12]}, ruled by ${lordR(10)}, which is ${word(B.S[lordR(10)].v)} in your chart.`,
        `Your running ${P.md.l} Mahadasha falls in house ${hR(P.md.l)} for this city.`],
      money: [`Your houses of income and gains (2nd and 11th) are ${word((HR(2) + HR(11)) / 2)} here.`, `Your running ${P.ad.l} Antardasha falls in house ${hR(P.ad.l)} for this city.`],
      peace: [`Your Moon, the planet of the mind, falls in house ${hR('Moon')} for this city.`, `Your 4th house of home and comfort is ruled by ${lordR(4)} here, which is ${word(B.S[lordR(4)].v)} in your chart.`]
    };
    const angP = k => PL.filter(p => near(p, k) > 0.3).sort((a, b) => near(b, k) - near(a, k))[0];
    if (angP(3)) why.career.push(`${angP(3)} sits close to the career angle of the chart for this city, so its effect on work is stronger here (${word(B.S[angP(3)].v)} in your chart).`);
    if (angP(1)) why.peace.push(`${angP(1)} sits close to the home angle of the chart for this city, so it shapes home life more here (${word(B.S[angP(1)].v)} in your chart).`);
    if (dl) {
      const r = dRel > 0 ? 'friendly' : dRel < 0 ? 'not friendly' : 'neutral';
      const dline = `This city is ${g.km} km to the ${DIR_NAME[g.dir]} of your birthplace. That direction is ruled by ${dl}, which is ${r} to your ascendant lord and running Mahadasha lord.`;
      why.career.push(dline); why.peace.push(dline);
    } else why.peace.push('This city is close to your birthplace.');
    if (far && B.HS[4].v > 2) why.peace.push('Your strong 4th house links peace of mind with your home region.');
    return { name: city.name, state: city.state || '', lat: city.lat, lon: city.lon, km: g.km, dir: same ? null : g.dir, dirName: same ? null : DIR_NAME[g.dir], dirLord: dl,
      lagna: SIGNS[lgC], scores: { career, money, peace }, total: r1(career + money + peace),
      ratings: { career: rating(career, c), money: rating(money, c), peace: rating(peace, c) }, why };
  }
  function goodDirections(B, P, cfg) {
    return DIRS.map(d => { const l = cfg.directions[d]; return { dir: d, name: DIR_NAME[d], lord: l, v: r1(B.S[l].v / 3 + rel(l, B.lord(1)) + rel(l, P.md.l) + rel(l, B.lord(10)) * 0.5) }; })
      .sort((a, b) => b.v - a.v || DIRS.indexOf(a.dir) - DIRS.indexOf(b.dir)).filter(x => x.v > 0).slice(0, 3);
  }

  // ---------- remedies ----------
  function remedies(B, P, T, cfg, top, cityRes, dirs) {
    const R = cfg.remedies || {}, effects = [], seen = new Set();
    const keyPlanets = [B.lord(1), B.lord(10), P.md.l, P.ad.l, top && Object.entries((cfg.professions.find(p => p.id === top.id) || {}).planets || {}).sort((a, b) => b[1] - a[1])[0]?.[0], 'Saturn', 'Sun'].filter(Boolean);
    for (const p of keyPlanets) {
      if (seen.has(p) || !B.S[p] || B.S[p].v > -1.5 || !R[p]) continue; seen.add(p);
      let eases;
      if (p === P.ad.l) eases = `Felt most until the current ${P.md.l}–${P.ad.l} period ends in ${fmt(P.ad.e)}.`;
      else if (p === P.md.l) eases = `Eases gradually; the current ${P.md.l} Mahadasha runs until ${fmt(P.md.e)}.`;
      else { const nx = P.upcoming.find(u => u.ad === p && u.s > P.now); eases = nx ? `Felt more during ${p} periods; the next one starts in ${fmt(nx.s)}.` : `Felt more during ${p} periods; steady remedies help in the meantime.`; }
      effects.push({ planet: p, cause: planetLine(B, p, false), area: R[p].area, eases, v: B.S[p].v });
    }
    if (T.satHard && R.Saturn) effects.push({ planet: 'Saturn', cause: T.sadeSati ? `Saturn is moving through house ${T.saturnFromMoon} from your Moon (Sade Sati).` : `Saturn is moving through house ${T.saturnFromMoon} from your Moon.`,
      area: R.Saturn.area, eases: T.satEase ? `Eases when Saturn moves on, around ${fmt(T.satEase)}.` : 'Eases slowly as Saturn moves on.', v: -1.5, transit: true });
    if (cityRes && Object.values(cityRes.ratings).includes('Challenging')) {
      const AW = { career: 'career', money: 'money', peace: 'peace of mind' }, areas = Object.entries(cityRes.ratings).filter(x => x[1] === 'Challenging').map(x => AW[x[0]]);
      effects.push({ planet: null, city: true, cause: `${cityRes.name} is rated challenging for ${areas.join(' and ')} in your chart.`, area: areas.join(' and '),
        eases: dirs.length ? `Eases with the steps below; places to the ${dirs[0].name} of your birthplace are more favourable.` : 'Eases with the steps below.', v: -1 });
    }
    effects.sort((a, b) => a.v - b.v);
    const ef = effects.slice(0, 4), planets = [...new Set(ef.map(e => e.planet).filter(Boolean))];
    if (!planets.length) for (const p of [P.ad.l, P.md.l]) if (R[p] && !planets.includes(p)) planets.push(p);
    const today = [], month = [], long = [];
    for (const p of planets.slice(0, 2)) today.push(...(R[p].today || []).slice(0, 2));
    for (const p of planets.slice(0, 2)) {
      const r = R[p];
      if (r.habit) month.push({ k: 'habit', p, t: r.habit });
      if (r.mantra) month.push({ k: 'mantra', p, t: r.mantra });
      if (r.daan) month.push({ k: 'daan', p, t: r.daan });
      if (r.fast) month.push({ k: 'fast', p, t: r.fast });
    }
    if (top) long.push(...top.steps.slice(0, 2));
    for (const p of planets.slice(0, 2)) if (R[p].long && R[p].long[0]) long.push(R[p].long[0]);
    if (cityRes && Object.values(cityRes.ratings).includes('Challenging') && dirs.length) long.push(`If a move is possible, look at places to the ${dirs[0].name} of your birthplace.`);
    return { effects: ef, today: [...new Set(today)].slice(0, 4), month, long: [...new Set(long)].slice(0, 5) };
  }

  // ---------- one full run ----------
  function run({ cfg, cfgVersion, chart, now, inputs, H }) {
    if (!chart || !chart.L || chart.asc === undefined) throw new Error('Calculate your kundli first.');
    const B = base(chart, cfg), P = periods(chart, H, now); P.now = now;
    const T = transits(B, chart, H, now);
    const phase = predictPhase(B, chart, P, cfg, now);
    const profs = scoreAll(cfg.professions.map(p => scoreProfession(B, p, P, T, cfg)), cfg).sort((a, b) => b.score - a.score || b.raw - a.raw || a.id.localeCompare(b.id));
    const top = profs.slice(0, 5);
    const fid = inputs ? matchField(cfg, inputs.field, inputs.fieldText) : null;
    const current = fid ? (() => { const i = profs.findIndex(p => p.id === fid); return { id: fid, name: profs[i].name, score: profs[i].score, rank: i + 1, of: profs.length }; })() : (inputs && (inputs.field || inputs.fieldText) ? { unmatched: true, text: inputs.fieldText || '' } : null);
    const city = inputs && inputs.city ? cityEval(B, chart, P, cfg, inputs.city, H) : null;
    const dirs = goodDirections(B, P, cfg);
    let suggestions = [];
    if (city) {
      suggestions = cfg.cities.filter(c => c[0].toLowerCase() !== String(city.name).toLowerCase()).map(c => cityEval(B, chart, P, cfg, { name: c[0], state: c[1], lat: c[2], lon: c[3] }, H))
        .sort((a, b) => b.total - a.total || a.km - b.km || a.name.localeCompare(b.name)).slice(0, 5)
        .map(x => ({ name: x.name, state: x.state, lat: x.lat, lon: x.lon, km: x.km, dirName: x.dirName, ratings: x.ratings, total: x.total }));
    }
    const rem = remedies(B, P, T, cfg, top[0], city, dirs);
    return {
      engine: ENGINE_VERSION, cfgVersion, month: T.month,
      chart: { lagna: SIGNS[B.lg], moon: SIGNS[B.pos.Moon.s], d10lagna: SIGNS[B.d10lg], lord10: B.lord(10), lord1: B.lord(1),
        yogas: B.yogas.map(y => ({ id: y.id, name: YOGA_NAME[y.id], planets: y.planets, mean: YOGA_MEAN[y.id] })) },
      periods: { md: P.md, ad: P.ad, mdText: `${P.md.l} Mahadasha, ${P.ad.l} Antardasha (until ${fmt(P.ad.e)})` },
      transit: T, phase, top, all: profs.map(p => ({ id: p.id, name: p.name, score: p.score })), current, city, directions: dirs, suggestions, remedies: rem
    };
  }
  // the period key changes when the antardasha changes: part of the "recalculate when needed" fingerprint
  function periodKey(chart, H, now) { const P = periods(chart, H, now); return P.md.l + '-' + P.ad.l + '-' + Math.round(P.ad.s / 864e5); }

  const api = { ENGINE_VERSION, run, base, cityEval: (args) => { const B = base(args.chart, args.cfg), P = periods(args.chart, args.H, args.now); return cityEval(B, args.chart, P, args.cfg, args.city, args.H); },
    periodKey, monthStart, matchField, PHASES, PHASE_NAME, SIGNS, d10sign, dignity, geo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JKGuideEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
