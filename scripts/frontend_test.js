/**
 * Frontend behavior tests (no third-party libraries).
 * Loads portfolio/assets/app.js against a minimal DOM stub and a gallery manifest
 * (committed synthetic fixture by default, or a live API path passed as argv[2]),
 * exercising F3–F5: filtering, sorting, local preferences, lightbox,
 * keyboard controls, Info panel, and the linkOriginals privacy flag.
 *
 * Run: node scripts/frontend_test.js [path/to/gallery.json]
 */
'use strict';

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

(async () => {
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

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})();
