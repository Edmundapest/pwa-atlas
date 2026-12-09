/* Applied before first paint so the saved theme never flashes. */
(() => {
  try {
    const saved = localStorage.getItem('atlas-theme');
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    const theme = saved === 'light' || saved === 'dark' ? saved : prefersLight ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', '#07080A');
  } catch (_) {
    document.documentElement.dataset.theme = 'dark';
  }
})();
