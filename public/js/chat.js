// Private chat between a user and an astrologer, with a call link and a timer. No phone numbers needed.
// openChat(requestId, { onClose }) opens it in a full-screen window.
(() => {
  let dlg, poll, tick, state = null, seen = new Set(), last = 0, skew = 0, rid = null, onClose = null, sending = false, warned = false;
  const fmtLeft = ms => { ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return m + ':' + String(s).padStart(2, '0'); };
  const clock = () => Date.now() + skew;

  function build() {
    dlg = document.createElement('dialog'); dlg.id = 'chatd'; dlg.className = 'chat-dlg'; dlg.setAttribute('aria-labelledby', 'chath');
    dlg.innerHTML = `<div class="chat">
      <header class="chat-hd"><button type="button" class="icon-btn" id="chatx" aria-label="Close chat">←</button>
        <div class="chat-who"><h3 id="chath"></h3><span class="small mut" id="chatsub"></span></div>
        <a class="btn-s btn-ghost" id="chatcall" target="_blank" rel="noopener" hidden>Video or voice call</a></header>
      <div class="chat-bar" id="chatbar" aria-live="polite"></div>
      <div id="chatpin"></div>
      <ol class="chat-msgs" id="chatlist" aria-live="polite" aria-label="Messages"></ol>
      <form class="chat-in" id="chatf"><label class="vh" for="chatt">Message</label><textarea id="chatt" rows="1" maxlength="1000" placeholder="Type a message"></textarea>
        <button type="submit" id="chats">Send</button></form>
      <p class="small err" id="chatmsg" aria-live="polite"></p></div>`;
    document.body.appendChild(dlg);
    window.JKCall && JKCall.attach(dlg);
    $('chatx').onclick = close;
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    $('chatf').onsubmit = send;
    $('chatt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } });
    $('chatbar').onclick = async e => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      if (b.dataset.act === 'call') { window.JKCall && JKCall.start(); return; }
      if (b.dataset.act === 'start') { b.disabled = true; try { await api(`/api/chat/${rid}/start`, { method: 'POST', body: {} }); await load(); } catch (x) { msg(x.message); b.disabled = false; } }
      if (b.dataset.act === 'end') {
        const live = state && state.mode === 'live';
        if (!(await askConfirm(live ? 'End this live chat now? You pay only for the minutes used.' : 'Mark this session as completed?', live ? 'End chat' : 'Complete'))) return;
        try { await api(`/api/chat/${rid}/end`, { method: 'POST', body: {} }); await load(); } catch (x) { msg(x.message); }
      }
    };
  }
  const msg = t => { $('chatmsg').textContent = t || ''; };

  function bar() {
    const s = state; if (!s) return;
    const live = s.mode === 'live', left = s.endsAt ? s.endsAt - clock() : null, b = $('chatbar');
    let h = '';
    if (live && s.status === 'pending') h = `<span>Waiting for ${esc(s.other)} to accept… They have 3 minutes.</span><button type="button" class="btn-s btn-ghost" data-act="end">Cancel</button>`;
    else if (live && s.status === 'active') {
      const used = Math.max(0, Math.ceil((clock() - s.started) / 60000));
      h = `<span><b>${fmtLeft(left)}</b> left · ${esc(perMin(s.rate))}${s.role === 'user' && s.balance !== undefined ? ` · about ${esc(rupees(Math.min(used * s.rate, s.balance)))} so far` : ''}</span><button type="button" class="btn-s btn-no" data-act="end">End chat</button>`;
      if (left < 60000 && !warned) { warned = true; msg(s.role === 'user' ? 'Less than a minute left. Add money to your wallet to continue in a new chat.' : 'Less than a minute left in this chat.'); }
    } else if (!live && s.status === 'confirmed') {
      if (!s.started) h = s.role === 'astro' ? `<span>${s.minutes} min session. Start the timer when you’re both ready.</span><button type="button" class="btn-s btn-ok" data-act="start">Start session</button>`
        : `<span>${s.minutes} min session. The astrologer will start the timer.</span>`;
      else h = `<span><b>${fmtLeft(left)}</b> left of ${s.minutes} min</span>${s.role === 'astro' ? '<button type="button" class="btn-s btn-ok" data-act="end">Complete</button>' : ''}`;
    } else {
      const lbl = { completed: 'This chat has ended.', declined: 'The astrologer could not take this chat.', missed: 'No answer this time. Try again later or book a session.', cancelled: 'This chat was cancelled.' }[s.status] || '';
      h = `<span>${esc(lbl)}${s.mode === 'live' && s.status === 'completed' ? ` ${Math.ceil((s.usedSec || 0) / 60)} min, ${esc(rupees(s.amount))}.` : ''}${s.note && s.status === 'completed' ? ' (' + esc(s.note) + ')' : ''}</span>`;
    }
    // booked voice or video session: the call happens right here in the app (text chat stays available)
    if (s.canCall && window.JKCall && !JKCall.busy()) h += `<button type="button" class="btn-s callbtn" data-act="call">${s.medium === 'voice' ? 'Start voice call' : 'Start video call'}</button>`
      + (s.otherHere ? `<span class="small here">${esc(s.other)} is here</span>` : `<span class="small mut">${esc(s.other)} hasn’t opened this session yet</span>`);
    else if (s.canCall && !window.JKCall && s.callUrl) h += `<a class="btn-like btn-s callbtn" href="${esc(s.callUrl)}" target="_blank" rel="noopener">${s.medium === 'voice' ? 'Start voice call' : 'Start video call'}</a>`;
    // redraw only what changed, so the countdown ticking every second never swaps a button out from under a tap
    if (!b.firstElementChild || !b.firstElementChild.classList.contains('bar-t')) b.innerHTML = '<span class="bar-t"></span><span class="bar-b"></span>';
    const cut = h.indexOf('</span>') + 7, t = cut > 6 ? h.slice(0, cut) : h, k = cut > 6 ? h.slice(cut) : '';
    if (b.dataset.t !== t) { b.firstElementChild.innerHTML = t; b.dataset.t = t; }
    if (b.dataset.k !== k) { b.lastElementChild.innerHTML = k; b.dataset.k = k; }
    b.hidden = !h;
  }

  function draw(list) {
    const ol = $('chatlist'), atEnd = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 60;
    for (const m of list) {
      if (seen.has(m.id)) continue; seen.add(m.id); last = Math.max(last, m.created);
      const li = document.createElement('li'); li.className = 'msg ' + (m.mine ? 'me' : 'them');
      const bd = /^Birth details\n/.test(m.body);
      if (bd) li.classList.add('msg-bd');
      li.innerHTML = `<p>${bd ? '<b>' + esc(m.body.split('\n')[0]) + '</b><br>' + m.body.split('\n').slice(1).map(esc).join('<br>') : esc(m.body).replace(/\n/g, '<br>')}</p><time class="small">${esc(new Date(m.created).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))}</time>`;
      ol.appendChild(li);
    }
    if (!ol.children.length) ol.innerHTML = '<li class="msg-empty small mut">No messages yet. Say namaste!</li>';
    else { const e = ol.querySelector('.msg-empty'); if (e) e.remove(); }
    if (atEnd || list.some(m => m.mine)) ol.scrollTop = ol.scrollHeight;
  }

  async function load() {
    try {
      const s = await api(`/api/chat/${rid}?after=${last}`);
      skew = s.now - Date.now(); state = s; window.I18N && I18N.addNames([s.other]);
      $('chath').textContent = s.other;
      $('chatsub').textContent = [s.mode === 'live' ? 'Live chat' : `${MEDIUM[s.medium] || 'Chat'} session, ${s.minutes} min`, s.cat].filter(Boolean).join(' · ');
      $('chatcall').textContent = s.medium === 'voice' ? 'Voice call' : s.medium === 'video' ? 'Video call' : 'Video or voice call';
      // chat sessions keep the outside call room link; voice/video sessions call inside the app (backup link is on the call screen)
      const call = $('chatcall'); call.hidden = !s.callUrl || (s.canCall && !!window.JKCall); if (s.callUrl) call.href = s.callUrl;
      // birth details pinned at the top for the astrologer (open until the session starts)
      if (s.birth && !$('chatpin').dataset.done) {
        $('chatpin').dataset.done = '1';
        $('chatpin').innerHTML = s.role === 'astro' ? `<details class="bd chat-pin"><summary class="bd-hd">Birth details: ${esc(s.birth.name)}</summary>${birthCard(s.birth, '').replace('<div class="bd"><div class="bd-hd"></div>', '<div>')}</details>` : '';
      }
      $('chatt').disabled = $('chats').disabled = !s.open;
      $('chatt').placeholder = s.open ? 'Type a message' : 'This chat is closed';
      draw(s.messages); window.JKCall && JKCall.update(s); bar();
      const done = ['completed', 'declined', 'missed', 'cancelled'].includes(s.status);
      if (done) stopPoll();
    } catch (e) { msg(e.message); }
  }
  async function send(e) {
    e && e.preventDefault(); const t = $('chatt').value.trim(); if (!t || sending) return;
    sending = true; msg('');
    try { const m = await api(`/api/chat/${rid}`, { method: 'POST', body: { body: t } }); $('chatt').value = ''; draw([m]); }
    catch (x) { msg(x.message); } finally { sending = false; $('chatt').focus(); }
  }
  const stopPoll = () => { clearInterval(poll); poll = null; };
  async function close() {
    if (window.JKCall && JKCall.busy()) { if (!(await askConfirm('End the call and leave this session?', 'End call'))) return; await JKCall.hangup(); }
    window.JKCall && JKCall.leave();
    if (state && state.mode === 'live' && state.status === 'active' && !(await askConfirm('Leave this live chat? If you don’t come back within a minute and a half, it ends automatically and you pay only for the time used.', 'Leave'))) return;
    stopPoll(); clearInterval(tick); dlg.close(); document.body.classList.remove('chat-open');
    const f = onClose; onClose = null; if (f) f();
  }
  window.openChat = async (id, opts = {}) => {
    if (!dlg) build();
    rid = id; onClose = opts.onClose || null; state = null; seen = new Set(); last = 0; warned = false;
    $('chatlist').innerHTML = ''; $('chatpin').innerHTML = ''; delete $('chatpin').dataset.done; $('chath').textContent = 'Loading…'; $('chatsub').textContent = ''; $('chatbar').hidden = true; $('chatbar').innerHTML = ''; delete $('chatbar').dataset.t; delete $('chatbar').dataset.k; msg('');
    dlg.showModal(); document.body.classList.add('chat-open');
    await load(); $('chatt').focus();
    stopPoll(); poll = setInterval(load, 2500);
    clearInterval(tick); tick = setInterval(bar, 1000);
  };
})();
