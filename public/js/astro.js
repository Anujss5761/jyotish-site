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
  const F = { ax: 'experience', al: 'languages', ac: 'city', as: 'specialties', aph: 'phone', ab: 'bio' };
  $('acats').innerHTML = Object.entries(CATS).map(([k, n]) => `<div class="catrow"><label><input type="checkbox" data-cat="${k}"> ${esc(n)}</label>
    <input type="number" min="0" max="1000" step="1" inputmode="numeric" data-rate="${k}" placeholder="Base" aria-label="${esc(n)} rate, rupees per minute (empty uses base rate)"></div>`).join('');
  $('acats').onchange = e => { const k = e.target.dataset.cat; if (k) $('acats').querySelector(`[data-rate="${k}"]`).disabled = !e.target.checked; };
  const loadProf = async () => {
    const a = await api('/api/astro/me'); for (const [k, f] of Object.entries(F)) $(k).value = a[f] ?? '';
    $('arate').value = a.baseRate ? a.baseRate / 100 : ''; $('ashare').checked = !!a.share_phone;
    $('avoice').value = a.voice_rate > 0 ? a.voice_rate / 100 : ''; $('avideo').value = a.video_rate > 0 ? a.video_rate / 100 : '';
    for (const k of Object.keys(CATS)) {
      const on = k in (a.cats || {}), box = $('acats').querySelector(`[data-cat="${k}"]`), inp = $('acats').querySelector(`[data-rate="${k}"]`);
      box.checked = on; inp.disabled = !on; inp.value = on && a.cats[k] > 0 ? a.cats[k] / 100 : '';
    }
    drawStatus(a); return a;
  };
  $('pf2').onsubmit = async e => {
    e.preventDefault(); const body = {}; for (const [k, f] of Object.entries(F)) body[f] = $(k).value;
    body.rate = $('arate').value; body.sharePhone = $('ashare').checked; body.cats = {};
    body.voiceRate = $('avoice').value; body.videoRate = $('avideo').value;
    $('acats').querySelectorAll('[data-cat]').forEach(b => { if (b.checked) body.cats[b.dataset.cat] = $('acats').querySelector(`[data-rate="${b.dataset.cat}"]`).value; });
    try { await api('/api/astro/me', { method: 'PUT', body }); $('pmsg').className = 'small ok'; $('pmsg').textContent = 'Profile saved.'; loadProf(); }
    catch (err) { $('pmsg').className = 'small err'; $('pmsg').textContent = err.message; }
  };

  // ---- requests ----
  let pending = null;
  const ACTIONS = { pending: [['accepted', 'Accept', 'btn-ok'], ['declined', 'Decline', 'btn-no']], accepted: [['declined', 'Decline', 'btn-no']],
    confirmed: [['completed', 'Mark completed', 'btn-ok'], ['declined', 'Decline and refund', 'btn-no']] };
  const what = r => r.mode === 'live' ? `Live chat · ${perMin(r.rate)}` : r.minutes ? `${MEDIUM[r.medium] || 'Chat'} · ${r.minutes} min · ${r.amount > 0 ? rupees(r.amount) : 'Free'}` : (r.amount > 0 ? rupees(r.amount) : 'Free');
  const title0 = document.title; let lastLive = '';
  const loadReqs = async () => {
    try {
      const rs = await api('/api/astro/requests');
      window.I18N && I18N.addNames(rs.map(r => r.user));
      const c = s => rs.filter(r => r.status === s).length;
      // incoming live chats are shown on top, with sound-free alerts (title and vibration)
      const live = rs.filter(r => r.mode === 'live' && (r.status === 'pending' || r.status === 'active'));
      $('livein').innerHTML = live.map(r => `<article class="card ${r.status === 'pending' ? 'livecall' : ''}"><div class="switch"><div>${badge(r.status)} <b>${esc(r.user)}</b> wants to chat now
        <div class="small mut">${esc([r.catName, perMin(r.rate)].filter(Boolean).join(' · '))}${r.message ? ' · ' + esc(r.message) : ''}</div>${r.status === 'pending' ? birthCard(r.birth, 'Check birth details before accepting') : ''}</div>
        <div class="acts">${r.status === 'pending' ? `<button type="button" class="btn-s btn-ok" data-live="${esc(r.id)}" data-s="accepted">Accept and chat</button><button type="button" class="btn-s btn-no" data-live="${esc(r.id)}" data-s="declined">Decline</button>`
          : `<button type="button" class="btn-s" data-chat="${esc(r.id)}">Open chat</button>`}</div></div></article>`).join('');
      const pend = live.filter(r => r.status === 'pending').map(r => r.id).join();
      document.title = live.some(r => r.status === 'pending') ? '(1) New live chat · ' + title0 : title0;
      if (pend && pend !== lastLive) { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (x) { } }
      lastLive = pend;
      const nb = $('newbadge'); if (nb) { nb.hidden = !c('pending'); nb.textContent = c('pending') || ''; nb.setAttribute('aria-label', c('pending') + ' new'); }
      $('rtiles').innerHTML = [['New', c('pending')], ['Awaiting payment', c('accepted')], ['Confirmed', c('confirmed')], ['Completed', c('completed')]]
        .map(([l, n]) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`).join('');
      $('rlist').innerHTML = rs.length ? rs.map(r => {
        const digits = (r.phone || '').replace(/\D/g, '');
        return `<article class="card req"><div>${badge(r.status)} <b>${esc(r.user)}</b> <span class="small mut">${esc(what(r))}</span>${r.catName ? ` <span class="cat">${esc(r.catName)}</span>` : ''}</div>
        <span class="small mut">Received ${esc(fmtTime(r.created))}${r.preferred ? ', preferred time: ' + esc(r.preferred) : ''}</span>
        ${r.message ? `<p class="small">${esc(r.message)}</p>` : ''}
        ${r.note ? `<p class="small"><b>Your note:</b> ${esc(r.note)}</p>` : ''}
        ${r.phone ? `<p class="small ok">Contact: <a href="tel:${esc(digits)}">${esc(r.phone)}</a> or <a href="https://wa.me/${esc(digits.length === 10 ? '91' + digits : digits)}" target="_blank" rel="noopener">WhatsApp</a></p>` : (r.status === 'pending' ? `<p class="small mut">${r.amount > 0 ? 'After you accept, the user pays online. Their phone number appears once payment is confirmed.' : 'Accept to see the user’s phone number.'}</p>` : r.status === 'accepted' ? `<p class="small mut">Waiting for the user to pay ${esc(rupees(r.amount))}.</p>` : '')}
        ${r.birth && ['pending', 'accepted', 'confirmed'].includes(r.status) ? birthCard(r.birth) : r.birth ? `<details class="small"><summary>Birth details: ${esc(r.birth.name)}</summary>${birthCard(r.birth)}</details>` : ''}
        ${r.chat || (JK_FEATURES.guidance && r.guidanceShared) ? `<div class="acts">${r.chat ? `<button type="button" class="btn-s" data-chat="${esc(r.id)}">${r.status === 'completed' ? 'View chat' : 'Open chat'}</button>` : ''}${JK_FEATURES.guidance && r.guidanceShared ? `<button type="button" class="btn-s btn-ghost" data-guide="${esc(r.id)}">Career &amp; City guidance</button>` : ''}</div>` : ''}
        ${r.mode !== 'live' && (ACTIONS[r.status] || []).length ? `<div class="acts">${ACTIONS[r.status].map(([s, l, cls]) => `<button type="button" class="btn-s ${cls}" data-id="${esc(r.id)}" data-s="${s}" data-l="${esc(l)}">${l}</button>`).join('')}</div>` : ''}</article>`;
      }).join('') : '<p class="mut">No requests yet. Requests from users will appear here.</p>';
    } catch (e) { $('rlist').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  const chatClick = async e => {
    const c = e.target.closest('button[data-chat]'); if (c) { openChat(c.dataset.chat, { onClose: loadReqs }); return true; }
    const l = e.target.closest('button[data-live]'); if (!l) return false;
    l.disabled = true;
    try { await api('/api/astro/requests/' + encodeURIComponent(l.dataset.live), { method: 'POST', body: { status: l.dataset.s } }); if (l.dataset.s === 'accepted') openChat(l.dataset.live, { onClose: loadReqs }); }
    catch (x) { alertBox(x.message); }
    loadReqs(); return true;
  };
  const alertBox = t => { $('livein').insertAdjacentHTML('afterbegin', `<p class="err small" role="alert">${esc(t)}</p>`); };
  $('livein').onclick = chatClick;
  // Career & City guidance a user chose to share with this astrologer (read only)
  const showGuide = async id => {
    let d = $('gdlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'gdlg'; d.className = 'gdlg'; d.setAttribute('aria-labelledby', 'gdlg-h'); document.body.appendChild(d); }
    d.innerHTML = '<div class="gdlg-hd"><h2 id="gdlg-h">Career &amp; City guidance</h2><button type="button" class="btn-ghost btn-s" id="gdlg-x">Close</button></div><div id="gdlg-b"><p class="small mut">Loading…</p></div>';
    $('gdlg-x').onclick = () => d.close();
    d.showModal();
    try { const g = await api('/api/astro/requests/' + encodeURIComponent(id) + '/guidance'); $('gdlg-b').innerHTML = window.JKGuideView ? JKGuideView.sharedView(g.result, g.inputs) + `<p class="small mut">Shared by the user. Saved ${esc(fmtDate(g.updated))}.</p>` : ''; }
    catch (err) { $('gdlg-b').innerHTML = `<p class="err">${esc(err.message)}</p>`; }
  };
  $('rlist').onclick = async e => {
    if (await chatClick(e)) return;
    const gb = e.target.closest('button[data-guide]'); if (gb) return showGuide(gb.dataset.guide);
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
      const d = await api('/api/astro/payments'), t = d.totals; window.I18N && I18N.addNames(d.payments.map(p => p.user));
      $('feeinfo').textContent = d.feePercent ? `The platform keeps ${d.feePercent}% of each payment. The site admin pays out your share and marks it here.` : 'The site admin pays out your earnings and marks each payment here when done.';
      $('ptiles').innerHTML = [['Collected', t.collected], ['Platform fee', t.fee], ['Your earnings', t.earned], ['Paid out to you', t.paidOut], ['Waiting for payout', t.pending], ['Refunded to users', t.refunded]]
        .map(([l, n]) => `<div class="tile"><b>${esc(rupees(n))}</b><span>${l}</span></div>`).join('');
      $('pbody').innerHTML = d.payments.map(p => `<tr><td>${esc(fmtTime(p.created))}</td><td>${esc(p.user)}${p.kind === 'chat' ? ' <span class="cat">Live chat</span>' : ''}</td><td class="num">${esc(rupees(p.amount))}</td><td class="num">${esc(rupees(p.fee))}</td><td class="num"><b>${esc(rupees(p.net))}</b></td><td>${esc(METHOD[p.method] || p.method || '—')}</td><td>${badge(p.status)}</td><td>${p.status !== 'paid' ? '—' : p.payoutAt ? esc(fmtDate(p.payoutAt)) : '<span class="small mut">Not yet</span>'}</td><td class="small">${esc(p.payoutRef || '—')}</td></tr>`).join('')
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

  // ---- online for live chat ----
  let online = false, timer = null;
  const drawOnline = () => {
    $('onlb').textContent = online ? 'Go offline' : 'Go online'; $('onlb').setAttribute('aria-pressed', String(online));
    $('onlb').className = 'btn-s ' + (online ? 'btn-no' : 'btn-ok');
    $('onltxt').innerHTML = online ? '<span class="dot on" aria-hidden="true"></span>You are online. Keep this page open; new live chats appear here.' : 'You are offline. Users can still book sessions.';
    clearInterval(timer); timer = setInterval(() => { if (online || !$('v-req').hidden) loadReqs(); }, online ? 5000 : 30000);
  };
  $('onlb').onclick = async () => {
    try { const r = await api('/api/astro/online', { method: 'POST', body: { on: !online } }); online = r.online; drawOnline(); }
    catch (e) { $('onltxt').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  api('/api/astro/me').then(a => { online = !!(a && a.isOnline); drawOnline(); }).catch(() => drawOnline());
  // closing the page goes offline by itself: the server stops counting you as online two minutes after the last check-in

  drawStatus(me.astrologer || { status: 'pending' });
  wireTabs(v => { if (v === 'req') loadReqs(); if (v === 'prof') loadProf(); if (v === 'pay') loadPays(); });
})();
