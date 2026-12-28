// Citește comanda deschisă în iBee. Rulează numai în pagina iBee, la cererea utilizatorului; nu modifică nimic acolo.
(() => {
  const text = (el) => ((el && (el.innerText || el.textContent)) || '').replace(/[\s\u00a0]+/g, ' ').trim();
  const valoare = (el) => ((el && el.value) || '').trim();
  const toate = (s, din = document) => Array.from(din.querySelectorAll(s));

  // Numărul: „Comandă • ABC0019190 din …”
  const titlu = toate('h1, h2, .title').find((el) => /Comandă\s*•/i.test(text(el))), nr = titlu && text(titlu).match(/Comandă\s*•\s*[^\d\s]*0*(\d+)/i);

  // Datele: câmpul de lângă etichetă.
  const camp = (potrivit) => { for (const l of toate('label, span')) { if (!potrivit(text(l).toLowerCase())) continue; const i = l.parentElement && l.parentElement.querySelector('input:not([type="hidden"])'); if (valoare(i)) return valoare(i); } return ''; };
  const dataLivrare = camp((t) => t.startsWith('data livrare')), data = camp((t) => t === 'data' || (t.startsWith('data') && !/livrare|curs|schimb|scaden/.test(t)));

  // Valorile din antet: „Valoare cu TVA”, „Valoare”, „Valoare TVA”, cu moneda documentului.
  const SUMA = /(-?[\d.\s]*\d(?:,\d+)?)\s*(EUR|RON|USD)?/i, sume = {}; let moneda = '';
  const pune = (nume, t) => { const m = t.match(SUMA); if (!m || sume[nume]) return; sume[nume] = m[1].replace(/\s/g, ''); if (m[2] && !moneda) moneda = m[2].toUpperCase(); };
  for (const li of toate('.infoList li')) { const a = li.querySelector('abbr[title]'), nume = a && a.getAttribute('title').trim(); if (nume && /^Valoare( cu TVA| TVA)?$/.test(nume)) pune(nume, text(li.querySelector('span'))); }
  // Dacă antetul lipsește, aceleași valori sunt sub tabel; rândul al doilea este doar echivalentul în lei.
  const tabel = document.getElementById('DocumentItems'), subsol = tabel && tabel.closest('table') && tabel.closest('table').querySelector('tfoot');
  if (subsol) for (const td of toate('td.numericValue', subsol)) {
    const suma = td.querySelector('em'); if (!suma || (td.style && td.style.display === 'none')) continue; const nume = text(td).replace(text(suma), '').trim();
    if (nume === 'Valoare totală') { pune('Valoare cu TVA', text(suma)); if (!moneda) moneda = (text(td.nextElementSibling).match(/EUR|RON|USD/i) || [''])[0].toUpperCase(); } else if (nume === 'Valoare' || nume === 'Valoare TVA') pune(nume, text(suma));
  }

  // Clientul: câmpul partenerului, altfel rândul de sub titlu.
  const partener = () => {
    for (const s of ['input[id*="PartnerName"]', 'input[id*="Partner"]:not([type="hidden"])', 'input[id*="Partener"]', 'input[name*="Partner"]:not([type="hidden"])', '.partner-box input', 'input[placeholder*="Parten"]']) for (const el of toate(s)) if (/[a-zăâîșț]/i.test(valoare(el))) return valoare(el);
    return titlu && titlu.nextElementSibling ? text(titlu.nextElementSibling) : '';
  };

  const linii = []; let linie = null;
  for (const rand of tabel ? toate('tr', tabel) : []) {
    if (rand.classList.contains('main')) {
      const c = rand.querySelectorAll('td'), intrare = (s) => valoare(rand.querySelector(s)), denumire = valoare(c[1] && c[1].querySelector('input')) || text(c[1]);
      linie = { denumire: denumire || 'Produs', um: valoare(c[2] && c[2].querySelector('select')) || 'buc', cantitate: valoare(c[3] && c[3].querySelector('input')) || '1', pret: intrare('.itemPriceCell input'), valoare: intrare('.itemAmountCell input'), descriere: '' }; linii.push(linie);
    } else if (rand.classList.contains('details') && linie) { const d = valoare(rand.querySelector('input:not([type="hidden"]), textarea')); if (d) linie.descriere = d; }
  }
  const nota = document.getElementById('Order.TextDetail') || document.querySelector('textarea[name="TextDetail"]');
  return {
    ibeeId: nr ? nr[1] : '', client: partener().split(/\n|,/)[0].trim() || 'Client Necunoscut', data: data || undefined, dataLivrare,
    valoareFaraTva: sume['Valoare'], valoareTva: sume['Valoare TVA'], valoareCuTva: sume['Valoare cu TVA'], moneda: moneda || undefined,
    note: valoare(nota) || text(nota), linii, url: location.href.split('#')[0],
  };
})();
