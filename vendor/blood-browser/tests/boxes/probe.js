[...document.querySelectorAll('.x')].map((e, n) => {
  const r = e.getBoundingClientRect(), p = e.closest('.c').getBoundingClientRect(), q = (v) => Math.round(v * 100) / 100;
  return n + ' ' + [r.left - p.left, r.top - p.top, r.width, r.height].map(q).join(' ') + ' in ' + q(p.height);
}).join('\n')
