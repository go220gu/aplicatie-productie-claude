"use client";
import { useEffect, useState } from 'react';
import { ClipboardList, Printer } from 'lucide-react';
import { apel, mesajEroare } from '@/lib/apel';
import { computeMaterialStock } from '@/lib/magazieFormate';
import { formateProprii, type MaterialMagazie } from '@/lib/magazie';
import { etichetePdf, exportWarehouseInventoryPdf, fonts, MARIMI_ETICHETE } from '@/lib/warehouseInventoryPdf';
import { Alegere, Avertizare, Buton, Camp, Dialog } from '@/components/ui/Baza';

const local = (a: string) => /^https?:\/\/(localhost|127\.|\[::1\])/.test(a);
/** Codurile deschid aplicația la adresa setată: cea din exterior (tunel sau domeniu), altfel adresa din rețeaua firmei. */
export default function EticheteQr({ materiale, titlu, cale, onInchide }: { materiale: MaterialMagazie[]; titlu: string; cale: (id: string) => string; onInchide: () => void }) {
  const [adrese, setAdrese] = useState<[string, string][] | null>(null), [aleasa, setAleasa] = useState(''), [marime, setMarime] = useState<keyof typeof MARIMI_ETICHETE>('medie'), [ocupat, setOcupat] = useState(''), [eroare, setEroare] = useState('');
  useEffect(() => { let viu = true; const aici = window.location.origin;
    apel<{ publica: string; retea: string }>('/api/comercial/adresa').catch(() => ({ publica: '', retea: '' })).then(a => { if (!viu) return; const l: [string, string][] = []; const pune = (x: string, n: string) => { if (x && !l.some(y => y[0] === x)) l.push([x, n]); };
      pune(a.publica, 'merge de oriunde'); if (!local(aici) && aici !== a.retea) pune(aici, 'adresa deschisă acum'); pune(a.retea, 'numai în rețeaua firmei'); if (!l.length) pune(aici, 'numai pe acest calculator'); setAdrese(l); setAleasa(l[0][0]); }); return () => { viu = false; }; }, []);
  const fa = async (fel: string, f: () => Promise<void>) => { setOcupat(fel); setEroare(''); try { await f(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); } };
  const etichete = () => fa('etichete', async () => { (await etichetePdf(materiale.map(m => ({ id: m.id, nume: m.nume, cod: m.cod_produs, categorie: cale(m.categorie_id), detalii: formateProprii(m).map(f => f.nume).join(' · ') })), aleasa, marime, await fonts())).save('Etichete-QR.pdf'); });
  const inventar = () => fa('inventar', () => exportWarehouseInventoryPdf({ categoryName: titlu, baseUrl: aleasa, materials: materiale.map(m => ({ id: m.id, nume: m.nume, unitate_masura: m.unitate_masura, stock: computeMaterialStock(m).total })) }));
  return <Dialog titlu="Coduri QR pentru raft" descriere={`${titlu} · ${materiale.length === 1 ? '1 material' : `${materiale.length} materiale`}`} onInchide={onInchide} actiuni={<><Buton icon={ClipboardList} ocupat={ocupat === 'inventar'} disabled={!aleasa || !!ocupat} onClick={() => void inventar()}>Fișă de inventar</Buton><Buton fel="principal" icon={Printer} ocupat={ocupat === 'etichete'} disabled={!aleasa || !!ocupat} onClick={() => void etichete()}>Descarcă etichetele</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    <p className="text-sm text-slate-600">Scanezi eticheta cu camera telefonului, te conectezi și scoți sau adaugi materialul în stoc.</p>
    <Camp nume="Mărimea etichetelor"><Alegere value={marime} onChange={e => setMarime(e.target.value as typeof marime)}>{Object.entries(MARIMI_ETICHETE).map(([v, x]) => <option key={v} value={v}>{x.nume}</option>)}</Alegere></Camp>
    <Camp nume="Adresa pe care o deschide codul"><Alegere value={aleasa} disabled={!adrese} onChange={e => setAleasa(e.target.value)}>{adrese?.map(([a, n]) => <option key={a} value={a}>{a} · {n}</option>)}</Alegere></Camp>
    {local(aleasa) ? <Avertizare>Codurile ar merge numai pe acest calculator. Verifică dacă serverul este conectat la rețea.</Avertizare> : <p className="text-xs text-slate-500">Dacă schimbi mai târziu adresa aplicației, etichetele trebuie printate din nou.</p>}
  </Dialog>;
}
