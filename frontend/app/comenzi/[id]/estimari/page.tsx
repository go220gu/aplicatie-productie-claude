"use client";
import { allowAppNavigation } from '@/lib/saveFeedback';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { loadProcessCurrency } from '@/lib/processPricing';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { Save, Plus, Layers, RefreshCw, Box, Trash2, ChevronRight, Link as LinkIcon, X, Check, Calculator } from 'lucide-react';
import TabProiectare from './TabProiectare';
import TabOfertare, { TabOfertareHandle } from './TabOfertare';
import TabAprovizionare from './TabAprovizionare';
import Breadcrumbs from '@/components/Breadcrumbs';
import PageSkeleton from '@/components/ui/PageSkeleton';
import { sendFromRule } from '@/lib/notifications';
import Link from 'next/link';
import EstimateWorkspaceTabs, { type EstimateWorkspaceView } from '@/components/EstimateWorkspaceTabs';

export type MaterialEstimare = {
    id: string; 
    tip: 'material' | 'proces' | 'ambalare';
    nume: string;
    format?: string;
    cantitate_necesara: number | null;
    um: string;
    pret_unitar: number | null;
    pret_magazie?: number;
    moneda: 'RON' | 'EUR';
    total_cost: number | null;
    status_aprov?: 'necomandat' | 'comandat' | 'stoc';
    eta?: string;
    link_achizitie?: string[];
};

export type EstimareData = {
    id?: string;
    articol_id?: string;
    nume_varianta: string;
    curs_folosit: number;
    descriere_tehnica?: string;
    imagine_referinta?: string | null;
    fisier_nou?: File | null;
    materiale: MaterialEstimare[];
    procese: MaterialEstimare[];
    ambalare: MaterialEstimare[];
    marja_globala: number;
    tva_inclus: boolean;
    tiraj_calcul: number;
    selectata?: boolean;
    detalii_livrare?: any;
    price_grid?: any[];
    formula_config?: any;
};

export type ArticolData = {
    id: string;
    nume: string;
    tiraj: number; 
    descriere: string;
    tiraj_calcul_activ?: number;
};

export default function PaginaEstimari() {
    const params = useParams();
    const searchParams = useSearchParams();
    const comandaId = params.id as string;
    const searchParamsTab = searchParams.get('tab');
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [viewMode, setViewMode] = useState<EstimateWorkspaceView>(searchParamsTab === 'aprovizionare' ? 'aprovizionare' : searchParamsTab === 'oferta' ? 'oferta' : 'item');
    const [loading, setLoading] = useState(true);
    const [loadingZona, setLoadingZona] = useState(false);
    
    // Curs Global
    const [cursGlobal, setCursGlobal] = useState(4.97);
    const [clientInfo, setClientInfo] = useState<any>(null);
    const [comandaDetalii, setComandaDetalii] = useState<{ client: string, titlu: string, ibee_id: string }>({ client: '', titlu: '', ibee_id: '' });

    const [articole, setArticole] = useState<ArticolData[]>([]);
    const [activeArticolId, setActiveArticolId] = useState<string | null>(null);
    const [variante, setVariante] = useState<any[]>([]); 
    const [currentVariantaId, setCurrentVariantaId] = useState<string | null>(null);

    const [estimareCurenta, setEstimareCurenta] = useState<EstimareData>({ nume_varianta: "Standard", curs_folosit: 4.97, materiale: [], procese: [], ambalare: [], marja_globala: 30, tva_inclus: false, tiraj_calcul: 1, descriere_tehnica: "", imagine_referinta: null, fisier_nou: null });
    const [stocMateriale, setStocMateriale] = useState<any[]>([]);
    const [stocFormate, setStocFormate] = useState<any[]>([]);
    const [proceseDefinite, setProceseDefinite] = useState<any[]>([]);

    // Image selections already change imagine_referinta (the preview); the pending File is transport state.
    const save = useManualSave({ ...estimareCurenta, fisier_nou: undefined }, `estimate:${comandaId}:${estimareCurenta.id || ''}`, viewMode === 'item' && !!estimareCurenta.id && !loading && !loadingZona);
    useUnsavedChanges(() => save.hasChanges() || save.isSaving());
    const isSelectingRef = useRef(false);
    const lastArticolRef = useRef<string | null>(null);
    const changingViewRef = useRef(false);
    const tabOfertareRef = useRef<TabOfertareHandle>(null);

    useEffect(() => { const blockShortcuts = (e: KeyboardEvent) => { const target = e.target as HTMLElement; if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return; if (['1','2','3','4','5','6','7'].includes(e.key)) e.stopPropagation(); }; window.addEventListener('keydown', blockShortcuts, true); return () => window.removeEventListener('keydown', blockShortcuts, true); }, []);
    useEffect(() => { loadBaseData(); }, [comandaId]);
    useEffect(() => {
        const tab = searchParams.get('tab');
        if (tab === 'aprovizionare' || tab === 'oferta') {
            setViewMode(tab);
            setActiveArticolId(null);
            setLoadingZona(true);
            (async () => {
                try {
                    const allItems = await pb.collection('estimari_articole').getFullList({ filter: `comanda_id="${comandaId}"` });
                    const superMateriale: MaterialEstimare[] = [];
                    const superProcese: MaterialEstimare[] = [];
                    const superAmbalare: MaterialEstimare[] = [];
                    let totalTiraj = 0;
                    for (const item of allItems) {
                        const estimates = await pb.collection('estimari').getList(1, 1, { filter: `articol_id="${item.id}" && selectata=true` });
                        if (estimates.items.length > 0) {
                            const rec = estimates.items[0];
                            if (rec.json_materiale) superMateriale.push(...rec.json_materiale);
                            if (rec.json_procese) superProcese.push(...rec.json_procese);
                            if (rec.json_ambalare) superAmbalare.push(...rec.json_ambalare);
                            totalTiraj += (rec.setari_financiare?.tiraj || 0);
                        }
                    }
                    setEstimareCurenta(prev => ({ ...prev, nume_varianta: "CENTRALIZATOR", curs_folosit: prev.curs_folosit, materiale: superMateriale, procese: superProcese, ambalare: superAmbalare, marja_globala: 0, tva_inclus: true, tiraj_calcul: totalTiraj || 1 }));
                } catch (e) { console.error(e); }
                finally { setLoadingZona(false); }
            })();
        }
    }, [comandaId, searchParams]);

    const refetchMateriale = async () => {
        try {
            const [matRes, formRes] = await Promise.all([
                pb.collection('materiale').getFullList({ sort: 'nume', expand: 'formate_suportate' }),
                pb.collection('formate').getFullList({ sort: 'nume' }),
            ]);
            setStocMateriale(matRes);
            setStocFormate(formRes);
        } catch (e) { console.error(e); }
    };

    const loadBaseData = async () => {
        setLoading(true);
        try {
            const [matRes, formRes, procRes, cmdRes] = await Promise.all([ pb.collection('materiale').getFullList({ sort: 'nume', expand: 'formate_suportate' }), pb.collection('formate').getFullList({ sort: 'nume' }), Promise.all([pb.collection('procese_definitii').getFullList({ sort: 'nume' }), loadProcessCurrency(pb)]).then(([processes, currency]) => processes.map(process => ({ ...process, moneda: currency }))), pb.collection('comenzi').getOne(comandaId) ]);
            setStocMateriale(matRes); setStocFormate(formRes); setProceseDefinite(procRes); 
            setComandaDetalii({ client: cmdRes.client || '', titlu: cmdRes.titlu || '', ibee_id: cmdRes.ibee_id || '' });
            
            // @ts-ignore
            if ((cmdRes.curs_preferential || cmdRes.curs_la_data_comenzii) > 0) {
                setCursGlobal(cmdRes.curs_preferential || cmdRes.curs_la_data_comenzii);
            }

            if (cmdRes.client_ref) { try { const cData = await pb.collection('clienti').getOne(cmdRes.client_ref); setClientInfo(cData); } catch(e) {} }
            await refreshArticole();
        } catch (e) { console.error(e); } finally { setLoading(false); }
    };

    const updateCursBNR = async () => { 
        try { 
            // API Stabil JSON
            const res = await fetch('https://api.exchangerate-api.com/v4/latest/EUR');
            if(!res.ok) throw new Error("Eroare rețea");
            const data = await res.json();
            
            if(data && data.rates && data.rates.RON) {
                const val = parseFloat(data.rates.RON.toFixed(4));
                setCursGlobal(val);
                // Salvam automat
                await pb.collection('comenzi').update(comandaId, { curs_preferential: val });
                alert(`Curs BNR Actualizat: ${val} RON`); 
            } else {
                throw new Error("Format necunoscut");
            }
        } catch(e) { 
            console.error(e);
            alert("Nu s-a putut prelua cursul automat. Te rugăm să introduci manual."); 
        } 
    };

    const handleCursChange = (val: number) => { setCursGlobal(val); };
    const saveCursDB = async () => { try { await pb.collection('comenzi').update(comandaId, { curs_preferential: cursGlobal }); } catch(e) {} };

    // Persistare curs la schimbare (debounce) ca să se salveze și fără blur
    useEffect(() => {
        if (!comandaId || !cursGlobal || cursGlobal <= 0) return;
        const t = setTimeout(() => {
            pb.collection('comenzi').update(comandaId, { curs_preferential: cursGlobal }).catch(() => {});
        }, 800);
        return () => clearTimeout(t);
    }, [comandaId, cursGlobal]);

    const handleSaveGlobalOffer = async () => {
        await saveCursDB();
        if (tabOfertareRef.current) { await tabOfertareRef.current.saveOfferData(); }
    };

    const refreshArticole = async () => {
        try {
            const items = await pb.collection('estimari_articole').getFullList({ filter: `comanda_id="${comandaId}"`, sort: 'created' });
            const mapped: ArticolData[] = await Promise.all(items.map(async (rec: any) => {
                let tirajCalc = 0;
                try { 
                    // Luam varianta selectata sau ultima creata
                    const estList = await pb.collection('estimari').getList(1, 1, { filter: `articol_id="${rec.id}"`, sort: '-selectata,-created' });
                    if(estList.items.length > 0 && estList.items[0].setari_financiare) {
                        tirajCalc = estList.items[0].setari_financiare.tiraj;
                    }
                } catch(e) {}
                return { id: rec.id, nume: rec.nume, tiraj: Number(rec.tiraj)||0, descriere: rec.descriere||"", tiraj_calcul_activ: tirajCalc || (Number(rec.tiraj)||1) };
            }));
            setArticole(mapped);
            if (viewMode === 'item' && mapped.length > 0 && !activeArticolId) { selecteazaArticol(mapped[0].id, false); } 
            else if (mapped.length === 0) { setActiveArticolId(null); setVariante([]); }
        } catch(e) {}
    };

    // ✅ FIX: Salvare Robusta Tiraj Calculat (Y)
    const updateTirajEstimareDB = async (artId: string, val: number) => {
        try {
            // Actualizam UI instant
            setArticole(prev => prev.map(a => a.id === artId ? { ...a, tiraj_calcul_activ: val } : a));

            // Cautam estimarea activa
            const estList = await pb.collection('estimari').getList(1, 1, { filter: `articol_id="${artId}"`, sort: '-selectata,-created' });
            
            if (estList.items.length > 0) {
                const est = estList.items[0];
                const newSetari = { ...est.setari_financiare, tiraj: val };
                await pb.collection('estimari').update(est.id, { setari_financiare: newSetari });
                
                // Daca e incarcata in editor, actualizam si acolo
                if (estimareCurenta.id === est.id) setEstimareCurenta(prev => ({...prev, tiraj_calcul: val}));
            }
        } catch(e) { console.error("Eroare salvare tiraj Y", e); }
    };

    const salveazaEstimareCurenta = async (silent = false): Promise<boolean> => {
        if (!estimareCurenta.id) return true;
        if (silent && !save.hasChanges() && !save.isSaving()) return true;
        const ticket = save.begin();
        if (!ticket) return false;
        const formData = new FormData();
        formData.append('nume_varianta', estimareCurenta.nume_varianta);
        formData.append('descriere_tehnica', estimareCurenta.descriere_tehnica || "");
        formData.append('setari_financiare', JSON.stringify({ curs: estimareCurenta.curs_folosit, marja: estimareCurenta.marja_globala, tva: estimareCurenta.tva_inclus, tiraj: estimareCurenta.tiraj_calcul }));
        formData.append('json_materiale', JSON.stringify(estimareCurenta.materiale));
        formData.append('json_procese', JSON.stringify(estimareCurenta.procese));
        formData.append('json_ambalare', JSON.stringify(estimareCurenta.ambalare));
        if (estimareCurenta.fisier_nou) formData.append('imagine_referinta', estimareCurenta.fisier_nou);
        try {
            const record = await pb.collection('estimari').update(estimareCurenta.id, formData);
            setVariante(previous => previous.map(variant => variant.id === record.id ? record : variant));
            setArticole(previous => previous.map(article => article.id === estimareCurenta.articol_id ? { ...article, tiraj_calcul_activ: estimareCurenta.tiraj_calcul } : article));
            setEstimareCurenta(previous => previous.id === estimareCurenta.id && previous.fisier_nou === estimareCurenta.fisier_nou ? { ...previous, fisier_nou: null } : previous);
        } catch (error) {
            save.failed(ticket, 'Estimarea nu a fost salvată. Datele au rămas în editor; încearcă din nou. ' + (error instanceof Error ? error.message : String(error)));
            return false;
        }
        let message = 'Consumurile au fost salvate.';
        try {
            const user = pb.authStore.model as { nume_complet?: string; name?: string; email?: string } | null;
            await sendFromRule('estimari_modificate', { titlu: comandaDetalii.titlu, client: comandaDetalii.client, nume_utilizator: user?.nume_complet || user?.name || user?.email || 'Utilizator' }, { comandaId, link: `/comenzi/${comandaId}/estimari` });
        } catch { message += ' Notificarea nu a putut fi trimisă.'; }
        save.saved(ticket, message);
        // Preserve any changes made while the request was running. Never switch away from them.
        return !save.hasChanges();
    };

    const selecteazaArticol = async (articolId: string, shouldSave = true) => {
        if (viewMode === 'aprovizionare' && !allowAppNavigation()) return;
        if(isSelectingRef.current) return; isSelectingRef.current = true;
        if (shouldSave && viewMode === 'item' && activeArticolId && estimareCurenta.id && !await salveazaEstimareCurenta(true)) { isSelectingRef.current = false; return; }
        lastArticolRef.current = articolId;
        setViewMode('item'); setActiveArticolId(articolId); setLoadingZona(true);
        try { const versions = await pb.collection('estimari').getFullList({ filter: `articol_id="${articolId}"`, sort: 'created' }); setVariante(versions); if (versions.length > 0) { const selected = versions.find(v => v.selectata) || versions[0]; incarcaVariantaInEditor(selected); } else { await creeazaVariantaDefault(articolId); } } catch(e) { console.error(e); } finally { setLoadingZona(false); isSelectingRef.current = false; }
    };

    const creeazaVariantaDefault = async (artId: string) => {
        const art = articole.find(a => a.id === artId);
        const tirajInitial = art ? art.tiraj : 1;
        const payload = { comanda_id: comandaId, articol_id: artId, nume_varianta: "Standard", selectata: true, json_materiale: [], descriere_tehnica: "", setari_financiare: { curs: 4.97, marja: 30, tiraj: tirajInitial } };
        try { const rec = await pb.collection('estimari').create(payload); setVariante([rec]); incarcaVariantaInEditor(rec); } catch(e) { console.error(e); }
    };

    const incarcaVariantaInEditor = (record: any) => {
        setCurrentVariantaId(record.id);
        const imgUrl = record.imagine_referinta ? pb.files.getUrl(record, record.imagine_referinta) : null;
        setEstimareCurenta({ id: record.id, articol_id: record.articol_id, nume_varianta: record.nume_varianta, selectata: record.selectata, curs_folosit: record.setari_financiare?.curs || 4.97, imagine_referinta: imgUrl, fisier_nou: null, descriere_tehnica: record.descriere_tehnica || "", materiale: record.json_materiale || [], procese: record.json_procese || [], ambalare: record.json_ambalare || [], marja_globala: record.setari_financiare?.marja ?? 30, tva_inclus: !!record.setari_financiare?.tva, tiraj_calcul: record.setari_financiare?.tiraj || 1 });
    };

    const schimbaVarianta = async (record: (typeof variante)[number]) => {
        if (record.id === currentVariantaId || isSelectingRef.current) return;
        isSelectingRef.current = true;
        try {
            if (await salveazaEstimareCurenta(true)) {
                // The destination may have been saved earlier: fetch its current contents.
                const fresh = await pb.collection('estimari').getOne(record.id);
                incarcaVariantaInEditor(fresh);
            }
        } catch (error) { save.failed(null, error); }
        finally { isSelectingRef.current = false; }
    };
    const adaugaArticolDirect = async () => {
        if (viewMode === 'aprovizionare' && !allowAppNavigation()) return; 
        if (viewMode === 'item' && estimareCurenta.id && !await salveazaEstimareCurenta(true)) return;
        try { const artRec = await pb.collection('estimari_articole').create({ comanda_id: comandaId, nume: "Articol Nou", tiraj: 1 }); await pb.collection('estimari').create({ comanda_id: comandaId, articol_id: artRec.id, nume_varianta: "Standard", selectata: true, descriere_tehnica: "", setari_financiare: { curs: 4.97, marja: 30, tiraj: 1 } }); await refreshArticole(); selecteazaArticol(artRec.id, false); } catch (e) { alert("Eroare creare."); } 
    };
    const creeazaVariantaNoua = async () => { if (!activeArticolId) return alert("Selectează un articol mai întâi!"); if (!await salveazaEstimareCurenta(true)) return; const nume = prompt("Nume variantă nouă:", `V${variante.length + 1}`); if(!nume) return; const payload = { comanda_id: comandaId, articol_id: activeArticolId, nume_varianta: nume, selectata: false, json_materiale: [], descriere_tehnica: "", setari_financiare: { curs: estimareCurenta.curs_folosit, marja: 30, tiraj: estimareCurenta.tiraj_calcul } }; try { const rec = await pb.collection('estimari').create(payload); setVariante([...variante, rec]); incarcaVariantaInEditor(rec); } catch (e: any) { alert("Eroare: " + e.message); } };
    const redenumesteVarianta = async (id: string, oldName: string) => { const newName = prompt("Redenumire:", oldName); if (!newName) return; try { await pb.collection('estimari').update(id, { nume_varianta: newName }); setVariante(prev => prev.map(v => v.id === id ? { ...v, nume_varianta: newName } : v)); if (id === currentVariantaId) setEstimareCurenta(prev => ({ ...prev, nume_varianta: newName })); } catch (e) { alert("Eroare."); } };
    const stergeVarianta = async (id: string, e: React.MouseEvent) => { e.stopPropagation(); if (!confirm("Stergi varianta?")) return; try { await pb.collection('estimari').delete(id); const newVariante = variante.filter(v => v.id !== id); setVariante(newVariante); if (id === currentVariantaId && newVariante.length > 0) incarcaVariantaInEditor(newVariante[0]); } catch (e) { alert("Eroare."); } };
    const updateArticolDB = async (id: string, field: string, val: any) => { try { await pb.collection('estimari_articole').update(id, { [field]: val }); } catch(e){} };
    const stergeArticol = async (id: string, e: React.MouseEvent) => { e.stopPropagation(); if(!confirm("Stergi articolul?")) return; await pb.collection('estimari_articole').delete(id); await refreshArticole(); if(id === activeArticolId) setActiveArticolId(null); };
    const incarcaGlobal = async (mod: 'oferta' | 'aprovizionare') => { if (viewMode === 'aprovizionare' && !allowAppNavigation()) return; if (viewMode === 'item' && activeArticolId && estimareCurenta.id) { if (!await salveazaEstimareCurenta(true)) return; } setLoadingZona(true); setActiveArticolId(null); setViewMode(mod); try { const allItems = await pb.collection('estimari_articole').getFullList({ filter: `comanda_id="${comandaId}"` }); const superMateriale: MaterialEstimare[] = []; const superProcese: MaterialEstimare[] = []; const superAmbalare: MaterialEstimare[] = []; let totalTiraj = 0; for (const item of allItems) { const estimates = await pb.collection('estimari').getList(1, 1, { filter: `articol_id="${item.id}" && selectata=true` }); if (estimates.items.length > 0) { const rec = estimates.items[0]; if(rec.json_materiale) superMateriale.push(...rec.json_materiale); if(rec.json_procese) superProcese.push(...rec.json_procese); if(rec.json_ambalare) superAmbalare.push(...rec.json_ambalare); totalTiraj += (rec.setari_financiare?.tiraj || 0); } } setEstimareCurenta({ nume_varianta: "CENTRALIZATOR", curs_folosit: 4.97, materiale: superMateriale, procese: superProcese, ambalare: superAmbalare, marja_globala: 0, tva_inclus: true, tiraj_calcul: totalTiraj || 1 }); } catch(e) { console.error(e); } finally { setLoadingZona(false); } };
    const changeWorkspaceView = async (next: EstimateWorkspaceView) => {
        if (next === viewMode || loadingZona || changingViewRef.current || isSelectingRef.current) return;
        changingViewRef.current = true;
        try {
            if (next === 'item') {
                const article = articole.find(item => item.id === lastArticolRef.current) || articole[0];
                if (article) await selecteazaArticol(article.id);
                else if (viewMode !== 'aprovizionare' || allowAppNavigation()) { setViewMode('item'); setActiveArticolId(null); }
            } else await incarcaGlobal(next);
        } finally { changingViewRef.current = false; }
    };
    const copyLink = () => {
        const url = new URL(window.location.href);
        if (viewMode === 'item') url.searchParams.delete('tab');
        else url.searchParams.set('tab', viewMode);
        navigator.clipboard.writeText(url.toString()); alert("Link copiat!");
    };
    const currentArticolName = articole.find(a => a.id === activeArticolId)?.nume || '';

    if(loading) return <PageSkeleton />;

    return (
        <div className="flex h-screen bg-slate-50 text-slate-800 overflow-hidden">
            <Sidebar onToggle={(open) => setIsSidebarOpen(open)} />
            <div className={`flex flex-1 min-w-0 flex-col h-full overflow-hidden transition-all duration-300 ${isSidebarOpen ? 'ml-64' : 'ml-0'}`}>
                <header className="shrink-0 border-b border-slate-200 bg-white px-3 pt-3 md:px-6">
                    <Breadcrumbs items={[{ label: 'Comenzi', href: '/comenzi' }, { label: comandaDetalii?.titlu || 'Fișă', href: `/comenzi/${comandaId}` }, { label: 'Estimare și materiale', href: undefined }]} />
                    <div className="mt-2 flex min-w-0 items-center justify-between gap-3">
                        <div className="min-w-0"><h1 className="truncate text-base font-semibold text-slate-800" title={comandaDetalii.titlu}>{comandaDetalii.titlu || 'Estimare și materiale'}</h1><p className="truncate text-xs text-slate-500">{comandaDetalii.ibee_id && <span className="mr-2 font-mono">#{comandaDetalii.ibee_id}</span>}{comandaDetalii.client}</p></div>
                        <Link href={`/comenzi/${comandaId}`} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Fișa comenzii</Link>
                    </div>
                    <EstimateWorkspaceTabs active={viewMode} onChange={changeWorkspaceView} busy={loadingZona} />
                </header>
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
                    {viewMode === 'item' && <aside aria-label="Articolele estimării" className="max-h-48 w-full shrink-0 overflow-hidden border-b border-slate-200 bg-white md:max-h-none md:w-64 md:border-b-0 md:border-r flex flex-col">
                        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center"><h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Articole</h2><button onClick={adaugaArticolDirect} className="text-blue-600 hover:bg-blue-50 p-1.5 rounded-lg transition"><Plus size={20}/></button></div>
                        <div className="flex-1 overflow-y-auto p-3 space-y-3">
                            {articole.map((art, idx) => (
                                <div key={art.id} onClick={() => selecteazaArticol(art.id)} className={`p-3 rounded-lg border transition-all cursor-pointer relative group ${activeArticolId === art.id && viewMode === 'item' ? 'bg-indigo-50 border-indigo-300 shadow-md transform scale-[1.02]' : 'bg-white border-slate-200 hover:border-indigo-200'}`}>
                                    <div className="flex justify-between items-start mb-2"><div className="flex items-center gap-2 w-full"><span className="text-xs font-bold text-slate-300">#{idx+1}</span><input className="font-bold text-sm bg-transparent outline-none w-full focus:text-indigo-700" value={art.nume} onChange={(e) => { const newArts = [...articole]; newArts[idx].nume = e.target.value; setArticole(newArts); }} onBlur={(e) => updateArticolDB(art.id, 'nume', e.target.value)} onClick={(e) => e.stopPropagation()} /></div><button onClick={(e) => stergeArticol(art.id, e)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 p-1"><Trash2 size={14}/></button></div>
                                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1"><span className="font-semibold flex items-center gap-1"><Layers size={12}/> Tiraj cerut (X):</span><div className="flex items-center"><input type="number" className="w-16 bg-slate-100 rounded px-1 text-right outline-none focus:bg-white focus:ring-1 ring-indigo-200 font-bold text-indigo-700" value={art.tiraj} onChange={(e) => { const newArts = [...articole]; newArts[idx].tiraj = Number(e.target.value); setArticole(newArts); }} onBlur={(e) => updateArticolDB(art.id, 'tiraj', Number(e.target.value))} onClick={(e) => e.stopPropagation()} /><span className="ml-1 text-[10px]">buc</span></div></div>
                                    <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-50 rounded px-1 py-0.5"><span className="font-semibold flex items-center gap-1"><Calculator size={12}/> Calcul pentru (Y):</span><div className="flex items-center"><input type="number" className="w-16 bg-transparent text-right outline-none font-bold text-slate-600 focus:text-blue-600" value={art.tiraj_calcul_activ} onChange={(e) => { const v=Number(e.target.value); const l=[...articole]; l[idx].tiraj_calcul_activ=v; setArticole(l); }} onBlur={(e) => updateTirajEstimareDB(art.id, Number(e.target.value))} onClick={(e)=>e.stopPropagation()} /><span className="ml-1 text-[10px]">buc</span></div></div>
                                </div>
                            ))}
                        </div>
                        <details className="shrink-0 border-t border-slate-200 p-3 text-xs text-slate-500">
                            <summary className="cursor-pointer">Instrumente anterioare</summary>
                            <p className="mt-2">Listele completate în vechiul formular rămân disponibile separat.</p>
                            <Link href={`/comenzi/${comandaId}/necesar`} className="mt-2 inline-block font-semibold text-indigo-700 hover:underline">Deschide necesarul anterior</Link>
                        </details>
                    </aside>}
                    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-slate-50 relative">
                        <div className="bg-white border-b border-slate-200 px-3 md:px-5 py-2 flex flex-wrap justify-between items-center gap-2 shrink-0">
                            <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto">
                                {viewMode === 'item' && activeArticolId && (<><span className="text-xs font-bold text-slate-400 uppercase mr-2">Versiuni:</span><div className="flex items-center gap-1">{variante.map(v => (<div key={v.id} onClick={() => schimbaVarianta(v)} onDoubleClick={() => redenumesteVarianta(v.id, v.nume_varianta)} className={`group relative px-3 py-1.5 rounded-md text-xs font-bold border transition whitespace-nowrap flex items-center gap-1 cursor-pointer select-none ${currentVariantaId === v.id ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{v.selectata && <span>⭐</span>} {v.nume_varianta}{variante.length > 1 && (<span onClick={(e) => stergeVarianta(v.id, e)} className={`ml-2 p-0.5 rounded-full hover:bg-red-500 hover:text-white transition opacity-0 group-hover:opacity-100 ${currentVariantaId === v.id ? 'text-indigo-200' : 'text-slate-400'}`}><X size={10}/></span>)}</div>))}</div><button onClick={creeazaVariantaNoua} className="text-green-600 hover:bg-green-50 p-1 rounded"><Plus size={16}/></button></>)}
                                {viewMode === 'oferta' && <span className="font-bold text-green-700 text-lg">💰 Centralizator Ofertă</span>}
                                {viewMode === 'aprovizionare' && <span className="font-bold text-orange-700 text-lg">📦 Centralizator Aprovizionare</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="flex items-center bg-yellow-50 px-2 py-1 rounded border border-yellow-200 text-xs gap-1"><span className="font-bold text-slate-500 hidden xl:inline">Curs:</span><input type="number" className="w-16 bg-transparent font-bold border-b border-slate-300 outline-none text-center" value={cursGlobal} onChange={(e) => handleCursChange(parseFloat(e.target.value))} onBlur={saveCursDB} /><button onClick={updateCursBNR} title="Actualizează Curs (API)" className="hover:text-blue-600 p-1 rounded hover:bg-yellow-100"><RefreshCw size={12}/></button><button onClick={copyLink} title="Copiază Link" className="hover:text-blue-600 p-1 rounded hover:bg-yellow-100 ml-1 border-l border-yellow-200"><LinkIcon size={12}/></button></div>
                                <div className="h-6 w-px bg-slate-200 mx-1"></div>
                                {viewMode === 'oferta' && (<button onClick={handleSaveGlobalOffer} className="flex items-center gap-1 bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-green-700 shadow-sm transition"><Save size={14}/> Salvează Ofertă</button>)}

                                {viewMode === 'item' && (<button disabled={save.saving} onClick={() => salveazaEstimareCurenta(false)} className="flex items-center gap-1 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 shadow-sm transition"><Save size={14}/> Salvează</button>)}
                            </div>
                        </div>
                        {viewMode === 'item' && activeArticolId && <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2"><SaveFeedback {...save} onDismiss={save.clearMessage} cleanLabel="Consumuri fără modificări nesalvate" /></div>}
                        <div className="flex-1 min-h-0 overflow-hidden relative">
                            {loadingZona && <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-50 flex items-center justify-center"><div className="animate-spin text-indigo-600">⏳</div></div>}
                            {viewMode === 'item' && activeArticolId && (<TabProiectare data={estimareCurenta} updateData={setEstimareCurenta} stocMateriale={stocMateriale} stocFormate={stocFormate} proceseDefinite={proceseDefinite} clientInfo={clientInfo} numeArticol={currentArticolName} comandaDetalii={comandaDetalii} onMaterialAdded={refetchMateriale} />)}
                            {viewMode === 'oferta' && (<TabOfertare ref={tabOfertareRef} comandaId={comandaId} clientInfo={clientInfo} cursGlobal={cursGlobal} />)}
                            {viewMode === 'aprovizionare' && <TabAprovizionare data={estimareCurenta} updateData={setEstimareCurenta} />}
                            {viewMode === 'item' && !activeArticolId && <div className="h-full flex items-center justify-center text-slate-400 font-bold">Selectează un articol sau adaugă unul cu butonul +.</div>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
