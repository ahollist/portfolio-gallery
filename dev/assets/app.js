(() => {
  'use strict';

  // Anchor API and photo URLs to app.js's directory so the site works at a
  // subpath (e.g. example.com/portfolio) even without a trailing slash.
  const scriptSrc = document.currentScript && document.currentScript.src;
  const appBase = scriptSrc ? new URL('../', scriptSrc).href : '';
  const apiUrl = appBase ? new URL('api/gallery.php', appBase).href : 'api/gallery.php';
  const assetUrl = (rel) => {
    if (!rel || /^(?:[a-z]+:|\/)/i.test(rel)) return rel;
    return appBase ? new URL(rel, appBase).href : rel;
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    siteTitle: $('site-title'),
    siteMeta: $('site-meta'),
    settingsToggle: $('settings-toggle'),
    settingsMenu: $('settings-menu'),
    settingsContent: $('settings-content'),
    themeSwitcher: $('theme-switcher'),
    densitySlider: $('density-slider'),
    densityLabel: $('density-label'),
    controls: $('controls'),
    controlsViewport: $('controls-viewport'),
    tagRow: $('tag-row'),
    tagsToggle: $('tags-toggle'),
    sortSelect: $('sort-select'),
    status: $('status'),
    grid: $('grid'),
    empty: $('empty'),
    clearFilter: $('clear-filter'),
    error: $('error'),
    retry: $('retry'),
    footerCount: $('footer-count'),
    lightbox: $('lightbox'),
    lightboxClose: $('lightbox-close'),
    lightboxPrev: $('lightbox-prev'),
    lightboxNext: $('lightbox-next'),
    lightboxCounter: $('lightbox-counter'),
    lightboxImage: $('lightbox-image'),
    lightboxCaption: $('lightbox-caption'),
    lightboxLoading: $('lightbox-loading'),
    lightboxStage: $('lightbox-stage'),
    originalLink: $('original-link'),
    infoToggle: $('info-toggle'),
    infoClose: $('info-close'),
    infoPanel: $('info-panel'),
    infoList: $('info-list'),
  };

  const state = {
    data: null,
    tagsVisible: true,
    activeTag: null,
    sort: 'newest',
    visible: [],
    lightboxIndex: -1,
    infoOpen: false,
    lastFocus: null,
  };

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

  function loadPreferences() {
    if (getPref('portfolio-tags-visible') === null) {
      state.tagsVisible = defaultTagsVisible;
    } else {
      state.tagsVisible = getPref('portfolio-tags-visible') !== '0';
    }
    state.activeTag = getPref('portfolio-tag') || null;
    state.sort = getPref('portfolio-sort', 'newest') === 'oldest' ? 'oldest' : 'newest';
  }

  function savePreferences() {
    setPref('portfolio-tags-visible', state.tagsVisible ? '1' : '0');
    if (state.activeTag) {
      setPref('portfolio-tag', state.activeTag);
    } else {
      removePref('portfolio-tag');
    }
    setPref('portfolio-sort', state.sort);
  }

  // Curated and auto tags merged into one deduplicated, photo-counted row.
  function tagPool() {
    if (!state.data) return [];
    const counts = new Map();
    for (const photo of state.data.photos) {
      const unique = new Set([
        ...(Array.isArray(photo.tags) ? photo.tags : []),
        ...(Array.isArray(photo.autoTags) ? photo.autoTags : []),
      ]);
      for (const tag of unique) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    const pool = Array.from(counts, ([name, count]) => ({ name, count }));
    pool.sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name));
    return pool;
  }

  function photoTimestamp(photo) {
    if (photo.dateTaken) {
      const parsed = Date.parse(photo.dateTaken);
      if (Number.isFinite(parsed)) return parsed;
    }
    return (Number(photo.addedAt) || 0) * 1000;
  }

  function visiblePhotos() {
    const list = state.data.photos.filter((photo) => {
      if (!state.activeTag) return true;
      const curated = Array.isArray(photo.tags) ? photo.tags : [];
      const auto = Array.isArray(photo.autoTags) ? photo.autoTags : [];
      return curated.includes(state.activeTag) || auto.includes(state.activeTag);
    });
    list.sort((a, b) => {
      const diff = photoTimestamp(a) - photoTimestamp(b);
      if (diff !== 0) return state.sort === 'newest' ? -diff : diff;
      return String(a.src).localeCompare(String(b.src));
    });
    return list;
  }

  function filenameLabel(src) {
    let name = String(src || '').split('/').pop() || 'Photo';
    try {
      name = decodeURIComponent(name);
    } catch (_) { /* keep raw name */ }
    return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Photo';
  }

  function renderTags() {
    el.tagRow.replaceChildren();
    const pool = tagPool();
    const active = state.activeTag;
    const hasActive = pool.some((t) => t.name === active);
    const allButton = document.createElement('button');
    allButton.type = 'button';
    allButton.className = 'chip';
    allButton.textContent = 'All';
    allButton.setAttribute('aria-pressed', String(!active || !hasActive));
    allButton.addEventListener('click', () => setTag(null));
    el.tagRow.append(allButton);

    for (const item of pool) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.setAttribute('aria-pressed', String(item.name === active));
      const label = document.createElement('span');
      label.textContent = item.name;
      const count = document.createElement('span');
      count.className = 'chip-count';
      count.textContent = String(item.count);
      button.append(label, count);
      button.addEventListener('click', () => setTag(item.name === active ? null : item.name));
      el.tagRow.append(button);
    }
  }

  function renderGrid() {
    el.grid.replaceChildren();
    const photos = state.visible;
    el.grid.hidden = photos.length === 0;
    el.empty.hidden = photos.length !== 0;
    el.status.hidden = true;

    const fragment = document.createDocumentFragment();
    photos.forEach((photo, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.setAttribute('aria-label', 'Open photo: ' + (photo.caption || filenameLabel(photo.src)));
      button.addEventListener('click', () => openLightbox(index, button));

      const img = document.createElement('img');
      const ratio = photo.width > 0 && photo.height > 0 ? `${photo.width} / ${photo.height}` : '3 / 2';
      img.style.setProperty('--ratio', ratio);
      img.src = assetUrl(photo.thumb);
      img.alt = photo.caption || filenameLabel(photo.src);
      if (photo.width > 0 && photo.height > 0) {
        img.width = photo.width;
        img.height = photo.height;
      }
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      button.append(img);
      if (photo.caption) {
        const caption = document.createElement('span');
        caption.className = 'tile-caption';
        caption.textContent = photo.caption;
        button.append(caption);
      }
      fragment.append(button);
    });
    el.grid.append(fragment);

    const total = state.data.photos.length;
    el.footerCount.textContent = photos.length < total
      ? `${photos.length} of ${total} photos`
      : '';
    el.siteMeta.textContent = `${total} photo${total === 1 ? '' : 's'}`;
  }

  // Symmetric open/close glide using the measured content height so the tag row
  // slides out from under the header separator and back in by the same motion.
  function syncTagsViewport(open) {
    const viewport = el.controlsViewport;
    // +4px cushion avoids subpixel rounding clipping chip borders/focus rings.
    const height = `${viewport.scrollHeight + 4}px`;
    el.tagsToggle.setAttribute('aria-pressed', String(open));
    el.controls.setAttribute('aria-hidden', String(!open));
    if ('inert' in el.controls) el.controls.inert = !open;
    if (open) {
      document.documentElement.removeAttribute('data-tags');
      viewport.style.maxHeight = height;
      viewport.classList.add('is-open');
    } else {
      viewport.style.maxHeight = height;
      void viewport.offsetWidth; // Anchor the transition start at the current height.
      document.documentElement.setAttribute('data-tags', '0');
      viewport.classList.remove('is-open');
      viewport.style.maxHeight = '0px';
    }
  }

  function render() {
    if (!state.data) return;
    const pool = tagPool();
    if (state.activeTag && !pool.some((t) => t.name === state.activeTag)) {
      state.activeTag = null;
    }
    el.sortSelect.value = state.sort;
    renderTags();
    syncTagsViewport(state.tagsVisible);
    state.visible = visiblePhotos();
    renderGrid();
  }

  function setTag(tag) {
    state.activeTag = tag;
    savePreferences();
    render();
  }

  async function load() {
    el.status.textContent = 'Loading photos…';
    el.status.hidden = false;
    el.grid.hidden = true;
    el.empty.hidden = true;
    el.error.hidden = true;
    closeLightbox();

    try {
      const response = await fetch(apiUrl, { cache: 'no-cache' });
      const data = await response.json();
      if (!response.ok || !data || !Array.isArray(data.photos) || data.error) {
        throw new Error(data && data.error ? data.error : 'Invalid gallery response');
      }
      state.data = {
        ...data,
        tags: Array.isArray(data.tags) ? data.tags : [],
        autoTags: Array.isArray(data.autoTags) ? data.autoTags : [],
        site: data.site && typeof data.site === 'object' ? data.site : {},
      };
      const site = state.data.site;
      const title = site.title || 'Photography Portfolio';
      el.siteTitle.textContent = title;
      document.title = title + (site.titleSuffix || ' — Photography');
      const meta = document.querySelector('meta[name="description"]');
      if (meta && site.description) meta.setAttribute('content', site.description);
      applySiteDefaults(site);
      render();
    } catch (err) {
      console.error('Gallery load failed:', err);
      el.status.hidden = true;
      el.error.hidden = false;
    }
  }

  /* Lightbox */

  function aspectRatioLabel(width, height) {
    if (!width || !height) return null;
    const ratio = width / height;
    if (Math.abs(ratio - 1) < 0.005) return '1:1';
    return ratio > 1
      ? `${ratio.toFixed(2)}:1`
      : `1:${(height / width).toFixed(2)}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return null;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDateTaken(iso) {
    const parsed = Date.parse(iso || '');
    if (!Number.isFinite(parsed)) return null;
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
    }).format(parsed) + ' UTC';
  }

  function infoRow(label, value) {
    const row = document.createElement('div');
    row.className = 'info-row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    if (Array.isArray(value)) {
      const wrap = document.createElement('span');
      wrap.className = 'info-tags';
      for (const tag of value) {
        const chip = document.createElement('span');
        chip.className = 'info-tag';
        chip.textContent = tag;
        wrap.append(chip);
      }
      dd.append(wrap);
    } else {
      dd.textContent = String(value);
    }
    row.append(dt, dd);
    return row;
  }

  function renderInfo(photo) {
    el.infoList.replaceChildren();
    const m = photo.metadata || {};
    const rows = [
      ['Caption', photo.caption],
      ['Curated tags', photo.tags && photo.tags.length ? photo.tags : null],
      ['Auto tags', photo.autoTags && photo.autoTags.length ? photo.autoTags : null],
      ['Date taken', formatDateTaken(photo.dateTaken)],
      ['Camera', m.camera],
      ['Lens', m.lens],
      ['Focal length', m.focalLength],
      ['Aperture', m.aperture],
      ['Shutter', m.shutter],
      ['ISO', m.iso != null ? String(m.iso) : null],
      ['Flash', m.flash === true ? 'Fired' : null],
      ['Dimensions', photo.width && photo.height ? `${photo.width} × ${photo.height}` : null],
      ['Aspect ratio', aspectRatioLabel(photo.width, photo.height)],
      ['Orientation', photo.orientation],
      ['File size', formatBytes(photo.sizeBytes)],
    ];
    if (m.gps && typeof m.gps.lat === 'number' && typeof m.gps.lon === 'number') {
      let gps = `${m.gps.lat}, ${m.gps.lon}`;
      if (typeof m.gps.alt === 'number') gps += ` · ${m.gps.alt} m`;
      rows.push(['GPS', gps]);
    }
    for (const [label, value] of rows) {
      if (value !== null && value !== undefined && value !== '') {
        el.infoList.append(infoRow(label, value));
      }
    }
    if (el.infoList.childElementCount === 0) {
      el.infoList.append(infoRow('File', filenameLabel(photo.src)));
    }
  }

  // Shared glide open/close for the settings menu and lightbox Info panel.
  // Keep GLIDE_MS in sync with --dur-glide in assets/styles.css.
  const GLIDE_MS = 220;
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
      // Unhide first: if classEl === hideEl (Info panel), adding .is-open while
      // display:none would snap straight to the open state without a transition.
      hideEl.hidden = false;
      void hideEl.offsetWidth; // Commit the closed state before transitioning.
      classEl.classList.add('is-open');
    } else {
      classEl.classList.remove('is-open');
      glideTimers.set(hideEl, setTimeout(() => {
        hideEl.hidden = true;
        glideTimers.delete(hideEl);
      }, GLIDE_MS));
    }
  }

  function setInfoOpen(open) {
    state.infoOpen = open;
    setGlideOpen(el.infoPanel, el.infoPanel, el.infoToggle, open);
  }

  function lightboxSrc(photo) {
    // Untouched originals by default for full fidelity; fall back to the
    // EXIF-stripped display derivative when lightboxOriginals is disabled.
    return assetUrl(state.data.site.lightboxOriginals === false ? photo.display : photo.src);
  }

  function showLightboxPhoto() {
    const photo = state.visible[state.lightboxIndex];
    if (!photo) return;
    el.lightboxCounter.textContent = `${state.lightboxIndex + 1} / ${state.visible.length}`;
    el.lightboxCaption.textContent = photo.caption || '';
    el.lightboxImage.alt = photo.caption || filenameLabel(photo.src);
    el.lightboxLoading.hidden = false;
    el.lightboxImage.style.opacity = '0';
    el.lightboxImage.src = lightboxSrc(photo);
    renderInfo(photo);

    const canLinkOriginal = Boolean(state.data.site.linkOriginals);
    el.originalLink.hidden = !canLinkOriginal;
    if (canLinkOriginal) el.originalLink.href = assetUrl(photo.src);

    // Preload adjacent display derivatives only when they are actually shown;
    // avoid eagerly downloading full-resolution originals.
    if (state.data.site.lightboxOriginals === false && typeof Image === 'function' && state.visible.length > 1) {
      for (const offset of [-1, 1]) {
        const neighbor = state.visible[(state.lightboxIndex + offset + state.visible.length) % state.visible.length];
        if (neighbor && neighbor.display) {
          const preload = new Image();
          preload.src = assetUrl(neighbor.display);
        }
      }
    }
  }

  let lockedScrollY = 0;
  function lockScroll() {
    lockedScrollY = window.scrollY || 0;
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.classList.add('is-locked');
  }
  function unlockScroll() {
    document.body.classList.remove('is-locked');
    document.body.style.top = '';
    if (typeof window.scrollTo === 'function') window.scrollTo(0, lockedScrollY);
  }

  function openLightbox(index, trigger) {
    if (!state.visible[index]) return;
    state.lastFocus = trigger || document.activeElement;
    state.lightboxIndex = index;
    setSettingsOpen(false); // keep the settings menu from layering over the viewer on small screens
    el.lightbox.hidden = false;
    lockScroll();
    el.lightboxClose.focus();
    showLightboxPhoto();
  }

  function closeLightbox() {
    if (el.lightbox.hidden) return;
    el.lightbox.hidden = true;
    unlockScroll();
    el.lightboxImage.removeAttribute('src');
    state.lightboxIndex = -1;
    setInfoOpen(false);
    if (state.lastFocus && document.contains(state.lastFocus)) {
      state.lastFocus.focus();
    }
    state.lastFocus = null;
  }

  function step(delta) {
    if (state.lightboxIndex < 0 || state.visible.length === 0) return;
    state.lightboxIndex = (state.lightboxIndex + delta + state.visible.length) % state.visible.length;
    showLightboxPhoto();
  }

  function trapFocus(event) {
    const focusable = Array.from(el.lightbox.querySelectorAll(
      'button:not([disabled]), a[href]:not([hidden]), [tabindex]:not([tabindex="-1"])'
    )).filter((node) => node.offsetParent !== null || node === document.activeElement);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', (event) => {
    if (el.lightbox.hidden) return;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        closeLightbox();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        step(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        step(1);
        break;
      case 'Home':
        event.preventDefault();
        state.lightboxIndex = 0;
        showLightboxPhoto();
        break;
      case 'End':
        event.preventDefault();
        state.lightboxIndex = state.visible.length - 1;
        showLightboxPhoto();
        break;
      case 'i':
      case 'I':
        event.preventDefault();
        setInfoOpen(!state.infoOpen);
        break;
      case 'Tab':
        trapFocus(event);
        break;
      default:
        break;
    }
  });

  let touchStart = null;
  let suppressNextClick = false;
  el.lightboxStage.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) return;
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });

  el.lightboxStage.addEventListener('touchend', (event) => {
    if (!touchStart || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressNextClick = true;
      step(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  // Click the photo to toggle Info; click anywhere outside it to close.
  el.lightbox.addEventListener('click', (event) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    const target = event.target;
    if (target === el.lightboxImage) {
      setInfoOpen(!state.infoOpen);
      return;
    }
    if (target === el.lightboxCaption) return;
    if (target.closest && target.closest('button, a, .info-panel')) return;
    closeLightbox();
  });

  el.lightboxImage.addEventListener('load', () => {
    if (el.lightbox.hidden) return;
    el.lightboxLoading.hidden = true;
    el.lightboxImage.style.opacity = '1';
  });
  el.lightboxImage.addEventListener('error', () => {
    if (el.lightbox.hidden) return;
    el.lightboxLoading.hidden = true;
    el.lightboxImage.style.opacity = '1';
    el.lightboxCaption.textContent = 'Image could not be loaded.';
  });

  // Deterrent only: disable right-click save and image dragging in the viewer.
  // Public originals remain directly fetchable by URL; see plan privacy caveat.
  el.lightbox.addEventListener('contextmenu', (event) => event.preventDefault());
  el.lightboxImage.addEventListener('dragstart', (event) => event.preventDefault());

  /* Settings menu & theme swatches */
  function setSettingsOpen(open) {
    setGlideOpen(el.settingsMenu, el.settingsContent, el.settingsToggle, open);
  }
  el.settingsToggle.addEventListener('click', () => {
    setSettingsOpen(el.settingsToggle.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && el.lightbox.hidden
        && el.settingsToggle.getAttribute('aria-expanded') === 'true') {
      setSettingsOpen(false);
      el.settingsToggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (el.settingsToggle.getAttribute('aria-expanded') !== 'true') return;
    const target = event.target;
    if (target && target.closest && target.closest('#settings-menu, #settings-toggle')) return;
    setSettingsOpen(false);
  });

  /* Themes & swatches (discovered from assets/themes.php?manifest=1) */
  const swatches = Array.from(document.querySelectorAll('.swatch'));
  const densityDetents = ['tight', 'compact', 'balanced', 'spacious'];
  let defaultTheme = 'cream';
  let defaultDensity = 'compact';
  let defaultTagsVisible = true;
  let siteDefaultsApplied = false;

  function validThemeNames() {
    return swatches.map((s) => s.getAttribute('data-theme')).filter(Boolean);
  }

  // cream.css defines the :root defaults, so only 'cream' clears data-theme.
  // Other themes (including a configured site.defaultTheme) always set the attribute.
  function isDefaultTheme(name) {
    return name === 'cream';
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
    if (!el.themeSwitcher) return;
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
    el.themeSwitcher.replaceChildren();
    const selected = getPref('portfolio-theme') || document.documentElement.getAttribute('data-theme') || defaultTheme;
    for (const theme of unique) {
      const button = makeSwatch(theme);
      swatches.push(button);
      el.themeSwitcher.append(button);
    }
    applyTheme(selected, false);
  }

  function applySiteDefaults(site) {
    defaultTheme = site.defaultTheme || 'cream';
    defaultDensity = densityDetents.includes(site.defaultDensity) ? site.defaultDensity : 'compact';
    if (typeof site.tagsVisible === 'boolean') defaultTagsVisible = site.tagsVisible;
    if (siteDefaultsApplied) return;
    siteDefaultsApplied = true;
    applyTheme(getPref('portfolio-theme') || document.documentElement.getAttribute('data-theme') || defaultTheme, false);
    applyDensity(getPref('portfolio-density') || defaultDensity, false);
    loadPreferences();
  }

  function applyDensity(index, persist = true) {
    let i = densityDetents.indexOf(String(index));
    if (i < 0) {
      const numeric = Math.trunc(Number(index));
      i = Number.isFinite(numeric) ? Math.min(densityDetents.length - 1, Math.max(0, numeric)) : 1;
    }
    const resolved = i;
    const name = densityDetents[resolved];
    document.documentElement.setAttribute('data-density', name);
    el.densitySlider.value = String(resolved);
    el.densitySlider.setAttribute('aria-valuetext', name);
    el.densityLabel.textContent = name[0].toUpperCase() + name.slice(1);
    if (persist) setPref('portfolio-density', String(resolved));
  }
  el.densitySlider.addEventListener('input', () => applyDensity(el.densitySlider.value));

  // Discover dropped-in themes without rebuilds or HTML edits.
  const themeManifestUrl = assetUrl('assets/themes.php?manifest=1');
  fetch(themeManifestUrl, { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.themes)) renderSwatches(data.themes);
    })
    .catch(() => { /* keep fallback swatches, if any */ });

  /* Controls */
  el.tagsToggle.addEventListener('click', () => {
    state.tagsVisible = !state.tagsVisible;
    savePreferences();
    render();
  });
  el.sortSelect.addEventListener('change', () => {
    state.sort = el.sortSelect.value === 'oldest' ? 'oldest' : 'newest';
    savePreferences();
    render();
  });
  el.clearFilter.addEventListener('click', () => setTag(null));
  el.retry.addEventListener('click', load);
  el.lightboxClose.addEventListener('click', closeLightbox);
  el.lightboxPrev.addEventListener('click', () => step(-1));
  el.lightboxNext.addEventListener('click', () => step(1));
  el.infoToggle.addEventListener('click', () => setInfoOpen(!state.infoOpen));
  el.infoClose.addEventListener('click', () => setInfoOpen(false));

  window.addEventListener('resize', () => {
    if (state.tagsVisible && state.data) {
      el.controlsViewport.style.maxHeight = `${el.controlsViewport.scrollHeight + 4}px`;
    }
  });

  load();
})();
