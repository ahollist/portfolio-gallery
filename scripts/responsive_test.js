/**
 * Mobile responsiveness & layering tests (no third-party libraries).
 * Combines static CSS/markup checks with a small-viewport (360px) behavioral
 * boot of portfolio/assets/app.js.
 *
 * Run: node scripts/responsive_test.js
 */
'use strict';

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
check(themeFiles.every((t) => themesCss.includes(`@import url("themes/${t.name}.css")`)), 'PHP registry emits an import for every theme file');
check(themeFiles.every((t) => /--swatch-preview:\s*#[0-9a-fA-F]{6}/.test(t.source)), 'each theme file defines its own swatch preview color');
check(themeFiles.every((t) => t.name === 'cream' ? /:root \{/.test(t.source) : new RegExp(`html\\[data-theme="${t.name}"\\] \\{`).test(t.source)), 'each theme file defines its palette variable block with sufficient specificity');
check(themesCss.trimStart().startsWith('@import url("themes/cream.css")'), 'default :root cream palette imported first');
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
check(/--dur-glide: 220ms/.test(css) && /--dur-fade: 180ms/.test(css) && /const GLIDE_MS = 220;/.test(settingsSource), 'shared glide/fade timing tokens match JS hide timer');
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

(async () => {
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

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})();
