/* Additional platform surfaces kept in a separate module so the main atlas
   stays readable. These are appended to the registry's capability list. */

export const EXTRA_CAPABILITIES = [
  {
    id: 'install-prompt',
    cat: 'install',
    name: 'Install prompt API',
    tagline: 'A scripted install button.',
    desc: 'The beforeinstallprompt event lets a site hold the browser install prompt and trigger it from its own UI. Safari on iOS never fires it: installation is always the user’s Share → Add to Home Screen gesture.',
    icon: 'download',
    bcd: ['api.BeforeInstallPromptEvent'],
    check: () => ({ ok: 'BeforeInstallPromptEvent' in window, note: 'iOS Safari does not expose an install prompt event.', platformGap: true }),
    notes: [
      'On iOS, show a visual guide instead of waiting for an event.',
      'Chromium fires beforeinstallprompt after installability criteria are met.',
      'The event cannot force installation; it can only present the browser prompt.'
    ],
    code: `addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
});
// later, from a tap:
await deferredPrompt.prompt();`
  },
  {
    id: 'background-fetch',
    cat: 'offline',
    name: 'Background Fetch',
    tagline: 'Large downloads that survive the app.',
    desc: 'Background Fetch lets the browser continue a large download or upload after the page is closed, with progress surfaced by the OS. iOS Safari does not expose it; use a foreground fetch or a native download manager.',
    icon: 'download',
    bcd: ['api.BackgroundFetchManager'],
    check: () => ({ ok: 'BackgroundFetchManager' in window, note: 'Background Fetch is not available on iOS.', platformGap: true }),
    notes: [
      'Designed for media, maps and offline packs rather than small API calls.',
      'The OS controls scheduling and may pause on cellular.',
      'On iOS, downloads are handled by the Files app or a native background URLSession.'
    ],
    code: `const reg = await navigator.serviceWorker.ready;
const fetch = await reg.backgroundFetch.fetch('atlas-pack', [
  './assets/media/demo.mp4'
]);`
  },
  {
    id: 'web-locks',
    cat: 'storage',
    name: 'Web Locks',
    tagline: 'Coordinate work across tabs.',
    desc: 'The Web Locks API gives an origin-wide mutual exclusion lock. Use it to serialise writes, elect a leader tab or protect a shared IndexedDB migration. Safari 15.4 adds it to iOS.',
    icon: 'lock',
    bcd: ['api.Navigator.locks', 'api.LockManager'],
    check: () => ({ ok: 'locks' in navigator, note: 'navigator.locks is available.' }),
    notes: [
      'Locks are scoped to the origin and released when the tab closes.',
      'Use ifAvailable: true for a non-blocking check.',
      'Do not use a lock as a security boundary; it is cooperative.'
    ],
    code: `await navigator.locks.request('atlas-write', async () => {
  await writeToIndexedDB();
});`
  },
  {
    id: 'broadcast-channel',
    cat: 'platform',
    name: 'Broadcast Channel',
    tagline: 'Messages between tabs and windows.',
    desc: 'BroadcastChannel sends messages to every same-origin browsing context listening on a channel. It is useful for syncing theme, sign-out or cache invalidation across tabs. iOS supports it from 15.4.',
    icon: 'radio',
    bcd: ['api.BroadcastChannel'],
    check: () => ({ ok: 'BroadcastChannel' in window, note: 'BroadcastChannel is available.' }),
    notes: [
      'Messages are structured clones and do not cross origins.',
      'The channel is one-to-many; there is no acknowledgement.',
      'Close the channel when the page unloads.'
    ],
    code: `const channel = new BroadcastChannel('atlas');
channel.postMessage({ type: 'theme', value: 'dark' });
channel.onmessage = (event) => apply(event.data);`
  },
  {
    id: 'dialog',
    cat: 'platform',
    name: 'Dialog element',
    tagline: 'Native modal and non-modal dialogs.',
    desc: 'The dialog element, showModal() and ::backdrop provide accessible focus management, Escape handling and a top-layer modal without a library. PWA Atlas uses it for every capability sheet and the install guide.',
    icon: 'layers',
    bcd: ['api.HTMLDialogElement', 'api.HTMLDialogElement.showModal'],
    check: () => ({ ok: 'showModal' in HTMLDialogElement.prototype, note: 'showModal() is available.' }),
    notes: [
      'showModal() moves focus into the dialog and makes the rest inert.',
      'The cancel event fires on Escape and can be prevented.',
      'Clicking the backdrop targets the dialog element itself.'
    ],
    code: `dialog.showModal();
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  dialog.close();
});`
  },
  {
    id: 'prefers-contrast',
    cat: 'platform',
    name: 'Contrast preferences',
    tagline: 'Respect the Increase Contrast setting.',
    desc: 'prefers-contrast reports whether the user asked for more contrast. Safari supports it on iOS from 14.5. Use it to strengthen borders, remove translucent glass and raise text contrast.',
    icon: 'eye',
    bcd: ['css.at-rules.media.prefers-contrast'],
    check: () => ({ ok: typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches !== undefined, note: `Increase Contrast is ${matchMedia('(prefers-contrast: more)').matches ? 'on' : 'off'}.` }),
    notes: [
      'Also test prefers-reduced-transparency where available.',
      'Avoid relying on colour alone for status.',
      'The setting can change while the app is open.'
    ],
    code: `@media (prefers-contrast: more) {
  .card { border-color: CanvasText; }
}`
  },
  {
    id: 'css-anchor',
    cat: 'platform',
    name: 'CSS anchor positioning',
    tagline: 'Place a tooltip from another element.',
    desc: 'CSS anchor positioning ties an absolutely positioned element to an anchor without JavaScript measurement. Safari 26 adds it to iOS, useful for tooltips, menus and popovers.',
    icon: 'share',
    bcd: ['css.properties.anchor-name'],
    check: () => ({ ok: typeof CSS !== 'undefined' && CSS.supports('anchor-name: --atlas'), note: 'CSS anchor positioning is supported.' }),
    notes: [
      'Declare anchor-name on the anchor and position-anchor on the target.',
      'Use anchor() and anchor-size() inside inset properties.',
      'Fall back to fixed positioning on older iOS.'
    ],
    code: `.button { anchor-name: --atlas-button; }
.menu {
  position: absolute;
  position-anchor: --atlas-button;
  top: anchor(bottom);
  left: anchor(left);
}`
  },
  {
    id: 'css-text-wrap',
    cat: 'platform',
    name: 'Balanced text wrapping',
    tagline: 'Headlines that break evenly.',
    desc: 'text-wrap: balance distributes text across lines to avoid a lonely last word. Safari 17.5 adds it to iOS. PWA Atlas uses it on headings and section titles.',
    icon: 'type',
    bcd: ['css.properties.text-wrap.balance'],
    check: () => ({ ok: typeof CSS !== 'undefined' && CSS.supports('text-wrap: balance'), note: 'Balanced text wrapping is supported.' }),
    notes: [
      'Best for short headings; avoid it on long body copy.',
      'The browser still respects the available width.',
      'Use text-wrap: pretty for paragraphs where supported.'
    ],
    code: `h1, h2, .section-title {
  text-wrap: balance;
}`
  },
  {
    id: 'css-subgrid',
    cat: 'platform',
    name: 'CSS subgrid',
    tagline: 'Align nested grids to the parent.',
    desc: 'Subgrid lets a nested grid inherit the tracks of its parent grid, keeping cards and form fields aligned across components. Safari 16 adds it to iOS.',
    icon: 'grid',
    bcd: ['css.properties.grid-template-columns.subgrid'],
    check: () => ({ ok: typeof CSS !== 'undefined' && CSS.supports('grid-template-columns: subgrid'), note: 'CSS subgrid is supported.' }),
    notes: [
      'Set grid-template-columns: subgrid on the child.',
      'The child must be a grid item of the parent.',
      'Useful for consistent card headers and footers.'
    ],
    code: `.card-grid { display: grid; grid-template-columns: 1fr 1fr; }
.card {
  display: grid;
  grid-column: span 2;
  grid-template-columns: subgrid;
}`
  },
  {
    id: 'css-property',
    cat: 'platform',
    name: '@property',
    tagline: 'Typed, animatable CSS variables.',
    desc: 'The @property at-rule registers a custom property with a type, inheritance rule and initial value, enabling transitions and safer fallbacks. Safari 16.4 adds it to iOS.',
    icon: 'palette',
    bcd: ['css.at-rules.property'],
    check: () => ({ ok: 'registerProperty' in CSS, note: 'CSS.registerProperty is available.' }),
    notes: [
      'Typed properties can be animated by the browser.',
      'Set inherits: false for component-local tokens.',
      'Provide an initial-value to avoid invalid-at-computed-value time.'
    ],
    code: `@property --atlas-glow {
  syntax: '<color>';
  inherits: false;
  initial-value: transparent;
}
.glow { transition: --atlas-glow .3s; }`
  },
  {
    id: 'generic-sensors',
    cat: 'hardware',
    name: 'Generic Sensor API',
    tagline: 'Accelerometer, gyroscope and magnetometer objects.',
    desc: 'The Generic Sensor API exposes Accelerometer, Gyroscope and Magnetometer classes with a consistent reading model. Safari does not implement it on iOS; use DeviceMotionEvent and DeviceOrientationEvent instead.',
    icon: 'motion',
    bcd: ['api.Accelerometer', 'api.Gyroscope', 'api.Magnetometer'],
    check: () => ({ ok: 'Accelerometer' in window, note: 'Generic Sensor classes are not available on iOS.', platformGap: true }),
    notes: [
      'Requires a secure context and usually a permission prompt elsewhere.',
      'DeviceMotionEvent is the iOS path for acceleration.',
      'Magnetometer data is available through deviceorientation where present.'
    ],
    code: `const sensor = new Accelerometer({ frequency: 60 });
sensor.addEventListener('reading', () => {
  console.log(sensor.x, sensor.y, sensor.z);
});
sensor.start();`
  }
];
