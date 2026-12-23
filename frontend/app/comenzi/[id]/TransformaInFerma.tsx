"use client";
import { useState } from "react";
import pb from "@/lib/pocketbase";

export default function TransformaInFerma({ comandaId, numeVechi, client, titlu, onSuccess }: { comandaId: string; numeVechi: string; client: string; titlu: string; onSuccess?: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [ibee, setIbee] = useState("");
  const [loading, setLoading] = useState(false);

  const handleTransform = async () => {
    if (loading) return;
    if (!ibee.trim()) return alert("Introdu codul IBEE!");
    setLoading(true);
    const numeNou = `${ibee.trim()}_${client}_${titlu}`.replace(/[^a-z0-9]/gi, '_');

    try {
        const today = new Date().toISOString().split('T')[0];
        
        // Luam curs BNR
        let cursAzi = 4.97;
        try {
            const cursRes = await fetch('/api/curs');
            const cursData = await cursRes.json();
            if(cursData.curs) cursAzi = cursData.curs;
        } catch {}

        await pb.collection('comenzi').update(comandaId, {
            ibee_id: ibee.trim(),
            este_ferma: true,
            curs_la_data_comenzii: cursAzi,
            data_start: new Date(today).toISOString(), // Reset start la azi
            termen_limita: null // Reset deadline (userul trebuie sa il seteze din nou)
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
          warning = " Redenumirea folderului nu a fost confirmată. Verifică în Drive înainte de a continua.";
        }
        setShowModal(false);
        alert("Comanda a devenit fermă. Setează noul termen limită." + warning);
        if (onSuccess) onSuccess();

    } catch (e) { alert("Eroare: " + (e instanceof Error ? e.message : String(e))); }
    finally { setLoading(false); }
  };

  return (
    <>
      <button onClick={() => setShowModal(true)} className="bg-orange-500 text-white px-4 py-2 rounded shadow hover:bg-orange-600 transition flex items-center gap-2">📑 Transformă în Comandă Fermă</button>
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-in fade-in zoom-in duration-100">
            <div className="bg-white p-6 rounded-lg shadow-xl w-96">
                <h3 className="font-bold text-lg mb-4">Confirmare Comandă</h3>
                <label className="block text-sm font-bold text-slate-500 mb-1">Cod IBEE</label>
                <input autoFocus className="w-full border p-2 rounded mb-4" placeholder="ex: 10234" value={ibee} onChange={e => setIbee(e.target.value)} />
                <div className="flex justify-end gap-2">
                    <button onClick={() => setShowModal(false)} className="px-4 py-2 text-slate-500">Anulează</button>
                    <button onClick={handleTransform} disabled={loading} className="bg-blue-600 text-white px-4 py-2 rounded">{loading ? '...' : 'Salvează'}</button>
                </div>
            </div>
        </div>
      )}
    </>
  );
}
