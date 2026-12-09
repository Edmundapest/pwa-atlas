/* The capability atlas: every entry is a platform feature with an iOS support
   record (MDN browser-compat-data), a live runtime probe, and optionally a demo. */

import { supportData } from './support-data.js';
import { installed, isIOS, isSecure, iosVersion } from './lib.js';
import { EXTRA_CAPABILITIES } from './registry-extras.js';

export const CATEGORIES = [
  { id: 'install', name: 'Install & identity', icon: 'home', desc: 'How a website becomes an app on the Home Screen.' },
  { id: 'offline', name: 'Offline & service worker', icon: 'layers', desc: 'The network is an enhancement, not a requirement.' },
  { id: 'push', name: 'Notifications & push', icon: 'bell', desc: 'Reaching users outside the browser tab.' },
  { id: 'storage', name: 'Storage & files', icon: 'database', desc: 'Keep state, files and caches on the device.' },
  { id: 'device', name: 'Device & sensors', icon: 'compass', desc: 'Location, motion, screen and input hardware.' },
  { id: 'media', name: 'Camera, mic & media', icon: 'camera', desc: 'Capture, record, speak and play.' },
  { id: 'share', name: 'Sharing & integration', icon: 'share', desc: 'Hand off to iOS, other apps and the physical world.' },
  { id: 'graphics', name: 'Graphics & compute', icon: 'cube', desc: 'Render, calculate and animate at native speed.' },
  { id: 'platform', name: 'Platform & UI', icon: 'spark', desc: 'Modern CSS, themes and viewport behaviour.' },
  { id: 'hardware', name: 'Hardware & beyond', icon: 'usb', desc: 'What iOS Safari does not expose — yet.' },
  { id: 'security', name: 'Security & privacy', icon: 'shield', desc: 'The secure-context foundation under all of it.' },
];

const has = (key) => key in window;
const fn = (key) => typeof window[key] === 'function';
const proto = (key) => {
  try { return key in window[key]?.prototype; } catch (_) { return false; }
};
const css = (rule) => typeof CSS !== 'undefined' && CSS.supports(rule);

const needInstall = (note = 'Open PWA Atlas from the Home Screen to use this.') =>
  installed() ? { ok: true } : { ok: false, note, install: true };

const permission = async () => 'unknown'; // demos query real permission state

const raw = [
  /* ---------------------------------------------------------------------- */
  /* Install & identity                                                     */
  /* ---------------------------------------------------------------------- */
  {
    id: 'manifest',
    cat: 'install',
    name: 'Web App Manifest',
    tagline: 'The JSON file that describes your app.',
    desc: 'A manifest supplies the name, icons, colours, display mode, scope and identity for an installed web app. Safari reads it during page load; iOS uses it for the icon, launch mode and theme colour.',
    icon: 'file',
    bcd: ['manifests.webapp.display', 'manifests.webapp.icons', 'manifests.webapp.name'],
    check: () => ({ ok: !!document.querySelector('link[rel="manifest"]'), note: 'Manifest link found in the document head.' }),
    demo: 'manifest',
    featured: true,
    notes: [
      'An apple-touch-icon link takes precedence over manifest icons on iOS.',
      'iOS 16.4+ uses the manifest id to keep multiple installs of the same app distinct.',
      'iOS 26 accepts SVG and data-URL icons in the manifest.'
    ],
    links: [
      { label: 'MDN manifest', url: 'https://developer.mozilla.org/en-US/docs/Web/Manifest' },
      { label: 'WebKit 26', url: 'https://webkit.org/blog/17333/webkit-features-in-safari-26-0/' }
    ],
    code: `{
  "name": "PWA Atlas",
  "id": "./",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "theme_color": "#07080A",
  "icons": [{ "src": "icon-512.png", "sizes": "512x512" }]
}`
  },
  {
    id: 'install',
    cat: 'install',
    name: 'Add to Home Screen',
    tagline: 'The only install flow iOS allows.',
    desc: 'iOS has no programmatic install prompt. The user taps Share, then Add to Home Screen, and can keep Open as Web App enabled to launch in a standalone window. Since iOS 26, every site added to the Home Screen opens as a web app by default.',
    icon: 'download',
    iosSupport: '2.1',
    check: () => ({ ok: true, note: installed() ? 'Running in an installed display mode.' : isIOS() ? 'Available via Share → Add to Home Screen.' : 'Available via the browser install button.' }),
    demo: 'install',
    featured: true,
    notes: [
      'Installation requires a user gesture and cannot be triggered from script.',
      'iOS 16.4+ lets third-party browsers offer the same Share sheet action.',
      'The iOS 26 default is “Open as Web App”; the switch can turn it into a bookmark instead.'
    ],
    links: [
      { label: 'Apple support', url: 'https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios' },
      { label: 'OpenPWA guide', url: 'https://openpwa.net/reference/platforms/ios-safari/' }
    ],
    code: `// There is no install() API on iOS. Show the gesture instead.
const inBrowserTab =
  matchMedia('(display-mode: browser)').matches;

if (inBrowserTab) showShareSheetHint();`
  },
  {
    id: 'standalone',
    cat: 'install',
    name: 'Standalone display',
    tagline: 'No address bar. Its own window.',
    desc: 'The display-mode media feature and the non-standard navigator.standalone flag tell you whether the app is running from the Home Screen. Use them to change layout, enable install-only features and hide install prompts.',
    icon: 'phone',
    bcd: ['css.at-rules.media.display-mode'],
    check: () => ({ ok: installed(), note: installed() ? 'Standalone / fullscreen context detected.' : 'Currently running in a browser tab.', install: !installed() }),
    demo: 'environment',
    notes: [
      'navigator.standalone is iOS Safari only; display-mode is standard.',
      'Fullscreen and fullscreen API use also stop matching display-mode: browser.',
      'iOS 26 defaults to web-app mode for every added site.'
    ],
    links: [{ label: 'MDN display-mode', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/@media/display-mode' }],
    code: `const standalone =
  navigator.standalone === true ||
  matchMedia('(display-mode: standalone)').matches;

document.documentElement.dataset.context =
  standalone ? 'app' : 'browser';`
  },
  {
    id: 'icons',
    cat: 'install',
    name: 'Home screen icon',
    tagline: 'The 180px square that represents you.',
    desc: 'iOS uses apple-touch-icon when present, otherwise a manifest icon from iOS 15.4. Provide a full-bleed square: iOS applies its own squircle mask. Maskable icons help Android, while iOS uses the regular icon.',
    icon: 'image',
    bcd: ['manifests.webapp.icons'],
    check: () => ({ ok: !!document.querySelector('link[rel="apple-touch-icon"], link[rel="manifest"]'), note: 'Apple touch icon and manifest icons are declared.' }),
    demo: 'icons',
    notes: [
      'Use a 180×180 PNG for iPhone; 1024×1024 is a useful master.',
      'Do not bake rounded corners or transparency into the icon — iOS masks it.',
      'iOS 26 can also read SVG manifest icons.'
    ],
    code: `<link rel="apple-touch-icon"
      href="/icons/apple-touch-icon-180.png">
<link rel="manifest" href="/manifest.webmanifest">`
  },
  {
    id: 'splash',
    cat: 'install',
    name: 'Launch screen',
    tagline: 'A native-feeling first frame.',
    desc: 'apple-touch-startup-image links let you supply a launch image for each screen size. Without one, iOS shows the manifest background colour or a blank frame. PWA Atlas ships 18 portrait launch images.',
    icon: 'image',
    iosSupport: '11.3',
    check: () => ({ ok: !!document.querySelector('link[rel="apple-touch-startup-image"]'), note: `${document.querySelectorAll('link[rel="apple-touch-startup-image"]').length} launch images declared.` }),
    demo: 'splash',
    notes: [
      'Each image is matched with device-width, device-height, -webkit-device-pixel-ratio and orientation.',
      'Startup images must be PNG; SVG is not supported here.',
      'Keep the image close to the final first paint to avoid a flash.'
    ],
    code: `<link rel="apple-touch-startup-image"
  href="/splash-1290x2796.png"
  media="(device-width: 430px) and (device-height: 932px)
          and (-webkit-device-pixel-ratio: 3)
          and (orientation: portrait)">`
  },
  {
    id: 'theme',
    cat: 'install',
    name: 'Theme colour & status bar',
    tagline: 'Tint the chrome around your app.',
    desc: 'The theme-color meta tag and manifest theme_color colour the browser chrome. With apple-mobile-web-app-status-bar-style set to black-translucent, the app can draw under the status bar and use safe-area insets.',
    icon: 'palette',
    bcd: ['manifests.webapp.theme_color'],
    check: () => ({ ok: !!document.querySelector('meta[name="theme-color"]'), note: 'Theme colour meta tags are active and follow the current appearance.' }),
    demo: 'theme',
    notes: [
      'Declare separate light and dark theme colours with media attributes.',
      'black-translucent requires viewport-fit=cover and safe-area padding.',
      'The theme can also be updated at runtime from JavaScript.'
    ],
    code: `<meta name="theme-color" content="#07080A">
<meta name="apple-mobile-web-app-status-bar-style"
      content="black-translucent">
<meta name="viewport"
      content="width=device-width, initial-scale=1,
               viewport-fit=cover">`
  },
  {
    id: 'safe-area',
    cat: 'install',
    name: 'Safe-area layout',
    tagline: 'Draw edge-to-edge, respect the notch.',
    desc: 'With viewport-fit=cover, the env(safe-area-inset-*) variables expose the notch, home indicator and rounded corners. The atlas uses them for the top bar, bottom tab bar and sheets.',
    icon: 'maximize',
    bcd: ['css.types.env.safe-area-inset-top'],
    check: () => ({ ok: css('padding-top: env(safe-area-inset-top)'), note: 'Safe-area environment variables are supported.' }),
    demo: 'environment',
    notes: [
      'Use max() to combine safe-area insets with a minimum padding.',
      'The home indicator area sits at the bottom in portrait and on either side in landscape.',
      'Without viewport-fit=cover the browser letterboxes the page and the insets are zero.'
    ],
    code: `.topbar {
  padding-top: max(12px, env(safe-area-inset-top));
}
.tabbar {
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}`
  },
  {
    id: 'id',
    cat: 'install',
    name: 'Manifest identity',
    tagline: 'One app, several installs.',
    desc: 'The manifest id member gives an installed app a stable identity. It is combined with the name the user typed at add time, allowing multiple installs of one origin to be managed independently by Focus and the Home Screen.',
    icon: 'key',
    bcd: ['manifests.webapp.id'],
    check: () => ({ ok: true, note: 'This manifest declares id “./”.' }),
    notes: [
      'Keep id stable across releases; changing it creates a new app identity.',
      'A relative id resolves against the manifest URL.',
      'iOS 16.4 and later honour the member.'
    ],
    code: `{
  "id": "./",
  "start_url": "./?source=homescreen",
  "scope": "./"
}`
  },
  {
    id: 'shortcuts',
    cat: 'install',
    name: 'Manifest shortcuts',
    tagline: 'Long-press actions for the icon.',
    desc: 'Manifest shortcuts add jump-list actions on platforms that support them. iOS Safari does not surface manifest shortcuts on the Home Screen, so build in-app navigation instead.',
    icon: 'bolt',
    bcd: ['manifests.webapp.shortcuts'],
    check: () => ({ ok: false, note: 'iOS does not expose manifest shortcuts on the Home Screen.', platformGap: true }),
    notes: [
      'Android and desktop Chromium show these on the app icon.',
      'On iOS, deep links and an in-app library are the practical equivalent.',
      'The manifest in this project still includes shortcuts as documentation.'
    ],
    code: `"shortcuts": [{
  "name": "Run a scan",
  "url": "./#/scan"
}]`
  },
  {
    id: 'orientation',
    cat: 'install',
    name: 'Orientation lock',
    tagline: 'Pin the app to portrait or landscape.',
    desc: 'The manifest orientation member and screen.orientation.lock() are not supported on iOS. The OS controls rotation; design a responsive layout that works in both orientations instead.',
    icon: 'rotate',
    bcd: ['manifests.webapp.orientation', 'api.ScreenOrientation.lock'],
    check: () => ({ ok: false, note: 'Orientation locking is not available on iOS; the device decides.', platformGap: true }),
    demo: 'orientation-lock',
    notes: [
      'screen.orientation exposes the current angle and type.',
      'lock() is supported in some desktop and Android browsers, usually only in fullscreen.',
      'Test both portrait and landscape; the atlas uses fluid grids and safe-area insets.'
    ],
    code: `await screen.orientation.lock('portrait');
// iOS: NotSupportedError — handle it and stay responsive.`
  },

  /* ---------------------------------------------------------------------- */
  /* Offline & service worker                                               */
  /* ---------------------------------------------------------------------- */
  {
    id: 'service-worker',
    cat: 'offline',
    name: 'Service worker',
    tagline: 'A programmable network layer.',
    desc: 'A service worker sits between the page and the network. It can precache the shell, serve offline responses, respond to push, and update itself in the background. iOS has shipped service workers since 11.3.',
    icon: 'layers',
    bcd: ['api.ServiceWorker', 'api.ServiceWorkerContainer.register'],
    check: () => ({ ok: 'serviceWorker' in navigator, note: 'serviceWorker is available in this context.' }),
    demo: 'service-worker',
    featured: true,
    notes: [
      'WebKit may evict unused registrations and caches after a few weeks.',
      'Service worker scope is limited to the path of the script by default.',
      'On iOS, push and notifications are only exposed to installed web apps.'
    ],
    links: [{ label: 'WebKit: Workers at your service', url: 'https://webkit.org/blog/8090/workers-at-your-service/' }],
    code: `const reg = await navigator.serviceWorker.register('./sw.js', {
  scope: './'
});
await navigator.serviceWorker.ready;`
  },
  {
    id: 'cache-storage',
    cat: 'offline',
    name: 'Cache Storage',
    tagline: 'Versioned request/response storage.',
    desc: 'The Cache API stores Request/Response pairs, making precaching and runtime caching possible. It is available in windows and service workers and is not the same store as the HTTP cache.',
    icon: 'database',
    bcd: ['api.CacheStorage'],
    check: () => ({ ok: 'caches' in window, note: 'caches is available.' }),
    demo: 'cache',
    notes: [
      'Cache keys are full URLs; query strings create distinct entries.',
      'Version cache names and delete old caches during activation.',
      'Cache Storage is subject to the origin storage quota.'
    ],
    code: `const cache = await caches.open('atlas-v1');
await cache.addAll(['./', './css/main.css']);
const hit = await cache.match('./');
`
  },
  {
    id: 'offline',
    cat: 'offline',
    name: 'Offline fallback',
    tagline: 'The app opens without a signal.',
    desc: 'A navigation request that fails should fall back to a cached shell. PWA Atlas precaches its HTML, CSS, modules and media, then serves the shell for failed navigations.',
    icon: 'offline',
    iosSupport: '11.3',
    check: () => ({ ok: 'serviceWorker' in navigator && 'caches' in window, note: 'Offline shell primitives are available.' }),
    demo: 'offline',
    featured: true,
    notes: [
      'Network-first for navigations avoids stale HTML; cache-first for hashed assets is faster.',
      'Test with Airplane Mode after one full load.',
      'Safari deletes script-created storage after seven days of browser use without interaction.'
    ],
    code: `self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('./index.html'))
    );
  }
});`
  },
  {
    id: 'sw-update',
    cat: 'offline',
    name: 'Update lifecycle',
    tagline: 'Ship a new shell safely.',
    desc: 'The browser checks the service worker script on navigation. A changed worker installs, waits, and activates on the next load unless you call skipWaiting(). PWA Atlas exposes an explicit update action and reloads when you accept it.',
    icon: 'refresh',
    iosSupport: '11.3',
    check: () => ({ ok: 'serviceWorker' in navigator, note: 'Update events and registration.waiting are available.' }),
    demo: 'sw-update',
    notes: [
      'Never call skipWaiting() without telling the user if the page holds unsaved state.',
      'Cache names should change with each release.',
      'Safari 27 unregisters a worker whose main script is missing.'
    ],
    code: `reg.addEventListener('updatefound', () => {
  const worker = reg.installing;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      showUpdateToast();
    }
  });
});`
  },
  {
    id: 'background-sync',
    cat: 'offline',
    name: 'Background Sync',
    tagline: 'Queue work for when the network returns.',
    desc: 'Background Sync retries failed requests when connectivity returns, even after the tab closes. iOS Safari does not implement it. Use an in-page queue plus the online event, or a server-side outbox.',
    icon: 'refresh',
    bcd: ['api.SyncManager'],
    check: () => ({ ok: 'SyncManager' in window, note: 'SyncManager is unavailable here.', platformGap: true }),
    notes: [
      'The service worker sync event handler is harmless to ship for other browsers.',
      'On iOS, persist the queue in IndexedDB and retry on visibilitychange/online.',
      'Background work is tightly constrained by the OS.'
    ],
    code: `const reg = await navigator.serviceWorker.ready;
try {
  await reg.sync.register('outbox');
} catch (e) {
  // iOS: queue in IndexedDB and retry on 'online'
}`
  },
  {
    id: 'periodic-sync',
    cat: 'offline',
    name: 'Periodic Background Sync',
    tagline: 'Wake up on a schedule.',
    desc: 'Periodic Background Sync lets installed web apps refresh content on a browser-managed interval. It is not supported on iOS; the Home Screen web app cannot schedule background execution.',
    icon: 'clock',
    bcd: ['api.PeriodicSyncManager'],
    check: () => ({ ok: 'PeriodicSyncManager' in window, note: 'PeriodicSyncManager is unavailable here.', platformGap: true }),
    notes: [
      'Even on Chromium, the interval is a hint and requires engagement.',
      'For iOS, refresh on foreground and use push for time-sensitive updates.',
      'Push notifications can wake the service worker briefly.'
    ],
    code: `try {
  await reg.periodicSync.register('refresh', {
    minInterval: 24 * 60 * 60 * 1000
  });
} catch (e) { /* not on iOS */ }`
  },
  {
    id: 'static-routing',
    cat: 'offline',
    name: 'Service Worker static routing',
    tagline: 'Skip the worker for known-fast routes.',
    desc: 'The static routing API lets a service worker declare URL patterns that the browser can satisfy without starting the worker. Safari 27 adds addRoutes() to the install event.',
    icon: 'bolt',
    bcd: ['api.InstallEvent.addRoutes'],
    check: () => {
      const inPage = typeof InstallEvent !== 'undefined' && 'addRoutes' in InstallEvent.prototype;
      const ios27 = isIOS() && (iosVersion()?.major || 0) >= 27;
      return { ok: inPage || ios27, note: inPage ? 'InstallEvent.addRoutes is exposed.' : ios27 ? 'Available inside the service worker install event on iOS 27+.' : 'Not exposed in this context.' };
    },
    notes: [
      'Useful for static assets that never change, reducing worker startup cost.',
      'Routes can fall back to the service worker or the network.',
      'Available in Safari on iOS 27 and Chromium 123+.'
    ],
    code: `self.addEventListener('install', (event) => {
  event.addRoutes([{
    condition: { urlPattern: '/assets/*' },
    source: 'cache'
  }]);
});`
  },
  {
    id: 'navigation-preload',
    cat: 'offline',
    name: 'Navigation preload',
    tagline: 'Fetch and boot the worker in parallel.',
    desc: 'Navigation preload lets the browser start a navigation request while the service worker boots, then hand it to the worker. It removes a round trip from network-first navigation strategies.',
    icon: 'activity',
    bcd: ['api.NavigationPreloadManager', 'api.ServiceWorkerRegistration.navigationPreload'],
    check: () => ({ ok: 'navigationPreload' in ServiceWorkerRegistration.prototype, note: 'Navigation preload is available.' }),
    notes: [
      'Enable it in the activate handler.',
      'Read event.preloadResponse in the fetch handler.',
      'Only useful for navigation requests.'
    ],
    code: `await self.registration.navigationPreload.enable();
// fetch:
const preload = await event.preloadResponse;
const response = preload || await fetch(event.request);`
  },

  /* ---------------------------------------------------------------------- */
  /* Notifications & push                                                   */
  /* ---------------------------------------------------------------------- */
  {
    id: 'notifications',
    cat: 'push',
    name: 'Notifications',
    tagline: 'Native alerts from a web app.',
    desc: 'On iOS 16.4 and later, a Home Screen web app can request notification permission and display alerts through its service worker. Safari tabs do not expose the Notification interface. Permission must be requested from a user gesture.',
    icon: 'bell',
    bcd: ['api.Notification', 'api.Notification.requestPermission_static', 'api.ServiceWorkerRegistration.showNotification'],
    iosSupport: '16.4',
    iosNote: 'Only exposed to installed Home Screen web apps.',
    requires: ['installed', 'permission', 'gesture'],
    check: () => ({
      ok: typeof Notification !== 'undefined',
      ...(typeof Notification === 'undefined' ? { note: 'Notification is only defined in an installed Home Screen web app.', install: true } : {})
    }),
    demo: 'notifications',
    featured: true,
    notes: [
      'Notifications can only be shown by the service worker, not by new Notification() in the page.',
      'iOS shows permission prompts only in response to a tap.',
      'Alerts appear on the Lock Screen, Notification Center, and a paired Apple Watch.'
    ],
    links: [{ label: 'WebKit push announcement', url: 'https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/' }],
    code: `const permission = await Notification.requestPermission();
if (permission === 'granted') {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('PWA Atlas', {
    body: 'Hello from the Home Screen.',
    icon: './assets/icons/icon-192.png'
  });
}`
  },
  {
    id: 'push',
    cat: 'push',
    name: 'Web Push',
    tagline: 'Server messages, delivered natively.',
    desc: 'Web Push lets a server deliver notifications through Apple’s push service to an installed web app. The page subscribes with a VAPID public key; the server signs and sends the message; the service worker displays it.',
    icon: 'radio',
    bcd: ['api.PushManager', 'api.PushManager.subscribe', 'api.PushSubscription'],
    requires: ['installed', 'permission', 'server'],
    check: () => ({
      ok: 'PushManager' in window,
      ...('PushManager' in window ? {} : { note: 'Push is only available in an installed Home Screen web app.', install: true })
    }),
    demo: 'push',
    featured: true,
    notes: [
      'A push subscription is a URL plus two keys, not a message channel.',
      'Delivery requires a server with the matching VAPID private key.',
      'PWA Atlas can create a real subscription; the sender is deliberately not included.'
    ],
    links: [
      { label: 'MDN Push API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Push_API' },
      { label: 'WebKit declarative push', url: 'https://webkit.org/blog/16535/meet-declarative-web-push/' }
    ],
    code: `const reg = await navigator.serviceWorker.ready;
const sub = await reg.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
});
console.log(JSON.stringify(sub));`
  },
  {
    id: 'declarative-push',
    cat: 'push',
    name: 'Declarative Web Push',
    tagline: 'Notifications without a service worker.',
    desc: 'iOS 18.4 and macOS 15.5 add a declarative push manager on window. A push payload can describe the notification directly, so the browser can display it without booting a service worker.',
    icon: 'bolt',
    bcd: ['api.Window.pushManager'],
    requires: ['installed', 'permission'],
    check: () => ({ ok: 'pushManager' in window, note: 'window.pushManager is exposed.' }),
    demo: 'push',
    notes: [
      'The server sends a JSON payload with a web_push field and a notification object.',
      'The declarative path still requires a valid VAPID subscription.',
      'Use the service worker path when you need custom logic or data.'
    ],
    code: `{
  "web_push": 8030,
  "notification": {
    "title": "PWA Atlas",
    "body": "Rendered without a service worker.",
    "navigate": "./"
  }
}`
  },
  {
    id: 'badging',
    cat: 'push',
    name: 'App badging',
    tagline: 'A number on the Home Screen icon.',
    desc: 'The Badging API sets a small count on the app icon. On iOS 16.4+ it works for installed web apps and is granted automatically once notification permission is allowed. setAppBadge(0) clears the badge.',
    icon: 'bell',
    bcd: ['api.Navigator.setAppBadge', 'api.Navigator.clearAppBadge'],
    requires: ['installed', 'permission'],
    check: () => ({
      ok: typeof navigator.setAppBadge === 'function',
      ...(typeof navigator.setAppBadge === 'function' ? {} : { note: 'Badging is only available to installed Home Screen web apps.', install: true })
    }),
    demo: 'badging',
    notes: [
      'Passing 0 clears the badge instead of showing a dot.',
      'The badge is an app-level signal; the page cannot read the current value.',
      'Badging is automatic once notifications are allowed.'
    ],
    code: `await navigator.setAppBadge(3);
await navigator.clearAppBadge();`
  },
  {
    id: 'notification-actions',
    cat: 'push',
    name: 'Notification actions',
    tagline: 'Buttons inside an alert.',
    desc: 'Notification actions add buttons to a notification. WebKit does not implement the actions option on iOS or macOS, so keep the primary action in the notification tap itself.',
    icon: 'bell',
    bcd: ['api.Notification.actions', 'api.Notification.renotify'],
    check: () => ({ ok: false, note: 'Notification actions and renotify are not supported by WebKit.', platformGap: true }),
    notes: [
      'Tapping the notification is handled by notificationclick in the service worker.',
      'Action buttons are available in Chromium.',
      'Use the tag option to replace an existing notification instead of stacking them.'
    ],
    code: `// Not rendered on iOS:
registration.showNotification('New message', {
  actions: [{ action: 'reply', title: 'Reply' }]
});`
  },
  {
    id: 'notification-click',
    cat: 'push',
    name: 'Notification clicks',
    tagline: 'Deep-link back into the app.',
    desc: 'notificationclick fires in the service worker when the user taps an alert. Focus an existing client or open a new window, then post a message so the page can route to the right screen.',
    icon: 'external',
    iosSupport: '16.4',
    requires: ['installed'],
    check: () => ({ ok: typeof Notification !== 'undefined', note: 'Click routing is available through the service worker.' }),
    demo: 'notifications',
    notes: [
      'event.notification.close() removes the alert from Notification Center.',
      'clients.matchAll({ type: "window" }) finds an existing app window.',
      'Carry the target route in notification.data.'
    ],
    code: `self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(
    event.notification.data.url || './'
  ));
});`
  },

  /* ---------------------------------------------------------------------- */
  /* Storage & files                                                        */
  /* ---------------------------------------------------------------------- */
  {
    id: 'localstorage',
    cat: 'storage',
    name: 'localStorage',
    tagline: 'Synchronous key/value persistence.',
    desc: 'localStorage survives reloads and restarts, is shared by every tab on the origin, and is limited to roughly 5 MB. It is synchronous, so keep large data in IndexedDB.',
    icon: 'database',
    bcd: ['api.Window.localStorage'],
    check: () => ({ ok: 'localStorage' in window, note: 'localStorage is available.' }),
    demo: 'localstorage',
    notes: [
      'A Home Screen web app on iOS 17+ gets a separate storage container from Safari.',
      'Cookies are copied at install time; other storage is not.',
      'Private browsing can make writes fail — handle quota errors.'
    ],
    code: `localStorage.setItem('atlas-count', '42');
const count = localStorage.getItem('atlas-count');`
  },
  {
    id: 'sessionstorage',
    cat: 'storage',
    name: 'sessionStorage',
    tagline: 'Per-tab scratch space.',
    desc: 'sessionStorage lasts for the lifetime of the tab or app window. It is ideal for transient UI state such as a wizard step or a draft that should not survive a new launch.',
    icon: 'database',
    bcd: ['api.Window.sessionStorage'],
    check: () => ({ ok: 'sessionStorage' in window, note: 'sessionStorage is available.' }),
    demo: 'sessionstorage',
    notes: [
      'A standalone web app gets one long-lived session until it is closed.',
      'Cloning a tab copies its sessionStorage.',
      'Use storage events to synchronise other same-origin windows.'
    ],
    code: `sessionStorage.setItem('step', '3');
const step = sessionStorage.getItem('step');`
  },
  {
    id: 'indexeddb',
    cat: 'storage',
    name: 'IndexedDB',
    tagline: 'Structured, async, large.',
    desc: 'IndexedDB stores structured clones of objects, binary blobs and files. It is asynchronous and transaction-based, making it the right place for offline data sets, outboxes and media.',
    icon: 'database',
    bcd: ['api.IDBFactory'],
    check: () => ({ ok: 'indexedDB' in window, note: 'IndexedDB is available.' }),
    demo: 'indexeddb',
    notes: [
      'Safari supports the modern versionchange/blocked events.',
      'Store blobs directly instead of base64 strings when possible.',
      'A Home Screen web app has a separate database from the browser tab.'
    ],
    code: `const db = await new Promise((resolve, reject) => {
  const req = indexedDB.open('atlas', 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore('notes', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});`
  },
  {
    id: 'opfs',
    cat: 'storage',
    name: 'Origin Private File System',
    tagline: 'A private filesystem for your origin.',
    desc: 'OPFS gives a web app a private, hierarchical filesystem with fast synchronous access inside workers. Safari has supported it since 15.2. It is ideal for large local caches and editor-style apps.',
    icon: 'file',
    bcd: ['api.StorageManager.getDirectory', 'api.FileSystemDirectoryHandle'],
    check: () => ({ ok: typeof navigator.storage?.getDirectory === 'function', note: 'navigator.storage.getDirectory is available.' }),
    demo: 'opfs',
    notes: [
      'Files are private to the origin and cleared with site data.',
      'The synchronous access handle is only available inside a worker.',
      'Use getFileHandle({ create: true }) to write a new file.'
    ],
    code: `const root = await navigator.storage.getDirectory();
const handle = await root.getFileHandle('notes.txt', {
  create: true
});
const writable = await handle.createWritable();
await writable.write('Hello, offline.');
await writable.close();`
  },
  {
    id: 'storage-estimate',
    cat: 'storage',
    name: 'Storage quota estimate',
    tagline: 'Know how much room is left.',
    desc: 'navigator.storage.estimate() reports approximate usage and quota for the origin. Safari 17 added it. A browser-app origin on iOS can use up to 60% of disk space; a Home Screen app gets the same quota, not more.',
    icon: 'gauge',
    bcd: ['api.StorageManager.estimate'],
    check: () => ({ ok: typeof navigator.storage?.estimate === 'function', note: 'Storage estimates are available.' }),
    demo: 'storage',
    notes: [
      'Quota is a ceiling shared with other origins; it is not reserved.',
      'The estimate can change as the OS reclaims space.',
      'Always handle QuotaExceededError on writes.'
    ],
    code: `const { usage, quota } = await navigator.storage.estimate();
console.log(usage, quota);`
  },
  {
    id: 'storage-persist',
    cat: 'storage',
    name: 'Persistent storage',
    tagline: 'Ask not to be evicted.',
    desc: 'navigator.storage.persist() requests persistent storage. WebKit decides using heuristics that include whether the site is open as a Home Screen web app. The grant is not guaranteed.',
    icon: 'shield',
    bcd: ['api.StorageManager.persist', 'api.StorageManager.persisted'],
    check: () => ({ ok: typeof navigator.storage?.persist === 'function', note: 'Storage persistence is available.' }),
    demo: 'storage',
    notes: [
      'Use persisted() to check the current state without prompting.',
      'Installing to the Home Screen improves the heuristic.',
      'Persistent storage is still cleared when the user deletes the app.'
    ],
    code: `const granted = await navigator.storage.persist();
console.log(await navigator.storage.persisted());`
  },
  {
    id: 'cookies',
    cat: 'storage',
    name: 'Cookies',
    tagline: 'The one store that survives installation.',
    desc: 'A Home Screen web app gets its own cookie jar, seeded from Safari’s cookies at install time on iOS 17.2+. Cookies set by the server survive the seven-day script-storage eviction and are the only state copied into a new install.',
    icon: 'database',
    bcd: ['api.Document.cookie'],
    check: () => ({ ok: 'cookieEnabled' in navigator ? navigator.cookieEnabled : true, note: 'document.cookie is accessible.' }),
    demo: 'cookies',
    notes: [
      'HttpOnly cookies are invisible to document.cookie.',
      'After installation the cookie jars are separate.',
      'Use SameSite=Lax or Strict and Secure on HTTPS.'
    ],
    code: `document.cookie =
  'atlas_session=demo; Max-Age=604800; Path=/; SameSite=Lax; Secure';
console.log(document.cookie);`
  },
  {
    id: 'cookie-store',
    cat: 'storage',
    name: 'Cookie Store API',
    tagline: 'Async cookies with change events.',
    desc: 'The Cookie Store API exposes cookies as promises and emits change events. Safari 18.4 adds it to iOS, giving apps a cleaner way to react to server-set cookies.',
    icon: 'database',
    bcd: ['api.CookieStore'],
    check: () => ({ ok: 'cookieStore' in window, note: 'window.cookieStore is available.' }),
    demo: 'cookies',
    notes: [
      'Reads are still limited to non-HttpOnly cookies.',
      'Listen to cookieStore change events to keep UI state in sync.',
      'Falls back to document.cookie on older releases.'
    ],
    code: `await cookieStore.set({
  name: 'atlas', value: 'demo',
  expires: Date.now() + 86400000,
  sameSite: 'lax'
});
cookieStore.addEventListener('change', renderCookies);`
  },
  {
    id: 'file-system-access',
    cat: 'storage',
    name: 'File System Access',
    tagline: 'Open and save real files.',
    desc: 'showOpenFilePicker() and showSaveFilePicker() give desktop Chromium a native file picker. iOS Safari does not expose them; use a file input for reading, a download for saving, or OPFS for private files.',
    icon: 'file',
    bcd: ['api.Window.showOpenFilePicker', 'api.Window.showSaveFilePicker'],
    check: () => ({ ok: false, note: 'The File System Access picker API is not available on iOS.', platformGap: true }),
    notes: [
      'The <input type="file"> element works everywhere.',
      'A download link sends the file to the Files app or share sheet.',
      'OPFS is available but is not user-visible.'
    ],
    code: `// Desktop Chromium only:
const [handle] = await showOpenFilePicker();
const file = await handle.getFile();`
  },
  {
    id: 'downloads',
    cat: 'storage',
    name: 'File downloads',
    tagline: 'Generate a file on the device.',
    desc: 'Blob URLs combined with the download attribute let the app generate and save a file without a server. On iOS, downloads land in the Files app and may open the share sheet depending on the type.',
    icon: 'download',
    iosSupport: '9',
    check: () => ({ ok: 'download' in document.createElement('a'), note: 'Anchor downloads are supported.' }),
    demo: 'downloads',
    notes: [
      'Use a descriptive filename and correct MIME type.',
      'For images, navigator.share({ files }) is often a better iOS hand-off.',
      'Revoke object URLs when you are done.'
    ],
    code: `const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'atlas-export.json';
a.click();
URL.revokeObjectURL(url);`
  },

  /* ---------------------------------------------------------------------- */
  /* Device & sensors                                                       */
  /* ---------------------------------------------------------------------- */
  {
    id: 'geolocation',
    cat: 'device',
    name: 'Geolocation',
    tagline: 'Where in the world is the app?',
    desc: 'The Geolocation API returns latitude, longitude, accuracy and optionally altitude, speed and heading. iOS prompts for permission and requires HTTPS.',
    icon: 'map',
    bcd: ['api.Geolocation'],
    requires: ['permission', 'https'],
    check: () => ({ ok: 'geolocation' in navigator, note: 'Geolocation is available; permission is requested on use.' }),
    demo: 'geolocation',
    notes: [
      'getCurrentPosition returns a single fix; watchPosition streams updates.',
      'High accuracy can take a few seconds and uses more power.',
      'Permission is per-origin and can be reset in Settings → Safari.'
    ],
    code: `navigator.geolocation.getCurrentPosition(
  (pos) => console.log(pos.coords.latitude, pos.coords.longitude),
  (err) => console.error(err),
  { enableHighAccuracy: true, timeout: 15000 }
);`
  },
  {
    id: 'device-motion',
    cat: 'device',
    name: 'Device motion',
    tagline: 'Acceleration and rotation, live.',
    desc: 'devicemotion reports acceleration including gravity and rotation rates. Since iOS 13 the page must request permission from a user gesture. On iOS 14.5+ the requestPermission API is available.',
    icon: 'motion',
    bcd: ['api.DeviceMotionEvent', 'api.DeviceMotionEvent.requestPermission_static'],
    requires: ['permission', 'gesture', 'https'],
    check: () => ({ ok: 'DeviceMotionEvent' in window, note: 'DeviceMotionEvent is available.' }),
    demo: 'motion',
    featured: true,
    notes: [
      'Call DeviceMotionEvent.requestPermission() directly inside the tap handler.',
      'Shake detection is a popular use, but filter the signal carefully.',
      'An installed web app retains the permission per origin.'
    ],
    code: `const state = await DeviceMotionEvent.requestPermission();
if (state === 'granted') {
  addEventListener('devicemotion', (event) => {
    const { x, y, z } = event.accelerationIncludingGravity;
  });
}`
  },
  {
    id: 'device-orientation',
    cat: 'device',
    name: 'Device orientation',
    tagline: 'Compass heading and tilt.',
    desc: 'deviceorientation reports alpha, beta and gamma angles. On iOS, request permission with DeviceOrientationEvent.requestPermission() from a tap. Absolute orientation is available where the magnetometer is.',
    icon: 'compass',
    bcd: ['api.DeviceOrientationEvent', 'api.DeviceOrientationEvent.requestPermission_static'],
    requires: ['permission', 'gesture', 'https'],
    check: () => ({ ok: 'DeviceOrientationEvent' in window, note: 'DeviceOrientationEvent is available.' }),
    demo: 'orientation',
    notes: [
      'alpha is the compass direction; beta is front-to-back tilt; gamma is left-to-right.',
      'Values are noisy; smooth them with a low-pass filter.',
      'Screen orientation is separate from device orientation.'
    ],
    code: `const state = await DeviceOrientationEvent.requestPermission();
if (state === 'granted') {
  addEventListener('deviceorientation', (e) => {
    console.log(e.alpha, e.beta, e.gamma);
  });
}`
  },
  {
    id: 'wake-lock',
    cat: 'device',
    name: 'Screen Wake Lock',
    tagline: 'Keep the screen awake.',
    desc: 'The Screen Wake Lock API prevents the display from sleeping while the page is visible. iOS 16.4 added it in Safari; iOS 18.4 fixed it inside Home Screen web apps. Release the lock when hidden.',
    icon: 'sun',
    bcd: ['api.WakeLock'],
    requires: ['gesture', 'https'],
    check: () => ({ ok: 'wakeLock' in navigator, note: 'navigator.wakeLock is available.' }),
    demo: 'wakelock',
    featured: true,
    notes: [
      'The lock is automatically released when the page is hidden.',
      'Re-acquire on visibilitychange if the user still needs it.',
      'Not suitable for background execution — it only keeps the display on.'
    ],
    code: `let lock = await navigator.wakeLock.request('screen');
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible') {
    lock = await navigator.wakeLock.request('screen');
  }
});`
  },
  {
    id: 'fullscreen',
    cat: 'device',
    name: 'Fullscreen API',
    tagline: 'Remove every pixel of chrome.',
    desc: 'requestFullscreen() works on iPad from iOS 16.4 and in desktop Safari. On iPhone, Safari does not expose it for arbitrary elements; use the standalone display mode instead.',
    icon: 'maximize',
    bcd: ['api.Element.requestFullscreen'],
    requires: ['gesture'],
    check: () => ({
      ok: document.fullscreenEnabled === true && !/iPhone/.test(navigator.userAgent),
      note: document.fullscreenEnabled ? 'Fullscreen is enabled in this context.' : 'Not available on iPhone Safari.',
      partial: isIOS() && !document.fullscreenEnabled
    }),
    demo: 'fullscreen',
    notes: [
      'On iPad, a floating overlay button appears and cannot be disabled.',
      'Standalone mode already removes the browser chrome.',
      'CSS can also use the :fullscreen pseudo-class.'
    ],
    code: `if (element.requestFullscreen) {
  await element.requestFullscreen();
}`
  },
  {
    id: 'screen-orientation',
    cat: 'device',
    name: 'Screen orientation',
    tagline: 'Read the angle and orientation type.',
    desc: 'screen.orientation reports portrait/landscape and the current angle, and fires change events. Read support is available on iOS 16.4+. Locking remains unavailable.',
    icon: 'rotate',
    bcd: ['api.ScreenOrientation'],
    check: () => ({ ok: 'orientation' in screen, note: 'screen.orientation is available.' }),
    demo: 'environment',
    notes: [
      'Orientation types include portrait-primary, landscape-secondary and more.',
      'The angle is 0, 90, 180 or 270.',
      'Use it to tune layout, not to force rotation.'
    ],
    code: `console.log(screen.orientation.type, screen.orientation.angle);
screen.orientation.addEventListener('change', render);`
  },
  {
    id: 'pointer',
    cat: 'device',
    name: 'Pointer events',
    tagline: 'Touch, pencil and mouse, unified.',
    desc: 'Pointer events report coordinates, pressure, tilt and pointer type. On iPad, Apple Pencil pressure and altitude are exposed, enabling drawing and handwriting demos without extra APIs.',
    icon: 'eye',
    bcd: ['api.PointerEvent'],
    check: () => ({ ok: 'PointerEvent' in window, note: 'Pointer events are available.' }),
    demo: 'touchpad',
    notes: [
      'Use setPointerCapture to keep receiving moves outside the element.',
      'touch-action: none prevents the browser from scrolling while you draw.',
      'pressure is 0.5 for a finger without force sensors; Pencil values are richer.'
    ],
    code: `canvas.addEventListener('pointermove', (event) => {
  draw(event.offsetX, event.offsetY,
       event.pressure, event.pointerType);
});`
  },
  {
    id: 'gamepad',
    cat: 'device',
    name: 'Gamepad API',
    tagline: 'Bluetooth controllers on iOS.',
    desc: 'The Gamepad API reports connected controllers, axes and buttons. iOS supports Bluetooth gamepads, including Xbox and PlayStation controllers, and exposes them to Safari.',
    icon: 'gamepad',
    bcd: ['api.Navigator.getGamepads', 'api.Gamepad'],
    check: () => ({ ok: 'getGamepads' in navigator, note: 'navigator.getGamepads() is available.' }),
    demo: 'gamepad',
    notes: [
      'Press a button on the controller to make it visible to the page.',
      'Poll with requestAnimationFrame; there is no reliable change event for all axes.',
      'Map buttons to the standard gamepad layout when possible.'
    ],
    code: `addEventListener('gamepadconnected', (event) => {
  const pad = event.gamepad;
  console.log(pad.id, pad.mapping);
});`
  },
  {
    id: 'clipboard',
    cat: 'device',
    name: 'Clipboard',
    tagline: 'Copy, paste, no plugins.',
    desc: 'The async Clipboard API writes and reads text (and images on some platforms) with permission. On iOS, clipboard reads can trigger a paste prompt; writes must happen inside a user gesture.',
    icon: 'clipboard',
    bcd: ['api.Clipboard', 'api.Clipboard.writeText', 'api.Clipboard.readText'],
    requires: ['gesture'],
    check: () => ({ ok: !!navigator.clipboard, note: 'navigator.clipboard is available.' }),
    demo: 'clipboard',
    notes: [
      'readText() may show the iOS paste UI.',
      'navigator.clipboard.write() can handle images and HTML with ClipboardItem.',
      'A secure context is required.'
    ],
    code: `await navigator.clipboard.writeText('Hello from PWA Atlas');
const text = await navigator.clipboard.readText();`
  },
  {
    id: 'device-info',
    cat: 'device',
    name: 'Screen & device info',
    tagline: 'The shape of the glass.',
    desc: 'Screen dimensions, device pixel ratio, colour gamut, language, timezone, touch points, CPU cores and display mode form a useful runtime fingerprint. The atlas uses them to tailor layout and explain results.',
    icon: 'phone',
    iosSupport: '3.2',
    check: () => ({ ok: true, note: 'Device and screen metrics are readable.' }),
    demo: 'environment',
    notes: [
      'The user agent is frozen and reduced on iOS; feature detection is more reliable.',
      'deviceMemory is not exposed by Safari.',
      'Respect prefers-reduced-motion and prefers-color-scheme.'
    ],
    code: `const info = {
  viewport: [innerWidth, innerHeight],
  dpr: devicePixelRatio,
  gamut: matchMedia('(color-gamut: p3)').matches,
  mode: navigator.standalone ? 'standalone' : 'browser'
};`
  },
  {
    id: 'visual-viewport',
    cat: 'device',
    name: 'Visual viewport',
    tagline: 'Track the on-screen keyboard.',
    desc: 'The Visual Viewport API reports the part of the page actually visible, including pinch-zoom and the software keyboard. It helps keep inputs and bottom bars in view when the keyboard appears.',
    icon: 'keyboard',
    bcd: ['api.VisualViewport'],
    check: () => ({ ok: 'visualViewport' in window, note: 'window.visualViewport is available.' }),
    demo: 'visual-viewport',
    notes: [
      'Listen to resize and scroll events on visualViewport.',
      'Combine with the interactive-widget=resizes-content viewport hint.',
      'Position fixed elements using the visual viewport offset on iOS.'
    ],
    code: `visualViewport.addEventListener('resize', () => {
  document.documentElement.style.setProperty(
    '--keyboard', (innerHeight - visualViewport.height) + 'px'
  );
});`
  },
  {
    id: 'permissions',
    cat: 'device',
    name: 'Permissions API',
    tagline: 'Query permission state without prompting.',
    desc: 'navigator.permissions.query() reports granted, denied or prompt for supported permission names. Safari 16 adds it on iOS, though only a subset of names are queryable.',
    icon: 'shield',
    bcd: ['api.Permissions', 'api.Permissions.query'],
    check: () => ({ ok: !!navigator.permissions, note: 'navigator.permissions is available.' }),
    demo: 'permissions',
    notes: [
      'Notifications, geolocation, camera and microphone are the useful names.',
      'A “prompt” state means the user has not decided yet.',
      'Listen to the change event to react to Settings changes.'
    ],
    code: `const status = await navigator.permissions.query({
  name: 'geolocation'
});
status.addEventListener('change', () => {
  console.log(status.state);
});`
  },
  {
    id: 'online-offline',
    cat: 'device',
    name: 'Online / offline events',
    tagline: 'Know when the network comes back.',
    desc: 'navigator.onLine and the online/offline events provide a coarse connectivity signal. They do not prove that the server is reachable, so pair them with a request test.',
    icon: 'wifi',
    bcd: ['api.Navigator.onLine'],
    check: () => ({ ok: 'onLine' in navigator, note: 'Connectivity events are available.' }),
    demo: 'offline',
    notes: [
      'Events fire on window and are also available on workers.',
      'Use a small fetch to distinguish a captive portal from real connectivity.',
      'Queue writes while offline and replay them with an idempotency key.'
    ],
    code: `addEventListener('online', () => syncOutbox());
addEventListener('offline', () => showOfflineBadge());`
  },
  {
    id: 'vibration',
    cat: 'device',
    name: 'Vibration',
    tagline: 'Haptic pulses from the web.',
    desc: 'The Vibration API is not implemented by Safari on iOS. Haptics are reserved for native apps and system interactions; web pages cannot trigger the Taptic Engine.',
    icon: 'activity',
    bcd: ['api.Navigator.vibrate'],
    check: () => ({ ok: false, note: 'navigator.vibrate is not available on iOS.', platformGap: true }),
    demo: 'vibration',
    notes: [
      'Android Chromium supports navigator.vibrate().',
      'Use visual or audio feedback as the iOS fallback.',
      'The API is a no-op in cross-origin iframes without permission.'
    ],
    code: `navigator.vibrate?.([100, 50, 100]);
// iOS Safari: undefined`
  },
  {
    id: 'battery',
    cat: 'device',
    name: 'Battery status',
    tagline: 'Charge level and charging state.',
    desc: 'The Battery Status API is not supported by Safari. Use it only as progressive enhancement, and always have a battery-neutral design.',
    icon: 'battery',
    bcd: ['api.Navigator.getBattery', 'api.BatteryManager'],
    check: () => ({ ok: 'getBattery' in navigator, note: 'Battery status is not exposed on iOS.', platformGap: true }),
    notes: [
      'Available in Chromium desktop and some Android browsers.',
      'Fingerprinting concerns have led to reduced support.',
      'A low-power mode is not observable from the web.'
    ],
    code: `const battery = await navigator.getBattery?.();
console.log(battery?.level, battery?.charging);`
  },
  {
    id: 'network-info',
    cat: 'device',
    name: 'Network Information',
    tagline: 'Effective connection type.',
    desc: 'navigator.connection exposes effective type, downlink and saveData in Chromium. Safari does not implement it, so adapt using observed request timings and the online/offline signal instead.',
    icon: 'wifi',
    bcd: ['api.Navigator.connection'],
    check: () => ({ ok: 'connection' in navigator, note: 'Network Information is not exposed on iOS.', platformGap: true }),
    notes: [
      'Measure real requests rather than guessing from a label.',
      'Save-Data hints are not available on iOS.',
      'Use responsive images and lazy loading universally.'
    ],
    code: `const type = navigator.connection?.effectiveType;
// iOS Safari: undefined`
  },
  {
    id: 'idle-detection',
    cat: 'device',
    name: 'Idle detection',
    tagline: 'Know when the user steps away.',
    desc: 'The Idle Detection API is not supported on iOS and remains limited elsewhere. Use the Page Visibility API and inactivity timers inside the page instead.',
    icon: 'eye',
    bcd: ['api.IdleDetector'],
    check: () => ({ ok: 'IdleDetector' in window, note: 'Idle detection is not available on iOS.', platformGap: true }),
    notes: [
      'Page Visibility is the reliable cross-platform signal.',
      'Do not lock or log users out solely on an idle heuristic.',
      'Background tabs are throttled aggressively on iOS.'
    ],
    code: `document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseRealtimeSession();
});`
  },

  /* ---------------------------------------------------------------------- */
  /* Camera, mic & media                                                    */
  /* ---------------------------------------------------------------------- */
  {
    id: 'camera',
    cat: 'media',
    name: 'Camera',
    tagline: 'Live video inside the web app.',
    desc: 'getUserMedia({ video: true }) opens the camera after permission. On iOS it works in Safari and in Home Screen web apps. Use facingMode to choose the front or rear camera and a canvas to capture frames.',
    icon: 'camera',
    bcd: ['api.MediaDevices.getUserMedia'],
    requires: ['permission', 'https', 'gesture'],
    check: () => ({ ok: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), note: 'getUserMedia is available.' }),
    demo: 'camera',
    featured: true,
    notes: [
      'The page must be in a secure context.',
      'Stop tracks when you leave the screen — iOS shows a green privacy indicator.',
      'Video plays inline with playsinline and muted attributes.'
    ],
    code: `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: 'environment' },
  audio: false
});
video.srcObject = stream;
await video.play();`
  },
  {
    id: 'microphone',
    cat: 'media',
    name: 'Microphone',
    tagline: 'Capture and analyse audio.',
    desc: 'An audio getUserMedia stream can feed an AnalyserNode for a live level meter or a MediaRecorder for a clip. iOS prompts for microphone access and supports both.',
    icon: 'mic',
    bcd: ['api.MediaDevices.getUserMedia', 'api.AudioContext'],
    requires: ['permission', 'https', 'gesture'],
    check: () => ({ ok: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), note: 'Microphone capture is available.' }),
    demo: 'microphone',
    featured: true,
    notes: [
      'Create or resume the AudioContext inside the tap handler.',
      'Use echoCancellation and noiseSuppression constraints for voice.',
      'Recording formats vary; check MediaRecorder.isTypeSupported().'
    ],
    code: `const stream = await navigator.mediaDevices.getUserMedia({
  audio: { echoCancellation: true, noiseSuppression: true }
});
const recorder = new MediaRecorder(stream);
recorder.ondataavailable = (e) => chunks.push(e.data);
recorder.start();`
  },
  {
    id: 'media-recorder',
    cat: 'media',
    name: 'MediaRecorder',
    tagline: 'Record video or audio to a file.',
    desc: 'MediaRecorder turns a MediaStream into encoded chunks. Safari supports audio and video recording on iOS 14+. Combine it with a canvas captureStream to export a rendered animation.',
    icon: 'video',
    bcd: ['api.MediaRecorder'],
    requires: ['permission', 'gesture'],
    check: () => ({ ok: 'MediaRecorder' in window, note: 'MediaRecorder is available.' }),
    demo: 'microphone',
    notes: [
      'Safari commonly produces audio/mp4; Chromium prefers audio/webm.',
      'Call requestData() before stop() if you need the last chunk.',
      'Blob URLs can be played back or shared as files.'
    ],
    code: `const recorder = new MediaRecorder(stream);
const chunks = [];
recorder.ondataavailable = (e) => chunks.push(e.data);
recorder.onstop = () => {
  const blob = new Blob(chunks, { type: recorder.mimeType });
  audio.src = URL.createObjectURL(blob);
};
recorder.start();`
  },
  {
    id: 'file-capture',
    cat: 'media',
    name: 'Native camera capture',
    tagline: 'Open the camera with one input.',
    desc: 'An input with accept="image/*" and capture="environment" opens the iOS camera directly. This is the simplest path to a photo and requires no permission code — iOS handles the picker.',
    icon: 'image',
    iosSupport: '6',
    check: () => ({ ok: 'capture' in document.createElement('input'), note: 'The capture attribute is supported.' }),
    demo: 'file-capture',
    notes: [
      'The user can still choose the photo library if the OS offers it.',
      'Use multiple to allow several images at once.',
      'File inputs work in installed web apps.'
    ],
    code: `<input type="file" accept="image/*"
       capture="environment">`
  },
  {
    id: 'web-audio',
    cat: 'media',
    name: 'Web Audio',
    tagline: 'Synthesis, analysis, effects.',
    desc: 'The Web Audio API provides oscillators, filters, analysers and precise scheduling. It is the engine behind the microphone meter and the synth in this demo.',
    icon: 'music',
    bcd: ['api.AudioContext'],
    requires: ['gesture'],
    check: () => ({ ok: !!(window.AudioContext || window.webkitAudioContext), note: 'Web Audio is available.' }),
    demo: 'web-audio',
    notes: [
      'AudioContext starts suspended until a user gesture.',
      'Connect an AnalyserNode to visualise the waveform.',
      'Use exponential ramps to avoid clicks and pops.'
    ],
    code: `const ctx = new AudioContext();
const osc = ctx.createOscillator();
const gain = ctx.createGain();
osc.connect(gain).connect(ctx.destination);
osc.start();
await ctx.resume();`
  },
  {
    id: 'media-session',
    cat: 'media',
    name: 'Media Session',
    tagline: 'Now Playing on the Lock Screen.',
    desc: 'The Media Session API supplies metadata and action handlers for the system Now Playing card. On iOS it can surface title, artist, artwork and play/pause controls for audio and video.',
    icon: 'volume',
    bcd: ['api.MediaSession'],
    check: () => ({ ok: 'mediaSession' in navigator, note: 'navigator.mediaSession is available.' }),
    demo: 'pip',
    notes: [
      'Artwork should include a square image and a type.',
      'Register action handlers for play, pause, seek and next.',
      'Metadata is most useful for real audio playback, not silent video.'
    ],
    code: `navigator.mediaSession.metadata = new MediaMetadata({
  title: 'PWA Atlas',
  artist: 'On iOS',
  artwork: [{ src: './assets/media/ar-poster.png', sizes: '1200x1200', type: 'image/png' }]
});
navigator.mediaSession.setActionHandler('play', () => video.play());`
  },
  {
    id: 'picture-in-picture',
    cat: 'media',
    name: 'Picture in Picture',
    tagline: 'Float video over other apps.',
    desc: 'iOS 13.4+ supports Picture in Picture for web video. Safari exposes webkitSetPresentationMode in some versions; the standard requestPictureInPicture() is available when the video can be presented.',
    icon: 'cast',
    bcd: ['api.HTMLVideoElement.requestPictureInPicture'],
    requires: ['gesture'],
    check: () => ({ ok: 'pictureInPictureEnabled' in document || 'webkitSetPresentationMode' in HTMLVideoElement.prototype, note: 'Picture in Picture primitives are present.' }),
    demo: 'pip',
    featured: true,
    notes: [
      'The video must have audio or be playing to enter PiP.',
      'playsinline keeps the video in the page until PiP is requested.',
      'PiP continues when the user switches apps.'
    ],
    code: `const video = document.querySelector('video');
await video.play();
if (video.requestPictureInPicture) {
  await video.requestPictureInPicture();
} else {
  video.webkitSetPresentationMode('picture-in-picture');
}`
  },
  {
    id: 'speech-synthesis',
    cat: 'media',
    name: 'Speech synthesis',
    tagline: 'Give the app a voice.',
    desc: 'speechSynthesis turns text into spoken audio using the system voices. On iOS, voices load asynchronously and speech must begin from a user gesture in most cases.',
    icon: 'volume',
    bcd: ['api.SpeechSynthesis'],
    requires: ['gesture'],
    check: () => ({ ok: 'speechSynthesis' in window, note: 'Speech synthesis is available.' }),
    demo: 'speech',
    notes: [
      'Populate the voice list from the voiceschanged event.',
      'Siri voices are not exposed to the Web Speech API.',
      'Pause and resume support varies by voice.'
    ],
    code: `const utterance = new SpeechSynthesisUtterance(
  'Every capability, one home screen.'
);
utterance.rate = 1;
utterance.voice = speechSynthesis.getVoices()[0];
speechSynthesis.speak(utterance);`
  },
  {
    id: 'speech-recognition',
    cat: 'media',
    name: 'Speech recognition',
    tagline: 'Turn voice into text.',
    desc: 'Safari exposes webkitSpeechRecognition on iOS 14.5+. Recognition can run through Apple’s servers, requires microphone permission, and returns interim and final transcripts.',
    icon: 'mic',
    bcd: ['api.SpeechRecognition', 'api.SpeechRecognitionEvent'],
    requires: ['permission', 'gesture', 'https'],
    check: () => ({ ok: !!(window.SpeechRecognition || window.webkitSpeechRecognition), note: 'Speech recognition is available.' }),
    demo: 'speech',
    notes: [
      'The API is prefixed as webkitSpeechRecognition in Safari.',
      'Call start() from a tap and handle onerror for no-speech.',
      'Continuous recognition may stop after a pause; restart if needed.'
    ],
    code: `const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = new Recognition();
recognition.interimResults = true;
recognition.onresult = (event) => {
  transcript.textContent = event.results[0][0].transcript;
};
recognition.start();`
  },
  {
    id: 'screen-capture',
    cat: 'media',
    name: 'Screen capture',
    tagline: 'Share a display or window.',
    desc: 'getDisplayMedia() captures a screen, window or tab. Safari 27 adds it to iOS for the first time; availability may depend on the device and context. Always ask the user before capturing.',
    icon: 'cast',
    bcd: ['api.MediaDevices.getDisplayMedia'],
    requires: ['gesture', 'permission'],
    check: () => ({ ok: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia), note: 'getDisplayMedia is available.' }),
    demo: 'screen-capture',
    notes: [
      'The picker is controlled by the OS and cannot be bypassed.',
      'Stop the track when capture ends and show a clear indicator.',
      'Screen capture is sensitive; never start it automatically.'
    ],
    code: `const stream = await navigator.mediaDevices.getDisplayMedia({
  video: true
});
video.srcObject = stream;`
  },
  {
    id: 'webcodecs',
    cat: 'media',
    name: 'WebCodecs',
    tagline: 'Low-level audio and video codecs.',
    desc: 'WebCodecs exposes VideoDecoder, AudioDecoder and related interfaces for custom streaming and editing. Safari 16.4 added VideoDecoder; audio decoding arrived in iOS 26.',
    icon: 'video',
    bcd: ['api.VideoDecoder', 'api.AudioDecoder'],
    check: () => ({ ok: 'VideoDecoder' in window, note: 'VideoDecoder is available.' }),
    notes: [
      'You are responsible for demuxing the container.',
      'Encoders are not universally available; check for VideoEncoder.',
      'Useful for frame-accurate editing, not for simple playback.'
    ],
    code: `if ('VideoDecoder' in window) {
  const decoder = new VideoDecoder({
    output: (frame) => { draw(frame); frame.close(); },
    error: console.error
  });
  decoder.configure({ codec: 'avc1.42E01E' });
}`
  },

  /* ---------------------------------------------------------------------- */
  /* Sharing & integration                                                  */
  /* ---------------------------------------------------------------------- */
  {
    id: 'web-share',
    cat: 'share',
    name: 'Web Share',
    tagline: 'Hand text and links to iOS.',
    desc: 'navigator.share() opens the native iOS share sheet with a title, text and URL. Must be called from a user gesture. It is the cleanest bridge from a web app to Messages, Mail and other installed apps.',
    icon: 'share',
    bcd: ['api.Navigator.share'],
    requires: ['gesture'],
    check: () => ({ ok: typeof navigator.share === 'function', note: 'navigator.share is available.' }),
    demo: 'share',
    featured: true,
    notes: [
      'handle AbortError when the user dismisses the sheet.',
      'You cannot choose the target app; iOS decides.',
      'Share text and URL separately — some targets drop one.'
    ],
    code: `await navigator.share({
  title: 'PWA Atlas',
  text: 'Every PWA capability, on iOS.',
  url: location.href
});`
  },
  {
    id: 'web-share-files',
    cat: 'share',
    name: 'Share files',
    tagline: 'Send a generated image or document.',
    desc: 'navigator.canShare({ files }) tests file support, and navigator.share({ files }) opens the share sheet with real files. iOS supports sharing generated images and other documents from a web app.',
    icon: 'image',
    bcd: ['api.Navigator.canShare'],
    requires: ['gesture'],
    check: () => ({ ok: typeof navigator.canShare === 'function', note: 'File sharing support can be tested with canShare().' }),
    demo: 'share',
    notes: [
      'Always feature-test with a real File before showing the button.',
      'Files must be created in the page; arbitrary local paths are inaccessible.',
      'Include a fallback download for browsers without file sharing.'
    ],
    code: `const file = new File([blob], 'atlas.png', { type: 'image/png' });
if (navigator.canShare({ files: [file] })) {
  await navigator.share({ files: [file], title: 'PWA Atlas' });
}`
  },
  {
    id: 'share-target',
    cat: 'share',
    name: 'Web Share Target',
    tagline: 'Receive shares from other apps.',
    desc: 'A share_target in the manifest lets an installed app receive content from the OS share sheet. iOS Safari does not implement it, so there is no way for another app to share into a web app.',
    icon: 'share',
    bcd: ['manifests.webapp.share_target'],
    check: () => ({ ok: false, note: 'Web Share Target is not supported on iOS.', platformGap: true }),
    notes: [
      'Android Chromium supports GET and POST share targets.',
      'On iOS, share out with navigator.share instead.',
      'A custom URL scheme cannot be registered by a PWA.'
    ],
    code: `"share_target": {
  "action": "/share",
  "method": "POST",
  "enctype": "multipart/form-data",
  "params": { "title": "title", "text": "text", "url": "url" }
}`
  },
  {
    id: 'protocol-handlers',
    cat: 'share',
    name: 'Protocol handlers',
    tagline: 'Register a web+ scheme.',
    desc: 'The protocol_handlers manifest member registers a URL scheme so links can open the installed app. iOS Safari does not support it; web apps cannot claim system URL schemes.',
    icon: 'globe',
    bcd: ['manifests.webapp.protocol_handlers'],
    check: () => ({ ok: false, note: 'Protocol handlers are not supported on iOS.', platformGap: true }),
    notes: [
      'Only web+ schemes or explicitly allowed schemes are eligible elsewhere.',
      'Deep links into a PWA still work as normal HTTPS links.',
      'Universal Links require a native app and an Apple App Site Association file.'
    ],
    code: `"protocol_handlers": [{
  "protocol": "web+atlas",
  "url": "/open?target=%s"
}]`
  },
  {
    id: 'launch-handler',
    cat: 'share',
    name: 'Launch handler',
    tagline: 'Control how the app opens.',
    desc: 'The Launch Handler API lets an installed app choose between focusing an existing window, navigating it, or opening a new one. iOS Safari does not implement launch_handler.',
    icon: 'external',
    bcd: ['manifests.webapp.launch_handler'],
    check: () => ({ ok: false, note: 'Launch handling is not supported on iOS.', platformGap: true }),
    notes: [
      'iOS decides whether a Home Screen launch reuses the existing window.',
      'Use in-app routing to handle deep links and notification targets.',
      'A single-window launch is the iOS default.'
    ],
    code: `"launch_handler": {
  "client_mode": "navigate-existing"
}`
  },
  {
    id: 'file-handlers',
    cat: 'share',
    name: 'File handlers',
    tagline: 'Become the default app for a type.',
    desc: 'The file_handlers manifest member lets an installed app open files of specific MIME types from the OS. It is not supported on iOS; use a file input or the share sheet instead.',
    icon: 'file',
    bcd: ['manifests.webapp.file_handlers'],
    check: () => ({ ok: false, note: 'File handlers are not supported on iOS.', platformGap: true }),
    notes: [
      'Desktop Chromium supports file handling for installed apps.',
      'On iOS, files arrive through the document picker or share sheet.',
      'Accepting a file type in an input still works normally.'
    ],
    code: `"file_handlers": [{
  "action": "/open",
  "accept": { "image/png": [".png"] }
}]`
  },
  {
    id: 'contact-picker',
    cat: 'share',
    name: 'Contact Picker',
    tagline: 'Choose a contact, privately.',
    desc: 'The Contact Picker API lets a page select contacts with user consent. Safari exposes navigator.contacts only behind a flag on iOS and does not offer it to normal web apps.',
    icon: 'phone',
    iosSupport: 'none',
    check: () => ({ ok: 'contacts' in navigator, note: 'Contact picking is behind a flag and unavailable to web apps.', platformGap: true }),
    notes: [
      'Chromium supports it on Android.',
      'No contact data is exposed without an explicit picker gesture.',
      'Use a manual form as the universal fallback.'
    ],
    code: `const contacts = await navigator.contacts.select(
  ['name', 'tel'], { multiple: false }
);`
  },
  {
    id: 'ar',
    cat: 'share',
    name: 'AR Quick Look',
    tagline: 'Place a 3D object in the room.',
    desc: 'An anchor with rel="ar" pointing at a USDZ file opens iOS AR Quick Look, complete with placement, scaling, lighting and a share sheet. It is an iOS-only capability that works from a normal web page or an installed web app.',
    icon: 'cube',
    iosSupport: '12',
    requires: ['ios'],
    check: () => ({ ok: isIOS(), note: isIOS() ? 'AR Quick Look is available on this iPhone or iPad.' : 'AR Quick Look requires iOS or iPadOS.', partial: !isIOS() }),
    demo: 'ar',
    featured: true,
    notes: [
      'The link must be tapped directly; a download or new tab may not trigger Quick Look.',
      'Include an <img> child so non-iOS browsers have a visual fallback.',
      'USDZ files are uncompressed ZIP archives containing USD assets.'
    ],
    links: [{ label: 'Apple AR Quick Look', url: 'https://developer.apple.com/augmented-reality/quick-look/' }],
    code: `<a rel="ar" href="./assets/models/atlas-orb.usdz">
  <img src="./assets/media/ar-poster.png" alt="Open in AR">
</a>`
  },
  {
    id: 'calendar',
    cat: 'share',
    name: 'Calendar files',
    tagline: 'Add an event without an API.',
    desc: 'A generated .ics file downloads to the Files app and opens in Calendar with the event details. There is no web API to write directly to the user’s calendar, but the file hand-off works on iOS.',
    icon: 'calendar',
    iosSupport: '3.2',
    check: () => ({ ok: 'Blob' in window && 'download' in document.createElement('a'), note: 'Calendar files can be generated and downloaded.' }),
    demo: 'downloads',
    notes: [
      'Use text/calendar; charset=utf-8 and a .ics extension.',
      'Escape commas, semicolons and newlines in text fields.',
      'The user confirms the event in Calendar; nothing is written silently.'
    ],
    code: `const ics = 'BEGIN:VCALENDAR\\nVERSION:2.0\\n...';
downloadBlob(new Blob([ics], { type: 'text/calendar' }), 'atlas.ics');`
  },
  {
    id: 'apple-pay',
    cat: 'share',
    name: 'Apple Pay & Payment Request',
    tagline: 'Native checkout, when configured.',
    desc: 'Safari supports Apple Pay JS and the Payment Request API. Apple Pay requires a merchant identifier and server-side merchant validation, so PWA Atlas detects availability without charging anything.',
    icon: 'credit',
    iosSupport: '10.1',
    requires: ['server', 'https'],
    check: () => ({ ok: 'ApplePaySession' in window || 'PaymentRequest' in window, note: 'A payment surface is available; merchant validation is required for a real charge.' }),
    demo: 'payment',
    notes: [
      'You need an Apple Merchant ID and a validated merchant session.',
      'Payment Request with the applePay method wraps Apple Pay in a standard flow.',
      'Never collect card numbers in your own form.'
    ],
    links: [{ label: 'Apple Pay on the web', url: 'https://developer.apple.com/apple-pay/' }],
    code: `if (window.ApplePaySession?.canMakePayments()) {
  const session = new ApplePaySession(3, paymentRequest);
  session.begin();
}`
  },
  {
    id: 'passkeys',
    cat: 'share',
    name: 'Passkeys & WebAuthn',
    tagline: 'Sign in with Face ID.',
    desc: 'WebAuthn lets the app create and use passkeys protected by Face ID or Touch ID. Safari supports platform authenticators. PWA Atlas detects availability; a real registration needs a server-issued challenge and RP ID.',
    icon: 'key',
    bcd: ['api.PublicKeyCredential', 'api.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable_static'],
    requires: ['server', 'https'],
    check: () => ({ ok: 'PublicKeyCredential' in window, note: 'WebAuthn is available; registration needs a server challenge.' }),
    demo: 'passkeys',
    notes: [
      'The RP ID must be a registrable domain that matches the origin.',
      'Passkeys sync through iCloud Keychain when the user allows it.',
      'Conditional UI lets a passkey appear inside a username field.'
    ],
    links: [{ label: 'WebAuthn guide', url: 'https://webauthn.guide/' }],
    code: `const available = await PublicKeyCredential
  .isUserVerifyingPlatformAuthenticatorAvailable();

const credential = await navigator.credentials.create({
  publicKey: { challenge, rp: { id, name }, user, pubKeyCredParams }
});`
  },
  {
    id: 'credentials',
    cat: 'share',
    name: 'Credential Management',
    tagline: 'Store and retrieve sign-in state.',
    desc: 'The Credential Management API exposes stored passwords and federated credentials to the page with user mediation. Safari supports parts of it, but passkeys via WebAuthn are the modern path.',
    icon: 'lock',
    bcd: ['api.CredentialsContainer'],
    check: () => ({ ok: 'credentials' in navigator, note: 'navigator.credentials is available.' }),
    demo: 'passkeys',
    notes: [
      'Password credentials require explicit user mediation.',
      'Federated sign-in flows can use the API where supported.',
      'Use HTTPS and the Secure cookie attribute.'
    ],
    code: `const credential = await navigator.credentials.get({
  password: true,
  mediation: 'required'
});`
  },
  {
    id: 'installed-related-apps',
    cat: 'share',
    name: 'Installed related apps',
    tagline: 'Detect a companion native app.',
    desc: 'getInstalledRelatedApps() tells a web app whether a related native app is installed. It is not supported on iOS Safari, so use a universal link or a server-side check instead.',
    icon: 'phone',
    bcd: ['api.Navigator.getInstalledRelatedApps'],
    check: () => ({ ok: 'getInstalledRelatedApps' in navigator, note: 'Related-app detection is not available on iOS.', platformGap: true }),
    notes: [
      'Chromium supports it with a manifest related_applications entry.',
      'iOS can open a universal link but cannot enumerate installed apps.',
      'Avoid dark patterns that block the web experience.'
    ],
    code: `const apps = await navigator.getInstalledRelatedApps?.();`
  },

  /* ---------------------------------------------------------------------- */
  /* Graphics & compute                                                     */
  /* ---------------------------------------------------------------------- */
  {
    id: 'webgl',
    cat: 'graphics',
    name: 'WebGL 2',
    tagline: 'GPU rendering in a canvas.',
    desc: 'WebGL 2 exposes programmable GPU rendering with GLSL ES 3.0. Safari supports it on iOS 15+. It remains the most portable way to render 3D and GPU-accelerated effects on the web.',
    icon: 'cube',
    bcd: ['api.WebGL2RenderingContext'],
    check: () => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        const ok = !!gl;
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return { ok, note: ok ? 'A WebGL 2 context was created.' : 'WebGL 2 is not available.' };
      } catch (error) {
        return { ok: false, note: error.message };
      }
    },
    demo: 'webgl',
    featured: true,
    notes: [
      'Keep shaders small and watch for context loss.',
      'Use devicePixelRatio for crisp rendering, capped to avoid overheating.',
      'iOS may throttle GPU work in the background.'
    ],
    code: `const gl = canvas.getContext('webgl2', {
  antialias: true, alpha: false
});
gl.clearColor(0.02, 0.03, 0.04, 1);`
  },
  {
    id: 'webgpu',
    cat: 'graphics',
    name: 'WebGPU',
    tagline: 'Modern GPU compute and rendering.',
    desc: 'WebGPU brings explicit GPU pipelines and compute shaders to the web. Safari 26 adds it on iOS 26, making the iPhone a first-class WebGPU target. PWA Atlas renders a live triangle with a WGSL shader.',
    icon: 'bolt',
    bcd: ['api.GPU'],
    check: () => ({ ok: 'gpu' in navigator, note: 'navigator.gpu is exposed.' }),
    demo: 'webgpu',
    featured: true,
    notes: [
      'Requires a secure context.',
      'Adapters can be unavailable in low-power mode or inside some webviews.',
      'Use requestAdapter() and handle null gracefully.'
    ],
    links: [{ label: 'WebGPU spec', url: 'https://www.w3.org/TR/webgpu/' }],
    code: `const adapter = await navigator.gpu.requestAdapter();
const device = await adapter.requestDevice();
const context = canvas.getContext('webgpu');
context.configure({ device, format: navigator.gpu.getPreferredCanvasFormat() });`
  },
  {
    id: 'wasm',
    cat: 'graphics',
    name: 'WebAssembly',
    tagline: 'Near-native compute in the browser.',
    desc: 'WebAssembly runs compiled code alongside JavaScript with a compact binary format and predictable performance. This page ships a small module that computes Fibonacci numbers and a loop sum.',
    icon: 'terminal',
    iosSupport: '11',
    check: () => ({ ok: 'WebAssembly' in window, note: 'WebAssembly is available.' }),
    demo: 'wasm',
    notes: [
      'Safari 11 shipped WebAssembly; iOS 11+ supports it.',
      'Use streaming instantiation and fall back to ArrayBuffer.',
      'CSP needs wasm-unsafe-eval for compilation.'
    ],
    code: `const { instance } = await WebAssembly.instantiateStreaming(
  fetch('./assets/wasm/calc.wasm')
);
console.log(instance.exports.fib(30));`
  },
  {
    id: 'web-workers',
    cat: 'graphics',
    name: 'Web Workers',
    tagline: 'Keep the main thread responsive.',
    desc: 'Workers run JavaScript on another thread with message passing. Offload computation, parsing and image processing so scrolling and touch input stay smooth on iPhone.',
    icon: 'activity',
    bcd: ['api.Worker'],
    check: () => ({ ok: 'Worker' in window, note: 'Worker is available.' }),
    demo: 'worker',
    notes: [
      'Workers cannot touch the DOM.',
      'Use transferable objects to move large buffers without copying.',
      'Service workers are a different, network-focused worker type.'
    ],
    code: `const worker = new Worker('./js/worker.js', { type: 'classic' });
worker.postMessage({ n: 500000 });
worker.onmessage = (event) => console.log(event.data);`
  },
  {
    id: 'offscreen-canvas',
    cat: 'graphics',
    name: 'OffscreenCanvas',
    tagline: 'Render off the main thread.',
    desc: 'OffscreenCanvas moves canvas rendering into a worker. Transfer control once, then animate without blocking the UI. Safari 16.4 adds it to iOS.',
    icon: 'palette',
    bcd: ['api.OffscreenCanvas'],
    check: () => ({ ok: 'OffscreenCanvas' in window && 'transferControlToOffscreen' in HTMLCanvasElement.prototype, note: 'OffscreenCanvas is available.' }),
    demo: 'offscreen',
    notes: [
      'Transfer the canvas with postMessage(value, [canvas]).',
      'Rendering in a worker still uses the GPU.',
      'Useful for maps, dashboards and particle systems.'
    ],
    code: `const canvas = document.querySelector('canvas');
const offscreen = canvas.transferControlToOffscreen();
worker.postMessage({ canvas: offscreen }, [offscreen]);`
  },
  {
    id: 'compression',
    cat: 'graphics',
    name: 'Compression Streams',
    tagline: 'gzip and deflate in the browser.',
    desc: 'CompressionStream and DecompressionStream expose native gzip and deflate through the Streams API. Compress data before caching or uploading, and decompress without a library.',
    icon: 'download',
    bcd: ['api.CompressionStream'],
    check: () => ({ ok: 'CompressionStream' in window, note: 'CompressionStream is available.' }),
    demo: 'compression',
    notes: [
      'Use gzip for compatibility; deflate is slightly smaller.',
      'The output is a ReadableStream of Uint8Array chunks.',
      'Compressing small payloads can make them larger.'
    ],
    code: `const stream = new Blob([text]).stream()
  .pipeThrough(new CompressionStream('gzip'));
const compressed = await new Response(stream).arrayBuffer();`
  },
  {
    id: 'view-transitions',
    cat: 'graphics',
    name: 'View Transitions',
    tagline: 'Animate between app states.',
    desc: 'The View Transitions API snapshots the old and new DOM and animates between them. Safari 18 adds same-document transitions to iOS; PWA Atlas uses them for route changes and the demo below.',
    icon: 'spark',
    bcd: ['api.Document.startViewTransition'],
    check: () => ({ ok: typeof document.startViewTransition === 'function', note: 'document.startViewTransition is available.' }),
    demo: 'view-transitions',
    featured: true,
    notes: [
      'Give shared elements a unique view-transition-name.',
      'Respect prefers-reduced-motion; the browser can skip the animation.',
      'Cross-document transitions are a separate, newer capability.'
    ],
    code: `document.startViewTransition(() => {
  updateTheDOM();
});`
  },
  {
    id: 'web-animations',
    cat: 'graphics',
    name: 'Web Animations',
    tagline: 'Composited motion with a timeline.',
    desc: 'element.animate() creates hardware-accelerated keyframe animations with a playback control object. It is the same engine behind CSS animations, available from JavaScript.',
    icon: 'play',
    bcd: ['api.Element.animate'],
    check: () => ({ ok: 'animate' in Element.prototype, note: 'Element.animate is available.' }),
    demo: 'animations',
    notes: [
      'Use transform and opacity for smooth 60fps motion.',
      'animation.finished is a promise that resolves when playback ends.',
      'Pause, reverse and change playbackRate at runtime.'
    ],
    code: `const animation = element.animate([
  { transform: 'translateY(0) scale(1)' },
  { transform: 'translateY(-18px) scale(1.08)' }
], { duration: 600, easing: 'ease-out', fill: 'both' });`
  },
  {
    id: 'webrtc',
    cat: 'graphics',
    name: 'WebRTC',
    tagline: 'Peer-to-peer audio, video and data.',
    desc: 'RTCPeerConnection establishes encrypted peer-to-peer connections. Use it for calls, screen sharing and data channels. PWA Atlas runs a loopback data channel entirely in the page.',
    icon: 'radio',
    bcd: ['api.RTCPeerConnection'],
    check: () => ({ ok: 'RTCPeerConnection' in window, note: 'RTCPeerConnection is available.' }),
    demo: 'webrtc',
    notes: [
      'Signalling is not part of the API; you supply a channel.',
      'Media capture still needs camera/microphone permission.',
      'Loopback is a useful smoke test without a server.'
    ],
    code: `const pc = new RTCPeerConnection();
const channel = pc.createDataChannel('chat');
channel.onmessage = (e) => console.log(e.data);
channel.send('hello');`
  },
  {
    id: 'websocket',
    cat: 'graphics',
    name: 'WebSocket',
    tagline: 'A persistent, two-way connection.',
    desc: 'WebSocket upgrades an HTTP connection to a full-duplex channel. It is ideal for live collaboration, presence and streams when polling is too slow.',
    icon: 'radio',
    bcd: ['api.WebSocket'],
    check: () => ({ ok: 'WebSocket' in window, note: 'WebSocket is available.' }),
    notes: [
      'Use wss:// on HTTPS pages.',
      'Reconnect with exponential backoff and a heartbeat.',
      'For one-way streams, consider EventSource or fetch streaming.'
    ],
    code: `const ws = new WebSocket('wss://example.com/live');
ws.onopen = () => ws.send('hello');
ws.onmessage = (event) => console.log(event.data);`
  },
  {
    id: 'shared-array-buffer',
    cat: 'graphics',
    name: 'SharedArrayBuffer',
    tagline: 'Shared memory across threads.',
    desc: 'SharedArrayBuffer lets workers and the main thread share memory without copying. Safari supports it only in a cross-origin isolated context, which requires COOP and COEP response headers.',
    icon: 'layers',
    bcd: ['javascript.builtins.SharedArrayBuffer'],
    check: () => ({ ok: typeof SharedArrayBuffer !== 'undefined', note: window.crossOriginIsolated ? 'SharedArrayBuffer is available in this isolated context.' : 'Requires cross-origin isolation (COOP + COEP headers).', partial: !window.crossOriginIsolated }),
    notes: [
      'GitHub Pages cannot set custom COOP/COEP headers.',
      'Cloudflare Pages or a reverse proxy can add them.',
      'Atomics are only useful when the buffer is genuinely shared.'
    ],
    code: `// Requires: Cross-Origin-Opener-Policy: same-origin
//           Cross-Origin-Embedder-Policy: require-corp
const shared = new SharedArrayBuffer(1024);
const view = new Int32Array(shared);`
  },
  {
    id: 'webtransport',
    cat: 'graphics',
    name: 'WebTransport',
    tagline: 'Low-latency streams over HTTP/3.',
    desc: 'WebTransport provides multiplexed, low-latency, bidirectional streams over HTTP/3. Safari 26.4 adds it to iOS, useful for real-time gaming, conferencing and live data.',
    icon: 'activity',
    bcd: ['api.WebTransport'],
    check: () => ({ ok: 'WebTransport' in window, note: 'WebTransport is available.' }),
    notes: [
      'Requires an HTTP/3 server with WebTransport support.',
      'Certificates must be valid; serverCertificateHashes are restricted.',
      'Fall back to WebSocket or WebRTC when unavailable.'
    ],
    code: `const transport = new WebTransport('https://example.com/rt');
await transport.ready;
const stream = await transport.createBidirectionalStream();`
  },
  {
    id: 'eventsource',
    cat: 'graphics',
    name: 'Server-sent events',
    tagline: 'One-way live updates over HTTP.',
    desc: 'EventSource keeps a lightweight HTTP connection open for server-sent text events, with automatic reconnection. It is simpler than WebSocket for notifications and feeds.',
    icon: 'activity',
    bcd: ['api.EventSource'],
    check: () => ({ ok: 'EventSource' in window, note: 'EventSource is available.' }),
    notes: [
      'The server must send text/event-stream and keep the connection open.',
      'Reconnection is automatic; use the retry field to tune it.',
      'The connection limit per origin is small, so clean up unused streams.'
    ],
    code: `const source = new EventSource('/api/events');
source.onmessage = (event) => console.log(event.data);`
  },

  /* ---------------------------------------------------------------------- */
  /* Platform & UI                                                          */
  /* ---------------------------------------------------------------------- */
  {
    id: 'dark-mode',
    cat: 'platform',
    name: 'Dark mode',
    tagline: 'Follow the system appearance.',
    desc: 'prefers-color-scheme reports the system appearance. PWA Atlas also lets you override it, stores the choice locally, and updates the theme-color meta so the status bar matches.',
    icon: 'moon',
    bcd: ['css.at-rules.media.prefers-color-scheme'],
    check: () => ({ ok: typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches !== undefined, note: `System prefers ${matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'}.` }),
    demo: 'theme',
    notes: [
      'Use color-scheme so form controls and scrollbars follow.',
      'The media query also works in a Home Screen web app.',
      'Avoid pure black and pure white for large surfaces.'
    ],
    code: `if (matchMedia('(prefers-color-scheme: dark)').matches) {
  document.documentElement.dataset.theme = 'dark';
}`
  },
  {
    id: 'dynamic-viewport',
    cat: 'platform',
    name: 'Dynamic viewport units',
    tagline: 'dvh, svh and lvh for iOS chrome.',
    desc: 'Dynamic viewport units adapt to the collapsing Safari toolbar and the on-screen keyboard. dvh avoids the classic 100vh overflow on iPhone. PWA Atlas uses 100dvh for the app shell and sheets.',
    icon: 'phone',
    iosSupport: '15.4',
    check: () => ({ ok: css('height: 100dvh'), note: 'Dynamic viewport units are supported.' }),
    demo: 'environment',
    notes: [
      'svh is the small viewport, lvh the large one, dvh the current one.',
      'Combine with safe-area insets for full-screen layouts.',
      'The interactive-widget viewport hint changes keyboard resize behaviour.'
    ],
    code: `.sheet { height: 100dvh; }
.hero { min-height: 100svh; }`
  },
  {
    id: 'backdrop-filter',
    cat: 'platform',
    name: 'Backdrop blur',
    tagline: 'Frosted glass, natively.',
    desc: 'backdrop-filter blurs whatever sits behind an element. Safari has supported the prefixed version since iOS 9; the unprefixed property landed in Safari 18. PWA Atlas uses it for the top bar, tab bar and sheets.',
    icon: 'palette',
    bcd: ['css.properties.backdrop-filter'],
    check: () => ({ ok: css('backdrop-filter: blur(10px)') || css('-webkit-backdrop-filter: blur(10px)'), note: 'Backdrop blur is supported.' }),
    notes: [
      'Large blurred areas can cost GPU time on older iPhones.',
      'Always provide a readable fallback background.',
      'Combine with saturate() for a richer glass effect.'
    ],
    code: `.topbar {
  background: rgba(7, 8, 10, 0.72);
  -webkit-backdrop-filter: blur(24px) saturate(1.5);
  backdrop-filter: blur(24px) saturate(1.5);
}`
  },
  {
    id: 'container-queries',
    cat: 'platform',
    name: 'Container queries',
    tagline: 'Components that respond to their container.',
    desc: 'Container queries let a component adapt to the space it is placed in, not just the viewport. Safari 16 adds size container queries, ideal for cards reused across a dashboard.',
    icon: 'grid',
    bcd: ['css.at-rules.container'],
    check: () => ({ ok: css('container-type: inline-size'), note: 'Container queries are supported.' }),
    notes: [
      'Declare container-type: inline-size on the parent.',
      'Use cqi/cqw units for fluid type inside the container.',
      'Style queries are newer; check support separately.'
    ],
    code: `.card { container-type: inline-size; }
@container (min-width: 420px) {
  .card__body { grid-template-columns: 1fr 1fr; }
}`
  },
  {
    id: 'css-has',
    cat: 'platform',
    name: ':has() selector',
    tagline: 'Style a parent from its children.',
    desc: 'The :has() relational selector styles an element based on its descendants. Safari 15.4 adds it to iOS, enabling state-driven layouts without JavaScript.',
    icon: 'code',
    iosSupport: '15.4',
    check: () => ({ ok: css('selector(:has(*))'), note: ':has() is supported.' }),
    notes: [
      'Use it for form validation and card state, not complex selectors.',
      'Performance is generally good; avoid descendant-heavy universal selectors.',
      'Pair with :focus-within for accessible interactions.'
    ],
    code: `.card:has(.badge--new) {
  border-color: var(--accent);
}`
  },
  {
    id: 'color-mix',
    cat: 'platform',
    name: 'color-mix()',
    tagline: 'Blend colours in CSS.',
    desc: 'color-mix() blends two colours in a chosen colour space. Safari 16.2 adds it to iOS, making tinted surfaces and dynamic themes trivial without preprocessor variables.',
    icon: 'palette',
    bcd: ['css.types.color.color-mix'],
    check: () => ({ ok: css('color: color-mix(in srgb, red, blue)'), note: 'color-mix() is supported.' }),
    notes: [
      'Mix with transparent to create alpha variants.',
      'Use oklab for perceptually smoother blends.',
      'Provide a fallback colour for older engines.'
    ],
    code: `.button {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
}`
  },
  {
    id: 'popover',
    cat: 'platform',
    name: 'Popover API',
    tagline: 'Menus without a library.',
    desc: 'The popover attribute turns an element into a top-layer popover with light dismiss and focus management. Safari 17 adds it on iOS; 18.3 fixes light dismiss behaviour.',
    icon: 'layers',
    bcd: ['api.HTMLElement.popover'],
    check: () => ({ ok: 'popover' in HTMLElement.prototype, note: 'The Popover API is available.' }),
    demo: 'css',
    notes: [
      'Use popovertarget on a button to toggle it.',
      'Popovers render in the top layer above dialogs and stacking contexts.',
      'Anchor positioning can place them precisely in Safari 26+.'
    ],
    code: `<button popovertarget="menu">Open</button>
<div id="menu" popover>…</div>`
  },
  {
    id: 'scroll-animations',
    cat: 'platform',
    name: 'Scroll-driven animations',
    tagline: 'Motion tied to the scroll position.',
    desc: 'Scroll timelines and view timelines drive CSS animations from scroll progress. Safari 26 adds them to iOS, enabling progress bars and reveal effects without scroll listeners.',
    icon: 'activity',
    bcd: ['css.properties.scroll-timeline'],
    check: () => ({ ok: css('animation-timeline: scroll()') || css('animation-timeline: view()'), note: 'Scroll-driven animations are supported.' }),
    notes: [
      'Use animation-timeline: view() for reveal-on-scroll.',
      'Respect prefers-reduced-motion.',
      'Provide a static fallback for older iOS releases.'
    ],
    code: `.reveal {
  animation: fade-in linear both;
  animation-timeline: view();
  animation-range: entry 10% cover 30%;
}`
  },
  {
    id: 'reduced-motion',
    cat: 'platform',
    name: 'Reduced motion',
    tagline: 'Respect the accessibility setting.',
    desc: 'prefers-reduced-motion reports the system Reduce Motion setting. PWA Atlas disables the ticker, ambient grain, reveal animations and console tilt when it is on.',
    icon: 'eye',
    bcd: ['css.at-rules.media.prefers-reduced-motion'],
    check: () => ({ ok: true, note: `Reduce Motion is ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'on' : 'off'}.` }),
    notes: [
      'Reduce, do not necessarily remove, feedback.',
      'Pair with prefers-contrast and prefers-transparency where relevant.',
      'The setting can change while the app is open; listen for changes.'
    ],
    code: `@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
  }
}`
  },

  /* ---------------------------------------------------------------------- */
  /* Hardware & beyond                                                      */
  /* ---------------------------------------------------------------------- */
  {
    id: 'bluetooth',
    cat: 'hardware',
    name: 'Web Bluetooth',
    tagline: 'Pair with nearby BLE devices.',
    desc: 'Web Bluetooth gives pages access to Bluetooth Low Energy peripherals after a user-chosen device prompt. iOS Safari does not implement it; native apps use CoreBluetooth.',
    icon: 'bluetooth',
    bcd: ['api.Bluetooth'],
    check: () => ({ ok: 'bluetooth' in navigator, note: 'Web Bluetooth is not available on iOS.', platformGap: true }),
    notes: [
      'Chromium on desktop and Android supports it.',
      'Bluefy and similar browsers can bridge BLE on iOS.',
      'Prefer native apps for background BLE work.'
    ],
    code: `const device = await navigator.bluetooth.requestDevice({
  acceptAllDevices: true
});`
  },
  {
    id: 'usb',
    cat: 'hardware',
    name: 'WebUSB',
    tagline: 'Talk to USB devices.',
    desc: 'WebUSB exposes USB device I/O to the page. It is not available in Safari on iOS; Apple reserves USB accessory access for native apps and MFi programs.',
    icon: 'usb',
    bcd: ['api.USB'],
    check: () => ({ ok: 'usb' in navigator, note: 'WebUSB is not available on iOS.', platformGap: true }),
    notes: [
      'Chromium supports WebUSB on desktop and Android.',
      'Device drivers and permissions are still required.',
      'iOS can use USB accessories through native APIs.'
    ],
    code: `const device = await navigator.usb.requestDevice({ filters: [] });
await device.open();`
  },
  {
    id: 'hid',
    cat: 'hardware',
    name: 'WebHID',
    tagline: 'Custom human-interface devices.',
    desc: 'WebHID allows pages to read input reports and send output reports to HID devices. It is not supported on iOS Safari.',
    icon: 'gamepad',
    bcd: ['api.HID'],
    check: () => ({ ok: 'hid' in navigator, note: 'WebHID is not available on iOS.', platformGap: true }),
    notes: [
      'Useful for keyboards, controllers and specialist peripherals.',
      'Chromium supports it on desktop.',
      'Gamepad API covers standard controllers on iOS.'
    ],
    code: `const [device] = await navigator.hid.requestDevice({
  filters: [{ usagePage: 0x01, usage: 0x06 }]
});`
  },
  {
    id: 'nfc',
    cat: 'hardware',
    name: 'Web NFC',
    tagline: 'Read and write NDEF tags.',
    desc: 'Web NFC reads and writes NDEF tags from a web page. iOS Safari does not expose it; native apps use Core NFC, and Apple Pay uses the secure element.',
    icon: 'nfc',
    bcd: ['api.NDEFReader'],
    check: () => ({ ok: 'NDEFReader' in window, note: 'Web NFC is not available on iOS.', platformGap: true }),
    notes: [
      'Chromium on Android supports Web NFC.',
      'Background tag reading is a native iOS feature.',
      'QR codes are a portable fallback for physical interactions.'
    ],
    code: `const reader = new NDEFReader();
await reader.scan();
reader.onreading = (event) => console.log(event.message);`
  },
  {
    id: 'serial',
    cat: 'hardware',
    name: 'Web Serial',
    tagline: 'Connect to serial hardware.',
    desc: 'Web Serial reads from and writes to serial ports such as microcontrollers. It is not available on iOS Safari.',
    icon: 'usb',
    bcd: ['api.Serial'],
    check: () => ({ ok: 'serial' in navigator, note: 'Web Serial is not available on iOS.', platformGap: true }),
    notes: [
      'Chromium on desktop supports it.',
      'Common for Arduino, 3D printers and lab equipment.',
      'A native iOS app can use external accessories.'
    ],
    code: `const port = await navigator.serial.requestPort();
await port.open({ baudRate: 9600 });`
  },
  {
    id: 'midi',
    cat: 'hardware',
    name: 'Web MIDI',
    tagline: 'Connect MIDI instruments.',
    desc: 'Web MIDI gives pages access to MIDI input and output devices. Safari does not expose navigator.requestMIDIAccess on iOS; Core MIDI is available to native apps.',
    icon: 'music',
    bcd: ['api.MIDIAccess'],
    check: () => ({ ok: 'requestMIDIAccess' in navigator, note: 'Web MIDI is not available on iOS Safari.', platformGap: true }),
    notes: [
      'Chromium supports Web MIDI on desktop and Android.',
      'Some iOS browsers with native bridges expose it.',
      'Use Web Audio for sound generation.'
    ],
    code: `const access = await navigator.requestMIDIAccess();
for (const input of access.inputs.values()) {
  input.onmidimessage = (event) => console.log(event.data);
}`
  },
  {
    id: 'webxr',
    cat: 'hardware',
    name: 'WebXR',
    tagline: 'Immersive AR and VR sessions.',
    desc: 'WebXR exposes VR and AR device APIs. iOS Safari does not implement immersive WebXR; AR Quick Look and the model element cover simple 3D placement instead.',
    icon: 'cube',
    bcd: ['api.XRSystem'],
    check: () => ({ ok: 'xr' in navigator, note: 'WebXR is not available on iOS Safari.', platformGap: true }),
    notes: [
      'visionOS Safari supports some immersive WebXR experiences.',
      'AR Quick Look is the reliable iPhone AR path.',
      'WebGPU and WebGL power the 3D rendering underneath.'
    ],
    code: `const session = await navigator.xr?.requestSession('immersive-ar');`
  },
  {
    id: 'ambient-light',
    cat: 'hardware',
    name: 'Ambient light sensor',
    tagline: 'Adapt to the room brightness.',
    desc: 'The Ambient Light Sensor API is not exposed by Safari. Use prefers-color-scheme and let the OS manage display brightness.',
    icon: 'sun',
    bcd: ['api.AmbientLightSensor'],
    check: () => ({ ok: 'AmbientLightSensor' in window, note: 'Ambient light sensing is not available on iOS.', platformGap: true }),
    notes: [
      'Generic Sensor APIs are not implemented in Safari.',
      'Automatic brightness is controlled by iOS.',
      'Design for both very dark and very bright environments.'
    ],
    code: `const sensor = new AmbientLightSensor();
sensor.onreading = () => console.log(sensor.illuminance);`
  },

  /* ---------------------------------------------------------------------- */
  /* Security & privacy                                                     */
  /* ---------------------------------------------------------------------- */
  {
    id: 'secure-context',
    cat: 'security',
    name: 'Secure context',
    tagline: 'HTTPS is the key to the platform.',
    desc: 'Most powerful APIs — camera, geolocation, service workers, push, clipboard — require a secure context. HTTPS also enables the service worker scope and installability.',
    icon: 'lock',
    iosSupport: '11',
    check: () => ({ ok: isSecure(), note: isSecure() ? 'This page is a secure context.' : 'This page is not secure; sensitive APIs are blocked.' }),
    demo: 'security',
    notes: [
      'localhost is treated as secure for development.',
      'Mixed content is blocked by default.',
      'A secure context is necessary but not sufficient for every permission.'
    ],
    code: `console.log(window.isSecureContext); // true on HTTPS`
  },
  {
    id: 'csp',
    cat: 'security',
    name: 'Content Security Policy',
    tagline: 'Constrain what can execute.',
    desc: 'A CSP limits script, style, frame and network sources. PWA Atlas ships a strict meta CSP suitable for static hosting, including wasm-unsafe-eval for its WebAssembly demo.',
    icon: 'shield',
    iosSupport: '5.1',
    check: () => ({ ok: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'), note: 'A meta Content Security Policy is active.' }),
    demo: 'security',
    notes: [
      'Meta CSP cannot set frame-ancestors; use a header on hosts that allow it.',
      'Avoid unsafe-inline and unsafe-eval in production.',
      'GitHub Pages does not allow custom response headers.'
    ],
    code: `<meta http-equiv="Content-Security-Policy"
  content="default-src 'self';
           script-src 'self' 'wasm-unsafe-eval';
           object-src 'none'">`
  },
  {
    id: 'cross-origin-isolation',
    cat: 'security',
    name: 'Cross-origin isolation',
    tagline: 'Unlock shared memory and precise timers.',
    desc: 'Cross-origin isolation requires COOP: same-origin and COEP: require-corp response headers. It unlocks SharedArrayBuffer and high-resolution timers. Static GitHub Pages cannot set these headers.',
    icon: 'shield',
    iosSupport: '15.2',
    check: () => ({ ok: window.crossOriginIsolated === true, note: window.crossOriginIsolated ? 'This page is cross-origin isolated.' : 'Not isolated — requires COOP and COEP response headers.', partial: !window.crossOriginIsolated }),
    demo: 'security',
    notes: [
      'Embedded cross-origin resources must opt in with CORP or CORS.',
      'Cloudflare Pages and Netlify can add the headers via config.',
      'The atlas works without isolation; only SharedArrayBuffer is gated.'
    ],
    code: `Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp`
  },
  {
    id: 'trusted-types',
    cat: 'security',
    name: 'Trusted Types',
    tagline: 'Stop DOM XSS at the sink.',
    desc: 'Trusted Types require values passed to dangerous DOM sinks to be created through a policy. Safari 26 adds the API to iOS. It is most useful in large apps with user-generated HTML.',
    icon: 'shield',
    bcd: ['api.TrustedTypePolicyFactory'],
    check: () => ({ ok: 'trustedTypes' in window, note: 'Trusted Types is available.' }),
    demo: 'security',
    notes: [
      'Enable enforcement with require-trusted-types-for \'script\'.',
      'Audit innerHTML, insertAdjacentHTML and script URL sinks.',
      'Start in report-only mode before enforcing.'
    ],
    code: `const policy = trustedTypes.createPolicy('atlas', {
  createHTML: (input) => sanitize(input)
});
el.innerHTML = policy.createHTML(untrusted);`
  },
  {
    id: 'web-crypto',
    cat: 'security',
    name: 'Web Crypto',
    tagline: 'Hashing, keys and signatures.',
    desc: 'SubtleCrypto provides SHA-2, AES, ECDSA, HKDF and secure random values. Use it for integrity checks, encrypted local data and VAPID key generation — the push demo uses it.',
    icon: 'key',
    bcd: ['api.Crypto.subtle'],
    check: () => ({ ok: !!(crypto && crypto.subtle), note: 'crypto.subtle is available in this secure context.' }),
    demo: 'crypto',
    notes: [
      'Only available in secure contexts.',
      'Keys can be non-extractable, which is ideal for secrets.',
      'Use crypto.getRandomValues() for salts and identifiers.'
    ],
    code: `const digest = await crypto.subtle.digest(
  'SHA-256',
  new TextEncoder().encode('PWA Atlas')
);`
  }
];

raw.push(...EXTRA_CAPABILITIES);

/* ------------------------------------------------------------------------ */

const versionNumber = (value) => {
  if (value == null || value === false) return null;
  const match = String(value).match(/(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2] || 0) };
};

const compareVersions = (a, b) => {
  const av = versionNumber(a);
  const bv = versionNumber(b);
  if (!av || !bv) return 0;
  return av.major - bv.major || av.minor - bv.minor;
};

const normalizeBcd = (keys) => {
  if (!keys || !keys.length) return { state: 'unknown', note: 'No compatibility record.' };
  let best = null;
  let partial = false;
  let missing = false;
  let unsupported = false;
  let note = '';
  for (const key of keys) {
    const entry = supportData[key];
    if (!entry) { missing = true; continue; }
    if (!entry.v) { unsupported = true; continue; }
    if (entry.partial) partial = true;
    if (entry.note) note = entry.note;
    if (!best || compareVersions(entry.v, best.v) > 0) best = entry;
  }
  if (!best) {
    if (unsupported) return { state: 'no', note: note || 'Not supported by Safari on iOS.' };
    return { state: 'unknown', note: 'No compatibility record.' };
  }
  if (unsupported || missing) partial = true;
  return {
    state: partial ? 'partial' : 'yes',
    v: best.v,
    partial,
    note: note || ''
  };
};

const resolveIOS = (cap) => {
  if (cap.iosSupport) {
    if (cap.iosSupport === 'none') return { state: 'no', v: null, note: cap.iosNote || '' };
    if (cap.iosSupport.startsWith('partial:')) {
      return { state: 'partial', v: cap.iosSupport.split(':')[1], note: cap.iosNote || '' };
    }
    return { state: 'yes', v: cap.iosSupport, note: cap.iosNote || '' };
  }
  const record = normalizeBcd(cap.bcd);
  return { ...record, note: cap.iosNote || record.note || '' };
};

export const CAPABILITIES = raw.map((cap, index) => ({
  notes: [],
  links: [],
  ...cap,
  requirements: cap.requirements || cap.requires || [],
  index,
  ios: resolveIOS(cap)
}));

export const CAP_BY_ID = Object.fromEntries(CAPABILITIES.map((cap) => [cap.id, cap]));
export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((cat) => [cat.id, cat]));

export const STATUS = {
  ok: { label: 'Available', className: 'status--ok', filter: 'ok' },
  partial: { label: 'Partial', className: 'status--partial', filter: 'partial' },
  install: { label: 'Home Screen', className: 'status--install', filter: 'install' },
  'not-here': { label: 'Not here', className: 'status--neutral', filter: 'no' },
  no: { label: 'Not on iOS', className: 'status--no', filter: 'no' },
  unknown: { label: 'Unknown', className: 'status--neutral', filter: 'all' }
};

const runCheck = (cap) => {
  if (!cap.check) return { ok: true };
  try {
    const result = cap.check();
    if (result === true) return { ok: true };
    if (result === false) return { ok: false };
    return { ok: false, ...result };
  } catch (error) {
    return { ok: false, note: error.message || String(error) };
  }
};

export const evaluate = (cap) => {
  const live = runCheck(cap);
  let state = 'ok';
  if (cap.ios.state === 'no') {
    state = 'no';
  } else if (cap.requirements.includes('installed') && !installed()) {
    state = 'install';
  } else if (cap.ios.state === 'partial' || live.partial) {
    state = 'partial';
  } else if (live.ok) {
    state = 'ok';
  } else if (cap.ios.state === 'yes') {
    state = 'not-here';
  } else {
    state = 'unknown';
  }
  return { cap, live, state, status: STATUS[state] || STATUS.unknown };
};

export const evaluateAll = () => CAPABILITIES.map(evaluate);

export const scoreOf = (results) => {
  if (!results.length) return 0;
  const weight = { ok: 1, partial: 0.55, install: 0.12, 'not-here': 0, no: 0, unknown: 0.2 };
  const total = results.reduce((sum, item) => sum + (weight[item.state] ?? 0), 0);
  return Math.round((total / results.length) * 100);
};

export const countsOf = (results) => {
  const base = { ok: 0, partial: 0, install: 0, 'not-here': 0, no: 0, unknown: 0 };
  for (const item of results) base[item.state] = (base[item.state] || 0) + 1;
  return base;
};

export const iosLabel = (cap) => {
  if (cap.ios.state === 'no') return 'Not on iOS';
  if (cap.ios.state === 'unknown') return 'Unverified';
  if (!cap.ios.v) return 'Unverified';
  return `iOS ${String(cap.ios.v).replace(/\.0$/, '')}+${cap.ios.partial ? ' · partial' : ''}`;
};

export const currentIOS = () => iosVersion();

export const installedNow = installed;
export const isIOSNow = isIOS;
export const permissionProbe = permission;
