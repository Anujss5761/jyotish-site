let mode = 'up', role = 'user';
const sync = () => {
  $('m-up').setAttribute('aria-pressed', String(mode === 'up')); $('m-in').setAttribute('aria-pressed', String(mode === 'in'));
  $('r-user').setAttribute('aria-pressed', String(role === 'user')); $('r-astro').setAttribute('aria-pressed', String(role === 'astrologer'));
  $('up-only').hidden = mode !== 'up'; $('astro-only').hidden = !(mode === 'up' && role === 'astrologer');
  $('asub').textContent = mode === 'up' ? (role === 'astrologer' ? 'Create astrologer account' : 'Create account') : 'Log in';
  $('ap').autocomplete = mode === 'up' ? 'new-password' : 'current-password';
  $('amsg').textContent = '';
};
$('m-up').onclick = () => { mode = 'up'; sync(); };
$('m-in').onclick = () => { mode = 'in'; sync(); };
$('top-login').onclick = () => { mode = 'in'; sync(); $('ae').focus(); };
$('top-signup').onclick = () => { mode = 'up'; sync(); $('an').focus(); };
$('yr').textContent = new Date().getFullYear();
$('r-user').onclick = () => { role = 'user'; sync(); };
$('r-astro').onclick = () => { role = 'astrologer'; sync(); };

$('af').onsubmit = async e => {
  e.preventDefault();
  const btn = $('asub'), msg = $('amsg'); msg.textContent = ''; btn.disabled = true;
  try {
    let r;
    if (mode === 'in') r = await api('/api/auth/login', { method: 'POST', body: { email: $('ae').value, password: $('ap').value } });
    else r = await api('/api/auth/signup', { method: 'POST', body: {
      role, name: $('an').value, email: $('ae').value, password: $('ap').value,
      experience: $('ax').value, rate: $('apr').value, languages: $('al').value, city: $('ac').value,
      specialties: $('as').value, phone: $('aph').value, bio: $('ab').value } });
    location.href = home(r.user.role);
  } catch (err) { msg.textContent = err.message; btn.disabled = false; }
};

// Already signed in? Go straight to the right page.
api('/api/me').then(me => location.replace(home(me.user.role))).catch(() => { });

api('/api/astrologers').then(list => {
  $('alist').innerHTML = list.length ? '<div class="grid">' + list.slice(0, 6).map(a => `
    <article class="card ac"><div class="hd"><div class="av" aria-hidden="true">${esc(initials(a.name))}</div><div><h3>${esc(a.name)}</h3>
    <span class="small mut">${esc(a.experience)} year${a.experience == 1 ? '' : 's'}${a.city ? ', ' + esc(a.city) : ''}</span></div></div>
    <p class="small">${esc(a.specialties || 'Vedic astrology')}${a.languages ? '. ' + esc(a.languages) : ''}</p>
    ${Object.keys(a.cats || {}).length ? `<div class="cats">${Object.keys(a.cats).slice(0, 3).map(k => `<span class="cat">${esc(CATS[k])}</span>`).join('')}</div>` : ''}
    <div class="foot"><span class="price">${esc(perMin(a.rate))}</span><span class="small mut"><span class="dot ${a.busy ? 'busy' : a.online ? 'on' : ''}" aria-hidden="true"></span>${a.busy ? 'In a chat' : a.online ? 'Online now' : 'Offline'}</span></div></article>`).join('') + '</div>'
    : '<p class="mut">Astrologers will appear here once the admin approves them.</p>';
}).catch(() => { $('alist').innerHTML = '<p class="mut">Could not load astrologers.</p>'; });
sync();
