"use client";
import { EscapeInchide } from '@/hooks/useEscape';
import { useState } from "react";
import pb from "@/lib/pocketbase";
import { apel } from "@/lib/apel";

export default function TransformaInFerma({ comandaId, numar, numeVechi, client, titlu, onSuccess }: { comandaId: string; numar: string; numeVechi: string; client: string; titlu: string; onSuccess?: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleTransform = async () => {
    if (loading) return;
    setLoading(true);
    const numeNou = `${numar || comandaId}_${client}_${titlu}`.replace(/[^a-z0-9]/gi, '_');

    try {
        const today = new Date().toISOString().split('T')[0];
        
        // Fără curs disponibil câmpul rămâne gol și se completează la ofertare.
        const curs = await apel<{ rate: number }>('/api/curs').then(r => r.rate).catch(() => 0);

        await pb.collection('comenzi').update(comandaId, {
            este_ferma: true,
            ...(curs ? { curs_la_data_comenzii: curs } : {}),
            data_start: new Date(today).toISOString(),
        });

        const formData = new FormData();
        formData.set('action','make_firm');
        formData.set('orderId',comandaId);
        formData.set('oldName',numeVechi);
        formData.set('newName',numeNou);
        let warning = "";
        try {
          const result = await fetch('/api/nas', { method:'POST', headers:{ Authorization:'Bearer ' + pb.authStore.token }, body:formData });
          if (!result.ok || !(await result.json()).ok) throw new Error();
        } catch {
          warning = " Redenumirea folderului nu a fost confirmată. Verifică dosarul de fișiere.";
        }
        setShowModal(false);
        if (warning) alert("Comanda a devenit fermă." + warning);
        if (onSuccess) onSuccess();

    } catch (e) { alert("Eroare: " + (e instanceof Error ? e.message : String(e))); }
    finally { setLoading(false); }
  };

  return (
    <>
      <button onClick={() => setShowModal(true)} className="bg-orange-500 text-white px-4 py-2 rounded shadow hover:bg-orange-600 transition flex items-center gap-2">Transformă în Comandă Fermă</button>
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-in fade-in zoom-in duration-100">
            <div role="dialog" aria-modal="true" aria-label="Comandă fermă" className="bg-white p-6 rounded-lg shadow-xl w-96">
                <EscapeInchide inchide={() => { if (!loading) setShowModal(false); }}/>
                <h3 className="font-bold text-lg mb-4">Comandă fermă</h3>
                <p className="mb-4 text-sm text-slate-600">Cotația {numar} devine comandă fermă, cu același număr.</p>
                <div className="flex justify-end gap-2">
                    <button onClick={() => setShowModal(false)} className="px-4 py-2 text-slate-500">Anulează</button>
                    <button onClick={handleTransform} disabled={loading} className="bg-indigo-600 text-white px-4 py-2 rounded">{loading ? '...' : 'Transformă'}</button>
                </div>
            </div>
        </div>
      )}
    </>
  );
}
