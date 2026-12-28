"use client";
import { useRouter } from 'next/navigation';
import AlegeSerie, { NumarSerie } from '@/components/comercial/AlegeSerie';
import FormularCerere from '@/components/comercial/FormularCerere';
import { Pagina } from '@/components/ui/Baza';
import { useSerie } from '@/hooks/useSerie';
import { comercial, trimiteFisiere } from '@/lib/apel';

export default function CerereNoua() {
  const router = useRouter(), serie = useSerie('cereri');
  return <Pagina titlu="Cerere nouă" subtitlu={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><NumarSerie serie={serie}/><span>Data și agentul se completează automat.</span></span>} inapoi={{ href: '/cereri', nume: 'Cereri' }}>
    <FormularCerere cuImagini eticheta="Lansează cererea" onRenunta={() => router.push('/cereri')} onTrimite={async (d, fisiere) => {
      const { id } = await comercial<{ id: string }>('cereri', { ...d, serie_cheie: serie.cheie });
      // Cererea există deja; dacă imaginile nu ajung, pagina ei spune asta și le poți adăuga din nou.
      const rest = fisiere.length ? await trimiteFisiere(`cereri/${id}/fisiere`, fisiere).then(() => '', () => '?imagini=netrimise') : ''; router.push(`/cereri/${id}${rest}`); }}/>
    <AlegeSerie serie={serie}/>
  </Pagina>;
}
