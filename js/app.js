/* PWA Atlas — application shell, router, capability library, scanner and sheet. */

import {
  $, $$, esc, icon, toast, installed, displayMode, isIOS, iosVersion,
  copyText, sleep, fmtNum, debounce
} from './lib.js';
import {
  CATEGORIES, CAPABILITIES, CAP_BY_ID, CATEGORY_BY_ID, evaluate, evaluateAll,
  scoreOf, countsOf, iosLabel, installedNow
} from './registry.js';
import { DEMOS, demoCount } from './demos.js';

const state = {
  view: 'overview',
  baseView: 'overview',
  hasRendered: false,
  results: new Map(),
  query: '',
  filter: 'all',
  category: 'all',
  scan: { running: false, done: false, results: [], token: 0 },
  cleanup: null,
  deferredPrompt: null,
  revealObserver: null,
  sheetOpen: false,
  lockCount: 0,
  themeMode: (() => { try { return localStorage.getItem('atlas-theme') || 'system'; } catch (_) { return 'system'; } })()
};

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* --------------------------------------------------------------------------
   Derived data
   -------------------------------------------------------------------------- */

const refreshResults = () => {
  state.results = new Map(evaluateAll().map((entry) => [entry.cap.id, entry]));
};

const resultFor = (id) => state.results.get(id) || evaluate(CAP_BY_ID[id]);
const countValues = (results = state.results) => countsOf(results instanceof Map ? [...results.values()] : results);
const scoreValues = (results = state.results) => scoreOf(results instanceof Map ? [...results.values()] : results);

const categoriesWithStats = () => CATEGORIES.map((category) => {
  const caps = CAPABILITIES.filter((cap) => cap.cat === category.id);
  const entries = caps.map((cap) => resultFor(cap.id));
  const ok = entries.filter((entry) => entry.state === 'ok').length;
  const partial = entries.filter((entry) => entry.state === 'partial').length;
  return { ...category, total: caps.length, ok, partial, sample: caps.slice(0, 3).map((cap) => cap.name) };
});

const statusPill = (entry) =>
  `<span class="status ${entry.status.className}"><span class="status__dot"></span>${esc(entry.status.label)}</span>`;

const categoryName = (id) => CATEGORY_BY_ID[id]?.name || id;

const requirementLabel = {
  installed: 'Home Screen',
  permission: 'Permission',
  gesture: 'User gesture',
  https: 'HTTPS',
  server: 'Server',
  ios: 'iOS',
  ipad: 'iPad'
};

/* --------------------------------------------------------------------------
   Theme
   -------------------------------------------------------------------------- */

const applyTheme = (mode, persist = true) => {
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  const meta = $('#theme-color-meta');
  if (meta) meta.setAttribute('content', '#07080A');
  if (persist) {
    try {
      if (mode === 'system') localStorage.removeItem('atlas-theme');
      else localStorage.setItem('atlas-theme', mode);
    } catch (_) {}
  }
  state.themeMode = mode;
};

const setTheme = (mode) => applyTheme(mode, true);

/* --------------------------------------------------------------------------
   Routing
   -------------------------------------------------------------------------- */

const parseRoute = () => {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, queryString = ''] = raw.split('?');
  const params = new URLSearchParams(queryString);
  if (path.startsWith('c/')) return { detail: path.slice(2), view: null, params };
  const view = ['overview', 'library', 'scan', 'about'].includes(path) ? path : 'overview';
  return { view, detail: null, params };
};

const updateNav = () => {
  $$('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === state.view;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
};

const renderView = (view, parsed = {}) => {
  state.view = view;
  state.hasRendered = true;
  if (view === 'library') {
    state.category = parsed.params?.get('cat') || state.category || 'all';
  }
  updateNav();
  const main = $('#main');
  let html = '';
  if (view === 'library') html = libraryHTML();
  else if (view === 'scan') html = scanHTML();
  else if (view === 'about') html = aboutHTML();
  else html = overviewHTML();
  main.innerHTML = html;
  bindView(view);
  window.scrollTo(0, 0);
  setupReveal();
};

const navigate = (view) => {
  const target = `#/${view}`;
  if (location.hash === target) {
    handleRoute();
  } else {
    location.hash = target;
  }
};

const handleRoute = () => {
  const route = parseRoute();
  if (route.detail) {
    const cap = CAP_BY_ID[route.detail];
    if (!cap) {
      history.replaceState(null, '', '#/library');
      handleRoute();
      return;
    }
    if (!state.hasRendered) {
      state.baseView = 'library';
      const render = () => renderView('library', { params: new URLSearchParams() });
      if (document.startViewTransition && !reduceMotion()) document.startViewTransition(render);
      else render();
    }
    showSheet(cap);
    return;
  }

  const apply = () => {
    if (state.sheetOpen) closeSheet({ silent: true });
    renderView(route.view, route);
  };

  if (!state.hasRendered) {
    apply();
  } else if (route.view !== state.view) {
    if (document.startViewTransition && !reduceMotion()) document.startViewTransition(apply);
    else apply();
  } else {
    if (state.sheetOpen) closeSheet();
    if (route.view === 'library') {
      const nextCategory = route.params.get('cat') || 'all';
      if (nextCategory !== state.category) {
        state.category = nextCategory;
        const select = $('#category-filter');
        if (select) select.value = nextCategory;
        renderLibraryBody();
      }
    }
  }
  updateNav();
};

/* --------------------------------------------------------------------------
   Overview
   -------------------------------------------------------------------------- */

const RING_R = 88;
const RING_C = 2 * Math.PI * RING_R;

const ringSVG = (score, { id = 'overview', radius = RING_R } = {}) => {
  const c = 2 * Math.PI * radius;
  const offset = c * (1 - score / 100);
  return `<svg viewBox="0 0 220 220" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#E4FF6A"/><stop offset=".55" stop-color="#C6FF3E"/><stop offset="1" stop-color="#67F5DE"/>
      </linearGradient>
    </defs>
    <circle cx="110" cy="110" r="${radius}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="7"/>
    <circle cx="110" cy="110" r="${radius + 10}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1" stroke-dasharray="1 9"/>
    <circle class="ring-value" id="${id}-arc" cx="110" cy="110" r="${radius}" fill="none" stroke="url(#${id}-grad)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>
  </svg>`;
};

const consoleHTML = () => {
  const score = scoreValues();
  const counts = countValues();
  const version = iosVersion();
  return `<div class="console-wrap reveal">
    <div class="console">
      <div class="console__head">
        <span class="console__title"><span class="status__dot"></span>Device signal</span>
        <span class="console__tag">LIVE</span>
      </div>
      <div class="console__ring">
        ${ringSVG(score, { id: 'overview' })}
        <div class="console__ring-center">
          <div class="console__score" data-console-score>${score}<span>%</span></div>
          <div class="console__score-label">iOS capabilities<br>available here</div>
        </div>
      </div>
      <div class="console__grid">
        <div class="console__cell"><span class="console__k">Context</span><span class="console__v console__v--ok">${installed() ? 'Home Screen' : isIOS() ? 'Safari tab' : 'Desktop'}</span></div>
        <div class="console__cell"><span class="console__k">Display mode</span><span class="console__v">${esc(displayMode())}</span></div>
        <div class="console__cell"><span class="console__k">iOS / iPadOS</span><span class="console__v">${version ? esc(version.raw) : isIOS() ? 'not reported' : '—'}</span></div>
        <div class="console__cell"><span class="console__k">Network</span><span class="console__v" data-console-network>${navigator.onLine ? 'online' : 'offline'}</span></div>
        <div class="console__cell"><span class="console__k">Service worker</span><span class="console__v" data-console-sw>${navigator.serviceWorker?.controller ? 'active' : 'installing'}</span></div>
        <div class="console__cell"><span class="console__k">Live checks</span><span class="console__v">${counts.ok} pass · ${counts.partial} partial</span></div>
      </div>
      <div class="console__foot">
        <span>${CAPABILITIES.length} capabilities indexed</span>
        <button type="button" data-rescan>Rescan</button>
      </div>
    </div>
  </div>`;
};

const tickerHTML = () => {
  const items = ['Service Worker', 'Web Push', 'Badging', 'Wake Lock', 'WebGPU', 'AR Quick Look', 'WebAssembly', 'OffscreenCanvas', 'View Transitions', 'Web Share', 'IndexedDB', 'OPFS', 'MediaRecorder', 'Speech', 'Geolocation', 'WebRTC', 'Passkeys', 'Cookie Store'];
  const group = `<div class="ticker__group">${items.map((item) => `<span class="ticker__item">${esc(item)}</span>`).join('')}</div>`;
  return `<div class="ticker" aria-hidden="true"><div class="ticker__track">${group}${group}</div></div>`;
};

const featured = [
  { id: 'offline', span: 'bento-card--lg', viz: '<div class="viz-waves"><i></i><i></i><i></i><i></i></div><div class="viz-grid"></div>', meta: 'Offline first' },
  { id: 'push', span: 'bento-card--md', viz: '<div class="viz-ring"></div><div class="viz-grid"></div>', meta: 'Home Screen only' },
  { id: 'camera', span: 'bento-card--sm', viz: '<div class="viz-orb" style="width:150px;height:150px;right:-24px;top:-34px"></div>', meta: 'Media capture' },
  { id: 'device-motion', span: 'bento-card--sm', viz: '<div class="viz-glyph">◎</div><div class="viz-grid"></div>', meta: 'Sensors' },
  { id: 'ar', span: 'bento-card--sm', viz: '<div class="viz-orb viz-orb--cyan" style="width:150px;height:150px;right:-24px;top:-34px"></div>', meta: 'iOS exclusive' },
  { id: 'webgpu', span: 'bento-card--wide', viz: '<div class="viz-lines"></div><div class="viz-glyph" style="-webkit-text-stroke-color:rgba(216,255,79,.2)">GPU</div>', meta: 'Graphics & compute' }
];

const bentoHTML = () => `<div class="bento">
  ${featured.map((item, index) => {
    const cap = CAP_BY_ID[item.id];
    if (!cap) return '';
    const entry = resultFor(cap.id);
    return `<button class="bento-card ${item.span} reveal" type="button" data-cap="${esc(cap.id)}" style="animation-delay:${index * 40}ms">
      <div class="bento-card__viz">${item.viz}</div>
      <span class="bento-card__arrow">${icon('arrow', 14)}</span>
      <div class="bento-card__meta"><span class="status__dot"></span>${esc(item.meta)}</div>
      <h3>${esc(cap.name)}</h3>
      <p>${esc(cap.tagline)}</p>
    </button>`;
  }).join('')}
</div>`;

const categoriesHTML = () => {
  const stats = categoriesWithStats();
  return `<div class="cat-grid">
    ${stats.map((cat) => `<a class="cat-card reveal" href="#/library?cat=${esc(cat.id)}" data-link>
      <div class="cat-card__top">
        <span class="cat-card__icon">${icon(cat.icon, 19)}</span>
        <div><div class="cat-card__name">${esc(cat.name)}</div><div class="cat-card__desc">${esc(cat.desc)}</div></div>
        <span class="cat-card__count">${cat.ok}/${cat.total}</span>
      </div>
      <div class="cat-card__bar"><span style="width:${cat.total ? (cat.ok / cat.total) * 100 : 0}%"></span></div>
      <div class="cat-card__list">${cat.sample.map((name) => `<span class="cat-card__chip">${esc(name)}</span>`).join('')}</div>
      <div class="cat-card__foot"><span>${cat.partial ? `${cat.partial} partial` : 'Explore field'}</span><span>→</span></div>
    </a>`).join('')}
  </div>`;
};

const timelineHTML = () => `<div class="timeline">
  ${[
    ['iOS 11.3', '<b>Service workers</b> and the Cache API arrive on iPhone. The offline web begins.'],
    ['iOS 16.4', '<b>Web Push, badging and Notification</b> become available to Home Screen web apps.'],
    ['iOS 18.4', '<b>Declarative Web Push</b> can display a notification without booting a service worker.'],
    ['iOS 26', '<b>Every added site opens as a web app</b> by default. WebGPU and SVG icons ship.'],
    ['iOS 27', '<b>Service Worker static routing</b> and screen capture complete the picture.']
  ].map(([year, what]) => `<div class="timeline__row"><div class="timeline__year">${year}</div><div class="timeline__what">${what}</div></div>`).join('')}
</div>`;

const overviewHTML = () => {
  const counts = countValues();
  return `<div class="view">
    <section class="hero">
      <div class="hero__copy">
        <div class="hero__eyebrow"><span class="status__dot"></span><span><b>Live</b> capability field guide</span></div>
        <h1><span class="line">Every PWA</span><span class="line">capability.</span><span class="line line--accent">On iOS.</span></h1>
        <p class="hero__lede">An installable field guide to the web platform on iPhone and iPad. <strong>${CAPABILITIES.length} capabilities mapped</strong>, ${demoCount} runnable demos, and an offline shell you can keep. Nothing faked that can be real.</p>
        <div class="hero__cta">
          <button class="btn btn--accent" type="button" data-go-scan>Run capability scan ${icon('arrow', 16)}</button>
          <button class="btn btn--ghost" type="button" data-open-install>${icon('download', 16)} Add to Home Screen</button>
          <button class="btn btn--ghost" type="button" data-go-library>Browse library</button>
        </div>
        <div class="hero__meta">
          <span><b>${CAPABILITIES.length}</b> capabilities</span>
          <span><b>${demoCount}</b> live demos</span>
          <span><b>11.3 → 27</b> iOS timeline</span>
          <span><b>0</b> trackers</span>
        </div>
      </div>
      ${consoleHTML()}
    </section>

    ${tickerHTML()}

    <div class="stats">
      <div class="stat"><div class="stat__num">${CAPABILITIES.length}</div><div class="stat__label">capabilities indexed</div></div>
      <div class="stat"><div class="stat__num">${demoCount}</div><div class="stat__label">runnable demos</div></div>
      <div class="stat"><div class="stat__num">${CATEGORIES.length}</div><div class="stat__label">platform fields</div></div>
      <div class="stat"><div class="stat__num"><span>${counts.ok}</span></div><div class="stat__label">available in this context</div></div>
    </div>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text">
          <span class="eyebrow">Featured fields</span>
          <h2 class="section-title">The capabilities people ask about.</h2>
          <p class="section-sub">Push notifications, camera, motion, AR and GPU compute — all running here, in the same web app.</p>
        </div>
        <button class="section-link" type="button" data-go-library>All capabilities ${icon('arrow', 13)}</button>
      </div>
      ${bentoHTML()}
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text">
          <span class="eyebrow">The complete map</span>
          <h2 class="section-title">${CATEGORIES.length} fields. ${CAPABILITIES.length} capabilities.</h2>
          <p class="section-sub">Every entry has an MDN compatibility record, a live runtime probe, and a note about what iOS actually does.</p>
        </div>
        <button class="section-link" type="button" data-go-library>Open the library ${icon('arrow', 13)}</button>
      </div>
      ${categoriesHTML()}
    </section>

    <section class="section section--tight">
      <div class="hosting-card reveal">
        <div>
          <span class="eyebrow">Built for the Home Screen</span>
          <h3>One tap away from native behaviour.</h3>
          <p>Installing on iOS unlocks push, badging, a fixed wake lock and its own storage container. The atlas is designed edge-to-edge with safe-area layout and a launch screen for the very first frame.</p>
          <div class="demo__row" style="margin-top:12px">
            <button class="btn btn--accent btn--sm" type="button" data-open-install>How to install ${icon('arrow', 14)}</button>
            <button class="btn btn--ghost btn--sm" type="button" data-go-scan>Run the scan</button>
          </div>
        </div>
        <div class="hosting-card__stat"><b>${installed() ? 'YES' : 'NO'}</b>Home Screen context</div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text">
          <span class="eyebrow">Platform history</span>
          <h2 class="section-title">What iOS added, release by release.</h2>
        </div>
      </div>
      ${timelineHTML()}
    </section>

    ${footerHTML()}
  </div>`;
};

/* --------------------------------------------------------------------------
   Library
   -------------------------------------------------------------------------- */

const filterMatch = (entry) => {
  if (state.filter === 'all') return true;
  if (state.filter === 'no') return entry.state === 'no' || entry.state === 'not-here';
  return entry.state === state.filter;
};

const searchMatch = (cap, query) => {
  if (!query) return true;
  const haystack = `${cap.name} ${cap.tagline} ${cap.desc} ${categoryName(cap.cat)} ${cap.notes.join(' ')}`.toLowerCase();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const tokens = haystack.split(/[^a-z0-9+]+/).filter(Boolean);
  return words.every((word) => {
    if (word.length <= 2) return tokens.some((token) => token.startsWith(word));
    return haystack.includes(word);
  });
};

const filteredCaps = () => CAPABILITIES.filter((cap) => {
  const entry = resultFor(cap.id);
  if (state.category !== 'all' && cap.cat !== state.category) return false;
  if (!filterMatch(entry)) return false;
  return searchMatch(cap, state.query);
});

const libraryHTML = () => {
  const score = scoreValues();
  const counts = countValues();
  return `<div class="view">
    <section class="library-hero">
      <div>
        <span class="eyebrow">The capability library</span>
        <h1>Everything the web<br>can do on iOS.</h1>
        <p>${CAPABILITIES.length} capabilities, ${demoCount} live demos and the gaps in between. Search by name or feature, then open an entry for a live probe and a runnable demo.</p>
      </div>
      <div class="library-hero__score"><b>${score}%</b><span>available<br>in this context</span></div>
    </section>
    <div class="toolbar" id="library-toolbar">
      <label class="search">
        ${icon('search', 16)}
        <input class="input" type="search" placeholder="Search capabilities, APIs, notes…" data-search value="${esc(state.query)}" autocomplete="off" spellcheck="false">
        <kbd>/</kbd>
      </label>
      <div class="filters" role="group" aria-label="Filter capabilities">
        ${[
          ['all', 'All', 'all'],
          ['ok', 'Available', counts.ok],
          ['partial', 'Partial', counts.partial],
          ['install', 'Home Screen', counts.install],
          ['no', 'Unavailable', counts.no + counts['not-here']]
        ].map(([value, label, count]) => `<button class="chip ${state.filter === value ? 'is-active' : ''}" type="button" data-filter="${value}">${label} <span style="opacity:.55">${count}</span></button>`).join('')}
      </div>
      <select class="select" data-category id="category-filter" aria-label="Filter by category" style="max-width:210px">
        <option value="all">All categories</option>
        ${CATEGORIES.map((cat) => `<option value="${esc(cat.id)}" ${state.category === cat.id ? 'selected' : ''}>${esc(cat.name)}</option>`).join('')}
      </select>
    </div>
    <div class="lib-count" id="lib-count"></div>
    <div id="lib-body"></div>
    ${footerHTML()}
  </div>`;
};

const renderLibraryBody = () => {
  const list = filteredCaps();
  const countHost = $('#lib-count');
  const body = $('#lib-body');
  if (!countHost || !body) return;
  const entries = list.map((cap) => resultFor(cap.id));
  const counts = countValues(entries);
  const shown = list.length;
  countHost.innerHTML = `<span><b>${shown}</b> of ${CAPABILITIES.length} capabilities</span><span>${counts.ok} available · ${counts.partial} partial · ${counts.install} Home Screen</span>`;
  if (!list.length) {
    body.innerHTML = `<div class="empty-state"><strong>No capability matches.</strong><p>Try a broader search or clear the filters.</p><button class="btn btn--sm btn--ghost" type="button" data-clear-filters>Clear filters</button></div>`;
    $('[data-clear-filters]')?.addEventListener('click', () => {
      state.query = '';
      state.filter = 'all';
      state.category = 'all';
      const search = $('[data-search]');
      if (search) search.value = '';
      history.replaceState(null, '', '#/library');
      $('#category-filter').value = 'all';
      $$('[data-filter]').forEach((button) => button.classList.toggle('is-active', button.dataset.filter === 'all'));
      renderLibraryBody();
    });
    return;
  }
  const grouped = CATEGORIES.map((category) => {
    const caps = list.filter((cap) => cap.cat === category.id);
    if (!caps.length) return '';
    return `<section class="lib-group">
      <div class="lib-group__head">
        <span class="lib-group__icon">${icon(category.icon, 14)}</span>
        <span class="lib-group__name">${esc(category.name)}</span>
        <span class="lib-group__count">${caps.length}</span>
      </div>
      <div class="lib-list">
        ${caps.map((cap) => {
          const entry = resultFor(cap.id);
          return `<button class="cap" type="button" data-cap="${esc(cap.id)}">
            <span class="cap__icon">${icon(cap.icon, 17)}</span>
            <span class="cap__body">
              <span class="cap__name">${esc(cap.name)}</span>
              <span class="cap__tag">${esc(cap.tagline)}</span>
            </span>
            ${statusPill(entry)}
            <span class="cap__chev">${icon('arrow', 13)}</span>
          </button>`;
        }).join('')}
      </div>
    </section>`;
  }).join('');
  body.innerHTML = grouped;
  setupReveal();
};

/* --------------------------------------------------------------------------
   Scan
   -------------------------------------------------------------------------- */

const SCAN_R = 96;
const SCAN_C = 2 * Math.PI * SCAN_R;

const scanRing = (score) => `<svg viewBox="0 0 220 220" aria-hidden="true">
  <defs><linearGradient id="scanGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E4FF6A"/><stop offset=".55" stop-color="#C6FF3E"/><stop offset="1" stop-color="#67F5DE"/></linearGradient></defs>
  <circle class="scan-ring-track" cx="110" cy="110" r="${SCAN_R}" stroke-width="6"/>
  <circle class="scan-ring-value" id="scan-arc" cx="110" cy="110" r="${SCAN_R}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${SCAN_C.toFixed(2)}" stroke-dashoffset="${(SCAN_C * (1 - score / 100)).toFixed(2)}"/>
</svg>`;

const scanSummaryHTML = (counts) => `
  <div class="scan-stat scan-stat--ok"><b>${counts.ok}</b><span>Available</span></div>
  <div class="scan-stat scan-stat--partial"><b>${counts.partial}</b><span>Partial</span></div>
  <div class="scan-stat scan-stat--install"><b>${counts.install}</b><span>Home Screen</span></div>
  <div class="scan-stat scan-stat--no"><b>${counts.no + counts['not-here']}</b><span>Unavailable</span></div>`;

const scanResultsHTML = (results) => {
  if (!results.length) return `<div class="empty-state"><strong>No scan yet.</strong><p>Run the field scan to check every capability on this device.</p></div>`;
  return CATEGORIES.map((category) => {
    const entries = results.filter((entry) => entry.cap.cat === category.id);
    if (!entries.length) return '';
    const ok = entries.filter((entry) => entry.state === 'ok').length;
    return `<section class="scan-group">
      <div class="scan-group__head"><span class="lib-group__icon">${icon(category.icon, 14)}</span>${esc(category.name)}<span class="mono">${ok}/${entries.length} available</span></div>
      ${entries.map((entry) => `<button class="scan-item scan-item--${entry.state === 'ok' ? 'ok' : entry.state === 'partial' ? 'partial' : entry.state === 'install' ? 'install' : 'no'}" type="button" data-cap="${esc(entry.cap.id)}">
        <span class="scan-item__dot"></span>
        <span><span class="scan-item__name">${esc(entry.cap.name)}</span><span class="scan-item__detail">${esc(entry.live.note || iosLabel(entry.cap))}</span></span>
        <span class="status ${entry.status.className}">${esc(entry.status.label)}</span>
      </button>`).join('')}
    </section>`;
  }).join('');
};

const scanHTML = () => {
  const results = state.scan.results;
  const counts = results.length ? countValues(results) : { ok: 0, partial: 0, install: 0, no: 0, 'not-here': 0, unknown: 0 };
  const score = results.length ? scoreValues(results) : 0;
  return `<div class="view">
    <section class="scan-hero">
      <div>
        <span class="eyebrow">Runtime field scan</span>
        <h1>Run the<br>field scan.</h1>
        <p>Every entry is checked against this device, right now. The scan runs locally — no capability data, permissions or identifiers leave the page. Results update the library and the support score.</p>
        <div class="scan-controls">
          <button class="btn btn--accent" type="button" data-run-scan>${state.scan.done ? 'Rescan device' : 'Start scan'} ${icon('bolt', 16)}</button>
          <button class="btn btn--ghost" type="button" data-copy-report>Copy report</button>
        </div>
        <div class="scan-progress"><span id="scan-progress" style="width:${results.length ? 100 : 0}%"></span></div>
        <div class="demo__hint" style="margin-top:8px" id="scan-current" role="status" aria-live="polite">${state.scan.done ? `Scan complete · ${results.length} checks` : state.scan.running ? 'Scanning…' : 'Ready when you are.'}</div>
      </div>
      <div class="scan-ring-wrap">
        ${scanRing(score)}
        <div class="scan-ring-center">
          <b id="scan-score">${score}%</b>
          <span>capabilities available</span>
          <span class="status ${state.scan.done ? 'status--ok' : state.scan.running ? 'status--partial' : 'status--neutral'}" id="scan-status"><span class="status__dot"></span>${state.scan.done ? 'complete' : state.scan.running ? 'scanning' : 'idle'}</span>
        </div>
      </div>
    </section>
    <div class="scan-summary" id="scan-summary">${scanSummaryHTML(counts)}</div>
    <div class="scan-results" id="scan-results">${scanResultsHTML(results)}</div>
    ${footerHTML()}
  </div>`;
};

const updateScanProgress = (current, total, entry, results) => {
  const pct = Math.round((current / total) * 100);
  const bar = $('#scan-progress');
  if (bar) bar.style.width = `${pct}%`;
  const currentLabel = $('#scan-current');
  if (currentLabel) currentLabel.textContent = `Checking ${entry.cap.name}… (${current}/${total})`;
  const scoreHost = $('#scan-score');
  if (scoreHost) scoreHost.textContent = `${scoreValues(results)}%`;
  const arc = $('#scan-arc');
  if (arc) arc.style.strokeDashoffset = (SCAN_C * (1 - scoreValues(results) / 100)).toFixed(2);
  const summary = $('#scan-summary');
  if (summary) summary.innerHTML = scanSummaryHTML(countValues(results));
};

const runScan = async () => {
  if (state.scan.running) return;
  state.scan.running = true;
  state.scan.done = false;
  state.scan.results = [];
  const token = ++state.scan.token;
  const button = $('[data-run-scan]');
  if (button) { button.disabled = true; button.innerHTML = 'Scanning…'; }
  const results = [];
  const total = CAPABILITIES.length;
  for (let i = 0; i < total; i++) {
    if (token !== state.scan.token) return;
    const cap = CAPABILITIES[i];
    const entry = evaluate(cap);
    results.push(entry);
    state.scan.results = results;
    if (i % 2 === 0 || i === total - 1) {
      updateScanProgress(i + 1, total, entry, results);
      await sleep(6);
    }
  }
  state.scan.running = false;
  state.scan.done = true;
  refreshResults();
  const summary = $('.scan-summary');
  if (summary) summary.innerHTML = scanSummaryHTML(countValues(results));
  const scoreHost = $('#scan-score');
  if (scoreHost) scoreHost.textContent = `${scoreValues(results)}%`;
  const arc = $('#scan-arc');
  if (arc) arc.style.strokeDashoffset = (SCAN_C * (1 - scoreValues(results) / 100)).toFixed(2);
  const status = $('#scan-status');
  if (status) {
    status.className = 'status status--ok';
    status.innerHTML = '<span class="status__dot"></span>complete';
  }
  const currentLabel = $('#scan-current');
  if (currentLabel) currentLabel.textContent = `Scan complete · ${results.length} checks · ${countValues(results).ok} available`;
  const list = $('#scan-results');
  if (list) list.innerHTML = scanResultsHTML(results);
  if (button) { button.disabled = false; button.innerHTML = `Rescan device ${icon('bolt', 16)}`; }
  toast(`Scan complete · ${countValues(results).ok} available`, 'ok');
  updateNav();
};

/* --------------------------------------------------------------------------
   About
   -------------------------------------------------------------------------- */

const aboutHTML = () => {
  const gaps = CAPABILITIES.filter((cap) => cap.ios.state === 'no');
  return `<div class="view">
    <section class="about-hero">
      <span class="eyebrow">About the atlas</span>
      <h1>Every capability.<br><em>One home screen.</em></h1>
      <p>iOS is often described as the place where PWAs go to lose features. That story is out of date. This project maps what actually works, what only works after installation, and what is still missing — with a live demo for every meaningful surface.</p>
    </section>

    <section class="section">
      <div class="info-grid">
        <div class="info-card"><h3>Built with the platform</h3><p>Vanilla ES modules, a hand-written service worker, no runtime dependencies. The site is static, offline-first and fully inspectable.</p><span class="mono">0 dependencies at runtime</span></div>
        <div class="info-card"><h3>Hosted on GitHub Pages</h3><p>Free, reliable HTTPS hosting with a global CDN. Service workers, installability and push all require HTTPS; Pages provides it out of the box.</p><span class="mono">static · HTTPS · CDN</span></div>
        <div class="info-card"><h3>No tracking</h3><p>No analytics, no cookies by default, no third-party requests. Demo data stays on your device and can be cleared below.</p><span class="mono">privacy by construction</span></div>
        <div class="info-card"><h3>Honest by design</h3><p>Support is derived from MDN browser-compat-data and checked again at runtime. If a demo cannot run, it tells you why instead of pretending.</p><span class="mono">BCD + feature detection</span></div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text"><span class="eyebrow">Method</span><h2 class="section-title">How the matrix is built.</h2></div>
      </div>
      <div class="prose">
        <p>Each capability has two independent support signals. The first is a <strong>platform record</strong> from MDN’s Safari-on-iOS compatibility data, which gives the version that shipped the API and any caveats. The second is a <strong>runtime probe</strong> executed in your browser right now: presence checks, CSS.supports, media queries, secure-context checks and, where useful, a real API call.</p>
        <p>The result is four practical states: <strong>Available</strong>, <strong>Partial</strong>, <strong>Home Screen</strong> (the API exists only after installation), and <strong>Unavailable</strong>. Features that are supported on other platforms but not on iOS are explicitly labelled <em>Not on iOS</em> — including Web Bluetooth, NFC, USB, background sync, share targets and vibration.</p>
        <p>The library also records the iOS version that introduced each surface. The page does not sniff the user agent to decide what is supported; it asks the browser. That means a future iOS release will light up new capabilities without a code change.</p>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text"><span class="eyebrow">The gaps</span><h2 class="section-title">${gaps.length} capabilities iOS still does not expose.</h2><p class="section-sub">Shown for completeness. Knowing what is missing is as useful as knowing what works.</p></div>
      </div>
      <div class="lib-list">
        ${gaps.map((cap) => `<button class="cap" type="button" data-cap="${esc(cap.id)}"><span class="cap__icon">${icon(cap.icon, 17)}</span><span class="cap__body"><span class="cap__name">${esc(cap.name)}</span><span class="cap__tag">${esc(cap.tagline)}</span></span><span class="status status--no"><span class="status__dot"></span>Not on iOS</span><span class="cap__chev">${icon('arrow', 13)}</span></button>`).join('')}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text"><span class="eyebrow">Install</span><h2 class="section-title">Three taps to native behaviour.</h2></div>
      </div>
      <div class="prose">
        <p><strong>1.</strong> Open this page in Safari on iPhone or iPad. <strong>2.</strong> Tap the Share button. <strong>3.</strong> Choose <strong>Add to Home Screen</strong> and keep <strong>Open as Web App</strong> enabled.</p>
        <p>Since iOS 26, every site added to the Home Screen opens as a web app by default. iOS 16.4 through 18 used the manifest’s display mode to make that decision. In all cases the user performs the add; no website can trigger it programmatically.</p>
        <div class="demo__row" style="margin-top:14px"><button class="btn btn--accent btn--sm" type="button" data-open-install>Open the visual guide ${icon('arrow', 14)}</button></div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text"><span class="eyebrow">Data & privacy</span><h2 class="section-title">Reset everything this demo stored.</h2></div>
      </div>
      <div class="prose">
        <p>Demos write only to this origin: localStorage keys prefixed <code>atlas-</code>, a sessionStorage counter, an IndexedDB database called <code>atlas-demo</code>, a demo cache, and two non-HttpOnly cookies. Push creates a real subscription on your device; the VAPID keys are stored locally and the private key is never sent anywhere.</p>
        <div class="demo__row" style="margin-top:14px"><button class="btn btn--sm btn--danger" type="button" data-reset-demo>Reset demo data</button></div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <div class="section-head__text"><span class="eyebrow">Credits</span><h2 class="section-title">Standing on solid shoulders.</h2></div>
      </div>
      <div class="prose">
        <p>Compatibility data from <a href="https://github.com/mdn/browser-compat-data" target="_blank" rel="noopener">MDN browser-compat-data</a>. Platform notes from <a href="https://webkit.org/blog/" target="_blank" rel="noopener">WebKit</a>, <a href="https://openpwa.net/reference/platforms/ios-safari/" target="_blank" rel="noopener">OpenPWA</a>, and Apple’s Safari release notes. Icons and illustrations are original, drawn for this project. The AR model is a simple USDZ generated for the demo.</p>
        <p>The source is public: <a href="https://github.com/Edmundapest/pwa-atlas" target="_blank" rel="noopener">github.com/Edmundapest/pwa-atlas</a>. If you find a capability that is missing, the matrix should change.</p>
      </div>
    </section>

    ${footerHTML()}
  </div>`;
};

const footerHTML = () => `<footer class="footer">
  <div class="footer__status"><span class="status__dot"></span>PWA Atlas · v1.0 · ${installed() ? 'installed' : 'browser tab'}</div>
  <div class="footer__links">
    <a href="https://github.com/Edmundapest/pwa-atlas" target="_blank" rel="noopener">Source</a>
    <a href="https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps" target="_blank" rel="noopener">MDN PWA</a>
    <a href="https://webkit.org/" target="_blank" rel="noopener">WebKit</a>
    <button type="button" data-open-install style="background:none;border:0;padding:0;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit">Install</button>
  </div>
  <div>Made for the Home Screen · no trackers</div>
</footer>`;

/* --------------------------------------------------------------------------
   Detail sheet
   -------------------------------------------------------------------------- */

const sheet = $('#sheet');
const sheetBody = $('#sheet-body');
const sheetScroll = $('#sheet-scroll');

const cleanupDemo = () => {
  if (typeof state.cleanup === 'function') {
    try { state.cleanup(); } catch (error) { console.warn('[atlas] demo cleanup', error); }
  }
  state.cleanup = null;
};

const lockBody = () => {
  state.lockCount += 1;
  document.body.classList.add('is-locked');
};

const unlockBody = () => {
  state.lockCount = Math.max(0, state.lockCount - 1);
  if (!state.lockCount) document.body.classList.remove('is-locked');
};

const statusIcon = (stateName) => {
  if (stateName === 'ok') return 'check';
  if (stateName === 'partial') return 'activity';
  if (stateName === 'install') return 'download';
  return 'x';
};

const showSheet = (cap) => {
  const entry = evaluate(cap);
  cleanupDemo();
  const demo = DEMOS[cap.demo];
  const reqs = (cap.requirements || []).map((req) => `<span class="req ${req === 'https' && window.isSecureContext ? 'req--on' : ''}">${esc(requirementLabel[req] || req)}</span>`).join('');
  sheetBody.innerHTML = `
    <article class="detail">
      <header class="detail__head">
        <div class="detail__eyebrow">
          <span class="eyebrow">${esc(categoryName(cap.cat))}</span>
          ${statusPill(entry)}
          <span class="ios-badge"><strong>${esc(iosLabel(cap))}</strong></span>
        </div>
        <h2 class="detail__title" id="sheet-title">${esc(cap.name)}</h2>
        <p class="detail__tagline">${esc(cap.tagline)}</p>
        ${reqs ? `<div class="detail__requirements" style="margin-top:10px">${reqs}</div>` : ''}
        <div class="detail__status-row">
          <span class="status ${entry.status.className}"><span class="status__dot"></span>${esc(entry.state === 'install' ? 'Requires Home Screen' : entry.state === 'no' ? 'Not available on iOS' : entry.state === 'not-here' ? 'Not available in this context' : entry.state === 'ok' ? 'Available in this context' : entry.state === 'partial' ? 'Partial in this context' : 'Status unknown')}</span>
          ${cap.demo ? '<span class="status status--ok"><span class="status__dot"></span>runnable demo</span>' : '<span class="status status--neutral"><span class="status__dot"></span>detection only</span>'}
        </div>
      </header>

      <div class="detail__detected">
        <span class="detail__detected-icon detail__detected-icon--${entry.state === 'no' ? 'no' : entry.state === 'partial' ? 'partial' : entry.state === 'install' ? 'install' : entry.state === 'not-here' || entry.state === 'unknown' ? 'neutral' : ''}">${icon(statusIcon(entry.state), 16)}</span>
        <div>
          <b>${entry.live.ok ? 'Detected on this device' : entry.state === 'install' ? 'Requires the Home Screen context' : entry.state === 'no' ? 'Not available on iOS' : 'Not available in this context'}</b>
          <p>${esc(entry.live.note || (entry.live.ok ? 'The runtime probe passed in this context.' : entry.state === 'no' ? 'Safari on iOS does not expose this API.' : 'The runtime probe returned false.'))}</p>
          ${entry.state === 'install' ? '<button class="btn btn--sm btn--accent" type="button" data-open-install style="margin-top:8px">Show install steps</button>' : ''}
        </div>
      </div>

      <section class="detail__section">
        <div class="detail__section-head"><span class="detail__section-title">Try it now</span>${cap.demo ? '<span class="mono" style="font-size:8px;color:var(--faint)">LIVE</span>' : ''}</div>
        <div id="demo-mount">${demo ? '<div class="demo__panel"><div class="readout__k">Loading demo…</div></div>' : `<div class="demo__panel"><div class="readout__k" style="margin-bottom:4px">Detection only</div><p class="demo__hint">This capability is a browser/OS surface rather than an interactive API, or it needs a server or native app to complete the flow. The platform note below explains what to do.</p></div>`}</div>
      </section>

      <section class="detail__section">
        <div class="detail__section-head"><span class="detail__section-title">What it is</span></div>
        <p class="detail__desc">${esc(cap.desc)}</p>
      </section>

      ${cap.notes.length ? `<section class="detail__section"><div class="detail__section-head"><span class="detail__section-title">On iOS</span></div><ul class="detail__notes">${cap.notes.map((note) => `<li>${esc(note)}</li>`).join('')}</ul></section>` : ''}

      ${cap.code ? `<section class="detail__section"><div class="detail__section-head"><span class="detail__section-title">How it works</span><button class="btn btn--sm btn--ghost" type="button" data-copy-code>Copy</button></div>
        <div class="code-block"><div class="code-block__head"><span>JavaScript</span><span>PWA Atlas</span></div><pre>${esc(cap.code)}</pre></div></section>` : ''}

      ${cap.links?.length ? `<section class="detail__section"><div class="detail__section-head"><span class="detail__section-title">References</span></div><div class="detail__links">${cap.links.map((link) => `<a class="detail__link" href="${esc(link.url)}" target="_blank" rel="noopener">${esc(link.label)} ${icon('external', 11)}</a>`).join('')}</div></section>` : ''}
    </article>
  `;

  if (!sheet.open) {
    sheet.showModal();
    state.sheetOpen = true;
    lockBody();
  }
  sheetScroll.scrollTop = 0;
  $('[data-copy-code]')?.addEventListener('click', async () => {
    const ok = await copyText(cap.code || '');
    toast(ok ? 'Code copied' : 'Copy failed', ok ? 'ok' : 'bad');
  });

  if (demo) {
    requestAnimationFrame(async () => {
      const mount = $('#demo-mount');
      if (!mount) return;
      try {
        const result = await demo(mount, {
          setTheme,
          openInstall: openInstallDialog,
          toast
        });
        if (typeof result === 'function') state.cleanup = result;
      } catch (error) {
        console.error('[atlas demo]', error);
        mount.innerHTML = `<div class="demo__panel"><div class="readout__k" style="color:var(--bad)">Demo error</div><div class="readout__v" style="margin-top:4px;font-size:12px">${esc(error.message)}</div></div>`;
      }
    });
  }
};

const closeSheet = ({ silent = false } = {}) => {
  if (location.hash.startsWith('#/c/')) {
    history.replaceState(null, '', `#/${state.baseView}`);
    updateNav();
  }
  if (sheet.open) sheet.close();
  if (!silent) cleanupDemo();
};

const openDetail = (id) => {
  if (!CAP_BY_ID[id]) return;
  state.baseView = state.view;
  if (location.hash === `#/c/${id}`) showSheet(CAP_BY_ID[id]);
  else location.hash = `#/c/${id}`;
};

/* --------------------------------------------------------------------------
   Scan / library interactions
   -------------------------------------------------------------------------- */

let searchTimer = null;
const bindLibrary = () => {
  const search = $('[data-search]');
  if (search) {
    search.value = state.query;
    search.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = search.value;
        renderLibraryBody();
      }, 90);
    });
  }
  $$('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      $$('[data-filter]').forEach((chip) => chip.classList.toggle('is-active', chip === button));
      renderLibraryBody();
    });
  });
  const category = $('#category-filter');
  if (category) {
    category.addEventListener('change', () => {
      state.category = category.value;
      const target = state.category === 'all' ? '#/library' : `#/library?cat=${encodeURIComponent(state.category)}`;
      history.replaceState(null, '', target);
      renderLibraryBody();
    });
  }
  renderLibraryBody();
};

const bindScan = () => {
  $('[data-run-scan]')?.addEventListener('click', runScan);
  $('[data-copy-report]')?.addEventListener('click', async () => {
    if (!state.scan.results.length) {
      toast('Run the scan first', 'bad');
      return;
    }
    const payload = {
      generatedAt: new Date().toISOString(),
      url: location.href,
      score: scoreValues(state.scan.results),
      counts: countValues(state.scan.results),
      results: state.scan.results.map(({ cap, state: status, live }) => ({
        id: cap.id, name: cap.name, category: cap.cat, state: status, ios: cap.ios, note: live.note || ''
      }))
    };
    const ok = await copyText(JSON.stringify(payload, null, 2));
    toast(ok ? 'Report copied as JSON' : 'Copy failed', ok ? 'ok' : 'bad');
  });
  if (!state.scan.done && !state.scan.running) {
    setTimeout(() => { if ($('#scan-score')) runScan(); }, 350);
  }
};

const resetDemoData = async () => {
  try {
    Object.keys(localStorage).filter((key) => key.startsWith('atlas-')).forEach((key) => localStorage.removeItem(key));
    sessionStorage.clear();
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('atlas-demo');
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
    if ('caches' in window) await caches.delete('atlas-demo');
    const basePath = location.pathname.replace(/[^/]*$/, '') || '/';
    document.cookie = `atlas_demo=; Max-Age=0; Path=${basePath}; SameSite=Lax`;
    document.cookie = `atlas_cookie_store=; Max-Age=0; Path=${basePath}; SameSite=Lax`;
    applyTheme(state.themeMode, true);
    toast('Demo data reset — theme kept', 'ok');
  } catch (error) {
    toast(`Reset failed: ${error.message}`, 'bad');
  }
};

const bindAbout = () => {
  $('[data-reset-demo]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    if (button.dataset.armed === '1') {
      button.dataset.armed = '0';
      button.textContent = 'Reset demo data';
      resetDemoData();
      return;
    }
    button.dataset.armed = '1';
    button.textContent = 'Tap again to confirm';
    setTimeout(() => {
      if (button.dataset.armed === '1') {
        button.dataset.armed = '0';
        button.textContent = 'Reset demo data';
      }
    }, 4200);
  });
};

const bindView = (view) => {
  if (view === 'library') bindLibrary();
  if (view === 'scan') bindScan();
  if (view === 'about') bindAbout();
  if (view === 'overview') {
    $$('[data-rescan]').forEach((button) => {
      button.addEventListener('click', () => {
        refreshResults();
        const y = scrollY;
        renderView('overview');
        scrollTo(0, y);
        toast('Capabilities rescanned', 'ok');
      });
    });
    const arc = $('#overview-arc');
    if (arc) {
      const score = scoreValues();
      arc.style.strokeDashoffset = String(RING_C);
      requestAnimationFrame(() => {
        arc.style.strokeDashoffset = String(RING_C * (1 - score / 100));
      });
    }
  }
  updateInstallButton();
};

/* --------------------------------------------------------------------------
   Install guide
   -------------------------------------------------------------------------- */

const installDialog = $('#install-dialog');
const installContent = $('#install-content');

const installGuideHTML = () => {
  if (installed()) {
    return `<img class="install-guide__icon" src="assets/icons/apple-touch-icon-180.png" alt="">
      <span class="eyebrow" style="margin-top:16px">Home Screen context</span>
      <h2 id="install-title">You are in the app.</h2>
      <p>This is the installed experience: standalone display, its own storage container, and access to push, badging and the fixed wake lock. The atlas is already offline-capable.</p>
      <div class="install-benefits">
        ${[
          ['bell', 'Push notifications'],
          ['download', 'Home Screen icon'],
          ['layers', 'Offline shell'],
          ['sun', 'Screen wake lock'],
          ['database', 'Persistent storage'],
          ['share', 'Native share sheet']
        ].map(([ic, label]) => `<div class="install-benefit">${icon(ic, 14)}${esc(label)}</div>`).join('')}
      </div>
      <div class="install-note" style="margin-top:16px"><span>${icon('check', 18)}</span><span><strong>Everything is unlocked.</strong> Use the Scan tab to see the full context-aware matrix.</span></div>
      <div class="demo__row" style="margin-top:16px"><button class="btn btn--sm btn--accent" type="button" data-close-install>Done</button></div>`;
  }
  if (isIOS()) {
    return `<img class="install-guide__icon" src="assets/icons/apple-touch-icon-180.png" alt="">
      <span class="eyebrow" style="margin-top:16px">Install on iPhone or iPad</span>
      <h2 id="install-title">Add PWA Atlas to the Home Screen.</h2>
      <p>Installation is a user gesture on iOS. No website can trigger it. It takes three taps and unlocks the capabilities that Safari tabs do not get.</p>
      <div class="install-steps">
        <div class="install-step"><div class="install-step__n">1</div><div><b>Open this page in Safari</b><p>Any browser on iOS 16.4+ can add to the Home Screen, but Safari is the most predictable.</p></div></div>
        <div class="install-step"><div class="install-step__n">2</div><div><b>Tap the Share button</b><p>The square with an arrow pointing up, in the toolbar. Scroll down if Add to Home Screen is hidden.</p></div></div>
        <div class="install-step"><div class="install-step__n">3</div><div><b>Choose Add to Home Screen</b><p>Keep <strong>Open as Web App</strong> enabled. iOS 26 now defaults every added site to web-app mode.</p></div></div>
      </div>
      <div class="install-note"><span>${icon('info', 18)}</span><span><strong>Why the install matters:</strong> Web Push, Notification, badging and the fixed wake lock are only exposed to Home Screen web apps. iOS 18.4 fixed the wake lock in standalone mode.</span></div>
      <div class="install-benefits">
        ${[
          ['bell', 'Push & badges'],
          ['phone', 'No browser chrome'],
          ['layers', 'Offline by default'],
          ['sun', 'Keep screen awake'],
          ['database', 'Own storage container'],
          ['image', 'Launch screen']
        ].map(([ic, label]) => `<div class="install-benefit">${icon(ic, 14)}${esc(label)}</div>`).join('')}
      </div>
      <div class="demo__row" style="margin-top:16px">
        <button class="btn btn--sm btn--ghost" type="button" data-copy-page>Copy page link</button>
        <button class="btn btn--sm btn--ghost" type="button" data-recheck-install>Recheck</button>
      </div>`;
  }
  return `<img class="install-guide__icon" src="assets/icons/apple-touch-icon-180.png" alt="">
    <span class="eyebrow" style="margin-top:16px">Built for iPhone & iPad</span>
    <h2 id="install-title">Open this field guide on iOS.</h2>
    <p>You are on a desktop browser. The atlas works here, but the Home Screen capabilities — push, badging, the fixed wake lock and the iOS install flow — need an iPhone or iPad.</p>
    <div class="install-steps">
      <div class="install-step"><div class="install-step__n">1</div><div><b>Copy the link</b><p>Send it to your iPhone with AirDrop, Messages, or a clipboard sync.</p></div></div>
      <div class="install-step"><div class="install-step__n">2</div><div><b>Open it in Safari</b><p>Then use Share → Add to Home Screen.</p></div></div>
      <div class="install-step"><div class="install-step__n">3</div><div><b>Run the scan</b><p>The support score will change once you are in the installed context.</p></div></div>
    </div>
    <div class="demo__row" style="margin-top:16px">
      <button class="btn btn--sm btn--accent" type="button" data-copy-page>Copy page link</button>
      ${state.deferredPrompt ? '<button class="btn btn--sm btn--ghost" type="button" data-install-native>Install in this browser</button>' : ''}
    </div>`;
};

const bindInstallDialog = () => {
  $$('[data-close-install]', installContent).forEach((button) => button.addEventListener('click', () => installDialog.close()));
  $('[data-copy-page]', installContent)?.addEventListener('click', async () => {
    const ok = await copyText(location.href);
    toast(ok ? 'Link copied' : 'Copy failed', ok ? 'ok' : 'bad');
  });
  $('[data-recheck-install]', installContent)?.addEventListener('click', () => {
    installContent.innerHTML = installGuideHTML();
    bindInstallDialog();
  });
  $('[data-install-native]', installContent)?.addEventListener('click', async () => {
    const prompt = state.deferredPrompt;
    if (!prompt) return;
    prompt.prompt();
    const choice = await prompt.userChoice;
    toast(choice.outcome === 'accepted' ? 'Install accepted' : 'Install dismissed', choice.outcome === 'accepted' ? 'ok' : 'bad');
    state.deferredPrompt = null;
    installDialog.close();
    updateInstallButton();
  });
};

const openInstallDialog = () => {
  installContent.innerHTML = installGuideHTML();
  bindInstallDialog();
  if (!installDialog.open) {
    installDialog.showModal();
    lockBody();
  }
};

const updateInstallButton = () => {
  const button = $('#install-btn');
  if (!button) return;
  if (installed()) {
    button.textContent = 'Installed';
  } else if (state.deferredPrompt) {
    button.textContent = 'Install app';
  } else {
    button.textContent = 'Add to Home Screen';
  }
  button.dataset.ready = installed() ? '1' : '0';
};

$('#install-btn')?.addEventListener('click', openInstallDialog);
$('[data-close-sheet]')?.addEventListener('click', () => closeSheet());
$('#install-dialog .sheet__chrome [data-close-install]')?.addEventListener('click', () => installDialog.close());

/* --------------------------------------------------------------------------
   Global events, service worker, PWA lifecycle
   -------------------------------------------------------------------------- */

const setupReveal = () => {
  state.revealObserver?.disconnect();
  const nodes = $$('.reveal');
  if (!nodes.length) return;
  if (reduceMotion() || !('IntersectionObserver' in window)) {
    nodes.forEach((node) => node.classList.add('in'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.06, rootMargin: '0px 0px -30px 0px' });
  nodes.forEach((node) => observer.observe(node));
  state.revealObserver = observer;
};

const updateNetworkUI = () => {
  const network = $('[data-console-network]');
  if (network) network.textContent = navigator.onLine ? 'online' : 'offline';
  const label = $('.live-pill__label');
  const dot = $('.live-pill__dot');
  if (label) label.textContent = navigator.onLine ? 'Live' : 'Offline';
  if (dot) dot.style.background = navigator.onLine ? '' : 'var(--bad)';
};

window.addEventListener('hashchange', handleRoute);

window.addEventListener('online', () => {
  updateNetworkUI();
  toast('Back online — the live shell is fresh', 'ok');
});
window.addEventListener('offline', () => {
  updateNetworkUI();
  toast('Offline — the cached shell is still here', 'bad');
});

window.addEventListener('scroll', () => {
  $('#topbar')?.classList.toggle('is-scrolled', scrollY > 8);
}, { passive: true });

document.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
  if (event.key === '/' && state.view === 'library') {
    event.preventDefault();
    $('[data-search]')?.focus();
  }
});

document.addEventListener('click', (event) => {
  const install = event.target.closest('[data-open-install]');
  if (install) {
    event.preventDefault();
    openInstallDialog();
    return;
  }
  const cap = event.target.closest('[data-cap]');
  if (cap) {
    event.preventDefault();
    openDetail(cap.dataset.cap);
    return;
  }
  const copy = event.target.closest('[data-copy]');
  if (copy) {
    event.preventDefault();
    copyText(copy.dataset.copy || '').then((ok) => toast(ok ? 'Copied' : 'Copy failed', ok ? 'ok' : 'bad'));
    return;
  }
  if (event.target.closest('[data-go-scan]')) {
    event.preventDefault();
    navigate('scan');
    return;
  }
  if (event.target.closest('[data-go-library]')) {
    event.preventDefault();
    navigate('library');
    return;
  }
  if (event.target.id === 'theme-toggle' || event.target.closest('#theme-toggle')) {
    const resolved = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(resolved, true);
    const card = $('#theme-toggle');
    card?.animate?.([
      { transform: 'rotate(0deg) scale(1)' },
      { transform: 'rotate(180deg) scale(0.9)' },
      { transform: 'rotate(360deg) scale(1)' }
    ], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
});

/* Dialog close handlers */
sheet.addEventListener('close', () => {
  state.sheetOpen = false;
  cleanupDemo();
  unlockBody();
  // A previous sheet close can land after a fast route change. If the hash
  // still points at a capability, bring the correct sheet back.
  if (location.hash.startsWith('#/c/')) {
    const id = location.hash.slice(4).split('?')[0];
    const cap = CAP_BY_ID[id];
    if (cap) requestAnimationFrame(() => { if (!sheet.open) showSheet(cap); });
  }
});
sheet.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeSheet();
});
installDialog.addEventListener('close', () => {
  unlockBody();
});
installDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  installDialog.close();
});
for (const dialog of [sheet, installDialog]) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) dialog === sheet ? closeSheet() : installDialog.close();
  });
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.deferredPrompt = event;
  updateInstallButton();
  toast('This browser can install the atlas natively', 'ok');
});
window.addEventListener('appinstalled', () => {
  state.deferredPrompt = null;
  updateInstallButton();
  toast('Installed — welcome to the Home Screen', 'ok');
});

const registerServiceWorker = async () => {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    const markReady = () => {
      const row = $('[data-console-sw]');
      if (row) row.textContent = 'active';
    };
    navigator.serviceWorker.ready.then(markReady);
    if (registration.active) markReady();
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          toast('A new atlas version is ready. Reopen or use the update demo.', 'ok', 5200);
        }
      });
    });
  } catch (error) {
    console.warn('[atlas] service worker registration failed', error);
  }
};

navigator.serviceWorker?.addEventListener('message', (event) => {
  if (event.data?.type === 'NOTIFICATION_CLICKED') {
    toast('Notification clicked — deep link received', 'ok');
  }
});

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

const boot = () => {
  refreshResults();
  $('#nav-count').textContent = String(CAPABILITIES.length);
  applyTheme(state.themeMode, false);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    let saved = null;
    try { saved = localStorage.getItem('atlas-theme'); } catch (_) {}
    if (!saved) applyTheme('system', false);
  });
  updateNetworkUI();
  updateInstallButton();
  if (!location.hash) history.replaceState(null, '', '#/');
  handleRoute();
  registerServiceWorker();
  // Ensure a service worker update is checked on every launch.
  navigator.serviceWorker?.ready.then((registration) => registration.update().catch(() => {}));
};

boot();
