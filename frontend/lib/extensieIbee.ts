/** Extensia iBee se generează cu adresa instalării curente; adresa se poate schimba apoi din opțiunile ei. */
function descarca(continut: Blob, nume: string) { const u = URL.createObjectURL(continut), a = document.createElement('a'); a.href = u; a.download = nume; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
async function sablon(cale: string) { const r = await fetch(`/downloads/${cale}`); if (!r.ok) throw new Error('Fișierul nu a putut fi pregătit.'); return (await r.text()).replaceAll('__CRAFTELIS_ADRESA__', window.location.origin); }
export async function descarcaExtensiaChrome() {
  const [{ default: JSZip }, ...fisiere] = await Promise.all([import('jszip'), ...['background.js', 'citire.js', 'manifest.json', 'optiuni.html', 'optiuni.js'].map(async n => [n, await sablon(`ibee-extension/${n}`)] as const)]);
  const z = new JSZip(); for (const [n, t] of fisiere) z.file(`craftelis-ibee/${n}`, t); descarca(await z.generateAsync({ type: 'blob' }), 'craftelis-ibee.zip');
}
/** Citirea paginii este aceeași în ambele browsere; pentru Safari intră în același fișier. */
export async function descarcaScriptulSafari() { const [s, c] = await Promise.all([sablon('ibee-safari.js'), sablon('ibee-extension/citire.js')]); descarca(new Blob([s.replace('__CRAFTELIS_CITIRE__', () => c.slice(c.indexOf('(()')).trim().replace(/;$/, ''))], { type: 'text/javascript' }), 'craftelis-ibee.js'); }
