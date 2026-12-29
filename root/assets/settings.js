/*
 * Shared top-right settings menu for the landing page and portfolio gallery.
 * Provides theme swatches (from the portfolio's themes.php manifest), density
 * detents, glide open/close, and localStorage preference helpers.
 */
(() => {
  'use strict';

  // Keep GLIDE_MS in sync with --dur-glide in assets/styles.css.
  const GLIDE_MS = 220;
  const densityDetents = ['tight', 'compact', 'balanced', 'spacious'];
  const glideTimers = new WeakMap();

  function getPref(key, fallback = null) {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch (_) {
      return fallback;
    }
  }
  function setPref(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) { /* storage unavailable */ }
  }
  function removePref(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) { /* storage unavailable */ }
  }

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
      if (persist) setPref('portfolio-theme', name);
    }

    function applyDensity(index, persist = true) {
      let i = densityDetents.indexOf(String(index));
      if (i < 0) {
        const numeric = Math.trunc(Number(index));
        i = Number.isFinite(numeric) ? Math.min(densityDetents.length - 1, Math.max(0, numeric)) : 1;
      }
      const name = densityDetents[i];
      document.documentElement.setAttribute('data-density', name);
      el.slider.value = String(i);
      el.slider.setAttribute('aria-valuetext', name);
      el.label.textContent = name[0].toUpperCase() + name.slice(1);
      if (persist) setPref('portfolio-density', String(i));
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
      const selected = getPref('portfolio-theme') || document.documentElement.getAttribute('data-theme') || defaultTheme;
      for (const theme of unique) {
        const button = makeSwatch(theme);
        swatches.push(button);
        el.switcher.append(button);
      }
      applyTheme(selected, false);
    }

    function setOpen(open) {
      setGlideOpen(el.menu, el.content, el.toggle, open);
    }

    function applyDefaults(defaults = {}) {
      if (defaults.theme) defaultTheme = defaults.theme;
      if (densityDetents.includes(defaults.density)) defaultDensity = defaults.density;
      applyTheme(getPref('portfolio-theme') || document.documentElement.getAttribute('data-theme') || defaultTheme, false);
      applyDensity(getPref('portfolio-density') || defaultDensity, false);
    }

    window.addEventListener('storage', (event) => {
      if (!event) return;
      if (event.key === 'portfolio-theme' || event.key === null) {
        applyTheme(event.newValue || defaultTheme, false);
      }
      if (event.key === 'portfolio-density' || event.key === null) {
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
    applyTheme(getPref('portfolio-theme') || document.documentElement.getAttribute('data-theme') || defaultTheme, false);
    applyDensity(getPref('portfolio-density') || document.body?.dataset?.defaultDensity || defaultDensity, false);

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
