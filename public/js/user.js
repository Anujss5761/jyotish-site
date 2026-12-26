// User app: account data, astrologer list, requests, account settings, Ask Claude
(async () => {
  const me = await requireRole('user');
  wireHeader(me);

  // ---- saved data store used by the calculator ----
  window.KV = await api('/api/kv').catch(() => ({}));
  const timers = {};
  window.kvSave = (k, v) => {
    window.KV[k] = JSON.parse(JSON.stringify(v));
    clearTimeout(timers[k]);
    timers[k] = setTimeout(() => api('/api/kv/' + encodeURIComponent(k), { method: 'PUT', body: { v: window.KV[k] } })
      .then(() => { $('syncmsg').textContent = ''; })
      .catch(e => { $('syncmsg').textContent = 'Could not save to your account: ' + e.message; }), 400);
  };

  // ---- calculator ----
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/js/calc.js'; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
  if (!$('n').value) $('n').value = me.user.name;

  // ---- Ask Claude card (only when the server has a Claude key) ----
  const cfg = await api('/api/config').catch(() => ({}));
  if (cfg.ask) {
    const out = $('out');
    const add = () => {
      if (!out.querySelector('h2') || $('askc')) return;
      const box = document.createElement('div'); box.className = 'card'; box.id = 'askc';
      box.innerHTML = '<h2 style="margin-top:.2em">Ask Claude about this chart</h2><p class="mut small">Claude explains only the values calculated on this page. It cannot change the calculations, and answers can be wrong.</p><label>Your question<input id="askq" maxlength="300" placeholder="For example: what should I focus on this month?"></label><button type="button" id="askb">Ask Claude</button><div id="askr" class="small" style="white-space:pre-wrap;margin-top:10px"></div>';
      const t = $('todo'); t ? t.after(box) : out.prepend(box);
      $('askb').onclick = async () => {
        const btn = $('askb'), r = $('askr'); btn.disabled = true; r.textContent = 'Asking Claude…';
        const chart = [...out.children].map(e => {
          if (e === box || e.id === 'todo') return '';
          if (e.tagName === 'H2') return '\n## ' + e.textContent;
          if (e.classList.contains('sc')) return [...e.querySelector('table').rows].map(row => [...row.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n');
          if (e.tagName === 'ARTICLE') return e.innerText;
          return '';
        }).join('\n').slice(0, 14000);
        try { const j = await api('/api/ask', { method: 'POST', body: { chart, question: $('askq').value } }); r.textContent = j.answer || 'No answer.'; }
        catch (e) { r.textContent = e.message; }
        btn.disabled = false;
      };
    };
    new MutationObserver(add).observe(out, { childList: true });
    add();
  }

  // ---- astrologers: category filter, per-minute rates, chat now or book a session ----
  let astros = [], target = null, cat = '', reqMode = 'session', wallet = null;
  const offers = (a, c) => !Object.keys(a.cats).length || c in a.cats;
  const rateIn = (a, c) => (c && a.cats[c]) || a.rate;
  const fromRate = a => { const v = Object.values(a.cats); return v.length ? Math.min(...v) : a.rate; };
  $('acat').innerHTML = `<button type="button" class="fchip" data-cat="" aria-pressed="true">All</button>` +
    Object.entries(CATS).map(([k, n]) => `<button type="button" class="fchip" data-cat="${k}" aria-pressed="false">${esc(n)}</button>`).join('');
  $('acat').onclick = e => {
    const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat;
    $('acat').querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawAstros();
  };
  const drawAstros = () => {
    const q = $('aq').value.trim().toLowerCase();
    const list = astros.filter(a => (!cat || offers(a, cat)) && (!q || [a.name, a.languages, a.city, a.specialties, a.bio, ...Object.keys(a.cats).map(k => CATS[k])].join(' ').toLowerCase().includes(q)));
    $('alist').innerHTML = list.length ? '<div class="grid">' + list.map(a => astroCard(a, true)).join('') + '</div>'
      : `<p class="mut">${astros.length ? 'No astrologer matches your search.' : 'No astrologers are available yet. Please check back soon.'}</p>`;
  };
  const loadAstros = async () => {
    try { astros = await api('/api/astrologers'); window.I18N && I18N.addNames(astros.map(a => a.name)); drawAstros(); drawHomeAstros(); }
    catch (e) { $('alist').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  $('aq').oninput = drawAstros;
  const loadWallet = async () => { try { wallet = await api('/api/wallet'); } catch (e) { wallet = { balance: 0, tx: [] }; } drawWallet(); return wallet; };
  const medium = () => (document.querySelector('input[name=rqmed]:checked') || {}).value || 'chat';
  const rateOf = (a, c, md) => md === 'chat' ? rateIn(a, c) : a[md];
  // chat / voice / video buttons show this astrologer's price; ones they don't offer are greyed out
  const drawMedia = () => {
    for (const md of ['chat', 'voice', 'video']) {
      const r = rateOf(target, $('rqcat').value, md), inp = document.querySelector(`input[name=rqmed][value=${md}]`);
      inp.disabled = md !== 'chat' && !(r > 0); $('mp-' + md).textContent = inp.disabled ? 'Not offered' : perMin(r);
    }
    if (document.querySelector('input[name=rqmed]:checked').disabled) document.querySelector('input[name=rqmed][value=chat]').checked = true;
  };
  $('rqmed').onchange = () => reqTotal();
  const reqTotal = () => {
    if (reqMode !== 'live') drawMedia();
    const r = reqMode === 'live' ? rateIn(target, $('rqcat').value) : rateOf(target, $('rqcat').value, medium());
    $('rqtot').innerHTML = reqMode === 'live'
      ? `<b>${esc(perMin(r))}</b>, paid from your wallet only for the minutes you chat. Wallet balance: <b>${esc(rupees(wallet ? wallet.balance : 0))}</b>.`
      : `<b>${esc(MEDIUM[medium()])}: ${esc(perMin(r))} × ${esc($('rqmin').value)} min = ${esc(r > 0 ? rupees(r * $('rqmin').value) : 'Free')}</b>. You pay after the astrologer accepts.`;
  };
  $('rqcat').onchange = reqTotal; $('rqmin').onchange = reqTotal;
  // ---- birth details: filled from a saved family profile, sent to the astrologer first ----
  const profs = () => { const p = (window.KV || {})['jk-profiles']; return Array.isArray(p) ? p : []; };
  const fillBirth = p => {
    $('rbn').value = p ? p.n || '' : me.user.name; $('rbg').value = p && ['Male', 'Female', 'Other'].includes(p.g) ? p.g : '';
    $('rbd').value = p ? p.d || '' : ''; $('rbt').value = p ? p.t || '' : ''; $('rbp').value = p ? (p.p || '') + (p.p && p.st && !String(p.p).includes(p.st) ? ', ' + p.st : '') : '';
    $('rbu').checked = !!p && !p.t; $('rbt').disabled = $('rbu').checked;
  };
  const setupBirth = () => {
    const ps = profs(), act = ((window.KV || {})['jk-active'] || '').toLowerCase();
    $('rqprofw').hidden = !ps.length;
    $('rqprof').innerHTML = '<option value="">Type new details</option>' + ps.map((p, i) => `<option value="${i}">${esc(p.n)}${p.d ? ' · ' + esc(p.d.split('-').reverse().join('-')) : ''}</option>`).join('');
    if (!$('rbd').value) {   // first time: use the active profile (or the first saved one)
      const i = Math.max(0, ps.findIndex(p => (p.n || '').toLowerCase() === act));
      if (ps.length) { $('rqprof').value = String(i); fillBirth(ps[i]); } else fillBirth(null);
    }
    $('rbd').max = new Date().toLocaleDateString('en-CA');
  };
  $('rqprof').onchange = () => { const p = profs()[+$('rqprof').value]; fillBirth($('rqprof').value === '' ? null : p); if ($('rqprof').value === '') $('rbn').focus(); };
  $('rbu').onchange = () => { $('rbt').disabled = $('rbu').checked; if ($('rbu').checked) $('rbt').value = ''; };
  const birthBody = () => ({ name: $('rbn').value, gender: $('rbg').value, dob: $('rbd').value, tob: $('rbt').value, tobUnknown: $('rbu').checked, place: $('rbp').value });
  const openRequest = async e => {
    const b = e.target.closest('button[data-a], button[data-live]'); if (!b) return;
    target = astros.find(a => a.id === (b.dataset.a || b.dataset.live)); if (!target) return;
    reqMode = b.dataset.live ? 'live' : 'session';
    const keys = Object.keys(target.cats);
    const showP = reqMode === 'live' || !(target.voice || target.video);   // with call options, prices show on the chat / voice / video buttons
    $('rqcat').innerHTML = keys.length ? keys.map(k => `<option value="${k}"${k === cat ? ' selected' : ''}>${esc(CATS[k])}${showP ? ' · ' + esc(perMin(target.cats[k])) : ''}</option>`).join('')
      : `<option value="">General${showP ? ' · ' + esc(perMin(target.rate)) : ''}</option>`;
    document.querySelector('input[name=rqmed][value=chat]').checked = true;
    $('rqsess').hidden = reqMode === 'live';
    $('rqh').textContent = (reqMode === 'live' ? 'Chat now with ' : 'Book a session with ') + target.name;
    $('rqs').textContent = reqMode === 'live' ? 'Start chat' : 'Send request';
    $('rqmsg').textContent = ''; $('rqs').disabled = false; setupBirth(); reqTotal(); $('rq').showModal();
    if (reqMode === 'live') { await loadWallet(); reqTotal(); }
  };
  $('alist').onclick = openRequest; $('homeastro').onclick = openRequest;
  $('rqc').onclick = () => $('rq').close();
  // optional: share the saved Career & City guidance with the astrologer of the new request (off unless ticked)
  const shareAfter = async id => {
    const box = $('rqshare'); if (!box || !box.checked || !id) return;
    try { await api('/api/requests/' + encodeURIComponent(id) + '/share-guidance', { method: 'POST', body: { on: true } }); } catch (e) { /* the request is sent; sharing can be switched on later from Requests */ }
    box.checked = false;
  };
  $('rqf').onsubmit = async e => {
    e.preventDefault(); $('rqs').disabled = true; $('rqmsg').textContent = '';
    try {
      if (reqMode === 'live') {
        const r = await api('/api/live', { method: 'POST', body: { astrologerId: target.id, cat: $('rqcat').value, message: $('rqm').value, birth: birthBody() } });
        await shareAfter(r.requestId);
        $('rq').close(); $('rqm').value = ''; openChat(r.requestId, { onClose: () => { loadReqs(); loadAstros(); } });
        return;
      }
      const made = await api('/api/requests', { method: 'POST', body: { astrologerId: target.id, cat: $('rqcat').value, minutes: $('rqmin').value, medium: medium(), preferred: $('rqt').value, phone: $('rqp').value, message: $('rqm').value, birth: birthBody() } });
      await shareAfter(made.requestId);
      $('rq').close(); $('rqm').value = ''; showTab('req');
    } catch (err) {
      $('rqs').disabled = false;
      if (err.data && err.data.lowBalance) {
        const add = Math.max(10, Math.ceil(err.data.need / 100));
        $('rqmsg').innerHTML = `${esc(err.message)} <button type="button" class="btn-s" id="rqtop">Add ${esc(rupees(add * 100))} now</button>`;
        $('rqtop').onclick = () => topUp(add, async () => { await loadWallet(); reqTotal(); $('rqmsg').textContent = 'Money added. Tap Start chat.'; });
      } else if (err.data && err.data.requestId) { $('rq').close(); openChat(err.data.requestId, { onClose: loadReqs }); }
      else $('rqmsg').textContent = err.message;
    }
  };

  // ---- my requests ----
  let myReqs = [];
  const loadReqs = async () => {
    try {
      const rs = myReqs = await api('/api/requests/mine');
      window.I18N && I18N.addNames(rs.map(r => r.astrologer));
      const due = rs.filter(r => r.payable).length, nb = $('reqbadge');
      if (nb) { nb.hidden = !due; nb.textContent = due || ''; nb.setAttribute('aria-label', due + ' payment due'); }
      const bb = $('bellbadge'); if (bb) bb.hidden = !due;
      drawConsult();
      $('rlist').innerHTML = rs.length ? rs.map(r => {
        const digits = (r.astroPhone || '').replace(/\D/g, '');
        const kind = r.mode === 'live' ? `Live chat · ${perMin(r.rate)}${r.status === 'completed' ? ` · ${Math.ceil(r.usedSec / 60)} min, ${rupees(r.amount)}` : ''}`
          : `${r.minutes ? `${MEDIUM[r.medium] || 'Chat'} · ${r.minutes} min · ` : ''}${r.amount > 0 ? rupees(r.amount) : 'Free'}`;
        return `<article class="card req" id="req-${esc(r.id)}"><div>${badge(r.status)} <b>${esc(r.astrologer)}</b> <span class="small mut">${esc(kind)}</span>${r.catName ? ` <span class="cat">${esc(r.catName)}</span>` : ''}</div>
        <span class="small mut">Sent ${esc(fmtTime(r.created))}${r.preferred ? ', preferred time: ' + esc(r.preferred) : ''}</span>
        ${r.message ? `<p class="small">${esc(r.message)}</p>` : ''}
        ${r.note ? `<p class="small"><b>Astrologer’s note:</b> ${esc(r.note)}</p>` : ''}
        ${r.astroPhone ? `<p class="small ok">Contact: <a href="tel:${esc(digits)}">${esc(r.astroPhone)}</a> or <a href="https://wa.me/${esc(digits.length === 10 ? '91' + digits : digits)}" target="_blank" rel="noopener">WhatsApp</a></p>` : ''}
        ${r.status === 'pending' ? '<p class="small mut">Waiting for the astrologer to respond.</p>' : ''}
        ${r.payable ? `<p class="small"><b>The astrologer accepted.</b> Pay ${esc(rupees(r.amount))} to confirm your consultation and see their contact details.</p>` : ''}
        ${r.birth ? `<p class="small mut">Birth details sent for ${esc(r.birth.name)}.</p>` : ''}
        ${JK_FEATURES.guidance && r.status !== 'declined' ? `<p class="small">${r.guidanceShared ? 'Your Career &amp; City guidance is shared with this astrologer.' : 'Your Career &amp; City guidance is private.'} <button type="button" class="link" data-gshare="${esc(r.id)}" data-on="${r.guidanceShared ? 0 : 1}">${r.guidanceShared ? 'Stop sharing' : 'Share it'}</button></p><p class="small err" id="gs-${esc(r.id)}" role="alert"></p>` : ''}
        ${r.status === 'confirmed' ? '<p class="small ok">Confirmed. Open the chat to agree the time with the astrologer. You can also start a video or voice call from the chat.</p>' : ''}
        ${r.status === 'active' ? '<p class="small ok">Your live chat is running.</p>' : ''}
        ${r.chat || (r.mode === 'live' && r.status === 'pending') ? `<div class="acts"><button type="button" class="btn-s" data-chat="${esc(r.id)}">${r.status === 'completed' ? 'View chat' : 'Open chat'}</button></div>` : ''}
        ${['pending', 'accepted'].includes(r.status) && r.mode !== 'live' ? `<div class="acts">${r.payable ? `<button type="button" class="btn-s pay" data-pay="${esc(r.id)}">Pay ${esc(rupees(r.amount))}</button>` : ''}<button type="button" class="btn-s btn-ghost" data-c="${esc(r.id)}">Cancel request</button></div>` : ''}</article>`;
      }).join('') : `<div class="empty"><span class="ico">${ICON.req}</span><div class="txt"><h2>No requests yet</h2><p>Find an astrologer and send a request with your preferred time.</p></div><button type="button" class="btn-ghost" data-goto="astro">Find astrologer</button></div>`;
    } catch (e) { $('rlist').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
  $('rlist').onclick = async e => {
    const ch = e.target.closest('button[data-chat]'); if (ch) return openChat(ch.dataset.chat, { onClose: loadReqs });
    const pb = e.target.closest('button[data-pay]'); if (pb) return payFor(pb.dataset.pay, pb);
    const gs = e.target.closest('button[data-gshare]');
    if (gs) {
      gs.disabled = true;
      try { await api('/api/requests/' + encodeURIComponent(gs.dataset.gshare) + '/share-guidance', { method: 'POST', body: { on: gs.dataset.on === '1' } }); await loadReqs(); }
      catch (err) { gs.disabled = false; const m = $('gs-' + gs.dataset.gshare); if (m) m.textContent = err.message; }
      return;
    }
    const b = e.target.closest('button[data-c]'); if (!b) return;
    if (!(await askConfirm('Cancel this request?', 'Cancel request'))) return;
    b.disabled = true;
    try { await api(`/api/requests/${encodeURIComponent(b.dataset.c)}/cancel`, { method: 'POST', body: {} }); loadReqs(); }
    catch (err) { alertMsg(b, err.message); }
  };
  const alertMsg = (el, m) => { const p = document.createElement('p'); p.className = 'small err'; p.textContent = m; el.after(p); };

  // ---- payments ----
  const payMsg = m => { $('paymsg').textContent = m; };
  // After a successful payment: show the confirmation and take the user straight to their confirmed booking.
  const afterPay = async (result, astro) => {
    if (result.status === 'paid') {
      $('paydone').innerHTML = `<div class="success" role="status"><b>Payment successful.</b> Your consultation with ${esc(astro)} is confirmed. Tap <b>Open chat</b> below to talk with them, and the payment is saved in your Payments tab.</div>`;
    } else payMsg('Your payment was received, but this request is no longer active, so a full refund has been started. It will appear in your Payments tab.');
    showTab('req'); await loadReqs();
    const card = document.getElementById('req-' + result.requestId); if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const payFor = async (rid, btn) => {
    payMsg(''); $('paydone').innerHTML = ''; btn.disabled = true;
    try {
      const o = await api(`/api/requests/${encodeURIComponent(rid)}/pay`, { method: 'POST', body: {} });
      const astro = o.description.replace(/^Consultation with /, '');
      if (o.preview) {
        if (!(await askConfirm(`Preview payment of ${rupees(o.amount)} to ${astro}. No real money is charged in the preview.`, 'Pay (test)'))) { btn.disabled = false; return; }
        return afterPay(await api('/api/payments/verify', { method: 'POST', body: { orderId: o.orderId, paymentId: 'pay_preview_' + Date.now(), signature: 'preview' } }), astro);
      }
      await checkout(o, r => afterPay(r, astro), payMsg, () => { btn.disabled = false; }, loadReqs);
    } catch (e) { payMsg(e.message); btn.disabled = false; }
  };
  // Razorpay window, used for consultations and wallet top-ups
  async function checkout(o, done, say, dismissed, onError) {
    if (o.preview) {   // claude.ai preview only: no real Razorpay window
      if (!(await askConfirm(`Preview payment of ${rupees(o.amount)}. No real money is charged in the preview.`, 'Pay (test)'))) return dismissed && dismissed();
      try { done(await api('/api/payments/verify', { method: 'POST', body: { orderId: o.orderId, paymentId: 'pay_preview_' + Date.now(), signature: 'preview' } })); } catch (e) { say(e.message); }
      return;
    }
    await loadRazorpay();
    const rzp = new window.Razorpay({
      key: o.keyId, amount: o.amount, currency: o.currency, name: o.name, description: o.description, order_id: o.orderId, prefill: o.prefill,
      theme: { color: '#3a3fa8' },
      // UPI first (Google Pay, PhonePe, Paytm, BHIM and other UPI apps), then Razorpay's usual cards, net banking and wallets
      config: { display: { blocks: { upi: { name: 'Pay with UPI: Google Pay, PhonePe, Paytm', instruments: [{ method: 'upi' }] } }, sequence: ['block.upi'], preferences: { show_default_blocks: true } } },
      handler: async resp => {
        say('Confirming your payment…');
        try { const r = await api('/api/payments/verify', { method: 'POST', body: { orderId: o.orderId, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature } }); say(''); done(r); }
        catch (e) { say(e.message); onError && onError(); }
      },
      modal: { ondismiss: () => dismissed && dismissed() }
    });
    rzp.on('payment.failed', r => say('Payment failed: ' + ((r.error && r.error.description) || 'please try again') + '. If money was deducted, it will be refunded automatically.'));
    rzp.open();
  }

  // ---- wallet ----
  const WKIND = { topup: 'Money added', chat: 'Live chat', refund: 'Refund', adjust: 'Adjustment' };
  function drawWallet() {
    if (!wallet) return; drawStats();
    $('wbal').textContent = rupees(wallet.balance);
    $('wtx').innerHTML = wallet.tx.map(t => `<tr><td>${esc(fmtTime(t.created))}</td><td>${esc(WKIND[t.kind] || t.kind)}${t.note ? `<br><span class="small mut">${esc(t.note)}</span>` : ''}</td>
      <td class="num ${t.amount > 0 ? 'ok' : ''}"><b>${t.amount > 0 ? '+' : '−'}${esc(rupees(Math.abs(t.amount)))}</b></td></tr>`).join('') || '<tr><td colspan="3" class="mut">No wallet activity yet.</td></tr>';
  }
  async function topUp(rupeesAmt, done) {
    const say = t => { $('wmsg').className = 'small'; $('wmsg').textContent = t; if ($('rq').open) $('rqmsg').textContent = t; };
    try {
      const o = await api('/api/wallet/topup', { method: 'POST', body: { amount: rupeesAmt } });
      await checkout(o, async () => { await loadWallet(); $('wmsg').className = 'small ok'; $('wmsg').textContent = `${rupees(o.amount)} added to your wallet.`; done && done(); }, say);
    } catch (e) { $('wmsg').className = 'small err'; $('wmsg').textContent = e.message; if ($('rq').open) $('rqmsg').textContent = e.message; }
  }
  $('wform').onclick = e => { const b = e.target.closest('[data-amt]'); if (b) { $('wamt').value = b.dataset.amt; $('wamt').focus(); } };
  $('wform').onsubmit = e => { e.preventDefault(); topUp(Number($('wamt').value)); };
  const loadPays = async () => {
    loadWallet();
    try {
      const ps = await api('/api/payments/mine');
      // money actually paid = consultations + wallet top-ups (live chats are paid from the wallet)
      const sum = st => ps.filter(p => st.includes(p.status) && p.kind !== 'chat').reduce((t, p) => t + p.amount, 0);
      $('ptiles').innerHTML = [['Total paid', rupees(sum(['paid']))], ['Refunded', rupees(sum(['refunded', 'refund_pending']))], ['Payments', ps.filter(p => p.status === 'paid').length]]
        .map(([l, n]) => `<div class="tile"><b>${esc(n)}</b><span>${l}</span></div>`).join('');
      $('pbody').innerHTML = ps.map(p => `<tr><td>${esc(fmtTime(p.created))}</td><td>${p.kind === 'topup' ? 'Wallet top-up' : esc(p.astrologer) + (p.kind === 'chat' ? ' <span class="cat">Live chat</span>' : '')}</td><td class="num">${esc(rupees(p.amount))}</td><td>${esc(METHOD[p.method] || p.method || '—')}</td><td>${badge(p.status)}</td><td class="small">${esc(p.paymentId || '—')}</td></tr>`).join('')
        || '<tr><td colspan="6" class="mut">No payments yet.</td></tr>';
    } catch (e) { $('pbody').innerHTML = `<tr><td colspan="6" class="err">${esc(e.message)}</td></tr>`; }
  };

  // ---- home dashboard ----
  const ICON = {
    req: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v12H8l-4 4z"/></svg>',
    fam: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5M17 8h5M19.5 5.5v5"/></svg>',
    sun: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
  };
  function astroCard(a, full) {
    const st = a.busy ? ['busy', 'In a chat now'] : a.online ? ['on', 'Online now'] : ['', 'Offline'], keys = Object.keys(a.cats);
    const price = cat && a.cats[cat] ? perMin(a.cats[cat]) : (keys.length > 1 && new Set(Object.values(a.cats)).size > 1 ? 'from ' : '') + perMin(fromRate(a));
    const [pf, pv] = price.startsWith('from ') ? ['from', price.slice(5)] : ['', price];
    return `<article class="card ac"><div class="ac-top"><div class="av lg" translate="no" aria-hidden="true">${esc(initials(a.name))}<span class="av-st ${st[0]}"></span></div>
      <div class="ac-who"><h3>${esc(a.name)}</h3><span class="small mut">${esc(a.experience)} year${a.experience == 1 ? '' : 's'}${a.city ? ' · ' + esc(a.city) : ''}</span>
      <div class="astat ${st[0]}"><span class="dot ${st[0]}" aria-hidden="true"></span>${st[1]}</div></div>
</div>
      ${keys.length ? `<div class="cats">${keys.slice(0, full ? 10 : 3).map(k => `<span class="cat">${esc(CATS[k])}</span>`).join('')}${!full && keys.length > 3 ? `<span class="cat">+${keys.length - 3}</span>` : ''}</div>` : ''}
      <p class="small ac-spec">${esc(a.specialties || 'Vedic astrology')}${a.languages ? ' · ' + esc(a.languages) : ''}</p>
      ${full ? `<p class="small mut">${esc(a.bio.length > 200 ? a.bio.slice(0, 200) + '…' : a.bio)}</p>` : ''}
      <div class="ac-price">${pf ? `<small class="pf">${pf}</small>` : ''}<b class="rate">${esc(pv.replace('/min', ''))}</b>${pv.endsWith('/min') ? '<small>/min</small>' : ''}</div>
      ${a.voice || a.video ? `<div class="ac-media"><span>Chat ${esc(perMin(fromRate(a)))}</span>${a.voice ? `<span>Voice ${esc(perMin(a.voice))}</span>` : ''}${a.video ? `<span>Video ${esc(perMin(a.video))}</span>` : ''}</div>` : ''}
      <div class="acts"><button type="button" class="btn-s" data-live="${esc(a.id)}"${a.online && !a.busy ? '' : ' disabled'} aria-label="Chat now with ${esc(a.name)}">Chat now</button>
      <button type="button" class="btn-s btn-soft" data-a="${esc(a.id)}" aria-label="Book a session with ${esc(a.name)}">Book session</button></div></article>`;
  }
  const first = me.user.name.split(/\s+/)[0], hr = new Date().getHours();
  $('hello').textContent = (hr < 12 ? 'Good morning, ' : hr < 17 ? 'Good afternoon, ' : 'Good evening, ') + first;
  $('today').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const goKundli = () => $('v-kundli').hidden || showTab('kundli');
  // ---- Home: row of stat cards (outlook, checklist, streak, wallet) ----
  let statOut = null, statCheck = null;
  const SI = {
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    fire: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5 5 5.5 5 10.5A5 5 0 0 1 7 13c0-2 1-3.5 2-4.5.3 1.6 1 2.5 2 3 0-3.5-.5-6.5 1-9.5z"/></svg>',
    rupee: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10M7 8.5h10M7 4c4 0 6 1.5 6 4.5S11 13 7 13l7 7"/></svg>'
  };
  const streakNow = () => {
    const key = 'jk-t-' + ((($('n') && $('n').value) || me.user.name).trim().toLowerCase().replace(/\W+/g, '') || 'u'), t = window.KV && window.KV[key];
    if (!t || !t.days) return 0;
    const at = i => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); const r = t.days[d.toLocaleDateString('en-CA')]; return r ? (r.p || 0) : -1; };
    let n = 0; for (let i = at(0) >= 70 ? 0 : 1; i < 730; i++) { if (at(i) >= 70) n++; else break; } return n;
  };
  function drawStats() {
    const box = $('home-stats'); if (!box) return;
    const st = streakNow();
    const card = (cls, ic, pill, val, lab, go) => `<button type="button" class="stat" data-goto="${go}"><span class="stat-top"><span class="stat-ic ${cls}">${ic}</span>${pill ? `<span class="stat-pill">${pill}</span>` : ''}</span><b>${val}</b><span class="stat-lab">${lab}</span></button>`;
    box.innerHTML = [
      card('s-violet', SI.sun, statOut === null ? '' : 'Today', statOut === null ? '—' : statOut + '%', 'Today’s outlook', 'kundli'),
      card('s-orange', SI.check, statCheck && statCheck[1] ? Math.round(statCheck[0] / statCheck[1] * 100) + '%' : '', statCheck ? `${statCheck[0]} of ${statCheck[1]}` : '—', 'Checklist done today', 'kundli'),
      card('s-gold', SI.fire, st ? 'Keep going' : '', st + (st === 1 ? ' day' : ' days'), 'Current streak', 'prog'),
      card('s-green', SI.rupee, '', wallet ? rupees(wallet.balance) : '—', 'Wallet balance', 'pay')
    ].join('');
  }
  const drawOutlook = () => {
    // read the report in English (the page may be showing Hindi)
    const read = () => {
      const h = [...$('out').querySelectorAll('h2')].find(x => x.textContent.startsWith('Today'));
      const tables = []; let el = h && h.nextElementSibling;
      while (el && el.tagName !== 'H2') { if (el.classList.contains('sc')) tables.push(el); el = el.nextElementSibling; }
      return tables[1] ? [...tables[1].querySelectorAll('tr')].slice(1).map(r => [r.cells[0].textContent.trim(), parseInt((r.cells[1].textContent.match(/(\d+)%/) || [])[1], 10)]).filter(r => !isNaN(r[1])) : [];
    };
    const rows = window.I18N ? window.I18N.englishSync(read) : read();
    statOut = rows.length ? (rows.find(r => r[0] === 'Whole day') || rows[rows.length - 1])[1] : null; drawStats();
    if (!rows.length) { $('outlook-body').innerHTML = `<p class="small mut">Calculate your kundli to see today’s outlook for job, career, money and relationships.</p><button type="button" class="btn-s" data-goto="kundli">Calculate kundli</button>`; return; }
    const whole = rows.find(r => r[0] === 'Whole day') || rows[rows.length - 1], parts = rows.filter(r => r !== whole).slice(0, 4);
    const label = p => p >= 70 ? 'very favourable day' : p >= 58 ? 'favourable day' : p >= 45 ? 'balanced day' : p >= 32 ? 'day to take care' : 'difficult day';
    $('outlook-body').innerHTML = `<div class="ol-wrap">${donut(whole[1], label(whole[1]))}
      <div class="meters">${parts.map(([n, p]) => `<div class="meter"><span>${esc(n.replace(/ and .*/, ''))}</span><span class="track" role="img" aria-label="${esc(n)} ${p}%"><span style="width:${p}%"></span></span><b>${p}%</b></div>`).join('')}</div></div>`;
  };
  const drawCheck = () => {
    const box = $('todo');
    if (!box) { statCheck = null; drawStats(); $('check-count').textContent = ''; $('check-body').innerHTML = `<p class="small mut">Your daily remedies appear once your kundli is calculated.</p><button type="button" class="btn-s" data-goto="kundli">Calculate kundli</button>`; return; }
    const cbs = [...box.querySelectorAll('.ti input[type=checkbox]')], done = cbs.filter(c => c.checked).length, p = cbs.length ? Math.round(done / cbs.length * 100) : 0;
    const next = cbs.map((c, i) => ({ c, i, t: c.parentElement.querySelector('span').textContent })).filter(x => !x.c.checked).slice(0, 3);
    statCheck = [done, cbs.length]; drawStats();
    $('check-count').textContent = `${done} of ${cbs.length}`;
    $('check-body').innerHTML = `<div class="pg" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="Checklist progress"><div style="width:${p}%"></div></div>
      ${next.length ? `<div>${next.map(x => `<label class="ti"><input type="checkbox" data-ci="${x.i}"><span>${esc(x.t)}</span></label>`).join('')}</div>` : '<p class="ok small">Everything is done for today.</p>'}
      <div class="acts" style="margin:0;gap:16px"><button type="button" class="link" id="open-todo">Open full checklist</button><button type="button" class="link" data-goto="prog">View progress</button></div>`;
  };
  $('check-body').addEventListener('change', e => { const i = e.target.dataset && e.target.dataset.ci; if (i === undefined) return; const cb = $('todo').querySelectorAll('.ti input[type=checkbox]')[+i]; if (cb) cb.click(); });
  const drawConsult = () => {
    const pick = ['active', 'accepted', 'confirmed', 'pending'].map(s => myReqs.find(r => r.status === s && (s !== 'accepted' || r.payable))).find(Boolean) || myReqs.find(r => r.status === 'accepted');
    $('consult-badge').innerHTML = pick ? badge(pick.status) : '';
    if (!pick) { $('consult-body').innerHTML = `<p class="small mut">No active consultation. Browse verified astrologers and send a request.</p><button type="button" class="btn-s btn-ghost" data-goto="astro">Find astrologer</button>`; return; }
    const d = (pick.astroPhone || '').replace(/\D/g, ''), wa = d.length === 10 ? '91' + d : d;
    $('consult-body').innerHTML = `<div class="ac"><div class="hd"><div class="av lg" translate="no" aria-hidden="true">${esc(initials(pick.astrologer))}</div><div><b>${esc(pick.astrologer)}</b><div class="small mut">${esc(pick.preferred || 'Time to be agreed')}</div></div></div></div>
      <div class="kv"><span class="mut">${pick.mode === 'live' ? 'Rate' : pick.status === 'confirmed' ? 'Paid' : 'Fee'}</span><b>${pick.mode === 'live' ? esc(perMin(pick.rate)) : pick.amount > 0 ? esc(rupees(pick.amount)) : 'Free'}</b></div>
      ${pick.payable ? `<button type="button" class="pay" data-pay="${esc(pick.id)}">Pay ${esc(rupees(pick.amount))} to confirm</button>`
        : pick.chat ? `<div class="acts" style="margin:0"><button type="button" data-chat="${esc(pick.id)}">Open chat</button>${pick.astroPhone ? `<a class="btn-like ghost" href="tel:${esc(d)}">Call</a>` : ''}</div>`
        : pick.astroPhone ? `<div class="acts" style="margin:0"><a class="btn-like" href="tel:${esc(d)}">Call ${esc(pick.astroPhone)}</a><a class="btn-like ghost" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></div>`
        : '<p class="small mut">Waiting for the astrologer to respond.</p>'}`;
  };
  $('consult-body').addEventListener('click', e => { const c = e.target.closest('button[data-chat]'); if (c) return openChat(c.dataset.chat, { onClose: loadReqs }); const b = e.target.closest('button[data-pay]'); if (b) payFor(b.dataset.pay, b); });
  const drawHomeAstros = () => { $('homeastro').innerHTML = astros.length ? astros.slice(0, 3).map(a => astroCard(a, false)).join('') : '<p class="small mut">Astrologers will appear here once the admin approves them.</p>'; };
  const drawFamily = () => {
    const ps = (window.KV && window.KV['jk-profiles']) || [];
    $('fam').innerHTML = ps.length ? `<div class="chips">${ps.map((p, i) => `<button type="button" class="chip" data-prof="${i}"><span class="av sm" translate="no" aria-hidden="true">${esc(initials(p.n))}</span><span>${esc(p.n)}<small>${esc(p.d)}${p.p ? ', ' + esc(p.p) : ''}</small></span></button>`).join('')}</div>
      <p class="small mut" style="margin-top:10px">Tap a profile to open their chart. Add more from My kundli with “Save profile”.</p>`
      : `<div class="empty" style="margin-top:14px"><span class="ico">${ICON.fam}</span><div class="txt"><h2>No family profiles yet</h2><p>Save birth details for your sister, brother or parents to switch between their charts in one tap.</p></div><button type="button" class="btn-ghost" id="add-prof">Add a profile</button></div>`;
  };
  $('fam').addEventListener('click', e => {
    if (e.target.closest('#add-prof')) { showTab('kundli'); $('rf').click(); $('n').focus(); return; }
    const b = e.target.closest('[data-prof]'); if (!b) return;
    showTab('kundli'); const sel = $('pf'); sel.value = b.dataset.prof; sel.dispatchEvent(new Event('change'));
  });
  let homeT;
  const refreshHome = () => { clearTimeout(homeT); homeT = setTimeout(() => { drawOutlook(); drawCheck(); drawFamily(); }, 120); };
  new MutationObserver(refreshHome).observe($('out'), { childList: true, subtree: true });
  const _kvSave = window.kvSave; window.kvSave = (k, v) => { _kvSave(k, v); if (k === 'jk-profiles') refreshHome(); if (k.startsWith('jk-t-') && !$('v-prog').hidden) drawProgress(); };

  // ---- progress: checklist history ----
  const dkey = d => d.toLocaleDateString('en-CA');
  const dayAt = i => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); return d; };
  const keyName = k => { const ps = (window.KV['jk-profiles'] || []); const p = ps.find(x => 'jk-t-' + (x.n.trim().toLowerCase().replace(/\W+/g, '') || 'u') === k); return p ? p.n : k.slice(5); };
  let progKey = null;
  function drawProgress() {
    const keys = Object.keys(window.KV).filter(k => k.startsWith('jk-t-') && window.KV[k] && window.KV[k].days && Object.keys(window.KV[k].days).length);
    const cur = 'jk-t-' + (($('n').value || me.user.name).trim().toLowerCase().replace(/\W+/g, '') || 'u');
    if (!progKey || !keys.includes(progKey)) progKey = keys.includes(cur) ? cur : keys[0];
    $('prog-pick-wrap').hidden = keys.length < 2;
    $('prog-pick').innerHTML = keys.map(k => `<option value="${esc(k)}"${k === progKey ? ' selected' : ''}>${esc(keyName(k))}</option>`).join('');
    if (!progKey) {
      $('prog-body').hidden = true;
      $('prog-empty').innerHTML = `<div class="empty"><span class="ico">${ICON.sun}</span><div class="txt"><h2>No checklist history yet</h2><p>Calculate your kundli and tick your daily remedies. Each day is saved here automatically.</p></div><button type="button" class="btn-ghost" data-goto="kundli">Open my kundli</button></div>`;
      return;
    }
    $('prog-empty').innerHTML = ''; $('prog-body').hidden = false;
    const days = window.KV[progKey].days, rec = i => days[dkey(dayAt(i))];
    const pOf = i => { const r = rec(i); return r ? (r.p || 0) : null; };
    // stats
    let streak = 0; for (let i = (pOf(0) ?? 0) >= 70 ? 0 : 1; i < 730; i++) { if ((pOf(i) ?? -1) >= 70) streak++; else break; }
    const sorted = Object.keys(days).sort(); let best = 0, run = 0, prev = null;
    for (const k of sorted) { const ok = (days[k].p || 0) >= 70, d = new Date(k + 'T12:00:00'); run = ok ? (prev && (d - prev) / 864e5 < 1.5 ? run + 1 : 1) : 0; if (ok) prev = d; else prev = null; best = Math.max(best, run); }
    const win = n => { const v = Array.from({ length: n }, (_, i) => pOf(i)); const opened = v.filter(x => x !== null).length; return { avg: Math.round(v.reduce((a, x) => a + (x || 0), 0) / n), opened }; };
    const w7 = win(7), w30 = win(30), perfect = Object.values(days).filter(d => d.p === 100).length;
    const today = rec(0);
    $('prog-tiles').innerHTML = [
      ['Today', today ? today.p + '%' : '—', today && today.t ? `${today.n || 0} of ${today.t} tasks` : 'Not opened yet'],
      ['Current streak', streak + (streak === 1 ? ' day' : ' days'), 'Days at 70% or more'],
      ['Best streak', best + (best === 1 ? ' day' : ' days'), 'Your record'],
      ['Last 7 days', w7.avg + '%', `Opened ${w7.opened} of 7 days`],
      ['Last 30 days', w30.avg + '%', `Opened ${w30.opened} of 30 days`],
      ['Perfect days', perfect, 'Every task done'],
      ['Days tracked', sorted.length, sorted.length ? 'Since ' + fmtDate(new Date(sorted[0] + 'T12:00:00').getTime()) : '']
    ].map(([l, v, sub]) => `<div class="tile"><span>${l}</span><b>${esc(v)}</b><em>${esc(sub)}</em></div>`).join('');
    // heatmap: 12 weeks ending this week, Monday first
    const now = dayAt(0), dow = (now.getDay() + 6) % 7, startBack = 7 * 11 + dow, cells = [];
    for (let i = startBack; i > -(7 - dow); i--) {
      if (i < 0) { cells.push('<span class="hc fut"></span>'); continue; }
      const p = pOf(i), d = dayAt(i), lv = p === null ? 'l0' : p >= 100 ? 'l4' : p >= 70 ? 'l3' : p >= 40 ? 'l2' : 'l1';
      cells.push(`<span class="hc ${lv}${i === 0 ? ' today' : ''}" title="${esc(d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))}: ${p === null ? 'not opened' : p + '%'}"></span>`);
    }
    $('heat').innerHTML = cells.join('');
    const opened84 = Array.from({ length: startBack + 1 }, (_, i) => pOf(i)).filter(x => x !== null);
    $('heat-sum').textContent = `${opened84.length} days opened, ${opened84.filter(x => x >= 70).length} at goal`;
    $('heat').setAttribute('aria-label', `Calendar of the last 12 weeks: ${opened84.length} days opened, ${opened84.filter(x => x >= 70).length} days at 70% or more. Full list in the Day by day table.`);
    // trend chart
    const pts = Array.from({ length: 30 }, (_, k) => ({ i: 29 - k, p: pOf(29 - k), d: dayAt(29 - k) }));
    const box = $('trend');
    box.innerHTML = pillChart(pts.map((o, j) => ({ v: o.p, x: (j % 7 === 0 && j < 28) || j === 29 ? `${o.d.getDate()} ${o.d.toLocaleDateString('en-IN', { month: 'short' })}` : '',
      tip: `${o.d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${o.p === null ? 'not opened' : o.p + '%'}` })), { max: 100, ticks: [100, 50, 0], fmt: v => v + '%', goal: 70, goalLabel: '70%' });
    box.setAttribute('aria-label', `Daily completion for the last 30 days: average ${w30.avg}% with missed days counted as zero, ${w30.opened} days opened.`);
    // by group (last 30 days) and by weekday (last 12 weeks)
    const order = ['Morning', 'Day', 'Evening', 'Night', 'Food', 'Lifestyle', 'Your own tasks'], g = {};
    for (let i = 0; i < 30; i++) { const r = rec(i); if (r && r.g) for (const [k, [d, t]] of Object.entries(r.g)) { g[k] = g[k] || [0, 0]; g[k][0] += d; g[k][1] += t; } }
    const gs = Object.entries(g).filter(([, [, t]]) => t).map(([k, [d, t]]) => [k, Math.round(d / t * 100)]).sort((a, b) => (order.indexOf(a[0]) + 99) % 99 - (order.indexOf(b[0]) + 99) % 99);
    const meter = ([n, p]) => `<div class="meter"><span>${esc(n)}</span><span class="track" role="img" aria-label="${esc(n)} ${p}%"><span style="width:${p}%"></span></span><b>${p}%</b></div>`;
    $('grp').innerHTML = gs.length ? gs.map(meter).join('') : '<p class="small mut">Tick a few tasks to see which part of the day you complete most.</p>';
    const wdN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], wa = wdN.map(() => [0, 0]);
    for (let i = 0; i < 84; i++) { const p = pOf(i); if (p === null) continue; const w = (dayAt(i).getDay() + 6) % 7; wa[w][0] += p; wa[w][1]++; }
    $('wd').innerHTML = wa.some(x => x[1]) ? pillChart(wdN.map((n, i) => ({ v: wa[i][1] ? Math.round(wa[i][0] / wa[i][1]) : null, x: n.slice(0, 3), tip: `${n}: ${wa[i][1] ? Math.round(wa[i][0] / wa[i][1]) + '%' : 'no days yet'}` })),
      { max: 100, ticks: [100, 50, 0], fmt: v => v + '%', on: (new Date().getDay() + 6) % 7 }) : '<p class="small mut">No days recorded yet.</p>';
    $('wd').classList.remove('meters');
    const tips = [];
    if (gs.length > 1) { const by = [...gs].sort((a, b) => b[1] - a[1]); tips.push(`Most completed: ${by[0][0]} (${by[0][1]}%). Least completed: ${by[by.length - 1][0]} (${by[by.length - 1][1]}%).`); }
    if (w7.opened && w30.opened) { const d = w7.avg - w30.avg; if (Math.abs(d) >= 5) tips.push(`This week is ${Math.abs(d)} points ${d > 0 ? 'above' : 'below'} your 30-day average.`); }
    $('prog-insight').textContent = tips.join(' ');
    // day-by-day table, last 60 days
    $('hist-body').innerHTML = Array.from({ length: 60 }, (_, i) => {
      const r = rec(i), d = dayAt(i), date = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
      if (!r) return i < 14 || Object.keys(days).some(k => k < dkey(d)) ? `<tr><td>${esc(date)}${i === 0 ? ' <span class="badge">Today</span>' : ''}</td><td class="mut">${i === 0 ? 'Not opened yet' : 'Not opened'}</td><td></td><td></td></tr>` : '';
      const tasks = r.k && r.k.length ? `<details><summary>${r.k.length} task${r.k.length === 1 ? '' : 's'}</summary><ul>${r.k.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : (r.k ? '<span class="mut">None ticked</span>' : '<span class="small mut">Details kept 45 days</span>');
      return `<tr><td>${esc(date)}${i === 0 ? ' <span class="badge">Today</span>' : ''}</td><td>${r.t ? `${r.n || 0} of ${r.t}` : '—'}</td><td><div class="hbar"><span class="track"><span style="width:${r.p || 0}%"></span></span><b>${r.p || 0}%</b></div></td><td>${tasks}</td></tr>`;
    }).join('') || '<tr><td colspan="4" class="mut">No days recorded yet.</td></tr>';
  }
  $('prog-pick').onchange = () => { progKey = $('prog-pick').value; drawProgress(); };
  if (window.ResizeObserver) new ResizeObserver(() => { if (!$('v-prog').hidden) drawProgress(); }).observe($('trend'));

  // ---- navigation shortcuts ----
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]'); if (g) { showTab(g.dataset.goto, true); return; }
    if (e.target.closest('#open-life')) { showTab('kundli'); setTimeout(() => { const t = $('life') || $('profile'); t.scrollIntoView({ block: 'start' }); }, 30); return; }
    if (e.target.closest('#go-todo, #open-todo, #qa-todo')) { showTab('kundli'); setTimeout(() => { const t = $('todo') || $('profile'); t.scrollIntoView({ block: 'start' }); }, 30); }
  });
  $('gsearch').onsubmit = e => { e.preventDefault(); $('aq').value = $('gq').value; showTab('astro', true); };

  // ---- account ----
  $('un').value = me.user.name; $('ue').value = me.user.email; $('usince').textContent = 'Member since ' + fmtDate(me.user.created);
  $('usave').onclick = async () => {
    try { await api('/api/me', { method: 'PUT', body: { name: $('un').value } }); $('umsg').className = 'small ok'; $('umsg').textContent = 'Saved.'; $('who').textContent = $('un').value.trim(); }
    catch (e) { $('umsg').className = 'small err'; $('umsg').textContent = e.message; }
  };
  $('psave').onclick = async () => {
    try { await api('/api/me/password', { method: 'POST', body: { current: $('pc').value, next: $('pn').value } }); $('pmsg2').className = 'small ok'; $('pmsg2').textContent = 'Password changed.'; $('pc').value = $('pn').value = ''; }
    catch (e) { $('pmsg2').className = 'small err'; $('pmsg2').textContent = e.message; }
  };
  $('ddel').onclick = async () => {
    if (!(await askConfirm('Delete your account and all saved data permanently?', 'Delete'))) return;
    try { await api('/api/me', { method: 'DELETE', body: { password: $('dpw').value } }); location.replace('/'); }
    catch (e) { $('dmsg').textContent = e.message; }
  };

  const showTab = wireTabs(v => { if (v === 'astro') loadAstros(); if (v === 'req') loadReqs(); if (v === 'pay') loadPays(); if (v === 'home') { refreshHome(); loadReqs(); loadAstros(); loadWallet(); } if (v === 'prog') drawProgress(); });
  if (location.hash.slice(1) !== 'home') { loadReqs(); loadAstros(); }
  refreshHome(); loadWallet();
  document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#todo')) setTimeout(drawCheck, 50); });
})();
