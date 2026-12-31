/**
 * Baby Names app behavior tests (no third-party libraries).
 * Loads root/apps/agent/baby-names/app.js against a minimal DOM stub and
 * mocked year data, exercising setup, pairing, Elo rankings, undo, analytics,
 * share codes, friend comparison, and offline fallback.
 *
 * Run: node scripts/baby_names_test.js
 */
'use strict';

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

(async () => {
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
  check($('bn-rank-list').textContent.includes('Rowan'), 'added custom names appear in rankings');
  check($('bn-rank-meta').textContent.includes('1 comparison'), 'rankings show comparison count');

  app.tabs.find((t) => t.dataset.tab === 'stats').click();
  check(!$('bn-panel-stats').hidden && $('bn-stats').children.length === 6, 'stats tab renders stat cards');
  check($('bn-close-list').children.length > 0, 'closest matchups listed');
  check(!$('bn-excluded-wrap').hidden && $('bn-excluded-list').textContent.includes(firstRight),
    'excluded names are listed for review');
  $('bn-excluded-list').children[0].children[1].click();
  app.tabs.find((t) => t.dataset.tab === 'rankings').click();
  check($('bn-rank-list').textContent.includes(firstRight), 'restoring an excluded name returns it to the pool');
  app.tabs.find((t) => t.dataset.tab === 'stats').click();

  app.tabs.find((t) => t.dataset.tab === 'pool').click();
  const poolBefore = $('bn-pool-list').children.length;
  check(!$('bn-panel-pool').hidden && poolBefore > 0, 'analytics Pool tab shows the current pool');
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
  check(shared.$('bn-other-results').textContent.includes('Top-10 agreement')
    && shared.$('bn-other-results').textContent.includes(decoded.r[0]),
    'friend comparison shows agreement stats and restored local results');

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

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})();
