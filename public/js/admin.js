// Admin panel
(async () => {
  const me = await requireRole('admin');
  wireHeader(me);
  const err = e => { $('amsg').textContent = e.message; };
  const list = o => Object.keys(o).length ? Object.entries(o).map(([k, v]) => `<p>${badge(k)} <b>${v}</b></p>`).join('') : '<p class="mut small">None yet.</p>';

  // ---- overview ----
  // how often users say a "Life now" result was true (totals only)
  const loadLife = async () => {
    try {
      const j = await api('/api/admin/life-stats'), N = { career: 'Career and work', money: 'Money and savings', love: 'Love and marriage', family: 'Family and home', health: 'Health and energy', mind: 'Mind and stress', study: 'Studies and focus', conflict: 'Obstacles and disputes' };
      const row = (n, c) => { const t = c.y + c.p + c.n; return `<tr><td>${esc(n)}</td><td>${c.y}</td><td>${c.p}</td><td>${c.n}</td><td>${t ? Math.round((c.y + c.p / 2) / t * 100) + '%' : '—'}</td></tr>`; };
      const tab = (h, o) => { const k = Object.keys(o); return k.length ? `<h3>${h}</h3><div class="sc"><table><tr><th>Area</th><th>Yes</th><th>Partly</th><th>No</th><th>Match</th></tr>${k.sort().map(x => row(N[x] || x, o[x])).join('')}</table></div>` : ''; };
      $('lstat').innerHTML = j.users ? `<p>${j.users} users have answered.</p>` + tab('Past periods', j.past) + tab('Right now', j.now) : '<p class="mut">No answers yet.</p>';
    } catch (e) { $('lstat').textContent = e.message; }
  };
  const loadStats = async () => {
    loadLife();
    try {
      const s = await api('/api/admin/stats');
      const r = s.roles, total = (r.user || 0) + (r.astrologer || 0);
      $('tiles').innerHTML = [
        ['Total sign-ups', total], ['Users', r.user || 0], ['Astrologers', r.astrologer || 0],
        ['Joined today', s.today], ['Last 7 days', s.last7], ['Last 30 days', s.last30],
        ['Active in 7 days', s.active7], ['Pending approvals', s.astrologers.pending || 0],
        ['Requests', Object.values(s.requests).reduce((a, b) => a + b, 0)], ['Payments collected', rupees(s.payments.collected)]
      ].map(([l, n]) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`).join('');
      const mx = Math.max(1, ...s.daily.map(d => d.n));
      $('bars').className = 'pc-wrap';
      $('bars').innerHTML = pillChart(s.daily.map((d, i) => ({ v: d.n, x: i % 7 === 0 || i === s.daily.length - 1 ? d.day.slice(5) : '', tip: `${d.day}: ${d.n} sign-up${d.n === 1 ? '' : 's'}` })), { max: mx, ticks: [mx, Math.round(mx / 2), 0] });
      $('bars').setAttribute('aria-label', 'Daily sign-ups: ' + s.daily.map(d => d.day + ' ' + d.n).join(', '));
      $('b0').textContent = ''; $('b1').textContent = '';
      $('astat').innerHTML = list(s.astrologers); $('rstat').innerHTML = list(s.requests);
      const pb = $('pendbadge'), pend = s.astrologers.pending || 0; if (pb) { pb.hidden = !pend; pb.textContent = pend || ''; pb.setAttribute('aria-label', pend + ' pending'); }
      $('warn').innerHTML = (!s.storage.persistent ? '<div class="notice"><b>Data is on temporary storage.</b> This host wipes the SQLite file when the server restarts, so sign-ups will be lost. Add a free Postgres DATABASE_URL (see the README).</div>' : '')
        + payWarn(s.payments)
        + `<p class="small mut">Database: ${esc(s.storage.kind)}. Ask Claude: ${s.ask ? 'on' : 'off (set ANTHROPIC_API_KEY to switch it on)'}. Payments: ${s.payments.on ? (s.payments.testMode ? 'Razorpay test mode' : 'Razorpay live') : 'off'}.</p>`;
    } catch (e) { err(e); }
  };

  const payWarn = p => !p.on ? '<div class="notice"><b>Online payments are off.</b> Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on your host (see the README). Users can’t pay for consultations until then.</div>'
    : (!p.webhook ? '<div class="notice"><b>Razorpay webhook secret is missing.</b> Payments still work, but add RAZORPAY_WEBHOOK_SECRET so payments are confirmed even if a user closes the browser mid-payment.</div>' : '')
    + (p.testMode ? '<div class="notice"><b>Razorpay test mode.</b> No real money moves. Switch to live keys when you’re ready to accept payments.</div>' : '');

  // ---- users ----
  let users = [];
  const drawUsers = () => {
    const role = $('ur').value, rows = users.filter(u => !role || u.role === role);
    $('ucount').textContent = `${rows.length} account${rows.length === 1 ? '' : 's'} shown`;
    $('ubody').innerHTML = rows.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${badge(u.role)}</td><td>${esc(fmtDate(u.created))}</td><td>${esc(fmtDate(u.last_login))}</td><td>${u.requests}</td>
      <td>${u.disabled ? badge('disabled') : '<span class="small ok">active</span>'}</td>
      <td>${u.role === 'admin' ? '<span class="small mut">—</span>' : `<button type="button" class="btn-s btn-ghost" data-u="${esc(u.id)}" data-a="${u.disabled ? 'enable' : 'disable'}">${u.disabled ? 'Enable' : 'Disable'}</button> <button type="button" class="btn-s btn-no" data-u="${esc(u.id)}" data-a="delete" data-n="${esc(u.name)}">Delete</button>`}</td></tr>`).join('')
      || '<tr><td colspan="8" class="mut">No accounts match.</td></tr>';
  };
  let qt;
  const loadUsers = async () => { try { users = await api('/api/admin/users?q=' + encodeURIComponent($('uq').value)); window.I18N && I18N.addNames(users.map(u => u.name)); drawUsers(); } catch (e) { err(e); } };
  $('uq').oninput = () => { clearTimeout(qt); qt = setTimeout(loadUsers, 300); };
  $('ur').onchange = drawUsers;
  $('ubody').onclick = async e => {
    const b = e.target.closest('button[data-u]'); if (!b) return;
    if (b.dataset.a === 'delete' && !(await askConfirm(`Delete ${b.dataset.n} and all their data permanently?`, 'Delete'))) return;
    b.disabled = true;
    try { await api('/api/admin/users/' + encodeURIComponent(b.dataset.u), { method: 'POST', body: { action: b.dataset.a } }); loadUsers(); }
    catch (x) { err(x); b.disabled = false; }
  };

  // ---- astrologers ----
  const NEXT = { pending: [['approved', 'Approve', 'btn-ok'], ['rejected', 'Reject', 'btn-no']], approved: [['suspended', 'Suspend', 'btn-no']],
    rejected: [['approved', 'Approve', 'btn-ok']], suspended: [['approved', 'Restore', 'btn-ok']] };
  const loadAstro = async () => {
    try {
      const rs = await api('/api/admin/astrologers');
      window.I18N && I18N.addNames(rs.map(r => r.name));
      $('alist').innerHTML = rs.length ? '<div class="grid">' + rs.map(a => `<article class="card ac">
        <div class="hd"><div class="av" translate="no">${esc(initials(a.name))}</div><div><h3>${esc(a.name)}</h3><span class="small mut">${esc(a.email)}</span></div></div>
        <div>${badge(a.status)}${a.disabled ? ' ' + badge('disabled') : ''}</div>
        <p class="small"><b>${esc(a.experience)} yrs</b>, ₹${esc(a.price)}${a.city ? ', ' + esc(a.city) : ''}</p>
        <p class="small"><b>Phone:</b> ${esc(a.phone)}</p>
        ${a.languages ? `<p class="small"><b>Languages:</b> ${esc(a.languages)}</p>` : ''}
        ${a.specialties ? `<p class="small"><b>Specialties:</b> ${esc(a.specialties)}</p>` : ''}
        <p class="small mut">${esc(a.bio)}</p>
        <p class="small mut">Applied ${esc(fmtDate(a.created))}. Requests: ${a.requests}, completed: ${a.completed}.</p>
        <div class="acts" style="display:flex;gap:6px;flex-wrap:wrap">${(NEXT[a.status] || []).map(([s, l, c]) => `<button type="button" class="btn-s ${c}" data-id="${esc(a.user_id)}" data-s="${s}">${l}</button>`).join('')}</div>
        </article>`).join('') + '</div>' : '<p class="mut">No astrologers have registered yet.</p>';
    } catch (e) { err(e); }
  };
  $('alist').onclick = async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return; b.disabled = true;
    try { await api('/api/admin/astrologers/' + encodeURIComponent(b.dataset.id), { method: 'POST', body: { status: b.dataset.s } }); loadAstro(); }
    catch (x) { err(x); b.disabled = false; }
  };

  // ---- requests ----
  const loadReq = async () => {
    try {
      const rs = await api('/api/admin/requests');
      window.I18N && I18N.addNames(rs.flatMap(r => [r.user_name, r.astro_name]));
      $('rbody').innerHTML = rs.map(r => `<tr><td>${esc(fmtTime(r.created))}</td><td>${esc(r.user_name || 'Deleted user')}</td><td>${esc(r.astro_name || 'Deleted astrologer')}<br><span class="small mut">${r.mode === 'live' ? 'Live chat' : r.minutes ? `${MEDIUM[r.medium] || 'Chat'} · ${r.minutes} min` : 'Session'}${r.cat && CATS[r.cat] ? ' · ' + esc(CATS[r.cat]) : ''}</span></td><td class="num">${r.amount > 0 ? esc(rupees(r.amount)) : 'Free'}</td><td>${esc(r.preferred || '—')}</td><td>${badge(r.status)}</td><td>${esc(fmtTime(r.updated))}</td></tr>`).join('')
        || '<tr><td colspan="7" class="mut">No requests yet.</td></tr>';
    } catch (e) { err(e); }
  };

  // ---- payments ----
  let pays = [];
  const drawPays = () => {
    const f = $('pf').value, rows = pays.filter(p => !f || (f === 'owed' ? p.status === 'paid' && !p.payoutAt : f === 'refunded' ? ['refunded', 'refund_pending'].includes(p.status) : p.status === f));
    $('pbody').innerHTML = rows.map(p => `<tr><td>${esc(fmtTime(p.created))}</td><td>${esc(p.user)}</td><td>${p.kind === 'topup' ? '<span class="mut">Wallet top-up</span>' : esc(p.astrologer) + (p.kind === 'chat' ? ' <span class="cat">Live chat</span>' : '')}</td><td class="num">${esc(rupees(p.amount))}</td><td class="num">${esc(rupees(p.fee))}</td><td class="num">${esc(rupees(p.net))}</td>
      <td>${esc(METHOD[p.method] || p.method || '—')}</td><td>${badge(p.status)}</td><td>${p.status !== 'paid' ? '—' : p.payoutAt ? esc(fmtDate(p.payoutAt)) : '<span class="small mut">Owed</span>'}</td><td class="small">${esc(p.payoutRef || '—')}</td><td class="small">${esc(p.paymentId || p.orderId)}</td>
      <td>${p.status === 'paid' && p.kind === 'topup' ? `<button type="button" class="btn-s btn-no" data-p="${esc(p.id)}" data-a="refund" data-n="${esc(rupees(p.amount))}">Refund</button>`
        : p.status === 'paid' ? (p.payoutAt ? `<button type="button" class="btn-s btn-ghost" data-p="${esc(p.id)}" data-a="unpayout">Undo payout</button>`
        : `<button type="button" class="btn-s btn-ok" data-p="${esc(p.id)}" data-a="payout">Mark paid out</button> <button type="button" class="btn-s btn-no" data-p="${esc(p.id)}" data-a="refund" data-n="${esc(rupees(p.amount))}">Refund</button>`) : ''}</td></tr>`).join('')
      || '<tr><td colspan="12" class="mut">No payments match.</td></tr>';
  };
  const loadPays = async () => {
    try {
      const [ps, s] = await Promise.all([api('/api/admin/payments'), api('/api/admin/stats')]); pays = ps; window.I18N && I18N.addNames(ps.flatMap(p => [p.user, p.astrologer]));
      // money in = consultations + wallet top-ups; earnings = consultations + live chats paid from wallets
      const paid = ps.filter(p => p.status === 'paid'), earn = paid.filter(p => p.kind !== 'topup'), sum = (a, f) => a.reduce((t, p) => t + f(p), 0);
      $('paywarn').innerHTML = payWarn(s.payments);
      $('ptiles').innerHTML = [['Collected', sum(paid.filter(p => p.kind !== 'chat'), p => p.amount)], ['Platform fees', sum(earn, p => p.fee)], ['Owed to astrologers', sum(earn.filter(p => !p.payoutAt), p => p.net)],
        ['Paid out', sum(earn.filter(p => p.payoutAt), p => p.net)], ['Held in user wallets', s.payments.walletHeld || 0], ['Refunded', sum(ps.filter(p => p.kind !== 'chat' && ['refunded', 'refund_pending'].includes(p.status)), p => p.amount)]]
        .map(([l, n]) => `<div class="tile"><b>${esc(rupees(n))}</b><span>${l}</span></div>`).join('');
      drawPays(); loadDue();
    } catch (e) { err(e); }
  };

  // ---- payouts due: one row per astrologer, with a UPI link that opens Google Pay, PhonePe or Paytm on a phone ----
  let due = [];
  const upiLink = d => `upi://pay?pa=${d.upi}&pn=${encodeURIComponent(d.holder || d.name)}&am=${(d.owed / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent('Jyotish Kundli payout')}`;
  const loadDue = async () => {
    try {
      due = await api('/api/admin/payouts');
      $('podue').innerHTML = due.length ? `<div class="podue">${due.map((d, i) => {
        const to = d.upi ? `<b>${esc(d.upi)}</b> <span class="small mut">${esc(d.holder)}</span>`
          : d.acct ? `<b>A/c ${esc(d.acct)}</b> <span class="small mut">IFSC ${esc(d.ifsc)} · ${esc(d.holder)}</span>`
          : '<span class="small err">No payout details yet. Ask the astrologer to add them under Payments.</span>';
        return `<div class="card po"><div class="po-hd"><div><b>${esc(d.name)}</b><span class="small mut">${d.count} payment${d.count === 1 ? '' : 's'}</span></div><b class="po-amt">${esc(rupees(d.owed))}</b></div>
          <p class="po-to"><span class="small mut">Send to</span> ${to}</p>
          <div class="acts">${d.upi ? `<a class="btn-like btn-s" style="flex:none" href="${esc(upiLink(d))}">Pay in UPI app</a><button type="button" class="btn-s btn-ghost" data-copy="${esc(d.upi)}">Copy UPI ID</button>`
            : d.acct ? `<button type="button" class="btn-s btn-ghost" data-copy="${esc(d.acct)}">Copy account no.</button><button type="button" class="btn-s btn-ghost" data-copy="${esc(d.ifsc)}">Copy IFSC</button>` : ''}
          <button type="button" class="btn-s btn-ok" data-due="${i}">Mark ${esc(rupees(d.owed))} paid</button></div></div>`; }).join('')}</div>
          <p class="small mut">“Pay in UPI app” works on a phone with Google Pay, PhonePe, Paytm or BHIM. If the app blocks the link, copy the UPI ID and pay it yourself, then mark it paid.</p>`
        : '<p class="small mut">Nothing is owed to astrologers right now.</p>';
    } catch (e) { err(e); }
  };
  const askRef = (d) => new Promise(done => {
    let dlg = $('refd');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'refd'; dlg.setAttribute('aria-labelledby', 'refh');
      dlg.innerHTML = `<form method="dialog"><h3 id="refh"></h3><p class="small mut">Add the UPI or bank reference number (UTR) so you and the astrologer can match the transfer later.</p>
        <label>Reference number (optional)<input id="refi" maxlength="40" autocomplete="off"></label>
        <div class="acts"><button value="ok" class="btn-s">Mark paid</button><button value="cancel" class="btn-s btn-ghost" formnovalidate>Cancel</button></div></form>`;
      document.body.appendChild(dlg);
    }
    $('refh').textContent = `Mark ${rupees(d.owed)} paid to ${d.name}?`; $('refi').value = '';
    dlg.onclose = () => done(dlg.returnValue === 'ok' ? $('refi').value.trim() : null);
    dlg.showModal();
  });
  $('podue').onclick = async e => {
    const c = e.target.closest('[data-copy]');
    if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); const t = c.textContent; c.textContent = 'Copied'; setTimeout(() => { c.textContent = t; }, 1500); } catch (x) { } return; }
    const b = e.target.closest('[data-due]'); if (!b) return;
    const d = due[+b.dataset.due], ref = await askRef(d); if (ref === null) return;
    b.disabled = true;
    try { await api(`/api/admin/payouts/${encodeURIComponent(d.astrologerId)}`, { method: 'POST', body: { ref } }); loadPays(); }
    catch (x) { err(x); b.disabled = false; }
  };
  $('pf').onchange = drawPays;
  $('pbody').onclick = async e => {
    const b = e.target.closest('button[data-p]'); if (!b) return;
    if (b.dataset.a === 'refund' && !(await askConfirm(`Refund ${b.dataset.n} to the user through Razorpay? Their consultation will be cancelled.`, 'Refund'))) return;
    b.disabled = true;
    try {
      if (b.dataset.a === 'refund') await api(`/api/admin/payments/${encodeURIComponent(b.dataset.p)}/refund`, { method: 'POST', body: {} });
      else await api(`/api/admin/payments/${encodeURIComponent(b.dataset.p)}/payout`, { method: 'POST', body: { undo: b.dataset.a === 'unpayout' } });
      loadPays();
    } catch (x) { err(x); b.disabled = false; }
  };

  // ---------- Career & City Guidance rules ----------
  const gmsg = (t, ok) => { const m = $('gmsg'); m.textContent = t; m.className = 'small ' + (ok ? 'ok' : 'err'); };
  const gver = g => { $('gver').textContent = `Version ${g.version}${g.custom ? (g.updated ? ', last changed ' + fmtDate(g.updated) : '') : ' (default rules)'}`; };
  async function loadGuide() {
    gmsg('', true);
    try { const g = await api('/api/admin/guidance/config'); $('gjson').value = JSON.stringify(g.cfg, null, 2); gver(g); }
    catch (e) { gmsg(e.message); }
  }
  const gparse = () => { try { return JSON.parse($('gjson').value); } catch (e) { gmsg('This is not valid JSON: ' + e.message); return null; } };
  $('gfmt').onclick = () => { const c = gparse(); if (c) { $('gjson').value = JSON.stringify(c, null, 2); gmsg('The JSON is valid. Saving also checks the rules.', true); } };
  $('gsave').onclick = async () => {
    const c = gparse(); if (!c) return;
    $('gsave').disabled = true;
    try { const r = await api('/api/admin/guidance/config', { method: 'PUT', body: { cfg: c } }); gmsg(`Saved as version ${r.version}. Users see the new rules the next time they open Career & City.`, true); const g = await api('/api/admin/guidance/config'); gver(g); }
    catch (e) { gmsg(e.message); } finally { $('gsave').disabled = false; }
  };
  $('greset').onclick = async () => {
    if (!confirm('Replace the rules with the defaults that came with the website?')) return;
    try { const r = await api('/api/admin/guidance/reset', { method: 'POST', body: {} }); await loadGuide(); gmsg(`Default rules restored as version ${r.version}.`, true); }
    catch (e) { gmsg(e.message); }
  };
  const show = wireTabs(v => { $('amsg').textContent = ''; ({ over: loadStats, users: loadUsers, astro: loadAstro, req: loadReq, pay: loadPays, guide: loadGuide })[v](); });
  $('gsearch').onsubmit = e => { e.preventDefault(); $('uq').value = $('gq').value; show('users', true); };
  if (location.hash.slice(1) && location.hash.slice(1) !== 'over') api('/api/admin/stats').then(s => { const pb = $('pendbadge'), pend = s.astrologers.pending || 0; pb.hidden = !pend; pb.textContent = pend || ''; }).catch(() => { });
})();
