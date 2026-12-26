// Interactive score charts in My kundli: this month (days, or months of a year) and year by year.
// calc.js calculates every score; this file only draws them. Higher is always better here.
(function () {
  const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = { Bars: '<path d="M5 20V10M12 20V4M19 20v-7"/>', Line: '<path d="M3 17l6-7 4 4 8-9"/>', Calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>' };
  const svgI = p => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ZOOM = [1, 1.5, 2, 3, 4];
  /* cfg: { areas:{name:colour}, max, good, low, unit(v)->text, word(v)->text, views:[{id,label}], ranges:[{id,label}]|null,
            get(state)->{title, items:[{id,label,full,v:{area:score},now,more,action}], prev, next}, start:{view} , hint } */
  function mount(el, cfg) {
    const names = Object.keys(cfg.areas);
    const st = { view: cfg.start, off: 0, area: names[0], type: 'Bars', z: 0, sel: null, range: cfg.ranges ? cfg.ranges[cfg.ranges.length - 1].id : null };
    let data = null;
    const band = v => v >= cfg.good ? 'g' : v < cfg.low ? 'b' : 'm';
    const load = keep => { data = cfg.get(st); if (!keep || !data.items.some(i => i.id === st.sel)) { const n = data.items.find(i => i.now) || data.items[0]; st.sel = n && n.id; } };
    const seg = (key, list, cur, label) => `<div class="seg ch-seg" role="group" aria-label="${label}">${list.map(([id, t, ic]) => `<button type="button" data-ch="${key}" data-val="${id}" aria-pressed="${id === cur}">${ic || ''}<span>${t}</span></button>`).join('')}</div>`;

    function plot(w) {
      const it = data.items, n = it.length, H = 250, T = 22, B = 30, W = Math.round(w * ZOOM[st.z]), y = v => T + (1 - v / cfg.max) * (H - T - B), sw = W / n, x = i => sw * (i + .5), all = st.area === 'all';
      const vals = it.map(i => i.v[st.area]), hi = Math.max(...vals), lo = Math.min(...vals), every = Math.max(1, Math.ceil(Math.max(...it.map(o => o.label.length)) * 8.5 / sw + .15));
      const bg = `<rect x="0" width="${W}" y="${y(cfg.max)}" height="${y(cfg.good) - y(cfg.max)}" class="ch-zg"/><rect x="0" width="${W}" y="${y(cfg.low)}" height="${y(0) - y(cfg.low)}" class="ch-zb"/><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="ch-ax"/>`;
      let marks = '';
      if (all) marks = names.map(a => `<polyline fill="none" stroke="${cfg.areas[a]}" stroke-width="${a === 'Overall' ? 3.5 : 2}" stroke-linejoin="round" points="${it.map((o, i) => x(i) + ',' + y(o.v[a])).join(' ')}"/>`).join('');
      else if (st.type === 'Bars') { const bw = Math.min(46, sw * .72); marks = it.map((o, i) => { const v = o.v[st.area]; return `<rect x="${x(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${Math.max(2, y(0) - y(v))}" rx="${Math.min(6, bw / 3)}" class="ch-${band(v)}${o.id === st.sel ? ' on' : ''}"/>`; }).join(''); }
      else marks = `<polyline class="ch-ln" fill="none" points="${it.map((o, i) => x(i) + ',' + y(o.v[st.area])).join(' ')}"/>` + it.map((o, i) => `<circle cx="${x(i)}" cy="${y(o.v[st.area])}" r="${o.id === st.sel ? 7 : Math.min(5, sw * .3)}" class="ch-${band(o.v[st.area])}${o.id === st.sel ? ' on' : ''}"/>`).join('');
      // numbers: on every mark when there is room, otherwise on the highest, lowest and chosen ones
      const nums = all ? '' : it.map((o, i) => { const v = o.v[st.area]; const show = sw >= 30 || o.id === st.sel || (v === hi && vals.indexOf(hi) === i) || (v === lo && vals.indexOf(lo) === i); return show ? `<text x="${Math.max(12, Math.min(W - 12, x(i)))}" y="${y(v) - 8}" text-anchor="middle" class="ch-n${o.id === st.sel ? ' on' : ''}">${v}</text>` : ''; }).join('');
      const labs = it.map((o, i) => i % every === 0 && !(o.id !== st.sel && Math.abs(i - it.findIndex(q => q.id === st.sel)) < every && every > 1) || o.id === st.sel ? `<text x="${Math.max(o.label.length * 3.6 + 1, Math.min(W - o.label.length * 3.6 - 1, x(i)))}" y="${H - 9}" text-anchor="middle" class="ch-x${o.now ? ' now' : ''}${o.id === st.sel ? ' on' : ''}">${h(o.label)}</text>` : '').join('');
      const si = it.findIndex(o => o.id === st.sel), cur = si < 0 ? '' : `<rect x="${x(si) - sw / 2}" y="${T - 14}" width="${sw}" height="${H - T - B + 14}" rx="6" class="ch-cur"/>`;
      const hit = it.map((o, i) => `<rect x="${sw * i}" y="0" width="${sw}" height="${H}" fill="transparent" data-pick="${h(o.id)}"/>`).join('');
      return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(cfg.aria)}">${bg}${cur}${marks}${nums}${labs}${hit}</svg>`;
    }
    function calendar() {
      const it = data.items, days = st.view === 'month', a = st.area === 'all' ? names[0] : st.area;
      const head = days ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<small>${d}</small>`).join('') + '<i></i>'.repeat(data.first) : '';
      return `<div class="ch-cal${days ? ' d7' : ''}">${head}${it.map(o => `<button type="button" data-pick="${h(o.id)}" class="ch-c${band(o.v[a])}${o.now ? ' now' : ''}" aria-pressed="${o.id === st.sel}"><span>${h(o.label)}</span><b>${o.v[a]}</b></button>`).join('')}</div>`;
    }
    function answer() {
      const a = st.area === 'all' ? names[0] : st.area, s = [...data.items].sort((p, q) => q.v[a] - p.v[a]), k = data.items.length > 12 ? 3 : 2, l = x => x.map(o => `<b>${h(o.short || o.label)}</b>`).join(', ');
      if (s.length < 4) return '';
      return `<div class="ch-ans"><p><span class="ch-dot g"></span><span>Best:</span> ${l(s.slice(0, k))}</p><p><span class="ch-dot b"></span><span>Lowest:</span> ${l(s.slice(-k).reverse())}</p></div>`;
    }
    function detail() {
      const i = data.items.findIndex(o => o.id === st.sel), o = data.items[i]; if (!o) return '';
      const a = st.area === 'all' ? names[0] : st.area, v = o.v[a];
      return `<div class="ch-det" role="status"><div class="ch-dh"><button type="button" class="ch-ar" data-ch="step" data-val="-1" aria-label="Previous"${i ? '' : ' disabled'}>‹</button><div><p class="ch-full">${h(o.full)}${o.now ? ` <span class="tag">${cfg.now[st.view]}</span>` : ''}</p><p><b class="ch-big">${cfg.unit(v)}</b> <span class="ch-w ${band(v)}">${cfg.word(v)}</span></p></div><button type="button" class="ch-ar" data-ch="step" data-val="1" aria-label="Next"${i < data.items.length - 1 ? '' : ' disabled'}>›</button></div>
        <div class="ch-parts">${names.map(n => `<span><i style="background:${cfg.areas[n]}"></i><span>${n}</span> <b>${cfg.unit(o.v[n])}</b></span>`).join('')}</div>${o.more ? `<p class="small mut">${o.more}</p>` : ''}${o.action ? `<button type="button" class="btn-s btn-ghost" data-ch="act">${o.action}</button>` : ''}</div>`;
    }
    function draw(center) {
      const sc = el.querySelector('.ch-sc'), keep = sc ? sc.scrollLeft : 0, all = st.area === 'all', cal = st.type === 'Calendar' && !all;
      el.innerHTML = `<div class="ch-top">${cfg.views.length > 1 ? seg('view', cfg.views, st.view, 'Time') : ''}${cfg.ranges ? seg('range', cfg.ranges.map(r => [r.id, r.label]), st.range, 'Years shown') : ''}${seg('type', [['Bars', 'Bars', svgI(ICON.Bars)], ['Line', 'Line', svgI(ICON.Line)], ['Calendar', 'Boxes', svgI(ICON.Calendar)]], all ? 'Line' : st.type, 'Chart type')}</div>
        <div class="ch-area" role="group" aria-label="Area">${names.map(n => `<button type="button" data-ch="area" data-val="${n}" aria-pressed="${st.area === n}">${n}</button>`).join('')}<button type="button" data-ch="area" data-val="all" aria-pressed="${all}">Compare all</button></div>
        <div class="ch-nav">${data.prev !== undefined ? `<button type="button" class="ch-ar" data-ch="off" data-val="-1" aria-label="Previous"${data.prev ? '' : ' disabled'}>‹</button>` : ''}<b>${data.title}</b>${data.prev !== undefined ? `<button type="button" class="ch-ar" data-ch="off" data-val="1" aria-label="Next"${data.next ? '' : ' disabled'}>›</button>` : ''}${st.off ? '<button type="button" class="link" data-ch="now">Back to today</button>' : ''}
          ${cal ? '' : `<span class="ch-z" role="group" aria-label="Zoom"><button type="button" class="ch-ar" data-ch="z" data-val="-1" aria-label="Zoom out"${st.z ? '' : ' disabled'}>−</button><button type="button" class="ch-ar" data-ch="z" data-val="1" aria-label="Zoom in"${st.z < ZOOM.length - 1 ? '' : ' disabled'}>+</button></span>`}</div>
        ${answer()}${cal ? calendar() : '<div class="ch-sc" tabindex="0" role="region" aria-label="Chart. Scroll sideways when zoomed in."></div>'}
        <p class="ch-leg small">${all ? names.map(n => `<span><i style="background:${cfg.areas[n]}"></i><span>${n}</span></span>`).join('') : `<span><i class="g"></i><span>Good: ${cfg.good} or more</span></span><span><i class="m"></i><span>In between</span></span><span><i class="b"></i><span>Go gently: below ${cfg.low}</span></span>`}</p>
        ${detail()}<p class="small mut">${cfg.hint}</p>`;
      const s2 = el.querySelector('.ch-sc'); if (!s2) return;
      const w = Math.max(260, s2.clientWidth || 600); s2.innerHTML = plot(w);
      if (center) { const i = data.items.findIndex(o => o.id === st.sel), W = w * ZOOM[st.z]; s2.scrollLeft = W * (i + .5) / data.items.length - w / 2; } else s2.scrollLeft = keep;
      el.dataset.w = s2.clientWidth;
    }
    el.addEventListener('click', e => {
      const p = e.target.closest('[data-pick]'); if (p) { st.sel = p.dataset.pick; draw(); if (p.tagName === 'BUTTON') refocus(`[data-pick="${st.sel}"]`); return; }
      const b = e.target.closest('[data-ch]'); if (!b) return; const k = b.dataset.ch, v = b.dataset.val;
      if (k === 'act') { const o = data.items.find(i => i.id === st.sel), r = o.act(); if (r) { st.view = r.view; st.off = r.off; st.z = 0; st.sel = null; load(); draw(true); el.scrollIntoView({ block: 'nearest' }); } return; }
      if (k === 'view') { st.view = v; st.off = 0; st.z = 0; st.sel = null; load(); } else if (k === 'range') { st.range = v; st.z = 0; load(true); }
      else if (k === 'off') { st.off += +v; st.sel = null; load(); } else if (k === 'now') { st.off = 0; st.sel = null; load(); }
      else if (k === 'type') { st.type = v; if (st.area === 'all') st.area = names[0]; } else if (k === 'area') st.area = v;
      else if (k === 'z') st.z = Math.max(0, Math.min(ZOOM.length - 1, st.z + +v));
      else if (k === 'step') { const i = data.items.findIndex(o => o.id === st.sel) + +v; if (data.items[i]) st.sel = data.items[i].id; }
      draw(k !== 'type' && k !== 'area'); refocus(`[data-ch="${k}"]${v ? `[data-val="${v}"]` : ''}`);
    });
    const refocus = q => { const f = el.querySelector(q); if (f && !f.disabled) f.focus({ preventScroll: true }); };
    // redraw to fit when the page becomes visible or the phone is turned
    if (window.ResizeObserver) new ResizeObserver(() => { const s = el.querySelector('.ch-sc'); if (s && s.clientWidth && Math.abs(s.clientWidth - +el.dataset.w) > 4) draw(true); }).observe(el);
    load(); draw(true);
  }
  window.JKCharts = { mount };
})();
