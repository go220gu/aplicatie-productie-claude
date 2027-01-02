"use client";
import { Image as ImageIcon, RefreshCw } from 'lucide-react';
import PreviewImage from 'next/image';
import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

import pb from '@/lib/pocketbase';
import jsPDF from '@/lib/limba/jspdf';
import autoTable from '@/lib/limba/autotable';
import { appendReferintaUploadFields } from '@/lib/referinteVizualeFiles';

// --- TIPURI DE DATE ---

type Material = {
  id?: string;
  denumire: string;
  format: string;
  cantitate: number;
  pret_unitar: number;
  tip_lista: 'necesar' | 'consum';
  comandat?: boolean; 
};

type ItemLucrare = {
  id?: string;
  nume: string;
  tiraj: number;
  info: string;
  materiale_necesar: Material[]; 
  materiale_consum: Material[];  
};

type FormatDB = {
    id: string;
    nume: string; 
    factor_conversie: number; 
};

type MaterialDB = {
    id: string;
    nume: string;
    pret_unitar: number;
    moneda: string;
    expand?: {
        formate_suportate?: FormatDB[];
    }
};

type Simulare = {
    id: string;
    url: string;
    created: string;
};

export default function PaginaNecesar() {
  const router = useRouter();
  const params = useParams();
  const comandaId = params.id as string;
  
  const [comanda, setComanda] = useState<{client: string; titlu: string; ibee_id?: string; numar?: string} | null>(null);
  
  // State-uri pentru Curs si Moneda
  const [cursValutar, setCursValutar] = useState<number>(0); 
  const [monedaOfertare, setMonedaOfertare] = useState<'EUR' | 'RON'>('EUR');
  const [loadingCurs, setLoadingCurs] = useState(false); // Pentru animatia butonului BNR

  const [items, setItems] = useState<ItemLucrare[]>([]);
  const [loading, setLoading] = useState(false);
  
  const [listaMateriale, setListaMateriale] = useState<MaterialDB[]>([]);
  const [, setListaFormate] = useState<FormatDB[]>([]);

  // ZONA 3 STATE
  const [simulari, setSimulari] = useState<Simulare[]>([]);
  const [currentSimIndex, setCurrentSimIndex] = useState(0);
  const [uploadingSim, setUploadingSim] = useState(false);

  // --- LOGICA DE NAVIGARE (ESC & BACK) ---
  const handleCloseOrBack = () => {
        // Verificăm dacă pagina a fost deschisă într-un tab nou (fără istoric relevant pentru back)
        if (window.history.length <= 2) {
            // Încercăm să închidem tab-ul
            window.close();
            
            // Fallback: Dacă browserul nu lasă window.close(), ne întoarcem manual la comandă
            setTimeout(() => {
                if (!window.closed) {
                    router.push(`/comenzi/${comandaId}`);
                }
            }, 100);
        } else {
            router.back();
        }
  };

  const closeFromKey = React.useEffectEvent(() => handleCloseOrBack());
  const loadOrder = React.useEffectEvent(() => { void loadData(); void incarcaNomenclatoare(); void loadSimulari(); });
  const onPaste = React.useEffectEvent((event: ClipboardEvent) => handlePasteGlobal(event));
  // Ascultăm tasta ESC
  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
              e.preventDefault();
              closeFromKey();
          }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
  }, [comandaId]);

  // 1. INCARCARE DATE
  useEffect(() => {
    loadOrder();
    const paste = (event: ClipboardEvent) => onPaste(event);

    window.addEventListener('paste', paste);
    return () => {
        window.removeEventListener('paste', paste);
    }
  }, [comandaId]);

  async function incarcaNomenclatoare() {
      try {
          const resMat = await pb.collection('materiale').getFullList<MaterialDB>({
              sort: 'nume',
              expand: 'formate_suportate' 
          });
          
          const matMap: MaterialDB[] = resMat.map((m) => ({
              id: m.id,
              nume: m.nume, 
              pret_unitar: m.pret_unitar || 0, 
              moneda: m.moneda || 'RON',
              expand: {
                  formate_suportate: m.expand?.formate_suportate?.map((f) => ({
                      id: f.id,
                      nume: f.nume,
                      factor_conversie: f.factor_conversie || 1 
                  })) || []
              }
          }));
          setListaMateriale(matMap);

          const resForm = await pb.collection('formate').getFullList<FormatDB>({ sort: 'nume' });
          setListaFormate(resForm.map((f) => ({
              id: f.id, 
              nume: f.nume,
              factor_conversie: f.factor_conversie || 1
          })));

      } catch (e) {
          console.log("Eroare incarcare nomenclatoare:", e);
      }
  }

  async function loadData() {
    try {
      const cmd = await pb.collection('comenzi').getOne<{client: string; titlu: string; ibee_id?: string; numar?: string; curs_la_data_comenzii?: number}>(comandaId);
      setComanda(cmd);
      
      // LOGICA CURS: Daca avem salvat, il luam. Daca nu, tragem de la BNR.
      if (cmd.curs_la_data_comenzii && cmd.curs_la_data_comenzii > 0) {
          setCursValutar(cmd.curs_la_data_comenzii);
      } else {
          fetchCursBNR(); // Functia recuperata
      }

      const itemsDB = await pb.collection('comenzi_iteme').getFullList({
        filter: `comanda = "${comandaId}"`,
        sort: 'created'
      });

      const itemsProcesate: ItemLucrare[] = [];
      
      for (const item of itemsDB) {
        const matNecesar = await pb.collection('comenzi_materiale').getFullList({
           filter: `item = "${item.id}" && tip_lista = "necesar"`,
           sort: 'created'
        });

        const matConsum = await pb.collection('comenzi_materiale').getFullList({
           filter: `item = "${item.id}" && tip_lista = "consum"`,
           sort: 'created'
        });
        
        itemsProcesate.push({
            id: item.id,
            nume: item.nume,
            tiraj: item.tiraj,
            info: item.info_suplimentar,
            materiale_necesar: matNecesar.map(m => ({
                id: m.id,
                denumire: m.denumire_material,
                format: m.format,
                cantitate: m.cantitate,
                pret_unitar: m.pret_unitar,
                tip_lista: 'necesar',
                comandat: false
            })),
            materiale_consum: matConsum.map(m => ({
                id: m.id,
                denumire: m.denumire_material,
                format: m.format,
                cantitate: m.cantitate,
                pret_unitar: m.pret_unitar,
                tip_lista: 'consum',
                comandat: m.comandat
            }))
        });
      }
      setItems(itemsProcesate);
    } catch (e) {
      console.error("Eroare incarcare", e);
    }
  }

  // --- FUNCTIA BNR (RECUPERATA) ---
  const fetchCursBNR = async () => {
      setLoadingCurs(true);
      try {
          const res = await fetch('/api/curs', { headers: { Authorization: `Bearer ${pb.authStore.token}` } });
          const data = await res.json();
          
          if (data.rate) {
              const nume = data.source === 'BNR' ? `Curs BNR din ${data.date}` : `Ultimul curs salvat de firmă (${data.date})`;
              if (!confirm(`${nume}: 1 EUR = ${data.rate} RON.\nÎl folosești pentru această comandă?`)) return;
              setCursValutar(data.rate);
              // Salvam in DB
              if (comandaId) {
                  await pb.collection('comenzi').update(comandaId, { curs_la_data_comenzii: data.rate });
              }
          } else {
              console.error("Eroare API:", data);
              // Afisam preview-ul ca sa intelegem de ce nu merge (ex: "Access Denied")
              alert(data.error || "Cursul nu este disponibil. Introdu-l manual.");
          }
      } catch (e) {
          console.error("Eroare fetch:", e);
          alert("Eroare de conexiune la serverul intern.");
      } finally {
          setLoadingCurs(false);
      }
  };

  // --- LOGICA SCHIMBARE MONEDA ---
  const schimbaMoneda = (nouaMoneda: 'EUR' | 'RON') => {
      if (nouaMoneda === monedaOfertare) return;

      const itemsNoi = [...items];
      const rata = cursValutar;

      itemsNoi.forEach(item => {
          item.materiale_necesar.forEach(mat => {
              if (mat.pret_unitar) {
                  if (nouaMoneda === 'RON') {
                      mat.pret_unitar = mat.pret_unitar * rata;
                  } else {
                      mat.pret_unitar = mat.pret_unitar / rata;
                  }
                  mat.pret_unitar = Math.round((mat.pret_unitar + Number.EPSILON) * 100) / 100;
              }
          });
      });

      setItems(itemsNoi);
      setMonedaOfertare(nouaMoneda);
  };

  // --- HELPERE ---
  const getFormatePentruRand = (numeMaterial: string): FormatDB[] => {
      if (!numeMaterial) return [];
      const materialGasit = listaMateriale.find(m => m.nume.toLowerCase() === numeMaterial.toLowerCase());
      return materialGasit?.expand?.formate_suportate || [];
  };

  const calculeazaPret = (row: Material) => {
      const produsDB = listaMateriale.find(b => b.nume.toLowerCase() === row.denumire.toLowerCase());
      if (!produsDB || row.cantitate <= 0) return row.pret_unitar;

      let factor = 1;
      if (row.format) {
          const formatDB = produsDB.expand?.formate_suportate?.find(f => f.nume.toLowerCase() === row.format.toLowerCase());
          if (formatDB) factor = formatDB.factor_conversie;
      }

      let pretBaza = produsDB.pret_unitar;

      // Conversie dinamica in functie de moneda selectata
      if (produsDB.moneda === 'EUR' && monedaOfertare === 'RON') {
          pretBaza = pretBaza * cursValutar;
      }
      else if (produsDB.moneda === 'RON' && monedaOfertare === 'EUR') {
          pretBaza = pretBaza / cursValutar;
      }

      const val = (pretBaza * factor) * row.cantitate;
      return Math.round((val + Number.EPSILON) * 100) / 100;
  };

  const calculeazaTotalGeneral = () => {
      let total = 0;
      items.forEach(item => {
          item.materiale_necesar.forEach(mat => {
              total += (mat.pret_unitar || 0);
          });
      });
      return total.toFixed(2);
  };

  // --- GENERARE PDF ---
  const genereazaPDF = () => {
    if (!comanda) return;
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text(`OFERTA DE PREȚ (${monedaOfertare})`, 14, 20);
    doc.setFontSize(10);
    doc.text(`Client: ${comanda.client}`, 14, 30);
    doc.text(`Lucrare: ${comanda.titlu}`, 14, 35);
    doc.text(`Data: ${new Date().toLocaleDateString('ro-RO')}`, 14, 40);
    doc.text(`Curs: ${cursValutar} RON/EUR`, 14, 45);

    let finalY = 55;

    items.forEach((item, index) => {
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text(`${index + 1}. ${item.nume} (Tiraj: ${item.tiraj})`, 14, finalY);
        doc.setFont("helvetica", "normal");
        
        const tableBody = item.materiale_necesar.map(mat => [
            mat.denumire,
            mat.format || '-',
            mat.cantitate,
            `${mat.pret_unitar} ${monedaOfertare}`
        ]);

        autoTable(doc, {
            startY: finalY + 5,
            head: [[`Material`, `Format`, `Cant.`, `Valoare (${monedaOfertare})`]],
            body: tableBody,
            theme: 'grid',
            headStyles: { fillColor: [66, 66, 66] },
        });

        const totalItem = item.materiale_necesar.reduce((acc, curr) => acc + (curr.pret_unitar || 0), 0);
        finalY = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
        doc.text(`Subtotal Item: ${totalItem.toFixed(2)} ${monedaOfertare}`, 14, finalY - 3);
        finalY += 10;
    });

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(`TOTAL GENERAL: ${calculeazaTotalGeneral()} ${monedaOfertare}`, 14, finalY + 10);
    doc.save(`Oferta_${comanda.client}_${monedaOfertare}.pdf`);
  };

  // --- CRUD SI STATE ---
  const adaugaItem = () => setItems([...items, { nume: '', tiraj: 0, info: '', materiale_necesar: [], materiale_consum: [] }]);
  const stergeItem = (index: number) => { const newItems = [...items]; newItems.splice(index, 1); setItems(newItems); }
  const updateItem = <K extends keyof ItemLucrare>(index: number, field: K, value: ItemLucrare[K]) => {
    setItems(current => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };
  
  const updateMaterial = <K extends keyof Material>(itemIndex: number, matIndex: number, tip: 'necesar' | 'consum', field: K, value: Material[K]) => {
    const key = tip === 'necesar' ? 'materiale_necesar' : 'materiale_consum';
    setItems(current => current.map((item, i) => i !== itemIndex ? item : {
      ...item,
      [key]: item[key].map((mat, j) => j === matIndex ? { ...mat, [field]: value } : mat),
    }));
  };

  const adaugaMaterial = (itemIndex: number, tip: 'necesar' | 'consum') => {
    const newItems = [...items];
    const lista = tip === 'necesar' ? newItems[itemIndex].materiale_necesar : newItems[itemIndex].materiale_consum;
    lista.push({ denumire: '', format: '', cantitate: 0, pret_unitar: 0, tip_lista: tip, comandat: false });
    setItems(newItems);
  };

  const stergeMaterial = (itemIndex: number, matIndex: number, tip: 'necesar' | 'consum') => {
    const newItems = [...items];
    const lista = tip === 'necesar' ? newItems[itemIndex].materiale_necesar : newItems[itemIndex].materiale_consum;
    lista.splice(matIndex, 1);
    setItems(newItems);
  };

  const cloneazaNecesarInConsum = (itemIndex: number) => {
      const newItems = [...items];
      const item = newItems[itemIndex];
      const clone = item.materiale_necesar.map(m => ({ ...m, id: undefined, tip_lista: 'consum' as const, comandat: false }));
      item.materiale_consum = [...item.materiale_consum, ...clone];
      setItems(newItems);
  };

  const toggleComandat = (itemIndex: number, matIndex: number) => {
      const newItems = [...items];
      const mat = newItems[itemIndex].materiale_consum[matIndex];
      mat.comandat = !mat.comandat;
      setItems(newItems);
  };

  const handleSave = async () => {
    setLoading(true);
    try {
        await pb.collection('comenzi').update(comandaId, {
            curs_la_data_comenzii: cursValutar
        });

        const oldItems = await pb.collection('comenzi_iteme').getFullList({ filter: `comanda = "${comandaId}"`});
        for(const oi of oldItems) {
             const oldMats = await pb.collection('comenzi_materiale').getFullList({ filter: `item = "${oi.id}"`});
             for(const om of oldMats) await pb.collection('comenzi_materiale').delete(om.id);
             await pb.collection('comenzi_iteme').delete(oi.id);
        }

        for (const item of items) {
            const newItemRecord = await pb.collection('comenzi_iteme').create({
                comanda: comandaId,
                nume: item.nume,
                tiraj: item.tiraj,
                info_suplimentar: item.info
            });
            for (const mat of item.materiale_necesar) {
                await pb.collection('comenzi_materiale').create({
                    item: newItemRecord.id, tip_lista: 'necesar', denumire_material: mat.denumire, format: mat.format, cantitate: mat.cantitate, pret_unitar: mat.pret_unitar, comandat: false
                });
            }
            for (const mat of item.materiale_consum) {
                await pb.collection('comenzi_materiale').create({
                    item: newItemRecord.id, tip_lista: 'consum', denumire_material: mat.denumire, format: mat.format, cantitate: mat.cantitate, pret_unitar: mat.pret_unitar, comandat: mat.comandat
                });
            }
        }
        alert("Salvat cu succes!");
        loadData(); 
    } catch (err) { console.error(err); alert("Eroare la salvare."); } 
    finally { setLoading(false); }
  };

  // --- ZONA 3 LOGIC (SIMULARI) ---
  async function loadSimulari() {
      try {
          const res = await pb.collection('comenzi_simulari').getFullList({
              filter: `comanda = "${comandaId}"`,
              sort: '-created'
          });
          const urls = res.map((r) => ({
              id: r.id,
              url: pb.files.getUrl(r, r.imagine),
              created: r.created
          }));
          setSimulari(urls);
          if (urls.length > 0) setCurrentSimIndex(0);
      } catch { console.log("Nu sunt simulari"); }
  }

  const handlePasteGlobal = async (e: ClipboardEvent) => {
      if (e.clipboardData && e.clipboardData.items) {
          const items = e.clipboardData.items;
          for (let i = 0; i < items.length; i++) {
              if (items[i].type.indexOf('image') !== -1) {
                  const blob = items[i].getAsFile();
                  if (blob) await uploadSimulare(blob);
              }
          }
      }
  };

  const uploadSimulare = async (file: File) => {
      setUploadingSim(true);
      try {
          const formData = new FormData();
          formData.append('comanda', comandaId);
          appendReferintaUploadFields(formData, file);
          await pb.collection('comenzi_simulari').create(formData);
          await loadSimulari();
      } catch (e) { alert("Eroare upload: " + e); } 
      finally { setUploadingSim(false); }
  };

  const nextSim = () => { if (currentSimIndex < simulari.length - 1) setCurrentSimIndex(currentSimIndex + 1); else setCurrentSimIndex(0); };
  const prevSim = () => { if (currentSimIndex > 0) setCurrentSimIndex(currentSimIndex - 1); else setCurrentSimIndex(simulari.length - 1); };
  const deleteCurrentSim = async () => {
      if (simulari.length === 0 || !confirm("Ștergi această imagine?")) return;
      try {
          const sim = simulari[currentSimIndex];
          await pb.collection('comenzi_simulari').delete(sim.id);
          const newSims = simulari.filter(s => s.id !== sim.id);
          setSimulari(newSims);
          if (currentSimIndex >= newSims.length) setCurrentSimIndex(Math.max(0, newSims.length - 1));
      } catch { alert("Eroare stergere"); }
  };

  if (!comanda) return <div className="p-10">Se încarcă...</div>;

  return (
    <div className="flex flex-col h-screen bg-slate-50 overflow-hidden text-slate-800 relative">
      
      <datalist id="lista-materiale"><option value="">Cauta...</option>{listaMateriale.map(m => <option key={m.id} value={m.nume}>{m.nume} ({m.pret_unitar} {m.moneda})</option>)}</datalist>

      {/* HEADER PRINCIPAL */}
      <div className="bg-white border-b p-4 flex justify-between items-center shadow-sm h-16 shrink-0 z-10">
        <div className="flex flex-col">
           <h1 className="text-xl font-bold leading-tight">{comanda.client} - {comanda.titlu}</h1>
           <div className="flex gap-4 text-xs text-slate-500 mt-1 items-center">
               <span>IBEE: <b>{comanda.ibee_id || comanda.numar || '-'}</b></span>
               
               {/* SELECTOR MONEDA */}
               <div className="flex items-center gap-0 border border-indigo-300 rounded overflow-hidden">
                   <button onClick={() => schimbaMoneda('EUR')} className={`px-3 py-1 font-bold transition ${monedaOfertare === 'EUR' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>EUR</button>
                   <button onClick={() => schimbaMoneda('RON')} className={`px-3 py-1 font-bold transition ${monedaOfertare === 'RON' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>RON</button>
               </div>

               {/* INPUT CURS VALUTAR + BUTON BNR (RECUPERAT) */}
               <div className="flex items-center gap-1 bg-yellow-50 px-2 py-1 rounded border border-yellow-200">
                   <span className="font-bold text-slate-500">Curs:</span>
                   <input type="number" step="0.0001" className="w-16 font-bold text-slate-700 bg-transparent border-b border-slate-300 focus:outline-none text-center" value={cursValutar} onChange={(e) => setCursValutar(parseFloat(e.target.value))} />
                   <button onClick={fetchCursBNR} title="Actualizează de la BNR" disabled={loadingCurs} className={`ml-1 text-slate-500 hover:text-indigo-600 ${loadingCurs ? 'animate-spin' : ''}`}><RefreshCw size={13}/></button>
               </div>
               
               <span>|</span>
               <span className="bg-green-100 text-green-800 px-3 py-1 rounded font-bold border border-green-200 text-sm">
                   TOTAL: {calculeazaTotalGeneral()} {monedaOfertare}
               </span>
           </div>
        </div>
        <div className="flex gap-2">
           <button onClick={genereazaPDF} className="bg-slate-700 hover:bg-slate-800 text-white px-4 py-2 rounded text-sm font-bold shadow flex gap-2 items-center">PDF</button>
           
           {/* BUTON INAPOI/INCHIDE MODIFICAT */}
           <button onClick={handleCloseOrBack} className="px-3 py-2 text-slate-500 hover:bg-slate-100 rounded">
                ← Înapoi / Esc
           </button>

           <button onClick={handleSave} disabled={loading} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded font-bold shadow transition">{loading ? 'Se salvează…' : 'Salvează'}</button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        
        {/* --- ZONA 1: NECESAR --- */}
        <div className="flex-1 border-r border-slate-300 flex flex-col min-w-[500px] bg-white">
          <div className="bg-slate-100 p-2 font-bold text-slate-700 border-b text-center text-sm flex justify-between">
              <span>ZONA 1 - NECESAR</span>
              <span className="text-indigo-600">Prețuri în {monedaOfertare}</span>
          </div>
          <div className="p-4 overflow-y-auto flex-1 space-y-8">
            {items.map((item, index) => (
               <div key={`necesar-${index}`} className="border border-slate-300 rounded-md shadow-sm">
                   <div className="bg-slate-100 p-3 border-b flex flex-col gap-2">
                       <div className="flex justify-between"><span className="text-xs font-bold text-slate-400">Item #{index+1}</span><button onClick={()=>stergeItem(index)} className="text-red-400 text-xs">Șterge</button></div>
                       <div className="flex gap-2">
                           <input value={item.nume} onChange={e=>updateItem(index,'nume',e.target.value)} placeholder="Denumire" className="flex-1 border p-1 font-bold rounded" />
                           <input type="number" value={item.tiraj} onChange={e=>updateItem(index,'tiraj',Number(e.target.value))} placeholder="Tiraj" className="w-20 border p-1 text-center font-bold rounded" />
                       </div>
                       
                       {/* AICI AM MODIFICAT: INPUT -> TEXTAREA */}
                       <textarea 
                           value={item.info} 
                           onChange={e=>updateItem(index,'info',e.target.value)} 
                           placeholder="Info (descriere, specificații)..." 
                           className="w-full bg-transparent text-xs border-b border-dashed border-slate-400 focus:border-indigo-500 outline-none resize-y min-h-[40px]" 
                           rows={2}
                       />

                   </div>
                   
                   <div className="p-2">
                       <table className="w-full text-sm mb-2">
                           <thead>
                               <tr className="text-xs text-slate-400 text-left">
                                   <th>Material</th>
                                   <th>Format</th>
                                   <th>Cant.</th>
                                   <th>Valoare ({monedaOfertare})</th>
                                   <th></th>
                               </tr>
                           </thead>
                           <tbody>
                               {item.materiale_necesar.map((mat, mIdx) => {
                                   const formatePermise = getFormatePentruRand(mat.denumire);
                                   const listId = `fmt-nec-${index}-${mIdx}`;
                                   return (
                                           <tr key={mIdx} className="border-b border-slate-100">
                                               <td className="p-1"><input list="lista-materiale" value={mat.denumire} onChange={e=>updateMaterial(index,mIdx,'necesar','denumire',e.target.value)} className="w-full border p-1 rounded" placeholder="Material"/></td>
                                               <td className="p-1 w-32">
                                                   <input list={listId} value={mat.format} onChange={e=>updateMaterial(index,mIdx,'necesar','format',e.target.value)} className="w-full border p-1 rounded text-xs" placeholder="Format"/>
                                                   <datalist id={listId}>{formatePermise.map(f=><option key={f.id} value={f.nume}>x{f.factor_conversie}</option>)}</datalist>
                                               </td>
                                               <td className="p-1 w-16"><input type="number" value={mat.cantitate||''} onChange={e=>updateMaterial(index,mIdx,'necesar','cantitate',Number(e.target.value))} className="w-full border p-1 text-center font-bold rounded" /></td>
                                               <td className="p-1 w-24 relative">
                                                   <input type="number" value={mat.pret_unitar||''} onChange={e=>updateMaterial(index,mIdx,'necesar','pret_unitar',Number(e.target.value))} className="w-full border p-1 text-right pr-5 rounded" />
                                                   <button onClick={()=>{
                                                       const val = calculeazaPret(mat);
                                                       updateMaterial(index,mIdx,'necesar','pret_unitar',val);
                                                   }} className="absolute right-1 top-1 text-[11px] bg-green-100 px-1 rounded text-green-700 hover:bg-green-200 border border-green-300">Calc</button>
                                               </td>
                                               <td className="p-1 w-6"><button onClick={()=>stergeMaterial(index,mIdx,'necesar')} className="text-red-400 font-bold">×</button></td>
                                           </tr>
                                   )
                               })}
                           </tbody>
                       </table>
                       <button onClick={()=>adaugaMaterial(index,'necesar')} className="text-xs text-indigo-600 font-bold">+ Material</button>
                   </div>
               </div>
            ))}
            <button onClick={adaugaItem} className="w-full py-3 border-2 border-dashed font-bold text-slate-500 rounded">+ ITEM NOU</button>
          </div>
          <div className="p-2 border-t border-slate-300 bg-slate-50 text-right font-bold text-slate-700">
              Total: {calculeazaTotalGeneral()} {monedaOfertare}
          </div>
        </div>

        {/* --- ZONA 2: CONSUM REAL --- */}
        <div className="flex-1 border-r border-slate-300 flex flex-col min-w-[500px] bg-slate-50">
          <div className="bg-slate-200 p-2 font-bold text-slate-700 border-b text-center text-sm">ZONA 2 - CONSUM REAL</div>
          <div className="p-4 overflow-y-auto flex-1 space-y-8">
             {items.map((item, index) => (
                 <div key={`consum-${index}`} className="border border-slate-300 bg-white/80 rounded-md shadow-sm">
                     <div className="bg-slate-50 p-3 border-b border-slate-200 flex justify-between items-center">
                         <div className="text-sm font-bold text-slate-700">{item.nume || 'Item fără nume'}</div>
                         <button onClick={()=>cloneazaNecesarInConsum(index)} className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded border border-orange-200 hover:bg-orange-200 font-bold">Clonează</button>
                     </div>
                     <div className="p-2">
                        <table className="w-full text-sm mb-2">
                           <tbody>
                               {item.materiale_consum.map((mat, mIdx) => {
                                   const formatePermise = getFormatePentruRand(mat.denumire);
                                   const listId = `fmt-cons-${index}-${mIdx}`;
                                   return (
                                           <tr key={mIdx} className="border-b border-slate-100">
                                               <td className="p-1"><input list="lista-materiale" value={mat.denumire} onChange={e=>updateMaterial(index,mIdx,'consum','denumire',e.target.value)} className="w-full border p-1 rounded" /></td>
                                               <td className="p-1 w-32">
                                                   <input list={listId} value={mat.format} onChange={e=>updateMaterial(index,mIdx,'consum','format',e.target.value)} className="w-full border p-1 rounded text-xs"/>
                                                   <datalist id={listId}>{formatePermise.map(f=><option key={f.id} value={f.nume}>x{f.factor_conversie}</option>)}</datalist>
                                               </td>
                                               <td className="p-1 w-16"><input type="number" value={mat.cantitate||''} onChange={e=>updateMaterial(index,mIdx,'consum','cantitate',Number(e.target.value))} className="w-full border p-1 text-center font-bold rounded" /></td>
                                               <td className="p-1 w-24 text-center">
                                                   <button onClick={()=>toggleComandat(index, mIdx)} className={`text-xs px-2 py-1 rounded border font-bold w-full ${mat.comandat ? 'bg-green-500 text-white border-green-600' : 'bg-slate-100 text-slate-400 border-slate-300'}`}>
                                                       {mat.comandat ? '✓ Comandat' : 'Comandă'}
                                                   </button>
                                               </td>
                                               <td className="p-1 w-6"><button onClick={()=>stergeMaterial(index,mIdx,'consum')} className="text-red-400 font-bold">×</button></td>
                                           </tr>
                                   )
                               })}
                           </tbody>
                       </table>
                       <button onClick={()=>adaugaMaterial(index,'consum')} className="text-xs text-indigo-600 font-bold">+ Material Consum</button>
                     </div>
                 </div>
             ))}
             {items.length === 0 && <div className="text-center text-slate-400 mt-10">Adaugă iteme în Zona 1 pentru a începe.</div>}
          </div>
        </div>

        {/* --- ZONA 3: GRAFICA --- */}
        <div className="flex-1 bg-slate-900 flex flex-col relative overflow-hidden group" tabIndex={0} title="Dă Click aici și apasă Ctrl+V pentru a adăuga imagini">
            <div className="bg-slate-800 p-2 font-bold text-white border-b border-slate-700 text-center text-sm">
                ZONA 3 - SIMULĂRI {uploadingSim && <span className="text-orange-400 ml-2">(Se încarcă...)</span>}
            </div>
            <div className="flex-1 flex items-center justify-center relative bg-black/50">
                {simulari.length > 0 ? (
                    <>
                        <PreviewImage unoptimized width={1024} height={768} src={simulari[currentSimIndex].url} alt="Simulare" className="w-auto h-auto max-w-full max-h-full object-contain" />
                        {simulari.length > 1 && (
                            <>
                                <button onClick={prevSim} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/30 text-white p-3 rounded-full text-2xl font-bold">‹</button>
                                <button onClick={nextSim} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/30 text-white p-3 rounded-full text-2xl font-bold">›</button>
                            </>
                        )}
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/70 px-4 py-2 rounded text-white text-xs flex gap-4 items-center">
                            <span>Img {currentSimIndex + 1} / {simulari.length}</span>
                            <span className="text-slate-400">{new Date(simulari[currentSimIndex].created).toLocaleDateString()}</span>
                            <button onClick={deleteCurrentSim} className="text-red-400 hover:text-red-200 font-bold">ȘTERGE</button>
                        </div>
                    </>
                ) : (
                    <div className="text-center text-slate-500 select-none">
                        <div className="text-5xl mb-4 opacity-30"><ImageIcon size={16} aria-hidden="true"/></div>
                        <p className="font-bold">Nu există simulări</p>
                        <p className="text-sm">Dă click aici și apasă <span className="text-white border border-slate-600 px-1 rounded bg-slate-800">Ctrl+V</span></p>
                    </div>
                )}
            </div>
        </div>
      </div>

      {/* BUTON FLOTANT NAVIGARE */}
      <button 
          onClick={handleCloseOrBack}
          className="fixed bottom-8 right-8 bg-slate-800 hover:bg-slate-700 text-white w-14 h-14 rounded-full shadow-2xl flex items-center justify-center text-2xl z-50 transition-transform hover:scale-110 border border-slate-600"
          title="Închide / Înapoi (Esc)"
      >
          ↩
      </button>

    </div>
  );
}
