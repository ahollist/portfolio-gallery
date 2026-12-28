(() => {
  'use strict';

  const settingsApi = window.PortfolioSettings;
  const { getPref, setPref, removePref, setGlideOpen } = settingsApi;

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
    homeLink: $('home-link'),
    siteSocial: $('site-social'),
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
    tagSignature: null,
    visible: [],
    lightboxIndex: -1,
    infoOpen: false,
    lastFocus: null,
  };

  function renderSocial(social) {
    if (!el.siteSocial) return;
    el.siteSocial.replaceChildren();
    const links = social && Array.isArray(social.links) ? social.links : [];
    if (!links.length) return;
    const mode = social.mode === 'text' ? 'text' : (social.mode === 'both' ? 'both' : 'icon');
    const showIcon = mode !== 'text';
    const showText = mode !== 'icon';
    for (const link of links) {
      if (!link || typeof link.url !== 'string' || !/^(?:https?:\/\/|mailto:)/i.test(link.url)) continue;
      const label = String(link.label || link.platform || 'Link');
      const anchor = document.createElement('a');
      anchor.className = 'social-link';
      anchor.href = link.url;
      anchor.setAttribute('aria-label', label);
      anchor.setAttribute('title', label);
      if (/^https?:\/\//i.test(link.url)) {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener');
      }
      if (showIcon && typeof link.iconSvg === 'string' && link.iconSvg.startsWith('<svg')) {
        const icon = document.createElement('span');
        icon.className = 'social-icon';
        icon.innerHTML = link.iconSvg;
        anchor.append(icon);
      }
      if (showText) {
        const text = document.createElement('span');
        text.textContent = label;
        anchor.append(text);
      }
      el.siteSocial.append(anchor);
    }
  }

  // Apply host-configured text synchronously (assets/site-text.php) so the
  // personalized title/heading/social links are present before the API responds.
  function applySiteText(site) {
    if (!site || typeof site !== 'object') return;
    const title = site.title || 'Photography Portfolio';
    el.siteTitle.textContent = title;
    document.title = site.pageTitle || (title + (site.titleSuffix || ' — Photography'));
    const meta = document.querySelector('meta[name="description"]');
    if (meta && site.description) meta.setAttribute('content', site.description);
    if (el.homeLink) {
      if (typeof site.homeHref === 'string' && site.homeHref !== '') {
        el.homeLink.href = site.homeHref;
        el.homeLink.textContent = site.homeLabel || '← Home';
        el.homeLink.hidden = false;
      } else {
        el.homeLink.hidden = true;
      }
    }
    renderSocial(site.social);
  }
  applySiteText(window.PORTFOLIO_SITE);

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

  const dateFormatter = new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  });
  const timestampCache = new WeakMap();

  function photoTimestamp(photo) {
    if (timestampCache.has(photo)) return timestampCache.get(photo);
    let value = (Number(photo.addedAt) || 0) * 1000;
    if (photo.dateTaken) {
      const parsed = Date.parse(photo.dateTaken);
      if (Number.isFinite(parsed)) value = parsed;
    }
    timestampCache.set(photo, value);
    return value;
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

  function renderTags(pool) {
    el.tagRow.replaceChildren();
    const active = state.activeTag;
    const hasActive = pool.some((t) => t.name === active);
    const allButton = document.createElement('button');
    allButton.type = 'button';
    allButton.className = 'chip';
    allButton.setAttribute('data-tag', '');
    allButton.textContent = 'All';
    allButton.setAttribute('aria-pressed', String(!active || !hasActive));
    allButton.addEventListener('click', () => setTag(null));
    el.tagRow.append(allButton);

    for (const item of pool) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.setAttribute('data-tag', item.name);
      button.setAttribute('aria-pressed', String(item.name === active));
      const label = document.createElement('span');
      label.textContent = item.name;
      const count = document.createElement('span');
      count.className = 'chip-count';
      count.textContent = String(item.count);
      button.append(label, count);
      button.addEventListener('click', () => setTag(item.name === state.activeTag ? null : item.name));
      el.tagRow.append(button);
    }
  }

  function updateTagStates(pool) {
    const hasActive = pool.some((t) => t.name === state.activeTag);
    for (const button of el.tagRow.children) {
      const tag = button.getAttribute('data-tag') || '';
      const active = tag === '' ? (!state.activeTag || !hasActive) : tag === state.activeTag;
      button.setAttribute('aria-pressed', String(active));
    }
  }

  const tiles = new Map();

  function syncTile(tile, photo, index) {
    tile._index = index;
    tile.setAttribute('aria-label', 'Open photo: ' + (photo.caption || filenameLabel(photo.src)));
    const img = tile._img;
    const ratio = photo.width > 0 && photo.height > 0 ? `${photo.width} / ${photo.height}` : '3 / 2';
    img.style.setProperty('--ratio', ratio);
    const src = assetUrl(photo.thumb);
    if (img.src !== src) img.src = src;
    img.alt = photo.caption || filenameLabel(photo.src);
    if (photo.width > 0 && photo.height > 0) {
      img.width = photo.width;
      img.height = photo.height;
    }
    if (photo.caption) {
      if (!tile._caption) {
        const caption = document.createElement('span');
        caption.className = 'tile-caption';
        tile._caption = caption;
        tile.append(caption);
      }
      tile._caption.textContent = photo.caption;
      tile._caption.hidden = false;
    } else if (tile._caption) {
      tile._caption.hidden = true;
    }
    return tile;
  }

  function tileFor(photo, index) {
    const key = photo.id || photo.src;
    let tile = tiles.get(key);
    if (!tile) {
      tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.addEventListener('click', () => openLightbox(tile._index, tile));
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      tile._img = img;
      tile.append(img);
      tiles.set(key, tile);
    }
    return syncTile(tile, photo, index);
  }

  function renderGrid() {
    const photos = state.visible;
    const desired = new Set(photos.map((photo) => photo.id || photo.src));
    for (const key of tiles.keys()) {
      if (!desired.has(key)) tiles.delete(key);
    }
    el.grid.replaceChildren();
    photos.forEach((photo, index) => el.grid.append(tileFor(photo, index)));
    el.grid.hidden = photos.length === 0;
    el.empty.hidden = photos.length !== 0;
    el.status.hidden = true;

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
      removePref('portfolio-tag');
    }
    const signature = pool.map((t) => `${t.name}:${t.count}`).join('\n');
    if (state.tagSignature !== signature) {
      renderTags(pool);
      state.tagSignature = signature;
    } else {
      updateTagStates(pool);
    }
    el.sortSelect.value = state.sort;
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
        site: data.site && typeof data.site === 'object' ? data.site : {},
      };
      const site = state.data.site;
      if (!window.PORTFOLIO_SITE) applySiteText(site);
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
    return dateFormatter.format(parsed) + ' UTC';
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

  function setInfoOpen(open) {
    state.infoOpen = open;
    setGlideOpen(el.infoPanel, el.infoPanel, el.infoToggle, open);
  }

  function lightboxSrc(photo) {
    // Untouched originals by default for full fidelity; fall back to the
    // EXIF-stripped display derivative when lightboxOriginals is disabled.
    return assetUrl(state.data.site.lightboxOriginals === false ? photo.display : photo.src);
  }

  const preloadedDisplays = new Set();
  const preloadDisplay = (rel) => {
    if (!rel) return;
    const url = assetUrl(rel);
    if (preloadedDisplays.has(url)) return;
    preloadedDisplays.add(url);
    const preload = new Image();
    preload.src = url;
  };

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
        if (neighbor && neighbor.display) preloadDisplay(neighbor.display);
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
  let suppressClickTimer = 0;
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
      clearTimeout(suppressClickTimer);
      suppressClickTimer = setTimeout(() => { suppressNextClick = false; }, 350);
      step(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  el.lightboxStage.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });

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

  /* Shared settings menu (theme swatches, density, glide) */
  const settingsMenu = settingsApi.create({
    themesUrl: assetUrl('assets/themes.php?manifest=1'),
  });
  function setSettingsOpen(open) {
    settingsMenu.setOpen(open);
  }

  let defaultTagsVisible = true;
  function applySiteDefaults(site) {
    settingsMenu.applyDefaults({ theme: site.defaultTheme || 'cream', density: site.defaultDensity });
    if (typeof site.tagsVisible === 'boolean') defaultTagsVisible = site.tagsVisible;
    loadPreferences();
  }
  if (window.PORTFOLIO_SITE) applySiteDefaults(window.PORTFOLIO_SITE);

  /* Controls */
  el.tagsToggle.addEventListener('click', () => {
    state.tagsVisible = !state.tagsVisible;
    savePreferences();
    syncTagsViewport(state.tagsVisible);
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

  let tagsResizeFrame = 0;
  function scheduleTagsViewportSync() {
    if (!state.tagsVisible || !state.data) return;
    if (tagsResizeFrame) return;
    tagsResizeFrame = requestAnimationFrame(() => {
      tagsResizeFrame = 0;
      el.controlsViewport.style.maxHeight = `${el.controlsViewport.scrollHeight + 4}px`;
    });
  }
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(scheduleTagsViewportSync).observe(el.tagRow);
  }

  load();
})();
