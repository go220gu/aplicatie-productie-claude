"use client";
import WarehouseBatchImport from '@/components/WarehouseBatchImport';
import WarehouseTutorial from '@/components/WarehouseTutorial';
import useManualSave from '@/hooks/useManualSave';
import useSaveAction from '@/hooks/useSaveAction';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { saveFingerprint } from '@/lib/saveFeedback';
import { createWarehouseRecord, saveWarehouseMaterialDraft, warehouseNumber, type WarehouseCreationProgress } from '@/lib/warehouseSaving';

import { Suspense, useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect, useEffectEvent } from "react";
import { createPortal } from 'react-dom';
import { WarehouseMaterialRouteSelection, type WarehouseMaterialRequest } from '@/components/WarehouseMaterialNavigation';
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import pb from "@/lib/pocketbase";
import { checkMaterialStockAlerts } from "@/lib/notifications";
import Link from "next/link";
import { usePermissions } from "@/hooks/usePermissions";
import PageSkeleton from "@/components/ui/PageSkeleton";
import { useLanguage } from "@/context/LanguageContext";
import { FileDown, Search } from 'lucide-react';
import { inferFactorFromFormatName } from "@/lib/magazieFormate";
import { alertMaterialId, type StockAlert, type StockUser, type StockMovement, type StockLog } from '@/lib/warehouseRecords';
import MagazieMaterialCard from "@/components/MagazieMaterialCard";
import { MATERIAL_UNITS } from '@/lib/materialCreation';
import {STOCK_RESERVATIONS_EVENT} from '@/lib/stockReservations';
import { adjustWarehouseStock, parseWarehouseStock, type StockAdjustment } from '@/lib/warehouseStockAdjustments';
import WarehouseCategoryTree from '@/components/WarehouseCategoryTree';
import { categoryForest, type WarehouseCategoryNode, categoryTree, categoryBranch, categoryPath, copyWarehouseMaterial, deleteWarehouseMaterial, type WarehouseCopyProgress } from '@/lib/warehouseOrganization';

const MAGAZIE_STORAGE_KEY = "magazie_persist";

type Format = { id: string; nume: string; factor_conversie: number; stoc: number; pret_unitar?: number; moneda?: string };
type Material = {
  cod_produs?: string;
  id: string;
  nume: string;
  categorie_id: string;
  pret_unitar: number;
  moneda: string;
  unitate_masura: string;
  stoc_curent: number;
  imagine?: string; // nume fișier thumbnail (poza explicativă)
  expand?: { formate_via_material_id?: Format[]; formate_suportate?: Format[] };
};
type Categorie = { id: string; nume: string; parent_id?: string };

type FormatGroup = { key: string; numeAfisat: string; factor: number; ids: string[]; primaryId: string };

export default function PaginaMagazie() {
  const pathname = usePathname();
  const router = useRouter();
  const { can, loading: permLoading, homePage } = usePermissions();
  const { t } = useLanguage();
  const magaziePerm = can('magazie');
  const isReadOnly = magaziePerm === 'view';

  const [materiale, setMateriale] = useState<Material[]>([]);
  const [categorii, setCategorii] = useState<Categorie[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categorieSelectata, setCategorieSelectata] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [inventoryCategory, setInventoryCategory] = useState<string | null>(null);
  const [inventoryError, setInventoryError] = useState('');
  const inventoryLock = useRef(false);
  const [inventoryDialogId, setInventoryDialogId] = useState<string | null>(null), [inventoryIncludeChildren, setInventoryIncludeChildren] = useState(false);
  const [selectedMaterials, setSelectedMaterials] = useState<Set<string>>(new Set());
  const [bulkTarget, setBulkTarget] = useState(''), [bulkBusy, setBulkBusy] = useState(false), [bulkMessage, setBulkMessage] = useState('');
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const bulkLock = useRef(false), copyProgress = useRef<Record<string, WarehouseCopyProgress>>({});
  const orderedCategories = useMemo(() => categoryTree(categorii), [categorii]);
  const categoryOptions = useMemo(() => orderedCategories.map(category => ({ ...category, nume: category.label })), [orderedCategories]);
  const categoryNodes = useMemo(() => categoryForest(categorii), [categorii]);
  const categoryIndex = useMemo(() => {
    const nodes = new Map<string, WarehouseCategoryNode>(), counts: Record<string, number> = {};
    const direct = new Map<string, number>();
    for (const material of materiale) direct.set(material.categorie_id, (direct.get(material.categorie_id) || 0) + 1);
    const visit = (node: WarehouseCategoryNode): number => { nodes.set(node.id, node); return counts[node.id] = (direct.get(node.id) || 0) + node.children.reduce((sum, child) => sum + visit(child), 0); };
    categoryNodes.forEach(visit); return { nodes, counts };
  }, [categoryNodes, materiale]);
  const PER_PAGE = 12;

  // State UI pentru pliere/depliere — default toate închise (nu deschidem nimic la început)
  const [categoriiDeschise, setCategoriiDeschise] = useState<Record<string, boolean>>({});
  const [materialeDeschise, setMaterialeDeschise] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const persistLoadedRef = useRef(false);
  const scrollRestoredRef = useRef(false); 

  const [materialEditat, setMaterialEditat] = useState<string | null>(null);
  const [editingSnapshot, setEditingSnapshot] = useState<Material | null>(null);
  const [linkedMaterial, setLinkedMaterial] = useState<WarehouseMaterialRequest>(null);
  const handledMaterialLink = useRef('');

  // Formulare
  const [modAdaugare, setModAdaugare] = useState<'material' | 'categorie' | null>(null);
  
  // Inputuri Adaugare
  const [numeNou, setNumeNou] = useState("");
  const [productCode, setProductCode] = useState(''), [parentCategory, setParentCategory] = useState('');
  const [catSelectata, setCatSelectata] = useState("");
  const [pretNou, setPretNou] = useState("");
  const [unitateNou, setUnitateNou] = useState("mp");
  const [formateNoiLaAdaugare, setFormateNoiLaAdaugare] = useState<Array<{ id: string; nume: string; factor: string; stoc: string }>>([]);
  const [formatGroupsLaAdaugare, setFormatGroupsLaAdaugare] = useState<FormatGroup[]>([]);
  const [formateSuportateLaAdaugare, setFormateSuportateLaAdaugare] = useState<string[]>([]);
  const [loadingFormatGroups, setLoadingFormatGroups] = useState(false);

  // Inputuri Editare Material
  const [editPret, setEditPret] = useState("");
  const [editStocVrac, setEditStocVrac] = useState("");
  const [editCategorieId, setEditCategorieId] = useState("");
  const [editUnitate, setEditUnitate] = useState('buc');
  const [editProductCode, setEditProductCode] = useState('');
  
  // Inputuri Format Nou
  const [numeFormat, setNumeFormat] = useState("");
  const [factorFormat, setFactorFormat] = useState("");
  const [stocFormatNou, setStocFormatNou] = useState("");

  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [usersList, setUsersList] = useState<StockUser[]>([]);
  const [alarmPragByMat, setAlarmPragByMat] = useState<Record<string, string>>({});
  const [alarmUserIdsByMat, setAlarmUserIdsByMat] = useState<Record<string, string[]>>({});
  const [savingAlarmId, setSavingAlarmId] = useState<string | null>(null);
  const [savingFormatPriceId, setSavingFormatPriceId] = useState<string | null>(null);
  const [uploadingThumbnailId, setUploadingThumbnailId] = useState<string | null>(null);

  const [editSession, setEditSession] = useState(0), [creationSession, setCreationSession] = useState(0), [editorEpoch, setEditorEpoch] = useState(0);
  const [partialCreated, setPartialCreated] = useState(false);
  const [loadError, setLoadError] = useState(''), [operationWarning, setOperationWarning] = useState('');
  const requests = useRef(0), creationProgress = useRef<WarehouseCreationProgress>({}), formatProgress = useRef<Record<string, WarehouseCreationProgress>>({});
  const stockPlans = useRef<Record<string, { signature: string; input: StockAdjustment }>>({});
  const stockPlan = (key: string, input: Omit<StockAdjustment, 'operationId'>): StockAdjustment => {
    const signature = saveFingerprint(input);
    if (stockPlans.current[key]?.signature !== signature) stockPlans.current[key] = { signature, input: { ...input, operationId: crypto.randomUUID().replace(/-/g, '').slice(0, 15) } };
    return stockPlans.current[key].input;
  };
  const publishStock = () => { window.dispatchEvent(new Event(STOCK_RESERVATIONS_EVENT)); try { localStorage.setItem(STOCK_RESERVATIONS_EVENT, String(Date.now())); } catch { /* Local refresh still works without storage. */ } };
  const inlineDrafts = useRef(new Map<string, () => boolean>());
  const registerInlineDraft = useCallback((key: string, check?: () => boolean) => { if (check) inlineDrafts.current.set(key, check); else inlineDrafts.current.delete(key); }, []);
  const actions = useSaveAction();
  const editValue = { editPret, editStocVrac, editCategorieId, editUnitate, editProductCode };
  const editSave = useManualSave(editValue, `warehouse:edit:${editSession}`, !!materialEditat && !isReadOnly);
  const creationValue = { name: numeNou, categoryId: catSelectata, price: pretNou, unit: unitateNou, productCode, parentCategory, formats: formateNoiLaAdaugare, supported: formateSuportateLaAdaugare };
  const creationSave = useManualSave(creationValue, `warehouse:create:${creationSession}`, !!modAdaugare && !isReadOnly);
  const latestEditor = useRef({ materialEditat, numeFormat, factorFormat, stocFormatNou, alarmPragByMat, alarmUserIdsByMat, stockAlerts });
  useLayoutEffect(() => { latestEditor.current = { materialEditat, numeFormat, factorFormat, stocFormatNou, alarmPragByMat, alarmUserIdsByMat, stockAlerts }; }, [materialEditat, numeFormat, factorFormat, stocFormatNou, alarmPragByMat, alarmUserIdsByMat, stockAlerts]);
  const hasExtraDrafts = () => {
    const current = latestEditor.current;
    if (current.materialEditat && (current.numeFormat || current.factorFormat || current.stocFormatNou)) return true;
    if (Array.from(inlineDrafts.current.values()).some(check => check())) return true;
    return Object.entries(current.alarmPragByMat).some(([id, value]) => value !== String(current.stockAlerts.find(a => alertMaterialId(a) === id)?.prag_min ?? '')) || Object.entries(current.alarmUserIdsByMat).some(([id, value]) => saveFingerprint([...value].sort()) !== saveFingerprint([...(current.stockAlerts.find(a => alertMaterialId(a) === id)?.notify_user_ids ?? [])].sort()));
  };
  useUnsavedChanges(() => !isReadOnly && (bulkLock.current || Object.keys(copyProgress.current).length > 0 || editSave.hasChanges() || editSave.isSaving() || creationSave.hasChanges() || creationSave.isSaving() || actions.hasUnsaved() || hasExtraDrafts()));
  const canChangeEditor = () => {
    if (bulkLock.current) return false;
    if (editSave.isSaving()) return false;
    if ((editSave.hasChanges() || hasExtraDrafts()) && !confirm('Ai modificări nesalvate în material sau formate. Renunți la ele?')) return false;
    for (const key of inlineDrafts.current.keys()) actions.clearFailure(key.replace(/^stock-(compact|details):/, 'stock:'));
    for (const id of Object.keys(latestEditor.current.alarmPragByMat)) actions.clearFailure(`alarm:${id}`);
    if (latestEditor.current.materialEditat) actions.clearFailure(`format:new:${latestEditor.current.materialEditat}`);
    editSave.clearMessage();
    setMaterialEditat(null); setNumeFormat(''); setFactorFormat(''); setStocFormatNou('');
    setAlarmPragByMat({}); setAlarmUserIdsByMat({}); setEditorEpoch(epoch => epoch + 1);
    return true;
  };
  const openCreation = (mode: 'material' | 'categorie' | null) => {
    if (creationSave.isSaving()) return;
    if (modAdaugare && (creationSave.hasChanges() || creationProgress.current.material?.complete) && !confirm(creationProgress.current.material?.complete ? 'Materialul este deja creat, dar unele formate nu au fost salvate. Închizi formularul fără să continui?' : 'Ai modificări nesalvate. Renunți la ele?')) return;
    creationProgress.current = {}; setPartialCreated(false); setCreationSession(session => session + 1); creationSave.clearMessage();
    setNumeNou(''); setProductCode(''); setParentCategory(categorieSelectata || ''); setPretNou(''); setCatSelectata(categorieSelectata || ''); setUnitateNou('mp'); setFormateNoiLaAdaugare([]); setFormateSuportateLaAdaugare([]); setModAdaugare(mode);
  };
  const selectCategory = (id: string | null) => { if (id !== categorieSelectata && canChangeEditor()) setCategorieSelectata(id); };
  const changeSearch = (value: string) => { if (canChangeEditor()) setSearchTerm(value); };
  const notifyStock = async (id: string) => {
    try {
      const fresh = await pb.collection('materiale').getOne<Material>(id, { expand: 'formate_via_material_id', requestKey: null });
      const total = Number(fresh.stoc_curent ?? 0) + (fresh.expand?.formate_via_material_id?.reduce((sum: number, f: Format) => sum + f.stoc * f.factor_conversie, 0) || 0);
      await checkMaterialStockAlerts(id, total, fresh.nume, fresh.unitate_masura);
    } catch { setOperationWarning('Datele au fost salvate, dar verificarea alertelor de stoc nu a putut fi finalizată.'); }
  };

  const fetchData = async () => {
    const request = ++requests.current;
    try {
      const [mat, cat] = await Promise.all([
        pb.collection('materiale').getFullList<Material>({
          expand: 'formate_via_material_id,formate_suportate',
          sort: 'nume',
          requestKey: null,
        }),
        pb.collection('categorii_materiale').getFullList<Categorie>({ sort: 'nume', requestKey: null })
      ]);
      
      if (request !== requests.current) return false;
      setLoadError('');
      setMateriale(mat);
      setCategorii(cat);

      // TOATE CATEGORIILE INCHISE BY DEFAULT (pentru usurinta navigarii)
      // Nu mai deschidem automat categoriile

      return true;
    } catch (e) {
      console.error(e);
      if (request === requests.current) setLoadError('Datele magaziei nu au putut fi încărcate sau actualizate. Modificările din editor sunt păstrate.');
      return false;
    } finally {
      if (request === requests.current) setLoading(false);
    }
  };

  const [alarmState, setAlarmState] = useState<'loading' | 'ready' | 'error'>('loading');
  const alarmVersion = useRef(0);
  const fetchAlertsAndUsers = useCallback(async () => {
    const version = ++alarmVersion.current;
    if (isReadOnly) return;
    setAlarmState('loading');
    try {
      const [alerts, users] = await Promise.all([
        pb.collection("material_stock_alerts").getFullList<StockAlert>({ requestKey: null }),
        pb.collection("users").getFullList<StockUser>({ sort: "nume_complet", fields: "id,nume_complet,email", requestKey: null }).catch(() => []),
      ]);
      if (version !== alarmVersion.current) return;
      setStockAlerts(alerts);
      setUsersList(users);
      setAlarmState('ready');
    } catch (error) {
      if (version !== alarmVersion.current) return;
      console.error(error);
      setAlarmState('error');
    }
  }, [isReadOnly]);

  const loadPersistedState = useCallback(() => {
    if (typeof window === 'undefined' || persistLoadedRef.current) return;
    try {
      const raw = sessionStorage.getItem(MAGAZIE_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.categorieSelectata !== undefined) setCategorieSelectata(data.categorieSelectata);
      if (data.searchTerm !== undefined) setSearchTerm(data.searchTerm);
      if (data.page !== undefined) setPage(Math.max(1, Number(data.page)));
      if (data.categoriiDeschise && typeof data.categoriiDeschise === 'object') setCategoriiDeschise(data.categoriiDeschise);
      persistLoadedRef.current = true;
    } catch {}
  }, []);

  const savePersistedState = useCallback((scrollTop?: number) => {
    if (typeof window === 'undefined') return;
    try {
      const top = scrollTop ?? scrollContainerRef.current?.scrollTop ?? 0;
      sessionStorage.setItem(MAGAZIE_STORAGE_KEY, JSON.stringify({
        categorieSelectata,
        searchTerm,
        page,
        categoriiDeschise,
        scrollTop: top,
      }));
    } catch {}
  }, [categorieSelectata, searchTerm, page, categoriiDeschise]);

  useEffect(() => { fetchData(); }, []);
  useEffect(() => { void fetchAlertsAndUsers(); }, [fetchAlertsAndUsers]);

  useEffect(() => {
    loadPersistedState();
  }, [loadPersistedState]);

  useEffect(() => {
    savePersistedState();
  }, [savePersistedState]);

  useEffect(() => {
    const onBeforeUnload = () => savePersistedState(scrollContainerRef.current?.scrollTop ?? 0);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
    };
  }, [savePersistedState]);

  const restoreScrollAfterData = useCallback(() => {
    if (typeof window === 'undefined' || scrollRestoredRef.current) return;
    try {
      const raw = sessionStorage.getItem(MAGAZIE_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      const top = Number(data.scrollTop);
      if (!Number.isFinite(top) || !scrollContainerRef.current) return;
      scrollRestoredRef.current = true;
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = top;
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (loading) return;
    restoreScrollAfterData();
  }, [loading, restoreScrollAfterData]);

  // Încarcă grupuri formate când deschizi formularul „+ Material” (pentru asociere formate existente)
  useEffect(() => {
    if (modAdaugare !== 'material' || isReadOnly) return;
    let cancelled = false;
    setLoadingFormatGroups(true);
    pb.collection('formate').getFullList<Format>({ sort: 'nume' }).then((resFormate) => {
      if (cancelled) return;
      const groupsMap = new Map<string, FormatGroup>();
      resFormate.forEach((f) => {
        const factor = f.factor_conversie || 1;
        const uniqueKey = `${(f.nume || '').trim().toLowerCase()}-${factor}`;
        if (!groupsMap.has(uniqueKey)) {
          groupsMap.set(uniqueKey, { key: uniqueKey, numeAfisat: f.nume, factor, ids: [f.id], primaryId: f.id });
        } else {
          groupsMap.get(uniqueKey)?.ids.push(f.id);
        }
      });
      const uniqueGroups = Array.from(groupsMap.values()).sort((a, b) => a.numeAfisat.localeCompare(b.numeAfisat));
      setFormatGroupsLaAdaugare(uniqueGroups);
    }).catch(() => {}).finally(() => { if (!cancelled) setLoadingFormatGroups(false); });
    return () => { cancelled = true; };
  }, [modAdaugare, isReadOnly]);

  // Refetch când navighezi înapoi pe /magazie (ex. după Adaugă stoc sau Scan QR) — fără reset stare
  useEffect(() => {
    if (pathname === '/magazie') fetchData();
  }, [pathname]);

  // Refetch când revii pe tab sau dai focus ferestrei — păstrăm scroll-ul după refresh
  useEffect(() => {
    const refresh = () => {
      fetchData();
      logGeneration.current++;
      setLogMiscari({});setLogRefresh(version=>version+1);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const onStorage=(event:StorageEvent)=>{if(event.key===STOCK_RESERVATIONS_EVENT)refresh();};
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    window.addEventListener(STOCK_RESERVATIONS_EVENT,refresh);window.addEventListener('storage',onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(STOCK_RESERVATIONS_EVENT,refresh);window.removeEventListener('storage',onStorage);
    };
  }, []);

  const saveAlarm = async (materialId: string, pragMin: number, userIds: string[]) => {
    if (isReadOnly || savingAlarmId || alarmState !== 'ready') return;
    setSavingAlarmId(materialId);
    await actions.run(`alarm:${materialId}`, 'Alerta de stoc', async () => {
      try {
        const existing = stockAlerts.find(a => alertMaterialId(a) === materialId);
        const payload = { material_id: materialId, prag_min: pragMin, notify_user_ids: userIds, active: true };
        const progress = formatProgress.current[`alarm:${materialId}`] ||= {};
        const record = existing ? await pb.collection('material_stock_alerts').update<StockAlert>(existing.id, payload) : { ...payload, id: await createWarehouseRecord(pb, 'material_stock_alerts', 'alarm', payload, progress) };
        delete formatProgress.current[`alarm:${materialId}`];
        setStockAlerts(previous => [...previous.filter(a => a.id !== record.id), record]);
        setAlarmPragByMat(previous => { if (previous[materialId] !== String(pragMin)) return previous; const next = { ...previous }; delete next[materialId]; return next; });
        setAlarmUserIdsByMat(previous => { if (saveFingerprint(previous[materialId]) !== saveFingerprint(userIds)) return previous; const next = { ...previous }; delete next[materialId]; return next; });
        await notifyStock(materialId);
      } finally { setSavingAlarmId(null); }
    });
  };
  const deactivateAlarm = async (materialId: string) => {
    if (isReadOnly || savingAlarmId || alarmState !== 'ready') return;
    const existing = stockAlerts.find(a => alertMaterialId(a) === materialId);
    if (isReadOnly || !existing || !confirm(t('stock_alarm_deactivate_confirm'))) return;
    await actions.run(`alarm:${materialId}`, 'Dezactivarea alertei', async () => { const record = await pb.collection('material_stock_alerts').update<StockAlert>(existing.id, { active: false }); setStockAlerts(previous => previous.map(a => a.id === record.id ? record : a)); });
  };

  const filteredData = useMemo(() => {
      const term = searchTerm.toLowerCase().trim();
      
      // Filtru pe categorie din sidebar: când e selectată o categorie, lucrăm doar cu materialele ei
      let workingMateriale = materiale;
      let workingCategorii = categorii;
      
      if (categorieSelectata) {
          const branch = categoryBranch(categorii, categorieSelectata);
          workingMateriale = materiale.filter(m => branch.has(m.categorie_id));
          workingCategorii = categorii.filter(c => branch.has(c.id));
      }
      
      if (!term) return { categorii: workingCategorii, materiale: workingMateriale };

      const matchingMaterialIds = new Set<string>();
      workingMateriale.forEach(m => {
          const matchName = m.nume.toLowerCase().includes(term) || (m.cod_produs || '').toLowerCase().includes(term) || categoryPath(categorii, m.categorie_id).toLowerCase().includes(term);
          const matchFormat =
            m.expand?.formate_via_material_id?.some((f) => f.nume.toLowerCase().includes(term)) ||
            m.expand?.formate_suportate?.some((f) => f.nume?.toLowerCase().includes(term));
          if (matchName || matchFormat) matchingMaterialIds.add(m.id);
      });
      const finalMateriale = workingMateriale.filter(m => matchingMaterialIds.has(m.id));
      const finalCategorii = workingCategorii.filter(c => finalMateriale.some(m => m.categorie_id === c.id));
      return { categorii: finalCategorii, materiale: finalMateriale };
  }, [searchTerm, categorieSelectata, categorii, materiale]);

  const categoryHasResults = (node: WarehouseCategoryNode): boolean => !searchTerm.trim() || node.nume.toLowerCase().includes(searchTerm.trim().toLowerCase()) || filteredData.materiale.some(material => material.categorie_id === node.id) || node.children.some(categoryHasResults);
  const categoryRoots = categorieSelectata ? [categoryIndex.nodes.get(categorieSelectata)].filter((node): node is WarehouseCategoryNode => !!node) : categoryNodes;
  const visibleCategoryRoots = categoryRoots.filter(categoryHasResults);
  const totalPages = Math.max(1, Math.ceil(visibleCategoryRoots.length / PER_PAGE));
  const paginatedCategorii = visibleCategoryRoots.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  useEffect(() => { setPage(1); }, [searchTerm, categorieSelectata]);

  // La schimbarea categoriei, toate cartonașele materiale rămân închise (când revii la o categorie, nu rămân deschise)
  useEffect(() => {
    setMaterialeDeschise({});
  }, [categorieSelectata]);

  // La căutare deschidem doar ce e relevant ca să vezi rezultatele
  useEffect(() => {
      if (searchTerm) {
          const openCat: Record<string, boolean> = {};
          filteredData.categorii.forEach(c => {
            let current: Categorie | undefined = c;
            const seen = new Set<string>();
            while (current && !seen.has(current.id)) { seen.add(current.id); openCat[current.id] = true; current = categorii.find(parent => parent.id === current?.parent_id); }
          });
          setCategoriiDeschise(prev => ({ ...prev, ...openCat }));
          const openMat: Record<string, boolean> = {};
          filteredData.materiale.forEach(m => { openMat[m.id] = true; });
          setMaterialeDeschise(prev => ({ ...prev, ...openMat }));
      }
  }, [searchTerm, filteredData, categorii]);


  const toggleCategorie = (id: string) => {
    if (categoriiDeschise[id] && !canChangeEditor()) return;
    setCategoriiDeschise(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleMaterial = (id: string) => {
    if ((materialeDeschise[id] || materialEditat === id) && !canChangeEditor()) return;
    setMaterialeDeschise(prev => ({ ...prev, [id]: !prev[id] }));
  };
  
  const toggleToateCateg = (deschide: boolean) => {
    if (!deschide && !canChangeEditor()) return;
    const newState: Record<string, boolean> = {};
    filteredData.categorii.forEach(c => newState[c.id] = deschide);
    setCategoriiDeschise(newState);
  };

  const adaugaCategorie = async () => {
    if (isReadOnly || creationSave.isSaving()) return;
    if (!numeNou.trim()) { creationSave.failed(null, 'Completează denumirea categoriei.'); return; }
    const ticket = creationSave.begin(); if (!ticket) return;
    try {
      const id = await createWarehouseRecord(pb, 'categorii_materiale', 'category', { nume: numeNou.trim(), ...(parentCategory ? { parent_id: parentCategory } : {}) }, creationProgress.current);
      if (parentCategory) { const record = await pb.collection('categorii_materiale').update(id, { parent_id: parentCategory }, { requestKey: null }); if (record.parent_id !== parentCategory) throw Error('Adaugă întâi câmpul parent_id în PocketBase (vezi documentația WAREHOUSE_ORGANIZATION).'); }
      creationSave.saved(ticket, 'Categoria a fost salvată.'); setModAdaugare(null); await fetchData();
    } catch (error) { creationSave.failed(ticket, error); }
  };

  const adaugaRandFormatNou = () => { setFormateNoiLaAdaugare(prev => [...prev, { id: Math.random().toString(36).slice(2), nume: '', factor: '', stoc: '0' }]); };
  const stergeRandFormatNou = (id: string) => { setFormateNoiLaAdaugare(prev => prev.filter(r => r.id !== id)); };
  const actualizeazaRandFormatNou = (id: string, field: 'nume' | 'factor' | 'stoc', value: string) => {
    setFormateNoiLaAdaugare(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
  };
  const toggleFormatGroupLaAdaugare = (group: FormatGroup) => {
    if (creationSave.isSaving() || partialCreated) return;
    setFormateSuportateLaAdaugare(prev => {
      const isSelected = group.ids.some(uid => prev.includes(uid));
      if (isSelected) return prev.filter(uid => !group.ids.includes(uid));
      return [...prev, group.primaryId];
    });
  };

  const adaugaMaterial = async () => {
    if (isReadOnly || creationSave.isSaving()) return;
    const ticket = creationSave.begin(); if (!ticket) return;
    try {
      await saveWarehouseMaterialDraft(pb, creationValue, creationProgress.current);
      creationSave.saved(ticket, 'Materialul și formatele au fost salvate.'); setModAdaugare(null); await fetchData();
    } catch (error) { setPartialCreated(!!creationProgress.current.material?.complete); creationSave.failed(ticket, (creationProgress.current.material?.complete ? 'Materialul este deja creat. Reîncearcă salvarea pentru a continua formatele fără duplicate. ' : '') + (error instanceof Error ? error.message : String(error))); }
  };
  const startEditare = (m: Material) => {
    if (isReadOnly || !canChangeEditor()) return;
    setEditSession(session => session + 1);
    setEditingSnapshot(m);
    setMaterialEditat(m.id);
    setEditPret(m.pret_unitar != null ? String(m.pret_unitar) : '0');
    setEditStocVrac(m.stoc_curent.toString());
    setEditCategorieId(m.categorie_id || '');
    setEditUnitate(m.unitate_masura || 'buc');
    setEditProductCode(m.cod_produs || '');
    setNumeFormat("");
    setFactorFormat("");
    setStocFormatNou("");
    setMaterialeDeschise(prev => ({ ...prev, [m.id]: true }));
    requestAnimationFrame(() => document.getElementById('warehouse-active-editor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  const editLinkedMaterial = useEffectEvent(startEditare);
  useEffect(() => {
    if (!linkedMaterial) { handledMaterialLink.current = ''; return; }
    if (permLoading || loading || magaziePerm === 'none') return;
    const key = `${linkedMaterial.id}:${linkedMaterial.section}`;
    if (handledMaterialLink.current === key) return;
    const material = materiale.find(item => item.id === linkedMaterial.id);
    if (!material) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      handledMaterialLink.current = key;
      if (isReadOnly) {
        setMaterialEditat(material.id); setEditingSnapshot(material);
        setMaterialeDeschise(previous => ({ ...previous, [material.id]: true }));
      } else editLinkedMaterial(material);
    });
    return () => { cancelled = true; };
  }, [linkedMaterial, permLoading, loading, magaziePerm, materiale, isReadOnly]);

  const salveazaMaterial = async (id: string) => {
    if (isReadOnly || editSave.isSaving()) return;
    const ticket = editSave.begin(); if (!ticket) return;
    try {
      const originalUnit = materiale.find(material => material.id === id)?.unitate_masura || editingSnapshot?.unitate_masura;
      if (!editUnitate || !MATERIAL_UNITS.includes(editUnitate) && editUnitate !== originalUnit) throw new Error('Alege o unitate de măsură de bază validă.');
      const payload = { pret_unitar: warehouseNumber(editPret, 'Pre?'), unitate_masura: editUnitate, cod_produs: editProductCode.trim(), ...(editCategorieId ? { categorie_id: editCategorieId } : {}) };
      const planKey = `manual:${id}`;
      const record = await adjustWarehouseStock(pb, stockPlan(planKey, { materialId: id, expected: Number(editingSnapshot?.stoc_curent) || 0, value: parseWarehouseStock(editStocVrac), patch: payload }));
      if (payload.cod_produs && record.cod_produs !== payload.cod_produs) throw Error('Codul nu a fost păstrat. Adaugă câmpul text cod_produs în colecția materiale din PocketBase.');
      delete stockPlans.current[planKey];
      setMateriale(previous => previous.map(m => m.id === id ? { ...m, ...record } : m));
      const savedStock = String(record.stoc_curent ?? editStocVrac);
      setEditStocVrac(current => current === editStocVrac ? savedStock : current);
      setEditingSnapshot(current => current?.id === id ? { ...current, ...record } : current);
      editSave.saved({ ...ticket, signature: saveFingerprint({ ...editValue, editStocVrac: savedStock }) }, 'Materialul a fost salvat.'); publishStock();
      await notifyStock(id);
    } catch (error) { editSave.failed(ticket, error); }
  };
  const adaugaFormat = async (materialId: string, unitateMasura: string) => {
    if (isReadOnly || !numeFormat.trim() || actions.saving) return;
    const snapshot = { numeFormat, factorFormat, stocFormatNou };
    const key = `${materialId}:${saveFingerprint(snapshot)}`;
    const progress = formatProgress.current[key] ||= {};
    await actions.run(`format:new:${materialId}`, 'Formatul nou', async () => {
      const factor = warehouseNumber(factorFormat, 'Factor format', inferFactorFromFormatName(numeFormat, unitateMasura));
      if (!factor) throw new Error('Factorul formatului trebuie să fie mai mare decât zero.');
      await createWarehouseRecord(pb, 'formate', 'format', { nume: numeFormat.trim(), factor_conversie: factor, material_id: materialId, stoc: warehouseNumber(stocFormatNou, 'Stoc format') }, progress);
      delete formatProgress.current[key];
      const current = latestEditor.current;
      if (current.materialEditat === materialId && current.numeFormat === snapshot.numeFormat && current.factorFormat === snapshot.factorFormat && current.stocFormatNou === snapshot.stocFormatNou) { setNumeFormat(''); setFactorFormat(''); setStocFormatNou(''); }
      await fetchData();
    });
  };
  const activeazaFormatInStoc = async (m: Material, template: { nume?: string; factor_conversie?: number; pret_unitar?: number; moneda?: string }) => {
    if (isReadOnly || actions.saving) return;
    const key = `activate:${m.id}:${template.nume}`;
    const progress = formatProgress.current[key] ||= {};
    await actions.run(`format:activate:${m.id}:${template.nume}`, 'Activarea formatului', async () => {
      await createWarehouseRecord(pb, 'formate', 'format', { nume: (template.nume || '').trim(), material_id: m.id, factor_conversie: template.factor_conversie || inferFactorFromFormatName(template.nume || '', m.unitate_masura), stoc: 0, ...(template.pret_unitar ? { pret_unitar: template.pret_unitar, moneda: template.moneda || m.moneda || 'EUR' } : {}) }, progress);
      delete formatProgress.current[key];
      await fetchData();
    });
  };

  const handleNumeFormatChange = (value: string, unitateMasura: string) => {
    if (materialEditat) actions.clearFailure(`format:new:${materialEditat}`);
    setNumeFormat(value);
    if (!factorFormat.trim() && value.trim()) {
      const inferred = inferFactorFromFormatName(value, unitateMasura);
      if (inferred !== 1 || /x|×/i.test(value)) setFactorFormat(String(inferred));
    }
  };
  const deleteRecord = async (collection: string, id: string) => {
    try { await pb.collection(collection).delete(id); } catch (error) { if (!(error && typeof error === 'object' && 'status' in error && error.status === 404)) throw error; }
  };
  const stergeFormat = async (formatId: string) => {
    if (isReadOnly || !confirm(t('delete_format_confirm'))) return;
    await actions.run(`delete:format:${formatId}`, 'Ștergerea formatului', async () => { await deleteRecord('formate', formatId); await fetchData(); });
  };
  const stergeMaterial = async (m: Material) => {
    if (isReadOnly || !confirm(t('delete_material_confirm'))) return;
    await actions.run(`delete:material:${m.id}`, 'Ștergerea materialului', async () => {
      const [formats, alerts] = await Promise.all([pb.collection('formate').getFullList({ filter: `material_id="${m.id}"` }), pb.collection('material_stock_alerts').getFullList({ filter: `material_id="${m.id}"` })]);
      for (const f of formats) await deleteRecord('formate', f.id);
      for (const a of alerts) await deleteRecord('material_stock_alerts', a.id);
      await deleteRecord('materiale', m.id);
      if (latestEditor.current.materialEditat === m.id) setMaterialEditat(null);
      await fetchData();
    });
  };
  const uploadMaterialThumbnail = async (materialId: string, file: File) => {
    if (isReadOnly || !file.type.startsWith('image/')) return;
    setUploadingThumbnailId(materialId);
    await actions.run(`image:${materialId}`, 'Imaginea materialului', async () => {
      try {
        const fd = new FormData(); fd.append('imagine', file);
        const record = await pb.collection('materiale').update(materialId, fd);
        setMateriale(previous => previous.map(m => m.id === materialId ? { ...m, imagine: record.imagine ?? m.imagine } : m));
      } finally { setUploadingThumbnailId(null); }
    });
  };
  const handleThumbnailPaste = (e: React.ClipboardEvent, materialId: string) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) uploadMaterialThumbnail(materialId, file);
        break;
      }
    }
  };
  const updateStock = async (m: Material, value: string, expected: number, formatId?: string): Promise<boolean> => {
    if (isReadOnly) return false;
    const key = `stock:${m.id}:${formatId || 'vrac'}`;
    return actions.run(key, formatId ? 'Stocul formatului' : 'Stocul vrac', async () => {
      const record = await adjustWarehouseStock(pb, stockPlan(key, { materialId: m.id, formatId, expected, value: parseWarehouseStock(value) }));
      delete stockPlans.current[key];
      setMateriale(previous => previous.map(material => material.id !== m.id ? material : formatId ? { ...material, expand: { ...material.expand, formate_via_material_id: material.expand?.formate_via_material_id?.map(format => format.id === formatId ? { ...format, ...record } : format) } } : { ...material, ...record }));
      publishStock(); await notifyStock(m.id);
    });
  };
  const updateFormatPrice = async (formatId: string, pretStr: string, moneda: string): Promise<boolean> => {
    if (isReadOnly) return false;
    setSavingFormatPriceId(formatId);
    return actions.run(`price:${formatId}`, 'Prețul formatului', async () => {
      try {
        const price = warehouseNumber(pretStr, 'Preț format');
        if (!price) throw new Error('Prețul formatului trebuie să fie mai mare decât zero.');
        await pb.collection('formate').update(formatId, { pret_unitar: Math.round(price * 100) / 100, moneda }, { requestKey: null });
        await fetchData();
      } finally { setSavingFormatPriceId(null); }
    });
  };

  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [logMiscari, setLogMiscari] = useState<Record<string, StockLog>>({});
  const [logRefresh,setLogRefresh]=useState(0),logGeneration=useRef(0);

  const genereazaPdfQr = async (m: Material) => {
    setGeneratingPdfId(m.id);
    try {
      const [{ default: jsPDF }, { default: QRCode }] = await Promise.all([import('jspdf'), import('qrcode')]);
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      const url = `${baseUrl}/magazie/adauga?id=${m.id}`;
      const qrDataUrl = await QRCode.toDataURL(url, { width: 200, margin: 1 });

      // Font cu diacritice: din aplicație, fără internet
      const fontId = "noto-sans-pdf-qr";
      if (!document.getElementById(fontId)) {
        const style = document.createElement("style");
        style.id = fontId;
        style.textContent = '@font-face{font-family:"Noto Sans";src:url(/fonts/open-sans/OpenSans-Regular.ttf)}@font-face{font-family:"Noto Sans";font-weight:700;src:url(/fonts/open-sans/OpenSans-Bold.ttf)}';
        document.head.appendChild(style);
        await document.fonts.load("10px Noto Sans");
        await document.fonts.load("6px Noto Sans");
      }

      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a6" });
      const scale = 6;
      const qrW = 70;
      const textBlockW = qrW;
      const textBlockH = 32;
      const padding = 3;
      const maxTextW = textBlockW - padding * 2;
      const canvas = document.createElement("canvas");
      canvas.width = textBlockW * scale;
      canvas.height = textBlockH * scale;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, textBlockW, textBlockH);
        ctx.fillStyle = "#1e293b";
        ctx.font = "700 10px Noto Sans, Arial, sans-serif";
        ctx.fillText(m.nume, padding, 12);
        const subtitle = "Scanează pentru a adăuga/scoate stoc";
        ctx.font = "400 6px Noto Sans, Arial, sans-serif";
        ctx.fillStyle = "#64748b";
        let subSize = 6;
        for (; subSize >= 4; subSize--) {
          ctx.font = `400 ${subSize}px Noto Sans, Arial, sans-serif`;
          const m = ctx.measureText(subtitle);
          if (m.width <= maxTextW) break;
        }
        ctx.font = `400 ${subSize}px Noto Sans, Arial, sans-serif`;
        ctx.fillText(subtitle, padding, 26);
      }
      const textDataUrl = canvas.toDataURL("PNG");
      doc.addImage(textDataUrl, "PNG", 15, 10, textBlockW, textBlockH);
      doc.addImage(qrDataUrl, "PNG", 15, 45, qrW, qrW);
      doc.save(`QR_${m.nume.replace(/[^a-z0-9]/gi, "_")}.pdf`);
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const loadLogMiscari = async (materialId: string) => {
    if (logMiscari[materialId]) return;
    const generation=logGeneration.current;
    try {
      const list = await pb.collection("stoc_miscari").getFullList<StockMovement>({
        filter: `material_id="${materialId}"`,
        sort: "-created",
        expand: "comanda_id,format_id,user_id",
      });
      const intrari = list.filter((x) => x.tip === "intrare");
      const iesiri = list.filter((x) => x.tip === "iesire");
      if(generation!==logGeneration.current)return;
      setLogMiscari((prev) => ({ ...prev, [materialId]: { intrari, iesiri } }));
    } catch {
      if(generation!==logGeneration.current)return;
      setLogMiscari((prev) => ({ ...prev, [materialId]: { intrari: [], iesiri: [], error: true } }));
    }
  };

  const loadOpenLog = useEffectEvent(loadLogMiscari);
  useEffect(() => {
    Object.entries(materialeDeschise).forEach(([id, open]) => {
      if (open) void loadOpenLog(id);
    });
  }, [materialeDeschise,logRefresh]);

  useEffect(() => {
    if (permLoading) return;
    if (magaziePerm === 'none') router.replace(homePage);
  }, [permLoading, homePage, magaziePerm, router]);

  const exportInventory = async (category: Categorie, includeChildren = false) => {
    if (magaziePerm === 'none' || inventoryLock.current) return;
    inventoryLock.current = true; setInventoryCategory(category.id); setInventoryError('');
    try {
      const [rows, { exportWarehouseInventoryPdf }] = await Promise.all([
        pb.collection('materiale').getFullList({ filter: [...(includeChildren ? categoryBranch(categorii, category.id) : new Set([category.id]))].map(id => pb.filter('categorie_id={:id}', { id })).join(' || '), fields: 'id,nume,unitate_masura,stoc_curent,expand.formate_via_material_id', expand: 'formate_via_material_id', sort: 'nume', requestKey: null }),
        import('@/lib/warehouseInventoryPdf'),
      ]);
      await exportWarehouseInventoryPdf({ categoryName: category.nume, materials: rows.map(row => ({ id: row.id, nume: String(row.nume || ''), unitate_masura: String(row.unitate_masura || ''), stock: (Number(row.stoc_curent) || 0) + ((row.expand?.formate_via_material_id || []) as Format[]).reduce((sum, format) => sum + (Number(format.stoc) || 0) * (Number(format.factor_conversie) || 1), 0) })), baseUrl: process.env.NEXT_PUBLIC_APP_URL || window.location.origin });
      return true;
    } catch (error) { setInventoryError(error instanceof Error ? error.message : 'Fișa de inventar nu a putut fi generată. Reîncearcă.'); }
    finally { inventoryLock.current = false; setInventoryCategory(null); }
  };

  const renderMaterialCard = (m: Material, variant: "card" | "embedded", activeEditor = false, stripeIndex = 0) => {
    const isEditing = materialEditat === m.id;
    if (isEditing && !activeEditor) return null;
    const isMatOpen = materialeDeschise[m.id];
    const alertForMat = stockAlerts.find(
      (a) => alertMaterialId(a) === m.id
    );
    const pragVal = alarmPragByMat[m.id] ?? (alertForMat != null ? String(alertForMat.prag_min ?? "") : "");
    const userIdsVal = alarmUserIdsByMat[m.id] ?? (alertForMat?.notify_user_ids ?? []);

    return (
      <MagazieMaterialCard
        key={`${m.id}:${editorEpoch}`} 
        material={m}
        alternate={stripeIndex % 2 === 1}
        selected={selectedMaterials.has(m.id)} selectionDisabled={bulkBusy || !!copyProgress.current[m.id]} onSelect={() => setSelectedMaterials(previous => { const next = new Set(previous); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); return next; })}
        editProductCode={editProductCode} onEditProductCode={setEditProductCode}
        initialSection={linkedMaterial?.id === m.id ? linkedMaterial.section : undefined}
        registerInlineDraft={registerInlineDraft}
        savingMaterial={editSave.saving}
        onInlineChange={actions.clearFailure}
        categorii={categoryOptions}
        categorieNume={categoryPath(categorii, m.categorie_id)}
        variant={variant}
        isOpen={!!isMatOpen}
        isEditing={isEditing}
        isReadOnly={isReadOnly}
        editPret={editPret}
        editStocVrac={editStocVrac}
        editCategorieId={editCategorieId}
        editUnitate={editUnitate}
        numeFormat={numeFormat}
        factorFormat={factorFormat}
        stocFormatNou={stocFormatNou}
        generatingPdf={generatingPdfId === m.id}
        uploadingThumbnail={uploadingThumbnailId === m.id}
        savingFormatPriceId={savingFormatPriceId}
        logMiscari={logMiscari[m.id]}
        onReloadHistory={() => { logGeneration.current++; setLogMiscari(previous => { const next = { ...previous }; delete next[m.id]; return next; }); setLogRefresh(version => version + 1); }}
        alarmState={alarmState}
        onRetryAlarms={fetchAlertsAndUsers}
        stockAlerts={stockAlerts}
        usersList={usersList}
        alarmPrag={pragVal}
        alarmUserIds={userIdsVal}
        savingAlarm={savingAlarmId === m.id}
        t={t}
        onToggle={() => toggleMaterial(m.id)}
        onEdit={() => { if (isEditing) canChangeEditor(); else startEditare(m); }}
        onDelete={() => stergeMaterial(m)}
        onSaveMaterial={() => salveazaMaterial(m.id)}
        onEditPret={setEditPret}
        onEditStocVrac={setEditStocVrac}
        onEditCategorieId={setEditCategorieId}
        onEditUnitate={setEditUnitate}
        onNumeFormat={(v) => handleNumeFormatChange(v, m.unitate_masura)}
        onFactorFormat={value => { actions.clearFailure(`format:new:${m.id}`); setFactorFormat(value); }}
        onStocFormatNou={value => { actions.clearFailure(`format:new:${m.id}`); setStocFormatNou(value); }}
        onAddFormat={() => adaugaFormat(m.id, m.unitate_masura)}
        onUpdateStocFormat={(formatId, stoc, expected) => updateStock(m, stoc, expected, formatId)}
        onUpdateStocVrac={(stoc, expected) => updateStock(m, stoc, expected)}
        onUpdateFormatPrice={updateFormatPrice}
        onDeleteFormat={stergeFormat}
        onActivateFormat={(template) => activeazaFormatInStoc(m, template)}
        onGeneratePdf={() => genereazaPdfQr(m)}
        onThumbnailPaste={(e) => handleThumbnailPaste(e, m.id)}
        onSaveAlarm={() => saveAlarm(m.id, parseFloat(pragVal) || 0, userIdsVal)}
        onDeactivateAlarm={() => deactivateAlarm(m.id)}
        onAlarmPrag={(v) => { actions.clearFailure(`alarm:${m.id}`); setAlarmPragByMat((prev) => ({ ...prev, [m.id]: v })); }}
        onAlarmUserIds={(ids) => { actions.clearFailure(`alarm:${m.id}`); setAlarmUserIdsByMat((prev) => ({ ...prev, [m.id]: ids })); }}
      />
    );
  };

  // RENDER BLOCKED
  if (permLoading) return <div className="p-10 text-center">{t('checking')}</div>;
  if (magaziePerm === 'none') return null;

  const runBulk = async (operation: 'copy' | 'move' | 'delete') => {
    if (isReadOnly || bulkLock.current || !selectedMaterials.size || !canChangeEditor()) return;
    if (operation !== 'delete' && !bulkTarget) { setBulkErrors(['Alege categoria destinație.']); return; }
    if (Object.keys(copyProgress.current).length && operation !== 'copy') { setBulkErrors(['Finalizează copierea începută înainte de o altă operațiune.']); return; }
    const selected = [...selectedMaterials].map(id => materiale.find(material => material.id === id)).filter((material): material is Material => !!material);
    if (operation === 'delete' && !confirm(`Ștergi definitiv ${selected.length} materiale și formatele/alertele lor? Stocurile se vor pierde.\n${selected.slice(0, 8).map(material => material.nume).join('\n')}${selected.length > 8 ? '\n…' : ''}`)) return;
    bulkLock.current = true; setBulkBusy(true); setBulkMessage(''); setBulkErrors([]);
    const errors: string[] = []; let completed = 0;
    try {
      for (const material of selected) {
        try {
          if (operation === 'copy') await copyWarehouseMaterial(pb, material.id, bulkTarget, copyProgress.current[material.id] ||= { created: {} });
          else if (operation === 'move') await pb.collection('materiale').update(material.id, { categorie_id: bulkTarget }, { requestKey: null });
          else await deleteWarehouseMaterial(pb, material.id);
          delete copyProgress.current[material.id]; completed++;
          setSelectedMaterials(previous => { const next = new Set(previous); next.delete(material.id); return next; });
        } catch (error) { errors.push(`${material.nume}: ${error instanceof Error ? error.message : 'Operațiunea nu a reușit.'}`); }
      }
      setBulkMessage(`${completed} din ${selected.length} materiale ${operation === 'copy' ? 'copiate cu stoc zero' : operation === 'move' ? 'mutate' : 'șterse'}.`);
      setBulkErrors(errors);
      await fetchData();
    } finally { bulkLock.current = false; setBulkBusy(false); }
  };
  const renderMaterialList = (items: Material[], variant: "card" | "embedded") => items.filter(m => m.id !== materialEditat).map((m, index) => renderMaterialCard(m, variant, false, index));
  const inventoryButton = (category: Categorie) => <button data-tour="warehouse-inventory" type="button" aria-label={`Fișă inventar: ${category.nume}`} title="Alege categoria sau subcategoria pentru inventar" disabled={inventoryCategory !== null} onClick={event => { event.stopPropagation(); setInventoryError(''); setInventoryDialogId(category.id); setInventoryIncludeChildren(false); }} className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 disabled:opacity-50"><FileDown size={14} />Fișă inventar</button>;


  const categoryNavigation = () => <WarehouseCategoryTree nodes={categoryNodes} expanded={categoriiDeschise} selected={categorieSelectata} disabled={bulkBusy} counts={categoryIndex.counts} allLabel={t('all_categories')} total={materiale.length} onAll={() => selectCategory(null)} onSelect={node => {
    if (!canChangeEditor()) return;
    setCategorieSelectata(node.id);
    setCategoriiDeschise(previous => ({ ...previous, [node.id]: node.children.length && categorieSelectata === node.id ? !previous[node.id] : true }));
  }} />;
  const renderCategoryNode = (node: WarehouseCategoryNode, index: number, depth: number): import("react").ReactNode => {
    const direct = filteredData.materiale.filter(material => material.categorie_id === node.id);
    const children = node.children.filter(categoryHasResults);
    const isOpen = !!categoriiDeschise[node.id];
    const selectedRoot = !!categorieSelectata && depth === 0;
    return <section key={node.id} data-warehouse-category={node.id} className={`${selectedRoot ? 'col-span-full' : ''} ${depth ? 'ml-3 border-l-[3px] border-l-indigo-200' : ''} ${index % 2 ? 'bg-slate-100' : 'bg-white'} min-w-0 overflow-hidden rounded-lg border border-slate-200 shadow-sm`}>
      <header className="flex min-w-0 flex-wrap items-center gap-2 border-b border-slate-200 p-2">
        <button type="button" data-category-toggle={node.id} aria-expanded={isOpen} aria-label={node.label} onClick={() => toggleCategorie(node.id)} className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-2 text-left hover:bg-slate-200/40"><span aria-hidden className="shrink-0 text-xs text-indigo-600">{isOpen ? '\u25bc' : '\u25b6'}</span><span data-ui-type="warehouseCategory" className="min-w-0 break-words text-sm font-semibold text-slate-800">{node.nume}</span><span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-600">{categoryIndex.counts[node.id] || 0}</span></button>
        {inventoryButton(node)}
      </header>
      {isOpen && <div className="min-w-0 space-y-2 p-2">
        {direct.length > 0 && <div className={selectedRoot ? 'grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3' : ''}>{renderMaterialList(direct, selectedRoot ? 'card' : 'embedded')}</div>}
        {children.map((child, childIndex) => renderCategoryNode(child, childIndex, depth + 1))}
        {!direct.length && !children.length && <p className="p-2 text-xs text-slate-400">{t('no_results')}</p>}
      </div>}
    </section>;
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Suspense fallback={null}><WarehouseMaterialRouteSelection onRequest={setLinkedMaterial} /></Suspense>
      <Sidebar />
      {inventoryDialogId && createPortal(<div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/40 p-3 backdrop-blur-sm" onClick={() => { if (!inventoryLock.current) setInventoryDialogId(null); }}><section role="dialog" aria-modal="true" aria-label="Fișă de inventar pe categorie" onClick={event => event.stopPropagation()} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !inventoryLock.current) setInventoryDialogId(null); }} className="w-full max-w-md space-y-4 rounded-xl bg-white p-4 shadow-2xl"><h2 className="font-bold text-slate-800">Fișă de inventar</h2><label className="block text-sm text-slate-600">Categorie / subcategorie<select autoFocus aria-label="Categorie pentru fișa de inventar" disabled={inventoryCategory !== null} value={inventoryDialogId} onChange={event => { setInventoryDialogId(event.target.value); setInventoryError(''); }} className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2">{categoryOptions.map(category => <option key={category.id} value={category.id}>{category.nume}</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={inventoryCategory !== null} checked={inventoryIncludeChildren} onChange={event => setInventoryIncludeChildren(event.target.checked)} />Include și subcategoriile</label><p className="text-xs text-slate-500">Cu bifa oprită se exportă doar materialele atribuite direct categoriei alese, indiferent de căutarea din magazie.</p>{inventoryError && <p role="alert" className="text-sm text-red-700">{inventoryError}</p>}<footer className="flex justify-end gap-2"><button type="button" disabled={inventoryCategory !== null} onClick={() => setInventoryDialogId(null)} className="rounded-md border px-3 py-2 text-sm">Închide</button><button type="button" disabled={inventoryCategory !== null} onClick={async () => { const category = categorii.find(item => item.id === inventoryDialogId); if (category && await exportInventory({ ...category, nume: categoryPath(categorii, category.id) }, inventoryIncludeChildren)) setInventoryDialogId(null); }} className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{inventoryCategory ? 'Se generează…' : 'Exportă PDF'}</button></footer></section></div>, document.body)}
      
      <main data-warehouse-tour-root className="flex-1 min-w-0 p-4 md:p-8 w-full flex flex-col md:flex-row gap-4 md:gap-6">
        <details data-tour="warehouse-categories" className="w-full rounded-lg border border-slate-200 bg-white p-3 md:hidden"><summary className="cursor-pointer text-sm font-semibold text-slate-700">{t('categories_sidebar')}</summary><div className="mt-3">{categoryNavigation()}</div></details>
        <aside data-tour="warehouse-categories" className="hidden md:block w-64 shrink-0 sticky top-8 h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <h3 className="mb-3 text-sm font-bold text-slate-700">{t('categories_sidebar')}</h3><div className="max-h-[calc(100vh-180px)] overflow-y-auto">{categoryNavigation()}</div>
        </aside>

        <div className="flex-1 min-w-0">
        {/* Header: pe mobil stivuit (titlu apoi butoane), pe desktop rând */}
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-4 md:mb-6 border-b border-slate-200 pb-4 md:pb-6">
          <div>
            <div className="mb-1 flex items-center gap-2"><h1 className="text-xl md:text-2xl font-bold text-slate-800 tracking-tight">{t('magazie_title')}</h1><WarehouseTutorial readOnly={isReadOnly} editing={!!materialEditat} ready={!loading && !loadError && !bulkBusy}/></div>
            <p className="text-xs md:text-sm text-slate-500">{t('formats_stocks')}</p>
          </div>
          {!isReadOnly && (
              <div data-tour="warehouse-create" className="flex flex-wrap gap-2">
                <button onClick={() => openCreation('categorie')} className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 shadow-sm font-semibold text-sm transition">+ {t('add_category')}</button>
                <div data-tour="warehouse-batch" className="flex flex-wrap gap-2"><WarehouseBatchImport onSaved={async () => { await fetchData(); }}/></div>
                <button onClick={() => openCreation('material')} className="px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm font-semibold text-sm transition">+ {t('add_material')}</button>
              </div>
          )}
        </div>
        
        <div data-ui-type-group="warehouseControls" className="flex flex-col md:flex-row justify-between items-stretch md:items-center mb-4 md:mb-6 gap-4">
            {/* SEARCH BAR */}
            <div data-tour="warehouse-search" className="w-full md:flex-1 relative">
                <input 
                    type="text" 
                    placeholder={t('search_material_placeholder')} 
                    className="w-full border border-slate-300 p-3 rounded-lg shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none pl-11 pr-10 transition"
                    value={searchTerm}
                    onChange={(e) => changeSearch(e.target.value)}
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg"><Search size={16} aria-hidden="true"/></span>
                {searchTerm && (
                  <button 
                    onClick={() => changeSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-bold text-lg transition"
                  >
                    ✕
                  </button>
                )}
            </div>

            <div data-tour="warehouse-fold" className="flex gap-2 flex-wrap w-full md:w-auto">
                {categorieSelectata && categorii.find(cat => cat.id === categorieSelectata) && inventoryButton(categorii.find(cat => cat.id === categorieSelectata)!)}
                <button onClick={() => toggleToateCateg(true)} className="flex-1 md:flex-none min-w-0 px-3 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 text-sm font-bold transition">▼ {t('open_all')}</button>
                <button onClick={() => toggleToateCateg(false)} className="flex-1 md:flex-none min-w-0 px-3 py-2 bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 text-sm font-bold transition">▶ {t('close_all')}</button>
                {!isReadOnly && (
                    <Link href="/setari/materiale" className="w-full md:w-auto">
                        <button className="w-full md:w-auto flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-800 text-white px-4 py-2 rounded-lg shadow transition text-sm font-bold">
                            {t('config_btn')}
                        </button>
                    </Link>
                )}
            </div>
        </div>

        <div className="mb-3 space-y-2" aria-label="Stare salvare magazie">
          {inventoryError && <p role="alert" className="text-sm text-rose-700">{inventoryError}</p>}
          {loadError && <p role="alert" className="text-xs text-rose-700">{loadError} <button type="button" onClick={() => void fetchData()} className="font-semibold underline">Reîncearcă încărcarea</button></p>}
          {(materialEditat || editSave.error || editSave.savedAt) && <div aria-label="Salvare material" className="flex items-start gap-2 text-xs"><span className="shrink-0 text-slate-500">Material:</span><div className="min-w-0 flex-1"><SaveFeedback {...editSave} message={editSave.dirty ? editSave.message : ''} onDismiss={editSave.clearMessage} /></div></div>}
          {!modAdaugare && creationSave.savedAt && <SaveFeedback {...creationSave} onDismiss={creationSave.clearMessage} />}
          {(actions.saving || actions.error || actions.savedAt) && <div aria-label="Salvare operațiuni magazie"><div className="flex items-start gap-2 text-xs"><span className="shrink-0 text-slate-500">Formate, imagine și alerte:</span><div className="min-w-0 flex-1"><SaveFeedback {...actions} message="" /></div></div>{actions.error && <button type="button" disabled={actions.saving} onClick={() => void actions.retry()} className="mt-1 text-xs font-semibold text-indigo-700 disabled:opacity-50">Reîncearcă operațiunile eșuate</button>}</div>}
          {operationWarning && <p role="status" className="text-xs text-amber-700">{operationWarning}<button type="button" onClick={() => setOperationWarning('')} aria-label="Închide avertizarea" className="ml-2">×</button></p>}
        </div>
        {!isReadOnly && <section aria-label="Operațiuni materiale selectate" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
          <button type="button" disabled={bulkBusy} onClick={() => setSelectedMaterials(previous => new Set([...previous, ...filteredData.materiale.map(material => material.id)]))} className="rounded border px-2 py-1.5 disabled:opacity-50">Selectează materialele filtrate ({filteredData.materiale.length})</button>
          <span className="font-semibold text-slate-700">{selectedMaterials.size} selectate</span>
          {!!selectedMaterials.size && <>
            <button type="button" disabled={bulkBusy || Object.keys(copyProgress.current).length > 0} onClick={() => setSelectedMaterials(new Set())} className="px-2 py-1.5 text-slate-500 disabled:opacity-50">Deselectează</button>
            <select aria-label="Categorie destinație materiale" disabled={bulkBusy || Object.keys(copyProgress.current).length > 0} value={bulkTarget} onChange={event => setBulkTarget(event.target.value)} className="max-w-full rounded border border-slate-300 bg-white p-1.5"><option value="">Categorie destinație…</option>{categoryOptions.map(category => <option key={category.id} value={category.id}>{category.nume}</option>)}</select>
            <button type="button" disabled={bulkBusy} onClick={() => void runBulk('copy')} className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1.5 font-semibold text-indigo-700 disabled:opacity-50">Copiază</button>
            <button type="button" disabled={bulkBusy || Object.keys(copyProgress.current).length > 0} onClick={() => void runBulk('move')} className="rounded border px-2 py-1.5 disabled:opacity-50">Mută</button>
            <button type="button" disabled={bulkBusy || Object.keys(copyProgress.current).length > 0} onClick={() => void runBulk('delete')} className="rounded border border-red-200 px-2 py-1.5 text-red-700 disabled:opacity-50">Șterge</button>
          </>}
          {bulkBusy && <span role="status">Se procesează…</span>}
          {bulkMessage && <p role="status" className="w-full text-emerald-700">{bulkMessage}</p>}
          {bulkErrors.length > 0 && <div role="alert" className="w-full space-y-1 text-red-700">{bulkErrors.map((message, index) => <p key={index}>{message}</p>)}</div>}
          {Object.keys(copyProgress.current).length > 0 && !bulkBusy && <p className="w-full text-amber-800">Copiere incompletă. Apasă „Copiază” pentru a continua fără duplicate. <button type="button" className="underline" onClick={() => { if (confirm('Renunți la continuarea copierii? Eventualele copii deja create rămân în magazie și pot fi verificate sau șterse manual.')) { copyProgress.current = {}; setBulkErrors([]); setBulkMessage('Continuarea copierii a fost anulată. Verifică eventualele copii deja create.'); } }}>Renunță la continuare</button></p>}
        </section>}
        {/* Formular Adaugare */}
        {modAdaugare && !isReadOnly && (
          <div className="bg-gradient-to-br from-blue-50 to-white p-6 rounded-2xl shadow-card border-2 border-blue-200/80 mb-8 transition-shadow duration-200">
            <h3 className="text-lg font-bold mb-4 text-blue-900 flex items-center gap-2">
              {modAdaugare === 'categorie' ? '' + t('add_category_title') : '' + t('add_material_title')}
            </h3>
            <SaveFeedback {...creationSave} onDismiss={creationSave.clearMessage} />
            <fieldset disabled={creationSave.saving || partialCreated} className="min-w-0 disabled:opacity-70">
            {modAdaugare === 'categorie' ? (
              <div className="flex gap-4 items-end flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <label className="text-xs font-bold text-slate-600 uppercase block mb-1">{t('name')}</label>
                  <input value={numeNou} onChange={e => setNumeNou(e.target.value)} className="w-full border-2 border-slate-200 p-2.5 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition" placeholder={t('denumire_placeholder')} />
                </div>
                <label className="min-w-48 flex-1 text-xs font-semibold text-slate-600">Categorie părinte (opțional)<select aria-label="Categorie părinte" value={parentCategory} onChange={event => setParentCategory(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"><option value="">Fără părinte — categorie principală</option>{categoryOptions.map(category => <option key={category.id} value={category.id}>{category.nume}</option>)}</select></label>
              </div>
            ) : (
              <>
                <div className="flex gap-4 items-end flex-wrap mb-6">
                  <label className="min-w-40 flex-1 text-xs font-bold text-slate-600">Cod produs (opțional)<input aria-label="Cod produs material de adăugat" maxLength={200} value={productCode} onChange={event => setProductCode(event.target.value)} className="mt-1 w-full rounded-lg border-2 border-slate-200 p-2.5 text-sm" /></label>
                  <div className="flex-1 min-w-[200px]">
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">{t('name')}</label>
                    <input value={numeNou} onChange={e => setNumeNou(e.target.value)} className="w-full border-2 border-slate-200 p-2.5 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition" placeholder={t('denumire_placeholder')} />
                  </div>
                  <div className="w-48">
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">{t('categories')}</label>
                    <select value={catSelectata} onChange={e => setCatSelectata(e.target.value)} className="w-full border-2 border-slate-200 p-2.5 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition">
                      <option value="">- {t('choose_option')} -</option>
                      {categoryOptions.map(c => <option key={c.id} value={c.id}>{c.nume}</option>)}
                    </select>
                  </div>
                  <div className="w-32">
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">{t('price_eur')}</label>
                    <input type="number" min="0" step="0.01" value={pretNou} onChange={e => setPretNou(e.target.value)} className="w-full border-2 border-slate-200 p-2.5 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition" placeholder="0 = N/A" />
                  </div>
                  <div className="w-24">
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">{t('um_label')}</label>
                    <select value={unitateNou} onChange={e => setUnitateNou(e.target.value)} className="w-full border-2 border-slate-200 p-2.5 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition">
                      <option value="mp">mp</option>
                      <option value="ml">ml</option>
                      <option value="buc">buc</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-blue-200 pt-4 mb-4">
                  <h4 className="text-sm font-bold text-slate-700 mb-2">Formate noi (opțional)</h4>
                  <p className="text-xs text-slate-500 mb-3">
                    Dimensiuni ca în aprovizionare (ex. 2050x3050). Factorul = câte {unitateNou} are un format; se poate completa automat la editare.
                  </p>
                  {formateNoiLaAdaugare.map(row => (
                    <div key={row.id} className="flex gap-2 items-center mb-2 flex-wrap">
                      <input type="text" value={row.nume} onChange={e => actualizeazaRandFormatNou(row.id, 'nume', e.target.value)} className="w-40 border border-slate-300 p-2 rounded text-sm" placeholder="Ex: Placă 2x3m" />
                      <input type="number" value={row.factor} onChange={e => actualizeazaRandFormatNou(row.id, 'factor', e.target.value)} className="w-20 border border-slate-300 p-2 rounded text-sm" placeholder="Factor" />
                      <input type="number" value={row.stoc} onChange={e => actualizeazaRandFormatNou(row.id, 'stoc', e.target.value)} className="w-20 border border-slate-300 p-2 rounded text-sm" placeholder="Stoc" />
                      <button type="button" onClick={() => stergeRandFormatNou(row.id)} className="text-red-500 hover:bg-red-50 p-2 rounded">✕</button>
                    </div>
                  ))}
                  <button type="button" onClick={adaugaRandFormatNou} className="text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded text-sm font-bold border border-blue-200">+ Adaugă rând format</button>
                </div>

                <div className="border-t border-blue-200 pt-4 mb-4">
                  <h4 className="text-sm font-bold text-slate-700 mb-2">Asociere formate existente (opțional)</h4>
                  <p className="text-xs text-slate-500 mb-3">Bifează formatele care se aplică acestui material (la fel ca în Configurare formate).</p>
                  {loadingFormatGroups ? <p className="text-slate-500 text-sm">Se încarcă formatele...</p> : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-2 bg-white rounded border border-slate-200">
                      {formatGroupsLaAdaugare.map(group => {
                        const isChecked = group.ids.some(uid => formateSuportateLaAdaugare.includes(uid));
                        return (
                          <div key={group.key} onClick={() => toggleFormatGroupLaAdaugare(group)} className={`border rounded p-2 cursor-pointer transition select-none flex items-center gap-2 ${isChecked ? 'border-green-500 bg-green-50 ring-1 ring-green-500' : 'border-slate-200 hover:border-slate-400'}`}>
                            <input type="checkbox" checked={isChecked} readOnly className="w-4 h-4 text-green-600 rounded pointer-events-none" />
                            <div className="min-w-0">
                              <div className="font-bold text-xs truncate">{group.numeAfisat}</div>
                              <div className="text-[10px] text-slate-500">Factor: {group.factor}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>


              </>
            )}
            </fieldset>
            <div className="mt-3 flex gap-2"><button disabled={creationSave.saving} onClick={modAdaugare === 'categorie' ? adaugaCategorie : adaugaMaterial} className="rounded-lg bg-green-600 px-6 py-2.5 font-bold text-white disabled:opacity-50">{creationSave.saving ? 'Se salvează…' : partialCreated ? 'Reîncearcă salvarea formatelor' : t('save')}</button><button disabled={creationSave.saving} onClick={() => openCreation(null)} className="rounded-lg px-4 py-2.5 font-bold text-red-600 disabled:opacity-50">{t('cancel')}</button></div>
          </div>
        )}

        {/* LISTA MATERIALE — 2 COLOANE; când e selectată o categorie în stânga, afișăm direct materialele */}
        {materialEditat && (materiale.find(material => material.id === materialEditat) || editingSnapshot) && <section id="warehouse-active-editor" aria-label="Fișă material" className="mb-4 rounded-xl border border-blue-200 bg-blue-50/30 p-2"><p className="mb-1 px-2 text-xs font-semibold text-blue-800">Fișă material</p>{renderMaterialCard((materiale.find(material => material.id === materialEditat) || editingSnapshot)!, 'card', true)}</section>}
        {loading ? (
          <PageSkeleton />
        ) : (
            <div
              ref={scrollContainerRef}
              className="overflow-y-auto min-h-0 pb-8 -mx-4 px-4 md:mx-0 md:px-0"
              style={{ maxHeight: 'calc(100vh - 320px)' }}
              onScroll={() => savePersistedState(scrollContainerRef.current?.scrollTop ?? 0)}
            >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {paginatedCategorii.map((node, index) => renderCategoryNode(node, index, 0))}
                {visibleCategoryRoots.length === 0 && <p className="col-span-full py-8 text-center text-sm text-slate-400">{t('no_results')}</p>}
                {visibleCategoryRoots.length > 0 && totalPages > 1 && (
                  <div data-tour="warehouse-pagination" className="flex items-center justify-center gap-2 mt-8 pt-6 border-t border-slate-200">
                    <button type="button" onClick={() => { if (canChangeEditor()) setPage(p => Math.max(1, p - 1)); }} disabled={page <= 1} className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed">← {t('back')}</button>
                    <span className="px-4 py-2 text-sm font-bold text-slate-600">{t('page_label')} {page} / {totalPages}</span>
                    <button type="button" onClick={() => { if (canChangeEditor()) setPage(p => Math.min(totalPages, p + 1)); }} disabled={page >= totalPages} className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed">{t('next_btn')} →</button>
                  </div>
                )}
            </div>
            </div>
        )}
        </div>
      </main>
    </div>
  );
}
