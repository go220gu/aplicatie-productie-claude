"use client";
import { useRouter, useSearchParams } from 'next/navigation';
import AlegeSerie, { NumarSerie } from '@/components/comercial/AlegeSerie';
import FormularCerere, { CERERE_GOALA } from '@/components/comercial/FormularCerere';
import { cantitateDin, pozaProdus, usePoateCatalog } from '@/components/estimare/AlegeProduse';
import { Pagina, SeIncarca } from '@/components/ui/Baza';
import { useDate } from '@/hooks/useDate';
import { useSerie } from '@/hooks/useSerie';
import { comercial, trimiteFisiere } from '@/lib/apel';
import pb from '@/lib/pocketbase';
import { caProdusClient, PRODUSE_CLIENTI } from '@/lib/produseClient';
import { asStandardProduct } from '@/lib/standardProductStore';

export default function CerereNoua() {
  const router = useRouter(), serie = useSerie('cereri'), poate = usePoateCatalog(), parametri = useSearchParams(), produs = parametri.get('produs') || '', referinta = parametri.get('referinta') || '', ai = parametri.get('asistent') === '1';
  // Venit din catalog cu „Cerere nouă”: formularul pornește cu produsul ales.
  const { date, eroare, incarcat } = useDate(produs ? async () => { const p = asStandardProduct(await pb.collection('produse_standard').getOne(produs, { requestKey: null })), cantitate = cantitateDin(parametri.get('cantitate') || '') || p.baseQuantity; return { id: p.id, nume: p.name, um: p.unit, cantitate, poza: pozaProdus(p) }; } : null, [], produs);
  const { date: model, eroare: eroareModel, incarcat: modelIncarcat } = useDate(referinta ? async () => caProdusClient(await pb.collection(PRODUSE_CLIENTI).getOne(referinta, { expand: 'client', requestKey: null })) : null, [], referinta), client = model && (model as typeof model & { expand?: { client?: { id: string; nume: string } } }).expand?.client;
  return <Pagina ghid="requestForm" titlu={ai ? 'Cotație AI nouă' : 'Cerere nouă'} subtitlu={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><NumarSerie serie={serie}/><span>{ai ? 'Completezi cererea ca de obicei, iar după salvare se deschide asistentul în Estimare și materiale.' : 'Data și agentul se completează automat.'}</span></span>} inapoi={ai ? { href: '/cotatii-rapide', nume: 'Cotații AI' } : { href: '/cereri', nume: 'Cereri' }}>
    {(produs && !incarcat && !eroare) || (referinta && !modelIncarcat && !eroareModel) ? <SeIncarca/> : <FormularCerere cuImagini cuProduse={poate} initial={date ? { ...CERERE_GOALA, titlu: date.nume, detalii: `${date.nume}: ${date.cantitate.toLocaleString('ro-RO', { maximumFractionDigits: 4 })} ${date.um}`, sursa_pret: 'vanzari', produse: [date] } : model ? { ...CERERE_GOALA, referinte: [model], ...(client ? { client: client.nume, client_ref: client.id, client_nou: false } : {}) } : ai ? { ...CERERE_GOALA, sursa_pret: 'vanzari' } : undefined} eticheta={ai ? 'Continuă cu asistentul' : 'Lansează cererea'} onRenunta={() => router.push(ai ? '/cotatii-rapide' : '/cereri')} onTrimite={async ({ produse, referinte, ...d }, fisiere) => {
      const { id } = await comercial<{ id: string }>('cereri', { ...d, produse: (produse || []).map(p => ({ id: p.id, cantitate: p.cantitate })), referinte: (referinte || []).map(p => p.id), serie_cheie: serie.cheie });
      // Cererea există deja; dacă imaginile nu ajung, pagina ei spune asta și le poți adăuga din nou.
      const rest = fisiere.length ? await trimiteFisiere(`cereri/${id}/fisiere`, fisiere).then(() => '', () => '?imagini=netrimise') : ''; router.push(ai ? `/cereri/${id}?zona=estimare&asistent=1${rest.replace('?', '&')}` : `/cereri/${id}${rest}`); }}/>}
    <AlegeSerie serie={serie}/>
  </Pagina>;
}
