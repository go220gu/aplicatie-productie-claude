"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import pb from "@/lib/pocketbase";

type MaterialFormat = { id: string; nume: string; stoc: number };
type Material = {
  id: string; nume: string; pret_unitar: number; moneda: string; unitate_masura: string;
  expand?: { formate_via_material_id?: MaterialFormat[] };
};
type MaterialLine = {
  id: string; cantitate: number;
  expand?: { material_id?: Material; format_id?: MaterialFormat };
};
type Requirement = MaterialLine & { cost_estimat: number };

export default function ManagerMateriale({ comandaId }: { comandaId: string }) {
  return <OrderMaterials key={comandaId} comandaId={comandaId} />;
}

function OrderMaterials({ comandaId }: { comandaId: string }) {
  // Date incarcate
  const [necesar, setNecesar] = useState<Requirement[]>([]);
  const [consum, setConsum] = useState<MaterialLine[]>([]);
  const [materiale, setMateriale] = useState<Material[]>([]);
  
  // State pentru Formulare
  const [selectedMat, setSelectedMat] = useState("");
  const [cantitate, setCantitate] = useState("");
  
  // State pentru Consum (Format vs Vrac)
  const [selectedFormat, setSelectedFormat] = useState(""); // Daca alege un format specific

  const request = useRef(0);
  const invalidate = useCallback(() => { request.current++; }, []);
  const loadData = useCallback(() => {
    const id = ++request.current;
    return Promise.all([
      pb.collection('necesar_materiale').getList<Requirement>(1, 100, { filter: `comanda_id="${comandaId}"`, expand: 'material_id' }),
      pb.collection('consum_materiale').getList<MaterialLine>(1, 100, { filter: `comanda_id="${comandaId}"`, expand: 'material_id,format_id' }),
      pb.collection('materiale').getFullList<Material>({ sort: 'nume', expand: 'formate_via_material_id' })
    ]).then(([nec, con, mat]) => {
      if (id !== request.current) return;
      setNecesar(nec.items);
      setConsum(con.items);
      setMateriale(mat);
    }).catch(console.error);
  }, [comandaId]);

  useEffect(() => {
    loadData();
    return invalidate;
  }, [loadData, invalidate]);

  // --- LOGICA ADAUGARE NECESAR (Planificare) ---
  const adaugaNecesar = async () => {
    if (!selectedMat || !cantitate) return;
    
    // Calculam costul estimat
    const mat = materiale.find(m => m.id === selectedMat);
    const cost = mat ? (mat.pret_unitar * parseFloat(cantitate)) : 0;

    await pb.collection('necesar_materiale').create({
      comanda_id: comandaId,
      material_id: selectedMat,
      cantitate: parseFloat(cantitate),
      cost_estimat: cost
    });
    
    setCantitate("");
    loadData();
  };

  // --- LOGICA ADAUGARE CONSUM (Scadere din Stoc) ---
  const adaugaConsum = async () => {
    if (!selectedMat || !cantitate) return;
    
    const qty = parseFloat(cantitate);
    const mat = materiale.find(m => m.id === selectedMat);
    if (!mat || selectedFormat && !mat.expand?.formate_via_material_id?.some((format: {id:string}) => format.id === selectedFormat)) {
      alert('Materialul sau formatul selectat nu mai este disponibil. Realege sursa de stoc.');
      return;
    }

    try {
      // 1. Inregistram consumul pe comanda
      await pb.collection('consum_materiale').create({
        comanda_id: comandaId,
        material_id: selectedMat,
        cantitate: qty,
        format_id: selectedFormat || null
      });

      // 2. SCADEM DIN STOCUL REAL (Magazie)
      if (selectedFormat) {
        // Scadem din stocul formatului (Unitati intregi)
        await pb.collection('formate').update(selectedFormat, { 'stoc+': -qty });
      } else {
        // Scadem din stocul vrac (Resturi)
        await pb.collection('materiale').update(selectedMat, { 'stoc_curent+': -qty });
      }

      alert("Consum înregistrat! Stocul a fost actualizat.");
      setCantitate(""); setSelectedFormat("");
      loadData();

    } catch (e) {
      alert("Eroare la scădere stoc: " + e);
    }
  };

  // Functie helper: Gaseste formatele materialului selectat
  const getFormateMaterial = () => {
    const mat = materiale.find(m => m.id === selectedMat);
    return mat?.expand?.formate_via_material_id || [];
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
      
      {/* --- COLOANA STANGA: NECESAR (Planificare) --- */}
      <div className="bg-white p-4 rounded shadow border border-slate-200">
        <h3 className="font-bold text-slate-700 border-b pb-2 mb-4">📋 Necesar Estimativ</h3>
        
        {/* Lista Necesar */}
        <div className="mb-4 space-y-2">
          {necesar.map(item => (
            <div key={item.id} className="flex justify-between text-sm bg-slate-50 p-2 rounded">
              <span>{item.expand?.material_id?.nume}</span>
              <span className="font-mono">
                {item.cantitate} {item.expand?.material_id?.unitate_masura} 
                <span className="text-slate-400 mx-1">|</span> 
                {item.cost_estimat.toFixed(2)} {item.expand?.material_id?.moneda}
              </span>
            </div>
          ))}
          {necesar.length === 0 && <p className="text-slate-400 text-xs italic">Nimic planificat.</p>}
        </div>

        {/* Formular Adaugare Necesar */}
        <div className="bg-slate-100 p-3 rounded">
          <p className="text-xs font-bold text-slate-500 mb-2 uppercase">Adaugă Necesar</p>
          <div className="flex flex-col gap-2">
            <select 
              className="w-full p-1 border rounded text-sm"
              value={selectedMat}
              onChange={e => setSelectedMat(e.target.value)}
            >
              <option value="">Alege Material...</option>
              {materiale.map(m => (
                <option key={m.id} value={m.id}>{m.nume} ({m.pret_unitar} {m.moneda})</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input 
                type="number" 
                placeholder="Cantitate" 
                className="w-full p-1 border rounded text-sm"
                value={cantitate}
                onChange={e => setCantitate(e.target.value)}
              />
              <button 
                onClick={adaugaNecesar}
                className="bg-blue-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-blue-700"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* --- COLOANA DREAPTA: CONSUM (Executie) --- */}
      <div className="bg-white p-4 rounded shadow border border-red-100">
        <h3 className="font-bold text-slate-700 border-b pb-2 mb-4 flex justify-between">
          ✂️ Consum Real
          <span className="text-xs bg-red-100 text-red-600 px-2 py-1 rounded">Scade din Stoc!</span>
        </h3>

        {/* Lista Consum */}
        <div className="mb-4 space-y-2">
          {consum.map(item => (
            <div key={item.id} className="flex justify-between text-sm bg-red-50 p-2 rounded border border-red-100">
              <div className="flex flex-col">
                <span className="font-bold text-slate-700">{item.expand?.material_id?.nume}</span>
                {item.expand?.format_id && (
                  <span className="text-xs text-slate-500">Format: {item.expand.format_id.nume}</span>
                )}
              </div>
              <span className="font-mono font-bold text-red-700">
                -{item.cantitate} {item.expand?.format_id ? 'buc' : item.expand?.material_id?.unitate_masura}
              </span>
            </div>
          ))}
          {consum.length === 0 && <p className="text-slate-400 text-xs italic">Nimic consumat încă.</p>}
        </div>

        {/* Formular Adaugare Consum */}
        <div className="bg-slate-100 p-3 rounded">
          <p className="text-xs font-bold text-slate-500 mb-2 uppercase">Înregistrează Consum</p>
          <div className="flex flex-col gap-2">
            <select 
              className="w-full p-1 border rounded text-sm"
              value={selectedMat}
              onChange={e => { setSelectedMat(e.target.value); setSelectedFormat(""); }}
            >
              <option value="">Ce ai consumat?</option>
              {materiale.map(m => (
                <option key={m.id} value={m.id}>{m.nume}</option>
              ))}
            </select>
            
            {/* Daca materialul are formate, il intrebam daca a consumat un format anume */}
            {selectedMat && getFormateMaterial().length > 0 && (
               <select 
                 className="w-full p-1 border rounded text-sm bg-yellow-50 border-yellow-200"
                 value={selectedFormat}
                 onChange={e => setSelectedFormat(e.target.value)}
               >
                 <option value="">-- Din Vrac / Resturi --</option>
                 {getFormateMaterial().map(f => (
                   <option key={f.id} value={f.id}>{f.nume} (Stoc: {f.stoc} buc)</option>
                 ))}
               </select>
            )}

            <div className="flex gap-2">
              <input 
                type="number" 
                placeholder={selectedFormat ? "Nr. Bucăți" : "Cantitate (mp/ml)"}
                className="w-full p-1 border rounded text-sm"
                value={cantitate}
                onChange={e => setCantitate(e.target.value)}
              />
              <button 
                onClick={adaugaConsum}
                className="bg-red-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-red-700"
              >
                SCADE
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
