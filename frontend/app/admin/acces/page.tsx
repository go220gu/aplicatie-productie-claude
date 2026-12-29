"use client";
import Link from 'next/link';
import { useAuth } from '@/context/AuthProvider';
import { reportsRequest } from '@/lib/operatorReportsClient';
import { surveysRequest } from '@/lib/surveysClient';
import type { ReportAccess } from '@/lib/operatorReports';
import AccesColegi, { type ListaAcces } from '@/components/admin/AccesColegi';
import PaginaAdmin from '@/components/admin/PaginaAdmin';

const acces = (cere: typeof reportsRequest) => {
  const lista = (r: ReportAccess): ListaAcces => { if (!r.canManage) throw Error('Ai nevoie de drept de administrare pentru a schimba accesul.'); return { users: r.users || [], ids: r.userIds || [], revision: r.revision }; };
  return { citeste: async () => lista(await cere<ReportAccess>('/access?manage=1')), salveaza: async (userIds: string[], l: ListaAcces) => ({ users: l.users, ...(r => ({ ids: r.userIds || [], revision: r.revision }))(await cere<ReportAccess>('/access', { revision: l.revision, userIds })) }) };
}, SEMNALARI = acces(reportsRequest), RELEVEE = acces(surveysRequest);
export default function AccesModule() {
  const { user } = useAuth();
  return <PaginaAdmin numaiAdmin titlu="Semnalări și relevee" subtitlu="Două liste scurte, pe lângă drepturile rolului."><div className="space-y-5" key={user?.id}>
    <AccesColegi titlu="Cine vede semnalările și mențiunile" descriere="Butonul Semnalări din calendar, fotografiile și istoricul, plus închiderea unei semnalări. Contează și pentru administratori. De semnalat poate oricine, la lucrările în care este inclus." {...SEMNALARI}/>
    <AccesColegi titlu="Cine lucrează cu Relevee" descriere={<>Creează relevee noi și vede arhiva. Colegii puși pe un releveu îl văd oricum. <Link href="/relevee" className="font-medium text-indigo-700 underline">Deschide Relevee</Link></>} {...RELEVEE}/>
  </div></PaginaAdmin>;
}
