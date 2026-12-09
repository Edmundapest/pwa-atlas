/* Prime sieve worker — keeps the main thread free. */
self.onmessage = (event) => {
  const n = Math.max(1000, Math.min(5000000, Number(event.data?.n) || 500000));
  const sieve = new Uint8Array(n + 1);
  sieve[0] = 1;
  sieve[1] = 1;
  const limit = Math.floor(Math.sqrt(n));
  const started = Date.now();
  let last = started;

  for (let i = 2; i <= limit; i++) {
    if (!sieve[i]) {
      for (let j = i * i; j <= n; j += i) sieve[j] = 1;
    }
    if (Date.now() - last > 60) {
      self.postMessage({ type: 'progress', current: Math.min(n, i * i), n });
      last = Date.now();
    }
  }

  let count = 0;
  for (let i = 2; i <= n; i++) if (!sieve[i]) count++;
  self.postMessage({ type: 'done', n, count, elapsed: Date.now() - started });
};
