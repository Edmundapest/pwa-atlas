/* Animated render loop owned by a worker. */
let canvas = null;
let ctx = null;
let dpr = 1;

const draw = (now) => {
  if (!canvas || !ctx) return;
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  const t = now / 1000;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0b1008');
  bg.addColorStop(0.55, '#080a0d');
  bg.addColorStop(1, '#07080a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 28) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 28) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const cx = w / 2 + Math.sin(t * 0.55) * w * 0.18;
  const cy = h / 2 + Math.cos(t * 0.42) * h * 0.12;
  const r = Math.min(w, h) * 0.23;

  const glow = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 3.2);
  glow.addColorStop(0, 'rgba(216,255,79,.32)');
  glow.addColorStop(0.55, 'rgba(216,255,79,.08)');
  glow.addColorStop(1, 'rgba(216,255,79,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 3.2, 0, Math.PI * 2); ctx.fill();

  const orb = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.05, cx, cy, r);
  orb.addColorStop(0, '#f5ffd0');
  orb.addColorStop(0.4, '#d8ff4f');
  orb.addColorStop(1, '#5f8507');
  ctx.fillStyle = orb;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = 'rgba(216,255,79,.45)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * (1.7 + i * 0.35), r * (0.55 + i * 0.12), t * (0.22 + i * 0.18), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#67f5de';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(t * 1.1) * r * 1.8, cy + Math.sin(t * 1.1) * r * 0.6, 5, 0, Math.PI * 2);
  ctx.fill();

  self.postMessage({ type: 'frame', t });
  requestAnimationFrame(draw);
};

self.onmessage = (event) => {
  if (event.data?.canvas) {
    canvas = event.data.canvas;
    dpr = Math.max(1, Math.min(Number(event.data.dpr) || 1, 2));
    ctx = canvas.getContext('2d');
    self.postMessage({ type: 'ready' });
    requestAnimationFrame(draw);
  }
};
