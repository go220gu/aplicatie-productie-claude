"use client";
import { lazy, Suspense, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { problemeNoi, type WorkflowIssue } from '@/lib/workflowIssues';
import { Buton, Dialog, SeIncarca } from '@/components/ui/Baza';

const Lista = lazy(() => import('@/components/WorkflowIssuesWorkspace'));
/** Butonul arată câte probleme deschise au apărut sau s-au schimbat de când utilizatorul a deschis ultima dată fereastra. */
export default function Probleme({ onVazut }: { onVazut: (cand: string) => Promise<unknown> }) {
  const { user } = useAuth(), id = user?.id as string | undefined, vazute = String((user?.preferinte as { probleme_vazute?: string } | undefined)?.probleme_vazute || ''), [deschis, setDeschis] = useState(false);
  const { date } = useDate(async () => id ? pb.collection('workflow_issues').getFullList<Pick<WorkflowIssue, 'history' | 'reporter' | 'state' | 'created'>>({ filter: 'state!="resolved"', fields: 'reporter,state,history,created', requestKey: null }).catch(() => []) : [], ['workflow_issues'], id, 60_000);
  const noi = deschis ? 0 : problemeNoi(date || [], id || '', vazute), nume = noi ? `Probleme și blocaje, ${noi === 1 ? 'una nouă' : `${noi} noi`}` : 'Probleme și blocaje';
  const inchide = () => { if (!allowAppNavigation()) return; setDeschis(false); void onVazut(new Date().toISOString()); };
  return <><span className="relative inline-flex"><Buton icon={TriangleAlert} aria-label={nume} onClick={() => setDeschis(true)}>Probleme și blocaje</Buton>
    {noi > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-semibold tabular-nums text-white ring-2 ring-slate-50">{noi > 99 ? '99+' : noi}</span>}</span>
    {deschis && <Dialog lat="mare" titlu="Probleme și blocaje" descriere="Orice coleg poate semnala o problemă; cine o preia răspunde de ea până la rezolvare." onInchide={inchide}><Suspense fallback={<SeIncarca/>}><Lista inFereastra/></Suspense></Dialog>}</>;
}
