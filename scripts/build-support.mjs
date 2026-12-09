import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const bcd = require('@mdn/browser-compat-data');

const source = [
  await readFile('js/registry.js', 'utf8'),
  await readFile('js/registry-extras.js', 'utf8')
].join('\n');
const keys = [...new Set([...source.matchAll(/['"]((?:api|manifests|css|javascript|webassembly)\.[A-Za-z0-9_.-]+)['"]/g)].map((m) => m[1]))].sort();

const decode = (value) =>
  String(value)
    .replace(/<[^>]*>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/\s+/g, ' ')
    .trim();

const parse = (value) => {
  if (value == null || value === false) return null;
  if (value === true) return '1';
  const match = String(value).match(/(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return `${match[1]}.${match[2] || 0}`;
};

const score = (value) => {
  const parsed = parse(value);
  if (!parsed) return -1;
  const [a, b] = parsed.split('.').map(Number);
  return a * 1000 + b;
};

const out = {};
for (const key of keys) {
  const node = key.split('.').reduce((obj, part) => obj && obj[part], bcd);
  const support = node && node.__compat && node.__compat.support;
  if (!support) {
    out[key] = { v: null, partial: false, note: 'No compatibility record.', missing: true };
    continue;
  }
  const raw = support.safari_ios;
  const entries = (Array.isArray(raw) ? raw : [raw]).filter(Boolean);
  const usable = entries.filter((entry) => parse(entry.version_added));
  if (!usable.length) {
    out[key] = {
      v: null,
      partial: false,
      note: decode(entries.map((entry) => entry.notes || '').filter(Boolean).join(' ')) || 'Not supported.'
    };
    continue;
  }
  usable.sort((a, b) => score(b.version_added) - score(a.version_added));
  const best = usable[0];
  const partial = Boolean(best.partial_implementation);
  const notes = decode(best.notes || '');
  out[key] = {
    v: parse(best.version_added),
    partial,
    ...(notes ? { note: notes.slice(0, 280) } : {}),
    ...(best.version_removed ? { removed: parse(best.version_removed) } : {})
  };
}

const missing = Object.entries(out).filter(([, v]) => v.missing).map(([k]) => k);
const payload = `/* Generated from @mdn/browser-compat-data ${bcd.__meta?.version || ''}. Do not edit by hand. */\nexport const supportData = ${JSON.stringify(out, null, 2)};\n`;
await writeFile('js/support-data.js', payload);
console.log(`wrote js/support-data.js — ${Object.keys(out).length} keys`);
if (missing.length) console.warn('missing BCD keys:', missing.join(', '));
