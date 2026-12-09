import { esc, icon, toast, isIOS } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine, track } from './shared.js';

const geoError = (error) => {
  const messages = {
    1: 'Permission denied. Allow Location in Settings → Safari → Location.',
    2: 'Position unavailable. Move to an area with a clearer view of the sky.',
    3: 'Timed out before a fix was found.'
  };
  return messages[error.code] || error.message || 'Unknown geolocation error';
};

export function geolocation(el) {
  const bag = createBag();
  let watchId = null;
  let lastFix = null;

  const render = () => {
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('latitude', '—', 'readout--lg')}
        ${readout('longitude', '—', 'readout--lg')}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-locate>Locate me</button>
        <button class="btn btn--sm btn--ghost" type="button" data-watch>Start watching</button>
        <a class="btn btn--sm btn--ghost" data-maps href="https://maps.apple.com/" target="_blank" rel="noopener" aria-disabled="true" style="opacity:.45;pointer-events:none">Open in Maps</a>
      </div>
      <div class="demo__panel">
        <div class="kv" data-geo-kv>
          <div class="kv__row"><span>accuracy</span><b>—</b></div>
          <div class="kv__row"><span>altitude</span><b>—</b></div>
          <div class="kv__row"><span>speed</span><b>—</b></div>
          <div class="kv__row"><span>heading</span><b>—</b></div>
          <div class="kv__row"><span>timestamp</span><b>—</b></div>
        </div>
      </div>
      <div class="log" data-geo-log><div class="dim">Location requests will appear here.</div></div>
      <p class="demo__hint">iOS asks for Location permission the first time. Geolocation requires HTTPS. On iOS, permission is per-origin and can be reset in Settings. Maps opens Apple Maps.</p>
    `;
    const log = q('[data-geo-log]', el);
    const write = (message, kind = '') => logLine(log, message, kind);

    const show = (position) => {
      const { latitude, longitude, accuracy, altitude, speed, heading } = position.coords;
      lastFix = position;
      qa('.readout__v', el)[0].textContent = latitude.toFixed(6);
      qa('.readout__v', el)[1].textContent = longitude.toFixed(6);
      const values = qa('.kv__row b', el);
      values[0].textContent = `${Math.round(accuracy)} m`;
      values[1].textContent = altitude == null ? '—' : `${altitude.toFixed(0)} m`;
      values[2].textContent = speed == null ? '—' : `${speed.toFixed(1)} m/s`;
      values[3].textContent = heading == null ? '—' : `${heading.toFixed(0)}°`;
      values[4].textContent = new Date(position.timestamp).toLocaleTimeString();
      const maps = q('[data-maps]', el);
      maps.href = `https://maps.apple.com/?ll=${latitude},${longitude}&q=PWA%20Atlas%20fix`;
      maps.style.pointerEvents = 'auto';
      maps.style.opacity = '1';
      maps.setAttribute('aria-disabled', 'false');
      write(`Fix: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} ±${Math.round(accuracy)} m`, 'ok');
    };

    const locate = () => {
      write('Requesting a single fix…');
      navigator.geolocation.getCurrentPosition(show, (error) => {
        write(geoError(error), 'err');
        toast(geoError(error), 'bad');
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    };

    q('[data-locate]', el).addEventListener('click', locate);
    const watchButton = q('[data-watch]', el);
    watchButton.addEventListener('click', () => {
      if (watchId != null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
        watchButton.textContent = 'Start watching';
        write('Stopped watching.', 'ok');
        return;
      }
      write('Starting watchPosition…');
      watchId = navigator.geolocation.watchPosition(show, (error) => {
        write(geoError(error), 'err');
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 2000 });
      watchButton.textContent = 'Stop watching';
    });
    if (!('geolocation' in navigator)) {
      q('[data-locate]', el).disabled = true;
      q('[data-watch]', el).disabled = true;
      write('Geolocation is unavailable in this context.', 'err');
    }
  };

  render();
  bag.add(() => { if (watchId != null) navigator.geolocation.clearWatch(watchId); });
  return () => bag.dispose();
}

const motionPermission = async () => {
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    return DeviceMotionEvent.requestPermission();
  }
  return 'granted';
};

export function motion(el) {
  const bag = createBag();
  let active = false;
  let samples = 0;
  let lastEvent = 0;

  el.innerHTML = `
    <div class="orb-stage">
      <div class="orb-stage__axis"></div>
      <div class="orb" data-orb></div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-enable>Enable motion</button>
      <button class="btn btn--sm btn--ghost" type="button" data-stop disabled>Stop</button>
      <span class="status status--neutral" data-motion-status><span class="status__dot"></span>idle</span>
    </div>
    <div class="demo__panel">
      <div class="meter-row"><span class="meter-row__k">accel X</span><div class="bar bar--thin"><span data-ax></span></div><span class="meter-row__v" data-axv>0.00</span></div>
      <div class="meter-row"><span class="meter-row__k">accel Y</span><div class="bar bar--thin"><span data-ay></span></div><span class="meter-row__v" data-ayv>0.00</span></div>
      <div class="meter-row"><span class="meter-row__k">accel Z</span><div class="bar bar--thin"><span data-az></span></div><span class="meter-row__v" data-azv>0.00</span></div>
      <div style="height:8px"></div>
      <div class="meter-row"><span class="meter-row__k">rot α</span><div class="bar bar--thin"><span data-ra></span></div><span class="meter-row__v" data-rav>0.0</span></div>
      <div class="meter-row"><span class="meter-row__k">rot β</span><div class="bar bar--thin"><span data-rb></span></div><span class="meter-row__v" data-rbv>0.0</span></div>
      <div class="meter-row"><span class="meter-row__k">rot γ</span><div class="bar bar--thin"><span data-rg></span></div><span class="meter-row__v" data-rgv>0.0</span></div>
    </div>
    <div class="log" data-motion-log><div class="dim">Motion permission and samples will appear here.</div></div>
    <p class="demo__hint">On iOS 13+, motion access needs an explicit permission request from a tap. Tilt the phone: the orb follows gravity. Shake it to see acceleration spikes. Device motion requires a secure context.</p>
  `;

  const log = q('[data-motion-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-motion-status]', el);
  const setStatus = (text, cls = 'status--neutral') => {
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="status__dot"></span>${esc(text)}`;
  };

  const onMotion = (event) => {
    samples += 1;
    lastEvent = Date.now();
    const accel = event.accelerationIncludingGravity || event.acceleration || { x: 0, y: 0, z: 0 };
    const rot = event.rotationRate || { alpha: 0, beta: 0, gamma: 0 };
    const clampBar = (value) => Math.max(0, Math.min(100, ((value + 12) / 24) * 100));
    const setBar = (selector, value, text, digits = 2) => {
      q(`[data-${selector}]`, el).style.width = `${clampBar(value)}%`;
      q(`[data-${selector}v]`, el).textContent = Number(value || 0).toFixed(digits);
    };
    setBar('ax', accel.x, accel.x);
    setBar('ay', accel.y, accel.y);
    setBar('az', accel.z, accel.z);
    const setRot = (selector, value) => {
      q(`[data-${selector}]`, el).style.width = `${Math.max(0, Math.min(100, ((value + 180) / 360) * 100))}%`;
      q(`[data-${selector}v]`, el).textContent = Number(value || 0).toFixed(1);
      return value;
    };
    setRot('ra', rot.alpha);
    setRot('rb', rot.beta);
    setRot('rg', rot.gamma);
    const orb = q('[data-orb]', el);
    const x = Math.max(-28, Math.min(28, (accel.x || 0) * 5));
    const y = Math.max(-28, Math.min(28, -(accel.y || 0) * 5));
    orb.style.transform = `translate(${x}px, ${y}px) rotate(${Math.max(-30, Math.min(30, (accel.z || 0) * 3))}deg)`;
  };

  const enable = async () => {
    if (active) return;
    if (!('DeviceMotionEvent' in window)) {
      write('DeviceMotionEvent is unavailable in this browser.', 'err');
      return;
    }
    try {
      setStatus('requesting', 'status--partial');
      const permission = await motionPermission();
      write(`Permission: ${permission}`, permission === 'granted' ? 'ok' : 'err');
      if (permission !== 'granted') {
        setStatus('blocked', 'status--no');
        return;
      }
      window.addEventListener('devicemotion', onMotion);
      active = true;
      q('[data-enable]', el).disabled = true;
      q('[data-stop]', el).disabled = false;
      setStatus('listening', 'status--ok');
      bag.timeout(() => {
        if (active && samples === 0) {
          setStatus('no data', 'status--partial');
          write('No motion samples yet. Open this page on iPhone and allow Motion & Orientation Access in Settings → Safari.', 'err');
        }
      }, 2200);
    } catch (error) {
      write(`Permission request failed: ${error.message}`, 'err');
      setStatus('error', 'status--no');
    }
  };

  const stop = () => {
    window.removeEventListener('devicemotion', onMotion);
    active = false;
    q('[data-enable]', el).disabled = false;
    q('[data-stop]', el).disabled = true;
    setStatus('stopped', 'status--neutral');
    write('Stopped listening.', 'ok');
  };

  q('[data-enable]', el).addEventListener('click', enable);
  q('[data-stop]', el).addEventListener('click', stop);
  bag.add(stop);

  if (!('DeviceMotionEvent' in window)) {
    q('[data-enable]', el).disabled = true;
    write('DeviceMotionEvent is unavailable.', 'err');
  }
  return () => bag.dispose();
}

const orientationPermission = async () => {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    return DeviceOrientationEvent.requestPermission();
  }
  return 'granted';
};

export function orientation(el) {
  const bag = createBag();
  let active = false;
  let samples = 0;

  el.innerHTML = `
    <div class="orb-stage">
      <div style="position:relative;width:150px;height:150px;border-radius:50%;border:1px solid var(--line-strong);display:grid;place-items:center">
        <div style="position:absolute;inset:10px;border-radius:50%;border:1px dashed rgba(255,255,255,.12)"></div>
        <div data-needle style="position:absolute;width:2px;height:62px;background:linear-gradient(to top,transparent,var(--lime));bottom:50%;transform-origin:bottom center;transform:rotate(0deg)"></div>
        <div style="width:14px;height:14px;border-radius:50%;background:var(--lime);box-shadow:0 0 20px rgba(216,255,79,.7)"></div>
        <span style="position:absolute;top:8px;font:8px var(--mono);color:var(--faint)">N</span>
        <span style="position:absolute;bottom:8px;font:8px var(--mono);color:var(--faint)">S</span>
      </div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-enable>Enable compass</button>
      <button class="btn btn--sm btn--ghost" type="button" data-stop disabled>Stop</button>
      <span class="status status--neutral" data-orientation-status><span class="status__dot"></span>idle</span>
    </div>
    <div class="demo__panel">
      <div class="meter-row"><span class="meter-row__k">alpha</span><div class="bar bar--thin"><span data-oa></span></div><span class="meter-row__v" data-oav>0.0</span></div>
      <div class="meter-row"><span class="meter-row__k">beta</span><div class="bar bar--thin"><span data-ob></span></div><span class="meter-row__v" data-obv>0.0</span></div>
      <div class="meter-row"><span class="meter-row__k">gamma</span><div class="bar bar--thin"><span data-og></span></div><span class="meter-row__v" data-ogv>0.0</span></div>
    </div>
    <div class="log" data-orientation-log><div class="dim">Orientation permission and samples will appear here.</div></div>
    <p class="demo__hint">alpha is the compass direction, beta is front-to-back tilt and gamma is left-to-right tilt. On iOS, permission must be requested from a tap. Values are smoothed by the device.</p>
  `;

  const log = q('[data-orientation-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-orientation-status]', el);
  const setStatus = (text, cls = 'status--neutral') => {
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="status__dot"></span>${esc(text)}`;
  };

  const onOrientation = (event) => {
    samples += 1;
    const heading = typeof event.webkitCompassHeading === 'number' ? event.webkitCompassHeading : (event.alpha || 0);
    const alpha = heading;
    const beta = event.beta || 0;
    const gamma = event.gamma || 0;
    q('[data-needle]', el).style.transform = `rotate(${alpha}deg)`;
    const set = (key, value, min, max) => {
      q(`[data-${key}]`, el).style.width = `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`;
      q(`[data-${key}v]`, el).textContent = value.toFixed(1);
    };
    set('oa', alpha, 0, 360);
    set('ob', beta, -180, 180);
    set('og', gamma, -90, 90);
  };

  const enable = async () => {
    if (active) return;
    if (!('DeviceOrientationEvent' in window)) {
      write('DeviceOrientationEvent is unavailable.', 'err');
      return;
    }
    try {
      setStatus('requesting', 'status--partial');
      const permission = await orientationPermission();
      write(`Permission: ${permission}`, permission === 'granted' ? 'ok' : 'err');
      if (permission !== 'granted') {
        setStatus('blocked', 'status--no');
        return;
      }
      window.addEventListener('deviceorientation', onOrientation);
      active = true;
      q('[data-enable]', el).disabled = true;
      q('[data-stop]', el).disabled = false;
      setStatus('listening', 'status--ok');
      bag.timeout(() => {
        if (active && samples === 0) {
          setStatus('no data', 'status--partial');
          write('No orientation samples. Enable Motion & Orientation Access in Settings → Safari.', 'err');
        }
      }, 2200);
    } catch (error) {
      write(`Permission request failed: ${error.message}`, 'err');
      setStatus('error', 'status--no');
    }
  };

  const stop = () => {
    window.removeEventListener('deviceorientation', onOrientation);
    active = false;
    q('[data-enable]', el).disabled = false;
    q('[data-stop]', el).disabled = true;
    setStatus('stopped', 'status--neutral');
    write('Stopped listening.', 'ok');
  };

  q('[data-enable]', el).addEventListener('click', enable);
  q('[data-stop]', el).addEventListener('click', stop);
  bag.add(stop);
  return () => bag.dispose();
}

export function wakeLock(el) {
  const bag = createBag();
  let lock = null;
  let wanted = false;

  const render = (message = '') => {
    const active = !!lock && !lock.released;
    el.innerHTML = `
      <div class="demo__grid">
        ${readout('wake lock', active ? 'ACTIVE' : 'RELEASED', 'readout--lg')}
        ${readout('visibility', esc(document.visibilityState.toUpperCase()), 'readout--lg')}
      </div>
      ${kv([
        ['navigator.wakeLock', 'wakeLock' in navigator ? 'available' : 'missing'],
        ['sentinel released', lock?.released ? 'yes' : 'no'],
        ['re-acquire on visible', wanted ? 'armed' : 'off'],
        ['iOS support', '16.4 in Safari · 18.4 in standalone']
      ])}
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-acquire ${active ? 'disabled' : ''}>Acquire lock</button>
        <button class="btn btn--sm btn--ghost" type="button" data-release ${active ? '' : 'disabled'}>Release</button>
        <label class="switch"><input type="checkbox" data-reacquire ${wanted ? 'checked' : ''}><span class="switch__track"></span><span>Re-acquire when visible</span></label>
      </div>
      <div class="log" data-wake-log>${message ? `<div class="ok">${esc(message)}</div>` : '<div class="dim">Wake lock events will appear here.</div>'}</div>
      <p class="demo__hint">The screen stays awake only while this page is visible. iOS releases the lock automatically when you switch apps. This is useful for recipes, dashboards and reading — not for background work.</p>
    `;
    const log = q('[data-wake-log]', el);
    q('[data-acquire]', el)?.addEventListener('click', async () => {
      try {
        if (!('wakeLock' in navigator)) throw new Error('navigator.wakeLock is unavailable');
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => {
          logLine(log, 'Sentinel released by the system.', 'err');
          if (wanted && document.visibilityState === 'visible') acquire(true);
        });
        logLine(log, 'Screen wake lock acquired.', 'ok');
        toast('Screen will stay awake', 'ok');
        render('Lock acquired.');
      } catch (error) {
        logLine(log, `Request failed: ${error.message}`, 'err');
        toast(error.message, 'bad');
      }
    });
    q('[data-release]', el)?.addEventListener('click', async () => {
      try {
        await lock?.release();
        lock = null;
        logLine(log, 'Lock released.', 'ok');
        render('Lock released.');
      } catch (error) {
        logLine(log, `Release failed: ${error.message}`, 'err');
      }
    });
    q('[data-reacquire]', el)?.addEventListener('change', (event) => {
      wanted = event.target.checked;
      logLine(log, `Re-acquire ${wanted ? 'armed' : 'disabled'}.`, 'ok');
    });
  };

  const acquire = async (quiet = false) => {
    if (lock && !lock.released) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (wanted && document.visibilityState === 'visible') acquire(true);
      });
      if (!quiet) toast('Screen will stay awake', 'ok');
      render('Lock re-acquired.');
    } catch (_) {}
  };

  render();
  bag.on(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible' && wanted) acquire(true);
    else render();
  });
  bag.add(() => { try { lock?.release()?.catch?.(() => {}); } catch (_) {} });
  return () => bag.dispose();
}

export function fullscreen(el) {
  const bag = createBag();
  el.innerHTML = `
    <div class="demo__panel demo__panel--flush" data-fullscreen-target style="aspect-ratio:16/10;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,rgba(216,255,79,.18),transparent 55%),linear-gradient(150deg,#12170d,#08090b);border-radius:13px">
      <div style="text-align:center">
        <div style="font-size:1.3rem;font-weight:700;letter-spacing:-.03em">Fullscreen target</div>
        <div class="demo__hint" style="margin-top:4px">Press the button to try</div>
      </div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-enter>Enter fullscreen</button>
      <button class="btn btn--sm btn--ghost" type="button" data-exit disabled>Exit</button>
      <span class="status status--neutral" data-fs-status><span class="status__dot"></span>windowed</span>
    </div>
    <div class="log" data-fs-log><div class="dim">Fullscreen events will appear here.</div></div>
    <p class="demo__hint">On iPhone Safari, arbitrary elements cannot enter fullscreen — only video. On iPad from iOS 16.4, requestFullscreen() works with a non-dismissable overlay. Standalone display mode already removes the browser chrome.</p>
  `;
  const log = q('[data-fs-log]', el);
  const status = q('[data-fs-status]', el);
  const enter = q('[data-enter]', el);
  const exit = q('[data-exit]', el);
  const write = (message, kind = '') => logLine(log, message, kind);

  const update = () => {
    const isFull = !!document.fullscreenElement;
    enter.disabled = isFull;
    exit.disabled = !isFull;
    status.className = `status ${isFull ? 'status--ok' : 'status--neutral'}`;
    status.innerHTML = `<span class="status__dot"></span>${isFull ? 'fullscreen' : 'windowed'}`;
  };

  enter.addEventListener('click', async () => {
    const target = q('[data-fullscreen-target]', el);
    try {
      if (!target.requestFullscreen) throw new Error('requestFullscreen() is unavailable here');
      await target.requestFullscreen();
      write('requestFullscreen() resolved.', 'ok');
    } catch (error) {
      write(`Fullscreen failed: ${error.message}`, 'err');
      toast(error.message, 'bad');
    }
    update();
  });
  exit.addEventListener('click', async () => {
    try {
      await document.exitFullscreen?.();
      write('Exited fullscreen.', 'ok');
    } catch (error) {
      write(error.message, 'err');
    }
    update();
  });
  bag.on(document, 'fullscreenchange', () => {
    update();
    write(document.fullscreenElement ? 'Entered fullscreen.' : 'Left fullscreen.', 'ok');
  });
  update();
  bag.add(() => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); });
  return () => bag.dispose();
}

export function touchpad(el) {
  const bag = createBag();
  el.innerHTML = `
    <canvas class="touchpad" data-pad></canvas>
    <div class="demo__grid">
      ${readout('pointer type', '—')}
      ${readout('pressure', '—')}
      ${readout('tilt X / Y', '—')}
      ${readout('position', '—')}
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--ghost" type="button" data-clear>Clear canvas</button>
      <span class="status status--ok"><span class="status__dot"></span>draw with a finger or Pencil</span>
    </div>
    <p class="demo__hint">Pointer events unify touch, mouse and Apple Pencil. Pressure and tilt are strongest with a Pencil. <code>touch-action: none</code> stops the page from scrolling while you draw.</p>
  `;
  const canvas = q('[data-pad]', el);
  const context = canvas.getContext('2d');
  const readouts = qa('.readout__v', el);
  let drawing = false;
  let last = null;
  let observer = null;

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.fillStyle = '#08090b';
    context.fillRect(0, 0, rect.width, rect.height);
  };

  const paint = (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const pressure = event.pressure || 0.5;
    const width = event.pointerType === 'pen' ? 1.5 + pressure * 12 : 3;
    context.strokeStyle = event.pointerType === 'pen' ? '#d8ff4f' : '#67f5de';
    context.lineWidth = width;
    context.shadowBlur = 12;
    context.shadowColor = event.pointerType === 'pen' ? 'rgba(216,255,79,.55)' : 'rgba(103,245,222,.4)';
    if (last) {
      context.beginPath();
      context.moveTo(last.x, last.y);
      context.lineTo(x, y);
      context.stroke();
    }
    last = { x, y };
    readouts[0].textContent = event.pointerType || '—';
    readouts[1].textContent = pressure.toFixed(2);
    readouts[2].textContent = `${event.tiltX ?? 0} / ${event.tiltY ?? 0}`;
    readouts[3].textContent = `${Math.round(x)}, ${Math.round(y)}`;
  };

  const down = (event) => {
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    drawing = true;
    last = null;
    paint(event);
  };
  const move = (event) => {
    if (!drawing) return;
    event.preventDefault();
    paint(event);
  };
  const up = () => { drawing = false; last = null; };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  bag.add(() => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
  });

  q('[data-clear]', el).addEventListener('click', () => {
    resize();
    readouts.forEach((node) => { node.textContent = '—'; });
  });

  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    bag.add(() => observer.disconnect());
  } else {
    bag.on(window, 'resize', resize);
  }
  resize();
  return () => bag.dispose();
}

export function gamepad(el) {
  const bag = createBag();
  let active = false;
  let lastPad = null;
  let loopStarted = false;

  el.innerHTML = `
    <div class="demo__grid">
      ${readout('controller', '—', 'readout--lg')}
      ${readout('mapping', '—', 'readout--lg')}
    </div>
    <div class="demo__panel" data-pad-panel>
      <div class="demo__hint">Connect a Bluetooth controller (Xbox, PlayStation or similar), then press a button so iOS exposes it to the page.</div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-start>Start polling</button>
      <button class="btn btn--sm btn--ghost" type="button" data-stop disabled>Stop</button>
    </div>
    <div class="log" data-pad-log><div class="dim">Gamepad events will appear here.</div></div>
    <p class="demo__hint">The Gamepad API requires polling with requestAnimationFrame. Button and axis values are normalised; standard mapping follows the W3C layout.</p>
  `;
  const log = q('[data-pad-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);

  const paint = (pad) => {
    const panel = q('[data-pad-panel]', el);
    if (!pad) {
      qa('.readout__v', el)[0].textContent = '—';
      qa('.readout__v', el)[1].textContent = '—';
      panel.innerHTML = '<div class="demo__hint">No controller detected. Press a button on the gamepad.</div>';
      return;
    }
    qa('.readout__v', el)[0].textContent = pad.id.length > 32 ? `${pad.id.slice(0, 30)}…` : pad.id;
    qa('.readout__v', el)[1].textContent = pad.mapping || 'non-standard';
    panel.innerHTML = `
      <div class="readout__k" style="margin-bottom:5px">Axes</div>
      ${pad.axes.map((value, index) => `<div class="meter-row"><span class="meter-row__k">axis ${index}</span><div class="bar bar--thin"><span style="width:${((value + 1) / 2) * 100}%"></span></div><span class="meter-row__v">${value.toFixed(2)}</span></div>`).join('')}
      <div class="readout__k" style="margin:10px 0 5px">Buttons</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px">${pad.buttons.map((button, index) => `<span class="chip" style="${button.pressed ? 'background:var(--accent-bg);color:var(--accent-ink);border-color:transparent' : ''};width:30px;justify-content:center;padding:0">${index}</span>`).join('')}</div>
    `;
  };

  const poll = () => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const pad = pads[0] || null;
    if (pad !== lastPad) {
      lastPad = pad;
      if (pad) {
        write(`Connected: ${pad.id}`, 'ok');
        toast('Controller detected', 'ok');
      }
    }
    paint(pad);
  };

  const start = () => {
    if (active) return;
    active = true;
    q('[data-start]', el).disabled = true;
    q('[data-stop]', el).disabled = false;
    if (!loopStarted) {
      loopStarted = true;
      bag.raf(() => { if (active) poll(); });
    }
    write('Polling getGamepads() at 60fps.');
  };
  const stop = () => {
    active = false;
    q('[data-start]', el).disabled = false;
    q('[data-stop]', el).disabled = true;
    write('Stopped polling.', 'ok');
  };

  q('[data-start]', el).addEventListener('click', start);
  q('[data-stop]', el).addEventListener('click', stop);
  bag.on(window, 'gamepadconnected', (event) => {
    write(`gamepadconnected: ${event.gamepad.id}`, 'ok');
    paint(event.gamepad);
  });
  bag.on(window, 'gamepaddisconnected', (event) => {
    write(`gamepaddisconnected: ${event.gamepad.id}`, 'err');
    paint(null);
  });
  bag.add(() => { active = false; });
  return () => bag.dispose();
}

export function clipboard(el) {
  el.innerHTML = `
    <label class="field"><span class="field__label">Text to copy</span><textarea class="textarea" data-clip-text>PWA Atlas — every capability, one home screen.</textarea></label>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-copy>Copy text</button>
      <button class="btn btn--sm btn--ghost" type="button" data-read>Paste from clipboard</button>
      <button class="btn btn--sm btn--ghost" type="button" data-copy-url>Copy page URL</button>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Pasted result</div>
      <div class="readout__v" data-clip-result style="font-size:12px;white-space:pre-wrap;line-height:1.55">Nothing pasted yet.</div>
    </div>
    <div class="log" data-clip-log><div class="dim">Clipboard operations will appear here.</div></div>
    <p class="demo__hint">Writes must happen inside a user gesture. On iOS, <code>readText()</code> can display a paste permission prompt. The fallback uses a hidden textarea when the async Clipboard API is unavailable.</p>
  `;
  const log = q('[data-clip-log]', el);
  const result = q('[data-clip-result]', el);
  const text = q('[data-clip-text]', el);
  const write = (message, kind = '') => logLine(log, message, kind);

  q('[data-copy]', el).addEventListener('click', async () => {
    try {
      const { copyText } = await import('../lib.js');
      const ok = await copyText(text.value);
      write(ok ? 'Text copied to the clipboard.' : 'Copy failed.', ok ? 'ok' : 'err');
      toast(ok ? 'Copied' : 'Copy failed', ok ? 'ok' : 'bad');
    } catch (error) {
      write(error.message, 'err');
    }
  });

  q('[data-copy-url]', el).addEventListener('click', async () => {
    const { copyText } = await import('../lib.js');
    const ok = await copyText(location.href);
    write(ok ? 'Page URL copied.' : 'Copy failed.', ok ? 'ok' : 'err');
  });

  q('[data-read]', el).addEventListener('click', async () => {
    try {
      if (!navigator.clipboard?.readText) throw new Error('clipboard.readText() is unavailable');
      const value = await navigator.clipboard.readText();
      result.textContent = value || '— clipboard is empty —';
      write(`Read ${value.length} characters.`, 'ok');
    } catch (error) {
      result.textContent = error.message;
      write(`Read failed: ${error.message}`, 'err');
    }
  });
}

export function visualViewport(el) {
  const bag = createBag();
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('visual height', '<span data-vv-height>—</span>', 'readout--lg')}
      ${readout('keyboard delta', '<span data-vv-keyboard>—</span>', 'readout--lg')}
    </div>
    <div class="demo__panel">
      <div style="height:138px;border:1px solid var(--line);border-radius:10px;position:relative;overflow:hidden;background:rgba(255,255,255,.025)">
        <div data-vv-bar style="position:absolute;left:0;right:0;top:0;height:100%;background:linear-gradient(180deg,rgba(216,255,79,.15),rgba(216,255,79,.03));border-bottom:1px solid var(--lime);transition:height .12s linear"></div>
        <div style="position:absolute;left:8px;bottom:8px;font:8px var(--mono);color:var(--faint)">VISUAL VIEWPORT</div>
        <div style="position:absolute;left:8px;top:8px;font:8px var(--mono);color:var(--lime)" data-vv-label>—</div>
      </div>
    </div>
    ${kv([
      ['innerHeight', '<span data-vv-inner>—</span>'],
      ['visualViewport.height', '<span data-vv-vh>—</span>'],
      ['visualViewport.offsetTop', '<span data-vv-offset>—</span>'],
      ['visualViewport.scale', '<span data-vv-scale>—</span>'],
      ['document scrollY', '<span data-vv-scroll>—</span>']
    ])}
    <label class="field"><span class="field__label">Focus this input to open the keyboard</span><input class="input" placeholder="Tap here on iPhone"></label>
    <p class="demo__hint">The keyboard shrinks the visual viewport, not necessarily the layout viewport. Listen to <code>visualViewport</code> resize/scroll to keep inputs and bottom bars visible. The page uses <code>interactive-widget=resizes-content</code>.</p>
  `;
  const update = () => {
    const vv = window.visualViewport;
    const height = vv ? vv.height : innerHeight;
    const offset = vv ? vv.offsetTop : 0;
    const scale = vv ? vv.scale : 1;
    const keyboard = Math.max(0, Math.round(innerHeight - height));
    const pct = Math.min(100, (height / Math.max(1, innerHeight)) * 100);
    q('[data-vv-height]', el).textContent = `${Math.round(height)} px`;
    q('[data-vv-keyboard]', el).textContent = `${keyboard} px`;
    q('[data-vv-bar]', el).style.height = `${pct}%`;
    q('[data-vv-label]', el).textContent = `${Math.round(height)}px`;
    q('[data-vv-inner]', el).textContent = `${innerHeight} px`;
    q('[data-vv-vh]', el).textContent = `${Math.round(height)} px`;
    q('[data-vv-offset]', el).textContent = `${Math.round(offset)} px`;
    q('[data-vv-scale]', el).textContent = scale.toFixed(2);
    q('[data-vv-scroll]', el).textContent = `${Math.round(scrollY)} px`;
  };
  update();
  const vv = window.visualViewport;
  if (vv) {
    bag.on(vv, 'resize', update);
    bag.on(vv, 'scroll', update);
  }
  bag.on(window, 'resize', update);
  bag.interval(update, 500);
  return () => bag.dispose();
}

export async function permissions(el) {
  const bag = createBag();
  const names = [
    ['geolocation', 'Location'],
    ['notifications', 'Notifications'],
    ['camera', 'Camera'],
    ['microphone', 'Microphone'],
    ['clipboard-read', 'Clipboard read'],
    ['clipboard-write', 'Clipboard write'],
    ['persistent-storage', 'Persistent storage']
  ];

  const render = async () => {
    const rows = [];
    for (const [name, label] of names) {
      let state = 'unsupported';
      let status = null;
      try {
        status = await navigator.permissions.query({ name });
        state = status.state;
      } catch (_) {}
      rows.push({ name, label, state, status });
    }
    el.innerHTML = `
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:5px">Permission states</div>
        ${rows.map((row) => `
          <div class="perm-row">
            <div><div class="perm-row__name">${esc(row.name)}</div><div class="demo__hint">${esc(row.label)}</div></div>
            <span class="status ${row.state === 'granted' ? 'status--ok' : row.state === 'prompt' ? 'status--install' : row.state === 'denied' ? 'status--no' : 'status--neutral'}"><span class="status__dot"></span>${esc(row.state)}</span>
          </div>`).join('')}
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-refresh>Refresh states</button>
      </div>
      <div class="log" data-perm-log><div class="dim">Permission changes will appear here if the browser reports them.</div></div>
      <p class="demo__hint">The Permissions API reports the current state without triggering a prompt. Safari supports a subset of names; unsupported names show as “unsupported”. A <strong>prompt</strong> state means the user has not decided yet.</p>
    `;
    const log = q('[data-perm-log]', el);
    for (const row of rows) {
      if (row.status) {
        const handler = () => logLine(log, `${row.name} → ${row.status.state}`, 'ok');
        row.status.addEventListener('change', handler);
        bag.add(() => row.status.removeEventListener('change', handler));
      }
    }
    q('[data-refresh]', el).addEventListener('click', render);
  };
  if (!navigator.permissions) {
    el.innerHTML = errorPanel('The Permissions API is unavailable in this browser.');
    return;
  }
  await render();
  return () => bag.dispose();
}

export function vibration(el) {
  const supported = typeof navigator.vibrate === 'function';
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('navigator.vibrate', supported ? 'AVAILABLE' : 'MISSING', 'readout--lg')}
      ${readout('platform', isIOS() ? 'iOS' : 'other', 'readout--lg')}
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-vibrate>Vibrate [120, 60, 120]</button>
    </div>
    <div class="log" data-vibrate-log><div class="dim">Vibration results will appear here.</div></div>
    <p class="demo__hint">iOS Safari does not implement the Vibration API. Web pages cannot reach the Taptic Engine. Use visual or audio feedback instead; native apps can use Core Haptics.</p>
  `;
  const log = q('[data-vibrate-log]', el);
  q('[data-vibrate]', el).addEventListener('click', () => {
    if (!supported) {
      logLine(log, 'navigator.vibrate is undefined on iOS.', 'err');
      toast('Vibration is not available on iOS', 'bad');
      return;
    }
    const result = navigator.vibrate([120, 60, 120]);
    logLine(log, `navigator.vibrate() returned ${result}.`, result ? 'ok' : 'err');
  });
}
