// Clipurile pornesc când se văd, se opresc când ies de pe ecran și pot fi oprite din buton (WCAG 2.2.2).
(() => {
  document.documentElement.classList.add('js');
  const linistit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vede = new IntersectionObserver(l => l.forEach(({ target: v, isIntersecting: da }) => { if (da && !v.dataset.oprit) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { threshold: .35 });
  document.querySelectorAll('.clip').forEach(f => {
    const v = f.querySelector('video'), b = f.querySelector('button'), arata = () => { b.classList.toggle('merge', !v.paused); b.setAttribute('aria-label', v.paused ? b.dataset.porneste : b.dataset.opreste); };
    b.hidden = false; if (linistit) v.dataset.oprit = '1';
    b.onclick = () => { if (v.paused) { delete v.dataset.oprit; if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else { v.dataset.oprit = '1'; v.pause(); } };
    v.onplay = v.onpause = arata; arata(); vede.observe(v);
  });
  const apare = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.add('vazut'); apare.unobserve(x.target); } }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('.apare').forEach(x => apare.observe(x));
  // Lucrarea trece prin cele 11 etape; se oprește când cineva alege o etapă.
  const drum = document.querySelector('[data-drum]'); if (!drum) return;
  const pasi = [...drum.querySelectorAll('li')]; let acum = 0, ceas = 0;
  const pune = n => { acum = n; drum.style.setProperty('--pas', n / (pasi.length - 1)); pasi.forEach((p, i) => { p.classList.toggle('activ', i === n); p.classList.toggle('trecut', i < n); p.querySelector('button').setAttribute('aria-pressed', i === n); }); };
  const stai = () => { clearInterval(ceas); ceas = 0; };
  pasi.forEach((p, i) => { p.querySelector('button').onclick = () => { stai(); drum.dataset.ales = '1'; pune(i); }; }); pune(0);
  if (!linistit) new IntersectionObserver(([x]) => { stai(); if (x.isIntersecting && !drum.dataset.ales) ceas = setInterval(() => pune((acum + 1) % pasi.length), 2600); }, { threshold: .3 }).observe(drum);
})();
