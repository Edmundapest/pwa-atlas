import * as installDemos from './demos/install.js';
import * as offlineDemos from './demos/offline.js';
import * as pushDemos from './demos/push.js';
import * as storageDemos from './demos/storage.js';
import * as deviceDemos from './demos/device.js';
import * as mediaDemos from './demos/media.js';
import * as integrationDemos from './demos/integration.js';
import * as graphicsDemos from './demos/graphics.js';

export const DEMOS = {
  manifest: installDemos.manifest,
  install: installDemos.install,
  environment: installDemos.environment,
  icons: installDemos.icons,
  splash: installDemos.splash,
  theme: installDemos.theme,
  'orientation-lock': installDemos.orientationLock,

  'service-worker': offlineDemos.serviceWorker,
  cache: offlineDemos.cache,
  offline: offlineDemos.offline,
  'sw-update': offlineDemos.swUpdate,

  notifications: pushDemos.notifications,
  push: pushDemos.push,
  badging: pushDemos.badging,

  localstorage: storageDemos.localstorage,
  sessionstorage: storageDemos.sessionstorage,
  indexeddb: storageDemos.indexeddb,
  opfs: storageDemos.opfs,
  storage: storageDemos.storage,
  cookies: storageDemos.cookies,
  downloads: storageDemos.downloads,

  geolocation: deviceDemos.geolocation,
  motion: deviceDemos.motion,
  orientation: deviceDemos.orientation,
  wakelock: deviceDemos.wakeLock,
  fullscreen: deviceDemos.fullscreen,
  touchpad: deviceDemos.touchpad,
  gamepad: deviceDemos.gamepad,
  clipboard: deviceDemos.clipboard,
  'visual-viewport': deviceDemos.visualViewport,
  permissions: deviceDemos.permissions,
  vibration: deviceDemos.vibration,

  camera: mediaDemos.camera,
  microphone: mediaDemos.microphone,
  'file-capture': mediaDemos.fileCapture,
  'web-audio': mediaDemos.webAudio,
  pip: mediaDemos.pip,
  speech: mediaDemos.speech,
  'screen-capture': mediaDemos.screenCapture,

  share: integrationDemos.share,
  ar: integrationDemos.ar,
  payment: integrationDemos.payment,
  passkeys: integrationDemos.passkeys,
  css: integrationDemos.css,
  security: integrationDemos.security,
  crypto: integrationDemos.crypto,

  webgl: graphicsDemos.webgl,
  webgpu: graphicsDemos.webgpu,
  wasm: graphicsDemos.wasm,
  worker: graphicsDemos.worker,
  offscreen: graphicsDemos.offscreen,
  compression: graphicsDemos.compression,
  'view-transitions': graphicsDemos.viewTransitions,
  animations: graphicsDemos.animations,
  webrtc: graphicsDemos.webrtc
};

export const demoCount = Object.keys(DEMOS).length;
