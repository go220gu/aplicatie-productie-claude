"use client";
import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { mesajEroare } from '@/lib/apel';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Alegere, Avertizare, Buton, Camp, Card, Dialog, Eticheta, Gol, Intrare, SeIncarca } from '@/components/ui/Baza';

type Tag = { id: string; nume: string; culoare: string };
type Cont = { id: string; nume_complet?: string; name?: string; login_name?: string; dezactivat?: boolean };
type Agent = { id: string; nume: string; email?: string; telefon?: string; tag_id?: string; user_account?: string };
type Fisa = { id?: string; nume: string; email: string; telefon: string; tag_id: string; user_account: string };
const GOALA: Fisa = { nume: '', email: '', telefon: '', tag_id: '', user_account: '' };
const numeCont = (c?: Cont) => c?.nume_complet || c?.name || c?.login_name || '';

export default function PaginaAgenti() {
  const [date, setDate] = useState<{ agenti: Agent[]; conturi: Cont[]; taguri: Tag[] } | null>(null), [fisa, setFisa] = useState<Fisa | null>(null), [sters, setSters] = useState<Agent | null>(null), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const citeste = async () => {
    const o = { requestKey: null };
    try {
      const [agenti, conturi, taguri] = await Promise.all([pb.collection('agenti_vanzari').getFullList<Agent>({ sort: 'nume', ...o }), pb.collection('users').getFullList<Cont>({ fields: 'id,nume_complet,name,login_name,dezactivat', ...o }), pb.collection('global_tags').getFullList<Tag>({ filter: 'tip="persoana"', sort: 'nume', ...o })]);
      setDate({ agenti, conturi, taguri });
    } catch (e) { setEroare(mesajEroare(e)); }
  };
  useEffect(() => { void Promise.resolve().then(citeste); }, []);
  const incearca = async (f: () => Promise<unknown>, gata: () => void) => { setOcupat(true); setEroare(''); try { await f(); gata(); await citeste(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  const salveaza = () => { const { id, ...x } = fisa!, corp = { ...x, nume: x.nume.trim(), email: x.email.trim(), telefon: x.telefon.trim() }; return incearca(() => id ? pb.collection('agenti_vanzari').update(id, corp) : pb.collection('agenti_vanzari').create({ ...corp, activ: true }), () => setFisa(null)); };
  const cont = (id?: string) => date?.conturi.find(c => c.id === id), fara = date?.agenti.filter(a => !a.user_account).length || 0;
  return <PaginaAdmin numaiAdmin titlu="Agenți" subtitlu="Agenții care se aleg la clienți, cereri și comenzi." actiuni={<Buton fel="principal" icon={Plus} onClick={() => setFisa(GOALA)}>Agent nou</Buton>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{!fisa && !sters && eroare}</Avertizare>
    {fara > 0 && <Avertizare>{fara === 1 ? 'Un agent nu este legat de un cont de utilizator.' : `${fara} agenți nu sunt legați de un cont de utilizator.`} Fără legătură, agentul nu își vede clienții și vânzările pe Acasă și nu primește notificările despre comenzile lui.</Avertizare>}
    {!date ? !eroare && <SeIncarca/> : <Card fara>{!date.agenti.length ? <Gol icon={UserRound} titlu="Niciun agent" text="Adaugă persoanele care răspund de clienți."/> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs"><th className="px-5 py-3">Agent</th><th className="px-3 py-3">Cont de utilizator</th><th className="px-3 py-3">Contact</th><th className="px-3 py-3">Etichetă</th><th className="px-5 py-3"><span className="sr-only">Acțiuni</span></th></tr></thead>
      <tbody className="divide-y divide-slate-100">{date.agenti.map(a => { const tag = date.taguri.find(t => t.id === a.tag_id); return <tr key={a.id}><td className="px-5 py-3 font-semibold text-slate-900">{a.nume}</td><td className="px-3 py-3">{cont(a.user_account) ? numeCont(cont(a.user_account)) : <Eticheta ton="amber">Nelegat</Eticheta>}</td><td className="px-3 py-3 text-slate-600">{[a.telefon, a.email].filter(Boolean).join(' · ') || '—'}</td>
        <td className="px-3 py-3">{tag ? <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: tag.culoare || '#94a3b8' }}/>{tag.nume}</span> : '—'}</td>
        <td className="px-5 py-3"><div className="flex justify-end gap-1"><Buton mic fel="discret" icon={Pencil} aria-label={`Modifică ${a.nume}`} onClick={() => { setEroare(''); setFisa({ id: a.id, nume: a.nume, email: a.email || '', telefon: a.telefon || '', tag_id: a.tag_id || '', user_account: a.user_account || '' }); }}>Modifică</Buton><Buton mic fel="discret" icon={Trash2} aria-label={`Șterge ${a.nume}`} onClick={() => { setEroare(''); setSters(a); }}/></div></td></tr>; })}</tbody></table></div>}</Card>}
    {fisa && date && <Dialog titlu={fisa.id ? 'Modifică agentul' : 'Agent nou'} onInchide={() => setFisa(null)} actiuni={<><Buton onClick={() => setFisa(null)}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!fisa.nume.trim()} onClick={() => void salveaza()}>Salvează</Buton></>}>
      <Avertizare ton="red">{eroare}</Avertizare>
      <Camp nume="Nume" obligatoriu><Intrare autoFocus value={fisa.nume} onChange={e => setFisa({ ...fisa, nume: e.target.value })}/></Camp>
      <Camp nume="Cont de utilizator" ajutor={fisa.id ? 'Contul cu care agentul intră în aplicație.' : 'Dacă îl lași necompletat și există un singur cont cu același nume sau e-mail, legătura se face singură.'}><Alegere value={fisa.user_account} onChange={e => setFisa({ ...fisa, user_account: e.target.value })}><option value="">Fără cont</option>{date.conturi.filter(c => !c.dezactivat || c.id === fisa.user_account).sort((a, b) => numeCont(a).localeCompare(numeCont(b), 'ro')).map(c => <option key={c.id} value={c.id}>{numeCont(c)}</option>)}</Alegere></Camp>
      <div className="grid gap-3 sm:grid-cols-2"><Camp nume="Telefon"><Intrare type="tel" value={fisa.telefon} onChange={e => setFisa({ ...fisa, telefon: e.target.value })}/></Camp><Camp nume="E-mail"><Intrare type="email" value={fisa.email} onChange={e => setFisa({ ...fisa, email: e.target.value })}/></Camp></div>
      <Camp nume="Etichetă"><Alegere value={fisa.tag_id} onChange={e => setFisa({ ...fisa, tag_id: e.target.value })}><option value="">Fără etichetă</option>{date.taguri.map(t => <option key={t.id} value={t.id}>{t.nume}</option>)}</Alegere></Camp></Dialog>}
    {sters && <Dialog titlu={`Ștergi agentul ${sters.nume}?`} descriere="Comenzile și clienții lui rămân, dar fără agent." onInchide={() => setSters(null)} actiuni={<><Buton onClick={() => setSters(null)}>Renunță</Buton><Buton fel="pericol" ocupat={ocupat} onClick={() => void incearca(() => pb.collection('agenti_vanzari').delete(sters.id), () => setSters(null))}>Șterge agentul</Buton></>}><Avertizare ton="red">{eroare}</Avertizare></Dialog>}
  </PaginaAdmin>;
}
