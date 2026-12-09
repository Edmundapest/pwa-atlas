import { esc, icon, installed, toast, copyText, fmtNum } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine, base64url, fromBase64url } from './shared.js';

const INBOX_KEY = 'atlas-inbox';
const VAPID_KEY = 'atlas-vapid';

const swReady = () => Promise.race([
  navigator.serviceWorker?.ready,
  new Promise((resolve) => setTimeout(() => resolve(null), 4500))
]);

const readInbox = () => {
  try { return JSON.parse(localStorage.getItem(INBOX_KEY) || '[]'); } catch (_) { return []; }
};
const writeInbox = (items) => {
  try { localStorage.setItem(INBOX_KEY, JSON.stringify(items.slice(0, 20))); } catch (_) {}
};
const addInbox = (title, body, kind = 'local') => {
  const items = readInbox();
  items.unshift({ title, body, kind, at: new Date().toISOString() });
  writeInbox(items);
};

const inboxMarkup = () => {
  const items = readInbox();
  if (!items.length) return '<div class="demo__hint">No notifications in the in-app inbox yet.</div>';
  return items.map((item) => `
    <div class="notif-preview" style="margin-bottom:7px">
      <img class="notif-preview__icon" src="assets/icons/icon-192.png" alt="">
      <div><b>${esc(item.title)}</b><p>${esc(item.body)}</p></div>
      <time>${new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
    </div>`).join('');
};

const requestNotifications = async () => {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch (_) {
    return 'denied';
  }
};

export function notifications(el, ctx = {}) {
  if (typeof Notification === 'undefined') {
    el.innerHTML = `
      ${errorPanel('Notification is only exposed inside an installed Home Screen web app.', 'This is a Safari tab. Add PWA Atlas to the Home Screen, reopen it, then request permission here.')}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-open-install>Show install steps</button>
      </div>
      <p class="demo__hint">WebKit deliberately hides Notification, PushManager and badging in browser tabs. The same page gains all three once it is opened from the Home Screen.</p>
    `;
    q('[data-open-install]', el)?.addEventListener('click', () => q('#install-btn')?.click());
    return;
  }

  const bag = createBag();
  let permission = Notification.permission;

  const show = async (title, body, tag) => {
    const state = await requestNotifications();
    permission = state;
    if (state !== 'granted') {
      toast(state === 'denied' ? 'Notifications are blocked in Settings' : 'Permission not granted', 'bad');
      render();
      return;
    }
    try {
      const reg = await swReady();
      if (!reg) throw new Error('Service worker is not ready yet. Reload once and try again.');
      await reg.showNotification(title, {
        body,
        icon: 'assets/icons/icon-192.png',
        badge: 'assets/icons/icon-192.png',
        tag,
        data: { url: location.href }
      });
      addInbox(title, body);
      toast('Notification sent through the service worker', 'ok');
      render();
    } catch (error) {
      toast(`Notification failed: ${error.message}`, 'bad');
    }
  };

  const render = async () => {
    permission = Notification.permission;
    const reg = await swReady();
    if (!reg) { el.innerHTML = errorPanel('The service worker is not ready yet.', 'Reload the page once so the offline shell can register.'); return; }
    let active = [];
    try { active = await reg.getNotifications(); } catch (_) {}
    const badgeSupported = typeof navigator.setAppBadge === 'function';
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('permission', esc(permission.toUpperCase()), 'readout--lg')}
        ${readout('active alerts', String(active.length), 'readout--lg')}
      </div>
      ${kv([
        ['Notification interface', 'defined'],
        ['service worker', reg.active ? 'active' : 'not active'],
        ['badging', badgeSupported ? 'available' : 'unavailable in this context'],
        ['in-app inbox', `${readInbox().length} items`]
      ])}
      <div class="notif-preview">
        <img class="notif-preview__icon" src="assets/icons/icon-192.png" alt="">
        <div><b>PWA Atlas</b><p>Your Home Screen web app can send native alerts.</p></div>
        <time>now</time>
      </div>
      <div class="demo__row">
        ${permission !== 'granted' ? '<button class="btn btn--sm btn--accent" type="button" data-request>Request permission</button>' : ''}
        <button class="btn btn--sm ${permission === 'granted' ? 'btn--accent' : 'btn--ghost'}" type="button" data-show>Show notification</button>
        <button class="btn btn--sm btn--ghost" type="button" data-show-second>Send tagged alert</button>
        <button class="btn btn--sm btn--ghost" type="button" data-badge>Set badge 3</button>
        <button class="btn btn--sm btn--ghost" type="button" data-clear>Clear alerts</button>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:7px">In-app inbox</div>
        ${inboxMarkup()}
        <button class="btn btn--sm btn--ghost" type="button" data-clear-inbox style="margin-top:6px">Clear inbox</button>
      </div>
      <div class="log" data-notif-log><div class="dim">Notification click events will appear here.</div></div>
      <p class="demo__hint">Permission must be requested from a tap. Alerts are displayed by the <strong>service worker</strong>, not by <code>new Notification()</code>. On iOS they appear on the Lock Screen, in Notification Center and on a paired Apple Watch.</p>
    `;
    bind();
  };

  const bind = () => {
    q('[data-request]', el)?.addEventListener('click', async () => {
      const state = await requestNotifications();
      toast(state === 'granted' ? 'Notifications allowed' : `Permission: ${state}`, state === 'granted' ? 'ok' : 'bad');
      render();
    });
    q('[data-show]', el)?.addEventListener('click', () => show('PWA Atlas', 'Hello from your Home Screen web app.', 'atlas-test'));
    q('[data-show-second]', el)?.addEventListener('click', () => show('Capability unlocked', 'Notifications are working on iOS.', 'atlas-test'));
    q('[data-badge]', el)?.addEventListener('click', async () => {
      try {
        if (typeof navigator.setAppBadge !== 'function') throw new Error('setAppBadge is unavailable in this context');
        await navigator.setAppBadge(3);
        toast('Badge set to 3', 'ok');
      } catch (error) {
        toast(error.message, 'bad');
      }
    });
    q('[data-clear]', el)?.addEventListener('click', async () => {
      try {
        const reg = await swReady();
        if (!reg) throw new Error('Service worker is not ready yet.');
        const active = await reg.getNotifications();
        active.forEach((item) => item.close());
        if (typeof navigator.clearAppBadge === 'function') await navigator.clearAppBadge();
        toast(`Closed ${active.length} notification${active.length === 1 ? '' : 's'}`, 'ok');
        render();
      } catch (error) {
        toast(error.message, 'bad');
      }
    });
    q('[data-clear-inbox]', el)?.addEventListener('click', () => {
      writeInbox([]);
      render();
    });
  };

  const onMessage = (event) => {
    if (event.data?.type === 'NOTIFICATION_CLICKED') {
      const log = q('[data-notif-log]', el);
      logLine(log, `Notification tapped · ${JSON.stringify(event.data.data)}`, 'ok');
      toast('Notification clicked', 'ok');
    }
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  bag.add(() => navigator.serviceWorker.removeEventListener('message', onMessage));

  render();
  return () => bag.dispose();
}

const getPushManager = async () => {
  if ('pushManager' in window) return { manager: window.pushManager, kind: 'declarative' };
  if (!('serviceWorker' in navigator)) return { manager: null, kind: 'none' };
  try {
    const reg = await swReady();
    if (reg?.pushManager) return { manager: reg.pushManager, kind: 'service worker' };
  } catch (_) {}
  return { manager: null, kind: 'none' };
};

const getVapidKeys = async () => {
  try {
    const existing = JSON.parse(localStorage.getItem(VAPID_KEY) || 'null');
    if (existing?.publicKey) return existing;
  } catch (_) {}
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const keys = { publicKey: base64url(raw), privateJwk, createdAt: new Date().toISOString() };
  try { localStorage.setItem(VAPID_KEY, JSON.stringify(keys)); } catch (_) {}
  return keys;
};

export async function push(el) {
  if (!('Notification' in window) || (!('PushManager' in window) && !('pushManager' in window))) {
    el.innerHTML = `
      ${errorPanel('Web Push is only exposed to an installed Home Screen web app.', 'Open PWA Atlas from the Home Screen to create a real push subscription.')}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-open-install>Show install steps</button>
      </div>
      <p class="demo__hint">Push requires a VAPID-keyed subscription and a service worker. iOS 16.4+ supports it for web apps added to the Home Screen; iOS 18.4+ also supports declarative push via <code>window.pushManager</code>.</p>
    `;
    q('[data-open-install]', el)?.addEventListener('click', () => q('#install-btn')?.click());
    return;
  }

  const bag = createBag();
  const { manager, kind } = await getPushManager();
  if (!manager) {
    el.innerHTML = errorPanel('No push manager is available.', 'Register a service worker and ensure notifications are allowed.');
    return;
  }

  let subscription = null;
  const log = document.createElement('div');
  const write = (message, kind = '') => logLine(log, message, kind);

  const load = async () => {
    try { subscription = await manager.getSubscription(); } catch (_) { subscription = null; }
  };

  const render = async () => {
    await load();
    const permission = Notification.permission;
    const json = subscription ? subscription.toJSON() : null;
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('manager', kind.toUpperCase(), 'readout--lg')}
        ${readout('subscription', subscription ? 'ACTIVE' : 'NONE', 'readout--lg')}
      </div>
      ${kv([
        ['permission', esc(permission)],
        ['declarative push', 'pushManager' in window ? 'available' : 'not exposed'],
        ['subscription endpoint', subscription ? esc(subscription.endpoint.slice(0, 48) + '…') : '—'],
        ['expirationTime', subscription?.expirationTime ? new Date(subscription.expirationTime).toLocaleString() : 'none'],
        ['keys', json?.keys ? `p256dh + auth` : '—']
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-subscribe ${subscription ? 'disabled' : ''}>Create subscription</button>
        <button class="btn btn--sm btn--ghost" type="button" data-unsubscribe ${subscription ? '' : 'disabled'}>Unsubscribe</button>
        <button class="btn btn--sm btn--ghost" type="button" data-simulate>Simulate push</button>
        <button class="btn btn--sm btn--ghost" type="button" data-copy-sub ${subscription ? '' : 'disabled'}>Copy subscription</button>
      </div>
      <div class="log" data-push-log><div class="dim">Push operations will appear here.</div></div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:5px">About this demo</div>
        <p class="demo__hint">The button generates a VAPID key pair with Web Crypto, stores it locally, and asks the push service for a real subscription. PWA Atlas does not include a sender: delivering a push requires a server holding the private key. “Simulate push” shows what the service worker would render locally.</p>
      </div>
      <p class="demo__hint">On iOS, notifications appear only after permission is granted and the app is installed. The endpoint is a push-service URL, not your server.</p>
    `;
    log.className = 'log';
    q('[data-push-log]', el).replaceWith(log);
    bind();
    if (!log.children.length) write('Ready. Create a subscription to mint an endpoint.');
  };

  const bind = () => {
    q('[data-subscribe]', el)?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const state = await requestNotifications();
        if (state !== 'granted') throw new Error(`Notification permission is ${state}`);
        const keys = await getVapidKeys();
        write(`Subscribing with VAPID key ${keys.publicKey.slice(0, 16)}…`);
        subscription = await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: fromBase64url(keys.publicKey)
        });
        write(`Subscription created · ${subscription.endpoint.slice(0, 60)}…`, 'ok');
        toast('Real push subscription created', 'ok');
        await render();
      } catch (error) {
        write(`Subscribe failed: ${error.name || ''} ${error.message}`, 'err');
        toast(`Subscribe failed: ${error.message}`, 'bad');
        button.disabled = false;
      }
    });

    q('[data-unsubscribe]', el)?.addEventListener('click', async () => {
      try {
        const sub = await manager.getSubscription();
        const ok = sub ? await sub.unsubscribe() : false;
        write(ok ? 'Subscription removed.' : 'No subscription to remove.', ok ? 'ok' : 'err');
        subscription = null;
        await render();
      } catch (error) {
        write(`Unsubscribe failed: ${error.message}`, 'err');
      }
    });

    q('[data-simulate]', el)?.addEventListener('click', async () => {
      try {
        const reg = await swReady();
        if (!reg) throw new Error('Service worker is not ready yet.');
        await reg.showNotification('PWA Atlas push', {
          body: 'This is a local simulation of a server push.',
          icon: 'assets/icons/icon-192.png',
          badge: 'assets/icons/icon-192.png',
          tag: 'atlas-push-demo',
          data: { url: location.href }
        });
        addInbox('PWA Atlas push', 'Local simulation of a server push.');
        write('Local notification displayed.', 'ok');
        toast('Simulated push displayed', 'ok');
      } catch (error) {
        write(`Simulation failed: ${error.message}`, 'err');
      }
    });

    q('[data-copy-sub]', el)?.addEventListener('click', async () => {
      try {
        const sub = await manager.getSubscription();
        if (!sub) throw new Error('No subscription');
        const keys = JSON.parse(localStorage.getItem(VAPID_KEY) || 'null');
        const payload = {
          subscription: sub.toJSON(),
          vapidPublicKey: keys?.publicKey,
          vapidPrivateJwk: keys?.privateJwk,
          note: 'Demo keys stored in localStorage. Use a server-side secret manager in production.'
        };
        const ok = await copyText(JSON.stringify(payload, null, 2));
        toast(ok ? 'Subscription + demo keys copied' : 'Copy failed', ok ? 'ok' : 'bad');
      } catch (error) {
        toast(error.message, 'bad');
      }
    });
  };

  await render();
  return () => bag.dispose();
}

export function badging(el) {
  const render = () => {
    const supported = typeof navigator.setAppBadge === 'function';
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unavailable';
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('setAppBadge', supported ? 'AVAILABLE' : 'HIDDEN', 'readout--lg')}
        ${readout('permission', esc(permission.toUpperCase()), 'readout--lg')}
      </div>
      ${kv([
        ['setAppBadge', supported ? 'function' : 'missing'],
        ['clearAppBadge', typeof navigator.clearAppBadge === 'function' ? 'function' : 'missing'],
        ['display mode', installed() ? 'standalone' : 'browser tab'],
        ['notification permission', esc(permission)]
      ])}
      <div class="demo__row">
        <label class="field" style="width:84px"><span class="field__label">Count</span><input class="input" type="number" min="0" max="99" value="3" data-badge-count></label>
        <button class="btn btn--sm btn--accent" type="button" data-set-badge>Set badge</button>
        <button class="btn btn--sm btn--ghost" type="button" data-clear-badge>Clear badge</button>
        <button class="btn btn--sm btn--ghost" type="button" data-permission>Request notifications</button>
      </div>
      <div class="log" data-badge-log><div class="dim">Badge operations will appear here.</div></div>
      <p class="demo__hint">Badging is granted automatically once notifications are allowed. <code>setAppBadge(0)</code> clears the badge instead of showing a dot. This is only visible on the Home Screen icon.</p>
    `;
    const log = q('[data-badge-log]', el);
    const write = (message, kind = '') => logLine(log, message, kind);
    q('[data-set-badge]', el)?.addEventListener('click', async () => {
      const count = Number(q('[data-badge-count]', el).value);
      try {
        if (!supported) throw new Error('setAppBadge is unavailable in this context');
        await navigator.setAppBadge(count);
        write(`setAppBadge(${count}) resolved. Check the Home Screen icon.`, 'ok');
      } catch (error) {
        write(`setAppBadge failed: ${error.message}`, 'err');
      }
    });
    q('[data-clear-badge]', el)?.addEventListener('click', async () => {
      try {
        if (typeof navigator.clearAppBadge !== 'function') throw new Error('clearAppBadge is unavailable');
        await navigator.clearAppBadge();
        write('clearAppBadge() resolved.', 'ok');
      } catch (error) {
        write(`clearAppBadge failed: ${error.message}`, 'err');
      }
    });
    q('[data-permission]', el)?.addEventListener('click', async () => {
      const state = await requestNotifications();
      write(`Notification permission: ${state}`, state === 'granted' ? 'ok' : 'err');
      render();
    });
    write('Badge demo ready. The count is not readable from the page.');
  };
  render();
}
