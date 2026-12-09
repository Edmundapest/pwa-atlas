import { esc, icon, installed, displayMode, iosVersion, isIOS, copyText, toast } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, bindCopy, errorPanel } from './shared.js';

const check = (ok, label) =>
  `<div class="kv__row"><span>${esc(label)}</span><b style="color:${ok ? 'var(--ok)' : 'var(--bad)'}">${ok ? 'PASS' : 'MISSING'}</b></div>`;

const manifestPath = new URL('../../manifest.webmanifest', import.meta.url).href;

export async function manifest(el) {
  el.innerHTML = `<div class="demo__panel"><div class="readout__k">Reading manifest</div><div class="readout__v" style="margin-top:4px">Parsing JSON…</div></div>`;
  try {
    const response = await fetch(manifestPath, { cache: 'no-store' });
    if (!response.ok) throw new Error(`manifest.webmanifest returned ${response.status}`);
    const data = await response.json();
    const iconEntry = (data.icons || []).find((entry) => entry.sizes === '512x512') || (data.icons || [])[0];
    const iconSrc = iconEntry ? new URL(iconEntry.src, manifestPath).href : './assets/icons/icon-192.png';
    const checks = [
      [!!data.name, 'name'],
      [!!data.short_name, 'short_name'],
      [!!(data.icons && data.icons.length), 'icons'],
      [data.display === 'standalone' || data.display === 'fullscreen', 'standalone display'],
      [!!data.start_url, 'start_url'],
      [data.scope !== undefined, 'scope'],
      [!!data.theme_color, 'theme_color'],
      [data.id !== undefined, 'id']
    ];
    el.innerHTML = `
      <div class="demo__panel demo__panel--flush" style="display:grid;grid-template-columns:auto 1fr;gap:14px;padding:14px;align-items:center">
        <img src="${esc(iconSrc)}" width="66" height="66" alt="" style="border-radius:16px;box-shadow:0 10px 30px -12px rgba(0,0,0,.8)">
        <div>
          <div class="readout__v" style="font-size:1.05rem">${esc(data.name || 'Unnamed manifest')}</div>
          <div class="demo__hint" style="margin-top:3px">${esc(data.short_name || '')} · ${esc(data.display || 'browser')} · ${(data.icons || []).length} icons</div>
          <div class="demo__hint" style="margin-top:6px">${esc(data.description || '')}</div>
        </div>
      </div>
      ${kv([
        ['start_url', esc(data.start_url || '—')],
        ['scope', esc(data.scope || '—')],
        ['display', esc(data.display || '—')],
        ['theme_color', `<span style="display:inline-flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:3px;background:${esc(data.theme_color || '#000')};display:inline-block"></i>${esc(data.theme_color || '—')}</span>`],
        ['id', esc(data.id || '—')],
        ['screenshots', String((data.screenshots || []).length)],
        ['shortcuts', String((data.shortcuts || []).length)]
      ])}
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:2px">Install checklist</div>
        ${checks.map(([ok, label]) => check(ok, label)).join('')}
      </div>
      <div class="demo__row">
        <a class="btn btn--sm btn--ghost" href="./manifest.webmanifest" target="_blank" rel="noopener">View raw manifest</a>
        <button class="btn btn--sm btn--ghost" type="button" data-copy-manifest>Copy JSON</button>
      </div>
      <p class="demo__hint">iOS reads the manifest at page load. An <strong>apple-touch-icon</strong> still wins over manifest icons for the Home Screen.</p>
    `;
    const copyButton = q('[data-copy-manifest]', el);
    copyButton.addEventListener('click', async () => {
      const ok = await copyText(JSON.stringify(data, null, 2));
      copyButton.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => { copyButton.textContent = 'Copy JSON'; }, 1500);
    });
  } catch (error) {
    el.innerHTML = errorPanel(error, 'Serve the site over HTTP instead of opening index.html directly.');
  }
}

export function install(el) {
  const render = () => {
    const standalone = installed();
    const ios = isIOS();
    const v = iosVersion();
    el.innerHTML = standalone
      ? `<div class="demo__panel" style="border-color:color-mix(in srgb,var(--ok) 35%,transparent);background:var(--ok-soft)">
          <div class="readout__k" style="color:var(--ok)">Installed context</div>
          <div class="readout__v" style="margin-top:5px;font-size:1.15rem">You are running the Home Screen web app.</div>
          <p class="demo__hint" style="margin-top:5px">Display mode: ${esc(displayMode())} · Push and badging are unlocked. This is the context the atlas was built for.</p>
        </div>
        ${kv([
          ['display-mode', esc(displayMode())],
          ['navigator.standalone', String(navigator.standalone === true)],
          ['iOS / iPadOS', esc(v?.raw || 'not reported')],
          ['Service worker', 'controlling this page']
        ])}`
      : `<div class="demo__panel">
          <div class="readout__k">Not installed yet</div>
          <div class="readout__v" style="margin-top:5px;font-size:1.05rem">Add PWA Atlas to your Home Screen.</div>
          <p class="demo__hint" style="margin-top:5px">On iPhone: tap Share, scroll down, tap <strong>Add to Home Screen</strong>, then keep <strong>Open as Web App</strong> on and tap Add.</p>
        </div>
        <div class="install-steps" style="margin-top:0">
          <div class="install-step"><div class="install-step__n">1</div><div><b>Open in Safari</b><p>On iOS 16.4+ other browsers can also add to the Home Screen. This page is ${ios ? 'on iOS' : 'not on iOS'}${v ? ` (${esc(v.raw)})` : ''}.</p></div></div>
          <div class="install-step"><div class="install-step__n">2</div><div><b>Tap the Share button</b><p>The square with an arrow pointing up, in Safari’s toolbar.</p></div></div>
          <div class="install-step"><div class="install-step__n">3</div><div><b>Add to Home Screen</b><p>Keep <strong>Open as Web App</strong> enabled. iOS 26 now defaults every added site to web-app mode.</p></div></div>
        </div>
        <div class="install-note"><span>${icon('info', 18)}</span><span><strong>Why install?</strong> Notifications, badging and the fixed wake lock are only exposed to Home Screen web apps. Installation is a user gesture; no website can do it programmatically.</span></div>
        <div class="demo__row">
          <button class="btn btn--sm btn--accent" type="button" data-open-install>Open the install guide</button>
          <button class="btn btn--sm btn--ghost" type="button" data-copy-link>Copy page link</button>
          <button class="btn btn--sm btn--ghost" type="button" data-recheck>Recheck</button>
        </div>`;
    q('[data-open-install]', el)?.addEventListener('click', () => q('#install-btn')?.click());
    q('[data-copy-link]', el)?.addEventListener('click', async () => {
      const ok = await copyText(location.href);
      toast(ok ? 'Link copied' : 'Could not copy the link', ok ? 'ok' : 'bad');
    });
    q('[data-recheck]', el)?.addEventListener('click', render);
  };
  render();
}

export function environment(el, ctx = {}) {
  const bag = createBag();
  const safeInsets = () => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
    const style = getComputedStyle(probe);
    const values = [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
    probe.remove();
    return values;
  };
  const render = () => {
    const [top, right, bottom, left] = safeInsets();
    const mode = displayMode();
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p3 = matchMedia('(color-gamut: p3)').matches;
    const data = {
      displayMode: mode,
      standalone: navigator.standalone === true,
      viewport: `${innerWidth} × ${innerHeight}`,
      screen: `${screen.width} × ${screen.height}`,
      dpr: devicePixelRatio,
      orientation: screen.orientation ? `${screen.orientation.type} / ${screen.orientation.angle}°` : 'unknown',
      safeArea: { top, right, bottom, left },
      colorScheme: dark ? 'dark' : 'light',
      theme: document.documentElement.dataset.theme,
      reducedMotion: reduce,
      colorGamut: p3 ? 'display-p3' : 'sRGB',
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      cores: navigator.hardwareConcurrency || '—',
      touchPoints: navigator.maxTouchPoints,
      ios: iosVersion()?.raw || 'not reported',
      secureContext: window.isSecureContext
    };
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('display mode', esc(mode), 'readout--lg')}
        ${readout('viewport', esc(data.viewport), 'readout--lg')}
        ${readout('device pixel ratio', String(data.dpr))}
        ${readout('orientation', esc(data.orientation))}
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Safe-area insets (pt)</div>
        <div class="demo__grid demo__grid--3" style="gap:7px">
          ${readout('top', top)}${readout('bottom', bottom)}${readout('sides', `${left} / ${right}`)}
        </div>
        <div style="margin-top:10px;border-radius:10px;border:1px solid var(--line);padding:${top} ${right} ${bottom} ${left};background:rgba(255,255,255,.025)">
          <div style="border:1px dashed color-mix(in srgb,var(--accent) 40%,transparent);border-radius:6px;padding:10px;text-align:center;font-family:var(--mono);font-size:8px;color:var(--faint)">CONTENT SAFE AREA</div>
        </div>
      </div>
      ${kv([
        ['screen', esc(data.screen)],
        ['colour scheme', `${esc(data.colorScheme)} · theme: ${esc(data.theme)}`],
        ['colour gamut', esc(data.colorGamut)],
        ['reduced motion', String(data.reducedMotion)],
        ['language / timezone', `${esc(data.language)} · ${esc(data.timezone)}`],
        ['cores / touch points', `${esc(data.cores)} · ${esc(data.touchPoints)}`],
        ['iOS', esc(data.ios)],
        ['secure context', String(data.secureContext)],
        ['theme-color', esc(q('meta[name="theme-color"]')?.content || '—')],
        ['user agent', esc(navigator.userAgent)]
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--ghost" type="button" data-copy-env>Copy environment JSON</button>
        <button class="btn btn--sm btn--ghost" type="button" data-refresh-env>Refresh</button>
      </div>
      <p class="demo__hint">Resize the window or rotate the device: these values update live. Safe-area values are <strong>0</strong> when the page is not edge-to-edge.</p>
    `;
    q('[data-refresh-env]', el)?.addEventListener('click', render);
    q('[data-copy-env]', el)?.addEventListener('click', async () => {
      const ok = await copyText(JSON.stringify(data, null, 2));
      toast(ok ? 'Environment JSON copied' : 'Copy failed', ok ? 'ok' : 'bad');
    });
  };
  render();
  bag.on(window, 'resize', render);
  bag.on(window, 'orientationchange', render);
  bag.on(screen.orientation, 'change', render);
  bag.on(matchMedia('(prefers-color-scheme: dark)'), 'change', render);
  bag.on(matchMedia('(prefers-reduced-motion: reduce)'), 'change', render);
  return () => bag.dispose();
}

export function icons(el) {
  const list = [
    ['assets/icons/apple-touch-icon-180.png', 'apple-touch-icon', '180 × 180'],
    ['assets/icons/icon-192.png', 'manifest any', '192 × 192'],
    ['assets/icons/icon-512.png', 'manifest any', '512 × 512'],
    ['assets/icons/maskable-512.png', 'maskable', '512 × 512'],
    ['assets/icons/icon-1024.png', 'master', '1024 × 1024']
  ];
  el.innerHTML = `
    <div class="demo__grid demo__grid--3">
      ${list.map(([src, label, size]) => `
        <div class="demo__panel" style="padding:10px;text-align:center">
          <img src="${src}" alt="${esc(label)}" style="width:100%;aspect-ratio:1;border-radius:22%;box-shadow:0 12px 30px -14px rgba(0,0,0,.8)">
          <div class="readout__k" style="margin-top:8px">${esc(label)}</div>
          <div class="demo__hint">${esc(size)}</div>
        </div>`).join('')}
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:6px">How iOS picks an icon</div>
      <ol class="detail__notes">
        <li><strong>apple-touch-icon</strong> wins when present.</li>
        <li>Otherwise the manifest icon is used (iOS 15.4+).</li>
        <li>iOS applies its own squircle mask — keep the artwork full-bleed.</li>
        <li>No icon? iOS 16.4+ draws a monogram from the site name.</li>
      </ol>
    </div>
    <div class="demo__row">
      <a class="btn btn--sm btn--ghost" href="assets/icons/icon-1024.png" download>Download 1024px master</a>
      <a class="btn btn--sm btn--ghost" href="assets/icons/icon.svg" target="_blank" rel="noopener">Open SVG</a>
    </div>
    <p class="demo__hint">The atlas mark is an orbital hexagon: a capability core with one satellite. Squircle preview above uses a 22% radius to approximate the iOS mask.</p>
  `;
}

export async function splash(el) {
  el.innerHTML = `<div class="demo__panel"><div class="readout__k">Loading launch images</div></div>`;
  try {
    const response = await fetch('./assets/splash/index.json');
    const entries = await response.json();
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const targetW = Math.round(screen.width * dpr);
    const targetH = Math.round(screen.height * dpr);
    const closest = entries.reduce((best, item) => {
      if (!best) return item;
      const d = Math.abs(item.w - targetW) + Math.abs(item.h - targetH);
      const bd = Math.abs(best.w - targetW) + Math.abs(best.h - targetH);
      return d < bd ? item : best;
    }, null);
    el.innerHTML = `
      <div class="demo__panel" style="display:grid;grid-template-columns:minmax(0,150px) 1fr;gap:14px;align-items:center">
        <div style="border-radius:22px;overflow:hidden;border:1px solid var(--line);box-shadow:0 20px 50px -20px #000">
          <img src="${esc(closest.file)}" alt="Launch screen preview" style="width:100%;height:auto">
        </div>
        <div>
          <div class="readout__k">Closest launch image</div>
          <div class="readout__v" style="font-size:1.15rem">${closest.w} × ${closest.h}</div>
          <p class="demo__hint" style="margin-top:5px">Your screen is ${screen.width} × ${screen.height} CSS px at ${dpr}×, so the browser resolves the closest matching media query.</p>
          <div class="demo__row" style="margin-top:9px">
            <a class="btn btn--sm btn--ghost" href="${esc(closest.file)}" target="_blank" rel="noopener">Open full size</a>
            <button class="btn btn--sm btn--ghost" type="button" data-copy-splash>Copy meta tag</button>
          </div>
        </div>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:7px">${entries.length} launch images shipped</div>
        <div class="demo__grid demo__grid--3" style="gap:6px">
          ${entries.slice(0, 9).map((entry) => `
            <a href="${esc(entry.file)}" target="_blank" rel="noopener" style="border-radius:8px;overflow:hidden;border:1px solid var(--line)">
              <img src="${esc(entry.file)}" alt="${entry.w} by ${entry.h}" loading="lazy" style="width:100%;height:74px;object-fit:cover">
            </a>`).join('')}
        </div>
        <p class="demo__hint" style="margin-top:8px">Portrait sizes for iPhone and iPad. Startup images are matched by <strong>device-width</strong>, <strong>device-height</strong>, pixel ratio and orientation.</p>
      </div>
      <p class="demo__hint"><strong>Note:</strong> iOS caches launch images aggressively. Re-add the web app after changing them.</p>
    `;
    q('[data-copy-splash]', el)?.addEventListener('click', async () => {
      const dprString = Math.round(dpr);
      const tag = `<link rel="apple-touch-startup-image" href="${closest.file}" media="(device-width: ${screen.width}px) and (device-height: ${screen.height}px) and (-webkit-device-pixel-ratio: ${dprString}) and (orientation: portrait)">`;
      const ok = await copyText(tag);
      toast(ok ? 'Meta tag copied' : 'Copy failed', ok ? 'ok' : 'bad');
    });
  } catch (error) {
    el.innerHTML = errorPanel(error);
  }
}

export function theme(el, ctx = {}) {
  const render = () => {
    const current = document.documentElement.dataset.theme || 'dark';
    const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const meta = q('meta[name="theme-color"]');
    el.innerHTML = `
      <div class="demo__panel" style="background:${current === 'dark' ? '#07080A' : '#F4F3EE'};color:${current === 'dark' ? '#F4F5F2' : '#111310'};border-color:var(--line)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <div class="readout__k" style="color:${current === 'dark' ? '#8B919B' : '#62675E'}">Live preview</div>
            <div class="readout__v" style="margin-top:3px;font-size:1.1rem">${current === 'dark' ? 'Dark appearance' : 'Light appearance'}</div>
          </div>
          <span class="status ${current === 'dark' ? 'status--ok' : 'status--partial'}">${current}</span>
        </div>
        <div style="margin-top:12px;height:34px;border-radius:10px;background:${current === 'dark' ? 'linear-gradient(90deg,#D8FF4F,#67F5DE)' : 'linear-gradient(90deg,#4F6500,#006E63)'}"></div>
      </div>
      ${kv([
        ['system preference', systemDark ? 'dark' : 'light'],
        ['saved preference', esc(localStorage.getItem('atlas-theme') || 'system')],
        ['theme-color meta', esc(meta?.content || '—')],
        ['status bar style', esc(q('meta[name="apple-mobile-web-app-status-bar-style"]')?.content || '—')],
        ['color-scheme', esc(getComputedStyle(document.documentElement).colorScheme)]
      ])}
      <div class="demo__row">
        <button class="btn btn--sm ${current === 'dark' ? 'btn--accent' : 'btn--ghost'}" type="button" data-set-theme="dark">Dark</button>
        <button class="btn btn--sm ${current === 'light' ? 'btn--accent' : 'btn--ghost'}" type="button" data-set-theme="light">Light</button>
        <button class="btn btn--sm ${!localStorage.getItem('atlas-theme') ? 'btn--accent' : 'btn--ghost'}" type="button" data-set-theme="system">System</button>
      </div>
      <p class="demo__hint">The choice is stored in localStorage and applied before first paint by <code>js/theme.js</code>. The theme-color meta is updated at runtime so the iOS status bar matches.</p>
    `;
    qa('[data-set-theme]', el).forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.setTheme;
        ctx.setTheme?.(mode);
        render();
      });
    });
  };
  render();
  const bag = createBag();
  bag.on(matchMedia('(prefers-color-scheme: dark)'), 'change', render);
  return () => bag.dispose();
}

export function orientationLock(el) {
  const render = () => {
    const orientation = screen.orientation;
    el.innerHTML = `
      ${kv([
        ['screen.orientation', orientation ? esc(`${orientation.type} / ${orientation.angle}°`) : 'not available'],
        ['lock()', orientation && typeof orientation.lock === 'function' ? 'present' : 'not exposed'],
        ['fullscreenEnabled', String(document.fullscreenEnabled)],
        ['viewport', `${innerWidth} × ${innerHeight}`]
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--ghost" type="button" data-lock="portrait">Try portrait lock</button>
        <button class="btn btn--sm btn--ghost" type="button" data-lock="landscape">Try landscape lock</button>
        <button class="btn btn--sm btn--ghost" type="button" data-unlock>Unlock</button>
      </div>
      <div class="log" data-lock-log><div class="dim">Orientation lock attempts will appear here.</div></div>
      <p class="demo__hint">WebKit does not implement <code>screen.orientation.lock()</code> on iOS. The OS decides rotation; this atlas uses fluid layouts and safe-area insets instead.</p>
    `;
    const log = q('[data-lock-log]', el);
    const write = (message, kind = '') => {
      const row = document.createElement('div');
      if (kind) row.className = kind;
      row.textContent = `${new Date().toLocaleTimeString()}  ${message}`;
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
    };
    qa('[data-lock]', el).forEach((button) => {
      button.addEventListener('click', async () => {
        const value = button.dataset.lock;
        if (!screen.orientation || typeof screen.orientation.lock !== 'function') {
          write(`lock("${value}") is not available on this device.`, 'err');
          return;
        }
        try {
          await screen.orientation.lock(value);
          write(`lock("${value}") resolved.`, 'ok');
        } catch (error) {
          write(`lock("${value}") rejected: ${error.name || error.message}`, 'err');
        }
        render();
      });
    });
    q('[data-unlock]', el)?.addEventListener('click', () => {
      try {
        screen.orientation?.unlock?.();
        write('unlock() called.', 'ok');
      } catch (error) {
        write(`unlock() failed: ${error.message}`, 'err');
      }
      render();
    });
  };
  render();
  const bag = createBag();
  bag.on(screen.orientation, 'change', render);
  bag.on(window, 'resize', render);
  return () => bag.dispose();
}

export function copyHint() {}
