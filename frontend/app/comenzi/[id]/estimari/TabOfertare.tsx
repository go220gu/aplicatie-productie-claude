"use client";
import { loadProcessCurrency } from '@/lib/processPricing';
import React, { useState, useEffect, useImperativeHandle, forwardRef, useRef } from 'react';
import pb from '@/lib/pocketbase';
import { evaluate } from 'mathjs';
import { PDFDownloadLink } from '@react-pdf/renderer';
import { OfferPDF } from '@/components/pdf/OfferPDF';
import { RefreshCw, Info, Edit3, X, Plus, Save, Trash2, FileText, Image as ImageIcon, ArrowLeft, ArrowRight, Delete, Truck, Calculator, Settings, Coins, ListPlus, Check, Eye } from 'lucide-react';
import { TableSection } from './TabProiectare'; 

export type TabOfertareHandle = {
    saveOfferData: () => Promise<void>;
};

type Props = {
    comandaId: string;
    clientInfo?: any;
    cursGlobal: number; 
};

type FormulaToken = { id: string; type: 'var'|'op'|'num'; label: string; value: string|number; color?: string; raw_key?: string; };
type DeliveryData = { hasSample: boolean; sampleDays: number; productionDays: number; isStaggered: boolean; firstDeliveryDays: number; notes: string; };
type PriceGridRow = { id: string; qty: number; label: string; adjustmentPercent: number; finalPrice: number; isSample?: boolean; };
type OfferConfig = { currency: 'EUR'|'RON'; includeVAT: boolean; activePresetId?: string; };

// --- HELPER NORMALIZARE ---
const normalizeGrid = (val: any): PriceGridRow[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) { return []; }
    }
    if (typeof val === 'object' && Array.isArray(val.rows)) return val.rows;
    return [];
};

const normalizeFormulaConfig = (val: any) => {
    let config = val;
    if (typeof val === 'string') {
        try { config = JSON.parse(val); } catch { config = {}; }
    }
    return config || {};
};

const TabOfertare = forwardRef<TabOfertareHandle, Props>(({ comandaId, clientInfo, cursGlobal }, ref) => {
    const [loading, setLoading] = useState(true);
    
    // --- SURSA UNICĂ DE ADEVĂR (Main List) ---
    const [articoleOferta, setArticoleOferta] = useState<any[]>([]);
    const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
    
    // Nomenclatoare
    const [stocMateriale, setStocMateriale] = useState<any[]>([]);
    const [stocFormate, setStocFormate] = useState<any[]>([]);
    const [proceseDefinite, setProceseDefinite] = useState<any[]>([]);

    // Formula & Calcule (State Local Editor)
    const [formula, setFormula] = useState<FormulaToken[]>([]);
    const [cursorIndex, setCursorIndex] = useState<number>(0);
    const [costProductieTotal, setCostProductieTotal] = useState<number>(0); 
    
    // Configurare (State Local Editor)
    const [offerConfig, setOfferConfig] = useState<OfferConfig>({ currency: 'EUR', includeVAT: false });
    const [deliveryData, setDeliveryData] = useState<DeliveryData>({ hasSample: false, sampleDays: 2, productionDays: 5, isStaggered: false, firstDeliveryDays: 3, notes: "" });
    const [multiplicator, setMultiplicator] = useState(1.0);
    const [rebate, setRebate] = useState(0);
    const [customPills, setCustomPills] = useState<any[]>([]);
    const [priceGrid, setPriceGrid] = useState<PriceGridRow[]>([]);

    // Presets (State Local)
    const [presets, setPresets] = useState<any[]>([
        { id: 'p1', name: "Standard (Cost Direct)", tokens: [{ type: 'var', label: 'Materiale', raw_key: 'materiale' }, { type: 'op', label: '+', value: '+' }, { type: 'var', label: 'Procese', raw_key: 'procese' }, { type: 'op', label: '+', value: '+' }, { type: 'var', label: 'Ambalare', raw_key: 'ambalare' }] },
        { id: 'p2', name: "Adaos Comercial x1.5", tokens: [{ type: 'op', label: '(', value: '(' }, { type: 'var', label: 'Materiale', raw_key: 'materiale' }, { type: 'op', label: '+', value: '+' }, { type: 'var', label: 'Procese', raw_key: 'procese' }, { type: 'op', label: ')', value: ')' }, { type: 'op', label: '*', value: '*' }, { type: 'var', label: 'Multiplicator', value: 1.5 }] }
    ]);

    // Modals
    const [showEditModal, setShowEditModal] = useState<string | null>(null);
    const [editRows, setEditRows] = useState<any[]>([]); 
    const [activeModal, setActiveModal] = useState<'delivery' | 'presets' | 'pricing' | null>(null);
    const [showClientPeek, setShowClientPeek] = useState(false);

    // --- REFS PENTRU ACCESS INSTANT (SAFETY NET) ---
    const articoleRef = useRef(articoleOferta);
    useEffect(() => { articoleRef.current = articoleOferta; }, [articoleOferta]);

    const activeItem = articoleOferta.find(a => a.id === selectedCardId);
    const incompletePrices = articoleOferta.some(item => !item.id.startsWith('missing') && Object.values(item.raw_data || {}).some(rows => Array.isArray(rows) && rows.some(row => row.pret_unitar == null || row.cantitate_necesara == null)));

    // --- SYNC MAIN LIST ---
    // Orice modificare in editor se propaga AICI in lista principala
    const syncToMainState = (patch: Partial<any>) => {
        if (!selectedCardId) return;
        setArticoleOferta(prev => prev.map(item => 
            item.id === selectedCardId ? { ...item, ...patch } : item
        ));
    };

    const getTargetPrice = (grid: PriceGridRow[]) => {
        if (!grid || grid.length === 0) return 0;
        const target = grid.find(r => r.id === 'target');
        return target ? target.finalPrice : (grid[grid.length - 1]?.finalPrice || 0);
    };

    // --- SALVARE EXPORTATĂ ---
    useImperativeHandle(ref, () => ({
        saveOfferData: async () => {
            if (!selectedCardId) {
                alert("Nu este selectat niciun articol!");
                return;
            }
            try {
                // Luam datele cele mai recente direct din lista (sursa unica)
                const currentItem = articoleRef.current.find(a => a.id === selectedCardId);
                
                if (!currentItem) throw new Error("Eroare la identificarea articolului.");

                // Ne asiguram ca formula config contine si setarile de moneda/tva curente
                // Daca userul doar a schimbat moneda fara sa editeze altceva, trebuie sa fim siguri ca e salvat
                const finalFormulaConfig = {
                    ...currentItem.formula_config, // Ce e deja in lista
                    // Suprascriem cu valorile curente din UI in caz de desincronizare minora
                    currency: offerConfig.currency,
                    vat: offerConfig.includeVAT
                };

                const payload = {
                    detalii_livrare: currentItem.detalii_livrare, // Din sync
                    price_grid: currentItem.price_grid,           // Din sync
                    formula_config: finalFormulaConfig
                };

                console.log("💾 SAVING PAYLOAD:", payload);

                await pb.collection('estimari').update(selectedCardId, payload);
                alert("✅ Oferta salvată cu succes!");
                
                // Refresh complet
                await loadData(); 
            } catch (e: any) {
                console.error(e);
                alert("Eroare la salvare: " + e.message);
            }
        }
    }));

    useEffect(() => { 
        loadData(); 
        const savedPresets = localStorage.getItem('user_presets');
        if(savedPresets) setPresets(JSON.parse(savedPresets));
    }, [comandaId]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [matRes, formRes, procRes, cmdRes] = await Promise.all([
                pb.collection('materiale').getFullList({ sort: 'nume', expand: 'formate_suportate' }),
                pb.collection('formate').getFullList({ sort: 'nume' }),
                Promise.all([pb.collection('procese_definitii').getFullList({ sort: 'nume' }), loadProcessCurrency(pb)]).then(([processes, currency]) => processes.map(process => ({ ...process, moneda: currency }))),
                pb.collection('comenzi').getOne(comandaId)
            ]);
            setStocMateriale(matRes); setStocFormate(formRes); setProceseDefinite(procRes);

            const articoleDB = await pb.collection('estimari_articole').getFullList({ filter: `comanda_id="${comandaId}"`, sort: 'created' });
            const itemsProcesate = [];

            for (const art of articoleDB) {
                const estimari = await pb.collection('estimari').getFullList({ filter: `articol_id="${art.id}"`, sort: '-created' });
                
                if (estimari.length > 0) {
                    for (const est of estimari) {
                        const calcTotal = (list: any[]) => list ? list.reduce((acc, row) => acc + (row.total_cost || 0), 0) : 0;
                        const imgUrl = est.imagine_referinta ? pb.files.getUrl(est, est.imagine_referinta) : null;

                        const safeGrid = normalizeGrid(est.price_grid);
                        const safeConfig = normalizeFormulaConfig(est.formula_config);
                        
                        let savedFinalPrice = 0;
                        if (safeGrid.length > 0) savedFinalPrice = getTargetPrice(safeGrid);

                        itemsProcesate.push({
                            id: est.id, 
                            artikkel_id: art.id, 
                            articol: art.nume, 
                            versiune: est.nume_varianta, 
                            tiraj_calcul: est.setari_financiare?.tiraj || 1, 
                            tiraj_dorit: art.tiraj, 
                            descriere: est.descriere_tehnica || "Fără descriere.", 
                            img: imgUrl,
                            cost_mat: calcTotal(est.json_materiale), 
                            cost_proc: calcTotal(est.json_procese), 
                            cost_amb: calcTotal(est.json_ambalare),
                            
                            detalii_livrare: est.detalii_livrare || null,
                            price_grid: safeGrid, 
                            formula_config: safeConfig, // Pastram tot configul aici
                            formula_saved: safeConfig, // Alias pt initializare
                            
                            saved_final_price: savedFinalPrice,
                            saved_currency: safeConfig.currency || 'EUR',
                            
                            raw_data: { materiale: est.json_materiale || [], procese: est.json_procese || [], ambalare: est.json_ambalare || [] }
                        });
                    }
                }
            }
            setArticoleOferta(itemsProcesate);
            
            if(itemsProcesate.length > 0) {
                 if(selectedCardId) {
                     const current = itemsProcesate.find(i => i.id === selectedCardId);
                     if(current) handleSelectCard(current);
                     else handleSelectCard(itemsProcesate[0]);
                 } else {
                     handleSelectCard(itemsProcesate[0]);
                 }
            }
        } catch(e) { console.error(e); } finally { setLoading(false); }
    };

    const handleSelectCard = (item: any) => {
        setSelectedCardId(item.id);
        
        if(item.detalii_livrare) setDeliveryData(item.detalii_livrare);
        else setDeliveryData({ hasSample: false, sampleDays: 2, productionDays: 5, isStaggered: false, firstDeliveryDays: 3, notes: "" });
        
        const safeGrid = normalizeGrid(item.price_grid);
        setPriceGrid(safeGrid);
        
        if(item.formula_saved) {
            setFormula(item.formula_saved.formula || []);
            setMultiplicator(item.formula_saved.multiplicator || 1);
            setRebate(item.formula_saved.rebate || 0);
            setCustomPills(item.formula_saved.customPills || []);
            setOfferConfig({
                currency: item.formula_saved.currency || 'EUR',
                includeVAT: item.formula_saved.vat || false
            });
        } else {
            setFormula([]); setCursorIndex(0);
            setOfferConfig({ currency: 'EUR', includeVAT: false });
        }
    };
    
    // --- FORMULA ENGINE ---
    const activePills = activeItem ? [
        { id: 'p_mat', type: 'var', label: 'Materiale', value: activeItem.cost_mat, raw_key: 'materiale', color: 'bg-blue-100 text-blue-800 border-blue-200' },
        { id: 'p_proc', type: 'var', label: 'Procese', value: activeItem.cost_proc, raw_key: 'procese', color: 'bg-orange-100 text-orange-800 border-orange-200' },
        { id: 'p_amb', type: 'var', label: 'Ambalare', value: activeItem.cost_amb, raw_key: 'ambalare', color: 'bg-slate-100 text-slate-700 border-slate-200' },
    ] : [];

    const operators = [ { label: '+', value: '+' }, { label: '-', value: '-' }, { label: '*', value: '*' }, { label: '/', value: '/' }, { label: '(', value: '(' }, { label: ')', value: ')' } ];

    const addToFormula = (token: any) => {
        const newFormula = [...formula];
        newFormula.splice(cursorIndex, 0, { ...token, id: Math.random().toString(), value: token.value !== undefined ? token.value : 0 });
        setFormula(newFormula);
        setCursorIndex(cursorIndex + 1);
    };

    const applyPreset = (presetId: string) => {
        const preset = presets.find(p => p.id === presetId);
        if (!preset) return;
        const newTokens = preset.tokens.map((t: any) => {
            if (t.type === 'var' && t.raw_key) {
                const activeVal = activePills.find(p => p.raw_key === t.raw_key);
                return { ...t, id: Math.random().toString(), value: activeVal ? activeVal.value : 0, color: activeVal ? activeVal.color : undefined };
            }
            if (t.label === 'Multiplicator') return { ...t, id: Math.random().toString(), value: multiplicator, color: 'bg-purple-100 text-purple-800' };
            return { ...t, id: Math.random().toString() };
        });
        setFormula(newTokens as any);
        setCursorIndex(newTokens.length);
    };

    // --- CORE CALCULATOR & SNAPSHOT UPDATE ---
    useEffect(() => {
        if (!activeItem) return;
        let base = 0;
        if (formula.length === 0) {
            base = activeItem.cost_mat + activeItem.cost_proc + activeItem.cost_amb;
        } else {
            try {
                const expression = formula.map(t => {
                    if (t.label === 'Multiplicator') return multiplicator;
                    if (t.label === 'Discount %') return 0; 
                    return t.type === 'var' ? (t.value || 0) : t.value;
                }).join(' ');
                base = evaluate(expression);
            } catch (e) { base = 0; }
        }
        
        if (!isNaN(rebate) && rebate > 0) base = base * (1 - rebate/100);
        if (isNaN(base) || !isFinite(base)) base = 0;

        setCostProductieTotal(base); 

        // Snapshot Logic (Calculat doar live)
        const unitCostBrut = base / (activeItem.tiraj_calcul || 1);
        const finalRate = (offerConfig.currency === 'RON' ? cursGlobal : 1) * (offerConfig.includeVAT ? 1.19 : 1);
        const finalPriceUnit = unitCostBrut * finalRate;
        const finalPriceTotal = finalPriceUnit * activeItem.tiraj_dorit;

        syncToMainState({
            snapshot_price_unit: finalPriceUnit,
            snapshot_price_total: finalPriceTotal,
            // Actualizam si configul in lista principala pentru Save
            formula_config: { formula, multiplicator, rebate, customPills, currency: offerConfig.currency, vat: offerConfig.includeVAT }
        });

    }, [formula, selectedCardId, multiplicator, rebate, customPills, offerConfig, cursGlobal]);

    // --- GRID CALCULATE ---
    const calculateRowPrice = (row: PriceGridRow, unitCostTotal: number) => {
        const unitCost = unitCostTotal / (activeItem?.tiraj_calcul || 1);
        const qtyBase = row.isSample || row.id === 'base_unit' ? 1 : row.qty;
        const basePriceTotal = unitCost * qtyBase;
        let price = basePriceTotal * (1 + row.adjustmentPercent / 100);
        const finalRate = (offerConfig.currency === 'RON' ? cursGlobal : 1) * (offerConfig.includeVAT ? 1.19 : 1);
        return price * finalRate;
    };

    const updateGridRow = (idx: number, field: string, value: any) => {
        const newGrid = [...priceGrid];
        newGrid[idx] = { ...newGrid[idx], [field]: value };
        if (field === 'qty' || field === 'adjustmentPercent') {
            newGrid[idx].finalPrice = calculateRowPrice(newGrid[idx], costProductieTotal);
        }
        setPriceGrid(newGrid);
        syncToMainState({ price_grid: newGrid });
    };

    const addGridRow = () => {
        const newRow: PriceGridRow = { 
            id: Math.random().toString(), 
            qty: 100, 
            label: 'Tiraj Alternativ', 
            adjustmentPercent: 0, 
            finalPrice: 0, 
            isSample: false 
        };
        newRow.finalPrice = calculateRowPrice(newRow, costProductieTotal);
        const newGrid = [...priceGrid, newRow];
        setPriceGrid(newGrid);
        syncToMainState({ price_grid: newGrid });
    };

    const removeGridRow = (idx: number) => {
        const newGrid = [...priceGrid];
        newGrid.splice(idx, 1);
        setPriceGrid(newGrid);
        syncToMainState({ price_grid: newGrid });
    };

    // --- HANDLE CONFIG CHANGE (Pt Moneda/TVA) ---
    const handleConfigChange = (newConfig: OfferConfig) => {
        setOfferConfig(newConfig);
        // CRITIC: Propagam in lista principala ca sa se salveze
        syncToMainState({
            formula_config: { 
                formula, multiplicator, rebate, customPills, 
                currency: newConfig.currency, 
                vat: newConfig.includeVAT 
            }
        });
    };

    // Auto-generare initiala
    useEffect(() => {
        if (!activeItem || costProductieTotal <= 0) return;
        
        const currentItemInList = articoleOferta.find(a => a.id === selectedCardId);
        const existingGrid = currentItemInList?.price_grid || [];

        if (existingGrid.length === 0) {
            const grid: PriceGridRow[] = [];
            if (deliveryData.hasSample) grid.push({ id: 'sample', qty: 1, label: 'Mostră', adjustmentPercent: 50, finalPrice: 0, isSample: true });
            grid.push({ id: 'base_unit', qty: 1, label: 'Preț Unitar', adjustmentPercent: 20, finalPrice: 0 });
            grid.push({ id: 'target', qty: activeItem.tiraj_dorit || 1, label: `Tiraj Client (${activeItem.tiraj_dorit} buc)`, adjustmentPercent: 0, finalPrice: 0 });

            const calcGrid = grid.map(r => ({...r, finalPrice: calculateRowPrice(r, costProductieTotal)}));
            setPriceGrid(calcGrid);
            syncToMainState({ price_grid: calcGrid });
        } else {
            const updated = existingGrid.map((r:any) => ({...r, finalPrice: calculateRowPrice(r, costProductieTotal)}));
            if (JSON.stringify(updated) !== JSON.stringify(priceGrid)) {
                setPriceGrid(updated);
                syncToMainState({ price_grid: updated });
            }
        }
    }, [activeModal, costProductieTotal, offerConfig, cursGlobal, deliveryData.hasSample]);

    // Save instant din modal
    const savePricingNow = async () => {
        if (!selectedCardId) return;
        try {
            const currentItem = articoleRef.current.find(a => a.id === selectedCardId);
            if(currentItem) {
                await pb.collection('estimari').update(selectedCardId, {
                    price_grid: currentItem.price_grid
                });
            }
        } catch(e) { console.error("Auto-save pricing failed", e); }
        setActiveModal(null);
    };

    // --- UTILS ---
    const moveCursor = (dir: 'left' | 'right') => { if (dir === 'left') setCursorIndex(Math.max(0, cursorIndex - 1)); if (dir === 'right') setCursorIndex(Math.min(formula.length, cursorIndex + 1)); };
    const backspaceFormula = () => { const nf = [...formula]; nf.splice(cursorIndex - 1, 1); setFormula(nf); setCursorIndex(cursorIndex - 1); };
    const addCustomPill = () => setCustomPills([...customPills, { id: `c_${Date.now()}`, type: 'var', label: 'Extra', value: 0, color: 'bg-pink-100 text-pink-800' }]);
    const updateCustomPill = (id: string, field: 'label'|'value', val: any) => { setCustomPills(prev => prev.map(p => p.id === id ? { ...p, [field]: val } : p)); };
    const removeCustomPill = (id: string, e: React.MouseEvent) => { e.stopPropagation(); setCustomPills(prev => prev.filter(p => p.id !== id)); setFormula(prev => prev.filter(t => t.id !== id)); };
    const handlePillClick = (e: React.MouseEvent, pill: any) => { if (e.ctrlKey || e.metaKey) { if (pill.raw_key) handleOpenEdit(pill.raw_key); } else { addToFormula(pill); } };
    const saveNewPreset = () => { const name = prompt("Nume Preset Nou:"); if(name) { const newPresets = [...presets, { id: Date.now().toString(), name, tokens: formula }]; setPresets(newPresets); localStorage.setItem('user_presets', JSON.stringify(newPresets)); } };
    const deletePreset = (id: string) => { const newPresets = presets.filter(p => p.id !== id); setPresets(newPresets); localStorage.setItem('user_presets', JSON.stringify(newPresets)); };
    const handleOpenEdit = (key: string) => { if(!activeItem) return; setEditRows([...activeItem.raw_data[key]]); setShowEditModal(key); };
    const handleSaveEdit = async () => { if(!activeItem || !showEditModal) return; await pb.collection('estimari').update(activeItem.id, { [`json_${showEditModal}`]: editRows }); setShowEditModal(null); loadData(); };
    const getFormateDisponibile = (row: any) => { const m = stocMateriale.find(x => x.nume === row.nume); return m?.expand?.formate_suportate ? m.expand.formate_suportate.map((f:any) => ({ id: f.id, label: f.nume, extra: f })) : stocFormate.map(f => ({ id: f.id, label: f.nume, extra: f })); };
    const optiuniMateriale = stocMateriale.map(m => ({ id: m.id, label: m.nume, extra: m }));
    const optiuniProcese = proceseDefinite.map(p => ({ id: p.id, label: p.nume, extra: p }));
    const onUpdateRowModal = (idx: number, type: string, field: string, val: any, extra?: any) => { const list = [...editRows]; let item = { ...list[idx], [field]: val }; if (field === 'nume' && extra) { if (type === 'procese') { item.um = extra.um || 'op'; item.pret_unitar = extra.pret_implicit || 0; item.moneda = extra.moneda || 'RON'; } else { item.pret_magazie = extra.pret_unitar; item.moneda = extra.moneda || 'EUR'; item.um = extra.unitate_masura || 'buc'; } } if (field === 'cantitate_necesara' || field === 'pret_unitar') { item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar; } list[idx] = item; setEditRows(list); };
    const onAddRowModal = () => setEditRows([...editRows, { id: Date.now().toString(), nume: '', cantitate_necesara: 1, um: 'buc', pret_unitar: 0, moneda: 'EUR', total_cost: 0 }]);
    const onRemoveRowModal = (idx: number) => { const list = [...editRows]; list.splice(idx, 1); setEditRows(list); };

    if(loading) return <div className="p-10 text-center">Se încarcă oferta...</div>;

    return (
        <div className="flex flex-col h-full bg-slate-50 p-4 overflow-hidden">
            {/* TOP BAR */}
            <div className="flex justify-between items-center mb-4 px-2 shrink-0">
                <div className="flex items-center gap-4">
                    <h1 className="text-xl font-bold text-slate-700 flex items-center gap-2"><Calculator className="text-blue-600"/> Ofertare Comercială</h1>
                    {incompletePrices ? <span className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Completează prețurile și cantitățile lipsă înainte de export PDF.</span> : <PDFDownloadLink
                        document={<OfferPDF data={articoleOferta.filter(a => !a.id.startsWith('missing'))} deliveryData={deliveryData} clientInfo={clientInfo} offerConfig={offerConfig} cursValutar={cursGlobal} dataOferta={new Date().toISOString()} />} 
                        fileName={`Oferta_${clientInfo?.nume || 'Client'}.pdf`}
                        className="flex items-center gap-2 text-xs font-bold text-white bg-red-600 border border-red-700 px-4 py-2 rounded-lg hover:bg-red-700 shadow-md transition transform hover:scale-105"
                    >
                        {({ loading }) => loading ? 'Se generează...' : <><FileText size={16}/> Export PDF</>}
                    </PDFDownloadLink>}
                </div>
                {clientInfo && (<div className="flex items-center bg-white border border-blue-100 rounded-full px-3 py-1 shadow-sm gap-2"><span className="text-xs font-bold text-slate-600 truncate max-w-[150px]">{clientInfo.nume || 'Client'}</span><button onClick={() => setShowClientPeek(true)} className="p-1.5 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100 transition" title="Vezi detalii client"><Eye size={14}/></button></div>)}
            </div>

            {/* CARDS LIST */}
            <div className="flex gap-4 overflow-x-auto pb-4 mb-2 shrink-0 custom-scrollbar">
                {articoleOferta.map((item, idx) => {
                    const isSelected = selectedCardId === item.id;
                    const priceUnit = item.snapshot_price_unit || 0;
                    const priceTotal = item.snapshot_price_total || 0;

                    return (
                    <div key={item.id} onClick={() => handleSelectCard(item)} className={`min-w-[200px] w-[200px] p-0 rounded-xl border-2 transition-all cursor-pointer flex flex-col gap-1 relative bg-white group hover:shadow-lg overflow-hidden ${isSelected ? 'border-blue-500 shadow-md ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300'}`}>
                        <div className="w-full h-24 bg-white border-b flex items-center justify-center relative overflow-hidden p-2">
                            {item.img ? <img src={item.img} className="w-full h-full object-contain" /> : <ImageIcon size={32} className="text-slate-300"/>}
                            <div className="absolute top-0 left-0 w-full h-full bg-transparent z-10" title={item.descriere}></div>
                        </div>
                        <div className="p-2 flex flex-col gap-1">
                            <div><h3 className="font-bold text-sm text-slate-800 leading-tight truncate" title={item.articol}>{item.articol}</h3><span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full">{item.versiune}</span></div>
                            <div className="flex gap-1 text-[9px] font-bold">
                                <div className="flex-1 bg-slate-100 border rounded px-1 py-0.5 flex justify-between"><span className="text-slate-500">Cerut (X):</span><span>{item.tiraj_dorit}</span></div>
                                <div className="flex-1 bg-yellow-50 border border-yellow-100 rounded px-1 py-0.5 flex justify-between"><span className="text-yellow-700">Calcul (Y):</span><span>{item.tiraj_calcul}</span></div>
                            </div>
                            <div className="mt-1 pt-1 border-t border-slate-100 grid grid-cols-2 gap-1 text-center">
                                <div><div className="text-[9px] text-slate-400 uppercase">Per Buc</div><div className="font-bold text-slate-700 text-xs">{priceUnit > 0 ? priceUnit.toFixed(2) : '-'} <span className="text-[8px]">{offerConfig.currency}</span></div></div>
                                <div><div className="text-[9px] text-green-600 uppercase font-bold">Total (X)</div><div className="font-bold text-green-700 text-sm leading-none">{priceTotal > 0 ? priceTotal.toFixed(2) : '-'} <span className="text-[9px]">{offerConfig.currency}</span></div></div>
                            </div>
                        </div>
                        {isSelected && <div className="absolute top-1 right-1 w-2 h-2 bg-blue-500 rounded-full"></div>}
                        <div className="absolute left-[105%] top-0 w-64 bg-slate-800 text-white text-xs p-3 rounded shadow-xl hidden group-hover:block z-50 whitespace-pre-wrap border border-slate-600"><div className="font-bold border-b border-slate-600 pb-1 mb-1 text-yellow-400">Specificații:</div>{item.descriere}</div>
                    </div>
                )})}
            </div>

            {/* WORKBENCH */}
            {activeItem && !activeItem.id.startsWith('missing') ? (
                <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
                    <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <div className="flex items-center gap-4">
                            <button onClick={() => setActiveModal('delivery')} className="flex items-center gap-2 hover:bg-orange-50 text-slate-600 px-2 py-1 rounded transition text-xs font-bold"><Truck size={14}/> Livrare</button>
                            <button onClick={() => setActiveModal('pricing')} className="flex items-center gap-2 bg-blue-100 text-blue-700 px-3 py-1 rounded transition text-xs font-bold border border-blue-200 shadow-sm"><Coins size={14}/> Preț / Tiraje</button>
                        </div>
                        <div className="flex gap-2 items-center">
                            <div className="flex bg-slate-100 rounded p-0.5 border border-slate-200"><button onClick={() => handleConfigChange({...offerConfig, currency: 'EUR'})} className={`px-2 py-1 text-xs font-bold rounded ${offerConfig.currency === 'EUR' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}`}>EUR</button><button onClick={() => handleConfigChange({...offerConfig, currency: 'RON'})} className={`px-2 py-1 text-xs font-bold rounded ${offerConfig.currency === 'RON' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}`}>RON</button></div>
                            <button onClick={() => handleConfigChange({...offerConfig, includeVAT: !offerConfig.includeVAT})} className={`px-3 py-1.5 text-xs font-bold rounded border flex items-center gap-1 transition ${offerConfig.includeVAT ? 'bg-green-100 text-green-700 border-green-300' : 'bg-white text-slate-500 border-slate-300'}`}>{offerConfig.includeVAT ? <Check size={12}/> : <X size={12}/>} TVA</button>
                        </div>
                    </div>

                    <div className="flex-1 flex flex-col p-6 overflow-y-auto">
                        <div className="flex items-center gap-2 mb-4">
                            <span className="text-xs font-bold text-slate-400 uppercase">Preset:</span>
                            <select className="bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 rounded px-2 py-1 outline-none w-48" onChange={(e) => applyPreset(e.target.value)} defaultValue=""><option value="" disabled>-- Alege --</option>{presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                            <button onClick={() => setActiveModal('presets')} className="p-1 hover:bg-slate-200 rounded text-slate-500"><Settings size={14}/></button>
                        </div>
                        <div className="mb-6 flex flex-row flex-wrap items-center gap-3 justify-start">
                            {activePills.map(pill => <div key={pill.id} onClick={(e) => handlePillClick(e, pill)} className={`px-4 py-2 rounded-full border ${pill.color} shadow-sm cursor-pointer hover:shadow-md transition-all select-none flex flex-col items-center min-w-[100px] relative group active:scale-95`} title="Click = Adaugă, Ctrl+Click = Editează"><span className="text-[10px] font-bold uppercase opacity-70 mb-0.5">{pill.label}</span><span className="font-mono font-bold text-sm">{pill.value?.toFixed(2)}</span></div>)}
                            <div className="flex gap-2">
                                <div className="px-3 py-2 rounded-full border bg-purple-50 text-purple-800 border-purple-200 shadow-sm flex flex-col items-center min-w-[90px] cursor-pointer hover:shadow-md active:scale-95" onClick={() => addToFormula({ type: 'var', label: 'Multiplicator', value: multiplicator, color: 'bg-purple-100 text-purple-800' })}><span className="text-[10px] font-bold uppercase opacity-70 mb-0.5">Multiplicator</span><input type="number" step="0.1" className="font-mono font-bold text-sm bg-transparent text-center w-16 border-b border-purple-300 focus:border-purple-600 outline-none" value={multiplicator} onClick={e => e.stopPropagation()} onChange={e => setMultiplicator(parseFloat(e.target.value) || 1)} /></div>
                                <div className="px-3 py-2 rounded-full border bg-teal-50 text-teal-800 border-teal-200 shadow-sm flex flex-col items-center min-w-[90px] cursor-pointer hover:shadow-md active:scale-95" onClick={() => addToFormula({ type: 'var', label: 'Discount %', value: rebate, color: 'bg-teal-100 text-teal-800' })}><span className="text-[10px] font-bold uppercase opacity-70 mb-0.5">Discount %</span><input type="number" className="font-mono font-bold text-sm bg-transparent text-center w-16 border-b border-teal-300 focus:border-teal-600 outline-none" value={rebate} onClick={e => e.stopPropagation()} onChange={e => setRebate(parseFloat(e.target.value) || 0)} /></div>
                            </div>
                            {customPills.map(pill => <div key={pill.id} onClick={() => addToFormula(pill)} className={`px-3 py-2 rounded-full border ${pill.color} shadow-sm cursor-pointer hover:shadow-md transition-all flex flex-col items-center min-w-[100px] relative group`}><input className="text-[10px] font-bold uppercase opacity-70 mb-0.5 bg-transparent text-center w-20 outline-none" value={pill.label} onClick={e => e.stopPropagation()} onChange={e => updateCustomPill(pill.id, 'label', e.target.value)} /><input type="number" className="font-mono font-bold text-sm bg-transparent text-center w-20 border-b border-pink-300 outline-none" value={pill.value} onClick={e => e.stopPropagation()} onChange={e => updateCustomPill(pill.id, 'value', parseFloat(e.target.value) || 0)} /><button onClick={(e) => removeCustomPill(pill.id, e)} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition"><X size={10}/></button></div>)}
                            <button onClick={addCustomPill} className="w-8 h-8 rounded-full border border-dashed border-slate-300 flex items-center justify-center text-slate-400 hover:border-blue-400 hover:text-blue-500 transition"><Plus size={16}/></button>
                        </div>
                        <div className="mt-auto">
                            <div className="flex justify-between items-end mb-2">
                                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Editor Formulă</div>
                                <div className="flex gap-1 items-center bg-slate-100 p-1 rounded-lg">
                                    <button onClick={() => moveCursor('left')} className="w-8 h-8 rounded hover:bg-white text-slate-600 flex items-center justify-center transition"><ArrowLeft size={14}/></button>
                                    <button onClick={() => moveCursor('right')} className="w-8 h-8 rounded hover:bg-white text-slate-600 flex items-center justify-center transition"><ArrowRight size={14}/></button>
                                    <div className="w-px h-4 bg-slate-300 mx-1"></div>
                                    <button onClick={backspaceFormula} className="w-8 h-8 rounded hover:bg-red-100 text-red-500 flex items-center justify-center transition"><Delete size={14}/></button>
                                    <button onClick={() => { setFormula([]); setCursorIndex(0); }} className="w-8 h-8 rounded hover:bg-red-100 text-red-500 flex items-center justify-center transition"><Trash2 size={14}/></button>
                                </div>
                                <div className="flex gap-1">{operators.map(op => <button key={op.label} onClick={() => addToFormula({type:'op', value:op.value, label:op.label})} className="w-8 h-8 rounded border bg-slate-50 font-mono font-bold text-slate-600 hover:bg-slate-100">{op.label}</button>)}</div>
                            </div>
                            <div className="h-24 w-full bg-white border-b-2 border-slate-300 relative flex items-center px-4 gap-1 overflow-x-auto custom-scrollbar shadow-inner rounded-t-lg">
                                {formula.map((token, idx) => (
                                    <React.Fragment key={idx}>
                                        {idx === cursorIndex && <div className="w-0.5 h-8 bg-blue-500 animate-pulse mx-0.5"></div>}
                                        <div className="flex items-center group relative cursor-pointer" onClick={() => setCursorIndex(idx + 1)}>{token.type === 'var' ? <div className={`px-3 py-1 rounded-full border text-xs font-bold ${token.color || 'bg-gray-100'} shadow-sm flex items-center gap-1 select-none`}>{token.label}</div> : <span className="font-mono text-lg font-bold text-slate-600 px-1 select-none">{token.label}</span>}</div>
                                    </React.Fragment>
                                ))}
                                {cursorIndex === formula.length && <div className="w-0.5 h-8 bg-blue-500 animate-pulse mx-0.5"></div>}
                            </div>
                            <div className="mt-4 flex justify-between items-center bg-green-50 p-4 rounded-xl border border-green-100 shadow-sm">
                                <div className="text-sm text-green-800 font-bold">Total Calculat (Live):</div>
                                <div className="text-right">
                                    <div className="text-3xl font-bold text-green-700 font-mono tracking-tight flex items-center gap-2 justify-end">= {(() => { let val = costProductieTotal; if(offerConfig.currency === 'RON') val = val * cursGlobal; if(offerConfig.includeVAT) val = val * 1.19; return val.toFixed(2); })()} <span className="text-lg text-green-600">{offerConfig.currency}</span></div>
                                    {offerConfig.includeVAT && <div className="text-xs text-green-600 font-bold opacity-70">Preț cu TVA (19%)</div>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : <div className="flex-1 flex items-center justify-center text-slate-400">Selectează un cartonaș valid de sus.</div>}

            {activeModal === 'delivery' && (
                <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
                        <div className="p-4 border-b bg-slate-50 flex justify-between items-center"><h3 className="font-bold text-lg flex items-center gap-2"><Truck size={18}/> Termene Livrare</h3><button onClick={() => setActiveModal(null)}><X size={20}/></button></div>
                        <div className="p-6 space-y-6">
                            <div className="flex items-center justify-between border-b pb-4">
                                <div className="flex items-center gap-2"><input type="checkbox" className="w-5 h-5 accent-blue-600" checked={deliveryData.hasSample} onChange={e => { const newData = {...deliveryData, hasSample: e.target.checked}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /><label className="font-bold text-slate-700">Necesită Mostră?</label></div>
                                {deliveryData.hasSample && <div className="flex items-center gap-2 bg-blue-50 px-3 py-1 rounded"><span className="text-sm text-slate-500">Zile execuție:</span><input type="number" className="w-12 text-center font-bold bg-transparent border-b border-blue-300 outline-none" value={deliveryData.sampleDays} onChange={e => { const newData = {...deliveryData, sampleDays: Number(e.target.value)}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /></div>}
                            </div>
                            <div className="flex items-center justify-between"><span className="font-bold text-slate-700">Durată Producție Totală:</span><div className="flex items-center gap-2 bg-green-50 px-3 py-1 rounded border border-green-100"><input type="number" className="w-12 text-center font-bold bg-transparent border-b border-green-300 outline-none text-green-700" value={deliveryData.productionDays} onChange={e => { const newData = {...deliveryData, productionDays: Number(e.target.value)}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /><span className="text-sm font-bold text-green-700">Zile Lucrătoare</span></div></div>
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                                <div className="flex items-center gap-2 mb-2"><input type="checkbox" className="w-4 h-4 accent-orange-500" checked={deliveryData.isStaggered} onChange={e => { const newData = {...deliveryData, isStaggered: e.target.checked}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /><label className="font-bold text-sm text-slate-700">Livrări Eșalonate (Parțiale)</label></div>
                                {deliveryData.isStaggered && <div className="ml-6 text-sm text-slate-600 flex items-center gap-2">Prima tranșă disponibilă după:<input type="number" className="w-12 text-center font-bold bg-white border border-slate-300 rounded px-1" value={deliveryData.firstDeliveryDays} onChange={e => { const newData = {...deliveryData, firstDeliveryDays: Number(e.target.value)}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /> zile.</div>}
                            </div>
                            <div><label className="text-xs font-bold text-slate-400 uppercase">Note Suplimentare (Apar în ofertă)</label><textarea className="w-full border p-2 rounded text-sm h-20 mt-1" placeholder="Ex: Livrarea se face la sediul clientului..." value={deliveryData.notes} onChange={e => { const newData = {...deliveryData, notes: e.target.value}; setDeliveryData(newData); syncToMainState({ detalii_livrare: newData }); }} /></div>
                        </div>
                        <div className="p-4 border-t bg-slate-50 flex justify-end"><button onClick={() => setActiveModal(null)} className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700 shadow flex items-center gap-2"><Save size={16}/> Gata</button></div>
                    </div>
                </div>
            )}
            
            {activeModal === 'pricing' && activeItem && (
                <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="p-4 border-b bg-slate-50 flex justify-between items-center"><h3 className="font-bold text-lg flex items-center gap-2"><Coins size={18} className="text-blue-600"/> Prețuri & Tiraje: {activeItem.articol}</h3><button onClick={() => setActiveModal(null)}><X size={20}/></button></div>
                        <div className="p-6 flex-1 overflow-y-auto">
                            <div className="mb-4 bg-blue-50 p-3 rounded text-sm text-blue-800 border border-blue-200">Cost Brut Producție (Fără Adaos/TVA): <b>{(costProductieTotal / (activeItem.tiraj_calcul || 1)).toFixed(2)} EUR / buc</b></div>
                            <table className="w-full text-sm">
                                <thead className="bg-slate-100 text-slate-500 font-bold border-b"><tr><th className="p-2 text-left">Descriere / Tip</th><th className="p-2 w-24 text-center">Cantitate</th><th className="p-2 w-32 text-center">Adaos / Discount</th><th className="p-2 w-32 text-right">Preț Final ({offerConfig.currency})</th><th className="p-2 w-10"></th></tr></thead>
                                <tbody className="divide-y">{priceGrid.map((row, idx) => (<tr key={row.id}><td className="p-2"><input className="w-full bg-transparent outline-none font-bold" value={row.label} onChange={e => { updateGridRow(idx, 'label', e.target.value); }} /></td><td className="p-2"><input type="number" className="w-full text-center bg-slate-50 border rounded px-1" value={row.qty} onChange={e => { updateGridRow(idx, 'qty', Number(e.target.value)); }} /></td><td className="p-2 flex items-center justify-center gap-1"><input type="number" className="w-16 text-center border-b border-slate-300 outline-none" value={row.adjustmentPercent} onChange={e => { updateGridRow(idx, 'adjustmentPercent', Number(e.target.value)); }} /><span className="text-slate-400">%</span></td><td className="p-2 text-right font-bold text-green-700">{row.finalPrice.toFixed(2)}</td><td className="p-2 text-center"><button onClick={() => removeGridRow(idx)} className="text-red-400 hover:text-red-600"><Trash2 size={14}/></button></td></tr>))}</tbody>
                            </table>
                            <button onClick={addGridRow} className="mt-3 text-xs flex items-center gap-1 text-blue-600 hover:underline"><ListPlus size={14}/> Adaugă Tiraj Alternativ</button>
                        </div>
                        <div className="p-4 border-t bg-slate-50 flex justify-end"><button onClick={savePricingNow} className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 shadow">Gata</button></div>
                    </div>
                </div>
            )}
            
            {activeModal === 'presets' && <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"><div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6"><div className="flex justify-between mb-4"><h3 className="font-bold text-lg">Administrare Preseturi</h3><button onClick={() => setActiveModal(null)}><X/></button></div><div className="space-y-2 max-h-60 overflow-y-auto">{presets.map(p => <div key={p.id} className="flex justify-between items-center p-2 border rounded hover:bg-slate-50"><span className="text-sm font-bold">{p.name}</span><button onClick={() => deletePreset(p.id)} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={14}/></button></div>)}</div><button onClick={saveNewPreset} className="mt-4 w-full border border-dashed border-blue-300 text-blue-600 py-2 rounded text-sm font-bold hover:bg-blue-50">+ Salvează Formula Curentă ca Preset</button></div></div>}
            
            {/* PEEK CLIENT MODAL */}
            {showClientPeek && clientInfo && (
                <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm flex items-center justify-center p-6">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 relative animate-in fade-in zoom-in-95">
                        <button onClick={() => setShowClientPeek(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"><X size={20}/></button>
                        <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Eye size={20} className="text-blue-500"/> Detalii Client: {clientInfo.nume}</h3>
                        <div className="space-y-3 text-sm text-slate-600">
                            <p className="border-b pb-2"><strong>CUI:</strong> {clientInfo.cui || '-'}</p>
                            <p className="border-b pb-2"><strong>Telefon:</strong> {clientInfo.telefon || '-'}</p>
                            <p className="border-b pb-2"><strong>Email:</strong> {clientInfo.email || '-'}</p>
                            <p className="border-b pb-2"><strong>Adresă:</strong> {clientInfo.adresa || '-'}</p>
                            <div className="bg-yellow-50 p-3 rounded border border-yellow-100 mt-2">
                                <span className="font-bold text-yellow-800 flex items-center gap-2"><Info size={14}/> Prețuri Preferențiale / Note:</span>
                                <p className="mt-1 text-slate-700 whitespace-pre-wrap">{clientInfo.mentiuni || "Nu există mențiuni speciale."}</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

TabOfertare.displayName = 'TabOfertare';
export default TabOfertare;
