"use client";
import { useRouter } from 'next/navigation';
import FormularCerere from '@/components/comercial/FormularCerere';
import { Pagina } from '@/components/ui/Baza';
import { comercial } from '@/lib/apel';

export default function CerereNoua() {
  const router = useRouter();
  return <Pagina titlu="Cerere nouă" subtitlu="Data și agentul se completează automat." inapoi={{ href: '/cereri', nume: 'Cereri' }}>
    <FormularCerere eticheta="Lansează cererea" onRenunta={() => router.push('/cereri')} onTrimite={async d => { const { id } = await comercial<{ id: string }>('cereri', d); router.push(`/cereri/${id}`); }}/>
  </Pagina>;
}
