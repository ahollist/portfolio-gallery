/* Pre-paint view preferences and shared constants. Loaded synchronously in <head>. */
(function () {
  'use strict';
  const KEYS = {
    THEME: 'portfolio-theme',
    DENSITY: 'portfolio-density',
    TAGS_VISIBLE: 'portfolio-tags-visible',
    TAG: 'portfolio-tag',
    SORT: 'portfolio-sort',
  };
  const DENSITIES = ['tight', 'compact', 'balanced', 'spacious'];
  const DENSITY_SCALE = { tight: '0.8', compact: '1', balanced: '1.25', spacious: '1.5' };

  function getPref(key, fallback = null) {
    try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
  }
  function setPref(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }
  function removePref(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  }
  function normalizeDensity(value) {
    if (typeof value === 'number' || (typeof value === 'string' && /^[0-3]$/.test(value))) {
      return DENSITIES[Math.max(0, Math.min(3, Number(value)))];
    }
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      return DENSITIES.includes(lower) ? lower : '';
    }
    return '';
  }

  window.PortfolioPrefs = {
    KEYS, DENSITIES, DENSITY_SCALE, MESSAGE_TYPE: 'portfolio:prefs',
    getPref, setPref, removePref, normalizeDensity,
  };

  try {
    const t = getPref(KEYS.THEME);
    if (t && /^[a-z0-9_-]+$/.test(t)) document.documentElement.setAttribute('data-theme', t);
    const d = normalizeDensity(getPref(KEYS.DENSITY));
    if (d) document.documentElement.setAttribute('data-density', d);
    if (getPref(KEYS.TAGS_VISIBLE) === '0') document.documentElement.setAttribute('data-tags', '0');
  } catch (e) {}
})();
