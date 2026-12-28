/**
 * Optional helper for drop-in apps (iframe or standalone).
 * Applies the site's theme/density and keeps them in sync.
 *
 * Usage in an app:
 *   <script src="/assets/app-theme.js"></script>
 *
 * It reads theme/density from localStorage (portfolio-theme / portfolio-density),
 * accepts ?theme=&density=&themes= URL params, listens for storage/message updates,
 * and loads the site theme CSS (themes.php) when a themes URL is known.
 */
(() => {
  'use strict';
  const THEME_KEY = 'portfolio-theme';
  const DENSITY_KEY = 'portfolio-density';
  const DENSITIES = ['tight', 'compact', 'balanced', 'spacious'];

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }

  function param(name) {
    try { return new URL(window.location.href).searchParams.get(name); } catch (_) { return null; }
  }

  function normalizeTheme(name) {
    return typeof name === 'string' && /^[a-z0-9_-]+$/i.test(name) ? name.toLowerCase() : '';
  }

  function normalizeDensity(value) {
    if (typeof value === 'number' || (typeof value === 'string' && /^[0-3]$/.test(value))) {
      const i = Math.max(0, Math.min(3, Number(value)));
      return DENSITIES[i];
    }
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      if (DENSITIES.includes(lower)) return lower;
    }
    return '';
  }

  function themesHref() {
    const fromParam = param('themes');
    if (fromParam && /^(\/|https?:\/\/)/i.test(fromParam)) return fromParam;
    const script = document.currentScript || document.querySelector('script[src*="app-theme.js"]');
    const fromAttr = script && script.getAttribute('data-themes-href');
    if (fromAttr && /^(\/|https?:\/\/)/i.test(fromAttr)) return fromAttr;
    if (window.PORTFOLIO_THEMES_URL && /^(\/|https?:\/\/)/i.test(window.PORTFOLIO_THEMES_URL)) return window.PORTFOLIO_THEMES_URL;
    // Same-origin fallback: read configured portfolio themes URL from parent frame.
    try {
      if (window.parent && window.parent !== window && window.parent.document) {
        const body = window.parent.document.body;
        const url = body && body.getAttribute('data-themes-url');
        if (url && /^(\/|https?:\/\/)/i.test(url)) return url;
      }
    } catch (_) { /* cross-origin or unavailable */ }
    return '';
  }

  function ensureThemeCss() {
    const href = themesHref();
    if (!href) return;
    let link = document.querySelector('link[data-portfolio-themes]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.setAttribute('data-portfolio-themes', '');
      // Insert early so app styles can build on theme vars.
      const firstStyle = document.head.querySelector('link[rel="stylesheet"], style');
      if (firstStyle) document.head.insertBefore(link, firstStyle);
      else document.head.appendChild(link);
    }
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  }

  function applyTheme(name) {
    const theme = normalizeTheme(name);
    if (!theme || theme === 'cream') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    return theme || 'cream';
  }

  function applyDensity(value) {
    const density = normalizeDensity(value);
    if (density) document.documentElement.setAttribute('data-density', density);
    return density;
  }

  function sync() {
    const theme = normalizeTheme(param('theme')) || normalizeTheme(safeGet(THEME_KEY));
    const density = normalizeDensity(param('density')) || normalizeDensity(safeGet(DENSITY_KEY));
    if (theme) applyTheme(theme);
    if (density) applyDensity(density);
  }

  ensureThemeCss();
  sync();

  window.addEventListener('storage', (event) => {
    if (!event) return;
    if (event.key === THEME_KEY) applyTheme(event.newValue || 'cream');
    if (event.key === DENSITY_KEY) applyDensity(event.newValue || '');
  });

  window.addEventListener('message', (event) => {
    const data = event && event.data;
    if (!data || data.type !== 'portfolio:prefs') return;
    if (typeof data.theme === 'string') applyTheme(data.theme);
    if (data.density !== undefined) applyDensity(data.density);
    if (typeof data.themesHref === 'string' && /^(\/|https?:\/\/)/i.test(data.themesHref)) {
      const link = document.querySelector('link[data-portfolio-themes]');
      if (link) link.setAttribute('href', data.themesHref);
    }
  });

  window.PortfolioAppTheme = { sync, applyTheme, applyDensity, ensureThemeCss };
})();
