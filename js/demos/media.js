import { esc, toast, downloadBlob, canShareFiles, fmtBytes } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine, stopStream } from './shared.js';

export function camera(el) {
  const bag = createBag();
  let stream = null;
  let facing = 'environment';
  let snapshotBlob = null;
  let snapshotName = 'pwa-atlas-snapshot.png';
  let snapshotUrl = null;

  const render = () => {
    el.innerHTML = `
      <div class="camera-stage">
        <video data-camera-video playsinline muted autoplay></video>
        <div class="camera-placeholder" data-camera-placeholder>
          <div>${'<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>'}</div>
          <div>Camera preview</div>
          <div style="text-transform:none;letter-spacing:0;font-family:var(--font);font-size:10px;color:var(--faint)">Tap Start camera and allow access</div>
        </div>
      </div>
      <div class="demo__row">
        <button class="btn btn--sm btn--accent" type="button" data-start>Start camera</button>
        <button class="btn btn--sm btn--ghost" type="button" data-switch>Switch camera</button>
        <button class="btn btn--sm btn--ghost" type="button" data-snapshot disabled>Snapshot</button>
        <button class="btn btn--sm btn--ghost" type="button" data-stop disabled>Stop</button>
      </div>
      <div class="demo__panel" data-snapshot-panel hidden>
        <div class="readout__k" style="margin-bottom:6px">Captured frame</div>
        <img data-snapshot-image alt="Camera snapshot" style="width:100%;border-radius:10px">
        <div class="demo__row" style="margin-top:8px">
          <button class="btn btn--sm btn--ghost" type="button" data-save>Download PNG</button>
          <button class="btn btn--sm btn--ghost" type="button" data-share>Share PNG</button>
        </div>
      </div>
      <div class="log" data-camera-log><div class="dim">Camera events will appear here.</div></div>
      <p class="demo__hint">getUserMedia requires HTTPS and a user gesture. iOS shows a green privacy indicator while the camera is live. Tracks are stopped when you close this sheet.</p>
    `;
    const video = q('[data-camera-video]', el);
    const placeholder = q('[data-camera-placeholder]', el);
    const log = q('[data-camera-log]', el);
    const write = (message, kind = '') => logLine(log, message, kind);

    const setLive = (live) => {
      placeholder.hidden = live;
      q('[data-start]', el).disabled = live;
      q('[data-switch]', el).disabled = !live;
      q('[data-stop]', el).disabled = !live;
      q('[data-snapshot]', el).disabled = !live;
    };

    const stop = () => {
      stopStream(stream);
      stream = null;
      video.srcObject = null;
      setLive(false);
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        write('getUserMedia is unavailable in this context.', 'err');
        return;
      }
      stop();
      try {
        write(`Requesting ${facing} camera…`);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
        video.srcObject = stream;
        await video.play();
        setLive(true);
        const track = stream.getVideoTracks()[0];
        const settings = track.getSettings?.() || {};
        write(`Live: ${esc(settings.width || '?')}×${esc(settings.height || '?')} · ${esc(track.label || 'camera')}`, 'ok');
        toast('Camera is live', 'ok');
      } catch (error) {
        write(`Camera failed: ${error.name} — ${error.message}`, 'err');
        toast(`Camera failed: ${error.name}`, 'bad');
      }
    };

    q('[data-start]', el).addEventListener('click', start);
    q('[data-switch]', el).addEventListener('click', () => {
      facing = facing === 'environment' ? 'user' : 'environment';
      start();
    });
    q('[data-stop]', el).addEventListener('click', () => {
      stop();
      write('Camera stopped.', 'ok');
    });
    q('[data-snapshot]', el).addEventListener('click', () => {
      if (!video.videoWidth) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      canvas.toBlob((blob) => {
        snapshotBlob = blob;
        snapshotName = `pwa-atlas-${Date.now()}.png`;
        const image = q('[data-snapshot-image]', el);
        if (snapshotUrl) URL.revokeObjectURL(snapshotUrl);
        snapshotUrl = URL.createObjectURL(blob);
        image.src = snapshotUrl;
        q('[data-snapshot-panel]', el).hidden = false;
        write(`Snapshot captured · ${canvas.width}×${canvas.height} · ${fmtBytes(blob.size)}`, 'ok');
      }, 'image/png');
    });
    q('[data-save]', el).addEventListener('click', () => {
      if (!snapshotBlob) return;
      downloadBlob(snapshotBlob, snapshotName);
      write('Snapshot downloaded.', 'ok');
    });
    q('[data-share]', el).addEventListener('click', async () => {
      if (!snapshotBlob) return;
      const file = new File([snapshotBlob], snapshotName, { type: 'image/png' });
      if (!canShareFiles(file)) {
        write('File sharing is unavailable; downloading instead.', 'err');
        downloadBlob(snapshotBlob, snapshotName);
        return;
      }
      try {
        await navigator.share({ files: [file], title: 'PWA Atlas camera snapshot' });
        write('Snapshot shared.', 'ok');
      } catch (error) {
        if (error.name !== 'AbortError') write(`Share failed: ${error.message}`, 'err');
      }
    });
    bag.add(stop);
    bag.add(() => { if (snapshotUrl) URL.revokeObjectURL(snapshotUrl); });
    write('Camera demo ready. The video element uses playsinline to stay in the page.');
  };
  render();
  return () => bag.dispose();
}

export function microphone(el) {
  const bag = createBag();
  let stream = null;
  let audioContext = null;
  let analyser = null;
  let recorder = null;
  let chunks = [];
  let rafId = 0;
  let recording = false;
  let startedAt = 0;
  let timer = null;

  el.innerHTML = `
    <canvas data-wave style="width:100%;height:74px;border-radius:10px;background:#08090b;border:1px solid var(--line)"></canvas>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-start>Start microphone</button>
      <button class="btn btn--sm btn--ghost" type="button" data-record disabled>Record 15s max</button>
      <button class="btn btn--sm btn--ghost" type="button" data-stop disabled>Stop</button>
      <span class="status status--neutral" data-mic-status><span class="status__dot"></span>idle</span>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Recording</div>
      <div class="readout__v" data-mic-time style="font-size:1.4rem">00:00.0</div>
      <audio data-playback controls style="width:100%;margin-top:8px" hidden></audio>
    </div>
    <div class="log" data-mic-log><div class="dim">Microphone events will appear here.</div></div>
    <p class="demo__hint">The waveform is an AnalyserNode reading the live stream. Recording uses MediaRecorder. Audio is never uploaded. iOS shows an orange privacy indicator while the microphone is live.</p>
  `;
  const log = q('[data-mic-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-mic-status]', el);
  const setStatus = (text, cls = 'status--neutral') => {
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="status__dot"></span>${esc(text)}`;
  };
  const wave = q('[data-wave]', el);
  const waveCtx = wave.getContext('2d');
  const timeLabel = q('[data-mic-time]', el);

  const resizeWave = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const rect = wave.getBoundingClientRect();
    wave.width = Math.round(rect.width * dpr || 300);
    wave.height = Math.round(74 * dpr);
    waveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = () => {
    const rect = wave.getBoundingClientRect();
    const width = rect.width || 300;
    const height = 74;
    waveCtx.clearRect(0, 0, width, height);
    waveCtx.strokeStyle = 'rgba(255,255,255,.08)';
    waveCtx.beginPath();
    waveCtx.moveTo(0, height / 2);
    waveCtx.lineTo(width, height / 2);
    waveCtx.stroke();
    if (analyser) {
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(data);
      waveCtx.strokeStyle = '#d8ff4f';
      waveCtx.lineWidth = 1.4;
      waveCtx.shadowBlur = 10;
      waveCtx.shadowColor = 'rgba(216,255,79,.6)';
      waveCtx.beginPath();
      for (let i = 0; i < data.length; i++) {
        const x = (i / data.length) * width;
        const y = (data[i] / 128) * (height / 2);
        if (i === 0) waveCtx.moveTo(x, y);
        else waveCtx.lineTo(x, y);
      }
      waveCtx.stroke();
      waveCtx.shadowBlur = 0;
    }
    rafId = requestAnimationFrame(draw);
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      write('getUserMedia is unavailable.', 'err');
      return;
    }
    try {
      setStatus('requesting', 'status--partial');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      await audioContext.resume();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      resizeWave();
      cancelAnimationFrame(rafId);
      draw();
      q('[data-start]', el).disabled = true;
      q('[data-stop]', el).disabled = false;
      q('[data-record]', el).disabled = false;
      setStatus('live', 'status--ok');
      write('Microphone live. Speak to see the waveform.', 'ok');
      toast('Microphone is live', 'ok');
    } catch (error) {
      setStatus('blocked', 'status--no');
      write(`Microphone failed: ${error.name} — ${error.message}`, 'err');
      toast(`Microphone failed: ${error.name}`, 'bad');
    }
  };

  const stopRecording = () => {
    if (!recording) return;
    recording = false;
    try { recorder?.stop(); } catch (_) {}
    clearInterval(timer);
  };

  const stop = () => {
    stopRecording();
    stopStream(stream);
    stream = null;
    cancelAnimationFrame(rafId);
    try { audioContext?.close()?.catch?.(() => {}); } catch (_) {}
    audioContext = null;
    analyser = null;
    q('[data-start]', el).disabled = false;
    q('[data-stop]', el).disabled = true;
    q('[data-record]', el).disabled = true;
    setStatus('stopped', 'status--neutral');
    timeLabel.textContent = '00:00.0';
    write('Microphone stopped.', 'ok');
  };

  q('[data-start]', el).addEventListener('click', start);
  q('[data-stop]', el).addEventListener('click', stop);
  q('[data-record]', el).addEventListener('click', async () => {
    if (!stream || recording) return;
    const mimeCandidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    const mimeType = mimeCandidates.find((type) => window.MediaRecorder?.isTypeSupported?.(type)) || '';
    try {
      chunks = [];
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/mp4' });
        const playback = q('[data-playback]', el);
        playback.src = URL.createObjectURL(blob);
        playback.hidden = false;
        write(`Recording ready · ${fmtBytes(blob.size)} · ${recorder.mimeType || mimeType}`, 'ok');
        toast('Recording ready — press play', 'ok');
      };
      recorder.start();
      recording = true;
      startedAt = performance.now();
      timer = setInterval(() => {
        const seconds = (performance.now() - startedAt) / 1000;
        timeLabel.textContent = `00:${String(Math.floor(seconds)).padStart(2, '0')}.${String(Math.floor((seconds % 1) * 10))}`;
        if (seconds >= 15) {
          stopRecording();
          write('Reached the 15 second demo limit.', 'ok');
        }
      }, 100);
      write('Recording started.', 'ok');
    } catch (error) {
      write(`MediaRecorder failed: ${error.message}`, 'err');
    }
  });

  bag.on(window, 'resize', resizeWave);
  bag.add(stop);
  resizeWave();
  return () => bag.dispose();
}

export function fileCapture(el) {
  let url = null;
  el.innerHTML = `
    <label class="demo__panel" style="display:grid;place-items:center;gap:8px;padding:26px;border-style:dashed;cursor:pointer">
      <input type="file" accept="image/*" capture="environment" data-file hidden>
      <span style="display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:var(--accent-soft);color:var(--accent)">${'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>'}</span>
      <span style="font-weight:600;font-size:13px">Take a photo or choose one</span>
      <span class="demo__hint">input type="file" · accept="image/*" · capture="environment"</span>
    </label>
    <div class="demo__panel" data-file-panel hidden>
      <img data-file-preview alt="Selected photo" style="width:100%;border-radius:10px">
      <div class="kv" style="margin-top:8px" data-file-info></div>
      <div class="demo__row" style="margin-top:8px">
        <button class="btn btn--sm btn--ghost" type="button" data-file-download>Download</button>
        <button class="btn btn--sm btn--ghost" type="button" data-file-share>Share</button>
      </div>
    </div>
    <div class="log" data-file-log><div class="dim">File selection details will appear here.</div></div>
    <p class="demo__hint">This is the simplest camera path on iOS: the OS opens the camera directly, with no getUserMedia permission code. The user can also choose the photo library. Files opened this way never touch a server.</p>
  `;
  const input = q('[data-file]', el);
  const log = q('[data-file-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  let selected = null;

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    selected = file;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    const preview = q('[data-file-preview]', el);
    preview.src = url;
    q('[data-file-panel]', el).hidden = false;
    const image = new Image();
    image.src = url;
    image.onload = () => {
      q('[data-file-info]', el).innerHTML = [
        ['name', esc(file.name)],
        ['type', esc(file.type)],
        ['size', fmtBytes(file.size)],
        ['dimensions', `${image.naturalWidth} × ${image.naturalHeight}`],
        ['last modified', new Date(file.lastModified).toLocaleString()]
      ].map(([k, v]) => `<div class="kv__row"><span>${k}</span><b>${v}</b></div>`).join('');
    };
    write(`Selected ${file.name} · ${fmtBytes(file.size)}`, 'ok');
  });

  q('[data-file-download]', el).addEventListener('click', () => {
    if (selected) downloadBlob(selected, selected.name || 'photo.jpg');
  });
  q('[data-file-share]', el).addEventListener('click', async () => {
    if (!selected) return;
    if (!canShareFiles(selected)) {
      downloadBlob(selected, selected.name || 'photo.jpg');
      write('Sharing unavailable; downloaded instead.', 'err');
      return;
    }
    try {
      await navigator.share({ files: [selected], title: 'A photo from PWA Atlas' });
      write('Photo shared.', 'ok');
    } catch (error) {
      if (error.name !== 'AbortError') write(`Share failed: ${error.message}`, 'err');
    }
  });
  return () => { if (url) URL.revokeObjectURL(url); };
}

export function webAudio(el) {
  const bag = createBag();
  let audioContext = null;
  let analyser = null;
  let rafId = 0;
  let master = null;

  el.innerHTML = `
    <canvas data-audio-wave style="width:100%;height:80px;border-radius:10px;background:#08090b;border:1px solid var(--line)"></canvas>
    <div class="demo__row" style="gap:5px">
      ${[['C', 261.63], ['D', 293.66], ['E', 329.63], ['F', 349.23], ['G', 392], ['A', 440], ['B', 493.88]].map(([name, freq]) => `<button class="btn btn--sm btn--ghost" type="button" data-note="${freq}" style="flex:1;min-width:36px;padding:0">${name}</button>`).join('')}
    </div>
    <div class="demo__row">
      <label class="field" style="flex:1"><span class="field__label">Master volume</span><input type="range" data-volume min="0" max="0.6" step="0.01" value="0.22"></label>
      <span class="status status--ok" data-audio-status><span class="status__dot"></span>ready</span>
    </div>
    <div class="log" data-audio-log><div class="dim">Web Audio events will appear here.</div></div>
    <p class="demo__hint">The notes are generated by oscillators with a short gain envelope. An AnalyserNode draws the waveform. AudioContext must be created or resumed inside a user gesture on iOS.</p>
  `;
  const canvas = q('[data-audio-wave]', el);
  const context2d = canvas.getContext('2d');
  const log = q('[data-audio-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr || 300);
    canvas.height = Math.round(80 * dpr);
    context2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const init = async () => {
    if (audioContext) return;
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    master = audioContext.createGain();
    master.gain.value = Number(q('[data-volume]', el).value);
    analyser.connect(master).connect(audioContext.destination);
    resize();
    const draw = () => {
      const width = canvas.getBoundingClientRect().width || 300;
      const height = 80;
      context2d.clearRect(0, 0, width, height);
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(data);
      context2d.strokeStyle = '#d8ff4f';
      context2d.lineWidth = 1.3;
      context2d.beginPath();
      for (let i = 0; i < data.length; i++) {
        const x = (i / data.length) * width;
        const y = (data[i] / 128) * (height / 2);
        if (i === 0) context2d.moveTo(x, y);
        else context2d.lineTo(x, y);
      }
      context2d.stroke();
      rafId = requestAnimationFrame(draw);
    };
    draw();
    write('AudioContext created and resumed.', 'ok');
  };

  const play = async (freq) => {
    await init();
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.7, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(gain).connect(analyser);
    osc.start(now);
    osc.stop(now + 0.6);
    q('[data-audio-status]', el).className = 'status status--ok';
    q('[data-audio-status]', el).innerHTML = `<span class="status__dot"></span>${Math.round(freq)} Hz`;
  };

  qa('[data-note]', el).forEach((button) => {
    button.addEventListener('click', () => play(Number(button.dataset.note)));
  });
  q('[data-volume]', el).addEventListener('input', (event) => {
    if (master && audioContext) master.gain.setTargetAtTime(Number(event.target.value), audioContext.currentTime, 0.02);
  });
  bag.on(window, 'resize', resize);
  bag.add(() => {
    cancelAnimationFrame(rafId);
    try { audioContext?.close()?.catch?.(() => {}); } catch (_) {}
  });
  return () => bag.dispose();
}

export function pip(el) {
  const bag = createBag();
  el.innerHTML = `
    <div class="demo-media" style="position:relative">
      <video data-pip-video playsinline loop preload="metadata" poster="assets/media/pip-poster.png" style="width:100%;aspect-ratio:9/16;max-height:330px;object-fit:cover;background:#000" controls>
        <source src="assets/media/demo.mp4" type="video/mp4">
      </video>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-play>Play / pause</button>
      <button class="btn btn--sm btn--ghost" type="button" data-pip>Picture in Picture</button>
      <button class="btn btn--sm btn--ghost" type="button" data-metadata>Set Media Session</button>
    </div>
    <div class="demo__row">
      <span class="status status--neutral" data-pip-status><span class="status__dot"></span>inline</span>
      <span class="demo__hint" style="margin:0">Silent AAC track · 540 × 960 · 8 s</span>
    </div>
    <div class="log" data-pip-log><div class="dim">Media events will appear here.</div></div>
    <p class="demo__hint">Picture in Picture is supported on iPhone from iOS 13.4. The video stays inline until you request PiP. Media Session metadata appears in the Lock Screen / Now Playing card.</p>
  `;
  const video = q('[data-pip-video]', el);
  const log = q('[data-pip-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-pip-status]', el);
  const setStatus = (text, cls = 'status--neutral') => {
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="status__dot"></span>${esc(text)}`;
  };

  const setMetadata = () => {
    if (!('mediaSession' in navigator)) {
      write('Media Session is unavailable.', 'err');
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: 'PWA Atlas',
      artist: 'Every capability, one home screen',
      album: 'iOS field guide',
      artwork: [
        { src: 'assets/media/ar-poster.png', sizes: '1200x1200', type: 'image/png' },
        { src: 'assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' }
      ]
    });
    try {
      navigator.mediaSession.setActionHandler('play', () => video.play());
      navigator.mediaSession.setActionHandler('pause', () => video.pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => { video.currentTime = Math.max(0, video.currentTime - 5); });
      navigator.mediaSession.setActionHandler('seekforward', () => { video.currentTime = Math.min(video.duration || 8, video.currentTime + 5); });
      navigator.mediaSession.setActionHandler('stop', () => video.pause());
    } catch (_) {}
    write('Media Session metadata set.', 'ok');
    toast('Now Playing metadata set', 'ok');
  };

  q('[data-play]', el).addEventListener('click', async () => {
    try {
      if (video.paused) {
        await video.play();
        setMetadata();
        setStatus('playing', 'status--ok');
        write('Playing.', 'ok');
      } else {
        video.pause();
        setStatus('paused', 'status--neutral');
        write('Paused.', 'ok');
      }
    } catch (error) {
      write(`Playback failed: ${error.message}`, 'err');
    }
  });

  q('[data-pip]', el).addEventListener('click', async () => {
    try {
      if (video.paused) await video.play();
      if (video.requestPictureInPicture) {
        await video.requestPictureInPicture();
      } else if (typeof video.webkitSetPresentationMode === 'function') {
        video.webkitSetPresentationMode('picture-in-picture');
      } else {
        throw new Error('Picture in Picture is unavailable');
      }
      write('Picture in Picture requested.', 'ok');
    } catch (error) {
      write(`PiP failed: ${error.message}`, 'err');
      toast(`PiP failed: ${error.message}`, 'bad');
    }
  });

  q('[data-metadata]', el).addEventListener('click', setMetadata);

  const onEnterPiP = () => { setStatus('picture in picture', 'status--ok'); write('Entered PiP.', 'ok'); };
  const onLeavePiP = () => { setStatus('inline', 'status--neutral'); write('Left PiP.', 'ok'); };
  video.addEventListener('enterpictureinpicture', onEnterPiP);
  video.addEventListener('leavepictureinpicture', onLeavePiP);
  video.addEventListener('webkitpresentationmodechanged', () => {
    const mode = video.webkitPresentationMode;
    setStatus(mode === 'picture-in-picture' ? 'picture in picture' : mode, mode === 'picture-in-picture' ? 'status--ok' : 'status--neutral');
  });
  bag.add(() => {
    video.removeEventListener('enterpictureinpicture', onEnterPiP);
    video.removeEventListener('leavepictureinpicture', onLeavePiP);
    video.pause();
    try { document.exitPictureInPicture?.().catch(() => {}); } catch (_) {}
    try { navigator.mediaSession.metadata = null; } catch (_) {}
  });
  return () => bag.dispose();
}

export function speech(el) {
  const bag = createBag();
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let listening = false;

  el.innerHTML = `
    <div class="demo__panel">
      <div class="demo__row" style="justify-content:space-between"><div class="readout__k">Speech synthesis</div><span class="status ${'speechSynthesis' in window ? 'status--ok' : 'status--no'}"><span class="status__dot"></span>${'speechSynthesis' in window ? 'available' : 'missing'}</span></div>
      <textarea class="textarea" data-tts-text style="margin-top:8px">Every PWA capability. One home screen.</textarea>
      <div class="demo__grid" style="margin-top:8px">
        <label class="field"><span class="field__label">Voice</span><select class="select" data-voice></select></label>
        <label class="field"><span class="field__label">Rate</span><div class="slider-row"><input type="range" data-rate min="0.6" max="1.6" step="0.05" value="1"><span class="readout__v" data-rate-v style="font-size:11px">1.00</span></div></label>
      </div>
      <div class="demo__row" style="margin-top:8px">
        <button class="btn btn--sm btn--accent" type="button" data-speak>Speak</button>
        <button class="btn btn--sm btn--ghost" type="button" data-pause>Pause</button>
        <button class="btn btn--sm btn--ghost" type="button" data-cancel>Cancel</button>
      </div>
    </div>
    <div class="demo__panel">
      <div class="demo__row" style="justify-content:space-between"><div class="readout__k">Speech recognition</div><span class="status ${Recognition ? 'status--ok' : 'status--no'}"><span class="status__dot"></span>${Recognition ? 'available' : 'missing'}</span></div>
      <div class="readout__v" data-transcript style="margin-top:8px;font-size:13px;min-height:38px;line-height:1.5">Tap Start listening, then speak.</div>
      <div class="demo__row" style="margin-top:8px">
        <button class="btn btn--sm btn--accent" type="button" data-listen ${Recognition ? '' : 'disabled'}>Start listening</button>
        <button class="btn btn--sm btn--ghost" type="button" data-listen-stop disabled>Stop</button>
      </div>
    </div>
    <div class="log" data-speech-log><div class="dim">Speech events will appear here.</div></div>
    <p class="demo__hint">Safari uses <code>webkitSpeechRecognition</code> and may send audio to Apple’s servers. Synthesis uses on-device system voices; Siri voices are not exposed. Both require a gesture.</p>
  `;
  const log = q('[data-speech-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const voiceSelect = q('[data-voice]', el);
  const updateVoices = () => {
    const voices = speechSynthesis?.getVoices?.() || [];
    voiceSelect.innerHTML = voices.length
      ? voices.map((voice, index) => `<option value="${index}">${esc(voice.name)} — ${esc(voice.lang)}</option>`).join('')
      : '<option value="">Default system voice</option>';
    write(`Loaded ${voices.length} system voices.`, voices.length ? 'ok' : 'err');
  };
  if ('speechSynthesis' in window) {
    updateVoices();
    speechSynthesis.addEventListener('voiceschanged', updateVoices);
    bag.add(() => speechSynthesis.removeEventListener('voiceschanged', updateVoices));
  }

  q('[data-rate]', el).addEventListener('input', (event) => {
    q('[data-rate-v]', el).textContent = Number(event.target.value).toFixed(2);
  });
  q('[data-speak]', el).addEventListener('click', () => {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(q('[data-tts-text]', el).value);
    const voices = speechSynthesis.getVoices();
    const index = Number(voiceSelect.value);
    if (Number.isFinite(index) && voices[index]) utterance.voice = voices[index];
    utterance.rate = Number(q('[data-rate]', el).value);
    utterance.onstart = () => write('Speech started.', 'ok');
    utterance.onend = () => write('Speech finished.', 'ok');
    utterance.onerror = (event) => write(`Speech error: ${event.error}`, 'err');
    speechSynthesis.speak(utterance);
  });
  q('[data-pause]', el).addEventListener('click', () => {
    if (speechSynthesis.speaking && !speechSynthesis.paused) speechSynthesis.pause();
    else speechSynthesis.resume();
  });
  q('[data-cancel]', el).addEventListener('click', () => {
    speechSynthesis.cancel();
    write('Speech cancelled.', 'ok');
  });

  const transcript = q('[data-transcript]', el);
  const startListen = () => {
    if (!Recognition) return;
    try {
      recognition = new Recognition();
      recognition.lang = 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onstart = () => {
        listening = true;
        q('[data-listen]', el).disabled = true;
        q('[data-listen-stop]', el).disabled = false;
        write('Recognition listening…', 'ok');
      };
      recognition.onresult = (event) => {
        let text = '';
        for (let i = event.resultIndex; i < event.results.length; i++) text += event.results[i][0].transcript;
        transcript.textContent = text || '…';
        if (event.results[event.results.length - 1].isFinal) write(`Final: ${text}`, 'ok');
      };
      recognition.onerror = (event) => {
        write(`Recognition error: ${event.error}`, 'err');
        if (event.error === 'not-allowed') toast('Microphone permission denied', 'bad');
      };
      recognition.onend = () => {
        listening = false;
        q('[data-listen]', el).disabled = false;
        q('[data-listen-stop]', el).disabled = true;
        write('Recognition ended.', 'ok');
      };
      recognition.start();
    } catch (error) {
      write(`Recognition failed: ${error.message}`, 'err');
    }
  };
  q('[data-listen]', el).addEventListener('click', startListen);
  q('[data-listen-stop]', el).addEventListener('click', () => {
    try { recognition?.stop(); } catch (_) {}
  });

  bag.add(() => {
    try { window.speechSynthesis?.cancel(); } catch (_) {}
    try { recognition?.abort(); } catch (_) {}
  });
  return () => bag.dispose();
}

export function screenCapture(el) {
  const bag = createBag();
  let stream = null;
  el.innerHTML = `
    <div class="demo-media" style="background:#050607;aspect-ratio:16/9">
      <video data-screen-video playsinline muted autoplay style="width:100%;height:100%;object-fit:contain"></video>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-screen-start ${navigator.mediaDevices?.getDisplayMedia ? '' : 'disabled'}>Share screen</button>
      <button class="btn btn--sm btn--ghost" type="button" data-screen-stop disabled>Stop capture</button>
      <span class="status status--neutral" data-screen-status><span class="status__dot"></span>idle</span>
    </div>
    <div class="log" data-screen-log><div class="dim">Screen capture events will appear here.</div></div>
    <p class="demo__hint">getDisplayMedia() is new to Safari 27 on iOS. The OS presents its own picker; a website cannot choose the surface or start capture silently. Stop the track when finished.</p>
  `;
  const video = q('[data-screen-video]', el);
  const log = q('[data-screen-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-screen-status]', el);
  const setStatus = (text, cls = 'status--neutral') => {
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="status__dot"></span>${esc(text)}`;
  };

  const stop = () => {
    stopStream(stream);
    stream = null;
    video.srcObject = null;
    q('[data-screen-start]', el).disabled = false;
    q('[data-screen-stop]', el).disabled = true;
    setStatus('stopped', 'status--neutral');
  };

  q('[data-screen-start]', el).addEventListener('click', async () => {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('getDisplayMedia is unavailable');
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      video.srcObject = stream;
      await video.play();
      q('[data-screen-start]', el).disabled = true;
      q('[data-screen-stop]', el).disabled = false;
      setStatus('sharing', 'status--ok');
      write('Screen capture started.', 'ok');
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        write('The user stopped sharing.', 'ok');
        stop();
      });
    } catch (error) {
      write(`Screen capture failed: ${error.name} — ${error.message}`, 'err');
      toast(`Screen capture failed: ${error.name}`, 'bad');
    }
  });
  q('[data-screen-stop]', el).addEventListener('click', () => {
    stop();
    write('Screen capture stopped.', 'ok');
  });
  bag.add(stop);
  return () => bag.dispose();
}
