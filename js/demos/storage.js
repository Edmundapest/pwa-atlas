import { esc, fmtBytes, toast, copyText, downloadBlob, canShareFiles, randomId } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine } from './shared.js';
import { evaluateAll, CAPABILITIES } from '../registry.js';

const lsKeys = (storage) => {
  const rows = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    rows.push([key, storage.getItem(key)]);
  }
  return rows;
};

const bytesOf = (storage) => lsKeys(storage).reduce((sum, [k, v]) => sum + k.length + (v?.length || 0), 0) * 2;

export function localstorage(el) {
  const bag = createBag();
  const render = () => {
    const count = Number(localStorage.getItem('atlas-ls-count') || 0);
    const rows = lsKeys(localStorage).filter(([key]) => key.startsWith('atlas-'));
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('persisted count', String(count), 'readout--lg')}
        ${readout('approximate size', fmtBytes(bytesOf(localStorage)), 'readout--lg')}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-increment>Increment</button>
        <button class="btn btn--sm btn--ghost" type="button" data-reset>Reset counter</button>
      </div>
      <label class="field"><span class="field__label">A note that survives a reload</span><input class="input" data-note placeholder="Type something…"></label>
      <div class="demo__row">
        <button class="btn btn--sm btn--ghost" type="button" data-save-note>Save note</button>
        <button class="btn btn--sm btn--ghost" type="button" data-clear-all>Clear atlas keys</button>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Keys on this origin</div>
        ${rows.length ? rows.map(([key, value]) => `<div class="kv__row"><span>${esc(key)}</span><b>${esc(String(value).slice(0, 40))}</b></div>`).join('') : '<div class="demo__hint">No atlas keys yet.</div>'}
      </div>
      <p class="demo__hint">localStorage is synchronous and capped around 5 MB. Reload the page and the count remains. In an installed web app on iOS 17+, this storage lives in a separate container from Safari.</p>
    `;
    const note = q('[data-note]', el);
    note.value = localStorage.getItem('atlas-note') || '';
    q('[data-increment]', el).addEventListener('click', () => {
      localStorage.setItem('atlas-ls-count', String(count + 1));
      render();
    });
    q('[data-reset]', el).addEventListener('click', () => {
      localStorage.removeItem('atlas-ls-count');
      render();
    });
    q('[data-save-note]', el).addEventListener('click', () => {
      localStorage.setItem('atlas-note', note.value);
      toast('Note saved to localStorage', 'ok');
      render();
    });
    q('[data-clear-all]', el).addEventListener('click', () => {
      lsKeys(localStorage).filter(([key]) => key.startsWith('atlas-')).forEach(([key]) => localStorage.removeItem(key));
      render();
      toast('Atlas keys cleared', 'ok');
    });
  };
  render();
  bag.on(window, 'storage', (event) => {
    if (event.key?.startsWith('atlas-')) render();
  });
  return () => bag.dispose();
}

export function sessionstorage(el) {
  const bag = createBag();
  const render = () => {
    const count = Number(sessionStorage.getItem('atlas-session-count') || 0);
    const rows = lsKeys(sessionStorage).filter(([key]) => key.startsWith('atlas-'));
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('session count', String(count), 'readout--lg')}
        ${readout('approximate size', fmtBytes(bytesOf(sessionStorage)), 'readout--lg')}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-increment>Increment</button>
        <button class="btn btn--sm btn--ghost" type="button" data-reset>Reset</button>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Session keys</div>
        ${rows.length ? rows.map(([key, value]) => `<div class="kv__row"><span>${esc(key)}</span><b>${esc(value)}</b></div>`).join('') : '<div class="demo__hint">No session keys yet.</div>'}
      </div>
      <p class="demo__hint">sessionStorage is scoped to this app window and is cleared when it closes. Duplicate the tab to see that the clone receives a copy, while a new tab starts empty.</p>
    `;
    q('[data-increment]', el).addEventListener('click', () => {
      sessionStorage.setItem('atlas-session-count', String(count + 1));
      render();
    });
    q('[data-reset]', el).addEventListener('click', () => {
      sessionStorage.removeItem('atlas-session-count');
      render();
    });
  };
  render();
  return () => bag.dispose();
}

const openNotesDB = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('atlas-demo', 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
});

const idbRequest = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function indexeddb(el) {
  if (!('indexedDB' in window)) {
    el.innerHTML = errorPanel('IndexedDB is unavailable.');
    return;
  }
  let db;
  const render = async () => {
    try {
      db = db || await openNotesDB();
      const tx = db.transaction('notes', 'readonly');
      const notes = await idbRequest(tx.objectStore('notes').getAll());
      notes.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
      el.innerHTML = `
        ${readout('records in “notes”', String(notes.length), 'readout--lg')}
        <div class="demo__row" style="align-items:stretch">
          <input class="input" data-idb-note placeholder="A note stored in IndexedDB…" style="flex:1">
          <button class="btn btn--sm btn--accent" type="button" data-idb-add>Add</button>
        </div>
        <div class="demo__panel">
          ${notes.length ? notes.map((note) => `
            <div class="kv__row">
              <span style="text-transform:none;color:var(--text);font-family:var(--font);font-size:12px;letter-spacing:0">${esc(note.text)}<br><span style="font-size:9px;color:var(--faint)">${new Date(note.at).toLocaleString()}</span></span>
              <button class="icon-btn" type="button" data-idb-delete="${esc(note.id)}" aria-label="Delete note" style="width:26px;height:26px;border-radius:8px">×</button>
            </div>`).join('') : '<div class="demo__hint">No records yet. Add one, then reload the page.</div>'}
        </div>
        <div class="demo__row">
          <button class="btn btn--sm btn--ghost" type="button" data-idb-seed>Add sample records</button>
          <button class="btn btn--sm btn--ghost" type="button" data-idb-clear>Clear store</button>
        </div>
        <p class="demo__hint">IndexedDB stores structured objects asynchronously. This database is named <code>atlas-demo</code> and uses an object store called <code>notes</code>. It persists across reloads and app launches.</p>
      `;
      q('[data-idb-add]', el).addEventListener('click', async () => {
        const input = q('[data-idb-note]', el);
        const text = input.value.trim();
        if (!text) return;
        const tx = db.transaction('notes', 'readwrite');
        tx.objectStore('notes').put({ id: randomId(), text, at: new Date().toISOString() });
        await new Promise((resolve) => { tx.oncomplete = resolve; });
        toast('Note written to IndexedDB', 'ok');
        render();
      });
      q('[data-idb-seed]', el).addEventListener('click', async () => {
        const tx = db.transaction('notes', 'readwrite');
        const store = tx.objectStore('notes');
        ['Offline-ready', 'Push-capable', 'Home Screen native-feeling'].forEach((text) => store.put({ id: randomId(), text, at: new Date().toISOString() }));
        await new Promise((resolve) => { tx.oncomplete = resolve; });
        render();
      });
      q('[data-idb-clear]', el).addEventListener('click', async () => {
        const tx = db.transaction('notes', 'readwrite');
        tx.objectStore('notes').clear();
        await new Promise((resolve) => { tx.oncomplete = resolve; });
        render();
      });
      qa('[data-idb-delete]', el).forEach((button) => {
        button.addEventListener('click', async () => {
          const tx = db.transaction('notes', 'readwrite');
          tx.objectStore('notes').delete(button.dataset.idbDelete);
          await new Promise((resolve) => { tx.oncomplete = resolve; });
          render();
        });
      });
    } catch (error) {
      el.innerHTML = errorPanel(error);
    }
  };
  await render();
  return () => { try { db?.close(); } catch (_) {} };
}

export async function opfs(el) {
  if (typeof navigator.storage?.getDirectory !== 'function') {
    el.innerHTML = errorPanel('The Origin Private File System is unavailable in this context.');
    return;
  }
  const render = async (message = '') => {
    try {
      const root = await navigator.storage.getDirectory();
      let files = [];
      try {
        for await (const [name, handle] of root.entries()) {
          if (handle.kind === 'file') files.push(name);
        }
      } catch (_) {
        files = [];
      }
      let content = '';
      try {
        const fileHandle = await root.getFileHandle('atlas-note.txt');
        content = await (await fileHandle.getFile()).text();
      } catch (_) {}
      el.innerHTML = `
        ${readout('private files', String(files.length), 'readout--lg')}
        <div class="demo__row">
          <button class="btn btn--sm btn--accent" type="button" data-opfs-write>Write atlas-note.txt</button>
          <button class="btn btn--sm btn--ghost" type="button" data-opfs-read>Read it back</button>
          <button class="btn btn--sm btn--ghost" type="button" data-opfs-delete>Delete file</button>
        </div>
        <div class="demo__panel">
          <div class="readout__k" style="margin-bottom:6px">File contents</div>
          <div class="readout__v" style="font-size:11px;white-space:pre-wrap;line-height:1.6">${content ? esc(content) : '— no file yet —'}</div>
        </div>
        ${files.length ? `<div class="demo__panel"><div class="readout__k" style="margin-bottom:4px">Directory entries</div>${files.map((name) => `<div class="kv__row"><span>${esc(name)}</span><b>file</b></div>`).join('')}</div>` : ''}
        <div class="log" data-opfs-log>${message ? `<div class="ok">${esc(message)}</div>` : '<div class="dim">OPFS operations will appear here.</div>'}</div>
        <p class="demo__hint">OPFS is a private, origin-scoped filesystem. It is not visible in the Files app and is cleared with site data. Safari has supported it since 15.2.</p>
      `;
      const log = q('[data-opfs-log]', el);
      q('[data-opfs-write]', el).addEventListener('click', async () => {
        try {
          const handle = await root.getFileHandle('atlas-note.txt', { create: true });
          const writable = await handle.createWritable();
          await writable.write(`PWA Atlas OPFS demo\nWritten ${new Date().toISOString()}\nThis file lives in the origin private filesystem.`);
          await writable.close();
          logLine(log, 'Wrote atlas-note.txt', 'ok');
          toast('Written to OPFS', 'ok');
          render('Write complete.');
        } catch (error) {
          logLine(log, `Write failed: ${error.message}`, 'err');
        }
      });
      q('[data-opfs-read]', el).addEventListener('click', async () => {
        try {
          const handle = await root.getFileHandle('atlas-note.txt');
          const file = await handle.getFile();
          logLine(log, `Read ${file.size} bytes`, 'ok');
          toast(`Read ${file.size} bytes from OPFS`, 'ok');
          render('Read complete.');
        } catch (error) {
          logLine(log, `Read failed: ${error.message}`, 'err');
        }
      });
      q('[data-opfs-delete]', el).addEventListener('click', async () => {
        try {
          await root.removeEntry('atlas-note.txt');
          logLine(log, 'Deleted atlas-note.txt', 'ok');
          render('File deleted.');
        } catch (error) {
          logLine(log, `Delete failed: ${error.message}`, 'err');
        }
      });
    } catch (error) {
      el.innerHTML = errorPanel(error);
    }
  };
  await render();
}

export async function storage(el) {
  if (!navigator.storage) {
    el.innerHTML = errorPanel('The Storage API is unavailable.');
    return;
  }
  const render = async () => {
    let estimate = {};
    try { estimate = await navigator.storage.estimate(); } catch (_) {}
    let persisted = false;
    try { persisted = await navigator.storage.persisted(); } catch (_) {}
    const usage = estimate.usage || 0;
    const quota = estimate.quota || 0;
    const pct = quota ? (usage / quota) * 100 : 0;
    const cacheCount = 'caches' in window ? (await caches.keys()).length : 0;
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('used', fmtBytes(usage), 'readout--lg')}
        ${readout('quota', fmtBytes(quota), 'readout--lg')}
      </div>
      <div class="demo__panel">
        <div style="display:flex;justify-content:space-between;gap:10px;font-family:var(--mono);font-size:8px;color:var(--faint);margin-bottom:5px"><span>ORIGIN USAGE</span><span>${pct < 0.01 ? '<0.01' : pct.toFixed(2)}%</span></div>
        <div class="bar" style="height:8px"><span style="width:${Math.max(0.5, Math.min(100, pct))}%"></span></div>
        <div class="kv" style="margin-top:12px">
          <div class="kv__row"><span>persisted</span><b style="color:${persisted ? 'var(--ok)' : 'var(--warn)'}">${persisted ? 'YES' : 'NO'}</b></div>
          <div class="kv__row"><span>caches</span><b>${cacheCount}</b></div>
          <div class="kv__row"><span>localStorage</span><b>${fmtBytes(bytesOf(localStorage))}</b></div>
        </div>
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-persist>Request persistence</button>
        <button class="btn btn--sm btn--ghost" type="button" data-estimate>Refresh estimate</button>
      </div>
      <div class="log" data-storage-log><div class="dim">Storage requests will appear here.</div></div>
      <p class="demo__hint">Quota is a ceiling shared by the origin, not reserved space. WebKit grants persistence on heuristics that include whether the app is installed. iOS 17+ gives a browser-app origin up to 60% of disk; a Home Screen app gets the same quota.</p>
    `;
    const log = q('[data-storage-log]', el);
    q('[data-persist]', el).addEventListener('click', async () => {
      try {
        const granted = await navigator.storage.persist();
        logLine(log, granted ? 'Persistence granted.' : 'Persistence not granted (heuristic).', granted ? 'ok' : 'err');
        toast(granted ? 'Persistent storage granted' : 'Persistence not granted', granted ? 'ok' : 'bad');
        render();
      } catch (error) {
        logLine(log, `persist() failed: ${error.message}`, 'err');
      }
    });
    q('[data-estimate]', el).addEventListener('click', () => {
      logLine(log, 'estimate() refreshed.', 'ok');
      render();
    });
  };
  await render();
}

export function cookies(el) {
  const bag = createBag();
  const basePath = location.pathname.replace(/[^/]*$/, '') || '/';
  const readCookies = () => document.cookie
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const index = item.indexOf('=');
      return index === -1 ? [item, ''] : [item.slice(0, index), decodeURIComponent(item.slice(index + 1))];
    });

  const render = async () => {
    let cookieStoreItems = [];
    if ('cookieStore' in window) {
      try { cookieStoreItems = await cookieStore.getAll(); } catch (_) {}
    }
    const rows = readCookies();
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('document.cookie entries', String(rows.length), 'readout--lg')}
        ${readout('Cookie Store API', 'cookieStore' in window ? 'AVAILABLE' : 'HIDDEN', 'readout--lg')}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-cookie-set>Set atlas_demo cookie</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cookie-store>Write via cookieStore</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cookie-clear>Clear demo cookies</button>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">Visible non-HttpOnly cookies</div>
        ${rows.length ? rows.map(([name, value]) => `<div class="kv__row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`).join('') : '<div class="demo__hint">No cookies visible to the page.</div>'}
      </div>
      ${cookieStoreItems.length ? `<div class="demo__panel"><div class="readout__k" style="margin-bottom:6px">cookieStore.getAll()</div>${cookieStoreItems.map((cookie) => `<div class="kv__row"><span>${esc(cookie.name)}</span><b>${esc(cookie.value)}</b></div>`).join('')}</div>` : ''}
      <div class="log" data-cookie-log><div class="dim">Cookie operations will appear here.</div></div>
      <p class="demo__hint">Cookies are the only state copied from Safari into a new Home Screen web app on iOS 17.2+. HttpOnly cookies are never visible to <code>document.cookie</code>. This demo scopes its cookie to <code>${esc(basePath)}</code>.</p>
    `;
    const log = q('[data-cookie-log]', el);
    const write = (message, kind = '') => logLine(log, message, kind);

    q('[data-cookie-set]', el).addEventListener('click', () => {
      const value = `demo-${Date.now().toString(36)}`;
      document.cookie = `atlas_demo=${encodeURIComponent(value)}; Max-Age=604800; Path=${basePath}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
      write(`document.cookie set to ${value}`, 'ok');
      render();
    });

    q('[data-cookie-store]', el).addEventListener('click', async () => {
      if (!('cookieStore' in window)) {
        write('Cookie Store API is not available.', 'err');
        return;
      }
      try {
        await cookieStore.set({
          name: 'atlas_cookie_store',
          value: `async-${Date.now().toString(36)}`,
          path: basePath,
          sameSite: 'lax',
          expires: Date.now() + 86400000
        });
        write('cookieStore.set() resolved.', 'ok');
        render();
      } catch (error) {
        write(`cookieStore.set() failed: ${error.message}`, 'err');
      }
    });

    q('[data-cookie-clear]', el).addEventListener('click', async () => {
      document.cookie = `atlas_demo=; Max-Age=0; Path=${basePath}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
      document.cookie = `atlas_cookie_store=; Max-Age=0; Path=${basePath}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
      if ('cookieStore' in window) {
        try { await cookieStore.delete({ name: 'atlas_cookie_store', path: basePath }); } catch (_) {}
      }
      write('Demo cookies cleared.', 'ok');
      render();
    });
  };

  render();
  if ('cookieStore' in window) {
    bag.on(cookieStore, 'change', () => render());
  }
  return () => bag.dispose();
}

const pad = (n) => String(n).padStart(2, '0');
const icsDate = (date) =>
  `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

export function downloads(el) {
  const render = (last = '') => {
    el.innerHTML = `
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-dl-json>Download capability report</button>
        <button class="btn btn--sm btn--ghost" type="button" data-dl-ics>Add a calendar event</button>
        <button class="btn btn--sm btn--ghost" type="button" data-dl-png>Generate poster PNG</button>
      </div>
      <div class="demo__panel" style="display:grid;gap:8px">
        <div class="readout__k">Last action</div>
        <div class="readout__v" style="font-size:12px" data-dl-last>${esc(last || 'Nothing downloaded yet.')}</div>
        <div class="demo__hint">On iOS, downloads are routed to the Files app or the share sheet depending on the MIME type. The generated PNG can also be shared with the native share sheet.</div>
      </div>
      <div class="log" data-dl-log><div class="dim">File generation will appear here.</div></div>
      <p class="demo__hint">Everything is generated on-device with <code>Blob</code> and <code>URL.createObjectURL</code>. No upload happens.</p>
    `;
    const log = q('[data-dl-log]', el);
    const setLast = (text) => { q('[data-dl-last]', el).textContent = text; };

    q('[data-dl-json]', el).addEventListener('click', () => {
      const results = evaluateAll();
      const payload = {
        generatedAt: new Date().toISOString(),
        url: location.href,
        context: { displayMode: document.documentElement.dataset.context, standalone: navigator.standalone === true, ios: navigator.userAgent },
        summary: results.reduce((acc, item) => { acc[item.state] = (acc[item.state] || 0) + 1; return acc; }, {}),
        capabilities: results.map(({ cap, state, live }) => ({ id: cap.id, name: cap.name, category: cap.cat, state, ios: cap.ios, note: live.note || '' }))
      };
      downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), 'pwa-atlas-report.json');
      logLine(log, `Wrote ${CAPABILITIES.length} capabilities to pwa-atlas-report.json`, 'ok');
      setLast('pwa-atlas-report.json');
    });

    q('[data-dl-ics]', el).addEventListener('click', () => {
      const start = new Date();
      start.setDate(start.getDate() + 1);
      start.setHours(9, 0, 0, 0);
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//PWA Atlas//EN',
        'CALSCALE:GREGORIAN',
        'BEGIN:VEVENT',
        `UID:${Date.now()}@pwa-atlas`,
        `DTSTAMP:${icsDate(new Date())}`,
        `DTSTART:${icsDate(start)}`,
        `DTEND:${icsDate(end)}`,
        'SUMMARY:Explore PWA Atlas',
        'DESCRIPTION:Open the Home Screen field guide and run a capability scan.',
        `URL:${location.href}`,
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');
      downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), 'pwa-atlas.ics');
      logLine(log, 'Generated pwa-atlas.ics for tomorrow at 09:00', 'ok');
      setLast('pwa-atlas.ics — confirm the event in Calendar');
    });

    q('[data-dl-png]', el).addEventListener('click', async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
      gradient.addColorStop(0, '#11180c');
      gradient.addColorStop(0.55, '#08090b');
      gradient.addColorStop(1, '#0b0d10');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 1200, 630);
      ctx.strokeStyle = 'rgba(255,255,255,.045)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= 1200; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 630); ctx.stroke(); }
      for (let y = 0; y <= 630; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1200, y); ctx.stroke(); }
      const orb = ctx.createRadialGradient(880, 230, 10, 880, 230, 170);
      orb.addColorStop(0, '#f4ffcf');
      orb.addColorStop(0.42, '#d8ff4f');
      orb.addColorStop(1, 'rgba(90,130,10,0)');
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(880, 230, 170, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216,255,79,.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(880, 230, 260, 82, -0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#8b919b';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillText('IOS CAPABILITY FIELD GUIDE', 74, 120);
      ctx.fillStyle = '#f4f5f2';
      ctx.font = '700 92px system-ui, sans-serif';
      ctx.fillText('PWA ATLAS', 70, 240);
      ctx.fillStyle = '#8b919b';
      ctx.font = '400 28px system-ui, sans-serif';
      ctx.fillText('Every PWA capability. One home screen.', 74, 292);
      ctx.fillStyle = '#d8ff4f';
      ctx.font = '600 18px ui-monospace, monospace';
      ctx.fillText('OFFLINE · PUSH · CAMERA · AR · WEBGPU', 74, 380);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], 'pwa-atlas.png', { type: 'image/png' });
      downloadBlob(file, 'pwa-atlas.png');
      logLine(log, `Generated 1200×630 PNG (${(blob.size / 1024).toFixed(0)} KB)`, 'ok');
      setLast('pwa-atlas.png — on iOS, check Files or the share sheet');
      if (canShareFiles(file)) {
        const share = document.createElement('button');
        share.className = 'btn btn--sm btn--ghost';
        share.type = 'button';
        share.textContent = 'Share this PNG with iOS';
        share.addEventListener('click', async () => {
          try {
            await navigator.share({ files: [file], title: 'PWA Atlas' });
            logLine(log, 'Shared PNG via navigator.share()', 'ok');
          } catch (error) {
            if (error.name !== 'AbortError') logLine(log, `Share failed: ${error.message}`, 'err');
          }
        });
        q('[data-download-share]', el)?.remove();
        share.dataset.downloadShare = '1';
        share.id = 'data-download-share';
        q('.demo__row', el).appendChild(share);
      }
    });
  };
  render();
}
