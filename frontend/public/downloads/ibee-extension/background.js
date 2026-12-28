// Adresa Craftelis este cea de la care a fost descărcată extensia; se poate schimba din Opțiuni.
const ADRESA_INITIALA = '__CRAFTELIS_ADRESA__';
const adresa = async () => { const r = await chrome.storage.local.get('adresa'); return r.adresa || (/^https?:/.test(ADRESA_INITIALA) ? ADRESA_INITIALA : ''); };

const ruleaza = (tab, func, args) => chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }).then((r) => r[0] && r[0].result);
const intreaba = (d) => confirm(d);

chrome.action.onClicked.addListener(async (tab) => {
  if (!/^https:\/\/([\w-]+\.)*ibee\.ro\//i.test(tab.url || '')) return chrome.runtime.openOptionsPage();
  const baza = await adresa(); if (!baza) return chrome.runtime.openOptionsPage();
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['citire.js'] }), d = r && r.result;
    if (!d || !d.ibeeId) return void await ruleaza(tab, (t) => alert(t), ['Nu am găsit numărul comenzii. Deschide o comandă în iBee și încearcă din nou.']);
    const m = d.moneda || '', rand = (n, v) => `${n}: ${v || '—'}`;
    const mesaj = [`Trimiți comanda ${d.ibeeId} în Craftelis?`, '', rand('Client', d.client), rand('Data comenzii', d.data), rand('Data livrării', d.dataLivrare), rand('Total fără TVA', d.valoareFaraTva && `${d.valoareFaraTva} ${m}`), rand('Total cu TVA', d.valoareCuTva && `${d.valoareCuTva} ${m}`), rand('Articole', String(d.linii.length)), '', rand('Adresa Craftelis', baza)].join('\n');
    if (!await ruleaza(tab, intreaba, [mesaj])) return;
    const url = `${baza}/comenzi/noua?importIBee=${encodeURIComponent(JSON.stringify(d))}`, [deschis] = await chrome.tabs.query({ url: `${new URL(baza).protocol}//${new URL(baza).hostname}/*` });
    if (deschis) { await chrome.tabs.update(deschis.id, { url, active: true }); await chrome.windows.update(deschis.windowId, { focused: true }); } else await chrome.tabs.create({ url });
  } catch (e) { await ruleaza(tab, (t) => alert(t), [`Comanda nu a putut fi citită: ${e.message}`]).catch(() => {}); }
});
