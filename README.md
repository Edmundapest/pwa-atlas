# PWA Atlas

**Every PWA capability. One home screen.**

An installable field guide to the web platform on iPhone and iPad. PWA Atlas maps **121 capabilities** with MDN Safari-on-iOS compatibility data, checks them again at runtime, and ships **55 runnable demos** across 74 capability entries. Twenty-seven platform gaps are documented instead of hidden.

Live: **https://edmundapest.github.io/pwa-atlas/**

---

## Quality

Lighthouse 12 against the live site (mobile, throttled):

| Performance | Accessibility | Best practices | SEO |
|---|---|---|---|
| **97** | **100** | **96** | **100** |

The audit confirms the offline shell, manifest, icons, secure context, contrast and installability. The one best-practices deduction is the deliberate 8–10px monospace micro-label type scale used for the instrument-panel aesthetic.

## What is in the box

- **Installable PWA** — manifest, maskable icons, 18 Apple launch images, standalone display, safe-area layout, a Home Screen-aware UI and an offline shell.
- **Offline-first service worker** — versioned precache, network-first navigation fallback, stale-while-revalidate assets, explicit update lifecycle, navigation preload, push and notification-click handlers.
- **55 live demos** — camera, microphone, MediaRecorder, Web Audio, speech synthesis/recognition, geolocation, device motion/orientation, wake lock, WebGL, WebGPU (WGSL), WebAssembly, workers, OffscreenCanvas, WebRTC loopback, View Transitions, AR Quick Look, Web Share (text + files), notifications, push subscriptions, badging, IndexedDB, OPFS, cookies, Cache Storage, storage persistence, CSS popovers/container queries/`:has()`/`color-mix()`, passkey and Apple Pay detection, and more.
- **Runtime scanner** — evaluates every capability on the actual device, with a weighted support score and a copyable JSON report.
- **Honest matrix** — distinguishes Available, Partial, Home Screen-only (push/badging), Not here, and Not on iOS. The 27 gaps include Web Bluetooth, NFC, USB, WebHID, Web Serial, Web MIDI, WebXR, Background Sync, Share Target, notification actions, vibration, battery and network information.
- **Design** — dark instrument-panel aesthetic, warm-paper light mode, safe-area-aware top bar and tab bar, View Transitions, reduced-motion support, no runtime dependencies, no trackers.

## Run locally

```bash
npm install
npm run serve          # http://localhost:4173
```

Service workers and installability require HTTPS or `localhost`.

To regenerate assets:

```bash
npm run assets         # icons, splash screens, OG image, support data, WASM, USDZ, video
npm run screenshots    # manifest screenshots (requires the local server)
npm run smoke          # Playwright smoke test (requires the local server)
```

`npm run assets` uses Sharp, MDN browser-compat-data, WABT, Python and ffmpeg. Generated assets are committed, so a fresh clone does not need the build step to serve the app.

## Deploy

### GitHub Pages (used here)

```bash
gh repo create <user>/pwa-atlas --public --source=. --remote=origin --push
gh api --method POST repos/<user>/pwa-atlas/pages \
  -f 'source[branch]=main' -f 'source[path]=/'
```

The `.nojekyll` file keeps the static tree untouched. The site is served from a subpath; all manifest URLs, the service worker scope and icon paths are relative so the same build works at a domain root or under `/<repo>/`.

### Cloudflare Pages / Netlify (optional)

Both have free tiers and can set response headers that GitHub Pages cannot:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

That would unlock `SharedArrayBuffer` and high-resolution timers. The app deliberately works without isolation; only the SharedArrayBuffer entry is marked partial.

## Architecture

```
index.html                  app shell, meta, 18 launch-image links
manifest.webmanifest        install metadata, icons, screenshots, shortcuts
sw.js                       offline shell, updates, push, notification clicks
css/main.css                design system, responsive layout, sheet, demos
js/theme.js                 pre-paint theme + status-bar colour
js/app.js                   router, views, library, scanner, sheet, install guide
js/registry.js              the 121-capability atlas (BCD keys + live probes)
js/support-data.js          generated Safari-on-iOS support records
js/lib.js                   helpers, icons, toasts, clipboard, formatting
js/demos.js                 demo registry
js/demos/*.js               interactive demos grouped by platform field
js/worker.js                prime-sieve worker
js/offscreen-worker.js      worker-owned canvas renderer
assets/                     icons, splash screens, screenshots, media, USDZ, WASM
scripts/                    reproducible asset generation + dev server + tests
```

### Support model

Each entry has:

1. **Platform record** — one or more MDN BCD keys; the Safari-on-iOS version, partial implementation flag and caveats are compiled into `js/support-data.js`.
2. **Runtime probe** — a synchronous capability check executed in the browser (presence, `CSS.supports`, media queries, secure context, real API calls).
3. **Practical state** — Available / Partial / Home Screen / Not here / Not on iOS.

The page does not sniff the user agent to decide support, except to compare the reported iOS version for worker-scoped features such as Service Worker static routing. New iOS releases can light up features without a site change.

## Deliberate limitations

- **Push delivery** — the demo can create a real VAPID subscription and display a local notification, but a static host cannot send server push. The VAPID private key is generated and stored locally for inspection only. Add a sender with your own backend to complete the loop.
- **Apple Pay / passkeys** — detection only. A real payment needs merchant validation; a real passkey needs a server challenge and RP verification. Creating credentials without verification would be misleading.
- **AR Quick Look** — requires iPhone/iPad and a direct tap on the USDZ link. On desktop it downloads the model.
- **GitHub Pages headers** — no custom COOP/COEP/CSP response headers. The page uses a meta CSP and documents the isolation gap.
- **iOS install** — there is no programmatic install API. The guide explains Share → Add to Home Screen; iOS 26 defaults added sites to web-app mode.
- **Notifications, push and badging** — only exposed in an installed Home Screen web app on iOS 16.4+, by WebKit design.

## Testing

- `npm run smoke` — loads the app, walks all 74 demo-connected capabilities, opens every sheet, runs the scanner, and checks for page errors.
- The layout was checked at 390×844, 834×1194 and 1440×900, including sheet geometry, fixed bars and horizontal overflow.
- Offline reload verified with the network disabled after service worker activation.
- Chrome DevTools installability reports no non-incognito errors.

## Credits

Compatibility data: [MDN browser-compat-data](https://github.com/mdn/browser-compat-data).
Platform notes: [WebKit](https://webkit.org/blog/), [OpenPWA](https://openpwa.net/reference/platforms/ios-safari/), Apple Safari release notes, Apple AR Quick Look documentation.
Everything visual is original to this project. No third-party runtime dependencies, fonts, analytics or tracking.

MIT licensed. See [LICENSE](LICENSE).
