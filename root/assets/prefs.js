/* Pre-paint view preferences. Loaded synchronously in <head> to avoid flashes. */
(function () {
  'use strict';
  try {
    var t = localStorage.getItem('portfolio-theme');
    if (t && /^[a-z0-9_-]+$/.test(t)) document.documentElement.setAttribute('data-theme', t);
    var d = localStorage.getItem('portfolio-density');
    if (d !== null && /^[0-3]$/.test(d)) {
      document.documentElement.setAttribute('data-density', ['tight', 'compact', 'balanced', 'spacious'][Number(d)]);
    }
    if (localStorage.getItem('portfolio-tags-visible') === '0') {
      document.documentElement.setAttribute('data-tags', '0');
    }
  } catch (e) {}
})();
