"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { exportQuoteRules, importQuoteRules, type QuickQuoteRules } from '@/lib/quickQuoteRules';

export default function QuickQuoteRuleTransfer({ rules, onImport, userId, followUserId, onFollow }: { rules: QuickQuoteRules; onImport: (rules: QuickQuoteRules) => void; userId?: string; followUserId: string | null; onFollow?: (id: string | null) => Promise<QuickQuoteRules> }) {
  const [users, setUsers] = useState<{ id: string; name: string }[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (userId) void pb.collection('users').getFullList({ fields: 'id,name,nume_complet', sort: 'nume_complet', requestKey: null }).then(items => { if (active) setUsers(items.filter(user => user.id !== userId).map(user => ({ id: user.id, name: user.nume_complet || user.name || user.id }))); }).catch(() => { if (active) setError('Lista utilizatorilor nu a putut fi încărcată.'); });
    return () => { active = false; };
  }, [userId]);
  return <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-2 text-xs">
    <div className="flex flex-wrap items-center gap-2"><button type="button" className="rounded border bg-white px-2 py-1" onClick={() => { const url = URL.createObjectURL(new Blob([exportQuoteRules(rules)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'reguli-cotatii.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Exportă reguli</button>
      <label className={`cursor-pointer rounded border bg-white px-2 py-1 ${followUserId ? 'opacity-40' : ''}`}>Importă reguli<input type="file" accept="application/json,.json" className="sr-only" disabled={!!followUserId || busy} onChange={async event => { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; try { if (file.size > 100000) throw new Error('Fișierul depășește 100 KB.'); const next = importQuoteRules(await file.text()); if (confirm('Înlocuiești regulile din această fereastră cu cele importate? Apasă apoi Salvează regulile pentru publicare.')) { onImport({ ...next, categories: next.categories?.map(c => ({ ...c, collapsed: true })) }); setError(''); } } catch (error) { setError(error instanceof Error ? error.message : 'Import eșuat.'); } }} /></label></div>
    {onFollow && <label className="flex flex-wrap items-center gap-2">Preluare automată de la<select aria-label="Sincronizează regulile cu utilizatorul" value={followUserId || ''} disabled={busy} className="min-w-0 max-w-full rounded border bg-white px-2 py-1" onChange={async event => { const id = event.target.value || null; setBusy(true); try { onImport(await onFollow(id)); setError(''); } catch (error) { setError(error instanceof Error ? error.message : 'Sincronizare eșuată.'); } finally { setBusy(false); } }}><option value="">Regulile mele — fără sincronizare</option>{followUserId && !users.some(u => u.id === followUserId) && <option value={followUserId}>{followUserId}</option>}{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
    <p className="text-[10px] text-slate-500">{followUserId ? 'Regulile sunt preluate la revenirea în pagină și la fiecare 30 secunde. Deconectarea păstrează ultima versiune preluată.' : 'Salvează regulile pentru a le face disponibile colegilor. Importul și exportul includ categoriile și bifele.'}</p>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
  </div>;
}
