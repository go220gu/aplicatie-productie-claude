const camp = document.getElementById('adresa'), stare = document.querySelector('output'), INITIALA = '__CRAFTELIS_ADRESA__';
chrome.storage.local.get('adresa').then((r) => { camp.value = r.adresa || (/^https?:/.test(INITIALA) ? INITIALA : ''); });
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault(); let u;
  try { const t = camp.value.trim(); u = new URL(/^https?:\/\//i.test(t) ? t : `http://${t}`); } catch { stare.textContent = 'Adresa nu este corectă. Copiaz-o din bara browserului, din pagina aplicației.'; return; }
  await chrome.storage.local.set({ adresa: u.origin }); camp.value = u.origin; stare.textContent = 'Adresa a fost salvată.';
});
