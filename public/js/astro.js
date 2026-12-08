// Astrologer dashboard
(async () => {
  const me = await requireRole('astrologer');
  wireHeader(me);
  const STATUS = {
    pending: ['notice', 'Your profile is waiting for the admin’s approval. It will appear to users once approved.'],
    approved: ['card', 'Your profile is live. Users can see it and send you requests.'],
    rejected: ['notice', 'The admin did not approve your profile. Update your profile details and save to send it for review again.'],
    suspended: ['notice', 'Your profile is suspended and hidden from users. Contact the site admin.']
  };
  const drawStatus = a => { const s = STATUS[a.status] || STATUS.pending; $('status').innerHTML = a.status === 'approved' ? '' : `<div class="${s[0]}" role="status">${badge(a.status)} ${esc(s[1])}</div>`; };

  // ---- profile ----
  const F = { ax: 'experience', apr: 'price', al: 'languages', ac: 'city', as: 'specialties', aph: 'phone', ab: 'bio' };
  const loadProf = async () => { const a = await api('/api/astro/me'); for (const [k, f] of Object.entries(F)) $(k).value = a[f] ?? ''; drawStatus(a); return a; };
  $('pf2').onsubmit = async e => {
    e.preventDefault(); const body = {}; for (const [k, f] of Object.entries(F)) body[f] = $(k).value;
    try { await api('/api/astro/me', { method: 'PUT', body }); $('pmsg').className = 'small ok'; $('pmsg').textContent = 'Profile saved.'; loadProf(); }
    catch (err) { $('pmsg').className = 'small err'; $('pmsg').textContent = err.message; }
  };

  // ---- requests ----
  let pending = null;
  const ACTIONS = { pending: [['accepted', 'Accept', 'btn-ok'], ['declined', 'Decline', 'btn-no']], accepted: [['declined', 'Decline', 'btn-no']],
    confirmed: [['completed', 'Mark completed', 'btn-ok'], ['declined', 'Decline and refund', 'btn-no']] };
  const loadReqs = async () => {
    try {
      const rs = await api('/api/astro/requests');
      const c = s => rs.filter(r => r.status === s).length;
      const nb = $('newbadge'); if (nb) { nb.hidden = !c('pending'); nb.textContent = c('pending') || ''; nb.setAttribute('aria-label', c('pending') + ' new'); }
      $('rtiles').innerHTML = [['New', c('pending')], ['Awaiting payment', c('accepted')], ['Confirmed', c('confirmed')], ['Completed', c('completed')]]
        .map(([l, n]) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`).join('');
      $('rlist').innerHTML = rs.length ? rs.map(r => {
        const digits = (r.phone || '').replace(/\D/g, '');
        return `<article class="card req"><div>${badge(r.status)} <b>${esc(r.user)}</b> <span class="small mut">${r.amount > 0 ? esc(rupees(r.amount)) : 'Free'}</span></div>
        <span class="small mut">Received ${esc(fmtTime(r.created))}${r.preferred ? ', preferred time: ' + esc(r.preferred) : ''}</span>
        ${r.message ? `<p class="small">${esc(r.message)}</p>` : ''}
        ${r.note ? `<p class="small"><b>Your note:</b> ${esc(r.note)}</p>` : ''}
        ${r.phone ? `<p class="small ok">Contact: <a href="tel:${esc(digits)}">${esc(r.phone)}</a> or <a href="https://wa.me/${esc(digits.length === 10 ? '91' + digits : digits)}" target="_blank" rel="noopener">WhatsApp</a></p>` : (r.status === 'pending' ? `<p class="small mut">${r.amount > 0 ? 'After you accept, the user pays online. Their phone number appears once payment is confirmed.' : 'Accept to see the user’s phone number.'}</p>` : r.status === 'accepted' ? `<p class="small mut">Waiting for the user to pay ${esc(rupees(r.amount))}.</p>` : '')}
        ${(ACTIONS[r.status] || []).length ? `<div class="acts">${ACTIONS[r.status].map(([s, l, cls]) => `<button type="button" class="btn-s ${cls}" data-id="${esc(r.id)}" data-s="${s}" data-l="${esc(l)}">${l}</button>`).join('')}</div>` : ''}</article>`;
      }).join('') : '<p class="mut">No requests yet. Requests from users will appear here.</p>';
    } catch (e) { $('rlist').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  $('rlist').onclick = e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    pending = { id: b.dataset.id, status: b.dataset.s };
    $('ndh').textContent = b.dataset.l + ' this request'; $('nds').textContent = b.dataset.l; $('ndmsg').textContent = ''; $('nds').disabled = false; $('nd').showModal();
  };
  $('ndc').onclick = () => $('nd').close();
  $('ndf').onsubmit = async e => {
    e.preventDefault(); $('nds').disabled = true;
    try { await api('/api/astro/requests/' + encodeURIComponent(pending.id), { method: 'POST', body: { status: pending.status, note: $('ndt').value } }); $('nd').close(); $('ndt').value = ''; loadReqs(); }
    catch (err) { $('ndmsg').textContent = err.message; $('nds').disabled = false; }
  };

  // ---- payout details ----
  const loadPayout = async () => {
    try {
      const a = await api('/api/astro/me'); if (!a) return;
      $('pon').value = a.payout_name || ''; $('pou').value = a.payout_upi || ''; $('poa').value = a.payout_acct || ''; $('poi').value = a.payout_ifsc || '';
      if (a.payout_acct) $('pobank').open = true;
      const ok = a.payout_upi || a.payout_acct;
      $('postate').textContent = ok ? 'Saved' : '';
      $('pohint').innerHTML = ok ? '' : '<div class="notice" role="status">Add your UPI ID or bank account below so the admin can pay your earnings.</div>';
    } catch (e) { }
  };
  $('pof').onsubmit = async e => {
    e.preventDefault(); const m = $('pomsg');
    try {
      await api('/api/astro/payout', { method: 'PUT', body: { name: $('pon').value, upi: $('pou').value, acct: $('poa').value, ifsc: $('poi').value } });
      m.className = 'small ok'; m.textContent = 'Payout details saved.'; loadPayout();
    } catch (err) { m.className = 'small err'; m.textContent = err.message; }
  };

  // ---- payments ----
  const loadPays = async () => {
    loadPayout();
    try {
      const d = await api('/api/astro/payments'), t = d.totals;
      $('feeinfo').textContent = d.feePercent ? `The platform keeps ${d.feePercent}% of each payment. The site admin pays out your share and marks it here.` : 'The site admin pays out your earnings and marks each payment here when done.';
      $('ptiles').innerHTML = [['Collected', t.collected], ['Platform fee', t.fee], ['Your earnings', t.earned], ['Paid out to you', t.paidOut], ['Waiting for payout', t.pending], ['Refunded to users', t.refunded]]
        .map(([l, n]) => `<div class="tile"><b>${esc(rupees(n))}</b><span>${l}</span></div>`).join('');
      $('pbody').innerHTML = d.payments.map(p => `<tr><td>${esc(fmtTime(p.created))}</td><td>${esc(p.user)}</td><td class="num">${esc(rupees(p.amount))}</td><td class="num">${esc(rupees(p.fee))}</td><td class="num"><b>${esc(rupees(p.net))}</b></td><td>${esc(METHOD[p.method] || p.method || '—')}</td><td>${badge(p.status)}</td><td>${p.status !== 'paid' ? '—' : p.payoutAt ? esc(fmtDate(p.payoutAt)) : '<span class="small mut">Not yet</span>'}</td><td class="small">${esc(p.payoutRef || '—')}</td></tr>`).join('')
        || '<tr><td colspan="9" class="mut">No payments yet. Payments appear here when users pay for consultations you accepted.</td></tr>';
    } catch (e) { $('pbody').innerHTML = `<tr><td colspan="9" class="err">${esc(e.message)}</td></tr>`; }
  };

  // ---- account ----
  $('un').value = me.user.name; $('ue').value = me.user.email;
  $('usave').onclick = async () => {
    try { await api('/api/me', { method: 'PUT', body: { name: $('un').value } }); $('umsg').className = 'small ok'; $('umsg').textContent = 'Saved.'; $('who').textContent = $('un').value.trim(); }
    catch (e) { $('umsg').className = 'small err'; $('umsg').textContent = e.message; }
  };
  $('psave').onclick = async () => {
    try { await api('/api/me/password', { method: 'POST', body: { current: $('pc').value, next: $('pn').value } }); $('pmsg2').className = 'small ok'; $('pmsg2').textContent = 'Password changed.'; $('pc').value = $('pn').value = ''; }
    catch (e) { $('pmsg2').className = 'small err'; $('pmsg2').textContent = e.message; }
  };
  $('ddel').onclick = async () => {
    if (!(await askConfirm('Delete your astrologer account permanently?', 'Delete'))) return;
    try { await api('/api/me', { method: 'DELETE', body: { password: $('dpw').value } }); location.replace('/'); }
    catch (e) { $('dmsg').textContent = e.message; }
  };

  drawStatus(me.astrologer || { status: 'pending' });
  wireTabs(v => { if (v === 'req') loadReqs(); if (v === 'prof') loadProf(); if (v === 'pay') loadPays(); });
})();
