"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { mesajEroare } from '@/lib/apel';
import { configuredServerRoot, DEFAULT_PRINT_RECENT_DAYS, printBrowseRecentDays, withPrintServerRoot } from '@/lib/serverPaths';
import ServerPathBrowseButton from '@/components/ServerPathBrowseButton';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Avertizare, Buton, Card, Intrare, SeIncarca } from '@/components/ui/Baza';

/** Dosarele din care pornește butonul Browse. Se memorează pentru toată firma; accesul la ele se confirmă în fiecare browser. */
export default function DosareDeLucru() {
  const { isAdmin } = useAuth(), [id, setId] = useState(''), [taiere, setTaiere] = useState(''), [print, setPrint] = useState(''), [zile, setZile] = useState(String(DEFAULT_PRINT_RECENT_DAYS)), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => { if (!isAdmin) return; pb.collection('app_settings').getList(1, 1, { requestKey: null }).then(r => { const s = r.items[0]; if (!s) throw Error('Setările nu au putut fi încărcate.'); setId(s.id); setTaiere(s.nas_path || ''); setPrint(configuredServerRoot(s, 'print')); setZile(String(printBrowseRecentDays(s))); }).catch(e => setEroare(mesajEroare(e))); }, [isAdmin]);
  const salveaza = async () => {
    const z = Number(zile); if (!zile.trim() || !Number.isInteger(z) || z < 0 || z > 3650) return setEroare('Numărul de zile este între 0 și 3650.');
    setOcupat(true); setEroare(''); setInfo('');
    try { const s = await pb.collection('app_settings').getOne(id, { fields: 'comenzi_defaults', requestKey: null }); await pb.collection('app_settings').update(id, { nas_path: taiere.trim(), comenzi_defaults: withPrintServerRoot(s.comenzi_defaults, print.trim(), z) }, { requestKey: null }); setInfo('Dosarele au fost salvate pentru toată firma.'); }
    catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); }
  };
  return <PaginaAdmin numaiAdmin titlu="Dosare de lucru" subtitlu="De unde pornește butonul Browse când se alege un fișier pentru o comandă." actiuni={<Buton fel="principal" ocupat={ocupat} disabled={!id} onClick={() => void salveaza()}>Salvează</Buton>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setInfo('')}>{info}</Avertizare>
    {!id ? !eroare && <SeIncarca/> : <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card titlu="Tăiere și prelucrare" descriere="Fișierele pentru CNC, laser, cutter și celelalte departamente."><div className="flex gap-2"><Intrare aria-label="Dosarul pentru tăiere și prelucrare" className="font-mono" placeholder="\\server\comenzi" value={taiere} onChange={e => setTaiere(e.target.value)}/><ServerPathBrowseButton value={taiere} onSelect={setTaiere} disabled={ocupat} directoriesOnly configureRoot label="Alege dosarul pentru tăiere și prelucrare"/></div></Card>
      <Card titlu="Print" descriere="Are dosarul lui; schimbarea lui nu îl atinge pe celălalt."><div className="flex gap-2"><Intrare aria-label="Dosarul pentru print" className="font-mono" placeholder="\\server\print" value={print} onChange={e => setPrint(e.target.value)}/><ServerPathBrowseButton purpose="print" value={print} onSelect={setPrint} disabled={ocupat} directoriesOnly configureRoot label="Alege dosarul pentru print"/></div>
        <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-700">Arată fișierele din ultimele<Intrare type="number" min={0} max={3650} className="!w-20 !py-1" value={zile} onChange={e => setZile(e.target.value)}/>zile <span className="text-xs text-slate-500">(0 le arată pe toate)</span></label></Card>
      <p className="text-sm text-slate-500 lg:col-span-2">Pe fiecare calculator, browserul cere o singură dată acordul pentru dosar. Dosarele create singure pentru fiecare comandă se aleg din Găzduire și stocare.</p></div>}
  </PaginaAdmin>;
}
