/**
 * Combined JS site verification: portfolio frontend, Baby Names app,
 * responsive/static theming, and repo consistency checks.
 * Run: node scripts/site_test.js [path/to/gallery.json]
 */
'use strict';

let passed = 0;
let failed = 0;
function check(condition, label) {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failed++;
    console.log(`  FAIL ${label}`);
  }
}

async function main() {
  console.log("\n=== frontend_test ===");
  await (async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');

  const portfolioRoot = path.join(__dirname, '..', 'portfolio');
  const appSource = fs.readFileSync(path.join(portfolioRoot, 'assets', 'app.js'), 'utf8');
  const settingsSource = fs.readFileSync(path.join(__dirname, '..', 'root', 'assets', 'settings.js'), 'utf8');

  function boot(context) {
    vm.runInNewContext(settingsSource, context);
    vm.runInNewContext(appSource, context);
  }
  const manifest = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, 'fixtures', 'gallery.json'), 'utf8'));


  class FakeNode {
    constructor(tagName = 'div', id = '') {
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.parent = null;
      this.children = [];
      this.attrs = new Map();
      this.listeners = new Map();
      this.hidden = false;
      this._text = '';
      this.href = '';
      this.src = '';
      this.value = '';
      this.innerHTML = '';
      this.alt = '';
      this.loading = '';
      this.decoding = '';
      this.type = '';
      this.className = '';
      this.offsetParent = {};
      this.scrollHeight = 0;
      this.style = { props: {}, setProperty(k, v) { this.props[k] = v; } };
      this.classList = {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      };
    }

    get textContent() {
      if (this.children.length) return this.children.map((c) => c.textContent).join('');
      return this._text;
    }
    set textContent(value) {
      this._text = String(value);
      this.children = [];
    }

    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    removeAttribute(name) { this.attrs.delete(name); }

    append(...nodes) {
      for (const node of nodes) {
        if (node.tagName === 'FRAGMENT') {
          for (const child of node.children) {
            child.parent = this;
            this.children.push(child);
          }
          node.children = [];
        } else {
          node.parent = this;
          this.children.push(node);
        }
      }
    }
    closest(selector) {
      const parts = selector.split(',').map((s) => s.trim().toLowerCase());
      for (let node = this; node; node = node.parent) {
        for (const part of parts) {
          if (part.startsWith('#') && node.id === part.slice(1)) return node;
          if (part.startsWith('.') && node.className.split(/\s+/).includes(part.slice(1))) return node;
          if (node.tagName.toLowerCase() === part) return node;
        }
      }
      return null;
    }
    replaceChildren(...nodes) { this.children = [...nodes]; }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : event;
      if (typeof ev.preventDefault !== 'function') {
        ev.preventDefault = function () { this.defaultPrevented = true; };
      }
      if (ev.bubbles === undefined) ev.bubbles = true;
      if (ev.target === undefined) ev.target = this;
      for (let node = this; node; node = ev.bubbles ? node.parent : null) {
        for (const fn of node.listeners.get(ev.type) || []) fn(ev);
      }
    }
    click() { this.dispatchEvent({ type: 'click' }); }

    focus() { document.activeElement = this; }
    querySelectorAll(selector) {
      const out = [];
      const wanted = selector.split(',').map((s) => s.trim());
      const walk = (node) => {
        for (const child of node.children) {
          for (const part of wanted) {
            const [tag, ...clauses] = part.split(':not(');
            const matchesTag = child.tagName === tag.toUpperCase();
            const excluded = clauses.length > 0 && clauses.some((c) => {
              const inner = c.replace(/\)$/, '');
              if (inner.startsWith('[hidden]')) return child.hidden;
              if (inner.startsWith('[disabled]')) return Boolean(child.disabled);
              if (inner.startsWith('[tabindex')) return child.getAttribute('tabindex') === '-1';
              return false;
            });
            if (matchesTag && !excluded) out.push(child);
          }
          walk(child);
        }
      };
      walk(this);
      return out;
    }
  }

  const ids = [
    'site-title', 'site-meta', 'home-link', 'site-social', 'settings-toggle', 'settings-menu', 'settings-content',
    'theme-switcher', 'density-slider', 'density-label',
    'controls', 'controls-viewport', 'tag-row', 'tags-toggle', 'sort-select',
    'status', 'grid', 'empty', 'clear-filter', 'error', 'retry', 'footer-count',
    'lightbox', 'lightbox-close', 'lightbox-prev', 'lightbox-next',
    'lightbox-counter', 'lightbox-image', 'lightbox-caption', 'lightbox-loading',
    'lightbox-stage', 'original-link', 'info-toggle', 'info-close', 'info-panel', 'info-list',
  ];
  const nodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
  const backdrop = new FakeNode('div');
  nodes.get('lightbox').append(backdrop);
  nodes.get('lightbox').hidden = true;
  nodes.get('density-slider').value = '1';
  nodes.get('settings-content').hidden = true;
  nodes.get('settings-toggle').setAttribute('aria-expanded', 'false');
  nodes.get('tags-toggle').parent = nodes.get('settings-menu');
  nodes.get('tags-toggle').setAttribute('aria-pressed', 'true');
  nodes.get('sort-select').parent = nodes.get('settings-menu');
  nodes.get('info-panel').className = 'info-panel';
  nodes.get('info-list').parent = nodes.get('info-panel');
  nodes.get('info-panel').parent = nodes.get('lightbox');
  nodes.get('info-close').parent = nodes.get('info-panel');
  nodes.get('lightbox-close').parent = nodes.get('lightbox');

  const swatches = [];
  const store = new Map();
  const localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  const metaDescription = new FakeNode('meta');
  metaDescription.setAttribute('name', 'description');
  const document = {
    title: '',
    activeElement: null,
    body: new FakeNode('body'),
    documentElement: new FakeNode('html'),
    getElementById: (id) => nodes.get(id) || null,
    querySelector: (selector) => (selector === 'meta[name="description"]' ? metaDescription : null),
    querySelectorAll: (selector) => (selector === '.swatch' ? swatches : []),
    createElement: (tag) => new FakeNode(tag),
    createDocumentFragment: () => new FakeNode('fragment'),
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    },
    listeners: new Map(),
    contains: (node) => Boolean(node),
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : event;
      for (const fn of this.listeners.get(ev.type) || []) fn(ev);
    },
    dispatchKey(key, opts = {}) {
      const ev = { type: 'keydown', key, preventDefault() {}, ...opts };
      for (const fn of this.listeners.get('keydown') || []) fn(ev);
    },
  };

  const themeManifest = { themes: [
    { name: 'cream', label: 'Cream', preview: '#f7f4ee' },
    { name: 'dark', label: 'Dark', preview: '#1c1a17' },
    { name: 'blue', label: 'Slate blue', preview: '#5d84ab' },
    { name: 'moss', label: 'Moss', preview: '#6f8a63' },
  ] };
  let apiData = manifest;
  const fetchedUrls = [];
  const window = {
    location: { pathname: '/', search: '', hash: '' },
    scrollY: 0,
    scrollTo(_x, y) { window.scrollY = y; },
    listeners: new Map(),
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    },
  };

  const context = {
    document,
    window,
    console,
    Intl,
    Date,
    Number,
    String,
    Array,
    Boolean,
    Math,
    Image: class FakeImage { set src(_value) {} },
    URL,
    localStorage,
    setTimeout,
    clearTimeout,
    fetch: async (url) => {
      fetchedUrls.push(String(url));
      return {
        ok: true,
        json: async () => (String(url).includes('themes.php') ? themeManifest : apiData),
      };
    },
  };
  boot(context);

  const tick = () => new Promise((resolve) => setImmediate(resolve));

    await (async () => {
    await tick();
    const $ = (id) => nodes.get(id);
    const chips = () => $('tag-row').children;
    const tileImages = () => $('grid').children.map((tile) => tile.children[0]);

    console.log('Gallery data, filtering, sorting & tag preferences');
    check($('site-title').textContent === manifest.site.title, 'site title applied from API');
    check($('grid').children.length === 3, 'all 3 photos rendered');
    check($('status').hidden && $('empty').hidden && !$('grid').hidden, 'loading/empty states hidden on success');
    check(chips().length === 5 && chips()[0].textContent === 'All', 'merged tag row shows All + auto tags by default');
    check(tileImages()[0].alt === 'PC230796 Topaz Sharpen Strong Denoise', 'alt text derived from filename');
    check(tileImages()[0].loading === 'lazy' && tileImages()[0].decoding === 'async', 'grid images lazy-loaded');
    check(tileImages()[0].style.props['--ratio'] === '5184 / 2920', 'aspect-ratio placeholder set from dimensions');

    apiData = {
      ...manifest,
      photos: manifest.photos.map((p, i) => (i === 0 ? { ...p, caption: 'Evening over the ridge' } : p)),
    };
    $('retry').click();
    await tick();
    const captionOverlay = $('grid').children[0].children.find((c) => c.className === 'tile-caption');
    check(Boolean(captionOverlay) && captionOverlay.textContent === 'Evening over the ridge', 'caption overlay rendered on hover-capable tile');
    apiData = manifest;
    $('retry').click();
    await tick();

    apiData = {
      ...manifest,
      photos: manifest.photos.map((p, i) => (i === 0 ? { ...p, tags: ['favorites'] } : p)),
    };
    $('retry').click();
    await tick();
    check(chips().length === 6 && chips().some((c) => c.textContent.includes('favorites')), 'curated and auto tags merged into one row');
    apiData = manifest;
    $('retry').click();
    await tick();

    chips().find((c) => c.textContent.includes('golden-hour')).click();
    check($('grid').children.length === 1, 'tag filter narrows grid');
    check(chips().find((c) => c.textContent.includes('golden-hour')).getAttribute('aria-pressed') === 'true', 'active chip pressed');
    check(localStorage.getItem('portfolio-tag') === 'golden-hour', 'active tag persisted to localStorage');
    check($('footer-count').textContent === '1 of 3 photos', 'footer shows filtered count');

    $('tags-toggle').click();
    check($('controls').getAttribute('aria-hidden') === 'true' && $('tags-toggle').getAttribute('aria-pressed') === 'false', 'Tags toggle glides tag row away');
    check($('grid').children.length === 1 && localStorage.getItem('portfolio-tags-visible') === '0'
      && localStorage.getItem('portfolio-tag') === 'golden-hour', 'active filter stays applied and remembered while tags hidden');
    check(window.location.search === '', 'URL stays clean');
    $('tags-toggle').click();
    check($('controls').getAttribute('aria-hidden') === 'false' && chips().find((c) => c.textContent.includes('golden-hour')).getAttribute('aria-pressed') === 'true', 're-showing tags restores selected chip');

    $('sort-select').value = 'oldest';
    $('sort-select').dispatchEvent({ type: 'change' });
    check(localStorage.getItem('portfolio-sort') === 'oldest', 'sort order persisted to localStorage');
    const reusedTile = $('grid').children[0];
    $('sort-select').value = 'newest';
    $('sort-select').dispatchEvent({ type: 'change' });
    check($('grid').children[0] === reusedTile, 'sorting reconciles existing tiles instead of rebuilding them');
    $('sort-select').value = 'oldest';
    $('sort-select').dispatchEvent({ type: 'change' });

    // Persisted tag and sort preferences survive reloads.
    chips().find((c) => c.textContent.includes('golden-hour')).click();
    check(localStorage.getItem('portfolio-tag') === null, 'clearing tag filter removes stored tag');
    check($('grid').children.length === 3, 'all photos visible again');
    const oldest = manifest.photos.find((p) => p.src.endsWith('PC200465.jpg'));
    check($('grid').children[0].children[0].src === oldest.thumb, 'oldest sort puts 15:18:17 shot first');
    chips().find((c) => c.textContent.includes('warm')).click();
    check($('grid').children.length === 2, 'warm tag narrows grid');
    $('retry').click();
    await tick();
    check($('grid').children.length === 2 && $('sort-select').value === 'oldest'
      && chips().find((c) => c.textContent.includes('warm')).getAttribute('aria-pressed') === 'true',
      'reload restores persisted tag and sort preferences');
    chips().find((c) => c.textContent.includes('warm')).click();
    chips().find((c) => c.textContent.includes('golden-hour')).click();
    check($('lightbox').hidden, 'tag/color toggles do not affect lightbox state');

    console.log('Lightbox, keyboard, Info panel & originals');
    const tile = $('grid').children[0];
    tile.click();
    check(!$('lightbox').hidden, 'lightbox opens on tile click');
    check(document.body.classList.contains('is-locked'), 'scroll locked while lightbox open');
    check($('lightbox-counter').textContent === '1 / 1', 'lightbox counter reflects filtered set');
    check($('lightbox-image').src === manifest.photos[0].src, 'lightbox loads untouched original for full quality');
    check($('original-link').hidden, 'original link hidden when linkOriginals is false');
    const menuEvent = { type: 'contextmenu', target: $('lightbox-image') };
    $('lightbox').dispatchEvent(menuEvent);
    check(menuEvent.defaultPrevented === true, 'context menu disabled in viewer');
    const dragEvent = { type: 'dragstart', target: $('lightbox-image') };
    $('lightbox-image').dispatchEvent(dragEvent);
    check(dragEvent.defaultPrevented === true, 'image dragging disabled in viewer');
    check($('info-list').children.length >= 10, 'Info panel populated with metadata rows');
    const infoText = $('info-list').textContent;
    check(infoText.includes('OLYMPUS CORPORATION E-M1MarkIII'), 'camera shown');
    check(infoText.includes('LUMIX G VARIO 45-200/F4.0-5.6'), 'lens from UndefinedTag:0xA434 shown');
    check(infoText.includes('200mm') && infoText.includes('f/5.6') && infoText.includes('1/400s') && infoText.includes('250'), 'exposure fields shown');
    check(infoText.includes('5184 × 2920'), 'dimensions shown');
    check(infoText.includes((5184 / 2920).toFixed(2) + ':1'), 'aspect ratio shown');
    check(!infoText.toLowerCase().includes('gps'), 'GPS omitted when disabled');
    check(!infoText.includes('Did not fire') && !infoText.includes('Flash'), 'false/empty metadata rows omitted rather than showing negative text');

    const glideOrder = [];
    const infoPanel = $('info-panel');
    const originalAdd = infoPanel.classList.add.bind(infoPanel.classList);
    infoPanel.classList.add = (...args) => { glideOrder.push('is-open'); originalAdd(...args); };
    Object.defineProperty(infoPanel, 'hidden', {
      get() { return this._hiddenFlag === undefined ? false : this._hiddenFlag; },
      set(value) { this._hiddenFlag = value; if (!value) glideOrder.push('unhide'); },
      configurable: true,
    });
    document.dispatchKey('i');
    check(!$('info-panel').hidden && $('info-panel').classList.contains('is-open') && $('info-toggle').getAttribute('aria-expanded') === 'true', 'i key toggles Info panel with glide-in class');
    check(glideOrder.indexOf('unhide') < glideOrder.indexOf('is-open'), 'Info panel is unhidden before glide-in class is added');

    const clickLightbox = (target) => $('lightbox').dispatchEvent({ type: 'click', target });
    clickLightbox($('info-list'));
    check(!$('lightbox').hidden, 'clicking inside the Info panel does not close the viewer');
    clickLightbox($('lightbox-image'));
    check(!$('lightbox').hidden && !$('info-panel').classList.contains('is-open') && $('info-panel').getAttribute('aria-hidden') === 'true', 'clicking the photo starts glide-out of Info panel');
    await new Promise((resolve) => setTimeout(resolve, 260));
    check($('info-panel').hidden, 'Info panel is hidden after glide-out completes');
    clickLightbox($('lightbox-image'));
    check(!$('lightbox').hidden && !$('info-panel').hidden && $('info-panel').classList.contains('is-open'), 'clicking the photo glides Info panel back in');
    $('info-close').click();
    check(!$('lightbox').hidden && !$('info-panel').classList.contains('is-open'), 'info panel close button glides it shut');
    await new Promise((resolve) => setTimeout(resolve, 260));
    $('info-toggle').click();
    clickLightbox(backdrop);
    check($('lightbox').hidden, 'clicking the dark backdrop closes the viewer');
    check(document.activeElement === tile, 'focus restored to triggering tile');

    tile.click();
    clickLightbox($('lightbox-stage'));
    check($('lightbox').hidden, 'clicking the empty dark stage closes the viewer');

    tile.click();
    $('lightbox-stage').dispatchEvent({ type: 'touchstart', touches: [{ clientX: 200, clientY: 100 }] });
    $('lightbox-stage').dispatchEvent({ type: 'touchend', changedTouches: [{ clientX: 100, clientY: 105 }] });
    clickLightbox($('lightbox-stage'));
    check(!$('lightbox').hidden, 'click generated after a swipe does not close the viewer');

    document.dispatchKey('ArrowRight');
    check($('lightbox-counter').textContent === '1 / 1', 'navigation wraps around with single photo');
    document.dispatchKey('Escape');
    check($('lightbox').hidden && !document.body.classList.contains('is-locked'), 'Escape closes lightbox and unlocks scroll');
    check(document.activeElement === tile, 'focus restored to triggering tile');

    apiData = { ...manifest, site: { ...manifest.site, linkOriginals: true } };
    $('retry').click();
    await tick();
    $('grid').children[0].click();
    const originalHref = $('original-link').href;
    check(!$('original-link').hidden && manifest.photos.some((p) => p.src === originalHref), 'original link shown only when linkOriginals is true');
    document.dispatchKey('Escape');

    apiData = { ...manifest, site: { ...manifest.site, lightboxOriginals: false } };
    $('retry').click();
    await tick();
    $('grid').children[0].click();
    const shown = $('lightbox-image').src;
    check(manifest.photos.some((p) => p.display === shown) && !manifest.photos.some((p) => p.src === shown), 'lightboxOriginals: false serves EXIF-stripped display derivative');
    document.dispatchKey('Escape');

    console.log('Shared settings: drop-in themes, density, config defaults & landing menu');
    check(fetchedUrls.some((u) => u.includes('assets/themes.php?manifest=1')), 'theme manifest fetched');
    check($('theme-switcher').children.length === 4, 'four swatches rendered dynamically from manifest');
    check($('theme-switcher').children[0].style.props['--swatch-preview'] === '#f7f4ee'
      && $('theme-switcher').children[0].getAttribute('title') === 'Cream', 'swatch preview and label sourced from theme manifest');
    check($('settings-content').hidden && $('settings-toggle').getAttribute('aria-expanded') === 'false', 'settings menu starts closed');
    $('settings-toggle').click();
    check(!$('settings-content').hidden && $('settings-menu').classList.contains('is-open')
      && $('settings-toggle').getAttribute('aria-expanded') === 'true', 'settings icon glides menu open with X inside it');
    document.dispatchEvent({ type: 'click', target: $('tags-toggle') });
    check($('settings-menu').classList.contains('is-open'), 'clicking controls inside menu keeps it open');
    document.dispatchEvent({ type: 'click', target: $('tag-row') });
    check(!$('settings-menu').classList.contains('is-open'), 'clicking outside closes menu');
    await new Promise((resolve) => setTimeout(resolve, 260));
    $('settings-toggle').click();
    const swatchFor = (theme) => $('theme-switcher').children.find((s) => s.getAttribute('data-theme') === theme);
    check(swatchFor('cream').getAttribute('aria-pressed') === 'true', 'default cream theme pressed');
    swatchFor('dark').click();
    check(document.documentElement.getAttribute('data-theme') === 'dark' && swatchFor('dark').getAttribute('aria-pressed') === 'true', 'dark theme applied and pressed');
    check(localStorage.getItem('portfolio-theme') === 'dark', 'theme persisted to localStorage');
    swatchFor('blue').click();
    check(document.documentElement.getAttribute('data-theme') === 'blue' && swatchFor('cream').getAttribute('aria-pressed') === 'false', 'blue theme applied and others unpressed');
    swatchFor('moss').click();
    check(document.documentElement.getAttribute('data-theme') === 'moss' && localStorage.getItem('portfolio-theme') === 'moss', 'moss theme applied and persisted');
    swatchFor('cream').click();
    check(document.documentElement.getAttribute('data-theme') === null, 'cream clears data-theme attribute');
    document.dispatchKey('Escape');
    check(!$('settings-menu').classList.contains('is-open') && $('settings-content').getAttribute('aria-hidden') === 'true', 'Escape glides settings menu closed');
    await new Promise((resolve) => setTimeout(resolve, 260));
    check($('settings-content').hidden, 'settings content hidden after glide-out');

    const manyThemes = Array.from({ length: 18 }, (_, i) => ({
      name: `theme-${i}`, label: `Theme ${i}`, preview: `#${(i * 111111 + 222222).toString(16).padStart(6, '0').slice(0, 6)}`,
    }));
    const manyNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    const manyDoc = {
      title: '', activeElement: null, body: new FakeNode('body'),
      documentElement: new FakeNode('html'),
      getElementById: (id) => manyNodes.get(id) || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => new FakeNode(tag),
      createDocumentFragment: () => new FakeNode('fragment'),
      addEventListener() {}, contains: () => true,
    };
    boot({
      document: manyDoc,
      window: { location: { pathname: '/', search: '', hash: '' }, addEventListener() {} },
      console, URL, Intl, Date, Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: async (url) => ({
        ok: true,
        json: async () => (String(url).includes('themes.php') ? { themes: manyThemes } : manifest),
      }),
    });
    await tick();
    check(manyNodes.get('theme-switcher').children.length === 18, '18 dropped-in themes render as swatches');
    manyNodes.get('theme-switcher').children[17].click();
    check(manyDoc.documentElement.getAttribute('data-theme') === 'theme-17'
      && manyNodes.get('theme-switcher').children[17].getAttribute('aria-pressed') === 'true', 'last of many themes is selectable');

    store.clear();
    const configuredNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    configuredNodes.get('density-slider').value = '1';
    const configuredDoc = {
      title: '', activeElement: null, body: new FakeNode('body'),
      documentElement: new FakeNode('html'),
      getElementById: (id) => configuredNodes.get(id) || null,
      querySelector: (selector) => (selector === 'meta[name="description"]' ? metaDescription : null),
      querySelectorAll: () => [],
      createElement: (tag) => new FakeNode(tag),
      createDocumentFragment: () => new FakeNode('fragment'),
      addEventListener() {}, contains: () => true,
    };
    const configuredData = {
      ...manifest,
      site: {
        ...manifest.site, title: 'Configured Name', pageTitle: 'Configured Name | Photos', titleSuffix: ' | Photos',
        description: 'Configured description', homeHref: '/', homeLabel: 'Back to home', defaultTheme: 'dark',
        defaultDensity: 'spacious', tagsVisible: false,
      },
    };
    boot({
      document: configuredDoc,
      window: { location: { pathname: '/', search: '', hash: '' }, addEventListener() {} },
      console, URL, Intl, Date, Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: async (url) => ({
        ok: true,
        json: async () => (String(url).includes('themes.php') ? themeManifest : configuredData),
      }),
    });
    await tick();
    check(configuredNodes.get('site-title').textContent === 'Configured Name'
      && configuredDoc.title === 'Configured Name | Photos'
      && metaDescription.getAttribute('content') === 'Configured description', 'config title, suffix, and description applied');
    check(configuredDoc.documentElement.getAttribute('data-theme') === 'dark'
      && configuredNodes.get('theme-switcher').children.find((s) => s.getAttribute('data-theme') === 'dark').getAttribute('aria-pressed') === 'true',
      'non-cream defaultTheme sets data-theme rather than clearing it');
    check(configuredDoc.documentElement.getAttribute('data-density') === 'spacious'
      && configuredNodes.get('controls').getAttribute('aria-hidden') === 'true', 'config density and tags visibility applied');
    check(configuredNodes.get('home-link').href === '/' && configuredNodes.get('home-link').textContent === 'Back to home'
      && !configuredNodes.get('home-link').hidden, 'home link uses config href and label');

    const noHomeData = { ...configuredData, site: { ...configuredData.site, homeHref: '' } };
    const noHomeNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    noHomeNodes.get('density-slider').value = '1';
    boot({
      document: {
        title: '', activeElement: null, body: new FakeNode('body'),
        documentElement: new FakeNode('html'),
        getElementById: (id) => noHomeNodes.get(id) || null,
        querySelector: () => null, querySelectorAll: () => [],
        createElement: (tag) => new FakeNode(tag),
        createDocumentFragment: () => new FakeNode('fragment'),
        addEventListener() {}, contains: () => true,
      },
      window: { location: { pathname: '/', search: '', hash: '' }, addEventListener() {} },
      console, URL, Intl, Date, Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: async (url) => ({
        ok: true,
        json: async () => (String(url).includes('themes.php') ? themeManifest : noHomeData),
      }),
    });
    await tick();
    check(noHomeNodes.get('home-link').hidden, 'home link hidden when homeHref is empty');

    const landingNodes = new Map([
      ...ids, 'theme-switcher',
    ].map((id) => [id, new FakeNode('div', id)]));
    landingNodes.get('density-slider').value = '1';
    landingNodes.get('settings-content').hidden = true;
    landingNodes.get('settings-toggle').setAttribute('aria-expanded', 'false');
    const landingBody = new FakeNode('body');
    landingBody.dataset = {
      themesUrl: 'https://example.com/portfolio/assets/themes.php?manifest=1',
      defaultTheme: 'dark', defaultDensity: 'balanced',
    };
    const landingDoc = {
      activeElement: null, body: landingBody, documentElement: new FakeNode('html'),
      getElementById: (id) => landingNodes.get(id) || null,
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      listeners: new Map(),
      createElement: (tag) => new FakeNode(tag),
      dispatchKey(key) {
        for (const fn of this.listeners.get('keydown') || []) fn({ type: 'keydown', key, preventDefault() {} });
      },
      dispatchClick(target) {
        for (const fn of this.listeners.get('click') || []) fn({ type: 'click', target });
      },
    };
    const landingWindow = { addEventListener() {} };
    vm.runInNewContext(settingsSource, {
      document: landingDoc, window: landingWindow, console, URL, localStorage, setTimeout, clearTimeout,
      fetch: async () => ({ ok: true, json: async () => themeManifest }),
    });
    await tick();
    check(landingNodes.get('theme-switcher').children.length === 4, 'landing settings renders themes from portfolio manifest');
    check(landingDoc.documentElement.getAttribute('data-theme') === 'dark'
      && landingNodes.get('theme-switcher').children.find((s) => s.getAttribute('data-theme') === 'dark').getAttribute('aria-pressed') === 'true',
      'landing applies configured defaultTheme');
    check(landingDoc.documentElement.getAttribute('data-density') === 'balanced'
      && landingNodes.get('density-label').textContent === 'Balanced', 'landing applies configured defaultDensity');
    landingNodes.get('theme-switcher').children[2].click();
    check(landingDoc.documentElement.getAttribute('data-theme') === 'blue'
      && localStorage.getItem('portfolio-theme') === 'blue', 'landing theme choice persists to shared localStorage');
    landingNodes.get('density-slider').value = '3';
    landingNodes.get('density-slider').dispatchEvent({ type: 'input' });
    check(landingDoc.documentElement.getAttribute('data-density') === 'spacious'
      && localStorage.getItem('portfolio-density') === '3', 'landing spacing choice persists to shared localStorage');
    landingNodes.get('settings-toggle').click();
    check(landingNodes.get('settings-menu').classList.contains('is-open'), 'landing settings menu glides open');
    landingDoc.dispatchKey('Escape');
    check(!landingNodes.get('settings-menu').classList.contains('is-open'), 'Escape closes landing settings menu');

    console.log('Immediate personalized title (before API responds)');
    store.clear();
    const immediateNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    immediateNodes.get('density-slider').value = '1';
    let resolveApi;
    const pendingApi = new Promise((resolve) => { resolveApi = resolve; });
    const immediateDoc = {
      title: '', activeElement: null, body: new FakeNode('body'),
      documentElement: new FakeNode('html'),
      getElementById: (id) => immediateNodes.get(id) || null,
      querySelector: () => null, querySelectorAll: () => [],
      createElement: (tag) => new FakeNode(tag),
      createDocumentFragment: () => new FakeNode('fragment'),
      addEventListener() {}, contains: () => true,
    };
    const immediateWindow = {
      PORTFOLIO_SITE: {
        title: 'Test Photographer', pageTitle: 'Test Photographer — Photography',
        description: 'Photos by Andrew', homeLabel: '← Home', homeHref: '/',
        defaultTheme: 'dark', defaultDensity: 'balanced', tagsVisible: false,
      },
      location: { pathname: '/', search: '', hash: '' }, addEventListener() {},
    };
    boot({
      document: immediateDoc, window: immediateWindow, console, URL, Intl, Date,
      Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: (url) => (String(url).includes('themes.php') ? Promise.resolve({
        ok: true, json: async () => themeManifest,
      }) : pendingApi),
    });
    check(immediateDoc.title === 'Test Photographer — Photography'
      && immediateNodes.get('site-title').textContent === 'Test Photographer'
      && immediateNodes.get('home-link').href === '/', 'personalized title, heading and home link applied synchronously before gallery API responds');
    check(immediateDoc.documentElement.getAttribute('data-theme') === 'dark'
      && immediateDoc.documentElement.getAttribute('data-density') === 'balanced', 'configured default theme and density applied synchronously');
    resolveApi({ ok: true, json: async () => manifest });

    console.log('Header social links (portfolio)');
    const socialLinks = [
      { platform: 'github', url: 'https://github.com/example', label: 'GitHub', iconSvg: '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>' },
      { platform: 'instagram', url: 'https://instagram.com/example', label: '@example', iconSvg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/></svg>' },
    ];
    for (const [mode, expectedIcons, expectedText] of [['icon', 2, 0], ['text', 0, 2], ['both', 2, 2]]) {
      const socialNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
      const socialDoc = {
        title: '', activeElement: null, body: new FakeNode('body'),
        documentElement: new FakeNode('html'),
        getElementById: (id) => socialNodes.get(id) || null,
        querySelector: () => null, querySelectorAll: () => [],
        createElement: (tag) => new FakeNode(tag),
        createDocumentFragment: () => new FakeNode('fragment'),
        addEventListener() {}, contains: () => true,
      };
      boot({
        document: socialDoc,
        window: {
          PORTFOLIO_SITE: { title: 'Test', pageTitle: 'Test', social: { mode, links: socialLinks } },
          location: { pathname: '/', search: '', hash: '' }, addEventListener() {},
        },
        console, URL, Intl, Date, Number, String, Array, Boolean, Math,
        Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
        fetch: () => new Promise(() => {}),
      });
      const anchors = socialNodes.get('site-social').children;
      const icons = anchors.filter((a) => a.children.some((c) => c.className === 'social-icon')).length;
      const texts = anchors.filter((a) => a.children.some((c) => c.className === '' && c.textContent)).length;
      check(anchors.length === 2 && anchors[0].href === 'https://github.com/example'
        && anchors[1].href === 'https://instagram.com/example'
        && anchors[0].getAttribute('target') === '_blank' && anchors[0].getAttribute('rel') === 'noopener'
        && icons === expectedIcons && texts === expectedText, `social links honor config order and '${mode}' mode`);
    }

    console.log('Subpath install & initial load from localStorage');
    store.set('portfolio-tag', 'warm');
    store.set('portfolio-tags-visible', '0');
    store.set('portfolio-sort', 'oldest');
    const savedNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    const savedDoc = {
      title: '', activeElement: null, body: new FakeNode('body'),
      documentElement: new FakeNode('html'),
      getElementById: (id) => savedNodes.get(id) || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => new FakeNode(tag),
      createDocumentFragment: () => new FakeNode('fragment'),
      addEventListener() {}, contains: () => true,
    };
    savedDoc.documentElement.setAttribute('data-tags', '0');
    boot({
      document: savedDoc,
      window: { location: { pathname: '/', search: '', hash: '' }, addEventListener() {} },
      console, URL, Intl, Date, Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: async (url) => ({
        ok: true,
        json: async () => (String(url).includes('themes.php') ? themeManifest : manifest),
      }),
    });
    await tick();
    check(savedDoc.documentElement.getAttribute('data-tags') === '0' && savedNodes.get('controls').getAttribute('aria-hidden') === 'true', 'initial hidden tags state loaded from localStorage');
    check(savedNodes.get('grid').children.length === 2, 'initial active tag filter loaded from localStorage');
    check(savedNodes.get('sort-select').value === 'oldest', 'initial sort order loaded from localStorage');

    store.clear();
    const freshNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    const freshDoc = {
      title: '',
      activeElement: null,
      body: new FakeNode('body'),
      currentScript: { src: 'https://example.com/portfolio/assets/app.js' },
      documentElement: new FakeNode('html'),
      getElementById: (id) => freshNodes.get(id) || null,
      querySelector: (selector) => (selector === 'meta[name="description"]' ? metaDescription : null),
      querySelectorAll: () => [],
      createElement: (tag) => new FakeNode(tag),
      createDocumentFragment: () => new FakeNode('fragment'),
      addEventListener() {},
      contains: () => true,
    };
    const apiUrls = [];
    boot({
      document: freshDoc,
      window: { location: { pathname: '/portfolio', search: '', hash: '' }, addEventListener() {} },
      console, URL, Intl, Date, Number, String, Array, Boolean, Math,
      Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
      fetch: async (url) => {
        apiUrls.push(url);
        return { ok: true, json: async () => (String(url).includes('themes.php') ? themeManifest : manifest) };
      },
    });
    await tick();
    const base = 'https://example.com/portfolio/';
    check(apiUrls.includes(base + 'api/gallery.php'), 'API URL anchored to app directory');
    check(freshNodes.get('grid').children[0].children[0].src === new URL(manifest.photos[0].thumb, base).href, 'thumbnail URL anchored to app directory');
    freshNodes.get('grid').children[0].click();
    check(freshNodes.get('lightbox-image').src === new URL(manifest.photos[0].src, base).href, 'full-size original URL anchored to app directory');
  })();
  })();

  console.log("\n=== baby_names_test ===");
  await (async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');

  const appDir = path.join(__dirname, '..', 'root', 'apps', 'agent', 'baby-names');
  const appSource = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const hiddenIds = new Set(html.split('\n')
    .filter((line) => /\bhidden\b/.test(line))
    .map((line) => (line.match(/\bid="([^"]+)"/) || [])[1])
    .filter(Boolean));


  class FakeNode {
    constructor(tag = 'div', id = '') {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.parent = null;
      this.children = [];
      this.attrs = new Map();
      this.listeners = new Map();
      this.hidden = hiddenIds.has(id);
      this._text = '';
      this.value = '';
      this.disabled = false;
      this.open = false;
      this.checked = false;
      this.classList = {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      };
      this.style = { props: {}, setProperty(k, v) { this.props[k] = v; } };
    }
    get textContent() {
      return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text;
    }
    set textContent(v) { this._text = String(v); this.children = []; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    append(...nodes) {
      for (const n of nodes) { n.parent = this; this.children.push(n); }
    }
    replaceChildren(...nodes) { this.children = [...nodes]; for (const n of nodes) n.parent = this; }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    click() {
      for (const fn of this.listeners.get('click') || []) fn({ target: this, preventDefault() {} });
    }
    focus() { if (this._doc) this._doc.activeElement = this; }
    closest() { return null; }
  }

  function boot({ fetchImpl, store, href = 'http://localhost/apps/agent/baby-names/index.html' }) {
    const nodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
    const radios = ['boy', 'girl', 'all'].map((value) => {
      const n = new FakeNode('input');
      n.value = value;
      n.checked = value === 'boy';
      n.attrs.set('name', 'gender');
      return n;
    });
    const tabs = ['rankings', 'stats', 'pool', 'share'].map((name) => {
      const n = new FakeNode('button');
      n.dataset = { tab: name };
      return n;
    });
    const $ = (id) => nodes.get(id) || null;
    nodes.get('bn-year-start').value = '2020';
    nodes.get('bn-year-end').value = '2021';
    nodes.get('bn-pool').value = '50';

    const appNode = new FakeNode('div');
    const document = {
      getElementById: $,
      activeElement: null,
      querySelector(sel) {
        if (sel === '.bn-app') return appNode;
        if (sel === 'input[name="gender"]:checked') return radios.find((r) => r.checked) || null;
        const match = sel.match(/^input\[name="gender"\]\[value="([^"]+)"\]$/);
        if (match) return radios.find((r) => r.value === match[1]) || null;
        return null;
      },
      querySelectorAll(sel) { return sel === '.bn-tab' ? tabs : []; },
      createElement(tag) { const n = new FakeNode(tag); n._doc = document; return n; },
      body: new FakeNode('body'),
      execCommand() { return true; },
      addEventListener() {},
    };
    const window = {
      location: { href, origin: 'http://localhost', pathname: '/apps/agent/baby-names/index.html' },
      addEventListener() {},
    };
    const localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    for (const node of nodes.values()) node._doc = document;
    for (const node of [...radios, ...tabs]) node._doc = document;
    vm.runInNewContext(appSource, {
      document, window, localStorage, fetch: fetchImpl,
      URL, TextEncoder, TextDecoder, btoa, atob, Number, String, Array, Object, Map, Set,
      Math, Date, Promise, Boolean, Error, setTimeout, clearTimeout, JSON, RegExp,
    });
    return { $, tabs, radios, document, appNode };
  }

  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const flush = async () => { for (let i = 0; i < 10; i++) await tick(); };
  const store = new Map();
  let fetchCalls = 0;
  function mockFetch(url) {
    fetchCalls++;
    const year = Number(String(url).match(/\/(\d{4})\//)[1]);
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        year,
        boys: ['Liam', 'Noah', 'Oliver', `Boy${year}`],
        girls: ['Olivia', 'Emma', 'Amelia', `Girl${year}`],
      }),
    });
  }

    await (async () => {
    console.log('Baby Names app');
    const app = boot({ fetchImpl: mockFetch, store });
    const $ = app.$;
    check(!$('bn-setup').hidden && $('bn-compare').hidden, 'setup screen shown first');
    $('bn-last').value = 'Smith';
    $('bn-last').click();
    $('bn-start').click();
    await flush();
    check(fetchCalls === 2, 'fetches one SSA JSON file per selected year');
    check(!$('bn-confirm').hidden && $('bn-confirm-list').children.length >= 4,
      'setup flow shows a confirmation page with the candidate pool');
    const confirmCount = $('bn-confirm-list').children.length;
    $('bn-confirm-list').children[0].children[1].click();
    check($('bn-confirm-list').children.length === confirmCount - 1, 'confirmation pool allows deleting names');
    $('bn-confirm-add').click();
    $('bn-add-custom').value = 'Zephyr';
    $('bn-add-typed').click();
    check($('bn-add-notice').textContent.includes('Added 1 custom name'),
      'confirmation pool allows adding manual names');
    $('bn-add-close').click();
    $('bn-confirm-start').click();
    check(!$('bn-compare').hidden && $('bn-setup').hidden, 'comparison screen shown after confirming pool');
    check($('bn-analytics-back').hidden, 'analytics back arrow is hidden during comparison');
    check($('bn-left-name').textContent.endsWith(' Smith') && $('bn-right-name').textContent.endsWith(' Smith'),
      'last name appended to both choices');

    const firstLeft = $('bn-left-name').textContent;
    const firstRight = $('bn-right-name').textContent;
    $('bn-left').click();
    check(!$('bn-undo').disabled && $('bn-leader').textContent.startsWith('Leader:'),
      'choice enables Undo and updates leader');
    check($('bn-left-name').textContent !== firstLeft || $('bn-right-name').textContent !== firstRight,
      'next pair shown after a choice');
    const resumed = boot({ fetchImpl: mockFetch, store });
    check(!resumed.$('bn-compare').hidden && !resumed.$('bn-undo').disabled
      && resumed.$('bn-left-name').textContent === $('bn-left-name').textContent
      && resumed.$('bn-right-name').textContent === $('bn-right-name').textContent,
      'refresh restores the same session, progress, and current pair');
    $('bn-undo').click();
    check($('bn-left-name').textContent === firstLeft && $('bn-right-name').textContent === firstRight,
      'undo restores previous pair');
    $('bn-right-x').click();
    check($('bn-left-name').textContent !== firstRight && $('bn-right-name').textContent !== firstRight,
      'x removes a name from the active pool');
    check(app.document.activeElement === $('bn-compare'),
      'focus moves to comparison view after x so arrow keys keep working');
    check($('bn-notice').textContent.includes('removed from the pool'),
      'excluding a name shows a short confirmation notice');
    const leaderBeforeSkip = $('bn-leader').textContent;
    const undoBeforeSkip = $('bn-undo').disabled;
    $('bn-skip').click();
    check($('bn-undo').disabled === undoBeforeSkip && $('bn-leader').textContent === leaderBeforeSkip
      && $('bn-notice').textContent.includes('skipped'),
      'skip changes the matchup without updating the comparison record');
    $('bn-undo').click();
    check(!$('bn-left-name').textContent.includes(firstRight) && !$('bn-right-name').textContent.includes(firstRight),
      'undo after an exclusion does not resurrect the excluded name');
    $('bn-add-btn').click();
    check(!$('bn-add-modal').hidden, 'Add names dialog opens during an active session');
    $('bn-add-custom').value = 'Rowan, Sage\nWren';
    $('bn-add-typed').click();
    check($('bn-add-notice').textContent.includes('Added 3 custom names'), 'typed names are added to the pool');
    $('bn-add-start').value = '2022';
    $('bn-add-end').value = '2022';
    $('bn-add-years').click();
    await flush();
    check($('bn-add-notice').textContent.includes('2022'), 'ranked names from chosen years are added to the pool');
    $('bn-add-close').click();
    check($('bn-add-modal').hidden && app.document.activeElement === $('bn-add-btn'),
      'closing Add names returns keyboard focus to the Add button');
    const finalLeft = $('bn-left-name').textContent;
    $('bn-left').click();
    $('bn-finish').click();
    check(!$('bn-analytics').hidden && !$('bn-panel-rankings').hidden, 'finish opens power rankings');
    check(!$('bn-analytics-back').hidden && $('bn-setup-btn').hidden === false,
      'analytics shows fixed back-to-comparison arrow and Setup gear');
    const topRow = $('bn-rank-list').children[0];
    check(Boolean(topRow) && topRow.textContent.includes(finalLeft), 'winner of the latest choice leads power rankings');
    check(!$('bn-rank-list').textContent.includes(firstRight), 'excluded name does not appear in rankings');

    check($('bn-rank-meta').textContent.includes('1 comparison'), 'rankings show comparison count');
    check($('bn-rank-list').children.length === 2 && !$('bn-rank-list').textContent.includes('not seen'),
      'power rankings show only the compared names in rank order');

    app.tabs.find((t) => t.dataset.tab === 'stats').click();
    check(!$('bn-panel-stats').hidden && $('bn-stats').children.length === 8
      && $('bn-stats').textContent.includes('SSA upset rate') && $('bn-stats').textContent.includes('Unique winners')
      && !$('bn-stats').textContent.includes('Avg top-'),
      'stats tab renders comparison, winner, upset, and pool stat cards');
    check($('bn-close-list').children.length > 0
      && /(Biggest upsets|Biggest Elo swings|Recent matchups)/.test($('bn-matchup-heading').textContent)
      && !$('bn-close-list').textContent.includes('Elo gap 0'),
      'notable matchups listed instead of 0-gap closest matchups');
    const upsetStore = new Map([['babynames-session-v1', JSON.stringify({
      view: 'analytics', analyticsTab: 'stats', gender: 'boy', lastName: '',
      startYear: 2020, endYear: 2021, poolSize: 50,
      pool: [
        { name: 'Liam', bestRank: 1, lean: 'boy', seed: 0 },
        { name: 'Noah', bestRank: 2, lean: 'boy', seed: 1 },
      ],
      results: {},
      history: [{
        left: 'Noah', right: 'Liam', winner: 'Noah',
        beforeLeft: { elo: 1500, wins: 0, losses: 0, seen: 0, streak: 0, bestStreak: 0 },
        beforeRight: { elo: 1500, wins: 0, losses: 0, seen: 0, streak: 0, bestStreak: 0 },
      }],
      excluded: [],
    })]]);
    const upsetApp = boot({ fetchImpl: mockFetch, store: upsetStore });
    check(upsetApp.$('bn-matchup-heading').textContent === 'Biggest upsets'
      && upsetApp.$('bn-close-list').textContent.includes('Noah beat Liam (SSA #2 vs #1)')
      && upsetApp.$('bn-stats').textContent.includes('100%'),
      'upset matchups rank by SSA rank gap and drive the upset rate');
    check(!$('bn-excluded-wrap').hidden && $('bn-excluded-list').textContent.includes(firstRight),
      'excluded names are listed for review');
    $('bn-excluded-list').children[0].children[1].click();
    app.tabs.find((t) => t.dataset.tab === 'rankings').click();
    app.tabs.find((t) => t.dataset.tab === 'pool').click();
    check($('bn-pool-list').textContent.includes(firstRight), 'restoring an excluded name returns it to the pool');
    app.tabs.find((t) => t.dataset.tab === 'stats').click();

    app.tabs.find((t) => t.dataset.tab === 'pool').click();
    const poolBefore = $('bn-pool-list').children.length;
    check(!$('bn-panel-pool').hidden && poolBefore > 0 && $('bn-pool-list').textContent.includes('Rowan'),
      'analytics Pool tab shows the current pool including added custom names');
    const poolDeletedName = $('bn-pool-list').children[0].children[0].textContent.replace(' Smith', '');
    $('bn-pool-list').children[0].children[1].click();
    check($('bn-pool-list').children.length === poolBefore - 1 && $('bn-notice').textContent.includes('removed from the pool'),
      'Pool tab can delete names from the active pool');
    $('bn-pool-add').click();
    check(!$('bn-add-modal').hidden, 'Pool tab can open Add names dialog');
    $('bn-add-close').click();

    app.tabs.find((t) => t.dataset.tab === 'share').click();
    const code = $('bn-share-code').value;
    check(code.length > 20 && /^[A-Za-z0-9_-]+$/.test(code), 'share code generated in URL-safe form');
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - code.length % 4) % 4);
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    check(decoded.v === 1 && decoded.g === 'boy' && decoded.l === 'Smith'
      && decoded.c === 1 && decoded.r.length > 0 && !decoded.r.includes(poolDeletedName),
      'share code payload contains session setup and current top-ranked names');

    $('bn-setup-btn').click();
    check(!$('bn-setup').hidden && !$('bn-resume-session').hidden,
      'setup screen offers a Resume saved session button');
    $('bn-resume-session').click();
    check(!$('bn-analytics').hidden && !$('bn-panel-share').hidden,
      'Resume saved session returns to the saved view');
    $('bn-analytics-back').click();
    check(!$('bn-compare').hidden && !$('bn-undo').disabled && $('bn-analytics-back').hidden,
      'Keep comparing returns to the saved comparison and hides the back arrow');

    const shared = boot({
      fetchImpl: mockFetch, store,
      href: `http://localhost/apps/agent/baby-names/index.html?code=${code}`,
    });
    check(!shared.$('bn-other-results').hidden && shared.$('bn-other-results').textContent.includes('Their results'),
      'share code in URL renders friend comparison even with a saved local session');
    check(/Top-\d+ agreement/.test(shared.$('bn-other-results').textContent)
      && shared.$('bn-other-results').textContent.includes('Top-3 agreement')
      && shared.$('bn-other-results').textContent.includes('Taste overlap')
      && !shared.$('bn-other-results').textContent.includes('Avg length')
      && shared.$('bn-other-results').textContent.includes(decoded.r[0]),
      'friend comparison shows dynamic agreement stats and restored local results');

    const offline = boot({
      fetchImpl: () => Promise.reject(new Error('offline')), store: new Map(),
    });
    offline.$('bn-start').click();
    await flush();
    offline.$('bn-confirm-start').click();
    check(!offline.$('bn-compare').hidden && offline.$('bn-notice').textContent.includes('sample list'),
      'failed live fetch falls back to built-in sample list');

    const bigFetch = () => {
      const boys = Array.from({ length: 30 }, (_, i) => `Rank${String(i + 1).padStart(2, '0')}`);
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ boys, girls: boys }) });
    };
    const big = boot({ fetchImpl: bigFetch, store: new Map() });
    big.$('bn-start').click();
    await flush();
    big.$('bn-confirm-start').click();
    const rankOf = (text) => Number((text.match(/Rank(\d+)/) || [])[1] || 99);
    check(rankOf(big.$('bn-left-name').textContent) <= 8 && rankOf(big.$('bn-right-name').textContent) <= 8,
      'first matchups are drawn from the top quarter of ranked names');
    let sawLower = false;
    for (let i = 0; i < 60; i++) {
      big.$('bn-left').click();
      if (rankOf(big.$('bn-left-name').textContent) > 12 || rankOf(big.$('bn-right-name').textContent) > 12) {
        sawLower = true;
        break;
      }
    }
    check(sawLower, 'lower-ranked names mix into matchups as comparisons continue');

    const exhaust = boot({ fetchImpl: mockFetch, store: new Map() });
    exhaust.$('bn-start').click();
    await flush();
    exhaust.$('bn-confirm-start').click();
    for (let i = 0; i < 5; i++) exhaust.$('bn-right-x').click();
    check(exhaust.$('bn-leader').textContent === 'Restore excluded names or start over'
      && exhaust.$('bn-notice').textContent.includes('Restore'),
      'excluding down to fewer than two names shows a clear recovery message');

    const guard = boot({ fetchImpl: mockFetch, store: new Map() });
    guard.$('bn-start').click();
    await flush();
    guard.$('bn-confirm-start').click();
    guard.$('bn-add-btn').click();
    check(guard.appNode.inert === true && !guard.$('bn-add-modal').hidden,
      'Add names dialog makes the background app inert');
    guard.$('bn-setup-btn').click();
    check(guard.appNode.inert === false && guard.$('bn-add-modal').hidden && !guard.$('bn-setup').hidden,
      'switching views while the dialog is open clears inert so the app stays interactive');
  })();
  })();

  console.log("\n=== responsive_test ===");
  await (async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const { execFileSync } = require('node:child_process');

  const portfolioRoot = path.join(__dirname, '..', 'portfolio');
  const html = fs.readFileSync(path.join(portfolioRoot, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(portfolioRoot, 'assets/styles.css'), 'utf8');
  const themesRegistry = fs.readFileSync(path.join(portfolioRoot, 'assets/themes.php'), 'utf8');
  const themesCss = execFileSync('php', [path.join(portfolioRoot, 'assets/themes.php')], { encoding: 'utf8' });
  const themeFiles = fs.readdirSync(path.join(portfolioRoot, 'assets/themes'))
    .filter((name) => name.endsWith('.css'))
    .sort()
    .map((name) => ({
      name: path.basename(name, '.css'),
      source: fs.readFileSync(path.join(portfolioRoot, 'assets/themes', name), 'utf8'),
    }));
  const appSource = fs.readFileSync(path.join(portfolioRoot, 'assets/app.js'), 'utf8');
  const settingsSource = fs.readFileSync(path.join(portfolioRoot, '..', 'root', 'assets', 'settings.js'), 'utf8');


  function ruleBlock(selector) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 'm'));
    return match ? match[1] : '';
  }

  console.log('Markup, theme registry & theming');
  check(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/.test(html), 'viewport meta with safe-area support');
  check(html.indexOf('id="settings-menu"') < html.indexOf('class="page"'), 'settings menu precedes page content in DOM');
  check(/<script src="assets\/site-text\.php\?v=\d+"><\/script>/.test(html)
    && html.indexOf('assets/site-text.php') < html.indexOf('assets/app.js'), 'synchronous site config script precedes app.js to avoid title flash');
  check(/assets\/themes\.php\?v=\d+/.test(html) && /assets\/styles\.css\?v=\d+/.test(html), 'theme registry and structural stylesheets loaded with cache-busting versions');
  check(/glob\(__DIR__ \. '\/themes\/\*\.css'\)/.test(themesRegistry), 'theme registry scans the themes directory automatically');
  check(/preg_match\(\x27\/\^\(\[a-z0-9_-\]\+\)\\\.css\$\/i\x27/.test(themesRegistry)
    && /X-Content-Type-Options: nosniff/.test(themesRegistry)
    && /manifest=1/.test(themesRegistry), 'theme registry allowlists filenames, sets nosniff, and offers a theme manifest');
  check(themeFiles.every((t) => themesCss.includes(`@import url("themes/${t.name}.css?v=`)), 'PHP registry emits a versioned import for every theme file');
  check(themeFiles.every((t) => /--swatch-preview:\s*#[0-9a-fA-F]{6}/.test(t.source)), 'each theme file defines its own swatch preview color');
  check(themeFiles.every((t) => t.name === 'cream' ? /:root \{/.test(t.source) : new RegExp(`html\\[data-theme="${t.name}"\\] \\{`).test(t.source)), 'each theme file defines its palette variable block with sufficient specificity');
  check(themesCss.trimStart().startsWith('@import url("themes/cream.css?v='), 'default :root cream palette imported first');
  check(/background:\s*var\(--swatch-preview/.test(ruleBlock('.swatch')), 'swatch preview sourced from theme variable');
  check(/flex-wrap:\s*wrap/.test(ruleBlock('.theme-switcher')) && /overflow-y:\s*auto/.test(ruleBlock('.theme-switcher')), 'theme switcher wraps and scrolls for many themes');
  check(!/#[0-9a-fA-F]{6}/.test(css), 'styles.css contains no hardcoded hex colors');
  check(themeFiles.every((t) => /--lb-backdrop-overlay:\s*rgba\(/.test(t.source)
    && /--lb-backdrop-solid:\s*rgba\(/.test(t.source)), 'each theme defines lightbox overlay alpha variables');
  check(!/rgba\(12, 11, 10/.test(css) && /var\(--lb-backdrop-overlay/.test(css) && /var\(--lb-backdrop-solid/.test(css), 'lightbox overlays use themed alpha variables');

  console.log('Layering, settings menu & density');
  const pageRule = ruleBlock('.page');
  const menuRule = ruleBlock('.settings-menu');
  const lightboxRule = ruleBlock('.lightbox');
  const lockedRule = ruleBlock('body.is-locked');
  check(/position:\s*relative/.test(pageRule) && /z-index:\s*0/.test(pageRule), 'page isolated in its own stacking context');
  check(/position:\s*fixed/.test(menuRule) && /z-index:\s*1000/.test(menuRule), 'settings menu fixed above page content');
  const homeRule = ruleBlock('.home-link');
  check(/position:\s*fixed/.test(homeRule) && /z-index:\s*1000/.test(homeRule)
    && /env\(safe-area-inset-top/.test(homeRule) && /env\(safe-area-inset-left/.test(homeRule)
    && html.indexOf('id="home-link"') < html.indexOf('class="page"'), 'home link fixed top-left outside page stacking context, mirroring settings button');
  check(/z-index:\s*2000/.test(lightboxRule), 'lightbox above settings menu');
  check(/env\(safe-area-inset-top/.test(menuRule) && /env\(safe-area-inset-right/.test(menuRule), 'settings menu respects safe-area insets');
  const menuOpenRule = ruleBlock('.settings-menu.is-open');
  const viewportRule = ruleBlock('.settings-viewport');
  check(/width:\s*min\(300px,\s*calc\(100vw -/.test(menuRule) && !/width:/.test(menuOpenRule), 'settings menu has fixed viewport-safe width (no sideways slide)');
  check(/background:\s*var\(--panel-bg\)/.test(menuOpenRule) && /box-shadow:\s*var\(--panel-shadow\)/.test(menuOpenRule), 'open settings menu is opaque with shadow so header text cannot show through');
  check(/box-shadow:\s*none/.test(menuRule) && /pointer-events:\s*none/.test(menuRule), 'closed settings button has no panel shadow or hit area');
  check(/pointer-events:\s*auto/.test(menuOpenRule), 'open settings menu accepts interaction');
  check(/overflow:\s*hidden/.test(viewportRule) && /padding:\s*var\(--s-3\) var\(--s-4\) var\(--s-3\) 0/.test(viewportRule), 'settings viewport clips contents inside a padded inner boundary');
  check(/padding:\s*var\(--s-2\)/.test(ruleBlock('.theme-switcher')) && /margin:\s*calc\(-1 \* var\(--s-2\)\)/.test(ruleBlock('.theme-switcher')), 'theme switcher pads ring/focus outlines while preserving alignment');
  const sliderRule = ruleBlock('.density-slider');
  check(/width:\s*calc\(100% - 16px\)/.test(sliderRule) && /height:\s*24px/.test(sliderRule)
    && /linear-gradient\(var\(--panel-line\), var\(--panel-line\)\)/.test(sliderRule),
    'density slider keeps a 24px hit area with a thin themed track');
  check(/\.settings-menu\.is-open \.settings-viewport\s*\{[^}]*overflow-y:\s*auto/.test(css), 'open settings viewport can scroll in short viewports');
  check(/:focus-visible::-webkit-slider-thumb/.test(css) && /:focus-visible::-moz-range-thumb/.test(css), 'density slider focus ring wraps the thumb');
  check(/background:\s*var\(--panel-muted\)/.test(ruleBlock('.density-slider::-webkit-slider-thumb'))
    && /background:\s*var\(--panel-muted\)/.test(ruleBlock('.density-slider::-moz-range-thumb'))
    && /\.settings-label, \.density-label,/.test(css), 'density slider thumb and label use the same muted color as section names');
  const sortRule = ruleBlock('.sort-select');
  check(/color:\s*var\(--panel-muted\)/.test(sortRule) && /font-size:\s*0\.7rem/.test(sortRule)
    && /border-bottom:\s*1px solid var\(--panel-line\)/.test(sortRule)
    && /\.sort-select option/.test(css), 'sort dropdown matches themed settings menu labels');
  check(/--dur-glide: 220ms/.test(css) && /--dur-fade: 180ms/.test(css) && /getPropertyValue\('--dur-glide'\)/.test(settingsSource), 'JS hide timer reads the shared CSS glide duration');
  check(/var\(--dur-glide\)/.test(menuRule) && /var\(--dur-glide\)/.test(viewportRule)
    && /var\(--dur-glide\)/.test(ruleBlock('.controls-viewport'))
    && /var\(--dur-glide\)/.test(ruleBlock('.info-panel')), 'settings, tags and Info panel share the same glide duration');
  check(/overflow:\s*hidden auto/.test(ruleBlock('.info-panel')), 'Info panel clips horizontal overflow');
  check(/var\(--s-4\)/.test(menuOpenRule) && /var\(--s-4\)/.test(ruleBlock('.info-panel')) && /var\(--s-4\)/.test(ruleBlock('.lightbox-toolbar')), 'panels and toolbar share the same horizontal inset token');
  check(/max-height var\(--dur-glide\)/.test(ruleBlock('.controls-viewport')) && /opacity var\(--dur-fade\)/.test(ruleBlock('.controls-viewport')), 'tag row viewport animates symmetrically with measured max-height');
  check(/max-height:\s*0/.test(ruleBlock('html[data-tags="0"] body[data-page="portfolio"] .controls-viewport')) && /translateY\(-6px\)/.test(ruleBlock('html[data-tags="0"] body[data-page="portfolio"] .controls-viewport')), 'hidden tag row glides up under the header separator');
  check(/padding:\s*var\(--s-3\) 0 var\(--s-3\)/.test(ruleBlock('.controls')), 'tag row uses the shared spacing scale and is not clipped');
  check(/--gap-section:\s*clamp\(calc\(1\.5rem \* var\(--density\)\), 3\.75vw, calc\(3rem \* var\(--density\)\)\)/.test(ruleBlock(':root'))
    && /margin-top:\s*var\(--gap-section\)/.test(ruleBlock('.site-footer'))
    && /padding-top:\s*var\(--gap-section\)/.test(ruleBlock('html[data-tags="0"] body[data-page="portfolio"] #main')),
    'header-to-gallery and gallery-to-footer gaps share --gap-section when tags are hidden');
  check(/transition:\s*padding-top var\(--dur-glide\)/.test(ruleBlock('#main')), 'main padding glides in sync with tag row toggle');

  console.log('Mobile layout, scrolling & 360px behavior');
  check(/height:\s*100dvh/.test(lightboxRule) && /overscroll-behavior:\s*contain/.test(lightboxRule), 'lightbox uses dynamic viewport height and contains overscroll');
  check(/max-height:\s*calc\(100dvh - 9\.5rem \* var\(--density\)\)/.test(ruleBlock('.lightbox-stage img')), 'lightbox image fits dynamic mobile viewport');
  check(/position:\s*fixed/.test(lockedRule) && /overscroll-behavior:\s*none/.test(lockedRule), 'scroll lock is robust on mobile browsers');
  const mobileBlock = css.match(/@media \(max-width: 600px\) \{([\s\S]*?)\n\}/);
  check(Boolean(mobileBlock), 'mobile breakpoint present');
  if (mobileBlock) {
    const m = mobileBlock[1];
    check(/\.home-link \{\s*position:\s*static/.test(m) && /\.page \{ padding-top: var\(--s-3\); \}/.test(m),
      'mobile home link scrolls with content so it never overlaps app elements');
    check(/minmax\(120px, 1fr\)/.test(m), 'mobile grid uses smaller columns');
    check(/width:\s*min\(250px,\s*calc\(100vw - var\(--s-4\) - env\(safe-area-inset-right/.test(m), 'mobile Info panel fits narrow viewport');
  }
  check(/@media \(prefers-reduced-motion: reduce\)/.test(css), 'reduced-motion support');
  check(/@view-transition\s*\{\s*navigation:\s*auto/.test(css)
    && /@keyframes page-fade-in/.test(css)
    && /@supports not \(view-transition-name: none\)/.test(css)
    && /animation:\s*page-fade-in var\(--dur-fade\)/.test(css), 'cross-page fade transition with fallback using shared fade timing');
  check(html.indexOf('id="theme-switcher"') < html.indexOf('id="density-slider"')
    && html.indexOf('id="density-slider"') < html.indexOf('id="sort-select"')
    && html.indexOf('id="sort-select"') < html.indexOf('id="tags-toggle"'), 'settings menu order: theme, spacing, sort, tags');
  check(/id="density-slider"[^>]*min="0" max="3" step="1"/.test(html), 'spacing slider has four discrete detents');
  check(/data-density="tight"/.test(css) && /data-density="compact"/.test(css)
    && /data-density="balanced"/.test(css) && /data-density="spacious"/.test(css), 'all four density detents defined');
  check(/--s-4:\s*calc\(1rem \* var\(--density\)\)/.test(css), 'spacing tokens scale with density');

  class Node {
    constructor(tag = 'div', id = '') {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.parent = null;
      this.children = [];
      this.listeners = new Map();
      this.attrs = new Map();
      this.hidden = false;
      this.textContentValue = '';
      this.value = '';
      this.innerHTML = '';
      this.className = '';
      this.offsetParent = {};
      this.scrollHeight = 0;
      this.style = { props: {}, setProperty(k, v) { this.props[k] = v; }, top: '' };
      this.classList = {
        set: new Set(),
        add(c) { this.set.add(c); },
        remove(c) { this.set.delete(c); },
        contains(c) { return this.set.has(c); },
      };
    }
    get textContent() {
      return this.children.length ? this.children.map((c) => c.textContent).join('') : this.textContentValue;
    }
    set textContent(v) { this.textContentValue = String(v); this.children = []; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    removeAttribute(k) { this.attrs.delete(k); }
    append(...nodes) {
      for (const n of nodes) {
        if (n.tagName === 'FRAGMENT') {
          for (const c of n.children) { c.parent = this; this.children.push(c); }
          n.children = [];
        } else { n.parent = this; this.children.push(n); }
      }
    }
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(event) {
      const ev = typeof event === 'string' ? { type: event } : event;
      if (typeof ev.preventDefault !== 'function') ev.preventDefault = function () { this.defaultPrevented = true; };
      if (ev.bubbles === undefined) ev.bubbles = true;
      if (ev.target === undefined) ev.target = this;
      for (let n = this; n; n = ev.bubbles ? n.parent : null) {
        for (const fn of n.listeners.get(ev.type) || []) fn(ev);
      }
    }
    click() { this.dispatchEvent({ type: 'click' }); }
    focus() { document.activeElement = this; }
    closest(selector) {
      const parts = selector.split(',').map((s) => s.trim().toLowerCase());
      for (let n = this; n; n = n.parent) {
        for (const p of parts) {
          if (p.startsWith('#') && n.id === p.slice(1)) return n;
          if (p.startsWith('.') && n.className.split(/\s+/).includes(p.slice(1))) return n;
          if (n.tagName.toLowerCase() === p) return n;
        }
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const wanted = selector.split(',').map((s) => s.trim());
      const walk = (n) => {
        for (const child of n.children) {
          for (const part of wanted) {
            const [tag, ...clauses] = part.split(':not(');
            const excluded = clauses.length > 0 && clauses.some((c) => {
              const inner = c.replace(/\)$/, '');
              if (inner.startsWith('[hidden]')) return child.hidden;
              if (inner.startsWith('[disabled]')) return Boolean(child.disabled);
              if (inner.startsWith('[tabindex')) return child.getAttribute('tabindex') === '-1';
              return false;
            });
            if (child.tagName === tag.toUpperCase() && !excluded) out.push(child);
          }
          walk(child);
        }
      };
      walk(this);
      return out;
    }
  }

  const ids = [
    'site-title', 'site-meta', 'home-link', 'site-social', 'settings-toggle', 'settings-menu', 'settings-content',
    'theme-switcher', 'density-slider', 'density-label',
    'controls', 'controls-viewport', 'tag-row', 'tags-toggle', 'sort-select', 'status', 'grid', 'empty',
    'clear-filter', 'error', 'retry', 'footer-count', 'lightbox', 'lightbox-close',
    'lightbox-prev', 'lightbox-next', 'lightbox-counter', 'lightbox-image',
    'lightbox-caption', 'lightbox-loading', 'lightbox-stage', 'original-link',
    'info-toggle', 'info-close', 'info-panel', 'info-list',
  ];
  const nodes = new Map(ids.map((id) => [id, new Node('div', id)]));
  const backdrop = new Node('div');
  backdrop.parent = nodes.get('lightbox');
  nodes.get('density-slider').value = '1';
  nodes.get('settings-content').hidden = true;
  nodes.get('settings-toggle').setAttribute('aria-expanded', 'false');
  nodes.get('info-panel').className = 'info-panel';
  nodes.get('lightbox').hidden = true;
  nodes.get('info-panel').hidden = true;
  for (const id of ['tags-toggle', 'sort-select']) nodes.get(id).parent = nodes.get('settings-menu');
  const swatches = ['cream', 'dark', 'blue', 'moss'].map((name) => {
    const n = new Node('button');
    n.className = 'swatch';
    n.setAttribute('data-theme', name);
    n.parent = nodes.get('theme-switcher');
    return n;
  });

  const document = {
    title: '', activeElement: null,
    body: new Node('body'), documentElement: new Node('html'),
    getElementById: (id) => nodes.get(id) || null,
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === '.swatch' ? swatches : []),
    createElement: (tag) => new Node(tag),
    createDocumentFragment: () => new Node('fragment'),
    addEventListener() {}, contains: () => true,
  };
  const window = {
    innerWidth: 360,
    location: { pathname: '/', search: '', hash: '' },
    scrollY: 120,
    scrollTo(_x, y) { window.scrollY = y; },
    addEventListener() {},
  };
  const store = new Map();
  const localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const fixture = {
    generatedAt: '2026-12-25T00:00:00Z',
    site: { title: 'Photography Portfolio', gpsEnabled: false, linkOriginals: false, lightboxOriginals: true },
    tags: [], autoTags: [{ name: 'telephoto', count: 2 }],
    photos: [1, 2].map((i) => ({
      id: `id${i}`, src: `photos/p${i}.jpg`, thumb: `cache/thumbs/t${i}.webp`,
      display: `cache/thumbs/d${i}.webp`, width: 1200, height: 800,
      orientation: 'horizontal', sizeBytes: 100000, caption: null,
      tags: [], autoTags: ['telephoto'], dateTaken: '2026-12-25T00:00:00Z',
      addedAt: i, metadata: {},
    })),
  };

  const context = {
    document, window, console, URL, Intl, Date, Number, String, Array, Boolean, Math,
    Image: class FakeImage {}, localStorage, setTimeout, clearTimeout,
    fetch: async (url) => ({ ok: true, json: async () => (String(url).includes('themes.php') ? { themes: [] } : fixture) }),
  };
  vm.runInNewContext(settingsSource, context);
  vm.runInNewContext(appSource, context);

    await (async () => {
    await new Promise((resolve) => setImmediate(resolve));
    const $ = (id) => nodes.get(id);
    check($('grid').children.length === 2, 'gallery renders at 360px');
    $('density-slider').value = '3';
    $('density-slider').dispatchEvent({ type: 'input' });
    check(document.documentElement.getAttribute('data-density') === 'spacious'
      && $('density-label').textContent === 'Spacious'
      && store.get('portfolio-density') === '3', 'spacing slider selects spacious detent and persists');
    $('settings-toggle').click();
    check($('settings-menu').classList.contains('is-open') && !$('settings-content').hidden, 'settings menu opens on small viewport');
    $('grid').children[0].click();
    check(!$('lightbox').hidden, 'lightbox opens on small viewport');
    check(!$('settings-menu').classList.contains('is-open'), 'opening lightbox closes settings menu to prevent overlap');
    check(document.body.classList.contains('is-locked') && document.body.style.top === '-120px', 'body scroll locked with saved offset');
    $('info-toggle').click();
    check(!$('info-panel').hidden && $('info-panel').classList.contains('is-open'), 'Info panel opens on small viewport');
    $('info-close').click();
    check(!$('info-panel').classList.contains('is-open'), 'Info panel closes via its own X on small viewport');
    $('lightbox-close').click();
    check($('lightbox').hidden && !document.body.classList.contains('is-locked'), 'lightbox close unlocks scroll');
    check(document.body.style.top === '' && window.scrollY === 120, 'scroll position restored after closing lightbox');
  })();
  })();

  console.log("\n=== consistency_test ===");
  (() => {
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const portfolioHtml = read('portfolio/index.html');
const rootPhp = read('root/index.php');
const layoutPhp = read('root/assets/layout.php');
const phpSmoke = read('scripts/smoke_test.php');
const stylesCss = read('portfolio/assets/styles.css');
const siteCss = read('root/assets/site.css');
const appJs = read('portfolio/assets/app.js');
const settingsJs = read('root/assets/settings.js');
const defaultsPhp = read('root/site.config.defaults.php');
const examplePhp = read('site.config.example.php');
const themesPhp = read('portfolio/assets/themes.php');
const deployYml = read('.github/workflows/deploy.yml');
const testYml = read('.github/workflows/test.yml');
const readme = read('README.md');
const themeFiles = fs.readdirSync(path.join(root, 'portfolio/assets/themes'))
  .filter((f) => f.endsWith('.css'))
  .sort();


console.log('Asset versions & shared references');
for (const [name, pattern] of [
  ['styles.css', /assets\/styles\.css\?v=(\d+)/],
  ['themes.php', /assets\/themes\.php\?v=(\d+)/],
  ['settings.js', /\/assets\/settings\.js\?v=(\d+)/],
  ['prefs.js', /\/assets\/prefs\.js\?v=(\d+)/],
]) {
  const a = portfolioHtml.match(pattern);
  const b = layoutPhp.match(pattern);
  check(Boolean(a && b && a[1] === b[1]), `${name} cache-busting version matches across both pages`);
}
const siteCssVersion = layoutPhp.match(/\/assets\/site\.css\?v=(\d+)/);
check(Boolean(siteCssVersion && phpSmoke.includes('rootSourceAssetVersion') && phpSmoke.includes("$versions['siteCss']")), 'site.css version is derived from source in PHP smoke suite');
check(/assets\/app\.js\?v=\d+/.test(portfolioHtml), 'app.js cache-busting version is present');
check(/assets\/site-text\.php\?v=\d+/.test(portfolioHtml)
  && portfolioHtml.indexOf('assets/site-text.php') < portfolioHtml.indexOf('assets/app.js'), 'synchronous site config precedes app.js');

// Apache/LiteSpeed <FilesMatch> in .htaccess matches basenames recursively.
function phpFiles(dir, prefix = '') {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (['photos', 'cache', 'node_modules', '.git'].includes(entry.name)) continue;
      files.push(...phpFiles(path.join(dir, entry.name), prefix + entry.name + '/'));
    } else if (entry.name.endsWith('.php')) {
      files.push(prefix + entry.name);
    }
  }
  return files;
}
for (const [scope, htaccess] of [['portfolio', read('portfolio/.htaccess')], ['root', read('root/.htaccess')]]) {
  const denied = [...htaccess.matchAll(/([a-z0-9_.-]+(?:\\\.[a-z0-9_.-]+)*)/g)]
    .map((m) => m[1].replace(/\\\./g, '.'))
    .filter((s) => s.endsWith('.php'));
  const collisions = phpFiles(path.join(root, scope)).filter((f) => denied.includes(path.basename(f)) && f.includes('/'));
  check(collisions.length === 0, `${scope}/.htaccess does not shadow nested PHP endpoints${collisions.length ? ': ' + collisions.join(', ') : ''}`);
}

console.log('Theme contract & theming');
const requiredVars = [
  '--bg', '--surface', '--ink', '--muted', '--hairline', '--active',
  '--lb-backdrop', '--lb-backdrop-overlay', '--lb-backdrop-solid', '--lb-panel',
  '--dark-ink', '--dark-muted', '--dark-line', '--swatch-preview',
];
check(themeFiles.length >= 4 && themeFiles.includes('cream.css'), 'default cream theme plus additional themes present');
check(themeFiles.every((file) => {
  const src = read(`portfolio/assets/themes/${file}`);
  return requiredVars.every((v) => src.includes(v + ':'))
    && (file === 'cream.css' ? /:root \{/.test(src) : new RegExp(`html\\[data-theme="${path.basename(file, '.css')}"\\] \\{`).test(src));
}), 'every theme defines the full variable contract with correct selector specificity');
check(themesPhp.includes("'/themes/cream.css'") && themesPhp.includes('array_unshift'), 'cream :root defaults imported first');
const aboutCss = read('root/assets/about.css');
const appsCss = read('root/assets/apps.css');
check(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(siteCss)
  && !/#[0-9a-fA-F]{3,6}/.test(stylesCss)
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(aboutCss)
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(read('root/assets/blog.css'))
  && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(appsCss)
  && !/rgba\(12, 11, 10/.test(stylesCss), 'structural CSS has no hardcoded palette colors');
check(deployYml.includes('blog/posts/**')
  && /\.blog-caption/.test(stylesCss) && /\.blog-date/.test(stylesCss) && /\.blog-back/.test(stylesCss),
  'blog posts are host-only, excluded from deploys, and use shared eyebrow typography');
const appThemeJs = read('root/assets/app-theme.js');
check(read('portfolio/.htaccess').includes('\\.webp\\.spec')
  && /galleryDerivativeUsable/.test(read('portfolio/api/gallery.php')),
  'gallery .htaccess denies derivative spec sidecars and indexer validates WebP derivatives');
check(read('portfolio/.htaccess').includes('refresh\\.json')
  && /GALLERY_REFRESH_COOLDOWN\s*=\s*60/.test(read('portfolio/api/gallery.php')),
  'refresh state is private and public forced refreshes are throttled');
check(/rootLayoutHead\(/.test(read('root/apps/index.php')) && /submodules:\s*recursive/.test(deployYml)
  && !/apps\/\*\*/.test(deployYml)
  && /\.app-back/.test(stylesCss) && /\.app-open/.test(stylesCss)
  && /app-frame/.test(appsCss),
  'apps page shares layout/themed controls and deploy supports submodules without excluding app drops');
const snakeHtml = read('root/apps/agent/snake/index.html');
const lifeHtml = read('root/apps/agent/life/index.html');
const babyHtml = read('root/apps/agent/baby-names/index.html');
const babyCss = read('root/apps/agent/baby-names/app.css');
const babyJs = read('root/apps/agent/baby-names/app.js');
const agentApps = [snakeHtml, lifeHtml, babyHtml];
check(/portfolio-theme/.test(appThemeJs) && /portfolio-density/.test(appThemeJs)
  && /portfolio:prefs/.test(appThemeJs) && /portfolio:prefs/.test(read('root/apps/index.php'))
  && /setProperty\('--density'/.test(appThemeJs),
  'app-theme.js applies shared theme/density prefs and bridge messages');
check(agentApps.every((src) => src.includes('/assets/app-theme.js')
  && !/:root\s*\{[^}]*--(?:bg|surface|ink|muted|hairline|active)\s*:/.test(src)
  && !/href="\/apps\/"/.test(src))
  && [snakeHtml, lifeHtml].every((src) => (src.match(/<style>/g) || []).length === 1
    && /var\(--density,\s*1\)/.test(src) && !/border-radius:\s*(?:4px|999px)/.test(src)
    && /100vh\s*-\s*\([\d.]+rem\s*\*\s*var\(--density/.test(src)),
  'agent apps share the theme helper, no recursive apps link, density spacing, and 2px radii');
check(/var\(--(?:bg|surface|ink|muted|hairline|active),/.test(babyCss)
  && !/:root\s*\{[^}]*--(?:bg|surface|ink|muted|hairline|active)\s*:/.test(babyCss)
  && /\.bn-x\s*\{[^}]*border:\s*0/.test(babyCss)
  && /--bn-radius:\s*2px/.test(babyCss)
  && /\.bn-icon-btn\s*\{/.test(babyCss)
  && babyHtml.indexOf('id="bn-undo"') < babyHtml.indexOf('class="bn-pair"')
  && babyHtml.indexOf('id="bn-undo"') < babyHtml.indexOf('id="bn-finish"')
  && babyHtml.indexOf('id="bn-finish"') < babyHtml.indexOf('id="bn-add-btn"')
  && babyHtml.indexOf('bn-compare-hint') > babyHtml.indexOf('class="bn-pair"')
  && !babyHtml.includes('id="bn-new"')
  && !babyHtml.includes('id="bn-analytics-btn"')
  && !babyJs.includes('newSession') && !babyJs.includes('analyticsBtn')
  && babyHtml.indexOf('id="bn-analytics-back"') < babyHtml.indexOf('class="bn-app"')
  && babyHtml.indexOf('id="bn-setup-btn"') < babyHtml.indexOf('class="bn-app"')
  && /\.bn-back-btn,\s*\.bn-setup-btn\s*\{[^}]*position:\s*fixed/.test(babyCss)
  && /\.bn-setup-btn\s*\{/.test(babyCss)
  && !/× removes/.test(babyHtml)
  && /<option value="25">25<\/option>/.test(babyHtml)
  && !/SSA #\d/.test(babyJs)
  && /Biggest upsets/.test(babyJs)
  && /body\s*\{[^}]*font:\s*14px\/1\.5 var\(--font-sans/.test(babyCss)
  && !/bn-card-key/.test(babyHtml + babyCss)
  && !/\.bn-pair\s*\{\s*grid-template-columns:\s*1fr/.test(babyCss)
  && /\.bn-compare-stage\s*\{[^}]*align-items:\s*center/.test(babyCss)
  && /\.bn-close-list li:last-child/.test(babyCss)
  && /\.bn-select-wrap::after\s*\{[^}]*rotate\(45deg\)/.test(babyCss)
  && /\.sort-wrap::after\s*\{[^}]*rotate\(45deg\)/.test(stylesCss)
  && !/id="bn-add-years"[^>]*bn-primary/.test(babyHtml)
  && /id="bn-add-modal"/.test(babyHtml)
  && /function addRankedNames/.test(babyJs)
  && /function addTypedNames/.test(babyJs)
  && /id="bn-resume-session"/.test(babyHtml)
  && /<main class="bn-main">/.test(babyHtml)
  && /height:\s*100vh/.test(babyCss)
  && /\.bn-app\s*\{[^}]*overflow:\s*hidden/.test(babyCss)
  && /\.bn-rank-list\s*\{[^}]*flex:\s*1[^}]*overflow-y:\s*auto/.test(babyCss)
  && !/max-height/.test(babyCss.match(/\.bn-rank-list\s*\{([^}]*)\}/)?.[1] || '')
  && /html,\s*body\s*\{\s*height:\s*100%;\s*overflow:\s*hidden/.test(appThemeJs)
  && /\.bn-main\s*\{\s*flex:\s*1/.test(babyCss)
  && /function updateResumeButton/.test(babyJs)
  && (babyHtml.match(/class="bn-hint-line"/g) || []).length === 2
  && /bn-compare-hint/.test(babyHtml)
  && JSON.parse(read('root/apps/agent/baby-names/app.json')).entry === 'index.html'
  && /function pickWeighted/.test(babyJs)
  && /function topCompared/.test(babyJs)
  && /\[hidden\] \{ display: none !important; \}/.test(babyCss)
  && !babyHtml.includes('id="bn-progress"')
  && !babyCss.includes('.bn-bar')
  && !/state\.target|state\.queue/.test(babyJs),
  'apps can opt into site themes and example apps stay consistent without overriding shared tokens');
check(/id="snake-settings-btn"/.test(snakeHtml)
  && /id="speed-slider"/.test(snakeHtml)
  && /min="0" max="4" step="1"/.test(snakeHtml)
  && /SPEEDS\s*=\s*\[/.test(snakeHtml)
  && /snake-speed/.test(snakeHtml)
  && /\.snake-slider\s*\{[^}]*height:\s*24px/.test(snakeHtml),
  'Snake has a themed detented speed slider persisted to localStorage');
check(/rootLayoutHead\(/.test(rootPhp) && /rootLayoutHead\(/.test(read('root/about/index.php'))
  && /href="\/assets\/site\.css/.test(layoutPhp)
  && !/href="assets\//.test(layoutPhp)
  && deployYml.includes('about/*.jpg'), 'root pages share layout helpers with root-absolute assets and deploys exclude uploaded about images');
check(/grid-template-columns:\s*minmax\(0, 1\.4fr\) minmax\(0, 1fr\)/.test(aboutCss)
  && !/60ch/.test(aboutCss)
  && /@media \(max-width: 760px\)/.test(aboutCss)
  && /\.about-copy \{ grid-column: 1; grid-row: 1; \}/.test(aboutCss)
  && /\.about-photo \{[^}]*grid-column: 2;\s*grid-row: 1;/.test(aboutCss)
  && /\.about-photo \{ grid-column: 1; grid-row: 2; \}/.test(aboutCss)
  && !/border/.test(aboutCss.match(/\.about-photo\s*\{([^}]*)\}/)?.[1] || ''),
  'about text sits left of an unbordered picture, stacking text above picture below 760px');
const aboutImgRule = aboutCss.match(/\.about-photo img\s*\{([^}]*)\}/)?.[1] || '';
check(/max-width:\s*min\(100%, calc\(20rem \* var\(--density\)\)\)/.test(aboutImgRule)
  && /max-height:\s*min\(55vh, calc\(26rem \* var\(--density\)\)\)/.test(aboutImgRule)
  && /\.about-caption/.test(stylesCss) && /\.about-caption/.test(aboutCss)
  && /'imageCaption'/.test(defaultsPhp) && /'imageCaption'/.test(examplePhp),
  'about picture scales with density/viewport and supports an optional caption');
check(/--dur-hover:\s*140ms/.test(stylesCss)
  && !/(?:140|160|220)ms\b/.test(`${stylesCss}\n${siteCss}\n${aboutCss}`.replace(/--dur-[a-z]+:\s*\d+ms/g, '')),
  'CSS durations use shared timing tokens instead of hardcoded values');
check((read('root/site_config.php').match(/function siteEscape\(/g) || []).length === 1
  && !/rootLayoutEscape|socialEscape/.test([layoutPhp, read('root/social.php'), rootPhp, read('root/about/index.php')].join('\n')),
  'HTML escaping uses a single shared helper');
check(!/\bdev\//.test([portfolioHtml, rootPhp, read('root/about/index.php'), read('scripts/serve.php'), deployYml, readme].join('\n'))
  && /siteConfigLoad\(/.test(read('scripts/serve.php'))
  && /vars\.PORTFOLIO_PATH/.test(deployYml),
  'repo uses portfolio/ naming and derives subpath from one config/variable per environment');
check([portfolioHtml, rootPhp, read('root/about/index.php'), read('root/blog/index.php'), read('root/apps/index.php')].every((src) => src.includes('<footer class="site-footer">'))
  && /margin-top:\s*var\(--gap-section\)/.test(stylesCss.match(/\.site-footer\s*\{([^}]*)\}/)?.[1] || '')
  && !/\.site-footer/.test(siteCss),
  'all pages share the same header-to-content and content-to-footer separator template');
const fontFamilies = [...`${stylesCss}\n${siteCss}`.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim());
check(fontFamilies.every((f) => /^(?:var\(--font-(sans|serif)\)|inherit)$/.test(f))
  && /--font-sans:/.test(stylesCss) && /--font-serif:/.test(stylesCss), 'all text uses the two shared font tokens');
for (const control of ['.toggle', '.chip', '.sort-select', '.text-button', '.icon-button', '.nav-button']) {
  const blocks = [...stylesCss.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(',').some((s) => s.trim() === control));
  check(blocks.some(([, , body]) => /font(?:-family)?:\s*inherit/.test(body)), `${control} inherits the shared body font`);
}
check(/color:\s*var\(--muted\)/.test(read('portfolio/assets/styles.css').match(/\.social-link\s*\{([^}]*)\}/)?.[1] || '')
  && /class="site-social"/.test(portfolioHtml) && /socialRender\(/.test(rootPhp), 'social links are themed and shared across both headers');
check(!/:root|\.page\s*\{|\.site-header\s*\{|\.site-title\s*\{|\.site-tagline/.test(siteCss)
  && /<div class="site-heading">/.test(rootPhp) && /<div class="site-heading">/.test(portfolioHtml)
  && /\.site-meta, \.site-tagline,/.test(stylesCss)
  && /\.site-meta, \.site-tagline \{ margin: var\(--s-2\) 0 0; min-height: 1\.3em; \}/.test(stylesCss)
  && /<p class="site-tagline">/.test(rootPhp) && /<p class="site-meta"/.test(portfolioHtml),
  'both pages share identical header subtitle styling and min-height so separator and social links stay aligned');
const cardDescriptionRule = siteCss.match(/\.card-description\s*\{([^}]*)\}/)?.[1] || '';
check(/font-size:\s*0\.8rem/.test(cardDescriptionRule) && /color:\s*var\(--muted\)/.test(cardDescriptionRule),
  'card description uses the 0.8rem themed muted style');

console.log('Duplication');
for (const [file, source] of [['styles.css', stylesCss], ['site.css', siteCss]]) {
  const selectors = source.split('\n')
    .filter((line) => /^[.#:a-zA-Z\[][^{]*\{\s*$/.test(line))
    .map((line) => line.replace(/\s*\{\s*$/, '').trim());
  const duplicates = selectors.filter((sel, i) => selectors.indexOf(sel) !== i);
  check(duplicates.length === 0, `${file} has no duplicate top-level selectors${duplicates.length ? ': ' + duplicates.join(', ') : ''}`);
}
for (const helper of ['function setGlideOpen', 'function applyTheme', 'function applyDensity', 'function renderSwatches', 'function getPref']) {
  const inApp = appJs.includes(helper);
  const inSettings = settingsJs.includes(helper);
  check(!(inApp && inSettings), `${helper} defined in only one shared module`);
}

console.log('Config & docs');
const configDocs = readme + read('docs/configuration.md');
for (const key of ['text', 'meta', 'social', 'about', 'blog', 'apps', 'portfolio', 'defaults', 'options', 'home', 'heading', 'cardTitle', 'cardDescription', 'titleSuffix', 'homeHref', 'homeLabel']) {
  check(defaultsPhp.includes(`'${key}'`) && examplePhp.includes(`'${key}'`) && configDocs.includes(`'${key}'`), `config key '${key}' present in defaults, example, and docs`);
}
check(/scrollbar-color:\s*var\(--muted\)\s*transparent/.test(stylesCss)
  && /::-webkit-scrollbar-thumb\s*\{[^}]*border-radius:\s*999px/.test(stylesCss)
  && /::-webkit-scrollbar-track\s*\{[^}]*background:\s*transparent/.test(stylesCss)
  && /data-portfolio-scrollbars/.test(appThemeJs),
  'themed scrollbars use a transparent track and small rounded thumb across site and apps');
check(!/^  push:/m.test(deployYml) && deployYml.includes('needs: test') && testYml.includes('workflow_call'), 'deploy remains manual-only and gated on tests');
const requiredExcludes = ['site.config.php', 'photos/**', '**/photos/**', 'cache/**', '**/cache/**',
  'about/*.jpg', 'about/*.jpeg', 'about/*.png', 'about/*.webp', 'about/*.avif', 'about/*.gif',
  'blog/posts/**', 'cgi-bin/**'];
check(requiredExcludes.every((pattern) => deployYml.includes(pattern))
  && !deployYml.includes('apps/**')
  && !deployYml.includes('env.PORTFOLIO_PATH }}/**')
  && /collides with a root\/ directory/.test(deployYml)
  && read('.gitignore').includes('site.config.php') && read('.gitignore').includes('blog/posts/'),
  'deploy exclusions and .gitignore protect host-local config and uploads');
check(/const DENSITIES = \['tight', 'compact', 'balanced', 'spacious'\]/.test(read('root/assets/prefs.js'))
  && /window\.PortfolioPrefs/.test(read('root/assets/prefs.js'))
  && [read('root/assets/settings.js'), appThemeJs, read('root/apps/index.php')]
    .every((src) => /PortfolioPrefs/.test(src)),
  'density detents and preference keys are centralized in prefs.js');
check(/JSON_HEX_TAG/.test(read('portfolio/assets/site-text.php'))
  && /html\[data-tags="0"\] body\[data-page="portfolio"\]/.test(stylesCss)
  && /data-page="portfolio"/.test(portfolioHtml),
  'inline config escapes script tags and tag preferences are scoped to the portfolio');

check(/--muted:\s*#6b645a/.test(read('portfolio/assets/themes/cream.css'))
  && ['dark', 'blue', 'charcoal', 'moss', 'plum'].every((n) => /color-scheme:\s*dark/.test(read(`portfolio/assets/themes/${n}.css`)))
  && /LOCK_EX \| LOCK_NB/.test(read('portfolio/api/gallery.php'))
  && !/immutable/.test(read('portfolio/.htaccess'))
  && /100dvh/.test(babyCss) && /100dvh/.test(snakeHtml) && /100dvh/.test(lifeHtml)
  && /aria-valuetext/.test(snakeHtml)
  && /#bn-notice\s*\{[^}]*position:\s*fixed/.test(babyCss)
  && !/#bn-add-notice\s*\{[^}]*position:\s*fixed/.test(babyCss)
  && /\.bn-notice\.is-fading\s*\{\s*opacity:\s*0/.test(babyCss)
  && /\.bn-header\s*\{[^}]*border-bottom:\s*1px solid var\(--hairline/.test(babyCss)
  && /\.bn-footer\s*\{[^}]*border-top:\s*1px solid var\(--hairline/.test(babyCss)
  && /noticeTimer/.test(babyJs)
  && babyHtml.indexOf('id="bn-skip"') > babyHtml.indexOf('class="bn-pair"')
  && /id="bn-skip"/.test(babyHtml)
  && /function skipPair/.test(babyJs)
  && /removed from the pool/.test(babyJs)
  && /\.bn-x\s*\{\s*width:\s*2\.4rem/.test(babyCss)
  && /\.home-link\s*\{\s*position:\s*static/.test(stylesCss)
  && /id="bn-confirm"/.test(babyHtml)
  && /id="bn-panel-pool"/.test(babyHtml)
  && /function confirmStartSession/.test(babyJs)
  && /function renderPoolTab/.test(babyJs)
  && /function setAppInert/.test(babyJs)
  && /ui\.addModal\.addEventListener\('click'/.test(babyJs)
  && /id="bn-add-notice"/.test(babyHtml),
  'theme contrast, dark color-scheme, non-blocking index lock, and dynamic viewport sizing stay aligned');

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', cwd: root })
  .split('\0')
  .filter((f) => f && f !== 'LICENSE' && !/\.(?:jpe?g|png|gif|webp|avif|ico|zip)$/i.test(f) && fs.existsSync(path.join(root, f)));
const personalPattern = new RegExp('holl' + 'ister|aholl' + 'ist', 'i');
const personalInTracked = tracked.filter((f) => personalPattern.test(read(f)));
check(personalInTracked.length === 0, `tracked site files contain no personal name${personalInTracked.length ? ': ' + personalInTracked.join(', ') : ''}`);
  })();

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
main().catch((err) => { console.error(err); process.exit(1); });
