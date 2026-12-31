/*
 * Shared top-right settings menu for the landing page and portfolio gallery.
 * Provides theme swatches (from the portfolio's themes.php manifest), density
 * detents, glide open/close, and localStorage preference helpers.
 */
(() => {
  'use strict';

  const prefs = window.PortfolioPrefs;
  const KEYS = prefs ? prefs.KEYS : { THEME: 'portfolio-theme', DENSITY: 'portfolio-density' };
  const DENSITIES = prefs ? prefs.DENSITIES : ['tight', 'compact', 'balanced', 'spacious'];
  const getPref = prefs ? prefs.getPref : (k, f = null) => { try { return localStorage.getItem(k) ?? f; } catch (_) { return f; } };
  const setPref = prefs ? prefs.setPref : (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const removePref = prefs ? prefs.removePref : (k) => { try { localStorage.removeItem(k); } catch (_) {} };

  // Read the glide duration from CSS so --dur-glide remains the single source.
  const cssGlide = typeof getComputedStyle === 'function'
    ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-glide')) : NaN;
  const GLIDE_MS = Number.isFinite(cssGlide) && cssGlide > 0 ? cssGlide : 220;
  const glideTimers = new WeakMap();

  function setGlideOpen(classEl, hideEl, toggleEl, open) {
    toggleEl.setAttribute('aria-expanded', String(open));
    hideEl.setAttribute('aria-hidden', String(!open));
    if ('inert' in hideEl) hideEl.inert = !open;

    const timer = glideTimers.get(hideEl);
    if (timer !== undefined) {
      clearTimeout(timer);
      glideTimers.delete(hideEl);
    }
    if (open) {
      hideEl.hidden = false;
      void hideEl.offsetWidth;
      classEl.classList.add('is-open');
    } else {
      classEl.classList.remove('is-open');
      glideTimers.set(hideEl, setTimeout(() => {
        hideEl.hidden = true;
        glideTimers.delete(hideEl);
      }, GLIDE_MS));
    }
  }

  function isDefaultTheme(name) {
    // cream.css defines :root defaults, so only 'cream' clears data-theme.
    return name === 'cream';
  }

  function create(options = {}) {
    const $ = (id) => document.getElementById(id);
    const el = {
      menu: $('settings-menu'),
      toggle: $('settings-toggle'),
      content: $('settings-content'),
      switcher: $('theme-switcher'),
      slider: $('density-slider'),
      label: $('density-label'),
    };
    const swatches = [];
    let defaultTheme = 'cream';
    let defaultDensity = 'compact';

    function validThemeNames() {
      return swatches.map((s) => s.getAttribute('data-theme')).filter(Boolean);
    }

    function applyTheme(theme, persist = true) {
      const valid = validThemeNames();
      const requested = typeof theme === 'string' && /^[a-z0-9_-]+$/i.test(theme) ? theme.toLowerCase() : '';
      const name = valid.includes(requested) ? requested
        : (valid.length ? (valid.includes(defaultTheme) ? defaultTheme : valid[0]) : (requested || defaultTheme));
      if (isDefaultTheme(name)) {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', name);
      }
      for (const swatch of swatches) {
        swatch.setAttribute('aria-pressed', String(swatch.getAttribute('data-theme') === name));
      }
      if (persist) setPref(KEYS.THEME, name);
    }

    function applyDensity(index, persist = true) {
      let i = DENSITIES.indexOf(String(index));
      if (i < 0) {
        const numeric = Math.trunc(Number(index));
        i = Number.isFinite(numeric) ? Math.min(DENSITIES.length - 1, Math.max(0, numeric)) : 1;
      }
      const name = DENSITIES[i];
      document.documentElement.setAttribute('data-density', name);
      el.slider.value = String(i);
      el.slider.setAttribute('aria-valuetext', name);
      el.label.textContent = name[0].toUpperCase() + name.slice(1);
      if (persist) setPref(KEYS.DENSITY, String(i));
    }

    function makeSwatch(theme) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch';
      button.setAttribute('data-theme', theme.name);
      button.setAttribute('aria-label', `${theme.label} theme`);
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('title', theme.label);
      button.style.setProperty('--swatch-preview', theme.preview);
      button.addEventListener('click', () => applyTheme(theme.name));
      return button;
    }

    function renderSwatches(themes) {
      if (!el.switcher) return;
      const unique = [];
      const seen = new Set();
      for (const theme of themes) {
        if (!theme || typeof theme.name !== 'string' || !/^[a-z0-9_-]+$/i.test(theme.name) || seen.has(theme.name)) continue;
        seen.add(theme.name);
        unique.push({
          name: theme.name.toLowerCase(),
          label: String(theme.label || theme.name).slice(0, 60),
          preview: /^#[0-9a-fA-F]{3,8}$/.test(theme.preview || '') ? theme.preview : '#888888',
        });
      }
      if (!unique.length) return;
      swatches.length = 0;
      el.switcher.replaceChildren();
      const selected = getPref(KEYS.THEME) || document.documentElement.getAttribute('data-theme') || defaultTheme;
      for (const theme of unique) {
        const button = makeSwatch(theme);
        swatches.push(button);
        el.switcher.append(button);
      }
      applyTheme(selected, false);
      const stored = getPref(KEYS.THEME);
      if (stored && !unique.some((t) => t.name === stored)) removePref(KEYS.THEME);
    }

    function setOpen(open) {
      setGlideOpen(el.menu, el.content, el.toggle, open);
    }

    function applyDefaults(defaults = {}) {
      if (defaults.theme) defaultTheme = defaults.theme;
      if (DENSITIES.includes(defaults.density)) defaultDensity = defaults.density;
      applyTheme(getPref(KEYS.THEME) || document.documentElement.getAttribute('data-theme') || defaultTheme, false);
      applyDensity(getPref(KEYS.DENSITY) || defaultDensity, false);
    }

    window.addEventListener('storage', (event) => {
      if (!event) return;
      if (event.key === KEYS.THEME || event.key === null || event.key === undefined) {
        applyTheme(event.newValue || defaultTheme, false);
      }
      if (event.key === KEYS.DENSITY || event.key === null || event.key === undefined) {
        applyDensity(event.newValue ?? defaultDensity, false);
      }
    });

    if (el.toggle) {
      el.toggle.addEventListener('click', () => setOpen(el.toggle.getAttribute('aria-expanded') !== 'true'));
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && el.toggle.getAttribute('aria-expanded') === 'true') {
          setOpen(false);
          el.toggle.focus();
        }
      });
      document.addEventListener('click', (event) => {
        if (el.toggle.getAttribute('aria-expanded') !== 'true') return;
        const target = event.target;
        if (target && target.closest && target.closest('#settings-menu, #settings-toggle')) return;
        setOpen(false);
      });
    }
    if (el.slider) {
      el.slider.addEventListener('input', () => applyDensity(el.slider.value));
    }
    applyTheme(getPref(KEYS.THEME) || document.documentElement.getAttribute('data-theme') || defaultTheme, false);
    applyDensity(getPref(KEYS.DENSITY) || document.body?.dataset?.defaultDensity || defaultDensity, false);

    if (options.themesUrl) {
      fetch(options.themesUrl, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.themes)) renderSwatches(data.themes);
        })
        .catch(() => { /* keep current swatches, if any */ });
    }

    return { setOpen, applyDefaults };
  }

  window.PortfolioSettings = {
    create,
    setGlideOpen,
    getPref,
    setPref,
    removePref,
  };

  // Landing page auto-init via body data attributes; portfolio calls create()
  // itself with a subpath-anchored theme manifest URL.
  if (typeof document !== 'undefined' && document.body && document.body.dataset
      && document.body.dataset.themesUrl && document.getElementById('settings-menu')) {
    const controller = create({ themesUrl: document.body.dataset.themesUrl });
    controller.applyDefaults({
      theme: document.body.dataset.defaultTheme,
      density: document.body.dataset.defaultDensity,
    });
  }
})();
