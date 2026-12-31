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
  const prefs = window.PortfolioPrefs;
  const THEME_KEY = prefs ? prefs.KEYS.THEME : 'portfolio-theme';
  const DENSITY_KEY = prefs ? prefs.KEYS.DENSITY : 'portfolio-density';
  const DENSITIES = prefs ? prefs.DENSITIES : ['tight', 'compact', 'balanced', 'spacious'];
  const MESSAGE_TYPE = prefs ? prefs.MESSAGE_TYPE : 'portfolio:prefs';
  let themesOverride = '';

  const safeGet = prefs ? prefs.getPref : (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };

  function param(name) {
    try { return new URL(window.location.href).searchParams.get(name); } catch (_) { return null; }
  }

  function safeThemesHref(value) {
    if (typeof value !== 'string' || value === '') return '';
    if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
    try {
      const url = new URL(value, window.location.href);
      return url.origin === window.location.origin ? url.pathname + url.search + url.hash : '';
    } catch (_) { return ''; }
  }

  function cleanThemesHref(value) {
    const href = safeThemesHref(value);
    if (!href) return '';
    try {
      const url = new URL(href, window.location.href);
      url.searchParams.delete('manifest');
      return url.pathname + url.search + url.hash;
    } catch (_) { return href; }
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
    const fromParam = cleanThemesHref(param('themes'));
    if (fromParam) return fromParam;
    if (themesOverride) return themesOverride;
    const script = document.currentScript || document.querySelector('script[src*="app-theme.js"]');
    const fromAttr = cleanThemesHref(script && script.getAttribute('data-themes-href'));
    if (fromAttr) return fromAttr;
    const fromGlobal = cleanThemesHref(window.PORTFOLIO_THEMES_URL);
    if (fromGlobal) return fromGlobal;
    // Same-origin fallback: read configured portfolio themes URL from parent frame.
    try {
      if (window.parent && window.parent !== window && window.parent.document) {
        const body = window.parent.document.body;
        const url = cleanThemesHref(body && body.getAttribute('data-themes-url'));
        if (url) return url;
      }
    } catch (_) { /* cross-origin or unavailable */ }
    return '';
  }

  function ensureScrollbarStyle() {
    if (!themesHref() || document.querySelector('style[data-portfolio-scrollbars]')) return;
    const style = document.createElement('style');
    style.setAttribute('data-portfolio-scrollbars', '');
    style.textContent = ':root { --font-serif: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif;'
      + '--font-sans: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif; }'
      + 'html, body { height: 100%; overflow: hidden; }'
      + '* { scrollbar-width: thin; scrollbar-color: var(--muted) transparent; }'
      + '::-webkit-scrollbar { width: 8px; height: 8px; }'
      + '::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }'
      + '::-webkit-scrollbar-thumb { background: var(--muted); border: 2px solid transparent; border-radius: 999px; background-clip: content-box; }'
      + '::-webkit-scrollbar-thumb:hover { background: var(--ink); background-clip: content-box; }';
    document.head.appendChild(style);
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
    const current = document.documentElement.getAttribute('data-theme') || '';
    const next = !theme || theme === 'cream' ? '' : theme;
    if (current === next) return theme || 'cream';
    if (next === '') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
    return theme || 'cream';
  }

  function applyDensity(value) {
    const density = prefs ? prefs.normalizeDensity(value) : normalizeDensity(value);
    const current = document.documentElement.getAttribute('data-density') || '';
    if (current === density) return density;
    if (density) {
      document.documentElement.setAttribute('data-density', density);
      document.documentElement.style.setProperty('--density', (prefs ? prefs.DENSITY_SCALE : { tight: '0.8', compact: '1', balanced: '1.25', spacious: '1.5' })[density]);
    } else {
      document.documentElement.removeAttribute('data-density');
      document.documentElement.style.removeProperty('--density');
    }
    return density;
  }

  function sync() {
    const theme = normalizeTheme(param('theme')) || normalizeTheme(safeGet(THEME_KEY));
    const density = normalizeDensity(param('density')) || normalizeDensity(safeGet(DENSITY_KEY));
    if (theme) applyTheme(theme);
    if (density) applyDensity(density);
  }

  ensureThemeCss();
  ensureScrollbarStyle();
  sync();

  window.addEventListener('storage', (event) => {
    if (!event) return;
    const parentBody = (() => {
      try { return window.parent && window.parent !== window ? window.parent.document.body : null; }
      catch (_) { return null; }
    })();
    const defaultTheme = (parentBody && parentBody.getAttribute('data-default-theme')) || (document.body && document.body.getAttribute('data-default-theme')) || 'cream';
    const defaultDensity = (parentBody && parentBody.getAttribute('data-default-density')) || (document.body && document.body.getAttribute('data-default-density')) || 'compact';
    if (event.key === THEME_KEY || event.key === null || event.key === undefined) applyTheme(event.newValue || defaultTheme);
    if (event.key === DENSITY_KEY || event.key === null || event.key === undefined) applyDensity(event.newValue || defaultDensity);
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.type !== MESSAGE_TYPE) return;
    if (typeof data.theme === 'string') applyTheme(data.theme);
    if (data.density !== undefined) applyDensity(data.density);
    const href = cleanThemesHref(data.themesHref);
    if (href) {
      themesOverride = href;
      ensureThemeCss();
    }
  });

  window.PortfolioAppTheme = { sync, applyTheme, applyDensity, ensureThemeCss };
})();
