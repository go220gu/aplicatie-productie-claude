"use client";
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import FisaProdusClient, { schitaClient, type Schita } from '@/components/estimare/FisaProdusClient';
import { Avertizare, Pagina, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import pb from '@/lib/pocketbase';
import { caProdusClient, PRODUSE_CLIENTI, type ProdusClient } from '@/lib/produseClient';

const o = { requestKey: null }, INAPOI = { href: '/produse-standard?zona=clienti', nume: 'Produsele clienților' };
const SALVAT = 'Produsul a fost salvat în bibliotecă.', MESAJ: Record<string, string> = { 1: SALVAT, da: `${SALVAT} Este adăugat și la lucrarea din care ai pornit.`, nu: `${SALVAT} La lucrare nu s-a putut adăuga: alege-l de acolo, din „Produse de referință”.` };
export default function PaginaProdusClient() {
  const { id } = useParams<{ id: string }>(), parametri = useSearchParams(), router = useRouter(), { can, loading } = usePermissions(), drept = can('produse_standard'), din = parametri.get('din') || '', comanda = parametri.get('comanda') || '';
  const { date, eroare, incarcat } = useDate<{ produs: ProdusClient | null; schita: Schita }>(!loading && drept !== 'none' ? async () => {
    if (id !== 'nou') { const p = caProdusClient(await pb.collection(PRODUSE_CLIENTI).getOne(id, o)); return { produs: p, schita: schitaClient(p) }; }
    // Un sortiment nou al aceluiași produs păstrează cotele; pozele și codul sunt ale lui.
    if (din) { const p = caProdusClient(await pb.collection(PRODUSE_CLIENTI).getOne(din, o)); return { produs: null, schita: schitaClient({ ...p, nume: `${p.nume} (copie)`.slice(0, 180), cod: '' }) }; }
    const client = comanda ? String((await pb.collection('comenzi').getOne(comanda, { fields: 'client_ref', ...o }).catch(() => null))?.client_ref || '') : ''; return { produs: null, schita: schitaClient({ client }) };
  } : null, [], `${id}:${din}:${comanda}`);
  if (!loading && drept === 'none') return <Pagina titlu="Produsele clienților"><Avertizare>Nu ai acces la bibliotecă. Administratorul o poate deschide pentru rolul tău din Administrare → Drepturi, la Produse standardizate.</Avertizare></Pagina>;
  if (!incarcat || !date) return <Pagina titlu="Produs" inapoi={INAPOI}>{eroare ? <Avertizare ton="red">{eroare}</Avertizare> : <SeIncarca/>}</Pagina>;
  return <FisaProdusClient key={`${id}:${din}`} pornire={date.schita} produs={date.produs} comanda={comanda} mesaj={id === 'nou' ? '' : MESAJ[parametri.get('salvat') || ''] || ''} editabil={drept === 'edit'} inapoi={INAPOI} onCreat={(nou, legat) => router.replace(`/produse-standard/client/${nou}?salvat=${legat || '1'}`)}/>;
}
