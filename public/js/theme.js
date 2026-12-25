// Light / dark mode. Loaded in <head> so the saved choice applies before the page is drawn.
// No saved choice = follow the phone or computer setting. The button switches and remembers it on this device.
(function () {
  var d = document.documentElement, mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>';
  var MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  function saved() { try { return localStorage.getItem('jk-theme'); } catch (e) { return null; } }
  var t = saved(); if (t === 'light' || t === 'dark') d.setAttribute('data-theme', t);
  function isDark() { var a = d.getAttribute('data-theme'); return a ? a === 'dark' : !!(mq && mq.matches); }
  function paint() {
    var k = isDark();
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.innerHTML = k ? SUN : MOON;
      b.setAttribute('aria-label', k ? 'Switch to light mode' : 'Switch to dark mode');
      b.title = k ? 'Light mode' : 'Dark mode';
    });
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', k ? '#0e0d1c' : '#f3f2f9');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]'); if (!b) return;
    var n = isDark() ? 'light' : 'dark'; d.setAttribute('data-theme', n);
    try { localStorage.setItem('jk-theme', n); } catch (x) { }
    paint();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (!saved()) paint(); });
  window.JKTheme = { paint: paint, isDark: isDark };
})();
