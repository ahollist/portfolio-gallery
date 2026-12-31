/* Baby Names — zero-dependency head-to-head name comparison with Elo rankings. */
(() => {
  'use strict';

  const CONFIG = {
    DATA_BASE: 'https://raw.githubusercontent.com/aruljohn/popular-baby-names/master',
    SSA_MIN_YEAR: 1880, SSA_MAX_YEAR: 2025,
    DEFAULT_START_YEAR: 1990, DEFAULT_END_YEAR: 2025, DEFAULT_POOL_SIZE: 50,
    POOL_SIZES: [25, 50, 100, 200],
    ELO_START: 1500, ELO_K: 28, ELO_DIVISOR: 400,
    SHARE_TOP: 20, NAME_MAX_LEN: 40,
    CACHE_TTL: 7 * 24 * 60 * 60 * 1000,
    FETCH_CHUNK: 4, WINDOW_START: 0.25, WINDOW_END: 1, BIAS_START: 2,
    RECENT_HISTORY: 6, FRESH_WINDOW: 2, ELO_DISTANCE_WEIGHT: 25,
    RANKINGS_TOP: 30, STATS_TOP: 10, SHARE_CODE_MIN: 20, SHARE_CODE_MAX: 8000,
    COPY_RESET_MS: 1600, NOTICE_HIDE_MS: 2600, NOTICE_FADE_MS: 400,
    SESSION_KEY: 'babynames-session-v1', DATA_KEY_PREFIX: 'babynames-data-v1-',
  };
  const FALLBACK = {
    boys: ['Liam','Noah','Oliver','Theodore','James','Henry','Mateo','Elijah','Lucas','William','Benjamin','Levi','Ezra','Sebastian','Jack','Daniel','Samuel','Michael','Ethan','Asher','John','Hudson','Luca','Leo','Elias','Owen','Alexander','Dylan','Julian','David','Joseph','Matthew','Luke','Jackson','Miles','Wyatt','Thomas','Isaac','Jacob','Mason','Gabriel','Anthony','Carter','Logan','Aiden','Caleb','Oscar','Nolan','Lincoln'],
    girls: ['Olivia','Emma','Amelia','Charlotte','Mia','Sophia','Isabella','Evelyn','Ava','Sofia','Camila','Harper','Luna','Eleanor','Violet','Aurora','Elizabeth','Eliana','Hazel','Maeve','Lily','Nora','Zoe','Mila','Aria','Layla','Riley','Natalie','Stella','Zara','Claire','Iris','Sadie','Ruby','Elena','Naomi','Quinn','Paisley','Ella','Scarlett','Grace','Vera','Freya','Sienna','Juniper','Ivy','Ada']
  };
  const $ = (id) => document.getElementById(id);
  const ui = {
    subtitle: $('bn-subtitle'), notice: $('bn-notice'),
    setupBtn: $('bn-setup-btn'),
    setup: $('bn-setup'), confirm: $('bn-confirm'), compare: $('bn-compare'), analytics: $('bn-analytics'),
    confirmSummary: $('bn-confirm-summary'), confirmList: $('bn-confirm-list'),
    confirmAdd: $('bn-confirm-add'), confirmBack: $('bn-confirm-back'), confirmStart: $('bn-confirm-start'),
    poolCount: $('bn-pool-count'), poolList: $('bn-pool-list'), poolAdd: $('bn-pool-add'),
    gender: () => document.querySelector('input[name="gender"]:checked'),
    last: $('bn-last'), preview: $('bn-preview'),
    startYear: $('bn-year-start'), endYear: $('bn-year-end'), pool: $('bn-pool'),
    start: $('bn-start'), resumeSession: $('bn-resume-session'), loadCode: $('bn-load-code'),
    codeBox: $('bn-code-box'), codeInput: $('bn-code-input'), codeApply: $('bn-code-apply'),
    leader: $('bn-leader'),
    left: $('bn-left'), right: $('bn-right'),
    leftX: $('bn-left-x'), rightX: $('bn-right-x'),
    leftName: $('bn-left-name'), rightName: $('bn-right-name'),
    leftMeta: $('bn-left-meta'), rightMeta: $('bn-right-meta'),
    undo: $('bn-undo'), finish: $('bn-finish'), skip: $('bn-skip'),
    addBtn: $('bn-add-btn'), addModal: $('bn-add-modal'), addClose: $('bn-add-close'),
    addStart: $('bn-add-start'), addEnd: $('bn-add-end'), addCount: $('bn-add-count'),
    addYears: $('bn-add-years'), addCustom: $('bn-add-custom'), addTyped: $('bn-add-typed'),
    addNotice: $('bn-add-notice'),
    tabs: Array.from(document.querySelectorAll('.bn-tab')),
    panels: { rankings: $('bn-panel-rankings'), stats: $('bn-panel-stats'), pool: $('bn-panel-pool'), share: $('bn-panel-share') },
    rankMeta: $('bn-rank-meta'), rankList: $('bn-rank-list'),
    stats: $('bn-stats'), closeList: $('bn-close-list'), matchupHeading: $('bn-matchup-heading'),
    excludedWrap: $('bn-excluded-wrap'), excludedCount: $('bn-excluded-count'), excludedList: $('bn-excluded-list'),
    shareCode: $('bn-share-code'), manualLink: $('bn-manual-link'), copy: $('bn-copy'), copyLink: $('bn-copy-link'),
    otherCode: $('bn-other-code'), compareCode: $('bn-compare-code'), otherResults: $('bn-other-results'),
    analyticsBack: $('bn-analytics-back'),
  };

  const state = {
    view: 'setup', analyticsTab: 'rankings',
    gender: 'boy', lastName: '', startYear: CONFIG.DEFAULT_START_YEAR, endYear: CONFIG.DEFAULT_END_YEAR, poolSize: CONFIG.DEFAULT_POOL_SIZE,
    pool: [], results: {}, history: [], excluded: [],
    currentPair: null,
    offline: false, other: null,
    confirmPool: [], confirmSetup: null,
  };

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }
  function readJson(key) {
    const raw = safeGet(key);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (_) { return null; }
  }
  function writeJson(key, value) {
    safeSet(key, JSON.stringify(value));
  }
  const noticeTimers = { main: 0, modal: 0 };
  function showNotice(el, slot, text, autoFade = false) {
    clearTimeout(noticeTimers[slot]);
    el.textContent = text || '';
    el.hidden = !text;
    el.classList.remove('is-fading');
    if (text && autoFade) {
      noticeTimers[slot] = setTimeout(() => {
        el.classList.add('is-fading');
        noticeTimers[slot] = setTimeout(() => {
          el.hidden = true;
          el.classList.remove('is-fading');
        }, CONFIG.NOTICE_FADE_MS);
      }, CONFIG.NOTICE_HIDE_MS);
    }
  }
  const notice = (text, autoFade = false) => showNotice(ui.notice, 'main', text, autoFade);
  function fullName(name) {
    return state.lastName ? `${name} ${state.lastName}` : name;
  }
  function genderLabel(g) {
    return g === 'boy' ? 'Boy' : g === 'girl' ? 'Girl' : 'Unsure';
  }
  function poolEntry(name) {
    return state.pool.find((p) => p.name === name);
  }
  function resultFor(name) {
    if (!state.results[name]) {
      state.results[name] = { elo: CONFIG.ELO_START, wins: 0, losses: 0, seen: 0, shown: 0, streak: 0, bestStreak: 0 };
    }
    return state.results[name];
  }

  /* ---- Data fetching & aggregation ---- */

  async function fetchYear(year) {
    const url = `${CONFIG.DATA_BASE}/${year}/girl_boy_names_${year}.json`;
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${year}`);
    const data = await res.json();
    if (!Array.isArray(data.boys) || !Array.isArray(data.girls)) {
      throw new Error(`Unexpected data for ${year}`);
    }
    return { boys: data.boys, girls: data.girls };
  }

  function addYear(target, names) {
    names.forEach((raw, index) => {
      const name = String(raw).trim();
      if (!name) return;
      const rank = index + 1;
      const entry = target.get(name) || { name, score: 0, bestRank: rank, years: 0 };
      entry.score += 1001 - rank;
      entry.bestRank = Math.min(entry.bestRank, rank);
      entry.years += 1;
      target.set(name, entry);
    });
  }

  function toSorted(map) {
    return Array.from(map.values()).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }

  async function loadData(start, end) {
    const key = `${CONFIG.DATA_KEY_PREFIX}${start}-${end}`;
    const cached = readJson(key);
    if (cached && Array.isArray(cached.boys) && Array.isArray(cached.girls) && Date.now() - cached.at < CONFIG.CACHE_TTL) {
      return cached;
    }
    const years = [];
    for (let y = start; y <= end; y++) years.push(y);
    const boys = new Map();
    const girls = new Map();
    for (let i = 0; i < years.length; i += CONFIG.FETCH_CHUNK) {
      const chunk = await Promise.all(years.slice(i, i + CONFIG.FETCH_CHUNK).map(fetchYear));
      for (const data of chunk) {
        addYear(boys, data.boys);
        addYear(girls, data.girls);
      }
    }
    const result = { at: Date.now(), boys: toSorted(boys), girls: toSorted(girls) };
    writeJson(key, result);
    return result;
  }

  function fallbackData() {
    const entries = (list) => list.map((name, i) => ({ name, score: 1000 - i, bestRank: i + 1, years: 1 }));
    return { boys: entries(FALLBACK.boys), girls: entries(FALLBACK.girls) };
  }

  function buildPool(data, gender, size) {
    if (gender === 'boy' || gender === 'girl') {
      return data[gender === 'boy' ? 'boys' : 'girls'].slice(0, size).map((e, seed) => ({
        name: e.name, bestRank: e.bestRank, lean: gender, seed,
      }));
    }
    const boys = new Map(data.boys.map((e) => [e.name, e]));
    const girls = new Map(data.girls.map((e) => [e.name, e]));
    const combined = [];
    for (const name of new Set([...boys.keys(), ...girls.keys()])) {
      const b = boys.get(name);
      const g = girls.get(name);
      combined.push({
        name,
        score: (b ? b.score : 0) + (g ? g.score : 0),
        bestRank: Math.min(b ? b.bestRank : 9999, g ? g.bestRank : 9999),
        lean: b && g ? 'both' : (b ? 'boy' : 'girl'),
      });
    }
    combined.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return combined.slice(0, size).map(({ name, bestRank, lean }, seed) => ({ name, bestRank, lean, seed }));
  }

  /* ---- Pairing & Elo ---- */

  function pairKey(a, b) {
    return [a, b].sort().join('|');
  }

  function pickWeighted(list, progress) {
    // Early on, strongly favor top-ranked names; flatten the bias over time.
    const bias = CONFIG.BIAS_START - progress;
    const weights = list.map((_, i) => 1 / Math.pow(i + 1, bias));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let target = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      target -= weights[i];
      if (target <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function nextPair() {
    const ranked = rankings();
    if (ranked.length < 2) return null;
    const progress = Math.min(1, state.history.length / Math.max(1, state.pool.length * 3));
    // Active window grows from the top quarter of the pool to the whole pool.
    const window = Math.min(ranked.length, Math.max(6, Math.round(ranked.length * (CONFIG.WINDOW_START + (CONFIG.WINDOW_END - CONFIG.WINDOW_START) * progress))));
    const active = ranked.slice(0, window);
    const minShown = Math.min(...active.map((r) => r.shown));
    const fresh = active.filter((r) => r.shown <= minShown + CONFIG.FRESH_WINDOW);
    const first = pickWeighted(fresh, progress).name;
    const recent = new Set(state.history.slice(-CONFIG.RECENT_HISTORY).map((h) => pairKey(h.left, h.right)));
    // Second pick stays close in current Elo so matchups track rank changes.
    const second = active
      .filter((r) => r.name !== first && !recent.has(pairKey(first, r.name)))
      .sort((a, b) => (a.shown - b.shown) * CONFIG.ELO_DISTANCE_WEIGHT + Math.abs(a.elo - resultFor(first).elo) - Math.abs(b.elo - resultFor(first).elo))[0]
      || ranked.find((r) => r.name !== first);
    resultFor(first).shown += 1;
    resultFor(second.name).shown += 1;
    return [first, second.name];
  }

  function recordChoice(winner, loser) {
    const a = resultFor(winner);
    const b = resultFor(loser);
    const beforeLeft = { ...a };
    const beforeRight = { ...b };
    const expected = 1 / (1 + Math.pow(10, (b.elo - a.elo) / CONFIG.ELO_DIVISOR));
    const delta = Math.round(CONFIG.ELO_K * (1 - expected));
    a.elo += delta;
    b.elo -= delta;
    a.wins += 1;
    b.losses += 1;
    a.seen += 1;
    b.seen += 1;
    a.streak += 1;
    b.streak = 0;
    a.bestStreak = Math.max(a.bestStreak, a.streak);
    state.history.push({ left: state.currentPair[0], right: state.currentPair[1], winner, beforeLeft, beforeRight });
  }

  function undo() {
    const last = state.history.pop();
    if (!last) return;
    const inPool = (name) => state.pool.some((p) => p.name === name);
    if (inPool(last.left) && state.results[last.left]) Object.assign(state.results[last.left], last.beforeLeft);
    if (inPool(last.right) && state.results[last.right]) Object.assign(state.results[last.right], last.beforeRight);
    state.currentPair = (inPool(last.left) && inPool(last.right)) ? [last.left, last.right] : null;
    showPair();
    saveSession();
    focusCompare();
  }

  function excludeName(side) {
    if (state.view !== 'compare' || !state.currentPair || state.pool.length < 2) return;
    const name = side === 'left' ? state.currentPair[0] : state.currentPair[1];
    const entry = state.pool.find((p) => p.name === name);
    if (!entry) return;
    state.pool = state.pool.filter((p) => p.name !== name);
    state.excluded.push(entry);
    state.currentPair = null;
    showPair();
    saveSession();
    focusCompare();
    if (state.pool.length >= 2) notice(`${entry.name} removed from the pool.`, true);
  }

  function skipPair() {
    if (state.view !== 'compare' || !state.currentPair) return;
    resultFor(state.currentPair[0]).shown = Math.max(0, resultFor(state.currentPair[0]).shown - 1);
    resultFor(state.currentPair[1]).shown = Math.max(0, resultFor(state.currentPair[1]).shown - 1);
    state.currentPair = null;
    showPair();
    saveSession();
    focusCompare();
    notice('Matchup skipped.', true);
  }

  function restoreName(name) {
    const entry = state.excluded.find((p) => p.name === name);
    if (!entry) return;
    state.excluded = state.excluded.filter((p) => p.name !== name);
    state.pool.push(entry);
    ui.analyticsBack.hidden = state.view !== 'analytics' || state.pool.length < 2;
    saveSession();
    renderStats();
    notice('');
  }

  function focusCompare() {
    if (state.view === 'compare') ui.compare.focus();
  }

  const modalNotice = (text) => showNotice(ui.addNotice, 'modal', text, true);

  function currentEditablePool() {
    return state.view === 'confirm' ? state.confirmPool : state.pool;
  }

  function appendNames(entries, skipExcluded = true) {
    const pool = currentEditablePool();
    const seen = new Set(pool.map((p) => p.name.toLowerCase()));
    if (skipExcluded && state.view !== 'confirm') {
      for (const p of state.excluded) seen.add(p.name.toLowerCase());
    }
    const base = pool.length;
    let added = 0;
    for (const entry of entries) {
      const key = entry.name.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      pool.push({ ...entry, seed: base + added });
      added++;
    }
    if (added) {
      if (state.view === 'confirm') renderConfirm();
      else {
        state.currentPair = null;
        saveSession();
        showPair();
        if (state.view === 'analytics' && state.analyticsTab === 'pool') renderPoolTab();
      }
    }
    return added;
  }

  function addRankedNames() {
    const setup = state.view === 'confirm' && state.confirmSetup ? state.confirmSetup : state;
    const start = Math.max(CONFIG.SSA_MIN_YEAR, Math.min(CONFIG.SSA_MAX_YEAR, Number(ui.addStart.value) || setup.startYear));
    const end = Math.max(start, Math.min(CONFIG.SSA_MAX_YEAR, Number(ui.addEnd.value) || setup.endYear));
    const count = Number(ui.addCount.value) || CONFIG.DEFAULT_POOL_SIZE;
    ui.addYears.disabled = true;
    ui.addYears.textContent = 'Loading…';
    loadData(start, end)
      .then((data) => {
        if (ui.addModal.hidden) return;
        const added = appendNames(buildPool(data, setup.gender, count));
        modalNotice(added ? `Added ${added} ranked name${added === 1 ? '' : 's'} from ${start}–${end}.` : 'No new ranked names to add.');
      })
      .catch(() => { if (!ui.addModal.hidden) modalNotice(`Could not fetch ${start}–${end}. Try a smaller range or add typed names.`); })
      .finally(() => {
        ui.addYears.disabled = false;
        ui.addYears.textContent = 'Add ranked names';
      });
  }

  function addTypedNames() {
    const raw = ui.addCustom.value;
    const parts = raw.split(/[\n,]+/).map((s) => s.trim().replace(/\s+/g, ' ').slice(0, CONFIG.NAME_MAX_LEN));
    const valid = parts.filter((name) => /^[\p{L}][\p{L}\s'’-]*$/u.test(name));
    const gender = state.view === 'confirm' && state.confirmSetup ? state.confirmSetup.gender : state.gender;
    const added = appendNames(valid.map((name) => ({ name, bestRank: null, lean: gender === 'all' ? 'both' : gender })), false);
    if (added) {
      ui.addCustom.value = '';
      modalNotice(`Added ${added} custom name${added === 1 ? '' : 's'}.`);
    } else {
      modalNotice('No new names found — use letters separated by commas or new lines.');
    }
  }

  function setAppInert(value) {
    const app = document.querySelector('.bn-app');
    if (app) app.inert = value;
  }

  let addModalOpener = null;
  function openAddModal(opener) {
    addModalOpener = opener || ui.addBtn;
    modalNotice('');
    const setup = state.view === 'confirm' && state.confirmSetup ? state.confirmSetup : state;
    ui.addStart.value = String(setup.startYear);
    ui.addEnd.value = String(setup.endYear);
    ui.addModal.hidden = false;
    setAppInert(true);
    ui.addStart.focus();
  }

  function closeAddModal() {
    clearTimeout(noticeTimers.modal);
    ui.addModal.hidden = true;
    setAppInert(false);
    if (addModalOpener && !addModalOpener.hidden) addModalOpener.focus();
    else focusCompare();
  }

  function rankings() {
    return state.pool
      .map((p) => ({ ...p, ...(state.results[p.name] || { elo: CONFIG.ELO_START, wins: 0, losses: 0, seen: 0, shown: 0, streak: 0, bestStreak: 0 }) }))
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins || (a.seed ?? 0) - (b.seed ?? 0) || a.name.localeCompare(b.name));
  }

  function renderPoolRows(listEl, entries, lastName, onDelete) {
    listEl.replaceChildren();
    for (const entry of entries) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'bn-pool-name';
      name.textContent = lastName ? `${entry.name} ${lastName}` : entry.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'bn-icon-btn';
      remove.title = 'Remove from pool';
      remove.setAttribute('aria-label', `Remove ${entry.name} from pool`);
      remove.textContent = '×';
      remove.addEventListener('click', () => onDelete(entry.name));
      li.append(name, remove);
      listEl.append(li);
    }
  }

  function removePoolName(name) {
    if (state.view === 'confirm') {
      state.confirmPool = state.confirmPool.filter((p) => p.name !== name);
      renderConfirm();
      return;
    }
    const entry = state.pool.find((p) => p.name === name);
    if (!entry) return;
    state.pool = state.pool.filter((p) => p.name !== name);
    state.excluded.push(entry);
    state.currentPair = null;
    ui.analyticsBack.hidden = state.view !== 'analytics' || state.pool.length < 2;
    saveSession();
    showPair();
    renderPoolTab();
    if (state.pool.length >= 2) notice(`${name} removed from the pool.`, true);
  }

  function renderPoolTab() {
    ui.poolCount.textContent = `(${state.pool.length})`;
    renderPoolRows(ui.poolList, state.pool, state.lastName, removePoolName);
  }

  function renderConfirm() {
    const s = state.confirmSetup;
    ui.confirmSummary.textContent = s
      ? `${genderLabel(s.gender)} · ${s.startYear}–${s.endYear} · ${state.confirmPool.length} names${s.lastName ? ` · ${s.lastName}` : ''}. Remove or add names before starting.`
      : '';
    renderPoolRows(ui.confirmList, state.confirmPool, s ? s.lastName : '', removePoolName);
  }

  /* ---- Views & rendering ---- */

  function showView(view) {
    state.view = view;
    ui.setup.hidden = view !== 'setup';
    ui.confirm.hidden = view !== 'confirm';
    ui.compare.hidden = view !== 'compare';
    ui.analytics.hidden = view !== 'analytics';
    ui.setupBtn.hidden = view === 'setup';
    ui.analyticsBack.hidden = view !== 'analytics' || state.pool.length < 2;
    ui.addModal.hidden = true;
    setAppInert(false);
    ui.subtitle.textContent = view === 'compare'
      ? `${genderLabel(state.gender)} · ${state.startYear}–${state.endYear} · ${state.pool.length} names`
      : view === 'analytics'
        ? 'Power rankings, stats, and share codes.'
        : view === 'confirm'
          ? 'Review your starting pool before comparing.'
          : 'Two names at a time. Pick your favorite.';
    if (view === 'analytics') showTab(state.analyticsTab);
    if (view === 'confirm') renderConfirm();
    if (view === 'compare') showPair();
    if (view === 'setup') updateResumeButton();
    else if (view !== 'confirm' && view !== 'analytics' && state.pool.length) saveSession();
  }

  function showTab(tab) {
    state.analyticsTab = tab;
    for (const button of ui.tabs) {
      const selected = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    for (const [name, panel] of Object.entries(ui.panels)) {
      panel.hidden = name !== tab;
    }
    if (tab === 'rankings') renderRankings();
    if (tab === 'stats') renderStats();
    if (tab === 'pool') renderPoolTab();
    if (tab === 'share') renderShare();
    if (state.pool.length) saveSession();
  }

  function showPair() {
    if (state.pool.length < 2) {
      state.currentPair = null;
      ui.leftName.textContent = 'No names left';
      ui.rightName.textContent = '';
      ui.leftMeta.textContent = '';
      ui.rightMeta.textContent = '';
      ui.leader.textContent = 'Restore excluded names or start over';
      ui.undo.disabled = state.history.length === 0;
      ui.leftX.disabled = ui.rightX.disabled = true;
      notice('You excluded too many names. Restore them in Analytics → Stats, or start over.');
      return;
    }
    if (ui.leader.textContent === 'Restore excluded names or start over') notice('');
    if (!state.currentPair) state.currentPair = nextPair();
    const [left, right] = state.currentPair;
    ui.leftName.textContent = fullName(left);
    ui.rightName.textContent = fullName(right);
    ui.leftX.setAttribute('aria-label', `Exclude ${left} from the pool`);
    ui.rightX.setAttribute('aria-label', `Exclude ${right} from the pool`);
    ui.leftX.disabled = ui.rightX.disabled = false;
    const meta = (name) => {
      const info = state.pool.find((p) => p.name === name);
      return state.gender === 'all' && info && info.lean !== 'both' ? info.lean : '';
    };
    ui.leftMeta.textContent = meta(left);
    ui.rightMeta.textContent = meta(right);
    const done = state.history.length;
    const top = rankings()[0];
    ui.leader.textContent = top && top.seen ? `Leader: ${top.name} (${top.elo})` : 'Leader: —';
    ui.undo.disabled = done === 0;
  }

  function choose(side) {
    if (state.view !== 'compare' || !state.currentPair) return;
    const winner = side === 'left' ? state.currentPair[0] : state.currentPair[1];
    const loser = side === 'left' ? state.currentPair[1] : state.currentPair[0];
    recordChoice(winner, loser);
    state.currentPair = null;
    showPair();
    saveSession();
    focusCompare();
  }

  function renderRankings() {
    const ranked = rankings();
    const compared = ranked.filter((r) => r.seen > 0);
    ui.rankMeta.textContent = `${state.history.length} comparisons · ${compared.length} names seen${compared.length > CONFIG.RANKINGS_TOP ? ` (top ${CONFIG.RANKINGS_TOP})` : ''}`;
    ui.rankList.replaceChildren();
    compared.slice(0, CONFIG.RANKINGS_TOP).forEach((r, i) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'bn-rank-num';
      num.textContent = `#${i + 1}`;
      const name = document.createElement('span');
      name.className = 'bn-rank-name';
      name.textContent = fullName(r.name) + (state.gender === 'all' && r.lean !== 'both' ? ` (${r.lean})` : '');
      const score = document.createElement('span');
      score.className = 'bn-rank-score';
      score.textContent = `${r.elo} · ${r.wins}-${r.losses}`;
      li.append(num, name, score);
      ui.rankList.append(li);
    });
  }

  function statCard(value, label) {
    const box = document.createElement('div');
    box.className = 'bn-stat';
    const v = document.createElement('span');
    v.className = 'bn-stat-value';
    v.textContent = String(value);
    const l = document.createElement('span');
    l.className = 'bn-stat-label';
    l.textContent = label;
    box.append(v, l);
    return box;
  }

  function renderStats() {
    const ranked = rankings();
    const seen = ranked.filter((r) => r.seen > 0);
    const top = seen.slice(0, CONFIG.STATS_TOP);
    const n = top.length;
    const bestStreak = Math.max(0, ...seen.map((r) => r.bestStreak || 0));
    const initials = {};
    let boyLean = 0;
    let girlLean = 0;
    for (const r of top) {
      const letter = (r.name[0] || '?').toUpperCase();
      initials[letter] = (initials[letter] || 0) + 1;
      if (r.lean === 'boy') boyLean += 1;
      if (r.lean === 'girl') girlLean += 1;
    }
    const initialTop = Object.entries(initials).sort((a, b) => b[1] - a[1])[0];
    const appearances = {};
    const winners = new Set();
    let rankedPairs = 0;
    let upsets = 0;
    for (const h of state.history) {
      appearances[h.left] = (appearances[h.left] || 0) + 1;
      appearances[h.right] = (appearances[h.right] || 0) + 1;
      winners.add(h.winner);
      const loser = h.winner === h.left ? h.right : h.left;
      const wRank = poolEntry(h.winner)?.bestRank;
      const lRank = poolEntry(loser)?.bestRank;
      if (typeof wRank === 'number' && typeof lRank === 'number') {
        rankedPairs++;
        if (wRank > lRank) upsets++;
      }
    }
    const mostCompared = Object.entries(appearances).sort((a, b) => b[1] - a[1])[0];
    ui.stats.replaceChildren(
      statCard(state.history.length, 'Comparisons'),
      statCard(seen.length, 'Names seen'),
      statCard(winners.size, 'Unique winners'),
      statCard(bestStreak, 'Best streak'),
      statCard(initialTop ? `${initialTop[0]} (${initialTop[1]})` : '—', 'Top initial'),
      statCard(n ? `${boyLean}B / ${girlLean}G` : '—', `Top-${n || CONFIG.STATS_TOP} lean`),
      statCard(rankedPairs ? `${Math.round((upsets / rankedPairs) * 100)}%` : '—', 'SSA upset rate'),
      statCard(mostCompared ? `${mostCompared[0]} (${mostCompared[1]})` : '—', 'Most compared')
    );

    ui.closeList.replaceChildren();
    const matches = state.history.map((h) => {
      const loser = h.winner === h.left ? h.right : h.left;
      const wRank = poolEntry(h.winner)?.bestRank;
      const lRank = poolEntry(loser)?.bestRank;
      return {
        winner: h.winner, loser, wRank, lRank,
        upsetGap: typeof wRank === 'number' && typeof lRank === 'number' ? wRank - lRank : 0,
        eloGap: Math.abs(h.beforeLeft.elo - h.beforeRight.elo),
      };
    });
    const upsetMatches = matches.filter((m) => m.upsetGap > 0).sort((a, b) => b.upsetGap - a.upsetGap).slice(0, 5);
    const mode = upsetMatches.length ? 'upsets'
      : matches.some((m) => m.eloGap > 0) ? 'elo' : 'recent';
    ui.matchupHeading.textContent = mode === 'upsets' ? 'Biggest upsets'
      : mode === 'elo' ? 'Biggest Elo swings' : 'Recent matchups';
    const rows = mode === 'upsets' ? upsetMatches
      : mode === 'elo' ? matches.slice().sort((a, b) => b.eloGap - a.eloGap).slice(0, 5)
      : matches.slice(-5).reverse();
    for (const m of rows) {
      const li = document.createElement('li');
      const detail = mode === 'elo' ? ` (Elo gap ${m.eloGap})`
        : typeof m.wRank === 'number' && typeof m.lRank === 'number' ? ` (SSA #${m.wRank} vs #${m.lRank})` : '';
      li.textContent = `${m.winner} beat ${m.loser}${detail}`;
      ui.closeList.append(li);
    }
    if (rows.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'Compare a few names to see notable matchups.';
      ui.closeList.append(li);
    }
    ui.excludedWrap.hidden = state.excluded.length === 0;
    ui.excludedCount.textContent = `(${state.excluded.length})`;
    ui.excludedList.replaceChildren();
    for (const entry of state.excluded) {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = fullName(entry.name);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bn-restore';
      button.textContent = 'Restore';
      button.setAttribute('aria-label', `Restore ${entry.name} to the pool`);
      button.addEventListener('click', () => restoreName(entry.name));
      li.append(label, button);
      ui.excludedList.append(li);
    }
  }

  /* ---- Share codes ---- */

  function topCompared() {
    return rankings().filter((r) => r.seen > 0).slice(0, CONFIG.SHARE_TOP);
  }

  function encodeCode() {
    const payload = {
      v: 1, g: state.gender, l: state.lastName, c: state.history.length,
      r: topCompared().map((r) => r.name),
    };
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeCode(code) {
    const clean = String(code || '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]+$/.test(clean) || clean.length < CONFIG.SHARE_CODE_MIN || clean.length > CONFIG.SHARE_CODE_MAX) {
      throw new Error('Invalid share code');
    }
    const base64 = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - clean.length % 4) % 4);
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || data.v !== 1 || !['boy', 'girl', 'all'].includes(data.g) || !Array.isArray(data.r)) {
      throw new Error('Unsupported share code');
    }
    return {
      gender: data.g,
      lastName: String(data.l || '').slice(0, CONFIG.NAME_MAX_LEN),
      comparisons: Math.max(0, Math.floor(Number(data.c) || 0)),
      names: data.r.slice(0, CONFIG.SHARE_TOP).filter((n) => typeof n === 'string').map((n) => n.slice(0, CONFIG.NAME_MAX_LEN)),
    };
  }

  function compareWith(other) {
    ui.otherResults.replaceChildren();
    const box = document.createElement('div');
    box.className = 'bn-other';
    const title = document.createElement('h4');
    title.className = 'bn-section-title';
    title.textContent = `Their results · ${genderLabel(other.gender)} · ${other.comparisons} comparisons`;
    box.append(title);

    const mine = topCompared().map((r) => r.name);
    const theirs = other.names;
    const shared = mine.filter((n) => theirs.includes(n));
    const limit = Math.min(CONFIG.STATS_TOP, mine.length, theirs.length);
    const topMine = mine.slice(0, limit);
    const topTheirs = theirs.slice(0, limit);
    const overlap = topMine.filter((n) => topTheirs.includes(n)).length;
    const union = new Set([...topMine, ...topTheirs]).size;
    const top3Limit = Math.min(3, limit);
    const top3Overlap = topMine.slice(0, top3Limit).filter((n) => topTheirs.slice(0, top3Limit).includes(n)).length;

    const stats = document.createElement('div');
    stats.className = 'bn-stats';
    stats.append(
      statCard(limit ? `${overlap}/${limit}` : '—', `Top-${limit || CONFIG.STATS_TOP} agreement`),
      statCard(top3Limit ? `${top3Overlap}/${top3Limit}` : '—', 'Top-3 agreement'),
      statCard(union ? `${Math.round((overlap / union) * 100)}%` : '—', 'Taste overlap'),
      statCard(shared.length, 'Shared favorites'),
      statCard(topMine[0] || '—', 'Your #1'),
      statCard(topTheirs[0] || '—', 'Their #1')
    );
    box.append(stats);

    const duo = document.createElement('div');
    duo.className = 'bn-duo';
    for (const [label, list, suffix] of [
      ['Your top 5', topMine, state.lastName],
      ['Their top 5', topTheirs, other.lastName],
    ]) {
      const col = document.createElement('div');
      const h = document.createElement('h4');
      h.textContent = label;
      const ol = document.createElement('ol');
      for (const name of list) {
        const li = document.createElement('li');
        li.textContent = suffix ? `${name} ${suffix}` : name;
        ol.append(li);
      }
      col.append(h, ol);
      duo.append(col);
    }
    box.append(duo);

    const sharedNote = document.createElement('p');
    sharedNote.className = 'bn-help';
    sharedNote.textContent = shared.length
      ? `You both love: ${shared.slice(0, 8).join(', ')}.`
      : `No shared favorites across the top ${Math.min(CONFIG.SHARE_TOP, mine.length, theirs.length)} — very different taste!`;
    box.append(sharedNote);
    ui.otherResults.append(box);
    ui.otherResults.hidden = false;
  }

  function renderShare() {
    const code = state.history.length ? encodeCode() : '';
    ui.shareCode.value = code;
    ui.copy.disabled = !code;
    ui.copyLink.disabled = !code;
    if (state.other) compareWith(state.other);
  }

  const copyResetTimers = new WeakMap();
  async function copyText(text, button) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (_) { /* fallback below */ }
    if (!ok) {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      document.body.append(tmp);
      tmp.select();
      try { ok = document.execCommand('copy'); } catch (_) {}
      tmp.remove();
      if (!ok) {
        const target = button === ui.copy ? ui.shareCode : null;
        if (target && target.select) { target.focus(); target.select(); }
      }
    }
    if (!button.dataset.originalLabel) button.dataset.originalLabel = button.textContent;
    button.textContent = ok ? 'Copied' : 'Select & copy manually';
    if (!ok && ui.manualLink) {
      ui.manualLink.textContent = text;
      ui.manualLink.hidden = false;
    }
    clearTimeout(copyResetTimers.get(button));
    copyResetTimers.set(button, setTimeout(() => { button.textContent = button.dataset.originalLabel; }, CONFIG.COPY_RESET_MS));
  }

  /* ---- Session persistence ---- */

  function savedSession() {
    const saved = readJson(CONFIG.SESSION_KEY);
    return saved && Array.isArray(saved.pool) && saved.pool.length && Array.isArray(saved.history) ? saved : null;
  }

  function updateResumeButton() {
    ui.resumeSession.hidden = !savedSession();
  }

  function saveSession() {
    writeJson(CONFIG.SESSION_KEY, {
      view: state.view, analyticsTab: state.analyticsTab,
      gender: state.gender, lastName: state.lastName,
      startYear: state.startYear, endYear: state.endYear, poolSize: state.poolSize,
      pool: state.pool, results: state.results, history: state.history, excluded: state.excluded,
      currentPair: state.currentPair, offline: state.offline,
      other: state.other ? { gender: state.other.gender, lastName: state.other.lastName, comparisons: state.other.comparisons, names: state.other.names } : null,
    });
  }

  function restoreSession() {
    const saved = readJson(CONFIG.SESSION_KEY);
    if (!saved || !Array.isArray(saved.pool) || !saved.pool.length || !Array.isArray(saved.history)) return false;
    saved.pool.forEach((p, i) => { if (typeof p.seed !== 'number') p.seed = i; });
    Object.assign(state, {
      gender: ['boy', 'girl', 'all'].includes(saved.gender) ? saved.gender : 'boy',
      lastName: String(saved.lastName || '').slice(0, CONFIG.NAME_MAX_LEN),
      startYear: Number(saved.startYear) || CONFIG.DEFAULT_START_YEAR,
      endYear: Number(saved.endYear) || CONFIG.DEFAULT_END_YEAR,
      poolSize: Number(saved.poolSize) || CONFIG.DEFAULT_POOL_SIZE,
      pool: saved.pool, results: saved.results || {}, history: saved.history,
      excluded: Array.isArray(saved.excluded) ? saved.excluded : [],
      currentPair: saved.currentPair || null,
      offline: Boolean(saved.offline),
      other: saved.other && Array.isArray(saved.other.names) ? saved.other : null,
    });
    const radio = document.querySelector(`input[name="gender"][value="${state.gender}"]`);
    if (radio) radio.checked = true;
    ui.last.value = state.lastName;
    ui.startYear.value = String(state.startYear);
    ui.endYear.value = String(state.endYear);
    ui.pool.value = String(state.poolSize);
    showView(saved.view === 'analytics' ? 'analytics' : 'compare');
    showTab(['rankings', 'stats', 'pool', 'share'].includes(saved.analyticsTab) ? saved.analyticsTab : 'rankings');
    if (state.offline) notice('Using the built-in sample list (live data was unavailable).');
    return true;
  }

  /* ---- Setup & events ---- */

  function readSetup() {
    const radio = ui.gender();
    const start = Math.max(CONFIG.SSA_MIN_YEAR, Math.min(CONFIG.SSA_MAX_YEAR, Number(ui.startYear.value) || CONFIG.DEFAULT_START_YEAR));
    const end = Math.max(start, Math.min(CONFIG.SSA_MAX_YEAR, Number(ui.endYear.value) || CONFIG.DEFAULT_END_YEAR));
    return {
      gender: radio ? radio.value : 'boy',
      lastName: ui.last.value.trim().slice(0, CONFIG.NAME_MAX_LEN),
      startYear: start,
      endYear: end,
      poolSize: Number(ui.pool.value) || CONFIG.DEFAULT_POOL_SIZE,
    };
  }

  async function startComparison() {
    const setup = readSetup();
    notice('');
    ui.start.disabled = true;
    ui.start.textContent = 'Loading names…';
    try {
      const data = await loadData(setup.startYear, setup.endYear);
      state.confirmPool = buildPool(data, setup.gender, setup.poolSize);
      state.offline = false;
    } catch (err) {
      const data = fallbackData();
      state.confirmPool = buildPool(data, setup.gender, Math.min(setup.poolSize, data.boys.length + data.girls.length));
      state.offline = true;
    }
    ui.start.disabled = false;
    ui.start.textContent = 'Start comparing';
    state.confirmSetup = setup;
    showView('confirm');
    if (state.offline) notice('Live rankings unavailable — using the built-in sample list.');
  }

  function confirmStartSession() {
    if (!state.confirmSetup || state.confirmPool.length < 2) return;
    Object.assign(state, state.confirmSetup, {
      pool: state.confirmPool, results: {}, history: [], excluded: [],
      currentPair: null, other: null,
    });
    state.confirmPool = [];
    state.confirmSetup = null;
    ui.otherResults.hidden = true;
    showView('compare');
    saveSession();
  }

  function loadSharedCode(code, successMessage) {
    try {
      state.other = decodeCode(code);
      if (state.view !== 'analytics') showView('analytics');
      showTab('share');
      notice(successMessage || '', Boolean(successMessage));
    } catch (err) {
      notice(err.message || 'That share code could not be read.', true);
    }
  }

  function bindEvents() {
    ui.last.addEventListener('input', () => {
      const name = ui.last.value.trim();
      ui.preview.textContent = `Preview: ${name ? 'First ' + name : 'First Last'}`;
    });
    ui.start.addEventListener('click', startComparison);
    ui.confirmStart.addEventListener('click', confirmStartSession);
    ui.confirmBack.addEventListener('click', () => showView('setup'));
    ui.confirmAdd.addEventListener('click', () => openAddModal(ui.confirmAdd));
    ui.poolAdd.addEventListener('click', () => openAddModal(ui.poolAdd));
    ui.resumeSession.addEventListener('click', () => restoreSession());
    ui.loadCode.addEventListener('click', () => {
      ui.codeBox.open = true;
      ui.codeInput.focus();
    });
    ui.codeApply.addEventListener('click', () => loadSharedCode(ui.codeInput.value, 'Loaded a friend’s results.'));
    ui.left.addEventListener('click', () => choose('left'));
    ui.right.addEventListener('click', () => choose('right'));
    ui.leftX.addEventListener('click', () => excludeName('left'));
    ui.rightX.addEventListener('click', () => excludeName('right'));
    ui.skip.addEventListener('click', skipPair);
    ui.undo.addEventListener('click', undo);
    ui.finish.addEventListener('click', () => { showView('analytics'); showTab('rankings'); });
    ui.setupBtn.addEventListener('click', () => showView('setup'));
    ui.analyticsBack.addEventListener('click', () => showView('compare'));
    for (const tab of ui.tabs) {
      tab.addEventListener('click', () => showTab(tab.dataset.tab));
      tab.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const i = ui.tabs.indexOf(tab);
        const next = ui.tabs[(i + (event.key === 'ArrowRight' ? 1 : -1) + ui.tabs.length) % ui.tabs.length];
        showTab(next.dataset.tab);
        next.focus();
      });
    }
    ui.copy.addEventListener('click', () => copyText(ui.shareCode.value, ui.copy));
    ui.copyLink.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('code', ui.shareCode.value);
      copyText(url.toString(), ui.copyLink);
    });
    ui.compareCode.addEventListener('click', () => loadSharedCode(ui.otherCode.value));
    ui.addBtn.addEventListener('click', () => openAddModal(ui.addBtn));
    ui.addClose.addEventListener('click', closeAddModal);
    ui.addModal.addEventListener('click', (event) => { if (event.target === ui.addModal) closeAddModal(); });
    ui.addYears.addEventListener('click', addRankedNames);
    ui.addTyped.addEventListener('click', addTypedNames);

    window.addEventListener('keydown', (event) => {
      if (!ui.addModal.hidden) {
        if (event.key === 'Escape') { event.preventDefault(); closeAddModal(); return; }
        if (event.key === 'Tab') {
          const focusable = Array.from(ui.addModal.querySelectorAll('button:not([disabled]), input, select, textarea'))
            .filter((el) => !el.hidden);
          if (focusable.length) {
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }
        }
        return;
      }
      if (state.view !== 'compare' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target && target.closest && target.closest('input, textarea, select, button, summary, a, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase();
      if (key === 'arrowleft' || key === '1') { event.preventDefault(); choose('left'); }
      else if (key === 'arrowright' || key === '2') { event.preventDefault(); choose('right'); }
      else if (key === 'u') { event.preventDefault(); undo(); }
      else if (key === 's') { event.preventDefault(); skipPair(); }
      else if (key === 'a') { event.preventDefault(); showView('analytics'); showTab('rankings'); }
    });
  }

  function syncConfigToMarkup() {
    for (const input of [ui.startYear, ui.endYear, ui.addStart, ui.addEnd]) {
      if (input) {
        input.min = String(CONFIG.SSA_MIN_YEAR);
        input.max = String(CONFIG.SSA_MAX_YEAR);
      }
    }
    if (ui.last) ui.last.maxLength = CONFIG.NAME_MAX_LEN;
    if (ui.addCustom) ui.addCustom.maxLength = CONFIG.NAME_MAX_LEN * 5;
    for (const select of [ui.pool, ui.addCount]) {
      if (!select) continue;
      select.replaceChildren();
      for (const size of CONFIG.POOL_SIZES) {
        const option = document.createElement('option');
        option.value = String(size);
        option.textContent = String(size);
        option.selected = size === CONFIG.DEFAULT_POOL_SIZE;
        select.append(option);
      }
    }
  }

  syncConfigToMarkup();
  bindEvents();
  updateResumeButton();
  let sharedCode = '';
  try {
    sharedCode = new URL(window.location.href).searchParams.get('code') || '';
  } catch (_) { /* ignore malformed URL */ }
  restoreSession();
  if (sharedCode) {
    loadSharedCode(sharedCode, 'Loaded a friend’s results. Start your own comparison anytime.');
  }
})();
