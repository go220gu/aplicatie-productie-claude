const camp = document.getElementById('adresa'), stare = document.querySelector('output'), INITIALA = '__CRAFTELIS_ADRESA__';
// Deschisă ca fișier, din dosar, pagina nu are legătură cu extensia și nu poate salva nimic.
const inExtensie = typeof chrome !== 'undefined' && !!chrome.storage;
if (!inExtensie) {
  document.querySelectorAll('input, button').forEach((el) => { el.disabled = true; });
  stare.textContent = 'Aici adresa nu se poate salva, pentru că pagina a fost deschisă ca fișier. În Chrome, apasă click dreapta pe iconița Craftelis de lângă bara de adresă și alege „Opțiuni”.';
} else chrome.storage.local.get('adresa').then((r) => { camp.value = r.adresa || (/^https?:/.test(INITIALA) ? INITIALA : ''); });
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault(); if (!inExtensie) return; let u;
  try { const t = camp.value.trim(); u = new URL(/^https?:\/\//i.test(t) ? t : `http://${t}`); } catch { stare.textContent = 'Adresa nu este corectă. Copiaz-o din bara browserului, din pagina aplicației.'; return; }
  await chrome.storage.local.set({ adresa: u.origin }); camp.value = u.origin; stare.textContent = 'Adresa a fost salvată.';
});
