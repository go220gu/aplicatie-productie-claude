import type { PlanColi as Plan } from '@/lib/asistent/propunere';

const CULORI = ['#c7d2fe', '#bae6fd', '#bbf7d0', '#fde68a', '#fecaca', '#ddd6fe', '#fed7aa', '#a5f3fc'];
/** Cum stau piesele pe coli. Colile identice apar o singură dată, cu numărul lor. */
export default function PlanColi({ plan, nume }: { plan: Plan; nume: string }) {
  const desenate = plan.planuri.reduce((s, p) => s + p.ori, 0);
  return <div className="space-y-2"><p className="text-xs text-slate-600">{plan.piese} piese pe {plan.coli} {plan.coli === 1 ? 'coală' : 'coli'} de {plan.latime} × {plan.inaltime} mm, {plan.utilizare.toLocaleString('ro-RO')}% din suprafață folosită{plan.rezerva ? `, cu rezerva de ${plan.rezerva}% inclusă` : ''}. Este un calcul rapid; programul de debitare poate găsi o așezare mai bună.</p>
    <div className="flex flex-wrap gap-3">{plan.planuri.map((p, i) => <figure key={i} className="w-64 max-w-full"><svg role="img" aria-label={`Încadrarea ${i + 1} pentru ${nume}: ${p.locuri.length} piese`} viewBox={`0 0 ${plan.latime} ${plan.inaltime}`} className="w-full border border-slate-300 bg-white">{p.locuri.map((l, j) => <rect key={j} x={l.x} y={l.y} width={l.l} height={l.h} fill={CULORI[l.p % CULORI.length]} stroke="#475569" strokeWidth={plan.latime / 600}/>)}</svg><figcaption className="mt-1 text-xs text-slate-500">{p.ori > 1 ? `${p.ori} coli la fel, câte ${p.locuri.length} piese` : `1 coală, ${p.locuri.length} piese`}</figcaption></figure>)}</div>
    {plan.numePiese.length > 1 && <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">{plan.numePiese.map((n, i) => <li key={i} className="flex items-center gap-1.5"><span className="h-3 w-3 border border-slate-500" style={{ background: CULORI[i % CULORI.length] }}/>{n}</li>)}</ul>}
    {desenate < plan.coli && <p className="text-xs text-slate-500">Sunt desenate primele {plan.planuri.length} așezări diferite.</p>}
  </div>;
}
