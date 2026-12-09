import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  permissions: ['geolocation', 'notifications', 'clipboard-read', 'clipboard-write'],
  geolocation: { latitude: 37.7749, longitude: -122.4194, accuracy: 20 },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1'
});
const page = await context.newPage();
const errors = [];
const warnings = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
  if (msg.type() === 'warning') warnings.push(msg.text());
});
page.on('pageerror', (err) => errors.push('PAGEERROR ' + err.stack));

const base = process.env.ATLAS_URL || 'http://localhost:4173/';
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

console.log('title:', await page.title());
console.log('nav count:', await page.locator('#nav-count').innerText());
console.log('overview score:', await page.locator('[data-console-score]').innerText());

await page.click('.tabbar a[data-nav="library"]');
await page.waitForTimeout(500);
console.log('library rows:', await page.locator('.cap').count());
console.log('library count:', await page.locator('#lib-count').innerText());

await page.fill('[data-search]', 'webgpu');
await page.waitForTimeout(300);
console.log('search webgpu rows:', await page.locator('.cap').count());
await page.fill('[data-search]', '');

await page.click('[data-filter="no"]');
await page.waitForTimeout(300);
console.log('unavailable rows:', await page.locator('.cap').count());
await page.click('[data-filter="all"]');
await page.waitForTimeout(200);

const ids = await page.evaluate(async () => {
  const m = await import(new URL('js/registry.js', location.href).href);
  return m.CAPABILITIES.filter((c) => c.demo).map((c) => ({ id: c.id, demo: c.demo }));
});
console.log('demo entries:', ids.length);

let failures = 0;
for (const { id, demo } of ids) {
  const before = errors.length;
  await page.evaluate((id) => { location.hash = `#/c/${id}`; }, id);
  await page.waitForTimeout(250);
  await page.waitForFunction(() => {
    const mount = document.querySelector('#demo-mount');
    return mount && !mount.textContent.includes('Loading demo');
  }, { timeout: 4000 }).catch(() => {});
  const open = await page.evaluate(() => document.querySelector('#sheet')?.open);
  const mounted = await page.locator('#demo-mount').count();
  const demoError = await page.locator('#demo-mount .readout__k', { hasText: 'Demo error' }).count();
  if (!open || !mounted || demoError) {
    failures++;
    console.log('FAIL open:', id, { open, mounted, demoError });
  }
  const newErrors = errors.length - before;
  if (newErrors) console.log('ERRORS in', id, errors.slice(before));
  await page.evaluate(() => { location.hash = '#/library'; });
  await page.waitForTimeout(140);
}

console.log('demo mount failures:', failures);

await page.evaluate(() => { location.hash = '#/scan'; });
await page.waitForTimeout(1800);
console.log('scan done:', await page.locator('#scan-status').innerText());
console.log('scan score:', await page.locator('#scan-score').innerText());
console.log('scan rows:', await page.locator('.scan-item').count());

await page.evaluate(() => { location.hash = '#/about'; });
await page.waitForTimeout(400);
console.log('gaps:', await page.locator('.lib-list .cap').count());

await page.locator('#main [data-open-install]').first().click();
await page.waitForTimeout(300);
console.log('install dialog open:', await page.evaluate(() => document.querySelector('#install-dialog')?.open));
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

console.log('errors:', errors.length ? errors : 'none');
console.log('warnings:', warnings.length ? warnings.slice(0, 10) : 'none');
await browser.close();
