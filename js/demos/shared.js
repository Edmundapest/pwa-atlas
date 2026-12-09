/* Tiny helpers shared by the interactive demos. */

import { esc } from '../lib.js';

export const q = (selector, root = document) => root.querySelector(selector);
export const qa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export const panel = (content, cls = '') =>
  `<div class="demo__panel ${cls}">${content}</div>`;

export const kv = (rows) =>
  `<div class="kv">${rows
    .map(([k, v]) => `<div class="kv__row"><span>${esc(k)}</span><b>${v}</b></div>`)
    .join('')}</div>`;

export const readout = (label, value, cls = '') =>
  `<div class="readout ${cls}"><div class="readout__v">${value}</div><div class="readout__k">${esc(label)}</div></div>`;

export const bar = (value, max = 1) =>
  `<div class="bar"><span style="width:${Math.max(0, Math.min(100, (value / max) * 100))}%"></span></div>`;

export const logLine = (host, message, kind = '') => {
  if (!host) return;
  const row = document.createElement('div');
  if (kind) row.className = kind;
  row.textContent = `${new Date().toLocaleTimeString()}  ${message}`;
  host.appendChild(row);
  host.scrollTop = host.scrollHeight;
  while (host.children.length > 120) host.firstElementChild.remove();
};

export const errorPanel = (error, hint = '') => {
  const message = error?.message || String(error);
  return `<div class="demo__panel" style="border-color:var(--bad);background:var(--bad-soft)">
    <div class="readout__k" style="color:var(--bad)">Not available here</div>
    <div class="readout__v" style="margin-top:4px;font-size:12px;line-height:1.5">${esc(message)}</div>
    ${hint ? `<p class="demo__hint" style="margin-top:6px">${hint}</p>` : ''}
  </div>`;
};

export const unsupportedPanel = (title, detail = '') => `<div class="demo__panel">
  <div class="readout__k">Unavailable</div>
  <div class="readout__v" style="margin-top:4px;font-size:13px">${esc(title)}</div>
  ${detail ? `<p class="demo__hint" style="margin-top:6px">${detail}</p>` : ''}
</div>`;

export const permissionName = async (name, origin = location.origin) => {
  try {
    const status = await navigator.permissions.query({ name });
    return status.state;
  } catch (_) {
    return 'unknown';
  }
};

export const stopStream = (stream) => {
  try { stream?.getTracks().forEach((track) => track.stop()); } catch (_) {}
};

export const track = (bag, target, type, fn, options) => {
  if (!target) return;
  target.addEventListener(type, fn, options);
  bag.add(() => target.removeEventListener(type, fn, options));
};

export const createBag = () => {
  const cleanups = [];
  let disposed = false;
  const add = (fn) => {
    if (typeof fn !== 'function') return;
    if (disposed) { try { fn(); } catch (_) {} } else cleanups.push(fn);
  };
  const api = {
    add,
    on: (target, type, fn, options) => track(api, target, type, fn, options),
    interval: (fn, ms) => {
      const id = setInterval(fn, ms);
      add(() => clearInterval(id));
      return id;
    },
    timeout: (fn, ms) => {
      const id = setTimeout(fn, ms);
      add(() => clearTimeout(id));
      return id;
    },
    raf: (fn) => {
      let id = 0;
      const loop = (time) => {
        if (disposed) return;
        fn(time);
        id = requestAnimationFrame(loop);
      };
      id = requestAnimationFrame(loop);
      add(() => cancelAnimationFrame(id));
      return id;
    },
    observe: (observer) => {
      add(() => { try { observer.disconnect(); } catch (_) {} });
      return observer;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cleanups.splice(0).reverse().forEach((fn) => {
        try { fn(); } catch (error) { console.warn('[atlas demo cleanup]', error); }
      });
    },
    get disposed() { return disposed; }
  };
  return api;
};

export const copyButton = (text, label = 'Copy') =>
  `<button class="btn btn--sm btn--ghost" type="button" data-copy="${esc(text)}">${esc(label)}</button>`;

export const bindCopy = (root, onCopied) => {
  qa('[data-copy]', root).forEach((button) => {
    button.addEventListener('click', async () => {
      const { copyText } = await import('../lib.js');
      const ok = await copyText(button.dataset.copy || '');
      if (onCopied) onCopied(ok);
      const old = button.textContent;
      button.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => { button.textContent = old; }, 1600);
    });
  });
};

export const base64url = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};

export const fromBase64url = (value) => {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
