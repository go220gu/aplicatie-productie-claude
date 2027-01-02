"use client";
import GhidPagina from '@/components/GhidPagina';
import { allowAppNavigation } from '@/lib/saveFeedback';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { loadProcessCurrency } from '@/lib/processPricing';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePermissions } from '@/hooks/usePermissions';
import AsistentAI from '@/components/asistent/AsistentAI';
import type { Aplicat } from '@/components/asistent/PropunereAI';
import ProduseReferinta from '@/components/estimare/ProduseReferinta';
import AlegeProduse, { type ProdusPus } from '@/components/estimare/AlegeProduse';
import pb from '@/lib/pocketbase';
import Sidebar from "@/components/Sidebar";
import { Save, Plus, RefreshCw, Trash2, Link as LinkIcon, X, LoaderCircle, Package, PackagePlus, PanelRightClose, PanelRightOpen, Sparkles, Star } from 'lucide-react';
import TabProiectare from './TabProiectare';
import { apel, comercial, mesajEroare } from '@/lib/apel';
import { citesteSetariFirma } from '@/lib/setariFirma';
import TabOfertare, { TabOfertareHandle } from './TabOfertare';
import TabAprovizionare from './TabAprovizionare';
import Breadcrumbs from '@/components/Breadcrumbs';
import PageSkeleton from '@/components/ui/PageSkeleton';
import { sendFromRule } from '@/lib/notifications';
import Link from 'next/link';
import DetaliiCerere from '@/components/comercial/DetaliiCerere';
import EstimateWorkspaceTabs, { type EstimateWorkspaceView } from '@/components/EstimateWorkspaceTabs';

export type { MaterialEstimare, EstimareData, ArticolData } from '@/lib/estimateTypes';
import type { MaterialEstimare, EstimareData, ArticolData, EstimateRecord, EstimateClient, StockMaterial, StockFormat, ProcessDefinition } from '@/lib/estimateTypes';

/** Estimarea și materialele unei comenzi sau ale unei cereri. Încorporat în altă pagină, își lasă în afară meniul și titlul. */
export default function ModulEstimare({ comandaId, incorporat = false }: { comandaId: string; incorporat?: boolean }) {
    const searchParams = useSearchParams(), router = useRouter(), { can } = usePermissions(), [catalog, setCatalog] = useState(false), [asistent, setAsistent] = useState(() => searchParams.get('asistent') === '1');
    const searchParamsTab = searchParams.get('tab');
    const [viewMode, setViewMode] = useState<EstimateWorkspaceView>(searchParamsTab === 'aprovizionare' ? 'aprovizionare' : searchParamsTab === 'oferta' ? 'oferta' : 'item');
    const [loading, setLoading] = useState(true);
    const [loadingZona, setLoadingZona] = useState(false);
    
    // Curs Global
    const [cursGlobal, setCursGlobal] = useState(4.97);
    const [clientInfo, setClientInfo] = useState<EstimateClient | null>(null);
    const [comandaDetalii, setComandaDetalii] = useState<{ client: string, titlu: string, ibee_id: string, numar?: string, cerere?: string, estimare?: boolean }>({ client: '', titlu: '', ibee_id: '' });
    const [panou, setDetalii] = useState<boolean | null>(null), cursAtins = useRef(false);

    const [articole, setArticole] = useState<ArticolData[]>([]);
    const [activeArticolId, setActiveArticolId] = useState<string | null>(null);
    const [variante, setVariante] = useState<EstimateRecord[]>([]);
    const [currentVariantaId, setCurrentVariantaId] = useState<string | null>(null);

    const [estimareCurenta, setEstimareCurenta] = useState<EstimareData>({ nume_varianta: "Standard", curs_folosit: 4.97, materiale: [], procese: [], ambalare: [], marja_globala: 30, tva_inclus: false, tiraj_calcul: 1, descriere_tehnica: "", imagine_referinta: null, fisier_nou: null });
    const [stocMateriale, setStocMateriale] = useState<StockMaterial[]>([]);
    const [stocFormate, setStocFormate] = useState<StockFormat[]>([]);
    const [proceseDefinite, setProceseDefinite] = useState<ProcessDefinition[]>([]);

    // Image selections already change imagine_referinta (the preview); the pending File is transport state.
    const save = useManualSave({ ...estimareCurenta, fisier_nou: undefined }, `estimate:${comandaId}:${estimareCurenta.id || ''}`, viewMode === 'item' && !!estimareCurenta.id && !loading && !loadingZona);
    useUnsavedChanges(() => save.hasChanges() || save.isSaving());
    const isSelectingRef = useRef(false);
    const lastArticolRef = useRef<string | null>(null);
    const changingViewRef = useRef(false);
    const tabOfertareRef = useRef<TabOfertareHandle>(null);

    useEffect(() => { const blockShortcuts = (e: KeyboardEvent) => { const target = e.target as HTMLElement; if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return; if (['1','2','3','4','5','6','7'].includes(e.key)) e.stopPropagation(); }; window.addEventListener('keydown', blockShortcuts, true); return () => window.removeEventListener('keydown', blockShortcuts, true); }, []);
    const loadForOrder = React.useEffectEvent(() => loadBaseData());
    useEffect(() => { void loadForOrder(); }, [comandaId]);
    useEffect(() => {
        const tab = searchParams.get('tab');
        if (tab === 'aprovizionare' || tab === 'oferta') {
            setViewMode(tab);
            setActiveArticolId(null);
            setLoadingZona(true);
            (async () => {
                try {
                    const allItems = await pb.collection('estimari_articole').getFullList<ArticolData>({ filter: `comanda_id="${comandaId}"` });
                    const superMateriale: MaterialEstimare[] = [];
                    const superProcese: MaterialEstimare[] = [];
                    const superAmbalare: MaterialEstimare[] = [];
                    let totalTiraj = 0;
                    for (const item of allItems) {
                        const estimates = await pb.collection('estimari').getList<EstimateRecord>(1, 1, { filter: `articol_id="${item.id}" && selectata=true` });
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
                pb.collection('materiale').getFullList<StockMaterial>({ sort: 'nume', expand: 'formate_suportate' }),
                pb.collection('formate').getFullList<StockFormat>({ sort: 'nume' }),
            ]);
            setStocMateriale(matRes);
            setStocFormate(formRes);
        } catch (e) { console.error(e); }
    };

    const loadBaseData = async () => {
        setLoading(true);
        try {
            const [matRes, formRes, procRes, cmdRes] = await Promise.all([ pb.collection('materiale').getFullList<StockMaterial>({ sort: 'nume', expand: 'formate_suportate' }), pb.collection('formate').getFullList<StockFormat>({ sort: 'nume' }), Promise.all([pb.collection('procese_definitii').getFullList<ProcessDefinition>({ sort: 'nume' }), loadProcessCurrency(pb)]).then(([processes, currency]) => processes.map(process => ({ ...process, moneda: currency }))), pb.collection('comenzi').getOne(comandaId) ]);
            setStocMateriale(matRes); setStocFormate(formRes); setProceseDefinite(procRes); 
            setComandaDetalii({ client: cmdRes.client || '', titlu: cmdRes.titlu || '', ibee_id: cmdRes.ibee_id || '', numar: cmdRes.numar || '', cerere: cmdRes.cerere_ref || '', estimare: cmdRes.status === 'cerere' });
            
            if ((cmdRes.curs_preferential || cmdRes.curs_la_data_comenzii) > 0) {
                setCursGlobal(cmdRes.curs_preferential || cmdRes.curs_la_data_comenzii);
            } else { const firma = await citesteSetariFirma().catch(() => null); if (firma?.curs) setCursGlobal(firma.curs); }

            if (cmdRes.client_ref) { try { const cData = await pb.collection('clienti').getOne<EstimateClient>(cmdRes.client_ref); setClientInfo(cData); } catch {} }
            await refreshArticole();
        } catch (e) { console.error(e); } finally { setLoading(false); }
    };

    // Preluarea completează câmpul; valoarea devine a comenzii numai când utilizatorul o confirmă.
    const updateCursBNR = async () => {
        try {
            const { rate, date, source } = await apel<{ rate: number; date: string; source: string }>('/api/curs');
            const nume = source === 'BNR' ? `Curs BNR din ${date}` : `Ultimul curs salvat de firmă (${date})`;
            if (!confirm(`${nume}: 1 EUR = ${rate} RON.\nÎl folosești pentru această comandă?`)) return;
            setCursGlobal(rate);
            await pb.collection('comenzi').update(comandaId, { curs_preferential: rate });
        } catch (e) { alert(mesajEroare(e)); }
    };

    const handleCursChange = (val: number) => { cursAtins.current = true; setCursGlobal(val); };
    const saveCursDB = async () => { try { await pb.collection('comenzi').update(comandaId, { curs_preferential: cursGlobal }); } catch {} };

    // Persistare curs la schimbare (debounce) ca să se salveze și fără blur
    useEffect(() => {
        if (!comandaId || !cursAtins.current || !cursGlobal || cursGlobal <= 0) return;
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
            const items = await pb.collection('estimari_articole').getFullList<ArticolData>({ filter: `comanda_id="${comandaId}"`, sort: 'created' });
            const mapped: ArticolData[] = await Promise.all(items.map(async (rec) => {
                let tirajCalc = 0;
                try { 
                    // Luam varianta selectata sau ultima creata
                    const estList = await pb.collection('estimari').getList<EstimateRecord>(1, 1, { filter: `articol_id="${rec.id}"`, sort: '-selectata,-created' });
                    if(estList.items.length > 0 && estList.items[0].setari_financiare) {
                        tirajCalc = estList.items[0].setari_financiare.tiraj ?? 0;
                    }
                } catch {}
                return { id: rec.id, nume: rec.nume, tiraj: Number(rec.tiraj)||0, descriere: rec.descriere||"", tiraj_calcul_activ: tirajCalc || (Number(rec.tiraj)||1) };
            }));
            setArticole(mapped);
            if (viewMode === 'item' && mapped.length > 0 && !activeArticolId) { selecteazaArticol(mapped[0].id, false); } 
            else if (mapped.length === 0) { setActiveArticolId(null); setVariante([]); }
        } catch {}
    };

    // FIX: Salvare Robusta Tiraj Calculat (Y)
    const updateTirajEstimareDB = async (artId: string, val: number) => {
        try {
            // Actualizam UI instant
            setArticole(prev => prev.map(a => a.id === artId ? { ...a, tiraj_calcul_activ: val } : a));

            // Cautam estimarea activa
            const estList = await pb.collection('estimari').getList<EstimateRecord>(1, 1, { filter: `articol_id="${artId}"`, sort: '-selectata,-created' });
            
            if (estList.items.length > 0) {
                const est = estList.items[0];
                const newSetari = { ...est.setari_financiare, tiraj: val };
                await pb.collection('estimari').update<EstimateRecord>(est.id, { setari_financiare: newSetari });
                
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
            const record = await pb.collection('estimari').update<EstimateRecord>(estimareCurenta.id, formData);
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
            await sendFromRule('estimari_modificate', { titlu: comandaDetalii.titlu, client: comandaDetalii.client, nume_utilizator: user?.nume_complet || user?.name || 'Utilizator' }, { comandaId, link: `/comenzi/${comandaId}/estimari` });
        } catch { message += ' Notificarea nu a putut fi trimisă.'; }
        save.saved(ticket, message);
        // Preserve any changes made while the request was running. Never switch away from them.
        return !save.hasChanges();
    };

    const selecteazaArticol = async (articolId: string, shouldSave = true, varianta = '') => {
        if (viewMode === 'aprovizionare' && !allowAppNavigation()) return;
        if(isSelectingRef.current) return; isSelectingRef.current = true;
        if (shouldSave && viewMode === 'item' && activeArticolId && estimareCurenta.id && !await salveazaEstimareCurenta(true)) { isSelectingRef.current = false; return; }
        lastArticolRef.current = articolId;
        setViewMode('item'); setActiveArticolId(articolId); setLoadingZona(true);
        try { const versions = await pb.collection('estimari').getFullList<EstimateRecord>({ filter: `articol_id="${articolId}"`, sort: 'created' }); setVariante(versions); if (versions.length > 0) { const selected = versions.find(v => v.id === varianta) || versions.find(v => v.selectata) || versions[0]; incarcaVariantaInEditor(selected); } else { await creeazaVariantaDefault(articolId); } } catch(e) { console.error(e); } finally { setLoadingZona(false); isSelectingRef.current = false; }
    };

    const creeazaVariantaDefault = async (artId: string) => {
        const art = articole.find(a => a.id === artId);
        const tirajInitial = art ? art.tiraj : 1;
        const payload = { comanda_id: comandaId, articol_id: artId, nume_varianta: "Standard", selectata: true, json_materiale: [], descriere_tehnica: "", setari_financiare: { curs: cursGlobal, marja: 30, tiraj: tirajInitial } };
        try { const rec = await pb.collection('estimari').create<EstimateRecord>(payload); setVariante([rec]); incarcaVariantaInEditor(rec); } catch(e) { console.error(e); }
    };

    const incarcaVariantaInEditor = (record: EstimateRecord) => {
        setCurrentVariantaId(record.id);
        const imgUrl = record.imagine_referinta ? pb.files.getUrl(record, record.imagine_referinta) : null;
        setEstimareCurenta({ id: record.id, articol_id: record.articol_id, nume_varianta: record.nume_varianta, selectata: record.selectata, curs_folosit: record.setari_financiare?.curs || cursGlobal, imagine_referinta: imgUrl, fisier_nou: null, descriere_tehnica: record.descriere_tehnica || "", materiale: record.json_materiale || [], procese: record.json_procese || [], ambalare: record.json_ambalare || [], marja_globala: record.setari_financiare?.marja ?? 30, tva_inclus: !!record.setari_financiare?.tva, tiraj_calcul: record.setari_financiare?.tiraj || 1 });
    };

    const schimbaVarianta = async (record: (typeof variante)[number]) => {
        if (record.id === currentVariantaId || isSelectingRef.current) return;
        isSelectingRef.current = true;
        try {
            if (await salveazaEstimareCurenta(true)) {
                // The destination may have been saved earlier: fetch its current contents.
                const fresh = await pb.collection('estimari').getOne<EstimateRecord>(record.id);
                incarcaVariantaInEditor(fresh);
            }
        } catch (error) { save.failed(null, error); }
        finally { isSelectingRef.current = false; }
    };
    const adaugaArticolDirect = async () => {
        if (viewMode === 'aprovizionare' && !allowAppNavigation()) return; 
        if (viewMode === 'item' && estimareCurenta.id && !await salveazaEstimareCurenta(true)) return;
        try { const artRec = await pb.collection('estimari_articole').create({ comanda_id: comandaId, nume: "Articol Nou", tiraj: 1 }); await pb.collection('estimari').create<EstimateRecord>({ comanda_id: comandaId, articol_id: artRec.id, nume_varianta: "Standard", selectata: true, descriere_tehnica: "", setari_financiare: { curs: cursGlobal, marja: 30, tiraj: 1 } }); await refreshArticole(); selecteazaArticol(artRec.id, false); } catch {alert("Eroare creare."); }
    };
    const adaugaDinCatalog = async (alese: ProdusPus[]) => {
        if (viewMode === 'item' && estimareCurenta.id && !await salveazaEstimareCurenta(true)) throw new Error('Articolul deschis nu a putut fi salvat. Verifică-l și încearcă din nou.');
        const { articole: noi } = await comercial<{ articole: string[] }>(`produse/${comandaId}/adauga`, { produse: alese.map(p => ({ id: p.id, cantitate: p.cantitate })) });
        setCatalog(false); await refreshArticole(); await selecteazaArticol(noi[0], false);
    };
    // Asistentul citește estimarea din baza de date, deci ce e deschis se salvează întâi.
    const deschideAsistent = async () => { if (viewMode === 'item' && estimareCurenta.id && !await salveazaEstimareCurenta(true)) return; setAsistent(true); };
    const dupaAsistent = async (a: Aplicat) => { setAsistent(false); await refreshArticole(); if (a[0]) await selecteazaArticol(a[0].articol, false, a[0].varianta); };
    const caProdusStandard = async () => { if (!estimareCurenta.id || !await salveazaEstimareCurenta(true)) return; router.push(`/produse-standard/nou?estimare=${estimareCurenta.id}`); };
    const creeazaVariantaNoua = async () => { if (!activeArticolId) return alert("Selectează un articol mai întâi!"); if (!await salveazaEstimareCurenta(true)) return; const nume = prompt("Nume variantă nouă:", `V${variante.length + 1}`); if(!nume) return; const payload = { comanda_id: comandaId, articol_id: activeArticolId, nume_varianta: nume, selectata: false, json_materiale: [], descriere_tehnica: "", setari_financiare: { curs: estimareCurenta.curs_folosit, marja: 30, tiraj: estimareCurenta.tiraj_calcul } }; try { const rec = await pb.collection('estimari').create<EstimateRecord>(payload); setVariante([...variante, rec]); incarcaVariantaInEditor(rec); } catch (e) { alert("Eroare: " + (e instanceof Error ? e.message : String(e))); } };
    const redenumesteVarianta = async (id: string, oldName: string) => { const newName = prompt("Redenumire:", oldName); if (!newName) return; try { await pb.collection('estimari').update<EstimateRecord>(id, { nume_varianta: newName }); setVariante(prev => prev.map(v => v.id === id ? { ...v, nume_varianta: newName } : v)); if (id === currentVariantaId) setEstimareCurenta(prev => ({ ...prev, nume_varianta: newName })); } catch {alert("Eroare."); } };
    const stergeVarianta = async (id: string, e: React.MouseEvent) => { e.stopPropagation(); if (!confirm("Stergi varianta?")) return; try { await pb.collection('estimari').delete(id); const newVariante = variante.filter(v => v.id !== id); setVariante(newVariante); if (id === currentVariantaId && newVariante.length > 0) incarcaVariantaInEditor(newVariante[0]); } catch {alert("Eroare."); } };
    const updateArticolDB = async (id: string, field: keyof ArticolData, val: string | number) => { try { await pb.collection('estimari_articole').update(id, { [field]: val }); } catch{} };
    const stergeArticol = async (id: string, e: React.MouseEvent) => { e.stopPropagation(); if(!confirm("Stergi articolul?")) return; await pb.collection('estimari_articole').delete(id); await refreshArticole(); if(id === activeArticolId) setActiveArticolId(null); };
    const incarcaGlobal = async (mod: 'oferta' | 'aprovizionare') => { if (viewMode === 'aprovizionare' && !allowAppNavigation()) return; if (viewMode === 'item' && activeArticolId && estimareCurenta.id) { if (!await salveazaEstimareCurenta(true)) return; } setLoadingZona(true); setActiveArticolId(null); setViewMode(mod); try { const allItems = await pb.collection('estimari_articole').getFullList<ArticolData>({ filter: `comanda_id="${comandaId}"` }); const superMateriale: MaterialEstimare[] = []; const superProcese: MaterialEstimare[] = []; const superAmbalare: MaterialEstimare[] = []; let totalTiraj = 0; for (const item of allItems) { const estimates = await pb.collection('estimari').getList<EstimateRecord>(1, 1, { filter: `articol_id="${item.id}" && selectata=true` }); if (estimates.items.length > 0) { const rec = estimates.items[0]; if(rec.json_materiale) superMateriale.push(...rec.json_materiale); if(rec.json_procese) superProcese.push(...rec.json_procese); if(rec.json_ambalare) superAmbalare.push(...rec.json_ambalare); totalTiraj += (rec.setari_financiare?.tiraj || 0); } } setEstimareCurenta({ nume_varianta: "CENTRALIZATOR", curs_folosit: 4.97, materiale: superMateriale, procese: superProcese, ambalare: superAmbalare, marja_globala: 0, tva_inclus: true, tiraj_calcul: totalTiraj || 1 }); } catch(e) { console.error(e); } finally { setLoadingZona(false); } };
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

    // Lângă calcule: ce a cerut clientul și produsele lui de referință. La comenzile fără cerere pornește închis, ca tabelul să aibă tot locul.
    const lateral = !!comandaDetalii.cerere || can('produse_standard') !== 'none', titluLateral = comandaDetalii.cerere ? 'Cererea clientului' : 'Produse de referință', detalii = panou ?? !!comandaDetalii.cerere;
    return (
        <div className={`flex bg-slate-50 text-slate-800 overflow-hidden ${incorporat ? 'h-[calc(100dvh-7rem)] min-h-[34rem] rounded-xl border border-slate-200' : 'h-screen'}`}>
            {!incorporat && <Sidebar />}
            <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
                <header className={`shrink-0 border-b border-slate-200 bg-white px-3 md:px-6 ${incorporat ? '' : 'pt-3'}`}>
{!incorporat && <>
                    <Breadcrumbs items={[...(comandaDetalii.estimare ? [{ label: 'Cereri', href: '/cereri' }, { label: comandaDetalii.titlu || 'Cerere', href: `/cereri/${comandaDetalii.cerere}` }] : [{ label: 'Comenzi', href: '/comenzi' }, { label: comandaDetalii?.titlu || 'Fișă', href: `/comenzi/${comandaId}` }]), { label: 'Estimare și materiale', href: undefined }]} />
                    <div className="mt-2 flex min-w-0 items-center justify-between gap-3">
                        <div className="min-w-0"><h1 className="truncate text-base font-semibold text-slate-800" title={comandaDetalii.titlu}>{comandaDetalii.titlu || 'Estimare și materiale'}</h1><p className="truncate text-xs text-slate-500">{comandaDetalii.ibee_id && <span className="mr-2 font-mono">#{comandaDetalii.ibee_id}</span>}{comandaDetalii.client}</p></div>
                        <Link href={comandaDetalii.estimare ? `/cereri/${comandaDetalii.cerere}` : `/comenzi/${comandaId}`} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">{comandaDetalii.estimare ? 'Cererea' : 'Fișa comenzii'}</Link>
                    </div></>}
                    <div className="flex items-center justify-between gap-3">                    <div data-tour="estimare-zone" className="flex min-w-0 items-center gap-2"><EstimateWorkspaceTabs active={viewMode} onChange={changeWorkspaceView} busy={loadingZona} /><GhidPagina id="estimate"/></div>
                    {lateral && <button type="button" aria-expanded={detalii} onClick={() => setDetalii(!detalii)} className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">{detalii ? <PanelRightClose size={16}/> : <PanelRightOpen size={16}/>}<span className="hidden sm:inline">{titluLateral}</span></button>}</div>
                </header>
                {viewMode === 'item' && <section aria-label="Articolele estimării" className="shrink-0 border-b border-slate-200 bg-white px-3 py-2 md:px-6">
                    <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                        {articole.map((art, idx) => { const activ = activeArticolId === art.id; return (
                            <div key={art.id} onClick={() => selecteazaArticol(art.id)} aria-current={activ || undefined} className={`group w-[19rem] shrink-0 cursor-pointer rounded-lg border px-2.5 py-1.5 ${activ ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-indigo-300'}`}>
                                <div className="flex items-center gap-1.5"><span className="text-xs text-slate-400">{idx + 1}</span><input aria-label={`Denumirea articolului ${idx + 1}`} title={art.nume} className="w-full min-w-0 truncate bg-transparent text-sm font-semibold outline-none focus:text-indigo-700" value={art.nume} onChange={(e) => { const newArts = [...articole]; newArts[idx].nume = e.target.value; setArticole(newArts); }} onBlur={(e) => updateArticolDB(art.id, 'nume', e.target.value)} onClick={(e) => { if (activ) e.stopPropagation(); }} /><button type="button" aria-label={`Șterge ${art.nume}`} onClick={(e) => stergeArticol(art.id, e)} className="shrink-0 p-0.5 text-slate-300 opacity-0 hover:text-red-500 focus:opacity-100 group-hover:opacity-100"><Trash2 size={14}/></button></div>
                                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                                    <label className="flex items-center gap-1" title="Tirajul cerut de client (X)" onClick={(e) => e.stopPropagation()}>Cerut<input type="number" style={{ width: `${Math.max(2, String(art.tiraj ?? '').length) + 4}ch` }} className="rounded bg-slate-100 px-1 text-right font-semibold text-indigo-700 outline-none focus:bg-white focus:ring-1" value={art.tiraj} onChange={(e) => { const newArts = [...articole]; newArts[idx].tiraj = Number(e.target.value); setArticole(newArts); }} onBlur={(e) => updateArticolDB(art.id, 'tiraj', Number(e.target.value))}/>buc</label>
                                    <label className="flex items-center gap-1" title="Tirajul pentru care se face calculul (Y)" onClick={(e) => e.stopPropagation()}>Calcul<input type="number" style={{ width: `${Math.max(2, String(art.tiraj_calcul_activ ?? '').length) + 4}ch` }} className="rounded bg-slate-100 px-1 text-right font-semibold text-slate-700 outline-none focus:bg-white focus:ring-1" value={art.tiraj_calcul_activ} onChange={(e) => { const v = Number(e.target.value); const l = [...articole]; l[idx].tiraj_calcul_activ = v; setArticole(l); }} onBlur={(e) => updateTirajEstimareDB(art.id, Number(e.target.value))}/>buc</label>
                                </div>
                            </div>); })}
                        <button type="button" onClick={adaugaArticolDirect} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-semibold text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50"><Plus size={16}/>Adaugă articol</button>
                        {can('produse_standard') !== 'none' && <button type="button" onClick={() => setCatalog(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-semibold text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50"><Package size={16}/>Din catalog</button>}
                        {can('cotatii_rapide') !== 'none' && <button type="button" disabled={save.saving} onClick={() => void deschideAsistent()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-semibold text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50"><Sparkles size={16}/>Asistent AI</button>}
                    </div>
                </section>}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
                    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-slate-50 relative">
                        <div data-tour="estimare-versiuni" className="bg-white border-b border-slate-200 px-3 md:px-5 py-2 flex flex-wrap justify-between items-center gap-2 shrink-0">
                            <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto">
                                {viewMode === 'item' && activeArticolId && (<><span className="text-xs font-bold text-slate-400 mr-2">Versiuni:</span><div className="flex items-center gap-1">{variante.map(v => (<div key={v.id} onClick={() => schimbaVarianta(v)} onDoubleClick={() => redenumesteVarianta(v.id, v.nume_varianta)} className={`group relative px-3 py-1.5 rounded-md text-xs font-bold border transition whitespace-nowrap flex items-center gap-1 cursor-pointer select-none ${currentVariantaId === v.id ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{v.selectata && <Star size={13} fill="currentColor" aria-hidden="true"/>} {v.nume_varianta}{variante.length > 1 && (<span onClick={(e) => stergeVarianta(v.id, e)} className={`ml-2 p-0.5 rounded-full hover:bg-red-500 hover:text-white transition opacity-0 group-hover:opacity-100 ${currentVariantaId === v.id ? 'text-indigo-200' : 'text-slate-400'}`}><X size={10}/></span>)}</div>))}</div><button onClick={creeazaVariantaNoua} className="text-green-600 hover:bg-green-50 p-1 rounded"><Plus size={16}/></button></>)}
                                {viewMode === 'oferta' && <span className="font-bold text-green-700 text-lg">Centralizator Ofertă</span>}
                                {viewMode === 'aprovizionare' && <span className="font-bold text-orange-700 text-lg">Centralizator Aprovizionare</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="flex items-center bg-yellow-50 px-2 py-1 rounded border border-yellow-200 text-xs gap-1"><span className="font-bold text-slate-500 hidden xl:inline">Curs:</span><input type="number" className="w-16 bg-transparent font-bold border-b border-slate-300 outline-none text-center" value={cursGlobal} onChange={(e) => handleCursChange(parseFloat(e.target.value))} onBlur={saveCursDB} /><button onClick={updateCursBNR} title="Actualizează Curs (API)" className="hover:text-indigo-600 p-1 rounded hover:bg-yellow-100"><RefreshCw size={12}/></button><button onClick={copyLink} title="Copiază Link" className="hover:text-indigo-600 p-1 rounded hover:bg-yellow-100 ml-1 border-l border-yellow-200"><LinkIcon size={12}/></button></div>
                                <div className="h-6 w-px bg-slate-200 mx-1"></div>
                                {viewMode === 'oferta' && (<button onClick={handleSaveGlobalOffer} className="flex items-center gap-1 bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-green-700 shadow-sm transition"><Save size={14}/> Salvează Ofertă</button>)}

                                {viewMode === 'item' && activeArticolId && <SaveFeedback {...save} onDismiss={save.clearMessage} cleanLabel="Salvat"/>}
                                {viewMode === 'item' && activeArticolId && can('produse_standard') === 'edit' && <button type="button" disabled={save.saving} onClick={() => void caProdusStandard()} title="Pornește un produs nou în catalog, cu descrierea, imaginea și consumurile de aici" className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><PackagePlus size={14}/>Salvează ca produs</button>}
                                {viewMode === 'item' && (<button data-tour="estimare-salvare" disabled={save.saving} onClick={() => salveazaEstimareCurenta(false)} className="flex items-center gap-1 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 shadow-sm transition"><Save size={14}/> Salvează</button>)}
                            </div>
                        </div>
                        <div className="flex-1 min-h-0 overflow-hidden relative">
                            {loadingZona && <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-50 flex items-center justify-center"><div className="animate-spin text-indigo-600"><LoaderCircle size={16} aria-hidden="true"/></div></div>}
                            {viewMode === 'item' && activeArticolId && (<TabProiectare data={estimareCurenta} updateData={setEstimareCurenta} stocMateriale={stocMateriale} stocFormate={stocFormate} proceseDefinite={proceseDefinite} clientInfo={clientInfo} numeArticol={currentArticolName} comandaDetalii={comandaDetalii} onMaterialAdded={refetchMateriale} comandaId={comandaId} />)}
                            {viewMode === 'oferta' && (<TabOfertare onEditArticle={id => void selecteazaArticol(id)} ref={tabOfertareRef} comandaId={comandaId} clientInfo={clientInfo} cursGlobal={cursGlobal} />)}
                            {viewMode === 'aprovizionare' && <TabAprovizionare comandaId={comandaId} />}
                            {viewMode === 'item' && !activeArticolId && <div className="h-full flex items-center justify-center text-slate-400 font-bold">Alege un articol sau adaugă unul nou.</div>}
                        </div>
                    </div>
                    {lateral && detalii && <aside aria-label={titluLateral} className="flex max-h-56 w-full shrink-0 flex-col gap-4 overflow-y-auto border-t border-slate-200 bg-white p-4 md:max-h-none md:w-72 md:border-l md:border-t-0">{comandaDetalii.cerere && <DetaliiCerere id={comandaDetalii.cerere} legatura={!incorporat || !comandaDetalii.estimare}/>}{can('produse_standard') !== 'none' && <ProduseReferinta comanda={comandaId} panou/>}</aside>}
                </div>
            </div>
            {catalog && <AlegeProduse onInchide={() => setCatalog(false)} onAdauga={adaugaDinCatalog}/>}
            {asistent && !loading && can('cotatii_rapide') !== 'none' && <AsistentAI comandaId={comandaId} titlu={comandaDetalii.titlu} client={comandaDetalii.client} onInchide={() => setAsistent(false)} onAplicat={a => void dupaAsistent(a)}/>}
        </div>
    );
}
