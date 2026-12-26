// Measures how high and low each "Life now" score really goes, so that "strong pressure" stays rare instead of being shown to everyone.
// 400 sample births (1955-2008, 40 Indian towns) x 50 years of real planet positions. Fixed seed: every run gives the same numbers.
// Run: node tools/life-calibrate.js [write]
const fs = require('fs'), path = require('path'), F = path.join(__dirname, '../public/js/life-engine.js');
const K = require('./calc-node.js'), E = require(F);
let seed = 20261226; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const cache = new Map(), pos = t => { if (!cache.has(t)) cache.set(t, K.calc(t, 23, 79, 0).L); return cache.get(t); };
const H2 = { pos, dasha: K.dasha, ants: K.ants, ORDER: K.DL, YEARS: K.DY };
const A = { now: {}, slow: {} }; for (const k in A) for (const a of E.AK) A[k][a] = [];
for (let i = 0; i < 400; i++) {
  const dt = Date.UTC(1955 + Math.floor(rnd() * 54), Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), Math.floor(rnd() * 60)), la = 9 + rnd() * 24, lo = 70 + rnd() * 22;
  const c = K.calc(dt, la, lo, 5.5), N = E.natal(c), D = K.dasha(c.L.Moon, c.u), dob = new Date(dt).toISOString().slice(0, 10), [, m, d] = dob.split('-').map(Number);
  for (let q = 0; q < 200; q++) { // every quarter, 1977-2026
    const t = Date.UTC(1977, q * 3 + 1, 15, 6, 30), yr = new Date(t).getUTCFullYear(); if (t < c.u.getTime() + 8 * 3.156e10) continue;
    const py = E.red(E.digits(d) + E.digits(m) + E.digits(yr));
    const s = E.at(N, D, H2, t, E.SLOW, py).res, n = E.at(N, D, H2, t, E.PL.filter(p => p !== 'Moon'), py).res;
    for (const a of E.AK) { A.slow[a].push(s[a].raw); A.now[a].push(n[a].raw); }
  }
}
const out = {};
for (const k in A) { out[k] = {}; for (const a of E.AK) { const v = A[k][a], mean = v.reduce((x, y) => x + y, 0) / v.length, sd = Math.sqrt(v.reduce((x, y) => x + (y - mean) ** 2, 0) / v.length); out[k][a] = [+mean.toFixed(3), +sd.toFixed(3)];
  const zs = v.map(x => (x - mean) / sd), pc = f => (zs.filter(f).length / zs.length * 100).toFixed(0) + '%'; console.log(k, a.padEnd(9), out[k][a].join(' '), '| strong', pc(x => x >= 1.25), 'noticeable', pc(x => x >= .65 && x < 1.25), 'mild', pc(x => x >= .15 && x < .65)); } }
console.log('samples', A.now.career.length, 'x', E.AK.length, 'areas');
if (process.argv[2] === 'write') { fs.writeFileSync(F, fs.readFileSync(F, 'utf8').replace(/\/\*NORM\*\/.*?\/\*END\*\//s, `/*NORM*/const NORM = ${JSON.stringify(out)};/*END*/`)); console.log('saved to life-engine.js'); }
