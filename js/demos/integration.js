import { esc, toast, copyText, canShareFiles, downloadBlob } from '../lib.js';
import { q, qa, panel, kv, readout, createBag, errorPanel, logLine } from './shared.js';

const shareCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#151b0d');
  g.addColorStop(0.55, '#090b0e');
  g.addColorStop(1, '#07080a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = 'rgba(255,255,255,.05)';
  for (let x = 0; x <= 1080; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1350); ctx.stroke(); }
  for (let y = 0; y <= 1350; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1080, y); ctx.stroke(); }
  const orb = ctx.createRadialGradient(700, 390, 10, 700, 390, 300);
  orb.addColorStop(0, '#f4ffcf');
  orb.addColorStop(0.42, '#d8ff4f');
  orb.addColorStop(1, 'rgba(90,130,10,0)');
  ctx.fillStyle = orb;
  ctx.beginPath(); ctx.arc(700, 390, 300, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(216,255,79,.4)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(700, 390, 430, 140, -0.3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8b919b';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('IOS CAPABILITY FIELD GUIDE', 84, 950);
  ctx.fillStyle = '#f4f5f2';
  ctx.font = '700 112px system-ui, sans-serif';
  ctx.fillText('PWA ATLAS', 80, 1090);
  ctx.fillStyle = '#8b919b';
  ctx.font = '400 32px system-ui, sans-serif';
  ctx.fillText('Every capability. One home screen.', 84, 1150);
  ctx.fillStyle = '#d8ff4f';
  ctx.font = '600 20px ui-monospace, monospace';
  ctx.fillText('OFFLINE · PUSH · CAMERA · AR · WEBGPU', 84, 1240);
  return canvas;
};

export function share(el) {
  el.innerHTML = `
    <label class="field"><span class="field__label">Title</span><input class="input" data-share-title value="PWA Atlas"></label>
    <label class="field"><span class="field__label">Text</span><input class="input" data-share-text value="Every PWA capability, demonstrated on iOS."></label>
    <label class="field"><span class="field__label">URL</span><input class="input" data-share-url value="${esc(location.href)}"></label>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-share-text-btn>Share text + link</button>
      <button class="btn btn--sm btn--ghost" type="button" data-share-image>Share generated image</button>
      <button class="btn btn--sm btn--ghost" type="button" data-share-copy>Copy link</button>
    </div>
    <div class="demo__grid">
      ${readout('navigator.share', typeof navigator.share === 'function' ? 'available' : 'missing')}
      ${readout('file sharing', typeof navigator.canShare === 'function' ? 'testable' : 'missing')}
    </div>
    <div class="log" data-share-log><div class="dim">Share results will appear here.</div></div>
    <p class="demo__hint">The share sheet must be opened from a tap. iOS does not let the page choose the target. Dismissing the sheet rejects with <code>AbortError</code>, which is not an error.</p>
  `;
  const log = q('[data-share-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);

  const shareText = async () => {
    try {
      if (!navigator.share) throw new Error('navigator.share is unavailable');
      await navigator.share({
        title: q('[data-share-title]', el).value,
        text: q('[data-share-text]', el).value,
        url: q('[data-share-url]', el).value
      });
      write('Share sheet completed.', 'ok');
    } catch (error) {
      if (error.name === 'AbortError') write('Share cancelled by the user.', 'ok');
      else {
        write(`Share failed: ${error.message}. Falling back to copy.`, 'err');
        const ok = await copyText(q('[data-share-url]', el).value);
        if (ok) toast('Link copied instead', 'ok');
      }
    }
  };

  q('[data-share-text-btn]', el).addEventListener('click', shareText);
  q('[data-share-copy]', el).addEventListener('click', async () => {
    const ok = await copyText(q('[data-share-url]', el).value);
    write(ok ? 'Link copied.' : 'Copy failed.', ok ? 'ok' : 'bad');
  });
  q('[data-share-image]', el).addEventListener('click', async () => {
    try {
      const canvas = shareCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], 'pwa-atlas-share.png', { type: 'image/png' });
      if (!navigator.share) throw new Error('navigator.share is unavailable');
      if (!canShareFiles(file)) {
        write('File sharing is unavailable. Downloading the image instead.', 'err');
        downloadBlob(file, file.name);
        return;
      }
      await navigator.share({ files: [file], title: 'PWA Atlas', text: 'Every capability. One home screen.' });
      write(`Shared a ${(blob.size / 1024).toFixed(0)} KB generated image.`, 'ok');
    } catch (error) {
      if (error.name === 'AbortError') write('Image share cancelled.', 'ok');
      else write(`Image share failed: ${error.message}`, 'err');
    }
  });
}

export function ar(el) {
  el.innerHTML = `
    <div class="demo__panel" style="border-color:color-mix(in srgb,var(--accent) 25%,var(--line));padding:10px">
      <a rel="ar" href="assets/models/atlas-orb.usdz" style="display:block;border-radius:12px;overflow:hidden;background:#08090b">
        <img src="assets/media/ar-poster.png" alt="Place the PWA Atlas orb in augmented reality" style="width:100%;display:block">
      </a>
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:10px">
        <div><div class="readout__v" style="font-size:12px">Atlas Orb · USDZ</div><div class="demo__hint">Tap the image to open AR Quick Look</div></div>
        <a class="btn btn--sm btn--ghost" href="assets/models/atlas-orb.usdz" download>Download</a>
      </div>
    </div>
    ${kv([
      ['platform', /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iOS / iPadOS' : 'not iOS'],
      ['AR Quick Look', 'rel="ar" + USDZ'],
      ['format', 'uncompressed USDZ'],
      ['interaction', 'tap the image directly']
    ])}
    <p class="demo__hint">On iPhone and iPad, tapping opens the AR viewer where you can place, scale and photograph the object in the room. On desktop the link downloads the USDZ. iOS handles lighting and shadows automatically.</p>
  `;
}

export async function payment(el) {
  let applePay = false;
  try { applePay = 'ApplePaySession' in window; } catch (_) {}
  if (applePay && window.ApplePaySession?.canMakePayments) {
    try { applePay = ApplePaySession.canMakePayments(); } catch (_) {}
  }
  const canMake = applePay ? 'merchant validation required' : 'not configured';
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('Apple Pay JS', applePay ? 'AVAILABLE' : 'NOT CONFIGURED', 'readout--lg')}
      ${readout('canMakePayment', esc(String(canMake)), 'readout--lg')}
    </div>
    ${kv([
      ['ApplePaySession', 'ApplePaySession' in window ? 'present' : 'missing'],
      ['PaymentRequest', 'PaymentRequest' in window ? 'present' : 'missing'],
      ['merchant validation', 'required (server)'],
      ['charging', 'disabled in this demo']
    ])}
    <div class="demo__panel" style="background:linear-gradient(150deg,#11140f,#08090b);color:#f4f5f2;border-color:rgba(255,255,255,.08)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div><div class="readout__k" style="color:#8b919b">Apple Pay preview</div><div style="font-weight:650;margin-top:3px">PWA Atlas Pro</div><div class="demo__hint" style="color:#8b919b">One-time · demo · $0.00</div></div>
        <span style="font-size:26px;font-weight:700;letter-spacing:-.04em">$0.00</span>
      </div>
    </div>
    <p class="demo__hint"><strong>No charge is made.</strong> A real Apple Pay flow needs an Apple Merchant ID, a merchant validation endpoint and a payment processor. The atlas only detects the surface, so the demo stays safe on a static host.</p>
  `;
}

export async function passkeys(el) {
  const supported = 'PublicKeyCredential' in window;
  let platform = null;
  let conditional = null;
  if (supported && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    try { platform = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (_) {}
  }
  if (supported && PublicKeyCredential.isConditionalMediationAvailable) {
    try { conditional = await PublicKeyCredential.isConditionalMediationAvailable(); } catch (_) {}
  }
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('WebAuthn', supported ? 'AVAILABLE' : 'MISSING', 'readout--lg')}
      ${readout('Face ID / Touch ID', platform === null ? 'UNKNOWN' : platform ? 'READY' : 'NOT AVAILABLE', 'readout--lg')}
    </div>
    ${kv([
      ['PublicKeyCredential', supported ? 'present' : 'missing'],
      ['platform authenticator', platform === null ? 'not reported' : String(platform)],
      ['conditional mediation', conditional === null ? 'not reported' : String(conditional)],
      ['registration', 'requires a server challenge'],
      ['RP ID', esc(location.hostname)]
    ])}
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Why creation is disabled here</div>
      <p class="demo__hint">Creating a real passkey requires a server-issued challenge bound to this origin. A static demo cannot verify the resulting credential, so it would create a credential that could never be used. The production flow is shown below.</p>
    </div>
    <div class="code-block">
      <div class="code-block__head"><span>registration</span></div>
      <pre>const available = await PublicKeyCredential
  .isUserVerifyingPlatformAuthenticatorAvailable();

const credential = await navigator.credentials.create({
  publicKey: {
    challenge: serverChallenge,
    rp: { id: location.hostname, name: 'PWA Atlas' },
    user: { id: userId, name: email, displayName: name },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { userVerification: 'preferred' }
  }
});</pre>
    </div>
    <p class="demo__hint">Passkeys sync through iCloud Keychain when the user allows it. On iOS, Face ID or Touch ID gates the credential.</p>
  `;
}

export function css(el) {
  const support = {
    popover: 'popover' in HTMLElement.prototype,
    container: CSS.supports('container-type: inline-size'),
    has: CSS.supports('selector(:has(*))'),
    colorMix: CSS.supports('color: color-mix(in srgb, red, blue)'),
    scroll: CSS.supports('animation-timeline: scroll()') || CSS.supports('animation-timeline: view()')
  };
  el.innerHTML = `
    <style>
      .atlas-cq { container-type: inline-size; }
      .atlas-cq__inner { display:flex; flex-direction:column; gap:4px; padding:10px; border:1px solid var(--line); border-radius:10px; }
      .atlas-cq__inner b { font-size:12px; }
      .atlas-cq__inner span { font-size:10px; color:var(--muted); }
      @container (min-width: 320px) { .atlas-cq__inner { flex-direction:row; align-items:center; justify-content:space-between; } }
      .atlas-has { border:1px solid var(--line); border-radius:10px; padding:10px; transition:border-color .2s, background .2s; }
      .atlas-has:has(input:checked) { border-color: var(--accent); background: var(--accent-soft); }
      .atlas-has label { display:flex; align-items:center; gap:7px; font-size:11px; color:var(--muted); }
      .atlas-pop { padding:12px; border-radius:12px; border:1px solid var(--line-strong); background:var(--surface-2); color:var(--text); box-shadow:var(--shadow-soft); font-size:12px; }
      .atlas-pop::backdrop { background:rgba(0,0,0,.2); }
      .atlas-swatch { height:34px;border-radius:8px;display:grid;place-items:center;font:8px var(--mono);color:#0A0C05; }
    </style>
    <div class="demo__row" style="flex-wrap:wrap;gap:5px">
      ${Object.entries({ popover: 'Popover', container: 'Container', has: ':has()', colorMix: 'color-mix', scroll: 'Scroll' }).map(([key, label]) => `<span class="status ${support[key] ? 'status--ok' : 'status--no'}"><span class="status__dot"></span>${label}</span>`).join('')}
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:6px">Popover API</div>
      <button class="btn btn--sm btn--ghost" type="button" popovertarget="atlas-popover" ${support.popover ? '' : 'disabled'}>Open popover</button>
      <div id="atlas-popover" popover class="atlas-pop" style="margin:auto">This is a top-layer popover. Tap outside to dismiss.</div>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:6px">Container query · drag to resize</div>
      <div class="atlas-cq" data-cq style="width:210px;max-width:100%">
        <div class="atlas-cq__inner"><b>Adaptive card</b><span>Layout switches at 320px</span></div>
      </div>
      <input type="range" data-cq-range min="160" max="100%" value="210" style="margin-top:8px">
    </div>
    <div class="demo__grid">
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">:has()</div>
        <div class="atlas-has"><label><input type="checkbox" data-has> Mark this card active</label><div class="demo__hint" style="margin-top:5px">The border follows a child checkbox.</div></div>
      </div>
      <div class="demo__panel">
        <div class="readout__k" style="margin-bottom:6px">color-mix()</div>
        <div class="demo__grid demo__grid--3" style="gap:5px">
          <div class="atlas-swatch" style="background:color-mix(in srgb,var(--lime) 100%,transparent)">100</div>
          <div class="atlas-swatch" style="background:color-mix(in srgb,var(--lime) 50%,transparent);color:var(--text)">50</div>
          <div class="atlas-swatch" style="background:color-mix(in srgb,var(--lime) 18%,transparent);color:var(--text)">18</div>
        </div>
      </div>
    </div>
    <p class="demo__hint">These are the same primitives the atlas UI uses: popovers for menus, container queries for cards, :has() for state, color-mix() for tinted surfaces, and backdrop blur for the top bar and sheets.</p>
  `;
  q('[data-cq-range]', el).addEventListener('input', (event) => {
    q('[data-cq]', el).style.width = `${event.target.value}${event.target.value === '100%' ? '' : 'px'}`;
  });
}

export function security(el) {
  const csp = q('meta[http-equiv="Content-Security-Policy"]')?.content || '';
  const trusted = 'trustedTypes' in window;
  el.innerHTML = `
    <div class="demo__grid">
      ${readout('secure context', window.isSecureContext ? 'YES' : 'NO', 'readout--lg')}
      ${readout('cross-origin isolated', window.crossOriginIsolated ? 'YES' : 'NO', 'readout--lg')}
    </div>
    ${kv([
      ['protocol', esc(location.protocol)],
      ['host', esc(location.host)],
      ['CSP meta', csp ? 'active' : 'missing'],
      ['Trusted Types', trusted ? 'available' : 'missing'],
      ['referrer policy', esc(document.querySelector('meta[name="referrer"]')?.content || 'default')],
      ['service worker', navigator.serviceWorker?.controller ? 'controlled' : 'not controlled'],
      ['cookies enabled', String(navigator.cookieEnabled)]
    ])}
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:6px">Content Security Policy</div>
      <div class="readout__v" style="font-family:var(--mono);font-size:9px;line-height:1.6;white-space:pre-wrap;word-break:break-word">${esc(csp || 'No meta CSP found.')}</div>
    </div>
    <div class="demo__row">
      <button class="btn btn--sm btn--ghost" type="button" data-tt ${trusted ? '' : 'disabled'}>Create a Trusted Types policy</button>
      <button class="btn btn--sm btn--ghost" type="button" data-copy-csp>Copy CSP</button>
    </div>
    <div class="log" data-sec-log><div class="dim">Security checks will appear here.</div></div>
    <p class="demo__hint">GitHub Pages serves static files without custom response headers. This page uses a meta CSP and relies on HTTPS. Cross-origin isolation (for SharedArrayBuffer) requires COOP/COEP headers, which need a host with header configuration.</p>
  `;
  const log = q('[data-sec-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  q('[data-copy-csp]', el).addEventListener('click', async () => {
    const ok = await copyText(csp);
    write(ok ? 'CSP copied.' : 'Copy failed.', ok ? 'ok' : 'bad');
  });
  q('[data-tt]', el).addEventListener('click', () => {
    try {
      const policy = trustedTypes.createPolicy('atlas-demo', {
        createHTML: (input) => String(input).replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      });
      write(`Policy created · ${policy.createHTML('<b>Trusted</b> HTML').length} chars sanitized.`, 'ok');
    } catch (error) {
      write(`Policy failed: ${error.message}`, 'err');
    }
  });
  write(window.isSecureContext ? 'Secure context confirmed.' : 'Not a secure context.', window.isSecureContext ? 'ok' : 'err');
}

export function crypto(el) {
  el.innerHTML = `
    <label class="field"><span class="field__label">Input</span><input class="input" data-crypto-input value="Every PWA capability. One home screen."></label>
    <div class="demo__row">
      <button class="btn btn--sm btn--accent" type="button" data-hash>SHA-256</button>
      <button class="btn btn--sm btn--ghost" type="button" data-random>Random values</button>
      <button class="btn btn--sm btn--ghost" type="button" data-aes>AES-GCM round trip</button>
    </div>
    <div class="demo__panel">
      <div class="readout__k" style="margin-bottom:5px">Result</div>
      <div class="readout__v" data-crypto-out style="font-size:10px;line-height:1.6;word-break:break-all;white-space:pre-wrap">Choose an operation.</div>
    </div>
    <div class="log" data-crypto-log><div class="dim">Crypto operations will appear here.</div></div>
    <p class="demo__hint">SubtleCrypto is only exposed in secure contexts. Keys can be generated as non-extractable, which keeps secrets out of JavaScript. The push demo uses an ECDSA P-256 key pair for VAPID.</p>
  `;
  const out = q('[data-crypto-out]', el);
  const log = q('[data-crypto-log]', el);
  const write = (message, kind = '') => logLine(log, message, kind);
  const input = () => q('[data-crypto-input]', el).value;

  q('[data-hash]', el).addEventListener('click', async () => {
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input()));
      const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
      out.textContent = `SHA-256\n${hex}`;
      write('SHA-256 digest computed.', 'ok');
    } catch (error) {
      write(error.message, 'err');
    }
  });

  q('[data-random]', el).addEventListener('click', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    out.textContent = `16 random bytes\n${hex}\n\nUUID v4\n${crypto.randomUUID?.() || 'not available'}`;
    write('Cryptographically secure random values generated.', 'ok');
  });

  q('[data-aes]', el).addEventListener('click', async () => {
    try {
      const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(input()));
      const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted);
      const text = new TextDecoder().decode(decrypted);
      out.textContent = `ciphertext ${encrypted.byteLength} bytes\niv ${iv.byteLength} bytes\n\ndecrypted:\n${text}`;
      write('AES-GCM encrypt/decrypt round trip succeeded.', 'ok');
    } catch (error) {
      write(error.message, 'err');
    }
  });
}
