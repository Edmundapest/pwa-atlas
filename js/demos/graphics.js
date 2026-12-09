import { esc, fmtBytes, toast } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine, sleep } from './shared.js';

export function webgl(el) {
  const bag = createBag();
  el.innerHTML = `
    <canvas data-gl style="width:100%;aspect-ratio:16/10;border-radius:13px;border:1px solid var(--line);background:#07080a"></canvas>
    <div class="demo__grid">
      ${readout('context', '—', 'readout--lg')}
      ${readout('fps', '—', 'readout--lg')}
    </div>
    ${kv([
      ['renderer', '<span data-gl-renderer>—</span>'],
      ['max texture', '<span data-gl-texture>—</span>'],
      ['GLSL', 'ES 3.0']
    ])}
    <div class="demo__row">
      <span class="status status--ok"><span class="status__dot"></span>GPU shader</span>
      <button class="btn btn--sm btn--ghost" type="button" data-gl-toggle>Pause</button>
    </div>
    <div class="log" data-gl-log><div class="dim">WebGL diagnostics will appear here.</div></div>
    <p class="demo__hint">A full-screen fragment shader draws the orb and its orbit with GLSL. WebGL 2 is available on iOS 15+. The canvas is capped at 2× pixel ratio to avoid unnecessary GPU cost.</p>
  `;
  const canvas = q('[data-gl]', el);
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  const log = q('[data-gl-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  if (!gl) {
    el.innerHTML = errorPanel('WebGL 2 is unavailable in this context.');
    return;
  }
  const vsSource = `#version 300 es
  in vec2 a_pos;
  out vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }`;
  const fsSource = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  out vec4 outColor;
  uniform float u_time;
  uniform vec2 u_res;
  void main() {
    vec2 p = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
    vec2 orbit = vec2(0.20 * sin(u_time * 0.42), 0.10 * cos(u_time * 0.34));
    float d = length(p - orbit);
    float orb = 1.0 - smoothstep(0.0, 0.30, d);
    float halo = (1.0 - smoothstep(0.0, 0.48, d)) * 0.18;
    float ring = 1.0 - smoothstep(0.0, 0.010, abs(length(p) - 0.35 - 0.018 * sin(u_time * 1.2)));
    float rings = (1.0 - smoothstep(0.0, 0.006, abs(length(p) - 0.47 - 0.012 * cos(u_time * 0.8)))) * 0.5;
    vec3 bg = mix(vec3(0.018, 0.022, 0.028), vec3(0.055, 0.075, 0.030), v_uv.y);
    vec3 lime = vec3(0.847, 1.0, 0.310);
    vec3 cyan = vec3(0.404, 0.961, 0.871);
    vec3 col = bg;
    col += lime * orb * 0.58;
    col += lime * halo;
    col += cyan * ring * 0.35;
    col += cyan * rings * 0.18;
    float grid = step(0.985, fract(v_uv.x * 24.0)) + step(0.985, fract(v_uv.y * 16.0));
    col += vec3(0.4) * grid * 0.03;
    float vignette = 1.0 - smoothstep(0.25, 1.15, length(p));
    col *= 0.55 + 0.45 * vignette;
    outColor = vec4(col, 1.0);
  }`;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  try {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uRes = gl.getUniformLocation(program, 'u_res');

    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    q('[data-gl-renderer]', el).textContent = renderer;
    q('[data-gl-texture]', el).textContent = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    qa('.readout__v', el)[0].textContent = gl.getParameter(gl.VERSION);
    write(`Context created · ${renderer}`, 'ok');

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width * dpr));
      height = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    };
    resize();
    bag.on(window, 'resize', resize);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      bag.add(() => observer.disconnect());
    }

    let paused = false;
    let frames = 0;
    let fpsAt = performance.now();
    const render = (now) => {
      if (paused) return;
      const seconds = now / 1000;
      gl.uniform1f(uTime, seconds);
      gl.uniform2f(uRes, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames += 1;
      if (now - fpsAt > 500) {
        qa('.readout__v', el)[1].textContent = `${Math.round((frames * 1000) / (now - fpsAt))} fps`;
        frames = 0;
        fpsAt = now;
      }
    };
    bag.raf(render);
    q('[data-gl-toggle]', el).addEventListener('click', (event) => {
      paused = !paused;
      event.currentTarget.textContent = paused ? 'Resume' : 'Pause';
    });
    bag.add(() => {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    });
  } catch (error) {
    write(`Shader setup failed: ${error.message}`, 'err');
    el.innerHTML = errorPanel(error);
  }
  return () => bag.dispose();
}

export async function webgpu(el) {
  if (!('gpu' in navigator)) {
    el.innerHTML = errorPanel('WebGPU is not exposed in this context.', 'Safari 26 / iOS 26 adds WebGPU. Try an iPhone on iOS 26+ or a recent desktop browser.');
    return;
  }
  const bag = createBag();
  el.innerHTML = `<div class="demo__panel"><div class="readout__k">Requesting GPU adapter</div><div class="readout__v" style="margin-top:4px">This can take a moment…</div></div>`;
  let adapter;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  } catch (error) {
    el.innerHTML = errorPanel(error);
    return;
  }
  if (!adapter) {
    el.innerHTML = errorPanel('No GPU adapter was returned.', 'The device may be in low-power mode or the browser may have disabled WebGPU.');
    return;
  }
  const device = await adapter.requestDevice();
  let info = {};
  try {
    info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : {});
  } catch (_) {}
  const limits = adapter.limits || {};
  el.innerHTML = `
    <canvas data-gpu style="width:100%;aspect-ratio:16/10;border-radius:13px;border:1px solid var(--line);background:#07080a"></canvas>
    <div class="demo__grid">
      ${readout('adapter', esc(info.vendor || info.architecture || 'available'), 'readout--lg')}
      ${readout('fps', '—', 'readout--lg')}
    </div>
    ${kv([
      ['vendor', esc(info.vendor || '—')],
      ['architecture', esc(info.architecture || '—')],
      ['device', esc(info.device || '—')],
      ['max buffer', `${fmtBytes(limits.maxBufferSize || 0)}`],
      ['max texture 2D', String(limits.maxTextureDimension2D || '—')],
      ['features', String(adapter.features?.size ?? '—')]
    ])}
    <div class="demo__row">
      <span class="status status--ok"><span class="status__dot"></span>WGSL shader</span>
      <button class="btn btn--sm btn--ghost" type="button" data-gpu-toggle>Pause</button>
    </div>
    <div class="log" data-gpu-log><div class="dim">WebGPU diagnostics will appear here.</div></div>
    <p class="demo__hint">WebGPU is available on iOS 26+ (Safari 26). The triangle is rendered by a WGSL fragment shader with a time uniform. If the adapter is unavailable, the page still works normally.</p>
  `;
  const canvas = q('[data-gpu]', el);
  const log = q('[data-gpu-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const context = canvas.getContext('webgpu');
  if (!context) {
    el.innerHTML = errorPanel('Could not create a WebGPU canvas context.');
    return;
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  const wgsl = `
struct U { time: f32, aspect: f32, pad: vec2f };
@group(0) @binding(0) var<uniform> u: U;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VOut;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  return o;
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let p = (in.uv - 0.5) * vec2f(u.aspect, 1.0);
  let orbit = vec2f(0.20 * sin(u.time * 0.42), 0.10 * cos(u.time * 0.34));
  let d = length(p - orbit);
  let orb = 1.0 - smoothstep(0.0, 0.30, d);
  let halo = (1.0 - smoothstep(0.0, 0.48, d)) * 0.18;
  let ring = 1.0 - smoothstep(0.0, 0.010, abs(length(p) - 0.35 - 0.018 * sin(u.time * 1.2)));
  let rings = (1.0 - smoothstep(0.0, 0.006, abs(length(p) - 0.47 - 0.012 * cos(u.time * 0.8)))) * 0.5;
  let bg = mix(vec3f(0.018, 0.022, 0.028), vec3f(0.055, 0.075, 0.030), in.uv.y);
  let lime = vec3f(0.847, 1.0, 0.310);
  let cyan = vec3f(0.404, 0.961, 0.871);
  var col = bg;
  col += lime * orb * 0.58;
  col += lime * halo;
  col += cyan * ring * 0.35;
  col += cyan * rings * 0.18;
  let grid = step(0.985, fract(in.uv.x * 24.0)) + step(0.985, fract(in.uv.y * 16.0));
  col += vec3f(0.4) * grid * 0.03;
  let vignette = 1.0 - smoothstep(0.25, 1.15, length(p));
  col *= 0.55 + 0.45 * vignette;
  return vec4f(col, 1.0);
}`;
  try {
    const module = device.createShaderModule({ code: wgsl });
    const pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' }
    });
    const uniformBuffer = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniformBuffer } }]
    });
    let width = 0;
    let height = 0;
    const configure = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width * dpr));
      height = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      context.configure({ device, format, alphaMode: 'opaque' });
    };
    configure();
    bag.on(window, 'resize', configure);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(configure);
      observer.observe(canvas);
      bag.add(() => observer.disconnect());
    }
    let paused = false;
    let frames = 0;
    let fpsAt = performance.now();
    const render = (now) => {
      if (paused) return;
      device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([now / 1000, width / height, 0, 0]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: context.getCurrentTexture().createView(),
          clearValue: { r: 0.02, g: 0.025, b: 0.03, a: 1 },
          loadOp: 'clear',
          storeOp: 'store'
        }]
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
      frames += 1;
      if (now - fpsAt > 500) {
        qa('.readout__v', el)[1].textContent = `${Math.round((frames * 1000) / (now - fpsAt))} fps`;
        frames = 0;
        fpsAt = now;
      }
    };
    bag.raf(render);
    q('[data-gpu-toggle]', el).addEventListener('click', (event) => {
      paused = !paused;
      event.currentTarget.textContent = paused ? 'Resume' : 'Pause';
    });
    bag.add(() => { try { device.destroy(); } catch (_) {} });
    write(`Device acquired · ${format}`, 'ok');
  } catch (error) {
    el.innerHTML = errorPanel(error);
  }
  return () => bag.dispose();
}

export async function wasm(el) {
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('WebAssembly', 'supported', 'readout--lg')}
      ${readout('module', 'loading…', 'readout--lg')}
    </div>
    <div class="demo__row" style="align-items:stretch">
      <label class="field" style="flex:1"><span class="field__label">Fibonacci n (0–90)</span><input class="input" type="number" min="0" max="90" value="35" data-wasm-n></label>
      <button class="btn btn--sm btn--accent" type="button" data-wasm-run style="align-self:end">Run WASM</button>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Result</div>
      <div class="readout__v" data-wasm-out style="font-size:1.4rem">—</div>
      <div class="demo__hint" data-wasm-detail style="margin-top:4px">Load the module to begin.</div>
    </div>
    <div class="log" data-wasm-log><div class="dim">WebAssembly events will appear here.</div></div>
    <p class="demo__hint">The module is compiled from WebAssembly text and fetched from the local shell. It computes Fibonacci iteratively in f64 and sums a loop. CSP allows <code>'wasm-unsafe-eval'</code>.</p>
  `;
  const log = q('[data-wasm-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  let instance = null;
  try {
    const response = await fetch('assets/wasm/calc.wasm');
    const bytes = await response.arrayBuffer();
    const { instance: wasmInstance } = await WebAssembly.instantiate(bytes);
    instance = wasmInstance;
    qa('.readout__v', el)[1].textContent = `${(bytes.byteLength / 1024).toFixed(1)} KB`;
    write(`Module instantiated · exports: ${Object.keys(instance.exports).join(', ')}`, 'ok');
    q('[data-wasm-run]', el).addEventListener('click', () => {
      const n = Math.max(0, Math.min(90, Number(q('[data-wasm-n]', el).value) || 0));
      const started = performance.now();
      const value = instance.exports.fib(n);
      const wasmTime = performance.now() - started;
      const jsStarted = performance.now();
      let a = 0;
      let b = 1;
      for (let i = 0; i < n; i++) { const next = a + b; a = b; b = next; }
      const jsTime = performance.now() - jsStarted;
      q('[data-wasm-out]', el).textContent = String(value);
      q('[data-wasm-detail]', el).textContent = `fib(${n}) · WASM ${wasmTime.toFixed(3)} ms · JS ${jsTime.toFixed(3)} ms · sum(1000) = ${instance.exports.sum(1000)}`;
      write(`fib(${n}) = ${value} in ${wasmTime.toFixed(3)} ms`, 'ok');
    });
  } catch (error) {
    write(`Module load failed: ${error.message}`, 'err');
    q('[data-wasm-detail]', el).textContent = error.message;
  }
}

export function worker(el) {
  const bag = createBag();
  el.innerHTML = `
    <div class="demo__row" style="align-items:stretch">
      <label class="field" style="flex:1"><span class="field__label">Find primes below</span><input class="input" type="number" min="1000" max="5000000" step="1000" value="500000" data-worker-n></label>
      <button class="btn btn--sm btn--accent" type="button" data-worker-run style="align-self:end">Start worker</button>
      <button class="btn btn--sm btn--ghost" type="button" data-worker-stop style="align-self:end" disabled>Terminate</button>
    </div>
    <div class="demo__panel">
      <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:5px"><span class="readout__k">Progress</span><span class="readout__v" data-worker-progress style="font-size:11px">idle</span></div>
      <div class="bar" style="height:7px"><span data-worker-bar style="width:0%"></span></div>
      <div class="demo__grid" style="margin-top:10px">
        ${readout('primes', '—', 'readout--lg')}
        ${readout('elapsed', '—', 'readout--lg')}
      </div>
    </div>
    <div class="log" data-worker-log><div class="dim">Worker messages will appear here.</div></div>
    <p class="demo__hint">The worker uses a sieve on another thread and posts progress every ~60 ms. The main thread stays free for scrolling and touch input. The worker is terminated when you close this sheet.</p>
  `;
  const log = q('[data-worker-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  let worker = null;
  let started = 0;

  const stop = (quiet = false) => {
    const hadWorker = Boolean(worker);
    worker?.terminate();
    worker = null;
    q('[data-worker-run]', el).disabled = false;
    q('[data-worker-stop]', el).disabled = true;
    if (hadWorker && !quiet) write('Worker terminated.', 'ok');
  };

  const start = () => {
    stop(true);
    const n = Math.max(1000, Math.min(5000000, Number(q('[data-worker-n]', el).value) || 500000));
    worker = new Worker('js/worker.js', { type: 'classic' });
    started = performance.now();
    q('[data-worker-run]', el).disabled = true;
    q('[data-worker-stop]', el).disabled = false;
    q('[data-worker-progress]', el).textContent = 'starting…';
    q('[data-worker-bar]', el).style.width = '0%';
    qa('.readout__v', el).slice(-2)[0].textContent = '…';
    qa('.readout__v', el).slice(-2)[1].textContent = '0 ms';
    worker.onmessage = (event) => {
      const data = event.data;
      if (data.type === 'progress') {
        const pct = Math.round((data.current / data.n) * 100);
        q('[data-worker-bar]', el).style.width = `${pct}%`;
        q('[data-worker-progress]', el).textContent = `${pct}% · ${data.current.toLocaleString()}`;
      } else if (data.type === 'done') {
        const elapsed = performance.now() - started;
        q('[data-worker-progress]', el).textContent = 'done';
        q('[data-worker-bar]', el).style.width = '100%';
        const values = qa('.readout__v', el);
        values[values.length - 2].textContent = data.count.toLocaleString();
        values[values.length - 1].textContent = `${elapsed.toFixed(0)} ms`;
        write(`Found ${data.count.toLocaleString()} primes below ${data.n.toLocaleString()} in ${elapsed.toFixed(1)} ms`, 'ok');
        stop(true);
      }
    };
    worker.onerror = (error) => {
      write(`Worker error: ${error.message}`, 'err');
      stop();
    };
    worker.postMessage({ n });
    write(`Worker started for n = ${n.toLocaleString()}.`, 'ok');
  };
  q('[data-worker-run]', el).addEventListener('click', start);
  q('[data-worker-stop]', el).addEventListener('click', stop);
  bag.add(() => stop(true));
  return () => bag.dispose();
}

export function offscreen(el) {
  if (!('OffscreenCanvas' in window) || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) {
    el.innerHTML = errorPanel('OffscreenCanvas is unavailable in this context.', 'Safari 16.4+ supports it on iOS.');
    return;
  }
  const bag = createBag();
  el.innerHTML = `
    <canvas data-offscreen style="width:100%;aspect-ratio:16/10;border-radius:13px;border:1px solid var(--line);background:#07080a"></canvas>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-offscreen-start>Start worker render</button>
      <button class="btn btn--sm btn--ghost" type="button" data-offscreen-stop disabled>Stop</button>
      <span class="status status--neutral" data-offscreen-status><span class="status__dot"></span>idle</span>
    </div>
    <div class="log" data-offscreen-log><div class="dim">Worker render events will appear here.</div></div>
    <p class="demo__hint">The canvas is transferred to a worker with <code>transferControlToOffscreen()</code>. All drawing happens off the main thread, so touch input stays responsive even during heavy animation.</p>
  `;
  const canvas = q('[data-offscreen]', el);
  const log = q('[data-offscreen-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const status = q('[data-offscreen-status]', el);
  let worker = null;
  let transferred = false;

  const start = () => {
    if (transferred) return;
    try {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const offscreenCanvas = canvas.transferControlToOffscreen();
      transferred = true;
      worker = new Worker('js/offscreen-worker.js', { type: 'classic' });
      worker.onmessage = (event) => {
        if (event.data.type === 'ready') write('Worker owns the canvas.', 'ok');
        if (event.data.type === 'error') write(event.data.message, 'err');
      };
      worker.postMessage({ canvas: offscreenCanvas, width: canvas.width, height: canvas.height, dpr }, [offscreenCanvas]);
      q('[data-offscreen-start]', el).disabled = true;
      q('[data-offscreen-stop]', el).disabled = false;
      status.className = 'status status--ok';
      status.innerHTML = '<span class="status__dot"></span>worker rendering';
      write('Transferred canvas to worker.', 'ok');
    } catch (error) {
      write(`Transfer failed: ${error.message}`, 'err');
    }
  };
  const stop = () => {
    worker?.terminate();
    worker = null;
    q('[data-offscreen-start]', el).disabled = true;
    q('[data-offscreen-stop]', el).disabled = true;
    status.className = 'status status--neutral';
    status.innerHTML = '<span class="status__dot"></span>stopped';
    write('Worker stopped. Re-open the demo to transfer a fresh canvas.', 'ok');
  };
  q('[data-offscreen-start]', el).addEventListener('click', start);
  q('[data-offscreen-stop]', el).addEventListener('click', stop);
  bag.add(stop);
  return () => bag.dispose();
}

export function compression(el) {
  el.innerHTML = `
    <label class="field"><span class="field__label">Payload</span><textarea class="textarea" data-compress-text>PWA Atlas demonstrates CompressionStream and DecompressionStream. This repetitive payload compresses well because it contains repeated words, repeated words, repeated words, and a little structure. The browser compresses it natively, without a JavaScript library.</textarea></label>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-gzip>gzip</button>
      <button class="btn btn--sm btn--ghost" type="button" data-deflate>deflate</button>
      <button class="btn btn--sm btn--ghost" type="button" data-compress-clear>Clear</button>
    </div>
    <div class="demo__grid">
      ${readout('original', '—')}
      ${readout('compressed', '—')}
      ${readout('ratio', '—')}
      ${readout('time', '—')}
    </div>
    <div class="log" data-compress-log><div class="dim">Compression results will appear here.</div></div>
    <p class="demo__hint">CompressionStream exposes native gzip/deflate through the Streams API. Small payloads can grow. Decompression is verified automatically.</p>
  `;
  const log = q('[data-compress-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const run = async (format) => {
    const text = q('[data-compress-text]', el).value;
    const input = new TextEncoder().encode(text);
    const started = performance.now();
    try {
      const compressedStream = new Blob([input]).stream().pipeThrough(new CompressionStream(format));
      const compressed = await new Response(compressedStream).arrayBuffer();
      const elapsed = performance.now() - started;
      const decompressedStream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream(format));
      const decompressed = new Uint8Array(await new Response(decompressedStream).arrayBuffer());
      const values = qa('.readout__v', el);
      values[0].textContent = fmtBytes(input.byteLength);
      values[1].textContent = fmtBytes(compressed.byteLength);
      values[2].textContent = `${((compressed.byteLength / input.byteLength) * 100).toFixed(1)}%`;
      values[3].textContent = `${elapsed.toFixed(1)} ms`;
      const ok = new TextDecoder().decode(decompressed) === text;
      write(`${format}: ${input.byteLength} → ${compressed.byteLength} bytes · verified ${ok ? 'OK' : 'FAILED'}`, ok ? 'ok' : 'err');
    } catch (error) {
      write(`${format} failed: ${error.message}`, 'err');
    }
  };
  q('[data-gzip]', el).addEventListener('click', () => run('gzip'));
  q('[data-deflate]', el).addEventListener('click', () => run('deflate'));
  q('[data-compress-clear]', el).addEventListener('click', () => {
    q('[data-compress-text]', el).value = '';
    qa('.readout__v', el).forEach((node) => { node.textContent = '—'; });
  });
}

export function viewTransitions(el) {
  const supported = typeof document.startViewTransition === 'function';
  el.innerHTML = `
    <div class="demo__panel" data-vt-stage style="position:relative;height:190px;overflow:hidden;background:linear-gradient(150deg,#11150d,#08090b);border-color:rgba(255,255,255,.08)">
      <div data-vt-card style="view-transition-name:atlas-vt-card;position:absolute;left:16px;top:22px;width:110px;height:110px;border-radius:20px;background:radial-gradient(circle at 35% 30%,#f4ffcf,#d8ff4f 38%,#6d9410 80%);box-shadow:0 0 40px rgba(216,255,79,.25);transition:all .45s var(--ease)"></div>
      <div style="position:absolute;right:14px;bottom:12px;font:8px var(--mono);color:#5e646e">VIEW TRANSITION</div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-vt ${supported ? '' : 'disabled'}>Morph layout</button>
      <span class="status ${supported ? 'status--ok' : 'status--no'}"><span class="status__dot"></span>${supported ? 'available' : 'missing'}</span>
      <button class="btn btn--sm btn--ghost" type="button" data-vt-reset>Reset</button>
    </div>
    <div class="log" data-vt-log><div class="dim">Transition events will appear here.</div></div>
    <p class="demo__hint">Safari 18 adds same-document View Transitions. PWA Atlas uses them for route changes when available. Shared elements with the same <code>view-transition-name</code> morph between positions.</p>
  `;
  const card = q('[data-vt-card]', el);
  const stage = q('[data-vt-stage]', el);
  const log = q('[data-vt-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  let alt = false;
  const toggle = () => {
    alt = !alt;
    const update = () => {
      if (alt) {
        card.style.left = 'calc(100% - 126px)';
        card.style.top = 'calc(100% - 126px)';
        card.style.width = '86px';
        card.style.height = '86px';
        card.style.borderRadius = '50%';
        card.style.background = 'radial-gradient(circle at 35% 30%,#d8fffb,#67f5de 38%,#0b7c70 80%)';
      } else {
        card.style.left = '16px';
        card.style.top = '22px';
        card.style.width = '110px';
        card.style.height = '110px';
        card.style.borderRadius = '20px';
        card.style.background = 'radial-gradient(circle at 35% 30%,#f4ffcf,#d8ff4f 38%,#6d9410 80%)';
      }
    };
    if (supported) {
      const transition = document.startViewTransition(update);
      transition.finished.then(() => write('View transition finished.', 'ok')).catch((error) => write(error.message, 'err'));
    } else {
      update();
      write('startViewTransition is unavailable; used CSS transitions.', 'err');
    }
  };
  q('[data-vt]', el).addEventListener('click', toggle);
  q('[data-vt-reset]', el).addEventListener('click', () => {
    if (alt) toggle();
  });
  write(`View Transitions ${supported ? 'available' : 'unavailable'}.`, supported ? 'ok' : 'err');
}

export function animations(el) {
  el.innerHTML = `
    <div class="demo__panel" style="display:flex;justify-content:center;gap:14px;align-items:flex-end;height:150px;overflow:hidden">
      ${[0, 1, 2, 3, 4].map((i) => `<div data-anim-orb style="width:34px;height:34px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f4ffcf,${i % 2 ? '#67f5de' : '#d8ff4f'} 40%,${i % 2 ? '#0b7c70' : '#6d9410'} 80%);box-shadow:0 0 25px rgba(216,255,79,.2)"></div>`).join('')}
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-anim-play>Play</button>
      <button class="btn btn--sm btn--ghost" type="button" data-anim-pause>Pause</button>
      <button class="btn btn--sm btn--ghost" type="button" data-anim-reverse>Reverse</button>
    </div>
    <div class="demo__grid">
      ${readout('state', '—')}
      ${readout('playbackRate', '—')}
    </div>
    <div class="log" data-anim-log><div class="dim">Animation events will appear here.</div></div>
    <p class="demo__hint">element.animate() returns an Animation with a playback timeline. Transform and opacity are composited by the GPU. Respect prefers-reduced-motion for real interfaces.</p>
  `;
  const log = q('[data-anim-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const orbs = qa('[data-anim-orb]', el);
  let animations = [];
  const create = () => {
    animations.forEach((animation) => animation.cancel());
    animations = orbs.map((orb, index) => orb.animate([
      { transform: 'translateY(0) scale(1)', opacity: 1 },
      { transform: 'translateY(-58px) scale(1.18)', opacity: 0.9 },
      { transform: 'translateY(0) scale(1)', opacity: 1 }
    ], {
      duration: 1200 + index * 130,
      delay: index * 90,
      iterations: Infinity,
      direction: 'alternate',
      easing: 'cubic-bezier(.34,1.56,.64,1)'
    }));
    updateState('running');
    write(`Created ${animations.length} animations.`, 'ok');
  };
  const updateState = (state) => {
    qa('.readout__v', el)[0].textContent = state;
    qa('.readout__v', el)[1].textContent = animations[0]?.playbackRate?.toFixed(2) || '—';
  };
  q('[data-anim-play]', el).addEventListener('click', () => {
    if (!animations.length) create();
    else animations.forEach((animation) => animation.play());
    updateState('running');
  });
  q('[data-anim-pause]', el).addEventListener('click', () => {
    animations.forEach((animation) => animation.pause());
    updateState('paused');
  });
  q('[data-anim-reverse]', el).addEventListener('click', () => {
    if (!animations.length) create();
    animations.forEach((animation) => {
      animation.reverse();
      animation.play();
    });
    updateState('reversed');
  });
  create();
  return () => { animations.forEach((animation) => animation.cancel()); animations = []; };
}

export function webrtc(el) {
  const bag = createBag();
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('connection', '—', 'readout--lg')}
      ${readout('data channel', '—', 'readout--lg')}
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-rtc-connect>Open loopback channel</button>
      <button class="btn btn--sm btn--ghost" type="button" data-rtc-close disabled>Close</button>
    </div>
    <div class="demo__row" style="align-items:stretch">
      <input class="input" data-rtc-message placeholder="Message to the other peer…" style="flex:1" disabled>
      <button class="btn btn--sm btn--ghost" type="button" data-rtc-send disabled>Send</button>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Messages</div>
      <div data-rtc-messages style="max-height:110px;overflow:auto;font-family:var(--mono);font-size:10px;line-height:1.6;color:var(--muted)">No messages yet.</div>
    </div>
    <div class="log" data-rtc-log><div class="dim">WebRTC negotiation will appear here.</div></div>
    <p class="demo__hint">Two peer connections negotiate entirely inside the page. No signalling server or STUN server is used; local host candidates connect the two peers. In production, signalling and TURN are usually needed.</p>
  `;
  const log = q('[data-rtc-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const messages = q('[data-rtc-messages]', el);
  let pc1 = null;
  let pc2 = null;
  let channel = null;

  const addMessage = (text) => {
    const row = document.createElement('div');
    row.textContent = `${new Date().toLocaleTimeString()}  ${text}`;
    messages.appendChild(row);
    messages.scrollTop = messages.scrollHeight;
  };

  const close = () => {
    try { channel?.close(); } catch (_) {}
    try { pc1?.close(); } catch (_) {}
    try { pc2?.close(); } catch (_) {}
    channel = null;
    pc1 = null;
    pc2 = null;
    q('[data-rtc-close]', el).disabled = true;
    q('[data-rtc-send]', el).disabled = true;
    q('[data-rtc-message]', el).disabled = true;
    qa('.readout__v', el)[0].textContent = 'closed';
    qa('.readout__v', el)[1].textContent = '—';
  };

  q('[data-rtc-connect]', el).addEventListener('click', async () => {
    close();
    try {
      write('Creating peer connections…');
      pc1 = new RTCPeerConnection();
      pc2 = new RTCPeerConnection();
      const toPc2 = [];
      const toPc1 = [];
      let pc2Ready = false;
      let pc1Ready = false;
      pc1.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (pc2Ready) pc2.addIceCandidate(event.candidate).catch(() => {});
        else toPc2.push(event.candidate);
      };
      pc2.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (pc1Ready) pc1.addIceCandidate(event.candidate).catch(() => {});
        else toPc1.push(event.candidate);
      };
      pc1.onconnectionstatechange = () => {
        qa('.readout__v', el)[0].textContent = pc1.connectionState;
        write(`pc1 state: ${pc1.connectionState}`, 'ok');
      };
      pc2.onconnectionstatechange = () => write(`pc2 state: ${pc2.connectionState}`);
      channel = pc1.createDataChannel('atlas');
      channel.onopen = () => {
        qa('.readout__v', el)[1].textContent = 'OPEN';
        q('[data-rtc-send]', el).disabled = false;
        q('[data-rtc-message]', el).disabled = false;
        q('[data-rtc-close]', el).disabled = false;
        addMessage('Data channel open.');
        write('Data channel open.', 'ok');
        toast('Peer-to-peer data channel open', 'ok');
        channel.send('hello from peer 1');
      };
      channel.onmessage = (event) => addMessage(`peer 2 → ${event.data}`);
      pc2.ondatachannel = (event) => {
        event.channel.onmessage = (message) => addMessage(`peer 1 → ${message.data}`);
      };
      const offer = await pc1.createOffer();
      await pc1.setLocalDescription(offer);
      await pc2.setRemoteDescription(offer);
      pc2Ready = true;
      toPc2.forEach((candidate) => pc2.addIceCandidate(candidate).catch(() => {}));
      const answer = await pc2.createAnswer();
      await pc2.setLocalDescription(answer);
      await pc1.setRemoteDescription(answer);
      pc1Ready = true;
      toPc1.forEach((candidate) => pc1.addIceCandidate(candidate).catch(() => {}));
      write('Offer/answer exchanged. Waiting for ICE…', 'ok');
      setTimeout(() => {
        if (pc1?.connectionState !== 'connected') write(`Still ${pc1?.connectionState || 'unknown'} — host candidates may be blocked by the network.`, 'err');
      }, 7000);
    } catch (error) {
      write(`WebRTC failed: ${error.message}`, 'err');
    }
  });
  q('[data-rtc-send]', el).addEventListener('click', () => {
    const input = q('[data-rtc-message]', el);
    if (!channel || channel.readyState !== 'open' || !input.value.trim()) return;
    channel.send(input.value.trim());
    addMessage(`peer 1 → ${input.value.trim()}`);
    input.value = '';
  });
  q('[data-rtc-close]', el).addEventListener('click', () => {
    close();
    write('Connections closed.', 'ok');
  });
  bag.add(close);
  return () => bag.dispose();
}
