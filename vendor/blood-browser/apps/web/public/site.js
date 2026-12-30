// The landing page's own script: theme, tabs, copy, and drawings that fill in once. The page works without it.
(() => {
  const root = document.documentElement;
  document.querySelector('[data-theme]')?.addEventListener('click', () => {
    const dark = root.classList.toggle('dark');
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* private mode */ }
  });

  for (const box of document.querySelectorAll('[data-tabs]')) {
    const tabs = [...box.querySelectorAll('[role=tab]')], panels = [...box.querySelectorAll('[role=tabpanel]')];
    const show = (i) => {
      tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; });
      panels.forEach((p, j) => p.classList.toggle('on', i === j));
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const next = (to + tabs.length) % tabs.length;
        show(next); tabs[next].focus();
      });
    });
    const copy = box.querySelector('[data-copy]'), said = document.getElementById('said');
    copy?.addEventListener('click', async () => {
      const text = box.querySelector('[role=tabpanel].on')?.textContent ?? '';
      const value = box.closest('#install') ? text.split('\n').filter((line) => !line.trimStart().startsWith('#')).join('\n').trim() : text.trim();
      try { await navigator.clipboard.writeText(value); } catch { return; }
      copy.classList.add('done'); if (said) said.textContent = 'Copied';
      setTimeout(() => { copy.classList.remove('done'); if (said) said.textContent = ''; }, 1600);
    });
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const seen = new IntersectionObserver((all) => all.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('go'); seen.unobserve(e.target); }
  }));
  document.querySelectorAll('.fill').forEach((f) => seen.observe(f));
})();
