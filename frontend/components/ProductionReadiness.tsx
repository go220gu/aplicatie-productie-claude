"use client";
import { MaterialAvailabilityPanel } from '@/components/MaterialAvailability';
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { emptyReadinessEvidence, loadReadinessEvidence, machineProblemKeys, type ReadinessEvidence } from '@/lib/productionReadiness';
import type { OrderSheetSection } from '@/components/OrderSheetTabs';
import ProductionConfirmations from '@/components/ProductionConfirmations';
import { ProductionRevisionHistory } from '@/components/ProductionRevisionCenter';

type Props = {
  orderId: string; active: boolean; draft: boolean; locale: string;
  productionPath: string; printPath: string; description: string; articleCount: number;
  flux: Record<string, string>; plans: unknown; onSection: (section: OrderSheetSection) => void;
};
const fluxLabels = [['aprobare_grafica', 'Client Service', 'Client Service'], ['proiectare', 'Proiectare', 'Design'], ['dtp', 'DTP', 'DTP'], ['aprovizionare', 'Aprovizionare', 'Procurement']] as const;
const linkClass = 'text-xs font-semibold text-indigo-700 hover:underline';
function Card({ title, children }: { title: string; children: ReactNode }) {
  return <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 p-3"><h3 className="mb-1.5 text-xs font-semibold text-slate-800">{title}</h3><div className="space-y-1.5 text-xs leading-relaxed text-slate-600">{children}</div></div>;
}

function ProductionReadinessContent(props: Props) {
  const { orderId, active, locale } = props;
  const tr = (ro: string, en: string) => locale === 'en' ? en : ro;
  const [state, setState] = useState<{ orderId: string; evidence: ReadinessEvidence }>({ orderId, evidence: emptyReadinessEvidence() });
  const [loading, setLoading] = useState(false);
  const [confirmationRefresh, setConfirmationRefresh] = useState(0);
  const reload = useRef<() => void>(() => {});
  useEffect(() => {
    if (!active || orderId === 'noua') return;
    let alive = true, generation = 0;
    const refresh = async () => {
      const request = ++generation; setLoading(true);
      const evidence = await loadReadinessEvidence(pb, orderId);
      if (alive && request === generation) { setState({ orderId, evidence }); setLoading(false); }
    };
    reload.current = () => void refresh(); void refresh();
    let debounce: ReturnType<typeof setTimeout>;
    const changed = () => { clearTimeout(debounce); debounce = setTimeout(() => void refresh(), 250); };
    const subscriptions = ['comenzi', 'estimari_articole', 'estimari', 'workflow_issues'].map(collection => pb.collection(collection).subscribe(collection === 'comenzi' ? orderId : '*', changed).catch(() => null));
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 60000);
    const focus = () => { if (document.visibilityState === 'visible') changed(); };
    window.addEventListener('focus', focus);
    return () => { alive = false; clearTimeout(debounce); window.clearInterval(timer); window.removeEventListener('focus', focus); subscriptions.forEach(subscription => { void subscription.then(unsubscribe => unsubscribe?.()); }); reload.current = () => {}; };
  }, [active, orderId]);
  if (orderId === 'noua') return <section aria-label="Pregătire producție" className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="text-sm font-semibold">{tr('Pregătire producție', 'Production readiness')}</h2><p className="mt-1 text-xs text-slate-500">{tr('Salvează comanda pentru a verifica materialele și problemele asociate.', 'Save the order to check materials and associated issues.')}</p></section>;
  const evidence = state.orderId === orderId ? state.evidence : emptyReadinessEvidence();
  const signals = machineProblemKeys(props.plans);
  const untracked = signals.filter(key => !evidence.issues?.some(issue => issue.source_collection === 'comenzi' && issue.source_record === orderId && issue.source_key === key));
  const problemCount = (evidence.issues?.length || 0) + untracked.length;
  const error = Object.values(evidence.errors).join(' ');
  const pending = loading || state.orderId !== orderId;
  const estimatesHref = `/comenzi/${encodeURIComponent(orderId)}/estimari`;
  return <section aria-label="Pregătire producție" aria-busy={pending} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 md:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-800">{tr('Pregătire producție', 'Production readiness')}</h2><div className="flex items-center gap-2">
      <span role="status" className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${problemCount ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{pending ? tr('Se verifică…', 'Checking…') : problemCount ? `${problemCount} ${tr('probleme / semnale active', 'active issues / signals')}` : tr('Verifică înainte de lansare', 'Review before release')}</span>
      <button type="button" aria-label={tr('Reverifică pregătirea producției', 'Refresh production readiness')} disabled={loading} onClick={() => { reload.current(); setConfirmationRefresh(value => value + 1); }} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /></button>
    </div></div>
    {props.draft && <p className="text-xs text-amber-700">{tr('Fișierele, detaliile și fluxul includ modificările din formular care nu au fost încă salvate.', 'Files, details and workflow include unsaved form changes.')}</p>}
    {error && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{error} {tr('Apasă reverificare pentru a reîncerca.', 'Refresh to retry.')}</p>}
    <ProductionConfirmations orderId={orderId} active={active} draft={props.draft} locale={locale} refreshKey={confirmationRefresh} />
    <MaterialAvailabilityPanel orderId={orderId} active={active} refreshKey={confirmationRefresh}/>
    <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <Card title={tr('Fișiere de producție', 'Production files')}>
        <p>{tr('Prelucrare', 'Processing')}: <span className={props.productionPath.trim() ? 'text-slate-800' : 'text-amber-700'}>{props.productionPath.trim() ? tr('cale completată', 'path provided') : tr('cale necompletată', 'path missing')}</span></p>
        <p>{tr('Print', 'Print')}: <span className={props.printPath.trim() ? 'text-slate-800' : 'text-amber-700'}>{props.printPath.trim() ? tr('cale completată', 'path provided') : tr('cale necompletată', 'path missing')}</span></p>
        <p className="text-[11px] text-slate-500">{tr('O cale completată necesită verificarea conținutului de către echipă.', 'The team should verify the contents at the provided path.')}</p>
        <button type="button" className={linkClass} onClick={() => props.onSection('fisiere')}>{tr('Verifică fișierele →', 'Check files →')}</button>
      </Card>
      <Card title={tr('Consumuri și materiale', 'Consumption and materials')}>
        {!evidence.estimates ? <p>{tr('Consumuri: neverificate', 'Consumption: not checked')}</p> : <>
          <p>{tr('Articole cu variantă selectată', 'Items with a selected version')}: {evidence.estimates.selectedArticles}/{evidence.estimates.articles}</p>
          <p>{evidence.estimates.materials} {tr('poziții materiale', 'material rows')} · {evidence.estimates.packaging} {tr('ambalare', 'packaging rows')}</p>
          {!!evidence.estimates.incomplete && <p className="text-amber-700">{evidence.estimates.incomplete} {tr('poziții fără denumire sau cantitate validă', 'rows missing a name or valid quantity')}</p>}
          {!!evidence.estimates.ambiguous && <p className="text-rose-700">{evidence.estimates.ambiguous} {tr('articole cu mai multe variante selectate', 'items with conflicting selected versions')}</p>}
        </>}
        {!evidence.supplies ? <p>{tr('Necesar: neverificat', 'Requirements: not checked')}</p> : evidence.supplies.total ? <>
          <p>{tr('Necesar declarat', 'Declared requirements')}: {evidence.supplies.stock}/{evidence.supplies.total} {tr('poziții marcate în stoc', 'rows marked in stock')}</p>
          <p className={evidence.supplies.ordered || evidence.supplies.unplaced ? 'text-amber-700' : ''}>{evidence.supplies.ordered} {tr('comandate', 'ordered')} · {evidence.supplies.unplaced} {tr('necomandate / de verificat', 'not ordered / to review')}</p>
          {!!evidence.supplies.incomplete && <p className="text-amber-700">{evidence.supplies.incomplete} {tr('poziții incomplete în necesar', 'incomplete requirement rows')}</p>}
        </> : <p>{tr('Necesar de aprovizionare necompletat', 'No procurement requirements entered')}</p>}
        <Link href={estimatesHref} onClick={event => { if (!allowAppNavigation()) event.preventDefault(); }} className={linkClass}>{tr('Consumuri →', 'Consumption →')}</Link>{' · '}<Link href={`${estimatesHref}?tab=aprovizionare`} onClick={event => { if (!allowAppNavigation()) event.preventDefault(); }} className={linkClass}>{tr('Aprovizionare →', 'Procurement →')}</Link>
      </Card>
      <Card title={tr('Detalii și flux', 'Details and workflow')}>
        <p>{props.articleCount} {tr('articole în fișa comenzii', 'items on the order')}</p>
        <p className={props.description.trim() ? '' : 'text-amber-700'}>{props.description.trim() ? tr('Detalii completate', 'Details provided') : tr('Detalii necompletate', 'Details missing')}</p>
        <p>{fluxLabels.filter(([key]) => props.flux[key] === 'terminat').length}/4 {tr('etape declarate terminate', 'stages marked complete')}</p>
        {fluxLabels.filter(([key]) => props.flux[key] === 'oprit').map(([key, ro, en]) => <p key={key} className="font-medium text-rose-700">{tr(ro, en)}: {tr('oprit', 'stopped')}</p>)}
        <button type="button" className={linkClass} onClick={() => props.onSection('general')}>{tr('Detalii →', 'Details →')}</button>{' · '}<button type="button" className={linkClass} onClick={() => document.getElementById('production-workflow-controls')?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>{tr('Actualizează fluxul ↓', 'Update workflow ↓')}</button>
      </Card>
      <Card title={tr('Probleme și blocaje', 'Issues and blockers')}>
        {evidence.issues === null ? <p>{tr('Probleme asociate: neverificate', 'Associated issues: not checked')}</p> : evidence.issues.length ? <ul className="space-y-1">{evidence.issues.slice(0, 3).map(issue => <li key={issue.id}><Link className="break-words text-rose-700 hover:underline" href={`/probleme?issue=${encodeURIComponent(issue.id)}`} onClick={event => { if (!allowAppNavigation()) event.preventDefault(); }}>{issue.title}</Link></li>)}{evidence.issues.length > 3 && <li>{tr('Alte probleme active', 'Other active issues')}: {evidence.issues.length - 3}</li>}</ul> : <p>{tr('Nicio problemă activă asociată', 'No associated active issues')}</p>}
        {!!untracked.length && <p className="break-words text-rose-700">{tr('Semnale pe departamente', 'Department signals')}: {untracked.join(', ')}</p>}
        <Link href="/probleme" className={linkClass} onClick={event => { if (!allowAppNavigation()) event.preventDefault(); }}>{tr('Deschide problemele →', 'Open issues →')}</Link>
      </Card>
    </div>
    <ProductionRevisionHistory key={orderId} orderId={orderId} active={active} />
    <p className="text-[11px] leading-relaxed text-slate-500">{tr('Rezumat din informațiile declarate. Echipa responsabilă verifică versiunea fișierelor, necesitatea etapelor și disponibilitatea efectivă a materialelor înainte de lansare.', 'Summary of declared information. The responsible team verifies file versions, required stages and actual material availability before release.')}</p>
  </section>;
}

export default function ProductionReadiness(props: ComponentProps<typeof ProductionReadinessContent>) {
  return <FeatureGate id="productionReadiness"><ProductionReadinessContent {...props} /></FeatureGate>;
}
