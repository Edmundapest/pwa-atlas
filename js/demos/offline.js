import { esc, toast, copyText, fmtNum } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine } from './shared.js';

const swURL = new URL('../../sw.js', import.meta.url).href;

const getRegistration = async () => {
  if (!('serviceWorker' in navigator)) return null;
  const registrations = await navigator.serviceWorker.getRegistrations();
  return registrations.find((reg) => reg.scope.startsWith(location.origin)) || registrations[0] || null;
};

const cacheSummary = async () => {
  if (!('caches' in window)) return [];
  const names = await caches.keys();
  const rows = [];
  for (const name of names) {
    try {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      rows.push({ name, count: keys.length });
    } catch (_) {
      rows.push({ name, count: 0 });
    }
  }
  return rows;
};

export async function serviceWorker(el) {
  const bag = createBag();
  const log = document.createElement('div');
  const write = (message, kind = '') => logLine(log, message, kind);

  if (!('serviceWorker' in navigator)) {
    el.innerHTML = errorPanel('Service workers are unavailable in this context.', 'Use HTTPS (or localhost) and a browser that supports service workers.');
    return;
  }

  el.innerHTML = `<div class="demo__panel"><div class="readout__k">Inspecting registration</div></div>`;
  let version = '—';
  const render = async () => {
    const reg = await getRegistration();
    const cachesList = await cacheSummary();
    const active = reg?.active;
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('registration', reg ? 'ACTIVE' : 'NONE', 'readout--lg')}
        ${readout('controller', navigator.serviceWorker.controller ? 'YES' : 'NO', 'readout--lg')}
      </div>
      ${kv([
        ['scope', reg ? esc(reg.scope.replace(location.origin, '') || '/') : '—'],
        ['active state', active ? esc(active.state) : '—'],
        ['waiting worker', reg?.waiting ? 'yes' : 'no'],
        ['installing worker', reg?.installing ? 'yes' : 'no'],
        ['script version', esc(version)],
        ['update via cache', reg ? esc(reg.updateViaCache) : '—']
      ])}
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Caches on this origin</div>
        ${cachesList.length ? cachesList.map((entry) => `
          <div class="kv__row"><span>${esc(entry.name)}</span><b>${fmtNum(entry.count)} entries</b></div>`).join('') : '<div class="demo__hint">No caches yet. Load the page once and the shell will be precached.</div>'}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-sw-register>${reg ? 'Update registration' : 'Register service worker'}</button>
        <button class="btn btn--sm btn--ghost" type="button" data-sw-ping>Ping version</button>
        <button class="btn btn--sm btn--ghost" type="button" data-sw-unregister>Unregister</button>
        <button class="btn btn--sm btn--ghost" type="button" data-sw-refresh>Refresh</button>
      </div>
      <div class="log" data-sw-log><div class="dim">Service worker events will appear here.</div></div>
      <p class="demo__hint">The service worker is the network layer for offline, push and update behaviour. Here it controls <code>${esc(location.pathname)}</code>.</p>
    `;
    log.className = 'log';
    log.innerHTML = '<div class="dim">Service worker events will appear here.</div>';
    q('[data-sw-log]', el).replaceWith(log);
    bindActions();
  };

  const ping = () => {
    if (!navigator.serviceWorker.controller) {
      write('No active controller yet. Reload the page once to let the worker take control.', 'err');
      return;
    }
    navigator.serviceWorker.controller.postMessage({ type: 'PING' });
    write('PING sent to controller.');
  };

  const bindActions = () => {
    q('[data-sw-register]', el)?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const reg = await navigator.serviceWorker.register(swURL, { scope: './' });
        write(`Registered ${reg.scope}`, 'ok');
        await navigator.serviceWorker.ready;
        await reg.update();
        write('Registration is ready.', 'ok');
        await render();
      } catch (error) {
        write(`Registration failed: ${error.message}`, 'err');
      } finally {
        button.disabled = false;
      }
    });
    q('[data-sw-ping]', el)?.addEventListener('click', ping);
    q('[data-sw-unregister]', el)?.addEventListener('click', async () => {
      const reg = await getRegistration();
      if (!reg) return write('No registration to remove.', 'err');
      const ok = await reg.unregister();
      write(ok ? 'Registration unregistered. Reload to fully detach.' : 'Unregister returned false.', ok ? 'ok' : 'err');
      await render();
    });
    q('[data-sw-refresh]', el)?.addEventListener('click', async () => {
      await render();
      write('Registration state refreshed.');
    });
  };

  const onMessage = async (event) => {
    if (event.data?.type === 'PONG') {
      version = event.data.version || 'unknown';
      await render();
      write(`PONG received · ${version}`, 'ok');
    }
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  bag.add(() => navigator.serviceWorker.removeEventListener('message', onMessage));

  await render();
  if (navigator.serviceWorker.controller) ping();

  return () => bag.dispose();
}

export async function cache(el) {
  const render = async () => {
    if (!('caches' in window)) {
      el.innerHTML = errorPanel('Cache Storage is unavailable.');
      return;
    }
    const list = await cacheSummary();
    el.innerHTML = `
      ${readout('cache names', String(list.length), 'readout--lg')}
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Request/response entries</div>
        ${list.length ? list.map((entry) => `
          <div class="kv__row"><span>${esc(entry.name)}</span><b>${fmtNum(entry.count)}</b></div>`).join('') : '<div class="demo__hint">No caches yet.</div>'}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-cache-add>Add demo response</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cache-match>Match it</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cache-delete>Delete demo cache</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cache-refresh>Refresh</button>
      </div>
      <div class="log" data-cache-log><div class="dim">Cache operations will appear here.</div></div>
      <p class="demo__hint">Cache Storage is shared by the page and the service worker. The atlas shell lives in a versioned cache; this demo uses a separate <code>atlas-demo</code> cache so it cannot break the app.</p>
    `;
    const log = q('[data-cache-log]', el);
    const write = (message, kind = '') => logLine(log, message, kind);

    q('[data-cache-add]', el)?.addEventListener('click', async () => {
      try {
        const cache = await caches.open('atlas-demo');
        const request = new Request(new URL('./__atlas-demo__', location.href));
        await cache.put(request, new Response(JSON.stringify({ at: new Date().toISOString(), note: 'Hello from the Cache API' }), {
          headers: { 'Content-Type': 'application/json' }
        }));
        write('Stored a synthetic response at /__atlas-demo__', 'ok');
        await render();
        q('[data-cache-log]', el)?.replaceWith(log);
      } catch (error) {
        write(`Put failed: ${error.message}`, 'err');
      }
    });

    q('[data-cache-match]', el)?.addEventListener('click', async () => {
      try {
        const cache = await caches.open('atlas-demo');
        const request = new Request(new URL('./__atlas-demo__', location.href));
        const hit = await cache.match(request);
        if (!hit) {
          write('No cache entry yet. Add one first.', 'err');
          return;
        }
        write(`Cache hit: ${await hit.text()}`, 'ok');
      } catch (error) {
        write(`Match failed: ${error.message}`, 'err');
      }
    });

    q('[data-cache-delete]', el)?.addEventListener('click', async () => {
      const deleted = await caches.delete('atlas-demo');
      write(deleted ? 'Deleted atlas-demo cache.' : 'atlas-demo cache did not exist.', deleted ? 'ok' : 'err');
      await render();
    });

    q('[data-cache-refresh]', el)?.addEventListener('click', async () => {
      await render();
    });
  };
  await render();
}

export async function offline(el) {
  const bag = createBag();
  const log = document.createElement('div');
  const write = (message, kind = '') => logLine(log, message, kind);

  const render = async () => {
    const cachedShell = 'caches' in window ? await caches.match(new URL('./index.html', location.href)) : null;
    const cachesList = await cacheSummary();
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('connection', navigator.onLine ? 'ONLINE' : 'OFFLINE', 'readout--lg')}
        ${readout('display mode', esc((document.documentElement.dataset.context || 'browser').toUpperCase()), 'readout--lg')}
      </div>
      ${kv([
        ['navigator.onLine', String(navigator.onLine)],
        ['cached shell', cachedShell ? 'available' : 'not found'],
        ['caches', cachesList.length ? cachesList.map((c) => `${c.name} (${c.count})`).join(', ') : 'none'],
        ['controller', navigator.serviceWorker?.controller ? 'active' : 'none']
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-offline-shell>Test cached shell</button>
        <button class="btn btn--sm btn--ghost" type="button" data-offline-fetch>Fetch manifest</button>
        <button class="btn btn--sm btn--ghost" type="button" data-offline-steps>Copy offline test steps</button>
      </div>
      <div class="log" data-offline-log><div class="dim">Connectivity events will appear here.</div></div>
      <p class="demo__hint">The shell is precached during service worker install. To test: load the page once, enable Airplane Mode, then reload. The app should still open.</p>
    `;
    log.className = 'log';
    q('[data-offline-log]', el).replaceWith(log);
    bind();
  };

  const bind = () => {
    q('[data-offline-shell]', el)?.addEventListener('click', async () => {
      try {
        const hit = await caches.match(new URL('./index.html', location.href));
        if (hit) {
          const text = await hit.text();
          write(`Shell cache hit · ${(text.length / 1024).toFixed(1)} KB HTML`, 'ok');
        } else {
          write('No cached shell. Wait for the service worker to finish installing.', 'err');
        }
      } catch (error) {
        write(`Cache lookup failed: ${error.message}`, 'err');
      }
    });
    q('[data-offline-fetch]', el)?.addEventListener('click', async () => {
      const started = performance.now();
      try {
        const response = await fetch(`./manifest.webmanifest?ping=${Date.now()}`, { cache: 'no-store' });
        write(`Fetch ${response.status} in ${Math.round(performance.now() - started)} ms`, response.ok ? 'ok' : 'err');
      } catch (error) {
        write(`Fetch failed: ${error.message}`, 'err');
      }
    });
    q('[data-offline-steps]', el)?.addEventListener('click', async () => {
      const steps = `PWA Atlas offline test\n1. Load ${location.href} once online\n2. Wait for "offline ready"\n3. Enable Airplane Mode\n4. Reload the page\n5. The shell should open from Cache Storage`;
      const ok = await copyText(steps);
      toast(ok ? 'Test steps copied' : 'Copy failed', ok ? 'ok' : 'bad');
    });
  };

  await render();
  bag.on(window, 'online', async () => { await render(); write('online event', 'ok'); });
  bag.on(window, 'offline', async () => { await render(); write('offline event', 'err'); });
  write(`Initial state: ${navigator.onLine ? 'online' : 'offline'}.`);
  return () => bag.dispose();
}

export async function swUpdate(el) {
  if (!('serviceWorker' in navigator)) {
    el.innerHTML = errorPanel('Service workers are unavailable.');
    return;
  }
  const bag = createBag();
  const log = document.createElement('div');
  const write = (message, kind = '') => logLine(log, message, kind);
  let version = '—';

  const render = async () => {
    const reg = await getRegistration();
    const waiting = reg?.waiting;
    const cachesList = await cacheSummary();
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('waiting worker', waiting ? 'YES' : 'NO', 'readout--lg')}
        ${readout('shell version', esc(version), 'readout--lg')}
      </div>
      ${kv([
        ['active', reg?.active ? esc(reg.active.state) : 'none'],
        ['waiting', waiting ? 'yes — ready to activate' : 'no'],
        ['installing', reg?.installing ? 'yes' : 'no'],
        ['cache names', cachesList.length ? cachesList.map((c) => c.name).join(', ') : 'none']
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-update-check>Check for update</button>
        <button class="btn btn--sm btn--ghost" type="button" data-update-activate ${waiting ? '' : 'disabled'}>Activate & reload</button>
        <button class="btn btn--sm btn--ghost" type="button" data-update-ping>Ping version</button>
      </div>
      <div class="log" data-update-log><div class="dim">Update lifecycle events will appear here.</div></div>
      <p class="demo__hint">A waiting worker is a new version that installed successfully but has not taken control. Activating it calls <code>skipWaiting()</code> and reloads so the page uses the new cache.</p>
    `;
    log.className = 'log';
    q('[data-update-log]', el).replaceWith(log);
    bind();
  };

  const ping = () => {
    if (!navigator.serviceWorker.controller) {
      write('No controller. Reload once after registration.', 'err');
      return;
    }
    navigator.serviceWorker.controller.postMessage({ type: 'PING' });
  };

  const bind = () => {
    q('[data-update-check]', el)?.addEventListener('click', async () => {
      try {
        const reg = await getRegistration();
        if (!reg) {
          write('No registration. Registering…');
          await navigator.serviceWorker.register(swURL, { scope: './' });
          write('Registered. Reload to take control.', 'ok');
        } else {
          write('Calling registration.update()…');
          await reg.update();
          write(reg.waiting ? 'A new worker is waiting.' : 'No waiting worker — you are current.', 'ok');
        }
        await render();
      } catch (error) {
        write(`Update failed: ${error.message}`, 'err');
      }
    });
    q('[data-update-activate]', el)?.addEventListener('click', async () => {
      const reg = await getRegistration();
      if (!reg?.waiting) {
        write('No waiting worker to activate.', 'err');
        return;
      }
      write('Sending SKIP_WAITING…', 'ok');
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        write('Controller changed. Reloading…', 'ok');
        setTimeout(() => location.reload(), 450);
      }, { once: true });
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    });
    q('[data-update-ping]', el)?.addEventListener('click', ping);
  };

  const onMessage = async (event) => {
    if (event.data?.type === 'PONG') {
      version = event.data.version || 'unknown';
      await render();
      write(`PONG · ${version}`, 'ok');
    }
  };
  const onUpdate = () => {
    write('updatefound fired', 'ok');
    render();
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  bag.add(() => navigator.serviceWorker.removeEventListener('message', onMessage));

  const reg = await getRegistration();
  reg?.addEventListener('updatefound', onUpdate);
  bag.add(() => reg?.removeEventListener('updatefound', onUpdate));

  await render();
  if (navigator.serviceWorker.controller) ping();
  return () => bag.dispose();
}
