/**
 * Frontend behavior tests (no third-party libraries).
 * Loads dev/assets/app.js against a minimal DOM stub and the real local API
 * manifest, exercising F3–F5: filtering, sorting, URL state, lightbox,
 * keyboard controls, Info panel, and the linkOriginals privacy flag.
 *
 * Run: node scripts/frontend_test.js
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const devRoot = path.join(__dirname, '..', 'dev');
const appSource = fs.readFileSync(path.join(devRoot, 'assets', 'app.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/oc-gallery-fixture.json', 'utf8'));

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
    this.alt = '';
    this.loading = '';
    this.decoding = '';
    this.type = '';
    this.className = '';
    this.offsetParent = {};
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
  'site-title', 'site-meta', 'tag-row', 'auto-toggle', 'sort-select',
  'status', 'grid', 'empty', 'clear-filter', 'error', 'retry', 'footer-count',
  'lightbox', 'lightbox-close', 'lightbox-prev', 'lightbox-next',
  'lightbox-counter', 'lightbox-image', 'lightbox-caption', 'lightbox-loading',
  'lightbox-stage', 'original-link', 'info-toggle', 'info-panel', 'info-list',
];
const nodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
const backdrop = new FakeNode('div');
nodes.get('lightbox').append(backdrop);
nodes.get('info-panel').className = 'info-panel';
nodes.get('info-list').parent = nodes.get('info-panel');
nodes.get('info-panel').parent = nodes.get('lightbox');
nodes.get('lightbox-close').parent = nodes.get('lightbox');

const document = {
  title: '',
  activeElement: null,
  body: new FakeNode('body'),
  getElementById: (id) => nodes.get(id) || null,
  createElement: (tag) => new FakeNode(tag),
  createDocumentFragment: () => new FakeNode('fragment'),
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  },
  listeners: new Map(),
  contains: (node) => Boolean(node),
  dispatchKey(key, opts = {}) {
    const ev = { type: 'keydown', key, preventDefault() {}, ...opts };
    for (const fn of this.listeners.get('keydown') || []) fn(ev);
  },
};

let apiData = manifest;
const window = {
  location: { pathname: '/', search: '', hash: '' },
  history: { pushState(_state, _title, url) { window.location.search = url.includes('?') ? url.slice(url.indexOf('?'), url.indexOf('#') === -1 ? undefined : url.indexOf('#')) : ''; } },
  listeners: new Map(),
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  },
  dispatchPopstate(search) {
    window.location.search = search;
    for (const fn of this.listeners.get('popstate') || []) fn();
  },
};

const context = {
  document,
  window,
  console,
  URLSearchParams,
  Intl,
  Date,
  Number,
  String,
  Array,
  Boolean,
  Math,
  Image: class FakeImage { set src(_value) {} },
  URL,
  setTimeout,
  clearTimeout,
  fetch: async () => ({ ok: true, json: async () => apiData }),
};
vm.runInNewContext(appSource, context);

const tick = () => new Promise((resolve) => setImmediate(resolve));

(async () => {
  await tick();
  const $ = (id) => nodes.get(id);
  const chips = () => $('tag-row').children;
  const tileImages = () => $('grid').children.map((tile) => tile.children[0]);

  console.log('F3 — data, filtering, sorting & URL state');
  check($('site-title').textContent === manifest.site.title, 'site title applied from API');
  check($('grid').children.length === 3, 'all 3 photos rendered');
  check($('status').hidden && $('empty').hidden && !$('grid').hidden, 'loading/empty states hidden on success');
  check(chips().length === 1 && chips()[0].textContent === 'All', 'no curated tags: only "All" chip');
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

  $('auto-toggle').click();
  check($('auto-toggle').getAttribute('aria-pressed') === 'true', 'auto tags toggle on');
  check(chips().length === 5, 'auto tag chips rendered from autoTags counts');
  check(window.location.search === '?auto=1', 'URL reflects auto mode');

  chips().find((c) => c.textContent.includes('golden-hour')).click();
  check($('grid').children.length === 1, 'auto tag filter narrows grid');
  check(chips().find((c) => c.textContent.includes('golden-hour')).getAttribute('aria-pressed') === 'true', 'active chip pressed');
  check(window.location.search === '?auto=1&tag=golden-hour', 'URL reflects tag filter');
  check($('footer-count').textContent === '1 of 3 photos', 'footer shows filtered count');

  $('sort-select').value = 'oldest';
  $('sort-select').dispatchEvent({ type: 'change' });
  check(window.location.search === '?auto=1&tag=golden-hour&sort=oldest', 'URL reflects sort order');

  console.log('F4 — lightbox, keyboard, Info panel & privacy');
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

  document.dispatchKey('i');
  check(!$('info-panel').hidden && $('info-panel').classList.contains('is-open') && $('info-toggle').getAttribute('aria-expanded') === 'true', 'i key toggles Info panel with glide-in class');

  const clickLightbox = (target) => $('lightbox').dispatchEvent({ type: 'click', target });
  clickLightbox($('info-list'));
  check(!$('lightbox').hidden, 'clicking inside the Info panel does not close the viewer');
  clickLightbox($('lightbox-image'));
  check(!$('lightbox').hidden && !$('info-panel').classList.contains('is-open') && $('info-panel').getAttribute('aria-hidden') === 'true', 'clicking the photo starts glide-out of Info panel');
  await new Promise((resolve) => setTimeout(resolve, 260));
  check($('info-panel').hidden, 'Info panel is hidden after glide-out completes');
  clickLightbox($('lightbox-image'));
  check(!$('lightbox').hidden && !$('info-panel').hidden && $('info-panel').classList.contains('is-open'), 'clicking the photo glides Info panel back in');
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

  console.log('F5 — URL popstate, zero-results & linkOriginals');
  $('auto-toggle').click();
  check(window.location.search === '?sort=oldest', 'auto toggle off resets tag and auto params');
  check($('grid').children.length === 3, 'all photos visible again');
  const oldest = manifest.photos.find((p) => p.src.endsWith('PC200465.jpg'));
  check($('grid').children[0].children[0].src === oldest.thumb, 'oldest sort puts 15:18:17 shot first');

  window.dispatchPopstate('?tag=nope');
  check($('grid').children.length === 3, 'unknown tag from popstate falls back to all photos');
  window.dispatchPopstate('?auto=1&tag=warm');
  check($('grid').children.length === 2, 'popstate restores auto + tag filter');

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

  console.log('Subpath install (example.com/portfolio)');
  const freshNodes = new Map(ids.map((id) => [id, new FakeNode('div', id)]));
  const freshDoc = {
    title: '',
    activeElement: null,
    body: new FakeNode('body'),
    currentScript: { src: 'https://example.com/portfolio/assets/app.js' },
    getElementById: (id) => freshNodes.get(id) || null,
    createElement: (tag) => new FakeNode(tag),
    createDocumentFragment: () => new FakeNode('fragment'),
    addEventListener() {},
    contains: () => true,
  };
  const apiUrls = [];
  vm.runInNewContext(appSource, {
    document: freshDoc,
    window: { location: { pathname: '/portfolio', search: '', hash: '' }, history: { pushState() {} }, addEventListener() {} },
    console, URLSearchParams, URL, Intl, Date, Number, String, Array, Boolean, Math,
    Image: class FakeImage {}, setTimeout, clearTimeout,
    fetch: async (url) => {
      apiUrls.push(url);
      return { ok: true, json: async () => manifest };
    },
  });
  await tick();
  const base = 'https://example.com/portfolio/';
  check(apiUrls[0] === base + 'api/gallery.php', 'API URL anchored to app directory');
  check(freshNodes.get('grid').children[0].children[0].src === new URL(manifest.photos[0].thumb, base).href, 'thumbnail URL anchored to app directory');
  freshNodes.get('grid').children[0].click();
  check(freshNodes.get('lightbox-image').src === new URL(manifest.photos[0].src, base).href, 'full-size original URL anchored to app directory');

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})();
