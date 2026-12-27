/** Extensia iBee se generează cu adresa instalării curente; nu există o adresă fixă în kit. */
function descarca(continut: Blob, nume: string) { const u = URL.createObjectURL(continut), a = document.createElement('a'); a.href = u; a.download = nume; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
async function sablon(cale: string) {
  const r = await fetch(`/downloads/${cale}`); if (!r.ok) throw new Error('Fișierul nu a putut fi pregătit.');
  const { origin, protocol, hostname } = window.location; return (await r.text()).replaceAll('__VERTEX_DOMENIU__', `${protocol}//${hostname}`).replaceAll('__VERTEX_ADRESA__', origin);
}
export async function descarcaExtensiaChrome() {
  const [{ default: JSZip }, ...fisiere] = await Promise.all([import('jszip'), ...['background.js', 'manifest.json'].map(async n => [n, await sablon(`ibee-extension/${n}`)] as const)]);
  const z = new JSZip(); for (const [n, t] of fisiere) z.file(`craftelis-ibee/${n}`, t); descarca(await z.generateAsync({ type: 'blob' }), 'craftelis-ibee.zip');
}
export async function descarcaScriptulSafari() { descarca(new Blob([await sablon('ibee-safari.js')], { type: 'text/javascript' }), 'craftelis-ibee.js'); }
