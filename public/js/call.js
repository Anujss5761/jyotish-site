// In-app voice and video calls for booked sessions. The audio and video go directly between the two phones
// (WebRTC, encrypted end to end); the server only passes the connection details and keeps the session timer.
// chat.js calls JKCall.attach(dialog), JKCall.update(chatState) on every refresh, and JKCall.start() from the call button.
(() => {
  let dlg, rid = null, s = null, phase = 'idle', pc = null, local = null, seq = 0, poll = null, tick = null, ring = null, lock = null;
  let route = null, spkId = '', earId = '', spk = true, noteT = null;
  let connectedAt = 0, connectingSince = 0, facing = 'user', muted = false, camOff = false, dismissed = 0, w2 = false, w1 = false, ice = null, skew = 0;
  const $c = id => dlg.querySelector('#' + id);
  const clock = () => Date.now() + skew;
  const mmss = ms => { ms = Math.max(0, ms); const m = Math.floor(ms / 60000), x = Math.floor(ms / 1000) % 60; return m + ':' + String(x).padStart(2, '0'); };
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();
  const isVideo = () => s && s.medium === 'video';
  const say = t => { const m = dlg && dlg.querySelector('#chatmsg'); if (m) m.textContent = t || ''; };

  function attach(d) {
    dlg = d;
    const chat = dlg.querySelector('.chat');
    chat.insertAdjacentHTML('beforeend', `
      <div class="call-in" id="callin" role="alertdialog" aria-labelledby="callinh" hidden>
        <div class="call-ava sm" id="callinava" translate="no"></div>
        <div><b id="callinh"></b><span class="small" id="callinsub"></span></div>
        <div class="call-in-btns"><button type="button" class="call-round no" id="calldecl" aria-label="Decline"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15.5c5-4.7 13-4.7 18 0l-2.2 2.6-3.6-1.6.3-2.6c-2.3-.8-4.7-.8-7 0l.3 2.6-3.6 1.6z" fill="currentColor"/></svg></button>
          <button type="button" class="call-round ok" id="callacc" aria-label="Accept"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" fill="currentColor"/></svg></button></div></div>
      <button type="button" class="call-mini" id="callmini" hidden><span class="dot"></span><span id="callminit">On call</span><b>Return to call</b></button>
      <div class="call-ov" id="callov" hidden>
        <video id="callrv" autoplay playsinline muted></video>
        <audio id="callra" autoplay></audio>
        <div class="call-ava" id="callava" translate="no"></div>
        <video id="calllv" autoplay playsinline muted></video>
        <div class="call-top"><button type="button" class="call-back" id="callback" aria-label="Back to chat">‹ Chat</button>
          <div class="call-who"><b id="callname"></b><span id="callst"></span></div><span class="call-left" id="callleft"></span></div>
        <p class="call-note" id="callnote" aria-live="polite"></p>
        <div class="call-ctl">
          <button type="button" class="call-round" id="callspk" aria-pressed="false" aria-label="Turn speaker on" hidden><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button>
          <button type="button" class="call-round" id="callmute" aria-pressed="false" aria-label="Mute microphone"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
          <button type="button" class="call-round" id="callcam" aria-pressed="false" aria-label="Turn camera off"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 11 6-3v8l-6-3"/></svg></button>
          <button type="button" class="call-round" id="callflip" aria-label="Switch camera"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/></svg></button>
          <button type="button" class="call-round no" id="callend" aria-label="End call"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15.5c5-4.7 13-4.7 18 0l-2.2 2.6-3.6-1.6.3-2.6c-2.3-.8-4.7-.8-7 0l.3 2.6-3.6 1.6z" fill="currentColor"/></svg></button></div>
        <a class="call-backup small" id="callbackup" target="_blank" rel="noopener">Call not connecting? Use the backup call room</a>
      </div>`);
    $c('callacc').onclick = accept;
    $c('calldecl').onclick = decline;
    $c('callend').onclick = () => hangup(true, 'Call ended.');
    $c('callback').onclick = () => { $c('callov').hidden = true; mini(); };
    $c('callmini').onclick = () => { $c('callov').hidden = false; $c('callmini').hidden = true; };
    $c('callspk').onclick = () => setSpeaker(!spk, true);
    $c('callmute').onclick = () => { muted = !muted; local && local.getAudioTracks().forEach(t => t.enabled = !muted); controls(); };
    $c('callcam').onclick = () => { camOff = !camOff; local && local.getVideoTracks().forEach(t => t.enabled = !camOff); controls(); };
    $c('callflip').onclick = flip;
  }

  // ---- sounds: ringtone for incoming calls, ring-back while calling ----
  let actx = null;
  function tone(kind) {
    stopTone();
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume && actx.resume(); } catch (e) { return; }
    const beep = () => {
      if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.frequency.value = kind === 'in' ? 880 : 440; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'in' ? 0.25 : 0.08, t + 0.03);
      g.gain.setValueAtTime(kind === 'in' ? 0.25 : 0.08, t + 0.8); g.gain.linearRampToValueAtTime(0, t + 0.9);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.95);
      if (kind === 'in' && navigator.vibrate) navigator.vibrate([400, 200, 400]);
    };
    beep(); ring = setInterval(beep, kind === 'in' ? 2000 : 3000);
  }
  const stopTone = () => { clearInterval(ring); ring = null; navigator.vibrate && navigator.vibrate(0); };

  function controls() {
    const v = isVideo();
    $c('callcam').hidden = $c('callflip').hidden = !v;
    // speaker button: on phones only (a computer always plays through its speakers)
    $c('callspk').hidden = !(route || matchMedia('(pointer:coarse)').matches);
    if (route) $c('callspk').setAttribute('aria-pressed', spk); else $c('callspk').removeAttribute('aria-pressed'); $c('callspk').classList.toggle('on', !!route && spk);
    $c('callspk').setAttribute('aria-label', spk ? 'Turn speaker off' : 'Turn speaker on');
    $c('callmute').setAttribute('aria-pressed', muted); $c('callmute').classList.toggle('off', muted);
    $c('callmute').setAttribute('aria-label', muted ? 'Unmute microphone' : 'Mute microphone');
    $c('callcam').setAttribute('aria-pressed', camOff); $c('callcam').classList.toggle('off', camOff);
    $c('callcam').setAttribute('aria-label', camOff ? 'Turn camera on' : 'Turn camera off');
    $c('calllv').hidden = !v || camOff;
  }
  function status(t) { $c('callst').textContent = t; }
  function mini() { $c('callmini').hidden = phase === 'idle' || !$c('callov').hidden; }
  function show() {
    $c('callin').hidden = true;
    $c('callname').textContent = s.other; $c('callava').textContent = initials(s.other);
    $c('callov').classList.toggle('voice', !isVideo()); $c('callov').hidden = false; $c('callmini').hidden = true;
    $c('callnote').textContent = ''; delete $c('callnote').dataset.keep; $c('callleft').textContent = '';
    $c('callbackup').hidden = !s.callUrl; if (s.callUrl) $c('callbackup').href = s.callUrl;
    muted = camOff = false; controls();
  }

  async function media() {
    // preview only: the preview page may block the camera, so it uses a stand-in picture (never used on the real site)
    if (window.JK_FAKE_MEDIA) { try { return await realMedia(); } catch (e) { $c('callnote').dataset.keep = '1'; $c('callnote').textContent = 'Preview: your camera and microphone are blocked here, so a sample picture is used. On your real site they work normally.'; return window.JK_FAKE_MEDIA(isVideo(), 'You'); } }
    return realMedia();
  }
  async function realMedia() {
    if (!navigator.mediaDevices) throw new Error('This browser cannot make calls. Please use Chrome, or the backup call room.');
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try {
      return await navigator.mediaDevices.getUserMedia({ audio, video: isVideo() ? { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } } : false });
    } catch (e) {
      if (isVideo() && e.name !== 'NotAllowedError') { try { const a = await navigator.mediaDevices.getUserMedia({ audio }); $c('callnote').textContent = 'Camera not available, so you are on audio only.'; return a; } catch (e2) { e = e2; } }
      throw new Error(e.name === 'NotAllowedError' ? 'Please allow the microphone' + (isVideo() ? ' and camera' : '') + ' for this site: tap the lock icon next to the address, open Permissions, then try again.'
        : e.name === 'NotFoundError' ? 'No microphone was found on this device.' : 'Could not use the microphone or camera. Close other apps that use them and try again.');
    }
  }
  async function iceServers() {
    if (ice) return ice;
    try { const r = await api(`/api/call/${rid}?ice=1`); ice = r.iceServers; } catch (e) { ice = [{ urls: 'stun:stun.l.google.com:19302' }]; }
    return ice;
  }
  async function makePc() {
    pc = new RTCPeerConnection({ iceServers: await iceServers() });
    local.getTracks().forEach(t => pc.addTrack(t, local));
    pc.ontrack = e => {
      const st = e.streams[0] || new MediaStream([e.track]);
      $c('callra').srcObject = st; $c('callrv').srcObject = st;
      $c('callra').play().catch(() => {}); $c('callrv').play().catch(() => {});
      if (e.track.kind === 'video') { $c('callov').classList.add('has-video'); e.track.onmute = () => $c('callov').classList.remove('has-video'); e.track.onunmute = () => $c('callov').classList.add('has-video'); }
    };
    pc.onconnectionstatechange = () => {
      const c = pc && pc.connectionState;
      if (c === 'connected') {
        if (!connectedAt) connectedAt = Date.now(); phase = 'connected'; stopTone(); status('Connected'); if (!$c('callnote').dataset.keep) $c('callnote').textContent = '';
        if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => lock = l).catch(() => {});
      } else if (c === 'disconnected') status('Reconnecting…');
      else if (c === 'failed') hangup(true, 'The call could not connect. Check your internet and try again. If it keeps failing, use the backup call room.');
    };
    $c('calllv').srcObject = local; $c('calllv').play().catch(() => {});
  }
  // the connection details are sent in one go, once the phone has found its network addresses (at most ~3.5 s)
  const gathered = () => new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 3500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc && pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });

  // ---- loudspeaker or earpiece ----
  // Android Chrome lists the loudspeaker and the earpiece as two microphones ("Speakerphone", "Headset earpiece");
  // picking one moves the sound there too. Browsers that support setSinkId with named outputs use that instead.
  // iPhone browsers don't let websites choose, so the button explains that.
  function flash(t) { const n = $c('callnote'); if (n.dataset.keep) return; n.textContent = t; clearTimeout(noteT); noteT = setTimeout(() => { if (n.textContent === t) n.textContent = ''; }, 2500); }
  async function setupRoute() {
    route = null; spkId = earId = ''; spk = true;
    try {
      const ds = await navigator.mediaDevices.enumerateDevices();
      const ins = ds.filter(d => d.kind === 'audioinput'), outs = ds.filter(d => d.kind === 'audiooutput');
      const sIn = ins.find(d => /speaker/i.test(d.label)), eIn = ins.find(d => /earpiece/i.test(d.label));
      const sOut = outs.find(d => /speaker/i.test(d.label)), eOut = outs.find(d => /earpiece|receiver/i.test(d.label));
      if (sIn && eIn) { route = 'mic'; spkId = sIn.deviceId; earId = eIn.deviceId; }
      else if (sOut && eOut && $c('callra').setSinkId) { route = 'sink'; spkId = sOut.deviceId; earId = eOut.deviceId; }
      if (route === 'mic') { const t = local && local.getAudioTracks()[0], cur = t && t.getSettings ? t.getSettings().deviceId : ''; spk = cur !== earId; }
      // like a phone call: video calls start on the loudspeaker, voice calls on the earpiece
      if (route && spk !== isVideo()) await setSpeaker(isVideo(), false);
    } catch (e) { route = null; }
    controls();
  }
  async function setSpeaker(on, tell) {
    if (!route) { if (tell) flash('Your phone doesn’t let websites switch between the speaker and the earpiece. Use the volume buttons, or connect earphones.'); return; }
    try {
      if (route === 'mic' && local && pc) {
        const ns = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: on ? spkId : earId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const nt = ns.getAudioTracks()[0], snd = pc.getSenders().find(x => x.track && x.track.kind === 'audio');
        if (snd) await snd.replaceTrack(nt);
        local.getAudioTracks().forEach(t => { t.stop(); local.removeTrack(t); }); local.addTrack(nt); nt.enabled = !muted;
      } else if (route === 'sink') await $c('callra').setSinkId(on ? spkId : earId);
      spk = on; if (tell) flash(on ? 'Speaker on' : 'Earpiece on');
    } catch (e) { if (tell) flash('Could not switch the speaker. Please try again.'); }
    controls();
  }

  async function start() {
    if (phase !== 'idle' || !s || !s.canCall) return;
    if ((!navigator.mediaDevices && !window.JK_FAKE_MEDIA) || !window.RTCPeerConnection) { say('This browser cannot make calls. Please use Chrome, or the backup call room.'); return; }
    phase = 'outgoing'; connectedAt = 0; show(); status('Starting…');
    try {
      local = await media(); await makePc(); await setupRoute();
      await pc.setLocalDescription(await pc.createOffer()); await gathered();
      if (phase !== 'outgoing') return;
      const r = await api(`/api/call/${rid}`, { method: 'POST', body: { action: 'ring', sdp: pc.localDescription.sdp } });
      seq = r.seq; status(s.otherHere ? 'Ringing…' : `Calling… ${s.other} needs to open this session to answer.`); tone('out');
      run();
    } catch (e) {
      const incoming = e.data && e.data.incoming;
      cleanup(); if (!incoming) say(e.message);
      if (incoming && s.call) { s.call.state = 'ringing'; s.call.mine = false; update(s); }
    }
  }
  async function accept() {
    if (phase !== 'incoming') return;
    stopTone(); phase = 'connecting'; connectedAt = 0; connectingSince = Date.now(); show(); status('Connecting…');
    try {
      const c = await api(`/api/call/${rid}`);
      if (c.state !== 'ringing' || !c.offer) throw new Error('This call has ended.');
      seq = c.seq; local = await media(); await makePc(); await setupRoute();
      await pc.setRemoteDescription({ type: 'offer', sdp: c.offer });
      await pc.setLocalDescription(await pc.createAnswer()); await gathered();
      if (phase !== 'connecting') return;
      await api(`/api/call/${rid}`, { method: 'POST', body: { action: 'answer', sdp: pc.localDescription.sdp, seq } });
      run();
    } catch (e) { const sq = seq; cleanup(); say(e.message); api(`/api/call/${rid}`, { method: 'POST', body: { action: 'decline', seq: sq } }).catch(() => {}); }
  }
  async function decline() {
    const sq = s && s.call ? s.call.seq : 0; dismissed = sq; phase = 'idle'; stopTone(); $c('callin').hidden = true;
    try { await api(`/api/call/${rid}`, { method: 'POST', body: { action: 'decline', seq: sq } }); } catch (e) { }
  }
  async function flip() {
    if (!local || !pc) return;
    facing = facing === 'user' ? 'environment' : 'user';
    try {
      const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: facing }, width: { ideal: 640 }, height: { ideal: 480 } } });
      const nt = v.getVideoTracks()[0], snd = pc.getSenders().find(x => x.track && x.track.kind === 'video');
      if (snd) await snd.replaceTrack(nt);
      local.getVideoTracks().forEach(t => { t.stop(); local.removeTrack(t); }); local.addTrack(nt); nt.enabled = !camOff;
      $c('calllv').srcObject = local; $c('calllv').classList.toggle('back', facing === 'environment');
    } catch (e) { facing = facing === 'user' ? 'environment' : 'user'; $c('callnote').textContent = 'This device has only one camera.'; }
  }

  // while a call is on: check the other phone every second, and show the session time left
  function run() {
    clearInterval(poll); poll = setInterval(check, 1000);
    clearInterval(tick); tick = setInterval(clockTick, 1000); clockTick();
  }
  async function check() {
    if (phase === 'idle') return;
    let c; try { c = await api(`/api/call/${rid}`); } catch (e) { return; }
    if (phase === 'idle') return;
    skew = c.now - Date.now(); if (s) s.endsAt = c.endsAt;
    if (c.seq !== seq || !c.state) {
      const why = { declined: `${s.other} declined the call.`, missed: `${s.other} didn’t answer. Try again in a minute.`, lost: 'The call dropped because one phone lost its connection.' }[c.ended] || 'Call ended.';
      return hangup(false, why);
    }
    if (phase === 'outgoing' && c.state === 'active' && c.answer && pc && !pc.remoteDescription) {
      phase = 'connecting'; connectingSince = Date.now(); stopTone(); status('Connecting…');
      try { await pc.setRemoteDescription({ type: 'answer', sdp: c.answer }); } catch (e) { return hangup(true, 'The call could not connect. Please try again.'); }
    }
    if (phase === 'connecting' && Date.now() - connectingSince > 30000) hangup(true, 'The call could not connect. Check your internet and try again. If it keeps failing, use the backup call room.');
  }
  function clockTick() {
    if (phase === 'idle' || !s) return;
    const left = s.endsAt ? s.endsAt - clock() : null;
    $c('callleft').textContent = left !== null ? mmss(left) + ' left' : '';
    if (phase === 'connected') { status('Connected · ' + mmss(Date.now() - connectedAt)); $c('callminit').textContent = 'On call · ' + mmss(Date.now() - connectedAt); }
    if (left !== null && left <= 120000 && left > 60000 && !w2) { w2 = true; $c('callnote').textContent = 'About 2 minutes left in this session.'; }
    if (left !== null && left <= 60000 && left > 0 && !w1) { w1 = w2 = true; $c('callnote').textContent = 'Less than a minute left in this session.'; }
    if (left !== null && left <= 0 && phase === 'connected') hangup(true, 'The session time is over. Thank you!');
  }

  function cleanup() {
    stopTone(); clearInterval(poll); clearInterval(tick); poll = tick = null;
    if (pc) { try { pc.close(); } catch (e) { } pc = null; }
    if (local) { local.getTracks().forEach(t => t.stop()); local = null; }
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (dlg) { $c('callrv').srcObject = null; $c('callra').srcObject = null; $c('calllv').srcObject = null; $c('callov').hidden = true; $c('callov').classList.remove('has-video'); $c('callin').hidden = true; $c('callmini').hidden = true; }
    phase = 'idle'; connectedAt = 0; w1 = w2 = false; route = null; spk = true;
  }
  async function hangup(tell, why) {
    if (phase === 'idle') return;
    const sq = seq; cleanup(); say(why || '');
    if (tell) try { await api(`/api/call/${rid}`, { method: 'POST', body: { action: 'end', seq: sq } }); } catch (e) { }
  }

  // called by chat.js each time the chat refreshes (every 2.5 s)
  function update(st) {
    if (!dlg) return;
    if (st.id !== rid) { if (phase !== 'idle') hangup(true); rid = st.id; ice = null; dismissed = 0; }
    s = st; skew = st.now - Date.now();
    const c = st.call || {};
    if (phase === 'idle' && c.state === 'ringing' && !c.mine && c.seq !== dismissed && st.canCall) {
      phase = 'incoming';
      $c('callinh').textContent = `${st.other} is calling`; $c('callinsub').textContent = isVideo() ? 'Video call' : 'Voice call';
      $c('callinava').textContent = initials(st.other); $c('callin').hidden = false; tone('in');
    } else if (phase === 'incoming' && !(c.state === 'ringing' && !c.mine)) { phase = 'idle'; stopTone(); $c('callin').hidden = true; if (c.ended === 'missed' || c.ended === 'end') say(`Missed call from ${st.other}.`); }
    if (phase !== 'idle' && phase !== 'incoming' && !st.open) hangup(true, 'The session time is over. Thank you!');
  }
  const leave = () => { if (phase === 'incoming') { phase = 'idle'; stopTone(); $c('callin').hidden = true; } };
  window.JKCall = { attach, leave, update, start, busy: () => phase !== 'idle' && phase !== 'incoming', hangup: () => hangup(true, 'Call ended.'), phase: () => phase };
})();
