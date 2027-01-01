import type { Extra } from '@/lib/campanii/teren';

/** Informațiile proprii, sub datele obișnuite ale locației. */
const Extras = ({ extra, className = 'text-sm' }: { extra: readonly Extra[]; className?: string }) => extra.length > 0 && <dl translate="no" className={`space-y-0.5 text-slate-700 ${className}`}>{extra.map(x => <div key={x.nume}><dt className="inline text-slate-500">{x.nume}:</dt> <dd className="inline break-words font-medium">{x.valoare}</dd></div>)}</dl>;
export default Extras;
