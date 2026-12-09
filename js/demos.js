/* Lazy demo loader. The demo modules are precached by the service worker but
   parsed only when a capability sheet is opened. */

const MODULES = {
  install: () => import('./demos/install.js'),
  offline: () => import('./demos/offline.js'),
  push: () => import('./demos/push.js'),
  storage: () => import('./demos/storage.js'),
  device: () => import('./demos/device.js'),
  media: () => import('./demos/media.js'),
  integration: () => import('./demos/integration.js'),
  graphics: () => import('./demos/graphics.js')
};

const MAP = {
  manifest: ['install', 'manifest'],
  install: ['install', 'install'],
  environment: ['install', 'environment'],
  icons: ['install', 'icons'],
  splash: ['install', 'splash'],
  theme: ['install', 'theme'],
  'orientation-lock': ['install', 'orientationLock'],

  'service-worker': ['offline', 'serviceWorker'],
  cache: ['offline', 'cache'],
  offline: ['offline', 'offline'],
  'sw-update': ['offline', 'swUpdate'],

  notifications: ['push', 'notifications'],
  push: ['push', 'push'],
  badging: ['push', 'badging'],

  localstorage: ['storage', 'localstorage'],
  sessionstorage: ['storage', 'sessionstorage'],
  indexeddb: ['storage', 'indexeddb'],
  opfs: ['storage', 'opfs'],
  storage: ['storage', 'storage'],
  cookies: ['storage', 'cookies'],
  downloads: ['storage', 'downloads'],

  geolocation: ['device', 'geolocation'],
  motion: ['device', 'motion'],
  orientation: ['device', 'orientation'],
  wakelock: ['device', 'wakeLock'],
  fullscreen: ['device', 'fullscreen'],
  touchpad: ['device', 'touchpad'],
  gamepad: ['device', 'gamepad'],
  clipboard: ['device', 'clipboard'],
  'visual-viewport': ['device', 'visualViewport'],
  permissions: ['device', 'permissions'],
  vibration: ['device', 'vibration'],

  camera: ['media', 'camera'],
  microphone: ['media', 'microphone'],
  'file-capture': ['media', 'fileCapture'],
  'web-audio': ['media', 'webAudio'],
  pip: ['media', 'pip'],
  speech: ['media', 'speech'],
  'screen-capture': ['media', 'screenCapture'],

  share: ['integration', 'share'],
  ar: ['integration', 'ar'],
  payment: ['integration', 'payment'],
  passkeys: ['integration', 'passkeys'],
  css: ['integration', 'css'],
  security: ['integration', 'security'],
  crypto: ['integration', 'crypto'],

  webgl: ['graphics', 'webgl'],
  webgpu: ['graphics', 'webgpu'],
  wasm: ['graphics', 'wasm'],
  worker: ['graphics', 'worker'],
  offscreen: ['graphics', 'offscreen'],
  compression: ['graphics', 'compression'],
  'view-transitions': ['graphics', 'viewTransitions'],
  animations: ['graphics', 'animations'],
  webrtc: ['graphics', 'webrtc']
};

export const DEMO_LOADERS = Object.fromEntries(
  Object.entries(MAP).map(([id, [moduleName, exportName]]) => [
    id,
    () => MODULES[moduleName]().then((module) => module[exportName])
  ])
);

export const demoCount = Object.keys(DEMO_LOADERS).length;
