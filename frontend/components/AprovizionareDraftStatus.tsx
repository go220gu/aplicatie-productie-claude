"use client";
import SaveFeedback from '@/components/ui/SaveFeedback';
import AprovizionareConflictDialog from '@/components/AprovizionareConflictDialog';
import type { ProcurementConflictData } from '@/lib/aprovizionareMerge';
import type { AprovRow } from '@/app/comenzi/[id]/estimari/TabAprovizionare';
export default function AprovizionareDraftStatus({ dirty, saving, error, externalChange, savedAt = null, message = '', clearMessage, conflict, compareRemote, resolveConflict, closeConflict }: { dirty: boolean; saving: boolean; error: string; externalChange: boolean; savedAt?: string | null; message?: string; clearMessage?: () => void; conflict?: ProcurementConflictData | null; compareRemote?: () => void; resolveConflict?: (rows: AprovRow[]) => void; closeConflict?: () => void }) {
  return <div className="space-y-1 px-3 py-2 text-xs" aria-live="polite" aria-label="Salvare listă materiale">
    <div className="flex items-start gap-2"><span className="shrink-0 text-slate-500">Listă materiale:</span><div className="min-w-0 flex-1"><SaveFeedback dirty={dirty} saving={saving} error={error ? `Modificările rămân în formular; poți reîncerca. ${error}` : ''} savedAt={savedAt} message={dirty ? message : ''} onDismiss={clearMessage} /></div></div>
    {dirty && !saving && !error && <p className="text-slate-500">Apasă „Salvează modificări” când ai terminat.</p>}
    {externalChange && <p className="text-amber-800">Un coleg a actualizat lista. Modificările tale sunt păstrate; salvarea verifică diferențele înainte de a scrie. {compareRemote && <button type="button" disabled={saving} onClick={compareRemote} className="font-semibold underline">Compară variantele</button>}</p>}
    {conflict && resolveConflict && closeConflict && <AprovizionareConflictDialog key={JSON.stringify(conflict)} conflict={conflict} onApply={resolveConflict} onClose={closeConflict}/>}
  </div>;
}
