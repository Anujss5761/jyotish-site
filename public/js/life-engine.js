/* "Life now" engine: which areas of life are under pressure or supported, today, in the past and in the coming years.
   Fixed rules only: no random numbers, no network, no AI. The same birth details and the same day always give the same result.
   Method (all classical): house and planet strength in the birth chart, Vimshottari Mahadasha / Antardasha / Pratyantar,
   transits (gochara) from the Moon and the ascendant weighted by Ashtakavarga points, Sade Sati, plus a small numerology part.
   NORM below was measured by /tools/life-calibrate.js: 400 sample charts x 50 years of real planet positions. */
(function (root) {
  'use strict';
  const VERSION = 1, DAY = 864e5, YEAR = 365.25 * DAY;
  const SL = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
  const EX = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
  const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10] };
  const PL = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  const MAL = { Sun: .5, Mars: 1, Saturn: 1, Rahu: .9, Ketu: .7 }, BENF = { Jupiter: 1, Venus: .7, Mercury: .4, Moon: .4 };
  const FRI = { Sun: 'Moon Mars Jupiter', Moon: 'Sun Mercury', Mars: 'Sun Moon Jupiter', Mercury: 'Sun Venus', Jupiter: 'Sun Moon Mars', Venus: 'Mercury Saturn', Saturn: 'Mercury Venus', Rahu: 'Mercury Venus Saturn', Ketu: 'Mars Venus Saturn' };
  const ENE = { Sun: 'Venus Saturn', Moon: '', Mars: 'Mercury', Mercury: 'Moon', Jupiter: 'Mercury Venus', Venus: 'Sun Moon', Saturn: 'Sun Moon Mars', Rahu: 'Sun Moon Mars', Ketu: 'Sun Moon' };
  const COMB = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
  const ASP = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] };
  // good transit houses from the birth Moon
  const GOOD = { Sun: [3, 6, 10, 11], Moon: [1, 3, 6, 7, 10, 11], Mars: [3, 6, 11], Mercury: [2, 4, 6, 8, 10, 11], Jupiter: [2, 5, 7, 9, 11], Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12], Saturn: [3, 6, 11], Rahu: [3, 6, 10, 11], Ketu: [3, 6, 11] };
  // Ashtakavarga (Parashara): benefic houses of each planet counted from Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, ascendant
  const H = s => s.split('|').map(x => x.trim().split(' ').map(Number));
  const BAV = {
    Sun: H('1 2 4 7 8 9 10 11|3 6 10 11|1 2 4 7 8 9 10 11|3 5 6 9 10 11 12|5 6 9 11|6 7 12|1 2 4 7 8 9 10 11|3 4 6 10 11 12'),
    Moon: H('3 6 7 8 10 11|1 3 6 7 10 11|2 3 5 6 9 10 11|1 3 4 5 7 8 10 11|1 4 7 8 10 11 12|3 4 5 7 9 10 11|3 5 6 11|3 6 10 11'),
    Mars: H('3 5 6 10 11|3 6 11|1 2 4 7 8 10 11|3 5 6 11|6 10 11 12|6 8 11 12|1 4 7 8 9 10 11|1 3 6 10 11'),
    Mercury: H('5 6 9 11 12|2 4 6 8 10 11|1 2 4 7 8 9 10 11|1 3 5 6 9 10 11 12|6 8 11 12|1 2 3 4 5 8 9 11|1 2 4 7 8 9 10 11|1 2 4 6 8 10 11'),
    Jupiter: H('1 2 3 4 7 8 9 10 11|2 5 7 9 11|1 2 4 7 8 10 11|1 2 4 5 6 9 10 11|1 2 3 4 7 8 10 11|2 5 6 9 10 11|3 5 6 12|1 2 4 5 6 7 9 10 11'),
    Venus: H('8 11 12|1 2 3 4 5 8 9 11 12|3 5 6 9 11 12|3 5 6 9 11|5 8 9 10 11|1 2 3 4 5 8 9 10 11|3 4 5 8 9 10 11|1 2 3 4 5 8 9 11'),
    Saturn: H('1 2 4 7 8 10 11|3 6 11|3 5 6 10 11 12|6 8 9 10 11 12|5 6 11 12|6 11 12|3 5 6 11|1 3 4 6 10 11')
  };
  // areas of life: key houses and natural significators, and the ages at which the area makes sense
  const AREAS = {
    career: { h: { 10: 1, 6: .5, 11: .3 }, k: { Saturn: .7, Sun: .6, Mercury: .2 }, age: [18, 66] },
    money: { h: { 2: 1, 11: .9, 5: .2 }, k: { Jupiter: .9, Venus: .5 }, age: [18, 120] },
    love: { h: { 7: 1, 5: .4, 2: .2 }, k: { Venus: 1.1, Jupiter: .3 }, age: [18, 120] },
    family: { h: { 4: 1, 2: .5, 3: .3 }, k: { Moon: .9, Sun: .3 }, age: [0, 120] },
    health: { h: { 1: 1, 6: .5, 8: .4 }, k: { Sun: .7, Mars: .4, Moon: .2 }, age: [0, 120] },
    mind: { h: { 4: .5, 5: .5, 1: .5, 12: .3 }, k: { Moon: 1.2, Mercury: .4 }, age: [12, 120] },
    study: { h: { 5: 1, 4: .5, 9: .4 }, k: { Mercury: 1, Jupiter: .7 }, age: [5, 30] },
    conflict: { h: { 6: 1, 8: .5, 3: .3, 7: .3 }, k: { Mars: 1, Saturn: .3 }, age: [16, 120] }
  };
  const AK = Object.keys(AREAS);
  const W = { natal: .5, md: 1, ad: 1, pd: .5, num: .35 };
  const TW = { Saturn: 1, Jupiter: 1, Rahu: .8, Ketu: .6, Mars: .6, Sun: .3, Venus: .3, Mercury: .2, Moon: .3 };
  const SLOW = ['Saturn', 'Jupiter', 'Rahu', 'Ketu'];
  // personal year / day number -> small pressure (+) or support (-)
  const NUMFX = {
    1: { career: -1, study: -.5 }, 2: { love: -.7, mind: .7, conflict: -.3 }, 3: { study: -.8, love: -.4, money: .3 }, 4: { career: .6, health: .5, money: -.3 }, 5: { mind: .7, family: .4, career: -.3 },
    6: { family: -.6, love: -.5, money: .3 }, 7: { mind: .4, study: -.7, money: .6, love: .4 }, 8: { money: -.8, career: -.6, health: .4 }, 9: { love: .5, conflict: .5, family: .3 }
  };
  /*NORM*/const NORM = {"now":{"career":[-0.493,1.818],"money":[-0.068,1.939],"love":[0.336,1.915],"family":[0.331,1.713],"health":[0.069,1.892],"mind":[0.575,1.974],"study":[0.232,2.082],"conflict":[-0.523,1.815]},"slow":{"career":[-0.686,1.786],"money":[-0.295,1.908],"love":[0.019,1.887],"family":[0.057,1.675],"health":[-0.166,1.86],"mind":[0.246,1.94],"study":[-0.113,2.05],"conflict":[-0.652,1.786]}};/*END*/

  const norm = x => ((x % 360) + 360) % 360, sg = l => Math.floor(norm(l) / 30), hs = (s, from) => (s - from + 12) % 12 + 1;
  const red = n => { while (n > 9) n = String(n).split('').reduce((a, b) => a + +b, 0); return n; };
  const digits = s => red(String(s).replace(/\D/g, '').split('').reduce((a, b) => a + +b, 0));

  function natal(chart, opts) {
    const L = chart.L, moon = sg(L.Moon), lg = opts && opts.noTime ? moon : sg(chart.asc), pos = {}, S = {};
    for (const p of PL) pos[p] = { s: sg(L[p]), h: hs(sg(L[p]), lg) };
    for (const p of PL) {
      const s = pos[p].s, h = pos[p].h, l = SL[s]; let v = 0;
      if (EX[p] === s) v += 3; else if (EX[p] !== undefined && (EX[p] + 6) % 12 === s) v -= 3; else if (OWN[p] && OWN[p].includes(s)) v += 2; else if (FRI[p].includes(l)) v += 1; else if (ENE[p].includes(l)) v -= 1;
      if ([6, 8, 12].includes(h)) v += MAL[p] && h === 6 ? 1 : -1.5; else if ([1, 4, 5, 7, 9, 10].includes(h)) v += 1; else if (MAL[p] && [3, 11].includes(h)) v += 1;
      if (COMB[p] && Math.abs(norm(L[p] - L.Sun + 180) - 180) < COMB[p]) v -= 1;
      if (p !== 'Jupiter' && ASP.Jupiter.includes(hs(s, pos.Jupiter.s))) v += .75;
      S[p] = v;
    }
    const refs = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].map(p => pos[p].s).concat(lg), bav = {};
    for (const p of Object.keys(BAV)) { bav[p] = Array(12).fill(0); BAV[p].forEach((hl, i) => hl.forEach(h => bav[p][(refs[i] + h - 1) % 12]++)); }
    const lord = h => SL[(lg + h - 1) % 12], rules = {};
    for (const p of PL) rules[p] = []; for (let h = 1; h <= 12; h++) rules[lord(h)].push(h);
    const N = { L, lg, moon, pos, S, bav, lord, rules, area: {} };
    for (const a of AK) {
      const A = AREAS[a], ev = [];
      for (const [h, w] of Object.entries(A.h)) {
        const l = lord(+h); ev.push({ k: 'house', h: +h, p: l, lh: pos[l].h, v: -S[l] * .35 * w * W.natal });
        for (const p of PL) if (pos[p].h === +h) { const m = MAL[p] ? ([3, 6, 11].includes(+h) ? -.4 : .7) * MAL[p] : -.6 * BENF[p]; ev.push({ k: 'occ', p, h: +h, v: m * w * W.natal }); }
      }
      for (const [p, w] of Object.entries(A.k)) ev.push({ k: 'planet', p, v: -S[p] * .4 * w * W.natal });
      N.area[a] = ev;
    }
    return N;
  }

  // how a dasha lord acts on one area
  function dashaFx(N, a, p) {
    const A = AREAS[a], q = N.pos[p]; let link = .3 + (A.k[p] || 0) * .5, place = 0;
    for (const [h, w] of Object.entries(A.h)) {
      if (N.rules[p].includes(+h)) link += .6 * w; if (q.h === +h) link += .6 * w;
      if ((ASP[p] || [7]).includes(hs(+h - 1, q.h - 1))) link += .25 * w;
    }
    const main = +Object.keys(A.h).sort((x, y) => A.h[y] - A.h[x])[0], fr = hs(q.h - 1, main - 1);
    if ([6, 8, 12].includes(fr)) place += .8; else if ([1, 5, 9, 11].includes(fr)) place -= .5;
    const r = N.rules[p]; let fn = 0;
    if (r.some(h => [6, 8, 12].includes(h)) && !r.some(h => [1, 5, 9].includes(h))) fn += .7; if (r.some(h => [1, 5, 9].includes(h))) fn -= .6;
    return { v: (-N.S[p] * .35 + place + fn + (p === 'Rahu' || p === 'Ketu' ? .25 : 0)) * Math.min(link, 1.6), link };
  }

  // one planet's transit on every area
  function transitFx(N, p, lon) {
    const s = sg(lon), hM = hs(s, N.moon), hL = hs(s, N.lg), good = GOOD[p].includes(hM), out = {};
    const b = N.bav[p] ? N.bav[p][s] : null, soft = b === null ? 1 : MAL[p] ? 1 + (4 - b) * .15 : 1 + (b - 4) * .15; // more points = kinder planet
    const sade = p === 'Saturn' && [12, 1, 2].includes(hM), ash = p === 'Saturn' && [4, 8].includes(hM);
    for (const a of AK) {
      const A = AREAS[a]; let v = 0, best = null;
      v += (good ? -.35 : .35) * (p === 'Jupiter' ? 1.1 : 1);
      if (p === 'Jupiter' && good) v -= .15;
      for (const [h, w] of Object.entries(A.h)) {
        const on = hL === +h, asp = (ASP[p] || [7]).includes(hs(+h - 1, hL - 1));
        if (!on && !asp) continue;
        const m = MAL[p] ? ([3, 6, 11].includes(+h) ? (on ? -.5 : .15) : (on ? .9 : .5)) * MAL[p] : -(on ? .8 : .6) * BENF[p], x = m * w * Math.max(.4, soft);
        v += x; if (!best || Math.abs(x) > Math.abs(best.x)) best = { h: +h, on, x };
      }
      for (const [k, w] of Object.entries(A.k)) if (N.pos[k].s === s && k !== p) v += (MAL[p] ? .6 * MAL[p] : -.5 * BENF[p]) * w;
      if (sade) v += a === 'mind' ? .8 : a === 'health' || a === 'family' ? .4 : .2; if (ash) v += a === 'mind' || a === 'family' ? .4 : .2;
      out[a] = { v: v * TW[p], hM, hL, best, b, sade: sade ? 1 : 0, good };
    }
    return out;
  }

  // everything that acts on each area at time t. planets = which transits to include
  function at(N, D, H2, t, planets, num) {
    const find = l => l.find(x => t >= x.s && t < x.e), md = find(D), ad = md && find(H2.ants(md));
    let pd = null;
    if (ad) { const o = H2.ORDER, Y = H2.YEARS; let i = o.indexOf(ad.l), s = ad.s; for (let k = 0; k < 9; k++) { const j = (i + k) % 9, e = s + (ad.e - ad.s) * Y[j] / 120; if (t < e || k === 8) { pd = { l: o[j], s, e }; break; } s = e; } }
    const pos = H2.pos(t), res = {}, T = {};
    for (const p of planets) T[p] = transitFx(N, p, pos[p]);
    for (const a of AK) {
      const ev = N.area[a].slice();
      if (md) ev.push({ k: 'md', p: md.l, v: dashaFx(N, a, md.l).v * W.md });
      if (ad) ev.push({ k: 'ad', p: ad.l, v: dashaFx(N, a, ad.l).v * W.ad });
      if (pd) ev.push({ k: 'pd', p: pd.l, v: dashaFx(N, a, pd.l).v * W.pd });
      for (const p of planets) ev.push({ k: 'tr', p, ...T[p][a] });
      if (num && NUMFX[num][a]) ev.push({ k: 'num', n: num, v: NUMFX[num][a] * W.num });
      res[a] = { raw: ev.reduce((x, e) => x + e.v, 0), ev };
    }
    return { res, md, ad, pd, pos };
  }
  const z = (a, raw, kind) => { const n = NORM && NORM[kind][a]; return n ? (raw - n[0]) / n[1] : raw; };
  const level = v => v >= 1.25 ? 3 : v >= .65 ? 2 : v >= .15 ? 1 : 0;
  // the planet to name for an area: the running dasha lords count most, then transits, then the birth chart
  const DW = { md: 1.5, ad: 1.6, pd: 1.1, tr: .75, house: .5, planet: .5, occ: .5 };
  const lead = (ev, sign, dflt) => { const by = {}; for (const e of ev) if (e.p && e.v * sign > 0) by[e.p] = (by[e.p] || 0) + e.v * sign * DW[e.k]; const s = Object.entries(by).sort((x, y) => y[1] - x[1] || PL.indexOf(x[0]) - PL.indexOf(y[0])); return s.length ? s[0][0] : dflt; };
  const driver = ev => lead(ev, 1, 'Saturn'), helper = ev => lead(ev, -1, 'Jupiter');

  // periods where a monthly series stays high (sign=1) or low (sign=-1)
  function periods(ser, sign, minLen, maxLen) {
    const out = [];
    for (const a of AK) {
      const v = ser.map(x => x.z[a] === null ? null : x.z[a] * sign);
      const sm = v.map((x, i) => { if (x === null) return -9; const w = [v[i - 1], x, v[i + 1]].filter(y => y !== null && y !== undefined); return w.reduce((p, q) => p + q, 0) / w.length; });
      let thr = .8;
      const seen = Array(sm.length).fill(false);
      for (;;) {
        let pk = -1; for (let i = 0; i < sm.length; i++) if (!seen[i] && sm[i] >= thr && (pk < 0 || sm[i] > sm[pk])) pk = i;
        if (pk < 0) break;
        let i0 = pk, i1 = pk; const fl = Math.max(.55, sm[pk] - .9);
        while (i1 - i0 + 1 < maxLen) { const l = i0 > 0 && !seen[i0 - 1] ? sm[i0 - 1] : -9, r = i1 < sm.length - 1 && !seen[i1 + 1] ? sm[i1 + 1] : -9; if (Math.max(l, r) < fl) break; if (l >= r) i0--; else i1++; }
        for (let i = Math.max(0, i0 - 3); i <= Math.min(sm.length - 1, i1 + 3); i++) seen[i] = true;
        const n = i1 - i0 + 1; if (n >= minLen) out.push({ area: a, from: ser[i0].t, to: ser[i1].t, peak: ser[pk].t, z: sm[pk], score: sm[pk] * Math.pow(n, .25), ev: ser[pk].ev[a] });
      }
    }
    return out.sort((x, y) => y.score - x.score || x.from - y.from);
  }
  const pick = (l, n, perArea) => { const c = {}, o = []; for (const p of l) { if ((c[p.area] || 0) >= perArea) continue; if (o.filter(q => p.from <= q.to && p.to >= q.from).length > 1) continue; c[p.area] = (c[p.area] || 0) + 1; o.push(p); if (o.length === n) break; } return o.sort((x, y) => x.from - y.from); };

  /* chart {L, asc, birthUT, dob:'yyyy-mm-dd'}, now (ms), H2 {pos(ms)->longitudes, dasha(moon, Date), ants(md), ORDER, YEARS}
     opts {noTime, tune:{area: shift}} */
  function run(chart, now, H2, opts) {
    opts = opts || {};
    const N = natal(chart, opts), D = H2.dasha(chart.L.Moon, new Date(chart.birthUT)), tune = opts.tune || {};
    const ist = new Date(now + 5.5 * 36e5), y = ist.getUTCFullYear(), m = ist.getUTCMonth(), d = ist.getUTCDate();
    const noon = Date.UTC(y, m, d, 6, 30), age = t => (t - chart.birthUT) / YEAR, ok = (a, t) => age(t) >= AREAS[a].age[0] && age(t) < AREAS[a].age[1];
    const [, bm, bd] = chart.dob.split('-').map(Number), pyOf = yy => red(digits(bd) + digits(bm) + digits(yy));
    const num = { birth: red(bd), destiny: digits(chart.dob), year: pyOf(y) }; num.month = red(num.year + m + 1); num.day = red(num.month + d);
    // now: all planets but the Moon, so it changes gently; today: with the Moon and the personal day
    const X = at(N, D, H2, noon, PL.filter(p => p !== 'Moon'), num.year), moonFx = transitFx(N, 'Moon', X.pos.Moon);
    const areas = AK.filter(a => ok(a, noon)).map(a => {
      const v = z(a, X.res[a].raw, 'now') + (tune[a] || 0);
      return { area: a, z: v, level: level(v), driver: driver(X.res[a].ev), helper: helper(X.res[a].ev), ev: X.res[a].ev, today: moonFx[a].v + (NUMFX[num.day][a] || 0) * .15 };
    }).sort((p, q) => q.z - p.z);
    // month by month series of the slow planets and dasha
    const mt = k => Date.UTC(y, m + k, 15, 6, 30), series = (k0, k1) => { const o = []; for (let k = k0; k <= k1; k++) { const t = mt(k); if (age(t) < 8) continue; const q = at(N, D, H2, t, SLOW, pyOf(new Date(t).getUTCFullYear())), e = { t, z: {}, ev: {} }; for (const a of AK) { e.z[a] = ok(a, t) ? z(a, q.res[a].raw, 'slow') : null; e.ev[a] = q.res[a].ev; } o.push(e); } return o; };
    const back = series(-180, -3), fwd = series(0, 60);
    const past = pick(periods(back, 1, 4, 22), 5, 2), pastGood = pick(periods(back, -1, 4, 22), 2, 1);
    const f36 = fwd.slice(1, 37).map(e => ({ ...e, z: Object.fromEntries(AK.map(a => [a, e.z[a] === null ? null : e.z[a] + (tune[a] || 0)])) }));
    const next = pick(periods(f36, 1, 2, 14), 3, 1), nextGood = pick(periods(f36, -1, 2, 14), 3, 1);
    const deco = l => l.map(p => ({ area: p.area, from: p.from, to: p.to, peak: p.peak, z: p.z, driver: driver(p.ev), helper: helper(p.ev), ev: p.ev, age: Math.floor(age(p.from)) }));
    // when the present phase began: the first month of the unbroken run up to now (null = under a month, 0 = over 3 years)
    const b3 = series(-36, -1).concat(fwd[0] ? [fwd[0]] : []);
    for (const c of areas) if (c.level) { let i = b3.length - 1; while (i >= 0 && b3[i].z[c.area] !== null && b3[i].z[c.area] >= .4) i--; c.since = i === b3.length - 1 ? null : i < 0 ? 0 : b3[i + 1].t; }
    // the same area three months from now, from the slow planets and dasha
    for (const c of areas) c.later = fwd[3] && fwd[3].z[c.area] !== null ? fwd[3].z[c.area] + (tune[c.area] || 0) : null;
    for (const c of areas) if (c.level) { c.ease = null; for (let i = 1; i < fwd.length - 1; i++) if (fwd[i].z[c.area] !== null && fwd[i].z[c.area] < .4 && fwd[i + 1].z[c.area] < .4) { c.ease = fwd[i].t; break; } }
    // today: the area's present state plus the Moon's effect on it
    const td = x => x.z * .5 + x.today, tl = [...areas].sort((p, q) => td(q) - td(p)), hm = hs(sg(X.pos.Moon), N.moon);
    return { v: VERSION, day: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, areas, problems: areas.filter(a => a.level >= 1).slice(0, 3), support: areas.filter(a => a.z <= -.15).slice(-2).reverse(),
      today: { moonHouse: hm, good: GOOD.Moon.includes(hm), care: tl[0].area, smooth: tl[tl.length - 1].area, day: num.day }, num, past: deco(past), pastGood: deco(pastGood), next: deco(next), nextGood: deco(nextGood),
      dasha: { md: X.md && X.md.l, ad: X.ad && X.ad.l, pd: X.pd && X.pd.l, mdEnd: X.md && X.md.e, adEnd: X.ad && X.ad.e, pdEnd: X.pd && X.pd.e }, natal: { S: N.S, bav: N.bav } };
  }
  const api = { VERSION, run, natal, at, AREAS, AK, PL, SLOW, z, level, digits, red, BAV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JKLifeEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
