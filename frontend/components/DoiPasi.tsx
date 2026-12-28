"use client";
import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import pb from '@/lib/pocketbase';
import { cont } from '@/lib/cont';
import { mesajEroare } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import { Avertizare, Buton, Camp, Card, Dialog, Eticheta, Intrare } from '@/components/ui/Baza';
import { DeCopiat, Pasi } from '@/components/instalare/comun';

/** Al doilea pas la autentificare: un cod din telefon. Funcționează și fără internet. */
export default function DoiPasi({ id, nume, activ }: { id: string; nume: string; activ: boolean }) {
  const [pornit, setPornit] = useState(activ), [pas, setPas] = useState<'' | 'parola' | 'scaneaza' | 'coduri' | 'opreste'>(''), [parola, setParola] = useState(''), [cod, setCod] = useState(''), [cheie, setCheie] = useState(''), [qr, setQr] = useState(''), [coduri, setCoduri] = useState<string[]>([]), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const inchide = () => { setPas(''); setParola(''); setCod(''); setCheie(''); setQr(''); setCoduri([]); setEroare(''); }, fa = async (f: () => Promise<void>) => { setOcupat(true); setEroare(''); try { await f(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  const stare = (v: boolean) => { setPornit(v); if (pb.authStore.record?.id === id) pb.authStore.save(pb.authStore.token, { ...pb.authStore.record, doi_pasi: v }); };
  const incepe = () => fa(async () => { const r = await cont<{ cheie: string }>('doi-pasi/incepe', { parola }), firma = await fetch('/api/identitate').then(x => x.json()).then(x => String(x.firma || '')).catch(() => ''), emitent = `Craftelis${firma ? ` ${firma}` : ''}`.replace(/:/g, ''); setCheie(r.cheie); setQr(await QRCode.toDataURL(`otpauth://totp/${encodeURIComponent(emitent)}:${encodeURIComponent(nume)}?secret=${r.cheie}&issuer=${encodeURIComponent(emitent)}`, { margin: 1, width: 200 })); setParola(''); setPas('scaneaza'); });
  const confirma = () => fa(async () => { const r = await cont<{ coduri: string[] }>('doi-pasi/confirma', { cod }); setCoduri(r.coduri); setCod(''); stare(true); setPas('coduri'); });
  const opreste = () => fa(async () => { await cont('doi-pasi/opreste', { parola }); stare(false); inchide(); });
  const intrebare = (f: () => void) => <form id="doi-pasi" onSubmit={e => { e.preventDefault(); f(); }}><Avertizare ton="red">{eroare}</Avertizare><Camp nume="Parola contului"><Intrare autoFocus required type="password" autoComplete="current-password" value={parola} onChange={e => setParola(e.target.value)}/></Camp></form>;
  return <Card titlu="Verificare în doi pași" descriere="Opțional. La autentificare, după parolă, scrii un cod din telefon." actiuni={<Eticheta ton={pornit ? 'green' : 'slate'} punct>{pornit ? 'Pornită' : 'Oprită'}</Eticheta>}>
    <div className="flex flex-wrap items-center justify-between gap-4"><p className="min-w-0 flex-1 basis-64 text-sm text-slate-600">{pornit ? 'Contul este protejat și dacă cineva îți află parola. Dacă pierzi telefonul, folosește un cod de rezervă sau cere administratorului să o oprească.' : 'Recomandată dacă intri în aplicație din afara firmei. Ai nevoie de o aplicație gratuită de coduri; merge și fără internet.'}</p><Buton icon={ShieldCheck} fel={pornit ? 'secundar' : 'principal'} onClick={() => setPas(pornit ? 'opreste' : 'parola')}>{pornit ? 'Oprește' : 'Pornește'}</Buton></div>
    {pas === 'parola' && <Dialog titlu="Pornești verificarea în doi pași" descriere="Întâi confirmă parola." onInchide={inchide} actiuni={<Buton type="submit" form="doi-pasi" fel="principal" ocupat={ocupat}>Continuă</Buton>}>{intrebare(() => void incepe())}</Dialog>}
    {pas === 'opreste' && <Dialog titlu="Oprești verificarea în doi pași?" descriere="Contul va fi protejat numai de parolă." onInchide={inchide} actiuni={<Buton type="submit" form="doi-pasi" fel="pericol" ocupat={ocupat}>Oprește</Buton>}>{intrebare(() => void opreste())}</Dialog>}
    {pas === 'scaneaza' && <Dialog titlu="Leagă telefonul" onInchide={inchide} actiuni={<Buton type="submit" form="doi-pasi" fel="principal" ocupat={ocupat} disabled={cod.replace(/\D/g, '').length !== 6}>Verifică și pornește</Buton>}><Avertizare ton="red">{eroare}</Avertizare><form id="doi-pasi" onSubmit={e => { e.preventDefault(); void confirma(); }}><Pasi>{[
      <p key="1">Instalează pe telefon <b>Google Authenticator</b> sau <b>Microsoft Authenticator</b>, din App Store sau Google Play.</p>,
      <div key="2" className="space-y-2"><p>În aplicație apasă <b>+</b> și scanează codul:</p>{/* eslint-disable-next-line @next/next/no-img-element */}{qr && <img src={qr} alt="Cod QR pentru aplicația de autentificare" width={200} height={200} className="rounded-lg border border-slate-200"/>}<details><summary className="cursor-pointer text-xs text-slate-600">Nu poți scana?</summary><p className="my-1.5 text-xs text-slate-600">Alege introducerea manuală și scrie cheia, cu tipul „Time based”:</p><DeCopiat text={cheie.replace(/(.{4})(?=.)/g, '$1 ')}/></details></div>,
      <Camp key="3" nume="Scrie codul de 6 cifre afișat în telefon"><Intrare inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="max-w-44 font-mono text-lg tracking-widest" value={cod} onChange={e => setCod(e.target.value)}/></Camp>]}</Pasi></form></Dialog>}
    {pas === 'coduri' && <Dialog titlu="Păstrează codurile de rezervă" descriere="Fiecare înlocuiește o singură dată codul din telefon, dacă îl pierzi. Nu mai sunt afișate." onInchide={inchide} actiuni={<><Buton onClick={() => void navigator.clipboard?.writeText(coduri.join('\n'))}>Copiază</Buton><Buton fel="principal" onClick={inchide}>Le-am notat</Buton></>}><ul className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-4 font-mono text-sm">{coduri.map(k => <li key={k} className="select-all">{k}</li>)}</ul></Dialog>}
  </Card>;
}
/** Pentru administrator: cine are protecția pornită și oprirea ei când telefonul s-a pierdut. */
export function DoiPasiEchipa() {
  const { date, reincarca } = useDate(() => pb.collection('users').getFullList({ sort: 'name', fields: 'id,name,login_name,doi_pasi,dezactivat', requestKey: null }), ['users']), [ales, setAles] = useState<{ id: string; name: string } | null>(null), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => { if (!ales) queueMicrotask(() => setEroare('')); }, [ales]);
  const activi = (date || []).filter(u => !u.dezactivat), cu = activi.filter(u => u.doi_pasi);
  return <Card titlu="Verificare în doi pași" descriere="Fiecare coleg o pornește din Contul meu. O poți opri dacă și-a pierdut telefonul." actiuni={date && <Eticheta ton={cu.length ? 'green' : 'slate'}>{cu.length} din {activi.length}</Eticheta>}>{!cu.length ? <p className="text-sm text-slate-500">Niciun cont nu o folosește încă.</p> : <ul className="divide-y divide-slate-100">{cu.map(u => <li key={u.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{u.name} <span className="text-slate-500">{u.login_name}</span></span><Buton mic onClick={() => setAles({ id: u.id, name: u.name })}>Oprește</Buton></li>)}</ul>}
    {ales && <Dialog titlu={`Oprești protecția pentru ${ales.name}?`} descriere="Contul va cere numai parola, până când colegul o pornește din nou. Fă-o numai dacă ți-a cerut-o personal." onInchide={() => setAles(null)} actiuni={<><Buton onClick={() => setAles(null)}>Renunță</Buton><Buton fel="pericol" ocupat={ocupat} onClick={() => { setOcupat(true); void cont('doi-pasi/reseteaza', { user: ales.id }).then(() => { setAles(null); void reincarca(); }).catch(e => setEroare(mesajEroare(e))).finally(() => setOcupat(false)); }}>Oprește</Buton></>}><Avertizare ton="red">{eroare}</Avertizare></Dialog>}</Card>;
}
