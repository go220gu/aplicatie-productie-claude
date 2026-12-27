// Construiește site-ul static craftelis.app: node site/genereaza.mjs → site/public/
// Datele firmei se completează în firma.json. Până atunci paginile sunt marcate drept ciornă și ascunse motoarelor de căutare.
import fs from 'node:fs';
import path from 'node:path';
const aici = import.meta.dirname, iesire = path.join(aici, 'public'), f = JSON.parse(fs.readFileSync(path.join(aici, 'firma.json'), 'utf8'));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NUME = { denumire: 'denumirea firmei', cui: 'CUI', registru: 'nr. registrul comerțului', adresa: 'sediul', email: 'e-mail de contact' }, lipsa = Object.keys(NUME).filter(k => !f[k]);
const v = k => f[k] ? esc(f[k]) : `<mark>[${NUME[k]}]</mark>`, posta = (k = 'email') => { const a = f[k] || f.email; return a ? `<a href="mailto:${esc(a)}">${esc(a)}</a>` : v('email'); };
const T = {
  ro: { baza: '/', politica: '/confidentialitate/', alta: 'English', nav: ['Ce face', 'Unde rulează', 'Confidențialitate'], ciorna: 'Ciornă. Nu publica înainte de a completa datele marcate.', subsol: 'Politica de confidențialitate',
    titlu: 'Craftelis: comenzi și producție pentru firme de publicitate', descriere: 'Craftelis urmărește comenzile unei firme de producție publicitară de la cererea clientului până la livrare. Rulează pe serverul firmei.',
    h1: 'Fiecare comandă, de la cerere până la livrare', intro: 'Craftelis este aplicația cu care firmele de producție publicitară își țin cererile, ofertele, producția și livrările. Rulează pe serverul tău, iar colegii o deschid din browser.', cta: 'Cere o prezentare', nota: 'Ecranele de pe această pagină conțin date fictive.',
    alt: ['Lista de comenzi, cu departamente, status și termen', 'Lista de cereri, cu termen și starea clarificărilor', 'Cardul unei lucrări în Mod Operator, cu butoanele Start și Gata', 'Dosarul unei comenzi, cu un fișier de print'],
    h2: 'Un singur drum pentru toată echipa', pasi: [
      ['Cererea nu se pierde pe drum', 'Vânzările notează ce vrea clientul. Proiectarea, DTP-ul și producția pun întrebările și prețurile în aceeași cerere, iar oferta acceptată devine comandă.'],
      ['Atelierul vede ce are de făcut', 'Comenzile se programează în calendar, pe zile și departamente. Operatorul își vede lucrările în ordine și apasă Start, Gata sau semnalează o problemă.'],
      ['Fișierele stau unde trebuie', 'Când comanda devine fermă, Craftelis îi face singur dosarul, cu aceeași structură de fiecare dată: pe server, pe NAS sau în contul cloud al firmei.']],
    h2b: 'Tot aici găsești', lista: ['Bun de tipar aprobat pe fiecare articol', 'Livrări parțiale, pe cantități', 'Consumuri și costuri după execuție', 'Aprovizionare și magazie', 'Programul mașinilor și al echipelor de montaj', 'Relevee cu fotografii și cote', 'Pontaj', 'Drepturi diferite pentru birou și hală'],
    h2c: 'Datele rămân la tine', introC: 'Baza de date stă pe serverul ales de firmă, cu copii de siguranță zilnice.', opt: [['Local, în firmă', 'Un calculator cu Windows sau Linux devine server. Lucrul din atelier continuă și fără internet.'], ['Pe un server închiriat', 'Instalezi Craftelis pe serverul tău Linux și îl deschizi de oriunde, pe domeniul tău.'], ['Găzduit de noi', 'În pregătire. Costul va fi afișat înainte să accepți.']],
    h2d: 'Google Drive, numai dacă vrei', drive: 'Poți lega contul Google al firmei ca loc pentru dosarele comenzilor și copiile de siguranță. Craftelis cere acces numai la fișierele și dosarele pe care le creează el; restul Drive-ului îi rămâne invizibil.', drive2: 'Cum folosim aceste date', h2e: 'Vrei să îl vezi pe comenzile tale?', final: 'Scrie-ne câteva rânduri despre atelier și stabilim o prezentare.' },
  en: { baza: '/en/', politica: '/en/privacy/', alta: 'Română', nav: ['What it does', 'Where it runs', 'Privacy'], ciorna: 'Draft. Do not publish before filling in the highlighted details.', subsol: 'Privacy policy',
    titlu: 'Craftelis: orders and production for sign and print shops', descriere: 'Craftelis follows the orders of a sign and print shop from the customer request to delivery. It runs on the company’s own server.',
    h1: 'Every order, from request to delivery', intro: 'Craftelis is the app sign and print shops use to manage requests, quotes, production and deliveries. It runs on your own server and your team opens it in a browser.', cta: 'Ask for a demo', nota: 'The screens on this page contain fictional data. The interface is currently in Romanian.',
    alt: ['Order list with departments, status and due date', 'Request list with due dates and open questions', 'A job card in Operator mode, with Start and Done buttons', 'An order folder containing a print file'],
    h2: 'One path for the whole team', pasi: [
      ['Requests don’t get lost', 'Sales records what the customer wants. Design, prepress and production add their questions and prices to the same request, and the accepted quote becomes an order.'],
      ['The shop floor knows what’s next', 'Orders are scheduled on a calendar by day and department. Operators see their jobs in order and tap Start, Done or report a problem.'],
      ['Files are where they should be', 'When an order is confirmed, Craftelis creates its folder with the same structure every time: on the server, on a NAS or in the company’s cloud account.']],
    h2b: 'Also included', lista: ['Proof approval for each item', 'Partial deliveries by quantity', 'Material use and costs after completion', 'Purchasing and stock', 'Vehicle and installation team schedule', 'Site surveys with photos and measurements', 'Time tracking', 'Separate access for office and shop floor'],
    h2c: 'Your data stays with you', introC: 'The database lives on the server your company chooses, with daily backups.', opt: [['On site', 'A Windows or Linux computer becomes the server. Work in the shop continues even without internet.'], ['On a rented server', 'Install Craftelis on your own Linux server and open it from anywhere, on your domain.'], ['Hosted by us', 'In preparation. The cost will be shown before you accept.']],
    h2d: 'Google Drive, only if you want it', drive: 'You can connect your company’s Google account as a place for order folders and backups. Craftelis asks for access only to the files and folders it creates; the rest of your Drive stays invisible to it.', drive2: 'How we use this data', h2e: 'Want to see it with your own orders?', final: 'Write us a few lines about your shop and we’ll arrange a demo.' },
};
const cadru = (l, t, politica, corp) => { const o = l === 'ro' ? 'en' : 'ro', cale = politica ? t.politica : t.baza, alta = politica ? T[o].politica : T[o].baza, u = `https://${f.domeniu}`;
  return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${politica ? `${t.subsol} | Craftelis` : t.titlu}</title><meta name="description" content="${t.descriere}">${lipsa.length ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${u}${cale}"><link rel="alternate" hreflang="${l}" href="${u}${cale}"><link rel="alternate" hreflang="${o}" href="${u}${alta}"><meta property="og:title" content="${t.titlu}"><meta property="og:description" content="${t.descriere}"><meta property="og:image" content="${u}/resurse/icon.png"><link rel="icon" href="/resurse/icon-192.png"><link rel="stylesheet" href="/resurse/stil.css"></head><body>
${lipsa.length ? `<div class="ciorna">${t.ciorna}</div>` : ''}<header><div class="c"><a class="sigla" href="${t.baza}"><img src="/resurse/icon-192.png" alt="" width="32" height="32">Craftelis</a><nav><a href="${t.baza}#flux">${t.nav[0]}</a><a href="${t.baza}#gazduire">${t.nav[1]}</a><a href="${alta}" lang="${o}">${t.alta}</a></nav></div></header>
<main>${corp}</main>
<footer><div class="c"><span>© ${f.actualizat.slice(0, 4)} ${v('denumire')}, ${v('cui')}, ${v('registru')}, ${v('adresa')}</span><a href="${t.politica}">${t.subsol}</a>${posta()}</div></footer></body></html>
`; };
const img = (n, alt, w, h, prima) => `<div class="ecran ${n}"><img src="/resurse/${n}.webp" alt="${alt}" width="${w}" height="${h}"${prima ? '' : ' loading="lazy"'}></div>`;
const buton = t => `<a class="buton" href="${f.email ? `mailto:${esc(f.email)}?subject=Craftelis` : '#contact'}">${t.cta}</a>`;
const acasa = t => `<div class="erou"><div class="c"><h1>${t.h1}</h1><p>${t.intro}</p>${buton(t)}${img('comenzi', t.alt[0], 2000, 778, true)}<p class="nota">${t.nota}</p></div></div>
<section id="flux"><div class="c"><h2>${t.h2}</h2>${[['cereri', 1500, 461], ['operator', 685, 560], ['dosar', 1160, 525]].map(([n, w, h], i) => `<article class="pas"><div><h3>${t.pasi[i][0]}</h3><p>${t.pasi[i][1]}</p></div>${img(n, t.alt[i + 1], w, h)}</article>`).join('')}</div></section>
<section class="gri"><div class="c"><h2>${t.h2b}</h2><ul class="lista">${t.lista.map(x => `<li>${x}</li>`).join('')}</ul></div></section>
<section id="gazduire"><div class="c"><h2>${t.h2c}</h2><p>${t.introC}</p><dl class="optiuni">${t.opt.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div></section>
<section class="gri"><div class="c"><h2>${t.h2d}</h2><p style="max-width:46rem">${t.drive}</p><p><a href="${t.politica}#google">${t.drive2}</a></p></div></section>
<section class="final" id="contact"><div class="c"><h2>${t.h2e}</h2><p>${t.final}</p>${f.email ? buton(t) : `<p>${posta()}</p>`}</div></section>`;
const politici = { ro: () => fs.readFileSync(path.join(aici, 'confidentialitate.ro.html'), 'utf8'), en: () => fs.readFileSync(path.join(aici, 'confidentialitate.en.html'), 'utf8') };
fs.rmSync(iesire, { recursive: true, force: true }); fs.cpSync(path.join(aici, 'resurse'), path.join(iesire, 'resurse'), { recursive: true });
const scrie = (cale, html) => { const d = path.join(iesire, cale); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), html); };
for (const l of ['ro', 'en']) { const t = T[l], data = new Intl.DateTimeFormat(l === 'ro' ? 'ro-RO' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(f.actualizat)); scrie(t.baza, cadru(l, t, false, acasa(t))); scrie(t.politica, cadru(l, t, true, `<div class="c text">${politici[l]().replace(/\{\{(\w+)\}\}/g, (_, k) => k === 'data' ? data : k === 'posta' ? posta('emailConfidentialitate') : v(k))}</div>`)); }
console.log(lipsa.length ? `Ciornă. De completat în firma.json: ${lipsa.map(k => NUME[k]).join(', ')}.` : 'Gata de publicat: site/public');
