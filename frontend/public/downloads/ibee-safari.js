// ==UserScript==
// @name        Craftelis – import din iBee
// @namespace   Craftelis
// @description Trimite comanda deschisă în iBee către Craftelis
// @include     *://*.ibee.ro/*
// @version     2.0
// @grant       none
// ==/UserScript==

(function () {
  'use strict';
  // Dacă adresa aplicației se schimbă, modifică rândul de mai jos.
  const ADRESA = '__CRAFTELIS_ADRESA__';
  const citeste = () => __CRAFTELIS_CITIRE__;

  const buton = document.createElement('button');
  buton.textContent = 'Trimite în Craftelis';
  Object.assign(buton.style, { position: 'fixed', bottom: '20px', right: '20px', zIndex: 999999, padding: '12px 18px', background: '#4338ca', color: '#fff', border: 0, borderRadius: '10px', boxShadow: '0 4px 14px rgba(0,0,0,.25)', font: '600 14px system-ui, sans-serif', cursor: 'pointer' });
  buton.onclick = () => {
    const d = citeste(), m = d.moneda || '';
    if (!d.ibeeId) return alert('Nu am găsit numărul comenzii. Deschide o comandă în iBee și încearcă din nou.');
    if (confirm(`Trimiți comanda ${d.ibeeId} în Craftelis?\n\nClient: ${d.client}\nTotal fără TVA: ${d.valoareFaraTva || '—'} ${m}\nTotal cu TVA: ${d.valoareCuTva || '—'} ${m}\nArticole: ${d.linii.length}`)) window.open(`${ADRESA}/comenzi/noua?importIBee=${encodeURIComponent(JSON.stringify(d))}`, '_blank');
  };
  document.body.appendChild(buton);
})();
